/* Drives the real app in headless Edge as a phone, over the DevTools protocol. No packages needed.
 * open({ pc: true }) is a computer instead: no touch screen, with phone.mouse(x, y, { count }) and phone.key('Enter').
 *   const phone = await require('./phone').open({ w: 360, h: 740 });
 *   await phone.start('Asha');  await phone.click('Play a friend');  await phone.move('e2', 'e4');  await phone.shot('a.png');
 * phone.errors  - page errors and console errors.   phone.requests - every URL the page asked for.
 */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const PAGE = 'file:///' + path.resolve(__dirname, '../www/index.html').replace(/\\/g, '/').replace(/ /g, '%20');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function open(o = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'krphone-'));
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
  let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = fs.readFileSync(dir + '/DevToolsActivePort', 'utf8').split('\n')[0]; } catch (e) { /* starting */ } }
  let tab; for (let i = 0; i < 50 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch (e) { /* starting */ } if (!tab) await sleep(100); }
  if (!tab) { proc.kill(); throw new Error('Edge did not start'); }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = {}, ph = { errors: [], requests: [] };
  ws.onmessage = e => { const m = JSON.parse(e.data);
    if (m.id && wait[m.id]) { wait[m.id](m); delete wait[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') ph.errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') ph.errors.push('console: ' + m.params.args.map(a => a.value || a.description).join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') ph.errors.push('log: ' + m.params.entry.text);
    if (m.method === 'Network.requestWillBeSent') ph.requests.push(m.params.request.url.slice(0, 200)); };
  const cdp = ph.cdp = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait[n] = m => m.error ? j(new Error(method + ': ' + m.error.message)) : r(m.result); ws.send(JSON.stringify({ id: n, method, params })); });
  for (const d of ['Page', 'Runtime', 'Network', 'Log']) await cdp(d + '.enable');
  ph.size = (w, h, scale = 2) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: !o.pc, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
  await ph.size(o.w || 360, o.h || 740, o.scale || 2);
  if (!o.pc) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  if (o.before) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: o.before });
  ph.sleep = sleep;
  ph.eval = async code => { const r = await cdp('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
  ph.until = async (code, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ph.eval('!!(' + code + ')')) return true; await sleep(50); } throw new Error('timed out waiting for: ' + code); };
  ph.load = async (url = PAGE) => { await cdp('Page.navigate', { url }); await sleep(150); await ph.until("document.readyState==='complete' && window.KR"); await ph.eval('document.fonts.ready.then(()=>1)'); };
  // Scripts tap faster than any finger. A clock of their own keeps the browser from reading two taps as a double tap; `quick` makes a real double tap.
  let clock = Date.now() / 1000;
  ph.tick = quick => { clock = Math.max(clock + (quick ? 0.1 : 1), Date.now() / 1000); return clock; };
  ph.tap = async (x, y, quick) => { const t = ph.tick(quick); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp: t }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + 0.02 }); await sleep(30); };
  ph.drag = async (a, b, steps = 6) => { await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] }); for (let i = 1; i <= steps; i++) { await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }] }); await sleep(10); } await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(30); };
  // Taps the topmost visible button whose text or label starts with `text`.
  ph.click = async text => { const p = await ph.eval(`(()=>{const t=${JSON.stringify(text)};const root=[...document.querySelectorAll('.veil')].pop()||document;const el=[...root.querySelectorAll('button')].filter(b=>!b.disabled&&b.offsetParent&&!b.classList.contains('sq')).find(b=>(b.innerText||'').trim().replace(/\\s+/g,' ').startsWith(t)||(b.getAttribute('aria-label')||'').startsWith(t)||[...b.querySelectorAll('b')].some(x=>x.textContent===t));if(!el)return null;el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`); if (!p) throw new Error('no button: ' + text); await ph.tap(p.x, p.y); await sleep(60); };
  if (o.pc) {
    const ev = (type, x, y, more) => cdp('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }, more));
    ph.mouse = async (x, y, m = {}) => { await ev('mouseMoved', x, y); for (let i = 1; i <= (m.count || 1); i++) { await ev('mousePressed', x, y, { clickCount: i }); await ev('mouseReleased', x, y, { clickCount: i }); await sleep(m.gap || 40); } };
    ph.mouseDrag = async (a, b, m = {}) => { await ev('mouseMoved', a.x, a.y); await ev('mousePressed', a.x, a.y); for (let i = 1; i <= 6; i++) await ev('mouseMoved', a.x + (b.x - a.x) * i / 6, a.y + (b.y - a.y) * i / 6, { buttons: 1, button: 'left' }); if (m.hold) await m.hold(); await ev('mouseReleased', b.x, b.y); await sleep(40); };
    ph.tap = (x, y) => ph.mouse(x, y);
    const KEYS = { Enter: [13, '\r'], Tab: [9], Escape: [27], ' ': [32, ' '], ArrowUp: [38], ArrowDown: [40], ArrowLeft: [37], ArrowRight: [39], End: [35] };
    ph.key = async k => { const [code, text] = KEYS[k] || [k.toUpperCase().charCodeAt(0), k]; await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: code, text }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code }); await sleep(30); };
  }
  ph.sq = name => ph.eval(`(()=>{const b=document.querySelector('.board .sq[data-s="${(name.charCodeAt(1) - 49) * 16 + name.charCodeAt(0) - 97}"]').getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2};})()`);
  ph.move = async (a, b) => { const p = await ph.sq(a), q = await ph.sq(b); await ph.tap(p.x, p.y); await ph.tap(q.x, q.y); };
  ph.dragMove = async (a, b) => ph.drag(await ph.sq(a), await ph.sq(b));
  ph.fen = () => ph.eval('KR.view().game.pos.fen()');
  ph.text = () => ph.eval('document.body.innerText');
  ph.shot = async f => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(f, Buffer.from(r.data, 'base64')); };
  ph.start = async (name = 'Asha') => { await ph.load(); if (await ph.eval("KR.screen()==='player'")) { await ph.eval(`document.getElementById('pname').value=${JSON.stringify(name)}`); await ph.click('Start'); await ph.until("KR.screen()==='home'"); } else await ph.eval('KR.home()'); };
  ph.close = async () => { try { await cdp('Browser.close'); } catch (e) { /* closing */ } await sleep(200); proc.kill(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch (e) { /* Edge may hold a file briefly */ } };
  return ph;
}
module.exports = { open, sleep, PAGE };

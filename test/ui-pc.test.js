/* The game on a computer: mouse, keyboard, the browser's own buttons, two windows, no storage, and served as a website.
 *   node test/ui-pc.test.js */
const http = require('http'), fs = require('fs'), path = require('path'), { open, PAGE } = require('./phone'), RIBBON = require('../www/js/words.js');
const WWW = path.resolve(__dirname, '../www'), T0 = Date.now(); let n = 0, bad = 0;
const ok = (v, what, got) => { n++; if (!v) { bad++; console.log('FAIL ' + what + (got === undefined ? '' : ': ' + JSON.stringify(got))); } };
const mid = (p, css) => p.eval(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(css)})].pop(),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
const named = (p, t) => p.eval(`(()=>{const e=[...([...document.querySelectorAll('.veil')].pop()||document).querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||(b.querySelector('b')||b).innerText).trim().startsWith(${JSON.stringify(t)})),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
const game = (moves, o = {}) => `(()=>{const c=Object.assign({mode:'cpu',level:2,human:1,start:ChessCore.START_FEN,kind:'normal',moves:${JSON.stringify(moves)}.split(' ').filter(Boolean),hints:0,undos:0,date:'2026-12-31',clock:null,left:null,names:{w:'Asha',b:'Bunny'}},${JSON.stringify(o)});Store.player().cur=c;Store.save();KR.home();KR.go('game',c)})()`;
const J = {
  async keyboard() {
    const p = await open({ pc: true, w: 1366, h: 650, scale: 1 }), focus = () => p.eval("(document.activeElement.getAttribute('aria-label')||document.activeElement.innerText||document.activeElement.id||'').trim()");
    await p.load(); for (const c of 'Ravi') await p.key(c); await p.key('Enter'); ok(await p.eval("KR.screen()==='home'&&Store.player().name==='Ravi'"), 'type a name and press Enter', await p.eval('Store.player()&&Store.player().name'));
    await p.click(RIBBON.start); await p.eval('window.__o=[];window.open=u=>{__o.push(u)};1'); const [, a, b] = (await p.text()).match(/(\d+) × (\d+)/); for (const c of String(a * b)) await p.key(c); await p.key('Enter'); ok(await p.eval("__o.join()==='https://www.linkedin.com/in/shivtumma/'"), 'the sum by keyboard', await p.eval('__o'));
    await p.eval(game('e2e4 e7e5')); await p.click('Game menu'); await p.key('Escape'); ok(await p.eval("KR.modals()===0&&KR.screen()==='game'"), 'Escape closes a dialog');
    // focus stays inside an open dialog
    await p.click('Game menu'); const seen = []; for (let i = 0; i < 9; i++) { await p.key('Tab'); seen.push(await p.eval("document.activeElement===document.body||!!document.activeElement.closest('.veil')")); } ok(seen.every(Boolean), 'Tab leaves the open dialog', seen); await p.key('Escape');
    // a whole move without the mouse: e2-e4 on a fresh board
    await p.eval("Store.set().oops=false"); await p.eval(game('')); let i = 0; while (!/^a1/.test(await focus()) && i++ < 12) await p.key('Tab'); ok(/^a1, white rook/.test(await focus()), 'Tab reaches the board', await focus());
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp']) await p.key(k); ok(/^e2, white pawn/.test(await focus()), 'arrows walk over the board', await focus()); await p.key('Enter'); ok(await p.eval("document.querySelectorAll('.m-dot').length===2"), 'Enter picks the pawn'); await p.key('ArrowUp'); await p.key('ArrowUp'); await p.key(' '); ok(await p.eval("KR.view().game.uciMoves()[0]==='e2e4'"), 'Space moves it', await p.eval('KR.view().game.uciMoves()'));
    await p.eval("KR.home();KR.go('learn')"); const y = await p.eval("document.getElementById('app').scrollTop"); await p.key('End'); await p.sleep(400); ok(await p.eval("document.getElementById('app').scrollTop") > y, 'End scrolls the page'); ok(!p.errors.length, 'no errors', p.errors); await p.close();
  },
  async mouse() {
    const p = await open({ pc: true, w: 1366, h: 650, scale: 1 }); await p.start('Asha'); await p.eval("Store.set().oops=false");
    for (const [w, h, least] of [[1366, 650, 500], [1366, 600, 440], [1280, 720, 560], [1920, 950, 780], [900, 700, 480]]) { await p.size(w, h, 1); await p.eval(game('')); await p.sleep(60); const b = await p.eval("(()=>{const r=document.querySelector('.board').getBoundingClientRect();return[Math.round(r.width),r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight]})()"); ok(b[0] >= least && b[1], 'the board fills a ' + w + 'x' + h + ' window', b); }
    await p.size(1366, 650, 1); await p.eval(game(''));
    // double clicks
    let q = await p.sq('e2'); await p.mouse(q.x, q.y, { count: 2 }); ok(await p.eval("document.querySelectorAll('.m-dot').length===2"), 'a double click on a piece keeps it picked');
    q = await named(p, 'Game menu'); await p.mouse(q.x, q.y, { count: 2 }); ok(await p.eval('KR.modals()===1'), 'a double click opens the menu and leaves it open'); await p.key('Escape'); await p.eval('KR.home()'); await p.sleep(600);
    q = await named(p, 'Puzzles'); await p.mouse(q.x, q.y, { count: 2 }); ok(await p.eval("KR.screen()==='puzzles'"), 'a double click on Puzzles opens Puzzles only', await p.eval('KR.screen()'));
    await p.eval("KR.home();KR.go('lesson',0)"); await p.sleep(600); q = await named(p, 'Next'); await p.mouse(q.x, q.y, { count: 2 }); ok(await p.eval('KR.view().state().step===1'), 'a double click on Next skips a page');
    // a text selection that ends beside the box does not close it; a click there does
    await p.eval('KR.home()'); await p.click(RIBBON.start); const f = await mid(p, '.box input'); await p.mouseDrag(f, { x: 60, y: 60 }); ok(await p.eval('KR.modals()===1'), 'selecting text closes the dialog'); await p.sleep(600); await p.mouse(60, 60); ok(await p.eval('KR.modals()===0'), 'a click beside the box closes it');
    // drag: may leave the board and comes back; a lost release drops the piece
    await p.eval(game('')); const a = await p.sq('g1'); let out; await p.mouseDrag(a, { x: a.x + 30, y: 640 }, { hold: async () => { out = await p.eval("getComputedStyle(document.querySelector('.board')).overflow"); } }); ok(out === 'visible' && await p.eval("KR.view().game.moves.length===0&&!document.querySelector('.pc.drag')"), 'a piece dragged off the board', out);
    await p.mouseDrag(a, await p.sq('f3')); ok(await p.eval("KR.view().game.uciMoves()[0]==='g1f3'"), 'a move by dragging');
    await p.eval(game('')); await p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1 }); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x - 60, y: a.y - 60, button: 'left', buttons: 1 }); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x - 90, y: a.y - 90, button: 'none', buttons: 0 }); ok(await p.eval("!document.querySelector('.pc.drag')"), 'a piece sticks to the pointer after a lost release'); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 5, y: 5, button: 'left', buttons: 0, clickCount: 1 });
    // the list of moves turns with the wheel
    await p.eval(game(Array.from({ length: 12 }, () => 'g1f3 g8f6 f3g1 f6g8 b1c3 b8c6 c3b1 c6b8 a2a3 a7a6 h2h3 h7h6'.split(' ')).slice(0, 1).flat().concat('b2b3 b7b6 g2g3 g7g6 c2c3 c7c6 d2d3 d7d6 e2e3 e7e6 f2f3 f7f6'.split(' ')).join(' '), { mode: 'two' })); const m = await mid(p, '.moves'), x0 = await p.eval("document.querySelector('.moves').scrollLeft"); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: m.x, y: m.y, deltaX: 0, deltaY: -200 }); await p.sleep(250); ok(x0 > 0 && await p.eval("document.querySelector('.moves').scrollLeft") < x0, 'the wheel shows earlier moves', x0);
    ok(!p.errors.length, 'no errors', p.errors); await p.close();
  },
  async website() {
    // as GitHub Pages would serve it: below a folder, over http
    const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' }, missing = [];
    const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Chess_Kadanarangam\//, '').replace(/^$/, 'index.html')); if (!q.url.startsWith('/Chess_Kadanarangam/') || !f.startsWith(WWW) || !fs.existsSync(f)) { missing.push(q.url); r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
    await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/Chess_Kadanarangam/`, p = await open({ pc: true, w: 1280, h: 720, scale: 1 });
    await p.load(url); await p.eval("document.getElementById('pname').value='Asha'"); await p.click('Start'); await p.until("KR.screen()==='home'"); await p.eval("Store.set().oops=false"); await p.eval(game('')); await p.mouseDrag(await p.sq('e2'), await p.sq('e4')); await p.until('KR.view().game.moves.length===2', 9000); ok(await p.eval("Engine.mode()==='worker'"), 'the computer player runs in the background');
    ok(!missing.length && p.requests.every(u => u.startsWith(url) || /^(data|blob):/.test(u)), 'missing files or outside requests', [missing, p.requests.filter(u => !u.startsWith(url)).slice(0, 5)]);
    // the browser's own Back: closes a dialog, then goes back one screen at a time, and never leaves from inside
    const back = async () => { await p.eval('history.back()'); await p.sleep(250); };
    await p.eval("KR.home()"); await p.click('Puzzles'); await p.click('Mate in 1'); await back(); ok(await p.eval("KR.screen()==='puzzles'"), 'browser Back goes back one screen', await p.eval('KR.screen()')); await back(); ok(await p.eval("KR.screen()==='home'"), 'then home'); await p.click('Carry on playing'); await p.click('Game menu'); await back(); ok(await p.eval("KR.screen()==='game'&&KR.modals()===0"), 'browser Back closes a dialog'); await back(); ok(await p.eval("KR.screen()==='home'"), 'and leaves the game screen'); await p.eval('location.reload()'); await p.sleep(400); await p.until('window.KR'); ok(await p.eval("KR.screen()==='players'&&!!Store.player().cur"), 'a refresh keeps the game');
    // two windows
    const { targetId } = await p.cdp('Target.createTarget', { url }), { sessionId } = await p.cdp('Target.attachToTarget', { targetId, flatten: false }).catch(() => ({})); void sessionId; await p.sleep(700);
    await p.eval(`(()=>{const f=JSON.parse(localStorage.getItem(Store.KEY));f.players[0].les={board:1,pawn:1};window.__other=JSON.stringify(f);const i=document.createElement('iframe');i.src='about:blank';document.body.appendChild(i);i.contentWindow.localStorage.setItem(Store.KEY,__other)})()`); await p.sleep(300);
    ok(/Open in two windows/.test(await p.text()), 'the other window is noticed', (await p.text()).slice(0, 80)); await p.eval("Store.set().sound=false;Store.save()"); ok(await p.eval('localStorage.getItem(Store.KEY)===__other'), 'nothing done elsewhere is written over'); await p.eval('KR.back()'); ok(await p.eval('KR.modals()===1'), 'the notice stays until answered'); await p.click('Play here'); ok(await p.eval("Object.keys(Store.player().les).length===2&&KR.modals()===0"), 'Play here goes on with the newest progress'); await p.eval('KR.home()'); await p.click('Learn'); ok(await p.eval("KR.screen()==='learn'"), 'and the game works'); await p.eval("Store.set().night=true;Store.save()"); ok(await p.eval("JSON.parse(localStorage.getItem(Store.KEY)).set.night===true"), 'and saves again');
    ok(!p.errors.length, 'no errors', p.errors); await p.close(); srv.close();
  },
  async nostorage() {
    for (const [what, before] of [['blocked', "Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})"], ['full', "Storage.prototype.setItem=function(){throw new Error('full')}"]]) {
      const p = await open({ pc: true, w: 1000, h: 700, scale: 1, before }); await p.load(PAGE); await p.key('A'); await p.key('Enter'); await p.sleep(200); ok(/Stars are not being saved/.test(await p.text()), 'storage ' + what + ': the player is told'); await p.click('OK'); await p.click('Learn'); await p.click('1. The board'); await p.click('Next'); ok(await p.eval('KR.view().state().step===1&&KR.modals()===0'), 'storage ' + what + ': told once, and it plays'); ok(!p.errors.length, 'no errors', p.errors); await p.close();
    }
  }
};
const only = process.argv[2];
Promise.all(Object.keys(J).filter(k => !only || k === only).map(async (k, i) => { await new Promise(r => setTimeout(r, i * 400)); try { await J[k](); } catch (e) { ok(false, k + ' stopped', String(e.stack).slice(0, 400)); } })).then(() => { console.log(`ui-pc: ${n - bad} of ${n} checks passed, ${Math.round((Date.now() - T0) / 1000)} s`); process.exit(bad ? 1 : 0); });

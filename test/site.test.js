/* The landing page (index.html in the top folder), served below a folder as GitHub Pages does.
 *   node test/site.test.js                                                    the files on this computer
 *   node test/site.test.js https://shiv-kt.github.io/Chess_Kadanarangam/      the live site */
const http = require('http'), fs = require('fs'), path = require('path'), { open } = require('./phone');
const ROOT = path.resolve(__dirname, '..'), LIVE = process.argv[2], BASE = '/Chess_Kadanarangam/', T0 = Date.now(); let n = 0, bad = 0;
const ok = (v, what, got) => { n++; if (!v) { bad++; console.log('FAIL ' + what + (got === undefined ? '' : ': ' + JSON.stringify(got))); } };
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', apk: 'application/vnd.android.package-archive' }, missing = [];
// GitHub is strict about capital letters in file names, Windows is not
const exact = u => { let d = ROOT; for (const s of u.split('/')) { if (!fs.statSync(d).isDirectory() || !fs.readdirSync(d).includes(s)) return null; d = path.join(d, s); } return fs.statSync(d).isFile() ? d : null; };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith(BASE) && exact(u.slice(BASE.length) || 'index.html'); if (!f) { missing.push(u); r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const read = f => fs.readFileSync(path.join(ROOT, f)), REL = /version: '([0-9.]+)', date: '(\d+)-(\d+)-(\d+)'/.exec(read('www/js/version.js'));
const words = s => s.replace(/\s+/g, ' ').trim();
// what the banner says and how it looks
const BANNER = `(()=>{const look=(s,ps)=>{const e=document.querySelector(s),c=getComputedStyle(e);return s+' '+ps.map(p=>c[p]).join(' | ')},F=['fontFamily','fontSize','fontWeight','color'];return{note:document.querySelector('.note').innerText,ribbon:document.querySelector('.ribbon').innerText,
  looks:[look('.note',F.concat('backgroundColor','borderTopWidth','borderTopColor','borderTopLeftRadius','textAlign','maxWidth')),look('.note b',F),look('.note li',F),look('.ribbon',F.concat('backgroundColor','display','justifyContent','minHeight')),look('.ribbon b',F),look('.ribbon em',F.concat('fontStyle')),look('.ribbon .gang',F.concat('marginLeft')),look('.ribbon .at',F),look('.ribbon i',F.concat('backgroundColor','width','borderTopLeftRadius')),look('.ribbon .ver',F)]}})()`;

async function page(url, o) {
  const p = await open(o); await p.cdp('Page.navigate', { url }); await p.until("document.readyState==='complete'&&document.querySelector('.ribbon .ver').textContent", 15000); await p.eval('document.fonts.ready.then(()=>1)'); return p;
}
const J = {
  // the banner must be the one the game shows
  async banner(url) {
    const p = await page(url, { pc: true, w: 1366, h: 950, scale: 1 }), site = await p.eval(BANNER);
    await p.load(url + 'www/index.html'); const game = await p.eval(BANNER);
    ok(words(site.note) === words(game.note), 'the card says the same as in the game', [words(site.note), words(game.note)]);
    ok(words(site.ribbon) === words(game.ribbon), 'the ribbon says the same as in the game', [words(site.ribbon), words(game.ribbon)]);
    site.looks.forEach((l, i) => ok(l === game.looks[i], 'looks the same as in the game', [l, game.looks[i]])); await p.close();
  },
  async content(url) {
    const p = await page(url, { pc: true, w: 1280, h: 720, scale: 1 }), t = words(await p.eval('document.body.innerText')), months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    ok(t.includes(`Version ${REL[1]} Released ${+REL[4]} ${months[REL[3] - 1]} ${REL[2]}`), 'version and release date beside the download', t.slice(0, 200));
    ok(t.includes('Made by a caring & conscious parent. Fully offline chess game. No ads, no purchases, no accounts, no tracking. This App has no internet permission, so Android itself stops it from going online.'), 'the note beside the download');
    ok(/to train for competitions/.test(t) && !/for children/i.test(t + await p.eval('document.title')), 'the line under the name');
    const links = await p.eval("[...document.querySelectorAll('a')].map(a=>[a.href,a.target,a.rel,a.download])");
    ok(links.length === 4, 'four links', links); const out = links.filter(l => !l[0].startsWith(url)).map(l => l[0]).sort();
    ok(out.join() === 'https://github.com/Shiv-KT/Chess_Kadanarangam,https://www.linkedin.com/in/shivtumma/', 'the links that leave the site', out);
    ok(links.every(l => l[1] !== '_blank' || /noopener/.test(l[2])), 'a new tab cannot reach back');
    const dl = links.find(l => l[3]) || ['']; ok(dl[3] === `Kadanarangam-${REL[1]}.apk`, 'name of the downloaded file', dl);
    const r = await fetch(dl[0]), b = Buffer.from(await r.arrayBuffer()); ok(r.status === 200 && b.equals(read('dist/Kadanarangam.apk')), 'the download is the APK in dist', [r.status, b.length]);
    ok(/package-archive/.test(r.headers.get('content-type')), 'phones know it is an app', r.headers.get('content-type'));
    // by keyboard: every link and the install steps can be reached, and the steps open
    const seen = []; for (let i = 0; i < 5; i++) { await p.key('Tab'); seen.push(await p.eval("document.activeElement.tagName+':'+document.activeElement.innerText.trim().slice(0,14)")); }
    ok(new Set(seen).size === 5 && seen.some(s => s.startsWith('SUMMARY')), 'Tab reaches everything', seen);
    await p.eval("document.querySelector('summary').click()"); ok(/Play Protect/.test(await p.eval('document.body.innerText')), 'the install steps open');
    ok(!p.errors.length, 'no errors', p.errors); ok(p.requests.every(u => u.startsWith(url) || /^(data|blob|about|edge|chrome):/.test(u)), 'nothing is loaded from elsewhere', p.requests.filter(u => !u.startsWith(url)).slice(0, 5)); await p.close();
  },
  async sizes(url) {
    const p = await page(url, { w: 375, h: 812, scale: 1 });
    for (const [w, h] of [[320, 568], [360, 740], [412, 915], [600, 960], [800, 1280], [740, 360], [915, 412]]) {
      await p.size(w, h, 1); await p.sleep(120);
      const s = await p.eval(`(()=>{const q=s=>document.querySelector(s).getBoundingClientRect(),r=q('.ribbon'),out=[...document.querySelectorAll('a,b,li,p,h1,h2')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.left<-1||b.right>innerWidth+1)}).length;scrollTo(0,1e6);const n=q('.note'),e=q('.ribbon');scrollTo(0,0);return{wide:document.documentElement.scrollWidth-innerWidth,out,shown:r.top>=0&&r.bottom<=innerHeight+1,clear:n.bottom<=e.top+1&&n.top>=0,button:Math.min(q('.btn.green').height,q('.btn.orange').height)}})()`);
      ok(s.wide <= 0 && !s.out, `fits ${w} x ${h}`, s); ok(s.shown, `the ribbon is in view on ${w} x ${h}`, s); ok(s.clear, `the card is not covered on ${w} x ${h}`, s); ok(s.button >= 48, `large buttons on ${w} x ${h}`, s);
    }
    ok(!p.errors.length, 'no errors', p.errors); await p.close();
  },
  // on a computer: two boxes side by side, one shared bar below them, the banner at the bottom, and nothing to scroll
  async computer(url) {
    const p = await page(url, { pc: true, w: 1280, h: 720, scale: 1 });
    for (const [w, h] of [[768, 1024], [1024, 700], [1280, 632], [1366, 641], [1456, 826], [1920, 953], [2560, 1300]]) for (const open of [false, true]) {
      await p.size(w, h, 1); await p.eval("document.querySelector('details').open=" + open); await p.sleep(100);
      const s = await p.eval("(()=>{const r=e=>e.getBoundingClientRect(),q=s=>r(document.querySelector(s)),b=[...document.querySelectorAll('.sheet')].map(r),d=document.documentElement,st=q('.steps');return{tall:d.scrollHeight-innerHeight,wide:d.scrollWidth-innerWidth,top:b.length===3&&Math.abs(b[0].top-b[1].top)<1&&b[1].left>=b[0].right,below:b[2].top>=b[0].bottom&&Math.abs(b[2].left-b[0].left)<1&&Math.abs(b[2].right-b[1].right)<1,cut:[...document.querySelectorAll('.sheet *')].filter(e=>{const x=r(e),o=r(e.closest('.sheet'));return !e.closest('.steps')&&x.width&&(x.right>o.right+1||x.bottom>o.bottom+1)}).length,card:q('.note').top>=b[2].bottom&&q('.note').bottom<=q('.ribbon').top+1,end:Math.abs(q('.ribbon').bottom-innerHeight)<1,steps:st.top>=0&&st.bottom<=innerHeight}})()");
      const on = `${w} x ${h}${open ? ' with the install steps open' : ''}`;
      ok(s.tall <= 0 && s.wide <= 0, 'no scrolling on ' + on, s); ok(s.top && s.below && !s.cut, 'two boxes and the shared bar on ' + on, s); ok(s.card && s.end, 'the banner at the bottom on ' + on, s); if (open) ok(s.steps, 'the steps are in view on ' + on, s);
    }
    ok(!p.errors.length, 'no errors', p.errors); await p.close();
  },
  // from the landing page into the game, play a move, and back
  async play(url) {
    const p = await page(url, { w: 375, h: 812, scale: 1 }); await p.eval("document.querySelector('.btn.orange').click()"); await p.until("location.pathname.endsWith('/www/index.html')&&document.readyState==='complete'&&window.KR", 15000);
    await p.eval("document.getElementById('pname').value='Asha'"); await p.click('Start'); await p.until("KR.screen()==='home'"); await p.eval('Store.set().oops=false');
    await p.eval("(()=>{const c={mode:'cpu',level:2,human:1,start:ChessCore.START_FEN,kind:'normal',moves:[],hints:0,undos:0,date:'2026-12-31',clock:null,left:null,names:{w:'Asha',b:'Bunny'}};Store.player().cur=c;Store.save();KR.home();KR.go('game',c)})()");
    await p.move('e2', 'e4'); await p.until('KR.view().game.moves.length===2', 12000); ok(true, 'a move is played and answered');
    await p.cdp('Page.navigate', { url }); await p.until("document.readyState==='complete'&&document.querySelector('.ribbon .ver')", 15000); await p.eval("document.querySelector('.btn.orange').click()"); await p.until("document.readyState==='complete'&&window.KR&&Store.player()", 15000);
    ok(await p.eval("Store.player().name==='Asha'&&Store.player().cur.moves.length===2"), 'the player and the game are still there'); ok(!p.errors.length, 'no errors', p.errors); await p.close();
  }
};
(async () => {
  if (!LIVE) await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = LIVE || `http://127.0.0.1:${srv.address().port}${BASE}`;
  const limit = () => new Promise((r, j) => setTimeout(() => j(new Error('no answer from the browser for 60 seconds')), 60000).unref());
  await Promise.all(Object.keys(J).map(k => Promise.race([J[k](url), limit()]).catch(e => ok(false, k + ' stopped', String(e.message || e).slice(0, 300)))));
  ok(!missing.length, 'missing files', missing); srv.close();
  console.log(`site: ${n - bad} of ${n} checks passed${LIVE ? ' on ' + LIVE : ''}, ${Math.round((Date.now() - T0) / 1000)} s`); process.exit(bad ? 1 : 0);
})();

/* Saved data, players, settings, screen sizes, accessibility, rough handling.
 *   node test/ui-shell.test.js            all parts, three phones at a time
 *   node test/ui-shell.test.js saves tap  only the named parts
 */
const { open } = require('./phone'), C = require('../www/js/core.js'), RIBBON = require('../www/js/words.js');
const MADE = RIBBON.start + ' ' + RIBBON.gang + ' ' + RIBBON.names;
const KEY = 'kadanarangam.v1', only = process.argv.slice(2), fails = []; let count = 0, part = '';
const ok = (c, name, extra) => { count++; if (!c) fails.push(name + (extra === undefined ? '' : ': ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); return c; };
const J = JSON.stringify;

// ---- building saves ----
function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function moves(seed, n) { const r = rnd(seed), g = new C.Game(C.START_FEN); while (g.moves.length < n && !g.outcome()) { const l = g.pos.legal(); g.play(l[Math.floor(r() * l.length)]); } return g.uciMoves(); }
const rec = (seed, n, o) => Object.assign({ mode: 'cpu', level: 1 + seed % 8, human: 1, start: C.START_FEN, moves: moves(seed, n), kind: 'normal', result: '1-0', reason: 'resign', winner: 1, date: '2026-12-01', hints: 0, undos: 0, names: { w: 'Asha', b: 'Fox' }, clock: null, left: null }, o);
const cur = o => Object.assign({ mode: 'cpu', level: 3, human: 1, start: C.START_FEN, moves: [], kind: 'normal', clock: null, left: null, names: { w: 'Asha', b: 'Kitten' }, hints: 0, undos: 0, date: '2026-12-31' }, o);
const pl = (i, o) => Object.assign({ id: 'p' + i, name: 'Player ' + i, face: '🐼', puz: {}, les: {}, wins: {}, stats: { played: 0, won: 0, drawn: 0, lost: 0, two: 0 }, games: [], cur: null, badges: {} }, o);
const save = (players, set, o) => Object.assign({ v: 1, active: players[0] ? players[0].id : '', players, set: set || {} }, o);

// Days as the game writes them. ago(2) is two months ago, ago(2, 1) the day after that.
const iso = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
const ago = (m, more) => { const t = new Date(), y = t.getFullYear(), k = t.getMonth() - m, last = new Date(y, k + 1, 0).getDate(); return iso(new Date(y, k, Math.min(t.getDate(), last) + (more || 0), 12)); };
const ASKED = 'kadanarangam.update';

// ---- driving ----
async function pre(ph, source, then) { const { identifier } = await ph.cdp('Page.addScriptToEvaluateOnNewDocument', { source }); try { return await then(); } finally { await ph.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier }); } }
// Open the app on this saved data. A save made by the page while it closes must not win, so it is written as the new page starts.
const seed = (ph, data, extra) => pre(ph, `try{${data === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}',${J(typeof data === 'string' ? data : J(data))})`}}catch(e){}` + (extra || ''), async () => { await ph.load(); await ph.eval("KR.screen()==='players'&&KR.home()"); });
const errorsSince = (ph, n) => ph.errors.slice(n).map(e => e.split('\n').slice(0, 2).join(' '));
const go = (ph, name, arg) => ph.eval(`(()=>{while(KR.modals())KR.back();KR.home();${name === 'home' ? '' : `KR.go('${name}',${J(arg === undefined ? null : arg)})`}})()`);
const press = async (ph, p, ms) => { await ph.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await ph.sleep(ms); await ph.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await ph.sleep(50); };
const sum = ph => ph.eval("(()=>{const m=document.querySelector('.box p').textContent.match(/(\\d+) × (\\d+)/);return m[1]*m[2]})()");
const type = async (ph, sel, text) => { await ph.eval(`(()=>{const e=document.querySelector(${J(sel)});e.focus();e.value='';})()`); if (text) await ph.cdp('Input.insertText', { text }); };
const stored = ph => ph.eval(`JSON.parse(localStorage.getItem('${KEY}'))`);
const title = ph => ph.eval("(document.querySelector('.veil:last-of-type h2')||{}).textContent||''");

const parts = {
  // The start pages fit one screen without scrolling, with the maker's ribbon in view and no words cut off.
  async onescreen(ph) {
    const names = ['Ruth', 'Christophermax', 'Ben', 'Ana', 'Muhammad Ahmad', 'अनन्या शर्मा'], n = k => Array.from({ length: k }, (_, i) => pl(i + 1, { name: names[i] })), stars = Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['m1' + i, 3]));
    const PHONE = `window.Native={load:function(k){return k==='${KEY}'?localStorage.getItem(k):'${ago(0)}'},save:function(k,v){localStorage.setItem(k,v)},buzz:function(){},awake:function(){},night:function(){}};`; // the app's note has one line more than the browser's
    const pages = [['first start', null], ['one player', n(1)], ['five players', n(5)], ['six players', n(6)], ['another player', n(2), 2], ['menu', n(1), 1], ['menu with a game', [pl(1, { puz: stars, cur: cur({ level: 9, moves: ['e2e4', 'e7e5'], names: { w: 'Ruth', b: 'Elephant' } }) })], 1]];
    for (const [t, players, menu] of pages) {
      await ph.size(360, 668, 1); await pre(ph, `try{${players ? `localStorage.setItem('${KEY}',${J(J(save(players)))})` : `localStorage.removeItem('${KEY}')`}}catch(e){}` + PHONE, () => ph.load()); if (menu === 1) await ph.eval('KR.home()'); if (menu === 2) await ph.click('Add a player');
      ok(await ph.eval('KR.screen()') === (menu === 2 ? 'player' : menu ? 'home' : players ? 'players' : 'player'), t + ': the right page');
      for (const [w, h] of [[320, 480], [320, 568], [360, 568], [360, 640], [360, 668], [360, 740], [384, 700], [412, 780], [412, 915], [600, 960], [768, 1024], [568, 320], [640, 312], [740, 360], [915, 364], [1024, 768], [1366, 650]]) {
        await ph.size(w, h, 1); await ph.sleep(30);
        const bad = await ph.eval(`(()=>{const a=document.getElementById('app'),bad=[],r=(document.querySelector('.ribbon')||a).getBoundingClientRect();if(a.scrollHeight>a.clientHeight)bad.push('scrolls '+(a.scrollHeight-a.clientHeight));if(!document.querySelector('.ribbon')||r.top<0||r.bottom>innerHeight+.5)bad.push('ribbon not in view');
          a.querySelectorAll('button,input').forEach(e=>{const q=e.getBoundingClientRect();if(q.width<43.5||q.height<43.5)bad.push('small '+e.textContent.slice(0,14)+' '+Math.round(q.width)+'x'+Math.round(q.height));if(q.bottom>r.top+.5&&!e.classList.contains('ribbon'))bad.push('under the ribbon '+e.textContent.slice(0,14));});
          const words=[...a.querySelectorAll('.logo span,.who-is,label,.lab,input')].map(e=>{const g=document.createRange();g.selectNodeContents(e);return [e,e.matches('input')?e.getBoundingClientRect():g.getBoundingClientRect()]}).filter(x=>x[1].width);
          if(!words.some(x=>x[0].lang==='te'&&x[0].textContent==='కదనరంగం')||!words.some(x=>x[0].className==='en'))bad.push('a name is missing');words.forEach(([e,s])=>{if(s.left<-.5||s.right>innerWidth+.5)bad.push('wider than the screen '+e.textContent)});
          const nt=a.querySelector('.note'),nq=nt&&nt.getBoundingClientRect();if(!nt!==!document.querySelector('.welcome'))bad.push('note on the wrong page');if(nq&&nq.height){if(nq.bottom>r.top+.5)bad.push('note under the ribbon');a.querySelectorAll('button:not(.ribbon)').forEach(e=>{const q=e.getBoundingClientRect();if(q.bottom>nq.top&&q.left<nq.right)bad.push('note covers '+e.textContent.slice(0,14))});nt.querySelectorAll('b,li').forEach(e=>{const s=e.getBoundingClientRect();if(s.width&&(s.height>26||s.left<nq.left||s.right>nq.right))bad.push('note words cut '+e.textContent)})}
          if(!a.querySelector('[aria-label=Settings]'))bad.push('no settings');a.querySelectorAll('.round').forEach(c=>{const q=c.getBoundingClientRect();words.forEach(([e,s])=>{if(s.left<q.right&&s.right>q.left&&s.top<q.bottom-3&&s.bottom>q.top)bad.push(c.getAttribute('aria-label')+' covers '+(e.textContent||'the name box'))})});
          a.querySelectorAll('.row,.card').forEach(b=>{const q=b.getBoundingClientRect();b.querySelectorAll('b,small,.em').forEach(e=>{const g=document.createRange();g.selectNodeContents(e);const pic=e.classList.contains('em'),s=pic?g.getBoundingClientRect():e.getBoundingClientRect();if(s.width&&(s.top<q.top+2||s.bottom>q.bottom-2||s.left<q.left+2||s.right>q.right-2||!pic&&e.scrollWidth>e.clientWidth+1))bad.push('cut '+e.textContent.slice(0,14));if(pic&&s.right>e.nextElementSibling.getBoundingClientRect().left)bad.push('picture on the words '+e.textContent);});});return bad})()`);
        ok(!bad.length, `${t} on one screen at ${w}x${h}`, bad.slice(0, 4));
      }
    }
    // the version and release date are in the ribbon and at the end of the settings
    await ph.size(360, 668, 1); await seed(ph, save([pl(1)])); const ver = await ph.eval("[RELEASE.version,document.querySelector('.ribbon .ver').textContent]"); ok(new RegExp('^V ' + ver[0].replace(/\./g, '\\.') + ' \\| \\d+ [A-Z][a-z]{2} \\d{4}$').test(ver[1]), 'version and date in the ribbon', ver);
    await go(ph, 'settings'); ok(await ph.eval("document.querySelector('.pick + .ver').textContent") === ver[1].replace(' | ', ' | released '), 'version and date in the settings');
    // who made it: the whole note in the settings and on a page with room, less of it with every player after the third. Only the app says that Android stops it
    const WHO = 'Made by a caring & conscious parent.', TICKS = ['Fully offline chess game', 'No ads', 'No purchases', 'No accounts', 'No tracking'], NET = 'This App has no internet permission, so Android itself stops it from going online.', note = () => ph.eval("(()=>{const n=document.querySelector('.note'),s=e=>!!e&&e.getBoundingClientRect().height>0,l=[...n.querySelectorAll('li')].filter(s),t=n.querySelector('.net');return [s(n)?n.querySelector('b').textContent:'',l.map(e=>e.textContent),s(t)?t.textContent:'']})()");
    for (const [where, extra, last] of [['browser', '', ''], ['app', PHONE, NET]]) {
      await ph.size(360, 740, 1); await seed(ph, save([pl(1)]), extra); await go(ph, 'settings'); ok(J(await note()) === J([WHO, TICKS, last]), where + ': the whole note in the settings', await note()); ok(await ph.eval("/needs? a grown-up's answer first/.test(document.body.innerText)&&/" + (last ? 'nothing can leave this phone' : 'sends nothing anywhere') + "/.test(document.body.innerText)"), where + ': and the words below it');
      for (const [k, want] of [[0, [WHO, TICKS, last]], [3, [WHO, TICKS, last]], [4, [WHO, TICKS, '']], [6, [WHO, [], '']]]) { await seed(ph, k ? save(n(k)) : null, extra); if (k) await ph.eval('KR.back()'); const got = await note(); ok(J(got) === J(want), `${where}: the note with ${k} players`, got); }
    }
    await ph.size(412, 915, 1); await ph.until("document.querySelector('.by0')", 2000).catch(() => 0); ok(J(await note()) === J([WHO, TICKS, NET]), 'a tall screen has room for all of it with six players'); const shown = yes => ph.until("KR.screen()==='players'&&(document.querySelector('.note').getBoundingClientRect().height>0)===" + yes, 2000).then(() => true, () => false); // the page hears of a new size a moment later
    await ph.size(360, 400, 1); ok(await shown(false), 'no note when a keyboard or a tiny screen takes the room'); await ph.size(360, 740, 1); ok(await shown(true), 'and it comes back');
    // the ribbon asks a grown-up on the start pages too, and a name half typed is not lost
    await ph.size(360, 668, 1); await seed(ph, save([pl(1)])); await go(ph, 'players'); await ph.click(MADE); ok(/Ask a grown-up/.test(await ph.text()), 'ribbon on Who is playing? asks first'); await ph.click('Cancel'); ok(await ph.eval("KR.screen()==='players'&&KR.modals()===0"), 'and stays there');
    await seed(ph, null); await type(ph, '#pname', 'Ruth'); await ph.click(MADE); await ph.click('Cancel'); ok(await ph.eval("KR.screen()==='player'&&document.getElementById('pname').value==='Ruth'"), 'ribbon on the first page keeps the name typed'); await ph.click('Start'); ok(await ph.eval("KR.screen()==='home'&&Store.player().name==='Ruth'"), 'and Start still works');
    // settings are there before anyone is chosen, and lead back to the same page
    await seed(ph, null); await type(ph, '#pname', 'Ruth'); await ph.click('🐸'); await ph.click('Settings'); ok(await ph.eval("KR.screen()==='settings'"), 'settings on the first page'); await ph.click('Night colours'); await ph.click('Back'); ok(await ph.eval("KR.screen()==='player'&&document.getElementById('pname').value==='Ruth'&&document.querySelector('.face.on').textContent==='🐸'&&Store.set().night"), 'the name and face are still there after a look at the settings'); await ph.click('Start'); ok(await ph.eval("Store.player().name==='Ruth'&&Store.player().face==='🐸'"), 'and they are the ones used');
    await seed(ph, save([pl(1, { name: 'Ana' })])); await ph.eval('KR.back()'); await ph.click('Settings'); ok(await ph.eval("KR.screen()==='settings'&&KR.back()&&KR.screen()==='players'"), 'settings on Who is playing? and back');
    // the greeting stays, on the start page and for every new player
    ok(/Welcome to\s+Kadanarangam/.test(await ph.text()), 'Who is playing? greets too', (await ph.text()).slice(0, 60)); await ph.click('Add a player'); ok(/Welcome to\s+Kadanarangam/.test(await ph.text()) && /Start/.test(await ph.text()), 'another player gets the welcome page'); await ph.click('Back'); ok(await ph.eval("KR.screen()==='players'&&Store.data().players.length===1"), 'Back from it adds nobody'); await ph.click('Edit'); ok(/Edit player/.test(await ph.text()) && await ph.eval("document.getElementById('pname').value==='Ana'"), 'Edit keeps its own page');
  },
  // First run, names, six players, switching, deleting, erasing.
  async players(ph) {
    const names = [['', /^Player 1$/], ['   ', /^Player 1$/], ['Abcdefghijklmnopqrst', /^Abcdefghijklmn$/], ['🦄🐯 Zoë', /^🦄🐯 Zoë$/], [`O'Neil "Q" \\`, /^O'Neil "Q" \\$/], ['<b>hi</b>', /^b?.*hi.*$/], ['<img src=x>', /^[^<>]*$/], ['&lt;i&gt;', /^&lt;i&gt;$/], ['अनन्या शर्मा', /^अनन्या शर्मा$/], ['عبد الرحمن', /^عبد الرحمن$/]];
    for (const [typed, want] of names) {
      await seed(ph, null); ok(await ph.eval("KR.screen()==='player'&&!KR.back()"), 'first run asks for a name and Back leaves the app');
      await type(ph, '#pname', typed); await ph.click('Start'); await ph.until("KR.screen()==='home'").catch(async e => { throw new Error('Start did nothing for name ' + J(typed) + ' ' + J(await ph.eval("[document.querySelector('#pname').value,document.activeElement.id,innerHeight,document.hidden]")) + J(ph.errors)); });
      const n = await ph.eval('Store.player().name'); ok(want.test(n) && n.length <= 14, 'name typed ' + J(typed), n);
      for (const s of ['home', 'players', 'setup2']) { await go(ph, s); ok(await ph.eval(`(()=>{const n=Store.player().name,a=document.getElementById('app');return !a.querySelector('img,script,i b,b b,b i')&&(a.innerText.includes(n)||[...a.querySelectorAll('input')].some(i=>i.value===n))})()`), `name ${J(typed)} shown as plain text on ${s}`); }
      ok(await ph.eval('Store.load(),Store.player().name') === n, 'name is saved ' + J(typed));
    }
    await ph.size(320, 568, 1); await seed(ph, save([pl(1, { name: 'Christophermax', puz: Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['m1' + i, 3])) })])); ok(await ph.eval("document.querySelector('[aria-label=Settings]').getBoundingClientRect().right<=innerWidth"), '320x568: a long name and 150 stars leave Settings on the screen', await ph.eval("document.querySelector('[aria-label=Settings]').getBoundingClientRect().right")); await ph.size(360, 740, 1);
    await seed(ph, save([pl(1)]));
    // six at most
    for (let i = 2; i <= 6; i++) { await go(ph, 'players'); await ph.click('Add a player'); await type(ph, '#pname', 'Kid ' + i); await ph.click('Start'); await ph.until("KR.screen()==='home'"); }
    await go(ph, 'players'); ok(await ph.eval("document.querySelectorAll('.row').length===6&&!/Add a player/.test(document.body.innerText)"), 'six players, then no Add button');
    ok(await ph.eval("Store.addPlayer('x','x')===null&&Store.data().players.length===6"), 'a seventh player is refused');
    // progress stays with its owner
    await seed(ph, save([pl(1, { name: 'Ana' }), pl(2, { name: 'Ben', puz: { m10: 2 }, games: [rec(1, 8)] })]));
    await go(ph, 'puzzle', ['m1', 0]); const z = await ph.eval('KR.view().puzzle[1]'); await ph.dragMove(z.slice(0, 2), z.slice(2, 4)); await ph.until('KR.view().state().solved'); await ph.sleep(900);
    await go(ph, 'players'); await ph.click('Ben'); await ph.until("KR.screen()==='home'"); ok(await ph.eval("Store.player().name==='Ben'&&Store.stars(Store.player())===2&&/Ben/.test(document.body.innerText)"), 'switching shows the other player with their own stars');
    await ph.load(); ok(await ph.eval("KR.screen()==='players'&&document.querySelectorAll('.row').length===2&&/Who is playing/.test(document.body.innerText)"), 'the app always opens with Who is playing?', await ph.text()); await ph.click('Ana'); ok(await ph.eval("KR.screen()==='home'&&Store.player().name==='Ana'"), 'a tap on a name opens that player'); for (const s of ['learn', 'puzzles', 'arena', 'settings', 'stars']) { await go(ph, s); ok(await ph.eval("KR.back()&&KR.screen()==='home'"), 'Back from ' + s + ' leads to the player\'s page'); } ok(await ph.eval("KR.back()&&KR.screen()==='players'"), 'and from there to the start page'); ok(await ph.eval("!KR.back()&&KR.screen()==='players'"), 'only the start page lets Back leave the app'); await ph.click('Ben'); await ph.eval("document.querySelector('.me').click()"); ok(await ph.eval("KR.screen()==='players'&&!KR.back()"), 'the name at the top leads there too'); await ph.click('Ben');
    ok(await ph.eval("Store.player().name==='Ben'&&Store.data().players[0].puz.m10===3&&Store.data().players[0].games.length===0&&Store.data().players[1].games.length===1"), 'each player keeps their own stars and games after a restart');
    // the maker's ribbon: only a grown-up gets out of the game, and only to that one page
    await ph.eval("window.__out=[];window.open=function(u){__out.push(u)};window.scrollTo(0,0)"); await go(ph, 'home');
    await ph.click(MADE); ok(/LinkedIn, outside the game/.test(await ph.text()) && await ph.eval("document.querySelector('.home').scrollTop===0"), 'the ribbon asks first and the home screen stays in place');
    await type(ph, '.box input', '1'); await ph.click('OK'); await ph.click('OK'); await ph.click(MADE); await ph.click('Cancel'); ok(await ph.eval('__out.length===0'), 'a wrong answer or Cancel opens nothing');
    await ph.click(MADE); let sm = await sum(ph); await type(ph, '.box input', String(sm)); await ph.click('OK'); ok(await ph.eval("__out.join()==='https://www.linkedin.com/in/shivtumma/'"), 'the right answer opens the page', await ph.eval('__out'));
    await ph.eval("window.Native={author:function(){__out.push('phone')}}"); await ph.click(MADE); sm = await sum(ph); await type(ph, '.box input', String(sm)); await ph.click('OK'); ok(await ph.eval("__out[1]==='phone'&&__out.length===2"), 'in the app the phone opens it'); await ph.eval('delete window.Native');
    // where the stars came from
    await seed(ph, save([pl(1, { name: 'Ana' }), pl(2, { name: 'Ben', les: { rook: 1, bishop: 1 }, puz: { m10: 2, m13: 3, win45: 1 }, games: [rec(1, 8)] })], {}, { active: 'p2' }));
    const total = await ph.eval('Store.stars(Store.player())'); await ph.click(total + ' stars'); ok(await ph.eval("KR.screen()") === 'stars', 'tapping the stars opens the list');
    const rows = await ph.eval("[...document.querySelectorAll('.row')].map(r=>r.innerText.replace(/\\s+/g,' ').trim())"); ok(rows.length === 7 && rows.reduce((a, r) => a + +/★ ?(\d+)$/.exec(r)[1], 0) === total && /Lessons 2 of 23 finished ★ ?6$/.test(rows[0]) && /Mate in 1 2 of 120 puzzles solved ★ ?5$/.test(rows[1]) && /Win a piece 1 of 46 puzzles solved ★ ?1$/.test(rows[2]), 'the star list adds up to ' + total, rows);
    await ph.click('Win a piece'); ok(await ph.eval("KR.screen()==='puzzleset'&&document.querySelectorAll('.num')[45].querySelectorAll('.on').length===1"), 'a row opens its puzzles with their stars'); await ph.eval('KR.back()'); ok(await ph.eval("KR.screen()") === 'stars', 'Back returns to the star list');
    // progress saved in a browser under the old name moves over once
    const older = save([pl(1, { name: 'Early', puz: { m10: 3 } })]); await pre(ph, `if(!sessionStorage.moved){sessionStorage.moved=1;localStorage.clear();localStorage.setItem('littleknights.v1',${J(J(older))})}`, async () => { await ph.load(); ok(await ph.eval("Store.player().name==='Early'&&Store.stars(Store.player())===3"), 'progress under the old name is found'); await ph.eval('Store.save()'); });
    ok(await ph.eval(`!!localStorage.getItem('${KEY}')&&localStorage.getItem('littleknights.v1')===null`), 'and is moved to the new name'); await ph.load(); ok(await ph.eval("Store.player().name==='Early'"), 'and is still there after a restart'); await ph.eval('sessionStorage.clear()');
    await seed(ph, save([pl(1, { name: 'Ana' }), pl(2, { name: 'Ben', puz: { m10: 2 }, games: [rec(1, 8)] })], {}, { active: 'p2' }));
    // edit
    await go(ph, 'player', 'p2'); await type(ph, '#pname', ''); await ph.click('🐸'); await ph.click('Save'); ok(await ph.eval("Store.player().name==='Ben'&&Store.player().face==='🐸'"), 'edit: an empty name keeps the old one, the face changes');
    // delete behind the grown-up question
    const ask = async v => { await go(ph, 'player', 'p2'); await ph.click('Delete this player'); if (v !== null) { const a = await sum(ph); await type(ph, '.box input', v === 'right' ? String(a) : v); await ph.click('OK'); } else await ph.click('Cancel'); };
    await ask('1'); ok(/Not quite/.test(await title(ph)), 'a wrong sum is refused'); await ph.click('OK'); await ask(''); ok(/Not quite/.test(await title(ph)), 'an empty answer is refused');
    await ask(null); ok(await ph.eval('KR.modals()===0&&Store.data().players.length===2'), 'cancel keeps the player');
    await ask('right'); ok(/Delete Ben/.test(await title(ph)), 'the right sum asks once more'); await ph.click('Keep'); ok(await ph.eval('Store.data().players.length===2'), 'Keep keeps the player');
    await ask('right'); await ph.click('Delete'); ok(await ph.eval("Store.data().players.length===1&&Store.player().name==='Ana'&&KR.screen()==='players'"), 'Delete removes only that player');
    await go(ph, 'player', 'p1'); ok(!/Delete this/.test(await ph.text()), 'the last player cannot be deleted');
    await ph.eval("Store.set().theme='wood'"); await go(ph, 'settings'); await ph.click('Erase everything'); const a = await sum(ph); await type(ph, '.box input', String(a)); await ph.click('OK'); await ph.click('Erase');
    ok(await ph.eval("KR.screen()==='player'&&Store.data().players.length===0&&Store.set().theme==='meadow'"), 'erase everything starts afresh'); await ph.load(); ok(await ph.eval("KR.screen()==='player'"), 'still erased after a restart');
  },

  // Damaged and strange saves must open, on every screen, and keep what is good.
  async saves(ph) {
    const tour = `(async()=>{const bad=[],p=Store.player(),z=ms=>new Promise(r=>setTimeout(r,ms)),app=document.getElementById('app');if(!p)return bad;
      const g=async(n,a)=>{try{KR.go(n,a);await z(5);const t=app.innerText;if(!t.trim())bad.push(n+' blank');const m=t.match(/.{0,15}(undefined|NaN|\\[object|Infinity).{0,15}/);if(m)bad.push(n+' shows '+m[0]);}catch(e){bad.push(n+' stopped: '+e.message.slice(0,90));}while(KR.modals())KR.back();KR.home();};
      for(const n of ['players','setup','setup2','puzzles','learn','trophies','games','settings'])await g(n);await g('player',p.id);await g('puzzle',['m1',0]);await g('lesson',0);if(p.cur)await g('game',p.cur);for(const x of p.games.slice(0,2))await g('review',x);return bad;})()`;
    const T = async (name, data, want) => { const e0 = ph.errors.length; try { await seed(ph, data); if (want) ok(await ph.eval(want), 'save: ' + name + ' keeps what is good', want); const bad = await ph.eval(tour); ok(!bad.length, 'save: ' + name, bad); } catch (e) { ok(false, 'save: ' + name + ' does not open', e.message.split('\n')[0]); } const er = errorsSince(ph, e0); ok(!er.length, 'save: ' + name + ' page errors', er); };
    const good = pl(1, { puz: { m10: 3 }, les: { board: 1 }, games: [rec(1, 12)], cur: cur({ moves: ['e2e4', 'e7e5'] }) });
    for (const v of ['hello {', '', 'null', '5', '"x"', '[]', '{}', '{"players":5}', J(save([good])).slice(0, -30)]) await T(J(v).slice(0, 24), v, "KR.screen()==='player'");
    await T('bad players beside a good one', { players: [null, 5, 'x', [], good], active: 'p1' }, "Store.player().puz.m10===3&&Store.data().players.length===1");
    await T('wrong types everywhere', { v: 'x', active: 5, set: { sound: 'yes', night: 1, theme: 5, pieces: null, twoView: [] }, players: [{ id: 5, name: 7, face: 7, puz: [], les: 'x', wins: 5, stats: null, games: 'no', cur: 'no', badges: [1] }] }, "Store.player().name==='7'&&Store.set().theme==='meadow'");
    await T('unknown board and pieces', save([good], { theme: 'lava', pieces: 'gold', twoView: 'zz' }), 'Store.player().puz.m10===3');
    await T('board name with a space', save([good], { theme: 'my theme' }), 'Store.player().puz.m10===3');
    await T('illegal moves', save([pl(1, { cur: cur({ moves: ['e2e4', 'e7e5', 'e4e5', 'a1a1'] }), games: [rec(3, 20, { moves: ['zz', 'e2e4'] })] })]), "Store.player().cur.moves.join()==='e2e4,e7e5'");
    await T('unknown kind and level', save([pl(1, { cur: cur({ moves: ['e2e4'], kind: 'zzz', level: 99 }), games: [rec(1, 9, { level: -4, kind: null, reason: 'zzz', winner: 'x', date: 5, names: null })] })]), 'Store.player().cur.level===9');
    await T('impossible positions', save([pl(1, { cur: cur({ start: '8/8/8/8/8/8/8/8 w - - 0 1' }), games: [rec(1, 5, { start: 'x' }), rec(1, 5)] })]), 'Store.player().cur===null&&Store.player().games.length===1');
    await T('game already over', save([pl(1, { cur: cur({ moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'] }) })]));
    await T('huge numbers', save([pl(1, { puz: { m10: 1e300, m11: -5 }, stats: { played: 1e15, won: 1e21, drawn: -1, lost: 'x', two: 5 }, wins: { 1: 1e15 } })]), 'Store.stars(Store.player())===3');
    await T('70 games', save([pl(1, { games: Array.from({ length: 70 }, (_, i) => rec(i % 5, 20)) })]), 'Store.player().games.length===60');
    await T('from a later version', save([pl(1, { hat: 1, puz: { m10: 3 }, cur: cur({ mode: 'online' }), games: [rec(1, 9, { mode: 'online' }), rec(2, 9)], badges: { game1: '2026-01-01', newOne: '2027-01-01' }, les: { board: 1, newLesson: 1 } })], { theme: 'lava', other: 5 }, { v: 9, shop: {} }), 'Store.player().puz.m10===3&&Store.player().games.length===1&&Store.player().cur===null');
    // A clock without its extra-time field must not turn into NaN.
    await seed(ph, save([pl(1, { cur: cur({ mode: 'two', moves: ['e2e4', 'e7e5'], clock: { base: 300000 }, left: { w: 100000, b: 100000 } }) })])); await ph.eval("KR.go('game',Store.player().cur)"); await ph.sleep(80); await ph.dragMove('g1', 'f3'); await ph.sleep(80);
    ok(!/NaN/.test(await ph.text()), 'save: clock without extra time', (await ph.text()).match(/.*NaN.*/g));
    // The last friend chosen is still chosen after a restart.
    await seed(ph, save([pl(1)])); await go(ph, 'setup'); await ph.click('Fox'); await ph.click('Start'); await ph.until("KR.screen()==='game'"); await go(ph, 'setup'); const one = await ph.eval("document.querySelector('.friend.on b').textContent"); await ph.load(); await go(ph, 'setup');
    ok(one === 'Fox' && await ph.eval("document.querySelector('.friend.on b').textContent") === 'Fox', 'the last friend is remembered after a restart', await ph.eval("document.querySelector('.friend.on b').textContent"));
    // A full save (six players, sixty games each) still opens at once on a slow phone.
    const full = save([1, 2, 3, 4, 5, 6].map(i => pl(i, { games: Array.from({ length: 60 }, (_, k) => rec(i * 7 + k % 9, 90)) })));
    await seed(ph, full, "window.T0=performance.now();"); const ms = await ph.eval('(()=>{const t=performance.now();Store.load();return performance.now()-t})()'); LOG.push('full save opens in ' + Math.round(ms) + ' ms on this PC'); ok(ms < 400, 'a full save opens quickly (ms)', ms);
    // storage full
    await seed(ph, save([pl(1)]), "Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')};"); const e1 = ph.errors.length; await go(ph, 'puzzle', ['m1', 0]); const z = await ph.eval('KR.view().puzzle[1]'); await ph.dragMove(z.slice(0, 2), z.slice(2, 4)); await ph.sleep(150); ok(await ph.eval('KR.view().state().solved&&Store.save()===false') && ph.errors.length === e1, 'storage full: the game goes on', errorsSince(ph, e1));
  },

  // The Android side: slow, failing or empty.
  async bridge(ph) {
    const mk = body => `window.CALLS=[];window.Native={load:function(k){if(k==='${ASKED}')return '${ago(0)}';${body.load}},save:function(k,v){${body.save || "sessionStorage.setItem('n',v);"}CALLS.push('save')},buzz:function(k){${body.other || ''}CALLS.push('buzz '+k)},awake:function(b){${body.other || ''}CALLS.push('awake '+b)},night:function(b){${body.other || ''}CALLS.push('night '+b)}};`;
    const run = (code, then) => pre(ph, code, async () => { await ph.load(); return then(); });
    const e0 = ph.errors.length;
    await run(mk({ load: "return null;" }), async () => { ok(await ph.eval("KR.screen()==='player'"), 'bridge: nothing saved asks for a name'); await ph.click('Start'); await ph.until("KR.screen()==='home'"); ok(await ph.eval(`CALLS.includes('save')&&JSON.parse(sessionStorage.getItem('n')).players.length===1`), 'bridge: saves through the phone'); });
    await run(mk({ load: "throw new Error('no');", save: "throw new Error('no');", other: "throw new Error('no');" }), async () => { await ph.click('Start'); await ph.until("KR.screen()==='home'"); await go(ph, 'puzzle', ['m1', 0]); const z = await ph.eval('KR.view().puzzle[1]'); await ph.dragMove(z.slice(0, 2), z.slice(2, 4)); await ph.sleep(100); ok(await ph.eval('KR.view().state().solved'), 'bridge: a failing phone still plays'); });
    await run(mk({ load: "var t=Date.now();while(Date.now()-t<400);return sessionStorage.getItem('n');", save: "var t=Date.now();while(Date.now()-t<60);" }), async () => { await ph.until("KR.screen()==='players'"); ok(true, 'bridge: slow phone opens'); });
    await run(mk({ load: 'return ' + J(J(save([pl(1, { cur: cur() })], { night: true }))) + ';' }), async () => {
      ok(await ph.eval("CALLS.includes('night true')"), 'bridge: night colours are passed on'); await ph.eval('KR.home();CALLS.length=0'); await ph.click('Carry on playing'); await ph.sleep(50); ok(await ph.eval("CALLS.includes('awake true')"), 'bridge: screen kept on in a game');
      await ph.dragMove('e2', 'e4'); await ph.sleep(80); ok(await ph.eval("CALLS.some(c=>/^buzz/.test(c))"), 'bridge: a move buzzes'); await go(ph, 'home'); ok(await ph.eval("CALLS.filter(c=>/awake/.test(c)).pop()==='awake false'"), 'bridge: screen may sleep outside a game');
      await ph.eval("Store.set().awake=false;CALLS.length=0"); await go(ph, 'game', cur()); ok(await ph.eval("!CALLS.includes('awake true')"), 'bridge: keep-on setting off'); await ph.eval('KR.home()'); await go(ph, 'settings'); await ph.click('Vibration'); await ph.click('Keep the screen on'); ok(await ph.eval("Store.set().buzz===false&&Store.set().awake===true&&/nothing can leave this phone/.test(document.body.innerText)"), 'bridge: the app has the phone settings'); });
    ok(ph.errors.length === e0, 'bridge: no page errors', errorsSince(ph, e0));
  },

  // Once a month the app says how old it is and offers the website. It cannot look for a newer version itself.
  async update(ph) {
    const e0 = ph.errors.length, T = 'Time for an update?';
    // `built` is the day of this version, `last` the day of the last message ('kept': as it was), `players` null for a first start
    const start = (built, last, players, browser) => pre(ph, `try{${players === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}',${J(J(save(players || [pl(1), pl(2)])))})`}}catch(e){}
      ${last === 'kept' ? '' : last ? `sessionStorage.setItem('${ASKED}','${last}');` : `sessionStorage.removeItem('${ASKED}');`}window.OUT=[];
      Object.defineProperty(window,'RELEASE',{configurable:true,get:function(){return{version:'1.7',date:'${built}'}},set:function(){}});
      ${browser ? '' : `window.Native={load:function(k){return k==='${KEY}'?localStorage.getItem(k):sessionStorage.getItem(k)},save:function(k,v){(k==='${KEY}'?localStorage:sessionStorage).setItem(k,v)},buzz:function(){},awake:function(){},night:function(){},author:function(){OUT.push('author')},website:function(){OUT.push('website')}};`}`, () => ph.load());
    const asks = async () => await ph.eval('KR.modals()') === 1 && await title(ph) === T, kept = () => ph.eval(`sessionStorage.getItem('${ASKED}')`);
    for (const [what, built, last, yes] of [['a new version', ago(0), '', false], ['a day short of a month', ago(1, 1), '', false], ['one month old', ago(1), '', true], ['a year old', ago(12), '', true], ['a month after the last message', ago(3), ago(1), true], ['a day short of that', ago(3), ago(1, 1), false],
      ['the message was today', ago(3), ago(0), false], ['the last message is in the future', ago(3), ago(-2), true], ['the last day cannot be read', ago(3), 'x', true], ['the clock is before the day of the build', ago(-2), '', false]]) {
      await start(built, last); ok(await ph.eval("KR.screen()==='players'") && await asks() === yes, `update: ${what}: ${yes ? 'asks' : 'says nothing'}`, [built, last, await title(ph)]); if (yes) ok(await kept() === ago(0), `update: ${what}: today is remembered`, await kept());
    }
    await start(ago(1)); let t = await ph.eval("document.querySelector('.box').innerText"); ok(/This version is 1 month old\. A newer one may be ready\./.test(t) && /Players and stars stay when you install it over this one\./.test(t), 'update: the words for one month', t);
    await ph.click('Later'); ok(await ph.eval("KR.modals()===0&&KR.screen()==='players'&&OUT.length===0"), 'update: Later closes it'); await start(ago(1), 'kept'); ok(await ph.eval("KR.modals()===0&&KR.screen()==='players'") && await kept() === ago(0), 'update: and it is quiet at the next start');
    await start(ago(7)); t = await ph.eval("document.querySelector('.box').innerText"); ok(/This version is 7 months old\./.test(t), 'update: the real age', t); ok(await ph.eval("KR.back()&&KR.modals()===0&&KR.screen()==='players'"), 'update: Back closes it and stays in the game');
    // only a grown-up gets to the website, and only to that one place
    await start(ago(2)); await ph.click('Get it'); ok(/This opens the game's website, outside the game\. What is \d+ × \d+\?/.test(await ph.eval("document.querySelector('.box').innerText")) && await ph.eval('OUT.length===0'), 'update: Get it asks a grown-up first');
    await type(ph, '.box input', '1'); await ph.click('OK'); await ph.click('OK'); ok(await ph.eval('OUT.length===0&&KR.modals()===0'), 'update: a wrong answer opens nothing');
    await start(ago(2)); await ph.click('Get it'); await ph.click('Cancel'); ok(await ph.eval('OUT.length===0&&KR.modals()===0'), 'update: Cancel opens nothing');
    await start(ago(2)); await ph.click('Get it'); await type(ph, '.box input', String(await sum(ph))); await ph.click('OK'); ok(await ph.eval("OUT.join()==='website'&&KR.modals()===0"), 'update: the right answer opens the website', await ph.eval('OUT'));
    // not where it would be wrong or in the way
    await start(ago(5), '', null); ok(await ph.eval("KR.screen()==='player'&&KR.modals()===0"), 'update: not on the very first start'); await start(ago(5), '', undefined, true); ok(await ph.eval("KR.screen()==='players'&&KR.modals()===0"), 'update: not in a browser');
    const wake = () => ph.eval("document.dispatchEvent(new Event('visibilitychange'))"), forget = () => ph.eval(`sessionStorage.removeItem('${ASKED}')`);
    await start(ago(5)); await ph.click('Later'); await wake(); ok(await ph.eval('KR.modals()===0'), 'update: not twice when the app comes back'); await forget(); await ph.eval('KR.home()'); await wake(); ok(await ph.eval('KR.modals()===0'), 'update: not on a player\'s own page'); await ph.eval('KR.back()'); await wake(); ok(await asks(), 'update: an app left open asks on the start page');
    await wake(); ok(await ph.eval('KR.modals()===1'), 'update: one message at a time');
    for (const [w, h] of [[320, 480], [320, 568], [360, 640], [360, 740], [412, 915], [768, 1024], [568, 320], [640, 312], [915, 364], [1024, 768]]) { await ph.size(w, h, 1); await ph.sleep(40); const r = await ph.eval("(()=>{const q=document.querySelector('.box').getBoundingClientRect();return [q.left,q.top,innerWidth-q.right,innerHeight-q.bottom].map(Math.round).concat([...document.querySelectorAll('.box .btn')].map(b=>Math.round(b.getBoundingClientRect().height)))})()"); ok(r.slice(0, 4).every(x => x >= 0) && r.slice(4).every(x => x >= 44), `update: fits ${w}x${h}`, r); }
    await ph.size(360, 740, 1); await start(ago(0)); await go(ph, 'settings'); ok(await ph.eval("/cannot look for updates either, so it reminds you once a month\\. The only links, to its maker's page and its website, need a grown-up's answer first/.test(document.body.innerText)"), 'update: the settings say so');
    ok(ph.errors.length === e0, 'update: no page errors', errorsSince(ph, e0));
  },

  // Each switch does what it says, everywhere, and is still set after a restart.
  async settings(ph) {
    await seed(ph, save([pl(1, { games: [rec(1, 10)] })])); await go(ph, 'settings');
    const S = () => ph.eval('Store.set()'), before = await S(), sw = { 'Show where pieces': 'dots', 'Oops helper': 'oops', 'Danger lights': 'danger', 'Always promote': 'autoQueen', 'Sounds': 'sound', 'Animations': 'motion', 'Letters and numbers': 'coords', 'Night colours': 'night' };
    ok(await ph.eval("!/Vibration|Keep the screen on|this phone|works fully offline/.test(document.body.innerText)&&/in this browser only/.test(document.body.innerText)"), 'a browser is not offered, or told, what only the app can do');
    for (const t in sw) { await ph.click(t); ok((await S())[sw[t]] === !before[sw[t]] && await ph.eval(`[...document.querySelectorAll('.switch')].find(b=>b.innerText.trim().startsWith(${J(t)})).getAttribute('aria-checked')`) === String(!before[sw[t]]), 'setting ' + t + ' changes'); }
    await ph.eval("document.querySelector('[data-v=space]').click();document.querySelector('[data-v=letters]').click()"); const set1 = await S(); await ph.load(); ok(J(await S()) === J(set1), 'all settings survive a restart', await S());
    ok(set1.theme === 'space' && set1.pieces === 'letters', 'board and pieces chosen', set1);
    ok(await ph.eval("document.documentElement.getAttribute('data-night')==='1'&&getComputedStyle(document.body).backgroundColor==='rgb(27, 24, 64)'"), 'night colours are on after a restart');
    // off / on in every place with a board
    const g = cur({ mode: 'two', moves: [] }), places = [['game', g], ['puzzle', ['m1', 0]], ['lesson', 0], ['review', rec(1, 10)], ['settings']];
    for (const [n, a] of places) { await go(ph, n, a); await ph.sleep(30); const b = await ph.eval("(()=>{const b=document.querySelector('.board');return {theme:b.classList.contains('t-space'),letters:!!b.querySelector('.pc text'),coords:b.classList.contains('nocoords'),still:b.classList.contains('nomotion')}})()"); ok(b.theme && b.letters && b.coords && b.still, 'board, pieces, letters and animations apply in ' + n, b); }
    await go(ph, 'game', g); await ph.eval("document.querySelector('[data-s=\"20\"]').click()"); ok(await ph.eval("document.querySelectorAll('.m-dot').length===0&&!!document.querySelector('.m-sel')"), 'dots off in a game');
    await ph.eval("Store.set().dots=true;Store.set().motion=true;Store.set().coords=true;Store.set().danger=true"); await go(ph, 'game', cur({ mode: 'two', moves: ['e2e4', 'd7d5', 'b1c3', 'd5e4'] })); await ph.eval("document.querySelector('[data-s=\"34\"]').click()");
    ok(await ph.eval("document.querySelectorAll('.m-dot').length+document.querySelectorAll('.m-cap').length>3&&!document.querySelector('.nocoords')"), 'dots and letters on in a game');
    await go(ph, 'game', cur({ mode: 'two', moves: ['e2e4', 'd7d5'] })); ok(await ph.eval("document.querySelectorAll('.m-danger').length>0"), 'danger lights on'); await ph.eval('Store.set().danger=false'); await go(ph, 'game', cur({ mode: 'two', moves: ['e2e4', 'd7d5'] })); ok(await ph.eval("document.querySelectorAll('.m-danger').length===0"), 'danger lights off');
    const pr = cur({ mode: 'two', start: 'k7/7P/8/8/8/8/8/K7 w - - 0 1' }); await ph.eval('Store.set().autoQueen=true'); await go(ph, 'game', pr); await ph.dragMove('h7', 'h8'); ok(await ph.eval("KR.modals()===0&&KR.view().game.uciMoves()[0]==='h7h8q'"), 'always promote to a queen');
    await ph.eval('Store.set().autoQueen=false'); await go(ph, 'game', pr); await ph.dragMove('h7', 'h8'); ok(await ph.eval('KR.modals()===1'), 'otherwise ask');
    const bad = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6']; await ph.eval("Store.set().oops=true"); await go(ph, 'game', cur({ level: 1, moves: bad })); await ph.dragMove('h5', 'g6'); await ph.until('KR.modals()===1', 6000).catch(() => { }); ok(/Are you sure/.test(await title(ph)), 'oops helper on');
    await ph.eval("Store.set().oops=false;Store.set().motion=false"); await go(ph, 'game', cur({ level: 1, moves: bad })); await ph.dragMove('h5', 'g6'); await ph.until('KR.view().game.moves.length===8', 9000).catch(() => { }); ok(await ph.eval('KR.modals()===0&&KR.view().game.moves.length===8'), 'oops helper off');
    // changing settings during a game and coming back
    await go(ph, 'game', cur({ mode: 'two', moves: ['e2e4'] })); await ph.click('Game menu'); await ph.click('Settings'); await ph.click('Candy'); await ph.click('Back'); ok(await ph.eval("KR.screen()==='game'&&!!document.querySelector('.board.t-candy')&&KR.view().game.moves.length===1"), 'settings from the game menu come back to the same game');
    await ph.eval("Store.set().motion=false;FX.setup({motion:false});FX.confetti()"); ok(await ph.eval("!document.querySelector('.confetti')"), 'animations off: no confetti');
  },

  // A tap that opens a dialog must not also close it when the finger lifts.
  async tap(ph) {
    await seed(ph, save([pl(1)])); const pr = o => cur(Object.assign({ start: 'k7/3P4/8/8/8/8/8/K7 w - - 0 1', kind: 'x' }, o));
    for (const [w, h] of [[360, 740], [568, 320]]) { await ph.size(w, h, 1); for (const ms of [0, 90, 300]) {
      await go(ph, 'game', pr()); await ph.sleep(90); await press(ph, await ph.sq('d7'), 40); await press(ph, await ph.sq('d8'), ms); const n = await ph.eval('KR.modals()'); ok(n === 1, `${w}x${h}: tapping a pawn to the last row, finger down ${ms} ms, keeps "Choose a new piece" open`, n); if (!n) continue;
      await ph.click('knight'); ok(await ph.eval("KR.view().game.uciMoves()[0]==='d7d8n'"), `${w}x${h}: and the knight can be picked`); } }
    await ph.size(360, 740, 1); await go(ph, 'game', pr({ mode: 'two', start: '7k/8/8/8/8/8/3p4/7K b - - 0 1' })); await ph.sleep(90); await press(ph, await ph.sq('d2'), 40); await press(ph, await ph.sq('d1'), 90); ok(await ph.eval('KR.modals()===1&&KR.view().game.moves.length===0'), 'dark promoting at the bottom: dialog stays, nothing picked by accident');
    await go(ph, 'game', cur({ level: 1, moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'] })); await ph.sleep(90); await press(ph, await ph.sq('h5'), 40); await press(ph, await ph.sq('g6'), 900); await ph.sleep(200); ok(/Are you sure/.test(await title(ph)) && await ph.eval('KR.view().game.moves.length===7'), 'a slow finger does not take the move back by itself', await ph.eval('KR.view().game.moves.length'));
    // A button tapped straight after a quick drag must work at the first try.
    let lost = 0; for (let i = 0; i < 4; i++) { await go(ph, 'game', cur({ mode: 'two' })); await ph.sleep(90); await ph.dragMove('e2', 'e4'); await ph.sleep(110); await ph.click('Game menu'); await ph.sleep(80); if (!await ph.eval('KR.modals()')) lost++; } ok(!lost, 'a button tapped just after a quick drag works', lost + ' of 4 taps lost');
    // "Look at the arrow" is no help when the question covers it.
    for (const [w, h] of [[360, 640], [640, 360], [915, 412]]) { await ph.size(w, h, 1); await go(ph, 'game', cur({ level: 1, moves: ['e2e4', 'e7e5', 'd1g4', 'd7d5', 'g4e2', 'c8g4'] })); await ph.sleep(90); await ph.eval("window.ASK=window.ASK||Engine.ask;Engine.ask=(m,cb)=>setTimeout(()=>cb({oops:true,reply:'g4e2'}),5)"); await ph.dragMove('a2', 'a3'); await ph.until('KR.modals()'); ok(await ph.eval("(()=>{const b=document.querySelector('.box').getBoundingClientRect();return [0x36,0x14].every(s=>{const q=document.querySelector('[data-s=\"'+s+'\"]').getBoundingClientRect(),x=q.x+q.width/2,y=q.y+q.height/2;return x<b.left||x>b.right||y<b.top||y>b.bottom})})()"), `${w}x${h}: "Are you sure?" leaves the arrow in sight`); }
  },

  // Nothing cut off, covered or out of reach, at twelve sizes.
  async sizesA(ph) { await sizes(ph, [[320, 480], [360, 800], [568, 320], [1280, 800]]); },
  async sizesB(ph) { await sizes(ph, [[320, 568], [412, 915], [640, 360], [800, 1280]]); },
  async sizesC(ph) { await sizes(ph, [[360, 640], [600, 960], [800, 360], [915, 412]]); },

  // Turning the phone at awkward moments.
  async turning(ph) {
    await seed(ph, save([pl(1)])); await ph.eval(AUDIT); const g = cur({ mode: 'two', moves: ['e2e4', 'e7e5'] }), turn = async (w, h) => { await ph.size(w, h, 1); await ph.sleep(120); };
    const fits = async t => { const r = (await ph.eval('AUDIT()')).filter(x => !/^small/.test(x)); ok(!r.length, 'turning: ' + t, r.slice(0, 4)); };
    await ph.size(360, 740, 1); await go(ph, 'game', g); await turn(740, 360); await fits('to landscape in a game'); await ph.dragMove('g1', 'f3'); ok(await ph.eval('KR.view().game.moves.length===3'), 'turning: moves still land'); await turn(360, 740); await fits('back to portrait'); ok(await ph.eval('KR.view().game.moves.length===3'), 'turning: the game is kept');
    const a = await ph.sq('b8'); await ph.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] }); await ph.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + 30, y: a.y + 60 }] }); await turn(740, 360); await ph.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => { }); await ph.sleep(150);
    ok(await boardTrue(ph), 'turning mid-drag: the board still shows the position', await boardTrue(ph, true)); await fits('mid-drag'); await turn(360, 740);
    await ph.click('Game menu'); await turn(740, 360); await fits('with the menu open'); await ph.click('Home'); ok(await ph.eval("KR.screen()==='home'"), 'turning: menu still works'); await turn(360, 740);
    await go(ph, 'game', cur({ start: 'k7/7P/8/8/8/8/8/K7 w - - 0 1', kind: 'x' })); await ph.dragMove('h7', 'h8'); await turn(640, 360); await fits('while choosing a piece'); await ph.click('rook'); ok(await ph.eval("KR.view().game.uciMoves()[0]==='h7h8r'"), 'turning: promotion still works');
  },

  // Names, dialogs, labels, contrast, playing by click events alone, reduced motion.
  async access(ph) {
    await seed(ph, save([pl(1, { games: [rec(1, 20)], wins: { 1: 1 }, puz: { m10: 3, m11: 1 }, les: { board: 1 }, badges: { game1: '2026-12-01' } }), pl(2)])); await ph.size(360, 740, 1);
    const g = cur({ mode: 'two', moves: ['e2e4', 'e7e5'], clock: { base: 600000, inc: 0 }, left: { w: 20000, b: 500000 } });
    const spots = [['home'], ['players'], ['player', 'p1'], ['setup'], ['setup2'], ['learn'], ['lesson', 0], ['puzzles'], ['puzzleset', 'm1'], ['puzzle', ['m1', 0]], ['trophies'], ['games'], ['settings'], ['review', rec(1, 12)], ['game', g]];
    for (const night of [false, true]) { await ph.eval(`Store.set().night=${night};document.documentElement.setAttribute('data-night','${night ? 1 : 0}')`); await ph.eval(CONTRAST);
      for (const [n, a] of spots) { await go(ph, n, a); await ph.sleep(20); const nameless = await ph.eval("[...document.querySelectorAll('button,input')].filter(b=>!(b.getAttribute('aria-label')||b.innerText||'').trim()&&!(b.labels&&b.labels.length)).map(b=>b.outerHTML.slice(0,60))"); if (!night) ok(!nameless.length, 'every button has a name on ' + n, nameless.slice(0, 3)); const c = await ph.eval('CONTRAST()'); ok(!c.length, `text contrast ${night ? 'at night' : 'by day'} on ${n}`, c.slice(0, 3)); }
      await ph.click('Game menu'); ok(!(await ph.eval('CONTRAST()')).length, 'text contrast in the menu ' + (night ? 'at night' : 'by day'), await ph.eval('CONTRAST()')); if (!night) ok(await ph.eval("(()=>{const b=document.querySelector('.box');return b.getAttribute('role')==='dialog'&&b.getAttribute('aria-modal')==='true'&&b.getAttribute('aria-label')==='Menu'&&document.activeElement===b})()"), 'a dialog announces itself and takes focus'); }
    await ph.eval("Store.set().night=false;document.documentElement.setAttribute('data-night','0')");
    // whole game by click events, checking all labels against the position
    await go(ph, 'game', cur({ mode: 'two' })); const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
    const play = ['e2e4', 'd7d5', 'e4d5', 'e7e6', 'd5e6', 'a7a6', 'e6f7', 'e8e7', 'f7g8n', 'e7e8', 'g1f3', 'f8e7', 'f1c4', 'c7c5', 'e1g1'];
    for (const u of play) { const s = n => (n.charCodeAt(1) - 49) * 16 + n.charCodeAt(0) - 97; await ph.eval(`document.querySelector('[data-s="${s(u.slice(0, 2))}"]').click();document.querySelector('[data-s="${s(u.slice(2, 4))}"]').click()`); if (u[4]) await ph.eval(`document.querySelector('.promo [aria-label="${names[u[4]]}"]').click()`); }
    ok(await ph.eval("KR.view().game.uciMoves().join(' ')") === play.join(' '), 'a game can be played by click events alone', await ph.eval("KR.view().game.uciMoves().join(' ')")); ok(await boardTrue(ph), 'square labels follow the moves', await boardTrue(ph, true)); await ph.click('Turn'); ok(await boardTrue(ph), 'square labels after turning the board', await boardTrue(ph, true));
    // reduced motion
    await ph.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); ok(await ph.eval("getComputedStyle(document.querySelector('.pc')).transitionDuration.split(',').every(x=>parseFloat(x)===0)"), 'reduced motion: pieces do not slide'); await ph.eval('FX.setup({motion:true});FX.confetti()'); ok(await ph.eval("!document.querySelector('.confetti')"), 'reduced motion: no confetti'); await ph.cdp('Emulation.setEmulatedMedia', { features: [] });
  },

  // Sound missing or blocked, confetti, and nothing piling up.
  async leaks(ph) {
    const e0 = ph.errors.length, all = "FX.names.forEach(n=>FX.play(n));FX.pause();FX.play('move');1";
    for (const [t, code] of [['missing', 'delete window.AudioContext;delete window.webkitAudioContext;window.AudioContext=undefined;'], ['throwing', "window.AudioContext=function(){throw new Error('no')};"], ['blocked', "window.AudioContext=function(){this.state='suspended';this.currentTime=0;this.destination={};this.resume=function(){return new Promise(function(){})};this.createOscillator=function(){throw new Error('no')};this.createGain=this.createOscillator};"]]) { await seed(ph, save([pl(1)]), code); await ph.eval(all); await go(ph, 'setup'); await ph.click('Fox'); await ph.sleep(60); const er = errorsSince(ph, e0); ok(!er.length, 'sound ' + t, er.slice(0, 2)); ph.errors.length = e0; }
    const spy = `(()=>{const L=window.LIVE={win:0,iv:0,to:0};const a=window.addEventListener,r=window.removeEventListener;window.addEventListener=function(){L.win++;return a.apply(this,arguments)};window.removeEventListener=function(){L.win--;return r.apply(this,arguments)};const da=document.addEventListener,dr=document.removeEventListener;document.addEventListener=function(){L.win++;return da.apply(this,arguments)};document.removeEventListener=function(){L.win--;return dr.apply(this,arguments)};const si=window.setInterval,ci=window.clearInterval,set=new Set();window.setInterval=function(){const i=si.apply(this,arguments);set.add(i);L.iv=set.size;return i};window.clearInterval=function(i){set.delete(i);L.iv=set.size;return ci(i)};})();`;
    await seed(ph, save([pl(1)]), spy); const lv = () => ph.eval('Object.assign({},LIVE)'), round = `(async N=>{const g=${J(cur({ moves: ['e2e4'], clock: { base: 600000, inc: 0 }, left: { w: 5e5, b: 5e5 } }))};for(let i=0;i<N;i++){g.moves=['e2e4'];KR.go('game',g);if(i%4===0)await new Promise(r=>setTimeout(r,8));KR.back();KR.go('review',${J(rec(1, 6))});KR.back();}})`;
    await ph.eval(round + '(3)'); const a = await lv(); await ph.eval(round + '(100)'); const b = await lv(); await ph.sleep(300); ok(a.win === b.win && b.iv === 0, 'opening the game 100 times leaves no listeners or timers', [a, b]);
    await ph.cdp('HeapProfiler.collectGarbage'); const m1 = await ph.cdp('Memory.getDOMCounters'); await ph.eval(round + '(50)'); await ph.sleep(400); await ph.cdp('HeapProfiler.collectGarbage'); const m2 = await ph.cdp('Memory.getDOMCounters'); ok(m2.nodes - m1.nodes < 1500 && m2.jsEventListeners - m1.jsEventListeners < 200, 'page memory does not grow', [m1, m2]);
    await ph.eval('for(let i=0;i<3;i++)FX.confetti()'); ok(await ph.eval("document.querySelectorAll('.confetti').length===3"), 'confetti falls'); await ph.until("!document.querySelector('.confetti')", 15000).catch(() => { }); ok(await ph.eval("!document.querySelector('.confetti')"), 'confetti clears itself up'); await ph.eval('FX.confetti();KR.home()'); ok(await ph.eval("!document.querySelector('.confetti')"), 'leaving the screen clears confetti'); ok(ph.errors.length === e0, 'leaks: no page errors', errorsSince(ph, e0));
  },
  async monkeyA(ph) { await monkey(ph, 11, 360, 740); }, async monkeyB(ph) { await monkey(ph, 22, 320, 480); }, async monkeyC(ph) { await monkey(ph, 33, 740, 360); }
};
const LOG = [];

// Every piece drawn where the game says it is, with the right label. `why` returns the first difference.
async function boardTrue(ph, why) {
  const r = await ph.eval(`(()=>{const v=KR.view(),b=v.board,N=Pieces.NAMES,g=v.game;if(!g)return '';for(let s=0;s<128;s++){if(s&0x88)continue;const p=g.pos.b[s],h=b.pc[s]?b.pc[s].p:0;if(p!==h)return ChessCore.sqName(s)+' holds '+h+' not '+p;const l=b.sqs[s].getAttribute('aria-label'),w=ChessCore.sqName(s)+(p?', '+(p>0?'white ':'black ')+N[Math.abs(p)]:', empty');if(l!==w)return 'label '+l+' not '+w;if(p){const q=b.xy(s),t='translate('+q[0]*100+'%, '+q[1]*100+'%)';if(!(b.drag&&b.drag.rec===b.pc[s])&&b.pc[s].el.style.transform!==t)return ChessCore.sqName(s)+' drawn at '+b.pc[s].el.style.transform;}}const n=b.layer.querySelectorAll('.pc:not(.gone)').length,m=g.pos.b.filter(x=>x).length;return n===m?'':n+' pieces drawn, '+m+' in the game';})()`);
  return why ? r : !r;
}

// Looks at the open screen or dialog and lists what is cut off, covered, too small or out of reach.
const AUDIT = `window.AUDIT=function(){var bad=[],W=innerWidth,H=innerHeight,app=document.getElementById('app');function nm(e){return (e.tagName+'.'+(e.className.baseVal===undefined?e.className:'')).replace(/\\s+/g,'.')+' "'+(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,30)+'"';}function vis(e){var r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden';}
 var veil=[].slice.call(document.querySelectorAll('.veil')).pop(),root=veil||app;if(app.scrollWidth>app.clientWidth+1&&!veil)bad.push('scrolls sideways '+app.scrollWidth+' in '+app.clientWidth);if(veil&&veil.scrollWidth>veil.clientWidth+1)bad.push('dialog scrolls sideways');
 var bs=[].slice.call(root.querySelectorAll('button,input')).filter(function(b){return vis(b)&&!b.classList.contains('sq');}),st=app.scrollTop;
 bs.forEach(function(b){var r=b.getBoundingClientRect();if(r.width<43.5||r.height<43.5)bad.push('small '+nm(b)+' '+Math.round(r.width)+'x'+Math.round(r.height));if(r.left<-0.5||r.right>W+0.5)bad.push('off the side '+nm(b));if(b.tagName==='BUTTON'&&(b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1))bad.push('text spills out of '+nm(b));if(b.disabled)return;b.scrollIntoView({block:'center'});r=b.getBoundingClientRect();var e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!e||!(b===e||b.contains(e)))bad.push('cannot reach '+nm(b)+(e?' under '+nm(e):''));if(r.top<-0.5||r.bottom>H+0.5)bad.push('never whole '+nm(b));});
 app.scrollTop=st;[].forEach.call(document.querySelectorAll('.home'),function(x){x.scrollTop=0;});if(veil)veil.scrollTop=0;
 var board=app.querySelector('.board');if(board&&!veil&&!board.closest('.demo')){var r=board.getBoundingClientRect(),h=board.parentNode.getBoundingClientRect();if(Math.abs(r.width-r.height)>0.5||r.width<150)bad.push('board '+r.width+'x'+r.height);if(r.top<h.top-0.5||r.bottom>h.bottom+0.5||r.left<h.left-0.5||r.right>h.right+0.5)bad.push('board '+r.height+' high is cut to '+Math.round(h.height));if(r.left<0||r.top<0||r.right>W+0.5||r.bottom>H+0.5)bad.push('board leaves the screen');}
 [].forEach.call(root.querySelectorAll('.say,.box p,.box h2,.about,.newbadge'),function(e){var r=e.getBoundingClientRect();if(e.scrollWidth>e.clientWidth+1)bad.push('text cut '+nm(e));for(var a=e.parentElement;a&&a!==app&&a!==veil;a=a.parentElement){var c=getComputedStyle(a),q=a.getBoundingClientRect();if((c.overflowY==='hidden'||c.overflowY==='auto'&&a.scrollTop===0)&&r.top<q.top-2)bad.push('text above the top '+nm(e));}});
 return bad.filter(function(x,i){return bad.indexOf(x)===i;});};1`;
async function sizes(ph, list) {
  const games = Array.from({ length: 60 }, (_, i) => rec(i % 6, 30)), done = (() => { for (let i = 77; ; i++) { const m = moves(i, 90); if (m.length === 90 && !new C.Game(C.START_FEN, m).outcome()) return m; } })(), mate = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'], ck = { clock: { base: 1800000, inc: 0 }, left: { w: 1800000, b: 1700000 } };
  for (const [w, h] of list) {
    const small = new Set(); await ph.size(w, h, 1); await seed(ph, save([pl(1, { name: 'Muhammad Ahmad', games, badges: { game1: '2026-12-01' }, puz: { m10: 3, m11: 3, m12: 3, m13: 3 }, stats: { played: 9, won: 3, drawn: 1, lost: 5, two: 0 }, cur: cur({ moves: done, names: { w: 'Muhammad Ahmad', b: 'Kitten' }, ...ck }) }), pl(2), pl(3), pl(4), pl(5), pl(6)], { motion: false })); await ph.eval(AUDIT); await ph.eval("Engine.ask=(m,cb)=>setTimeout(()=>cb(m.cmd==='best'?{uci:'g1f3',score:0}:{oops:false}),5)");
    const look = async t => { await ph.sleep(25); await ph.eval("document.querySelectorAll('.confetti').forEach(c=>c.remove())"); const all = await ph.eval('AUDIT()'), r = all.filter(x => !/^small/.test(x)); all.filter(x => /^small/.test(x)).forEach(x => small.add(x)); ok(!r.length, `${w}x${h} ${t}`, r.slice(0, 4)); };
    for (const [n, a] of [['home'], ['players'], ['player', 'p2'], ['setup'], ['setup2'], ['games'], ['puzzles'], ['puzzleset', 'win'], ['puzzle', ['win', 45]], ['learn'], ['stars'], ['trophies'], ['settings'], ['review', games[1]]]) { await go(ph, n, a); await ph.sleep(40); await look(n); }
    // the longest message of the look back must leave the board its room
    await ph.sleep(600); await ph.eval("document.querySelector('.say').textContent='Christophermax played axb8=Q+. Oops! That was a big mistake. The arrow shows where it could go instead. Time ran out, but a lone king cannot win. A draw. Together you played 23 strong moves out of 35. New trophy: Detective!';1"); await ph.sleep(90); await look('review, longest message');
    await ph.eval("Store.set().twoView='face'"); await go(ph, 'game', cur({ mode: 'two', moves: done, names: { w: 'Muhammad Ahmad', b: 'Christopher Lee' }, ...ck })); await ph.sleep(65); await look('two players'); await ph.eval("Store.set().twoView='stay'");
    // the words under the board grow while the game is open
    await go(ph, 'game', cur({ moves: ['e2e4', 'e7e5'] })); await ph.sleep(65); await look('game'); await ph.click('Hint'); await ph.until("/Tap Hint/.test(document.querySelector('.say').textContent)"); await look('game after a hint');
    await ph.click('Game menu'); await look('menu'); await ph.click('Give up'); await look('give up'); await go(ph, 'game', cur({ start: 'k7/7P/8/8/8/8/8/K7 w - - 0 1', kind: 'x' })); await ph.dragMove('h7', 'h8'); await look('promotion');
    await go(ph, 'puzzle', ['m1', 4]); await ph.sleep(65); const z = await ph.eval('KR.view().puzzle[1]'); await ph.dragMove(z.slice(0, 2), z.slice(2, 4)); await ph.until('KR.view().state().solved'); await look('puzzle solved with a trophy');
    await go(ph, 'lesson', 0); await ph.sleep(65); for (let i = 0; i < 3; i++) await ph.click('Next'); await look('lesson question');
    await go(ph, 'player', 'p2'); await ph.click('Delete this player'); await look('grown-up question');
    await ph.eval("Store.player().badges={puz5:'2026-12-01'}"); await go(ph, 'game', cur({ level: 1, moves: mate })); await ph.sleep(40); await ph.dragMove('h5', 'f7'); await ph.until('KR.modals()'); ok(await ph.eval("document.querySelectorAll('.newbadge').length") === 4, `${w}x${h} four trophies`, (await ph.eval("document.querySelector('.veil').innerText")).replace(/\s+/g, ' ')); await look('game over with four trophies'); ok(!small.size, `${w}x${h} buttons are at least 44 px`, [...small].slice(0, 5));
  }
}

// Text against what is behind it: 4.5:1, or 3:1 when large. Star marks, emoji and switched-off buttons are left out.
const CONTRAST = `window.CONTRAST=function(){var out=[];function P(c){var m=c.match(/[\\d.]+/g).map(Number);return m.length>3?m:[m[0],m[1],m[2],1];}function over(a,b){return [0,1,2].map(function(i){return a[i]*a[3]+b[i]*(1-a[3]);}).concat(1);}function lum(c){var v=[0,1,2].map(function(i){var x=c[i]/255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4);});return .2126*v[0]+.7152*v[1]+.0722*v[2];}
 var hill=getComputedStyle(document.documentElement).getPropertyValue('--hill').trim();hill=[1,3,5].map(function(i){return parseInt(hill.substr(i,2),16);}).concat(1);var veil=document.querySelector('.veil'),w=document.createTreeWalker(veil||document.getElementById('app'),4),n;
 while(n=w.nextNode()){var t=n.textContent.trim(),e=n.parentElement;if(!t||t==='★'||e.closest('svg,.em,.face,button:disabled'))continue;var r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||c.visibility==='hidden')continue;var ls=[],op=1;for(var a=e;a;a=a.parentElement){var s=getComputedStyle(a),b=P(s.backgroundColor);op*=+s.opacity;if(b[3]>0){ls.push(b);if(b[3]===1)break;}if(a.classList.contains('home')&&!e.closest('.bar')){ls.push(hill);break;}}
  var bg=ls.pop()||[255,255,255,1];while(ls.length)bg=over(ls.pop(),bg);var fg=P(c.color);fg[3]*=op;fg=over(fg,bg);var x=lum(fg),y=lum(bg),k=(Math.max(x,y)+.05)/(Math.min(x,y)+.05),px=parseFloat(c.fontSize),need=px>=24||px>=18.66&&+c.fontWeight>=700?3:4.5;if(k<need)out.push('"'+t.slice(0,20)+'" '+k.toFixed(2)+' of '+need);}return out;};1`;

// Random taps, drags, Back presses and turns. Same seed, same run.
async function monkey(ph, seedNo, w, h) {
  const r = rnd(seedNo), e0 = ph.errors.length, T = async (type, p) => { sent.push(ph.cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] }).catch(() => { /* a turn ends the touch */ })); }, sent = []; let stuck = 0, blank = 0, wrong = '', seen = {};
  await ph.size(w, h, 1); await seed(ph, save([pl(1, { games: [rec(1, 14), rec(2, 30, { mode: 'two' })], cur: cur({ moves: ['e2e4', 'e7e5'] }) }), pl(2)], { motion: false })); await ph.cdp('Page.resetNavigationHistory'); // desktop Edge goes back on a sideways swipe, a WebView does not
  const jumps = [['game', null], ['puzzle', ['m1', 3]], ['puzzle', ['m2', 1]], ['lesson', 1], ['lesson', 9], ['review', rec(3, 16)], ['setup'], ['settings'], ['players'], ['setup2'], ['learn'], ['trophies']];
  const end = Date.now() + (Number(process.env.MONKEY_MS) || 6000); let n = 0, W = w, H = h;
  for (; Date.now() < end; n++) {
    const k = r(), p = { x: r() * W, y: r() * H };
    if (k < 0.62) { await T('touchStart', p); await T('touchEnd'); } else if (k < 0.82) { const q = { x: r() * W, y: r() * H }; await T('touchStart', p); await T('touchMove', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await T('touchMove', q); await T('touchEnd'); }
    else if (k < 0.92) await ph.eval("(()=>{const b=[...(document.querySelector('.veil:last-of-type')||document).querySelectorAll('button:not(:disabled):not(.sq)')];if(b.length)b[Math.floor(" + r() + "*b.length)].click()})()");
    else if (k < 0.97) await ph.eval('KR.back()'); else if (k < 0.985) { const j = jumps[Math.floor(r() * jumps.length)]; await ph.eval(`Store.player()&&(()=>{const p=Store.player();while(KR.modals())KR.back();KR.home();KR.go('${j[0]}',${j[0] === 'game' ? 'p.cur||' + J(cur()) : J(j[1] === undefined ? null : j[1])})})()`); } else if (k < 0.99) { [W, H] = [H, W]; await ph.size(W, H, 1); }
    if (n % 8 === 0) {
      await Promise.all(sent.splice(0));
      const s = await ph.eval(`(()=>{const a=document.getElementById('app'),m=KR.modals(),bs=[...(m?[...document.querySelectorAll('.veil')].pop():a).querySelectorAll('button:not(:disabled):not(.sq)')].filter(b=>b.offsetParent);return {s:KR.screen(),blank:!a.innerText.trim(),out:bs.length,v:document.querySelectorAll('.veil').length===m,junk:(a.innerText.match(/undefined|NaN|\\[object/)||[''])[0],g:KR.screen()==='game'}})()`);
      seen[s.s] = 1; if (s.blank) blank++; if (!s.out || !s.v) stuck++; if (s.junk) wrong = wrong || s.junk + ' on ' + s.s; if (s.g) { const d = await boardTrue(ph, true); if (d) wrong = wrong || 'step ' + n + ': ' + d; }
    }
    if (ph.errors.length > e0) break;
  }
  await T('touchCancel').catch(() => { }); LOG.push(`monkey ${seedNo}: ${n} actions, ${Object.keys(seen).length} screens`);
  const er = errorsSince(ph, e0); ok(!er.length, `monkey ${seedNo}: page error at step ${n}`, er.slice(0, 2)); ok(!blank, `monkey ${seedNo}: blank screen`, blank); ok(!stuck, `monkey ${seedNo}: no way out`, stuck); ok(!wrong, `monkey ${seedNo}: board and game differ`, wrong);
  ok(!ph.requests.some(u => /^(https?|wss?):/.test(u)), 'nothing asks for the internet', ph.requests.filter(u => /^http/.test(u))); await ph.load(); ok(await ph.eval("document.getElementById('app').innerText.trim().length>0"), `monkey ${seedNo}: opens again afterwards`);
}

(async () => {
  const names = only.length ? only : ['sizesA', 'sizesB', 'sizesC', 'onescreen', 'saves', 'access', 'settings', 'players', 'monkeyA', 'monkeyB', 'monkeyC', 'leaks', 'tap', 'bridge', 'turning'], t0 = Date.now();
  await Promise.all([1, 2, 3].map(async () => {
    while (names.length) { const n = names.shift(), t = Date.now(); let ph; let bell; try { for (let i = 0; !ph; i++) try { ph = await open({ w: 360, h: 740, scale: 1 }); } catch (e) { if (i > 1) throw e; } /* a busy PC can be slow to start Edge */ await Promise.race([parts[n](ph), new Promise((_, no) => { bell = setTimeout(() => no(new Error('took over 60 s, ' + J(ph.errors.slice(-1)))), 60000); })]); } catch (e) { ok(false, n + ' stopped', String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } finally { clearTimeout(bell); if (ph) await Promise.race([ph.close(), new Promise(r => setTimeout(r, 4000))]); } if (process.env.TIMES) console.log(n, ((Date.now() - t) / 1000).toFixed(1) + ' s'); }
  }));
  fails.forEach(f => console.log('FAIL ' + f)); if (process.env.TIMES) console.log(LOG.join('\n'));
  console.log(`ui-shell: ${count - fails.length} of ${count} checks passed, ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(fails.length ? 1 : 0);
})();

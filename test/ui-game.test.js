/* Plays games through the real screens: taps, drags, dialogs, clocks, endings, review.
 *   node test/ui-game.test.js            every scenario
 *   node test/ui-game.test.js castle     only scenarios whose name contains "castle"   (KR_TIMES=1 prints timings)
 * Scenarios share three headless Edge phones. The computer's answers are scripted only where a test needs a
 * certain reply (p.stub); everywhere else the real engine plays. */
const { open } = require('./phone'), C = require('../www/js/core.js');
const PHONES = 3, only = process.argv[2] || '', S = [], fails = [], T0 = Date.now();
const test = (name, fn) => S.push([name, fn]);
class Bad extends Error {}
const ok = (v, what) => { if (!v) throw new Bad(what); };
const eq = (a, b, what) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Bad(what + ': got ' + x + ', expected ' + y); };
const has = (text, part, what) => ok(String(text).includes(part), what + ': "' + part + '" not in "' + text + '"');

// ---- helpers on top of phone.js ----
const wrap = (p, clickText = p.click) => Object.assign(p, {
  click: async text => { const tap = p.tap; p.tap = async (x, y) => { p.tap = tap; await p.press(x, y); }; try { await clickText(text); } finally { p.tap = tap; } },
  // A clean page with one player on the home screen.
  fresh: async (set = {}) => {
    await p.load(); await p.eval(`localStorage.clear();Store.wipe();Store.addPlayer('Asha','🦄');Object.assign(Store.set(),${JSON.stringify(set)});Store.save()`);
    await p.again(); p.errors.length = 0;
  },
  // Close the app, open it again and choose the player.
  again: async () => { await p.load(); eq(await p.eval('KR.screen()'), 'players', 'the app opens with Who is playing?'); await p.eval("document.querySelector('.row.on .main').click()"); },
  // A tap, waiting for the page to have seen its click (a busy PC can be slow to deliver it).
  // The board handles touches itself and gives no click, so there is nothing to wait for there.
  tap: async (x, y) => {
    const n = await p.eval("(()=>{if(window.__clicks===undefined){window.__clicks=0;document.addEventListener('click',()=>{__clicks++},true)}return __clicks})()");
    const board = await p.eval(`(e=>!!(e&&e.closest('.board')))(document.elementFromPoint(${x},${y}))`);
    let seen = false; const t = p.tick(); await p.touch('touchStart', [{ x, y }], t); await p.touch('touchEnd', [], t + 0.02);
    if (board) { await p.sleep(30); return true; }
    for (let i = 0; i < (p.button ? 40 : 15) && !(seen = await p.eval('window.__clicks!==' + n)); i++) await p.sleep(20);
    await p.sleep(20); return seen;
  },
  // Buttons only: Edge now and then swallows the click of a tap that follows a drag, so press again if none came.
  press: async (x, y) => { p.button = true; try { if (!await p.tap(x, y)) await p.tap(x, y); } finally { p.button = false; } },
  // Edge gives no click for a tap that follows a drag at once; `calm` waits that out.
  calm: () => p.sleep(300),
  // Opens any situation the way "Carry on playing" does.
  put: (o = {}) => p.eval(`(()=>{const o=${JSON.stringify(o)};const c={mode:o.mode||'cpu',level:o.level||1,human:o.human||1,start:o.start||ChessCore.START_FEN,kind:o.kind||'normal',moves:(o.moves||'').split(' ').filter(Boolean),
    hints:o.hints||0,undos:o.undos||0,date:'2026-12-31',clock:o.clock?{base:o.clock,inc:0}:null,left:o.left||(o.clock?{w:o.clock,b:o.clock}:null)};
    c.names=c.mode==='two'?{w:'Asha',b:'Ben'}:c.human===1?{w:'Asha',b:KR.FRIENDS[c.level-1][1]}:{w:KR.FRIENDS[c.level-1][1],b:'Asha'};
    Store.player().cur=c;Store.save();KR.home();KR.go('game',c);})()`),
  // Scripted answers for move / best / oops: a value, or a list used up in order. No answer left: the real engine.
  stub: r => p.eval(`(()=>{window.__reply=${JSON.stringify(r)};if(window.__real)return;let live=[];const cancel=Engine.cancel,real=window.__real=Engine.ask;
    Engine.ask=function(m,cb){let a=__reply[m.cmd];if(Array.isArray(a))a=a.shift();if(a===undefined)return real(m,cb);live.push(setTimeout(()=>cb(typeof a==='string'?{uci:a,score:0}:a),__reply.wait||30));};
    Engine.cancel=function(){live.forEach(clearTimeout);live=[];cancel();};})()`),
  state: () => p.eval(`(()=>{const v=KR.view(),s=v&&v.state?v.state():{};return{screen:KR.screen(),modals:KR.modals(),over:s.over?s.over.reason:null,winner:s.over?s.over.winner:null,thinking:!!s.thinking,mine:!!s.myTurn,moves:v&&v.game?v.game.uciMoves().join(' '):''};})()`),
  moves: () => p.eval("KR.view().game.uciMoves().join(' ')"),
  screen: () => p.eval('KR.screen()'),
  dialog: () => p.eval("(()=>{const b=[...document.querySelectorAll('.veil .box')].pop();return b?b.innerText.replace(/\\s+/g,' ').trim():''})()"),
  say: () => p.eval("(document.querySelector('.say')||{}).textContent||''"),
  mine: (ms = 10000) => p.until("KR.view()&&KR.view().state&&KR.view().state().myTurn", ms),
  dialogOpens: (part, ms = 6000) => p.until(`[...document.querySelectorAll('.veil .box')].some(b=>b.innerText.includes(${JSON.stringify(part)}))`, ms),
  data: () => p.eval("(()=>{const q=Store.player();return{stats:q.stats,wins:q.wins,games:q.games.length,badges:Object.keys(q.badges).sort(),cur:q.cur&&q.cur.moves.join(' ')};})()"),
  spot: name => p.eval(`(()=>{const b=[...document.querySelectorAll('.tool')].find(x=>x.innerText.trim()===${JSON.stringify(name)}),r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,off:b.disabled};})()`),
  tool: async name => { const q = await p.spot(name); await (q.off ? p.tap : p.press)(q.x, q.y); return !q.off; },
  off: async name => (await p.spot(name)).off,
  // What is drawn must be what the game holds: pieces, places, no left-overs, and the saved game must agree.
  sync: async what => {
    let bad; await p.sleep(120); // moving pieces slide for 0.22 s; ask again for a while on a busy PC
    for (let i = 0; i < 25 && (bad = await p.adrift()); i++) await p.sleep(60);
    ok(!bad, (what || 'board') + ' out of step: ' + bad);
  },
  adrift: () => p.eval(`(()=>{const v=KR.view();if(!v||!v.game)return 'no game on screen';const b=v.game.pos.b,pc=v.board.pc,out=[];let n=0;
      for(let s=0;s<128;s++){if(s&0x88)continue;const a=pc[s]?pc[s].p:0;if(a!==b[s])out.push(ChessCore.sqName(s)+' shows '+a+' not '+b[s]);
        if(pc[s]){n++;const r=pc[s].el.getBoundingClientRect(),q=v.board.sqs[s].getBoundingClientRect();if(Math.abs(r.x-q.x)>2||Math.abs(r.y-q.y)>2)out.push(ChessCore.sqName(s)+' piece drawn elsewhere');}}
      const drawn=v.board.layer.querySelectorAll('.pc').length;if(drawn!==n)out.push(drawn+' pieces drawn, '+n+' known');
      if(v.board.layer.querySelector('.drag'))out.push('a piece is still being dragged');
      const cur=Store.player().cur;if(cur&&cur.moves.join()!==v.game.uciMoves().join())out.push('saved moves differ');
      const disk=JSON.parse(localStorage.getItem(Store.KEY)).players[0].cur;if(!!disk!==!!cur||(cur&&disk.moves.join()!==cur.moves.join()))out.push('disk differs');
      return out.join('; ');})()`),
  marks: k => p.eval(`[...document.querySelectorAll('.board .m-${k}')].map(b=>ChessCore.sqName(+b.dataset.s)).sort().join(' ')`),
  end: async (ms = 6000) => { await p.until("document.querySelector('.veil.end')", ms); return p.dialog(); },
  hold: async (sq, ms) => { await p.touch('touchStart', [await p.sq(sq)]); await p.sleep(ms); await p.touch('touchEnd', []); await p.sleep(40); }, // a tap with the finger down for ms
  outside: () => p.press(180, 5), // the dark area beside a dialog
  hide: on => p.eval(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>${on}});document.dispatchEvent(new Event('visibilitychange'))`),
  touch: (type, points, timestamp) => p.cdp('Input.dispatchTouchEvent', Object.assign({ type, touchPoints: points }, timestamp && { timestamp })),
  clocks: () => p.eval("({w:KR.view().cur.left.w,b:KR.view().cur.left.b})"),
  // Checks a finished game was counted once: dialog, winner, stats, saved list, and no unfinished game left.
  finished: async (o, before) => {
    const d = await p.end(), s = await p.state(), now = await p.data();
    o.says.forEach(x => has(d, x, 'end dialog'));
    eq(s.over, o.reason, 'reason'); eq(s.winner, o.winner, 'winner');
    const want = Object.assign({}, before.stats); if (o.two) want.two++; else { want.played++; want[o.stat]++; }
    eq(now.stats, want, 'stats'); eq(now.games, before.games + 1, 'saved games'); eq(now.cur, null, 'unfinished game');
    if (!o.keep) await p.sync('after the end');
    return now;
  }
});
const FAST = { oops: false, motion: false }, SHOWY = { oops: false };
const TWENTY = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 f1e1 a7a6 a2a4 c5a7 h2h3 h7h6 b1d2 f8e8';
const SCHOLAR = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6';

// ---- starting games ----
async function setup(p, friend, colour, kind, head, clock) {
  await p.eval('KR.home()'); await p.click('Play a friend');
  await p.click(friend); if (colour) await p.click(colour); if (kind) await p.click(kind); if (head) await p.click(head); if (clock) await p.click(clock);
  await p.click('Start');
  if (await p.eval('KR.modals()')) { has(await p.dialog(), 'Start a new game?', 'replacing an unfinished game'); await p.click('New game'); }
  eq(await p.screen(), 'game', 'screen after Start');
  return p.eval("(()=>{const c=KR.view().cur;return{level:c.level,human:c.human,start:c.start,kind:c.kind,clock:c.clock&&c.clock.base,names:c.names,turn:KR.view().game.pos.turn,flip:KR.view().board.flip};})()");
}
const FULL = C.START_FEN, HEAD = {
  'Friend without a rook': ['1nbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQk - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/1NBQKBNR w Kkq - 0 1'],
  'Friend without the queen': ['rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1'],
  'Friend without queen and rooks': ['1nb1kbn1/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/1NB1KBN1 w kq - 0 1'] };
test('setup: every friend, white and dark, with clocks', async p => {
  await p.fresh(FAST);
  const F = ['Chick', 'Bunny', 'Kitten', 'Puppy', 'Fox', 'Owl', 'Lion', 'Dragon'], CL = [['No clock', null], ['5 minutes', 3e5], ['10 minutes', 6e5], ['15 minutes', 9e5], ['30 minutes', 18e5]];
  for (let i = 0; i < 8; i++) {
    const dark = i % 2 === 1, c = await setup(p, F[i], dark ? 'Dark' : 'White', null, null, CL[i % 5][0]);
    eq([c.level, c.human, c.start, c.kind, c.clock], [i + 1, dark ? -1 : 1, FULL, 'normal', CL[i % 5][1]], F[i]);
    eq(c.flip, dark, F[i] + ' board turned for dark'); eq(c.names, dark ? { w: F[i], b: 'Asha' } : { w: 'Asha', b: F[i] }, 'names');
    if (dark) { await p.mine(); ok((await p.moves()).split(' ').length === 1, F[i] + ' moves first'); await p.move('e7', 'e5'); }
    else { eq(await p.moves(), '', 'the child moves first'); await p.move('e2', 'e4'); }
    await p.sync(F[i]); if (i < 3) { await p.mine(); await p.sync(F[i] + ' reply'); }
  }
});
test('setup: practice games as dark start with the child to move', async p => {
  await p.fresh(FAST);
  for (const [k, name] of Object.entries(await p.eval("Object.fromEntries(Object.entries(KR.KINDS).slice(1).map(([k,v])=>[k,v[0]]))"))) for (const colour of k === 'pawns' ? ['White', 'Dark'] : ['Dark']) {
    const c = await setup(p, 'Kitten', colour, name), dark = colour === 'Dark';
    eq([c.kind, c.human, c.turn, c.flip], [k, dark ? -1 : 1, dark ? -1 : 1, dark], name + ' ' + colour);
    eq((await p.state()).mine, true, 'child moves first'); has(await p.text(), name, 'title');
    const pos = new C.Position(c.start), side = c.human, count = s => pos.b.reduce((n, x) => n + (x * s > 0 ? 1 : 0), 0);
    if (k !== 'pawns' && k !== 'minor') { eq(count(-side), 1, name + ': the friend has a lone king'); ok(count(side) > 1, 'child has the pieces'); }
    const m = pos.legal()[0]; await p.move(C.sqName(C.mFrom(m)), C.sqName(C.mTo(m))); await p.mine(); eq((await p.moves()).split(' ').length, 2, name + ' answered'); await p.sync(name);
  }
});
test('setup: head starts and surprise colour', async p => {
  await p.fresh(FAST);
  for (const h in HEAD) for (const colour of ['White', 'Dark']) {
    const c = await setup(p, 'Chick', colour, null, h); eq([c.start, c.kind], [HEAD[h][colour === 'White' ? 0 : 1], 'head'], h + ' ' + colour); await p.mine(); await p.sync(h);
  }
  const c = await setup(p, 'Chick', 'Surprise'); ok(c.human === 1 || c.human === -1, 'surprise gives a side'); eq(c.flip, c.human === -1, 'board side'); await p.mine(); await p.sync('surprise');
});
test('setup: a new game over an unfinished one asks first', async p => {
  await p.fresh(FAST); await p.put({ level: 5, moves: 'e2e4 e7e5' });
  await p.eval('KR.back()'); eq(await p.screen(), 'home', 'back from game'); has(await p.text(), 'Your game with Fox', 'carry on card');
  await p.click('Play a friend'); await p.click('Start'); has(await p.dialog(), 'Start a new game?', 'question'); await p.click('Go back');
  eq(await p.screen(), 'setup', 'stays on setup'); eq((await p.data()).cur, 'e2e4 e7e5', 'old game kept');
  await p.click('Start'); await p.eval('KR.back()'); eq([await p.screen(), (await p.data()).cur], ['setup', 'e2e4 e7e5'], 'phone back button keeps the old game');
  await p.click('Start'); await p.outside(); eq((await p.data()).cur, 'e2e4 e7e5', 'tapping outside keeps the old game');
  await p.click('Start'); await p.click('New game'); eq([await p.screen(), await p.moves()], ['game', ''], 'new game'); eq((await p.data()).games, 0, 'an unfinished game is not counted');
});

test('setup: remembers the last friend after a restart', async p => {
  await p.fresh(FAST); await setup(p, 'Owl', 'White'); const on = () => p.eval("document.querySelector('.friend.on b').textContent");
  await p.eval('KR.home()'); await p.click('Play a friend'); eq(await on(), 'Owl', 'same visit'); await p.again(); await p.click('Play a friend'); eq(await on(), 'Owl', 'after a restart');
});

// ---- moving pieces ----
test('moves: taps, drags and bad drops', async p => {
  await p.fresh(SHOWY); await p.put({ mode: 'two' });
  await p.move('e2', 'e4'); eq(await p.moves(), 'e2e4', 'tap tap'); await p.sync('tap');
  await p.dragMove('e7', 'e5'); eq(await p.moves(), 'e2e4 e7e5', 'drag'); await p.sync('drag');
  for (const [a, b] of [['g1', 'g3'], ['g1', 'd2'], ['g1', 'g1'], ['e1', 'e8'], ['b8', 'c6'], ['e4', 'e5'], ['a4', 'a5']]) { await p.dragMove(a, b); eq(await p.moves(), 'e2e4 e7e5', a + ' to ' + b + ' is not allowed'); await p.sync(a + b); }
  const g1 = await p.sq('g1');
  for (const to of [{ x: g1.x, y: 735 }, { x: 2, y: 2 }, { x: 359, y: g1.y }]) { await p.drag(g1, to); eq(await p.moves(), 'e2e4 e7e5', 'dropped off the board'); await p.sync('off the board'); }
  await p.eval('KR.view().board.deselect()'); const f3 = await p.sq('f3');
  await p.tap(g1.x, g1.y); eq(await p.marks('dot'), 'e2 f3 h3', 'dots for the knight'); await p.tap(g1.x, g1.y); eq(await p.marks('sel'), 'g1', 'the second half of a double tap changes nothing'); await p.sleep(500); await p.tap(g1.x, g1.y); eq(await p.marks('sel'), '', 'second tap lets go');
  await p.move('g1', 'b1'); eq([await p.marks('sel'), await p.marks('dot')], ['b1', 'a3 c3'], 'another piece can be picked'); await p.tap(f3.x, f3.y); eq([await p.moves(), await p.marks('sel')], ['e2e4 e7e5', ''], 'an empty square lets go');
  await p.move('g1', 'f3'); await p.move('d7', 'd6'); await p.move('f1', 'b5'); eq(await p.moves(), 'e2e4 e7e5 g1f3 d7d6 f1b5', 'play goes on'); has(await p.say(), 'Ben is in check!', 'check is announced'); eq(await p.marks('check'), 'e8', 'king marked');
  await p.move('a7', 'a6'); eq((await p.moves()).split(' ').length, 5, 'must answer the check'); await p.move('c7', 'c6'); await p.sync('end');
});
test('moves: tapping while the computer thinks', async p => {
  await p.fresh(SHOWY); await p.put({ level: 3 }); await p.stub({ move: 'e7e5', wait: 2500 });
  await p.move('e2', 'e4');
  for (const [a, b] of [['d2', 'd4'], ['e7', 'e6'], ['e4', 'e5']]) { await p.move(a, b); await p.dragMove(a, b); }
  eq((await p.moves()).split(' ')[0], 'e2e4', 'first move'); await p.mine(); eq(await p.moves(), 'e2e4 e7e5', 'nothing slipped in'); await p.sync('after the reply');
  // A finger already down when the reply lands.
  await p.stub({ move: 'b8c6', wait: 1200 }); const a = await p.sq('d2'), b = await p.sq('d4'); await p.move('g1', 'f3');
  await p.touch('touchStart', [a]); eq((await p.state()).thinking, true, 'still thinking'); await p.mine(); await p.touch('touchMove', [b]); await p.touch('touchEnd', []); await p.sync('finger held through the reply');
  ok((await p.moves()).split(' ').length === 4, 'held finger did not move'); await p.move('d2', 'd4'); await p.sync('then a normal move');
});
test('moves: two fingers and very fast taps', async p => {
  await p.fresh(SHOWY); await p.put({ mode: 'two' });
  const [e2, d2, e4, d4, h5] = await Promise.all(['e2', 'd2', 'e4', 'd4', 'h5'].map(p.sq)), id = (q, n) => ({ x: q.x, y: q.y, id: n });
  await p.touch('touchStart', [id(e2, 1)]); await p.touch('touchStart', [id(e2, 1), id(d2, 2)]); await p.touch('touchMove', [id(e4, 1), id(d4, 2)]); await p.touch('touchEnd', [id(d4, 2)]); await p.touch('touchEnd', []);
  await p.sync('two fingers'); ok(['', 'e2e4', 'd2d4'].includes(await p.moves()), 'at most one move: ' + await p.moves());
  await p.put({ mode: 'two' });
  await p.touch('touchStart', [id(e2, 1)]); await p.touch('touchMove', [id(e4, 1)]); await p.touch('touchCancel', []); await p.sync('cancelled touch'); eq(await p.moves(), '', 'a cancelled touch moves nothing');
  // Taps with no pause at all, all over the board, during every animation.
  let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n, box = await p.eval("(()=>{const r=document.querySelector('.board').getBoundingClientRect();return{x:r.x,y:r.y,w:r.width}})()");
  for (let round = 0; round < 3; round++) {
    const wait = []; for (let i = 0; i < 90; i++) { const q = { x: box.x + 4 + rnd(box.w - 8), y: box.y + 4 + rnd(box.w - 8) }; wait.push(p.touch('touchStart', [q])); if (rnd(3) === 0) wait.push(p.touch('touchMove', [{ x: box.x + rnd(box.w), y: box.y + rnd(box.w) }])); wait.push(p.touch('touchEnd', [])); }
    await Promise.all(wait); if (await p.eval('KR.modals()')) await p.eval('KR.back()'); await p.sync('fast taps ' + round);
  }
  await p.put({ mode: 'two' }); await Promise.all([p.touch('touchStart', [h5]), p.touch('touchEnd', [])]); // every move of a fast game, no waiting between taps
  const line = 'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 c7c6 g1f3 c8g4 c1d2 g4f3 g2f3 b8d7'.split(' '), at = {}; for (const m of line) for (const s of [m.slice(0, 2), m.slice(2)]) at[s] = at[s] || await p.sq(s);
  await Promise.all(line.flatMap(m => [m.slice(0, 2), m.slice(2)]).flatMap(s => [p.touch('touchStart', [at[s]]), p.touch('touchEnd', [])])); eq(await p.moves(), line.join(' '), 'fast game'); await p.sync('fast game');
});
test('moves: castling both ways for both sides', async p => {
  await p.fresh(SHOWY); const start = 'r3k2r/pppqppbp/2npbnp1/8/8/2NPBNP1/PPPQPPBP/R3K2R w KQkq - 0 1';
  await p.put({ mode: 'two', start }); await p.move('e1', 'g1'); await p.dragMove('e8', 'c8'); eq(await p.moves(), 'e1g1 e8c8', 'short then long'); await p.sync('castled'); has(await p.text(), 'O-O-O', 'move list');
  ok((await p.fen()).startsWith('2kr3r/pppqppbp/2npbnp1/8/8/2NPBNP1/PPPQPPBP/R4RK1 w - -'), 'rooks moved too');
  await p.tool('Take back'); await p.tool('Take back'); await p.sync('castling undone'); await p.tool('Redo'); await p.sync('castling redone');
  await p.put({ mode: 'two', start }); await p.dragMove('e1', 'c1'); await p.move('e8', 'g8'); eq(await p.moves(), 'e1c1 e8g8', 'long then short'); await p.sync('castled other way');
  await p.put({ human: -1, start, moves: 'a2a3' }); await p.stub({ move: 'e1c1', wait: 30 }); await p.move('e8', 'g8'); await p.mine(); eq(await p.moves(), 'a2a3 e8g8 e1c1', 'dark castles, so does the friend'); await p.sync('dark castling');
  await p.put({ mode: 'two', start: 'r3k2r/8/8/8/8/5q2/8/R3K2R w KQkq - 0 1' }); await p.move('e1', 'g1'); eq(await p.moves(), '', 'no castling through check');
});
test('moves: en passant', async p => {
  await p.fresh(SHOWY); await p.put({ mode: 'two', moves: 'e2e4 a7a6 e4e5 d7d5' });
  const e5 = await p.sq('e5'); await p.tap(e5.x, e5.y); eq([await p.marks('cap'), await p.marks('dot')], ['d6', 'e6'], 'the square is offered as a capture'); await p.tap(e5.x, e5.y);
  await p.move('e5', 'd6'); eq(await p.eval("KR.view().game.pos.b[ChessCore.sqFrom('d5')]"), 0, 'pawn taken'); await p.sync('white'); await p.tool('Take back'); await p.sync('undone'); eq(await p.eval("KR.view().game.pos.b[ChessCore.sqFrom('d5')]"), -1, 'pawn is back');
  await p.put({ human: -1, moves: 'a2a3 d7d5 a3a4 d5d4 e2e4' }); await p.stub({ move: 'a4a5' }); await p.dragMove('d4', 'e3'); await p.mine(); has(await p.moves(), 'd4e3', 'dark en passant'); await p.sync('dark');
  await p.put({ mode: 'two', moves: 'e2e4 a7a6 e4e5 d7d5 h2h3 h7h6' }); await p.move('e5', 'd6'); eq((await p.moves()).split(' ').length, 6, 'one move later it is too late');
});
test('moves: promotion by tapping, finger down for a short or long tap', async p => {
  await p.fresh(SHOWY);
  for (const [mode, hold] of [['two', 0], ['two', 200], ['cpu', 100]]) {
    await p.put({ mode, start: '8/P6k/8/8/8/8/p6K/8 w - - 0 1' }); await p.sleep(80); await p.hold('a7', 40); await p.hold('a8', hold); await p.sleep(150);
    eq((await p.state()).modals, 1, 'the chooser stays open after tapping a7 then a8 (' + mode + ', finger down ' + hold + ' ms)'); eq(await p.moves(), '', 'nothing chosen yet');
  }
});
test('dialogs: one that opens under a finger is not answered by that finger', async p => {
  await p.fresh({ motion: true }); await p.stub({ oops: { oops: true, mate: false, reply: 'c6e5' }, wait: 60 }); const moves = 'e2e4 e7e5 d1h5 b8c6';
  await p.put({ level: 4, moves }); await p.sleep(80); await p.hold('h5', 40); await p.hold('e5', 200); await p.sleep(150); eq([(await p.state()).modals, await p.moves()], [1, moves + ' h5e5'], 'the oops question waits for an answer');
  // A child who keeps tapping the board while the game ends must still see who won.
  await p.eval('Store.set().oops=false'); await p.put({ moves: SCHOLAR }); await p.move('h5', 'f7'); const q = await p.eval("(()=>{const r=document.querySelector('.host').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height-20}})()");
  const y = []; for (const dy of [0, 45, 90]) { await p.put({ moves: SCHOLAR }); await p.move('h5', 'f7'); await p.touch('touchStart', [{ x: q.x, y: q.y - dy }]); await p.until("document.querySelector('.veil.end')"); await p.touch('touchEnd', []); await p.sleep(150); y.push([await p.screen(), (await p.state()).modals, (await p.moves()).length > 0].join()); }
  eq(y, ['game,1,true', 'game,1,true', 'game,1,true'], 'the end dialog stays');
});
test('moves: promotion chooser', async p => {
  await p.fresh(SHOWY); const start = '8/P6k/8/8/8/8/p6K/8 w - - 0 1', pick = async n => { const q = await p.eval(`(()=>{const r=document.querySelector('.promo [aria-label="${n}"]').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`); await p.press(q.x, q.y); };
  for (const [n, k] of [['queen', 'q'], ['rook', 'r'], ['bishop', 'b'], ['knight', 'n']]) {
    await p.put({ mode: 'two', start }); await p.dragMove('a7', 'a8'); has(await p.dialog(), 'Choose a new piece', 'chooser'); await p.calm(); eq(await p.eval("document.querySelectorAll('.promo .w, .promo svg').length>=4"), true, 'four choices');
    await pick(n); eq(await p.moves(), 'a7a8' + k, n); await p.sync(n); if (k === 'q' || k === 'b') continue; await p.dragMove('a2', 'a1'); await p.calm(); await pick(n); eq(await p.moves(), 'a7a8' + k + ' a2a1' + k, 'dark ' + n); await p.sync('dark ' + n);
  }
  await p.put({ mode: 'two', start });
  for (const cancel of ['back', 'outside', 'back']) {
    await p.dragMove('a7', 'a8'); has(await p.dialog(), 'Choose', 'chooser again'); await p.calm(); if (cancel === 'back') eq(await p.eval('KR.back()'), true, 'back handled'); else await p.outside();
    const s = await p.state(); eq([s.modals, s.moves, s.screen, s.mine], [0, '', 'game', true], 'cancel by ' + cancel); await p.sync('cancel by ' + cancel);
  }
  await p.eval('Store.set().autoQueen=true'); await p.move('a7', 'a8'); eq([await p.moves(), (await p.state()).modals], ['a7a8q', 0], 'always a queen'); await p.sync('auto queen');
  await p.put({ human: -1, start: '8/7k/8/8/8/8/p6K/8 b - - 0 1' }); await p.eval('Store.set().autoQueen=false'); await p.stub({ move: 'h2g2' }); await p.dragMove('a2', 'a1'); await p.calm(); await pick('knight'); await p.end(); eq((await p.state()).over, 'material', 'a lone knight cannot win');
});

// ---- take back, redo, hint, oops ----
test('undo: against the computer', async p => {
  await p.fresh(SHOWY); await p.put({ level: 2 }); eq([await p.off('Take back'), await p.off('Redo')], [true, true], 'nothing to take back');
  await p.stub({ move: ['e7e5', 'd7d5', 'b8c6'], wait: 400 });
  await p.move('e2', 'e4'); eq((await p.state()).thinking, true, 'thinking'); await p.tool('Take back'); eq(await p.moves(), '', 'taken back while the computer thinks'); await p.sleep(1000); eq(await p.moves(), '', 'the late reply is dropped'); await p.sync('undo while thinking');
  await p.tool('Redo'); eq(await p.moves(), 'e2e4', 'redo'); await p.mine(); eq(await p.moves(), 'e2e4 d7d5', 'computer answers after redo'); await p.sync('redo');
  await p.move('e4', 'd5'); await p.mine(); await p.tool('Take back'); eq(await p.moves(), 'e2e4 d7d5', 'take back after the reply undoes both'); await p.sync('both'); await p.tool('Take back'); eq(await p.moves(), '', 'back to the start'); eq(await p.off('Take back'), true, 'at the start');
  await p.tool('Redo'); await p.tool('Redo'); eq((await p.moves()).split(' ').length, 4, 'all redone'); eq((await p.state()).mine, true, 'child to move'); await p.sync('all redone'); eq(await p.off('Redo'), true, 'nothing more to redo');
  await p.tool('Take back'); await p.move('g1', 'f3'); eq(await p.off('Redo'), true, 'a new move clears redo'); eq(await p.eval('KR.view().cur.undos'), 4, 'take-backs counted');
});
test('undo: as dark, with a clock and in quick succession', async p => {
  await p.fresh(SHOWY); await p.stub({ move: ['e2e4', 'g1f3', 'f1c4', 'f1c4', 'f1c4'], wait: 60 }); await p.put({ human: -1, clock: 3e5 });
  eq(await p.off('Take back'), true, 'cannot take back while the computer starts'); await p.tool('Take back'); await p.mine(); eq(await p.moves(), 'e2e4', 'computer opened'); eq(await p.off('Take back'), true, 'its first move stays'); await p.tool('Take back'); eq(await p.moves(), 'e2e4', 'still there');
  await p.move('e7', 'e5'); await p.tool('Take back'); eq(await p.moves(), 'e2e4', 'own move taken back'); eq((await p.state()).mine, true, 'my turn'); await p.sync('dark undo');
  await p.move('e7', 'e5'); await p.mine(); await p.move('b8', 'c6'); await p.mine(); const n = (await p.moves()).split(' ').length; eq(n, 5, 'five moves');
  await p.tool('Take back'); await p.tool('Take back'); await p.tool('Take back'); eq(await p.moves(), 'e2e4', 'all the way'); await p.sync('dark all undone'); await p.tool('Redo'); await p.tool('Redo'); eq((await p.moves()).split(' ').length, 5, 'and forward'); await p.sync('dark redone');
  const c = await p.clocks(); ok(c.w > 0 && c.b > 0 && c.b < 3e5, 'clocks are sane ' + JSON.stringify(c));
  const u = await p.spot('Take back'), r = await p.spot('Redo'); await Promise.all(Array.from({ length: 30 }, (x, i) => { const q = i % 3 === 2 ? r : u; return [p.touch('touchStart', [{ x: q.x, y: q.y }]), p.touch('touchEnd', [])]; }).flat()); await p.mine(); await p.sync('hammering the buttons');
});
test('undo: two players and a selected piece', async p => {
  await p.fresh(SHOWY); await p.put({ mode: 'two', moves: 'e2e4 e7e5' });
  await p.tool('Take back'); eq(await p.moves(), 'e2e4', 'one move at a time'); await p.tool('Take back'); eq(await p.moves(), '', 'start'); eq(await p.off('Take back'), true, 'off'); await p.tool('Redo'); await p.tool('Redo'); eq(await p.moves(), 'e2e4 e7e5', 'redo'); await p.sync('two');
  await p.eval("Store.set().twoView='flip'"); await p.put({ mode: 'two' }); await p.move('e2', 'e4'); await p.until('KR.view().board.flip===true'); await p.sync('turned'); await p.tool('Take back'); eq(await p.eval('KR.view().board.flip'), false, 'turned back'); await p.sync('undone and turned');
});
test('undo: lets go of a selected piece', async p => {
  await p.fresh(SHOWY); await p.put({ mode: 'two', moves: 'e2e4 e7e5' }); const g1 = await p.sq('g1');
  await p.tap(g1.x, g1.y); eq(await p.marks('dot'), 'e2 f3 h3', 'knight picked'); await p.tool('Take back'); await p.tool('Take back');
  eq([await p.marks('sel'), await p.marks('dot')], ['', ''], 'old selection and dots after Take back');
});
test('hint: once, twice, undo, and during other things', async p => {
  await p.fresh(SHOWY); await p.put({ moves: 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6' });
  await p.tool('Hint'); await p.until("document.querySelector('.m-hint')"); eq(await p.marks('hint'), 'h5', 'the queen gives mate'); has(await p.say(), 'your queen', 'text'); eq(await p.eval("document.querySelectorAll('.arrows .head').length"), 0, 'no arrow yet');
  await p.tool('Hint'); eq(await p.eval("document.querySelectorAll('.arrows .head').length"), 1, 'arrow'); eq(await p.eval('KR.view().cur.hints'), 1, 'counted once');
  await p.tool('Take back'); eq([await p.marks('hint'), await p.eval("document.querySelectorAll('.arrows .head').length"), await p.moves()], ['', 0, 'e2e4 e7e5 d1h5 b8c6'], 'undo clears the hint'); await p.sync('hint undo');
  await p.tool('Hint'); await p.move('f1', 'c4'); eq(await p.off('Hint'), true, 'no hint while the computer thinks'); await p.tool('Hint'); await p.mine(); await p.sleep(900); eq(await p.marks('hint'), '', 'a late hint is dropped'); await p.sync('hint then move');
  await p.tool('Hint'); await p.click('Game menu'); await p.click('Keep playing'); await p.until("document.querySelector('.m-hint')"); ok(!(await p.say()).includes('Let me look'), 'text moved on');
  await p.tool('Take back'); await p.tool('Hint'); await p.tool('Take back'); await p.sleep(1000); eq(await p.marks('hint'), '', 'hint then undo'); ok(!(await p.say()).includes('Let me look'), 'not stuck looking: ' + await p.say()); await p.tool('Hint'); await p.until("document.querySelector('.m-hint')");
  await p.put({ mode: 'two' }); await p.tool('Hint'); await p.until("document.querySelector('.m-hint')"); await p.sync('two player hint');
});
test('oops helper: take back, keep, back button, tap outside', async p => {
  await p.fresh({ motion: true }); const moves = 'e2e4 e7e5 d1h5 b8c6';
  for (const how of ['Take it back', 'back', 'outside']) {
    await p.put({ level: 4, moves }); await p.sleep(80); await p.dragMove('h5', 'e5'); /* queen for a pawn */ await p.dialogOpens('Are you sure?', 9000); eq(await p.eval("document.querySelectorAll('.arrows .head').length"), 1, 'arrow'); eq((await p.state()).mine, false, 'waiting'); await p.calm();
    if (how === 'back') eq(await p.eval('KR.back()'), true, 'handled'); else { if (how === 'outside') { await p.outside(); eq((await p.state()).modals, 1, 'a stray tap does not take the move back'); } await p.click('Take it back'); }
    const s = await p.state(); eq([s.moves, s.mine, s.modals, s.screen, s.thinking], [moves, true, 0, 'game', false], how); await p.sync(how); eq(await p.eval("document.querySelectorAll('.arrows .head').length"), 0, 'arrow gone');
  }
  await p.dragMove('h5', 'e5'); await p.dialogOpens('Are you sure?', 9000); await p.calm(); await p.click('Keep my move'); await p.mine(); eq((await p.moves()).split(' ').length, 6, 'kept, and answered'); await p.sync('kept');
  await p.put({ moves: 'f2f3 e7e5' }); await p.sleep(80); await p.dragMove('g2', 'g4'); await p.dialogOpens('checkmate', 9000); await p.calm(); await p.click('Take it back');
  // The answer arrives after the child has already taken the move back or opened the menu.
  await p.stub({ oops: { oops: true, mate: false, reply: 'c6e5' }, wait: 700 }); await p.put({ level: 4, moves }); await p.move('h5', 'e5'); await p.tool('Take back'); await p.sleep(1000); eq([(await p.state()).modals, await p.moves()], [0, moves], 'late warning dropped');
  await p.move('h5', 'e5'); await p.click('Game menu'); await p.dialogOpens('Are you sure?'); eq((await p.state()).modals, 1, 'the menu makes way for the arrow'); await p.click('Take it back'); eq([(await p.state()).mine, await p.moves()], [true, moves], 'warning over the menu'); await p.sync('warning over the menu');
});
test('oops helper: says only what is true', async p => {
  await p.fresh({}); const ask = async (moves, a, b, o = {}) => { await p.put({ level: 3, moves, ...o }); await p.sleep(80); await p.move(a, b); await p.dialogOpens('Are you sure?', 9000); const d = await p.dialog(), n = await p.eval("document.querySelectorAll('.arrows .head').length"); await p.calm(); await p.click('Take it back'); return [d, n]; };
  let [d, n] = await ask('e2e4 e7e5 g1f3 d8g5', 'a2', 'a3'); has(d, 'something much better', 'a free queen not taken'); eq(n, 0, 'nothing is in danger, so no arrow');
  [d] = await ask('f2f3 e7e5', 'g2', 'g4'); has(d, 'That would be checkmate!', 'mate on the next move');
  [d] = await ask('e2e4 g7g6 e1e2 c7c5 d2d3 d7d6 e2d2 b8c6', 'd2', 'c3'); ok(!/would be checkmate/.test(d), 'only a check, not mate: ' + d);
  // Far ahead: a queen thrown away still counts, and so does stalemate.
  [d, n] = await ask('e2e4 a7a6 d1g4 d7d6', 'a2', 'a3', { start: '1nb1kbn1/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1' }); eq(n, 1, 'queen left hanging while far ahead');
  const S1 = { start: '7k/8/5K2/6Q1/8/8/8/8 w - - 0 1', kind: 'queen' }; [d] = await ask('', 'g5', 'g6', S1); has(d, 'stalemate', 'stalemate in a won game'); eq([await p.moves(), (await p.state()).mine], ['', true], 'nothing was played'); await p.sync('still the old board');
  await p.move('g5', 'g6'); await p.dialogOpens('stalemate'); await p.calm(); await p.click('Keep my move'); await p.end(); eq((await p.state()).over, 'stalemate', 'played after all');
});
test('words: a piece that cannot move says why', async p => {
  await p.fresh(SHOWY); const say = async (moves, a, o) => { await p.put({ moves, ...o }); const q = await p.sq(a); await p.tap(q.x, q.y); return p.say(); };
  has(await say('', 'a1'), 'Something is in the way', 'rook at home'); const q = await p.sq('b1'); await p.tap(q.x, q.y); has(await p.say(), 'Your move', 'text returns with a piece that can move');
  has(await say('d2d4 e7e6 b1c3 f8b4 a2a3 a7a6', 'c3'), 'guarding the king', 'pinned knight'); has(await say('e2e4 f7f5 e4f5 e8f7 f5f6 f7f6 d1h5 a7a6 h5h4 g7g5', 'e1'), 'Your move', 'a king that can move'); has(await say('f2f3 e7e5 a2a3 d8h4', 'a1'), 'cannot stop the check', 'in check');
});
test('leave: Settings keeps the turned board and Redo', async p => {
  await p.fresh(SHOWY); await p.put({ moves: 'e2e4 e7e5' }); await p.tool('Take back'); await p.tool('Turn'); await p.click('Game menu'); await p.click('Settings'); await p.eval('KR.back()'); eq([await p.eval('KR.view().board.flip'), await p.off('Redo')], [true, false], 'as it was'); await p.tool('Redo'); eq(await p.moves(), 'e2e4 e7e5', 'redo works'); await p.sync('redone');
});
test('setup: castling is possible in the rook games', async p => {
  await p.fresh(SHOWY); for (const [k, h, a, b, to] of [['rooks', 1, 'e1', 'g1', 'f1'], ['rook', 1, 'e1', 'c1', 'd1'], ['rooks', -1, 'e8', 'g8', 'f8']]) { await p.put({ kind: k, human: h, start: await p.eval(h === 1 ? `KR.KINDS.${k}[2]` : `KR.mirror(KR.KINDS.${k}[2])`) }); await p.stub({ move: h === 1 ? 'd5d4' : 'd4d5' }); await p.move(a, b); eq(await p.eval(`!!KR.view().board.pc[ChessCore.sqFrom('${to}')]`), true, k + ' castled'); }
});

// ---- endings ----
test('end: checkmate, won and lost', async p => {
  await p.fresh(SHOWY); let b = await p.data(); await p.put({ moves: SCHOLAR }); await p.move('h5', 'f7');
  let d = await p.finished({ says: ['You won!', 'Checkmate!', 'New trophy'], reason: 'checkmate', winner: 1, stat: 'won' }, b); eq(d.wins, { 1: 1 }, 'win counted for the friend'); ok(d.badges.includes('beat1') && d.badges.includes('solo'), 'trophies ' + d.badges);
  await p.move('e1', 'e2'); await p.eval('KR.back()'); eq([(await p.state()).modals, await p.screen()], [0, 'game'], 'back closes the dialog'); await p.move('a2', 'a3'); eq([await p.off('Take back'), await p.off('Hint'), await p.off('Redo')], [true, true, true], 'buttons rest'); await p.sync('after mate');
  await p.click('Game menu'); await p.click('Look back'); await p.eval('KR.back()'); eq(await p.screen(), 'game', 'back to the finished game'); await p.sleep(900); eq([(await p.state()).over, (await p.state()).modals], ['checkmate', 0], 'still finished, no second dialog');
  await p.eval('KR.back()'); eq(await p.screen(), 'home', 'home'); ok(!(await p.text()).includes('Carry on'), 'nothing to carry on'); await p.load(); { const z = await p.data(); eq([z.stats, z.wins, z.games, z.cur], [d.stats, d.wins, d.games, null], 'nothing counted twice, also after a restart'); }
  b = d; await p.put({ moves: 'f2f3 e7e5', level: 7 }); await p.stub({ move: 'd8h4' }); await p.move('g2', 'g4'); d = await p.finished({ says: ['Lion won.', 'Checkmate!', 'Good try'], reason: 'checkmate', winner: -1, stat: 'lost' }, b); eq(d.wins, { 1: 1 }, 'a loss is no win');
  b = d; await p.put({ human: -1, moves: 'f2f3 e7e5 g2g4', level: 2 }); await p.move('d8', 'h4'); d = await p.finished({ says: ['You won!', 'Checkmate!'], reason: 'checkmate', winner: -1, stat: 'won' }, b); eq(d.wins, { 1: 1, 2: 1 }, 'win as dark');
  b = d; await p.put({ mode: 'two', moves: 'f2f3 e7e5 g2g4' }); await p.move('d8', 'h4'); await p.finished({ says: ['Ben won!', 'Checkmate!'], reason: 'checkmate', winner: -1, two: true }, b);
});
test('end: the four kinds of draw', async p => {
  await p.fresh(FAST);
  for (const [name, o, m, reason, words] of [
    ['stalemate', { start: '7k/8/5K2/8/6Q1/8/8/8 w - - 0 1', kind: 'queen' }, 'g4 g6', 'stalemate', 'Stalemate'], ['fifty', { start: '7k/8/8/8/8/8/R7/K7 w - - 99 80', kind: 'rook' }, 'a2 b2', 'fifty', 'Fifty moves'],
    ['material', { start: 'k7/8/8/8/8/8/1p6/K7 w - - 0 1', kind: 'again' }, 'a1 b2', 'material', 'Not enough pieces'], ['repetition', { moves: 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'.split(' ').slice(0, 7).join(' '), human: -1 }, 'f6 g8', 'repetition', 'three times']]) for (const mode of ['cpu', 'two']) {
    const b = await p.data(); await p.put({ ...o, mode }); await p.move(...m.split(' ')); await p.finished({ says: ['It is a draw!', words], reason, winner: 0, stat: 'drawn', two: mode === 'two' }, b);
    if (mode === 'cpu') { await p.click('Look back'); eq(await p.screen(), 'review', name + ' review'); ok((await p.say()).includes(words) || (await p.say()).includes('strong moves'), 'review text: ' + await p.say()); }
  }
  // The computer's own move can end it too.
  const b = await p.data(); await p.put({ human: -1, start: '8/8/8/8/6q1/5k2/8/7K b - - 0 1', kind: 'queen' }); await p.move('g4', 'g3'); await p.finished({ says: ['draw', 'Stalemate'], reason: 'stalemate', winner: 0, stat: 'drawn' }, b);
});
test('end: give up and draw offers', async p => {
  await p.fresh(FAST); let b = await p.data(); const menu = async x => { await p.click('Game menu'); await p.click(x); };
  await p.put({ level: 5 }); await p.click('Game menu'); ok(!/Give up|draw/.test(await p.dialog()), 'nothing to give up before the first move'); await p.click('Keep playing');
  await p.put({ level: 5, moves: 'e2e4 e7e5' }); await menu('Give up'); has(await p.dialog(), 'Fox will win', 'question'); await p.click('Keep playing'); eq((await p.state()).over, null, 'kept playing'); await menu('Give up'); await p.eval('KR.back()'); eq((await p.state()).over, null, 'back keeps playing');
  await menu('Give up'); await p.click('Give up'); b = await p.finished({ says: ['Fox won.', 'given up'], reason: 'resign', winner: -1, stat: 'lost' }, b);
  await p.put({ mode: 'two', moves: 'e2e4' }); await menu('Give up'); has(await p.dialog(), 'Asha will win this game. (Ben gives up.)', 'the side to move gives up'); await p.click('Give up'); b = await p.finished({ says: ['Asha won!'], reason: 'resign', winner: 1, two: true }, b);
  await p.put({ mode: 'two', moves: 'e2e4' }); await menu('Agree on a draw'); await p.click('Keep playing'); eq((await p.state()).over, null, 'no draw'); await menu('Agree on a draw'); await p.click('Yes, draw'); b = await p.finished({ says: ['It is a draw!', 'agreed'], reason: 'agreed', winner: 0, two: true }, b);
  await p.put({ level: 6, moves: 'e2e4 e7e5' }); await menu('Ask for a draw'); await p.dialogOpens('No, thank you'); has(await p.dialog(), 'a bit longer', 'too early'); await p.click('OK'); eq((await p.state()).mine, true, 'play on');
  await p.put({ level: 6, moves: TWENTY }); await menu('Ask for a draw'); b = await p.finished({ says: ['It is a draw!', 'agreed'], reason: 'agreed', winner: 0, stat: 'drawn' }, b);
  await p.stub({ best: { uci: 'a4a5', score: -500 } }); await p.put({ level: 6, moves: TWENTY }); await menu('Ask for a draw'); await p.dialogOpens('No, thank you'); has(await p.dialog(), 'wants to keep playing', 'ahead, so no'); await p.eval('KR.back()'); eq([(await p.state()).over, (await p.state()).mine], [null, true], 'play on');
  await p.stub({ move: 'e7e5', wait: 1500 }); await p.put({ level: 6 }); await p.move('e2', 'e4'); await menu('Ask for a draw'); has(await p.dialog(), 'Wait for your turn', 'not while it thinks'); await p.click('OK'); await p.mine(); await p.sync('after waiting'); eq((await p.data()).games, b.games, 'nothing counted');
});
test('end: buttons tapped twice count once', async p => {
  await p.fresh(SHOWY); const twice = async text => { const q = await p.eval(`(()=>{const e=[...document.querySelectorAll('.veil button')].find(x=>x.innerText.trim()===${JSON.stringify(text)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`); await Promise.all([p.touch('touchStart', [q]), p.touch('touchEnd', []), p.touch('touchStart', [q]), p.touch('touchEnd', [])]); await p.sleep(80); };
  await p.put({ moves: SCHOLAR }); await p.move('h5', 'f7'); await p.end(); const d = await p.data(); await twice('Play again'); await p.sleep(900);
  eq([await p.screen(), await p.moves()], ['game', ''], 'one new game'); await p.sync('play again'); const e = await p.data(); eq([e.stats, e.games], [d.stats, d.games], 'counted once'); eq(await p.eval('KR.view().cur.kind+KR.view().cur.level+KR.view().cur.human'), 'normal11', 'same settings');
  await p.put({ level: 2, moves: 'e2e4 e7e5' }); await p.click('Game menu'); await p.click('Give up'); await twice('Give up'); await p.end(); eq([(await p.data()).stats.lost, (await p.data()).games], [1, d.games + 1], 'given up once'); await p.sleep(900); eq((await p.state()).modals, 1, 'one dialog'); await twice('Look back'); eq(await p.screen(), 'review', 'look back'); await p.eval('KR.home()');
  // Leaving in the short pause before the dialog.
  await p.put({ moves: SCHOLAR }); await p.move('h5', 'f7'); await p.eval('KR.back()'); eq(await p.screen(), 'home', 'left at once'); await p.sleep(1000); eq([(await p.state()).modals, (await p.data()).stats.won], [0, 2], 'no dialog over the home screen, win counted');
  await p.put({ moves: SCHOLAR }); await p.move('h5', 'f7'); await p.again(); eq([(await p.data()).stats.won, (await p.data()).cur, await p.screen()], [3, null, 'home'], 'phone switched off right after the win');
  // The app stopped between the last move and counting it: reopening finishes the game, once.
  await p.put({ moves: SCHOLAR + ' h5f7' }); await p.end(); eq((await p.data()).stats.won, 4, 'counted on reopening'); await p.eval('KR.home()'); await p.load(); eq((await p.data()).stats.won, 4, 'and only once');
});
test('clock: runs out both ways, and against a lone king', async p => {
  await p.fresh(SHOWY); let b = await p.data(); const l = (w, bl) => ({ clock: 3e5, left: { w, b: bl } });
  await p.put({ level: 3, moves: 'e2e4 e7e5', ...l(700, 3e5) }); ok(await p.eval("document.querySelector('.clock[data-c=\"1\"]').classList.contains('low')"), 'red when low'); b = await p.finished({ says: ['Kitten won.', 'Time ran out.'], reason: 'time', winner: -1, stat: 'lost' }, b); has(await p.eval("document.querySelector('.clock[data-c=\"1\"]').textContent"), '0:00', 'clock face');
  await p.stub({ move: 'e7e5', wait: 3000 }); await p.put({ level: 3, ...l(3e5, 600) }); await p.move('e2', 'e4'); b = await p.finished({ says: ['You won!', 'Time ran out.'], reason: 'time', winner: 1, stat: 'won' }, b); await p.sleep(2600); eq(await p.moves(), 'e2e4', 'no move after the end');
  await p.put({ human: -1, start: '8/8/8/3k4/3q4/8/8/4K3 b - - 0 1', moves: 'd4c4 e1f2', kind: 'queen', ...l(3e5, 500) }); b = await p.finished({ says: ['It is a draw!', 'lone king'], reason: 'timedraw', winner: 0, stat: 'drawn' }, b);
  await p.put({ mode: 'two', moves: 'e2e4', ...l(3e5, 500) }); b = await p.finished({ says: ['Asha won!', 'Time ran out.'], reason: 'time', winner: 1, two: true }, b);
  // A finger is dragging a piece when time runs out.
  await p.put({ mode: 'two', moves: 'e2e4 e7e5', ...l(600, 3e5) }); const a = await p.sq('d2'); await p.touch('touchStart', [a]); await p.touch('touchMove', [{ x: a.x + 5, y: a.y - 60 }]); await p.until('KR.view().state().over'); await p.touch('touchEnd', []); await p.finished({ says: ['Ben won!'], reason: 'time', winner: -1, two: true }, b);
});
test('clock: rests in dialogs, when hidden, and before the first move', async p => {
  await p.fresh(SHOWY); const same = async (what, ms = 600) => { const a = await p.clocks(); await p.sleep(ms); const z = await p.clocks(); ok(Math.abs(a.w - z.w) + Math.abs(a.b - z.b) < 260, what + ': ' + JSON.stringify([a, z])); };
  await p.put({ mode: 'two', clock: 3e5 }); await same('before the first move'); await p.move('e2', 'e4'); const c1 = await p.clocks(); await p.sleep(900); const c2 = await p.clocks(); ok(c1.b - c2.b > 500 && c2.w === c1.w, 'only the side to move loses time ' + JSON.stringify([c1, c2]));
  await p.click('Game menu'); await same('menu open'); await p.click('Give up'); await same('question open'); await p.click('Keep playing');
  await p.hide(true); await same('hidden'); await p.sleep(600); await p.hide(false); const c3 = await p.clocks(); await p.sleep(500); ok(c3.b - (await p.clocks()).b < 1100, 'no jump on return');
  const left = await p.clocks(); await p.eval('KR.back()'); await p.sleep(700); await p.click('Carry on playing'); const back = await p.clocks(); ok(Math.abs(back.b - left.b) < 500, 'time stands still away from the board'); await p.eval("document.dispatchEvent(new Event('visibilitychange'))");
  await p.move('e7', 'e5'); await p.again(); await p.click('Carry on playing'); const again = await p.clocks(); ok(again.b <= left.b && again.b > left.b - 4000 && again.w > 299000, 'clock kept over a restart ' + JSON.stringify([left, again]));
  await p.put({ mode: 'two', start: '8/P6k/8/8/8/8/p6K/8 w - - 0 1', moves: '', clock: 3e5 }); await p.move('a7', 'a8'); await same('choosing a piece');
});

// ---- leaving and coming back ----
test('board: turned round, rotated phone, danger lights', async p => {
  await p.fresh({ oops: false, danger: true }); await p.stub({ move: ['e7e5', 'd7d5', 'd5e4'] }); await p.put({ level: 3 }); await p.tool('Turn'); eq(await p.eval('KR.view().board.flip'), true, 'turned'); await p.sync('turned'); await p.move('e2', 'e4'); await p.mine(); await p.dragMove('g1', 'f3'); await p.mine(); eq(await p.moves(), 'e2e4 e7e5 g1f3 d7d5', 'taps and drags on a turned board'); eq(await p.marks('danger'), 'e4', 'pawn in danger'); await p.sync('turned play');
  const e4 = await p.sq('b1'); await p.tap(e4.x, e4.y); await p.tool('Turn'); eq(await p.marks('sel'), '', 'turning lets go'); await p.sync('turned back');
  await p.size(740, 360, 1); await p.sleep(200); await p.sync('landscape'); await p.move('d2', 'd3'); await p.mine(); await p.size(360, 740, 1); await p.sleep(200); await p.sync('portrait'); eq((await p.moves()).split(' ').length, 6, 'played on its side'); eq(await p.marks('danger'), 'f3', 'only what is in danger now'); await p.tool('Take back'); eq(await p.marks('danger'), 'e4', 'danger after undo');
});
test('end: the computer ends the game behind an open menu', async p => {
  await p.fresh(SHOWY); let b = await p.data(); await p.stub({ move: 'd8h4', wait: 2000 }); await p.put({ level: 7, moves: 'f2f3 e7e5' }); await p.move('g2', 'g4'); await p.click('Game menu'); await p.click('Give up'); b = await p.finished({ says: ['Lion won.', 'Checkmate!'], reason: 'checkmate', winner: -1, stat: 'lost' }, b); eq((await p.state()).modals, 1, 'only the end dialog');
  await p.stub({ move: 'e7e5', wait: 400 }); await p.put({ level: 7, clock: 3e5, left: { w: 5000, b: 4000 } }); await p.move('e2', 'e4'); await p.click('Game menu'); await p.sleep(1500); eq([await p.moves(), (await p.state()).modals], ['e2e4 e7e5', 1], 'its move lands behind the menu'); await p.click('Give up'); await p.click('Give up'); await p.finished({ says: ['Lion won.'], reason: 'resign', winner: -1, stat: 'lost' }, b); await p.click('Play again'); eq(await p.clocks(), { w: 3e5, b: 3e5 }, 'full clocks again');
});
test('leave: back, home, settings, reload, and carry on', async p => {
  await p.fresh(SHOWY); await p.stub({ move: ['e7e5'], wait: 600 }); await p.put({ level: 4 }); await p.move('e2', 'e4'); await p.eval('KR.back()'); await p.sleep(1000); eq((await p.data()).cur, 'e2e4', 'left while it thinks'); await p.click('Carry on playing'); await p.mine(); eq((await p.moves()).split(' ').length, 2, 'it answers when we return'); await p.sync('carry on');
  await p.move('g1', 'f3'); await p.again(); eq(await p.screen(), 'home', 'reloaded'); has(await p.text(), 'Your game with Puppy', 'card'); await p.click('Carry on playing'); await p.mine(); eq((await p.moves()).split(' ').length, 4, 'answers after a restart'); await p.sync('restart');
  await p.click('Game menu'); await p.click('Settings'); eq(await p.screen(), 'settings', 'settings'); const m = await p.moves().catch(() => null); eq(m, null, 'game closed'); await p.eval('KR.back()'); eq(await p.screen(), 'game', 'back in the game'); await p.sync('after settings'); await p.click('Game menu'); await p.click('Home'); eq(await p.screen(), 'home', 'home');
  await p.click('Carry on playing'); await p.click('Game menu'); await p.click('New game'); eq(await p.screen(), 'setup', 'setup'); await p.eval('KR.back()'); eq(await p.screen(), 'game', 'back to the same game'); await p.sync('still here');
  // Reload with the oops question on screen: it is asked again. Once answered, it is not.
  await p.eval('Store.set().oops=true;Store.save()'); await p.stub({ oops: { oops: true, reply: 'c6e5' } }); await p.put({ level: 4, moves: 'e2e4 e7e5 d1h5 b8c6' }); await p.sleep(80); await p.dragMove('h5', 'e5'); await p.dialogOpens('Are you sure?'); await p.again(); await p.click('Carry on playing'); await p.dialogOpens('Are you sure?'); await p.calm(); await p.click('Keep my move'); await p.again(); await p.click('Carry on playing'); await p.mine(); eq((await p.moves()).split(' ').length, 6, 'went on'); await p.sync('oops reload');
});
test('back: every screen and dialog has a way out', async p => {
  await p.fresh(SHOWY); eq([await p.eval('KR.back()'), await p.screen()], [true, 'players'], 'back from a player\'s page leads to the start page'); eq(await p.eval('KR.back()'), false, 'only there may the phone leave the app'); await p.eval('KR.home()');
  const card = async (c, s) => { await p.click(c); eq(await p.screen(), s, c); eq(await p.eval('KR.back()'), true, s + ' handled'); eq(await p.screen(), 'home', s + ' goes home'); };
  for (const [c, s] of [['Play a friend', 'setup'], ['Two players', 'setup2'], ['Learn', 'learn'], ['Puzzles', 'puzzles'], ['Trophies', 'trophies'], ['My games', 'games'], ['Settings', 'settings'], ['Tournament', 'arena']]) await card(c, s);
  await p.put({ level: 5, moves: 'e2e4 e7e5' });
  for (const path of [['Game menu'], ['Game menu', 'Give up']]) { for (const c of path) await p.click(c); eq(await p.eval('KR.back()'), true, 'handled'); eq([(await p.state()).modals, await p.screen()], [0, 'game'], path.join(' > ')); eq((await p.state()).mine, true, 'can play'); }
  await p.move('g1', 'f3'); await p.eval('KR.back()'); await p.click('Carry on playing'); await p.mine(); await p.click('Game menu'); await p.click('Give up'); await p.click('Give up'); await p.end(); await p.click('Look back'); eq(await p.screen(), 'review', 'review');
  await p.eval('KR.back()'); eq(await p.screen(), 'game', 'review to game'); await p.eval('KR.back()'); eq(await p.screen(), 'home', 'game to home'); await p.click('My games'); await p.click('Fox won'); eq(await p.screen(), 'review', 'from the list'); await p.eval('KR.back()'); eq(await p.screen(), 'games', 'back to the list'); await p.click('Back'); eq(await p.screen(), 'home', 'arrow on screen');
});

// ---- two players ----
test('two players: names, swapping and seating', async p => {
  await p.fresh(SHOWY); await p.click('Two players'); await p.eval("n1.value='  Mia <b> ';n2.value='Grandpa Joe the 2nd'"); await p.click('Swap colours'); await p.click('Side by side'); await p.click('10 minutes'); await p.click('Start');
  eq(await p.eval('KR.view().cur.names'), { w: 'Grandpa Joe th', b: 'Mia b' }, 'names'); eq(await p.eval('KR.view().cur.clock.base'), 6e5, 'clock'); await p.move('e2', 'e4'); has(await p.say(), 'Mia b to move', 'whose turn'); await p.sleep(700); eq(await p.eval('KR.view().board.flip'), false, 'board stays');
  await p.eval('KR.back()'); has(await p.text(), 'Grandpa Joe th and Mia b', 'carry on card'); await p.click('Two players'); await p.eval("n1.value='';n2.value='   '"); await p.click('Turn board each move'); await p.click('Start'); await p.click('New game'); eq(await p.eval('KR.view().cur.names'), { w: 'White', b: 'Dark' }, 'empty names');
  await p.move('e2', 'e4'); await p.until('KR.view().board.flip===true'); await p.sync('turned'); await p.move('e7', 'e5'); await p.until('KR.view().board.flip===false'); await p.move('g1', 'f3'); await p.until('KR.view().board.flip===true'); await p.sync('turned again'); await p.eval('KR.back()'); await p.click('Carry on playing'); eq(await p.eval('KR.view().board.flip'), true, 'dark to move, board turned on return');
  { const spots = []; for (const s of ['b8', 'c6', 'f1', 'b5']) spots.push(await p.sq(s)); for (const s of spots) await p.tap(s.x, s.y); } await p.sleep(700); eq((await p.moves()).split(' ').length, 5, 'both moves were made before the board turned'); eq(await p.eval('KR.view().board.flip'), true, 'a fast pair of moves ends on the right side'); await p.sync('fast pair');
  await p.eval('KR.back()'); await p.click('Two players'); await p.click('Face to face'); await p.click('Start'); await p.click('New game'); const turned = side => p.eval(`getComputedStyle(document.querySelector('.board .pc.${side} svg')).transform.startsWith('matrix(-1')`);
  eq([await turned('b'), await turned('w'), await p.eval("document.querySelector('.who.top').classList.contains('turned')")], [true, false, true], 'dark pieces and name face the other player'); await p.move('e2', 'e4'); await p.dragMove('e7', 'e5'); await p.sync('face to face');
});

test('two players: face to face, then Turn', async p => {
  await p.fresh({ oops: false, twoView: 'face' }); await p.put({ mode: 'two', moves: 'e2e4 e7e5' });
  const down = () => p.eval("(()=>{const f=q=>new DOMMatrix(getComputedStyle(document.querySelector(q)).transform).a<0,v=KR.view().board,t=v.flip?'w':'b',b=v.flip?'b':'w';return{far:f('.pc.'+t+' svg'),near:f('.pc.'+b+' svg'),name:f('.who.top')}})()");
  eq(await down(), { far: true, near: false, name: true }, 'far pieces face the far player'); await p.tool('Turn'); await p.sync('turned'); eq(await down(), { far: true, near: false, name: true }, 'after Turn, too');
});

// ---- looking back ----
test('review: steps, graph, leaving early, play from here', async p => {
  await p.fresh(SHOWY); const BLUNDER = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7';
  await p.put({ moves: BLUNDER.split(' ').slice(0, 6).join(' '), level: 5 }); await p.move('h5', 'f7'); await p.end(); await p.click('Look back'); const at = () => p.eval('KR.view().at()'), same = () => p.eval(`(()=>{const v=KR.view(),g=new ChessCore.Game(ChessCore.START_FEN,${JSON.stringify(BLUNDER.split(' '))}.slice(0,v.at()));let o='';for(let s=0;s<128;s++)if(!(s&0x88)&&(v.board.pc[s]?v.board.pc[s].p:0)!==g.pos.b[s])o+=ChessCore.sqName(s);return o})()`);
  eq(await at(), 7, 'starts at the end'); await p.until('KR.view().done()', 15000); has(await p.say(), 'strong moves out of 4', 'summary counts the child only'); eq([await p.off('Next'), await p.off('End'), await p.off('Start')], [true, true, false], 'at the end'); await p.tool('Start'); eq([await at(), await same()], [0, ''], 'start'); has(await p.say(), 'The start', 'text'); for (let i = 1; i <= 7; i++) { await p.tool('Next'); eq([await at(), await same()], [i, ''], 'step ' + i); }
  await p.tool('Back'); has(await p.say(), 'Fox played Nf6', 'move six'); has(await p.say(), 'Oops!', 'the blunder is named'); eq(await p.eval("document.querySelectorAll('.arrows .head').length"), 1, 'better move shown'); await p.tool('End'); has(await p.say(), 'Best move!', 'mate is the best move');
  const g = await p.eval("(()=>{const r=document.querySelector('.graph').getBoundingClientRect();return{x:r.x,y:r.y+r.height/2,w:r.width}})()"); await p.tap(g.x + 3, g.y); eq(await at(), 0, 'graph left'); await p.tap(g.x + g.w * 3 / 7, g.y); eq([await at(), await same()], [3, ''], 'graph middle'); await p.tap(g.x + g.w - 3, g.y); eq(await at(), 7, 'graph right');
  await p.click('Play from here'); has(await p.dialog(), 'The game is over here', 'cannot go on after mate'); await p.click('OK'); await p.tool('Back'); await p.tool('Back'); await p.click('Play from here'); eq([await p.screen(), (await p.moves()).split(' ').length], ['game', 5], 'from the middle'); await p.mine(); eq((await p.moves()).split(' ').length, 6, 'the friend moves'); await p.sync('from the middle');
  await p.eval('KR.home()'); await p.click('My games'); await p.click('You won'); await p.tool('Back'); await p.tool('Back'); await p.tool('Start'); await p.eval('KR.back()'); await p.sleep(500); eq(await p.screen(), 'games', 'left during the check'); await p.click('You won'); await p.tool('Start'); await p.click('Play from here'); has(await p.dialog(), 'Start a new game?', 'asks about the unfinished one'); await p.click('New game'); eq([await p.moves(), (await p.state()).mine], ['', true], 'from the start'); await p.sync('from the start');
  eq((await p.data()).games, 1, 'looking back counts nothing');
});
test('review: a mistake can be tried again, and is never praised', async p => {
  await p.fresh(SHOWY); const M = 'e2e4 e7e5 g1f3 b8c6 h1g1 g8f6'; await p.put({ moves: M, level: 3 }); await p.click('Game menu'); await p.click('Give up'); await p.click('Give up'); await p.end(); await p.click('Look back'); await p.until('KR.view().done()', 15000);
  has(await p.text(), 'Up is good for you', 'the graph explains itself'); has(await p.say(), 'New trophy: Detective!', 'the first look back earns a trophy');
  // Force a bad mark on move five (Rg1), better was a move of the same rook, then of another piece.
  for (const [best, words, ghosts] of [['h1h4', 'where it could go instead', 1], ['f1b5', 'a better move', 0]]) {
    await p.eval(`(()=>{const s=KR.view().scores;s.b4='${best}';s[4]=0;s[5]=600})()`); await p.tool('Start'); for (let i = 0; i < 5; i++) await p.tool('Next'); has(await p.say(), 'Oops! That was a big mistake.', 'named'); has(await p.say(), words, best);
    eq(await p.eval("document.querySelectorAll('.pc.ghost').length"), ghosts, 'the piece is shown where it stood'); has(await p.text(), 'Try a better move', 'button');
  }
  await p.tool('Next'); eq(await p.eval("document.querySelectorAll('.pc.ghost').length"), 0, 'ghost gone'); ok(!(await p.text()).includes('Try a better move'), 'ordinary button again'); await p.tool('Back');
  await p.click('Try a better move'); eq([await p.moves(), (await p.state()).mine], ['e2e4 e7e5 g1f3 b8c6', true], 'back before the mistake'); await p.sync('try again');
  // Two rooks and a queen up, the queen is given away: not a good move.
  await p.put({ level: 1, start: '1nb1kbn1/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1', moves: 'e2e4 d7d6 d1g4 a7a6 a2a3 c8g4' }); await p.click('Game menu'); await p.click('Give up'); await p.click('Give up'); await p.end(); await p.click('Look back'); await p.until('KR.view().done()', 15000); await p.tool('Back'); ok(/Hmm|Oops/.test(await p.say()), 'queen given away while far ahead: ' + await p.say());
});
test('ending: Play again is still there without the result box', async p => {
  await p.fresh(SHOWY); await p.put({ moves: SCHOLAR }); await p.move('h5', 'f7'); await p.end(); await p.sleep(500); await p.outside(); eq((await p.state()).modals, 0, 'box closed'); await p.click('Game menu'); await p.click('Play again'); eq([await p.screen(), await p.moves()], ['game', ''], 'new game');
});
test('review: dark, given up, and two-player games', async p => {
  await p.fresh(FAST); await p.put({ human: -1, level: 3, moves: 'e2e4 e7e5 g1f3' }); await p.click('Game menu'); await p.click('Give up'); await p.click('Give up'); await p.end(); await p.click('Look back'); eq(await p.eval('KR.view().board.flip'), true, 'dark at the bottom'); await p.until('KR.view().done()', 15000); has(await p.say(), 'out of 1', 'one move by the child');
  await p.click('Play from here'); eq([await p.moves(), (await p.state()).mine, await p.eval('KR.view().board.flip')], ['e2e4 e7e5 g1f3', true, true], 'a given-up game can go on'); await p.sync('go on'); await p.eval('KR.home()');
  await p.click('My games'); await p.click('Kitten won'); await p.tool('Start'); await p.click('Play from here'); await p.click('New game'); await p.mine(); eq((await p.moves()).split(' ').length, 1, 'the friend opens again'); eq(await p.off('Take back'), true, 'its move stays'); await p.sync('dark from the start');
  await p.put({ mode: 'two', moves: 'e2e4 e7e5 f1c4' }); await p.click('Game menu'); await p.click('Agree on a draw'); await p.click('Yes, draw'); await p.end(); await p.click('Look back'); await p.until('KR.view().done()', 15000); has(await p.say(), 'Together you played', 'summary'); await p.tool('Back'); has(await p.say(), 'Ben played e5', 'names'); await p.click('Play from here'); eq([await p.moves(), await p.eval('KR.view().cur.mode'), await p.eval('KR.view().cur.names.b')], ['e2e4 e7e5', 'two', 'Ben'], 'two players go on'); await p.move('d2', 'd4'); await p.sync('two go on');
});
test('trophies: a replay from the start is a full game again', async p => {
  await p.fresh(FAST); await p.put({ level: 5, moves: SCHOLAR }); await p.move('h5', 'f7'); await p.end(); await p.click('Look back'); await p.tool('Back'); await p.click('Play from here'); await p.move('h5', 'f7'); await p.end();
  eq((await p.data()).wins, { 5: 1 }, 'going on from an old game is not a new win over Fox'); await p.click('Play again'); eq([await p.moves(), await p.eval('KR.view().cur.start===ChessCore.START_FEN')], ['', true], 'a new full game');
  await p.stub({ move: SCHOLAR.split(' ').filter((m, i) => i % 2) }); for (const m of SCHOLAR.split(' ').filter((x, i) => i % 2 === 0)) { await p.move(m.slice(0, 2), m.slice(2)); await p.mine(); } await p.move('h5', 'f7'); await p.end(); eq((await p.data()).wins, { 5: 2 }, 'a full fair win after "Play again"');
});
test('trophies: "All by myself" needs a game without take-backs', async p => {
  await p.fresh({ motion: false }); const solo = async () => (await p.data()).badges.includes('solo');
  await p.stub({ oops: { oops: true, mate: false, reply: 'c6e5' } }); await p.put({ level: 4, moves: SCHOLAR }); await p.sleep(80); await p.dragMove('h5', 'e5'); await p.dialogOpens('Are you sure?'); await p.calm(); await p.click('Take it back'); await p.move('h5', 'f7'); await p.end(); const a = await solo();
  await p.click('Look back'); await p.tool('Back'); await p.click('Play from here'); await p.move('h5', 'f7'); await p.end(); eq([a, await solo()], [false, false], 'given after [an oops take-back, replaying the last move of an old game]');
});
test('trophies: comeback needs a real deficit', async p => {
  // An even queen swap, the friend taking first, then a win. The child was never really behind.
  await p.fresh(FAST); await p.put({ level: 2, moves: 'e2e4 d7d5 e4d5 d8d5 d1f3 d5f3 g1f3 e7e5 f1c4 a7a6 c4d5 a6a5 f3g5 a5a4', kind: 'normal' });
  const g = new C.Game(C.START_FEN, (await p.moves()).split(' ')); ok(g.moves.length === 14, 'line is legal'); await p.stub({ move: 'b7b6' }); await p.move('d5', 'f7'); await p.mine(); await p.click('Game menu'); await p.eval('KR.back()');
  await p.eval("KR.view().cur.clock={base:3e5,inc:0};KR.view().cur.left={w:3e5,b:1}"); const m = await p.moves(); await p.put({ level: 2, moves: m + ' b1c3', clock: 3e5, left: { w: 3e5, b: 1 } }); await p.end(); eq((await p.state()).winner, 1, 'won on time'); ok(!(await p.data()).badges.includes('comeback'), 'the Comeback trophy was given for an even swap');
});

test('opening names follow the game and go away when it leaves the opening', async p => {
  await p.fresh(FAST); await p.put({ mode: 'two', moves: 'd2d4' }); has(await p.say(), "This is the Queen's Pawn.", 'first move');
  await p.move('f7', 'f5'); has(await p.say(), 'This is the Dutch Defence.', 'reply');
  for (const [a, b] of [['f2', 'f4'], ['e8', 'f7'], ['g2', 'g4'], ['e7', 'e6']]) { await p.move(a, b); ok(!/Dutch|This is/.test(await p.say()), 'name still shown after ' + a + b + ': ' + await p.say()); }
  for (let i = 0; i < 4; i++) await p.tool('Take back'); has(await p.say(), 'This is the Dutch Defence.', 'back in the opening');
  await p.put({ mode: 'two', moves: 'e2e4 e7e5 g1f3 b8c6' }); await p.move('f1', 'c4'); has(await p.say(), 'This is the Italian Game.', 'Italian'); await p.move('g8', 'f6'); await p.move('d2', 'd3'); await p.move('f8', 'e7'); await p.move('e1', 'g1'); await p.move('e8', 'g8'); has(await p.say(), 'This is the Two Knights Defence.', 'a longer line gets its own name');
  await p.put({ mode: 'cpu', level: 1, moves: 'd2d4 f7f5 f2f4 e8f7' }); eq(await p.say(), 'Your move.', 'against the computer');
});

module.exports = { wrap, open, C };
// ---- runner ----
if (require.main === module) (async () => {
  const slow = /^(setup: (every|prac|head)|clock|moves: prom)/, queue = S.filter(s => s[0].includes(only)).sort((a, b) => slow.test(b[0]) - slow.test(a[0])), n = queue.length; // long ones first
  await Promise.all(Array.from({ length: Math.min(PHONES, n) }, async () => {
    let p;
    try {
      p = wrap(await open({ w: 360, h: 740, scale: 1 }));
      while (queue.length) {
        const [name, fn] = queue.shift(), t = Date.now();
        try { await fn(p); if (p.errors.length) throw new Bad('page errors: ' + p.errors.join(' | ').slice(0, 600)); }
        catch (e) { fails.push(name); console.log('FAIL ' + name + ': ' + (e instanceof Bad ? e.message : e.stack)); }
        if (process.env.KR_TIMES) console.log('  ' + name + ' ' + (Date.now() - t) + ' ms');
      }
    } catch (e) { fails.push('phone'); console.log('FAIL phone: ' + e.stack); }
    finally { if (p) await p.close(); }
  }));
  console.log(`ui-game: ${n - fails.length} of ${n} scenarios passed in ${Math.round((Date.now() - T0) / 1000)} s`);
  process.exit(fails.length ? 1 : 0);
})();

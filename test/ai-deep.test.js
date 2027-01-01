// Computer player, hints, Oops helper and the Worker bridge, in depth.
// Runs its parts side by side in 4 processes; the last part opens one headless Edge.  One part only: node ai-deep.test.js strong
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const C = require('../www/js/core.js'), A = require('../www/js/ai.js'), Z = require('../www/js/puzzles.js');
const START = C.START_FEN, V = [0, 100, 320, 330, 500, 900, 0];
const T0 = Date.now(), left = s => Date.now() - T0 < s * 1000;
let bad = 0, n = 0; const notes = [];
const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 25) console.log('FAIL', m); } };
const rng = seed => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const any = (r, l) => l[Math.floor(r() * l.length)];

// Practice games and head starts exactly as app.js has them.
const app = fs.readFileSync(path.join(__dirname, '../www/js/app.js'), 'utf8');
const cut = (from, to) => { const i = app.indexOf(from), j = app.indexOf(to, i); if (i < 0 || j < 0) throw new Error('app.js changed: ' + from); return app.slice(i, j + to.length); };
const { KINDS, STARTS, headStart, mirror } = new Function('C', cut('var KINDS = {', '\n  };') + cut('var STARTS = {', '};') + cut('function headStart(', '\n  }') + cut('function mirror(', '\n  }') + 'return {KINDS,STARTS,headStart,mirror};')(C);
const practice = Object.keys(KINDS).filter(k => KINDS[k][2]).flatMap(k => [KINDS[k][2], mirror(KINDS[k][2])]);
const heads = Object.keys(STARTS).filter(k => k !== 'none').flatMap(k => [headStart(k, -1), headStart(k, 1)]);
// Swap colours of any position.
const flip = fen => { const f = fen.split(' '), sw = s => s.replace(/[a-z]/gi, c => c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());
  return [sw(f[0].split('/').reverse().join('/')), f[1] === 'w' ? 'b' : 'w', f[2] === '-' ? '-' : sw(f[2]).split('').sort().join(''), f[3] === '-' ? '-' : f[3][0] + (9 - f[3][1]), f[4], f[5]].join(' '); };
const flipU = u => u[0] + (9 - u[1]) + u[2] + (9 - u[3]) + (u[4] || '');
const back = u => u.slice(2, 4) + u.slice(0, 2);
const playout = (r, fen, k) => { const g = new C.Game(fen); while (k-- > 0 && !g.outcome()) g.play(any(r, g.pos.legal())); return g; };
function sparse(r, pieces) { for (;;) {
  const b = Array(64).fill(1); for (const c of 'Kk' + pieces) { let s; do s = Math.floor(r() * 64); while (b[s] !== 1 || (/p/i.test(c) && (s < 8 || s > 55))); b[s] = c; }
  const fen = [0, 1, 2, 3, 4, 5, 6, 7].map(i => b.slice(i * 8, i * 8 + 8).join('').replace(/1+/g, m => m.length)).join('/') + (r() < 0.5 ? ' w' : ' b') + ' - - 0 1';
  if (!C.validateFen(fen) && !new C.Game(fen).outcome()) return fen; } }

const PARTS = {
  // Every friend, always a legal move; practice starts are real chess positions; weak friends can be beaten; scores do not care about colour.
  weak() {
    for (const f of practice.concat(heads)) { ok(C.validateFen(f) === null, 'start position ' + f + ': ' + C.validateFen(f)); const p = new C.Position(f); ok(!p.legal().some(m => Math.abs(p.b[C.mTo(m)]) === 6), 'a king can be captured from the start position ' + f); }
    const r = rng(7), cases = [];
    for (let i = 0; i < 45; i++) cases.push(playout(r, START, r() * 160));
    for (const f of practice.concat(heads)) { cases.push(new C.Game(f)); for (let i = 0; i < 2; i++) cases.push(playout(r, f, r() * 60)); }
    const sets = ['Q', 'q', 'R', 'r', 'P', 'p', 'PP', 'pp', 'PPpp', 'BNp', 'PPPppp', 'QQQqqq', 'NNN', 'pR', 'PPPPPP', 'pppppp'];
    for (let i = 0; i < 64; i++) cases.push(new C.Game(sparse(r, sets[i % sets.length])));
    const live = cases.filter(g => !g.outcome()); let calls = 0;
    for (let l = 1; l <= 8; l++) for (const g of live) { let x, e = ''; try { x = A.chooseMove(g.startFen, g.uciMoves(), l, { rng: r, timeMs: l > 6 ? 12 : undefined }); } catch (err) { e = err.message; } calls++; ok(x && x.move && g.pos.findUci(x.uci) === x.move, `level ${l} in ${g.pos.fen()} gave ${x && x.uci} ${e}`); }
    for (const f of ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3']) for (let l = 1; l <= 8; l++) ok(A.chooseMove(f, [], l) === null, 'level ' + l + ' must return null when the game is over');
    notes.push(`${calls} moves legal in ${live.length} positions`);

    let same = 0; for (const g of live) { const f = g.pos.fen(), m = flip(f), a = A.evaluate(new C.Position(f)), b = A.evaluate(new C.Position(m)); ok(a === b, 'evaluation differs with colours swapped ' + f + ' ' + a + ' ' + b);
      const y = {}; A.scoreAll(m, [], 0).forEach(o => { y[o.uci] = o.score; }); ok(A.scoreAll(f, [], 0).every(o => y[flipU(o.uci)] === o.score), 'move scores differ with colours swapped ' + f); same++; }

    // A beginner who plays mate in one, takes what is free, and otherwise moves at random. Fixed seeds, so always the same games.
    const val = [0, 1, 3, 3, 5, 9, 0];
    const beginner = (g, rr) => { const p = g.pos, l = p.legal(); let best = [], bv = 0.5;
      for (const m of l) { p.make(m); const mate = p.isMate(), free = !p.attacked(C.mTo(m), p.turn); p.unmake(m); if (mate) return m; const cap = m & C.F_EP ? 1 : Math.abs(p.b[C.mTo(m)]), up = C.mPromo(m) === 5; if (!cap && !up) continue;
        const v = (cap ? val[cap] : 0) + (up ? 8 : 0) - (free ? 0 : val[Math.abs(p.b[C.mFrom(m)])]); if (v > bv) { bv = v; best = [m]; } else if (v === bv && v > 0.5) best.push(m); }
      return any(rr, best.length ? best : l); };
    const score = {};
    for (const [l, games] of [[1, 40], [2, 40], [3, 16]]) { const rr = rng(500 + l), s = score[l] = { win: 0, draw: 0, lose: 0, n: 0 };
      for (let k = 0; k < games && left(l === 1 ? 35 : 50); k++) { const g = new C.Game(), me = k % 2 ? -1 : 1; let o; while (!(o = g.outcome()) && g.moves.length < 240) g.play(g.pos.turn === me ? beginner(g, rr) : A.chooseMove(START, g.uciMoves(), l, { rng: rr }).uci); s.n++; s[!o || !o.winner ? 'draw' : o.winner === me ? 'win' : 'lose']++; } }
    notes.push('beginner v Chick/Bunny/Kitten won ' + [1, 2, 3].map(l => score[l].win + '/' + score[l].n).join(' '));
    ok(score[1].win >= score[1].n * 0.5, 'a beginner should beat Chick more often than not: ' + JSON.stringify(score[1])); ok(score[2].n < 30 || score[2].win >= 3, 'a beginner should sometimes beat Bunny: ' + JSON.stringify(score[2])); ok(score[2].n < 30 || score[1].win / score[1].n > score[2].win / score[2].n && (score[3].n < 10 || score[2].win / score[2].n > score[3].win / score[3].n), 'each friend should be harder than the one before');
  },

  // Strong friends: mates, easy endings, no thrown-away wins, thinking time.
  strong() {
    for (const [k, m] of [['m1', 1], ['m2', 2], ['m3', 3]]) for (const [fen] of Z[k].slice(0, 32)) { const x = A.search(fen, [], { depth: 9, timeMs: 4000 }); ok(x.score === A.MATE - (2 * m - 1), `mate in ${m} scored ${x.score} in ${fen}`); ok(C.keepsMate(new C.Position(fen), x.move, m), `mate in ${m} missed: ${x.uci} in ${fen}`); }
    const r = rng(11); for (let l = 5; l <= 7; l++) for (const [fen] of Z.m1.slice(0, 60)) { const x = A.chooseMove(fen, [], l, { rng: r, timeMs: 300 }); ok(C.keepsMate(new C.Position(fen), x.move, 1), `level ${l} missed mate in 1: ${x.uci} in ${fen}`); }
    // Winning with a lone king to chase, both colours, against good defence.
    for (const [set, l] of [['Q', 6], ['Q', 7], ['Q', 8], ['RR', 6], ['R', 7], ['R', 8], ['QP', 7], ['RR', 8]]) for (let i = 0; i < 2; i++) { let f; do f = sparse(r, i ? set.toLowerCase() : set); while (new C.Position(f).inDanger(i ? -1 : 1).length);
      const g = new C.Game(f), me = i ? -1 : 1; let o; while (!(o = g.outcome()) && g.moves.length < 130) g.play(g.pos.turn === me ? A.chooseMove(f, g.uciMoves(), l, { rng: r, timeMs: 60 }).uci : A.search(f, g.uciMoves(), { depth: 5, timeMs: 30 }).uci); ok(o && o.winner === me, `level ${l} did not win ${f}: ${JSON.stringify(o)} after ${g.moves.length}`); }
    for (const f of ['4k3/8/8/8/8/2n5/8/R3K2R w - - 96 90', '6k1/8/6K1/8/8/8/8/R7 w - - 99 90', '4k3/8/8/8/8/8/P7/K6R w - - 98 90', '4k3/8/8/8/8/8/P7/K6R w - - 99 90']) for (let l = 6; l <= 8; l++) { const g = new C.Game(f), x = A.chooseMove(f, [], l, { rng: r, timeMs: 300 }), info = g.play(x.uci), o = g.outcome(); ok(o ? o.winner === 1 : info.captured || Math.abs(info.piece) === 1 || g.pos.half < 99, `level ${l} lets the fifty-move draw happen in ${f}: ${x.uci}`); }
    // Position already seen twice: do not let the third time happen when winning.
    let three = 0; for (let i = 0; i < 200 && three < 30; i++) { const s = sparse(r, ['Qpp', 'RRp', 'Rppp', 'QRr', 'QBnp'][i % 5]), g = new C.Game(s); if (g.pos.turn !== 1) continue;
      const quiet = () => { const m = g.pos.legal().find(x => !g.pos.isCapture(x) && !(x >> 14) && Math.abs(g.pos.b[C.mFrom(x)]) !== 1); return m ? C.uci(m) : ''; }, go = u => u && g.play(u) && !g.outcome(); const a = quiet(); if (!go(a)) continue; const b = quiet(); if (!go(b) || ![back(a), back(b), a, b].every(go)) continue; if (A.search(g.pos.fen(), [], { depth: 5, timeMs: 150 }).score < 400) continue;
      three++; for (const l of [6, 7, 8]) { const k = new C.Game(s, g.uciMoves()); k.play(A.chooseMove(s, g.uciMoves(), l, { rng: r, timeMs: 150 }).uci); let draw = k.outcome() && !k.outcome().winner; if (!k.outcome()) for (const y of k.pos.legal()) { k.play(y); const o = k.outcome(); if (o && o.reason === 'repetition') draw = true; k.undo(); } ok(!draw, `level ${l} gives a won game away by repetition: ${s} ${g.uciMoves().join(' ')}`); } }
    notes.push(three + ' repetition traps avoided');
    let games = 0; for (let k = 0; k < 6 && left(40); k++) { const l = 6 + k % 3, g = new C.Game(), me = k % 2 ? -1 : 1; let o; while (!(o = g.outcome()) && g.moves.length < 240) g.play(g.pos.turn === me ? A.chooseMove(START, g.uciMoves(), l, { rng: r, timeMs: 60 }).uci : A.chooseMove(START, g.uciMoves(), 1, { rng: r }).uci); games++; ok(o && o.winner === me, `level ${l} did not beat Chick: ${JSON.stringify(o)} ${g.pos.fen()}`); }
    notes.push(games + ' full games won');
    for (const f of ['r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 8', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1']) for (const [l, t] of [[7, 0], [8, 0], [8, 150], [7, 80]]) { const want = t || A.LEVELS[l - 1].timeMs, s = performance.now(); A.chooseMove(f, [], l, { timeMs: t }); const ms = performance.now() - s; ok(ms < want + 500, `level ${l} took ${Math.round(ms)} ms of ${want}`); }
  },

  // The Oops helper: speaks up for real blunders, stays quiet otherwise.
  oops() {
    // Nothing is lost here. The other side could only step back to a square it has stood on before.
    for (const [f, mv] of [[KINDS.rook[2], 'a1a4 d5e5 a4a1'], [KINDS.rook[2], 'e1d1 d5e5 d1e1'], [KINDS.rooks[2], 'a1a4 d5e5 a4a1'], ['8/8/8/4k3/8/8/8/3QK3 w - - 0 1', 'd1a4 e5d5 a4d1 d5e5 d1a4'], [START, 'e2e4 d7d5 e4d5 d8d5 b1c3 d5e4 c3e4 g8f6 e4c3 f6g8 g1f3 g8f6 f3g1']]) { const x = A.checkOops(f, mv.split(' '), { timeMs: 260 }); ok(!x.oops, `false alarm after ${mv} in ${f}: ${JSON.stringify(x)}`); }
    for (const [f, mv] of [[KINDS.rook[2], 'a1a4 d5e5 a4e4'], [START, 'e2e4 e7e5 d1h5 b8c6 h5h7'], [START, 'f2f3 e7e5 g2g4'], [START, 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5e5']]) { const x = A.checkOops(f, mv.split(' '), { timeMs: 260 }); ok(x.oops, `no warning after ${mv} in ${f}: ${JSON.stringify(x)}`); }
    const r = rng(31), c = { queen: [0, 0], mate: [0, 0], fine: [0, 0], trade: [0, 0] }; let replies = 0;
    for (let k = 0; k < 60 && left(38); k++) {
      const g = new C.Game(); const a = 2 + k % 4, stop = 8 + Math.floor(r() * 60); while (!g.outcome() && g.moves.length < stop) g.play(A.chooseMove(START, g.uciMoves(), a, { rng: r }).uci); if (g.outcome()) continue;
      const mv = g.uciMoves(), side = g.pos.turn, best = A.search(START, mv, { depth: 6, timeMs: 350 }); if (Math.abs(best.score) > 500) continue; const seen = {};
      const sound = A.chooseMove(START, mv, 6, { rng: r }).move; for (const m of [sound].concat(g.pos.legal().sort(() => r() - 0.5))) {
        const u = C.uci(m), all = mv.concat(u), cap = Math.abs(g.pos.b[C.mTo(m)]), me = Math.abs(g.pos.b[C.mFrom(m)]), p = new C.Game(START, all); if (p.outcome()) continue;
        let q = -1; for (let s = 0; s < 128; s++) if (!(s & 0x88) && p.pos.b[s] === 5 * side) q = s;
        const mate = p.pos.legal().some(y => { p.pos.make(y); const z = p.pos.isMate(); p.pos.unmake(y); return z; }), queen = q >= 0 && p.pos.exchange(q, -side) >= 500, trade = cap > 1 && Math.abs(V[cap] - V[me]) <= 10 && p.pos.attacked(C.mTo(m), -side);
        const kind = mate ? 'mate' : queen ? 'queen' : trade ? 'trade' : 'fine'; if (seen[kind]) continue; seen[kind] = 1;
        if (kind !== 'mate') { const deep = -A.search(START, all, { depth: 6, timeMs: 350 }).score, lost = best.score - deep; if (kind === 'queen' ? lost < 400 : lost > 90) continue; }
        const x = A.checkOops(START, all, { timeMs: 260 }); c[kind][0]++; if (x.oops) c[kind][1]++; if (x.reply) { replies++; ok(p.pos.findUci(x.reply), 'the arrow shows an illegal move ' + x.reply + ' in ' + p.pos.fen()); } } }
    notes.push(`warned: queen ${c.queen[1]}/${c.queen[0]}, mate in 1 ${c.mate[1]}/${c.mate[0]}; false alarms: quiet ${c.fine[1]}/${c.fine[0]}, trades ${c.trade[1]}/${c.trade[0]}; ${replies} arrows legal`);
    ok(c.queen[1] >= c.queen[0] * 0.9, 'too many lost queens go unnoticed ' + c.queen); ok(c.mate[1] >= c.mate[0] * 0.95, 'mate in 1 goes unnoticed ' + c.mate); ok(c.fine[1] + c.trade[1] <= Math.max(1, (c.fine[0] + c.trade[0]) * 0.06), 'too many false alarms ' + c.fine + ' ' + c.trade);
  },

  // The real page: Worker, cancel, page fallback, and the screens that use the scores.
  async page() {
    const { open, sleep } = require('./phone'), phone = await open().catch(() => sleep(4000).then(() => open())); /* a busy PC can miss the first start */ const S = JSON.stringify(START);
    const put = (start, moves, more) => phone.eval(`KR.home();KR.go('game',Object.assign({mode:'cpu',level:8,human:1,start:${JSON.stringify(start)},kind:'head',clock:null,left:null,moves:${JSON.stringify(moves)},hints:0,undos:0,date:'2026-01-01',names:{w:'Asha',b:'Dragon'}},${JSON.stringify(more || {})}))`);
    try {
      await phone.start('Asha');
      for (const mode of ['worker', 'page']) {
        if (mode === 'page') await phone.eval('Engine.forceLocal()'); ok(await phone.eval('Engine.mode()') === mode, 'engine runs on the ' + mode);
        let x = await phone.eval(`new Promise(res=>{let late=0;Engine.ask({cmd:'move',fen:${S},moves:['a2a3','a7a6'],level:8,timeMs:600},()=>late++);setTimeout(()=>{Engine.cancel();Engine.ask({cmd:'move',fen:${S},moves:[],level:2},v=>setTimeout(()=>res({late,uci:v&&v.uci}),900));},${mode === 'worker' ? 200 : 5});})`); ok(x.late === 0 && x.uci, mode + ': an answer came after cancel ' + JSON.stringify(x));
        x = await phone.eval(`new Promise(res=>{const got=[];for(let i=0;i<40;i++){const moves=i%2?['e2e4']:[];Engine.ask({cmd:'move',fen:${S},moves,level:1+i%6},(v,e)=>{got.push(!e&&!!v&&!!new ChessCore.Game(${S},moves).pos.findUci(v.uci));if(got.length===40)setTimeout(()=>res([got.length,got.every(Boolean)]),200);});}})`); ok(x[0] === 40 && x[1], mode + ': 40 quick asks ' + x);
        x = await phone.eval(`new Promise(res=>{let old=0,fresh=0;for(let k=0;k<10;k++){Engine.ask({cmd:'best',fen:${S},moves:[],depth:5,timeMs:100},()=>old++);Engine.cancel();}Engine.ask({cmd:'best',fen:${S},moves:[],depth:3,timeMs:100},()=>fresh++);setTimeout(()=>res([old,fresh]),1500);})`); ok(x[0] === 0 && x[1] === 1, mode + ': ask and cancel ten times ' + x);
        x = await phone.eval(`new Promise(res=>Engine.ask({cmd:'move',fen:${S},moves:['e2e5'],level:3},(v,e)=>res([v,e])))`); ok(x[0] === null && /illegal/.test(x[1]), mode + ': error is reported ' + x);
        await put(START, [], { level: 2, kind: 'normal' }); await phone.sleep(300); await phone.eval('Store.set().oops=false'); for (const [a, b] of [['a2', 'a3'], ['b2', 'b3'], ['h2', 'h3']]) { const k = await phone.eval('KR.view().game.moves.length'); await phone.move(a, b); await phone.until(`KR.view().game.moves.length===${k + 2}`, 9000).catch(() => ok(false, mode + ': no reply to ' + a + b)); } await phone.eval('Store.set().oops=true');
      }
      // A friend who is a queen up must not agree to a draw because the child moved a knight out and back.
      const f = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1', mv = 'g1f3 g8f6 f3g1 f6e4 b1c3 e4c3 b2c3 b8c6 g1f3 e7e5 f3g1 d7d5 g1f3 f7f6 f3g1 c8e6 g1f3 d8d6 f3g1 g7g6 g1f3 e8c8 f3g1 c8b8'.split(' ');
      for (const more of [[], ['g1f3', 'b8c8', 'f3g1', 'c8b8']]) { await put(f, mv.concat(more)); await phone.sleep(250); await phone.click('Game menu'); await phone.click('Ask for a draw'); await phone.until('KR.modals()', 6000); const over = await phone.eval('KR.view().state().over&&KR.view().state().over.reason'); ok(!over, 'a friend who is a queen up agreed to a draw' + (more.length ? ' after one repeated position' : '')); }
      // Look back: a harmless rook move that repeats nothing must not be called the big mistake.
      await phone.eval(`KR.home();KR.go('review',{mode:'cpu',level:1,human:1,start:KR.KINDS.rook[2],moves:['a1a4','d5e5','a4a1','e5e4','e1e2'],kind:'rook',result:'1-0',reason:'resign',winner:1,date:'2026-01-01',hints:0,undos:0,names:{w:'Asha',b:'Chick'},clock:null,left:null})`); await phone.sleep(2500);
      await phone.click('Start'); for (let i = 0; i < 3; i++) await phone.click('Next'); const say = await phone.eval("document.querySelector('.say').textContent"); ok(/Ra1/.test(say) && !/Oops/.test(say), 'look back calls a harmless move a big mistake: ' + say);
      ok(!phone.errors.length, 'page errors ' + phone.errors.join(' | '));
    } finally { await phone.close(); }
  }
};

const part = process.argv[2];
if (part) Promise.resolve().then(() => PARTS[part]()).catch(e => { bad++; console.log('FAIL', part, 'stopped:', e.stack); }).then(() => { console.log(`= ${part}: ${n - bad}/${n} checks passed in ${Math.round((Date.now() - T0) / 1000)} s; ${notes.join('; ')}`); process.exit(bad ? 1 : 0); });
else Promise.all(Object.keys(PARTS).map(k => new Promise(r => { const p = spawn(process.execPath, [__filename, k]); let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', c => { process.stdout.write(out); r(c); }); }))).then(cs => { const f = cs.filter(Boolean).length; console.log(f ? `ai-deep: ${f} of ${cs.length} parts failed` : 'ai-deep: ok'); process.exit(f ? 1 : 0); });

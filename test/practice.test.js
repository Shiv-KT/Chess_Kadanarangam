/* Tournament practice without a screen: the famous games, the endgame positions, the king and pawn table and the ninth friend.
 *   node test/practice.test.js            the jobs side by side
 *   node test/practice.test.js facts      one job: table | facts | advice | match
 * endgames.json holds positions a clumsy child gets into, with the exact result and the right moves from an endgame table. */
const C = require('../www/js/core.js'), A = require('../www/js/ai.js'), P = require('../www/js/practice.js'), L = require('../www/js/lessons.js'), crypto = require('crypto');
const T0 = Date.now(), JOBS = ['table', 'facts', 'advice', 'match'], job = process.argv[2];
if (!job) {
  let left = JOBS.length, fails = 0, sum = 0;
  for (const j of JOBS) require('child_process').execFile(process.execPath, [__filename, j], (e, out) => { const told = /(\d+) checks/.exec(out); if (e || !told) { fails++; if (!told) console.log(j + ' gave no report'); } sum += +(told || [0, 0])[1]; if (e || j === 'match') console.log(out.trim()); if (!--left) { console.log('practice: ' + sum + ' checks, ' + (fails ? fails + ' jobs FAILED' : 'ok') + ', ' + Math.round((Date.now() - T0) / 1000) + ' s'); process.exit(fails ? 1 : 0); } });
  return;
}
let n = 0, bad = 0; const ok = (v, what) => { n++; if (!v) { bad++; console.log('FAIL ' + what); } return !!v; };

// ---- king and pawn against king: solved again here, by the rule engine alone, for the c file ----
if (job === 'table') {
  const sqs = 64, P0 = [], fen = (w, b, p, t) => { const g = Array(64).fill(''); g[w] = 'K'; g[b] = 'k'; g[p] = 'P'; let o = ''; for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const x = g[r * 8 + f]; if (x) { o += (e || '') + x; e = 0; } else e++; } o += (e || '') + (r ? '/' : ''); } return o + ' ' + t; };
  for (let r = 6; r > 0; r--) for (let w = 0; w < sqs; w++) for (let b = 0; b < sqs; b++) { const p = r * 8 + 2; if (w === b || w === p || b === p) continue; for (const t of 'wb') { const f = fen(w, b, p, t) + ' - - 0 1'; if (!C.validateFen(f)) P0.push(f); } }
  const id = new Map(P0.map((f, i) => [f.slice(0, -8), i])), v = new Int8Array(P0.length), kids = P0.map((f, i) => { const p = new C.Position(f), ms = p.legal(); if (!ms.length) { v[i] = 1; return []; } return ms.map(m => { p.make(m); const k = id.get(p.fen().split(' ').slice(0, 2).join(' ')); let out = k === undefined ? -1 : k; if (C.mPromo(m) >= 4 && !p.legal().some(x => p.isCapture(x)) && (p.isMate() || p.hasLegal())) out = -2; p.unmake(m); return out; }); });
  for (let ch = 1; ch;) { ch = 0; for (let i = 0; i < P0.length; i++) { if (v[i]) continue; const good = P0[i].includes(' w ') ? 2 : 1, q = kids[i].map(k => k === -1 ? 1 : k === -2 ? 2 : v[k]); if (q.includes(good)) { v[i] = good; ch++; } else if (q.every(x => x === 3 - good)) { v[i] = 3 - good; ch++; } } }
  let wrong = 0, turned = 0; const flip = f => { const [b, t] = f.split(' '); return b.split('/').reverse().map(r => r.replace(/[a-z]/gi, c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('/') + (t === 'w' ? ' b' : ' w') + ' - - 0 1'; }, side = f => f.split(' ')[0].split('/').map(r => [...r].reverse().join('')).join('/') + f.slice(f.indexOf(' '));
  P0.forEach((f, i) => { const want = v[i] === 2 ? 1 : 0; if (A.pawnEnding(f) !== want) wrong++; if (i % 7 === 0 && (A.pawnEnding(flip(f)) !== want || A.pawnEnding(side(f)) !== want)) turned++; });
  ok(P0.length > 40000 && !wrong, 'king and pawn table: ' + wrong + ' of ' + P0.length + ' positions wrong'); ok(!turned, 'king and pawn table turned round: ' + turned + ' wrong');
  ok(A.pawnEnding(C.START_FEN) === -1 && A.pawnEnding('4k3/8/8/8/8/8/8/R3K3 w - - 0 1') === -1 && A.pawnEnding('4k3/8/8/8/8/8/PP6/4K3 w - - 0 1') === -1, 'other endings are not judged');
}
if (job === 'facts') {
// ---- famous games ----
const ids = P.GAMES.concat(P.ENDINGS).map(x => x.id); ok(new Set(P.GAMES.map(x => x.id)).size === P.GAMES.length && new Set(P.ENDINGS.map(x => x.id)).size === P.ENDINGS.length && ids.every(x => /^[a-z]+$/.test(x)), 'ids are single words, used once');
const LENGTH = { legal: 13, reti: 21, opera: 33, immortal: 45 };
for (const z of P.GAMES) { const g = new C.Game(); let fine = true; for (const s of z.moves.split(' ')) { const m = g.pos.fromSan(s); if (!ok(m && g.pos.san(m) === s, z.id + ': ' + s + ' is not how this move is written')) { fine = false; break; } g.play(m); } const o = g.outcome(); ok(fine && o && o.reason === 'checkmate' && o.winner === 1, z.id + ' does not end in mate by White'); ok(g.moves.length === LENGTH[z.id], z.id + ' has ' + g.moves.length + ' moves'); ok(z.title && z.sub && z.story && z.white && z.black, z.id + ' texts'); }
// ---- endgames ----
const only = f => { const p = new C.Position(f), t = p.turn; return p.legal().filter(m => { p.make(m); const q = p.fen(), v = A.pawnEnding(q); p.unmake(m); return f.includes('P') ? (t === 1 ? v === 1 : v !== 1) : false; }).map(C.uci); };
for (const z of P.ENDINGS) {
  ok(!C.validateFen(z.fen), z.id + ' is not a legal position'); ok(['queen', 'mate', 'take', 'draw'].includes(z.goal), z.id + ' goal'); const p = new C.Position(z.fen), v = A.pawnEnding(z.fen); ok(p.hasLegal() && !p.inCheck(), z.id + ' cannot begin');
  if (v >= 0) ok(v === (z.goal === 'draw' ? 0 : 1), z.id + ': the king and pawn table says ' + (v ? 'win' : 'draw'));
  else { const r = A.search(z.fen, [], { timeMs: 1200, sharp: true }); ok(z.goal === 'draw' ? Math.abs(r.score) < 250 : r.score > 250, z.id + ' scores ' + r.score); }
}
const E = id => P.ENDINGS.find(z => z.id === id).fen;
ok(only(E('run')).join() === 'a4a5', 'run: only the pawn move wins'); ok(only(E('face')).join() === 'd5e5', 'face: only one move wins'); ok(only(E('lead')).sort().join() === 'e1d2,e1f2', 'lead: only king moves win'); ok(only(E('corner')).join() === 'd7c8', 'corner: only one move draws'); ok(only(E('hold')).join() === 'e6f6', 'hold: only one move draws');
ok(A.search(E('break'), [], { timeMs: 800, sharp: true }).uci === 'b5b6' && A.search(E('bridge'), [], { timeMs: 1500, sharp: true }).uci === 'f1f4', 'break and bridge begin as taught');
// What the lessons say about these endings.
const step = (id, i) => L.find(l => l.id === id).steps[i]; ok(L.length === 23, 'number of lessons');
ok(only(step('pawnend', 1).fen).join() === 'a4a5' && only(step('pawnend', 4).fen).join() === 'd5e5' && only(step('pawnend', 6).fen).sort().join().includes('e6d6,e6f6'), 'pawn lesson: the moves asked for are the ones that win');
ok(A.pawnEnding(step('pawnend', 2).fen) === 0, 'pawn lesson: this king does catch the pawn'); ok(only(step('pawnend', 5).fen).every(u => u.startsWith('e1')), 'pawn lesson: the king goes first');
{ const f = step('pawnend', 0).fen, g = step('pawnend', 0).glow, box = new Set(g); ok(g.length === 16 && box.size === 16 && box.has('a4') && box.has('e4') && box.has('e8') && box.has('a8') && new C.Position(f).bk === C.sqFrom('f4'), 'pawn lesson: the box'); }
for (const i of [3, 4, 5, 6]) { const s = step('rookend', i), r = A.search(s.fen, [], { timeMs: 1500, sharp: true }), p = new C.Position(s.fen); for (const u of s.ok) { const m = p.findUci(u); ok(m, 'rook lesson: ' + u + ' is legal'); if (!m) continue; p.make(m); const w = -A.search(p.fen(), [], { timeMs: 900, sharp: true }).score; p.unmake(m); ok(i < 5 ? w > 250 : w > -250, 'rook lesson step ' + (i + 1) + ': ' + u + ' scores ' + w + ', best is ' + r.uci + ' with ' + r.score); } }
// ---- the ninth friend, and the other eight as they were ----
ok(A.LEVELS.length === 9 && A.LEVELS[8].name === 'Elephant' && A.LEVELS[8].sharp && A.LEVELS.slice(0, 8).every(l => !l.sharp), 'nine friends, one of them sharp');
{ const h = crypto.createHash('md5'); for (const f of ['r1bqk2r/pp2bppp/2n1pn2/2pp4/3P4/2N1PN2/PPPBBPPP/R2QK2R w KQkq - 0 8', '8/5pk1/6p1/2p4p/2P2P1P/1P3KP1/8/8 w - - 0 40', 'r4rk1/pp3ppp/2n1b3/q1pp2B1/8/P1Q2NP1/1PP1PP1P/2KR3R w - - 0 15', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1']) for (const d of [2, 4, 6]) { const r = A.search(f, [], { depth: d }); h.update([r.uci, r.score, r.nodes].join()); } const x = h.digest('hex'); ok(x === 'c0b91ad339a53a8d6d3f6c28c71abd68', 'the plain search changed: ' + x); }
for (const [f, m] of [['6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a8'], ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 4', 'h5f7']]) { const r = A.chooseMove(f, [], 9, { timeMs: 500 }); ok(r.uci === m && r.score > A.MATE_ZONE, 'Elephant misses mate in ' + f); }
{ let t = Date.now(); A.chooseMove('r1bqk2r/pp2bppp/2n1pn2/2pp4/3P4/2N1PN2/PPPBBPPP/R2QK2R w KQkq - 0 8', [], 9, { timeMs: 900 }); t = Date.now() - t; ok(t < 1100, 'Elephant keeps to its time: ' + t); t = Date.now(); A.chooseMove('4k3/8/8/8/8/8/8/4K2R b K - 0 1', [], 9, {}); ok(Date.now() - t < 9000, 'and to its longest time'); }
}
// ---- hints and verdicts in the endgames, against exact results ----
if (job === 'advice') {
  const X = require('./endgames.json'), hints = X.filter(x => x[2] !== 'loss' && (x[0] === 'wall' || x[2] === 'win')).filter((x, i) => i % 2 === 0), wrong = [];
  for (const [id, f, , good] of hints) { const r = A.guide(f, [], 240); if (!good.split(' ').includes(r.uci)) wrong.push(id + ' ' + f + ' ' + r.uci); }
  ok(hints.length > 80 && wrong.length <= hints.length * 0.04, wrong.length + ' of ' + hints.length + ' hints spoil the game:\n  ' + wrong.join('\n  '));
  // The limits in SCREENS.ending: 300 for sure, 120 gone, -190 even, -300 lost.
  const row = (p, t) => { for (let s = 0; s < 128; s++) if (!(s & 0x88) && p.b[s] === t) return (s >> 4) + 1; return 0; };
  for (const [id, f, res] of X.filter((x, i) => i % 3 === 0)) { const r = A.search(f, [], { timeMs: 120, sharp: true }), deep = r.depth >= 10 || Math.abs(r.score) > A.MATE_ZONE, p = new C.Position(f);
    if (id === 'wall') { ok(res !== 'loss' || r.score <= -190, 'a lost game counts as saved: ' + f + ' ' + r.score); ok(res !== 'draw' || r.score >= -300, 'a drawn game counts as lost: ' + f + ' ' + r.score); if (row(p, 1) && row(p, 4) && row(p, -4) && row(p, 1) <= 6 && row(p, 6) <= 5 && !p.inCheck()) ok(res === 'draw', 'the wall does not hold: ' + f); }
    else { ok(res !== 'win' || !deep || r.score >= 120, 'a won game counts as gone: ' + f + ' ' + r.score); ok(res === 'win' || r.score < 300, 'a game that is not won counts as won: ' + f + ' ' + r.score); } }
  // A position that came up before must not turn the hint into a mistake.
  const face = P.ENDINGS.find(z => z.id === 'face').fen; ok(A.guide(face, 'd5e5 e7d7 e5d5 d7e7 d5e5 e7d7 e5f5 d7e7'.split(' '), 400).uci === 'f5e5', 'the hint after moving to and fro');
  ok(A.slip('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2e4', 1) === 1 && A.slip('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e1d2', 1) === 0, 'slips in a won ending'); ok(A.slip('4kR2/8/4K3/4P3/8/8/8/8 b - - 0 1', 'e8f8', 0) === 2, 'the only move left is no slip');
  { const t = Date.now(); let i = 0; const g = new C.Game(P.ENDINGS.find(z => z.id === 'bridge').fen); while (!g.outcome() && i++ < 25) { g.play(g.pos.findUci(A.guide(g.start || P.ENDINGS.find(z => z.id === 'bridge').fen, g.uciMoves(), 240).uci)); if (g.outcome()) break; g.play(g.pos.findUci(A.chooseMove(P.ENDINGS.find(z => z.id === 'bridge').fen, g.uciMoves(), 9, { timeMs: 200 }).uci)); } const o = g.outcome(); ok(o && o.winner === 1, 'following the hints builds the bridge and mates: ' + (o && o.reason) + ' ' + g.uciMoves().join(' ')); }
}
// Elephant against Dragon, both at a small part of their real time.
if (job === 'match') { let s = 11, W = 0, D = 0, G = 0; const rng = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }, end = Date.now() + 45000;
  while (G < 16 && Date.now() < end) { const g = new C.Game(); const side = G % 2 ? -1 : 1; if (G % 2 === 0) { var open; do { const q = new C.Game(); for (let i = 0; i < 6; i++) { const l = q.pos.legal(); q.play(l[Math.floor(rng() * l.length)]); } open = q.outcome() ? null : q.uciMoves(); } while (!open || Math.abs(A.search(C.START_FEN, open, { depth: 4 }).score) > 70); } open.forEach(u => g.play(g.pos.findUci(u))); let o;
    while (!(o = g.outcome()) && g.moves.length < 160) { const me = g.pos.turn === side, r = A.search(C.START_FEN, g.uciMoves(), me ? { timeMs: 60, sharp: true } : { timeMs: 20 }); if (Math.abs(r.score) > 1200 && g.moves.length > 40) { o = { winner: r.score > 0 ? g.pos.turn : -g.pos.turn }; break; } g.play(r.move); }
    if (!o || !o.winner) D++; else if (o.winner === side) W++; G++; }
  const got = W + D / 2; ok(G >= 8 && got >= G * 0.6, 'Elephant scored only ' + got + ' of ' + G + ' against Dragon'); console.log('Elephant against Dragon: ' + got + ' of ' + G); }
require('fs').writeSync(1, job + ': ' + n + ' checks, ' + (bad ? bad + ' FAILED' : 'ok') + ', ' + Math.round((Date.now() - T0) / 1000) + ' s\n'); process.exit(bad ? 1 : 0);

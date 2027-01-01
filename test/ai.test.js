const C = require('../www/js/core.js'), A = require('../www/js/ai.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
for (const o of A.OPENINGS) { const g = new C.Game(); for (const m of o.moves) ok(g.play(m), 'opening ' + o.name + ' ' + m); ok(A.openingName(o.moves) === o.name, 'name ' + o.name + ' got ' + A.openingName(o.moves)); ok(A.inOpening(o.moves), 'in opening ' + o.name); ok(!A.inOpening(o.moves.concat('a2a3', 'h7h6', 'h2h3', 'a7a6')), 'still in opening ' + o.name); }
const mates = [['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 1], ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', 1],
  ['kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1', 2], ['7k/8/8/8/8/8/1R6/R3K3 w - - 0 1', 2], ['r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1', 3]];
for (const [f, n] of mates) { const r = A.search(f, [], { depth: 8, timeMs: 5000 }); ok(r.score === A.MATE - (2 * n - 1), 'mate in ' + n + ' ' + f + ' got ' + r.score + ' ' + r.uci + ' d' + r.depth); }
for (const f of ['8/8/8/4k3/8/8/8/KQ6 w - - 0 1', '8/8/8/4k3/8/8/8/KR6 w - - 0 1']) {
  const g = new C.Game(f); let n = 0; while (!g.outcome() && n++ < 100) g.play(A.search(f, g.uciMoves(), { depth: 9, timeMs: 120 }).uci);
  ok(g.outcome() && g.outcome().reason === 'checkmate', 'ending ' + f + ' ' + JSON.stringify(g.outcome()) + ' after ' + n);
}
const mid = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 8';
for (let l = 1; l <= 8; l++) { const t = Date.now(), r = A.chooseMove(mid, [], l); const ms = Date.now() - t; console.log('level', l, r.uci, ms + 'ms', 'd' + (r.depth || '-'), 'n' + (r.nodes || '-')); ok(ms < 3200, 'slow level ' + l); }
ok(A.checkOops(C.START_FEN, ['e2e4', 'e7e5', 'd1h5', 'g8f6', 'h5e5'], {}).oops === false, 'winning pawn with check is not an oops');
ok(A.checkOops(C.START_FEN, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'h5h7'], {}).oops === true, 'queen for pawn is an oops');
console.log(bad ? bad + ' AI failures' : 'ai: ok'); process.exit(bad ? 1 : 0);

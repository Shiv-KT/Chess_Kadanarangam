// node ladder.js strong weak games : score of the stronger level
const C = require('../www/js/core.js'), A = require('../www/js/ai.js');
const [s, w, n] = process.argv.slice(2).map(Number); let pts = 0, W = 0, D = 0, L = 0; const end = Date.now() + 45000; let k = 0;
for (; k < n && Date.now() < end; k++) { const g = new C.Game(); const sw = k % 2 === 0; let o;
  while (!(o = g.outcome()) && g.moves.length < 160) { const me = (g.pos.turn === 1) === sw ? s : w; g.play(A.chooseMove(g.startFen, g.uciMoves(), me, { timeMs: 60 }).uci); }
  let r = 0.5; if (o && o.winner) r = (o.winner === 1) === sw ? 1 : 0; else if (!o) { const e = A.search(g.startFen, g.uciMoves(), { depth: 4 }).score * g.pos.turn * (sw ? 1 : -1); r = e > 300 ? 1 : e < -300 ? 0 : 0.5; }
  pts += r; r === 1 ? W++ : r === 0 ? L++ : D++; }
console.log(`L${s} vs L${w}: ${pts}/${k}  +${W} =${D} -${L}`);

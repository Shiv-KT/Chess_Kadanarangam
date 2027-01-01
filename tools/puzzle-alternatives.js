// node puzzle-alternatives.js : run after merge-puzzles.js. Takes about 20 seconds.
// In "win a piece" puzzles the child also plays the moves after the key move. Often a second move is just as good
// there. This looks them all up and stores them, so that none of them is called wrong.
const { fork } = require('child_process'), fs = require('fs'), path = require('path');
const C = require('../www/js/core.js'), A = require('../www/js/ai.js'), FILE = path.join(__dirname, '../www/js/puzzles.js'), Z = require(FILE);
const CLOSE = 30, NEAR = 100, DEPTH = 7, PARTS = 5; // hundredths of a pawn (twice), half-moves, processes
// NEAR: a move that takes something, or any move when far ahead, may be a little weaker and still counts as right.
function others(z) {
  const p = new C.Position(z[0]), out = []; p.make(p.findUci(z[1]));
  z[2].forEach((u, k) => {
    if (k % 2) {
      const all = A.scoreAll(p.fen(), [], DEPTH, { timeMs: 20000 }), mine = all.find(x => C.uci(x.move) === u);
      if (all.length !== p.legal().length) throw new Error('ran out of time: ' + z[0]);
      out.push(all.filter(x => x !== mine && x.score >= mine.score - (x.score >= 200 && (p.isCapture(x.move) || x.score >= 500) ? NEAR : CLOSE)).map(x => C.uci(x.move)));
    }
    p.make(p.findUci(u));
  });
  return out;
}
if (process.argv[2]) { const n = +process.argv[2]; process.send(Z.win.map((z, i) => i % PARTS === n ? [i, others(z)] : null).filter(Boolean)); }
else Promise.all(Array.from({ length: PARTS }, (_, n) => new Promise((yes, no) => { let got; fork(__filename, [String(n)]).on('message', m => { got = m; }).on('exit', c => c || !got ? no(new Error('part ' + n + ' failed')) : yes(got)); }))).then(parts => {
  let found = 0;
  for (const [i, o] of parts.flat()) { const z = Z.win[i]; z.length = 3; if (o.some(a => a.length)) { z.push(o); found++; } }
  const text = fs.readFileSync(FILE, 'utf8'), at = text.indexOf('this, {') + 6;
  const head = text.slice(0, at).replace('[position, key move, what follows] */', '[position, key move, what follows, other good moves for each follow-up] */');
  fs.writeFileSync(FILE, head + JSON.stringify(Z).replace(/\],\["(?=[^"]*\/)/g, '],\n["') + ');\n');
  console.log(found + ' of ' + Z.win.length + ' puzzles have other good follow-ups');
});

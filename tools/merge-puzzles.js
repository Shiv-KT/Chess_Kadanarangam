// node merge-puzzles.js folder : re-checks every puzzle and writes www/js/puzzles.js
// Afterwards run puzzle-alternatives.js, which adds the other good follow-up moves.
const fs = require('fs'), path = require('path'), C = require('../www/js/core.js');
const dir = process.argv[2], all = [], seen = new Set(), CAP = { 1: 120, 2: 90, 3: 32, 0: 60 }, KEY = { 1: 'm1', 2: 'm2', 3: 'm3', 0: 'win' };
for (const f of fs.readdirSync(dir)) for (const z of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) { const k = z.f.split(' ')[0]; if (!seen.has(k)) { seen.add(k); all.push(z); } }
// keep: 'win a piece' puzzles that passed review. drop: rejected mates. lines: longer endings that show the gain.
const REV = JSON.parse(fs.readFileSync(path.join(__dirname, 'puzzle-review.json'), 'utf8'));
for (const z of all) if (REV.lines[z.f]) z.l = REV.lines[z.f];
const out = {}; let dropped = 0;
for (const n of [1, 0, 2, 3]) {
  const good = all.filter(z => z.n === n).filter(z => {
    if (C.validateFen(z.f) || REV.drop.includes(z.f) || (n === 0 && !REV.keep.includes(z.f))) { dropped++; return false; }
    const p = new C.Position(z.f), m = p.findUci(z.m); let ok = !!m;
    if (ok && n === 1) ok = p.legal().filter(x => C.keepsMate(p, x, 1)).length === 1 && C.keepsMate(p, m, 1);
    if (ok && n === 2) ok = !C.mateIn(p, 1) && p.legal().filter(x => C.keepsMate(p, x, 2)).length === 1 && C.keepsMate(p, m, 2);
    if (ok && n === 3) ok = !C.mateIn(p, 2) && C.keepsMate(p, m, 3) && !p.legal().some(x => x !== m && C.keepsMate(p, x, 3));
    if (ok && n === 0) { p.make(m); for (const u of z.l) { const x = p.findUci(u); if (!x) { ok = false; break; } p.make(x); } }
    if (!ok) dropped++; return ok; });
  const size = z => z.f.split(' ')[0].replace(/[\d/]/g, '').length;
  good.sort((a, b) => size(a) - size(b));
  // Spread the choice over easy and busy positions rather than keeping only the emptiest.
  const cap = CAP[n], pick = good.length <= cap ? good : Array.from({ length: cap }, (_, i) => good[Math.floor(i * good.length / cap)]);
  out[KEY[n]] = pick.map(z => n ? [z.f, z.m] : [z.f, z.m, z.l]);
}
fs.writeFileSync(path.join(__dirname, '../www/js/puzzles.js'), '/* Made by tools/gen-puzzles.js and checked by tools/merge-puzzles.js. [position, key move, what follows, other good moves for each follow-up] */\n(function (r, d) { if (typeof module === "object" && module.exports) module.exports = d; else r.PUZZLES = d; })(typeof self !== "undefined" ? self : this, ' + JSON.stringify(out).replace(/\],\[/g, '],\n[') + ');\n');
console.log(Object.entries(out).map(([k, v]) => k + ' ' + v.length).join(', '), '| dropped', dropped);

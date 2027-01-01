// Finds puzzles in self-play games. node gen-puzzles.js out.json seconds seed fast|long|deep
const fs = require('fs'), C = require('../www/js/core.js'), A = require('../www/js/ai.js');
const [out, secs, seed, mode] = process.argv.slice(2); let s = (+seed * 2654435761) >>> 0 || 1;
const rng = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const end = Date.now() + secs * 1000, found = [], seen = new Set();
const isMate = (p, m) => { p.make(m); const r = p.isMate(); p.unmake(m); return r; };
function mateIn(p, n) { // side to move can force mate in n or fewer
  const ms = p.legal(); for (const m of ms) if (isMate(p, m)) return true; if (n < 2) return false;
  for (const m of ms) if (keeps(p, m, n)) return true; return false; }
function keeps(p, m, n) { // after m, every reply allows mate in n-1
  p.make(m); const rs = p.legal(); let ok = rs.length > 0; if (!rs.length) ok = p.inCheck();
  for (const r of rs) { p.make(r); ok = mateIn(p, n - 1); p.unmake(r); if (!ok) break; } p.unmake(m); return ok; }
module.exports = { mateIn, keeps, isMate };
if (require.main !== module) return;
const add = (o) => { const k = o.f.split(' ')[0]; if (seen.has(k)) return; seen.add(k); found.push(o); };
while (Date.now() < end) {
  const g = new C.Game(), la = 2 + Math.floor(rng() * 3), lb = 2 + Math.floor(rng() * 3); let last = -9;
  while (!g.outcome() && g.moves.length < 150 && Date.now() < end) {
    const p = g.pos, ply = g.moves.length;
    const next = () => A.chooseMove(g.startFen, g.uciMoves(), p.turn === 1 ? la : lb, { rng, timeMs: 40 }).uci;
    if (ply > 8 && ply - last > 5) {
      const f = p.fen().replace(/ \d+ \d+$/, ' 0 1'), legal = p.legal(), ones = legal.filter(m => isMate(p, m));
      if (ones.length === 1 && legal.length > 5) { add({ f, n: 1, m: C.uci(ones[0]) }); last = ply; }
      else if (!ones.length && legal.length > 5) {
        const quick = A.search(f, [], { depth: 3, timeMs: 20 });
        // Look deeper only where something is about to happen.
        if (mode === 'fast' ? quick.score < 90000 : mode === 'long' ? quick.score < 350 || quick.score > 90000 : Math.abs(quick.score) > 90000 || quick.score - A.evaluate(p) < 120) { g.play(next()); continue; }
        const r = A.search(f, [], mode === 'fast' ? { depth: 4, timeMs: 60 } : { depth: 6, timeMs: 90 }), left = A.MATE - r.score;
        if (left === 3 || left === 5) {
          const n = (left + 1) / 2; let keys;
          if (n === 2) keys = legal.filter(m => keeps(p, m, 2));
          else { const all = A.scoreAll(f, [], 6, { timeMs: 2500 }); keys = all.length === legal.length ? all.filter(x => x.score >= A.MATE - 7).map(x => x.move) : []; }
          if (keys.length === 1) { add({ f, n, m: C.uci(keys[0]) }); last = ply; }
        } else if (mode === 'deep' && r.score >= 180 && r.score < 1500 && r.depth >= 4) {
          const m = r.move, simple = p.b[C.mTo(m)] ? p.exchange(C.mTo(m), p.turn) : 0, now = A.evaluate(p);
          if (now < 120 && r.score - now >= 200 && simple < 200 && !C.mPromo(m)) {
            const all = A.scoreAll(f, [], 5, { timeMs: 1500 });
            if (all.length === legal.length && all[0].move === m && all[0].score - all[1].score >= 180 && all[0].score >= 180) {
              const d = A.search(f, [], { depth: 8, timeMs: 700 });
              if (d.uci === C.uci(m) && d.score >= 180 && d.pv.length >= 3) { add({ f, n: 0, m: d.uci, l: d.pv.slice(1, 3) }); last = ply; } } } } } }
    g.play(next()); } }
fs.writeFileSync(out, JSON.stringify(found));
const c = [0, 0, 0, 0]; found.forEach(x => c[x.n]++); console.log('seed', seed, 'tactic/m1/m2/m3 =', c.join('/'));

/* Is everything we teach true and solvable? Puzzles, lessons and their two screens.
 *   node test/content.test.js            all four jobs side by side
 *   node test/content.test.js mates      one job: mates | wins | lessons | puzzles
 * mates    every mate puzzle and every lesson step, with the rules written again below (nothing from core.js)
 * wins     every "Win a piece" puzzle: does the key win something, does another move win as well, does the line show it
 * lessons  all lessons from start to finish by touch in headless Edge, then hints, stars, skip, wrap, promotion and leaving a puzzle half way
 * puzzles  eight puzzles of every set solved by touch, replies included
 */
'use strict';
const path = require('path'), { fork } = require('child_process');
const JOBS = ['mates', 'wins', 'lessons', 'puzzles'], job = process.argv[2];
let checks = 0, bad = 0;
const ok = (c, msg) => { checks++; if (!c) { bad++; console.log('FAIL [' + job + '] ' + msg); } return !!c; };

if (!job) {
  const t = Date.now(); let left = JOBS.length, sum = 0, fails = 0;
  for (const j of JOBS) {
    const c = fork(__filename, [j]); let told = false;
    c.on('message', m => { told = true; sum += m.checks; fails += m.bad; });
    c.on('exit', code => {
      if (!told) { fails++; console.log('FAIL [' + j + '] stopped early, code ' + code); }
      if (!--left) { console.log('content: ' + sum + ' checks, ' + (fails ? fails + ' FAILED' : 'ok') + ', ' + Math.round((Date.now() - t) / 1000) + ' s'); process.exit(fails ? 1 : 0); }
    });
  }
} else {
  ({ mates, wins, lessons, puzzles })[job]().catch(e => ok(false, 'crashed: ' + e.stack)).then(() => {
    if (process.send) process.send({ checks, bad }, () => process.exit(bad ? 1 : 0));
    else { console.log(job + ': ' + checks + ' checks, ' + (bad ? bad + ' FAILED' : 'ok')); process.exit(bad ? 1 : 0); }
  });
}

// ---- the rules again, on a 10x12 board ----
var N8, DIAG, ORTH, ALL, VAL; // set by rules(), because the jobs above start before this line runs
function rules() {
  N8 = [21, 19, 12, 8, -21, -19, -12, -8]; DIAG = [11, 9, -11, -9]; ORTH = [10, -10, 1, -1]; ALL = DIAG.concat(ORTH); VAL = [0, 1, 3, 3, 5, 9, 0];
  const S = n => 21 + (n.charCodeAt(0) - 97) + (n.charCodeAt(1) - 49) * 10, NM = s => 'abcdefgh'[s % 10 - 1] + (Math.floor(s / 10) - 1);
  const name = m => NM(m[0]) + NM(m[1]) + (m[2] ? ' nbrq'[m[2] - 1] : '');
  class Pos {
    constructor(fen) {
      const [b, t, c, e] = fen.split(' '); this.b = new Int8Array(120).fill(99); this.k = [0, 0];
      b.split('/').forEach((row, i) => { let s = 91 - i * 10; for (const ch of row) { if (ch >= '1' && ch <= '8') for (let j = 0; j < +ch; j++) this.b[s++] = 0; else { const v = ' PNBRQK'.indexOf(ch.toUpperCase()); if (v === 6) this.k[ch < 'a' ? 0 : 1] = s; this.b[s++] = ch < 'a' ? v : -v; } } });
      this.t = t === 'w' ? 1 : -1; this.c = c === '-' ? '' : c; this.e = e && e !== '-' ? S(e) : 0;
    }
    hit(s, by) { // is square s attacked by side `by`?
      const b = this.b;
      if (b[s - 10 * by - 1] === by || b[s - 10 * by + 1] === by) return true;
      for (const d of N8) if (b[s + d] === 2 * by) return true;
      for (let i = 0; i < 8; i++) { const d = ALL[i]; let t = s + d; if (b[t] === 6 * by) return true; while (b[t] === 0) t += d; const p = b[t] * by; if (b[t] !== 99 && (p === 5 || p === (i < 4 ? 3 : 4))) return true; }
      return false;
    }
    check(side) { const u = side || this.t, k = this.k[u === 1 ? 0 : 1]; return !!k && this.hit(k, -u); }
    raw() { // [from, to, promotion, kind] kind: 1 en passant, 2 castling, 3 double step
      const b = this.b, u = this.t, o = [];
      for (let s = 21; s < 99; s++) {
        const p = b[s] * u; if (b[s] === 99 || p <= 0) continue;
        if (p === 1) {
          const r = Math.floor(s / 10) - 1, put = (t, k) => { if (r === (u === 1 ? 7 : 2)) for (const q of [5, 4, 3, 2]) o.push([s, t, q, 0]); else o.push([s, t, 0, k]); };
          if (b[s + 10 * u] === 0) { put(s + 10 * u, 0); if (r === (u === 1 ? 2 : 7) && b[s + 20 * u] === 0) o.push([s, s + 20 * u, 0, 3]); }
          for (const d of [9, 11]) { const t = s + d * u; if (b[t] !== 99 && b[t] * u < 0) put(t, 0); else if (t === this.e && b[t] === 0) o.push([s, t, 0, 1]); }
        } else if (p === 2 || p === 6) {
          for (const d of p === 2 ? N8 : ALL) if (b[s + d] !== 99 && b[s + d] * u <= 0) o.push([s, s + d, 0, 0]);
          if (p === 6 && s === (u === 1 ? 25 : 95) && this.c && !this.hit(s, -u)) {
            if (this.c.includes(u === 1 ? 'K' : 'k') && b[s + 3] === 4 * u && !b[s + 1] && !b[s + 2] && !this.hit(s + 1, -u)) o.push([s, s + 2, 0, 2]);
            if (this.c.includes(u === 1 ? 'Q' : 'q') && b[s - 4] === 4 * u && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.hit(s - 1, -u)) o.push([s, s - 2, 0, 2]);
          }
        } else for (const d of p === 3 ? DIAG : p === 4 ? ORTH : ALL) for (let t = s + d; b[t] !== 99; t += d) { if (b[t] * u > 0) break; o.push([s, t, 0, 0]); if (b[t]) break; }
      }
      return o;
    }
    make(m) {
      const b = this.b, u = this.t, [f, t, q, k] = m, un = [b[f], b[t], this.c, this.e];
      b[t] = q ? q * u : b[f]; b[f] = 0; if (Math.abs(un[0]) === 6) this.k[u === 1 ? 0 : 1] = t;
      if (k === 1) b[t - 10 * u] = 0;
      if (k === 2) { if (t > f) { b[t + 1] = 0; b[t - 1] = 4 * u; } else { b[t - 2] = 0; b[t + 1] = 4 * u; } }
      if (this.c) for (const x of [f, t]) { const gone = { 25: 'KQ', 95: 'kq', 28: 'K', 21: 'Q', 98: 'k', 91: 'q' }[x]; if (gone) for (const g of gone) this.c = this.c.replace(g, ''); }
      this.e = k === 3 ? f + 10 * u : 0; this.t = -u; return un;
    }
    undo(m, un) {
      const b = this.b, u = -this.t, [f, t, , k] = m; b[f] = un[0]; b[t] = un[1]; this.c = un[2]; this.e = un[3]; this.t = u; if (Math.abs(un[0]) === 6) this.k[u === 1 ? 0 : 1] = f;
      if (k === 1) b[t - 10 * u] = -u;
      if (k === 2) { if (t > f) { b[t + 1] = 4 * u; b[t - 1] = 0; } else { b[t - 2] = 4 * u; b[t + 1] = 0; } }
    }
    after(m, fn) { const un = this.make(m), r = fn(this); this.undo(m, un); return r; }
    legal() { const u = this.t; return this.raw().filter(m => this.after(m, () => !this.check(u))); }
    any() { const u = this.t; return this.raw().some(m => this.after(m, () => !this.check(u))); }
    mated() { return this.check() && !this.any(); }
    stale() { return !this.check() && !this.any(); }
    find(n) { return this.legal().find(m => name(m) === n); }
    play(n) { const m = this.find(n); if (!m) return null; const cap = m[3] === 1 ? 1 : Math.abs(this.b[m[1]]); this.make(m); return { cap, promo: m[2] }; }
    mat() { let v = 0; for (let s = 21; s < 99; s++) if (this.b[s] !== 99) v += this.b[s] > 0 ? VAL[this.b[s]] : -VAL[-this.b[s]]; return v * this.t; }
    force(n) { // can the side to move force mate within n of its moves?
      const ms = this.legal();
      return ms.some(m => this.after(m, () => this.mated())) || (n > 1 && ms.some(m => this.keeps(m, n)));
    }
    keeps(m, n) { return this.after(m, () => { const rs = this.legal(); return rs.length ? n > 1 && rs.every(r => this.after(r, () => this.force(n - 1))) : this.check(); }); }
    fen() { let o = ''; for (let r = 9; r > 1; r--) { let e = 0; for (let f = 1; f < 9; f++) { const v = this.b[r * 10 + f]; if (!v) { e++; continue; } if (e) o += e; e = 0; const c = ' PNBRQK'[Math.abs(v)]; o += v > 0 ? c : c.toLowerCase(); } if (e) o += e; if (r > 2) o += '/'; } return o + ' w - - 0 1'; }
  }

  // Material only, best play by both sides.
  const order = (p, ms) => ms.map(m => [m, (m[3] === 1 || p.b[m[1]] ? 100 + 10 * VAL[Math.abs(p.b[m[1]]) || 1] - VAL[Math.abs(p.b[m[0]])] : 0) + (m[2] === 5 ? 90 : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  function quiet(p, a, b, ply) {
    const u = p.t, chk = p.check(); let best = -1000 + ply;
    if (!chk || ply > 24) { best = p.mat(); if (best >= b || ply > 24) return best; if (best > a) a = best; }
    for (const m of order(p, p.raw())) { if (!chk && !p.b[m[1]] && m[3] !== 1 && m[2] !== 5) continue; const un = p.make(m); if (p.check(u)) { p.undo(m, un); continue; } const v = -quiet(p, -b, -a, ply + 1); p.undo(m, un); if (v > best) { best = v; if (v > a) a = v; if (a >= b) break; } }
    return best;
  }
  function seek(p, d, a, b, ply) {
    if (p.check()) d++; if (d <= 0) return quiet(p, a, b, ply); const u = p.t; let best = -Infinity;
    for (const m of order(p, p.raw())) { const un = p.make(m); if (p.check(u)) { p.undo(m, un); continue; } const v = -seek(p, d - 1, -b, -a, ply + 1); p.undo(m, un); if (v > best) { best = v; if (v > a) a = v; if (a >= b) break; } }
    return best === -Infinity ? (p.check() ? -1000 + ply : 0) : best;
  }
  // Points won by the key, and the most any other move wins. 900 and more is a forced mate.
  function gain(fen, key, d) {
    const p = new Pos(fen), base = p.mat(), run = (m, a) => p.after(m, () => -seek(p, d - 1, -Infinity, -a, 1)), net = v => Math.abs(v) > 900 ? v : v - base; let o = -Infinity, who = '';
    const k = run(p.find(key), -Infinity);
    for (const m of order(p, p.legal())) if (name(m) !== key) { const v = run(m, o); if (v > o) { o = v; who = name(m); } }
    return { key: net(k), other: net(o), who };
  }
  // What a shown line wins: a piece or a promotion on the board, and the points once captures stop.
  function shown(fen, line) {
    const p = new Pos(fen), me = p.t, base = p.mat(); let piece = false;
    for (const u of line) { const mine = p.t === me, r = p.play(u); if (!r) return { bad: u }; if (mine && (r.cap > 1 || r.promo)) piece = true; }
    const v = quiet(p, -Infinity, Infinity, 0) * p.t * me; return { piece, net: Math.abs(v) > 900 ? v : v - base };
  }
  // Shortest way to finish a stars or eat step; null when it cannot be done.
  function route(s) {
    const q = [[s.fen, s.stars || [], s.hero, []]], seen = new Set();
    for (const [f, st, h, w] of q) {
      if (s.t === 'stars' ? !st.length : !/[pnbrqk]/.test(f.split(' ')[0])) return w;
      const p = new Pos(f);
      for (const m of p.legal()) if (NM(m[0]) === h) { const f2 = p.after(m, () => p.fen()), h2 = NM(m[1]), s2 = st.filter(x => x !== h2), k = f2 + s2 + h2; if (!seen.has(k)) { seen.add(k); q.push([f2, s2, h2, w.concat(name(m))]); } }
    }
    return null;
  }
  const goals = s => { const p = new Pos(s.fen); return p.legal().filter(m => p.after(m, () => s.goal === 'mate' ? p.mated() : p.check())).map(name); };
  const perft = (p, d) => d ? p.legal().reduce((n, m) => n + p.after(m, () => perft(p, d - 1)), 0) : 1;
  return { Pos, S, NM, name, gain, shown, route, goals, perft };
}

// ---- job 1: mates and lesson facts ----
async function mates() {
  const R = rules(), C = require('../www/js/core.js'), Z = require('../www/js/puzzles.js'), L = require('../www/js/lessons.js'), { Pos, S, name } = R;
  ok(R.perft(new Pos('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 3) === 97862, 'this test\'s own rules, position A');
  ok(R.perft(new Pos('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3) === 9467, 'this test\'s own rules, position B');
  const all = [];
  for (const set in Z) Z[set].forEach((z, i) => {
    const at = set + ' #' + i + ' ' + z[0], p = new Pos(z[0]), n = +set[1] || 0;
    if (!ok(!C.validateFen(z[0]), at + ': ' + C.validateFen(z[0]))) return;
    ok(!p.check(-p.t), at + ': the king of the side that just moved is in check');
    ok(p.legal().map(name).sort().join() === new C.Position(z[0]).legal().map(C.uci).sort().join(), at + ': the app finds other legal moves than this test');
    if (n) {
      ok(n === 1 || !p.force(n - 1), at + ': there is a quicker mate');
      const keys = p.legal().filter(m => p.keeps(m, n)).map(name);
      ok(keys.length === 1 && keys[0] === z[1], at + ': mate in ' + n + ' by ' + (keys.join(' ') || 'nothing') + ', the app only takes ' + z[1]);
    }
    const men = []; for (let s = 21; s < 99; s++) if (p.b[s] && p.b[s] !== 99) men.push(p.b[s] * p.t + '@' + (p.t === 1 ? s : (11 - Math.floor(s / 10)) * 10 + s % 10));
    all.push({ at, set, key: z[1], men: new Set(men) });
  });
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) if (all[a].set === all[b].set && all[a].key === all[b].key) {
    let same = 0; for (const x of all[a].men) if (all[b].men.has(x)) same++;
    ok(same / Math.max(all[a].men.size, all[b].men.size) < 0.74, 'nearly the same puzzle twice: ' + all[a].at + ' and ' + all[b].at);
  }

  ok(new Set(L.map(l => l.id)).size === L.length, 'lesson ids are not unique');
  for (const l of L) l.steps.forEach((s, i) => {
    const at = l.id + ' step ' + (i + 1) + ' (' + s.t + ')', p = s.fen && new Pos(s.fen);
    ok(s.text && s.text.length < 200, at + ': text missing or too long');
    if (p) {
      ok(!C.validateFen(s.fen, { lesson: true }), at + ': ' + C.validateFen(s.fen, { lesson: true }));
      ok(!p.check(-p.t), at + ': impossible position, the king of the side NOT to move is already in check: ' + s.fen);
    }
    if (s.t === 'quiz') ok(s.q.length > 1 && s.a >= 0 && s.a < s.q.length && new Set(s.q).size === s.q.length, at + ': bad answers');
    if (s.t === 'stars' || s.t === 'eat') ok(p.b[S(s.hero)] > 0 && R.route(s), at + ': cannot be finished');
    if (s.t === 'goal') ok(R.goals(s).length, at + ': no move reaches the goal');
    if (s.t === 'move' && s.ok) for (const u of s.ok) ok(p.find(u), at + ': ' + u + ' is not legal');
    // Arrows from a piece must be squares it really moves to or attacks. One line must not carry two arrows head to head.
    for (const a of s.arrows || []) if (p.b[S(a[0])]) { const u = p.t; p.t = Math.sign(p.b[S(a[0])]); ok(p.raw().some(m => m[0] === S(a[0]) && m[1] === S(a[1])), at + ': arrow ' + a.join('-') + ' is not a move'); p.t = u; }
    for (const a of s.arrows || []) for (const b of s.arrows) if (a[0] < b[0] && a[0][1] === a[1][1] && b[0][1] === b[1][1] && a[0][1] === b[0][1] && a[0] < a[1] && b[1] < b[0]) ok(a[1] < b[1], at + ': arrows ' + a.join('-') + ' and ' + b.join('-') + ' run into each other and look like one bar');
  });
  // Steps that promise to win something must win it against the best reply.
  for (const [id, n, pts] of [['values', 4, 3], ['escape', 3, 5], ['promote', 2, 9], ['fork', 2, 9], ['fork', 3, 2], ['pin', 2, 9]]) {
    const s = (L.find(l => l.id === id) || { steps: [] }).steps[n - 1]; if (!s || s.t !== 'move') continue;
    const g = R.gain(s.fen, s.ok[0], 5); ok(g.key >= pts && g.other < g.key, id + ' step ' + n + ': ' + s.ok[0] + ' should win ' + pts + ' points or more, but wins ' + g.key + ' against the best reply: ' + s.fen);
  }
  const dev = L.find(l => l.id === 'start').steps[1];
  if (dev && dev.t === 'move' && /Move one now/.test(dev.text)) for (const u of ['g1f3', 'b1c3', 'f1c4', 'f1b5', 'f1e2', 'f1d3', 'g1e2']) ok(dev.ok.includes(u), 'start step 2: says "move one now" but calls the sound developing move ' + u + ' wrong');
}

// ---- job 2: win a piece ----
async function wins() {
  const R = rules(), Z = require('../www/js/puzzles.js');
  // Found with ChessAI at depth 8 to 11, too slow to repeat here: [start of the position, what is wrong].
  const DEEP = [['5b1r/p1p3p1/3kp2p/1r1q1p1P', 'c1e1 is as good (404 against 464)'], ['r2k1bnr/1ppbnppp/8/p3p1B1', 'g5e7 and f1b5 win a piece too (446 and 442 against 540)'],
    ['4r3/4nkp1/1p2pp2/p2p1n1r', 'e8h8 and e8c8 are nearly as good (354 against 455)'], ['1rb1kr2/p2p1p1p/n1p1p1p1/1N3q2', 'e3e4 wins a knight too']];
  Z.win.forEach((z, i) => {
    const at = 'win #' + i + ' ' + z[0], line = [z[1]].concat(z[2] || []), s = R.shown(z[0], line);
    for (const d of DEEP) ok(!z[0].startsWith(d[0]), at + ': ' + d[1]);
    if (!ok(!s.bad, at + ': ' + s.bad + ' is not legal')) return;
    const g = R.gain(z[0], z[1], 4);
    ok(g.key >= 2, at + ': ' + z[1] + ' wins only ' + g.key);
    ok(g.other < 3 && g.other < g.key, at + ': ' + g.who + ' is called wrong but ' + (g.other > 900 ? 'forces mate' : 'wins ' + g.other + ' points') + ' (the key wins ' + g.key + ')');
    ok(s.piece && s.net >= 2, at + ': the line ' + line.join(' ') + ' never shows a piece being won');
    ok(line.length % 2 === 1, at + ': the line must end with our own move');
    const C = require('../www/js/core.js'), q = new C.Position(z[0]); q.make(q.findUci(z[1]));
    z[2].forEach((u, k) => { if (k % 2) for (const a of (z[3] || [])[(k - 1) / 2] || []) ok(a !== u && q.findUci(a), at + ': other good move ' + a + ' is not legal'); q.make(q.findUci(u)); });
  });
}

// ---- jobs 3 and 4: the real screens ----
const NAMES = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }, T = { m1: 'Mate in 1', win: 'Win a piece', m2: 'Mate in 2', m3: 'Mate in 3' };
async function phone(fn, o) {
  const p = await require('./phone').open(Object.assign({ w: 360, h: 740, scale: 1 }, o)), R = rules();
  p.st = () => p.eval('KR.view().state()'); p.say = () => p.eval("document.querySelector('.say').innerText"); p.h1 = () => p.eval("document.querySelector('h1').innerText");
  p.chooser = () => p.eval("!!document.querySelector('.promo')");
  // Play a move by tapping. Promotions are dragged, because a tap is checked on its own.
  p.mv = async u => { if (!u[4]) return p.move(u.slice(0, 2), u.slice(2, 4)); await p.dragMove(u.slice(0, 2), u.slice(2, 4)); await p.until("document.querySelector('.promo')", 2000); await p.sleep(350); await p.click(NAMES[u[4]]); await p.until("!document.querySelector('.promo')", 2000); };
  const stop = setTimeout(async () => { ok(false, 'took longer than 150 s'); await p.close(); if (process.send) process.send({ checks, bad }, () => process.exit(1)); else process.exit(1); }, 150000);
  try { await p.start('Asha'); await fn(p, R); ok(!p.errors.length, 'page errors: ' + p.errors.join(' | ')); const out = p.requests.filter(u => /^(https?|wss?|ftp):/.test(u)); /* Edge also loads its own edge:// files */ ok(!out.length, 'something outside the app was asked for: ' + out.join(' ')); }
  catch (e) { ok(false, 'stopped at "' + await p.h1().catch(() => '?') + '", "' + await p.say().catch(() => '?') + '": ' + e.stack); }
  finally { clearTimeout(stop); await p.close(); }
}

async function lessons() {
  const L = require('../www/js/lessons.js');
  await phone(async (p, R) => {
    await p.click('Learn'); await p.click('1. ' + L[0].title);
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      for (let n = 0; n < l.steps.length; n++) {
        const s = l.steps[n], at = l.id + ' step ' + (n + 1), here = `KR.view()&&KR.view().state().step===${n}&&!KR.view().state().ok&&document.querySelector('h1').innerText===${JSON.stringify(l.title)}`;
        await p.until(here); ok(await p.say() === s.text, at + ': wrong text on screen'); let way = [];
        if (s.t === 'quiz') {
          await p.click(s.q[(s.a + 1) % s.q.length]); ok(/^Not quite/.test(await p.say()) && !(await p.st()).ok, at + ': a wrong answer was accepted');
          await p.click(s.q[s.a]);
        } else if (s.t === 'stars' || s.t === 'eat') way = R.route(s);
        else if (s.t !== 'info') {
          const q = new R.Pos(s.fen), good = s.t === 'goal' ? R.goals(s) : s.any ? q.legal().map(R.name) : s.ok, wrong = q.legal().map(R.name).find(u => !u[4] && !good.includes(u));
          ok(await p.eval('KR.view().board.flip') === (q.t === -1), at + ': board turned the wrong way');
          if (wrong && (n + i) % 3 === 0) { await p.mv(wrong); ok(s.no && s.no[wrong] ? await p.say() === s.no[wrong] : /again!$/.test(await p.say()), at + ': no "try again" after ' + wrong); await p.until(here + `&&document.querySelector('.say').innerText===${JSON.stringify(s.text)}`); }
          way = [good[0]];
        }
        for (const u of way) {
          if (u[4]) { await p.move(u.slice(0, 2), u.slice(2, 4)); await p.sleep(350); if (!ok(await p.chooser(), at + ': tapping the last row does not leave the piece chooser open, so the lesson cannot be finished by tapping')) { await p.mv(u); continue; } await p.click(NAMES[u[4]]); } else await p.mv(u);
        }
        if (s.t !== 'info') { await p.until('KR.view().state().ok', 3000); if (s.done) ok(await p.say() === s.done, at + ': wrong praise'); }
        await p.click(n === l.steps.length - 1 ? 'Finish' : 'Next');
      }
      await p.until("document.querySelector('.veil')"); ok(await p.eval(`Store.player().les[${JSON.stringify(l.id)}]===1`), l.id + ': not saved as done');
      await p.click(i < L.length - 1 ? 'Next lesson' : 'More lessons');
    }
    await p.until("KR.screen()==='learn'"); ok(await p.eval("document.querySelectorAll('.tick').length") === L.length, 'the list does not tick every lesson');
    ok(await p.eval('Store.stars(Store.player())') === 3 * L.length, 'three stars a lesson');
    // "Always promote to a queen" must not make the promotion lesson impossible.
    const pr = L.findIndex(l => l.id === 'promote'), k = L[pr].steps.findIndex(s => s.ok && s.ok.length === 1 && s.ok[0][4] === 'n');
    if (k >= 0) {
      await p.eval(`Store.set().autoQueen=true;KR.go('lesson',${pr})`);
      for (let n = 0; n < k; n++) { const u = L[pr].steps[n].ok[0]; await p.dragMove(u.slice(0, 2), u.slice(2, 4)); await p.sleep(200); if (await p.chooser()) await p.click('queen'); await p.until('KR.view().state().ok', 3000); await p.click('Next'); }
      const u = L[pr].steps[k].ok[0]; await p.dragMove(u.slice(0, 2), u.slice(2, 4)); await p.sleep(200);
      ok(await p.chooser(), 'promote step ' + (k + 1) + ': with "Always promote to a queen" on there is no chooser, so "Choose the knight!" can never be done');
      await p.eval('Store.set().autoQueen=false');
    }
    // Never stuck: after two wrong tries the piece lights up, after three an arrow shows the move.
    const fk = L.findIndex(l => l.id === 'fork'); await p.eval(`KR.go('lesson',${fk})`); await p.click('Next'); await p.until('KR.view().state().step===1');
    for (let n = 1; n <= 3; n++) { await p.mv('d5f6'); await p.until("!KR.view().state().ok", 4000); const m = await p.eval("[document.querySelectorAll('.m-hint').length,document.querySelectorAll('.arrows .head').length,document.querySelector('.say').innerText].join('|')"); ok([/^0\|0\|/, /^1\|0\|.*Use the blue piece/, /^1\|1\|.*Follow the arrow/][n - 1].test(m), 'help after ' + n + ' wrong tries: ' + m); }
    await p.mv('d5c7'); ok((await p.st()).ok, 'the shown move is right');
    // The pawn that walked past its captures: told at once, and it cannot go on to become a queen.
    const pw = L.findIndex(l => l.id === 'pawn'); await p.eval(`KR.go('lesson',${pw})`); await p.eval("KR.view()"); await p.click('Next'); for (const u of ['e2e4', 'e4e5', 'e5e6']) await p.mv(u); await p.click('Next'); await p.mv('e4d5'); await p.click('Next');
    await p.mv('e4e5'); ok(/went past/.test(await p.say()), 'a pawn that can no longer do it: ' + await p.say()); const f0 = (await p.st()).fen; await p.mv('e5e6'); ok((await p.st()).fen === f0, 'it must start again'); await p.click('Start again'); await p.mv('e4d5'); await p.mv('d5c6'); ok((await p.st()).ok, 'then it works');
    // Start again lets go of the piece in hand.
    const rk = L.findIndex(l => l.id === 'rook'); await p.eval(`KR.go('lesson',${rk})`); await p.click('Next'); await p.mv('a1a8'); const a8 = await p.sq('a8'); await p.tap(a8.x, a8.y); await p.click('Start again'); ok(await p.eval("!document.querySelector('.m-sel,.m-dot')"), 'an old selection stays after Start again'); await p.mv('a1a8'); await p.mv('a8h8'); ok((await p.st()).ok, 'the rook moves at once');
    await habits(p, R);
  });
}

function solver(p, R) {
  const Z = require('../www/js/puzzles.js'), go = (k, i) => p.eval(`KR.go('puzzle',['${k}',${i}])`), got = (k, i) => p.eval(`Store.player().puz['${k}${i}']||0`), done = () => p.until('KR.view().state().solved', 12000);
  const wrongs = (k, i) => { const q = new R.Pos(Z[k][i][0]); return q.legal().filter(m => R.name(m) !== Z[k][i][1] && !m[2] && !q.after(m, () => q.mated())).map(R.name); };
  const solve = async (k, i) => {
    await p.mv(Z[k][i][1]);
    // The other side answers by itself; every move of ours is played by hand.
    if (k === 'win') for (let j = 0, l = Z.win[i][2]; l[2 * j + 1]; j++) { await p.until('!KR.view().state().busy&&KR.view().state().step===' + j); await p.sleep(60); await p.mv(l[2 * j + 1]); }
    if (k !== 'win') for (let left = +k[1] - 1; left > 0; left--) {
      await p.until('KR.view().state().solved||!KR.view().state().busy&&KR.view().state().left===' + left); const s = await p.st(); if (s.solved) break;
      const q = new R.Pos(s.fen); await p.mv(R.name(q.legal().find(m => q.keeps(m, 1)) || q.legal().find(m => q.keeps(m, left))));
    }
    await done();
  };
  return { Z, go, got, wrongs, solve };
}

async function puzzles() {
  await phone(async (p, R) => {
    const { Z, go, got, solve } = solver(p, R);
    // Eight of every set, from first to last, promotions included.
    for (const k in T) {
      const n = Z[k].length, pick = new Set([0, n - 1]); Z[k].forEach((z, i) => { if (z[1][4] && pick.size < 4) pick.add(i); }); for (let j = 1; pick.size < 8; j++) pick.add(Math.floor(j * n / 7.3) % n);
      for (const i of pick) {
        const at = k + ' #' + i, dark = Z[k][i][0].split(' ')[1] === 'b'; await go(k, i);
        ok(await p.h1() === T[k] + ', number ' + (i + 1), at + ': title ' + await p.h1());
        ok((await p.say()).startsWith(dark ? 'You are dark.' : 'You are white.') && await p.eval('KR.view().board.flip') === dark, at + ': wrong side named or board not turned round');
        try { await solve(k, i); ok(await got(k, i) === 3 && await p.eval("document.querySelectorAll('.say .stars .on').length") === 3, at + ': a clean solve should give 3 stars'); } catch (e) { ok(false, at + ': could not be solved by touch: ' + e.message); }
      }
    }
  });
}

async function habits(p, R) {
  const { Z, go, got, wrongs, solve } = solver(p, R);
  // Stars, hints and best score.
  const a = 2, b = 3, w = wrongs('m1', a), key = Z.m1[a];
  await go('m1', a); await p.mv(w[0]); ok(/again/i.test(await p.say()), 'no "try again" after a wrong move'); await p.until('!KR.view().state().busy'); ok((await p.st()).fen === key[0], 'the wrong move is not taken back');
  await p.click('Hint'); ok(/^Use this /.test(await p.say()), 'first hint names the piece'); await p.click('Hint'); ok(await p.eval("document.querySelectorAll('.arrows path').length") === 2, 'second hint draws one arrow');
  await solve('m1', a); ok(await got('m1', a) === 1, 'wrong move and two hints: 1 star, got ' + await got('m1', a));
  await go('m1', a); await p.click('Hint'); await solve('m1', a); ok(await got('m1', a) === 2, 'one hint: 2 stars, got ' + await got('m1', a));
  await go('m1', a); await solve('m1', a); ok(await got('m1', a) === 3, 'clean: 3 stars');
  await go('m1', a); await p.mv(w[0]); await p.until('!KR.view().state().busy'); await solve('m1', a); ok(await p.eval("document.querySelectorAll('.say .stars .on').length") === 2 && await got('m1', a) === 3, 'the best score is not kept');
  // Start again while a reply, and while a wrong move, is on the way.
  await go('m2', b); await p.mv(Z.m2[b][1]); await p.click('Start again'); await p.sleep(900); let s = await p.st(); ok(s.fen === Z.m2[b][0] && s.left === 2 && !s.busy, 'start again during the reply');
  await p.mv(wrongs('m2', b)[0]); await p.click('Start again'); await p.sleep(900); s = await p.st(); ok(s.fen === Z.m2[b][0] && !s.busy, 'start again during a wrong move');
  // Skip, wrap round, surprise.
  for (const k in T) { await go(k, Z[k].length - 1); await p.click('Skip'); ok(await p.h1() === T[k] + ', number 1', k + ': after the last puzzle comes ' + await p.h1()); }
  await p.eval('KR.home()'); await p.click('Puzzles'); await p.click('Surprise me'); await p.until("KR.screen()==='puzzle'"); const h = await p.h1(), sk = Object.keys(T).find(k => h.startsWith(T[k])); ok(!await got(sk, +/\d+$/.exec(h)[0] - 1), 'Surprise me gave a solved puzzle: ' + h);
  // Win a piece: right move, then leave before the piece is won. Not solved yet.
  const c = [...Z.win.keys()].slice(1).find(i => !Z.win[i][1][4]); await p.eval(`delete Store.player().puz['win${c}']`);
  await go('win', c); await p.mv(Z.win[c][1]); await p.click('Skip'); await p.sleep(300); ok(!await got('win', c), 'win #' + c + ': half solved, then Skip: must not count as solved');
  // Only the other side moves by itself. Our own follow-up waits for the child, slips after the clever move are free, hints work.
  const f = Z.win.findIndex(z => z[0].startsWith('rnb1k1nr/1p2pp2')), L = Z.win[f], h1 = (await p.st()).fen; await p.eval(`delete Store.player().puz['win${f}']`);
  await go('win', f); await p.mv(L[1]); await p.until('!KR.view().state().busy'); const mid = (await p.st()).fen; await p.sleep(2600); s = await p.st();
  ok(s.fen === mid && !s.solved && s.step === 0 && mid !== h1 && / b /.test(mid), 'our own follow-up was played for us: ' + s.fen); ok(await p.say() === 'Your turn again. Finish it off!', 'after the reply: ' + await p.say());
  await p.mv('a6a5'); ok(await p.say() === 'Look again! You can win something now.', 'slip after the clever move: ' + await p.say()); await p.until('!KR.view().state().busy'); ok((await p.st()).fen === mid, 'the slip is not taken back');
  await p.mv(L[2][1]); await p.until('KR.view().state().solved'); ok(await got('win', f) === 3, 'a slip after the clever move must not cost a star');
  await go('win', f); await p.mv(L[1]); await p.until('!KR.view().state().busy'); await p.click('Hint'); ok(/^Use this pawn/.test(await p.say()), 'hint for the follow-up: ' + await p.say());
  // A good capture that is not the best one is told so. Start again gives back a full three stars.
  { const K = require('../www/js/core.js'); let at = -1, weak; Z.win.some((z, i) => { if (z[2].length < 2) return false; const q = new K.Position(z[0]); q.make(q.findUci(z[1])); q.make(q.findUci(z[2][0])); const m = q.legal().find(x => q.isCapture(x) && !K.mPromo(x) && K.uci(x) !== z[2][1] && !((z[3] || [])[0] || []).includes(K.uci(x))); if (m) { at = i; weak = K.uci(m); } return !!m; });
    await go('win', at); await p.mv(Z.win[at][1]); await p.until('!KR.view().state().busy'); await p.mv(weak); ok(/Good, but there is something even better/.test(await p.say()), 'a weaker capture, win #' + at + ' ' + weak + ': ' + await p.say()); }
  const s0 = Z.m1.findIndex(z => !z[1][4]); await p.eval("Store.player().puz={}"); await go('m1', s0); { const q = new R.Pos(Z.m1[s0][0]), w = q.legal().map(R.name).find(u => !u[4] && u !== Z.m1[s0][1]); await p.mv(w); await p.until('!KR.view().state().busy'); await p.mv(Z.m1[s0][1]); ok(await p.eval(`Store.player().puz['m1${s0}']`) === 2, 'a slip costs one star'); await p.click('Start again'); await p.mv(Z.m1[s0][1]); ok(await p.eval(`Store.player().puz['m1${s0}']`) === 3, 'Start again does not give back three stars'); }
  // Surprise me: when only Mate in 3 is left, that is what comes. The last puzzle of a set says so.
  await p.eval("(()=>{const q=Store.player().puz={};for(const k of ['m1','win','m2'])PUZZLES[k].forEach((z,i)=>{q[k+i]=3});KR.go('puzzles')})()"); await p.click('Surprise me'); ok(/^Mate in 3/.test(await p.eval("document.querySelector('h1').innerText")), 'Surprise me repeats solved puzzles while Mate in 3 is open'); await p.eval('Store.player().puz={}');
  { const n = Z.win.length - 1; await go('win', n); await p.eval("document.querySelector('h1').innerText"); let k = 0; while (!(await p.st()).solved && k < 9) { await p.mv(k ? Z.win[n][2][2 * k - 1] : Z.win[n][1]); await p.sleep(100); await p.until('KR.view().state().solved||!KR.view().state().busy'); k++; } await p.click('That was the last one'); }
  // Another move that is just as good also solves it.
  const o = Z.win.findIndex(z => z[3] && z[3][0].length && !z[3][0][0][4]); await go('win', o); await p.mv(Z.win[o][1]); await p.until('!KR.view().state().busy'); await p.mv(Z.win[o][3][0][0]); ok((await p.st()).solved, 'win #' + o + ': ' + Z.win[o][3][0][0] + ' is as good, but was not accepted');
  // The piece chooser: a tap opens it, it stays, back takes the move back, a wrong piece is a wrong move.
  const pi = Z.m1.findIndex(z => z[1].length === 5);
  if (pi >= 0) {
    const u = Z.m1[pi][1]; await go('m1', pi); await p.move(u.slice(0, 2), u.slice(2, 4)); await p.sleep(350); ok(await p.chooser(), 'm1 #' + pi + ': tapping the last row does not leave the piece chooser open (lifting the finger closes it)');
    if (await p.chooser()) await p.eval('KR.back()'); await p.dragMove(u.slice(0, 2), u.slice(2, 4)); await p.eval('KR.back()'); s = await p.st(); ok(s.fen === Z.m1[pi][0] && !s.busy && !await p.chooser(), 'back does not close the chooser cleanly');
    await p.mv(u.slice(0, 4) + 'n'); await p.until("/again/i.test(document.querySelector('.say').innerText)", 2000); await p.until('!KR.view().state().busy'); await solve('m1', pi);
  }
  await go('m3', 0); await p.mv(Z.m3[0][1]); await p.eval('KR.home()'); await p.sleep(900); ok(await p.eval("KR.screen()==='home'"), 'leaving during a reply');
}

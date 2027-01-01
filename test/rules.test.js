/* Chess rules, checked against a second rule book written here on purpose in a different way:
 * a 64-letter board, copied for every move, where attacks are listed piece by piece.
 * Usage: node test/rules.test.js [scale] [seed]     (scale 1 is the normal run)
 */
'use strict';
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const path = require('path');
const C = require('../www/js/core.js');

// ---------------------------------------------------------------- the second rule book
const WHITE = 'w', BLACK = 'b';
const other = s => (s === WHITE ? BLACK : WHITE);
const nameOf = i => 'abcdefgh'[i % 8] + (8 - (i >> 3));
const at = n => 'abcdefgh'.indexOf(n[0]) + 8 * (8 - +n[1]);
const sideOf = c => (c === '.' ? '' : c >= 'a' ? BLACK : WHITE);
const HOPS = {
  n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]],
  k: [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]
};
const RAYS = { r: HOPS.k.slice(0, 4), b: HOPS.k.slice(4), q: HOPS.k };

function refLoad(fen) {
  const f = fen.split(' ');
  const bd = f[0].split('/').join('').replace(/\d/g, d => '.'.repeat(+d)).split('');
  return { bd, turn: f[1], cr: f[2] === '-' ? '' : f[2], ep: f[3] === '-' ? -1 : at(f[3]), half: +f[4], full: +f[5] };
}
function refBoardText(bd) {
  const rows = [];
  for (let r = 0; r < 8; r++) rows.push(bd.slice(r * 8, r * 8 + 8).join('').replace(/\.+/g, x => x.length));
  return rows.join('/');
}
const refFen = s => [refBoardText(s.bd), s.turn, s.cr || '-', s.ep < 0 ? '-' : nameOf(s.ep), s.half, s.full].join(' ');

// Every square the piece on i bears on, whoever stands there.
function reach(bd, i) {
  const out = [], t = bd[i].toLowerCase(), x = i % 8, y = i >> 3;
  const add = (dx, dy) => { const a = x + dx, b = y + dy; if (a < 0 || a > 7 || b < 0 || b > 7) return -1; out.push(b * 8 + a); return b * 8 + a; };
  if (t === 'p') { const dy = bd[i] === 'P' ? -1 : 1; add(-1, dy); add(1, dy); }
  else if (HOPS[t]) for (const [dx, dy] of HOPS[t]) add(dx, dy);
  else for (const [dx, dy] of RAYS[t]) for (let n = 1; n < 8; n++) { const s = add(dx * n, dy * n); if (s < 0 || bd[s] !== '.') break; }
  return out;
}
function guarded(bd, side) {
  const g = new Array(64).fill(false);
  for (let i = 0; i < 64; i++) if (sideOf(bd[i]) === side) for (const s of reach(bd, i)) g[s] = true;
  return g;
}
function refCheck(bd, side) {
  const k = bd.indexOf(side === WHITE ? 'K' : 'k');
  if (k < 0) return false;
  for (let i = 0; i < 64; i++) if (sideOf(bd[i]) === other(side) && reach(bd, i).includes(k)) return true;
  return false;
}
function refApply(s, m) {
  const bd = s.bd.slice(), pc = bd[m.from], pawn = pc.toLowerCase() === 'p';
  let took = bd[m.to];
  bd[m.from] = '.';
  bd[m.to] = m.promo ? (s.turn === WHITE ? m.promo.toUpperCase() : m.promo) : pc;
  if (m.ep) { const v = (m.from >> 3) * 8 + (m.to % 8); took = bd[v]; bd[v] = '.'; }
  if (m.castle) { const r = m.from - (m.from % 8), short = m.to > m.from; bd[r + (short ? 5 : 3)] = bd[r + (short ? 7 : 0)]; bd[r + (short ? 7 : 0)] = '.'; }
  // A right survives only while its king and rook have both stayed at home.
  const homes = { K: ['K', 60, 'R', 63], Q: ['K', 60, 'R', 56], k: ['k', 4, 'r', 7], q: ['k', 4, 'r', 0] };
  const cr = s.cr.split('').filter(c => { const h = homes[c]; return bd[h[1]] === h[0] && bd[h[3]] === h[2]; }).join('');
  const two = pawn && Math.abs(m.to - m.from) === 16;
  return { bd, turn: other(s.turn), cr, ep: two ? (m.to + m.from) / 2 : -1, half: pawn || took !== '.' ? 0 : s.half + 1, full: s.full + (s.turn === BLACK ? 1 : 0), took };
}
function refTry(s) { // piece movement only
  const out = [], me = s.turn, foe = other(me), bd = s.bd;
  for (let i = 0; i < 64; i++) {
    if (sideOf(bd[i]) !== me) continue;
    const t = bd[i].toLowerCase();
    if (t !== 'p') { for (const j of reach(bd, i)) if (sideOf(bd[j]) !== me) out.push({ from: i, to: j, pc: t, cap: bd[j] !== '.' }); continue; }
    const up = me === WHITE ? -8 : 8, row = i >> 3, start = me === WHITE ? 6 : 1, lastRow = me === WHITE ? 0 : 7;
    const step = (to, o) => { if ((to >> 3) === lastRow) for (const q of 'qrbn') out.push({ from: i, to, pc: t, promo: q, ...o }); else out.push({ from: i, to, pc: t, ...o }); };
    if (bd[i + up] === '.') { step(i + up, { cap: false }); if (row === start && bd[i + 2 * up] === '.') step(i + 2 * up, { cap: false }); }
    for (const j of reach(bd, i)) {
      if (sideOf(bd[j]) === foe) step(j, { cap: true });
      else if (bd[j] === '.' && j === s.ep) step(j, { cap: true, ep: true });
    }
  }
  return out;
}
function refLegal(s) {
  const out = refTry(s).filter(m => !refCheck(refApply(s, m).bd, s.turn));
  const k = s.turn === WHITE ? 60 : 4, foe = other(s.turn);
  const short = s.cr.includes(s.turn === WHITE ? 'K' : 'k'), long = s.cr.includes(s.turn === WHITE ? 'Q' : 'q');
  if (short || long) {
    const g = guarded(s.bd, foe), empty = a => a.every(i => s.bd[i] === '.'), safe = a => a.every(i => !g[i]);
    if (short && empty([k + 1, k + 2]) && safe([k, k + 1, k + 2])) out.push({ from: k, to: k + 2, pc: 'k', castle: true, cap: false });
    if (long && empty([k - 1, k - 2, k - 3]) && safe([k, k - 1, k - 2])) out.push({ from: k, to: k - 2, pc: 'k', castle: true, cap: false });
  }
  for (const m of out) m.uci = nameOf(m.from) + nameOf(m.to) + (m.promo || '');
  return out;
}
const refKey = (s, legal) => [refBoardText(s.bd), s.turn, s.cr || '-', legal.some(m => m.ep) ? nameOf(s.ep) : '-'].join(' ');
function refDead(bd) {
  const men = [];
  bd.forEach((c, i) => { if (c !== '.' && c.toLowerCase() !== 'k') men.push(c.toLowerCase() + ((i % 8 + (i >> 3)) % 2)); });
  if (men.length === 0) return true;
  if (men.length === 1) return 'nb'.includes(men[0][0]);
  return men.every(m => m[0] === 'b' && m[1] === men[0][1]);
}
function refSan(s, m, legal) {
  let t;
  if (m.castle) t = m.to > m.from ? 'O-O' : 'O-O-O';
  else if (m.pc === 'p') t = (m.cap ? nameOf(m.from)[0] + 'x' : '') + nameOf(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
  else {
    const rivals = legal.filter(x => x.pc === m.pc && x.to === m.to && x.from !== m.from && !x.castle).map(x => nameOf(x.from)), me = nameOf(m.from);
    let who = '';
    if (rivals.length) who = rivals.every(r => r[0] !== me[0]) ? me[0] : rivals.every(r => r[1] !== me[1]) ? me[1] : me;
    t = m.pc.toUpperCase() + who + (m.cap ? 'x' : '') + nameOf(m.to);
  }
  const n = refApply(s, m);
  return refCheck(n.bd, n.turn) ? t + (refLegal(n).length ? '+' : '#') : t;
}
function refKeeps(s, m, n) {
  const a = refApply(s, m), rs = refLegal(a);
  if (!rs.length) return refCheck(a.bd, a.turn);
  return n > 1 && rs.every(r => refMate(refApply(a, r), n - 1));
}
function refMate(s, n) { const ms = refLegal(s); return ms.some(m => refKeeps(s, m, 1)) || (n > 1 && ms.some(m => refKeeps(s, m, n))); }
// All values a "cheapest taker, stop when it stops paying" exchange can have, over every way to break ties.
const WORTH = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
function refSwap(s, sq) {
  const caps = refTry(s).filter(m => m.to === sq && m.cap && !m.ep && (!m.promo || m.promo === 'q') && !refCheck(refApply(s, m).bd, s.turn));
  if (!caps.length) return [0];
  const low = Math.min(...caps.map(m => WORTH[m.pc])), out = new Set();
  for (const m of caps) if (WORTH[m.pc] === low) for (const v of refSwap(refApply(s, m), sq)) out.add(Math.max(0, WORTH[s.bd[sq].toLowerCase()] + (m.promo ? 800 : 0) - v));
  return [...out];
}

// ---------------------------------------------------------------- helpers
let seedNow = 1;
const rnd = () => { seedNow = (seedNow + 0x6D2B79F5) | 0; let t = Math.imul(seedNow ^ (seedNow >>> 15), 1 | seedNow); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = n => Math.floor(rnd() * n), any = a => a[int(a.length)];
const fails = {}, counts = {};
let checks = 0;
const tally = (k, n) => { counts[k] = (counts[k] || 0) + (n === undefined ? 1 : n); };
function ok(cond, area, msg) {
  checks++;
  if (!cond) (fails[area] = fails[area] || []).push(typeof msg === 'function' ? msg() : msg);
  return !!cond;
}
const same = (got, want, area, msg) => ok(got === want, area, () => `${typeof msg === 'function' ? msg() : msg}: got ${got}, want ${want}`);
const sq = i => (7 - (i >> 3)) * 16 + (i % 8); // our square to core's
const snap = p => [Array.prototype.join.call(p.b, ','), p.turn, p.castle, p.ep, p.half, p.full, p.wk, p.bk, p.h1, p.h2, p.st.length].join('|');
const fresh = p => { const q = new C.Position(p.fen()); return q.h1 + ',' + q.h2; };
const legalUci = p => p.legal().map(C.uci).sort().join(' ');
const hashSeen = new Map(), keySeen = new Map(), keyBack = new Map();

/* One position, everything compared. level 0: moves, state, hash. 1: also notation, attacks. 2: also reading notation back. */
function compare(p, s, level) {
  const f = refFen(s), ms = p.legal(), rl = refLegal(s), before = snap(p), byUci = {};
  tally('positions');
  same(p.fen(), f, 'state', 'fen');
  same(ms.map(C.uci).sort().join(' '), rl.map(m => m.uci).sort().join(' '), 'moves', f);
  const chk = refCheck(s.bd, s.turn);
  same(p.inCheck(), chk, 'check', f);
  same(p.hasLegal(), rl.length > 0, 'check', 'hasLegal ' + f);
  same(p.isMate(), chk && !rl.length, 'check', 'isMate ' + f);
  same(p.deadMaterial(), refDead(s.bd), 'draws', 'deadMaterial ' + f);
  same(p.h1 + ',' + p.h2, fresh(p), 'hash', 'rehash ' + f);
  if (chk) tally('in check');
  if (!rl.length) tally(chk ? 'checkmates' : 'stalemates');
  if (s.ep >= 0 && refTry(s).some(m => m.ep && refCheck(refApply(s, m).bd, s.turn))) tally('en passant refused (own king)');
  rl.forEach(m => { byUci[m.uci] = m; });
  for (const m of ms) {
    const r = byUci[C.uci(m)];
    if (!r) continue;
    if (r.ep) tally('en passant'); if (r.castle) tally('castles'); if (r.promo) tally(r.cap ? 'capture-promotions' : 'promotions');
    ok(!!(m & C.F_EP) === !!r.ep && !!(m & C.F_CASTLE) === !!r.castle && p.isCapture(m) === r.cap, 'moves', () => 'flags of ' + r.uci + ' in ' + f);
    const next = refApply(s, r);
    p.make(m);
    same(p.fen(), refFen(next), 'state', () => 'after ' + r.uci + ' in ' + f);
    same(p.h1 + ',' + p.h2, fresh(p), 'hash', () => 'after ' + r.uci + ' in ' + f);
    ok(p.wk === kingAt(next.bd, 'K') && p.bk === kingAt(next.bd, 'k'), 'state', () => 'king squares after ' + r.uci + ' in ' + f);
    p.unmake(m);
    same(snap(p), before, 'unmake', () => r.uci + ' in ' + f);
  }
  p.makeNull();
  const nul = refFen({ ...s, turn: other(s.turn), ep: -1, half: s.half + 1 });
  same(p.fen(), nul, 'null move', f); same(p.h1 + ',' + p.h2, fresh(p), 'null move', 'hash ' + f);
  p.unmakeNull();
  same(snap(p), before, 'null move', 'restore ' + f);
  // Repetition keys must be equal exactly when the rules call the positions the same.
  const rk = refKey(s, rl), ck = p.repKey();
  if (keySeen.has(rk)) same(ck, keySeen.get(rk), 'repetition key', 'same position, other key ' + f); else keySeen.set(rk, ck);
  if (keyBack.has(ck)) same(rk, keyBack.get(ck), 'repetition key', 'other position, same key ' + f); else keyBack.set(ck, rk);
  same(snap(p), before, 'unmake', 'queries changed ' + f);
  // Search hash: different positions should not meet in 64 bits.
  const hk = p.h1 + ',' + p.h2, full = refBoardText(s.bd) + s.turn + s.cr + (p.epUseful() ? s.ep : '-');
  if (!hashSeen.has(hk)) hashSeen.set(hk, full); else if (hashSeen.get(hk) !== full) { tally('hash clashes'); }
  if (level > 0) {
    tally('notation positions');
    const seen = {};
    for (const m of ms) {
      const r = byUci[C.uci(m)]; if (!r) continue;
      const t = p.san(m);
      same(t, refSan(s, r, rl), 'san', () => r.uci + ' in ' + f);
      ok(!seen[t], 'san', () => 'two moves both called ' + t + ' in ' + f); seen[t] = 1;
      if (level > 1) same(p.fromSan(t), m, 'san', () => 'reading back ' + t + ' in ' + f);
    }
    for (const c of [1, -1]) {
      const g = guarded(s.bd, c === 1 ? WHITE : BLACK);
      for (let i = 0; i < 64; i++) ok(p.attacked(sq(i), c) === g[i], 'attacks', () => nameOf(i) + ' by ' + c + ' in ' + f);
      const ch = s.bd.join('');
      same(p.loneKing(c), !(c === 1 ? /[PNBRQ]/ : /[pnbrq]/).test(ch), 'draws', 'loneKing ' + f);
    }
    const loud = p.pseudo(true).filter(m => { const u = p.turn; p.make(m); const good = !p.inCheck(u); p.unmake(m); return good; }).map(C.uci).sort().join(' ');
    same(loud, rl.filter(m => m.cap || m.promo).map(m => m.uci).sort().join(' '), 'moves', 'captures only ' + f);
    same(snap(p), before, 'unmake', 'notation changed ' + f);
  }
  return rl;
}
const kingAt = (bd, c) => { const i = bd.indexOf(c); return i < 0 ? -1 : sq(i); };

const STARTS = [C.START_FEN, C.START_FEN,
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
  'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',
  'n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1', '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1', 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',
  '8/8/8/8/8/3k4/3p4/3K4 w - - 0 1', '4k3/8/8/8/1b6/8/3PP3/3QK2R w K - 90 60', 'q3k2q/8/8/8/8/8/8/Q3K2Q w - - 0 1'];
function pickMove(rl) {
  const r = rnd();
  if (r < 0.25) { const x = rl.filter(m => m.cap || m.castle || m.ep || m.promo); if (x.length) return any(x); }
  if (r < 0.4) { const x = rl.filter(m => m.pc === 'p'); if (x.length) return any(x); }
  return any(rl);
}

// ---------------------------------------------------------------- random games
function randomGames(target) {
  let left = target, g = 0;
  while (left > 0) {
    const start = STARTS[g++ % STARTS.length], p = new C.Position(start);
    let s = refLoad(start);
    for (let ply = 0; ply < 140 && left > 0; ply++, left--) {
      const rl = compare(p, s, left % 200 === 0 ? 2 : left % 6 === 0 ? 1 : 0);
      if (!rl.length) break;
      // Look at mates and stalemates that are one move away too.
      const m = pickMove(rl), u = p.findUci(m.uci);
      if (!ok(u, 'moves', 'findUci ' + m.uci + ' in ' + refFen(s))) break;
      p.make(u); s = refApply(s, m);
    }
    tally('random games');
  }
}
// Invented positions where the rare rules happen all the time.
function sprinkle(bd, men) { for (const c of men) for (let t = 0; t < 50; t++) { const i = int(64); if (bd[i] !== '.' || (c.toLowerCase() === 'p' && (i < 8 || i > 55))) continue; bd[i] = c; break; } }
function flipSide(s) { // mirror the board top to bottom and swap colours
  const bd = [];
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) { const c = s.bd[r * 8 + f]; bd.push(c === '.' ? c : sideOf(c) === WHITE ? c.toLowerCase() : c.toUpperCase()); }
  const cr = 'KQkq'.split('').filter(c => s.cr.includes(c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('');
  return { ...s, bd, turn: other(s.turn), cr, ep: s.ep < 0 ? -1 : (7 - (s.ep >> 3)) * 8 + s.ep % 8 };
}
const bag = (n, set) => Array.from({ length: n }, () => any(set.split('')));
function invented(target) {
  let done = 0, tries = 0;
  while (done < target && tries++ < target * 60) {
    const kind = done % 4, bd = new Array(64).fill('.'), s = { bd, turn: WHITE, cr: '', ep: -1, half: int(120), full: 1 + int(90) };
    if (kind === 0 || kind === 3) { // en passant, often with the king on the same row
      const f = int(8), sides = [f - 1, f + 1].filter(x => x >= 0 && x < 8);
      bd[24 + f] = 'p'; s.ep = 16 + f; bd[24 + any(sides)] = 'P';
      if (rnd() < 0.3) for (const x of sides) bd[24 + x] = 'P';
      const row = [24, 25, 26, 27, 28, 29, 30, 31].filter(i => bd[i] === '.');
      if (rnd() < 0.6) { bd[any(row)] = 'K'; const e = row.filter(i => bd[i] === '.'); if (e.length) bd[any(e)] = any(['r', 'q', 'q', 'b']); } else sprinkle(bd, ['K']);
      sprinkle(bd, ['k'].concat(bag(int(4), 'rbqnpRBNP')));
      if (bd[8 + f] !== '.' || bd[16 + f] !== '.') continue;
    } else if (kind === 1) { // castling with things in the way or aiming at it
      bd[60] = 'K'; if (rnd() < 0.9) bd[63] = 'R'; if (rnd() < 0.9) bd[56] = 'R';
      if (rnd() < 0.5) { bd[4] = 'k'; if (rnd() < 0.8) bd[7] = 'r'; if (rnd() < 0.8) bd[0] = 'r'; } else sprinkle(bd, ['k']);
      s.cr = (bd[63] === 'R' && rnd() < 0.9 ? 'K' : '') + (bd[56] === 'R' && rnd() < 0.9 ? 'Q' : '') + (bd[4] === 'k' && bd[7] === 'r' ? 'k' : '') + (bd[4] === 'k' && bd[0] === 'r' ? 'q' : '');
      sprinkle(bd, bag(int(4), 'rbqnppNBPP'));
    } else { // promotion
      for (let i = 0; i < 3; i++) bd[8 + int(8)] = 'P';
      sprinkle(bd, ['K', 'k']);
      for (let i = 0; i < 4; i++) { const x = int(8); if (bd[x] === '.') bd[x] = any('rnbq'.split('')); }
      sprinkle(bd, bag(int(3), 'pRbn'));
    }
    if (bd.filter(c => c === 'K').length !== 1 || bd.filter(c => c === 'k').length !== 1) continue;
    const t = rnd() < 0.5 ? s : flipSide(s);
    if (refCheck(t.bd, other(t.turn))) { // must be refused by the checker as well
      if (tries % 5 === 0) ok(C.validateFen(refFen(t)), 'validateFen', 'accepted, but the side not to move is in check: ' + refFen(t));
      continue;
    }
    const f = refFen(t);
    if (!ok(C.validateFen(f) === null, 'validateFen', () => 'refused a good position: ' + f + ' (' + C.validateFen(f) + ')')) continue;
    compare(new C.Position(f), t, done % 25 === 0 ? 2 : done % 3 === 0 ? 1 : 0);
    tally('invented positions'); done++;
  }
}
// Lessons use boards with no kings, or one.
function kingless(games) {
  for (let g = 0; g < games; g++) {
    const bd = new Array(64).fill('.');
    sprinkle(bd, (g % 3 === 0 ? [] : g % 3 === 1 ? ['K'] : ['k']).concat(bag(1 + int(4), 'PNBRQ'), bag(int(5), 'pnbrq')));
    let s = { bd, turn: g % 2 ? BLACK : WHITE, cr: '', ep: -1, half: 0, full: 1 };
    if (refCheck(bd, other(s.turn))) continue; // the king could simply be taken
    const f = refFen(s), p = new C.Position(f);
    ok(C.validateFen(f, { lesson: true }) === null, 'kingless', 'lesson board refused ' + f);
    ok(C.validateFen(f) !== null, 'kingless', 'accepted outside lessons ' + f);
    for (let i = 0; i < 12; i++) {
      const rl = compare(p, s, i % 4 === 0 ? 1 : 0);
      p.inDanger(1); p.inDanger(-1);
      if (!rl.length) break;
      const m = any(rl); p.make(p.findUci(m.uci)); s = refApply(s, m); tally('kingless positions');
      if (refCheck(s.bd, other(s.turn))) break;
    }
  }
  for (const f of ['8/8/8/8/8/8/8/8 w - - 0 1', '8/8/8/8/8/8/8/8 b - - 0 1']) {
    const p = new C.Position(f), g = new C.Game(f);
    ok(p.legal().length === 0 && !p.inCheck() && !p.isMate() && p.deadMaterial() && p.inDanger(1).length === 0 && !C.mateIn(p, 2), 'kingless', 'empty board');
    g.outcome(); g.pgn(); g.captured();
  }
  const L = require('../www/js/lessons.js');
  for (const l of L) for (const st of l.steps) if (st.fen) {
    same(C.validateFen(st.fen, { lesson: true }), null, 'kingless', 'lesson ' + l.id + ' ' + st.fen);
    const p = new C.Position(st.fen), f = p.fen().split(' '), s = refLoad(p.fen());
    if (!ok(!refCheck(s.bd, other(s.turn)), 'lesson boards', `lesson ${l.id}: the king that is not to move stands in check and can be captured, ${st.fen}`)) continue;
    compare(p, s, 2); same(f[0], st.fen.split(' ')[0], 'kingless', 'lesson board');
    tally('lesson boards');
  }
}

// ---------------------------------------------------------------- whole games against a plain list of positions
function refOutcome(hist) {
  const s = hist[hist.length - 1].s, legal = refLegal(s), k = hist[hist.length - 1].key;
  if (!legal.length) return refCheck(s.bd, s.turn) ? 'checkmate ' + (s.turn === WHITE ? '0-1' : '1-0') : 'stalemate 1/2-1/2';
  if (refDead(s.bd)) return 'material 1/2-1/2';
  if (hist.filter(h => h.key === k).length >= 3) return 'repetition 1/2-1/2';
  if (s.half >= 100) return 'fifty 1/2-1/2';
  return 'on';
}
const RANK = { p: 1, n: 2, b: 3, r: 4, q: 5 };
function gameModel(games, plies) {
  const starts = STARTS.concat(['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 3 7', '4k3/8/8/8/8/8/R7/4K3 w - - 92 80', 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', '4k3/p7/8/1P6/8/8/8/4K3 b - - 0 40',
    '8/8/8/8/8/5k2/7p/7K b - - 97 100', 'k7/8/1K6/8/8/8/8/7R b - - 98 77', '4k3/8/8/2p5/1P6/8/8/4K3 b - b3 0 1']);
  for (let g = 0; g < games; g++) {
    const start = starts[g % starts.length], game = new C.Game(start), s0 = refLoad(start), l0 = refLegal(s0);
    let hist = [{ s: s0, key: refKey(s0, l0) }], ahead = [];
    const verify = what => {
      const top = hist[hist.length - 1], n = hist.length - 1, label = () => what + ' | ' + start + ' | ' + hist.slice(1).map(h => h.m.uci).join(' ');
      same(game.pos.fen(), refFen(top.s), 'game', label);
      ok(game.moves.length === n && game.sans.length === n && game.keys.length === n + 1 && game.redoList.length === ahead.length, 'game', () => 'list lengths ' + label());
      same(game.sans.join(' '), hist.slice(1).map(h => h.san).join(' '), 'game', label);
      same(game.uciMoves().join(' '), hist.slice(1).map(h => h.m.uci).join(' '), 'game', label);
      const o = game.outcome(), want = refOutcome(hist);
      same(o ? o.reason + ' ' + o.result : 'on', want, 'outcome', label);
      if (o) ok(o.winner === (o.result === '1-0' ? 1 : o.result === '0-1' ? -1 : 0), 'outcome', () => 'winner ' + label());
      if (o && what === 'play') tally('ended by ' + o.reason);
      same(game.repetitions(), hist.filter(h => h.key === top.key).length, 'outcome', () => 'repetitions ' + label());
      const cap = { [WHITE]: [], [BLACK]: [] };
      hist.slice(1).forEach((h, i) => { if (h.s.took !== '.') cap[hist[i].s.turn].push(RANK[h.s.took.toLowerCase()]); });
      const c = game.captured(), srt = a => a.sort((x, y) => y - x).join();
      ok(c.white.join() === srt(cap[WHITE]) && c.black.join() === srt(cap[BLACK]), 'game', () => 'captured ' + label());
      tally('game steps');
    };
    verify('start');
    let stop = false;
    for (let i = 0; i < plies && !stop; i++) {
      const top = hist[hist.length - 1], r = rnd();
      if (r < 0.10) {
        const got = game.undo();
        if (hist.length > 1) { const h = hist.pop(); ahead.push(h); same(C.uci(got), h.m.uci, 'game', 'undo returns the move'); } else same(got, 0, 'game', 'undo at the start');
        verify('undo');
      } else if (r < 0.18) {
        const got = game.redo();
        if (ahead.length) { const h = ahead.pop(); hist.push(h); ok(got && got.uci === h.m.uci && got.san === h.san, 'game', 'redo returns the move'); } else same(got, null, 'game', 'redo with nothing to redo');
        verify('redo');
      } else if (r < 0.21) {
        const legal = refLegal(top.s), bad = any(['e1e9', '', 'zz', 'a1a1', 'e7e8k', 'h1h3x', nameOf(int(64)) + nameOf(int(64))]);
        if (!legal.some(m => m.uci === bad)) { same(game.play(bad), null, 'game', 'illegal ' + bad); verify('illegal'); }
      } else {
        const legal = refLegal(top.s);
        if (!legal.length) { if (hist.length > 3 && rnd() < 0.7) { for (let k = 0; k < 2; k++) { game.undo(); ahead.push(hist.pop()); } verify('undo from the end'); continue; } stop = true; break; }
        // Go back where you came from half of the time, so positions repeat.
        const mine = hist.length > 2 ? hist[hist.length - 2].m : null, back = mine && legal.find(m => m.from === mine.to && m.to === mine.from);
        const mate = g % 5 === 0 && rnd() < 0.2 ? legal.find(m => refKeeps(top.s, m, 1)) : null;
        const m = mate || (back && rnd() < 0.6) ? mate || back : g % 2 ? any(legal) : pickMove(legal), san = refSan(top.s, m, legal), s = refApply(top.s, m), key = refKey(s, refLegal(s));
        const info = game.play(rnd() < 0.5 ? m.uci : game.pos.findUci(m.uci));
        hist.push({ s, key, m, san }); ahead = [];
        ok(info && info.uci === m.uci && info.san === san && info.check === refCheck(s.bd, s.turn) && info.castle === !!m.castle && info.ep === !!m.ep &&
          Math.abs(info.captured) === (s.took === '.' ? 0 : RANK[s.took.toLowerCase()]) && (s.took === '.' || Math.sign(info.captured) === (sideOf(s.took) === WHITE ? 1 : -1)) &&
          C.sqName(info.from) + C.sqName(info.to) === m.uci.slice(0, 4), 'game', () => 'play info ' + JSON.stringify(info));
        verify('play');
      }
    }
    // The same moves given to a new Game must land in the same place; a bad move stops it there.
    const again = new C.Game(start, game.uciMoves());
    ok(again.pos.fen() === game.pos.fen() && again.keys.join() === game.keys.join() && again.sans.join() === game.sans.join(), 'game', 'rebuild ' + start);
    same(new C.Game(start, game.uciMoves().slice(0, 4).concat('a1a1', 'e2e4')).moves.length, Math.min(4, game.moves.length), 'game', 'rebuild stops at a bad move');
    checkPgn(game, start, hist);
    // Undo to the very start, then redo all of it.
    const n = game.moves.length, end = game.pos.fen(), first = new C.Game(start).pos;
    while (game.undo()) { /* all the way */ }
    ok(snap(game.pos) === snap(first), 'game', 'undo to the start ' + start);
    for (let i = 0; i < n; i++) game.redo();
    ok(game.pos.fen() === end && game.moves.length === n && game.redoList.length === 0 || ahead.length > 0, 'game', 'redo to the end ' + start);
    tally('whole games');
  }
}
// A strict little PGN reader that knows only what the PGN standard says.
function checkPgn(game, start, hist, tags) {
  const text = game.pgn(tags), lab = () => ' | ' + text.slice(0, 900);
  const cut = text.indexOf('\n\n'), head = text.slice(0, cut).split('\n'), body = text.slice(cut + 2);
  const names = [], val = {};
  for (const h of head) { const m = /^\[([A-Za-z0-9_]+) "((?:[^"\\]|\\.)*)"\]$/.exec(h); if (!ok(m, 'pgn', () => 'bad tag line ' + h)) return; names.push(m[1]); val[m[1]] = m[2].replace(/\\(.)/g, '$1'); }
  same(names.slice(0, 7).join(), 'Event,Site,Date,Round,White,Black,Result', 'pgn', 'seven tag roster');
  if (start === C.START_FEN) same(names.length, 7, 'pgn', 'extra tags'); else ok(val.SetUp === '1' && val.FEN === start, 'pgn', 'SetUp and FEN tags' + lab());
  ok(/\n$/.test(body) && !/\n\n/.test(body), 'pgn', 'blank lines' + lab());
  for (const l of body.split('\n')) ok(l.length <= 79 && l === l.trim() && !/ {2}/.test(l), 'pgn', () => 'line shape: ' + l);
  const want = refOutcome(hist).split(' ')[1] || '*', res = (tags && tags.Result) || want;
  same(val.Result, res, 'pgn', 'Result tag');
  const words = body.trim().split(/\s+/);
  same(words.pop(), res, 'pgn', 'last word');
  let s = refLoad(start), i = 0, first = true;
  while (i < words.length) {
    if (s.turn === WHITE) same(words[i++], s.full + '.', 'pgn', () => 'move number' + lab()); else if (first) same(words[i++], s.full + '...', 'pgn', () => 'dark first' + lab());
    first = false;
    const legal = refLegal(s), hit = legal.filter(m => refSan(s, m, legal) === words[i]);
    if (!ok(hit.length === 1, 'pgn', () => 'cannot read ' + words[i] + lab())) return;
    s = refApply(s, hit[0]); i++;
  }
  same(refFen(s), refFen(hist[hist.length - 1].s), 'pgn', 'final position');
  tally('pgn games read back');
  return val;
}

// ---------------------------------------------------------------- positions worked out by hand
const has = (fen, u) => legalUci(new C.Position(fen)).split(' ').includes(u);
function byHand() {
  const yes = (f, u, why) => ok(has(f, u), 'by hand', () => why + ': ' + u + ' should be legal in ' + f);
  const no = (f, u, why) => ok(!has(f, u), 'by hand', () => why + ': ' + u + ' should be illegal in ' + f);
  // Castling
  const RK = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', RB = RK.replace(' w ', ' b ');
  for (const u of ['e1g1', 'e1c1']) yes(RK, u, 'free castling');
  for (const u of ['e8g8', 'e8c8']) yes(RB, u, 'free castling');
  for (const [f, a, b, why] of [
    ['4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1', 0, 0, 'out of check'], ['4k3/8/8/8/5r2/8/8/R3K2R w KQ - 0 1', 0, 1, 'through check on f1'],
    ['4k3/8/8/8/6r1/8/8/R3K2R w KQ - 0 1', 0, 1, 'into check on g1'], ['4k3/8/8/8/7r/8/8/R3K2R w KQ - 0 1', 1, 1, 'rook attacked on h1'],
    ['4k3/8/8/8/3r4/8/8/R3K2R w KQ - 0 1', 1, 0, 'through check on d1'], ['4k3/8/8/8/2r5/8/8/R3K2R w KQ - 0 1', 1, 0, 'into check on c1'],
    ['4k3/8/8/8/1r6/8/8/R3K2R w KQ - 0 1', 1, 1, 'b1 attacked is fine'], ['4k3/8/8/8/r7/8/8/R3K2R w KQ - 0 1', 1, 1, 'a1 attacked is fine'],
    ['4k3/8/8/8/8/8/8/RN2K1NR w KQ - 0 1', 0, 0, 'blocked on b1 and g1'], ['4k3/8/8/8/8/8/8/R1B1KB1R w KQ - 0 1', 0, 0, 'blocked on c1 and f1'],
    ['4k3/8/8/8/8/8/8/Rn2K1nR w KQ - 0 1', 0, 0, 'enemy piece in between'], ['4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 0, 0, 'no rights'],
    ['4k3/8/8/8/8/8/8/R3K2R w K - 0 1', 1, 0, 'only the short right'], ['4k3/8/8/8/8/8/8/R3K2R w Q - 0 1', 0, 1, 'only the long right'],
    ['4k3/8/8/8/8/8/8/4K3 w KQ - 0 1', 0, 0, 'rights without rooks'], ['4k3/8/8/8/8/8/8/n3K2n w KQ - 0 1', 0, 0, 'enemy knights in the corners'],
    ['4k3/8/8/8/8/8/6p1/R3K2R w KQ - 0 1', 0, 1, 'pawn guards f1 and h1'], ['4k3/8/8/8/8/8/1p6/R3K2R w KQ - 0 1', 1, 0, 'pawn guards c1'],
    ['4k3/8/8/8/8/8/p7/R3K2R w KQ - 0 1', 1, 1, 'pawn guards only b1'], ['4k3/8/8/8/8/8/3p4/R3K2R w KQ - 0 1', 0, 0, 'pawn gives check']]) {
    (a ? yes : no)(f, 'e1g1', why); (b ? yes : no)(f, 'e1c1', why);
    const m = refFen(flipSide(refLoad(f)));
    if (!/ [KQkq-]* /.test(m) || C.validateFen(m)) continue;
    (a ? yes : no)(m, 'e8g8', 'mirrored ' + why); (b ? yes : no)(m, 'e8c8', 'mirrored ' + why);
  }
  const after = (f, l) => { const g = new C.Game(f); for (const u of l.split(' ')) ok(g.play(u), 'by hand', 'could not play ' + u + ' of ' + l); return g; };
  const right = (f, l, want) => same(after(f, l).pos.fen().split(' ')[2], want, 'by hand', 'castling rights after ' + l);
  right(RK, 'e1e2', 'kq'); right(RK, 'h1h2', 'Qkq'); right(RK, 'a1a2', 'Kkq'); right(RK, 'e1g1', 'kq'); right(RK, 'e1c1', 'kq');
  right(RK, 'h1h8', 'Qq'); right(RK, 'a1a8', 'Kk'); right(RB, 'e8e7', 'KQ'); right(RB, 'h8h1', 'Qq'); right(RB, 'a8a1', 'Kk'); right(RB, 'h8g8', 'KQq'); right(RB, 'a8b8', 'KQk');
  right(RK, 'e1e2 a8a7 e2e1 a7a8', 'k'); right(RK, 'h1g1 h8g8 g1h1 g8h8', 'Qq'); right(RK, 'a1a8 e8e7', 'K');
  right('r3k2r/6P1/8/8/8/8/8/4K3 w kq - 0 1', 'g7h8q', 'q'); // promotion that takes a rook
  same(after(RK, 'e1g1').pos.fen(), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1', 'by hand', 'short castling'); same(after(RB, 'e8c8').pos.fen(), '2kr3r/8/8/8/8/8/8/R3K2R w KQ - 1 2', 'by hand', 'long castling');
  // A rook that comes back to the corner, or a second rook placed there, does not bring the right back.
  no(after(RK, 'h1g1 h8g8 g1h1 g8h8').pos.fen(), 'e1g1', 'rook has moved');
  { const g = after('r3k3/8/8/8/8/8/7r/R3K2R b KQq - 0 1', 'h2h1 e1e2 h1a1'); same(g.pos.fen().split(' ')[2], 'q', 'by hand', 'both rooks captured'); }
  // En passant
  const E = 'rnbqkbnr/ppp1pppp/8/8/3p4/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  let g = after(E, 'e2e4'); ok(has(g.pos.fen(), 'd4e3'), 'by hand', 'en passant at once'); g.play('a7a6'); g.play('a2a3'); ok(!legalUci(g.pos).includes('d4e3'), 'by hand', 'en passant too late');
  g = after(E, 'e2e3 a7a6 e3e4'); ok(!legalUci(g.pos).includes('d4e3'), 'by hand', 'en passant after two single steps');
  g = after(E, 'e2e4 d4e3'); same(g.pos.fen().split(' ')[0], 'rnbqkbnr/ppp1pppp/8/8/8/4p3/PPPP1PPP/RNBQKBNR', 'by hand', 'en passant takes the pawn away'); same(g.captured().black.join(), '1', 'by hand', 'en passant counted');
  no('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1', 'e5d6', 'both pawns leave the row'); no('8/8/8/8/R2Pp2k/8/8/4K3 b - d3 0 1', 'e4d3', 'both pawns leave the row');
  yes('8/8/8/K1Pp1P1r/8/8/8/4k3 w - d6 0 1', 'c5d6', 'another pawn still shields'); no('4r2k/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6', 'pinned along the file');
  yes('3r3k/8/8/3pP3/8/8/8/3K4 w - d6 0 1', 'e5d6', 'lands in front of the rook'); no('7k/8/1b6/3pP3/3K4/8/8/8 w - - 0 1', 'e5d6', 'no ep square given');
  yes('7k/8/5b2/3pP3/3K4/8/8/8 w - d6 0 1', 'e5f6', 'ordinary capture'); no('7k/8/5b2/3pP3/3K4/8/8/8 w - d6 0 1', 'e5d6', 'pinned on the diagonal');
  yes('7k/8/8/2KpP3/8/8/8/8 w - d6 0 1', 'e5d6', 'king next to the pawns'); yes('7k/8/8/3pP3/2K5/8/8/8 w - d6 0 1', 'e5d6', 'takes the checking pawn');
  for (const [f, why] of [['4k3/8/8/3pP3/8/8/8/4K3 w - e6 0 1', 'no pawn behind it'], ['4k3/3p4/8/3pP3/8/8/8/4K3 w - d6 0 1', 'pawn still at home'], ['4k3/8/3n4/3pP3/8/8/8/4K3 w - d6 0 1', 'square taken'],
    ['4k3/8/8/3pP3/8/8/8/4K3 w - d3 0 1', 'wrong row'], ['4k3/8/8/3pP3/8/8/8/4K3 b - d6 0 1', 'wrong side']]) { same(new C.Position(f).fen().split(' ')[3], '-', 'by hand', 'en passant field, ' + why); same(C.validateFen(f), null, 'by hand', why); }
  const kEp = (f, w) => same(new C.Position(f).repKey() === new C.Position(f.replace(/ [a-h][36] /, ' - ')).repKey(), w, 'by hand', 'repetition key ' + f);
  kEp('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1', true); kEp('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', false); kEp('4k3/8/8/3p4/8/8/8/4K3 w - d6 0 1', true); kEp('4r2k/8/8/3pP3/8/8/8/4K3 w - d6 0 1', true);
  // Promotion
  const PR = '3n1n1k/4P3/8/8/8/8/8/K7 w - - 0 1';
  same(new C.Position(PR).legal().map(C.uci).filter(u => u[0] === 'e').sort().join(' '), 'e7d8b e7d8n e7d8q e7d8r e7e8b e7e8n e7e8q e7e8r e7f8b e7f8n e7f8q e7f8r', 'by hand', 'twelve promotions');
  for (const [f, u, san] of [['7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8q', 'a8=Q+'], ['7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8r', 'a8=R+'], ['7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8b', 'a8=B'], ['7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8n', 'a8=N'],
    ['1n5k/P5pp/8/8/8/8/8/K7 w - - 0 1', 'a7b8q', 'axb8=Q#'], ['7k/P5pp/8/8/8/8/8/K7 w - - 0 1', 'a7a8r', 'a8=R#'], ['6rk/5Ppp/8/8/8/8/8/K7 w - - 0 1', 'f7g8q', 'fxg8=Q+'], ['5rrk/4P1pp/8/8/8/8/8/K7 w - - 0 1', 'e7f8n', 'exf8=N'],
    ['5brk/4Pppp/8/6N1/8/8/8/K7 w - - 0 1', 'g5f7', 'Nxf7#'], ['k7/8/8/8/8/8/6p1/K6R b - - 0 1', 'g2h1q', 'gxh1=Q+'], ['r3k3/8/8/8/8/8/8/3K4 b q - 0 1', 'e8c8', 'O-O-O+'], ['8/8/8/8/8/8/3PPP2/3QKR1k w - - 0 1', 'e1d1', '']]) {
    const p = new C.Position(f), m = p.findUci(u); same(m ? p.san(m) : '', san, 'by hand', 'san ' + u + ' ' + f); if (m) same(p.fromSan(san), m, 'by hand', 'fromSan ' + san);
  }
  // Which piece moved
  for (const [f, u, san] of [['4k3/8/8/8/8/8/8/KN3N2 w - - 0 1', 'b1d2', 'Nbd2'], ['1N2k3/8/8/8/8/8/8/KN6 w - - 0 1', 'b1a3', 'Na3'], ['4k3/8/8/1N6/8/8/8/KN6 w - - 0 1', 'b1c3', 'N1c3'],
    ['2k5/8/8/8/4Q2Q/8/8/K6Q w - - 0 1', 'h4e1', 'Qh4e1'], ['2k5/8/8/8/4Q2Q/8/8/K6Q w - - 0 1', 'e4e1', 'Qee1'], ['2k5/8/8/8/4Q2Q/8/8/K6Q w - - 0 1', 'h1e1', 'Q1e1'],
    ['7k/8/8/R7/8/8/8/R5K1 w - - 0 1', 'a1a3', 'R1a3'], ['6k1/8/8/8/1b6/2N5/8/4K1N1 w - - 0 1', 'g1e2', 'Ne2'], ['6k1/8/8/8/1b6/2N5/3P4/4K1N1 w - - 0 1', 'g1e2', 'Nge2'],
    ['4k3/8/8/8/2N3N1/4p3/2N3N1/K7 w - - 0 1', 'c4e3', 'Nc4xe3'], ['4k3/8/8/8/R6R/8/8/4K3 w - - 0 1', 'a4d4', 'Rad4'], ['4k3/8/8/1P1p1P2/8/2N5/8/1K6 w - - 0 1', 'c3d5', 'Nxd5'], ['4k3/8/8/2PpP3/8/8/8/1K6 w - d6 0 1', 'c5d6', 'cxd6']]) {
    const p = new C.Position(f), m = p.findUci(u); if (ok(m, 'by hand', 'no move ' + u + ' in ' + f)) { same(p.san(m), san, 'by hand', 'san ' + f); same(p.fromSan(san), m, 'by hand', 'fromSan ' + san); }
  }
  { const p = new C.Position(RK); ok(C.uci(p.fromSan('0-0')) === 'e1g1' && C.uci(p.fromSan('O-O-O!?')) === 'e1c1' && C.uci(p.fromSan('Rxa8+')) === 'a1a8' && p.fromSan('Ke4') === 0 && p.fromSan('') === 0, 'by hand', 'fromSan extras'); }
  // Results
  const end = (f, l) => { const x = after(f, l || '').outcome(); return x ? x.reason + ' ' + x.result : 'on'; };
  const endAt = f => { const x = new C.Game(f).outcome(); return x ? x.reason + ' ' + x.result : 'on'; };
  same(endAt('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'stalemate 1/2-1/2', 'by hand', 'stalemate'); same(endAt('7k/5Q2/8/8/8/8/8/K7 b - - 0 1'), 'stalemate 1/2-1/2', 'by hand', 'stalemate');
  same(endAt('k7/P7/K7/8/8/8/8/8 b - - 0 1'), 'stalemate 1/2-1/2', 'by hand', 'pawn stalemate'); same(end(C.START_FEN, 'f2f3 e7e5 g2g4 d8h4'), 'checkmate 0-1', 'by hand', "fool's mate");
  same(end('7k/8/6K1/8/8/8/8/R7 w - - 99 80', 'a1a8'), 'checkmate 1-0', 'by hand', 'mate on the hundredth half-move'); same(end('7k/8/5K2/8/8/8/8/R7 w - - 99 80', 'a1a2'), 'fifty 1/2-1/2', 'by hand', 'fifty moves');
  same(end('7k/8/5K2/8/8/8/8/R7 w - - 98 80', 'a1a2'), 'on', 'by hand', '99 half-moves'); same(end('7k/8/5K2/8/8/8/P7/R7 w - - 99 80', 'a2a3'), 'on', 'by hand', 'pawn move starts the count again'); same(end('7k/8/5K2/8/8/8/8/Rn6 w - - 99 80', 'a1b1'), 'on', 'by hand', 'capture starts the count again');
  same(endAt('R6k/8/6K1/8/8/8/8/8 b - - 130 90'), 'checkmate 1-0', 'by hand', 'mate before fifty'); same(end(C.START_FEN, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'), 'on', 'by hand', 'only twice');
  same(end(C.START_FEN, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'), 'repetition 1/2-1/2', 'by hand', 'three times, first position counts');
  same(end(RK, 'h1g1 h8g8 g1h1 g8h8 h1g1 h8g8 g1h1 g8h8'), 'on', 'by hand', 'castling rights changed after the first time'); same(end(RK, 'h1g1 h8g8 g1h1 g8h8 h1g1 h8g8 g1h1 g8h8 h1g1'), 'on', 'by hand', 'rights changed again on move one'); same(end(RK, 'h1g1 h8g8 g1h1 g8h8 h1g1 h8g8 g1h1 g8h8 h1g1 h8g8'), 'repetition 1/2-1/2', 'by hand', 'three times with equal rights');
  same(end('4k3/8/8/8/2p5/8/1P6/4K3 w - - 0 1', 'b2b4 e8e7 e1e2 e7e8 e2e1 e8e7 e1e2 e7e8 e2e1'), 'on', 'by hand', 'en passant was possible the first time');
  same(end('4k3/8/8/8/7p/8/1P6/4K3 w - - 0 1', 'b2b4 e8e7 e1e2 e7e8 e2e1 e8e7 e1e2 e7e8 e2e1'), 'repetition 1/2-1/2', 'by hand', 'no en passant possible, so it counts');
  same(end('4k3/8/8/8/2p5/8/1P6/K3b3 w - - 0 1', 'b2b4 e8e7 a1b1 e7e8 b1a1 e8e7 a1b1 e7e8 b1a1'), 'on', 'by hand', 'en passant with a free pawn');
  same(end('8/8/8/8/k1p4R/8/1P6/K7 w - - 0 1', 'b2b4 a4b5 a1b1 b5a4 b1a1 a4b5 a1b1 b5a4 b1a1'), 'repetition 1/2-1/2', 'by hand', 'en passant would open the row to the king, so it never was possible');
  // Dead material: every set of up to three pieces on dark (0) and light (1) squares
  const kinds = [['p', 1], ['p', 0], ['n', 0], ['n', 1], ['b', 0], ['b', 1], ['r', 0], ['q', 1]], all = [];
  for (const a of kinds) for (const ca of 'wb') all.push([a[0], a[1], ca]);
  const lay = set => { // put them on free squares of the wanted colour, kings far apart
    const bd = new Array(64).fill('.'); bd[63] = 'K'; bd[0] = 'k'; let n = 0;
    for (const [t, col, c] of set) for (let i = 18 + n; i < 48; i++) if (bd[i] === '.' && (i % 8 + (i >> 3)) % 2 === (col ? 0 : 1)) { bd[i] = c === 'w' ? t.toUpperCase() : t; n += 2; break; }
    return bd;
  };
  const sets = [[]].concat(all.map(a => [a])); all.forEach((a, i) => all.slice(i).forEach((b, j) => { sets.push([a, b]); all.slice(i + j).forEach(c => sets.push([a, b, c])); }));
  for (const set of sets) {
    const minor = set.every(m => 'nb'.includes(m[0])), bishops = set.every(m => m[0] === 'b');
    const want = set.length === 0 || (minor && set.length === 1) || (bishops && new Set(set.map(m => m[1])).size === 1);
    const f = refFen({ bd: lay(set), turn: WHITE, cr: '', ep: -1, half: 0, full: 1 });
    same(new C.Position(f).deadMaterial(), want, 'by hand', 'dead material ' + f); tally('material sets');
  }
  // PGN with odd names, a given result, dark to move first, and a long game
  const h = (f, l) => { const x = new C.Game(f), hist = [{ s: refLoad(f) }]; hist[0].key = refKey(hist[0].s, refLegal(hist[0].s)); for (const u of l) { const s = hist[hist.length - 1].s, m = refLegal(s).find(q => q.uci === u); x.play(u); const n = refApply(s, m); hist.push({ s: n, m, key: refKey(n, refLegal(n)) }); } return [x, hist]; };
  { const [x, hist] = h(C.START_FEN, ['e2e4', 'e7e5']); const v = checkPgn(x, C.START_FEN, hist, { White: 'A "B" \\ C', Black: 'Zoë', Result: '0-1', Date: '2026.12.31' }); ok(v && v.White === 'A "B" \\ C' && v.Black === 'Zoë' && v.Date === '2026.12.31', 'pgn', 'names with quotes'); }
  { const f = '4k3/4p3/8/8/8/8/4P3/4K3 b - - 3 17', [x, hist] = h(f, ['e7e5', 'e2e4', 'e8e7']); checkPgn(x, f, hist); ok(/\n17\.\.\. e5 18\. e4 Ke7 \*\n$/.test(x.pgn()), 'pgn', 'dark first: ' + x.pgn()); }
  { const [x, hist] = h(C.START_FEN, []); checkPgn(x, C.START_FEN, hist); ok(/\]\n\n\*\n$/.test(x.pgn()), 'pgn', 'no moves yet'); }
}
function swaps(target) {
  // [position, side whose pieces are looked at, squares in danger, square, value of taking it]
  for (const [f, side, list, s, v] of [
    ['4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1', 1, 'e4', 'e4', 320], ['4k3/8/8/3p4/4N3/3P4/8/4K3 w - - 0 1', 1, 'e4', 'e4', 220], // pawn takes a guarded knight
    ['4k3/8/4p3/3p4/8/8/8/3RK3 b - - 0 1', -1, '', 'd5', 0], ['4k3/8/8/3p4/8/8/8/3RK3 b - - 0 1', -1, 'd5', 'd5', 100], // guarded pawn, bare pawn
    ['3rk3/8/8/3p4/8/8/3R4/3RK3 b - - 0 1', -1, 'd5', 'd5', 100], ['3rk3/3r4/8/3p4/8/8/3R4/3RK3 b - - 0 1', -1, '', 'd5', 0], // two rooks behind each other
    ['4k3/8/8/8/8/2b5/3Q4/4K3 w - - 0 1', 1, 'd2', 'd2', 570], ['4k3/8/8/8/1b6/8/3R4/4K3 w - - 0 1', 1, 'd2', 'd2', 170],
    ['4k3/4q3/8/8/4N3/8/8/4K3 w - - 0 1', 1, 'e4', 'e4', 320], ['4k3/4q3/8/8/4N3/3P4/8/4K3 w - - 0 1', 1, '', 'e4', 0],
    ['4k3/4r3/8/3n4/8/8/8/4R1K1 b - - 0 1', -1, '', 'e7', 0], ['7k/8/8/8/8/6K1/6p1/R4N2 b - - 0 1', 1, 'f1', 'f1', 220], // pawn takes and becomes a queen, rook takes it
    ['k7/8/8/8/8/8/1r6/K7 w - - 0 1', -1, 'b2', 'b2', 500], ['k7/8/8/8/1r6/8/1r6/K7 w - - 0 1', -1, '', 'b2', 0], // king may not take a guarded rook
    ['4r1k1/8/8/8/8/3p4/4N3/4K3 w - - 0 1', 1, 'e2', 'e2', 320], ['k3r3/8/8/3p4/4N3/8/8/4K2R b - - 0 1', 1, 'e4', 'e4', 320],
    ['4k3/8/8/8/4n3/3P4/8/K7 b - - 0 1', -1, 'e4', 'e4', 320], ['3rk3/8/8/8/4n3/3P4/8/3K4 b - - 0 1', -1, '', 'e4', 0], // the pawn is pinned
    ['4k3/8/8/8/4n3/3P4/8/K3r3 w - - 0 1', -1, '', 'e4', 0]]) {
    const p = new C.Position(f), was = snap(p);
    same(p.inDanger(side).map(C.sqName).join(' '), list, 'swaps', 'inDanger ' + f); same(p.exchange(C.sqFrom(s), -side), v, 'swaps', 'exchange ' + s + ' ' + f); same(snap(p), was, 'swaps', 'changed the board ' + f);
  }
  { const p = new C.Position(C.START_FEN); ok(p.exchange(C.sqFrom('e4'), 1) === 0 && p.exchange(C.sqFrom('e2'), 1) === 0 && p.inDanger(1).length + p.inDanger(-1).length === 0, 'swaps', 'nothing hangs at the start'); }
  let left = target, g = 0;
  while (left > 0) {
    const start = STARTS[g++ % STARTS.length], p = new C.Position(start); let s = refLoad(start);
    for (let i = 0; i < 100 && left > 0; i++) {
      const rl = refLegal(s); if (!rl.length) break;
      if (i % 3 === 2) {
        const was = snap(p), f = refFen(s), dang = { 1: [], [-1]: [] }; let sure = true;
        for (let q = 0; q < 64; q++) for (const by of [1, -1]) {
          const mine = sideOf(s.bd[q]), foe = by === 1 ? BLACK : WHITE, v = p.exchange(sq(q), by);
          if (mine !== foe) { same(v, 0, 'swaps', 'not an enemy piece ' + nameOf(q) + ' ' + f); continue; }
          if (s.bd[q].toLowerCase() === 'k') continue;
          const want = refSwap({ ...s, turn: by === 1 ? WHITE : BLACK, ep: -1 }, q);
          ok(want.includes(v), 'swaps', () => `exchange ${nameOf(q)} by ${by} in ${f}: got ${v}, want ${want}`);
          if (want.some(x => x > 0)) { if (want.every(x => x > 0)) dang[-by].push(nameOf(q)); else sure = false; }
        }
        if (sure) for (const side of [1, -1]) same(p.inDanger(side).map(C.sqName).sort().join(), dang[side].sort().join(), 'swaps', 'inDanger ' + side + ' ' + f);
        same(snap(p), was, 'swaps', 'changed the board ' + f); tally('exchange positions'); left--;
      }
      const m = any(rl); p.make(p.findUci(m.uci)); s = refApply(s, m);
    }
  }
}
function mates(target) {
  const test = (s, n) => {
    const f = refFen(s), p = new C.Position(f), was = snap(p), rl = refLegal(s); let some = false;
    for (const m of rl) {
      const want = refKeeps(s, m, n); some = some || want;
      same(C.keepsMate(p, p.findUci(m.uci), n), want, 'mate finder', () => `keepsMate ${m.uci} in ${n}, ${f}`);
    }
    const wide = n > 1 ? some || refMate(s, 1) : some;
    same(C.mateIn(p, n), wide, 'mate finder', 'mateIn ' + n + ' ' + f); same(snap(p), was, 'mate finder', 'changed the board ' + f);
    tally('mate positions'); if (wide) tally('mates in ' + n + ' found');
  };
  let done = 0, tries = 0;
  while (done < target && tries++ < target * 100) {
    const bd = new Array(64).fill('.');
    bd[any([0, 1, 2, 3, 4, 5, 6, 7, 8, 15, 16, 23])] = 'k'; sprinkle(bd, ['K'].concat(any([['Q'], ['R', 'R'], ['Q', 'p'], ['R', 'N'], ['Q', 'n'], ['P', 'R'], ['B', 'B', 'P'], ['Q', 'R', 'r'], ['P', 'P', 'Q']])));
    const s0 = { bd, turn: WHITE, cr: '', ep: -1, half: 0, full: 1 }, s = done % 2 ? flipSide(s0) : s0;
    if (refCheck(s.bd, other(s.turn)) || !refLegal(s).length) continue;
    test(s, done % 12 === 0 && bd.filter(c => c !== '.').length <= 4 ? 3 : 1 + done % 2); done++;
  }
  // Real games that ended in mate, a move or two before the end.
  for (let g = 0, hit = 0; hit < target / 10 && g < 20 * target; g++) {
    let s = refLoad(STARTS[g % STARTS.length]); const past = [];
    for (let i = 0; i < 120; i++) { const rl = refLegal(s); if (!rl.length) { if (refCheck(s.bd, s.turn) && past.length > 2) { hit++; test(past[past.length - 1], 1); if (s.bd.filter(c => c !== '.').length < 14) test(past[past.length - 1], 2); } break; } past.push(s); s = refApply(s, any(rl)); }
  }
  // Stalemate is not mate; mate in 1 also counts as mate within 2.
  const p = new C.Position('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1');
  ok(!C.keepsMate(p, p.findUci('f1f7'), 3) && C.keepsMate(p, p.findUci('f1f8'), 1) && C.mateIn(p, 1) && C.mateIn(p, 2), 'mate finder', 'stalemate is not mate');
}
function fens(target) {
  const bad = ['', ' ', 'hello', 'w', '8/8/8/8/8/8/8/8', '8/8/8/8/8/8/8/8 w - -', C.START_FEN.replace('w', 'x'), C.START_FEN.replace('w', 'W'), C.START_FEN.replace('KQkq', 'KQkx'), C.START_FEN.replace('KQkq', 'qkQK'), C.START_FEN.replace('KQkq', 'KK'),
    C.START_FEN.replace('- 0', 'e4 0'), C.START_FEN.replace('- 0', 'i3 0'), C.START_FEN.replace('- 0', 'e 0'), C.START_FEN.replace('0 1', '-1 1'), C.START_FEN.replace('0 1', '1.5 1'), C.START_FEN.replace('0 1', '0 x'), C.START_FEN.replace('0 1', '0 -3'),
    C.START_FEN.replace('8/8', '9/8'), C.START_FEN.replace('8/8', '44/8'), C.START_FEN.replace('8/8', '7/8'), C.START_FEN.replace('8/8', '8p/8'), C.START_FEN.replace('8/8', '0/8'), C.START_FEN.replace('8/8', '8'), C.START_FEN.replace('8/8', '8/8/8'), C.START_FEN.replace('8/8', '/8'),
    C.START_FEN.replace('K', 'Q'), C.START_FEN.replace('RNBQKBNR', 'RNBKKBNR'), C.START_FEN.replace('k', 'q'), '4k3/8/8/8/8/8/8/P3K3 w - - 0 1', 'p3k3/8/8/8/8/8/8/4K3 w - - 0 1', '4k2P/8/8/8/8/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/4K2p w - - 0 1',
    '8/8/8/3kK3/8/8/8/8 w - - 0 1', '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', '4k3/4r3/8/8/8/8/8/4K3 b - - 0 1', '4k3/8/8/8/8/8/8/4K3 w', '4k3/8/8/8/8/8/8/4K3 w -', '4k3/8/8/8/8/8/8/4K3', '4k3/8/8/8/8/8/8/4K3 w - - 0 1 junk "x', 'constructor', '__proto__ w - - 0 1'];
  for (const f of bad) { let r; try { r = C.validateFen(f); } catch (e) { r = null; fails.validateFen = (fails.validateFen || []).concat('threw on ' + JSON.stringify(f) + ' ' + e); } ok(typeof r === 'string', 'validateFen', 'accepted ' + JSON.stringify(f)); tally('bad fens'); }
  for (const f of [null, undefined, 0, 1, NaN, true, {}, [], ['a'], () => 1, Symbol('x'), new Date(0)]) { let r; try { r = C.validateFen(f); } catch (e) { r = null; } ok(typeof r === 'string', 'validateFen', () => 'accepted a ' + typeof f); }
  for (const f of ['x'.repeat(2e6), '/'.repeat(2e6), ' '.repeat(2e6), '8/'.repeat(1e6) + ' w - - 0 1', C.START_FEN + ' '.repeat(2e6), '4k3/8/8/8/8/8/8/4K3 w - - ' + '9'.repeat(2e5) + 'x 1', ' '.repeat(1e5) + 'x' + ' '.repeat(1e5) + 'y']) { const t = Date.now(); C.validateFen(f); ok(Date.now() - t < 1500, 'validateFen', 'slow on ' + f.length + ' letters'); }
  for (const f of ['4k3/8/8/8/8/8/8/4K3 w - -', '4k3/8/8/8/8/8/8/4K3 b - - 5', '  4k3/8/8/8/8/8/8/4K3   w  -  -  0  1 ', C.START_FEN]) same(C.validateFen(f), null, 'validateFen', 'refused ' + f);
  // Anything accepted must load, must keep its board, and must be writable and readable again.
  const letters = 'pnbrqkPNBRQK12345678/ wb-KQkqabcdefgh36 0919x\t\n\\"é';
  for (let i = 0; i < target; i++) {
    let f = any(STARTS);
    for (let k = 1 + int(3); k > 0; k--) { const a = int(f.length), r = rnd(); f = r < 0.4 ? f.slice(0, a) + letters[int(letters.length)] + f.slice(a + 1) : r < 0.6 ? f.slice(0, a) + f.slice(a + 1) : r < 0.8 ? f.slice(0, a) + letters[int(letters.length)] + f.slice(a) : f.slice(0, a) + any(STARTS).slice(int(60)); }
    let r; try { r = C.validateFen(f); } catch (e) { ok(false, 'validateFen', 'threw on ' + JSON.stringify(f) + ' ' + e); continue; }
    tally('damaged fens');
    const parts = f.trim().split(/\s+/), rows = (parts[0] || '').split('/').map(x => x.replace(/[1-8]/g, d => '.'.repeat(+d)));
    const shape = parts.length >= 4 && parts.length <= 6 && rows.length === 8 && rows.every(x => /^[pnbrqkPNBRQK.]{8}$/.test(x)) && !/[1-8]{2}/.test(parts[0]) && !/p/i.test(rows[0] + rows[7]) && /^[wb]$/.test(parts[1]) &&
      /^(K?Q?k?q?|-)$/.test(parts[2]) && /^(-|[a-h][36])$/.test(parts[3]) && parts.slice(4).every(x => /^\d+$/.test(x)) && rows.join('').split('K').length === 2 && rows.join('').split('k').length === 2;
    const want = shape && !refCheck(rows.join('').split(''), parts[1] === 'w' ? BLACK : WHITE);
    ok((r === null) === want, 'validateFen', () => (r === null ? 'accepted ' : 'refused (' + r + ') ') + JSON.stringify(f));
    if (r === null) { tally('damaged but usable'); const p = new C.Position(f), out = p.fen(); same(out.split(' ')[0], parts[0], 'validateFen', 'board changed ' + f); same(C.validateFen(out), null, 'validateFen', 'own fen refused ' + out); compare(p, refLoad(out), 0); }
  }
  // Large counters must survive writing and reading.
  { const p = new C.Position('4k3/8/8/8/8/8/8/R3K3 w Q - 4999 9999'); same(p.fen(), '4k3/8/8/8/8/8/8/R3K3 w Q - 4999 9999', 'validateFen', 'counters');
    const big = '4k3/8/8/8/8/8/8/R3K3 w Q - ' + '9'.repeat(30) + ' 1'; ok(C.validateFen(big) || C.validateFen(new C.Position(big).fen()) === null, 'validateFen', () => 'accepted a 30-digit clock, then wrote ' + new C.Position(big).fen()); }
}
function hashStrength() {
  // h1 and h2 are meant to be two separate 32-bit keys. If one follows from the other, only 32 bits protect the search table.
  const rows = [], seen = 300;
  for (let i = 0; i < seen; i++) { const bd = new Array(64).fill('.'); sprinkle(bd, ['K', 'k'].concat(bag(6, 'pnbrqPNBRQ'))); const p = new C.Position(refFen({ bd, turn: i % 2 ? WHITE : BLACK, cr: '', ep: -1, half: 0, full: 1 })); rows.push([p.h1 >>> 0, p.h2 >>> 0]); }
  // Rank over GF(2) of the 64-bit words: two separate keys give 64, linked keys give 32 or so.
  const basis = []; let rank = 0;
  for (const [a, b] of rows) { let v = (BigInt(a) << 32n) | BigInt(b); for (const w of basis) { const x = v ^ w; if (x < v) v = x; } if (v) { basis.push(v); basis.sort((x, y) => (x < y ? 1 : -1)); rank++; } }
  ok(rank >= 60, 'hash strength', `h1 and h2 together carry only ${rank} independent bits, want 64: h2 can be worked out from h1, so checking both proves nothing extra`);
}

// ---------------------------------------------------------------- jobs
const JOBS = [
  x => { randomGames(8000 * x); invented(3000 * x); },
  x => { randomGames(8000 * x); invented(3000 * x); hashStrength(); },
  x => { gameModel(Math.ceil(190 * x), 70); byHand(); kingless(Math.ceil(120 * x)); },
  x => { mates(220 * x); swaps(800 * x); fens(8000 * x); invented(1000 * x); }
];
if (isMainThread) {
  const t0 = Date.now(), scale = +process.argv[2] || 1, seed = +process.argv[3] || 20261231, all = { fails: {}, counts: {}, checks: 0 };
  let open = JOBS.length;
  JOBS.forEach((_, i) => {
    const w = new Worker(path.join(__dirname, 'rules.test.js'), { workerData: { job: i, scale, seed: seed + i * 7919 } });
    w.on('message', r => {
      all.checks += r.checks;
      for (const k in r.counts) all.counts[k] = (all.counts[k] || 0) + r.counts[k];
      for (const k in r.fails) all.fails[k] = (all.fails[k] || []).concat(r.fails[k]);
    });
    w.on('error', e => { (all.fails.crash = all.fails.crash || []).push('job ' + i + ': ' + (e && e.stack || e)); });
    w.on('exit', () => { if (!--open) finish(); });
  });
  const finish = () => {
    // A test that never met the rare rules proves nothing, so insist that it did (full-size runs only).
    if (scale >= 1) for (const [k, n] of [['en passant', 500], ['en passant refused (own king)', 100], ['castles', 500], ['promotions', 500], ['capture-promotions', 500], ['checkmates', 20], ['stalemates', 5], ['ended by repetition', 5], ['ended by fifty', 3], ['ended by checkmate', 3], ['ended by material', 3], ['mates in 1 found', 12], ['mates in 2 found', 15], ['mates in 3 found', 2]])
      if (!((all.counts[k] || 0) >= n)) (all.fails.coverage = all.fails.coverage || []).push(`only ${all.counts[k] || 0} of "${k}", want ${n}`);
    let bad = 0;
    for (const k in all.fails) { bad += all.fails[k].length; console.log(`FAIL ${k}: ${all.fails[k].length}`); all.fails[k].slice(0, +process.env.SHOW || 6).forEach(m => console.log('   ' + m)); }
    if (process.env.VERBOSE) console.log(all.counts);
    const s = Math.round((Date.now() - t0) / 1000);
    console.log(`${bad ? bad + ' rules failures' : 'rules: ok'}, ${all.checks} checks on ${all.counts.positions} positions, ${s} s`);
    process.exit(bad ? 1 : 0);
  };
} else {
  seedNow = workerData.seed;
  const t0 = Date.now();
  try { JOBS[workerData.job](workerData.scale); } catch (e) { (fails.crash = fails.crash || []).push('job ' + workerData.job + ': ' + e.stack); }
  tally('ms of job ' + workerData.job, Date.now() - t0);
  parentPort.postMessage({ fails, counts, checks });
}

/* Kadanarangam - computer player, hints and game review.
 * Runs in a Worker when it can, otherwise on the page. Needs ChessCore only.
 */
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var ai = factory(isNode ? require('./core.js') : root.ChessCore);
  ai.factorySource = factory.toString();
  if (isNode) module.exports = ai; else root.ChessAI = ai;
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  var MATE = 100000, INF = 1000000, MATE_ZONE = MATE - 1000;
  var EP = C.F_EP;

  /* Piece-square bonuses, written as you see the board from White's side (row 8 first). */
  var PST = [null,
    [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]
  ];
  var KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  var PASSED = [0, 8, 12, 25, 45, 80, 130, 0];
  var VAL = [0, 100, 320, 330, 500, 900, 0];
  var PHASE = [0, 0, 1, 1, 2, 4, 0];

  // Flattened by [piece+6][square] for speed. Midgame and endgame differ for king and pawns.
  var MG = new Int16Array(13 * 128), EG = new Int16Array(13 * 128);
  (function () {
    for (var t = 1; t <= 6; t++) for (var s = 0; s < 128; s++) {
      if (s & 0x88) continue;
      var r = s >> 4, f = s & 7, w = (7 - r) * 8 + f, b = r * 8 + f;
      MG[(t + 6) * 128 + s] = VAL[t] + PST[t][w];
      MG[(6 - t) * 128 + s] = -(VAL[t] + PST[t][b]);
      var ew = t === 6 ? KING_END[w] : t === 1 ? (PST[1][w] >> 1) + (r - 1) * 6 : PST[t][w];
      var eb = t === 6 ? KING_END[b] : t === 1 ? (PST[1][b] >> 1) + (6 - r) * 6 : PST[t][b];
      EG[(t + 6) * 128 + s] = VAL[t] + ew;
      EG[(6 - t) * 128 + s] = -(VAL[t] + eb);
    }
  })();

  var wp = new Int8Array(10), bp = new Int8Array(10), wLow = new Int8Array(10), bHigh = new Int8Array(10);
  var pawnSq = new Int16Array(16);

  // Centipawns from the side to move.
  function evaluate(pos) {
    var b = pos.b, mg = 0, eg = 0, phase = 0, s, p, a, i, f, r, np = 0;
    var wb = 0, bb = 0, wn = 0, bn = 0, wMat = 0, bMat = 0, d, t, mob;
    for (i = 0; i < 10; i++) { wp[i] = 0; bp[i] = 0; wLow[i] = 8; bHigh[i] = -1; }
    for (s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      p = b[s];
      if (!p) continue;
      i = (p + 6) * 128 + s;
      mg += MG[i]; eg += EG[i];
      a = p > 0 ? p : -p;
      phase += PHASE[a];
      if (a === 1) {
        if (np < 16) pawnSq[np++] = s;
        f = (s & 7) + 1; r = s >> 4;
        if (p > 0) { wp[f]++; if (r < wLow[f]) wLow[f] = r; } else { bp[f]++; if (r > bHigh[f]) bHigh[f] = r; }
        continue;
      }
      if (a !== 6) { if (p > 0) wMat += VAL[a]; else bMat += VAL[a]; }
      if (a === 3 || a === 4) {
        // Open lines for bishops and rooks.
        mob = 0;
        for (i = 0; i < 4; i++) {
          d = a === 3 ? (i === 0 ? 17 : i === 1 ? 15 : i === 2 ? -17 : -15) : (i === 0 ? 16 : i === 1 ? -16 : i === 2 ? 1 : -1);
          t = s + d;
          while (!(t & 0x88)) { mob++; if (b[t]) break; t += d; }
        }
        mob = a === 3 ? (mob - 6) * 4 : (mob - 7) * 3;
        if (p > 0) { mg += mob; eg += mob; if (a === 3) wb++; } else { mg -= mob; eg -= mob; if (a === 3) bb++; }
      } else if (a === 2) { if (p > 0) wn++; else bn++; }
    }
    if (wb > 1) { mg += 30; eg += 45; }
    if (bb > 1) { mg -= 30; eg -= 45; }
    for (i = 0; i < np; i++) {
      s = pawnSq[i]; f = (s & 7) + 1; r = s >> 4;
      if (b[s] > 0) {
        if (wp[f] > 1) { mg -= 8; eg -= 14; }
        if (!wp[f - 1] && !wp[f + 1]) { mg -= 12; eg -= 12; }
        if (bHigh[f] <= r && bHigh[f - 1] <= r && bHigh[f + 1] <= r) { mg += PASSED[r] >> 1; eg += PASSED[r]; }
      } else {
        if (bp[f] > 1) { mg += 8; eg += 14; }
        if (!bp[f - 1] && !bp[f + 1]) { mg += 12; eg += 12; }
        if (wLow[f] >= r && wLow[f - 1] >= r && wLow[f + 1] >= r) { mg -= PASSED[7 - r] >> 1; eg -= PASSED[7 - r]; }
      }
    }
    // Rooks like files without pawns; kings like pawns in front of them.
    if (phase > 8) {
      if (pos.wk >= 0 && (pos.wk >> 4) < 2) mg += shield(b, pos.wk, 1);
      if (pos.bk >= 0 && (pos.bk >> 4) > 5) mg -= shield(b, pos.bk, -1);
    }
    // King and pawn against king: known for certain.
    if (kpk && sharp && np === 1 && !wMat && !bMat) {
      s = pawnSq[0]; r = b[s] > 0 ? s >> 4 : 7 - (s >> 4);
      var sure = (kpkWins(pos, s) ? 500 : 0) + r * 12;
      return (b[s] === pos.turn ? sure : -sure);
    }
    if (phase > 24) phase = 24;
    var v = ((mg * phase + eg * (24 - phase)) / 24) | 0;
    // Chase a bare king to the edge and bring our own king along.
    if (np === 0 || wMat === 0 || bMat === 0) {
      var diff = wMat - bMat;
      if (pos.wk >= 0 && pos.bk >= 0 && (diff >= 450 || diff <= -450)) {
        var lose = diff > 0 ? pos.bk : pos.wk, lr = lose >> 4, lf = lose & 7;
        var edge = Math.max(3 - lr, lr - 4) + Math.max(3 - lf, lf - 4);
        var dist = Math.max(Math.abs((pos.wk >> 4) - (pos.bk >> 4)), Math.abs((pos.wk & 7) - (pos.bk & 7)));
        var push = edge * 18 + (7 - dist) * 12;
        v += diff > 0 ? push : -push;
      }
      // One minor piece, or two knights, cannot win without pawns.
      if (np === 0) {
        if (v > 0 && wMat < 400 || (v > 0 && wMat === 640 && wn === 2)) v = v >> 3;
        else if (v < 0 && bMat < 400 || (v < 0 && bMat === 640 && bn === 2)) v = -((-v) >> 3);
      }
    }
    return (pos.turn === 1 ? v : -v) + 8;
  }
  function shield(b, k, c) {
    var v = 0;
    for (var i = -1; i <= 1; i++) {
      var s = k + 16 * c + i;
      if (s & 0x88) continue;
      if (b[s] === c) v += 10; else if (!((s + 16 * c) & 0x88) && b[s + 16 * c] === c) v += 5; else v -= 8;
    }
    return v;
  }

  // ---- King and pawn against king, worked out completely ----

  /* 1 = the pawn wins, 0 = a draw. The pawn is always White's, on files a to d; other positions are turned round.
   * Built when first needed: every position starts unknown, and what is known spreads until nothing changes. */
  var kpk = null, KING_STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  function kpkIndex(turn, wk, bk, f, r) { return ((((r - 1) * 4 + f) * 64 + wk) * 64 + bk) * 2 + turn; }
  function kpkBuild() {
    if (kpk) return;
    var t = new Uint8Array(24 * 64 * 64 * 2), near = [], s, i, f, r, wk, bk, turn, open = [], n, m; // 0 unknown, 1 draw, 2 win, 3 impossible
    for (s = 0; s < 64; s++) near.push(KING_STEPS.map(function (d) { var x = (s & 7) + d[0], y = (s >> 3) + d[1]; return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : y * 8 + x; }).filter(function (q) { return q >= 0; }));
    function touch(a, b) { return Math.abs((a & 7) - (b & 7)) < 2 && Math.abs((a >> 3) - (b >> 3)) < 2; }
    for (r = 1; r < 7; r++) for (f = 0; f < 4; f++) for (wk = 0; wk < 64; wk++) for (bk = 0; bk < 64; bk++) for (turn = 0; turn < 2; turn++) {
      i = kpkIndex(turn, wk, bk, f, r); s = r * 8 + f;
      var hit = (bk >> 3) === r + 1 && Math.abs((bk & 7) - f) === 1;
      if (touch(wk, bk) || wk === s || bk === s || (turn === 0 && hit)) t[i] = 3;
      else if (turn === 0 && r === 6 && wk !== s + 8 && bk !== s + 8 && (!touch(bk, s + 8) || touch(wk, s + 8))) t[i] = 2;
      else if (turn === 1 && touch(bk, s) && !touch(wk, s)) t[i] = 1;
      else if (turn === 1 && !hit && !near[bk].some(function (q) { return !touch(q, wk) && !((q >> 3) === r + 1 && Math.abs((q & 7) - f) === 1); })) t[i] = 1;
      else open.push(i);
    }
    do {
      n = open.length; m = 0;
      for (var k = 0; k < n; k++) {
        i = open[k]; turn = i & 1; bk = (i >> 1) & 63; wk = (i >> 7) & 63; s = i >> 13; f = s & 3; r = (s >> 2) + 1; s = r * 8 + f;
        var good = turn === 0 ? 2 : 1, all = true, any = false, list = near[turn === 0 ? wk : bk], v, j;
        for (j = 0; j < list.length && !any; j++) {
          v = turn === 0 ? t[kpkIndex(1, list[j], bk, f, r)] : t[kpkIndex(0, wk, list[j], f, r)];
          if (v === good) any = true; else if (v === 0) all = false;
        }
        if (turn === 0 && !any && r < 6 && s + 8 !== wk && s + 8 !== bk) {
          v = t[kpkIndex(1, wk, bk, f, r + 1)];
          if (v === 2) any = true; else if (v === 0) all = false;
          if (r === 1 && !any && s + 16 !== wk && s + 16 !== bk) { v = t[kpkIndex(1, wk, bk, f, 3)]; if (v === 2) any = true; else if (v === 0) all = false; }
        }
        if (any) t[i] = good; else if (all) t[i] = 3 - good; else open[m++] = i;
      }
      open.length = m;
    } while (m < n);
    kpk = t; // what is still unknown is a draw
  }
  // `p` is the pawn's square.
  function kpkWins(pos, p) {
    var c = pos.b[p], w = c > 0 ? pos.wk : pos.bk, b = c > 0 ? pos.bk : pos.wk, y = c > 0 ? 0 : 0x70, x = (p & 7) > 3 ? 7 : 0;
    w ^= y ^ x; b ^= y ^ x; p ^= y ^ x;
    return kpk[kpkIndex(pos.turn === c ? 0 : 1, (w >> 4) * 8 + (w & 7), (b >> 4) * 8 + (b & 7), p & 7, p >> 4)] === 2;
  }
  // For the endgame practice: 1 pawn wins, 0 draw, -1 not a king and pawn ending.
  function pawnEnding(fen) {
    var pos = new C.Position(fen), p = -1, n = 0;
    for (var s = 0; s < 128; s++) if (!(s & 0x88) && pos.b[s]) { n++; if (Math.abs(pos.b[s]) === 1) p = s; }
    if (n !== 3 || p < 0) return -1;
    kpkBuild();
    return kpkWins(pos, p) ? 1 : 0;
  }

  // ---- Search ----

  // Memory of positions already looked at. Longer thinking gets more of it.
  var TT_MASK = 0, ttKey1, ttKey2, ttMove, ttScore, ttInfo; // info: depth*4 + bound
  function memory(bits) {
    var n = 1 << bits;
    if (TT_MASK === n - 1) return;
    TT_MASK = n - 1; ttKey1 = new Int32Array(n); ttKey2 = new Int32Array(n); ttMove = new Int32Array(n); ttScore = new Int32Array(n); ttInfo = new Int16Array(n);
  }
  memory(17);
  var hist = new Int32Array(13 * 128), killers = new Int32Array(256);
  /* sharp: the stronger way of searching, used by the ninth friend. The others keep the plain one, so their strength stays as it was.
   * few: so few pieces are left that the king and pawn table may be needed. */
  var sharp = false, few = false;
  var nodes, deadline, stopAt, stopped, path1, path2, pathLen, gameLen = 0, now;
  now = typeof performance !== 'undefined' && performance.now ? function () { return performance.now(); } : Date.now;

  function clearTables() { ttKey1.fill(0); ttKey2.fill(0); ttMove.fill(0); ttScore.fill(0); ttInfo.fill(0); hist.fill(0); killers.fill(0); }

  function tick() {
    nodes++;
    if ((nodes & 1023) === 0 && now() > deadline) stopped = true;
    if (nodes >= stopAt) stopped = true;
  }

  function scoreMoves(pos, ms, ttm, ply) {
    var out = new Array(ms.length), us = pos.turn, b = pos.b;
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i], v, cap = b[(m >> 7) & 127];
      if (m === ttm) v = 1e9;
      else if (cap || (m & EP)) v = 1e6 + 16 * VAL[cap ? Math.abs(cap) : 1] - VAL[Math.abs(b[m & 127])] / 10;
      else if ((m >> 14) & 7) v = 9e5 + ((m >> 14) & 7);
      else if (m === killers[ply * 2]) v = 8e5;
      else if (m === killers[ply * 2 + 1]) v = 7e5;
      else v = hist[(b[m & 127] + 6) * 128 + ((m >> 7) & 127)];
      out[i] = v;
    }
    return out;
  }
  function pick(ms, sc, i) {
    var best = i;
    for (var j = i + 1; j < ms.length; j++) if (sc[j] > sc[best]) best = j;
    if (best !== i) { var t = ms[i]; ms[i] = ms[best]; ms[best] = t; t = sc[i]; sc[i] = sc[best]; sc[best] = t; }
    return ms[i];
  }

  function quiesce(pos, alpha, beta, ply) {
    tick();
    if (stopped) return 0;
    var us = pos.turn, check = pos.inCheck(), stand = 0, best = -INF;
    if (ply > 60) return evaluate(pos);
    if (!check) {
      stand = evaluate(pos);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      best = stand;
    }
    var ms = pos.pseudo(!check), sc = scoreMoves(pos, ms, 0, 127), any = false;
    for (var i = 0; i < ms.length; i++) {
      var m = pick(ms, sc, i);
      if (!check) {
        var cap = Math.abs(pos.b[(m >> 7) & 127]);
        if (!((m >> 14) & 7) && stand + VAL[cap || 1] + 150 < alpha) continue;
        if (sharp && !((m >> 14) & 7) && VAL[cap || 1] + 80 < VAL[Math.abs(pos.b[m & 127])] && guarded(pos.b, (m >> 7) & 127, -us)) continue;
      }
      pos.make(m);
      if (pos.attacked(us === 1 ? pos.wk : pos.bk, -us)) { pos.unmake(m); continue; }
      any = true;
      var v = -quiesce(pos, -beta, -alpha, ply + 1);
      pos.unmake(m);
      if (stopped) return 0;
      if (v > best) { best = v; if (v > alpha) { alpha = v; if (v >= beta) return v; } }
    }
    if (check && !any) return -MATE + ply;
    return best;
  }

  // Does a pawn of `side` guard this square?
  function guarded(b, s, side) { var x = s - 16 * side; return (!((x - 1) & 0x88) && b[x - 1] === side) || (!((x + 1) & 0x88) && b[x + 1] === side); }

  function isRepeat(pos) {
    // Inside the search one repeat is enough; in the real game it takes three appearances.
    var n = Math.min(pos.half, pathLen), seen = 0;
    for (var i = pathLen - 2; i >= pathLen - n && i >= 0; i -= 2) if (path1[i] === pos.h1 && path2[i] === pos.h2 && (i >= gameLen || ++seen > 1)) return true;
    return false;
  }

  var REDUCE = new Int8Array(32 * 64);
  for (var rd = 1; rd < 32; rd++) for (var rc = 1; rc < 64; rc++) REDUCE[rd * 64 + rc] = (0.7 + Math.log(rd) * Math.log(rc) / 2.3) | 0;

  function negamax(pos, depth, alpha, beta, ply, nullOk) {
    tick();
    if (stopped) return 0;
    if (ply && (pos.half >= 100 || isRepeat(pos) || pos.deadMaterial())) {
      if (pos.half >= 100 && pos.isMate()) return -MATE + ply;
      return 0;
    }
    var us = pos.turn, check = pos.inCheck();
    if (check) depth++;
    if (depth <= 0) { nodes--; return quiesce(pos, alpha, beta, ply); }
    if (ply > 60) return evaluate(pos);
    if (alpha < -MATE + ply) alpha = -MATE + ply;
    if (beta > MATE - ply - 1) beta = MATE - ply - 1;
    if (alpha >= beta) return alpha;

    var idx = pos.h1 & TT_MASK, ttm = 0, pv = beta - alpha > 1, a0 = alpha, info, v;
    if (ttKey1[idx] === pos.h1 && ttKey2[idx] === pos.h2) {
      ttm = ttMove[idx]; info = ttInfo[idx];
      if (ply && !pv && (info >> 2) >= depth) {
        v = ttScore[idx];
        if (v > MATE_ZONE) v -= ply; else if (v < -MATE_ZONE) v += ply;
        var bound = info & 3;
        if (bound === 0 || (bound === 1 && v >= beta) || (bound === 2 && v <= alpha)) return v;
      }
    }

    var stat = 0, weak = false, cut = 0;
    if (sharp && !pv && !check && Math.abs(beta) < MATE_ZONE) {
      stat = evaluate(pos);
      // Far above what is needed: stop here. Far below: quiet moves will not help.
      if (depth <= 5 && nullOk && stat - 85 * depth >= beta && !pawnsOnly(pos, us)) return stat;
      weak = depth <= 3 && stat + 60 + 95 * depth <= alpha;
      cut = depth <= 3 ? 5 + depth * depth * 2 : 0;
    }
    if (sharp && !ttm && depth >= 5) depth--;
    // Pass the move: if we are still winning, this line is not worth more time.
    if (nullOk && !pv && !check && depth >= 3 && Math.abs(beta) < MATE_ZONE && !pawnsOnly(pos, us) && (sharp ? stat : evaluate(pos)) >= beta) {
      path1[pathLen] = pos.h1; path2[pathLen++] = pos.h2;
      pos.makeNull();
      v = -negamax(pos, depth - 3 - (sharp ? depth >> 2 : 0), -beta, -beta + 1, ply + 1, false);
      pos.unmakeNull(); pathLen--;
      if (stopped) return 0;
      if (v >= beta) return v > MATE_ZONE ? beta : v;
    }

    var ms = pos.pseudo(false), sc = scoreMoves(pos, ms, ttm, ply), best = -INF, bestM = 0, count = 0;
    path1[pathLen] = pos.h1; path2[pathLen++] = pos.h2;
    for (var i = 0; i < ms.length; i++) {
      var m = pick(ms, sc, i), quiet = !pos.b[(m >> 7) & 127] && !(m >> 14);
      pos.make(m);
      if (pos.attacked(us === 1 ? pos.wk : pos.bk, -us)) { pos.unmake(m); continue; }
      count++;
      if (quiet && count > 1 && best > -MATE_ZONE && (weak || (cut && count > cut)) && !pos.inCheck()) { pos.unmake(m); continue; }
      if (count === 1) v = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
      else {
        var red = quiet && !check && depth >= 3 && count > (sharp ? 3 : 4) && !pos.inCheck() ? (sharp ? Math.min(depth - 2, REDUCE[Math.min(depth, 31) * 64 + Math.min(count, 63)] - (pv ? 1 : 0)) : count > 12 ? 2 : 1) : 0;
        if (red < 0) red = 0;
        v = -negamax(pos, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && red) v = -negamax(pos, depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && v < beta) v = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.unmake(m);
      if (stopped) { pathLen--; return 0; }
      if (v > best) {
        best = v; bestM = m;
        if (v > alpha) {
          alpha = v;
          if (v >= beta) {
            if (quiet) {
              if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
              var hi = (pos.b[m & 127] + 6) * 128 + ((m >> 7) & 127);
              hist[hi] += depth * depth;
              if (sharp) for (var q = 0; q < i; q++) if (!pos.b[(ms[q] >> 7) & 127] && !(ms[q] >> 14)) hist[(pos.b[ms[q] & 127] + 6) * 128 + ((ms[q] >> 7) & 127)] -= depth * depth;
              if (hist[hi] > 6e5) for (var h = 0; h < hist.length; h++) hist[h] >>= 1;
            }
            break;
          }
        }
      }
    }
    pathLen--;
    if (!count) return check ? -MATE + ply : 0;
    v = best > MATE_ZONE ? best + ply : best < -MATE_ZONE ? best - ply : best;
    ttKey1[idx] = pos.h1; ttKey2[idx] = pos.h2; ttMove[idx] = bestM; ttScore[idx] = v;
    ttInfo[idx] = Math.min(depth, 100) * 4 + (best >= beta ? 1 : best <= a0 ? 2 : 0);
    return best;
  }

  function pawnsOnly(pos, side) {
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var p = pos.b[s] * side;
      if (p > 1 && p < 6) return false;
    }
    return true;
  }

  // Build a position plus the hashes seen on the way, so repetitions are known.
  function setup(startFen, moves) {
    var pos = new C.Position(startFen);
    path1 = []; path2 = []; pathLen = 0;
    for (var i = 0; moves && i < moves.length; i++) {
      var m = pos.findUci(moves[i]);
      if (!m) throw new Error('illegal move in list: ' + moves[i]);
      path1.push(pos.h1); path2.push(pos.h2); pathLen++;
      pos.make(m);
    }
    pos.st.length = 0;
    gameLen = pathLen;
    few = pos.b.filter(function (p) { return p; }).length < 9;
    return pos;
  }
  function begin(opts) {
    nodes = 0; stopped = false; sharp = !!opts.sharp;
    if (sharp && few) kpkBuild();
    deadline = now() + (opts.timeMs || 1e9);
    stopAt = opts.maxNodes || Infinity;
    hist.fill(0); killers.fill(0);
  }

  /* Best move. Returns {move, uci, score, depth, nodes, pv}. Score is centipawns for the
   * side to move; near +/-100000 means a forced mate. */
  function search(startFen, moves, opts) {
    opts = opts || {};
    var pos = setup(startFen, moves), root = pos.legal(), out = null, v, t0;
    memory(opts.sharp && opts.timeMs > 1500 ? 19 : 17);
    clearTables();
    begin(opts);
    t0 = now(); // not before: the table for king and pawn endings may just have been built
    if (!root.length) return null;
    var max = opts.depth || 30;
    out = { move: root[0], uci: C.uci(root[0]), score: 0, depth: 0, nodes: 0, pv: [] };
    for (var d = 1; d <= max; d++) {
      // A sharp search expects about the same score as last time and looks through that narrow window first.
      var best = -INF, bm = 0, open = !sharp || d < 5 || Math.abs(out.score) > 2000, low = open ? -INF : out.score - 30, high = open ? INF : out.score + 30, alpha = low;
      path1[pathLen] = pos.h1; path2[pathLen++] = pos.h2;
      for (var i = 0; i < root.length; i++) {
        pos.make(root[i]);
        if (i === 0) v = -negamax(pos, d - 1, -high, -alpha, 1, true);
        else {
          v = -negamax(pos, d - 1, -alpha - 1, -alpha, 1, true);
          if (!stopped && v > alpha) v = -negamax(pos, d - 1, -high, -alpha, 1, true);
        }
        pos.unmake(root[i]);
        if (stopped) break;
        if (v > best) { best = v; bm = root[i]; root.splice(i, 1); root.unshift(bm); if (v > alpha) alpha = v; }
        if (v >= high || (i === root.length - 1 && best <= low && low > -INF)) {
          // Outside the window: look at every move again with it wide open.
          if (v >= high) { out.move = bm; out.uci = C.uci(bm); out.score = best; high = INF; } else low = -INF;
          best = -INF; bm = 0; alpha = low; i = -1;
        }
      }
      pathLen--;
      // A part-finished pass still helps when it already found something better.
      if (bm && (!stopped || best > out.score)) { out.move = bm; out.uci = C.uci(bm); out.score = best; if (!stopped) out.depth = d; }
      if (stopped || root.length === 1 && d >= 2 && !opts.full) break;
      if (Math.abs(best) > MATE_ZONE && MATE - Math.abs(best) <= d) break;
      // The next round takes longer than all before it: do not start what cannot be finished.
      if (sharp && opts.timeMs && now() - t0 > opts.timeMs * 0.6) break;
    }
    out.nodes = nodes;
    out.pv = line(pos, out.move);
    return out;
  }
  function line(pos, m) {
    var out = [], done = [];
    while (m && out.length < 6) {
      out.push(C.uci(m)); pos.make(m); done.push(m);
      var i = pos.h1 & TT_MASK, next = ttKey1[i] === pos.h1 && ttKey2[i] === pos.h2 ? ttMove[i] : 0;
      m = next && pos.legal().indexOf(next) >= 0 ? next : 0;
    }
    while (done.length) pos.unmake(done.pop());
    return out;
  }

  // An exact score for every legal move at one depth. Easy levels choose from this list.
  function scoreAll(startFen, moves, depth, opts) {
    var pos = setup(startFen, moves), root = pos.legal(), out = [];
    clearTables();
    begin(opts || {});
    path1[pathLen] = pos.h1; path2[pathLen++] = pos.h2;
    for (var i = 0; i < root.length; i++) {
      pos.make(root[i]);
      var v = depth <= 0 ? -evaluate(pos) : -negamax(pos, depth - 1, -INF, INF, 1, true);
      if (depth <= 0 && pos.isMate()) v = MATE - 1;
      pos.unmake(root[i]);
      if (stopped) break;
      out.push({ move: root[i], uci: C.uci(root[i]), score: v });
    }
    pathLen--;
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }

  /* The nine animal friends. `luck` is how often a move is picked blindly, `noise` how
   * much the friend misjudges positions, in centipawns. */
  var LEVELS = [
    { id: 1, name: 'Chick', depth: 0, luck: 0.55, noise: 180 },
    { id: 2, name: 'Bunny', depth: 1, luck: 0.30, noise: 130 },
    { id: 3, name: 'Kitten', depth: 1, luck: 0.14, noise: 85 },
    { id: 4, name: 'Puppy', depth: 2, luck: 0.06, noise: 60 },
    { id: 5, name: 'Fox', depth: 2, luck: 0, noise: 35 },
    { id: 6, name: 'Owl', depth: 3, luck: 0, noise: 18 },
    { id: 7, name: 'Lion', depth: 5, timeMs: 1200, luck: 0, noise: 0 },
    { id: 8, name: 'Dragon', depth: 30, timeMs: 2600, luck: 0, noise: 0 },
    { id: 9, name: 'Elephant', depth: 40, timeMs: 8000, luck: 0, noise: 0, sharp: true }
  ];

  function gauss(rng) {
    return (rng() + rng() + rng() + rng() + rng() + rng() - 3) * 1.41;
  }

  function chooseMove(startFen, moves, level, opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random, L = LEVELS[Math.max(1, Math.min(LEVELS.length, level)) - 1];
    var pos = setup(startFen, moves), legal = pos.legal();
    if (!legal.length) return null;
    if (legal.length === 1) return { move: legal[0], uci: C.uci(legal[0]), score: 0 };
    if (level >= 4 && startFen === C.START_FEN) {
      var b = bookMove(moves || [], rng);
      if (b && pos.findUci(b)) return { move: pos.findUci(b), uci: b, score: 0, book: true };
    }
    if (L.luck && rng() < L.luck) {
      var r = legal[Math.floor(rng() * legal.length)];
      return { move: r, uci: C.uci(r), score: 0, lucky: true };
    }
    if (!L.noise) return search(startFen, moves, { depth: L.depth, timeMs: opts.timeMs || L.timeMs, sharp: L.sharp });
    if (level >= 5 && pos.loneKing(-pos.turn)) return search(startFen, moves, { depth: 6, timeMs: Math.min(opts.timeMs || 700, 700) });
    var list = scoreAll(startFen, moves, L.depth, { timeMs: opts.timeMs || 2500 });
    // Out of time: a quick look at every move beats a deep look at some.
    if (list.length < legal.length) list = scoreAll(startFen, moves, 1, {});
    var best = null, bv = -Infinity;
    for (var i = 0; i < list.length; i++) {
      var v = list[i].score;
      // Friends from Puppy up never miss a mate they can see.
      if (!(level >= 4 && v > MATE_ZONE)) v += gauss(rng) * L.noise;
      if (v > bv) { bv = v; best = list[i]; }
    }
    return best;
  }

  /* Openings: names shown during play, and the book for stronger friends. */
  var OPENINGS = [
    ['King\'s Pawn', 'e2e4'], ['Queen\'s Pawn', 'd2d4'], ['English Opening', 'c2c4'], ['Knight Opening', 'g1f3'],
    ['Open Game', 'e2e4 e7e5'], ['King\'s Knight Opening', 'e2e4 e7e5 g1f3'],
    ['Italian Game', 'e2e4 e7e5 g1f3 b8c6 f1c4'],
    ['Italian Game: Quiet Game', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8'],
    ['Two Knights Defence', 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7 e1g1 e8g8'],
    ['Evans Gambit', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4'],
    ['Spanish Game', 'e2e4 e7e5 g1f3 b8c6 f1b5'],
    ['Spanish Game: Closed', 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8'],
    ['Berlin Defence', 'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4'],
    ['Scotch Game', 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4'],
    ['Four Knights Game', 'e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1b5 f8b4 e1g1 e8g8'],
    ['Petrov Defence', 'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5'],
    ['Philidor Defence', 'e2e4 e7e5 g1f3 d7d6 d2d4 e5d4 f3d4 g8f6 b1c3'],
    ['Vienna Game', 'e2e4 e7e5 b1c3 g8f6 f1c4'], ['Bishop\'s Opening', 'e2e4 e7e5 f1c4 g8f6 d2d3'],
    ['King\'s Gambit', 'e2e4 e7e5 f2f4'], ['Wayward Queen Attack', 'e2e4 e7e5 d1h5'],
    ['Sicilian Defence', 'e2e4 c7c5'],
    ['Sicilian: Najdorf', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6'],
    ['Sicilian: Dragon', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6'],
    ['Sicilian: Open', 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5'],
    ['French Defence', 'e2e4 e7e6'], ['French: Winawer', 'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4'],
    ['French: Classical', 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7'],
    ['Caro-Kann Defence', 'e2e4 c7c6'], ['Caro-Kann: Classical', 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6'],
    ['Scandinavian Defence', 'e2e4 d7d5'], ['Scandinavian: Main Line', 'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 g1f3'],
    ['Pirc Defence', 'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6'], ['Modern Defence', 'e2e4 g7g6'], ['Alekhine Defence', 'e2e4 g8f6'],
    ['Closed Game', 'd2d4 d7d5'], ['Queen\'s Gambit', 'd2d4 d7d5 c2c4'],
    ['Queen\'s Gambit Declined', 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8'],
    ['Queen\'s Gambit Accepted', 'd2d4 d7d5 c2c4 d5c4 g1f3 g8f6 e2e3 e7e6 f1c4'],
    ['Slav Defence', 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4'],
    ['London System', 'd2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 f8d6'],
    ['Colle System', 'd2d4 d7d5 g1f3 g8f6 e2e3 e7e6 f1d3'],
    ['Indian Defence', 'd2d4 g8f6'], ['King\'s Indian Defence', 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8'],
    ['Nimzo-Indian Defence', 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4'], ['Queen\'s Indian Defence', 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6'],
    ['Gruenfeld Defence', 'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5'], ['Dutch Defence', 'd2d4 f7f5'],
    ['English: Symmetrical', 'c2c4 c7c5'], ['Bird Opening', 'f2f4'], ['Reti Opening', 'g1f3 d7d5 c2c4']
  ].map(function (o) { return { name: o[0], moves: o[1].split(' ') }; });
  // Shown by name, but not something a good friend should choose to play.
  var NOT_BOOK = { 'Wayward Queen Attack': 1, 'King\'s Gambit': 1, 'Evans Gambit': 1, 'Bird Opening': 1, 'Dutch Defence': 1, 'Alekhine Defence': 1, 'Modern Defence': 1 };

  function startsWith(long, short) {
    if (short.length > long.length) return false;
    for (var i = 0; i < short.length; i++) if (long[i] !== short[i]) return false;
    return true;
  }
  function bookMove(moves, rng) {
    var c = [];
    for (var i = 0; i < OPENINGS.length; i++) {
      var o = OPENINGS[i];
      if (!NOT_BOOK[o.name] && o.moves.length > moves.length && startsWith(o.moves, moves)) c.push(o.moves[moves.length]);
    }
    return c.length ? c[Math.floor((rng || Math.random)() * c.length)] : null;
  }
  function openingName(moves) {
    var best = null;
    for (var i = 0; i < OPENINGS.length; i++) {
      if (startsWith(moves, OPENINGS[i].moves) && (!best || OPENINGS[i].moves.length > best.moves.length)) best = OPENINGS[i];
    }
    return best ? best.name : '';
  }
  // Is every move so far still part of a known opening?
  function inOpening(moves) {
    return OPENINGS.some(function (o) { return startsWith(o.moves, moves); });
  }

  // Winning chance from 0 to 100 for a centipawn score.
  function chance(cp) {
    if (cp > MATE_ZONE) return 100;
    if (cp < -MATE_ZONE) return 0;
    return 100 / (1 + Math.exp(-0.0037 * cp));
  }

  /* Is the last move in the list a big mistake? Used by the "Oops helper". */
  function checkOops(startFen, moves, opts) {
    opts = opts || {};
    var before = moves.slice(0, -1), t = opts.timeMs || 350;
    var best = search(startFen, before, { depth: 4, timeMs: t });
    if (!best || best.uci === moves[moves.length - 1]) return { oops: false };
    var reply = search(startFen, moves, { depth: 4, timeMs: t });
    if (!reply) return { oops: false };
    // Missing a checkmate is not the same as losing something, so compare with how things stood.
    var top = best.score > MATE_ZONE ? evaluate(setup(startFen, before)) : best.score;
    var got = -reply.score, lost = top - got;
    // Nothing gets worse, but something good was there for the taking.
    var missed = evaluate(setup(startFen, before)) - got < 150;
    var mated = reply.score > MATE_ZONE && best.score > -MATE_ZONE;
    // Only speak up when it changes the game.
    var oops = mated || (lost >= 250 && best.score > -700 && (got < 750 || (lost >= 400 && !missed)));
    return { oops: oops, mate: mated, now: reply.score >= MATE - 1, missed: missed && !mated, lost: lost, reply: reply.uci, better: best.uci };
  }

  // Same job in one shape for the Worker and for the page fallback.
  // ---- Hints in the endgame practice ----

  /* Rook and king holding off rook and pawn: the engine alone goes wrong here now and then, because a draw looks almost
   * like a loss for a long time. These are the textbook moves; the search only picks among them. Rows count from the
   * attacker's side. Returns null when it is another ending. */
  function wallMoves(pos) {
    var me = pos.turn, b = pos.b, r = -1, k = -1, p = -1, K = -1, R = -1, n = 0, s;
    for (s = 0; s < 128; s++) if (!(s & 0x88) && b[s]) { n++; var v = b[s] * me; if (v === 4) r = s; else if (v === 6) k = s; else if (v === -1) p = s; else if (v === -6) K = s; else if (v === -4) R = s; }
    if (n !== 5 || r < 0 || p < 0 || R < 0) return null;
    function row(s) { return me === -1 ? (s >> 4) + 1 : 8 - (s >> 4); }
    function off(s) { return Math.abs((s & 7) - (p & 7)); }
    function after(m, f) { pos.make(m); var x = f(); pos.unmake(m); return x; }
    var all = pos.legal(), safe = all.filter(function (m) { return after(m, function () { return !pos.legal().some(function (q) { return pos.isCapture(q); }); }); }), low = row(p) <= 5, c = [];
    if (safe.length) all = safe;
    var takes = all.filter(function (m) { return pos.isCapture(m); });
    if (takes.length) return takes;
    function rook(m) { return C.mFrom(m) === r; }
    function check(m) { return after(m, function () { return pos.inCheck(); }); }
    if (row(K) <= 5) {
      if (low) c = all.filter(function (m) { return rook(m) && row(C.mTo(m)) === 6; });       // the wall
      if (!c.length && off(k) > 1) c = all.filter(function (m) { return C.mFrom(m) === k && off(C.mTo(m)) < off(k); }); // the king goes in front
      if (!c.length && !low && row(r) > 3) c = all.filter(function (m) { return rook(m) && row(C.mTo(m)) <= 3; }); // far away, to give checks
      if (!c.length && low) c = all.filter(function (m) { return rook(m) && !check(m); });
    } else if (low) c = all.filter(function (m) { return rook(m) && off(C.mTo(m)) === 0; }); // behind the pawn
    return c.length ? c : all;
  }
  /* The best move to show a child. The search counts a position that comes back as a draw. While winning, that keeps the hints from
   * going round in circles; but if it sees no other way to win, or when a draw is the aim, look again without the game so far. */
  function guide(startFen, moves, timeMs) {
    var pos = setup(startFen, moves), fen = pos.fen(), known = pawnEnding(fen), ms = wallMoves(pos), bv = -INF;
    var best = moves.length ? search(startFen, moves, { timeMs: timeMs / 2, sharp: true }) : null, fits = function (m) { pos.make(m); var x = pawnEnding(pos.fen()); pos.unmake(m); return x < 0 || x === known; };
    if (best && best.score >= 240 && (known !== 1 || fits(best.move))) return best;
    best = search(fen, [], { timeMs: timeMs / 2, sharp: true });
    if (!best) return null;
    if (known >= 0) {
      ms = pos.legal().filter(fits);
    }
    if (!ms || !ms.length || ms.some(function (m) { return m === best.move; })) return best;
    ms.forEach(function (m) {
      pos.make(m);
      var r = pos.hasLegal() ? search(pos.fen(), [], { timeMs: timeMs / 2 / ms.length, sharp: true }) : null, v = r ? -r.score : pos.inCheck() ? MATE : 0;
      pos.unmake(m);
      if (v > bv) { bv = v; best = { move: m, uci: C.uci(m), score: v }; }
    });
    return best;
  }
  // Did the last move of a king and pawn ending spoil it? `before`: the position it was played in. 2: nothing better was left.
  function slip(before, move, want) {
    var pos = new C.Position(before), m = pos.findUci(move);
    pos.make(m); var now = pawnEnding(pos.fen()); pos.unmake(m);
    if (now < 0 || now === want) return 0;
    return pos.legal().some(function (x) { pos.make(x); var r = pawnEnding(pos.fen()), dead = !pos.hasLegal(); pos.unmake(x); return r === want || (r < 0 && !dead) || (dead && want === 0); }) ? 1 : 2;
  }

  function handle(msg) {
    switch (msg.cmd) {
      case 'move': return chooseMove(msg.fen, msg.moves, msg.level, { timeMs: msg.timeMs });
      case 'best': return search(msg.fen, msg.moves, { depth: msg.depth, timeMs: msg.timeMs, sharp: msg.sharp });
      case 'slip': return slip(msg.fen, msg.move, msg.want);
      case 'guide': return guide(msg.fen, msg.moves || [], msg.timeMs);
      case 'oops': return checkOops(msg.fen, msg.moves, { timeMs: msg.timeMs });
      default: throw new Error('unknown command ' + msg.cmd);
    }
  }

  return {
    MATE: MATE, MATE_ZONE: MATE_ZONE, LEVELS: LEVELS, OPENINGS: OPENINGS,
    search: search, scoreAll: scoreAll, chooseMove: chooseMove, evaluate: evaluate, checkOops: checkOops, pawnEnding: pawnEnding, guide: guide, slip: slip,
    openingName: openingName, inOpening: inOpening, bookMove: bookMove, chance: chance, handle: handle
  };
});

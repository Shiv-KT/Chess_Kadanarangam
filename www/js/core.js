/* Kadanarangam - chess rules.
 * No dependencies. Runs in a page, in a Worker and in Node.
 * Board is 0x88: square = rank * 16 + file, rank 0 is White's first rank.
 * Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. Black is negative.
 */
(function (root, factory) {
  var core = factory();
  core.factorySource = factory.toString();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.ChessCore = core;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  var LETTERS = ' PNBRQK';
  var F_EP = 1 << 17, F_CASTLE = 1 << 18, F_DOUBLE = 1 << 19;
  var KNIGHT_D = [33, 31, 18, 14, -33, -31, -18, -14];
  var KING_D = [16, -16, 1, -1, 17, 15, -17, -15];
  var ROOK_D = [16, -16, 1, -1];
  var BISHOP_D = [17, 15, -17, -15];
  var VALUES = [0, 100, 320, 330, 500, 900, 20000];

  // Castling rights kept after a move touches a square.
  var CASTLE_MASK = new Uint8Array(128);
  (function () {
    for (var i = 0; i < 128; i++) CASTLE_MASK[i] = 15;
    CASTLE_MASK[0x00] = 15 & ~2; CASTLE_MASK[0x07] = 15 & ~1; CASTLE_MASK[0x04] = 15 & ~3;
    CASTLE_MASK[0x70] = 15 & ~8; CASTLE_MASK[0x77] = 15 & ~4; CASTLE_MASK[0x74] = 15 & ~12;
  })();

  // Two 32-bit Zobrist keys from a fixed seed, so hashes are repeatable.
  var Z1 = new Int32Array(13 * 128), Z2 = new Int32Array(13 * 128);
  var ZC1 = new Int32Array(16), ZC2 = new Int32Array(16);
  var ZE1 = new Int32Array(8), ZE2 = new Int32Array(8), ZT1, ZT2;
  (function () {
    var s = 0x1f123bb5;
    // Not xorshift: it is linear, which would make the second key a copy of the first.
    function rnd() { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; }
    var i;
    for (i = 0; i < Z1.length; i++) { Z1[i] = rnd(); Z2[i] = rnd(); }
    for (i = 0; i < 16; i++) { ZC1[i] = rnd(); ZC2[i] = rnd(); }
    for (i = 0; i < 8; i++) { ZE1[i] = rnd(); ZE2[i] = rnd(); }
    ZT1 = rnd(); ZT2 = rnd();
  })();

  function sqName(s) { return 'abcdefgh'.charAt(s & 7) + ((s >> 4) + 1); }
  function sqFrom(name) {
    if (typeof name !== 'string' || !/^[a-h][1-8]$/.test(name)) return -1;
    return (name.charCodeAt(1) - 49) * 16 + (name.charCodeAt(0) - 97);
  }
  function mFrom(m) { return m & 127; }
  function mTo(m) { return (m >> 7) & 127; }
  function mPromo(m) { return (m >> 14) & 7; }
  function uci(m) {
    var p = mPromo(m);
    return sqName(m & 127) + sqName((m >> 7) & 127) + (p ? ' pnbrqk'.charAt(p) : '');
  }
  function pieceChar(p) { return p > 0 ? LETTERS.charAt(p) : LETTERS.charAt(-p).toLowerCase(); }

  function Position(fen) {
    this.b = new Int8Array(128);
    this.turn = 1;
    this.castle = 0;
    this.ep = -1;
    this.half = 0;
    this.full = 1;
    this.wk = -1;
    this.bk = -1;
    this.h1 = 0;
    this.h2 = 0;
    this.st = [];
    this.load(fen || START_FEN);
  }

  /* Returns null when the FEN is usable, otherwise a message.
   * opts.lesson allows teaching positions that have no kings. */
  function validateFen(fen, opts) {
    if (typeof fen !== 'string') return 'not text';
    var parts = fen.trim().split(/\s+/);
    if (parts.length < 4 || parts.length > 6) return 'needs 4 to 6 fields';
    var rows = parts[0].split('/');
    if (rows.length !== 8) return 'needs 8 rows';
    var wk = 0, bk = 0;
    for (var i = 0; i < 8; i++) {
      var n = 0, prevDigit = false;
      for (var j = 0; j < rows[i].length; j++) {
        var c = rows[i].charAt(j);
        if (/[1-8]/.test(c)) { if (prevDigit) return 'two digits together'; n += +c; prevDigit = true; }
        else if (/[pnbrqkPNBRQK]/.test(c)) {
          n++; prevDigit = false;
          if (c === 'K') wk++;
          if (c === 'k') bk++;
          if ((c === 'p' || c === 'P') && (i === 0 || i === 7)) return 'pawn on the last row';
        } else return 'bad piece letter';
      }
      if (n !== 8) return 'row does not have 8 squares';
    }
    if (!(opts && opts.lesson) && (wk !== 1 || bk !== 1)) return 'each side needs one king';
    if (wk > 1 || bk > 1) return 'too many kings';
    if (parts[1] !== 'w' && parts[1] !== 'b') return 'bad side to move';
    if (!/^(-|K?Q?k?q?)$/.test(parts[2])) return 'bad castling field';
    if (!/^(-|[a-h][36])$/.test(parts[3])) return 'bad en passant field';
    if (parts.length > 4 && !/^\d{1,4}$/.test(parts[4])) return 'bad half-move clock';
    if (parts.length > 5 && !/^\d{1,4}$/.test(parts[5])) return 'bad move number';
    if (!(opts && opts.lesson)) {
      var pos = new Position(fen);
      if (pos.attacked(pos.turn === 1 ? pos.bk : pos.wk, pos.turn)) return 'side not to move is in check';
    }
    return null;
  }

  Position.prototype.load = function (fen) {
    var f = fen.trim().split(/\s+/), i, file = 0, rank = 7;
    this.b.fill(0);
    this.wk = -1; this.bk = -1;
    this.st.length = 0;
    for (i = 0; i < f[0].length; i++) {
      var c = f[0].charAt(i);
      if (c === '/') { rank--; file = 0; continue; }
      if (c >= '1' && c <= '8') { file += +c; continue; }
      var t = LETTERS.indexOf(c.toUpperCase());
      var s = rank * 16 + file;
      this.b[s] = c === c.toUpperCase() ? t : -t;
      if (this.b[s] === K) this.wk = s;
      if (this.b[s] === -K) this.bk = s;
      file++;
    }
    this.turn = f[1] === 'b' ? -1 : 1;
    this.castle = 0;
    var cs = f[2] || '-';
    // A right only counts when king and rook really are at home.
    if (cs.indexOf('K') >= 0 && this.b[0x04] === K && this.b[0x07] === R) this.castle |= 1;
    if (cs.indexOf('Q') >= 0 && this.b[0x04] === K && this.b[0x00] === R) this.castle |= 2;
    if (cs.indexOf('k') >= 0 && this.b[0x74] === -K && this.b[0x77] === -R) this.castle |= 4;
    if (cs.indexOf('q') >= 0 && this.b[0x74] === -K && this.b[0x70] === -R) this.castle |= 8;
    this.ep = f[3] && f[3] !== '-' ? sqFrom(f[3]) : -1;
    if (this.ep >= 0) {
      // Must sit behind an enemy pawn that could just have moved two squares.
      var pawnSq = this.ep - 16 * this.turn;
      var wantRank = this.turn === 1 ? 5 : 2;
      if ((this.ep >> 4) !== wantRank || this.b[this.ep] !== 0 || this.b[pawnSq] !== -this.turn * P ||
          this.b[this.ep + 16 * this.turn] !== 0) this.ep = -1;
    }
    this.half = f[4] ? parseInt(f[4], 10) || 0 : 0;
    this.full = f[5] ? parseInt(f[5], 10) || 1 : 1;
    this.rehash();
    return this;
  };

  Position.prototype.rehash = function () {
    var a = 0, c = 0;
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var p = this.b[s];
      if (p) { a ^= Z1[(p + 6) * 128 + s]; c ^= Z2[(p + 6) * 128 + s]; }
    }
    a ^= ZC1[this.castle]; c ^= ZC2[this.castle];
    if (this.epUseful()) { a ^= ZE1[this.ep & 7]; c ^= ZE2[this.ep & 7]; }
    if (this.turn === -1) { a ^= ZT1; c ^= ZT2; }
    this.h1 = a; this.h2 = c;
  };

  // En passant square matters to the hash only when a pawn stands ready to take.
  Position.prototype.epUseful = function () {
    if (this.ep < 0) return false;
    var r = this.ep - 16 * this.turn, me = this.turn * P;
    return (!((r - 1) & 0x88) && this.b[r - 1] === me) || (!((r + 1) & 0x88) && this.b[r + 1] === me);
  };

  Position.prototype.fen = function () {
    var out = '';
    for (var r = 7; r >= 0; r--) {
      var e = 0;
      for (var f = 0; f < 8; f++) {
        var p = this.b[r * 16 + f];
        if (!p) { e++; continue; }
        if (e) { out += e; e = 0; }
        out += pieceChar(p);
      }
      if (e) out += e;
      if (r) out += '/';
    }
    var c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') +
            (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
    return out + ' ' + (this.turn === 1 ? 'w' : 'b') + ' ' + (c || '-') + ' ' +
           (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
  };

  Position.prototype.attacked = function (s, by) {
    if (s < 0) return false;
    var b = this.b, i, t, d, p;
    // Pawns of colour `by` attack upward for White, downward for Black.
    t = s - 16 * by - 1; if (!(t & 0x88) && b[t] === by * P) return true;
    t = s - 16 * by + 1; if (!(t & 0x88) && b[t] === by * P) return true;
    for (i = 0; i < 8; i++) {
      t = s + KNIGHT_D[i];
      if (!(t & 0x88) && b[t] === by * N) return true;
    }
    for (i = 0; i < 8; i++) {
      d = KING_D[i];
      t = s + d;
      if (t & 0x88) continue;
      if (b[t] === by * K) return true;
      while (!(t & 0x88)) {
        p = b[t];
        if (p) {
          p *= by;
          if (p === Q || (i < 4 ? p === R : p === B)) return true;
          break;
        }
        t += d;
      }
    }
    return false;
  };

  Position.prototype.inCheck = function (side) {
    var c = side || this.turn;
    return this.attacked(c === 1 ? this.wk : this.bk, -c);
  };

  // Moves that obey piece movement; king safety is checked by legal().
  Position.prototype.pseudo = function (capsOnly) {
    var b = this.b, us = this.turn, out = [], s, t, i, d, a, p, dirs, n;
    for (s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      p = b[s] * us;
      if (p <= 0) continue;
      if (p === P) {
        var last = us === 1 ? 7 : 0, home = us === 1 ? 1 : 6;
        t = s + 16 * us;
        if (!(t & 0x88) && !b[t]) {
          if ((t >> 4) === last) pushPromos(out, s, t);
          else if (!capsOnly) {
            out.push(s | t << 7);
            if ((s >> 4) === home && !b[t + 16 * us]) out.push(s | (t + 16 * us) << 7 | F_DOUBLE);
          }
        }
        for (i = -1; i <= 1; i += 2) {
          t = s + 16 * us + i;
          if (t & 0x88) continue;
          if (b[t] * us < 0) {
            if ((t >> 4) === last) pushPromos(out, s, t);
            else out.push(s | t << 7);
          } else if (t === this.ep) out.push(s | t << 7 | F_EP);
        }
        continue;
      }
      if (p === N || p === K) {
        dirs = p === N ? KNIGHT_D : KING_D;
        for (i = 0; i < 8; i++) {
          t = s + dirs[i];
          if (t & 0x88) continue;
          a = b[t] * us;
          if (a < 0 || (a === 0 && !capsOnly)) out.push(s | t << 7);
        }
        if (p === K && !capsOnly) {
          var kf = us === 1 ? 1 : 4, qf = us === 1 ? 2 : 8;
          if ((this.castle & (kf | qf)) && !this.attacked(s, -us)) {
            if ((this.castle & kf) && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, -us)) out.push(s | (s + 2) << 7 | F_CASTLE);
            if ((this.castle & qf) && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, -us)) out.push(s | (s - 2) << 7 | F_CASTLE);
          }
        }
        continue;
      }
      dirs = p === B ? BISHOP_D : p === R ? ROOK_D : KING_D;
      n = dirs.length;
      for (i = 0; i < n; i++) {
        d = dirs[i];
        t = s + d;
        while (!(t & 0x88)) {
          a = b[t] * us;
          if (a > 0) break;
          if (a < 0) { out.push(s | t << 7); break; }
          if (!capsOnly) out.push(s | t << 7);
          t += d;
        }
      }
    }
    return out;
  };

  function pushPromos(out, s, t) {
    var m = s | t << 7;
    out.push(m | Q << 14, m | N << 14, m | R << 14, m | B << 14);
  }

  Position.prototype.make = function (m) {
    var b = this.b, us = this.turn, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7;
    var p = b[from], cap = b[to], h1 = this.h1, h2 = this.h2, x;
    this.st.push(cap, this.castle, this.ep, this.half, h1, h2);
    if (this.epUseful()) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
    h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
    if (cap) { x = (cap + 6) * 128 + to; h1 ^= Z1[x]; h2 ^= Z2[x]; }
    x = (p + 6) * 128;
    h1 ^= Z1[x + from]; h2 ^= Z2[x + from];
    b[from] = 0;
    if (promo) p = promo * us;
    b[to] = p;
    x = (p + 6) * 128 + to;
    h1 ^= Z1[x]; h2 ^= Z2[x];
    if (m & F_EP) {
      var cs = to - 16 * us;
      x = (-us * P + 6) * 128 + cs;
      h1 ^= Z1[x]; h2 ^= Z2[x];
      b[cs] = 0;
    }
    if (p === K) this.wk = to;
    else if (p === -K) this.bk = to;
    if (m & F_CASTLE) {
      var rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1, rk = us * R;
      b[rf] = 0; b[rt] = rk;
      x = (rk + 6) * 128;
      h1 ^= Z1[x + rf] ^ Z1[x + rt]; h2 ^= Z2[x + rf] ^ Z2[x + rt];
    }
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = m & F_DOUBLE ? from + 16 * us : -1;
    this.half = cap || p === us * P || promo ? 0 : this.half + 1;
    if (us === -1) this.full++;
    this.turn = -us;
    h1 ^= ZC1[this.castle] ^ ZT1; h2 ^= ZC2[this.castle] ^ ZT2;
    if (this.epUseful()) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
    this.h1 = h1; this.h2 = h2;
  };

  Position.prototype.unmake = function (m) {
    var b = this.b, st = this.st, us = -this.turn, from = m & 127, to = (m >> 7) & 127;
    this.h2 = st.pop(); this.h1 = st.pop(); this.half = st.pop();
    this.ep = st.pop(); this.castle = st.pop();
    var cap = st.pop(), p = b[to];
    if ((m >> 14) & 7) p = us * P;
    b[from] = p; b[to] = cap;
    if (m & F_EP) b[to - 16 * us] = -us * P;
    if (p === K) this.wk = from;
    else if (p === -K) this.bk = from;
    if (m & F_CASTLE) {
      if (to > from) { b[to + 1] = us * R; b[to - 1] = 0; }
      else { b[to - 2] = us * R; b[to + 1] = 0; }
    }
    this.turn = us;
    if (us === -1) this.full--;
  };

  // "Pass": used by the search and by the danger helper.
  Position.prototype.makeNull = function () {
    this.st.push(0, this.castle, this.ep, this.half, this.h1, this.h2);
    if (this.epUseful()) { this.h1 ^= ZE1[this.ep & 7]; this.h2 ^= ZE2[this.ep & 7]; }
    this.ep = -1; this.half++;
    this.h1 ^= ZT1; this.h2 ^= ZT2;
    this.turn = -this.turn;
  };
  Position.prototype.unmakeNull = function () {
    var st = this.st;
    this.h2 = st.pop(); this.h1 = st.pop(); this.half = st.pop();
    this.ep = st.pop(); this.castle = st.pop(); st.pop();
    this.turn = -this.turn;
  };

  Position.prototype.legal = function () {
    var ms = this.pseudo(false), out = [], us = this.turn;
    for (var i = 0; i < ms.length; i++) {
      this.make(ms[i]);
      if (!this.attacked(us === 1 ? this.wk : this.bk, -us)) out.push(ms[i]);
      this.unmake(ms[i]);
    }
    return out;
  };

  Position.prototype.hasLegal = function () {
    var ms = this.pseudo(false), us = this.turn, ok;
    for (var i = 0; i < ms.length; i++) {
      this.make(ms[i]);
      ok = !this.attacked(us === 1 ? this.wk : this.bk, -us);
      this.unmake(ms[i]);
      if (ok) return true;
    }
    return false;
  };

  Position.prototype.findUci = function (u) {
    var ms = this.legal();
    for (var i = 0; i < ms.length; i++) if (uci(ms[i]) === u) return ms[i];
    return 0;
  };

  Position.prototype.isCapture = function (m) { return this.b[(m >> 7) & 127] !== 0 || (m & F_EP) !== 0; };
  Position.prototype.isMate = function () { return this.inCheck() && !this.hasLegal(); };

  // Neither side can ever give checkmate.
  Position.prototype.deadMaterial = function () {
    var minors = 0, knights = 0, light = 0, dark = 0;
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var p = Math.abs(this.b[s]);
      if (!p || p === K) continue;
      if (p === N) { knights++; minors++; }
      else if (p === B) { minors++; if (((s >> 4) + (s & 7)) & 1) light++; else dark++; }
      else return false;
    }
    if (minors <= 1) return true;
    return knights === 0 && (light === 0 || dark === 0);
  };

  Position.prototype.loneKing = function (side) {
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var p = this.b[s] * side;
      if (p > 0 && p !== K) return false;
    }
    return true;
  };

  // Repetition key: en passant counts only if the capture is truly legal (FIDE 9.2.3).
  Position.prototype.repKey = function () {
    var ep = '-';
    if (this.epUseful()) {
      var ms = this.legal();
      for (var i = 0; i < ms.length; i++) if (ms[i] & F_EP) { ep = sqName(this.ep); break; }
    }
    var f = this.fen().split(' ');
    return f[0] + f[1] + f[2] + ep;
  };

  Position.prototype.san = function (m) {
    var from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, p = Math.abs(this.b[from]), s;
    if (m & F_CASTLE) s = to > from ? 'O-O' : 'O-O-O';
    else {
      var cap = this.isCapture(m);
      if (p === P) {
        s = (cap ? 'abcdefgh'.charAt(from & 7) + 'x' : '') + sqName(to) + (promo ? '=' + LETTERS.charAt(promo) : '');
      } else {
        var ms = this.legal(), twin = false, sameF = false, sameR = false;
        for (var i = 0; i < ms.length; i++) {
          var f = ms[i] & 127;
          if (f === from || ((ms[i] >> 7) & 127) !== to || Math.abs(this.b[f]) !== p) continue;
          twin = true;
          if ((f & 7) === (from & 7)) sameF = true;
          if ((f >> 4) === (from >> 4)) sameR = true;
        }
        var d = '';
        if (twin) d = !sameF ? sqName(from).charAt(0) : !sameR ? sqName(from).charAt(1) : sqName(from);
        s = LETTERS.charAt(p) + d + (cap ? 'x' : '') + sqName(to);
      }
    }
    this.make(m);
    if (this.inCheck()) s += this.hasLegal() ? '+' : '#';
    this.unmake(m);
    return s;
  };

  Position.prototype.fromSan = function (san) {
    var want = san.replace(/[+#!?]+$/, '').replace(/0/g, 'O');
    var ms = this.legal();
    for (var i = 0; i < ms.length; i++) if (this.san(ms[i]).replace(/[+#]$/, '') === want) return ms[i];
    return 0;
  };

  /* Material `by` wins by starting captures on square s, both sides taking with
   * the cheapest piece and stopping when it stops paying. */
  Position.prototype.exchange = function (s, by) {
    if (this.b[s] * by >= 0) return 0;
    var nulled = false, gain;
    if (this.turn !== by) { this.makeNull(); nulled = true; }
    gain = exch(this, s);
    if (nulled) this.unmakeNull();
    return gain;
  };
  function exch(pos, s) {
    var ms = pos.pseudo(true), us = pos.turn, best = 0, bv = 1e9;
    for (var i = 0; i < ms.length; i++) {
      if (((ms[i] >> 7) & 127) !== s) continue;
      var v = VALUES[Math.abs(pos.b[ms[i] & 127])];
      if (v >= bv) continue;
      pos.make(ms[i]);
      var ok = !pos.attacked(us === 1 ? pos.wk : pos.bk, -us);
      pos.unmake(ms[i]);
      if (ok) { bv = v; best = ms[i]; }
    }
    if (!best) return 0;
    var got = VALUES[Math.abs(pos.b[s])];
    if (mPromo(best)) got += VALUES[Q] - VALUES[P];
    pos.make(best);
    var r = got - exch(pos, s);
    pos.unmake(best);
    return r > 0 ? r : 0;
  }

  // Squares holding `side` pieces that would be lost if the other side captured now.
  Position.prototype.inDanger = function (side) {
    var out = [];
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var p = this.b[s] * side;
      if (p > 0 && p !== K && this.exchange(s, -side) > 0) out.push(s);
    }
    return out;
  };

  function perft(pos, d) {
    if (d === 0) return 1;
    var ms = pos.legal(), n = 0;
    if (d === 1) return ms.length;
    for (var i = 0; i < ms.length; i++) { pos.make(ms[i]); n += perft(pos, d - 1); pos.unmake(ms[i]); }
    return n;
  }

  function matesNow(pos, m) { pos.make(m); var r = pos.isMate(); pos.unmake(m); return r; }
  // Can the side to move force checkmate within n of its own moves?
  function mateIn(pos, n) {
    var ms = pos.legal(), i;
    for (i = 0; i < ms.length; i++) if (matesNow(pos, ms[i])) return true;
    if (n > 1) for (i = 0; i < ms.length; i++) if (keepsMate(pos, ms[i], n)) return true;
    return false;
  }
  // After move m, does every reply still lose to a mate within n - 1 more moves?
  function keepsMate(pos, m, n) {
    pos.make(m);
    var rs = pos.legal(), ok = rs.length ? n > 1 : pos.inCheck();
    for (var i = 0; ok && i < rs.length; i++) { pos.make(rs[i]); ok = mateIn(pos, n - 1); pos.unmake(rs[i]); }
    pos.unmake(m);
    return ok;
  }

  // ---- A whole game: moves, undo and redo, results, PGN ----

  function Game(startFen, moves) {
    this.startFen = startFen || START_FEN;
    this.pos = new Position(this.startFen);
    this.moves = [];
    this.sans = [];
    this.redoList = [];
    this.keys = [this.pos.repKey()];
    if (moves) for (var i = 0; i < moves.length; i++) if (!this.play(moves[i])) break;
  }

  Game.prototype.play = function (u) {
    var m = typeof u === 'number' ? u : this.pos.findUci(u);
    if (!m) return null;
    var san = this.pos.san(m), info = {
      move: m, uci: uci(m), san: san, from: mFrom(m), to: mTo(m), promo: mPromo(m),
      piece: this.pos.b[mFrom(m)],
      captured: m & F_EP ? -this.pos.turn * P : this.pos.b[mTo(m)],
      castle: !!(m & F_CASTLE), ep: !!(m & F_EP)
    };
    this.pos.make(m);
    this.moves.push(m);
    this.sans.push(san);
    this.keys.push(this.pos.repKey());
    this.redoList.length = 0;
    info.check = this.pos.inCheck();
    return info;
  };

  Game.prototype.undo = function () {
    if (!this.moves.length) return 0;
    var m = this.moves.pop();
    this.sans.pop(); this.keys.pop();
    this.pos.unmake(m);
    this.redoList.push(m);
    return m;
  };

  Game.prototype.redo = function () {
    if (!this.redoList.length) return null;
    var rest = this.redoList.slice(), m = rest.pop(), info = this.play(m);
    this.redoList = rest;
    return info;
  };

  Game.prototype.uciMoves = function () { return this.moves.map(uci); };

  Game.prototype.repetitions = function () {
    var k = this.keys[this.keys.length - 1], n = 0;
    for (var i = 0; i < this.keys.length; i++) if (this.keys[i] === k) n++;
    return n;
  };

  // null while the game goes on, otherwise {result, reason, winner}
  Game.prototype.outcome = function () {
    var p = this.pos;
    if (!p.hasLegal()) {
      if (p.inCheck()) return { result: p.turn === 1 ? '0-1' : '1-0', reason: 'checkmate', winner: -p.turn };
      return { result: '1/2-1/2', reason: 'stalemate', winner: 0 };
    }
    if (p.deadMaterial()) return { result: '1/2-1/2', reason: 'material', winner: 0 };
    if (this.repetitions() >= 3) return { result: '1/2-1/2', reason: 'repetition', winner: 0 };
    if (p.half >= 100) return { result: '1/2-1/2', reason: 'fifty', winner: 0 };
    return null;
  };

  // Pieces each side has taken, dearest first, counted from the moves played.
  Game.prototype.captured = function () {
    var out = { white: [], black: [] }, p = new Position(this.startFen);
    for (var i = 0; i < this.moves.length; i++) {
      var m = this.moves[i], c = m & F_EP ? P : Math.abs(p.b[mTo(m)]);
      if (c) (p.turn === 1 ? out.white : out.black).push(c);
      p.make(m);
    }
    function dear(a, b) { return b - a; }
    out.white.sort(dear); out.black.sort(dear);
    return out;
  };

  Game.prototype.pgn = function (tags) {
    var t = tags || {}, out = '', o = this.outcome(), res = t.Result || (o ? o.result : '*');
    var head = { Event: t.Event || 'Kadanarangam game', Site: t.Site || 'Home', Date: t.Date || '????.??.??',
      Round: t.Round || '-', White: t.White || 'White', Black: t.Black || 'Black', Result: res };
    for (var k in head) out += '[' + k + ' "' + String(head[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]\n';
    if (this.startFen !== START_FEN) out += '[SetUp "1"]\n[FEN "' + this.startFen + '"]\n';
    out += '\n';
    var p = new Position(this.startFen), line = '', words = [];
    for (var i = 0; i < this.moves.length; i++) {
      if (p.turn === 1) words.push(p.full + '.');
      else if (i === 0) words.push(p.full + '...');
      words.push(this.sans[i]);
      p.make(this.moves[i]);
    }
    words.push(res);
    for (i = 0; i < words.length; i++) {
      if (line.length + words[i].length + 1 > 79) { out += line + '\n'; line = ''; }
      line += (line ? ' ' : '') + words[i];
    }
    return out + line + '\n';
  };

  return {
    START_FEN: START_FEN, P: P, N: N, B: B, R: R, Q: Q, K: K, VALUES: VALUES,
    F_EP: F_EP, F_CASTLE: F_CASTLE, F_DOUBLE: F_DOUBLE,
    Position: Position, Game: Game, validateFen: validateFen, perft: perft, mateIn: mateIn, keepsMate: keepsMate,
    sqName: sqName, sqFrom: sqFrom, uci: uci, mFrom: mFrom, mTo: mTo, mPromo: mPromo, pieceChar: pieceChar
  };
});

/* The chess board: drawing, tapping, dragging, arrows and markers. */
(function (root) {
  'use strict';
  var C = root.ChessCore, NS = 'http://www.w3.org/2000/svg';

  /* o.canPick(sq), o.targets(sq) -> [{to, cap}], o.onMove(from, to), o.onTap(sq) */
  function Board(host, o) {
    var self = this;
    this.o = o || {};
    this.flip = !!this.o.flip;
    this.sel = -1; this.tg = []; this.pc = {}; this.locked = false; this.drag = null; this.marks = {}; this.lastPointer = 0; this.focus = 0;
    this.set = this.o.set || 'pals';
    this.el = document.createElement('div');
    this.el.className = 'board';
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', 'Chess board');
    this.sqs = {};
    this.grid = document.createElement('div'); this.grid.className = 'grid';
    this.layer = document.createElement('div'); this.layer.className = 'layer';
    this.svg = document.createElementNS(NS, 'svg'); this.svg.setAttribute('class', 'arrows'); this.svg.setAttribute('viewBox', '0 0 8 8'); this.svg.setAttribute('aria-hidden', 'true');
    this.el.appendChild(this.grid); this.el.appendChild(this.layer); this.el.appendChild(this.svg);
    host.appendChild(this.el);
    this.build();
    this.h = {
      down: function (e) { self.down(e); }, move: function (e) { self.moved(e); }, up: function (e) { self.up(e); }, cancel: function (e) { if (self.drag) self.stolen = Date.now(); self.dropBack(e); },
      click: function (e) {
        // Keyboards and screen readers send a click with no touch before it.
        if (Date.now() - self.lastPointer < 700) return;
        var b = e.target.closest ? e.target.closest('.sq') : null;
        if (b) self.tap(+b.getAttribute('data-s'));
      }
    };
    // A touch here is fully handled below. Without this the phone also sends a click, which would land on a dialog that has just opened.
    if (root.PointerEvent) this.el.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
    this.el.addEventListener('pointerdown', this.h.down);
    this.el.addEventListener('pointermove', this.h.move);
    this.el.addEventListener('pointerup', this.h.up);
    this.el.addEventListener('pointercancel', this.h.cancel);
    this.el.addEventListener('click', this.h.click);
    this.el.addEventListener('keydown', function (e) { self.key(e); });
    this.el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  var BP = Board.prototype;

  BP.xy = function (s) { var f = s & 7, r = s >> 4; return this.flip ? [7 - f, r] : [f, 7 - r]; };
  BP.build = function () {
    this.grid.innerHTML = ''; this.sqs = {};
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      var f = this.flip ? 7 - x : x, r = this.flip ? y : 7 - y, s = r * 16 + f, b = document.createElement('button');
      b.type = 'button';
      b.className = 'sq ' + ((f + r) & 1 ? 'lt' : 'dk');
      b.setAttribute('data-s', s);
      b.tabIndex = s === this.focus ? 0 : -1;
      if (x === 0) b.setAttribute('data-r', r + 1);
      if (y === 7) b.setAttribute('data-f', 'abcdefgh'.charAt(f));
      this.grid.appendChild(b);
      this.sqs[s] = b;
    }
    this.label();
  };
  // Arrow keys walk over the squares. Enter or Space then clicks the square, as on any button.
  BP.key = function (e) {
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], at = e.target.getAttribute && e.target.getAttribute('data-s');
    if (!d || at == null) return;
    var q = this.xy(+at), x = Math.max(0, Math.min(7, q[0] + d[0])), y = Math.max(0, Math.min(7, q[1] + d[1]));
    e.preventDefault();
    this.sqs[this.focus].tabIndex = -1;
    this.focus = this.flip ? y * 16 + 7 - x : (7 - y) * 16 + x;
    this.sqs[this.focus].tabIndex = 0;
    this.sqs[this.focus].focus();
  };
  BP.label = function () {
    for (var s in this.sqs) {
      var p = this.pc[s] ? this.pc[s].p : 0;
      this.sqs[s].setAttribute('aria-label', C.sqName(+s) + (p ? ', ' + (p > 0 ? 'white ' : 'black ') + root.Pieces.NAMES[Math.abs(p)] : ', empty'));
    }
  };
  BP.put = function (rec, s) {
    var q = this.xy(s);
    rec.el.style.transform = 'translate(' + q[0] * 100 + '%,' + q[1] * 100 + '%)';
  };
  BP.make = function (p, s, pop) {
    var el = document.createElement('div');
    el.className = 'pc ' + (p > 0 ? 'w' : 'b') + (pop ? ' pop' : '');
    el.innerHTML = root.Pieces.svg(p, this.set);
    var rec = { el: el, p: p };
    this.put(rec, s);
    this.layer.appendChild(el);
    return rec;
  };
  /* Show a position. Pieces that moved slide; `pos` is a 128-long 0x88 array. */
  BP.show = function (pos, still) {
    var s, gone = [], fresh = [], i, j, self = this;
    if (this.drag) this.dropBack();
    if (this.faint) this.ghost(0);
    this.el.classList.toggle('still', !!still);
    for (s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var have = this.pc[s] ? this.pc[s].p : 0;
      if (have === pos[s]) continue;
      if (have) gone.push(s);
      if (pos[s]) fresh.push(s);
    }
    var moved = {}, olds = {};
    gone.forEach(function (g) { olds[g] = self.pc[g]; delete self.pc[g]; });
    for (i = 0; i < fresh.length; i++) {
      var best = -1, bd = 99;
      for (j in olds) {
        if (olds[j].p !== pos[fresh[i]] || moved[j]) continue;
        var d = Math.abs((j >> 4) - (fresh[i] >> 4)) + Math.abs((j & 7) - (fresh[i] & 7));
        if (d < bd) { bd = d; best = j; }
      }
      if (best >= 0) { moved[best] = 1; this.pc[fresh[i]] = olds[best]; this.put(olds[best], fresh[i]); }
      else this.pc[fresh[i]] = this.make(pos[fresh[i]], fresh[i], !still);
    }
    for (j in olds) if (!moved[j]) this.drop(olds[j], still);
    this.label();
  };
  /* A see-through piece, to show where something stood. */
  BP.ghost = function (p, s) {
    if (this.faint) this.faint.parentNode.removeChild(this.faint);
    this.faint = p ? this.make(p, s).el : null;
    if (p) this.faint.classList.add('ghost');
  };
  BP.drop = function (rec, still) {
    var el = rec.el;
    if (still) { if (el.parentNode) el.parentNode.removeChild(el); return; }
    el.classList.add('gone');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
  };
  BP.setFlip = function (f) {
    if (this.flip === !!f) return;
    this.flip = !!f;
    this.el.classList.toggle('flipped', this.flip);
    this.deselect(true);
    this.el.classList.add('still');
    var had = this.grid.contains(document.activeElement);
    this.build();
    if (had) this.sqs[this.focus].focus();
    for (var s in this.pc) this.put(this.pc[s], +s);
    this.paint(); this.drawArrows(this.arr || []);
  };
  BP.setPieces = function (set) {
    this.set = set;
    for (var s in this.pc) this.pc[s].el.innerHTML = root.Pieces.svg(this.pc[s].p, set);
  };
  /* marks: {last:[..], check:[..], hint:[..], danger:[..], star:[..], glow:[..]} */
  BP.mark = function (m) { for (var k in m) this.marks[k] = m[k] || []; this.paint(); };
  BP.clearMarks = function () { this.marks = {}; this.paint(); this.drawArrows([]); };
  BP.paint = function () {
    var s, k, i, all = ['last', 'check', 'hint', 'danger', 'star', 'glow', 'sel', 'dot', 'cap'];
    for (s in this.sqs) for (k = 0; k < all.length; k++) this.sqs[s].classList.remove('m-' + all[k]);
    for (k in this.marks) for (i = 0; i < this.marks[k].length; i++) if (this.sqs[this.marks[k][i]]) this.sqs[this.marks[k][i]].classList.add('m-' + k);
    if (this.sel >= 0) this.sqs[this.sel].classList.add('m-sel');
    if (!this.o.hideDots || !this.o.hideDots()) for (i = 0; i < this.tg.length; i++) this.sqs[this.tg[i].to].classList.add(this.tg[i].cap ? 'm-cap' : 'm-dot');
  };
  BP.drawArrows = function (list) {
    this.arr = list; this.svg.innerHTML = '';
    for (var i = 0; i < list.length; i++) {
      var a = this.xy(list[i][0]), b = this.xy(list[i][1]), dx = b[0] - a[0], dy = b[1] - a[1], n = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / n, uy = dy / n, x1 = a[0] + 0.5 + ux * 0.25, y1 = a[1] + 0.5 + uy * 0.25, x2 = b[0] + 0.5 - ux * 0.12, y2 = b[1] + 0.5 - uy * 0.12;
      var bx = x2 - ux * 0.36, by = y2 - uy * 0.36, p = document.createElementNS(NS, 'path');
      p.setAttribute('d', 'M' + x1 + ' ' + y1 + 'L' + bx + ' ' + by); p.setAttribute('class', 'shaft'); this.svg.appendChild(p);
      p = document.createElementNS(NS, 'path');
      p.setAttribute('d', 'M' + x2 + ' ' + y2 + 'L' + (bx - uy * 0.24) + ' ' + (by + ux * 0.24) + 'L' + (bx + uy * 0.24) + ' ' + (by - ux * 0.24) + 'Z'); p.setAttribute('class', 'head'); this.svg.appendChild(p);
    }
  };
  BP.at = function (e) {
    var r = this.el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return -1;
    return this.flip ? y * 16 + 7 - x : (7 - y) * 16 + x;
  };
  BP.select = function (s) {
    this.sel = s; this.tg = this.o.targets ? this.o.targets(s) : [];
    this.paint();
  };
  // `force`: even when the rules say that the touched piece has to move.
  BP.deselect = function (force) { if (!force && this.sel >= 0 && this.o.hold && this.o.hold()) return; this.sel = -1; this.tg = []; this.paint(); };
  BP.isTarget = function (s) { return this.tg.some(function (t) { return t.to === s; }); };
  BP.lock = function (b) { this.locked = b; if (b) { this.dropBack(); this.deselect(true); } };
  BP.go = function (to) { var f = this.sel; this.deselect(true); this.o.onMove(f, to); };
  BP.tap = function (s) {
    if (this.o.onTap) this.o.onTap(s);
    if (this.locked) return;
    if (this.sel >= 0 && this.isTarget(s)) return this.go(s);
    if (s !== this.sel && this.o.canPick && this.o.canPick(s)) return this.select(s);
    this.deselect();
  };
  BP.down = function (e) {
    this.lastPointer = Date.now();
    if (e.button > 0 || this.drag) return;
    var s = this.at(e);
    if (s < 0) return;
    e.preventDefault();
    if (this.o.onTap) this.o.onTap(s);
    if (this.locked) return;
    if (this.sel >= 0 && s !== this.sel && this.isTarget(s)) return this.go(s);
    if (!this.o.canPick || !this.o.canPick(s) || !this.pc[s]) return this.deselect();
    // A second tap lets go of the piece, but not the second half of a double click.
    var again = this.sel === s && Date.now() - this.picked > 450;
    if (this.sel !== s) this.picked = Date.now();
    this.select(s);
    this.drag = { id: e.pointerId, s: s, x: e.clientX, y: e.clientY, on: false, again: again, rec: this.pc[s] };
    try { this.el.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ }
  };
  BP.moved = function (e) {
    var d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return this.dropBack(); // let go outside the window
    if (!d.on) {
      if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 8) return;
      d.on = true; d.rec.el.classList.add('drag'); this.el.classList.add('dragging');
    }
    var r = this.el.getBoundingClientRect(), c = r.width / 8;
    d.rec.el.style.transform = 'translate(' + (e.clientX - r.left - c / 2) + 'px,' + (e.clientY - r.top - c * 0.75) + 'px) scale(1.25)';
    var o = this.at(e);
    if (o !== d.over) {
      if (d.over >= 0 && this.sqs[d.over]) this.sqs[d.over].classList.remove('m-over');
      if (o >= 0 && this.isTarget(o) && !this.o.plain) this.sqs[o].classList.add('m-over');
      d.over = o;
    }
  };
  BP.up = function (e) {
    var d = this.drag;
    this.lastPointer = Date.now();
    if (!d || e.pointerId !== d.id) return;
    var to = this.at(e);
    this.dropBack();
    if (d.on) { if (to >= 0 && to !== d.s && this.isTarget(to)) { this.el.classList.add('still'); this.go(to); } }
    else if (d.again) this.deselect();
  };
  BP.dropBack = function (e) {
    var d = this.drag;
    if (!d || (e && e.pointerId !== d.id)) return;
    this.drag = null;
    d.rec.el.classList.remove('drag'); this.el.classList.remove('dragging');
    if (d.over >= 0 && this.sqs[d.over]) this.sqs[d.over].classList.remove('m-over');
    if (this.pc[d.s] === d.rec) this.put(d.rec, d.s);
  };
  BP.size = function (px) { px = Math.floor(px / 8) * 8; this.el.style.width = this.el.style.height = px + 'px'; };
  root.Board = Board;
})(window);

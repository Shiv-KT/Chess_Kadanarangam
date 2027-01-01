/* Sound, buzz and confetti. All made in code, no media files. */
(function (root) {
  'use strict';
  var ctx = null, cfg = { sound: true, buzz: true, motion: true };
  function audio() {
    if (!ctx) { var A = root.AudioContext || root.webkitAudioContext; if (!A) return null; try { ctx = new A(); } catch (e) { return null; } }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return ctx;
  }
  function tone(freq, at, len, type, vol, slide) {
    var a = ctx, t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len + 0.03);
  }
  var SOUNDS = {
    tap: function () { tone(520, 0, 0.05, 'sine', 0.08); },
    move: function () { tone(210, 0, 0.09, 'triangle', 0.35, 130); tone(900, 0, 0.025, 'square', 0.03); },
    take: function () { tone(300, 0, 0.1, 'triangle', 0.35, 90); tone(150, 0.05, 0.12, 'triangle', 0.3, 80); },
    check: function () { tone(660, 0, 0.12, 'triangle', 0.22); tone(880, 0.1, 0.18, 'triangle', 0.22); },
    castle: function () { tone(210, 0, 0.08, 'triangle', 0.3, 130); tone(240, 0.11, 0.09, 'triangle', 0.3, 140); },
    star: function () { tone(784, 0, 0.1, 'sine', 0.2); tone(1175, 0.08, 0.2, 'sine', 0.2); },
    good: function () { [523, 659, 784].forEach(function (f, i) { tone(f, i * 0.09, 0.2, 'triangle', 0.22); }); },
    win: function () { [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { tone(f, i * 0.13, 0.26, 'triangle', 0.25); }); },
    draw: function () { tone(440, 0, 0.2, 'sine', 0.2); tone(440, 0.22, 0.25, 'sine', 0.2); },
    lose: function () { tone(392, 0, 0.22, 'sine', 0.2); tone(330, 0.2, 0.22, 'sine', 0.2); tone(294, 0.4, 0.35, 'sine', 0.2); },
    no: function () { tone(200, 0, 0.12, 'sine', 0.22, 160); },
    tick: function () { tone(1000, 0, 0.03, 'square', 0.04); }
  };
  function play(name) {
    if (!cfg.sound || !SOUNDS[name] || !audio()) return;
    try { SOUNDS[name](); } catch (e) { /* a silent phone must never stop the game */ }
  }
  function buzz(kind) {
    if (!cfg.buzz) return;
    try { if (root.Native && root.Native.buzz) root.Native.buzz(kind || 'tap'); } catch (e) { /* no motor */ }
  }

  var COLORS = ['#ff7a3d', '#ffd23f', '#2fa84f', '#2e6fef', '#e0559a', '#8f83d6'];
  function confetti() {
    if (!cfg.motion || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var c = document.createElement('canvas'), g = c.getContext('2d'), w = c.width = root.innerWidth, h = c.height = root.innerHeight, bits = [], n = 0;
    if (!g) return;
    c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    for (var i = 0; i < 90; i++) bits.push({ x: Math.random() * w, y: -Math.random() * h * 0.6, v: 2 + Math.random() * 4, d: Math.random() * 2 - 1, r: Math.random() * 6, s: 6 + Math.random() * 8, c: COLORS[i % COLORS.length] });
    (function frame() {
      g.clearRect(0, 0, w, h);
      for (var i = 0; i < bits.length; i++) {
        var b = bits[i]; b.y += b.v; b.x += b.d; b.r += 0.08;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore();
      }
      if (++n < 190) root.requestAnimationFrame(frame); else if (c.parentNode) c.parentNode.removeChild(c);
    })();
  }
  root.FX = {
    play: play, buzz: buzz, confetti: confetti, names: Object.keys(SOUNDS),
    setup: function (o) { for (var k in o) cfg[k] = o[k]; },
    pause: function () { if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend(); }
  };
})(window);

/* Kadanarangam - screens and game flow. */
(function () {
  'use strict';
  var C = ChessCore, G = C.Game, app = document.getElementById('app');
  var S, stack = [], leave = null, modals = [], view = null, changed = 0, told = false, guarded = false;
  var web = !(window.Native && Native.save), mouse = !!(window.matchMedia && matchMedia('(pointer: fine)').matches);

  // ---- small helpers ----
  function h(tag, at) {
    var e = document.createElement(tag), k, i;
    for (k in at) {
      if (at[k] == null || at[k] === false) continue;
      if (k === 'on') e.addEventListener('click', at.on);
      else if (k === 'html') e.innerHTML = at.html;
      else if (k === 'text') e.textContent = at.text;
      else if (k === 'cls') e.className = at.cls;
      else e.setAttribute(k, at[k] === true ? '' : at[k]);
    }
    for (i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(e, x); });
    else e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  var ICONS = {
    back: 'M15 5l-7 7 7 7', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3',
    hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.6h5.4c0-.6.3-1.2.8-1.6A6 6 0 0 0 12 3z', flip: 'M7 4v14M4 15l3 3 3-3M17 20V6M14 9l3-3 3 3',
    menu: 'M5 7h14M5 12h14M5 17h14', first: 'M18 5l-8 7 8 7M6 5v14', prev: 'M15 5l-8 7 8 7', next: 'M9 5l8 7-8 7', last: 'M6 5l8 7-8 7M18 5v14',
    gear: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2v3M12 19v3M4.9 4.9L7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1', again: 'M19 12a7 7 0 1 1-2.2-5.1M19 3v5h-5',
    cross: 'M6 6l12 12M18 6L6 18', check: 'M5 13l4 4L19 7'
  };
  function icon(n) { return h('span', { cls: 'ic', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[n] + '"/></svg>' }); }
  function starRow(n) { return h('span', { cls: 'stars', 'aria-label': n + ' of 3 stars', role: 'img' }, [1, 2, 3].map(function (i) { return h('i', { cls: i <= n ? 'on' : '' }, '★'); })); }
  function pieceEl(p, cls) { return h('span', { cls: 'pe ' + (cls || ''), html: Pieces.svg(p, S.pieces) }); }
  function btn(label, cls, fn, ic) { return h('button', { type: 'button', cls: 'btn ' + (cls || ''), on: function () { FX.play('tap'); fn(); } }, ic && icon(ic), h('span', {}, label)); }
  function tool(label, ic, fn) { return h('button', { type: 'button', cls: 'tool', on: fn }, icon(ic), h('span', {}, label)); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function niceDate(s) { var m = /^(\d+)-(\d+)-(\d+)$/.exec(s || ''); return m ? +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m[2] - 1] + ' ' + m[1] : ''; }
  function sq(n) { return C.sqFrom(n); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  // ---- screens and dialogs ----
  // The stack holds [screen, what to show, where the child was in it].
  function keep(x) { stack[stack.length - 1][2] = x; }
  function go(name, arg, replace) {
    if (replace) stack.pop();
    stack.push([name, arg]);
    draw();
  }
  function draw() {
    var top = stack[stack.length - 1];
    if (leave) { leave(); leave = null; }
    closeAll();
    [].forEach.call(document.querySelectorAll('.confetti'), function (c) { c.parentNode.removeChild(c); });
    view = null;
    app.innerHTML = '';
    app.scrollTop = 0;
    app.setAttribute('data-screen', top[0]);
    SCREENS[top[0]](top[1], top[2]);
    awake(top[0] === 'game');
    changed = Date.now();
    ((mouse && top[0] === 'player' && app.querySelector('input')) || app).focus();
    guard(); notices();
  }
  // In a browser its Back button should go back one screen, not leave the game. One spare history entry catches it.
  function guard() {
    if (!web || guarded || (stack.length < 2 && !modals.length)) return;
    try { history.pushState(1, ''); guarded = true; } catch (e) { /* not allowed here */ }
  }
  // Things about saving that the player has to know.
  function notices() {
    if (Store.elsewhere()) {
      if (modals.some(function (m) { return m.other; })) return;
      if (leave) { leave(); leave = null; }
      closeAll();
      modal({ title: 'Open in two windows', text: 'The game was used in another window or tab. Close that one, then play here, so no stars get lost.', dismiss: false, buttons: [['Play here', 'orange', boot]] }).other = true;
    } else if (!Store.works() && !told) {
      told = true;
      modal({ title: 'Stars are not being saved', text: 'This browser does not let the game keep anything. You can play, but players and stars will be gone when you close it. Ask a grown-up to allow site data for this page.', buttons: [['OK', 'orange']] });
    }
  }
  // The start page is "Who is playing?". A player's own page lies on top of it, so Back leads there before it leaves the game.
  function start() { stack = [['players']]; draw(); }
  function home() { stack = [['players'], ['home']]; draw(); }
  // Android's back button lands here. false lets the phone leave the app.
  function back() {
    // A sideways drag from the edge of the board also triggers the phone's back swipe. Ignore that one.
    if (view && view.board && Date.now() - (view.board.stolen || 0) < 1500) { view.board.stolen = 0; return true; }
    if (modals.length) { var m = modals[modals.length - 1]; if (m.dismiss) { m.close(); if (m.onBack) m.onBack(); } return true; }
    if (stack.length > 1) { stack.pop(); draw(); return true; }
    return false;
  }
  function awake(on) { try { if (window.Native && Native.awake) Native.awake(!!(on && S.awake)); } catch (e) { /* browser */ } }
  function closeAll() { modals.slice().forEach(function (m) { m.close(); }); }
  function modal(o) {
    var last = document.activeElement, pressed = null, box = h('div', { cls: 'box ' + (o.cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title, tabindex: '-1' });
    var wrap = h('div', { cls: 'veil ' + (o.cls || '') }, box), m = { dismiss: o.dismiss !== false, onBack: o.onBack, close: function () {
      var i = modals.indexOf(m);
      if (i < 0) return;
      modals.splice(i, 1);
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      app.inert = modals.length > 0; changed = Date.now();
      if (last && last.focus && document.contains(last)) last.focus();
    } };
    // The finger that opened this dialog is still down; its click must not land here. Wait for a fresh touch.
    var armed = false;
    wrap.addEventListener(window.PointerEvent ? 'pointerdown' : 'touchstart', function (e) { armed = true; pressed = e.target; }, true);
    wrap.addEventListener('click', function (e) { if (!armed && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);
    if (o.top) add(box, o.top);
    if (o.title) add(box, h('h2', { text: o.title }));
    if (o.text) add(box, h('p', { text: o.text }));
    add(box, o.body);
    if (o.buttons) add(box, h('div', { cls: 'btns' }, o.buttons.map(function (b) { return btn(b[0], b[1], function () { m.close(); if (b[2]) b[2](); }, b[3]); })));
    // A tap beside the box closes it, but not a mouse drag that began inside, and not where a stray tap would undo a move.
    wrap.addEventListener('click', function (e) { if (e.target === wrap && pressed === wrap && m.dismiss && o.outside !== false) { m.close(); if (o.onBack) o.onBack(); } });
    document.body.appendChild(wrap);
    modals.push(m);
    app.inert = true; changed = Date.now(); // keys must not reach the buttons behind
    var field = mouse && box.querySelector('input');
    (field || box).focus();
    guard();
    return m;
  }
  function screen(title, cls, right) {
    var body = h('div', { cls: 'body' });
    add(app, h('div', { cls: 'screen ' + (cls || '') },
      h('header', { cls: 'bar' }, h('button', { type: 'button', cls: 'round', 'aria-label': 'Back', on: function () { FX.play('tap'); back(); } }, icon('back')), h('h1', { text: title }), right || h('span', { cls: 'round ghost' })), body));
    return body;
  }
  // Keep a board as large as its space allows.
  function fitted(host, board, less) {
    var was = 0, ro = null, timer = 0;
    function fit() {
      var n = Math.max(128, Math.min(host.clientWidth - (less || 6), host.clientHeight - (less || 6), 900));
      if (n !== was) { was = n; board.size(n); }
    }
    window.addEventListener('resize', fit);
    if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(host); } else timer = setInterval(fit, 300);
    fit();
    return function () { window.removeEventListener('resize', fit); if (ro) ro.disconnect(); clearInterval(timer); };
  }
  function newBoard(host, o) {
    o.set = S.pieces; o.hideDots = function () { return !S.dots || !!o.plain; };
    var b = new Board(host, o);
    b.el.classList.add('t-' + S.theme);
    if (!S.coords) b.el.classList.add('nocoords');
    if (!S.motion) b.el.classList.add('nomotion');
    return b;
  }
  function edged(board) {
    var strip = function (cls, s) { return h('div', { cls: cls, 'aria-hidden': 'true' }, s.split('').map(function (c) { return h('span', { text: c }); })); };
    board.el.classList.add('edged', 'nocoords');
    add(board.el, [strip('rk', '87654321'), strip('fl', 'abcdefgh')]);
  }
  function apply() {
    document.documentElement.setAttribute('data-night', S.night ? '1' : '0');
    FX.setup({ sound: S.sound, buzz: S.buzz, motion: S.motion });
    try { if (window.Native && Native.night) Native.night(S.night); } catch (e) { /* browser */ }
  }

  // ---- friends, game kinds, badges ----
  var FRIENDS = [
    ['🐣', 'Chick', 'Just hatched. Still learning the moves.'], ['🐰', 'Bunny', 'Hops about and forgets things.'], ['🐱', 'Kitten', 'Playful. Pounces on loose pieces.'],
    ['🐶', 'Puppy', 'Keen, and gets better every day.'], ['🦊', 'Fox', 'Sneaky. Watch for traps.'], ['🦉', 'Owl', 'Wise. Thinks before moving.'],
    ['🦁', 'Lion', 'Strong and brave.'], ['🐲', 'Dragon', 'Breathes fire at every mistake.'], ['🐘', 'Elephant', 'The hardest friend to beat. Never forgets a trick.']
  ];
  var KINDS = {
    normal: ['Full game', 'All the pieces'],
    pawns: ['Pawn battle', 'Kings and pawns only', '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1'],
    queen: ['Queen hunt', 'Checkmate a lone king with a queen', '8/8/8/4k3/8/8/8/3QK3 w - - 0 1'],
    rooks: ['Two rooks', 'Checkmate with two rooks', '8/8/8/3k4/8/8/8/R3K2R w KQ - 0 1'],
    rook: ['One rook', 'Harder: checkmate with one rook', '8/8/8/3k4/8/8/8/R3K3 w Q - 0 1'],
    minor: ['Knights or bishops?', 'Your knights fight two bishops', '2b1kb2/pppppppp/8/8/8/8/PPPPPPPP/1N2K1N1 w - - 0 1']
  };
  var STARTS = { none: ['Fair start'], rook: ['Without a rook', 'a'], queen: ['Without the queen', 'd'], army: ['Without queen and rooks', 'adh'] };
  // Take pieces away from the computer. `side` is the colour the computer plays.
  function headStart(kind, side) {
    var f = C.START_FEN.split(' '), rows = f[0].split('/'), i = side === 1 ? 7 : 0, row = rows[i].split('');
    var cols = STARTS[kind][1] || '';
    cols.split('').forEach(function (c) { row[c.charCodeAt(0) - 97] = '1'; });
    rows[i] = row.join('').replace(/1+/g, function (m) { return m.length; });
    var gone = '';
    if (cols.indexOf('a') >= 0) gone += side === 1 ? 'Q' : 'q';
    if (cols.indexOf('h') >= 0) gone += side === 1 ? 'K' : 'k';
    f[0] = rows.join('/');
    f[2] = f[2].split('').filter(function (c) { return gone.indexOf(c) < 0; }).join('') || '-';
    return f.join(' ');
  }
  // Swap colours so a child who picks dark still gets the winning side in practice games.
  function mirror(fen) {
    var f = fen.split(' ');
    function swap(s) { return s.replace(/[a-zA-Z]/g, function (c) { return c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase(); }); }
    f[0] = swap(f[0].split('/').reverse().join('/')); f[2] = swap(f[2]);
    f[1] = 'b';
    return f.join(' ');
  }

  function some(n, what) { return n + ' ' + what + (n === 1 ? '' : 's'); }
  // Puzzle stars are kept as m1 + position, tournament practice as w: or e: + id.
  function solved(p) { return Object.keys(p.puz).filter(function (k) { return k.indexOf(':') < 0; }).length; }
  function finished(p, key, list) { return list.filter(function (x) { return p.puz[key + x.id]; }).length; }
  var BADGES = [
    ['game1', '👋', 'Hello chess', 'Finish your first game', function (p) { return p.stats.played + p.stats.two >= 1; }],
    ['game10', '🎲', 'Ten games', 'Finish 10 games', function (p) { return p.stats.played + p.stats.two >= 10; }],
    ['game50', '🎪', 'Fifty games', 'Finish 50 games', function (p) { return p.stats.played + p.stats.two >= 50; }],
    ['two1', '🤝', 'Good company', 'Play a two-player game', function (p) { return p.stats.two >= 1; }]
  ].concat(FRIENDS.map(function (f, i) {
    return ['beat' + (i + 1), f[0], 'Beat ' + f[1], 'Win a full game from a fair start against ' + f[1], function (p) { return !!p.wins[i + 1]; }];
  })).concat([
    ['puz5', '💡', 'Puzzle starter', 'Solve 5 puzzles', function (p) { return solved(p) >= 5; }],
    ['puz25', '🤓', 'Puzzle pro', 'Solve 25 puzzles', function (p) { return solved(p) >= 25; }],
    ['puz100', '🚀', 'Puzzle rocket', 'Solve 100 puzzles', function (p) { return solved(p) >= 100; }],
    ['les5', '📗', 'Good student', 'Finish 5 lessons', function (p) { return Object.keys(p.les).length >= 5; }],
    ['lesall', '🎓', 'Graduate', 'Finish every lesson', function (p) { return LESSONS.every(function (l) { return p.les[l.id]; }); }],
    ['solo', '💪', 'All by myself', 'Beat an animal friend with no hints and no take-backs'], ['castle', '🏰', 'Safe at home', 'Castle and beat an animal friend'],
    ['promo', '👑', 'Tiny to mighty', 'Promote a pawn and beat an animal friend'], ['passant', '🎭', 'Sneaky pawn', 'Capture en passant'],
    ['pawnmate', '🐜', 'Mighty pawn', 'Checkmate an animal friend with a pawn'], ['comeback', '🌈', 'Comeback', 'Fall 5 points behind in a full game, then beat an animal friend'],
    ['review', '🔍', 'Detective', 'Look back over a game'],
    ['rules', '🏅', 'Tournament player', 'Finish a tournament game without giving up'],
    ['write', '📝', 'Good writer', 'Write down a whole famous game', function (p) { return finished(p, 'w:', PRACTICE.GAMES) > 0; }],
    ['ends', '🏁', 'Endgame master', 'Finish every endgame', function (p) { return finished(p, 'e:', PRACTICE.ENDINGS) === PRACTICE.ENDINGS.length; }]
  ]);
  function award(p, extra) {
    var got = [];
    BADGES.forEach(function (b) {
      if (p.badges[b[0]]) return;
      if ((b[4] && b[4](p)) || (extra && extra[b[0]])) { p.badges[b[0]] = today(); got.push(b); }
    });
    return got;
  }
  function badgeLine(got) { return got.length ? h('div', { cls: 'newbadges' }, got.map(function (b) { return h('div', { cls: 'newbadge' }, h('span', { cls: 'em', text: b[1] }), h('span', {}, 'New trophy: ' + b[2])); })) : null; }

  // What happened in a finished game, for trophies.
  function deeds(rec) {
    var p = new C.Position(rec.start), me = rec.mode === 'cpu' ? rec.human : 0, won = rec.mode === 'cpu' && rec.winner === me, out = {}, last = 0, behind = 0;
    rec.moves.forEach(function (u) {
      var m = p.findUci(u), mine = p.turn === me || !me;
      if (mine) {
        if (m & C.F_EP) out.passant = true;
        if (won && (m & C.F_CASTLE)) out.castle = true;
        if (won && C.mPromo(m)) out.promo = true;
      }
      last = Math.abs(p.b[C.mFrom(m)]);
      p.make(m);
      if (me && mine) behind = Math.min(behind, points(p, me));
    });
    if (won) {
      if (!rec.hints && !rec.undos) out.solo = true;
      if (rec.reason === 'checkmate' && last === 1 && !/[qrbn]$/.test(rec.moves[rec.moves.length - 1])) out.pawnmate = true;
      if (behind <= -5 && rec.kind === 'normal') out.comeback = true;
    }
    if (rec.rules && rec.reason !== 'resign' && (rec.reason !== 'agreed' || rec.moves.length >= 20)) out.rules = true;
    return out;
  }
  var PTS = [0, 1, 3, 3, 5, 9, 0];
  function points(p, side) { var n = 0; for (var s = 0; s < 128; s++) if (!(s & 0x88)) n += (p.b[s] > 0 ? 1 : -1) * PTS[Math.abs(p.b[s])]; return n * side; }

  // ---- home ----
  var SCREENS = {};
  // The name of the game in both scripts. The start pages greet as well.
  function logo(greet) { return h('h1', { cls: 'logo' }, greet && h('span', { cls: 'hi' }, 'Welcome to '), h('span', { cls: 'en' }, 'Kadanarangam '), h('span', { cls: 'te', lang: 'te' }, 'కదనరంగం')); }
  function gear(cls) { return h('button', { type: 'button', cls: 'round' + (cls || ''), 'aria-label': 'Settings', on: function () { FX.play('tap'); go('settings'); } }, icon('gear')); }
  // A start page: greeting, what to do, and the ribbon. Settings are always in the corner.
  function welcome(cls, body) {
    add(app, h('div', { cls: 'screen home welcome' + cls },
      stack.length > 1 && h('button', { type: 'button', cls: 'round corner left', 'aria-label': 'Back', on: function () { FX.play('tap'); back(); } }, icon('back')), gear(' corner'),
      h('div', { cls: 'hero small', 'aria-hidden': 'true' }, h('span', { cls: 'big', html: Pieces.svg(2, 'pals') })), logo(true), body, h('div', { cls: 'by' }, note()), ribbon()));
  }
  // Who made it, and what it never does. In a browser the last line would not be true, so it is left out there.
  function note() {
    return h('div', { cls: 'note' }, h('p', {}, h('span', { cls: 'em', 'aria-hidden': 'true', text: '❤️' }), h('b', { text: 'Made by a caring & conscious parent.' })),
      h('ul', {}, ['Fully offline chess game', 'No ads', 'No purchases', 'No accounts', 'No tracking'].map(function (t) { return h('li', { text: t }); })),
      !web && h('p', { cls: 'net', text: 'This App has no internet permission, so Android itself stops it from going online.' }));
  }
  // On the start pages the players come first: the note gives up its last line, then the ticks, then all of it, until the page fits.
  // The fourth and the fifth player each take a part away at once, unless the screen is tall.
  function room() {
    var n = document.querySelector('.by'), i = innerHeight < 900 ? Math.max(0, Math.min(2, app.querySelectorAll('.row').length - 3)) : 0;
    for (; n && i < 4; i++) { n.className = 'by by' + i; if (app.scrollHeight <= app.clientHeight) break; }
  }
  window.addEventListener('resize', room);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(room);
  SCREENS.home = function () {
    var p = Store.player(), cur = p.cur;
    add(app, h('div', { cls: 'screen home' },
      h('header', { cls: 'bar' },
        h('button', { type: 'button', cls: 'me', 'aria-label': 'Player ' + p.name + '. Change player', on: function () { FX.play('tap'); start(); } }, h('span', { cls: 'em', text: p.face }), h('b', { text: p.name })),
        h('button', { type: 'button', cls: 'pill', 'aria-label': Store.stars(p) + ' stars. See how you got them', on: function () { FX.play('tap'); go('stars'); } }, h('i', {}, '★'), String(Store.stars(p))),
        gear()),
      h('div', { cls: 'hero', 'aria-hidden': 'true' }, h('span', { html: Pieces.svg(4, 'pals') }), h('span', { cls: 'big', html: Pieces.svg(2, 'pals') }), h('span', { html: Pieces.svg(-5, 'pals') })),
      logo(),
      h('div', { cls: 'menu' + (cur ? ' going' : '') },
        cur && h('button', { type: 'button', cls: 'card go', on: function () { FX.play('tap'); go('game', cur); } }, h('span', { cls: 'em', text: cur.mode === 'cpu' ? FRIENDS[cur.level - 1][0] : '👫' }), h('span', {}, h('b', { text: 'Carry on playing' }), h('small', { text: cur.mode === 'cpu' ? 'Your game with ' + FRIENDS[cur.level - 1][1] : cur.names.w + ' and ' + cur.names.b }))),
        card('Play a friend', 'Nine animals', '🐰', 'orange', 'setup'), card('Two players', 'On one screen', '👫', 'blue', 'setup2'),
        card('Learn', Object.keys(p.les).length + ' of ' + LESSONS.length + ' lessons', '📗', 'green', 'learn'), card('Puzzles', solved(p) + ' of ' + puzzleCount() + ' solved', '💡', 'pink', 'puzzles'),
        card('Tournament', ['Real rules', h('span', { cls: 'more' }, ', writing moves, endgames')], '⏰', 'teal flat', 'arena'),
        card('Trophies', Object.keys(p.badges).length + ' of ' + BADGES.length, '🏆', 'yellow', 'trophies'), card('My games', p.games.length ? 'Watch them again' : 'None yet', '🎬', 'purple', 'games')),
      ribbon()));
    function card(t, sub, em, col, to) { return h('button', { type: 'button', cls: 'card ' + col, on: function () { FX.play('tap'); go(to); } }, h('span', { cls: 'em', text: em }), h('span', {}, h('b', { text: t }), h('small', {}, sub))); }
  };

  // Who it is for, and the maker's page. The link leaves the game, so a grown-up has to open it.
  var NAMES = RIBBON.names.split('&'), AUTHOR = { page: 'linkedin.com/in/shivtumma' };
  function edition(word) { return 'V ' + RELEASE.version + ' | ' + (word || '') + niceDate(RELEASE.date); }
  function ribbon() {
    return h('button', { type: 'button', cls: 'ribbon', 'aria-label': RIBBON.start + ' ' + RIBBON.gang + ' ' + RIBBON.names + '. ' + AUTHOR.page + '. ' + edition() + '. For grown-ups', on: function () {
      FX.play('tap');
      grownUp(function () {
        try { if (window.Native && Native.author) Native.author(); else window.open('https://www.' + AUTHOR.page + '/', '_blank', 'noopener'); } catch (e) { /* no browser */ }
      }, 'This opens LinkedIn, outside the game.');
    } }, h('span', {}, RIBBON.start + ' ', h('span', { cls: 'gang', text: RIBBON.gang }), ' ', h('b', {}, NAMES[0], h('em', { text: '&' }), NAMES[1])), h('span', { cls: 'at' }, h('i', { text: 'in' }), AUTHOR.page), h('span', { cls: 'ver', text: edition() }));
  }

  // The app cannot go online, so it cannot ask whether a newer version is out. It goes by its own age instead:
  // one month after it was built, and then every month, it offers to open the website. Only the app does; a browser always has the newest game.
  var ASKED = 'kadanarangam.update';
  // Whole months from one day to another. Less than 0 if there is no such day, or if it is still to come.
  function months(from, to) {
    var a = /^(\d{4})-(\d\d)-(\d\d)$/.exec(from || ''), b = /^(\d{4})-(\d\d)-(\d\d)$/.exec(to);
    return a && b ? (b[1] - a[1]) * 12 + (b[2] - a[2]) - (+b[3] < +a[3] ? 1 : 0) : -1;
  }
  function reminder() {
    if (web || modals.length || stack.length > 1 || stack[0][0] !== 'players') return;
    var day = today(), age = months(RELEASE.date, day), last = null;
    try { last = Native.load(ASKED); } catch (e) { /* ask again */ }
    if (age < 1 || months(last, day) === 0) return;
    try { Native.save(ASKED, day); } catch (e) { /* asks again at the next start */ }
    modal({ title: 'Time for an update?', text: 'This version is ' + some(age, 'month') + ' old. A newer one may be ready.', top: h('div', { cls: 'gift', 'aria-hidden': 'true' }, h('span', { cls: 'em', text: '🎁' })),
      body: h('p', { text: 'Players and stars stay when you install it over this one.' }), buttons: [['Later', 'plain'], ['Get it', 'green', function () {
        grownUp(function () { try { Native.website(); } catch (e) { /* no browser */ } }, 'This opens the game\'s website, outside the game.');
      }]] });
  }

  // ---- players ----
  SCREENS.players = function () {
    var b = h('div', { cls: 'body' }), d = Store.data();
    welcome(d.players.length > 4 ? ' many' : '', b);
    add(b, h('h2', { cls: 'who-is', text: 'Who is playing?' }));
    add(b, h('div', { cls: 'list' }, d.players.map(function (p) {
      return h('div', { cls: 'row' + (p.id === d.active ? ' on' : '') },
        h('button', { type: 'button', cls: 'main', on: function () { FX.play('tap'); Store.use(p.id); home(); } }, h('span', { cls: 'em', text: p.face }), h('span', {}, h('b', { text: p.name }), h('small', { text: some(Store.stars(p), 'star') + ', ' + some(p.stats.won, 'win') }))),
        h('button', { type: 'button', cls: 'link', on: function () { go('player', p.id); } }, 'Edit'));
    }), d.players.length < Store.MAX_PLAYERS && btn('Add a player', 'green wide', function () { go('player', null); })));
    room();
  };
  // A new player always gets the welcome page, not only on the first start. `was` holds what was typed before a look at the settings.
  SCREENS.player = function (id, was) {
    var d = Store.data(), p = d.players.filter(function (x) { return x.id === id; })[0], face = was ? was.face : p ? p.face : Store.FACES[d.players.length % Store.FACES.length];
    var b, input = h('input', { id: 'pname', type: 'text', maxlength: '14', autocomplete: 'off', spellcheck: 'false', value: was ? was.name : p ? p.name : '' });
    var here = stack[stack.length - 1]; leave = function () { here[2] = { name: input.value, face: face }; };
    if (p) b = screen('Edit player'); else { b = h('div', { cls: 'body' }); welcome(' first', b); }
    var faces = h('div', { cls: 'faces', role: 'group', 'aria-label': 'Pick a face' }, Store.FACES.map(function (f) {
      return h('button', { type: 'button', cls: 'face' + (f === face ? ' on' : ''), 'aria-pressed': String(f === face), on: function () {
        face = f; FX.play('tap');
        [].forEach.call(faces.children, function (c) { var on = c.textContent === f; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
      } }, f);
    }));
    add(b, [h('label', { 'for': 'pname', text: 'Name' }), input, h('p', { cls: 'lab', text: 'Pick a face' }), faces,
      btn(p ? 'Save' : 'Start', 'orange wide', function () {
        var n = Store.cleanName(input.value);
        if (p) { rename(p, n || p.name); p.face = face; Store.save(); back(); }
        else if (Store.addPlayer(n || 'Player ' + (d.players.length + 1), face)) home();
      }),
      p && d.players.length > 1 && btn('Delete this player', 'plain wide', function () {
        grownUp(function () { modal({ title: 'Delete ' + p.name + '?', text: 'All stars, trophies and games of ' + p.name + ' will be gone. This cannot be undone.', buttons: [['Keep', 'green'], ['Delete', 'red', function () { Store.removePlayer(p.id); start(); }]] }); });
      })]);
    room();
  };
  // The unfinished game shows the new name too.
  function rename(p, to) {
    var c = p.cur && p.cur.names, k = !c ? '' : p.cur.mode === 'cpu' ? p.cur.human === 1 ? 'w' : 'b' : c.w === p.name ? 'w' : c.b === p.name ? 'b' : '';
    if (k) c[k] = to;
    p.name = to;
  }
  // A sum that small children are unlikely to solve by accident.
  function grownUp(then, why) {
    var a = 6 + Math.floor(Math.random() * 4), c = 6 + Math.floor(Math.random() * 4), inp = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '3', 'aria-label': 'Answer', autocomplete: 'off' });
    modal({ title: 'Ask a grown-up', text: (why ? why + ' ' : '') + 'What is ' + a + ' × ' + c + '?', body: inp, buttons: [['Cancel', 'plain'], ['OK', 'orange', function () { if (+inp.value === a * c) then(); else { FX.play('no'); modal({ title: 'Not quite', text: 'Please ask a grown-up to help.', buttons: [['OK', 'orange']] }); } }]] });
  }

  // ---- choosing a game ----
  function pickRow(title, items, value, fn) {
    var g = h('div', { cls: 'opts', role: 'group', 'aria-label': title }, items.map(function (it) {
      return h('button', { type: 'button', cls: 'opt' + (it[0] === value ? ' on' : ''), 'aria-pressed': String(it[0] === value), 'data-v': it[0], on: function () {
        FX.play('tap'); fn(it[0]);
        [].forEach.call(g.children, function (c) { var on = c.getAttribute('data-v') === String(it[0]); c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
      } }, it[2], h('span', { text: it[1] }));
    }));
    return h('section', { cls: 'pick' }, h('h2', { text: title }), g);
  }
  // Minutes for the whole game, and after the + the seconds added for every move.
  var CLOCKS = [['0', 'No clock'], ['5', '5 minutes'], ['10', '10 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['10+5', '10 min + 5 sec']];
  var REAL_CLOCKS = [['10+5', '10 min + 5 sec'], ['15+10', '15 min + 10 sec'], ['45+30', '45 min + 30 sec'], ['90+30', '90 min + 30 sec'], ['0', 'No clock']];
  function clockOf(m) { m = String(m).split('+'); return +m[0] ? { base: m[0] * 60000, inc: (m[1] || 0) * 1000 } : null; }
  var PAPER = 'Get paper and a pencil. You write down every move.';
  function rulesBox() {
    return h('section', { cls: 'pick rules' }, h('h2', { text: 'Real rules' }), h('p', { text: 'A piece you touch has to move. If you touch one of theirs, you have to take it, if you can.' }), h('p', { text: 'No hints, no taking back, no dots.' }),
      h('p', { text: 'Write down every move on paper. After the game, compare it with the score sheet.' }), h('p', { text: '+ 5 sec means: every move gives you 5 more seconds.' }));
  }
  function replaceCheck(then) {
    var p = Store.player();
    if (p.cur && p.cur.moves.length) modal({ title: 'Start a new game?', text: 'Your unfinished game will be gone for good.', buttons: [['Go back', 'plain'], ['New game', 'orange', then]] });
    else then();
  }
  function begin(cfg) {
    cfg.moves = []; cfg.hints = 0; cfg.undos = 0; cfg.date = today();
    if (cfg.rules) cfg.touch = [-1, -1]; else delete cfg.rules;
    cfg.left = cfg.clock ? { w: cfg.clock.base, b: cfg.clock.base } : null;
    Store.player().cur = cfg; Store.save();
    stack = [['players'], ['home']]; go('game', cfg);
  }
  // `real`: a game with tournament rules.
  SCREENS.setup = function (real) {
    var p = Store.player(), b = screen(real ? 'Tournament game' : 'Play a friend'), v = { level: clamp((p.lastLevel || 1), 1, FRIENDS.length), side: '1', clock: real ? '10+5' : '0', kind: 'normal', head: 'none' }, headRow;
    if (real) add(b, h('p', { cls: 'about', text: PAPER }));
    var fr = h('div', { cls: 'friends', role: 'group', 'aria-label': 'Choose a friend' }, FRIENDS.map(function (f, i) {
      return h('button', { type: 'button', cls: 'friend' + (v.level === i + 1 ? ' on' : ''), 'aria-pressed': String(v.level === i + 1), 'aria-label': f[1] + ', level ' + (i + 1), on: function () {
        FX.play('tap'); v.level = i + 1; about.textContent = f[2];
        [].forEach.call(fr.children, function (c, j) { c.classList.toggle('on', j === i); c.setAttribute('aria-pressed', String(j === i)); });
      } }, h('span', { cls: 'em', text: f[0] }), h('b', { text: f[1] }), p.wins[i + 1] ? h('i', { cls: 'won', 'aria-label': 'Beaten' }, '★') : h('i', { cls: 'won none' }, '★'));
    }));
    var about = h('p', { cls: 'about', text: FRIENDS[v.level - 1][2] });
    headRow = pickRow('Head start for you', Object.keys(STARTS).map(function (k) { return [k, k === 'none' ? 'Fair start' : 'Friend ' + STARTS[k][0].toLowerCase()]; }), v.head, function (x) { v.head = x; });
    add(b, [fr, about,
      pickRow('Your colour', [['1', 'White', pieceEl(6)], ['-1', 'Dark', pieceEl(-6)], ['0', 'Surprise']], v.side, function (x) { v.side = x; }),
      real ? [pickRow('Clock', REAL_CLOCKS, v.clock, function (x) { v.clock = x; }), rulesBox()] : [pickRow('Kind of game', Object.keys(KINDS).map(function (k) { return [k, KINDS[k][0]]; }), v.kind, function (x) { v.kind = x; kindText.textContent = KINDS[x][1]; headRow.style.display = x === 'normal' ? '' : 'none'; }),
      h('p', { cls: 'about', id: 'kindtext', text: KINDS.normal[1] }), headRow, pickRow('Clock', CLOCKS, v.clock, function (x) { v.clock = x; })],
      h('div', { cls: 'sticky' }, btn('Start', 'orange wide', function () {
        replaceCheck(function () {
          var me = +v.side || (Math.random() < 0.5 ? 1 : -1), start = C.START_FEN;
          if (v.kind === 'normal') { if (v.head !== 'none') start = headStart(v.head, -me); }
          else start = me === 1 ? KINDS[v.kind][2] : mirror(KINDS[v.kind][2]);
          p.lastLevel = v.level;
          begin({ mode: 'cpu', level: v.level, human: me, start: start, kind: v.kind === 'normal' && v.head !== 'none' ? 'head' : v.kind, clock: clockOf(v.clock), rules: real ? 1 : 0,
            names: me === 1 ? { w: p.name, b: FRIENDS[v.level - 1][1] } : { w: FRIENDS[v.level - 1][1], b: p.name } });
        });
      }))]);
    var kindText = b.querySelector('#kindtext');
  };
  SCREENS.setup2 = function (real) {
    var p = Store.player(), b = screen(real ? 'Tournament for two' : 'Two players'), clock = real ? '10+5' : '0', w = h('input', { id: 'n1', type: 'text', maxlength: '14', autocomplete: 'off', value: p.name }), k = h('input', { id: 'n2', type: 'text', maxlength: '14', autocomplete: 'off', value: 'Friend' });
    add(b, [real && h('p', { cls: 'about', text: PAPER }), h('label', { 'for': 'n1' }, 'White'), w, h('label', { 'for': 'n2' }, 'Dark'), k, btn('Swap colours', 'plain', function () { var t = w.value; w.value = k.value; k.value = t; }, 'again'),
      pickRow('How will you sit?', [['stay', 'Side by side'], ['flip', 'Turn board each move'], ['face', 'Face to face']], S.twoView, function (x) { S.twoView = x; Store.save(); }),
      pickRow('Clock', real ? REAL_CLOCKS : CLOCKS, clock, function (x) { clock = x; }), real && rulesBox(),
      h('div', { cls: 'sticky' }, btn('Start', 'blue wide', function () {
        replaceCheck(function () { begin({ mode: 'two', level: 1, human: 1, start: C.START_FEN, kind: 'normal', clock: clockOf(clock), rules: real ? 1 : 0, names: { w: Store.cleanName(w.value) || 'White', b: Store.cleanName(k.value) || 'Dark' } }); });
      }))]);
  };

  // ---- playing ----
  var REASON = { checkmate: 'Checkmate!', stalemate: 'Stalemate: no legal move, but no check. A draw.', material: 'Not enough pieces left to checkmate. A draw.',
    repetition: 'The same position came up three times. A draw.', fifty: 'Fifty moves without a capture or pawn move. A draw.', time: 'Time ran out.', timedraw: 'Time ran out, but a lone king cannot win. A draw.', resign: 'Game given up.', agreed: 'You agreed on a draw.' };

  function clockText(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }

  var kept = null; // how the board was turned and what can be redone, while Settings is open
  SCREENS.game = function (cur) {
    var p = Store.player(), g = new G(cur.start, cur.moves), over = null, token = 0, thinking = false, hint = null, hinting = false, unfit, timer = 0, last = 0, moved = 0, blocked = false;
    var cpu = cur.mode === 'cpu', fr = FRIENDS[cur.level - 1], back0 = kept && kept.cur === cur && kept.at === g.moves.length ? kept : null;
    var real = !!cur.rules, touch = real ? cur.touch : null; // touch-move: [own piece that has to move, piece that has to be taken]
    cur.moves = g.uciMoves();
    if (back0) g.redoList = back0.redo; // coming back from Settings
    kept = null;
    var faceMode = !cpu && S.twoView === 'face';
    var host = h('div', { cls: 'host' }), say = h('div', { cls: 'say', 'aria-live': 'polite' }), spoken = h('div', { cls: 'sr', 'aria-live': 'polite' }), moves = h('div', { cls: 'moves', 'aria-label': 'Moves' });
    var top = h('div', { cls: 'who top' + (faceMode ? ' turned' : '') }), bot = h('div', { cls: 'who bot' }), title = h('h1', { text: real ? 'Tournament game' : cpu ? KINDS[cur.kind] && cur.kind !== 'normal' ? KINDS[cur.kind][0] : 'You and ' + fr[1] : 'Two players' });
    var bUndo = tool('Take back', 'undo', undo), bRedo = tool('Redo', 'redo', redo), bHint = tool('Hint', 'hint', askHint), bFlip = tool('Turn', 'flip', function () { FX.play('tap'); board.setFlip(!board.flip); bars(); held(); });
    add(app, h('div', { cls: 'screen play' },
      h('header', { cls: 'bar' }, h('button', { type: 'button', cls: 'round', 'aria-label': 'Back', on: function () { FX.play('tap'); back(); } }, icon('back')), title, h('button', { type: 'button', cls: 'round', 'aria-label': 'Game menu', on: menu }, icon('menu'))),
      h('div', { cls: 'stage' }, top, host, bot, h('div', { cls: 'panel' }, spoken, say, moves, h('div', { cls: 'tools' }, real ? bFlip : [bUndo, bRedo, bHint, bFlip])))));
    var board = newBoard(host, {
      flip: back0 && S.twoView !== 'flip' ? back0.flip : cpu ? cur.human === -1 : S.twoView === 'flip' && g.pos.turn === -1,
      plain: real, hold: function () { return real && touch[0] >= 0 && myTurn(); }, onTap: touched,
      canPick: function (s) { return myTurn() && g.pos.b[s] * g.pos.turn > 0 && (!real || (touch[0] >= 0 ? touch[0] === s : touch[1] < 0 || takes(touch[1], s))); },
      targets: function (s) {
        var seen = {}, out = [];
        g.pos.legal().forEach(function (m) { if (C.mFrom(m) === s && !seen[C.mTo(m)] && (!real || touch[1] < 0 || victim(m) === touch[1])) { seen[C.mTo(m)] = 1; out.push({ to: C.mTo(m), cap: g.pos.isCapture(m) }); } });
        if (real && out.length && touch[0] < 0) { touch[0] = s; Store.save(); status(); }
        if (!out.length) { blocked = true; talk(whyNot(s)); } else if (blocked) { blocked = false; status(); }
        return out;
      },
      onMove: function (f, t) {
        if (!myTurn()) return;
        chooseMove(g.pos, f, t, function (m) { if (myTurn() && !drawsAway(m)) commit(m, true); }, function () { board.show(g.pos.b, true); held(); }, false, real);
      }
    });
    if (faceMode) board.el.classList.add('facing');
    moves.addEventListener('wheel', function (e) { moves.scrollLeft += e.deltaY; });
    unfit = fitted(host, board);

    // ---- touch-move ----
    function victim(m) { return m & C.F_EP ? C.mTo(m) - 16 * g.pos.turn : g.pos.b[C.mTo(m)] ? C.mTo(m) : -1; }
    function takes(v, from) { return g.pos.legal().some(function (m) { return victim(m) === v && (from == null || C.mFrom(m) === from); }); }
    function nameAt(s) { return Pieces.NAMES[Math.abs(g.pos.b[s])]; }
    // Every touch of the board comes here first, before a piece is picked up or put down.
    function touched(s) {
      if (!real || !myTurn()) return;
      if (touch[0] >= 0) {
        var both = s !== touch[0] && !board.isTarget(s) && together(s), t = token;
        if (both) { setTimeout(function () { if (t === token && view === self && myTurn()) commit(both, true); }, 0); return; }
        if (s !== touch[0] && !board.isTarget(s)) talk(g.pos.b[s] * g.pos.turn > 0 ? 'You touched the ' + nameAt(touch[0]) + ' first. It has to ' + (touch[1] >= 0 ? 'take the ' + nameAt(touch[1]) + '.' : 'move.') : notThere());
        return;
      }
      if (touch[1] >= 0) { if (g.pos.b[s] * g.pos.turn > 0 && !takes(touch[1], s)) talk('That piece cannot take the ' + nameAt(touch[1]) + '. Find one that can.'); return; }
      // Two at one screen: the second tap of a double tap must not count for the next player.
      if (!cpu && Date.now() - moved < 700) return;
      if (g.pos.b[s] * g.pos.turn < 0 && takes(s)) { touch[1] = s; Store.save(); held(); status(); }
    }
    // The touched piece and the one on s, touched one after the other, decide the move: king and rook castle, and a pawn takes in passing.
    function together(s) {
      return choices().filter(function (m) {
        var f = C.mFrom(m);
        if (m & C.F_CASTLE) return g.pos.b[s] === 4 * g.pos.turn && s >> 4 === f >> 4 && (s & 7) === (C.mTo(m) > f ? 7 : 0);
        return m & C.F_EP && victim(m) === s;
      })[0];
    }
    // The moves that are left after what was touched.
    function choices() { return g.pos.legal().filter(function (m) { return (touch[0] < 0 || C.mFrom(m) === touch[0]) && (touch[1] < 0 || victim(m) === touch[1]); }); }
    // Only en passant is left: the square to go to. Children easily miss that move, and there are no dots here.
    function passing() { var ms = choices(); return ms.length && ms.every(function (m) { return m & C.F_EP; }) ? C.sqName(C.mTo(ms[0])) : ''; }
    function notThere() {
      var nm = nameAt(touch[0]), to = passing();
      if (to) return 'The pawn has to take in passing. It lands on ' + to + '.';
      if (touch[1] >= 0) return 'The ' + nm + ' has to take the ' + nameAt(touch[1]) + '.';
      if (g.pos.inCheck() && nm !== 'king') return 'That does not stop the check. The ' + nm + ' has to stop it.';
      return 'The ' + nm + ' cannot go there. It has to move.';
    }
    // Show again what was touched, after the board was drawn anew.
    function held() {
      if (!real || !myTurn()) return;
      if (touch[1] >= 0 && !takes(touch[1])) touch[1] = -1;
      if (touch[0] >= 0 && !choices().length) touch[0] = -1;
      board.mark({ hint: touch[1] >= 0 ? [touch[1]] : [] });
      if (touch[0] >= 0) board.select(touch[0]);
    }

    // A tapped piece that has no move: say why.
    function whyNot(s) {
      var k = Math.abs(g.pos.b[s]), nm = Pieces.NAMES[k], q = new C.Position(g.pos.fen());
      if (g.pos.inCheck()) return k === 6 ? 'The king cannot run away. Block, or take the attacker.' : 'That ' + nm + ' cannot stop the check.';
      if (k === 6) return 'The king has no safe square to go to now.';
      q.b[s] = 0;
      return 'That ' + nm + ' cannot move now. ' + (q.inCheck() ? 'It is guarding the king.' : 'Something is in the way.');
    }
    // Far ahead, and this move leaves the other king without any move: ask first.
    function drawsAway(m) {
      if (!cpu || real || !S.oops || cur.level > 6 || points(g.pos, cur.human) < 5) return false;
      g.pos.make(m); var st = !g.pos.inCheck() && !g.pos.hasLegal(); g.pos.unmake(m);
      if (!st) return false;
      var t = token;
      board.show(g.pos.b, true); FX.play('no');
      modal({ title: 'Are you sure?', cls: 'low', outside: false, text: fr[1] + ' would have no move left. That is stalemate, a draw!', onBack: no,
        buttons: [['Take it back', 'green', no, 'undo'], ['Keep my move', 'plain', function () { if (t === token && myTurn()) commit(m, true); }]] });
      function no() { if (t === token && !over) { cur.undos++; save(); } }
      return true;
    }
    function myTurn() { return !over && !thinking && (!cpu || g.pos.turn === cur.human); }
    function save() { cur.moves = g.uciMoves(); Store.save(); }

    function show(still) {
      var lm = g.moves[g.moves.length - 1], pos = g.pos;
      board.deselect(true);
      board.show(pos.b, still);
      board.drawArrows([]);
      board.mark({ last: lm ? [C.mFrom(lm), C.mTo(lm)] : [], check: pos.inCheck() ? [pos.turn === 1 ? pos.wk : pos.bk] : [], hint: [], danger: S.danger && !real && myTurn() ? pos.inDanger(pos.turn) : [] });
      bars(); list(); buttons(); held();
    }
    function bars() {
      var cap = g.captured(), diff = points(g.pos, 1), lowSide = board.flip ? -1 : 1;
      fill(bot, lowSide); fill(top, -lowSide);
      function fill(el, side) {
        var name = side === 1 ? cur.names.w : cur.names.b, isCpu = cpu && side !== cur.human, took = side === 1 ? cap.white : cap.black, adv = diff * side, active = !over && g.pos.turn === side;
        el.innerHTML = '';
        el.classList.toggle('turn', active);
        add(el, [h('span', { cls: 'em', text: isCpu ? fr[0] : cpu ? p.face : '' }), !cpu && pieceEl(side * 6), h('span', { cls: 'nm' }, h('b', { text: name }), h('span', { cls: 'took', 'aria-label': 'Captured pieces' }, adv > 0 && h('em', { text: '+' + adv }), took.map(function (t) { return pieceEl(-side * t, 'mini'); }))),
          isCpu && thinking && h('span', { cls: 'think', 'aria-label': 'thinking' }, h('i'), h('i'), h('i')),
          cur.clock && h('span', { cls: 'clock' + ((side === 1 ? cur.left.w : cur.left.b) < 30000 ? ' low' : ''), 'data-c': side }, clockText(side === 1 ? cur.left.w : cur.left.b))]);
      }
    }
    function list() {
      moves.innerHTML = '';
      if (real && !over) return add(moves, h('span', { cls: 'mv', text: g.moves.length ? 'Moves played: ' + Math.ceil(g.moves.length / 2) + '. All on your sheet?' : 'Is your paper ready?' }));
      var p0 = new C.Position(cur.start), n = p0.full, white = p0.turn === 1;
      g.sans.forEach(function (s, i) {
        if (white || i === 0) add(moves, h('span', { cls: 'no', text: n + (white ? '.' : '...') }));
        add(moves, h('span', { cls: i === g.sans.length - 1 ? 'mv on' : 'mv', text: s }));
        if (!white) n++;
        white = !white;
      });
      moves.scrollLeft = moves.scrollWidth;
    }
    function firstMine() { return cpu && new C.Position(cur.start).turn !== cur.human ? 1 : 0; }
    function buttons() {
      bUndo.disabled = !!over || g.moves.length <= firstMine();
      bRedo.disabled = !!over || !g.redoList.length || thinking;
      bHint.disabled = !!over || thinking || (cpu && g.pos.turn !== cur.human);
    }
    function talk(t) { say.textContent = t; }
    function status() {
      if (over) return;
      var ck = g.pos.inCheck(), nm = g.pos.turn === 1 ? cur.names.w : cur.names.b, op = cur.start === C.START_FEN && ChessAI.inOpening(cur.moves) ? ChessAI.openingName(cur.moves) : '';
      if (cpu) talk(g.pos.turn === cur.human ? ((real && duty()) || (ck ? 'You are in check! Protect your king.' : real ? (g.moves.length < 2 ? 'Paper ready? Think first, then touch.' : 'Your move.') : g.moves.length < 2 ? 'Your move. Tap a piece to begin.' : op ? 'Your move. This is the ' + op + '.' : 'Your move.')) : fr[1] + ' is thinking...');
      else talk((real && duty()) || (real && !g.moves.length ? 'Paper ready? ' : '') + nm + (ck ? ' is in check!' : ' to move.') + (op && !ck ? ' This is the ' + op + '.' : ''));
    }
    function duty() {
      var own = touch[0] >= 0;
      if (!own && touch[1] < 0) return '';
      var to = passing(), nm = nameAt(own ? touch[0] : touch[1]), ck = g.pos.inCheck();
      return (ck ? 'Check! ' : '') + 'You touched the ' + nm + '. ' + (to ? (own ? 'It can only take in passing: it lands on ' : 'Take it in passing: your pawn lands on ') + to + '.' :
        !own ? 'Now you have to take it.' : touch[1] >= 0 ? 'Now it has to take.' : ck && nm !== 'king' ? 'Now it has to stop the check.' : 'Now it has to move.');
    }
    function commit(m, human) {
      var turn = g.pos.turn, info = g.play(m);
      if (!info) return;
      hint = null; token++; cur.sure = 0; moved = Date.now();
      if (real) touch[0] = touch[1] = -1;
      if (cur.clock) { cur.left[turn === 1 ? 'w' : 'b'] += cur.clock.inc; }
      save();
      over = null;
      var o = g.outcome();
      if (cpu && !o && g.pos.turn !== cur.human) thinking = true;
      show();
      FX.play(info.check ? 'check' : info.castle ? 'castle' : info.captured ? 'take' : 'move');
      FX.buzz(info.captured || info.check ? 'strong' : 'tap');
      if (!human) spoken.textContent = fr[1] + (info.castle ? ' castled.' : ' moved ' + Pieces.NAMES[Math.abs(info.piece)] + ' from ' + C.sqName(info.from) + ' to ' + C.sqName(info.to) + (info.captured ? ' and took a ' + Pieces.NAMES[Math.abs(info.captured)] : '') + '.');
      if (o) return finish(o);
      status();
      if (!cpu && S.twoView === 'flip') { var t = token; setTimeout(function () { if (t === token && view === self) { board.setFlip(g.pos.turn === -1); bars(); held(); } }, 420); }
      next(human);
    }
    function next(human) {
      if (over || !cpu || g.pos.turn === cur.human) { thinking = false; return; }
      thinking = true; bars(); buttons();
      if (human && S.oops && !real && cur.level <= 6) {
        var t = token;
        Engine.ask({ cmd: 'oops', fen: cur.start, moves: cur.moves.slice(), timeMs: 260 }, function (r) {
          if (t !== token || over) return;
          if (!r || !r.oops) return sure();
          var a = r.reply;
          closeAll(); // the menu may be open
          if (!r.missed) board.drawArrows([[sq(a.slice(0, 2)), sq(a.slice(2, 4))]]);
          FX.play('no');
          modal({ title: 'Are you sure?', cls: 'low', outside: false, text: r.missed ? 'There was something much better. Look again!' : r.mate ? 'Look at the arrow. ' + (r.now ? 'That would be checkmate!' : 'This could lead to checkmate.') : 'Look at the arrow. You could lose something big.', onBack: undoIt,
            buttons: [['Take it back', 'green', undoIt, 'undo'], ['Keep my move', 'plain', function () { if (t !== token || over) return; board.drawArrows([]); sure(); }]] });
          function undoIt() { if (t === token && !over) takeBack(); }
        });
      } else think();
    }
    // Remembered, so that leaving during the question asks it again, and leaving after it does not.
    function sure() { cur.sure = g.moves.length; think(); }
    function takeBack() {
      token++; thinking = false; g.undo(); g.redoList.length = 0; cur.undos++; save(); show(); status();
    }
    function think() {
      var t = ++token, t0 = Date.now(), ms = null, left = cur.clock ? cur.left[g.pos.turn === 1 ? 'w' : 'b'] : 0;
      thinking = true; status();
      if (cur.clock) ms = clamp(left / 30 + cur.clock.inc * 0.6, 80, ChessAI.LEVELS[cur.level - 1].timeMs || 1200);
      Engine.ask({ cmd: 'move', fen: cur.start, moves: cur.moves.slice(), level: cur.level, timeMs: ms }, function (r) {
        if (t !== token || over) return;
        setTimeout(function () {
          if (t !== token || over || view !== self) return;
          var m = r && g.pos.findUci(r.uci), ls = g.pos.legal();
          thinking = false;
          commit(m || ls[Math.floor(Math.random() * ls.length)], false);
        }, Math.max(0, (S.motion ? 650 : 250) - (Date.now() - t0)));
      });
    }
    function stop() { token++; thinking = false; hinting = false; hint = null; Engine.cancel(); }
    function undo() {
      if (real || over || g.moves.length <= firstMine()) return;
      stop(); FX.play('move');
      g.undo();
      if (cpu) while (g.pos.turn !== cur.human && g.moves.length) g.undo();
      cur.undos++;
      save(); show(); status();
      if (!cpu && S.twoView === 'flip') { board.setFlip(g.pos.turn === -1); bars(); }
    }
    function redo() {
      if (real || over || thinking || !g.redoList.length) return;
      stop(); FX.play('move');
      g.redo();
      if (cpu) while (g.pos.turn !== cur.human && g.redoList.length) g.redo();
      save();
      var o = g.outcome();
      show();
      if (o) return finish(o);
      status();
      if (!cpu && S.twoView === 'flip') { board.setFlip(g.pos.turn === -1); bars(); }
      next(false);
    }
    function askHint() {
      if (real || !myTurn() || hinting) return;
      FX.play('tap');
      if (hint) { board.drawArrows([[hint.f, hint.t]]); talk('Try this move.'); return; }
      hinting = true; talk('Let me look...');
      var t = token;
      Engine.ask({ cmd: 'best', fen: cur.start, moves: cur.moves.slice(), depth: 8, timeMs: 700 }, function (r) {
        hinting = false;
        if (t !== token || over) return;
        if (!r) return status();
        hint = { f: sq(r.uci.slice(0, 2)), t: sq(r.uci.slice(2, 4)) };
        cur.hints++; Store.save();
        board.mark({ hint: [hint.f] });
        talk('Look at your ' + Pieces.NAMES[Math.abs(g.pos.b[hint.f])] + '. Tap Hint again to see where.');
      });
    }
    function menu() {
      FX.play('tap');
      var bs = [['Keep playing', 'green']];
      if (over) bs = [['Look back', 'green', function () { go('review', over.rec); }], ['Score sheet', 'yellow', function () { go('sheet', over.rec); }], ['Play again', 'orange', again]];
      else {
        if (g.moves.length) { bs.push([cpu ? 'Ask for a draw' : 'Agree on a draw', 'plain', askDraw]); bs.push(['Give up', 'plain', giveUp]); }
        bs.push(['Settings', 'plain', function () { go('settings'); }]);
      }
      bs.push(['New game', 'plain', function () { go(cpu ? 'setup' : 'setup2', real); }], ['Home', 'plain', home]);
      modal({ title: 'Menu', text: real && cur.clock && !over ? 'The clock keeps running!' : '', buttons: bs, cls: 'tall' });
    }
    function giveUp() {
      var side = cpu ? cur.human : g.pos.turn, nm = side === 1 ? cur.names.w : cur.names.b;
      modal({ title: 'Give up?', text: (cpu ? fr[1] : side === 1 ? cur.names.b : cur.names.w) + ' will win this game.' + (cpu ? '' : ' (' + nm + ' gives up.)'), buttons: [['Keep playing', 'green'], ['Give up', 'red', function () { finish({ result: side === 1 ? '0-1' : '1-0', reason: 'resign', winner: -side }); }]] });
    }
    function askDraw() {
      if (!cpu) return modal({ title: 'Is it a draw?', text: 'Do both players agree?', buttons: [['Keep playing', 'plain'], ['Yes, draw', 'blue', function () { finish({ result: '1/2-1/2', reason: 'agreed', winner: 0 }); }]] });
      if (thinking || g.pos.turn !== cur.human) return modal({ title: 'Wait for your turn', text: 'You can ask when it is your move.', buttons: [['OK', 'orange']] });
      var t = token;
      talk('Let me think about that...');
      Engine.ask({ cmd: 'best', fen: cur.start, moves: cur.moves.slice(), depth: 6, timeMs: 400 }, function (r) {
        if (t !== token || over) return;
        // The friend says yes when it is not clearly ahead and the game has gone on a while.
        if (r && g.moves.length >= 20 && r.score > -80) finish({ result: '1/2-1/2', reason: 'agreed', winner: 0 });
        else { status(); modal({ title: 'No, thank you', text: g.moves.length < 20 ? fr[1] + ' says: let us play a bit longer!' : fr[1] + ' wants to keep playing.', buttons: [['OK', 'orange']] }); }
      });
    }
    function tick() {
      var now = Date.now(), dt = now - last;
      last = now;
      if (over || !cur.clock || !g.moves.length || document.hidden || (modals.length && !real) || dt > 2000) return;
      var k = g.pos.turn === 1 ? 'w' : 'b', was = cur.left[k];
      cur.left[k] -= dt;
      var el = app.querySelector('.clock[data-c="' + g.pos.turn + '"]');
      if (el) { el.textContent = clockText(cur.left[k]); el.classList.toggle('low', cur.left[k] < 30000); }
      if (Math.ceil(was / 1000) !== Math.ceil(cur.left[k] / 1000) && cur.left[k] < 10000) FX.play('tick');
      if (cur.left[k] <= 0) {
        cur.left[k] = 0;
        var win = -g.pos.turn;
        finish(g.pos.loneKing(win) ? { result: '1/2-1/2', reason: 'timedraw', winner: 0 } : { result: win === 1 ? '1-0' : '0-1', reason: 'time', winner: win });
      }
    }
    function finish(o) {
      if (over) return;
      stop();
      closeAll();
      over = o;
      board.lock(true);
      var rec = { mode: cur.mode, level: cur.level, human: cur.human, start: cur.start, moves: g.uciMoves(), kind: cur.kind, base: cur.base, result: o.result, reason: o.reason, winner: o.winner, date: today(), hints: cur.hints, undos: cur.undos, names: { w: cur.names.w, b: cur.names.b }, clock: null, left: null };
      if (real) rec.rules = 1;
      over.rec = rec;
      cur.done = over;
      var won = cpu && o.winner === cur.human, lost = cpu && o.winner === -cur.human;
      p.cur = null;
      Store.addGame(p, rec);
      if (cpu) { p.stats.played++; p.stats[won ? 'won' : lost ? 'lost' : 'drawn']++; if (won && cur.kind === 'normal') p.wins[cur.level] = (p.wins[cur.level] || 0) + 1; }
      else p.stats.two++;
      var got = award(p, deeds(rec));
      Store.save();
      show();
      var head = endHead();
      var text = REASON[o.reason] + (lost ? ' Good try! Look back to see what happened.' : '') + (real ? (/^(repetition|fifty)$/.test(o.reason) ? ' In a tournament you stop the clock and ask the arbiter for it.' : '') + ' Is your sheet right? Compare it.' : '');
      talk(head + ' ' + REASON[o.reason]);
      setTimeout(function () {
        if (view !== self) return;
        FX.play(!o.winner ? 'draw' : lost ? 'lose' : 'win');
        if (o.winner && !lost) FX.confetti();
        modal({ title: head, text: text, cls: 'end', top: h('div', { cls: 'endface', 'aria-hidden': 'true' }, cpu ? h('span', { cls: 'em', text: won ? p.face : lost ? fr[0] : '🤝' }) : o.winner ? pieceEl(o.winner * 6, 'huge') : h('span', { cls: 'em', text: '🤝' })), body: badgeLine(got),
          buttons: [['Play again', 'orange', again, 'again'], real && ['Score sheet', 'yellow', function () { go('sheet', rec); }], ['Look back', 'green', function () { go('review', rec); }], ['Home', 'plain', home]].filter(Boolean) });
      }, S.motion ? 750 : 100);
    }
    function endHead() { return !over.winner ? 'It is a draw!' : cpu ? over.winner === cur.human ? 'You won!' : fr[1] + ' won.' : (over.winner === 1 ? cur.names.w : cur.names.b) + ' won!'; }
    function again() {
      begin({ mode: cur.mode, level: cur.level, human: cur.human, start: cur.start, kind: cur.base || cur.kind, clock: cur.clock, rules: cur.rules, names: cur.names });
    }

    var self = view = { game: g, cur: cur, board: board, state: function () { return { over: over, thinking: thinking, myTurn: myTurn() }; } };
    leave = function () { stop(); clearInterval(timer); unfit(); if (!over) { Store.save(); kept = { cur: cur, at: g.moves.length, flip: board.flip, redo: g.redoList }; } };
    show(true);
    if (cur.clock) { last = Date.now(); timer = setInterval(tick, 200); }
    var o0 = g.outcome();
    if (cur.done) { over = cur.done; board.lock(true); show(true); talk(endHead() + ' ' + REASON[over.reason]); }
    else if (o0) finish(o0); else { status(); next(g.moves.length > 0 && cur.sure !== g.moves.length); }
  };

  // Ask which piece a pawn becomes, or go straight on for ordinary moves.
  // `must`: the pawn has been put down, so there is no way back.
  function chooseMove(pos, f, t, then, cancel, ask, must) {
    var ms = pos.legal().filter(function (m) { return C.mFrom(m) === f && C.mTo(m) === t; });
    if (!ms.length) { if (cancel) cancel(); return; }
    if (ms.length === 1) return then(ms[0]);
    if (S.autoQueen && !ask) return then(ms.filter(function (m) { return C.mPromo(m) === 5; })[0]);
    var side = pos.turn, m = modal({ title: 'Choose a new piece', onBack: cancel, dismiss: !must, cls: 'low', body: h('div', { cls: 'promo' }, [5, 4, 3, 2].map(function (k) {
      return h('button', { type: 'button', 'aria-label': Pieces.NAMES[k], on: function () { m.close(); then(ms.filter(function (x) { return C.mPromo(x) === k; })[0]); }, html: Pieces.svg(side * k, S.pieces) });
    })) });
  }

  // ---- looking back over a game ----
  SCREENS.review = function (rec, was) {
    var p = Store.player(), g = new G(rec.start, rec.moves), n = (rec.moves = g.uciMoves()).length, at = n, posAt = [], scores = was ? was.scores : [], token = 1, unfit, done = false, found = false, retry = 0;
    var t = new C.Position(rec.start);
    for (var i = 0; i <= n; i++) { posAt.push({ b: Int8Array.from(t.b), turn: t.turn, check: t.inCheck() ? (t.turn === 1 ? t.wk : t.bk) : -1 }); if (i < n) t.make(g.moves[i]); }
    var endMate = t.isMate();
    var body = screen('Look back', 'play', h('button', { type: 'button', cls: 'round em', 'aria-label': 'Score sheet', on: function () { FX.play('tap'); keep({ at: at, scores: scores }); go('sheet', rec); } }, '📝'));
    body.className = 'stage';
    var host = h('div', { cls: 'host' }), say = h('div', { cls: 'say two', 'aria-live': 'polite' }), graph = h('div', { cls: 'graph', 'aria-hidden': 'true' });
    var a = tool('Start', 'first', function () { to(0); }), b = tool('Back', 'prev', function () { to(at - 1); }), c = tool('Next', 'next', function () { to(at + 1); }), d = tool('End', 'last', function () { to(n); });
    var bp = btn('Play from here', 'orange', fromHere), me = rec.mode === 'cpu' ? rec.human : 1;
    add(body, [host, h('div', { cls: 'panel' }, say, graph, h('div', { cls: 'tools' }, a, b, c, d), h('div', { cls: 'btns' }, bp))]);
    var board = newBoard(host, { flip: rec.mode === 'cpu' && rec.human === -1 });
    board.lock(true);
    unfit = fitted(host, board);
    var names = { best: 'Best move!', good: 'Good move.', ok: 'Fine move.', hmm: 'Hmm, there was something better.', oops: 'Oops! That was a big mistake.' };

    function chanceAt(i, side) { var s = scores[i]; if (s == null) return null; var x = ChessAI.chance(s); return posAt[i].turn === side ? x : 100 - x; }
    function grade(i) { // move i goes from position i to i + 1
      var side = posAt[i].turn, x = chanceAt(i, side), y = chanceAt(i + 1, side);
      if (x == null || y == null) return null;
      var lost = x - y, a = scores[i], z = posAt[i + 1].turn === side ? scores[i + 1] : -scores[i + 1], Z = ChessAI.MATE_ZONE;
      // Far ahead the winning chance hardly moves, so also look at what was given away.
      if (a > Z ? z <= Z : a > -700 && a - z >= 400) lost = Math.max(lost, a <= Z && a - z >= 800 ? 22 : 11);
      if (scores['b' + i] === rec.moves[i] || (i === n - 1 && endMate)) return 'best';
      return lost < 5 ? 'good' : lost < 11 ? 'ok' : lost < 22 ? 'hmm' : 'oops';
    }
    function to(i) {
      at = clamp(i, 0, n);
      var m = at ? g.moves[at - 1] : 0, q = at ? grade(at - 1) : null, best = at ? scores['b' + (at - 1)] : null;
      board.show(posAt[at].b);
      board.mark({ last: m ? [C.mFrom(m), C.mTo(m)] : [], check: posAt[at].check >= 0 ? [posAt[at].check] : [] });
      var bad = !!best && (q === 'hmm' || q === 'oops'), from = bad ? sq(best.slice(0, 2)) : 0, same = bad && !posAt[at].b[from];
      if (same) board.ghost(posAt[at - 1].b[from], from); // the piece that moved, where it stood
      board.drawArrows(bad ? [[from, sq(best.slice(2, 4))]] : []);
      retry = bad && (rec.mode === 'two' || posAt[at - 1].turn === rec.human) ? 1 : 0;
      bp.lastChild.textContent = retry ? 'Try a better move' : 'Play from here';
      a.disabled = b.disabled = at === 0; c.disabled = d.disabled = at === n;
      var who = at ? (posAt[at - 1].turn === 1 ? rec.names.w : rec.names.b) : '';
      say.textContent = !at ? 'The start. Tap Next to watch the game.' : who + ' played ' + g.sans[at - 1] + '. ' + (q ? names[q] + (bad ? same ? ' The arrow shows where it could go instead.' : ' The arrow shows a better move.' : '') : done ? '' : 'Checking...');
      if (at === n) say.textContent += (rec.reason && REASON[rec.reason] ? ' ' + REASON[rec.reason] : '') + (done && n ? ' ' + summary() : '') + (found ? ' New trophy: Detective!' : '');
      drawGraph();
    }
    function drawGraph() {
      if (!n) return;
      var pts = [], k, dots = '';
      for (k = 0; k <= n; k++) { var y = chanceAt(k, me); if (y == null) break; pts.push((k / n * 100).toFixed(2) + ',' + (40 - y * 0.4).toFixed(2)); if (k && grade(k - 1) === 'oops') dots += '<circle cx="' + (k / n * 100) + '" cy="' + (40 - y * 0.4) + '" r="1.6"/>'; }
      graph.innerHTML = '<svg viewBox="0 0 100 40" preserveAspectRatio="none"><path class="mid" d="M0 20H100"/>' + (pts.length > 1 ? '<polyline points="' + pts.join(' ') + '"/>' : '') + '<path class="now" d="M' + at / n * 100 + ' 0V40"/>' + dots + '</svg><small>' + (rec.mode === 'cpu' ? 'Up is good for you' : 'Up is good for White') + '</small>';
    }
    graph.addEventListener('click', function (e) { var r = graph.getBoundingClientRect(); to(Math.round((e.clientX - r.left) / r.width * n)); });
    function analyse(i) {
      var tk = token;
      if (i > n) { done = true; to(at); return; }
      Engine.ask({ cmd: 'best', fen: rec.start, moves: rec.moves.slice(0, i), depth: 8, timeMs: n > 80 ? 70 : 120 }, function (r) {
        if (tk !== token) return;
        scores[i] = i === n && /^(repetition|fifty|material)$/.test(rec.reason) ? 0 : r ? r.score : i === n && endMate ? -ChessAI.MATE : 0;
        scores['b' + i] = r ? r.uci : null;
        if (i >= at - 1 && i <= at + 1) to(at); else drawGraph();
        analyse(i + 1);
      });
    }
    function summary() {
      var mine = 0, great = 0;
      for (var i = 0; i < n; i++) if (rec.mode === 'two' || posAt[i].turn === rec.human) { mine++; var q = grade(i); if (q === 'best' || q === 'good') great++; }
      return (rec.mode === 'two' ? 'Together you' : 'You') + ' played ' + great + ' strong moves out of ' + mine + '.';
    }
    function fromHere() {
      var from = at - retry; // before the mistake, to do better
      if (from === n && new G(rec.start, rec.moves).outcome()) return modal({ title: 'The game is over here', text: 'Go back a few moves first, then try again from there.', buttons: [['OK', 'orange']] });
      replaceCheck(function () {
        var cfg = { mode: rec.mode, level: rec.level, human: rec.human, start: rec.start, kind: from ? 'again' : rec.base || rec.kind, base: rec.base || rec.kind, clock: null, names: rec.names };
        // Trying again from the middle is a kind of take-back.
        cfg.hints = from ? rec.hints : 0; cfg.undos = from ? rec.undos + 1 : 0; cfg.date = today(); cfg.left = null; cfg.moves = rec.moves.slice(0, from); cfg.sure = from;
        Store.player().cur = cfg; Store.save(); stack = [['players'], ['home']]; go('game', cfg);
      });
    }
    leave = function () { token++; Engine.cancel(); unfit(); };
    view = { board: board, scores: scores, at: function () { return at; }, done: function () { return done; } };
    if (n && !p.badges.review) { found = true; p.badges.review = today(); Store.save(); }
    if (was && scores.length > n) done = true;
    to(was ? was.at : n);
    if (n && !done) analyse(scores.length); else done = true;
  };
  SCREENS.games = function () {
    var p = Store.player(), b = screen('My games');
    if (!p.games.length) return add(b, [h('p', { cls: 'empty', text: 'Finished games are kept here so you can watch them again.' }), btn('Play a friend', 'orange wide', function () { go('setup'); })]);
    add(b, h('div', { cls: 'list' }, p.games.map(function (r) {
      var cpu = r.mode === 'cpu', res = !r.winner ? 'Draw' : cpu ? r.winner === r.human ? 'You won' : FRIENDS[r.level - 1][1] + ' won' : (r.winner === 1 ? r.names.w : r.names.b) + ' won';
      return h('div', { cls: 'row' }, h('button', { type: 'button', cls: 'main', on: function () { FX.play('tap'); go('review', r); } }, h('span', { cls: 'em', text: cpu ? FRIENDS[r.level - 1][0] : '👫' }), h('span', {}, h('b', { text: res }), h('small', { text: (cpu ? FRIENDS[r.level - 1][1] : r.names.w + ' and ' + r.names.b) + ', ' + some(Math.ceil(r.moves.length / 2), 'move') + ', ' + niceDate(r.date) }))));
    })));
  };

  // ---- puzzles ----
  var SETS = [['m1', 'Mate in 1', 'Find the checkmate', '🎯'], ['win', 'Win a piece', 'Find the clever move', '🎣'], ['m2', 'Mate in 2', 'Two moves to checkmate', '🔥'], ['m3', 'Mate in 3', 'For real champions', '🏔️']];
  function puzzleCount() { return SETS.reduce(function (a, s) { return a + PUZZLES[s[0]].length; }, 0); }
  SCREENS.puzzles = function () {
    var p = Store.player(), b = screen('Puzzles');
    add(b, btn('Surprise me', 'orange wide', function () {
      var open = [];
      function look(s) { PUZZLES[s[0]].forEach(function (x, i) { if (!p.puz[s[0] + i]) open.push([s[0], i]); }); }
      SETS.slice(0, 3).forEach(look);
      if (!open.length) look(SETS[3]); // the hardest ones last
      if (!open.length) open = [['m1', Math.floor(Math.random() * PUZZLES.m1.length)]];
      go('puzzle', open[Math.floor(Math.random() * open.length)]);
    }));
    add(b, h('div', { cls: 'list' }, SETS.map(function (s) {
      var n = PUZZLES[s[0]].filter(function (x, i) { return p.puz[s[0] + i]; }).length;
      return h('div', { cls: 'row' }, h('button', { type: 'button', cls: 'main', on: function () { FX.play('tap'); go('puzzleset', s[0]); } }, h('span', { cls: 'em', text: s[3] }), h('span', {}, h('b', { text: s[1] }), h('small', { text: s[2] + ', ' + n + ' of ' + PUZZLES[s[0]].length + ' solved' }))));
    })));
  };
  SCREENS.puzzleset = function (key) {
    var p = Store.player(), s = SETS.filter(function (x) { return x[0] === key; })[0], b = screen(s[1]);
    add(b, h('div', { cls: 'nums' }, PUZZLES[key].map(function (x, i) {
      var st = p.puz[key + i] || 0;
      return h('button', { type: 'button', cls: 'num' + (st ? ' done' : ''), 'aria-label': 'Puzzle ' + (i + 1) + (st ? ', ' + st + ' stars' : ''), on: function () { FX.play('tap'); go('puzzle', [key, i]); } }, h('b', { text: i + 1 }), starRow(st));
    })));
  };
  SCREENS.puzzle = function (id) {
    var key = id[0], i = id[1], z = PUZZLES[key][i], s = SETS.filter(function (x) { return x[0] === key; })[0], p = Store.player();
    var pos = new C.Position(z[0]), side = pos.turn, need = key === 'win' ? 0 : +key.charAt(1), left = need, line = z[2] || [], step = 0, first = true, miss = 0, help = 0, busy = false, solvedNow = false, paid = null, token = 0, unfit, lastM = 0;
    var body = screen(s[1] + ', number ' + (i + 1), 'play');
    body.className = 'stage';
    var host = h('div', { cls: 'host' }), say = h('div', { cls: 'say two', 'aria-live': 'polite' }), more = h('div', { cls: 'btns' }), bh = tool('Hint', 'hint', hint), br = tool('Start again', 'again', function () { FX.play('tap'); reset(); });
    add(body, [host, h('div', { cls: 'panel' }, say, h('div', { cls: 'tools' }, bh, br, tool('Skip', 'next', function () { FX.play('tap'); nextOne(); })), more)]);
    var board = newBoard(host, { flip: side === -1, canPick: function (q) { return !busy && !solvedNow && pos.turn === side && pos.b[q] * side > 0; }, targets: function (q) { var seen = {}, o = []; pos.legal().forEach(function (m) { if (C.mFrom(m) === q && !seen[C.mTo(m)]) { seen[C.mTo(m)] = 1; o.push({ to: C.mTo(m), cap: pos.isCapture(m) }); } }); return o; },
      onMove: function (f, t) { chooseMove(pos, f, t, attempt, function () { show(true); }, true); } });
    unfit = fitted(host, board);
    function intro() { return (side === 1 ? 'You are white. ' : 'You are dark. ') + (need ? left === 1 ? 'Give checkmate in one move.' : 'Checkmate in ' + left + ' moves.' : 'Find the clever move. It wins a piece or makes a queen.'); }
    function show(still) { board.show(pos.b, still); board.drawArrows([]); board.mark({ last: lastM ? [C.mFrom(lastM), C.mTo(lastM)] : [], check: pos.inCheck() ? [pos.turn === 1 ? pos.wk : pos.bk] : [], hint: [] }); }
    function reset() { token++; busy = false; miss = help = 0; board.deselect(); pos = new C.Position(z[0]); left = need; step = 0; first = true; solvedNow = false; paid = null; lastM = 0; more.innerHTML = ''; bh.disabled = false; show(); say.textContent = intro(); }
    function right(m) {
      var u = C.uci(m);
      if (first) { if (u === z[1]) return true; }
      else if (!need && (u === next() || other(u))) return true;
      if (!need && first) return false;
      pos.make(m); var mate = pos.isMate(); pos.unmake(m);
      if (mate) return true;
      return !first && left > 1 && C.keepsMate(pos, m, left);
    }
    // 'Win a piece' puzzles: z[2] holds the reply, our move, the reply, our move... and z[3] other good moves for each of ours.
    function next() { return line[2 * step + 1]; }
    function other(u) { return !!(z[3] && z[3][step] && z[3][step].indexOf(u) >= 0); }
    function prize() { var m = pos.findUci(next()); return !!m && (pos.isCapture(m) || !!C.mPromo(m)); }
    function attempt(m) {
      if (busy || solvedNow) return;
      var ok = right(m), tk = ++token, taken = pos.isCapture(m), late = !need && !first, u = C.uci(m), again = !late ? 'Not that one. Look again!' : taken ? 'Good, but there is something even better.' : prize() ? 'Look again! You can win something now.' : 'There is something better. Look again!';
      if (!ok) {
        if (!late) miss++; // The clever move is already found, so slips after it are free.
        busy = true;
        pos.make(m); board.show(pos.b); FX.play('no'); FX.buzz('strong');
        say.textContent = need && pos.inCheck() ? 'Check, but the king can get away. Try again.' : again;
        setTimeout(function () { if (tk !== token) return; pos.unmake(m); busy = false; show(); }, 750);
        return;
      }
      first = false; pos.make(m); lastM = m; left--; show(); FX.play(taken ? 'take' : 'move'); FX.buzz('tap');
      if (pos.isMate()) return win();
      if (late) { if (u !== next()) return win(); step++; }
      if (!need && !line[2 * step]) return win();
      busy = true;
      say.textContent = 'Yes! Keep going.';
      setTimeout(function () {
        if (tk !== token) return;
        var r = need ? defence() : pos.findUci(line[2 * step]), cap = pos.isCapture(r);
        pos.make(r); lastM = r; busy = false; show(); FX.play(cap ? 'take' : 'move');
        if (!need && !next()) return win();
        say.textContent = !need ? prize() ? 'Your turn again. Finish it off!' : 'Your turn again. Keep going!' : left === 1 ? 'Now give checkmate.' : 'Checkmate in ' + left + ' moves.';
      }, 700);
    }
    // Hold out as long as possible, taking something if we can.
    function defence() {
      var ms = pos.legal(), best = ms[0], bv = -1;
      ms.forEach(function (m) { var v = pos.isCapture(m) ? 1 : 0; pos.make(m); if (left > 1 && !C.mateIn(pos, left - 1)) v += 10; pos.unmake(m); if (v > bv) { bv = v; best = m; } });
      return best;
    }
    function credit() {
      if (paid) return paid;
      var st = clamp(3 - (miss ? 1 : 0) - (help > 1 ? 2 : help), 1, 3);
      p.puz[key + i] = Math.max(p.puz[key + i] || 0, st);
      paid = { st: st, got: award(p) }; Store.save();
      return paid;
    }
    function win() {
      var st = credit().st, got = paid.got;
      solvedNow = true; busy = false; bh.disabled = true;
      say.textContent = ['Solved!', 'Well done!', 'Brilliant!'][st - 1];
      add(say, starRow(st)); more.innerHTML = '';
      add(more, [badgeLine(got), i < PUZZLES[key].length - 1 ? btn('Next puzzle', 'orange', nextOne, 'next') : btn('That was the last one', 'orange', function () { back(); }, 'check')]);
      FX.play('good'); if (st === 3) FX.confetti();
    }
    function nextOne() { var n = PUZZLES[key].length; go('puzzle', [key, (i + 1) % n], true); }
    function hint() {
      if (busy || solvedNow) return;
      var u = first ? z[1] : need ? null : next(); FX.play('tap');
      if (!u) pos.legal().some(function (m) { if (right(m)) { u = C.uci(m); return true; } return false; });
      if (!u) return;
      var f = sq(u.slice(0, 2)), t = sq(u.slice(2, 4));
      if (help && board.marks.hint && board.marks.hint.length) { help = 2; board.drawArrows([[f, t]]); say.textContent = 'Here it is. ' + (/[rbn]$/.test(u) ? 'Choose the ' + Pieces.NAMES[' pnbrq'.indexOf(u.charAt(4))] + '!' : 'Can you see why?'); }
      else { help = Math.max(help, 1); board.mark({ hint: [f] }); say.textContent = 'Use this ' + Pieces.NAMES[Math.abs(pos.b[f])] + '. Tap Hint again to see where.'; }
    }
    leave = function () { token++; unfit(); };
    view = { board: board, puzzle: z, state: function () { return { solved: solvedNow, left: left, step: step, busy: busy, fen: pos.fen() }; } };
    show(true); say.textContent = intro();
  };

  // ---- tournament practice ----
  SCREENS.arena = function () {
    var p = Store.player(), b = screen('Tournament');
    function row(em, name, sub, to, arg, done) { return h('div', { cls: 'row' }, h('button', { type: 'button', cls: 'main', on: function () { FX.play('tap'); go(to, arg); } }, h('span', { cls: 'em', text: em }), h('span', {}, h('b', { text: name }), h('small', { text: sub })), done && h('span', { cls: 'tick' }, icon('check')))); }
    add(b, [h('div', { cls: 'list' }, [row('🐘', 'Play with real rules', 'Clock, touch-move, no help', 'setup', true), row('👫', 'Real rules for two', 'Both of you on one screen', 'setup2', true),
      row('📝', 'Write the moves', finished(p, 'w:', PRACTICE.GAMES) + ' of ' + PRACTICE.GAMES.length + ' famous games written', 'writing'), row('🏁', 'Endgames', finished(p, 'e:', PRACTICE.ENDINGS) + ' of ' + PRACTICE.ENDINGS.length + ' finished', 'endings')]),
      h('section', { cls: 'pick' }, h('h2', { text: 'Learn it first' }), h('div', { cls: 'list' }, ['write', 'event', 'pawnend', 'rookend'].map(function (id) {
        var i = LESSONS.map(function (l) { return l.id; }).indexOf(id);
        return row('📗', LESSONS[i].title, p.les[id] ? 'Done' : 'Lesson, ' + LESSONS[i].steps.length + ' steps', 'lesson', i, p.les[id]);
      })))]);
  };
  function practiceList(title, about, list, key, to, sub) {
    var p = Store.player(), b = screen(title);
    add(b, [h('p', { cls: 'about', text: about }), h('div', { cls: 'list' }, list.map(function (x, i) {
      var st = p.puz[key + x.id] || 0;
      return h('div', { cls: 'row' }, h('button', { type: 'button', cls: 'main', on: function () { FX.play('tap'); go(to, i); } }, h('span', { cls: 'nr', text: i + 1 }), h('span', {}, h('b', { text: x.title }), h('small', { text: sub(x) })), starRow(st)));
    }))]);
  }
  function reward(key, st) { var p = Store.player(); p.puz[key] = Math.max(p.puz[key] || 0, st); var got = award(p); Store.save(); return got; }

  // Watch a famous game and write down every move of it.
  SCREENS.writing = function () {
    practiceList('Write the moves', 'Watch a famous game and write every move, as in a tournament.', PRACTICE.GAMES, 'w:', 'scribe', function (x) { var half = Store.player().sheets[x.id]; return half ? 'Carry on at move ' + (Math.floor(half.at / 2) + 1) : x.sub + ', ' + Math.ceil(x.moves.split(' ').length / 2) + ' moves'; });
  };
  var KEYS = ['K', 'Q', 'R', 'B', 'N', 'x', '<', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', '1', '2', '3', '4', '5', '6', '7', '8', '+', '#', '=', 'O-O', 'O-O-O'];
  var KEY_NAMES = { K: 'K, king', Q: 'Q, queen', R: 'R, rook', B: 'B, bishop', N: 'N, knight', x: 'x, takes', '<': 'Rub out', '+': 'plus, check', '#': 'checkmate', '=': 'equals, new piece', 'O-O': 'Castle, short side', 'O-O-O': 'Castle, long side' };
  /* Compares what was written with the move. ok: right or good enough; say: what to tell the child. */
  function readMove(t, pos, m) {
    var want = pos.san(m), bare = function (s) { return s.replace(/[+#=]/g, ''); }, a = bare(t), w = bare(want), k = Math.abs(pos.b[C.mFrom(m)]), nm = Pieces.NAMES[k];
    var end = want.slice(-1), mine = t.slice(-1), cap = pos.isCapture(m);
    if (!a) return { say: 'Write the move with the keys below.', empty: true };
    if (t === want) return { ok: true, say: '' };
    if (a === w) return { ok: true, say: /[+#]/.test(mine) && !/[+#]/.test(end) ? 'Right! But it is not check, so leave out the ' + mine + ': ' + want : end === '#' ? 'Right! And # at the end means checkmate: ' + want : end === '+' && mine === '#' ? 'Right! But it is check, not checkmate: ' + want : end === '+' && mine !== '+' ? 'Right! And + at the end means check: ' + want : 'Right! In full: ' + want };
    if (!cap && a.indexOf('x') > 0 && a.replace('x', '') === w) return { say: 'Nothing was taken, so leave out the x.' };
    if (w.indexOf('x') > 0 && a === w.replace('x', '')) return { ok: true, say: 'Right! Most players add an x for taking: ' + want };
    if (m & C.F_CASTLE) return { say: /^O/.test(a) ? 'It is castling, but to the other side.' : 'King and rook moved together. That is castling.' };
    if (/^O/.test(a)) return { say: 'That was not castling. Only the ' + nm + ' moved.' };
    var letter = /^[KQRBN]/.test(a) ? a.charAt(0) : '', to = (a.match(/[a-h][1-8]/g) || []).pop(), goal = C.sqName(C.mTo(m)), from = C.sqName(C.mFrom(m));
    if (k === 3 && /^b/.test(a)) return { say: 'For the bishop, use the big B. The small b is part of a square.' };
    if (letter !== (k === 1 ? '' : ' PNBRQK'.charAt(k + 0))) return { say: k === 1 ? 'That was a pawn. A pawn has no letter.' : 'It was the ' + nm + '. Its letter is ' + ' PNBRQK'.charAt(k) + '.' };
    if (!to) return { say: /[1-8]x?[a-h]/.test(a) ? 'First the letter of the square, then the number.' : 'Where did it land? Write the letter and the number of the square.' };
    if (to !== goal) return { say: 'Look again where it landed.' };
    if (k > 1 && /[QRBN]$/.test(a)) return { say: 'Only a pawn becomes a new piece. Leave that out.' };
    if (k === 1) {
      var got = C.mPromo(m), last = (/[QRBN]$/.exec(a) || [''])[0], neu = ' PNBRQK'.charAt(got);
      if (got && !last) return { say: 'The pawn became a new piece. Add its letter at the end.' };
      if (got && last !== neu) return { say: 'The pawn became a ' + Pieces.NAMES[got] + '. Its letter is ' + neu + '.' };
      if (!got && last) return { say: 'It is still a pawn. Leave out the last letter.' };
      if (a.replace(/[xQRBN]/g, '').slice(0, -2) === from) return { ok: true, say: 'Right! The short way is ' + want };
      return { say: cap ? 'When a pawn takes, begin with the letter it came from, then x.' : 'This pawn did not take anything. The square is enough.' };
    }
    // More than needed about where it came from is allowed.
    var extra = a.slice(1).replace('x', '').slice(0, -2), need = w.slice(1).replace('x', '').slice(0, -2);
    if (extra === from || (!need && extra && from.indexOf(extra) >= 0)) return { ok: true, say: 'Right! The short way is ' + want };
    if (need) return { say: 'Two pieces like this can go there. After its letter, add the ' + (/^[a-h]$/.test(need) ? 'letter' : /^[1-8]$/.test(need) ? 'number' : 'square') + ' it came from.' };
    return { say: cap ? 'Almost! It is letter, x, square.' : a.indexOf('x') > 0 ? 'Nothing was taken. Letter and square are enough.' : 'Letter and square are enough.' };
  }
  SCREENS.scribe = function (i, written) {
    var z = PRACTICE.GAMES[i], p = Store.player(), all = new G(C.START_FEN), sans = z.moves.split(' '), n = sans.length, at = 0, miss = 0, wrong = 0, text = '', stale = false, busy = false, over = false, token = 0, unfit, pos, was;
    sans.forEach(function (s) { all.play(all.pos.fromSan(s)); });
    var half = p.sheets[z.id];
    if (half && half.at < n) { at = half.at; miss = half.miss; }
    var body = screen(z.title, 'play'); body.className = 'stage write';
    var host = h('div', { cls: 'host' }), say = h('div', { cls: 'say', 'aria-live': 'polite' }), moves = h('div', { cls: 'moves always', 'aria-label': 'Your score sheet' }), field = h('div', { cls: 'field', role: 'status', 'aria-label': 'Your move' });
    var ok = btn('OK', 'green', enter), more = h('div', { cls: 'btns' });
    var pad = h('div', { cls: 'pad', role: 'group', 'aria-label': 'Keys' }, KEYS.map(function (k) {
      return h('button', { type: 'button', cls: 'key' + (/^[KQRBN]$/.test(k) ? ' piece' : /^[a-h]$/.test(k) ? ' file' : /^[1-8]$/.test(k) ? ' rank' : '') + (k === '<' || k === 'O-O' ? ' two' : k === 'O-O-O' ? ' three' : ''), 'data-k': k, 'aria-label': KEY_NAMES[k] || k, on: function () { FX.play('tap'); type(k); } }, k === '<' ? icon('undo') : k);
    }));
    var again = tool('Again', 'again', function () { if (busy || over) return; FX.play('tap'); play(); });
    add(body, [host, h('div', { cls: 'panel' }, say, moves, h('div', { cls: 'line' }, again, field, ok), pad, more)]);
    var board = newBoard(host, {});
    board.lock(true); edged(board);
    unfit = fitted(host, board, 26);
    // A wrong answer stays to be looked at, until the next key: that begins a new one, or rubs out its end.
    function type(k) {
      if (busy || over) return;
      if (stale && k !== '<') text = '';
      stale = false;
      if (k === '<') text = /^O/.test(text) ? '' : text.slice(0, -1);
      else if (k.charAt(0) === 'O') text = k;
      else if (text.length < 7) text = (/^O/.test(text) && !/[+#]/.test(k) ? '' : text) + k;
      write();
    }
    function write() { field.textContent = text; field.classList.toggle('blank', !text); field.classList.toggle('wrong', stale); }
    // Show the move on the board: first where the piece stood, then where it went.
    function play() {
      var tk = ++token, m = all.moves[at], prev = at ? all.moves[at - 1] : 0;
      busy = true;
      was = new C.Position(C.START_FEN); for (var j = 0; j < at; j++) was.make(all.moves[j]);
      pos = new C.Position(was.fen()); pos.make(m);
      board.drawArrows([]); board.show(was.b); board.mark({ last: prev ? [C.mFrom(prev), C.mTo(prev)] : [], check: [] });
      setTimeout(function () {
        if (tk !== token) return;
        FX.play(was.isCapture(m) ? 'take' : 'move');
        board.show(pos.b); board.mark({ last: [C.mFrom(m), C.mTo(m)], check: pos.inCheck() ? [pos.turn === 1 ? pos.wk : pos.bk] : [] }); board.drawArrows([[C.mFrom(m), C.mTo(m)]]);
        busy = false;
      }, S.motion ? 650 : 250);
    }
    function ask(first) {
      text = ''; stale = false; wrong = 0; write(); list(); play();
      say.textContent = first ? (at ? 'Welcome back! ' : z.white + ' is White. ') + 'Write down the move you see.' : 'Move ' + (Math.floor(at / 2) + 1) + ', ' + (at % 2 ? 'Dark' : 'White') + '. What was played?';
    }
    function list() {
      moves.innerHTML = '';
      for (var j = 0; j < at; j++) { if (j % 2 === 0) add(moves, h('span', { cls: 'no', text: j / 2 + 1 + '.' })); add(moves, h('span', { cls: 'mv' + (j === at - 1 ? ' on' : ''), text: all.sans[j] })); }
      if (!at) add(moves, h('span', { cls: 'mv', text: 'Your score sheet starts here.' }));
      moves.scrollLeft = moves.scrollWidth;
    }
    function enter() {
      if (busy || over || stale) return;
      var r = readMove(text, was, all.moves[at]), tk;
      if (!r.ok) {
        FX.play('no'); say.textContent = r.say;
        if (r.empty) return;
        if (!wrong++) miss++;
        if (wrong > 2) say.textContent = 'It is written ' + all.sans[at] + '. Now you!';
        stale = true; write();
        return;
      }
      at++; busy = true; tk = ++token; FX.play('good');
      p.sheets[z.id] = { at: at, miss: miss };
      if (at === n) return done();
      Store.save();
      if (r.say) say.textContent = r.say + '.'; else say.textContent = 'Right!';
      list();
      setTimeout(function () { if (tk === token) ask(); }, r.say ? 1900 : 450);
    }
    function done() {
      var st = miss < 2 ? 3 : miss < 5 ? 2 : 1, got;
      delete p.sheets[z.id]; got = reward('w:' + z.id, st);
      keep(true); finished(); if (st === 3) FX.confetti(); FX.play('win');
      modal({ title: 'Whole game written!', cls: 'end', top: h('div', { cls: 'endface' }, starRow(st)), text: z.story, body: [st < 3 && h('p', { text: 'Slips: ' + miss + '. With none or one you get three stars.' }), badgeLine(got)], buttons: [['OK', 'orange']] });
    }
    function finished() {
      over = true; busy = false; list();
      ok.disabled = again.disabled = true; pad.style.display = 'none';
      say.textContent = z.story;
      add(more, [btn('Score sheet', 'plain', sheet), i < PRACTICE.GAMES.length - 1 ? btn('Next game', 'orange', function () { go('scribe', i + 1, true); }, 'next') : btn('Finish', 'orange', function () { back(); }, 'check')]);
    }
    function sheet() { go('sheet', { start: C.START_FEN, moves: all.uciMoves(), names: { w: z.white, b: z.black }, result: '1-0', sub: z.sub }); }
    // On a computer the keyboard works too.
    function key(e) {
      if (modals.length || over || e.ctrlKey || e.altKey || e.metaKey) return;
      var k = e.key, t = e.target;
      if (k === 'Enter' && t.tagName === 'BUTTON' && !pad.contains(t) && t !== ok) return;
      if (k === 'Enter') enter(); else if (k === 'Backspace') type('<'); else if (/^[KQRBNa-h1-8x+#=]$/.test(k)) type(k);
      else if (/^[Oo0]$/.test(k) && !busy) { text = text === 'O-O' ? 'O-O-O' : 'O-O'; stale = false; write(); } else return;
      e.preventDefault(); e.stopPropagation();
    }
    document.addEventListener('keydown', key, true);
    leave = function () { token++; unfit(); document.removeEventListener('keydown', key, true); };
    view = { board: board, state: function () { return { at: at, of: n, want: all.sans[at], text: text, stale: stale, busy: busy, miss: miss, over: over }; } };
    // Back from the score sheet: the game stays written.
    if (written) { at = n; board.show(all.pos.b, true); board.mark({ last: [C.mFrom(all.moves[n - 1]), C.mTo(all.moves[n - 1])], check: [all.pos.turn === 1 ? all.pos.wk : all.pos.bk] }); return finished(); }
    board.show(new C.Position(C.START_FEN).b, true);
    ask(true);
  };

  // A finished game as it should stand on paper.
  SCREENS.sheet = function (rec) {
    var b = screen('Score sheet'), g = new G(rec.start, rec.moves), p0 = new C.Position(rec.start), n = p0.full, list = g.sans.slice(), rows = [];
    if (p0.turn === -1) list.unshift('...');
    for (var i = 0; i < list.length; i += 2) rows.push(h('div', { cls: 'ln' }, h('span', { cls: 'no', text: n++ }), h('span', { text: list[i] }), h('span', { text: list[i + 1] || '' })));
    add(b, [h('div', { cls: 'names' }, h('p', {}, pieceEl(6), h('b', { text: rec.names.w })), h('p', {}, pieceEl(-6), h('b', { text: rec.names.b })), h('small', { text: [rec.sub || niceDate(rec.date), String(rec.result || '').replace(/1\/2/g, '½')].filter(Boolean).join(', ') })),
      rows.length ? h('div', { cls: 'sheet' }, rows) : h('p', { cls: 'empty', text: 'No moves were played.' }),
      h('p', { cls: 'about', text: 'K king, Q queen, R rook, B bishop, N knight. x takes, + check, # checkmate, O-O castling.' })]);
  };

  // ---- endgames, played out against the strongest friend ----
  var AIMS = { queen: 'Bring a pawn home.', mate: 'Give checkmate.', take: 'Win the last pawn.', draw: 'Hold on for ' + PRACTICE.HOLD + ' moves.' };
  SCREENS.endings = function () {
    practiceList('Endgames', 'Few pieces, and every move counts. Elephant plays against you.', PRACTICE.ENDINGS, 'e:', 'ending', function (x) { return (x.goal === 'draw' ? 'Save the draw. ' : 'You can win. ') + AIMS[x.goal]; });
  };
  SCREENS.ending = function (i) {
    var z = PRACTICE.ENDINGS[i], g, me = new C.Position(z.fen).turn, token = 0, busy = false, over = false, won = false, miss = 0, help = 0, count = 0, first = 0, unfit, LOST = -300, EVEN = -190, GONE = 120, SURE = 300;
    var body = screen(z.title, 'play'); body.className = 'stage';
    var host = h('div', { cls: 'host' }), say = h('div', { cls: 'say big', 'aria-live': 'polite' }), more = h('div', { cls: 'btns' }), bh = tool('Hint', 'hint', hint), bu = tool('Take back', 'undo', takeBack), br = tool('Start again', 'again', function () { FX.play('tap'); reset(); });
    add(body, [host, h('div', { cls: 'panel' }, say, h('div', { cls: 'tools' }, bh, bu, br), more)]);
    var board = newBoard(host, { flip: me === -1, canPick: function (s) { return !busy && !over && g.pos.turn === me && g.pos.b[s] * me > 0; },
      targets: function (s) { var seen = {}, o = []; g.pos.legal().forEach(function (m) { if (C.mFrom(m) === s && !seen[C.mTo(m)]) { seen[C.mTo(m)] = 1; o.push({ to: C.mTo(m), cap: g.pos.isCapture(m) }); } }); return o; },
      onMove: function (f, t) { chooseMove(g.pos, f, t, mine, function () { show(true); }, true); } });
    unfit = fitted(host, board);
    function show(still) {
      var m = g.moves[g.moves.length - 1], pos = g.pos;
      board.deselect(); board.show(pos.b, still); board.drawArrows([]);
      board.mark({ last: m ? [C.mFrom(m), C.mTo(m)] : [], check: pos.inCheck() ? [pos.turn === 1 ? pos.wk : pos.bk] : [], hint: [] });
      bh.disabled = over || busy; bu.disabled = won || !g.moves.length;
    }
    function reset() {
      token++; Engine.cancel(); g = new G(z.fen); busy = over = won = false; miss = help = count = 0; first = army(); more.innerHTML = '';
      show(); say.textContent = (me === 1 ? 'You are white. ' : 'You are dark. ') + z.text + ' ' + AIMS[z.goal];
    }
    function turnText() {
      return z.goal === 'draw' ? count < PRACTICE.HOLD ? 'Move ' + (count + 1) + ' of ' + PRACTICE.HOLD + '. Hold on!' : 'Nearly there. Hold on a little longer!' : g.pos.inCheck() ? 'Check! Your move.' : 'Your move. ' + AIMS[z.goal];
    }
    function sound(m) { FX.play(m.check ? 'check' : m.captured ? 'take' : 'move'); FX.buzz('tap'); }
    function mine(m) {
      if (busy || over) return;
      var tk = ++token, info, before = g.pos.fen();
      busy = true; info = g.play(m); count++;
      show(); sound(info);
      if (judge(true)) return;
      say.textContent = 'Elephant is thinking...';
      // King and pawn against king is known for certain, so a slip can be shown at once.
      Engine.ask({ cmd: 'slip', fen: before, move: C.uci(m), want: z.goal === 'draw' ? 0 : 1 }, function (r) {
        if (tk !== token) return;
        // Nothing better was left: the mistake lies further back.
        if (r === 2) return lose(z.goal === 'draw' ? 'Now the pawn gets through. The slip came earlier.' : 'Now it is only a draw. The slip came earlier.');
        if (r === 1) {
          miss++; FX.play('no'); say.textContent = z.goal === 'draw' ? 'Now the pawn would get through. Look again!' : 'Now it would only be a draw. Look again!';
          setTimeout(function () { if (tk !== token) return; g.undo(); count--; busy = false; show(); }, 1700);
          return;
        }
        var t0 = Date.now();
        Engine.ask({ cmd: 'move', fen: z.fen, moves: g.uciMoves(), level: 9, timeMs: 700 }, function (a) {
          setTimeout(function () {
            if (tk !== token) return;
            var u = a && g.pos.findUci(a.uci);
            info = g.play(u || g.pos.legal()[0]); busy = false; show(); sound(info);
            if (!judge(false, a ? -a.score : 0)) say.textContent = turnText();
          }, Math.max(0, 500 - (Date.now() - t0)));
        });
      });
    }
    function has(side, t) { for (var s = 0; s < 128; s++) if (!(s & 0x88) && g.pos.b[s] === side * t) return true; return false; }
    // How many points of pieces (pawns aside) the other side is ahead.
    function behind() { var n = 0; for (var s = 0; s < 128; s++) if (!(s & 0x88) && Math.abs(g.pos.b[s]) > 1) n -= PTS[Math.abs(g.pos.b[s])] * (g.pos.b[s] > 0 ? me : -me); return n; }
    // Can the child take something at once, so that `test` holds again?
    function rescue(test) { return g.pos.legal().some(function (m) { if (!g.pos.isCapture(m)) return false; g.pos.make(m); var x = test(); g.pos.unmake(m); return x; }); }
    function gone(test) { return !test() && !rescue(test); }
    /* Is it decided? `mover`: the child has just moved, so the answer to it is still to come. Otherwise `score` is what the engine
     * makes of the child's position. Measured against exact tables: in won endings it is above 240, in drawn ones below 40, and a
     * lost one is below LOST. Only rook against rook and pawn has scores in between (see wall()). The score that comes with a move is
     * no use when that move was forced or repeats a position, so before a verdict the position is looked at once more (`clean`). */
    function judge(mover, score, clean) {
      var o = g.outcome(), pawn = function () { return has(me, 1); }, theirs = has(-me, 1), level = function () { return behind() < 4; }, ahead = function () { return behind() <= -5; };
      if (o && o.winner === me) return win(true);
      if (o && o.winner) return lose('Checkmate.');
      if (o) return z.goal === 'draw' ? win() : lose(REASON[o.reason]);
      if (z.goal === 'draw') {
        if (mover ? !level() : gone(level)) return lose(has(-me, 5) ? 'The pawn became a queen.' : 'Your rook is gone.');
        if (mover) return false;
        if (score < LOST) return clean ? lose('Now the pawn gets through.') : lookAgain();
        if (theirs && count < PRACTICE.HOLD) return false;
        if (wall() || !has(me, 4)) return win();
        return score <= EVEN ? false : clean ? win() : lookAgain();
      }
      if (mover) return false;
      if (z.goal === 'take') {
        if (gone(function () { return has(me, 5); })) return lose('Your queen is gone.');
        if (!theirs && !has(-me, 5)) return win();
        return score >= GONE ? false : !clean ? lookAgain() : lose(has(-me, 5) ? 'The pawn became a queen.' : 'Now the pawn cannot be stopped any more.');
      }
      if (z.goal === 'queen') {
        var home = has(me, 5) || army() >= first + 5; // a pawn became a queen or a rook
        if (behind() <= -5 && !theirs && behind() === -army()) return win(); // a lone king is left
        if (home && score >= SURE) return clean ? win() : lookAgain();
        if (!pawn() && !home && gone(ahead)) return lose(army() > first ? 'That new piece is not enough to win.' : 'Your pawn is gone.');
        if (score < GONE && men() !== 3) return clean ? lose(has(-me, 5) ? 'The other pawn became a queen.' : 'Now it cannot be won any more.') : lookAgain();
      }
      return false;
    }
    function lookAgain() {
      var tk = token;
      busy = true;
      Engine.ask({ cmd: 'best', fen: g.pos.fen(), moves: [], timeMs: 1200, sharp: true }, function (r) {
        if (tk !== token) return;
        busy = false;
        // A shallow look, on a slow phone, proves nothing: then the game simply goes on.
        if (!r || (r.depth < 10 && Math.abs(r.score) < ChessAI.MATE_ZONE) || !judge(false, r.score, true)) { say.textContent = turnText(); show(true); }
      });
      return true;
    }
    // Points of the child's own pieces, pawns aside.
    function army() { for (var s = 0, n = 0; s < 128; s++) if (!(s & 0x88) && g.pos.b[s] * me > 1) n += PTS[g.pos.b[s] * me]; return n; }
    // Three men left are king and pawn against king, and that is judged exactly, move by move.
    function men() { for (var s = 0, n = 0; s < 128; s++) if (!(s & 0x88) && g.pos.b[s]) n++; return n; }
    // Rook against rook and pawn: a draw for certain while his pawn and king have not come further than this.
    function wall() {
      var p = -1, k = -1, row = function (s) { return me === -1 ? (s >> 4) + 1 : 8 - (s >> 4); };
      for (var s = 0; s < 128; s++) if (!(s & 0x88)) { if (g.pos.b[s] === -me) p = s; if (g.pos.b[s] === -6 * me) k = s; }
      return p >= 0 && has(me, 4) && row(p) <= 6 && row(k) <= 5 && !g.pos.inCheck();
    }
    function lose(why) {
      over = true; busy = false; token++; show(true); FX.play('lose'); say.textContent = why + ' Take back a move or two, or start again.';
      return true;
    }
    function win(mate) {
      var st = clamp(3 - (miss ? 1 : 0) - (help > 1 ? 2 : help), 1, 3), got = reward('e:' + z.id, st);
      over = won = true; busy = false; token++; show(true);
      say.textContent = z.goal === 'draw' ? 'You saved the draw! That is half a point.' : mate ? 'Checkmate! Well done!' : z.goal === 'take' ? 'The pawn is gone, and your queen wins.' : 'You made it! The rest is easy.';
      add(say, starRow(st)); more.innerHTML = '';
      add(more, [badgeLine(got), i < PRACTICE.ENDINGS.length - 1 ? btn('Next endgame', 'orange', function () { go('ending', i + 1, true); }, 'next') : btn('That was the last one', 'orange', function () { back(); }, 'check')]);
      FX.play('good'); if (st === 3) FX.confetti();
      return true;
    }
    function takeBack() {
      if (won || !g.moves.length) return;
      token++; Engine.cancel(); FX.play('move');
      g.undo(); while (g.pos.turn !== me && g.moves.length) g.undo();
      count = Math.ceil(g.moves.length / 2); miss++; busy = over = false;
      show(); say.textContent = turnText();
    }
    function hint() {
      if (busy || over) return;
      var tk = ++token, marked = board.marks.hint && board.marks.hint.length;
      FX.play('tap'); say.textContent = 'Let me look...'; busy = true;
      Engine.ask({ cmd: 'guide', fen: z.fen, moves: g.uciMoves(), timeMs: 1200 }, function (r) {
        if (tk !== token) return;
        busy = false; if (!r) return;
        var f = sq(r.uci.slice(0, 2)), t = sq(r.uci.slice(2, 4));
        if (marked) { help = 2; board.mark({ hint: [f] }); board.drawArrows([[f, t]]); say.textContent = 'Here it is. Can you see why?'; }
        else { help = Math.max(help, 1); board.mark({ hint: [f] }); say.textContent = 'Use this ' + Pieces.NAMES[Math.abs(g.pos.b[f])] + '. Tap Hint again to see where.'; }
      });
    }
    leave = function () { token++; Engine.cancel(); unfit(); };
    reset();
    view = { board: board, state: function () { return { over: over, won: won, busy: busy, fen: g.pos.fen(), moves: g.uciMoves(), miss: miss, help: help, count: count }; } };
  };

  // ---- lessons ----
  SCREENS.learn = function () {
    var p = Store.player(), b = screen('Learn');
    add(b, h('div', { cls: 'list' }, LESSONS.map(function (l, i) {
      return h('div', { cls: 'row' }, h('button', { type: 'button', cls: 'main', on: function () { FX.play('tap'); go('lesson', i); } }, pieceEl(l.piece, 'em'), h('span', {}, h('b', { text: (i + 1) + '. ' + l.title }), h('small', { text: p.les[l.id] ? 'Done' : l.steps.length + ' steps' })), p.les[l.id] && h('span', { cls: 'tick' }, icon('check'))));
    })));
  };
  SCREENS.lesson = function (idx) {
    var L = LESSONS[idx], p = Store.player(), n = 0, st, pos, hero, stars, token = 0, unfit, ok = false, tries = 0, seen = -1;
    var body = screen(L.title, 'play');
    body.className = 'stage';
    var dots = h('div', { cls: 'steps', 'aria-hidden': 'true' }, L.steps.map(function () { return h('i'); })), host = h('div', { cls: 'host' }), say = h('div', { cls: 'say big', 'aria-live': 'polite' }), more = h('div', { cls: 'btns' });
    add(body, [host, h('div', { cls: 'panel' }, dots, say, more)]);
    var board = newBoard(host, { canPick: function (s) { return !ok && !lostWay && playable() && (hero == null || s === hero) && pos.b[s] * pos.turn > 0; },
      targets: function (s) { var seen = {}, o = []; pos.legal().forEach(function (m) { if (C.mFrom(m) === s && !seen[C.mTo(m)]) { seen[C.mTo(m)] = 1; o.push({ to: C.mTo(m), cap: pos.isCapture(m) }); } }); return o; },
      onMove: function (f, t) { chooseMove(pos, f, t, played, function () { board.show(pos.b, true); }, true); } });
    unfit = fitted(host, board);
    var lostWay = false; // the pawn can no longer reach what it has to
    function playable() { return st.t !== 'info' && st.t !== 'quiz'; }
    function load() {
      token++; ok = lostWay = false; st = L.steps[n]; more.innerHTML = ''; changed = Date.now();
      if (seen !== n) { seen = n; tries = 0; }
      board.deselect();
      var k0 = n;
      while (k0 > 0 && !L.steps[k0].fen) k0--;
      pos = new C.Position(L.steps[k0].fen || C.START_FEN);
      hero = st.hero ? sq(st.hero) : null;
      stars = (st.stars || []).map(sq);
      board.setFlip(playable() && pos.turn === -1);
      board.show(pos.b); board.clearMarks();
      board.mark({ star: stars, glow: (st.glow || []).map(sq), check: st.t === 'move' && pos.inCheck() ? [pos.turn === 1 ? pos.wk : pos.bk] : [] });
      board.drawArrows((st.arrows || []).map(function (a) { return [sq(a[0]), sq(a[1])]; }));
      say.textContent = st.text;
      if (tries > 1) help();
      [].forEach.call(dots.children, function (d, i) { d.className = i < n ? 'done' : i === n ? 'on' : ''; });
      if (st.t === 'info') add(more, [n > 0 && btn('Back', 'plain', function () { n--; load(); }), btn(n === L.steps.length - 1 ? 'Finish' : 'Next', 'orange', nextStep, 'next')]);
      else if (st.t === 'quiz') add(more, st.q.map(function (q, i) { return btn(q, 'plain', function () { answer(i); }); }));
      else add(more, btn('Start again', 'plain', load, 'again'));
    }
    // After two wrong tries show the piece, after three the whole move.
    function help() {
      var m = pos.legal().filter(fits)[0];
      if (!m) return;
      board.mark({ hint: [C.mFrom(m)] });
      if (tries > 2) board.drawArrows([[C.mFrom(m), C.mTo(m)]]);
      say.textContent = st.text + (tries > 2 ? ' Follow the arrow.' : ' Use the blue piece.');
    }
    function fits(m) {
      if (st.t === 'move') return st.any || st.ok.indexOf(C.uci(m)) >= 0;
      pos.make(m); var good = st.goal === 'mate' ? pos.isMate() : pos.inCheck(); pos.unmake(m);
      return good;
    }
    function heroStart() { return C.pieceChar(new C.Position(st.fen).b[sq(st.hero)]); }
    // Can the pawn still do it? Tries every way forward.
    function ahead(ps, at, goals) {
      if (!goals.length) return true;
      if ((at >> 4) === 7) return false;
      return ps.legal().some(function (m) {
        var to = C.mTo(m), q;
        if (C.mFrom(m) !== at) return false;
        ps.make(m); q = whiteAgain(ps); ps.unmake(m);
        return ahead(q, to, goals.filter(function (s) { return s !== to; }));
      });
    }
    function goals() { var o = stars.slice(); for (var s = 0; s < 128; s++) if (!(s & 0x88) && pos.b[s] < 0) o.push(s); return o; }
    // The learner keeps moving; nobody answers.
    function whiteAgain(ps) { var f = ps.fen().split(' '); f[1] = 'w'; f[3] = '-'; return new C.Position(f.join(' ')); }
    function answer(i) {
      if (i === st.a) return pass('That is right!');
      FX.play('no'); say.textContent = 'Not quite. ' + st.text;
    }
    function pass(t) {
      ok = true; FX.play('good'); say.textContent = t || 'Well done!'; more.innerHTML = '';
      add(more, btn(n === L.steps.length - 1 ? 'Finish' : 'Next', 'orange', nextStep, 'next'));
    }
    function played(m) {
      var tk = ++token, u = C.uci(m), cap = pos.isCapture(m), good, why;
      if (st.t === 'stars' || st.t === 'eat') {
        pos.make(m); hero = C.mTo(m);
        pos = whiteAgain(pos);
        board.show(pos.b); FX.play(cap ? 'take' : 'move');
        if (st.t === 'stars') { var k = stars.indexOf(hero); if (k >= 0) { stars.splice(k, 1); FX.play('star'); } board.mark({ star: stars }); if (!stars.length) pass(); }
        else if (!pos.b.some(function (x) { return x < 0; })) pass();
        if (!ok && st.hero && /^P$/.test(heroStart()) && !ahead(pos, hero, goals())) { lostWay = true; say.textContent = 'Oops, the pawn went past, and pawns cannot go back. Tap Start again.'; FX.play('no'); }
        return;
      }
      good = fits(m); why = st.no && st.no[u];
      pos.make(m); board.show(pos.b); board.mark({ last: [C.mFrom(m), C.mTo(m)], check: pos.inCheck() ? [pos.turn === 1 ? pos.wk : pos.bk] : [] });
      FX.play(cap ? 'take' : 'move');
      if (good) return pass(st.done);
      var stale = !pos.inCheck() && !pos.hasLegal();
      say.textContent = why || (stale ? 'That is stalemate, a draw. Try again!' : 'Not that one. Try again!'); FX.play('no'); ok = true; tries++;
      setTimeout(function () { if (tk !== token) return; load(); }, why ? 3000 : 1100);
    }
    function nextStep() {
      if (n < L.steps.length - 1) { n++; load(); return; }
      var isNew = !p.les[L.id]; p.les[L.id] = 1;
      var got = award(p); Store.save(); FX.play('win'); FX.confetti();
      var bs = [['More lessons', 'plain', function () { back(); }]];
      if (idx < LESSONS.length - 1) bs.unshift(['Next lesson', 'orange', function () { go('lesson', idx + 1, true); }, 'next']);
      modal({ title: 'Lesson finished!', cls: 'end', text: isNew ? 'You earned three stars.' : 'Nice practice.', top: h('div', { cls: 'endface' }, starRow(3)), body: badgeLine(got), buttons: bs, onBack: function () { back(); } });
    }
    leave = function () { token++; unfit(); };
    view = { board: board, state: function () { return { step: n, ok: ok, fen: pos.fen(), stars: stars.slice(), kind: st.t }; } };
    load();
  };

  // ---- stars ----
  SCREENS.stars = function () {
    var p = Store.player(), b = screen('Your stars'), done = Object.keys(p.les).length;
    function row(em, name, sub, n, to, arg) {
      return h('div', { cls: 'row' }, h('button', { type: 'button', cls: 'main', on: function () { FX.play('tap'); go(to, arg); } }, h('span', { cls: 'em', text: em }), h('span', {}, h('b', { text: name }), h('small', { text: sub })), h('span', { cls: 'count', 'aria-label': n + ' stars' }, h('i', {}, '★'), String(n))));
    }
    var rows = [row('📗', 'Lessons', done + ' of ' + LESSONS.length + ' finished', done * 3, 'learn')].concat(SETS.map(function (s) {
      var got = 0, sum = 0;
      PUZZLES[s[0]].forEach(function (x, i) { var st = p.puz[s[0] + i] || 0; if (st) { got++; sum += st; } });
      return row(s[3], s[1], got + ' of ' + PUZZLES[s[0]].length + ' puzzles solved', sum, 'puzzleset', s[0]);
    })).concat([['📝', 'Writing games', 'w:', PRACTICE.GAMES, 'games written', 'writing'], ['🏁', 'Endgames', 'e:', PRACTICE.ENDINGS, 'finished', 'endings']].map(function (t) {
      return row(t[0], t[1], finished(p, t[2], t[3]) + ' of ' + t[3].length + ' ' + t[4], t[3].reduce(function (a, x) { return a + (p.puz[t[2] + x.id] || 0); }, 0), t[5]);
    }));
    add(b, [h('div', { cls: 'sums' }, h('div', {}, h('b', { text: '★ ' + Store.stars(p) }), h('span', { text: Store.stars(p) === 1 ? 'star so far' : 'stars so far' }))),
      h('div', { cls: 'list' }, rows),
      h('section', { cls: 'pick' }, h('h2', { text: 'How to get stars' }), h('p', { text: 'Finish a lesson: 3 stars.' }), h('p', { text: 'Solve a puzzle: up to 3 stars. A wrong move costs one star, and so does each hint. Tap Start again to try for all three.' }), h('p', { text: 'Write down a famous game or finish an endgame: up to 3 stars each.' }), h('p', { text: 'Winning games gives trophies instead.' })),
      btn('See my trophies', 'yellow wide', function () { go('trophies'); })]);
  };

  // ---- trophies ----
  SCREENS.trophies = function () {
    var p = Store.player(), b = screen('Trophies'), s = p.stats;
    add(b, [h('div', { cls: 'sums' }, [['Games', s.played + s.two], ['Wins', s.won], ['Draws', s.drawn], ['Stars', Store.stars(p)]].map(function (x) { return h('div', {}, h('b', { text: x[1] }), h('span', { text: x[0] })); })),
      s.two > 0 && h('p', { cls: 'about', text: 'Wins and draws are from games with animal friends.' }),
      h('div', { cls: 'badges' }, BADGES.map(function (x) { var on = p.badges[x[0]]; return h('div', { cls: 'badge' + (on ? ' on' : '') }, h('span', { cls: 'em', text: x[1], 'aria-hidden': 'true' }), h('b', { text: x[2] }), h('small', { text: on ? 'Won ' + niceDate(on) : x[3] })); }))]);
  };

  // ---- settings ----
  var THEMES = [['meadow', 'Meadow'], ['ocean', 'Ocean'], ['candy', 'Candy'], ['wood', 'Wood'], ['space', 'Space'], ['clear', 'High contrast']];
  SCREENS.settings = function () {
    var b = screen('Settings');
    function sw(key, name, sub) {
      var e = h('button', { type: 'button', cls: 'switch', role: 'switch', 'aria-checked': String(S[key]), on: function () { S[key] = !S[key]; e.setAttribute('aria-checked', String(S[key])); Store.save(); apply(); FX.play('tap'); } }, h('span', {}, h('b', { text: name }), sub && h('small', { text: sub })), h('i'));
      return e;
    }
    var demo = h('div', { cls: 'demo' }), board;
    function demoBoard() { demo.innerHTML = ''; board = newBoard(demo, {}); board.el.classList.add('nocoords'); board.lock(true); board.show(new C.Position('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5').b, true); board.size(176); }
    demoBoard();
    add(b, [demo,
      pickRow('Board', THEMES.map(function (t) { return [t[0], t[1], h('span', { cls: 'sw t-' + t[0] })]; }), S.theme, function (x) { S.theme = x; Store.save(); demoBoard(); }),
      pickRow('Pieces', Pieces.SETS.map(function (t) { return [t[0], t[1], h('span', { cls: 'pe', html: Pieces.svg(2, t[0]) })]; }), S.pieces, function (x) { S.pieces = x; Store.save(); demoBoard(); }),
      h('section', { cls: 'pick' }, h('h2', { text: 'Helpers' }), sw('dots', 'Show where pieces can go', 'Not in tournament games'), sw('oops', 'Oops helper', 'Asks "are you sure?" before a big mistake. Not with Lion, Dragon and Elephant, and not in tournament games'), sw('danger', 'Danger lights', 'Marks your pieces that could be lost. Not in tournament games'), sw('autoQueen', 'Always promote to a queen')),
      h('section', { cls: 'pick' }, h('h2', { text: 'Look and sound' }), sw('sound', 'Sounds'), !web && sw('buzz', 'Vibration'), sw('motion', 'Animations'), sw('coords', 'Letters and numbers on the board'), sw('night', 'Night colours'), !web && sw('awake', 'Keep the screen on while playing')),
      h('section', { cls: 'pick' }, h('h2', { text: 'For grown-ups' }), note(), h('p', { text: (web ?
          'It sends nothing anywhere. Players, stars and games are kept in this browser only: another browser or computer starts fresh, and clearing the browser or using a private window loses them.' :
          'So nothing can leave this phone.') + (web ? ' The only link, to its maker\'s page, needs a grown-up\'s answer first.' :
          ' It cannot look for updates either, so it reminds you once a month. The only links, to its maker\'s page and its website, need a grown-up\'s answer first.') }),
        btn('Erase everything', 'plain wide', function () { grownUp(function () { modal({ title: 'Erase everything?', text: 'All players, stars, trophies and games on this device will be gone. This cannot be undone.', buttons: [['Keep', 'green'], ['Erase', 'red', function () { Store.wipe(); boot(); }]] }); }); })), h('p', { cls: 'ver', text: edition('released ') })]);
  };

  // ---- start ----
  function boot() {
    Store.load(); S = Store.set(); apply();
    if (Store.player()) { start(); reminder(); } else { stack = [['player', null]]; draw(); }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { FX.pause(); if (Store.data()) Store.save(); } else if (Store.data()) { notices(); reminder(); } });
  // The second half of a double click must not press whatever has just appeared under the pointer.
  document.addEventListener('click', function (e) {
    if (e.detail > 1 && Date.now() - changed < 500 && !(e.target.closest && e.target.closest('.board'))) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  document.addEventListener('keydown', function (e) {
    var t = e.target, box = t.closest && t.closest('.box');
    if (e.key === 'Escape' && modals.length) { e.preventDefault(); back(); }
    if (e.key !== 'Enter' || e.isComposing || t.tagName !== 'INPUT') return;
    e.preventDefault();
    var all = (box || app).querySelectorAll(box ? '.btns .btn' : '[data-screen=player] .btn.orange');
    if (all.length) all[all.length - 1].click(); else t.blur();
  });
  Store.trouble = function () { setTimeout(notices, 0); };
  if (web) {
    guarded = !!(window.history && history.state === 1);
    window.addEventListener('popstate', function (e) { if (e.state === 1) { guarded = true; return; } guarded = false; back(); guard(); });
    window.addEventListener('storage', function (e) { if (e.key === Store.KEY && Store.data()) notices(); });
  }
  app.tabIndex = -1;
  window.KR = { back: back, go: go, home: home, view: function () { return view; }, screen: function () { return stack[stack.length - 1][0]; }, modals: function () { return modals.length; }, FRIENDS: FRIENDS, KINDS: KINDS, STARTS: STARTS, BADGES: BADGES, readMove: readMove, headStart: headStart, mirror: mirror, boot: boot };
  boot();
})();

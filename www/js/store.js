/* Players, progress and settings. Kept on this phone only. */
(function (root) {
  'use strict';
  // OLD_KEY: progress saved in a browser before the game got its present name. Moved over on the next save.
  var KEY = 'kadanarangam.v1', OLD_KEY = 'littleknights.v1', MAX_GAMES = 60, MAX_PLAYERS = 6, data = null, seen = null, works = true, other = false;
  var FACES = ['🦄', '🐯', '🐼', '🐸', '🐵', '🐙', '🐢', '🐬', '🐝', '🐷', '🐨', '🐮'];
  var SETTINGS = {
    sound: true, buzz: true, motion: true, night: false, theme: 'meadow', pieces: 'pals', dots: true, danger: false,
    oops: true, coords: true, autoQueen: false, awake: true, twoView: 'stay'
  };
  var ALLOWED = { theme: ['meadow', 'ocean', 'candy', 'wood', 'space', 'clear'], pieces: ['pals', 'classic', 'letters'], twoView: ['stay', 'flip', 'face'] };
  function read() {
    try { if (root.Native && root.Native.load) return root.Native.load(KEY); return root.localStorage.getItem(KEY) || root.localStorage.getItem(OLD_KEY); } catch (e) { return null; }
  }
  function write(s) {
    try { if (root.Native && root.Native.save) root.Native.save(KEY, s); else { root.localStorage.setItem(KEY, s); root.localStorage.removeItem(OLD_KEY); } seen = s; works = true; } catch (e) { works = false; }
    return works;
  }
  // Browser only: has another tab or window saved since we last did? Saving over it would wipe what was done there.
  function elsewhere() {
    if (!other && !(root.Native && root.Native.save)) try { var s = root.localStorage.getItem(KEY); other = s !== null && s !== seen; } catch (e) { /* storage is blocked */ }
    return other;
  }
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function level(n) { return Math.max(1, Math.min(ChessAI.LEVELS.length, num(n) || 1)); }
  function num(n) { return typeof n === 'number' && isFinite(n) && n >= 0 ? Math.floor(n) : 0; }
  function newPlayer(name, face) {
    return { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name: cleanName(name) || 'Player', face: FACES.indexOf(face) >= 0 ? face : FACES[0],
      puz: {}, les: {}, wins: {}, stats: { played: 0, won: 0, drawn: 0, lost: 0, two: 0 }, games: [], cur: null, badges: {}, sheets: {} };
  }
  function cleanName(n) { return String(n == null ? '' : n).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14); }
  function cleanGame(g, quick) {
    if (!isObj(g) || !Array.isArray(g.moves) || typeof g.start !== 'string' || (g.start !== ChessCore.START_FEN && ChessCore.validateFen(g.start))) return null;
    if (g.mode !== 'cpu' && g.mode !== 'two') return null;
    g.level = level(g.level);
    g.human = g.human === -1 ? -1 : 1;
    // Keep only moves that really can be played, so a damaged save still opens.
    g.moves = g.moves.filter(function (m) { return typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m); });
    if (!quick) g.moves = new ChessCore.Game(g.start, g.moves).uciMoves();
    if (typeof g.kind !== 'string') g.kind = 'normal';
    if (typeof g.base !== 'string') delete g.base;
    // Tournament rules, and what was touched: [own piece, piece to take], as squares, -1 for none.
    if (!g.rules) { delete g.rules; delete g.touch; }
    else { g.rules = 1; g.touch = [0, 1].map(function (i) { var s = Array.isArray(g.touch) ? g.touch[i] : -1; return typeof s === 'number' && s >= 0 && s < 128 && !(s & 0x88) ? Math.floor(s) : -1; }); }
    g.hints = num(g.hints); g.undos = num(g.undos); g.sure = num(g.sure);
    if (!isObj(g.names)) g.names = { w: 'White', b: 'Black' };
    g.names = { w: cleanName(g.names.w) || 'White', b: cleanName(g.names.b) || 'Black' };
    if (!isObj(g.clock) || !num(g.clock.base) || !isObj(g.left) || typeof g.left.w !== 'number' || typeof g.left.b !== 'number') { g.clock = null; g.left = null; }
    else g.clock.inc = num(g.clock.inc);
    return g;
  }
  function fix(d) {
    var out = { v: 1, active: '', players: [], set: {} };
    if (!isObj(d)) d = {};
    for (var k in SETTINGS) out.set[k] = isObj(d.set) && typeof d.set[k] === typeof SETTINGS[k] && (!ALLOWED[k] || ALLOWED[k].indexOf(d.set[k]) >= 0) ? d.set[k] : SETTINGS[k];
    (Array.isArray(d.players) ? d.players : []).slice(0, MAX_PLAYERS).forEach(function (p) {
      if (!isObj(p)) return;
      var q = newPlayer(p.name, p.face), k;
      if (typeof p.id === 'string' && p.id) q.id = p.id;
      if (isObj(p.puz)) for (k in p.puz) if (num(p.puz[k])) q.puz[k] = Math.min(3, num(p.puz[k]));
      if (isObj(p.les)) for (k in p.les) if (p.les[k]) q.les[k] = 1;
      if (isObj(p.wins)) for (k in p.wins) if (num(p.wins[k])) q.wins[k] = num(p.wins[k]);
      if (isObj(p.stats)) for (k in q.stats) q.stats[k] = num(p.stats[k]);
      if (isObj(p.badges)) for (k in p.badges) q.badges[k] = p.badges[k];
      if (isObj(p.sheets)) for (k in p.sheets) if (isObj(p.sheets[k]) && num(p.sheets[k].at)) q.sheets[k] = { at: num(p.sheets[k].at), miss: num(p.sheets[k].miss) };
      if (Array.isArray(p.games)) q.games = p.games.slice(0, MAX_GAMES).map(function (g) { return cleanGame(g, true); }).filter(Boolean);
      q.lastLevel = level(p.lastLevel);
      q.cur = cleanGame(p.cur);
      out.players.push(q);
    });
    out.active = out.players.some(function (p) { return p.id === d.active; }) ? d.active : out.players.length ? out.players[0].id : '';
    return out;
  }
  function load() {
    var raw = read(), d = null;
    try { d = raw ? JSON.parse(raw) : null; } catch (e) { d = null; }
    data = fix(d); seen = raw; other = false;
    return data;
  }
  function save() {
    var s = JSON.stringify(data);
    if (!elsewhere() && ((s === seen && works && !(root.Native && root.Native.save)) || write(s))) return true;
    if (root.Store.trouble) root.Store.trouble();
    return false;
  }
  function player() {
    for (var i = 0; i < data.players.length; i++) if (data.players[i].id === data.active) return data.players[i];
    return null;
  }
  function addPlayer(name, face) {
    if (data.players.length >= MAX_PLAYERS) return null;
    var p = newPlayer(name, face);
    data.players.push(p); data.active = p.id; save();
    return p;
  }
  function removePlayer(id) {
    data.players = data.players.filter(function (p) { return p.id !== id; });
    if (!player()) data.active = data.players.length ? data.players[0].id : '';
    save();
  }
  function stars(p) {
    var n = 0, k;
    for (k in p.puz) n += p.puz[k];
    for (k in p.les) n += 3;
    return n;
  }
  function addGame(p, g) { p.games.unshift(g); if (p.games.length > MAX_GAMES) p.games.length = MAX_GAMES; }

  root.Store = {
    KEY: KEY, elsewhere: elsewhere, works: function () { return works; }, FACES: FACES, MAX_PLAYERS: MAX_PLAYERS, load: load, save: save, player: player, addPlayer: addPlayer, removePlayer: removePlayer,
    stars: stars, addGame: addGame, cleanName: cleanName, data: function () { return data; }, set: function () { return data.set; },
    use: function (id) { data.active = id; save(); }, wipe: function () { data = fix(null); save(); }
  };
})(window);

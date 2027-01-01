/* Original piece artwork, drawn for this game. */
(function (root) {
  'use strict';
  var FOOT = '<rect x="21" y="78" width="58" height="14" rx="7"/>';
  var SHAPE = {
    1: '<circle cx="50" cy="33" r="17"/><path d="M36 52h28c5 0 5 8 0 8h-3c1 9 5 13 9 18H30c4-5 8-9 9-18h-3c-5 0-5-8 0-8z"/>' + FOOT,
    2: '<path d="M31 79C31 65 44 61 47 50C41 55 37 55 33 59C28 64 19 61 18 53C18 48 22 44 25 38C27 30 32 24 39 20L40 9L50 16C68 17 79 34 78 54C78 64 74 71 74 79Z"/>' + FOOT,
    3: '<circle cx="50" cy="13" r="6"/><path d="M50 18C67 29 72 42 65 54C63 58 60 60 60 60H40C40 60 37 58 35 54C28 42 33 29 50 18Z"/><path d="M39 60h22c5 0 5 7 0 7h-2c1 5 4 8 7 11H34c3-3 6-6 7-11h-2c-5 0-5-7 0-7z"/>' + FOOT,
    4: '<path d="M25 15h12v8h7v-8h12v8h7v-8h12v20c0 4-5 6-8 9l2 25 6 9H25l6-9 2-25c-3-3-8-5-8-9z"/>' + FOOT,
    5: '<path d="M20 33L31 68H69L80 33L65 46L60 23L50 42L40 23L35 46Z"/><circle cx="19" cy="29" r="6"/><circle cx="40" cy="19" r="6"/><circle cx="60" cy="19" r="6"/><circle cx="81" cy="29" r="6"/><path d="M31 67h38l3 12H28z"/>' + FOOT,
    6: '<path d="M46 4h8v7h7v8h-7v9h-8v-9h-7v-8h7z"/><path d="M50 31C58 23 79 25 79 42C79 54 70 59 68 68H32C30 59 21 54 21 42C21 25 42 23 50 31Z"/><path d="M32 67h36l3 12H29z"/>' + FOOT
  };
  var DETAIL = {
    1: '', 2: '<path d="M57 22C70 30 73 46 70 68"/>', 3: '<path d="M58 27L50 39"/>', 4: '<path d="M33 44H67"/>',
    5: '<path d="M33 68H67"/>', 6: '<path d="M34 68H66"/>'
  };
  // Where the face goes: x, y, distance between eyes.
  var FACE = { 1: [50, 32, 7], 3: [50, 46, 7], 4: [50, 54, 8], 5: [50, 55, 8], 6: [50, 45, 9] };
  var NAMES = { 1: 'pawn', 2: 'knight', 3: 'bishop', 4: 'rook', 5: 'queen', 6: 'king' };

  function eye(x, y, dark) {
    return dark ? '<circle cx="' + x + '" cy="' + y + '" r="4.6" fill="#fff"/><circle cx="' + x + '" cy="' + (y + 0.6) + '" r="2.4" fill="#1b1638"/>'
      : '<circle cx="' + x + '" cy="' + y + '" r="3.6" fill="#241c4d"/><circle cx="' + (x + 1.1) + '" cy="' + (y - 1.2) + '" r="1.2" fill="#fff"/>';
  }
  function face(t, dark) {
    var line = dark ? '#fff' : '#241c4d';
    if (t === 2) return eye(41, 35, dark) + '<path d="M22 54q5 4 9 0" fill="none" stroke="' + line + '" stroke-width="2.6" stroke-linecap="round"/><circle cx="48" cy="45" r="3.6" fill="#ff8fa8" opacity=".75"/>';
    var f = FACE[t], x = f[0], y = f[1], d = f[2];
    return eye(x - d, y, dark) + eye(x + d, y, dark) +
      '<path d="M' + (x - 4.5) + ' ' + (y + 6) + 'q4.5 5 9 0" fill="none" stroke="' + line + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="' + (x - d - 4) + '" cy="' + (y + 6) + '" r="2.8" fill="#ff8fa8" opacity=".75"/><circle cx="' + (x + d + 4) + '" cy="' + (y + 6) + '" r="2.8" fill="#ff8fa8" opacity=".75"/>';
  }

  /* piece: 1..6, negative for the dark side. set: pals, classic or letters. */
  function svg(piece, set) {
    var t = Math.abs(piece), dark = piece < 0;
    var fill = dark ? '#4a3f86' : '#ffffff', line = dark ? '#17112f' : '#2f2656', soft = dark ? '#8f83d6' : '#c9c3e6';
    var s = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g fill="' + fill + '" stroke="' + line +
      '" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' + SHAPE[t] + '</g><g fill="none" stroke="' + soft +
      '" stroke-width="4" stroke-linecap="round">' + DETAIL[t] + '</g>';
    if (set === 'pals') s += face(t, dark);
    else if (t === 2) s += eye(41, 35, dark);
    if (set === 'letters') s += '<circle cx="77" cy="76" r="17" fill="#ffd23f" stroke="' + line + '" stroke-width="4"/><text x="77" y="84" text-anchor="middle" font-size="23" font-weight="700" font-family="Fredoka,sans-serif" fill="#241c4d">' + ' PNBRQK'.charAt(t) + '</text>';
    return s + '</svg>';
  }
  root.Pieces = { svg: svg, NAMES: NAMES, SETS: [['pals', 'Pals'], ['classic', 'Classic'], ['letters', 'Letters']] };
})(window);

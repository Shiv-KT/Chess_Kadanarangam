/* Tournament practice: famous games to write down, and endgames to play out against the strongest friend.
 * Stars are kept by `id`, so an id must never change. New ones can go anywhere.
 *
 * GAMES    moves are in the usual short notation, as a child should write them.
 * ENDINGS  the child plays the side to move. goal:
 *   queen - bring a pawn home            mate - give checkmate
 *   take  - win the last pawn            draw - do not lose for HOLD moves
 */
(function (root, make) {
  var p = make();
  if (typeof module === 'object' && module.exports) module.exports = p; else root.PRACTICE = p;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    HOLD: 15,
    GAMES: [
      { id: 'legal', title: 'The brave queen', sub: 'Paris, about 1750', white: 'Sire de Legal', black: 'Saint Brie',
        moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
        story: 'White gave the queen away and mated with three small pieces. It is called Legal\'s mate.' },
      { id: 'reti', title: 'Double check', sub: 'Vienna, 1910', white: 'Reti', black: 'Tartakower',
        moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#',
        story: 'Rook and bishop gave check at the same time, so the king could only run, right into mate.' },
      { id: 'opera', title: 'The opera game', sub: 'Paris, 1858', white: 'Morphy', black: 'Two noblemen',
        moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
        story: 'Paul Morphy played this at the opera. Every white piece joined in, and that is why he won.' },
      { id: 'immortal', title: 'The immortal game', sub: 'London, 1851', white: 'Anderssen', black: 'Kieseritzky',
        moves: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
        story: 'Anderssen gave up both rooks and the queen, then mated with a bishop and two knights.' }
    ],
    ENDINGS: [
      { id: 'run', title: 'Run, pawn, run!', goal: 'queen', fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', text: 'Can the dark king still catch your pawn?' },
      { id: 'queen', title: 'Queen and king', goal: 'mate', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', text: 'Push the king to the edge with the queen, then bring your own king. Beware of stalemate!' },
      { id: 'rook', title: 'Rook and king', goal: 'mate', fen: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', text: 'The rook is a wall. Make his space smaller, with your king beside you.' },
      { id: 'lead', title: 'King first', goal: 'queen', fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', text: 'Do not push the pawn yet. The king walks in front and clears the way.' },
      { id: 'face', title: 'Face to face', goal: 'queen', fen: '8/4k3/8/3K4/4P3/8/8/8 w - - 0 1', text: 'Only one move wins. Stand face to face with the dark king, so that he has to step aside.' },
      { id: 'hold', title: 'Stop the pawn', goal: 'draw', fen: '8/8/4k3/8/4KP2/8/8/8 b - - 0 1', text: 'Stand in front of the pawn. If you must step back, step straight back.' },
      { id: 'corner', title: 'Run to the corner', goal: 'draw', fen: '8/3k4/1K6/P7/8/8/8/8 b - - 0 1', text: 'A pawn at the edge cannot win if your king gets into the corner in front of it.' },
      { id: 'break', title: 'Break through', goal: 'queen', fen: '8/ppp5/8/PPP5/7k/8/8/7K w - - 0 1', text: 'Three against three. Give some pawns away, so that one can run!' },
      { id: 'catch', title: 'Queen against pawn', goal: 'take', fen: 'Q7/6K1/8/8/8/2k5/3p4/8 w - - 0 1', text: 'Drive the dark king in front of his pawn. Each time he blocks it, bring your king one step closer.' },
      { id: 'bridge', title: 'Build a bridge', goal: 'queen', fen: '3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1', text: 'Your king must step out, but the rook will give checks. Put your own rook on the row marked 4 first, to hide behind.' },
      { id: 'wall', title: 'Hold the wall', goal: 'draw', fen: '4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1', text: 'Keep your rook on the row marked 6, so his king cannot come closer. When the pawn steps onto that row, go to row 1 and give checks from there.' },
      { id: 'bishops', title: 'Two bishops', goal: 'mate', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', text: 'For champions! The bishops side by side make a fence. Push the king into a corner.' }
    ]
  };
});

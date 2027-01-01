/* Lessons. Step kinds:
 *  info  - read and look; arrows and glow squares help
 *  stars - move one piece to every star
 *  eat   - capture every dark piece with one piece
 *  move  - play one of the listed moves (ok); no: {move: why it is not wanted}
 *  goal  - play any move that reaches goal: 'mate' or 'check'
 *  quiz  - pick an answer; a is the index of the right one
 */
(function (root, make) {
  var l = make();
  if (typeof module === 'object' && module.exports) module.exports = l; else root.LESSONS = l;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  return [
    { id: 'board', title: 'The board', piece: 1, steps: [
      { t: 'info', fen: START, text: 'This is a chess board. It has 64 squares. Two armies face each other: white and dark.' },
      { t: 'info', fen: START, text: 'The aim is to trap the other king. That is called checkmate. These are the two kings.', glow: ['e1', 'e8'] },
      { t: 'info', fen: START, text: 'Every square has a name: a letter and a number. This one is e4.', glow: ['e4'] },
      { t: 'quiz', text: 'Who makes the first move?', q: ['White', 'Dark', 'Whoever is older'], a: 0 }
    ] },
    { id: 'pawn', title: 'The pawn', piece: 1, steps: [
      { t: 'info', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', text: 'Pawns walk straight ahead, one square at a time. On its first move a pawn may take two steps.', arrows: [['e2', 'e3'], ['e2', 'e4']] },
      { t: 'stars', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', hero: 'e2', stars: ['e4', 'e5', 'e6'], text: 'Walk the pawn to all the stars.' },
      { t: 'eat', fen: '8/8/8/3p4/4P3/8/8/8 w - - 0 1', hero: 'e4', text: 'Pawns capture one step diagonally. Capture the dark pawn.' },
      { t: 'eat', fen: '8/8/2p5/3p4/4P3/8/8/8 w - - 0 1', hero: 'e4', text: 'Now capture two in a row.' },
      { t: 'quiz', text: 'Can a pawn move backwards?', q: ['No, never', 'Yes, always', 'Only to capture'], a: 0 }
    ] },
    { id: 'rook', title: 'The rook', piece: 4, steps: [
      { t: 'info', fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', text: 'The rook slides in straight lines: up, down, left and right, as far as it likes.', arrows: [['d4', 'd8'], ['d4', 'd1'], ['d4', 'a4'], ['d4', 'h4']] },
      { t: 'stars', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', hero: 'a1', stars: ['a8', 'h8'], text: 'Slide the rook to the stars.' },
      { t: 'stars', fen: '8/8/8/8/P7/8/8/R7 w - - 0 1', hero: 'a1', stars: ['a7'], text: 'The rook cannot jump over its own pawn. Find a way around.' },
      { t: 'eat', fen: '8/1p4p1/8/8/1p4p1/8/8/1R6 w - - 0 1', hero: 'b1', text: 'Capture all four pawns.' }
    ] },
    { id: 'bishop', title: 'The bishop', piece: 3, steps: [
      { t: 'info', fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', text: 'The bishop slides diagonally. It stays on squares of one colour for the whole game.', arrows: [['d4', 'h8'], ['d4', 'a1'], ['d4', 'a7'], ['d4', 'g1']] },
      { t: 'stars', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', hero: 'c1', stars: ['h6', 'f8'], text: 'Collect both stars.' },
      { t: 'eat', fen: '5n2/6p1/8/8/3p4/8/1B6/8 w - - 0 1', hero: 'b2', text: 'Capture all three dark pieces.' }
    ] },
    { id: 'queen', title: 'The queen', piece: 5, steps: [
      { t: 'info', fen: '8/8/8/8/3Q4/8/8/8 w - - 0 1', text: 'The queen is the strongest piece. She moves like a rook and a bishop together.', arrows: [['d4', 'd8'], ['d4', 'h8'], ['d4', 'h4'], ['d4', 'g1'], ['d4', 'd1'], ['d4', 'a1'], ['d4', 'a4'], ['d4', 'a7']] },
      { t: 'stars', fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', hero: 'd1', stars: ['d7', 'h3', 'h8'], text: 'Collect the three stars.' },
      { t: 'eat', fen: 'n6n/8/8/8/3Q4/8/8/n6n w - - 0 1', hero: 'd4', text: 'Capture a knight in every corner.' }
    ] },
    { id: 'knight', title: 'The knight', piece: 2, steps: [
      { t: 'info', fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', text: 'The knight jumps in an L shape: two squares one way, then one square to the side.', arrows: [['d4', 'e6'], ['d4', 'f5'], ['d4', 'f3'], ['d4', 'e2'], ['d4', 'c2'], ['d4', 'b3'], ['d4', 'b5'], ['d4', 'c6']] },
      { t: 'info', fen: '8/8/8/2ppp3/2pNp3/2ppp3/8/8 w - - 0 1', text: 'The knight can jump right over other pieces.', arrows: [['d4', 'e6'], ['d4', 'b3']] },
      { t: 'stars', fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', hero: 'b1', stars: ['c3', 'e4', 'g5'], text: 'Hop to every star.' },
      { t: 'eat', fen: '8/8/3p1p2/8/4N3/8/8/8 w - - 0 1', hero: 'e4', text: 'Capture both pawns.' }
    ] },
    { id: 'king', title: 'The king', piece: 6, steps: [
      { t: 'info', fen: '8/8/8/8/3K4/8/8/8 w - - 0 1', text: 'The king moves one square in any direction. Keep him safe: lose the king and you lose the game.', arrows: [['d4', 'd5'], ['d4', 'e5'], ['d4', 'e4'], ['d4', 'e3'], ['d4', 'd3'], ['d4', 'c3'], ['d4', 'c4'], ['d4', 'c5']] },
      { t: 'stars', fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', hero: 'e1', stars: ['e3', 'g4'], text: 'Walk the king to the stars.' },
      { t: 'info', fen: '8/8/8/8/3r4/8/4K3/8 w - - 0 1', text: 'A king may never step onto a square that is attacked. The rook guards the glowing squares.', glow: ['d1', 'd2', 'd3'] },
      { t: 'eat', fen: '8/8/8/8/8/3r4/4K3/8 w - - 0 1', hero: 'e2', text: 'But nobody protects this rook, so the king can capture it.' }
    ] },
    { id: 'values', title: 'What pieces are worth', piece: 5, steps: [
      { t: 'info', fen: '8/8/8/8/PNBRQ3/8/8/8 w - - 0 1', text: 'Count points to decide on a swap. Pawn 1, knight 3, bishop 3, rook 5, queen 9. The king is worth the whole game.' },
      { t: 'quiz', text: 'You can swap your bishop for a rook. Good idea?', q: ['Yes, a rook is worth more', 'No, keep the bishop'], a: 0 },
      { t: 'quiz', text: 'Which is worth more?', q: ['A rook', 'A knight and a bishop'], a: 1 },
      { t: 'move', fen: '4k3/8/2p5/3r1b2/4P3/8/8/4K3 w - - 0 1', ok: ['e4d5'], text: 'Your pawn can capture the rook or the bishop. Take the one worth more.', done: 'Five points for you!' }
    ] },
    { id: 'check', title: 'Check', piece: 4, steps: [
      { t: 'info', fen: '4k3/8/8/8/8/8/8/K3R3 b - - 0 1', text: 'When a king is attacked, it is in check. It must get out of check right away.', arrows: [['e1', 'e8']], glow: ['e8'] },
      { t: 'goal', goal: 'check', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', text: 'Give check with your rook.', done: 'Check!' },
      { t: 'goal', goal: 'check', fen: '4k3/8/8/8/4N3/8/8/4K3 w - - 0 1', text: 'Now give check with a knight. Remember, it jumps in an L.', done: 'Check!' }
    ] },
    { id: 'escape', title: 'Getting out of check', piece: 6, steps: [
      { t: 'move', any: 1, fen: '4r1k1/8/8/8/8/8/8/4K3 w - - 0 1', text: 'You are in check. One way out: run! Move the king to a safe square.', done: 'Safe!' },
      { t: 'move', any: 1, fen: '4r1k1/8/8/8/8/3B4/3P1P2/3QKR2 w - - 0 1', text: 'Second way: block. Put a piece between the rook and your king.', done: 'Blocked!' },
      { t: 'move', ok: ['b5e8'], fen: '4r1k1/8/8/1B6/8/8/3P1P2/3QKR2 w - - 0 1', text: 'Third way, often the best: capture the piece giving check.', done: 'No more check, and a free rook!' }
    ] },
    { id: 'mate', title: 'Checkmate', piece: 6, steps: [
      { t: 'info', fen: 'R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', text: 'Check with no way out is checkmate. The game is over and White wins.', arrows: [['a8', 'g8']], glow: ['g8'] },
      { t: 'goal', goal: 'mate', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', text: 'The dark king is stuck behind his pawns. Give checkmate.', done: 'Checkmate! This is the back row mate.' },
      { t: 'goal', goal: 'mate', fen: '7k/R7/1R6/8/8/8/8/K7 w - - 0 1', text: 'Two rooks work like a lawn mower. Give checkmate.', done: 'Checkmate! One rook guards, the other mates.' },
      { t: 'goal', goal: 'mate', fen: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1', text: 'The queen needs a helper. Checkmate right next to the king.', done: 'Checkmate! Your king protects the queen.' }
    ] },
    { id: 'stalemate', title: 'Stalemate', piece: 6, steps: [
      { t: 'info', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', text: 'Careful! The dark king is not in check, but he has no legal move. That is stalemate, and the game is a draw.' },
      { t: 'goal', goal: 'mate', fen: '7k/8/6K1/5Q2/8/8/8/8 w - - 0 1', text: 'You are winning. Finish with checkmate, not stalemate.', done: 'Well done, no accident here!' },
      { t: 'quiz', text: 'Stalemate means...', q: ['White wins', 'A draw', 'Play again'], a: 1 }
    ] },
    { id: 'castle', title: 'Castling', piece: 4, steps: [
      { t: 'info', fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1', text: 'Castling moves two pieces at once. The king goes two squares towards a rook and the rook hops over him.', arrows: [['e1', 'g1']], glow: ['f1'] },
      { t: 'move', ok: ['e1g1'], fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1', text: 'Castle on the short side. Move the king two squares to the right.', done: 'Your king is tucked in safely.' },
      { t: 'move', ok: ['e1c1'], fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1', text: 'Now castle on the long side, to the left.', done: 'That is long castling.' },
      { t: 'info', fen: '4k3/8/8/8/5r2/8/8/4K2R w K - 0 1', text: 'You cannot castle while in check, or if the king would cross or land on an attacked square. The king and that rook must not have moved. Here the dark rook guards f1.', glow: ['f1'] },
      { t: 'info', fen: '4k3/8/8/8/8/8/5PPP/4KBNR w K - 0 1', text: 'The squares between the king and the rook must be empty. Here the bishop and the knight have to move out first.', glow: ['f1', 'g1'] },
      { t: 'quiz', text: 'Your king already moved and came back. Can you castle?', q: ['Yes', 'No'], a: 1 }
    ] },
    { id: 'promote', title: 'Promotion', piece: 5, steps: [
      { t: 'move', ok: ['e7e8q', 'e7e8r', 'e7e8b', 'e7e8n'], fen: '8/4P3/8/8/8/2k5/8/4K3 w - - 0 1', text: 'A pawn that reaches the far side turns into another piece. Move it and choose.', done: 'A tiny pawn became a big piece!' },
      { t: 'move', ok: ['e7e8n'], fen: '8/2q1P1k1/8/8/8/8/8/4K3 w - - 0 1', text: 'Usually you want a queen. But here a knight attacks king and queen together. Choose the knight!', done: 'Check, and the queen is next!' }
    ] },
    { id: 'passant', title: 'En passant', piece: 1, steps: [
      { t: 'info', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', text: 'A strange rule! The dark pawn just jumped two squares to land beside yours. You may capture it as if it had moved only one.', arrows: [['d7', 'd5']] },
      { t: 'move', ok: ['e5d6'], fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', text: 'Capture it. You must do it straight away or lose the chance.', done: 'That is en passant, French for "in passing".' }
    ] },
    { id: 'fork', title: 'The fork', piece: 2, steps: [
      { t: 'info', fen: 'r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1', arrows: [['c7', 'e8'], ['c7', 'a8']], text: 'A fork attacks two things with one piece. Only one can be saved. Knights are great at it.' },
      { t: 'move', ok: ['d5c7'], fen: 'q3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', text: 'Fork the king and the queen.', done: 'The king must move, then you take the queen.' },
      { t: 'move', ok: ['e3e4'], fen: '4k3/8/8/3r1n2/8/4P3/2P5/2K5 w - - 0 1', text: 'Even a pawn can fork. Attack the rook and the knight.', done: 'Small pawn, big trouble.' }
    ] },
    { id: 'pin', title: 'Pins and skewers', piece: 3, steps: [
      { t: 'move', ok: ['a1e1'], fen: '4k3/4n3/8/8/8/8/8/R5K1 w - - 0 1', text: 'A pinned piece cannot move, because its king is behind it. Pin the knight.', done: 'The knight is stuck.' },
      { t: 'move', ok: ['f1g2'], fen: 'q7/8/8/3k4/8/8/7K/5B2 w - - 0 1', text: 'A skewer is the other way round: the big piece stands in front. Check the king and win what is behind him.', done: 'The king steps away and the queen falls.' }
    ] },
    { id: 'start', title: 'Starting a game well', piece: 2, steps: [
      { t: 'info', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'First, put a pawn in the middle. The middle squares are the best place to be.', glow: ['d4', 'e4', 'd5', 'e5'] },
      { t: 'move', ok: ['g1f3', 'b1c3', 'f1c4', 'f1b5', 'f1e2', 'f1d3', 'g1e2'], fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Next, bring out a knight or a bishop. Aim for the middle.', no: { g1h3: 'A knight at the edge has few jumps. Aim for the middle.', b1a3: 'A knight at the edge has few jumps. Aim for the middle.', f1a6: 'A pawn or knight would take the bishop there. Try another square.' }, done: 'Good. Get them all into the game.' },
      { t: 'move', ok: ['e1g1'], fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5', text: 'Then castle to keep your king safe.', done: 'Middle, pieces, castle. That is a great start.' },
      { t: 'quiz', text: 'Is it wise to bring the queen out very early?', q: ['Yes, she is strong', 'No, she gets chased around'], a: 1 }
    ] },
    { id: 'trick', title: 'The four-move trick', piece: 5, steps: [
      { t: 'goal', goal: 'mate', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 4', text: 'White looks at f7, guarded only by the king. Can you see the checkmate?', done: 'Many games end like this. Now learn to stop it!' },
      { t: 'move', ok: ['g7g6', 'd8e7', 'd8f6', 'g8h6'], no: { d7d5: 'White takes that pawn and the trick is back. Find a safer way.', g8f6: 'That lets the queen take f7 with checkmate. Guard f7!' }, fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', text: 'Now you are dark. White wants to take on f7 with checkmate. Stop it!', done: 'Trick stopped. White\'s queen will be chased next.' }
    ] },
    { id: 'write', title: 'Writing moves', piece: 1, steps: [
      { t: 'info', fen: '8/8/8/8/4P3/8/8/8 w - - 0 1', text: 'In a tournament you write down every move. A square is a letter and a number. This pawn stands on e4.', glow: ['e4'] },
      { t: 'quiz', fen: '8/8/8/8/8/5N2/8/8 w - - 0 1', glow: ['f3'], text: 'Where does this knight stand?', q: ['f3', '3f', 'c3'], a: 0 },
      { t: 'info', fen: '8/8/8/8/1KQRBN2/8/8/8 w - - 0 1', text: 'K is the king, Q the queen, R a rook, B a bishop and N a knight. K was taken already! A pawn has no letter.' },
      { t: 'quiz', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', arrows: [['g1', 'f3']], text: 'The knight jumped here. What do you write?', q: ['Kf3', 'Nf3', 'f3'], a: 1 },
      { t: 'quiz', fen: 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1', arrows: [['d2', 'd4']], text: 'And for this pawn?', q: ['Pd4', 'd2', 'd4'], a: 2 },
      { t: 'info', fen: 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2', arrows: [['e4', 'd5']], text: 'An x means "takes". When a pawn takes, begin with the letter it came from: exd5.' },
      { t: 'quiz', fen: '4k3/8/8/4N3/8/8/8/4K3 b - - 0 1', arrows: [['f3', 'e5']], text: 'The knight took a pawn on e5. What do you write?', q: ['Ne5x', 'xe5', 'Nxe5'], a: 2 },
      { t: 'info', fen: '4k3/8/8/1B6/8/8/8/5RK1 b - - 0 1', arrows: [['b5', 'e8']], text: 'Put + for check and # for checkmate: Bb5+. Castling is O-O on the short side and O-O-O on the long side.' },
      { t: 'quiz', fen: '4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1', arrows: [['b1', 'd2'], ['f3', 'd2']], text: 'Both knights can go to d2. The one from b1 goes. What do you write?', q: ['Nd2', 'Nbd2', 'bd2'], a: 1 }
    ] },
    { id: 'event', title: 'Your first tournament', piece: 4, steps: [
      { t: 'info', fen: START, text: 'Shake hands before the game and after it. During the game nobody talks, and nobody may help you.' },
      { t: 'info', fen: '4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1', glow: ['e4'], text: 'Touch-move! If you touch your piece, you must move it. If you touch their piece, you must take it if you can. Think first, touch later.' },
      { t: 'quiz', text: 'A piece stands crooked. What do you say before you put it straight?', q: ['I adjust', 'Oops', 'Nothing'], a: 0 },
      { t: 'info', fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', text: 'Make your move, press the clock with the same hand, then write the move down.' },
      { t: 'quiz', text: 'When do you write your move?', q: ['Before I play it', 'After I play it'], a: 1 },
      { t: 'info', text: 'Many clocks give you extra seconds for every move. So even with little time left, keep playing and stay calm.' },
      { t: 'quiz', text: 'Something is wrong on the board. What do you do?', q: ['Argue about it', 'Ask my parents', 'Stop the clock and raise my hand'], a: 2 }
    ] },
    { id: 'pawnend', title: 'King and pawn endings', piece: 1, steps: [
      { t: 'info', fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', glow: ['a4', 'b4', 'c4', 'd4', 'e4', 'e5', 'e6', 'e7', 'e8', 'd8', 'c8', 'b8', 'a8', 'a7', 'a6', 'a5'], text: 'Can the king catch the pawn? Draw a box as wide as the pawn has to run. It is your move, and this king is still outside the box. He is too late.' },
      { t: 'move', ok: ['a4a5'], fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', text: 'He is outside and it is your move. Run!', done: 'Now nobody can catch it.' },
      { t: 'quiz', fen: '8/8/8/8/P2k4/8/8/7K w - - 0 1', glow: ['d4'], text: 'This king is inside the box. Can he catch the pawn?', q: ['Yes', 'No'], a: 0 },
      { t: 'info', fen: '8/4k3/8/4K3/4P3/8/8/8 b - - 0 1', glow: ['e7', 'e5'], text: 'Two kings face to face, one square between them. The one who has to move must give way. That is called the opposition.' },
      { t: 'move', ok: ['d5e5'], fen: '8/4k3/8/3K4/4P3/8/8/8 w - - 0 1', no: { e4e5: 'Now your king is beside the pawn, not in front. It is only a draw.' }, text: 'Your turn. Stand face to face with the dark king.', done: 'He has to step aside, and you walk past him.' },
      { t: 'quiz', fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', text: 'Who goes first here?', q: ['The king', 'The pawn'], a: 0 },
      { t: 'move', ok: ['e6d6', 'e6f6'], fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', text: 'Your king has cleared the way. Now step aside, but stay next to the squares the pawn has to cross.', done: 'Now the pawn walks home. Try it in Tournament, Endgames!' }
    ] },
    { id: 'rookend', title: 'Rook endings', piece: 4, steps: [
      { t: 'info', fen: '8/8/8/2k5/8/4P3/4K3/3R4 b - - 0 1', arrows: [['d1', 'd8']], text: 'A rook is a wall. The dark king cannot cross this line, so he cannot stop your pawn.' },
      { t: 'quiz', text: 'Your pawn runs for the far side. Where does your rook help it most?', q: ['Behind the pawn', 'In front of the pawn'], a: 0 },
      { t: 'info', fen: '3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1', glow: ['d8'], text: 'Your king blocks his own pawn. If he steps out now, the dark rook gives check after check.' },
      { t: 'move', ok: ['f1f4'], fen: '3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1', text: 'Put your rook on the fourth row. It will be a bridge for the king to hide behind.', done: 'Now the king can walk out. This is called building a bridge.' },
      { t: 'move', ok: ['f4d4'], fen: '8/3P2k1/8/3K4/5R2/8/8/3r4 w - - 0 1', text: 'The king walked out, and here is a check. Close the bridge: put your rook in the way.', done: 'No more checks, and the pawn gets home.' },
      { t: 'move', ok: ['a1a6'], fen: '4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1', text: 'Now you are dark and have to defend. Put your rook on the row marked 6, so that the white king cannot come closer.', done: 'A strong wall. It is a draw if you keep it up.' },
      { t: 'move', ok: ['a6a1', 'a6a2', 'a6a3'], fen: '4k3/7R/r3P3/3K4/8/8/8/8 b - - 0 1', no: { a6a7: 'There the white rook takes it. Go to row 1, 2 or 3.', a6a8: 'That is too close to help. Go to row 1, 2 or 3.' }, text: 'The pawn stepped onto your row, so the white king has lost his hiding place. Take your rook far away from him, to row 1, 2 or 3 of the same line!', done: 'Now you give check after check from behind. A draw!' }
    ] }
  ];
});

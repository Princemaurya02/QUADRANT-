/**
 * pieces.js
 * Defines the Piece entity and the raw movement geometry for each piece
 * type. Movement here is expressed purely in (row, col) deltas — the
 * Board class is responsible for combining this geometry with the actual
 * 4-player cross-shaped grid, blocking pieces, and capture rules.
 */

class Piece {
  constructor(type, color, r, c) {
    this.id = Utils.uid();
    this.type = type;       // 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'
    this.color = color;     // 'white' | 'black' | 'red' | 'blue'
    this.r = r;
    this.c = c;
    this.hasMoved = false;
    this.alive = true;
  }

  clone() {
    const p = new Piece(this.type, this.color, this.r, this.c);
    p.id = this.id;
    p.hasMoved = this.hasMoved;
    p.alive = this.alive;
    return p;
  }

  get value() {
    return Utils.PIECE_VALUE[this.type];
  }

  /** Unicode glyph used for rendering (color is applied via CSS). */
  get glyph() {
    const glyphs = {
      king: '♚', queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟'
    };
    return glyphs[this.type];
  }
}

const PieceMoves = {
  /** Sliding directions (repeated until blocked/off-board). */
  ROOK_DIRS: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  BISHOP_DIRS: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  QUEEN_DIRS: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],

  /** Single-step offsets. */
  KING_STEPS: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
  KNIGHT_STEPS: [
    [2, 1], [2, -1], [-2, 1], [-2, -1],
    [1, 2], [1, -2], [-1, 2], [-1, -2]
  ],

  /**
   * Per-color forward/lateral vectors for pawns. "forward" is the
   * direction a pawn advances toward the center of the cross; "lateral"
   * is used to compute the two diagonal capture squares.
   */
  PAWN_VECTORS: {
    white: { forward: [0, 1], lateral: [1, 0] },   // left arm, moves toward +col
    black: { forward: [0, -1], lateral: [1, 0] },   // right arm, moves toward -col
    red: { forward: [-1, 0], lateral: [0, 1] },     // bottom arm, moves toward -row
    blue: { forward: [1, 0], lateral: [0, 1] }      // top arm, moves toward +row
  }
};

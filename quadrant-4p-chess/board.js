/**
 * board.js
 * Implements the 14x14 cross-shaped 4-player board, legal-move
 * generation per piece, and check/checkmate detection. This is the
 * core rules engine; game.js builds turn/elimination logic on top.
 */

class Board {
  constructor() {
    this.size = 14;
    this.grid = this._emptyGrid();
    this.validCells = this._computeValidCells();
  }

  _emptyGrid() {
    return Array.from({ length: this.size }, () => Array(this.size).fill(null));
  }

  /** The board is a plus/cross shape: a central 8x8 plus four 3x8 arms. */
  _computeValidCells() {
    const valid = new Set();
    const within = (lo, hi, v) => v >= lo && v <= hi;
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const centerBand = within(3, 10, r) && within(0, 13, c);
        const middleCols = within(3, 10, c) && within(0, 13, r);
        if (centerBand || middleCols) valid.add(r + ',' + c);
      }
    }
    return valid;
  }

  isValidCell(r, c) {
    return Utils.inGrid(r, c) && this.validCells.has(r + ',' + c);
  }

  pieceAt(r, c) {
    if (!this.isValidCell(r, c)) return null;
    return this.grid[r][c];
  }

  placePiece(piece, r, c) {
    piece.r = r;
    piece.c = c;
    this.grid[r][c] = piece;
  }

  removePiece(r, c) {
    const p = this.grid[r][c];
    this.grid[r][c] = null;
    return p;
  }

  /** Sets up the full starting layout for all four kingdoms. */
  setupStandard() {
    this.grid = this._emptyGrid();
    const backOrder = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

    // White: left arm, back rank col 0, pawns col 1, perpendicular axis = rows 3..10
    backOrder.forEach((type, i) => this.placePiece(new Piece(type, 'white', 3 + i, 0), 3 + i, 0));
    for (let r = 3; r <= 10; r++) this.placePiece(new Piece('pawn', 'white', r, 1), r, 1);

    // Black: right arm, back rank col 13, pawns col 12
    backOrder.forEach((type, i) => this.placePiece(new Piece(type, 'black', 3 + i, 13), 3 + i, 13));
    for (let r = 3; r <= 10; r++) this.placePiece(new Piece('pawn', 'black', r, 12), r, 12);

    // Red: bottom arm, back rank row 13, pawns row 12
    backOrder.forEach((type, i) => this.placePiece(new Piece(type, 'red', 13, 3 + i), 13, 3 + i));
    for (let c = 3; c <= 10; c++) this.placePiece(new Piece('pawn', 'red', 12, c), 12, c);

    // Blue: top arm, back rank row 0, pawns row 1
    backOrder.forEach((type, i) => this.placePiece(new Piece(type, 'blue', 0, 3 + i), 0, 3 + i));
    for (let c = 3; c <= 10; c++) this.placePiece(new Piece('pawn', 'blue', 1, c), 1, c);
  }

  allPieces() {
    const out = [];
    for (let r = 0; r < this.size; r++)
      for (let c = 0; c < this.size; c++)
        if (this.grid[r][c]) out.push(this.grid[r][c]);
    return out;
  }

  piecesOf(color) {
    return this.allPieces().filter(p => p.color === color);
  }

  kingOf(color) {
    return this.allPieces().find(p => p.color === color && p.type === 'king');
  }

  /** Returns true if (r,c) is the home pawn rank for a color (double-step eligibility). */
  isPawnStart(color, r, c) {
    const starts = { white: c === 1, black: c === 12, red: r === 12, blue: r === 1 };
    return starts[color];
  }

  isPromotionSquare(color, r, c) {
    // Promotion happens at the far edge of the central 8x8 board,
    // opposite each kingdom's home arm.
    const targets = { white: c === 10, black: c === 3, red: r === 3, blue: r === 10 };
    return targets[color];
  }

  /** Raw pseudo-legal moves for one piece (does not check own-king safety). */
  movesFor(piece) {
    const moves = [];
    const { r, c, type, color } = piece;

    const tryStep = (nr, nc) => {
      if (!this.isValidCell(nr, nc)) return;
      const occupant = this.pieceAt(nr, nc);
      if (!occupant) {
        moves.push({ r: nr, c: nc, capture: false });
      } else if (occupant.color !== color) {
        moves.push({ r: nr, c: nc, capture: true });
      }
    };

    if (type === 'rook' || type === 'queen') {
      for (const [dr, dc] of PieceMoves.ROOK_DIRS) this._slide(r, c, dr, dc, color, moves);
    }
    if (type === 'bishop' || type === 'queen') {
      for (const [dr, dc] of PieceMoves.BISHOP_DIRS) this._slide(r, c, dr, dc, color, moves);
    }
    if (type === 'king') {
      for (const [dr, dc] of PieceMoves.KING_STEPS) tryStep(r + dr, c + dc);
      this._castlingMoves(piece, moves);
    }
    if (type === 'knight') {
      for (const [dr, dc] of PieceMoves.KNIGHT_STEPS) tryStep(r + dr, c + dc);
    }
    if (type === 'pawn') {
      const { forward, lateral } = PieceMoves.PAWN_VECTORS[color];
      const oneStep = { r: r + forward[0], c: c + forward[1] };
      if (this.isValidCell(oneStep.r, oneStep.c) && !this.pieceAt(oneStep.r, oneStep.c)) {
        moves.push({ r: oneStep.r, c: oneStep.c, capture: false, promote: this.isPromotionSquare(color, oneStep.r, oneStep.c) });
        if (this.isPawnStart(color, r, c)) {
          const twoStep = { r: r + forward[0] * 2, c: c + forward[1] * 2 };
          if (this.isValidCell(twoStep.r, twoStep.c) && !this.pieceAt(twoStep.r, twoStep.c)) {
            moves.push({ r: twoStep.r, c: twoStep.c, capture: false, doubleStep: true });
          }
        }
      }
      for (const sign of [1, -1]) {
        const dr = forward[0] + lateral[0] * sign;
        const dc = forward[1] + lateral[1] * sign;
        const nr = r + dr, nc = c + dc;
        if (this.isValidCell(nr, nc)) {
          const occ = this.pieceAt(nr, nc);
          if (occ && occ.color !== color) {
            moves.push({ r: nr, c: nc, capture: true, promote: this.isPromotionSquare(color, nr, nc) });
          }
        }
      }
    }
    return moves;
  }

  _slide(r, c, dr, dc, color, moves) {
    let nr = r + dr, nc = c + dc;
    while (this.isValidCell(nr, nc)) {
      const occ = this.pieceAt(nr, nc);
      if (!occ) {
        moves.push({ r: nr, c: nc, capture: false });
      } else {
        if (occ.color !== color) moves.push({ r: nr, c: nc, capture: true });
        break;
      }
      nr += dr; nc += dc;
    }
  }

  /** Basic castling: king & rook unmoved, empty squares between (simplified — does not verify transit squares are unattacked). */
  _castlingMoves(king, moves) {
    if (king.hasMoved) return;
    const rooks = this.piecesOf(king.color).filter(p => p.type === 'rook' && !p.hasMoved);
    for (const rook of rooks) {
      if (rook.r !== king.r && rook.c !== king.c) continue;
      const dr = Math.sign(rook.r - king.r);
      const dc = Math.sign(rook.c - king.c);
      let r = king.r + dr, c = king.c + dc;
      let clear = true;
      while (r !== rook.r || c !== rook.c) {
        if (this.pieceAt(r, c)) { clear = false; break; }
        r += dr; c += dc;
      }
      if (clear) {
        moves.push({ r: king.r + dr * 2, c: king.c + dc * 2, capture: false, castle: true, rookId: rook.id });
      }
    }
  }

  /** Is the square (r,c) attacked by any living piece whose color differs from `color`? */
  isSquareAttacked(r, c, color) {
    for (const piece of this.allPieces()) {
      if (piece.color === color) continue;
      const moves = this.movesFor(piece);
      if (moves.some(m => m.r === r && m.c === c)) return true;
    }
    return false;
  }

  isInCheck(color) {
    const king = this.kingOf(color);
    if (!king) return false;
    return this.isSquareAttacked(king.r, king.c, color);
  }

  /** Executes a move directly on this board (mutates). Returns captured piece, if any. */
  applyMove(piece, move) {
    let captured = null;
    if (move.castle) {
      const rook = this.allPieces().find(p => p.id === move.rookId);
      const dc = Math.sign(move.c - piece.c);
      const dr = Math.sign(move.r - piece.r);
      this.removePiece(piece.r, piece.c);
      this.removePiece(rook.r, rook.c);
      this.placePiece(piece, piece.r + dr * 2, piece.c + dc * 2);
      this.placePiece(rook, piece.r - dr, piece.c - dc);
      piece.hasMoved = true;
      rook.hasMoved = true;
      return null;
    }
    if (move.capture) {
      captured = this.removePiece(move.r, move.c);
    }
    this.removePiece(piece.r, piece.c);
    this.placePiece(piece, move.r, move.c);
    piece.hasMoved = true;
    if (move.promote) piece.type = 'queen';
    return captured;
  }

  /** Deep-clone the board for AI search / legality simulation. */
  cloneBoard() {
    const b = new Board();
    b.grid = this._emptyGrid();
    for (const p of this.allPieces()) {
      const np = p.clone();
      b.grid[np.r][np.c] = np;
    }
    return b;
  }

  /** Legal moves for a piece, filtering out ones that leave its own king in check. */
  legalMovesFor(piece) {
    const pseudo = this.movesFor(piece);
    return pseudo.filter(move => {
      const sim = this.cloneBoard();
      const simPiece = sim.pieceAt(piece.r, piece.c);
      sim.applyMove(simPiece, move);
      return !sim.isInCheck(piece.color);
    });
  }

  legalMovesForColor(color) {
    const out = [];
    for (const piece of this.piecesOf(color)) {
      for (const move of this.legalMovesFor(piece)) {
        out.push({ piece, move });
      }
    }
    return out;
  }
}

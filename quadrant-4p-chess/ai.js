/**
 * ai.js
 * Three AI strategies for non-human players.
 *  - Easy:   picks uniformly at random among legal moves.
 *  - Medium: greedy — prefers the highest-value capture, otherwise
 *            avoids moves that hang a piece, otherwise random.
 *  - Hard:   depth-limited minimax with alpha-beta pruning. Because
 *            this is a 4-player (non zero-sum) game, the search
 *            maximizes (own material - average opponents' material)
 *            from the acting player's perspective at every ply, which
 *            gives a reasonable "everyone for themselves" approximation.
 */

class AI {
  constructor(difficulty = 'medium') {
    this.difficulty = difficulty;
  }

  /** Entry point: returns { piece, move } or null if no legal moves. */
  chooseMove(board, color) {
    const legal = board.legalMovesForColor(color);
    if (legal.length === 0) return null;

    if (this.difficulty === 'easy') return this._easy(legal);
    if (this.difficulty === 'medium') return this._medium(board, color, legal);
    return this._hard(board, color, legal);
  }

  _easy(legal) {
    return Utils.randomOf(legal);
  }

  _medium(board, color, legal) {
    // Score = capture value gained - risk of being recaptured cheaply.
    let best = null;
    let bestScore = -Infinity;
    for (const entry of Utils.shuffle(legal.slice())) {
      const { piece, move } = entry;
      let score = move.capture ? Utils.PIECE_VALUE[board.pieceAt(move.r, move.c).type] : 0;
      const sim = board.cloneBoard();
      const simPiece = sim.pieceAt(piece.r, piece.c);
      sim.applyMove(simPiece, move);
      if (sim.isSquareAttacked(move.r, move.c, color)) {
        score -= Utils.PIECE_VALUE[piece.type] * 0.75;
      }
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    }
    return best || this._easy(legal);
  }

  _hard(board, color, legal) {
    const depth = 2;
    let best = null;
    let bestScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (const entry of legal) {
      const { piece, move } = entry;
      const sim = board.cloneBoard();
      const simPiece = sim.pieceAt(piece.r, piece.c);
      sim.applyMove(simPiece, move);
      const nextColor = this._nextColor(color, sim);
      const score = this._minimax(sim, nextColor, color, depth - 1, alpha, beta);
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
      alpha = Math.max(alpha, score);
    }
    return best || this._medium(board, color, legal);
  }

  _nextColor(current, board) {
    const order = Utils.TURN_ORDER;
    let idx = order.indexOf(current);
    for (let i = 1; i <= 4; i++) {
      const candidate = order[(idx + i) % 4];
      if (board.kingOf(candidate)) return candidate;
    }
    return current;
  }

  _minimax(board, turnColor, perspective, depth, alpha, beta) {
    const legal = board.legalMovesForColor(turnColor);
    if (depth === 0 || legal.length === 0) {
      return this._evaluate(board, perspective);
    }
    let value = turnColor === perspective ? -Infinity : Infinity;
    for (const { piece, move } of legal) {
      const sim = board.cloneBoard();
      const simPiece = sim.pieceAt(piece.r, piece.c);
      sim.applyMove(simPiece, move);
      const nextColor = this._nextColor(turnColor, sim);
      const score = this._minimax(sim, nextColor, perspective, depth - 1, alpha, beta);
      if (turnColor === perspective) {
        value = Math.max(value, score);
        alpha = Math.max(alpha, value);
      } else {
        value = Math.min(value, score);
        beta = Math.min(beta, value);
      }
      if (alpha >= beta) break;
    }
    return value;
  }

  /** Material balance: own army value minus average of opponents'. */
  _evaluate(board, color) {
    const totals = { white: 0, black: 0, red: 0, blue: 0 };
    for (const p of board.allPieces()) totals[p.color] += Utils.PIECE_VALUE[p.type];
    const others = Object.keys(totals).filter(k => k !== color);
    const avgOthers = others.reduce((s, k) => s + totals[k], 0) / others.length;
    return totals[color] - avgOthers;
  }
}

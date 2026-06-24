/**
 * game.js
 * Orchestrates a full match: turn rotation among the four kingdoms,
 * check/checkmate/stalemate resolution, player elimination, move
 * history, and captured-piece tracking. UI-agnostic — script.js wires
 * this up to the DOM.
 */

class Game {
  constructor(config) {
    // config.players[color] = 'human' | 'easy' | 'medium' | 'hard'
    this.players = config.players;
    this.board = new Board();
    this.board.setupStandard();
    this.turnOrder = Utils.TURN_ORDER.slice();
    this.turnIndex = 0;
    this.eliminated = new Set();
    this.history = [];
    this.captured = { white: [], black: [], red: [], blue: [] };
    this.status = 'playing'; // 'playing' | 'finished'
    this.winner = null;
    this.listeners = {};
    this.snapshots = []; // for undo
  }

  on(event, fn) {
    (this.listeners[event] ||= []).push(fn);
  }

  emit(event, payload) {
    (this.listeners[event] || []).forEach(fn => fn(payload));
  }

  get currentColor() {
    return this.turnOrder[this.turnIndex];
  }

  get currentPlayerType() {
    return this.players[this.currentColor];
  }

  isHumanTurn() {
    return this.currentPlayerType === 'human';
  }

  remainingColors() {
    return this.turnOrder.filter(c => !this.eliminated.has(c));
  }

  legalMovesForSelected(piece) {
    return this.board.legalMovesFor(piece);
  }

  /** Push a snapshot of game state for undo support. */
  _snapshot() {
    this.snapshots.push({
      grid: this.board.allPieces().map(p => ({ ...p })),
      turnIndex: this.turnIndex,
      eliminated: new Set(this.eliminated),
      captured: Utils.clone(this.captured),
      history: this.history.slice(),
      status: this.status,
      winner: this.winner
    });
    if (this.snapshots.length > 50) this.snapshots.shift();
  }

  undo() {
    const snap = this.snapshots.pop();
    if (!snap) return false;
    const board = new Board();
    board.grid = board._emptyGrid();
    for (const pd of snap.grid) {
      const piece = new Piece(pd.type, pd.color, pd.r, pd.c);
      piece.id = pd.id;
      piece.hasMoved = pd.hasMoved;
      board.grid[pd.r][pd.c] = piece;
    }
    this.board = board;
    this.turnIndex = snap.turnIndex;
    this.eliminated = snap.eliminated;
    this.captured = snap.captured;
    this.history = snap.history;
    this.status = snap.status;
    this.winner = snap.winner;
    this.emit('update');
    return true;
  }

  /** Applies a move for the active player and advances the game state. */
  makeMove(piece, move) {
    if (this.status !== 'playing') return;
    this._snapshot();

    const color = piece.color;
    const fromAlg = this._coordLabel(piece.r, piece.c);
    const captured = this.board.applyMove(piece, move);
    const toAlg = this._coordLabel(move.r, move.c);

    if (captured) {
      this.captured[captured.color].push(captured.type);
      if (captured.type === 'king') {
        this._eliminate(captured.color);
      }
    }

    this.history.push({
      color, type: piece.type, from: fromAlg, to: toAlg,
      capture: !!move.capture, castle: !!move.castle, promote: !!move.promote
    });

    this.emit('move', { piece, move, captured });
    this._advanceTurn();
  }

  _coordLabel(r, c) {
    return `${String.fromCharCode(97 + c)}${14 - r}`;
  }

  _eliminate(color) {
    this.eliminated.add(color);
    // Remove all remaining pieces of the eliminated kingdom from the board.
    for (const p of this.board.piecesOf(color)) {
      this.board.removePiece(p.r, p.c);
    }
    this.emit('eliminate', { color });
    this._checkForWinner();
  }

  _checkForWinner() {
    const remaining = this.remainingColors();
    if (remaining.length === 1) {
      this.status = 'finished';
      this.winner = remaining[0];
      this.emit('gameover', { winner: this.winner });
    } else if (remaining.length === 0) {
      this.status = 'finished';
      this.winner = null;
      this.emit('gameover', { winner: null });
    }
  }

  _advanceTurn() {
    if (this.status !== 'playing') return;
    let attempts = 0;
    do {
      this.turnIndex = (this.turnIndex + 1) % this.turnOrder.length;
      attempts++;
    } while (this.eliminated.has(this.currentColor) && attempts <= 4);

    this._resolveTurnStartConditions();
  }

  /** Detects check / checkmate / stalemate for the player about to move. */
  _resolveTurnStartConditions() {
    if (this.status !== 'playing') return;
    const color = this.currentColor;
    if (this.eliminated.has(color)) return;

    const legal = this.board.legalMovesForColor(color);
    const inCheck = this.board.isInCheck(color);

    if (legal.length === 0) {
      if (inCheck) {
        this.emit('checkmate', { color });
        this._eliminate(color);
        if (this.status === 'playing') this._advanceTurn();
        return;
      } else {
        // Stalemate: this kingdom simply has no moves (often only a lone
        // king hemmed in). It is skipped but not eliminated.
        this.emit('stalemate', { color });
        this._advanceTurn();
        return;
      }
    }

    if (inCheck) this.emit('check', { color });
    this.emit('turn', { color });
  }

  start() {
    this.emit('turn', { color: this.currentColor });
  }
}

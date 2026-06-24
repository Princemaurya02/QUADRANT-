/**
 * utils.js
 * Small, generic helper functions used across the 4-Player Chess engine.
 * Kept dependency-free so it can be loaded first.
 */

const Utils = {
  /** Deep clone a plain JSON-safe object (board snapshots, move records, etc). */
  clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  },

  /** Generate a short unique id, used for piece identity tracking. */
  uid() {
    return 'p' + Math.random().toString(36).slice(2, 10);
  },

  /** Clamp a number between min and max. */
  clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  },

  /** Returns true if (r,c) is within the raw 14x14 grid bounds. */
  inGrid(r, c) {
    return r >= 0 && r < 14 && c >= 0 && c < 14;
  },

  /** Shuffle an array in place (Fisher-Yates) — used by the Easy AI. */
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  },

  /** Pick a random element from an array. */
  randomOf(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  },

  /** Relative material values used by evaluation heuristics. */
  PIECE_VALUE: {
    pawn: 1,
    knight: 3,
    bishop: 3,
    rook: 5,
    queen: 9,
    king: 1000
  },

  /** Maps a player color to a human readable label. */
  PLAYER_LABEL: {
    white: 'White Kingdom',
    black: 'Black Kingdom',
    red: 'Red Kingdom',
    blue: 'Blue Kingdom'
  },

  /** Turn order used throughout the game (clockwise). */
  TURN_ORDER: ['white', 'red', 'black', 'blue'],

  /** Simple debounce, used for resize-driven re-layout. */
  debounce(fn, ms) {
    let t = null;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }
};

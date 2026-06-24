/**
 * script.js
 * DOM rendering and interaction layer. Wires the Game/Board/AI engine
 * to the page: board rendering, click-to-move, side panels, modals,
 * and AI turn scheduling.
 */

(() => {
  const els = {
    board: document.getElementById('board'),
    statusBanner: document.getElementById('statusBanner'),
    turnStrip: document.getElementById('turnStrip'),
    kingdomCards: document.getElementById('kingdomCards'),
    capturedPanel: document.getElementById('capturedPanel'),
    historyPanel: document.getElementById('historyPanel'),
    setupOverlay: document.getElementById('setupOverlay'),
    setupGrid: document.getElementById('setupGrid'),
    gameOverOverlay: document.getElementById('gameOverOverlay'),
    gameOverTitle: document.getElementById('gameOverTitle'),
    gameOverSub: document.getElementById('gameOverSub'),
    toast: document.getElementById('toast'),
    chkAutoplay: document.getElementById('chkAutoplay')
  };

  const COLORS = Utils.TURN_ORDER;
  let game = null;
  let ais = {};
  let selected = null; // { piece, legalMoves }
  let lastMove = null;
  let aiTimer = null;

  // ---------------------------------------------------------------
  // Setup modal
  // ---------------------------------------------------------------
  function buildSetupGrid() {
    els.setupGrid.innerHTML = '';
    COLORS.forEach(color => {
      const row = document.createElement('div');
      row.className = 'setup-row';
      row.innerHTML = `
        <div class="label"><span class="swatch" style="background:var(--c-${color});box-shadow:0 0 8px var(--c-${color})"></span>${Utils.PLAYER_LABEL[color]}</div>
        <select data-color="${color}">
          <option value="human">Human</option>
          <option value="easy">AI — Easy</option>
          <option value="medium" selected>AI — Medium</option>
          <option value="hard">AI — Hard</option>
        </select>`;
      els.setupGrid.appendChild(row);
    });
    // Sensible default demo: White human, rest AI.
    els.setupGrid.querySelector('[data-color="white"]').value = 'human';
  }

  function readSetup() {
    const players = {};
    els.setupGrid.querySelectorAll('select').forEach(sel => {
      players[sel.dataset.color] = sel.value;
    });
    return players;
  }

  function openSetup() { els.setupOverlay.classList.add('open'); }
  function closeSetup() { els.setupOverlay.classList.remove('open'); }

  // ---------------------------------------------------------------
  // Game bootstrap
  // ---------------------------------------------------------------
  function startMatch(players) {
    clearTimeout(aiTimer);
    game = new Game({ players });
    ais = {};
    COLORS.forEach(c => {
      if (players[c] !== 'human') ais[c] = new AI(players[c]);
    });
    selected = null;
    lastMove = null;

    game.on('turn', onTurn);
    game.on('check', ({ color }) => toast(`${Utils.PLAYER_LABEL[color]} is in CHECK!`));
    game.on('checkmate', ({ color }) => toast(`${Utils.PLAYER_LABEL[color]} is CHECKMATED and eliminated!`));
    game.on('stalemate', ({ color }) => toast(`${Utils.PLAYER_LABEL[color]} has no moves — turn skipped.`));
    game.on('move', onMove);
    game.on('eliminate', () => renderSidePanels());
    game.on('gameover', onGameOver);
    game.on('update', fullRender);

    closeSetup();
    fullRender();
    game.start();
  }

  function onTurn({ color }) {
    fullRender();
    maybeRunAI();
  }

  function onMove({ piece, move, captured }) {
    lastMove = { from: { r: move._from?.r, c: move._from?.c }, to: { r: move.r, c: move.c } };
    if (captured) spawnBurst(move.r, move.c);
    fullRender();
  }

  function onGameOver({ winner }) {
    clearTimeout(aiTimer);
    els.gameOverTitle.textContent = winner ? `${Utils.PLAYER_LABEL[winner]} Wins!` : 'Draw';
    els.gameOverSub.textContent = winner
      ? 'All rival kingdoms have fallen. The board belongs to the victor.'
      : 'Every kingdom has fallen — the arena stands empty.';
    els.gameOverOverlay.classList.add('open');
    els.statusBanner.textContent = winner ? `${Utils.PLAYER_LABEL[winner]} wins the match` : 'Match drawn';
    els.statusBanner.classList.add('win');
  }

  // ---------------------------------------------------------------
  // AI scheduling
  // ---------------------------------------------------------------
  function maybeRunAI() {
    if (!game || game.status !== 'playing') return;
    const color = game.currentColor;
    if (game.players[color] === 'human') return;
    const ai = ais[color];
    aiTimer = setTimeout(() => {
      const choice = ai.chooseMove(game.board, color);
      if (choice) {
        const move = { ...choice.move, _from: { r: choice.piece.r, c: choice.piece.c } };
        game.makeMove(choice.piece, move);
      }
    }, 550);
  }

  els.chkAutoplay.addEventListener('change', () => {
    if (els.chkAutoplay.checked) maybeRunAI();
  });

  // ---------------------------------------------------------------
  // Board rendering
  // ---------------------------------------------------------------
  function buildBoardSkeleton() {
    els.board.innerHTML = '';
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 14; c++) {
        const cell = document.createElement('div');
        cell.dataset.r = r;
        cell.dataset.c = c;
        const valid = game.board.isValidCell(r, c);
        const isCenter = r >= 3 && r <= 10 && c >= 3 && c <= 10;
        const dark = (r + c) % 2 === 0;
        cell.className = 'cell ' + (valid ? (dark ? 'dark' : 'light') : 'void') + (isCenter ? ' center-zone' : '');
        if (valid) cell.addEventListener('click', () => onCellClick(r, c));
        els.board.appendChild(cell);
      }
    }
  }

  function cellEl(r, c) {
    return els.board.children[r * 14 + c];
  }

  function renderBoard() {
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 14; c++) {
        const cell = cellEl(r, c);
        if (!game.board.isValidCell(r, c)) continue;
        cell.classList.remove('selected', 'selectable', 'capture-target', 'last-move', 'in-check');
        cell.innerHTML = '';

        if (lastMove && ((lastMove.from && lastMove.from.r === r && lastMove.from.c === c) || (lastMove.to.r === r && lastMove.to.c === c))) {
          cell.classList.add('last-move');
        }

        const piece = game.board.pieceAt(r, c);
        if (piece) {
          const span = document.createElement('span');
          span.className = `piece color-${piece.color}`;
          span.textContent = piece.glyph;
          if (selected && selected.piece.id === piece.id) span.classList.add('glow-select');
          cell.appendChild(span);

          if (piece.type === 'king' && !game.eliminated.has(piece.color) && game.board.isInCheck(piece.color)) {
            cell.classList.add('in-check');
          }
        }

        if (selected) {
          const mv = selected.legalMoves.find(m => m.r === r && m.c === c);
          if (mv) {
            cell.classList.add('selectable');
            if (mv.capture) cell.classList.add('capture-target');
          }
          if (selected.piece.r === r && selected.piece.c === c) cell.classList.add('selected');
        }
      }
    }
  }

  function onCellClick(r, c) {
    if (!game || game.status !== 'playing') return;
    if (!game.isHumanTurn()) return;

    const color = game.currentColor;
    const clickedPiece = game.board.pieceAt(r, c);

    if (selected) {
      const mv = selected.legalMoves.find(m => m.r === r && m.c === c);
      if (mv) {
        const move = { ...mv, _from: { r: selected.piece.r, c: selected.piece.c } };
        const piece = selected.piece;
        selected = null;
        game.makeMove(piece, move);
        return;
      }
    }

    if (clickedPiece && clickedPiece.color === color) {
      selected = { piece: clickedPiece, legalMoves: game.legalMovesForSelected(clickedPiece) };
    } else {
      selected = null;
    }
    renderBoard();
  }

  function spawnBurst(r, c) {
    const cell = cellEl(r, c);
    if (!cell) return;
    const burst = document.createElement('div');
    burst.className = 'burst';
    for (let i = 0; i < 10; i++) {
      const dot = document.createElement('span');
      const angle = (Math.PI * 2 * i) / 10;
      const dist = 26 + Math.random() * 14;
      dot.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      dot.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
      burst.appendChild(dot);
    }
    cell.appendChild(burst);
    setTimeout(() => burst.remove(), 600);
  }

  // ---------------------------------------------------------------
  // Side panels
  // ---------------------------------------------------------------
  function renderTurnStrip() {
    els.turnStrip.innerHTML = '';
    COLORS.forEach(color => {
      const chip = document.createElement('div');
      const eliminated = game.eliminated.has(color);
      chip.className = 'turn-chip' + (color === game.currentColor && !eliminated ? ' active' : '') + (eliminated ? ' eliminated' : '');
      chip.style.color = `var(--c-${color})`;
      chip.innerHTML = `<span class="dot" style="background:var(--c-${color})"></span>${Utils.PLAYER_LABEL[color]}`;
      els.turnStrip.appendChild(chip);
    });
  }

  function renderKingdomCards() {
    els.kingdomCards.innerHTML = '';
    COLORS.forEach(color => {
      const card = document.createElement('div');
      const eliminated = game.eliminated.has(color);
      const inCheck = !eliminated && game.board.isInCheck(color);
      card.className = 'kingdom-card' + (eliminated ? ' eliminated' : '') + (inCheck ? ' in-check' : '');
      card.style.color = `var(--c-${color})`;
      const modeLabel = { human: 'Human', easy: 'AI Easy', medium: 'AI Medium', hard: 'AI Hard' }[game.players[color]];
      card.innerHTML = `
        <span class="swatch" style="background:var(--c-${color})"></span>
        <span class="name">${Utils.PLAYER_LABEL[color]}</span>
        <span class="mode">${eliminated ? 'Eliminated' : modeLabel}</span>`;
      els.kingdomCards.appendChild(card);
    });
  }

  function renderCaptured() {
    els.capturedPanel.innerHTML = '';
    const glyphs = { pawn: '♟', knight: '♞', bishop: '♝', rook: '♜', queen: '♛', king: '♚' };
    COLORS.forEach(color => {
      const row = document.createElement('div');
      row.className = 'captured-row';
      const list = game.captured[color].map(t => `<span class="piece-glyph" style="color:var(--c-${color})">${glyphs[t]}</span>`).join('') || '<span style="opacity:.4">none</span>';
      row.innerHTML = `<span class="label" style="color:var(--c-${color})">${color}</span>${list}`;
      els.capturedPanel.appendChild(row);
    });
  }

  function renderHistory() {
    els.historyPanel.innerHTML = '';
    game.history.forEach((h, i) => {
      const row = document.createElement('div');
      row.className = 'history-row';
      const tag = h.castle ? ' O-O' : h.promote ? '=Q' : '';
      row.innerHTML = `<span class="idx">${i + 1}.</span><span class="who" style="background:var(--c-${h.color})"></span><span>${h.type[0].toUpperCase()} ${h.from}${h.capture ? 'x' : '-'}${h.to}${tag}</span>`;
      els.historyPanel.appendChild(row);
    });
    els.historyPanel.scrollTop = els.historyPanel.scrollHeight;
  }

  function renderStatusBanner() {
    els.statusBanner.classList.remove('alert', 'win');
    if (game.status === 'finished') return; // handled by onGameOver
    const color = game.currentColor;
    const inCheck = game.board.isInCheck(color);
    const who = game.players[color] === 'human' ? 'Your move' : `${Utils.PLAYER_LABEL[color]} is thinking…`;
    els.statusBanner.textContent = inCheck ? `${Utils.PLAYER_LABEL[color]} is in check!` : `${Utils.PLAYER_LABEL[color]}'s turn — ${who}`;
    if (inCheck) els.statusBanner.classList.add('alert');
  }

  function renderSidePanels() {
    renderTurnStrip();
    renderKingdomCards();
    renderCaptured();
    renderHistory();
    renderStatusBanner();
  }

  function fullRender() {
    renderBoard();
    renderSidePanels();
  }

  // ---------------------------------------------------------------
  // Toast
  // ---------------------------------------------------------------
  let toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2400);
  }

  // ---------------------------------------------------------------
  // Controls
  // ---------------------------------------------------------------
  document.getElementById('btnNewGame').addEventListener('click', () => { buildSetupGrid(); openSetup(); });
  document.getElementById('btnSettings').addEventListener('click', () => { buildSetupGrid(); openSetup(); });
  document.getElementById('btnRestart').addEventListener('click', () => {
    if (game) startMatch(game.players);
  });
  document.getElementById('btnUndo').addEventListener('click', () => {
    if (!game) return;
    clearTimeout(aiTimer);
    selected = null;
    game.undo();
  });
  document.getElementById('btnStartMatch').addEventListener('click', () => startMatch(readSetup()));
  document.getElementById('btnPlayAgain').addEventListener('click', () => {
    els.gameOverOverlay.classList.remove('open');
    buildSetupGrid();
    openSetup();
  });

  // ---------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------
  function init() {
    // Build a throwaway board purely to compute the valid-cell skeleton
    // before a real Game exists.
    const tmp = new Board();
    window.__skeletonBoard = tmp;
    game = { board: tmp }; // placeholder so buildBoardSkeleton can read isValidCell
    buildBoardSkeleton();
    game = null;

    buildSetupGrid();
    openSetup();
  }

  init();
})();

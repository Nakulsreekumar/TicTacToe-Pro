/* =========================================================
   TIC TAC TOE — GAME ENGINE
   ---------------------------------------------------------
   Core rules (board representation, win detection, draw
   detection, turn switching) mirror a standard 3x3 tic-tac-toe
   implementation: a flat 9-cell array, a fixed list of the
   8 winning line combinations, and a minimax search for the
   AI opponent. Everything below is original vanilla JS wired
   to the DOM, with state persisted to localStorage.
   ========================================================= */

(() => {
  "use strict";

  /* ---------------- Constants ---------------- */
  const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
    [0, 4, 8], [2, 4, 6]             // diagonals
  ];
  const STORAGE_KEY = "ttt_state_v1";
  const HUMAN = "X";
  const OPPONENT_HUMAN2 = "O"; // used in PvP
  const AI = "O"; // AI always plays O in vs-AI mode

  /* ---------------- State ---------------- */
  let state = {
    board: Array(9).fill(null),
    current: "X",
    mode: "pvp",              // 'pvp' | 'ai'
    aiDifficulty: "hard",     // 'easy' | 'medium' | 'hard'
    gameOver: false,
    moveHistory: [],          // stack of {index, player} for undo
    startTime: null,
    timerInterval: null,

    names: { X: "Player X", O: "Player O" },
    settings: {
      theme: "dark",
      accent: "violet",
      sound: true,
      animations: true,
      aiDifficulty: "hard"
    },
    scores: { x: 0, o: 0, draws: 0 },
    stats: {
      played: 0, winsX: 0, winsO: 0, draws: 0,
      currentStreak: 0, streakPlayer: null, longestStreak: 0,
      recent: [] // {result, mode, date}
    }
  };

  /* ---------------- DOM refs ---------------- */
  const $ = (sel) => document.querySelector(sel);
  const boardEl = $("#board");
  const winLineSvg = $("#win-line");
  const winLineEl = $("#win-line-el");
  const turnText = $("#turn-text");
  const turnDot = $("#turn-dot");
  const scoreXEl = $("#score-x");
  const scoreOEl = $("#score-o");
  const scoreDrawEl = $("#score-draw");
  const scoreCardX = $("#score-card-x");
  const scoreCardO = $("#score-card-o");
  const nameXEl = $("#name-x");
  const nameOEl = $("#name-o");
  const modePill = $("#mode-pill");
  const gameTimerEl = $("#game-timer");
  const moveCountEl = $("#move-count");
  const liveAnnouncer = $("#live-announcer");
  const aiDifficultyWrap = $("#ai-difficulty-wrap");
  const aiDifficultySelect = $("#ai-difficulty");

  /* =========================================================
     PERSISTENCE
     ========================================================= */
  function saveState() {
    const persist = {
      names: state.names,
      settings: state.settings,
      scores: state.scores,
      stats: state.stats
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(persist)); }
    catch (e) { /* localStorage unavailable (e.g. private mode) — fail silently */ }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.names) state.names = { ...state.names, ...parsed.names };
      if (parsed.settings) state.settings = { ...state.settings, ...parsed.settings };
      if (parsed.scores) state.scores = { ...state.scores, ...parsed.scores };
      if (parsed.stats) state.stats = { ...state.stats, ...parsed.stats };
      state.aiDifficulty = state.settings.aiDifficulty || "hard";
    } catch (e) { /* corrupted data — start fresh */ }
  }

  /* =========================================================
     SOUND — synthesized via Web Audio API (no binary assets
     required, keeps the bundle dependency-free and instant to
     load). Swap in assets/*.mp3 files + <audio> tags if you'd
     rather ship custom sound design.
     ========================================================= */
  let audioCtx = null;
  function ctx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return audioCtx;
  }
  function beep({ freq = 440, duration = 0.12, type = "sine", gain = 0.08, glideTo = null }) {
    if (!state.settings.sound) return;
    try {
      const c = ctx();
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, c.currentTime + duration);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
      osc.connect(g).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + duration);
    } catch (e) { /* audio blocked until user gesture — ignore */ }
  }
  const sounds = {
    click: () => beep({ freq: 320, duration: 0.09, type: "triangle", gain: 0.07 }),
    cell: (isX) => beep({ freq: isX ? 660 : 494, duration: 0.11, type: "sine", gain: 0.09 }),
    win: () => { beep({ freq: 523, duration: 0.16, type: "triangle", gain: 0.1 }); setTimeout(() => beep({ freq: 784, duration: 0.22, type: "triangle", gain: 0.1 }), 130); },
    draw: () => beep({ freq: 220, duration: 0.3, type: "sawtooth", gain: 0.06, glideTo: 180 }),
    reset: () => beep({ freq: 300, duration: 0.1, type: "square", gain: 0.05, glideTo: 500 })
  };

  /* =========================================================
     BOARD RENDERING
     ========================================================= */
  function buildBoardCells() {
    boardEl.innerHTML = "";
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.index = String(i);
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}, empty`);
      cell.addEventListener("click", () => onCellClick(i));
      boardEl.appendChild(cell);
    }
  }

  function renderBoard() {
    const cells = boardEl.children;
    for (let i = 0; i < 9; i++) {
      const val = state.board[i];
      const cell = cells[i];
      cell.classList.remove("mark-x", "mark-o", "win-cell");
      cell.dataset.filled = val ? "true" : "false";
      cell.textContent = val === "X" ? "×" : val === "O" ? "○" : "";
      if (val === "X") cell.classList.add("mark-x");
      if (val === "O") cell.classList.add("mark-o");
      const rc = `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}`;
      cell.setAttribute("aria-label", val ? `${rc}, ${val}` : `${rc}, empty`);
      cell.disabled = !!val || state.gameOver;
    }
  }

  function announce(msg) { liveAnnouncer.textContent = msg; }

  /* =========================================================
     GAME RULES — win / draw detection
     ========================================================= */
  function checkWinner(board) {
    for (const line of WIN_LINES) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line };
      }
    }
    if (board.every((c) => c !== null)) return { winner: "draw", line: null };
    return null;
  }

  /* =========================================================
     MINIMAX AI
     ========================================================= */
  function availableMoves(board) {
    const moves = [];
    for (let i = 0; i < 9; i++) if (!board[i]) moves.push(i);
    return moves;
  }

  function minimax(board, depth, isMaximizing, alpha, beta) {
    const result = checkWinner(board);
    if (result) {
      if (result.winner === AI) return 10 - depth;
      if (result.winner === HUMAN) return depth - 10;
      return 0;
    }
    if (isMaximizing) {
      let best = -Infinity;
      for (const move of availableMoves(board)) {
        board[move] = AI;
        best = Math.max(best, minimax(board, depth + 1, false, alpha, beta));
        board[move] = null;
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const move of availableMoves(board)) {
        board[move] = HUMAN;
        best = Math.min(best, minimax(board, depth + 1, true, alpha, beta));
        board[move] = null;
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function bestAiMove(board) {
    let bestScore = -Infinity;
    let move = null;
    for (const m of availableMoves(board)) {
      board[m] = AI;
      const score = minimax(board, 0, false, -Infinity, Infinity);
      board[m] = null;
      if (score > bestScore) { bestScore = score; move = m; }
    }
    return move;
  }

  function randomMove(board) {
    const moves = availableMoves(board);
    return moves[Math.floor(Math.random() * moves.length)];
  }

  // Medium: winning/blocking move if available, else random — deliberately beatable.
  function mediumMove(board) {
    for (const m of availableMoves(board)) {
      board[m] = AI;
      if (checkWinner(board)?.winner === AI) { board[m] = null; return m; }
      board[m] = null;
    }
    for (const m of availableMoves(board)) {
      board[m] = HUMAN;
      if (checkWinner(board)?.winner === HUMAN) { board[m] = null; return m; }
      board[m] = null;
    }
    return randomMove(board);
  }

  function getAiMove() {
    const board = state.board.slice();
    if (state.aiDifficulty === "easy") return randomMove(board);
    if (state.aiDifficulty === "medium") return mediumMove(board);
    return bestAiMove(board); // hard = minimax, unbeatable
  }

  /* =========================================================
     TURN / MOVE HANDLING
     ========================================================= */
  function onCellClick(index) {
    if (state.gameOver || state.board[index]) return;
    if (state.mode === "ai" && state.current === AI) return; // ignore clicks during AI turn
    playMove(index);
  }

  function playMove(index) {
    const player = state.current;
    state.board[index] = player;
    state.moveHistory.push({ index, player });
    sounds.cell(player === "X");

    const cellEl = boardEl.children[index];
    cellEl.dataset.filled = "true";
    cellEl.classList.add(player === "X" ? "mark-x" : "mark-o");
    cellEl.textContent = player === "X" ? "×" : "○";
    if (state.settings.animations) cellEl.classList.add("pop");
    cellEl.setAttribute("aria-label", `Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, ${player}`);
    cellEl.disabled = true;

    updateMoveCount();

    const result = checkWinner(state.board);
    if (result) {
      endGame(result);
      return;
    }

    switchTurn();

    if (state.mode === "ai" && state.current === AI && !state.gameOver) {
      aiDifficultyWrap.hidden = false;
      boardEl.setAttribute("aria-busy", "true");
      setTimeout(() => {
        const move = getAiMove();
        if (move !== null && !state.gameOver) playMove(move);
        boardEl.setAttribute("aria-busy", "false");
      }, 420);
    }
  }

  function switchTurn() {
    state.current = state.current === "X" ? "O" : "X";
    updateTurnUI();
  }

  function updateTurnUI() {
    const isX = state.current === "X";
    const name = isX ? state.names.X : state.names.O;
    turnText.textContent = `${name}'s turn`;
    turnDot.style.background = isX ? "var(--x-color)" : "var(--o-color)";
    turnDot.style.boxShadow = `0 0 12px ${isX ? "var(--x-color)" : "var(--o-color)"}`;
    scoreCardX.classList.toggle("active-turn", isX && !state.gameOver);
    scoreCardO.classList.toggle("active-turn", !isX && !state.gameOver);
    announce(`${name}'s turn`);
  }

  function updateMoveCount() {
    moveCountEl.textContent = String(state.moveHistory.length);
  }

  /* =========================================================
     TIMER
     ========================================================= */
  function startTimer() {
    stopTimer();
    state.startTime = Date.now();
    state.timerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - state.startTime) / 1000);
      const m = String(Math.floor(elapsed / 60)).padStart(2, "0");
      const s = String(elapsed % 60).padStart(2, "0");
      gameTimerEl.textContent = `${m}:${s}`;
    }, 1000);
  }
  function stopTimer() {
    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerInterval = null;
  }

  /* =========================================================
     WIN LINE DRAWING
     ========================================================= */
  const LINE_COORDS = {
    // index pairs -> [x1,y1,x2,y2] in a 0-300 viewBox mapped to 3x3 grid centers
    "0,2": [20, 50, 280, 50], "3,5": [20, 150, 280, 150], "6,8": [20, 250, 280, 250],
    "0,6": [50, 20, 50, 280], "1,7": [150, 20, 150, 280], "2,8": [250, 20, 250, 280],
    "0,8": [24, 24, 276, 276], "2,6": [276, 24, 24, 276]
  };
  function drawWinLine(line) {
    const key = `${line[0]},${line[2]}`;
    const coords = LINE_COORDS[key];
    if (!coords) return;
    const [x1, y1, x2, y2] = coords;
    winLineEl.setAttribute("x1", x1); winLineEl.setAttribute("y1", y1);
    winLineEl.setAttribute("x2", x2); winLineEl.setAttribute("y2", y2);
    const len = Math.hypot(x2 - x1, y2 - y1);
    winLineEl.style.setProperty("--len", len);
    winLineEl.style.strokeDasharray = String(len);
    winLineEl.style.strokeDashoffset = String(len);
    winLineEl.style.color = state.board[line[0]] === "X" ? "var(--x-color)" : "var(--o-color)";
    winLineSvg.classList.add("show");
    void winLineEl.getBoundingClientRect(); // reflow to restart animation
    if (state.settings.animations) winLineSvg.classList.add("animate");
    else winLineEl.style.strokeDashoffset = "0";
  }
  function clearWinLine() {
    winLineSvg.classList.remove("show", "animate");
    winLineEl.style.strokeDashoffset = "";
  }

  /* =========================================================
     END GAME / SCORING / STATS
     ========================================================= */
  function endGame(result) {
    state.gameOver = true;
    stopTimer();
    boardEl.setAttribute("aria-busy", "false");
    Array.from(boardEl.children).forEach((c) => (c.disabled = true));
    scoreCardX.classList.remove("active-turn");
    scoreCardO.classList.remove("active-turn");

    state.stats.played++;

    if (result.winner === "draw") {
      state.scores.draws++;
      state.stats.draws++;
      state.stats.currentStreak = 0;
      state.stats.streakPlayer = null;
      sounds.draw();
      pushRecent("Draw");
      showResult({ title: "It's a draw!", sub: "Nobody takes the board this time.", icon: "fa-handshake", color: "var(--text-muted)" });
    } else {
      const line = result.line;
      line.forEach((i) => boardEl.children[i].classList.add("win-cell"));
      drawWinLine(line);
      const winnerKey = result.winner === "X" ? "x" : "o";
      state.scores[winnerKey]++;
      if (result.winner === "X") state.stats.winsX++; else state.stats.winsO++;

      if (state.stats.streakPlayer === result.winner) state.stats.currentStreak++;
      else { state.stats.streakPlayer = result.winner; state.stats.currentStreak = 1; }
      state.stats.longestStreak = Math.max(state.stats.longestStreak, state.stats.currentStreak);

      sounds.win();
      const winnerName = result.winner === "X" ? state.names.X : state.names.O;
      pushRecent(`${winnerName} won`);
      showResult({
        title: `${winnerName} wins!`,
        sub: describeLine(line),
        icon: "fa-trophy",
        color: result.winner === "X" ? "var(--x-color)" : "var(--o-color)"
      });
      if (state.settings.animations) launchConfetti();
      bounceScore(winnerKey);
    }

    updateScoreboard();
    saveState();
  }

  function describeLine(line) {
    const [a, , c] = line;
    if (a % 3 === 0 && c % 3 === 2 && Math.floor(a / 3) === Math.floor(c / 3)) return `Three in a row across row ${Math.floor(a / 3) + 1}.`;
    if (c - a === 6 && a < 3) return `Three in a row down column ${(a % 3) + 1}.`;
    if (a === 0 && c === 8) return "Diagonal, top-left to bottom-right.";
    if (a === 2 && c === 6) return "Diagonal, top-right to bottom-left.";
    return "Three in a row.";
  }

  function pushRecent(label) {
    state.stats.recent.unshift({ label, mode: state.mode, date: new Date().toISOString() });
    state.stats.recent = state.stats.recent.slice(0, 12);
  }

  function bounceScore(key) {
    const el = key === "x" ? scoreXEl : scoreOEl;
    if (!state.settings.animations) return;
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "cellPop 420ms cubic-bezier(0.22,1,0.36,1)";
  }

  function updateScoreboard() {
    scoreXEl.textContent = String(state.scores.x);
    scoreOEl.textContent = String(state.scores.o);
    scoreDrawEl.textContent = String(state.scores.draws);
  }

  /* =========================================================
     RESULT OVERLAY
     ========================================================= */
  const overlayResult = $("#overlay-result");
  const resultTitle = $("#result-title");
  const resultSub = $("#result-sub");
  const resultIcon = $("#result-icon");

  function showResult({ title, sub, icon, color }) {
    resultTitle.textContent = title;
    resultSub.textContent = sub;
    resultIcon.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i>`;
    resultIcon.style.color = color;
    announce(title);
    overlayResult.classList.add("open");
    overlayResult.setAttribute("aria-hidden", "false");
  }
  function hideResult() {
    overlayResult.classList.remove("open");
    overlayResult.setAttribute("aria-hidden", "true");
  }

  /* ---- Confetti (lightweight canvas particle burst) ---- */
  function launchConfetti() {
    const canvas = $("#confetti-canvas");
    const card = canvas.closest(".result-card");
    const rect = card.getBoundingClientRect();
    canvas.width = rect.width; canvas.height = rect.height;
    const c = canvas.getContext("2d");
    const colors = ["#22d3ee", "#8b5cf6", "#f472b6", "#3b82f6", "#f1f5ff"];
    const particles = Array.from({ length: 60 }, () => ({
      x: canvas.width / 2, y: 20,
      vx: (Math.random() - 0.5) * 6, vy: Math.random() * -4 - 1,
      size: Math.random() * 5 + 3, color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360, vr: (Math.random() - 0.5) * 12, life: 0
    }));
    let frame = 0;
    function tick() {
      frame++;
      c.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.vy += 0.18; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life++;
        c.save();
        c.translate(p.x, p.y); c.rotate((p.rot * Math.PI) / 180);
        c.fillStyle = p.color; c.globalAlpha = Math.max(0, 1 - p.life / 90);
        c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        c.restore();
      });
      if (frame < 90) requestAnimationFrame(tick);
      else c.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(tick);
  }

  /* =========================================================
     UNDO / RESTART / RESET
     ========================================================= */
  function undoMove() {
    if (state.moveHistory.length === 0 || state.gameOver) return;
    // In vs-AI mode, undo both the AI move and the human move so control returns to the human.
    const stepsToUndo = state.mode === "ai" && state.moveHistory.length >= 2 &&
      state.moveHistory[state.moveHistory.length - 1].player === AI ? 2 : 1;
    for (let i = 0; i < stepsToUndo; i++) {
      const last = state.moveHistory.pop();
      if (!last) break;
      state.board[last.index] = null;
      state.current = last.player;
    }
    clearWinLine();
    renderBoard();
    updateMoveCount();
    updateTurnUI();
    sounds.click();
  }

  function restartGame() {
    stopTimer();
    state.board = Array(9).fill(null);
    state.current = "X";
    state.gameOver = false;
    state.moveHistory = [];
    clearWinLine();
    renderBoard();
    updateMoveCount();
    updateTurnUI();
    gameTimerEl.textContent = "00:00";
    startTimer();
    sounds.reset();
    hideResult();
  }

  function resetScores() {
    state.scores = { x: 0, o: 0, draws: 0 };
    state.stats = { played: 0, winsX: 0, winsO: 0, draws: 0, currentStreak: 0, streakPlayer: null, longestStreak: 0, recent: [] };
    updateScoreboard();
    saveState();
    sounds.reset();
  }

  /* =========================================================
     SCREEN / PANEL NAVIGATION
     ========================================================= */
  function showScreen(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    document.getElementById(id).classList.add("active");
  }

  function openPanel(id) {
    const panel = document.getElementById(id);
    panel.classList.add("open");
    panel.setAttribute("aria-hidden", "false");
  }
  function closePanel(el) {
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
  }

  function startGame(mode) {
    state.mode = mode;
    modePill.textContent = mode === "ai" ? "Player vs AI" : "Player vs Player";
    aiDifficultyWrap.hidden = mode !== "ai";
    aiDifficultySelect.value = state.aiDifficulty;
    nameXEl.textContent = state.names.X;
    nameOEl.textContent = mode === "ai" ? "AI" : state.names.O;
    buildBoardCells();
    showScreen("screen-game");
    restartGame();
    updateScoreboard();
  }

  /* =========================================================
     SETTINGS APPLICATION
     ========================================================= */
  function applySettings() {
    document.body.dataset.theme = state.settings.theme;
    document.body.dataset.accent = state.settings.accent;
    document.body.classList.toggle("no-animations", !state.settings.animations);
    $("#theme-toggle i").className = state.settings.theme === "dark" ? "fa-solid fa-moon" : "fa-solid fa-sun";
    nameXEl.textContent = state.names.X;
    nameOEl.textContent = state.mode === "ai" ? "AI" : state.names.O;
  }

  function populateSettingsForm() {
    $("#input-name-x").value = state.names.X;
    $("#input-name-o").value = state.names.O;
    $("#select-theme").value = state.settings.theme;
    $("#select-board-color").value = state.settings.accent;
    $("#toggle-sound").checked = state.settings.sound;
    $("#toggle-animations").checked = state.settings.animations;
    $("#settings-ai-difficulty").value = state.settings.aiDifficulty;
  }

  function saveSettingsForm() {
    state.names.X = $("#input-name-x").value.trim() || "Player X";
    state.names.O = $("#input-name-o").value.trim() || "Player O";
    state.settings.theme = $("#select-theme").value;
    state.settings.accent = $("#select-board-color").value;
    state.settings.sound = $("#toggle-sound").checked;
    state.settings.animations = $("#toggle-animations").checked;
    state.settings.aiDifficulty = $("#settings-ai-difficulty").value;
    state.aiDifficulty = state.settings.aiDifficulty;
    applySettings();
    saveState();
  }

  /* =========================================================
     STATISTICS RENDER
     ========================================================= */
  function renderStats() {
    const s = state.stats;
    $("#stat-played").textContent = s.played;
    $("#stat-wins-x").textContent = s.winsX;
    $("#stat-wins-o").textContent = s.winsO;
    $("#stat-draws").textContent = s.draws;
    $("#stat-winrate").textContent = s.played ? `${Math.round((s.winsX / s.played) * 100)}%` : "0%";
    $("#stat-streak").textContent = s.longestStreak;

    const list = $("#match-history");
    if (!s.recent.length) {
      list.innerHTML = `<li class="match-empty">No matches played yet — your history will show up here.</li>`;
      return;
    }
    list.innerHTML = s.recent.map((r) => {
      const d = new Date(r.date);
      const time = d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " · " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      const modeLabel = r.mode === "ai" ? "vs AI" : "PvP";
      return `<li><span>${r.label} <span style="color:var(--text-faint)">(${modeLabel})</span></span><span>${time}</span></li>`;
    }).join("");
  }

  /* =========================================================
     EVENT WIRING
     ========================================================= */
  function wireEvents() {
    $("#btn-play-friend").addEventListener("click", () => { sounds.click(); startGame("pvp"); });
    $("#btn-play-ai").addEventListener("click", () => { sounds.click(); startGame("ai"); });
    $("#btn-home").addEventListener("click", () => { sounds.click(); stopTimer(); showScreen("screen-home"); });
    $("#btn-result-home").addEventListener("click", () => { sounds.click(); hideResult(); stopTimer(); showScreen("screen-home"); });
    $("#btn-result-again").addEventListener("click", () => { sounds.click(); restartGame(); });

    $("#btn-restart").addEventListener("click", () => restartGame());
    $("#btn-reset-score").addEventListener("click", () => {
      if (confirm("Reset the scoreboard and statistics? This can't be undone.")) resetScores();
    });
    $("#btn-undo").addEventListener("click", undoMove);

    $("#btn-mute").addEventListener("click", (e) => {
      state.settings.sound = !state.settings.sound;
      const btn = e.currentTarget;
      btn.setAttribute("aria-pressed", String(!state.settings.sound));
      btn.querySelector("i").className = state.settings.sound ? "fa-solid fa-volume-high" : "fa-solid fa-volume-xmark";
      saveState();
      if (state.settings.sound) sounds.click();
    });

    $("#theme-toggle").addEventListener("click", () => {
      state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
      applySettings();
      saveState();
    });

    $("#ai-difficulty").addEventListener("change", (e) => { state.aiDifficulty = e.target.value; });

    $("#btn-fullscreen").addEventListener("click", () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    });

    // Settings panel
    $("#btn-settings").addEventListener("click", () => { populateSettingsForm(); openPanel("panel-settings"); });
    $("#btn-save-settings").addEventListener("click", () => { saveSettingsForm(); closePanel($("#panel-settings")); });
    $("#btn-clear-data").addEventListener("click", () => {
      if (confirm("Clear all saved names, settings, scores and statistics? This can't be undone.")) {
        localStorage.removeItem(STORAGE_KEY);
        location.reload();
      }
    });

    // Stats panel
    $("#btn-stats").addEventListener("click", () => { renderStats(); openPanel("panel-stats"); });
    $("#btn-close-stats").addEventListener("click", () => closePanel($("#panel-stats")));

    document.querySelectorAll("[data-close-panel]").forEach((btn) => {
      btn.addEventListener("click", (e) => closePanel(e.currentTarget.closest(".panel")));
    });
    document.querySelectorAll(".panel").forEach((panel) => {
      panel.addEventListener("click", (e) => { if (e.target === panel) closePanel(panel); });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      document.querySelectorAll(".panel.open").forEach(closePanel);
      if (overlayResult.classList.contains("open")) hideResult();
    });
  }

  /* =========================================================
     INIT
     ========================================================= */
  function init() {
    loadState();
    applySettings();
    updateScoreboard();
    wireEvents();
    // Unlock audio context on first user gesture (autoplay policies)
    const unlock = () => { try { ctx().resume(); } catch (e) {} document.removeEventListener("pointerdown", unlock); };
    document.addEventListener("pointerdown", unlock, { once: true });
  }

  document.addEventListener("DOMContentLoaded", init);
})();

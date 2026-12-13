'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const BOMB = 8;
const BOMB_CHANCE = 0.15;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#ff5252', // bomba
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[BOMB]],                                    // bomba: no sale en el sorteo normal
];

const GRID_COLORS = { dark: '#22222e', light: '#e2e4ee' };

// Cada skin define su paleta (mismos índices que COLORS) y su función de dibujo
// de bloque. `grid` opcional fuerza el color de la cuadrícula en cualquier tema.
const SKINS = {
  retro: { label: 'Retro', colors: COLORS, drawCell: drawCellRetro },
  neon: {
    label: 'Neon',
    colors: [null, '#00f0ff', '#fff200', '#d400ff', '#39ff14', '#ff1744', '#2979ff', '#ff9100', '#ff0055'],
    drawCell: drawCellNeon,
    grid: '#16162a',
  },
  pastel: {
    label: 'Pastel',
    colors: [null, '#a8e6ef', '#fff1b8', '#d9b8f0', '#b9eac0', '#f7b9b9', '#b8d4f5', '#fbd3a5', '#f59ab0'],
    drawCell: drawCellPastel,
  },
  pixel: {
    label: 'Pixel art',
    colors: [null, '#29b6d6', '#f2c230', '#9c3fb5', '#4caf50', '#d84343', '#3f78d6', '#e67e22', '#c62828'],
    drawCell: drawCellPixel,
  },
};

// El skin es una preferencia, no estado de partida: init() no lo reinicia.
let skin = 'retro';

const LINE_SCORES = [0, 100, 300, 500, 800];

const RECORDS_KEY = 'tetris-records';
const TOP_SIZE = 5;

// Récords: { top: [{ name, score }], bestCombo, maxLines }
function loadRecords() {
  const empty = { top: [], bestCombo: 0, maxLines: 0 };
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!r || !Array.isArray(r.top)) return empty;
    return {
      top: r.top.filter(e => e && Number.isFinite(e.score)).slice(0, TOP_SIZE),
      bestCombo: Number(r.bestCombo) || 0,
      maxLines: Number(r.maxLines) || 0,
    };
  } catch (e) { return empty; }
}

function saveRecords(r) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(r)); } catch (e) { /* almacenamiento no disponible */ }
}

// Posición (0-based) que ocuparía la puntuación en el top, o -1 si no entra
function rankFor(s, top) {
  if (s <= 0) return -1;
  let i = top.findIndex(e => s > e.score);
  if (i === -1) i = top.length;
  return i < TOP_SIZE ? i : -1;
}

function renderRecords(listEl, extraEl, r, highlight) {
  listEl.textContent = '';
  if (!r.top.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Sin records todavía';
    listEl.appendChild(li);
  }
  r.top.forEach((e, i) => {
    const li = document.createElement('li');
    if (i === highlight) li.className = 'highlight';
    const n = document.createElement('span');
    n.textContent = `${i + 1}. ${e.name}`;
    const s = document.createElement('span');
    s.textContent = e.score.toLocaleString();
    li.append(n, s);
    listEl.appendChild(li);
  });
  extraEl.textContent = `Mejor combo: ${r.bestCombo} · Líneas máx.: ${r.maxLines}`;
}

function renderStartRecords() {
  renderRecords(document.getElementById('start-records-list'), document.getElementById('start-records-extra'), loadRecords(), -1);
}

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeBtn = document.getElementById('theme-toggle');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const bombsToggle = document.getElementById('bombs-toggle');
const pauseMenu = document.getElementById('pause-menu');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const recordForm = document.getElementById('record-form');
const recordName = document.getElementById('record-name');
const overRecords = document.getElementById('over-records');
const skinSelect = document.getElementById('skin-select');

// El tema es una preferencia, no estado de partida: init() no lo reinicia.
let theme = 'dark';

// Los fija la pantalla de inicio, antes de init()
let bombsEnabled = false;
let waitingStart = true;
// Preferencia del menú de pausa: sobrevive a init()
let startLevel = 1;

let combo, bestCombo, pendingRank;
let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = bombsEnabled && Math.random() < BOMB_CHANCE
    ? BOMB
    : Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Destruye el área 3x3 centrada en (cx, cy)
function explode(cx, cy) {
  let destroyed = 0;
  for (let r = Math.max(0, cy - 1); r <= Math.min(ROWS - 1, cy + 1); r++)
    for (let c = Math.max(0, cx - 1); c <= Math.min(COLS - 1, cx + 1); c++)
      if (board[r][c]) {
        board[r][c] = 0;
        destroyed++;
      }
  score += destroyed * 10 * level;
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    combo++;
    bestCombo = Math.max(bestCombo, combo);
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = speedFor(level);
    updateHUD();
  } else {
    combo = 0;
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  if (current.type === BOMB) {
    explode(current.x, current.y);
  } else {
    merge();
  }
  clearLines();
  updateHUD();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const sk = SKINS[skin];
  const color = sk.colors[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  if (colorIndex === BOMB) {
    if (skin === 'neon') { context.shadowColor = color; context.shadowBlur = 14; }
    drawBomb(context, x, y, size);
    context.shadowBlur = 0;
    context.globalAlpha = 1;
    return;
  }
  sk.drawCell(context, x * size, y * size, size, color);
  context.shadowBlur = 0;
  context.globalAlpha = 1;
}

function drawCellRetro(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

function drawCellNeon(context, px, py, size, color) {
  context.fillStyle = 'rgba(0,0,0,0.85)';
  context.fillRect(px + 2, py + 2, size - 4, size - 4);
  context.shadowColor = color;
  context.shadowBlur = 14;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  context.fillStyle = color;
  context.globalAlpha *= 0.35;
  context.fillRect(px + 6, py + 6, size - 12, size - 12);
}

function drawCellPastel(context, px, py, size, color) {
  const r = size * 0.28;
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(px + 1.5, py + 1.5, size - 3, size - 3, r);
  context.fill();
  context.fillStyle = 'rgba(255,255,255,0.45)';
  context.beginPath();
  context.roundRect(px + 5, py + 5, size - 14, size * 0.18, size * 0.09);
  context.fill();
}

function drawCellPixel(context, px, py, size, color) {
  const u = size / 6; // rejilla de 6x6 "píxeles" por bloque
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  // borde oscuro
  context.fillStyle = 'rgba(0,0,0,0.45)';
  context.fillRect(px, py, size, u / 2 + 1);
  context.fillRect(px, py + size - u / 2 - 1, size, u / 2 + 1);
  context.fillRect(px, py, u / 2 + 1, size);
  context.fillRect(px + size - u / 2 - 1, py, u / 2 + 1, size);
  // textura: damero de píxeles claros y oscuros dentro del borde
  for (let i = 1; i < 5; i++)
    for (let j = 1; j < 5; j++) {
      if ((i + j) % 2) continue;
      context.fillStyle = i < 3 && j < 3 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.18)';
      context.fillRect(px + i * u, py + j * u, u, u);
    }
}

// Usa el fillStyle y globalAlpha que deja drawBlock()
function drawBomb(context, x, y, size) {
  const cx = x * size + size / 2;
  const cy = y * size + size / 2 + 2;
  context.beginPath();
  context.arc(cx, cy, size / 2 - 4, 0, Math.PI * 2);
  context.fill();
  // brillo
  context.fillStyle = 'rgba(255,255,255,0.5)';
  context.beginPath();
  context.arc(cx - size / 8, cy - size / 8, size / 12, 0, Math.PI * 2);
  context.fill();
  // mecha
  context.strokeStyle = '#ffb74d';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(cx, cy - size / 2 + 4);
  context.quadraticCurveTo(cx + 2, cy - size / 2, cx + 7, cy - size / 2);
  context.stroke();
}

function drawGrid() {
  ctx.strokeStyle = SKINS[skin].grid || GRID_COLORS[theme];
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // en game over la pieza nueva no cabe: dibujarla la superpondría a las fijadas
  if (gameOver) return;

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  draw(); // muestra el tablero final, incluida la última pieza fijada
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;

  const r = loadRecords();
  r.bestCombo = Math.max(r.bestCombo, bestCombo);
  r.maxLines = Math.max(r.maxLines, lines);
  pendingRank = rankFor(score, r.top);
  saveRecords(r);
  // La partida pendiente se muestra resaltada en su hueco hasta guardar el nombre
  const shown = { ...r, top: [...r.top] };
  if (pendingRank >= 0) shown.top.splice(pendingRank, 0, { name: '…', score });
  renderRecords(document.getElementById('over-records-list'), document.getElementById('over-records-extra'), shown, pendingRank);
  overRecords.classList.remove('hidden');
  recordForm.classList.toggle('hidden', pendingRank < 0);
  recordName.value = '';
  overlay.classList.remove('hidden');
  if (pendingRank >= 0) recordName.focus();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    pauseMenu.classList.add('hidden');
    if (document.activeElement) document.activeElement.blur();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    pauseControls.classList.add('hidden');
    controlsBtn.setAttribute('aria-expanded', 'false');
    startLevelSelect.value = String(startLevel);
    pauseMenu.classList.remove('hidden');
    resumeBtn.focus();
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  // endGame() puede ocurrir dentro de este mismo frame, donde cancelar no sirve
  if (!gameOver) animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = speedFor(level);
  combo = 0;
  bestCombo = 0;
  pendingRank = -1;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  pauseMenu.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

function showStartScreen() {
  waitingStart = true;
  cancelAnimationFrame(animId);
  overlay.classList.add('hidden');
  pauseMenu.classList.add('hidden');
  renderStartRecords();
  startScreen.classList.remove('hidden');
}

document.addEventListener('keydown', e => {
  if (waitingStart) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!e.repeat) togglePause();
    return;
  }
  // Con el menú de pausa abierto, el teclado no mueve la pieza
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', showStartScreen);

for (let l = 1; l <= 10; l++) startLevelSelect.add(new Option(l, l));

resumeBtn.addEventListener('click', togglePause);

pauseRestartBtn.addEventListener('click', () => {
  pauseRestartBtn.blur();
  init();
});

controlsBtn.addEventListener('click', () => {
  const show = pauseControls.classList.toggle('hidden') === false;
  controlsBtn.setAttribute('aria-expanded', String(show));
});

startLevelSelect.addEventListener('change', () => {
  startLevel = Number(startLevelSelect.value);
});

recordForm.addEventListener('submit', e => {
  e.preventDefault();
  if (pendingRank < 0) return;
  const r = loadRecords();
  // Recalcula el hueco por si cambió el top (p. ej. otra pestaña)
  const rank = rankFor(score, r.top);
  if (rank >= 0) {
    r.top.splice(rank, 0, { name: recordName.value.trim().slice(0, 10) || 'Anónimo', score });
    r.top = r.top.slice(0, TOP_SIZE);
    saveRecords(r);
  }
  pendingRank = -1;
  recordForm.classList.add('hidden');
  renderRecords(document.getElementById('over-records-list'), document.getElementById('over-records-extra'), r, rank);
});

resetRecordsBtn.addEventListener('click', () => {
  if (!confirm('¿Borrar todos los records?')) return;
  try { localStorage.removeItem(RECORDS_KEY); } catch (e) { /* nada que borrar */ }
  renderStartRecords();
  resetRecordsBtn.blur();
});

startBtn.addEventListener('click', () => {
  bombsEnabled = bombsToggle.checked;
  waitingStart = false;
  startScreen.classList.add('hidden');
  startBtn.blur(); // evita que Space reactive el botón
  init();
});

function setTheme(t) {
  theme = t;
  const light = t === 'light';
  document.documentElement.dataset.theme = t;
  themeBtn.textContent = light ? 'Modo oscuro' : 'Modo claro';
  themeBtn.setAttribute('aria-pressed', String(light));
  try { localStorage.setItem('theme', t); } catch (e) { /* almacenamiento no disponible */ }
  // El canvas no se repinta solo en pausa o game over
  if (current) draw();
  if (next) drawNext();
}

themeBtn.addEventListener('click', () => {
  setTheme(theme === 'light' ? 'dark' : 'light');
  themeBtn.blur(); // evita que Space reactive el botón
});

function setSkin(name) {
  if (!SKINS[name]) name = 'retro';
  skin = name;
  document.documentElement.dataset.skin = name;
  skinSelect.value = name;
  try { localStorage.setItem('skin', name); } catch (e) { /* almacenamiento no disponible */ }
  // El canvas no se repinta solo en pausa o game over
  if (current) draw();
  if (next) drawNext();
}

for (const key of Object.keys(SKINS)) {
  skinSelect.add(new Option(SKINS[key].label, key));
}

skinSelect.addEventListener('change', () => {
  setSkin(skinSelect.value);
  skinSelect.blur(); // evita que las flechas/Space sigan actuando sobre el select
});

try {
  setSkin(localStorage.getItem('skin') || 'retro');
} catch (e) { setSkin('retro'); }

try {
  if (localStorage.getItem('theme') === 'light') setTheme('light');
} catch (e) { /* se queda en oscuro */ }

showStartScreen();

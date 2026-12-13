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

const LINE_SCORES = [0, 100, 300, 500, 800];

const RECORDS_KEY = 'tetris-records';
const TOP_SIZE = 5;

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
const startRecordsEl = document.getElementById('start-records');
const overlayRecordsEl = document.getElementById('overlay-records');
const recordMsg = document.getElementById('record-msg');
const recordForm = document.getElementById('record-form');
const recordName = document.getElementById('record-name');

// El tema es una preferencia, no estado de partida: init() no lo reinicia.
let theme = 'dark';

// Los fija la pantalla de inicio, antes de init()
let bombsEnabled = false;
let waitingStart = true;

// Los récords persisten entre partidas: init() no los reinicia.
let records = { top: [], bestCombo: 0, maxLines: 0 };

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
// combo: fijados consecutivos que limpian líneas
let combo, maxCombo, pendingEntry, savedEntry;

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
  combo = cleared ? combo + 1 : 0;
  maxCombo = Math.max(maxCombo, combo);
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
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
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  if (colorIndex === BOMB) {
    drawBomb(context, x, y, size);
    context.globalAlpha = 1;
    return;
  }
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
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
  ctx.strokeStyle = GRID_COLORS[theme];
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

// Devuelve los récords guardados; si no se pueden leer, los que ya había en memoria
function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data) return { top: [], bestCombo: 0, maxLines: 0 };
    return {
      top: data.top
        .filter(e => e && typeof e.name === 'string' && Number.isFinite(e.score))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_SIZE),
      bestCombo: Number(data.bestCombo) || 0,
      maxLines: Number(data.maxLines) || 0,
    };
  } catch (e) {
    return records;
  }
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch (e) { /* sin almacenamiento: duran hasta recargar */ }
}

function qualifies(value) {
  return value > 0 && (records.top.length < TOP_SIZE || value > records.top[TOP_SIZE - 1].score);
}

// Con empate, la puntuación más antigua queda por delante
function withEntry(top, entry) {
  return [...top, entry].sort((a, b) => b.score - a.score).slice(0, TOP_SIZE);
}

// Los nombres los escribe el jugador: siempre textContent, nunca innerHTML
function addElement(parent, tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  parent.appendChild(el);
  return el;
}

function renderRecords(container) {
  container.textContent = '';
  addElement(container, 'p', 'RÉCORDS', 'label');

  const top = pendingEntry ? withEntry(records.top, pendingEntry) : records.top;
  if (top.length) {
    const list = addElement(container, 'ol', '', 'records-list');
    top.forEach((entry, i) => {
      const current = entry === pendingEntry || entry === savedEntry;
      const row = addElement(list, 'li', '', current ? 'highlight' : '');
      addElement(row, 'span', `${i + 1}.`);
      addElement(row, 'span', entry === pendingEntry ? 'Tú' : entry.name, 'record-name');
      addElement(row, 'span', entry.score.toLocaleString());
    });
  } else {
    addElement(container, 'p', 'Aún no hay récords', 'records-stats');
  }

  addElement(container, 'p',
    `Mejor combo: ${records.bestCombo} · Máx. líneas: ${records.maxLines}`, 'records-stats');

  const reset = addElement(container, 'button', 'Borrar récords', 'reset-records');
  reset.type = 'button';
  reset.addEventListener('click', () => {
    reset.blur(); // evita que Space reactive el botón
    if (!confirm('¿Borrar todos los récords?')) return;
    records = { top: [], bestCombo: 0, maxLines: 0 };
    savedEntry = null;
    saveRecords();
    renderRecords(container);
  });
}

// Guarda la puntuación que esperaba nombre; no hace nada si no hay ninguna
function savePendingEntry() {
  if (!pendingEntry) return;
  records = loadRecords();
  savedEntry = { name: recordName.value.trim() || 'Anónimo', score: pendingEntry.score };
  pendingEntry = null;
  records.top = withEntry(records.top, savedEntry);
  saveRecords();
  recordForm.classList.add('hidden');
  renderRecords(overlayRecordsEl);
}

// Actualiza las marcas de la partida y, si entra en el top, pide el nombre
function showGameOverRecords() {
  recordMsg.textContent = '¡Entras en el top 5!';
  records = loadRecords();
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords();

  pendingEntry = qualifies(score) ? { name: '', score } : null;
  recordMsg.classList.toggle('hidden', !pendingEntry);
  recordForm.classList.toggle('hidden', !pendingEntry);
  overlayRecordsEl.classList.remove('hidden');
  renderRecords(overlayRecordsEl);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  draw(); // muestra el tablero final, incluida la última pieza fijada
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  showGameOverRecords();
  overlay.classList.remove('hidden');
  if (pendingEntry) {
    recordName.select(); // conserva el nombre anterior, listo para sobrescribir
    recordName.focus();
  }
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    recordMsg.classList.add('hidden');
    recordForm.classList.add('hidden');
    overlayRecordsEl.classList.add('hidden');
    overlay.classList.remove('hidden');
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
  level = 1;
  paused = false;
  gameOver = false;
  combo = 0;
  maxCombo = 0;
  pendingEntry = null;
  savedEntry = null;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

function showStartScreen() {
  waitingStart = true;
  cancelAnimationFrame(animId);
  overlay.classList.add('hidden');
  records = loadRecords();
  savedEntry = null;
  renderRecords(startRecordsEl);
  startScreen.classList.remove('hidden');
}

document.addEventListener('keydown', e => {
  if (waitingStart) return;
  if (e.code === 'KeyP') { togglePause(); return; }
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

restartBtn.addEventListener('click', () => {
  savePendingEntry(); // reiniciar sin pulsar Guardar no pierde la puntuación
  showStartScreen();
});

recordForm.addEventListener('submit', e => {
  e.preventDefault();
  savePendingEntry();
  recordMsg.textContent = '¡Puntuación guardada!';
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

try {
  if (localStorage.getItem('theme') === 'light') setTheme('light');
} catch (e) { /* se queda en oscuro */ }

showStartScreen();

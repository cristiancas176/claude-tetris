'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const BOMB = 8;
const BOMB_CHANCE = 0.15;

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

// Rectángulo redondeado con fallback si no existe roundRect()
function roundRectPath(context, x, y, w, h, r) {
  context.beginPath();
  if (context.roundRect) {
    context.roundRect(x, y, w, h, r);
    return;
  }
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

// Cada skin: colors (mismos índices que el tipo de pieza, 8 = bomba), grid por tema,
// background del canvas (null = el del tema) y drawCell(context, px, py, size, color)
const SKINS = {
  retro: {
    name: 'Retro',
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#90caf9', '#ffb74d', '#ff5252'],
    grid: { dark: '#22222e', light: '#e2e4ee' },
    background: null,
    drawCell(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    name: 'Neon',
    colors: [null, '#00f5ff', '#fff700', '#d500f9', '#39ff14', '#ff1744', '#448aff', '#ff9100', '#ff3d00'],
    grid: { dark: '#16162a', light: '#16162a' },
    background: '#000000',
    drawCell(context, px, py, size, color) {
      context.shadowColor = color;
      context.shadowBlur = 12;
      context.fillStyle = color;
      context.fillRect(px + 2, py + 2, size - 4, size - 4);
      context.shadowBlur = 0;
      context.shadowColor = 'transparent';
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(px + 5, py + 5, size - 10, size - 10);
    },
  },
  pastel: {
    name: 'Pastel',
    colors: [null, '#a8e6ef', '#fff0b3', '#d7b8e8', '#b9e4c0', '#f5b8b8', '#b8d4f5', '#fdd5a8', '#f48fb1'],
    grid: { dark: '#2a2a3a', light: '#ececf4' },
    background: null,
    drawCell(context, px, py, size, color) {
      roundRectPath(context, px + 1.5, py + 1.5, size - 3, size - 3, size * 0.28);
      context.fillStyle = color;
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.35)';
      roundRectPath(context, px + 4, py + 4, size - 8, size * 0.22, 3);
      context.fill();
    },
  },
  pixel: {
    name: 'Pixel art',
    colors: [null, '#29b6f6', '#fbc02d', '#8e44ad', '#43a047', '#e53935', '#3949ab', '#fb8c00', '#d32f2f'],
    grid: { dark: '#1c1c28', light: '#dcdeea' },
    background: null,
    drawCell(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      // textura de damero con celdas de 1/5 del bloque
      const t = size / 5;
      context.fillStyle = 'rgba(255,255,255,0.18)';
      for (let i = 1; i < 4; i++)
        for (let j = 1; j < 4; j++)
          if ((i + j) % 2 === 0) context.fillRect(px + i * t, py + j * t, t, t);
      // bordes claro (arriba/izquierda) y oscuro (abajo/derecha)
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.fillRect(px, py, size, 2);
      context.fillRect(px, py, 2, size);
      context.fillStyle = 'rgba(0,0,0,0.45)';
      context.fillRect(px, py + size - 2, size, 2);
      context.fillRect(px + size - 2, py, 2, size);
    },
  },
};

const SCORES_KEY = 'tetris-highscores';
const RECORDS_KEY = 'tetris-records';
const MAX_SCORES = 5;
const MAX_NAME = 12;

const LINE_SCORES = [0, 100, 300, 500, 800];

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
const skinSelect = document.getElementById('skin-select');
const pauseMenu = document.getElementById('pause-menu');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level');
const startRecordsEl = document.getElementById('start-records');
const overlayRecordsEl = document.getElementById('overlay-records');
const nameEntry = document.getElementById('name-entry');
const nameInput = document.getElementById('name-input');
const saveBtn = document.getElementById('save-btn');
const resetRecordsBtn = document.getElementById('reset-records-btn');

// El tema es una preferencia, no estado de partida: init() no lo reinicia.
let theme = 'dark';
// Igual que el tema, la skin es una preferencia (localStorage 'skin')
let skin = 'retro';

// Los fija la pantalla de inicio, antes de init()
let bombsEnabled = false;
let waitingStart = true;

// Preferencia del menú de pausa: se aplica en la próxima init(); init() no la reinicia.
let startLevel = 1;

const levelInterval = lv => Math.max(100, 1000 - (lv - 1) * 90);

let board, combo, maxCombo, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

// Entrada pendiente de guardar (game over con puntuación en el top) y última guardada
let pendingEntry = null;
let savedEntry = null;


// ---- Récords (localStorage) ----
function loadScores() {
  try {
    const data = JSON.parse(localStorage.getItem(SCORES_KEY));
    if (!Array.isArray(data)) return [];
    return data
      .filter(e => e && Number.isFinite(e.score))
      .map(e => ({
        name: String(e.name ?? '').slice(0, MAX_NAME),
        score: e.score,
        lines: Number(e.lines) || 0,
        combo: Number(e.combo) || 0,
        date: String(e.date ?? ''),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES);
  } catch (e) {
    return [];
  }
}

function saveScores(list) {
  try { localStorage.setItem(SCORES_KEY, JSON.stringify(list)); } catch (e) { /* almacenamiento no disponible */ }
}

function loadRecords() {
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS_KEY));
    return { bestCombo: Number(r && r.bestCombo) || 0, maxLines: Number(r && r.maxLines) || 0 };
  } catch (e) {
    return { bestCombo: 0, maxLines: 0 };
  }
}

function saveRecords(r) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(r)); } catch (e) { /* almacenamiento no disponible */ }
}

function qualifies(sc) {
  if (sc <= 0) return false;
  const list = loadScores();
  return list.length < MAX_SCORES || sc > list[list.length - 1].score;
}

// Pinta la tabla en `container`. `extra` es una entrada aún sin guardar que se
// inserta en su posición; `highlight` es la entrada a resaltar (extra o guardada).
function renderRecords(container, extra, highlight) {
  const list = loadScores();
  if (extra) {
    list.push(extra);
    list.sort((a, b) => b.score - a.score);
    list.length = Math.min(list.length, MAX_SCORES);
  }
  container.textContent = '';
  const title = document.createElement('p');
  title.className = 'records-title';
  title.textContent = 'RÉCORDS';
  container.appendChild(title);

  if (!list.length) {
    const empty = document.createElement('p');
    empty.className = 'records-empty';
    empty.textContent = 'Sin récords todavía';
    container.appendChild(empty);
  } else {
    const table = document.createElement('table');
    table.className = 'records-table';
    list.forEach((e, i) => {
      const tr = document.createElement('tr');
      const isHi = highlight && (e === highlight || e.date === highlight.date);
      if (isHi) tr.className = 'highlight';
      [i + 1, e.name || 'Anónimo', e.score.toLocaleString()].forEach((v, k) => {
        const td = document.createElement('td');
        td.textContent = v;
        if (k === 2) td.className = 'num';
        tr.appendChild(td);
      });
      table.appendChild(tr);
    });
    container.appendChild(table);
  }
  const r = loadRecords();
  const best = document.createElement('p');
  best.className = 'records-best';
  best.textContent = `Mejor combo: ${r.bestCombo} · Líneas máx.: ${r.maxLines}`;
  container.appendChild(best);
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
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.max(startLevel, Math.floor(lines / 10) + 1);
    dropInterval = levelInterval(level);
    updateHUD();
  }
  return cleared;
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
  const cleared = clearLines();
  combo = cleared ? combo + 1 : 0;
  if (combo > maxCombo) maxCombo = combo;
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
    drawBomb(context, x, y, size);
  } else {
    sk.drawCell(context, x * size, y * size, size, color);
  }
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
  ctx.strokeStyle = SKINS[skin].grid[theme];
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

  // Récords históricos de combo y líneas, aunque la puntuación no entre en el top
  const rec = loadRecords();
  rec.bestCombo = Math.max(rec.bestCombo, maxCombo);
  rec.maxLines = Math.max(rec.maxLines, lines);
  saveRecords(rec);

  savedEntry = null;
  pendingEntry = qualifies(score)
    ? { name: '', score, lines, combo: maxCombo, date: new Date().toISOString() }
    : null;
  nameEntry.classList.toggle('hidden', !pendingEntry);
  if (pendingEntry) {
    nameInput.value = '';
    nameInput.maxLength = MAX_NAME;
    // Pequeño retraso: una tecla mantenida pulsada no debe escribirse en el campo
    setTimeout(() => { if (pendingEntry) nameInput.focus(); }, 400);
  }
  renderRecords(overlayRecordsEl, pendingEntry, pendingEntry);
  overlayRecordsEl.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    pauseMenu.classList.add('hidden');
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    // el selector refleja el nivel inicial guardado; los controles empiezan ocultos
    startLevelSelect.value = String(startLevel);
    pauseControls.classList.add('hidden');
    controlsBtn.setAttribute('aria-expanded', 'false');
    pauseMenu.classList.remove('hidden');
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
  combo = 0;
  maxCombo = 0;
  pendingEntry = null;
  savedEntry = null;
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = levelInterval(level);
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
  renderRecords(startRecordsEl);
  startScreen.classList.remove('hidden');
}

document.addEventListener('keydown', e => {
  // Las teclas escritas en un campo de texto no llegan al juego
  if (e.target && e.target.tagName === 'INPUT') return;
  if (waitingStart) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    // Esc dentro del desplegable de nivel solo lo cierra; las repeticiones no alternan la pausa
    if (e.repeat || e.target === startLevelSelect) return;
    togglePause();
    return;
  }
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

function commitEntry() {
  if (!pendingEntry) return;
  pendingEntry.name = nameInput.value.trim().slice(0, MAX_NAME) || 'Anónimo';
  const list = loadScores();
  list.push(pendingEntry);
  list.sort((a, b) => b.score - a.score);
  saveScores(list.slice(0, MAX_SCORES));
  savedEntry = pendingEntry;
  pendingEntry = null;
  nameEntry.classList.add('hidden');
  renderRecords(overlayRecordsEl, null, savedEntry);
}

saveBtn.addEventListener('click', commitEntry);
nameInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') commitEntry();
});

resetRecordsBtn.addEventListener('click', () => {
  if (!confirm('¿Borrar todos los récords?')) return;
  try {
    localStorage.removeItem(SCORES_KEY);
    localStorage.removeItem(RECORDS_KEY);
  } catch (e) { /* almacenamiento no disponible */ }
  renderRecords(startRecordsEl);
  resetRecordsBtn.blur();
});

restartBtn.addEventListener('click', () => {
  // Evita perder la puntuación por un clic accidental mientras se escribe el nombre
  if (pendingEntry && !confirm('¿Salir sin guardar tu puntuación?')) return;
  pendingEntry = null;
  showStartScreen();
});

resumeBtn.addEventListener('click', () => {
  resumeBtn.blur(); // evita que Space reactive el botón
  if (paused) togglePause();
});

// Nueva partida con las mismas opciones, sin pasar por la pantalla de inicio
pauseRestartBtn.addEventListener('click', () => {
  pauseRestartBtn.blur();
  init();
});

controlsBtn.addEventListener('click', () => {
  const hidden = pauseControls.classList.toggle('hidden');
  controlsBtn.setAttribute('aria-expanded', String(!hidden));
  controlsBtn.blur();
});

startLevelSelect.addEventListener('change', () => {
  startLevel = Number(startLevelSelect.value) || 1;
  startLevelSelect.blur(); // evita que las flechas cambien el valor al volver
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

function setSkin(name) {
  if (!SKINS[name]) name = 'retro';
  skin = name;
  const bg = SKINS[name].background || '';
  canvas.style.background = bg;
  nextCanvas.style.background = bg;
  skinSelect.value = name;
  try { localStorage.setItem('skin', name); } catch (e) { /* almacenamiento no disponible */ }
  // El canvas no se repinta solo en pausa o game over
  if (current) draw();
  if (next) drawNext();
}

skinSelect.addEventListener('keydown', e => e.stopPropagation()); // no pausar/mover mientras se usa el select
skinSelect.addEventListener('change', () => {
  setSkin(skinSelect.value);
  skinSelect.blur(); // evita que las flechas o Space cambien la skin durante la partida
});

themeBtn.addEventListener('click', () => {
  setTheme(theme === 'light' ? 'dark' : 'light');
  themeBtn.blur(); // evita que Space reactive el botón
});

try {
  if (localStorage.getItem('theme') === 'light') setTheme('light');
} catch (e) { /* se queda en oscuro */ }

try {
  setSkin(localStorage.getItem('skin') || 'retro');
} catch (e) { setSkin('retro'); }

showStartScreen();

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Tetris in vanilla JavaScript on HTML5 Canvas. No dependencies, `package.json`, bundler, linter or tests; keep it that way unless asked otherwise. `README.md`, the UI text and `<html lang>` are in Spanish (some HUD labels such as `SCORE` and `NEXT` are in English).

## Running

There is no build step. Open `index.html` directly (`start index.html` on Windows) or serve the folder statically:

```bash
python -m http.server 8000   # or: npx serve .
```

Changes are verified by playing the game in a browser. `node --check game.js` is a quick syntax check.

## Architecture

All logic lives in `game.js`, loaded as a classic script (not a module) at the end of `<body>`. It looks up DOM elements by id at load time and calls `init()` immediately, so ids in `index.html` and the script must stay in sync.

- **State** is a set of module-level `let` variables (`board`, `current`, `next`, `score`, `level`, `paused`, `gameOver`, `animId`, ...). `init()` resets all of them, so any new per-game state must be reset there. It runs from the start button: load and restart both go through `showStartScreen()`, which sets `waitingStart` (input is ignored meanwhile) and where `bombsEnabled` is chosen. The pause menu's restart button calls `init()` directly. `startLevel`, chosen in the pause menu, is a preference that `init()` reads but does not reset.
- **Piece type, color and cell value are the same number.** `PIECES[n]` is a square matrix filled with `n`, `SKINS[skin].colors[n]` is its color, and `board[r][c]` stores `0` or `n`. Adding a piece means updating `PIECES`, the `colors` of every skin and the hard-coded `7` in `randomPiece()`.
- **Bomb power-up:** type `8` (`BOMB`) is outside the normal `1..7` draw: `randomPiece()` returns it with probability `BOMB_CHANCE` when `bombsEnabled`. `lockPiece()` calls `explode()` instead of `merge()` for it, so it never lands in `board`, and `drawBlock()` renders it as a circle.
- **Skins:** each `SKINS` entry holds `colors`, `grid` (per theme), `ghostAlpha`, `drawBlock` and `drawBomb`. `setSkin()` also sets `data-skin` on `<html>`, which `style.css` uses to restyle the page on top of the light/dark variables; `neon` ignores the theme and disables its button. Skin and theme are preferences in `localStorage`, not reset by `init()`.
- **Collision** goes through `collide(shape, ox, oy)` for movement, rotation (`tryRotate` wall kicks), gravity, ghost projection and game-over detection.
- **Piece lifecycle:** `lockPiece()` → `merge()` → `clearLines()` → `spawn()`; `spawn()` calls `endGame()` if the new piece already collides. `lockPiece()` is reached from the `requestAnimationFrame` loop, soft drop and hard drop.
- **Loop control:** `loop()` schedules the next frame unconditionally after running. `endGame()` and `togglePause()` can only cancel an already scheduled frame, so when `endGame()` is triggered from inside `loop()` (via gravity), the cancel does not stop it.
- **Rendering:** `draw()` repaints the whole board every frame; the next-piece canvas is redrawn only in `spawn()`. The HUD is not bound to state: call `updateHUD()` after changing score, lines or level.
- **Records:** `records` (top 5, `bestCombo`, `maxLines`) persists in `localStorage` under `tetris-records` and is not reset by `init()`. `renderRecords()` builds the same block into `#start-records` and `#overlay-records`; player names go in via `textContent` only. `combo` is updated in `clearLines()`, so it counts consecutive locks that clear lines.
- **Overlays:** `#start-screen`, `#pause-menu` and `#overlay` (game over only) are toggled with the `hidden` class. While paused, only `P` / `Escape` act.

## Coupled values

- `COLS`, `ROWS` and `BLOCK` must match the `width`/`height` of `<canvas id="board">` in `index.html` (`COLS × BLOCK` by `ROWS × BLOCK`).
- `#next-canvas` is 120×120, which assumes the 4×4 grid of 30px cells hard-coded in `drawNext()`.
- Speed comes from `dropIntervalFor(level)`, used by both `init()` and `clearLines()`.
- Controls are documented in four places: the `keydown` handler, the side panel and the pause menu in `index.html`, and the table in `README.md`.

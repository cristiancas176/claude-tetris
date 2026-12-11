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

- **State** is a set of module-level `let` variables (`board`, `current`, `next`, `score`, `level`, `paused`, `gameOver`, `animId`, ...). `init()` resets all of them, so any new per-game state must be reset there. It runs from the start button: load and restart both go through `showStartScreen()`, which sets `waitingStart` (input is ignored meanwhile) and where `bombsEnabled` is chosen.
- **Piece type, color and cell value are the same number.** `PIECES[n]` is a square matrix filled with `n`, `SKINS[skin].colors[n]` is its color, and `board[r][c]` stores `0` or `n`. Adding a piece means updating `PIECES`, every `SKINS[*].colors` and the hard-coded `7` in `randomPiece()`.
- **Bomb power-up:** type `8` (`BOMB`) is outside the normal `1..7` draw: `randomPiece()` returns it with probability `BOMB_CHANCE` when `bombsEnabled`. `lockPiece()` calls `explode()` instead of `merge()` for it, so it never lands in `board`, and `drawBlock()` renders it as a circle.
- **High scores:** top 5 in `localStorage` key `tetris-highscores`, plus `tetris-records` (best combo, max lines). `endGame()` updates the records and sets `pendingEntry` if the score qualifies; `commitEntry()` saves it. `combo`/`maxCombo` are updated in `lockPiece()`. The `keydown` handler ignores events targeting an `INPUT`. Names are rendered with `textContent`.
- **Collision** goes through `collide(shape, ox, oy)` for movement, rotation (`tryRotate` wall kicks), gravity, ghost projection and game-over detection.
- **Piece lifecycle:** `lockPiece()` → `merge()` → `clearLines()` → `spawn()`; `spawn()` calls `endGame()` if the new piece already collides. `lockPiece()` is reached from the `requestAnimationFrame` loop, soft drop and hard drop.
- **Loop control:** `loop()` schedules the next frame unconditionally after running. `endGame()` and `togglePause()` can only cancel an already scheduled frame, so when `endGame()` is triggered from inside `loop()` (via gravity), the cancel does not stop it.
- **Skins:** `SKINS` (`retro`, `neon`, `pastel`, `pixel`) holds per skin `colors` (indexed by piece type, 8 = bomb; there is no global `COLORS`), `grid` per theme (there is no `GRID_COLORS`), canvas `background` and `drawCell()`. `drawBlock()` delegates to the active skin and draws the bomb as a circle with the skin's color. `skin` is a preference like `theme` (localStorage key `skin`): `init()` does not reset it, and `setSkin()` repaints. Adding a piece means extending every skin's `colors`.
- **Rendering:** `draw()` repaints the whole board every frame; the next-piece canvas is redrawn only in `spawn()`. The HUD is not bound to state: call `updateHUD()` after changing score, lines or level.
- **Overlay:** game over uses `#overlay`; pause has its own `#pause-menu` (resume, restart via `init()`, controls list, `startLevel` select). Both toggled with the `hidden` class. `startLevel` is a preference like `theme`: `init()` uses it but does not reset it.

## Coupled values

- `COLS`, `ROWS` and `BLOCK` must match the `width`/`height` of `<canvas id="board">` in `index.html` (`COLS × BLOCK` by `ROWS × BLOCK`).
- `#next-canvas` is 120×120, which assumes the 4×4 grid of 30px cells hard-coded in `drawNext()`.
- Initial speed is set by `dropInterval = 1000` in `init()`, and the per-level formula in `clearLines()` repeats that base.
- Initial speed also depends on `startLevel` through `levelInterval()`. Controls are documented in three places: the `keydown` handler, the panel in `index.html` and the table in `README.md`.

# Tic Tac Toe — Premium Web Edition

A modern, glassmorphic Tic Tac Toe game built with plain HTML, CSS, and JavaScript. Play a friend on the same screen, or challenge an AI opponent powered by the minimax algorithm — no build tools, no backend, no dependencies beyond a font and an icon set loaded from a CDN.

![status](https://img.shields.io/badge/status-ready-22d3ee) ![stack](https://img.shields.io/badge/stack-HTML%20%7C%20CSS%20%7C%20JS-8b5cf6) ![backend](https://img.shields.io/badge/backend-none-f472b6)

## Screenshots

> Replace these with real captures once you've run the app locally.

| Home | Game | Statistics |
|---|---|---|
| `screenshots/home.png` | `screenshots/game.png` | `screenshots/stats.png` |

## Features

**Gameplay**
- Player vs Player and Player vs AI modes
- AI with Easy (random), Medium (blocks/wins when obvious), and Hard (minimax, unbeatable) difficulty
- Win, draw, and winning-line detection with an animated glowing line and glowing cells
- Undo last move (undoes both AI and human turns in vs-AI mode, so it's always the human's turn again)
- Restart current game, reset scoreboard, and a live match timer + move counter

**Scoreboard & statistics**
- Wins per player, draws, games played, win rate, and longest win streak
- Recent match history with mode and timestamp
- Everything persists to `localStorage`, so refreshing the browser never loses your progress

**Interface**
- Glassmorphism UI with an animated gradient background and drifting ghost "×/○" glyphs
- Dark and light themes, three board accent palettes, and a Settings panel to rename players
- Sound effects (click, move, win, draw) synthesized live with the Web Audio API — no audio files to download, and a one-tap mute
- Confetti burst on a win, cell-pop animation on every move, and a global "reduce animations" toggle that also respects `prefers-reduced-motion`
- Fully responsive (desktop, laptop, tablet, mobile) using CSS Grid and Flexbox
- Keyboard accessible: every control is reachable by Tab, board cells are real `<button>` elements, moves and turn changes are announced to screen readers via an `aria-live` region, and focus states are always visible

## Project structure

```
tic-tac-toe/
│
├── index.html        # Home screen, game screen, settings & stats panels, result overlay
├── style.css          # Design tokens, layout, animations, responsive rules
├── script.js           # Game engine: rules, minimax AI, state, sound, persistence
├── assets/
│      logo.svg        # Brand mark / favicon (vector, so it's crisp at any size)
├── README.md
```

> **Note on assets:** the brief's folder layout lists `logo.png`, `click.mp3`, `win.mp3`, `draw.mp3`, and `background.jpg`. This build ships a vector `logo.svg` instead of a PNG (same purpose, no rasterization needed) and generates all sound effects live with the Web Audio API instead of shipping `.mp3` files, and the background is a CSS animated gradient instead of a static `background.jpg`. That keeps the whole game to three text files with zero binary dependencies and an instant load. If you'd rather use your own audio and imagery, drop the files into `assets/` and swap the `sounds` object in `script.js` for `<audio>` elements, and add a `background-image` rule to `.bg-scene` in `style.css`.

## Installation

No installation required — there is no build step and no package manager involved.

```bash
git clone <your-repo-url>
cd tic-tac-toe
```

## How to run

Open `index.html` directly in a browser, or serve the folder locally (recommended, since some browsers restrict `localStorage`/fonts on `file://` URLs):

```bash
# Option 1 — Python
python3 -m http.server 8000

# Option 2 — Node
npx serve .
```

Then visit `http://localhost:8000`.

## Deployment

**GitHub Pages**
1. Push this folder to a GitHub repository.
2. Repository **Settings → Pages → Source**, select the `main` branch and `/ (root)`.
3. Your game is live at `https://<username>.github.io/<repo-name>/`.

**Vercel**
1. `npm i -g vercel` (or use the Vercel dashboard).
2. From the project folder, run `vercel`, and accept the defaults — it's a static site, no framework preset needed.

**Netlify**
1. Drag and drop the `tic-tac-toe` folder onto [app.netlify.com/drop](https://app.netlify.com/drop), or connect the repo and set the publish directory to `/`.

No environment variables, servers, or databases are needed anywhere.

## How the AI works

Hard mode implements **minimax with alpha-beta pruning**: the AI recursively simulates every possible continuation of the game, scores a finished board (+10 for an AI win, −10 for a human win, 0 for a draw, adjusted by search depth so it prefers faster wins and slower losses), and picks the move that maximizes its guaranteed outcome. Because Tic Tac Toe is a "solved" game, correct minimax play from either side never loses — Hard mode is genuinely unbeatable, at best forced to a draw. Medium mode only checks one move ahead (take a winning move, otherwise block an opponent's winning move, otherwise play randomly), so it's intentionally beatable. Easy mode moves at random.

## Future improvements

- Player avatars and custom board-color picker beyond the three built-in accents
- Achievements/badges and a lightweight level system tied to the win streak
- Share-score and screenshot-to-clipboard buttons
- Online multiplayer via WebRTC or a small realtime backend
- Swap the synthesized sound effects for custom-recorded `.mp3` assets

## License

Free to use, modify, and deploy for personal or commercial projects.

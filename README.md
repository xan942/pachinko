# Pachinko

A 2D pachinko game, live at **https://footprintz.fyi/pachinko/** as part of [footprintz](https://github.com/xan942/footprintz).

Aim with the mouse, set the power with the wheel or the slider, and click to drop. Pegs pay money, add multipliers or push the ball, and mines take part of its pot; the pockets at the bottom bank, double, pay a jackpot, give or take balls, or bust. Buy more balls from the shop; the run ends when you cash out or run out of balls and money, and your bank is your score. Enter three initials to put it on the global top-10 scoreboard.

Plain HTML, CSS and JavaScript with [Matter.js](https://brm.io/matter-js/) 0.20.0 (MIT) for the physics; no build step.

## Files

| File | What it does |
|---|---|
| `index.html`, `css/style.css` | Page, side panel and end-of-run dialog |
| `js/main.js` | Game loop: boards, launching, physics steps, drawing |
| `js/config.js` | Tuning values |
| `js/board.js`, `js/formations.js` | Random peg layouts and pocket order |
| `js/physics.js` | Matter.js world, pegs, balls |
| `js/input.js` | Aim, power and drop |
| `js/rng.js` | Seeded random numbers |
| `js/gameover.js`, `js/arcade.js` | End-of-run dialog and initials picker |
| `js/scoreboard.js` | Top 10 and score submission through `/api/scores` on footprintz.fyi |
| `js/vendor/matter.min.js` | Matter.js |

## Running it locally

```bash
# serve the game on http://127.0.0.1:8001
python3 -m http.server 8001 --bind 127.0.0.1
```

The scoreboard needs the live site.

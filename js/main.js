// main.js — the game loop: builds boards, launches balls, steps the physics and draws everything

import { BOARD, BALL, PEG, DROP, PHYSICS } from "./config.js"; // tuning values
import { makeRng, newSeed } from "./rng.js"; // seeded random numbers
import { generateBoard } from "./board.js"; // random peg layouts
import {
  createWorld,
  stepWorld,
  addPegs,
  removePeg,
  launchBall,
  removeBall,
  onPegTouch,
} from "./physics.js"; // Matter.js helpers
import { setupInput } from "./input.js"; // aim and power controls

const canvas = document.getElementById("board"); // the <canvas> the game is drawn on
const ctx = canvas.getContext("2d"); // its 2D drawing tools
const hud = {
  // HUD text that the game updates
  drops: document.getElementById("drops"), // drop counter
  lastPot: document.getElementById("last-pot"), // pot of the last ball to finish
  lastTouches: document.getElementById("last-touches"), // pegs that ball claimed
};

const engine = createWorld(); // physics world with walls
let pegs = []; // pegs on the current board
let balls = []; // balls on the board right now
let dropActive = false; // true from launch until every ball has left
let drops = 0; // the drop counter (score)
let simTime = 0; // simulation clock in ms; peg timers use it

// newBoard: clear the old pegs and build a fresh random board
function newBoard() {
  for (const peg of pegs) if (!peg.gone) removePeg(engine, peg); // remove any pegs still standing
  pegs = generateBoard(makeRng(newSeed())); // new layout from a new seed
  addPegs(engine, pegs); // give the new pegs bodies
}

// when a ball touches a peg: claim its value once, gray it out, start its timer
onPegTouch(engine, (ball, peg) => {
  if (peg.claimed) return; // already claimed: a gray peg gives nothing
  peg.claimed = true; // gray it out
  peg.claimedAt = simTime; // start the disappear countdown
  ball.pot += peg.value; // the ball carries the value away ($0 for a plain peg)
  ball.touches += 1; // count it, for playtesting
});

// a click starts a drop, but only when the last one has finished
const aim = setupInput(
  canvas, // the board receives mouse aim, wheel and clicks
  document.getElementById("power"), // the power slider
  document.getElementById("power-label"), // the "N%" text beside it
  (angleDeg, power) => {
    // runs on each click
    if (dropActive) return; // a drop is still running: ignore the click
    dropActive = true; // a drop is now running
    drops += 1; // score +1 at launch
    hud.drops.textContent = drops; // show the new count
    balls.push(launchBall(engine, angleDeg, power)); // launch the ball
  },
);

// step: one fixed slice of game time
function step() {
  stepWorld(engine); // move the physics forward
  simTime += PHYSICS.stepMs; // move the game clock with it
  for (const peg of pegs) {
    // check every peg's timer
    if (
      peg.claimed &&
      !peg.gone &&
      simTime - peg.claimedAt >= PEG.disappearMs
    ) {
      // claimed long enough ago
      removePeg(engine, peg); // take it out of the world
      peg.gone = true; // and stop drawing it
    }
  }
  for (const ball of balls) {
    // check every ball
    if (ball.position.y > BOARD.height + BALL.radius) {
      // it fell out of the bottom
      removeBall(engine, ball); // remove it
      ball.done = true; // mark it finished
      hud.lastPot.textContent = ball.pot; // show what it carried
      hud.lastTouches.textContent = ball.touches; // and how many pegs it claimed
    }
  }
  balls = balls.filter((b) => !b.done); // keep only balls still in play
  if (dropActive && balls.length === 0) {
    // every ball from this drop is gone
    dropActive = false; // the drop is over
    newBoard(); // show the next board, ready to aim at
  }
}

// circle: draw a filled circle
function circle(x, y, r) {
  ctx.beginPath(); // start a new shape
  ctx.arc(x, y, r, 0, Math.PI * 2); // a full circle
  ctx.fill(); // fill it with the current colour
}

// draw: paint the whole board once
function draw() {
  ctx.clearRect(0, 0, BOARD.width, BOARD.height); // wipe the last frame
  ctx.fillStyle = "#2a2a38"; // wall colour
  ctx.fillRect(0, 0, BOARD.wall, BOARD.height); // left wall
  ctx.fillRect(BOARD.width - BOARD.wall, 0, BOARD.wall, BOARD.height); // right wall
  for (const peg of pegs) {
    // every peg
    if (peg.gone) continue; // vanished pegs aren't drawn
    ctx.fillStyle = peg.claimed
      ? "#55556a"
      : peg.type === "value"
        ? "#5ad17a"
        : "#e8e8f0"; // gray if claimed, green if value, white if plain
    circle(peg.x, peg.y, PEG.radius); // the peg dot
  }
  if (!dropActive) {
    // between drops, show the aim
    const rad = (aim.angleDeg * Math.PI) / 180; // aim angle in radians
    const len = 20 + 80 * aim.power; // longer line = more power
    ctx.strokeStyle = "#f5c542"; // aim line colour
    ctx.lineWidth = 2; // aim line thickness
    ctx.beginPath(); // start the line
    ctx.moveTo(DROP.x, DROP.y); // from the drop point...
    ctx.lineTo(DROP.x + Math.sin(rad) * len, DROP.y + Math.cos(rad) * len); // ...out along the aim
    ctx.stroke(); // draw it
    ctx.fillStyle = "#f5c542"; // ball colour
    circle(DROP.x, DROP.y, BALL.radius); // the waiting ball
  }
  ctx.font = "12px monospace"; // pot label font
  ctx.textAlign = "center"; // centre labels over the ball
  for (const ball of balls) {
    // every ball in play
    const { x, y } = ball.position; // where it is now
    ctx.fillStyle = "#f5c542"; // ball colour
    circle(x, y, BALL.radius); // the ball
    ctx.fillStyle = "#ffffff"; // label colour
    ctx.fillText("$" + ball.pot, x, y - BALL.radius - 4); // its pot, floating above it
  }
}

// frame: runs once per screen refresh; physics runs in fixed steps, drawing as often as the screen allows
let last = performance.now(); // time of the previous frame
let pending = 0; // real time not yet simulated
function frame(now) {
  pending += Math.min(now - last, 250); // add the time since the last frame (capped after a pause)
  last = now; // remember this frame's time
  while (pending >= PHYSICS.stepMs) {
    // run as many fixed steps as that time covers
    step(); // one step
    pending -= PHYSICS.stepMs; // that time is now simulated
  }
  draw(); // paint the result
  requestAnimationFrame(frame); // ask for the next frame
}

newBoard(); // build the first board
requestAnimationFrame(frame); // start the loop

// main.js — the game loop: builds boards, launches balls, steps the physics and draws everything

import { BOARD, BALL, PEG, DROP, PHYSICS, COLORS, FLOATER } from "./config.js"; // tuning values
import { makeRng, newSeed } from "./rng.js"; // seeded random numbers
import { generateBoard } from "./board.js"; // random peg layouts
import {
  createWorld,
  stepWorld,
  addPegs,
  removePeg,
  createBall,
  launchBall,
  pushBall,
  portalBall,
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
let hits = []; // peg touches from this step, applied after the physics step
let floaters = []; // fading text above pegs that were just hit
let rng = makeRng(newSeed()); // random numbers for this board (push directions, split angles)
let dropActive = false; // true from launch until every ball has left
let drops = 0; // the drop counter (score)
let simTime = 0; // simulation clock in ms; peg timers and floaters use it
let dropPots = []; // pot of each ball that finished this drop (null = deleted by a mine)
let dropTouches = 0; // pegs claimed by all balls this drop

// newBoard: clear the old pegs and build a fresh random board
function newBoard() {
  for (const peg of pegs) if (!peg.gone) removePeg(engine, peg); // remove any pegs still standing
  rng = makeRng(newSeed()); // one seed drives the whole board and its random effects
  pegs = generateBoard(rng); // new layout
  addPegs(engine, pegs); // give the new pegs bodies
}

// addFloater: fading text above a peg, in that peg's colour
function addFloater(text, peg) {
  floaters.push({
    text,
    x: peg.x,
    y: peg.y - 10,
    color: peg.color,
    born: simTime,
  }); // starts just above the peg
}

// finishBall: take a ball off the board and record what it carried
function finishBall(ball, killed = false) {
  removeBall(engine, ball); // remove it from the world
  ball.done = true; // mark it finished
  dropPots.push(killed ? null : ball.pot); // its pot, or null if a mine deleted it
  dropTouches += ball.touches; // add its pegs to the drop's total
}

// showDropResult: "Last pot" = total of every ball's pot this drop, then each ball's pot
function showDropResult() {
  const total = dropPots.reduce((sum, p) => sum + Math.round(p ?? 0), 0); // add up the whole-dollar pots
  const each = dropPots.map((p) => (p === null ? "✕" : `$${Math.round(p)}`)); // each ball: "$4", or "✕" for a mine
  const word = dropPots.length === 1 ? "ball" : "balls"; // "1 ball", "3 balls"
  hud.lastPot.textContent = `${total} (${dropPots.length} ${word}: ${each.join(", ")})`; // e.g. 14 (3 balls: $2, $4, $8)
  hud.lastTouches.textContent = dropTouches; // pegs claimed by the whole drop
  dropPots = []; // empty the lists for the next drop
  dropTouches = 0; // and the count
}

// splitBall: the original ball carries on and new balls appear beside it; the pot is shared evenly
function splitBall(ball, n, peg) {
  const extra = Math.min(n - 1, BALL.maxOnBoard - balls.length); // new balls, within the board limit
  if (extra <= 0) return; // board full: the split does nothing
  const share = ball.pot / (extra + 1); // even share of the pot
  ball.pot = share; // the original keeps one share and its own additives
  const speed = Math.max(ball.speed, 2); // new balls leave at least this fast
  for (let i = 0; i < extra; i++) {
    // each new ball heads off at a different downward angle
    const dir = (Math.PI * (i + 1)) / (extra + 1) + (rng() - 0.5) * 0.4; // spread across the lower half, with a little randomness
    const x = ball.position.x + Math.cos(dir) * BALL.radius * 2.2; // start beside the original, not on top of it
    const y = ball.position.y + Math.sin(dir) * BALL.radius * 2.2; // (y grows downward, so these angles point down)
    balls.push(
      createBall(
        engine,
        x,
        y,
        Math.cos(dir) * speed,
        Math.sin(dir) * speed,
        ball.tier,
        share,
      ),
    ); // same tier, no additives
  }
  addFloater(`SPLIT ×${extra + 1}`, peg); // reveal what the cyan peg was
}

// applyHit: what a peg does to the ball that claimed it
function applyHit(ball, peg) {
  if (ball.done) return; // the ball already left this step (e.g. a mine got it first)
  switch (peg.type) {
    case "value": // green: money into the pot
      ball.pot += peg.value; // add the peg's value
      addFloater(`+$${peg.value}`, peg); // e.g. "+$2"
      break;
    case "additive": // blue: raise this ball's multiplier
      ball.adds += peg.add; // add it to the ball's additives
      addFloater(`+${peg.add}x`, peg); // e.g. "+0.4x"
      break;
    case "mine": {
      // red: takes part of the pot; the rarest tier deletes the ball
      const lost = ball.pot * peg.mine.take; // how much this tier takes
      addFloater(`−$${Math.round(lost)}${peg.mine.kill ? " ✕" : ""}`, peg); // e.g. "−$2", or "−$7 ✕" when deleted
      if (peg.mine.kill)
        finishBall(ball, true); // deleted, pot and all
      else ball.pot -= lost; // the ball carries on with the rest
      break;
    }
    case "push": // yellow: thrown in a random direction
      pushBall(ball, rng); // new direction and speed
      addFloater("PUSH", peg); // label it
      break;
    case "portal": // cyan: back to the drop point, keeping its pot
      if (ball.portals >= BALL.maxPortals) break; // used up its portals: nothing happens
      ball.portals += 1; // count this one
      portalBall(ball); // back to the top
      addFloater("PORTAL", peg); // reveal what the cyan peg was
      break;
    case "split2": // cyan: split in two
      splitBall(ball, 2, peg); // original + 1
      break;
    case "split3": // cyan: split in three
      splitBall(ball, 3, peg); // original + 2
      break;
  }
}

// when a ball touches a peg: claim it at once (it grays out), then apply its effect after the physics step
onPegTouch(engine, (ball, peg) => {
  if (peg.claimed) return; // already claimed: a gray peg gives nothing
  peg.claimed = true; // gray it out
  peg.claimedAt = simTime; // start the disappear countdown
  ball.touches += 1; // count it, for playtesting
  hits.push({ ball, peg }); // apply later, so Matter's bounce doesn't undo a push or portal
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
    balls.push(launchBall(engine, angleDeg, power, BALL.tier)); // launch the ball
  },
);

// step: one fixed slice of game time
function step() {
  stepWorld(engine); // move the physics forward
  simTime += PHYSICS.stepMs; // move the game clock with it
  const toApply = hits; // the touches from this step...
  hits = []; // ...and a fresh list for the next one
  for (const { ball, peg } of toApply) applyHit(ball, peg); // apply each peg's effect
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
    if (!ball.done && ball.position.y > BOARD.height + BALL.radius)
      finishBall(ball); // it fell out of the bottom
  }
  balls = balls.filter((b) => !b.done); // keep only balls still in play
  floaters = floaters.filter((f) => simTime - f.born < FLOATER.lifeMs); // drop floaters that have faded out
  if (dropActive && balls.length === 0) {
    // every ball from this drop is gone
    dropActive = false; // the drop is over
    showDropResult(); //total the drop's pots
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
  ctx.fillStyle = COLORS.wall; // wall colour
  ctx.fillRect(0, 0, BOARD.wall, BOARD.height); // left wall
  ctx.fillRect(BOARD.width - BOARD.wall, 0, BOARD.wall, BOARD.height); // right wall
  for (const peg of pegs) {
    // every peg
    if (peg.gone) continue; // vanished pegs aren't drawn
    ctx.fillStyle = peg.claimed ? COLORS.claimed : peg.color; // gray once claimed, its own colour before
    circle(peg.x, peg.y, PEG.radius); // the peg dot
  }
  if (!dropActive) {
    // between drops, show the aim
    const rad = (aim.angleDeg * Math.PI) / 180; // aim angle in radians
    const len = 20 + 80 * aim.power; // longer line = more power
    ctx.strokeStyle = COLORS.ball; // aim line colour
    ctx.lineWidth = 2; // aim line thickness
    ctx.beginPath(); // start the line
    ctx.moveTo(DROP.x, DROP.y); // from the drop point...
    ctx.lineTo(DROP.x + Math.sin(rad) * len, DROP.y + Math.cos(rad) * len); // ...out along the aim
    ctx.stroke(); // draw it
    ctx.fillStyle = COLORS.ball; // ball colour
    circle(DROP.x, DROP.y, BALL.radius); // the waiting ball
  }
  ctx.font = "12px monospace"; // pot label font
  ctx.textAlign = "center"; // centre labels over their point
  for (const ball of balls) {
    // every ball in play
    const { x, y } = ball.position; // where it is now
    ctx.fillStyle = COLORS.ball; // ball colour
    circle(x, y, BALL.radius); // the ball
    ctx.fillStyle = "#ffffff"; // label colour
    const mult =
      ball.adds > 0 ? ` ×${Number((ball.tier + ball.adds).toFixed(2))}` : ""; // its multiplier, once it has additives
    ctx.fillText(`$${Math.round(ball.pot)}${mult}`, x, y - BALL.radius - 4); // its pot (and multiplier), floating above it
  }
  ctx.font = FLOATER.font; // floater font
  for (const f of floaters) {
    // every floater: fade in, then fade out while drifting up
    const age = simTime - f.born; // how long it has existed
    ctx.globalAlpha =
      age < FLOATER.fadeInMs
        ? age / FLOATER.fadeInMs
        : 1 - (age - FLOATER.fadeInMs) / (FLOATER.lifeMs - FLOATER.fadeInMs); // 0 → 1 → 0
    ctx.fillStyle = f.color; // the peg's colour
    ctx.fillText(f.text, f.x, f.y - (age / FLOATER.lifeMs) * FLOATER.rise); // drifting upward
  }
  ctx.globalAlpha = 1; // back to fully solid for the next frame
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

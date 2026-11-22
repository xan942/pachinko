// main.js — the game loop: builds boards, launches balls, steps the physics and draws everything
import {
  BOARD,
  BALL,
  PEG,
  DROP,
  PHYSICS,
  COLORS,
  FLOATER,
  RUN,
  POCKET,
} from "./config.js"; // tuning values
import { makeRng, newSeed } from "./rng.js"; // seeded random numbers
import { generateBoard, generatePockets } from "./board.js"; // random peg layouts and pocket order
import {
  createWorld,
  stepWorld,
  addPegs,
  removePeg,
  addDividers,
  removeBodies,
  createBall,
  launchBall,
  pushBall,
  portalBall,
  removeBall,
  onPegTouch,
} from "./physics.js"; // Matter.js helpers
import { setupInput } from "./input.js"; // aim and power controls
import { scoreFromBank } from "./scoreboard.js"; // the bank as the whole-dollar score
import { showGameOver } from "./gameover.js"; // the end-of-run dialog

const canvas = document.getElementById("board"); // the <canvas> the game is drawn on
const ctx = canvas.getContext("2d"); // its 2D drawing tools
const hud = {
  // HUD text that the game updates
  drops: document.getElementById("drops"), // drop counter
  bank: document.getElementById("bank"), // money in the bank
  balls: document.getElementById("balls"), // balls left in the inventory
  lastDrop: document.getElementById("last-drop"), // the last drop's table, one row per ball
  lastTouches: document.getElementById("last-touches"), // pegs that ball claimed
};

const engine = createWorld(); // physics world with walls
let pegs = []; // pegs on the current board
let pockets = []; // pockets on the current board, left to right
let dividers = []; // the divider bodies between the pockets
let balls = []; // balls on the board right now
let hits = []; // peg touches from this step, applied after the physics step
let floaters = []; // fading text above pegs that were just hit
let rng = makeRng(newSeed()); // random numbers for this board (push directions, split angles)
let dropActive = false; // true from launch until every ball has left
let simTime = 0; // simulation clock in ms; peg timers and floaters use it
let dropRows = []; // one row per ball that finished this drop: { pot, mult, payout } (pot null = deleted by a mine)
let dropTouches = 0; // pegs claimed by all balls this drop

// run state: the only things that carry over from one drop to the next
let drops = 0; // the drop counter (score)
let bank = RUN.startBank; // money
let inventory = RUN.startBalls; // balls left to drop
let runOver = false; // true once the run has ended

// updateHud: show the current run state
function updateHud() {
  hud.drops.textContent = drops; // drop counter
  hud.bank.textContent = bank; // bank
  hud.balls.textContent = inventory; // balls left
}

// newBoard: clear the old pegs and dividers, then build a fresh random board and pocket order
function newBoard() {
  for (const peg of pegs) if (!peg.gone) removePeg(engine, peg); // remove any pegs still standing
  removeBodies(engine, dividers); // remove the old dividers
  rng = makeRng(newSeed()); // one seed drives the whole board and its random effects
  pegs = generateBoard(rng); // new layout
  pockets = generatePockets(rng); // new pocket order
  addPegs(engine, pegs); // give the new pegs bodies
  dividers = addDividers(engine, pockets); // and the pockets their dividers
}

// newRun: start again from 5 balls and $0
function newRun() {
  drops = 0; // score back to 0
  bank = RUN.startBank; // empty bank
  inventory = RUN.startBalls; // fresh balls
  runOver = false; // the run is live again
  hud.lastDrop.innerHTML = ""; // clear the last drop's table
  hud.lastTouches.textContent = "0";
  updateHud(); // show it all
}
// endRun: stop the run, show the game-over dialog, and start a new run once it closes
function endRun(reason) {
  runOver = true; // no more drops
  showGameOver({ score: scoreFromBank(bank), reason }).then(newRun); // score = the bank, whole dollars rounded up
}

// addFloater: fading text just above a point (a peg or a pocket), in its colour
function addFloater(text, at) {
  floaters.push({
    text,
    x: at.x,
    y: at.y - 10,
    color: at.color,
    born: simTime,
  }); // starts just above the point
}

// finishBall: take a ball off the board and record what it carried
function finishBall(ball, killed = false) {
  removeBall(engine, ball); // remove it from the world
  ball.done = true; // mark it finished
  dropTouches += ball.touches; // add its pegs to the drop's total
  if (killed)
    dropRows.push({ pot: null }); // a deleted ball pays nothing
  else landBall(ball); // the others fell into a pocket
}

// landBall: pay out a ball that fell into a pocket
function landBall(ball) {
  const x = Math.min(
    Math.max(ball.position.x, BOARD.wall),
    BOARD.width - BOARD.wall - 0.01,
  ); // keep x inside the pocket row
  const pocket =
    pockets.find((p) => x >= p.x0 && x < p.x1) ?? pockets[pockets.length - 1]; // the pocket under the ball
  const pot = Math.round(ball.pot); // its pot as it reaches the pocket, in whole dollars
  const hundredths = Math.round((ball.tier + ball.adds) * pocket.factor * 100); // every multiplier at once, (m + additives) × pocket factor, in exact hundredths
  const mult = hundredths / 100; // e.g. 1.8
  const payout = Math.round((pot * hundredths) / 100); // the ball's total; bank whole dollars
  bank += payout; // into the bank
  inventory += pocket.freeBalls ?? 0; // free-ball pocket: +1 ball
  drops = Math.max(0, drops - (pocket.loseDrops ?? 0)); // lose-drops pocket: −2, never below 0
  dropRows.push({ pot, mult, payout }); // a row for the HUD table
  const text = payout > 0 ? `${pocket.text} +$${payout}` : pocket.text; // e.g. "2x +$8", or "BUST"
  addFloater(text, { x, y: POCKET.top, color: pocket.color }); // above the pocket it fell into
  updateHud(); // show the new bank, balls and drops
}
// row: one table row from three cells
function row(pot, mult, total) {
  return `<tr><td>${pot}</td><td>${mult}</td><td>${total}</td></tr>`; // e.g. $15 | ×1.8 | $27
}
// showDropResult: fill the "Last drop" table, one row per ball
function showDropResult() {
  const rows = dropRows.map((r) =>
    r.pot === null
      ? row("–", "mine", "$0")
      : row(`$${r.pot}`, `×${r.mult}`, `$${r.payout}`),
  ); // each ball: pot, all its multipliers combined, what it paid
  hud.lastDrop.innerHTML = rows.join(""); // show the table
  hud.lastTouches.textContent = dropTouches; // pegs claimed by the whole drop
  dropRows = []; // empty the list for the next drop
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
    if (runOver) return; // the run is over: the game-over dialog starts the next one
    if (dropActive) return; // a drop is still running: ignore the click
    dropActive = true; // a drop is now running
    inventory -= 1; // use up one ball
    drops += 1; // score +1 at launch
    updateHud(); // show the new counts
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
      finishBall(ball); // it fell out of the bottom, through a pocket
  }
  balls = balls.filter((b) => !b.done); // keep only balls still in play
  floaters = floaters.filter((f) => simTime - f.born < FLOATER.lifeMs); // drop floaters that have faded out
  if (dropActive && balls.length === 0) {
    // every ball from this drop is gone
    dropActive = false; // the drop is over
    showDropResult(); //total the drop's pots
    if (inventory === 0) endRun("Out of balls"); // no balls left: the run ends (buying balls comes with the shop)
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
  ctx.font = "12px monospace"; // pocket label font
  ctx.textAlign = "center"; // labels centred on their point
  for (const p of pockets) {
    // every pocket: a faint coloured band along the bottom with its label
    ctx.fillStyle = p.color; // pocket colour
    ctx.globalAlpha = 0.3; // faint band
    ctx.fillRect(p.x0, POCKET.top, p.x1 - p.x0, BOARD.height - POCKET.top); // the band
    ctx.globalAlpha = 1; // solid label
    ctx.fillText(p.label, (p.x0 + p.x1) / 2, BOARD.height - 10); // the label, centred in the band
  }
  ctx.fillStyle = COLORS.wall; // divider colour (same as the walls)
  for (const p of pockets.slice(1)) {
    // a divider at the left edge of every pocket except the first
    ctx.fillRect(
      p.x0 - POCKET.divider / 2,
      POCKET.top,
      POCKET.divider,
      BOARD.height - POCKET.top,
    ); // the divider
  }
  for (const peg of pegs) {
    // every peg
    if (peg.gone) continue; // vanished pegs aren't drawn
    ctx.fillStyle = peg.claimed ? COLORS.claimed : peg.color; // gray once claimed, its own colour before
    circle(peg.x, peg.y, PEG.radius); // the peg dot
  }
  if (!dropActive && !runOver) {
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
  if (runOver) {
    // the run has ended: dim the board and show the result
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; // see-through black
    ctx.fillRect(0, 0, BOARD.width, BOARD.height); // over the whole board
    ctx.fillStyle = "#ffffff"; // text colour
    ctx.font = "24px monospace"; // big text
    ctx.fillText(
      `Run over: $${scoreFromBank(bank)}`,
      BOARD.width / 2,
      BOARD.height / 2,
    ); // the final score, behind the dialog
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
updateHud(); // show the starting balls and bank
requestAnimationFrame(frame); // start the loop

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
  SHOP,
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
  queue: document.getElementById("queue"), // the queue, front first
  tier: document.getElementById("tier"), // the tier picked in the shop
  tierUp: document.getElementById("tier-up"), // ▲: next tier up
  tierDown: document.getElementById("tier-down"), // ▼: next tier down
  buyTier: document.getElementById("buy-tier"), // the picked tier, on the Buy button
  price: document.getElementById("price"), // the picked tier's price, on the Buy button
  buy: document.getElementById("buy"), // the Buy button
  cashout: document.getElementById("cashout"), // the Cash out button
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
let pegScale = 1; // peg values this drop: × (1 + 2% per ball dropped before it)
let cashoutArmed = 0; // time of the first Cash out click; a second click before it runs out ends the run
let shopTier = 0; // the picked tier, as a place in SHOP.tiers (0 = 1x); kept between runs

let drops = 0; // balls dropped this run; only drives prices and peg values
let bank = RUN.startBank; // money; the score when the run ends
let inventory = startQueue(); // balls left to drop, as a queue of tiers: the first in is dropped first
let runOver = false; // true once the run has ended

// startQueue: the fresh-run inventory, 5 balls of 1x
function startQueue() {
  return Array(RUN.startBalls).fill(BALL.tier); // [1, 1, 1, 1, 1]
}

// ballPrice: what one ball of tier m costs now, in whole dollars
function ballPrice(m = BALL.tier) {
  const base = SHOP.basePrice + SHOP.tierStep * (m - 1); // $10 for 1x … $26 for 3x
  return Math.round(base * (1 + SHOP.priceScale * drops)); // +3% of base per ball dropped
}

// tierText: a tier as the HUD shows it, e.g. 1.75 → "1.75x", 2 → "2x"
function tierText(m) {
  return `${m}x`; // JavaScript already drops the trailing zeros (2.50 → 2.5)
}

// queueText: the queue front first, e.g. "1x · 1x · 2x", cut short after SHOP.queueShown balls
function queueText() {
  if (inventory.length === 0) return "—"; // nothing queued
  const shown = inventory.slice(0, SHOP.queueShown).map(tierText).join(" · "); // the first few
  const more = inventory.length - SHOP.queueShown; // how many are left out
  return more > 0 ? `${shown} · +${more} more` : shown; // e.g. "… · +3 more"
}

// updateHud: show the current run state and which buttons can be used
function updateHud() {
  const tier = SHOP.tiers[shopTier]; // the picked tier
  hud.drops.textContent = drops; // balls dropped
  hud.bank.textContent = bank; // bank
  hud.balls.textContent = inventory.length; // balls left
  hud.queue.textContent = queueText(); // which ball drops next, and after it
  hud.tier.textContent = tierText(tier); // the picked tier
  hud.buyTier.textContent = tierText(tier); // on the Buy button too
  hud.price.textContent = ballPrice(tier); // its price right now
  hud.tierUp.disabled = runOver || shopTier === SHOP.tiers.length - 1; // already at 3x
  hud.tierDown.disabled = runOver || shopTier === 0; // already at 1x
  hud.buy.disabled = runOver || dropActive || bank < ballPrice(tier); // only between drops, and only if affordable
  hud.cashout.disabled = runOver || dropActive; // only between drops
  if (
    hud.cashout.disabled ||
    performance.now() - cashoutArmed > SHOP.confirmMs
  ) {
    cashoutArmed = 0; // the confirm window ran out (or the button can't be used)
    hud.cashout.textContent = "Cash out"; // back to the normal label
  }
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
  drops = 0; // prices and peg values back to base
  bank = RUN.startBank; // empty bank
  inventory = startQueue(); // fresh balls
  runOver = false; // the run is live again
  hud.lastDrop.innerHTML = ""; // clear the last drop's table
  hud.lastTouches.textContent = "0";
  updateHud(); // show all
}
// endRun: stop the run, show the game-over dialog, and start a new run once it closes
function endRun(reason) {
  runOver = true; // no more drops
  updateHud(); // grey out buttons
  showGameOver({ score: scoreFromBank(bank), reason }).then(newRun); // score = the bank, whole dollars rounded up
}
// bankrupt: true when nothing is left to drop and the cheapest ball can't be bought
function bankrupt() {
  return inventory.length === 0 && bank < ballPrice(); // no to both questions: game over
}
// Buy: one ball of the picked tier at the current price, onto the back of the queue
hud.buy.addEventListener("click", () => {
  const tier = SHOP.tiers[shopTier]; // the picked tier
  const price = ballPrice(tier); // what it costs now
  if (runOver || dropActive || bank < price) return; // the button should be disabled, but check anyway
  bank -= price; // pay for it
  inventory.push(tier); // the new ball joins the back of the queue
  updateHud(); // show the new bank and balls
});

// ▲ / ▼: pick the tier the Buy button buys
hud.tierUp.addEventListener("click", () => {
  shopTier = Math.min(shopTier + 1, SHOP.tiers.length - 1); // one tier up, at most 3x
  updateHud(); // new tier and price
});
hud.tierDown.addEventListener("click", () => {
  shopTier = Math.max(shopTier - 1, 0); // one tier down, at least 1x
  updateHud(); // new tier and price
});

// Cash out: the first click asks to confirm, a second click within 3 s ends the run
hud.cashout.addEventListener("click", () => {
  if (runOver || dropActive) return; // only between drops
  if (cashoutArmed && performance.now() - cashoutArmed <= SHOP.confirmMs)
    return endRun("Cashed out"); // confirmed
  cashoutArmed = performance.now(); // start the confirm window
  hud.cashout.textContent = "Confirm?"; // ask for the second click
});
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
  for (let i = 0; i < (pocket.freeBalls ?? 0); i++) inventory.push(BALL.tier); // free-ball pocket: a 1x ball joins the back of the queue
  inventory.splice(0, pocket.loseBalls ?? 0); // lose-balls pocket: the next 2 balls in the queue are gone (fewer if fewer are left)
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
      ball.pot += peg.value * pegScale; // add the peg's value, scaled for this drop (decimals kept)
      addFloater(`+$${Number((peg.value * pegScale).toFixed(2))}`, peg); // e.g. "+$2.08"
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
    if (inventory.length === 0) return; // nothing queued: buy a ball first
    const tier = inventory.shift(); // the ball at the front of the queue
    pegScale = 1 + SHOP.pegScale * drops; // this drop's peg values, from the balls dropped before it
    dropActive = true; // a drop is now running
    drops += 1; // one more ball dropped (prices rise from the next drop)
    updateHud(); // show the new counts
    balls.push(launchBall(engine, angleDeg, power, tier)); // launch it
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
    newBoard(); // show the next board, ready to aim at
    if (bankrupt())
      endRun("Bankrupt"); // no balls and can't afford one: the run ends
    else updateHud(); // the buttons can be used again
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
  if (!dropActive && !runOver && inventory.length > 0) {
    // between drops, with the ball queued, show the aim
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
    if (inventory[0] !== 1) {
      // a higher-tier ball shows its tier beside it
      ctx.font = "12px monospace"; // same font as the pot labels
      ctx.fillStyle = "#ffffff"; // label colour
      ctx.fillText(tierText(inventory[0]), DROP.x + 26, DROP.y + 4); // e.g. "2x", right of the ball
    }
  }
  ctx.font = "12px monospace"; // pot label font
  for (const ball of balls) {
    // every ball in play
    const { x, y } = ball.position; // where it is now
    ctx.fillStyle = COLORS.ball; // ball colour
    circle(x, y, BALL.radius); // the ball
    ctx.fillStyle = "#ffffff"; // label colour
    const m = Number((ball.tier + ball.adds).toFixed(2)); // its tier plus any additives
    const mult = m !== 1 ? ` ×${m}` : ""; // shown unless it's a plain 1x ball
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
    // the run has ended: dim the board behind the game-over dialog
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; // see-through black
    ctx.fillRect(0, 0, BOARD.width, BOARD.height); // over the whole board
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
updateHud(); // show the starting balls, bank and price
setInterval(() => cashoutArmed && updateHud(), 500); // put "Confirm?" back to "Cash out" once its 3 s run out
requestAnimationFrame(frame); // start the loop

// config.js — every tuning value in one place, so playtesting only changes this file

export const BOARD = {
  // the playing field, in canvas pixels
  width: 600, // board width
  height: 800, // board height
  wall: 20, // thickness of the left and right walls
};

export const BALL = {
  // the ball's physical feel
  radius: 8, // ball size (16 px across)
  restitution: 0.5, // bounciness: 0 = stops dead, 1 = loses no speed
  friction: 0.01, // how much the ball grips a peg as it rolls past
  tier: 1, // tier multiplier (m) of the starting balls and free balls
  maxOnBoard: 20, // split pegs do nothing once this many balls are in play
  maxPortals: 3, // a ball can be sent back to the top at most this many times
};

export const PEG = {
  // peg layout and timing
  radius: 3, // peg dot size
  count: 245, // pegs per board on average
  countJitter: 26, // ± random change to that count on each board
  minGap: 1.4, // smallest gap between two pegs, in ball diameters
  margin: 10, // keep pegs this far from the walls
  top: 100, // highest a peg can sit (y grows downward)
  bottom: 680, // lowest a peg can sit; the space below is for the pockets
  disappearMs: 2000, // a claimed peg vanishes this long after the touch
  types: [
    // peg types and how often each appears (weights add up to 100)
    { type: "value", weight: 70 }, // adds $1–$3 to the ball's pot
    { type: "mine", weight: 8 }, // takes part of the ball's pot, or deletes the ball
    { type: "additive", weight: 7 }, // adds 0.05–2.00 to the ball's multiplier
    { type: "push", weight: 6 }, // throws the ball in a random direction
    { type: "split2", weight: 4 }, // splits the ball in two
    { type: "portal", weight: 3 }, // sends the ball back to the drop point
    { type: "split3", weight: 2 }, // splits the ball in three
  ],
  values: [
    // value-peg amounts and how often each appears
    { value: 1, weight: 60 }, // $1 on 60% of value pegs
    { value: 2, weight: 30 }, // $2 on 30%
    { value: 3, weight: 10 }, // $3 on 10%
  ],
  mines: [
    // mine tiers, common to rare: the share of the ball's pot each one takes
    { take: 0.25, weight: 50 }, // takes a quarter of the pot
    { take: 0.5, weight: 30 }, // takes half
    { take: 0.75, weight: 15 }, // takes three quarters
    { take: 1, kill: true, weight: 5 }, // deletes the ball and its whole pot
  ],
  additive: { min: 0.05, max: 2, power: 3 }, // additive = min + (max − min) × r^power; a higher power makes low values more common
  pushSpeed: 1.5, // a push peg sets the ball's speed to this × its current speed...
  pushMinSpeed: 4, // ...but never slower than this
};

export const FORMATION = {
  // the predetermined peg shapes (Tuning Table → Board); scatter fills the rest of the board
  min: 1, // fewest formations on a board
  max: 3, // most formations on a board
  share: 0.5, // formations use at most this share of the board's pegs
  baseSize: 360, // a shape's size at scale 1, in pixels
  scale: [0.5, 1.5], // random size range, × baseSize
  keep: 0.8, // a shape that loses more than 20% of its pegs to an overlap is left out
  gap: 1.25, // gap between pegs of the same shape, in ball diameters (tighter than PEG.minGap, still wide enough for a ball)
  shapes: ["triangle", "diamond", "ring", "row", "vfunnel", "grid", "arc"], // equally likely
};

export const COLORS = {
  // one colour per peg type
  value: "#3ddc6a", // value ($): green
  additive: "#4f8ff7", // multiplier additive: blue
  mine: "#f04848", // mine: red
  push: "#f5e642", // push: yellow
  mystery: "#33d6e0", // split or portal: cyan, so the player can't tell which
  claimed: "#55556a", // any peg after a ball has touched it
  ball: "#ff6ad5", // the ball and the aim line
  wall: "#2a2a38", // side walls
};

export const FLOATER = {
  // the text that fades in and out where a peg is hit
  font: "bold 18px monospace", // text size and weight
  lifeMs: 1000, // how long it stays
  fadeInMs: 150, // how long it takes to appear
  rise: 30, // how far it drifts up over its life, in pixels
};

export const DROP = {
  // where and how the ball is launched
  x: 300, // drop point: middle of the board
  y: 30, // drop point: near the top
  coneDeg: 85, // aim limit either side of straight down (170° cone)
  maxSpeed: 7, // launch speed at 100% power (about falling 1/10 of the board)
  clearZone: 2, // no pegs within this many ball diameters of the drop point
};

export const PHYSICS = {
  // simulation settings
  gravityY: 1, // Matter.js gravity strength (1 is its default)
  stepMs: 1000 / 60, // fixed step: 60 per second, identical on every computer
};
export const RUN = {
  // what a fresh run starts with
  startBalls: 5, // 1x balls in the inventory
  startBank: 0, // money in the bank
};
export const SHOP = {
  // ball prices and how they rise as the run goes on (Tuning Table → Balls, Price Scaling)
  basePrice: 10, // a 1x ball costs $10 before scaling
  tierStep: 8, // +$8 for each +1x of multiplier ($26 for 3x)
  priceScale: 0.03, // prices rise 3% of base per ball dropped
  pegScale: 0.02, // peg values rise 2% per ball dropped (slower, which is what ends a run)
  confirmMs: 3000, // Cash out needs a second click within 3 s
  tiers: [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3], // the ball tiers on sale, cheapest first
  queueShown: 8, // the HUD lists this many queued balls, then "+N more"
};
export const SCOREBOARD = {
  // the global scoreboard (footprintz data API, Phase 2)
  api: "/api/scores", // same-site path on footprintz.fyi; no CORS needed
  timeoutMs: 5000, // give up on a call after 5 s
  maxScore: 1000000, // the API's MAX_SCORE: higher scores are refused
  topN: 10, // rows the API returns
};

export const POCKET = {
  // the pockets along the bottom edge; their order is shuffled for every drop
  top: 740, // where the dividers between pockets start
  divider: 4, // divider thickness
  types: [
    // width = share of the space between the walls; factor multiplies the ball's subtotal
    {
      id: "bank",
      label: "×1",
      text: "1x",
      factor: 1,
      width: 32,
      color: "#8a9bc4",
    }, // Bank
    {
      id: "double",
      label: "×2",
      text: "2x",
      factor: 2,
      width: 16,
      color: "#3fc1b5",
    }, // Double
    {
      id: "jackpot",
      label: "×5",
      text: "5x",
      factor: 5,
      width: 5,
      color: "#f5c542",
    }, // Jackpot
    {
      id: "free",
      label: "+1",
      text: "+1 BALL",
      factor: 1,
      width: 9,
      color: "#7bd65a",
      freeBalls: 1,
    }, // Free ball: pays ×1 and gives +1 ball
    {
      id: "lose",
      label: "−2",
      text: "−2 BALLS",
      factor: 1,
      width: 12,
      color: "#f08a3c",
      loseBalls: 2,
    }, // Lose balls: pays ×1 and takes the next 2 balls from the queue
    {
      id: "bust",
      label: "✕",
      text: "BUST",
      factor: 0,
      width: 26,
      color: "#d94a4a",
    }, // Bust: the pot is lost
  ],
};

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
  tier: 1, // tier multiplier (m) of every ball for now
  maxOnBoard: 20, // split pegs do nothing once this many balls are in play
  maxPortals: 3, // a ball can be sent back to the top at most this many times
};

export const PEG = {
  // peg layout and timing
  radius: 3, // peg dot size
  count: 140, // pegs per board on average
  countJitter: 15, // ± random change to that count on each board
  minGap: 1.6, // smallest gap between two pegs, in ball diameters
  margin: 10, // keep pegs this far from the walls
  top: 100, // highest a peg can sit (y grows downward)
  bottom: 680, // lowest a peg can sit; the space below is for the pockets
  disappearMs: 2000, // a claimed peg vanishes this long after the touch
  types: [
    // peg types and how often each appears (weights add up to 100)
    { type: "plain", weight: 40 }, // obstacle only, no value or effect
    { type: "value", weight: 30 }, // adds $1–$3 to the ball's pot
    { type: "mine", weight: 8 }, // deletes the ball and its pot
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
  additive: { min: 0.05, max: 2, power: 3 }, // additive = min + (max − min) × r^power; a higher power makes low values more common
  pushSpeed: 1.5, // a push peg sets the ball's speed to this × its current speed...
  pushMinSpeed: 4, // ...but never slower than this
};

export const COLORS = {
  // colours; pegs use HSL so their brightness can follow their strength
  plain: "#ffffff", // plain peg: always solid white
  claimed: "#55556a", // any peg after a ball has touched it
  ball: "#ff6ad5", // the ball and the aim line
  wall: "#2a2a38", // side walls
  value: { h: 38, s: 95 }, // gold
  additive: { h: 215, s: 90 }, // blue
  mine: { h: 0, s: 85 }, // red
  push: { h: 60, s: 95 }, // yellow
  mystery: { h: 185, s: 90 }, // cyan: split and portal share it, so the player can't tell which
  dim: 30, // lightness (%) of the weakest peg of a type
  bright: 62, // lightness (%) of the strongest
};

export const FLOATER = {
  // the text that fades in and out where a peg is hit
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

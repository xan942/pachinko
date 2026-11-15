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
};

export const PEG = {
  // peg layout and timing
  radius: 5, // peg dot size
  count: 70, // pegs per board on average
  countJitter: 10, // ± random change to that count on each board
  minGap: 2.5, // smallest gap between two pegs, in ball diameters
  margin: 10, // keep pegs this far from the walls
  top: 100, // highest a peg can sit (y grows downward)
  bottom: 680, // lowest a peg can sit; the space below is for pockets later
  disappearMs: 2000, // a claimed peg vanishes this long after the touch
  types: [
    // peg types and how often each appears (Milestone 2 adds the special pegs)
    { type: "plain", weight: 50 }, // plain: an obstacle only, no value or effect
    { type: "value", weight: 35 }, // value: adds $1–$3 to the ball's pot
  ],
  values: [
    // value-peg amounts and how often each appears
    { value: 1, weight: 60 }, // $1 on 60% of value pegs
    { value: 2, weight: 30 }, // $2 on 30%
    { value: 3, weight: 10 }, // $3 on 10%
  ],
};

export const DROP = {
  // where and how the ball is launched
  x: 300, // drop point: middle of the board
  y: 30, // drop point: near the top
  coneDeg: 60, // aim limit either side of straight down (120° cone)
  maxSpeed: 7, // launch speed at 100% power (about falling 1/10 of the board)
  clearZone: 2, // no pegs within this many ball diameters of the drop point
};

export const PHYSICS = {
  // simulation settings
  gravityY: 1, // Matter.js gravity strength (1 is its default)
  stepMs: 1000 / 60, // fixed step: 60 per second, identical on every computer
};

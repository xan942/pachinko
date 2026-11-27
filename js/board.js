// board.js — builds a new random board of pegs for each drop

import { BOARD, BALL, PEG, DROP, COLORS, POCKET, FORMATION } from "./config.js"; // tuning values
import { placeFormation } from "./formations.js"; // the predetermined shapes

// pickWeighted: choose one entry from a list; a bigger weight means more likely
function pickWeighted(rng, list) {
  const total = list.reduce((sum, item) => sum + item.weight, 0); // add up all the weights
  let roll = rng() * total; // a random point along that total
  for (const item of list) {
    // walk the list...
    roll -= item.weight; // ...subtracting each weight
    if (roll < 0) return item; // the entry the point falls in wins
  }
  return list[list.length - 1]; // safety net for rounding at the very end
}

// rollAdditive: a multiplier additive from 0.05 to 2.00 in 0.05 steps; low values are much more common
function rollAdditive(rng) {
  const { min, max, power } = PEG.additive; // range and how strongly it leans low
  const raw = min + (max - min) * rng() ** power; // r^power piles the results toward min
  return Math.round(raw * 20) / 20; // round to the nearest 0.05
}

// pegColor: the colour a peg shows before it is touched (one colour per type)
function pegColor(peg) {
  if (["split2", "split3", "portal"].includes(peg.type)) return COLORS.mystery; // split and portal look the same
  return COLORS[peg.type]; // value, additive, mine, push
}

// makePeg: a new peg at (x, y) with a random type and, for its type, a value, additive or mine tier
function makePeg(rng, x, y, formation) {
  const type = pickWeighted(rng, PEG.types).type; // which kind of peg
  const value = type === "value" ? pickWeighted(rng, PEG.values).value : 0; // $1–$3 for a value peg, $0 otherwise
  const add = type === "additive" ? rollAdditive(rng) : 0; // 0.05–2.00 for an additive peg, 0 otherwise
  const mine = type === "mine" ? pickWeighted(rng, PEG.mines) : null; // mine tier, for a mine
  const peg = { x, y, type, value, add, mine, formation, claimed: false }; // the peg; formation = shape name, or null when scattered
  peg.color = pegColor(peg); // its colour, worked out once
  return peg; // ready to place
}

// generateBoard: returns a list of pegs, each { x, y, type, value, add, mine, formation, color, claimed }
// Formations go down first (1–3 shapes, up to about half the pegs); random scatter fills the rest.
export function generateBoard(rng) {
  const pegs = []; // pegs placed so far
  const target = PEG.count + Math.round((rng() * 2 - 1) * PEG.countJitter); // PEG.count ± PEG.countJitter pegs this time (219–271)
  const minDist = PEG.minGap * BALL.radius * 2 + PEG.radius * 2; // centre-to-centre distance that leaves the gap
  const clear = DROP.clearZone * BALL.radius * 2; // radius kept empty around the drop point
  const bounds = {
    left: BOARD.wall + PEG.margin, // leftmost x a peg may use
    right: BOARD.width - BOARD.wall - PEG.margin, // rightmost x a peg may use
    top: PEG.top, // highest a peg may sit
    bottom: PEG.bottom, // lowest a peg may sit
  };
  // fits: true when (x, y) keeps clear of the drop point and of every peg already placed,
  // except the pegs in `own` (the shape being placed, whose pegs are spaced by FORMATION.gap instead)
  const fits = (x, y, own = []) =>
    Math.hypot(x - DROP.x, y - DROP.y) >= clear &&
    !pegs.some(
      (p) => !own.includes(p) && Math.hypot(p.x - x, p.y - y) < minDist,
    );

  const shapes =
    FORMATION.min + Math.floor(rng() * (FORMATION.max - FORMATION.min + 1)); // 1–3 formations this board
  const budget = Math.round(target * FORMATION.share); // most pegs the formations may use
  let placed = 0; // formations on the board so far
  for (let t = 0; t < shapes * 4 && placed < shapes; t++) {
    // one formation at a time, until the count is reached (a few tries each, as some won't fit)
    const shape = FORMATION.shapes[Math.floor(rng() * FORMATION.shapes.length)]; // which shape
    const spacing = FORMATION.gap * BALL.radius * 2 + PEG.radius * 2; // centre to centre inside a shape
    const pts = placeFormation(
      rng,
      shape,
      FORMATION.baseSize,
      FORMATION.scale,
      spacing,
      bounds,
    ); // turned and placed
    if (!pts) continue; // didn't fit at that size and angle: skip it
    const own = []; // this shape's pegs
    for (const { x, y } of pts) {
      // each point of the shape becomes a peg, unless it lands too close to the drop point or another shape
      if (fits(x, y, own)) own.push(makePeg(rng, x, y, shape)); // keep it
    }
    if (own.length < pts.length * FORMATION.keep) continue; // lost too many pegs to an overlap: skip it rather than leave a fragment
    if (pegs.length + own.length > budget) continue; // too many pegs: skip the whole shape rather than cut it short
    pegs.push(...own); // the shape goes on the board
    placed += 1; // count it
  }

  let tries = 0; // scatter placement attempts so far
  while (pegs.length < target && tries < target * 50) {
    // scatter: stop when full, or after too many misses
    tries++; // count this attempt
    const x = bounds.left + rng() * (bounds.right - bounds.left); // random x between the walls
    const y = bounds.top + rng() * (bounds.bottom - bounds.top); // random y inside the peg area
    if (fits(x, y)) pegs.push(makePeg(rng, x, y, null)); // keep it
  }
  return pegs; // the finished board
}
// generatePockets: the pockets in a random order, each given its left and right edge (x0, x1)
export function generatePockets(rng) {
  const order = [...POCKET.types]; // a copy, so the config list keeps its order
  for (let i = order.length - 1; i > 0; i--) {
    // shuffle (Fisher–Yates): swap each slot with a random slot at or before it
    const j = Math.floor(rng() * (i + 1)); // random slot from 0 to i
    [order[i], order[j]] = [order[j], order[i]]; // swap the two
  }
  const total = order.reduce((sum, p) => sum + p.width, 0); // add up the widths (100)
  const span = BOARD.width - BOARD.wall * 2; // space between the walls
  let x = BOARD.wall; // left edge of the first pocket
  return order.map((p) => {
    const x0 = x; // this pocket's left edge
    x += (p.width / total) * span; // step across its width to its right edge
    return { ...p, x0, x1: x }; // the pocket with its edges
  });
}

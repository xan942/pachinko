// board.js — builds a new random board of pegs for each drop

import { BOARD, BALL, PEG, DROP, COLORS } from "./config.js"; // tuning values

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

// pegColor: the colour a peg shows before it is touched; stronger pegs are brighter
function pegColor(peg) {
  if (peg.type === "plain") return COLORS.plain; // plain pegs are always solid white
  let hue = COLORS.mystery; // split and portal: cyan
  let strength = 1; // 0 = weakest of its type (dim), 1 = strongest (bright)
  if (peg.type === "value") {
    hue = COLORS.value; // gold
    strength = (peg.value - 1) / 2; // $1 dim … $3 bright
  } else if (peg.type === "additive") {
    hue = COLORS.additive; // blue
    strength =
      (peg.add - PEG.additive.min) / (PEG.additive.max - PEG.additive.min); // 0.05 dim … 2.00 bright
  } else if (peg.type === "mine") {
    hue = COLORS.mine; // red
  } else if (peg.type === "push") {
    hue = COLORS.push; // yellow
  }
  const light = COLORS.dim + (COLORS.bright - COLORS.dim) * strength; // brightness from the strength
  return `hsl(${hue.h}, ${hue.s}%, ${light}%)`; // CSS colour string
}

// generateBoard: returns a list of pegs, each { x, y, type, value, add, color, claimed }
export function generateBoard(rng) {
  const pegs = []; // pegs placed so far
  const target = PEG.count + Math.round((rng() * 2 - 1) * PEG.countJitter); // 125–155 pegs this time
  const minDist = PEG.minGap * BALL.radius * 2 + PEG.radius * 2; // centre-to-centre distance that leaves the gap
  const clear = DROP.clearZone * BALL.radius * 2; // radius kept empty around the drop point
  const left = BOARD.wall + PEG.margin; // leftmost x a peg may use
  const right = BOARD.width - BOARD.wall - PEG.margin; // rightmost x a peg may use
  let tries = 0; // placement attempts so far
  while (pegs.length < target && tries < target * 50) {
    // stop when full, or after too many misses
    tries++; // count this attempt
    const x = left + rng() * (right - left); // random x between the walls
    const y = PEG.top + rng() * (PEG.bottom - PEG.top); // random y inside the peg area
    if (Math.hypot(x - DROP.x, y - DROP.y) < clear) continue; // too close to the drop point: skip
    if (pegs.some((p) => Math.hypot(p.x - x, p.y - y) < minDist)) continue; // too close to another peg: skip
    const type = pickWeighted(rng, PEG.types).type; // which kind of peg
    const value = type === "value" ? pickWeighted(rng, PEG.values).value : 0; // $1–$3 for a value peg, $0 otherwise
    const add = type === "additive" ? rollAdditive(rng) : 0; // 0.05–2.00 for an additive peg, 0 otherwise
    const peg = { x, y, type, value, add, claimed: false }; // the peg
    peg.color = pegColor(peg); // its colour, worked out once
    pegs.push(peg); // keep it
  }
  return pegs; // the finished board
}

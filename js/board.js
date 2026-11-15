// board.js — builds a new random board of pegs for each drop

import { BOARD, BALL, PEG, DROP } from "./config.js"; // tuning values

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

// generateBoard: returns a list of pegs, each { x, y, type, value, claimed }
export function generateBoard(rng) {
  const pegs = []; // pegs placed so far
  const target = PEG.count + Math.round((rng() * 2 - 1) * PEG.countJitter); // 60–80 pegs this time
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
    const type = pickWeighted(rng, PEG.types).type; // plain or value
    const value = type === "value" ? pickWeighted(rng, PEG.values).value : 0; // $1–$3 for a value peg, $0 for plain
    pegs.push({ x, y, type, value, claimed: false }); // keep this peg
  }
  return pegs; // the finished board
}

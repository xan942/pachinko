// rng.js — seeded random numbers: the same seed always gives the same sequence,
// so a board (and later a whole drop) can be rebuilt exactly from its seed

// makeRng: returns a function that gives the next random number (0 ≤ n < 1) each call
export function makeRng(seed) {
  let state = seed >>> 0; // force the seed into a whole 32-bit number
  return function next() {
    // each call moves the sequence one step
    state = (state + 0x6d2b79f5) >>> 0; // advance the state by a fixed odd number
    let t = state; // working copy to scramble
    t = Math.imul(t ^ (t >>> 15), t | 1); // mix the bits (multiply + shift)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); // mix them again
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; // final mix, scaled into 0..1
  };
}

// newSeed: a fresh unpredictable seed for each new board
export function newSeed() {
  return Math.floor(Math.random() * 4294967296); // any whole number from 0 to 2^32 − 1
}

// formations.js — the predetermined peg shapes, and placing one on the board at a random size, spot and angle
//
// Every shape is a list of points around (0, 0), spaced `d` apart so a ball can always pass between them.
// The size `s` sets how big the shape is; a bigger shape gets more pegs, never tighter ones.

// line: points from (x0, y0) to (x1, y1), at least d apart, both ends included
function line(x0, y0, x1, y1, d) {
  const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / d)); // gaps along the line (rounded down, so none is shorter than d)
  const pts = []; // the points
  for (let i = 0; i <= n; i++) {
    // n gaps = n + 1 points
    pts.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n }); // i/n of the way along
  }
  return pts; // the line
}

// arcPoints: points on a circle of radius r from angle a0 to a1 (radians), at least d apart
function arcPoints(r, a0, a1, d, closed) {
  const step = 2 * Math.asin(Math.min(1, d / (2 * r))); // the angle whose straight-line chord is exactly d
  const n = Math.max(2, Math.floor(Math.abs(a1 - a0) / step)); // gaps along the arc (rounded down, so no chord is shorter than d)
  const pts = []; // the points
  const last = closed ? n - 1 : n; // a full ring doesn't repeat its first point
  for (let i = 0; i <= last; i++) {
    const a = a0 + ((a1 - a0) * i) / n; // this point's angle
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r }); // on the circle
  }
  return pts; // the arc
}

// rows: a filled shape built from centred rows, rows[i] = how many pegs in row i (staggered like a pachinko board)
function rows(counts, d) {
  const dy = d * 0.87; // row spacing: the rows interlock like a triangle grid
  const pts = []; // the points
  counts.forEach((count, i) => {
    // each row, top to bottom
    const y = (i - (counts.length - 1) / 2) * dy; // rows centred on y = 0
    for (let j = 0; j < count; j++) {
      pts.push({ x: (j - (count - 1) / 2) * d, y }); // pegs centred on x = 0
    }
  });
  return pts; // the filled shape
}

export const SHAPES = {
  // shape name → points for size s and spacing d (the names match FORMATION.shapes in config.js)
  row: (s, d) => line(-s / 2, 0, s / 2, 0, d), // a straight row
  arc: (s, d) => arcPoints(s / 2, 0, Math.PI, d, false), // half a ring, a cup
  ring: (s, d) => arcPoints(s / 2, 0, Math.PI * 2, d, true), // a full circle
  vfunnel: (s, d) => [
    ...line(-s / 2, -s / 3, 0, s / 3, d), // left arm, down to the point
    ...line(s / 2, -s / 3, 0, s / 3, d).slice(0, -1), // right arm (its last point is the shared tip)
  ],
  triangle: (s, d) => {
    const n = Math.max(2, Math.round(s / d)); // rows: 1 peg at the top, n at the bottom
    return rows(
      Array.from({ length: n }, (_, i) => i + 1),
      d,
    ); // 1, 2, 3 … n
  },
  diamond: (s, d) => {
    const n = Math.max(2, Math.round(s / d / 2)); // widest row in the middle
    const up = Array.from({ length: n }, (_, i) => i + 1); // 1 … n
    return rows([...up, ...up.slice(0, -1).reverse()], d); // 1 … n … 1
  },
  grid: (s, d) => {
    const g = d * 1.3; // a looser square grid, so it doesn't wall the ball off
    const n = Math.max(2, Math.round((s * 0.6) / g)); // pegs per side
    const pts = []; // the points
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        pts.push({ x: (i - (n - 1) / 2) * g, y: (j - (n - 1) / 2) * g }); // centred on (0, 0)
      }
    }
    return pts; // the grid
  },
};

// placeFormation: a shape at a random size, angle and spot that fits inside the bounds, or null if none fits
// bounds = { left, right, top, bottom }; scale = [min, max] × baseSize
export function placeFormation(rng, shape, baseSize, scale, d, bounds) {
  const s = baseSize * (scale[0] + rng() * (scale[1] - scale[0])); // random size
  const turn = rng() * Math.PI * 2; // random angle, any direction
  const cos = Math.cos(turn); // rotation, worked out once
  const sin = Math.sin(turn);
  const pts = SHAPES[shape](s, d).map((p) => ({
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
  })); // the shape, turned
  const minX = Math.min(...pts.map((p) => p.x)); // how far the turned shape reaches each way
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const roomX = bounds.right - bounds.left - (maxX - minX); // spare width once the shape is in
  const roomY = bounds.bottom - bounds.top - (maxY - minY); // spare height
  if (roomX < 0 || roomY < 0) return null; // too big for the board at this angle
  const cx = bounds.left - minX + rng() * roomX; // a random centre where the whole shape is inside the bounds
  const cy = bounds.top - minY + rng() * roomY;
  return pts.map((p) => ({ x: p.x + cx, y: p.y + cy })); // the shape in place
}

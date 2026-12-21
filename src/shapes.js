// Every form on the page comes from one of these rules.
// Each rule maps a grid of (u, v) in [0, 1]^2 to a point in space, so the
// same index means the same (u, v) in every shape. That is what lets the
// pixel cloud morph from one rule to the next point by point.

export const GRID_U = 216;
export const GRID_V = 120;
export const COUNT = GRID_U * GRID_V;
// Every 18th column and 17th row of the grid is an isoline, drawn in cobalt
// (12 lines around, 8 from pole to pole).
const ISO_U = 18;
const ISO_V = 17;

const TAU = Math.PI * 2;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// A fixed per-index random number in [0, 1), so every shape jitters the same way.
function hash(i, salt) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Points sit on a jittered grid rather than an exact one: an exact grid,
// snapped to square pixels, beats against them and shows as moiré. Points on
// an isoline only move along their own line, so the cobalt lines stay true.
// Each point also gets a surface normal, used for light and for hiding the far side.
function fill(fn, scale = 0, { jitterU = 0.7, jitterV = 0.7 } = {}) {
  const out = new Float32Array(COUNT * 3);
  const normals = new Float32Array(COUNT * 3);
  const e = 1e-4;
  let i = 0;
  for (let j = 0; j < GRID_V; j++) {
    for (let k = 0; k < GRID_U; k++, i++) {
      const onU = k % ISO_U === 0;
      const onV = j % ISO_V === 0;
      const ju = onU ? 0 : (hash(i, 1) - 0.5) * jitterU;
      const jv = onV ? 0 : (hash(i, 2) - 0.5) * jitterV;
      const u = (k + ju) / GRID_U;
      const v = Math.min(1, Math.max(0, (j + jv) / (GRID_V - 1)));
      const p = fn(u, v);
      const pu = fn(u + e, v);
      const pv = v + e <= 1 ? fn(u, v + e) : fn(u, v - e);
      const sign = v + e <= 1 ? 1 : -1;
      let n = cross(sub(pu, p), sub(pv, p).map(x => x * sign));
      if (Math.hypot(n[0], n[1], n[2]) < 1e-12) n = p;
      n = norm(n);
      out.set(p, i * 3);
      normals.set(n, i * 3);
    }
  }
  if (scale) for (let q = 0; q < out.length; q++) out[q] *= scale;
  else normalise(out);
  out.normals = normals;
  return out;
}

// Scale every rule into the same unit ball so the morphs stay on screen.
function normalise(arr) {
  let max = 0;
  for (let i = 0; i < arr.length; i += 3) {
    const r = Math.hypot(arr[i], arr[i + 1], arr[i + 2]);
    if (r > max) max = r;
  }
  const s = max > 0 ? 1 / max : 1;
  for (let i = 0; i < arr.length; i++) arr[i] *= s;
  return arr;
}

export function sphere() {
  return fill((u, v) => {
    const th = TAU * u;
    const ph = Math.PI * (v - 0.5);
    return [Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)];
  });
}

export function torus(R = 1, r = 0.38) {
  return fill((u, v) => {
    const a = TAU * u;
    const b = TAU * v;
    const w = R + r * Math.cos(b);
    return [w * Math.cos(a), r * Math.sin(b), w * Math.sin(a)];
  });
}

// Two families of straight lines between a top and a bottom ring.
export function hyperboloid(twist = 2.3) {
  return fill((u, v) => {
    const family = u < 0.5 ? 1 : -1;
    const th = TAU * ((u * 2) % 1);
    const top = [Math.cos(th), 1, Math.sin(th)];
    const bot = [Math.cos(th + family * twist), -1, Math.sin(th + family * twist)];
    return [top[0] + (bot[0] - top[0]) * v, (top[1] + (bot[1] - top[1]) * v) * 1.05, top[2] + (bot[2] - top[2]) * v];
  }, 0, { jitterU: 0 });
}

export function mobius(width = 0.9, halfTwists = 1) {
  return fill((u, v) => {
    const a = TAU * u;
    const s = (v - 0.5) * width;
    const t = (halfTwists * a) / 2;
    const w = 1 + s * Math.cos(t);
    return [w * Math.cos(a), s * Math.sin(t), w * Math.sin(a)];
  });
}

// Gielis' superformula, applied twice (latitude and longitude).
export function superR(angle, m, n1, n2, n3) {
  const t1 = Math.pow(Math.abs(Math.cos((m * angle) / 4)), n2);
  const t2 = Math.pow(Math.abs(Math.sin((m * angle) / 4)), n3);
  const sum = t1 + t2;
  if (sum === 0) return 0;
  return Math.pow(sum, -1 / n1);
}

// The outline is swept from pole to pole with a slow twist, so every
// horizontal slice of the solid is the 2D curve r(θ), scaled.
export function superformula({ m = 7, n1 = 0.2, n2 = 1.7, n3 = 1.7 } = {}, twist = 0.5) {
  return fill((u, v) => {
    const th = TAU * u - Math.PI;
    const ph = Math.PI * (v - 0.5);
    const r = Math.min(superR(th, m, n1, n2, n3), 6) * Math.cos(ph);
    const a = th + twist * ph;
    return [r * Math.cos(a), Math.sin(ph) * 1.15, r * Math.sin(a)];
  });
}

// A tube that winds p times around the axis and q times through the hole.
export function torusKnot(p = 2, q = 3, tube = 0.3) {
  const curve = t => {
    const r = 2 + Math.cos(q * t);
    return [r * Math.cos(p * t), -Math.sin(q * t), r * Math.sin(p * t)];
  };
  const out = new Float32Array(COUNT * 3);
  const normals = new Float32Array(COUNT * 3);
  // Walk the curve once; each point steps around the tube by the golden angle,
  // which covers the tube evenly instead of leaving visible rings.
  for (let i = 0; i < COUNT; i++) {
    const t = (TAU * i) / COUNT;
    const c = curve(t);
    const T = norm(sub(curve(t + 0.001), c));
    let N = cross(T, [0, 1, 0]);
    if (Math.hypot(...N) < 1e-4) N = cross(T, [1, 0, 0]);
    N = norm(N);
    const B = cross(T, N);
    const g = i * 0.6180339887;
    const a = TAU * (g - Math.floor(g));
    const ca = Math.cos(a) * tube;
    const sa = Math.sin(a) * tube;
    out[i * 3] = c[0] + N[0] * ca + B[0] * sa;
    out[i * 3 + 1] = c[1] + N[1] * ca + B[1] * sa;
    out[i * 3 + 2] = c[2] + N[2] * ca + B[2] * sa;
    const ra = Math.cos(a);
    const rb = Math.sin(a);
    normals[i * 3] = N[0] * ra + B[0] * rb;
    normals[i * 3 + 1] = N[1] * ra + B[1] * rb;
    normals[i * 3 + 2] = N[2] * ra + B[2] * rb;
  }
  normalise(out);
  out.normals = normals;
  return out;
}

// Which pixels sit on an isoline (a line of constant u or v): drawn in cobalt.
export function isolineMask() {
  const mask = new Float32Array(COUNT);
  let i = 0;
  for (let j = 0; j < GRID_V; j++) {
    for (let k = 0; k < GRID_U; k++) {
      mask[i++] = k % ISO_U === 0 || j % ISO_V === 0 ? 1 : 0;
    }
  }
  return mask;
}

// A per-point delay so morphs dissolve across the surface instead of sliding as one.
export function staggerSeeds() {
  const seeds = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const x = Math.sin(i * 12.9898) * 43758.5453;
    seeds[i] = x - Math.floor(x);
  }
  return seeds;
}

// A single point (a tiny ball), a bare circle, and a cloud of noise: the start of a story.
export function point() {
  return fill((u, v) => {
    const th = TAU * u;
    const ph = Math.PI * (v - 0.5);
    return [Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)];
  }, 0.025);
}

export function circle() {
  return fill((u, v) => {
    const a = TAU * u;
    const w = 1 + 0.012 * Math.cos(TAU * v);
    return [w * Math.cos(a), 0.012 * Math.sin(TAU * v), w * Math.sin(a)];
  }, 0.9);
}

export function noise(spread = 2.4) {
  const out = new Float32Array(COUNT * 3);
  for (let i = 0; i < out.length; i++) {
    const x = Math.sin(i * 78.233 + 1.7) * 43758.5453;
    out[i] = (x - Math.floor(x) - 0.5) * spread * (i % 3 === 1 ? 0.55 : 1.6);
  }
  return out;
}

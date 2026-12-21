// The same look as the live cloud, drawn once on a 2D canvas for the still plates:
// a depth map of small tangent discs hides the far side, and each point is lit
// by its normal. See PixelCloud.js for the long version.

import { COUNT } from './shapes.js';

const LIGHT = (() => {
  const v = [-0.55, 0.62, 0.56];
  const l = Math.hypot(...v);
  return v.map(x => x / l);
})();

const SHADE = [25, 28, 31];
const LIT = [153, 158, 157];
const FAR = [189, 194, 190];
const ACCENT = [42, 68, 212];

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function drawStill(canvas, pos, iso, { yaw = 0.7, pitch = -0.4, step = 3, radius = 0.08, back = 0.06 } = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cell = Math.round(3 * dpr);
  const scale = Math.min(w, h) * 0.38 * dpr;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cx = Math.cos(pitch),
    sx = Math.sin(pitch);
  const rotate = (x, y, z) => {
    const X = cy * x + sy * z;
    const Z0 = -sy * x + cy * z;
    return [X, cx * y - sx * Z0, sx * y + cx * Z0];
  };
  const normals = pos.normals;
  const mw = Math.ceil(canvas.width / cell);
  const mh = Math.ceil(canvas.height / cell);
  const depth = new Float32Array(mw * mh).fill(-Infinity);

  const pts = [];
  for (let i = 0; i < COUNT; i += step) {
    const [X, Y, Z] = rotate(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const s = 1 / (1 - Z * 0.3);
    const k = (scale * s) / cell;
    const fx = canvas.width / 2 / cell + X * k;
    const fy = canvas.height / 2 / cell - Y * k;
    let n = null;
    if (normals) {
      n = rotate(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
      const l = Math.hypot(n[0], n[1], n[2]);
      n = l > 1e-3 ? n.map(c => c / l) : null;
    }
    pts.push({ fx, fy, Z, k, n, iso: iso[i] });
    if (!n) continue;
    // Stamp a disc in the tangent plane into the depth map, keeping the nearest value.
    const r = Math.ceil(radius * k);
    const nz = n[2] >= 0 ? Math.max(n[2], 0.15) : Math.min(n[2], -0.15);
    const cx0 = Math.floor(fx);
    const cy0 = Math.floor(fy);
    for (let gy = cy0 - r; gy <= cy0 + r; gy++) {
      if (gy < 0 || gy >= mh) continue;
      for (let gx = cx0 - r; gx <= cx0 + r; gx++) {
        if (gx < 0 || gx >= mw) continue;
        const dx = (gx + 0.5 - fx) / k;
        const dy = -(gy + 0.5 - fy) / k;
        const dz = -(n[0] * dx + n[1] * dy) / nz;
        if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
        const z = Z + dz - back;
        const at = gy * mw + gx;
        if (z > depth[at]) depth[at] = z;
      }
    }
  }

  pts.sort((a, b) => a.Z - b.Z);
  for (const p of pts) {
    const gx = Math.floor(p.fx);
    const gy = Math.floor(p.fy);
    const inside = gx >= 0 && gx < mw && gy >= 0 && gy < mh;
    const hidden = inside && p.Z < depth[gy * mw + gx] - 0.012;
    if (hidden && !p.iso) continue;
    const d = Math.min(1, Math.max(0, p.Z * 0.5 + 0.5));
    let rgb;
    let alpha = 1;
    if (hidden) {
      rgb = ACCENT;
      alpha = 0.3;
    } else if (p.iso) {
      const a = FAR.map((c, j) => mix(c, ACCENT[j], 0.45));
      rgb = a.map((c, j) => mix(c, ACCENT[j], d));
    } else {
      let lit = 0.55;
      if (p.n) {
        const n = p.n[2] < 0 ? p.n.map(c => -c) : p.n;
        const lambert = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
        lit = Math.min(1, Math.max(0, lambert * 0.75 + n[2] * 0.3 - 0.05));
      }
      const t = smooth(0.08, 0.92, lit);
      rgb = SHADE.map((c, j) => mix(c, LIT[j], t));
    }
    ctx.fillStyle = `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${alpha})`;
    ctx.fillRect(gx * cell, gy * cell, cell - 1, cell - 1);
  }
}

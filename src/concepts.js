// Three ideas drawn by the same pixels as the forms: a small CNN, a class
// diagram and a database. The grey pixels draw the things; the pixels that were
// isolines draw the relations between them. Each shape has a `view`, the angle
// it is meant to be read from, and the cloud turns to it (see PixelCloud.js).

import { COUNT, isolineMask } from "./shapes.js";

const LIGHT = [-0.55, 0.62, 0.56];
const SHADOW = [0.75, -0.6, 0.28];
const frac = (x) => x - Math.floor(x);

const rotation = ({ yaw, pitch }) => {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cx = Math.cos(pitch),
    sx = Math.sin(pitch);
  return [
    [cy, 0, sy],
    [sx * sy, cx, -sx * cy],
    [-cx * sy, sx, cx * cy],
  ];
};

// areas: [{ w: how many pixels it deserves, at: (a, b) => [x, y, z, tone] }], tone 0 dark to 1 light.
// lines: [[[x, y, z], ...]] polylines for the isoline pixels.
function compose(areas, lines, view, { pulses = 0, fit = [1.05, 0.86] } = {}) {
  const iso = isolineMask();
  const grey = [];
  const blue = [];
  for (let i = 0; i < COUNT; i++) (iso[i] ? blue : grey).push(i);
  const out = new Float32Array(COUNT * 3);
  const normals = new Float32Array(COUNT * 3);
  const R = rotation(view);

  // Tone is stored as a surface direction, undone by the viewing angle, so the usual light does the shading.
  const setTone = (i, t) => {
    const n = SHADOW.map((s, k) => s + (LIGHT[k] - s) * t);
    const l = Math.hypot(...n);
    for (let k = 0; k < 3; k++)
      normals[i * 3 + k] =
        (R[0][k] * n[0] + R[1][k] * n[1] + R[2][k] * n[2]) / l;
  };

  const total = areas.reduce((s, a) => s + a.w, 0);
  let done = 0;
  let acc = 0;
  for (const area of areas) {
    acc += area.w;
    const end = Math.round((acc / total) * grey.length);
    for (let q = 0; done < end; done++, q++) {
      // An evenly spread sequence rather than a grid: no moiré.
      const [x, y, z, tone] = area.at(
        frac(0.5 + q * 0.7548776662),
        frac(0.5 + q * 0.569840291),
      );
      const i = grey[done];
      out.set([x, y, z], i * 3);
      setTone(i, tone);
    }
  }

  const paths = lines.map((pts) => {
    const cum = [0];
    for (let k = 1; k < pts.length; k++) {
      cum.push(
        cum[k - 1] + Math.hypot(...pts[k].map((c, d) => c - pts[k - 1][d])),
      );
    }
    return { pts, cum, len: cum[cum.length - 1] };
  });
  const along = ({ pts, cum, len }, t) => {
    const d = t * len;
    let k = 1;
    while (k < pts.length - 1 && cum[k] < d) k++;
    const f = (d - cum[k - 1]) / (cum[k] - cum[k - 1] || 1);
    return pts[k].map((c, j) => pts[k - 1][j] + (c - pts[k - 1][j]) * f);
  };
  const moving = pulses ? Math.round(blue.length * 0.3) : 0;
  const still = blue.length - moving;
  const length = paths.reduce((s, p) => s + p.len, 0);
  let b = 0;
  let sum = 0;
  for (const p of paths) {
    sum += p.len;
    const end = Math.round((sum / length) * still);
    const n = end - b;
    for (let q = 0; b < end; b++, q++) {
      out.set(along(p, (q + 0.5) / n), blue[b] * 3);
      setTone(blue[b], 0.5);
    }
  }

  // Centre and scale the drawing as seen from its own angle. The perspective depends on
  // the scale, so this settles over a few rounds.
  let scale = 1;
  let shift = [0, 0, 0];
  const place = (p) => p.map((c, k) => (c - shift[k]) * scale);
  for (let round = 0; round < 6; round++) {
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < COUNT; i++) {
      if (iso[i]) continue;
      const p = place([out[i * 3], out[i * 3 + 1], out[i * 3 + 2]]);
      const v = R.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]);
      const s = round ? 1 / (1 - v[2] * 0.3) : 1;
      [v[0] * s, v[1] * s, v[2]].forEach((c, k) => {
        lo[k] = Math.min(lo[k], c);
        hi[k] = Math.max(hi[k], c);
      });
    }
    const mid = lo.map((c, k) => (c + hi[k]) / 2 / scale);
    shift = shift.map(
      (c, k) => c + R[0][k] * mid[0] + R[1][k] * mid[1] + R[2][k] * mid[2],
    );
    scale *= Math.min(
      (2 * fit[0]) / (hi[0] - lo[0]),
      (2 * fit[1]) / (hi[1] - lo[1]),
    );
  }
  for (let i = 0; i < COUNT; i++)
    out.set(place([out[i * 3], out[i * 3 + 1], out[i * 3 + 2]]), i * 3);

  // Lines never hide what is behind them: a short normal keeps them out of the depth map.
  for (const i of blue) for (let k = 0; k < 3; k++) normals[i * 3 + k] *= 0.4;

  out.normals = normals;
  out.view = view;
  if (moving) {
    // Small blue marks that travel along the lines.
    const each = Math.floor(moving / pulses);
    const side = Math.ceil(Math.sqrt(each));
    out.animate = (time) => {
      for (let q = 0; q < moving; q++) {
        const k = Math.min(pulses - 1, Math.floor(q / each));
        const path = paths[k % paths.length];
        const t = frac(time * (0.32 / Math.max(0.5, path.len)) + k * 0.381966);
        const c = place(along(path, t));
        const r = q % each;
        const o = blue[still + q] * 3;
        out[o] = c[0] + ((r % side) / side - 0.5) * 0.056;
        out[o + 1] = c[1] + (Math.floor(r / side) / side - 0.5) * 0.056;
        out[o + 2] = c[2] + 0.05;
      }
    };
    out.animate(0);
  }
  return out;
}

const rect = (x, y, w, h, tone, density = 1.3, z = 0) => ({
  w: w * h * density,
  at: (a, b) => [x + a * w, y - b * h, z, tone],
});
const EDGE = 0.014;
const frame = (x, y, w, h, tone = 0) => [
  rect(x, y, w, EDGE, tone, 2, 0.004),
  rect(x, y - h + EDGE, w, EDGE, tone, 2, 0.004),
  rect(x, y, EDGE, h, tone, 2, 0.004),
  rect(x + w - EDGE, y, EDGE, h, tone, 2, 0.004),
];

// ---------- CNN: one picture, really filtered and pooled with a few hand-set kernels ----------
function boat() {
  const n = 32;
  return Array.from({ length: n * n }, (_, i) => {
    const x = i % n;
    const y = Math.floor(i / n);
    if (y > 23) return (x + y) % 6 < 2 ? 0.45 : 0.3; // sea
    if (y > 18 && x > 3 + (y - 18) && x < 28 - (y - 18)) return 0; // hull
    if (x === 15 && y > 3) return 0.05; // mast
    if (y > 4 && y < 18 && x > 15 && x - 16 < (y - 4) * 0.75) return 0.2; // sail
    if (y > 7 && y < 18 && x < 15 && 14 - x < (y - 7) * 0.7) return 0.45; // jib
    return 1; // sky
  });
}
function conv(src, n, kernel) {
  const m = n - 4;
  const o = Array.from({ length: m * m }, (_, i) => {
    let s = 0;
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++)
        s +=
          src[(Math.floor(i / m) + y) * n + (i % m) + x] * kernel(x - 2, y - 2);
    return Math.max(0, s);
  });
  const max = Math.max(...o) || 1;
  return o.map((v) => v / max);
}
function pool(src, n) {
  const m = n / 2;
  return Array.from({ length: m * m }, (_, i) => {
    const x = (i % m) * 2;
    const y = Math.floor(i / m) * 2;
    return Math.max(
      src[y * n + x],
      src[y * n + x + 1],
      src[(y + 1) * n + x],
      src[(y + 1) * n + x + 1],
    );
  });
}

export function cnn() {
  const image = boat();
  const kernels = [(x, y) => x, (x, y) => -y, (x, y) => -x - y * 0.4];
  const c1 = kernels.map((k) => conv(image, 32, k));
  const p1 = c1.map((m) => pool(m, 28));
  const c2 = p1.map((m, i) => conv(m, 14, kernels[(i + 1) % 3]));
  const p2 = c2.map((m) => pool(m, 10));
  const U = 0.03; // size of one pixel
  const layers = [
    { x: -2.1, n: 32, maps: [image], picture: true },
    { x: -0.75, n: 28, maps: c1 },
    { x: 0.5, n: 14, maps: p1 },
    { x: 1.25, n: 10, maps: c2 },
    { x: 1.85, n: 5, maps: p2 },
  ];
  const areas = [];
  const GAP = 0.17;
  layers.forEach(({ x, n, maps, picture }) => {
    const s = n * U;
    maps.forEach((map, m) => {
      const px = x + m * GAP;
      areas.push({
        // Only the front map of a stack is seen whole.
        w: s * s * (m === 0 ? 1.3 : 0.55),
        at: (a, b) => {
          const edge = a < 0.012 || a > 0.988 || b < 0.012 || b > 0.988;
          const v =
            map[
              Math.min(n - 1, Math.floor(b * n)) * n +
                Math.min(n - 1, Math.floor(a * n))
            ];
          return [
            px,
            (0.5 - b) * s,
            (a - 0.5) * s,
            edge ? 0 : picture ? 0.08 + 0.92 * v : 1 - 0.95 * v,
          ];
        },
      });
    });
  });
  // Ten scores, one of them the winner.
  for (let k = 0; k < 10; k++) {
    const y = 0.45 - k * 0.09;
    const long = k === 8 ? 0.42 : 0.07 + 0.1 * frac(k * 0.618);
    areas.push({
      w: long * 0.05 * 1.6,
      at: (a, b) => [1.8, y - b * 0.05, 0.62 + a * long, k === 8 ? 0 : 0.6],
    });
  }
  // The window each pixel came from, traced from one layer to the next.
  const lines = [];
  const spots = [
    [18, 10, 5],
    [16, 8, 2],
    [6, 3, 5],
    [4, 2, 2],
  ];
  spots.forEach(([cx, cy, win], k) => {
    const A = layers[k];
    const B = layers[k + 1];
    const on = (L, i, j, dx) => [
      L.x + dx,
      (0.5 * L.n - j) * U,
      (i - 0.5 * L.n) * U,
    ];
    const back = (A.maps.length - 1) * GAP + 0.01;
    const c = [
      [cx, cy],
      [cx + win, cy],
      [cx + win, cy + win],
      [cx, cy + win],
    ];
    const f = c.map(([i, j]) => on(A, i, j, -0.01));
    lines.push([...f, f[0]]);
    const to = win === 5 ? [cx + 0.5, cy + 0.5] : [cx / 2 + 0.5, cy / 2 + 0.5];
    c.forEach(([i, j]) =>
      lines.push([on(A, i, j, back), on(B, to[0], to[1], -0.01)]),
    );
  });
  return compose(
    areas,
    lines,
    { yaw: 0.92, pitch: 0.16 },
    { fit: [1.08, 0.9] },
  );
}

// ---------- UML: a class diagram ----------
export function uml() {
  const W = 0.62;
  const boxes = {
    customer: [-1, 0.78, 3, 2],
    order: [0.3, 0.78, 3, 3],
    member: [-1, -0.22, 2, 1],
    item: [0.3, -0.36, 3, 1],
  };
  const HEAD = 0.13;
  const ROW = 0.066;
  const areas = [];
  const size = {};
  for (const [id, [x, y, attrs, ops]] of Object.entries(boxes)) {
    const h = HEAD + (attrs + ops) * ROW + 0.1;
    size[id] = { x, y, w: W, h };
    areas.push(
      rect(x, y, W, h, 1, 0.12, -0.01),
      ...frame(x, y, W, h),
      rect(x, y, W, HEAD, 0.05, 1.4),
    );
    let ry = y - HEAD - 0.04;
    for (let r = 0; r < attrs + ops; r++) {
      if (r === attrs) {
        areas.push(rect(x, ry + 0.006, W, EDGE, 0, 2));
        ry -= 0.03;
      }
      areas.push(rect(x + 0.05, ry, 0.03, 0.024, 0.1, 2));
      areas.push(
        rect(
          x + 0.11,
          ry,
          0.2 + 0.24 * frac((r + 1) * 0.618 + x),
          0.024,
          0.45,
          1.8,
        ),
      );
      ry -= ROW;
    }
  }
  const { customer, order, member, item } = size;
  const y1 = 0.5;
  const mx = member.x + W / 2;
  const top = customer.y - customer.h;
  const ox = order.x + W / 2;
  const bottom = order.y - order.h;
  const T = 0.11;
  const line = (...p) => p.map(([x, y]) => [x, y, 0.02]);
  const lines = [
    line([customer.x + W, y1], [order.x, y1]),
    // Inheritance: a hollow triangle at the parent.
    line([mx, member.y], [mx, top - T]),
    line(
      [mx, top],
      [mx - T * 0.6, top - T],
      [mx + T * 0.6, top - T],
      [mx, top],
    ),
    // Composition: a filled diamond at the whole.
    line([ox, item.y], [ox, bottom - 0.14]),
    ...[1, 0.75, 0.5, 0.25].map((k) => {
      const c = bottom - 0.07;
      return line(
        [ox, c + 0.07 * k],
        [ox + 0.05 * k, c],
        [ox, c - 0.07 * k],
        [ox - 0.05 * k, c],
        [ox, c + 0.07 * k],
      );
    }),
  ];
  return compose(
    areas,
    lines,
    { yaw: -0.16, pitch: 0.1 },
    { fit: [0.98, 0.84] },
  );
}

// ---------- Database: the 15 tables of the Ideabase explorer, laid out as in its diagram ----------
export function database() {
  const at = {
    unit: [0, 0],
    product: [1, 0],
    order: [2, 0],
    invoice: [3, 0],
    payment: [4, 0],
    line: [1, 1],
    quote: [2, 1],
    project: [1, 2],
    customer: [2, 2],
    contract: [3, 2],
    assign: [4, 2],
    require: [1, 3],
    ticket: [2, 3],
    team: [3, 3],
    staff: [4, 3],
  };
  const links = [
    ["customer", "quote"],
    ["quote", "order"],
    ["order", "invoice"],
    ["invoice", "payment"],
    ["customer", "contract"],
    ["customer", "ticket"],
    ["ticket", "team"],
    ["team", "staff"],
    ["staff", "assign"],
    ["contract", "assign"],
    ["contract", "invoice"],
    ["quote", "line"],
    ["product", "line"],
    ["product", "unit"],
    ["customer", "project"],
    ["ticket", "require"],
  ];
  const W = 0.32;
  const H = 0.24;
  const c = (id) => [at[id][0] * 0.46, -at[id][1] * 0.46];
  const areas = [];
  for (const id of Object.keys(at)) {
    const [x, y] = c(id);
    const l = x - W / 2;
    const t = y + H / 2;
    areas.push(
      rect(l, t, W, H, 1, 0.12, -0.01),
      ...frame(l, t, W, H),
      rect(l, t, W, 0.07, 0.05, 1.5),
    );
    for (let r = 0; r < 3; r++) {
      const ry = t - 0.098 - r * 0.045;
      areas.push(rect(l + 0.035, ry, 0.05, 0.018, 0.1, 2));
      areas.push(
        rect(
          l + 0.115,
          ry,
          0.08 + 0.09 * frac((r + 1) * 0.618 + x + y),
          0.018,
          0.5,
          2,
        ),
      );
    }
  }
  const lines = links.map(([a, b]) => {
    const A = c(a);
    const B = c(b);
    const d = [Math.sign(B[0] - A[0]), Math.sign(B[1] - A[1])];
    return [
      [A[0] + (d[0] * W) / 2, A[1] + (d[1] * H) / 2, 0.02],
      [B[0] - (d[0] * W) / 2, B[1] - (d[1] * H) / 2, 0.02],
    ];
  });
  return compose(
    areas,
    lines,
    { yaw: -0.22, pitch: 0.16 },
    { pulses: 14, fit: [1.02, 0.84] },
  );
}

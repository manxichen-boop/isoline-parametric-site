import { useEffect, useRef } from 'react';
import { torus, hyperboloid, mobius, superformula, torusKnot, superR, isolineMask, COUNT } from '../shapes.js';
import { drawStill } from '../still.js';

// Shared content and small components used by the full site and the three single-technique pages.

export const N = k => (
  <>
    <i>n</i>
    <sub>{k}</sub>
  </>
);

// One rule is added at each step. `value` maps the step's scroll progress to the number being dialled in.
export const STEPS = [
  {
    id: 'point',
    short: 'Point',
    title: 'Start with a point.',
    body: 'All twenty-six thousand pixels sit on the same spot. There is nothing to see yet, only a position.',
    eq: <>P = (0, 0, 0)</>,
    sym: 'size',
    value: p => (0.02 * p).toFixed(2)
  },
  {
    id: 'circle',
    short: 'Circle',
    title: 'Walk it around a circle.',
    body: 'Let one angle run from zero to a full turn and the point leaves a ring behind it.',
    eq: (
      <>
        P(<i>u</i>) = (cos <i>u</i>, 0, sin <i>u</i>)
      </>
    ),
    sym: <i>u</i>,
    value: p => `${(360 * p).toFixed(0)}°`
  },
  {
    id: 'torus',
    short: 'Torus',
    title: 'Sweep a circle along it.',
    body: 'At every point of the ring, draw a small circle of radius r. The ring fattens into a surface.',
    eq: (
      <>
        P(<i>u</i>, <i>v</i>) = ((1 + <i>r</i> cos <i>v</i>) cos <i>u</i>, <i>r</i> sin <i>v</i>, …)
      </>
    ),
    sym: <i>r</i>,
    value: p => (0.01 + 0.37 * p).toFixed(2)
  },
  {
    id: 'mobius',
    short: 'Möbius strip',
    title: 'Let the band turn.',
    body: 'Flatten the tube into a strip and give it half a turn on the way round. It now has one side.',
    eq: (
      <>
        twist(<i>u</i>) = <i>k</i> · <i>u</i>/2
      </>
    ),
    sym: <i>k</i>,
    value: p => (1 * p).toFixed(2)
  },
  {
    id: 'knot',
    short: 'Knot',
    title: 'Let the path wind.',
    body: 'Swap the circle for a path that goes twice around and three times through. The tube follows it.',
    eq: (
      <>
        <i>p</i> = 2, <i>q</i> = 3
      </>
    ),
    sym: <i>q</i>,
    value: p => (1 + 2 * p).toFixed(2)
  },
  {
    id: 'bloom',
    short: 'Bloom',
    title: 'Now break the symmetry.',
    body: 'Replace the round cross-section with the superformula and the knot’s calm gives way to a seven-pointed bloom.',
    eq: (
      <>
        <i>m</i> = 7, <i>n</i>
        <sub>1</sub> = 0.20
      </>
    ),
    sym: <i>m</i>,
    value: p => (7 * p).toFixed(1)
  }
];

// Floating maths in the foreground of the opening; speed > 1 moves faster than the page.
export const GLYPHS = [
  { t: 'sin u', x: 52, y: 18, size: 30, speed: 1.6 },
  { t: 'θ', x: 88, y: 26, size: 54, speed: 1.9 },
  { t: 'r(θ)', x: 60, y: 78, size: 38, speed: 1.4 },
  { t: 'cos v', x: 92, y: 70, size: 26, speed: 1.7 },
  { t: '2π', x: 46, y: 60, size: 44, speed: 1.3 },
  { t: 'u, v', x: 78, y: 88, size: 24, speed: 1.8 }
];

export const PLATES = [
  { name: 'Torus', eq: 'R = 1.00, r = 0.38', make: () => torus() },
  { name: 'Hyperboloid', eq: 'τ = 2.30', make: () => hyperboloid() },
  { name: 'Möbius strip', eq: 'k = 1', make: () => mobius() },
  { name: 'Star bloom', eq: 'm = 7, n₁ = 0.20', make: () => superformula({ m: 7, n1: 0.2, n2: 1.7, n3: 1.7 }) },
  { name: 'Torus knot', eq: 'p = 2, q = 3', make: () => torusKnot() },
  { name: 'Gear bloom', eq: 'm = 16, n₁ = 0.50', make: () => superformula({ m: 16, n1: 0.5, n2: 0.5, n3: 16 }) }
];

// Contour rings of one field: each a closed wobbly curve, one per depth plane.
function contour(k) {
  const pts = [];
  const R = 70 + k * 46;
  for (let i = 0; i <= 240; i++) {
    const a = (i / 240) * Math.PI * 2;
    const r =
      R * (1 + 0.09 * Math.sin(3 * a + k * 0.7) + 0.05 * Math.sin(5 * a - k * 1.3) + 0.03 * Math.cos(7 * a + k));
    pts.push(`${i ? 'L' : 'M'}${(500 + r * Math.cos(a)).toFixed(1)} ${(400 + r * 0.78 * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join('') + 'Z';
}
export const CONTOURS = Array.from({ length: 7 }, (_, k) => ({ d: contour(k), speed: 0.55 + k * 0.17 }));

// A still pixel rendering of one form, drawn once into a 2D canvas.
export function Plate({ make }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const pos = make();
    const iso = isolineMask();
    const draw = () => drawStill(canvas, pos, iso);
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [make]);
  return <canvas ref={ref} className="plate-canvas" aria-hidden="true" />;
}

export const PRESETS = [
  { name: 'Star', m: 7, n1: 0.2, n2: 1.7, n3: 1.7 },
  { name: 'Starfish', m: 5, n1: 2, n2: 7, n3: 7 },
  { name: 'Trefoil', m: 3, n1: 4.5, n2: 10, n3: 10 },
  { name: 'Cushion', m: 4, n1: 12, n2: 15, n3: 15 },
  { name: 'Gear', m: 16, n1: 0.5, n2: 0.5, n3: 16 }
];

export const SLIDERS = [
  { key: 'm', label: 'Symmetry', sym: <i>m</i>, min: 1, max: 16, step: 1 },
  { key: 'n1', label: 'Pinch', sym: N(1), min: 0.1, max: 12, step: 0.05 },
  { key: 'n2', label: 'Curvature, first term', sym: N(2), min: 0.1, max: 16, step: 0.05 },
  { key: 'n3', label: 'Curvature, second term', sym: N(3), min: 0.1, max: 16, step: 0.05 }
];

export const fmt = (key, v) => (key === 'm' ? String(v) : Number(v).toFixed(2));

// A tiny outline of each preset so its button shows the shape it will make.
export function presetPath({ m, n1, n2, n3 }) {
  const pts = [];
  let max = 0;
  for (let i = 0; i <= 180; i++) {
    const th = (i / 180) * Math.PI * 2;
    const r = Math.min(superR(th, m, n1, n2, n3), 6);
    pts.push([r * Math.cos(th), r * Math.sin(th)]);
    max = Math.max(max, r);
  }
  const s = 13 / (max || 1);
  return (
    pts.map((p, i) => `${i ? 'L' : 'M'}${(16 + p[0] * s).toFixed(1)} ${(16 + p[1] * s).toFixed(1)}`).join('') + 'Z'
  );
}

export const METHOD = [
  ['Sample the rule.', 'Each form is an equation in two numbers, u and v. About 26,000 pairs give 26,000 points.'],
  ['Break the grid.', 'Points on an even grid clash with the pixel grid and leave moiré. A small random shift removes it.'],
  ['Hide the far side.', 'A first pass finds the surface nearest you. Points behind it are dropped, so front and back stay clear.'],
  ['Light what’s left.', 'Every point knows which way its surface faces. Light from the upper left turns that into volume.']
];

// After the forms, the same pixels draw three ideas. Each links to a standalone page in public/learn/.
const SIZES = [32, 28, 14, 10, 5];
export const LESSONS = [
  {
    id: 'cnn',
    title: 'Shrink a picture to a guess.',
    body: 'A network slides small windows over a picture, and each layer keeps a smaller summary of the last. The blue lines show which patch a pixel came from.',
    sym: 'size',
    value: p => {
      const n = SIZES[Math.min(4, Math.floor(p * 5))];
      return `${n} × ${n}`;
    }
  },
  {
    id: 'uml',
    title: 'Give one system fourteen faces.',
    body: 'Boxes hold what a thing knows and does; blue lines say how things relate. This is a class diagram. Thirteen more views describe the same food-ordering app.',
    sym: 'views',
    value: p => String(Math.round(1 + 13 * p))
  },
  {
    id: 'ideabase',
    title: 'Let one fact travel.',
    body: 'Fifteen tables, and each fact lives in only one of them. The blue marks are keys, moving from table to table as a quote becomes an order and an order becomes an invoice.',
    sym: 'tables',
    value: p => String(Math.round(1 + 14 * p))
  }
];

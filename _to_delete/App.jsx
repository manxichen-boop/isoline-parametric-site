import { useEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import SplitText from './components/SplitText/SplitText.jsx';
import ScrollReveal from './components/ScrollReveal/ScrollReveal.jsx';
import PixelCloud from './PixelCloud.js';
import { sphere, torus, hyperboloid, mobius, superformula, torusKnot, superR } from './shapes.js';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const N = k => (
  <>
    <i>n</i>
    <sub>{k}</sub>
  </>
);

const RULES = [
  {
    id: 'torus',
    shape: 1,
    title: 'A ring is two circles.',
    body: 'One circle travels around another. Change the ratio of their radii and the ring thickens into a doughnut or thins into a wire.',
    eq: (
      <>
        <i>x</i> = (<i>R</i> + <i>r</i> cos <i>v</i>) cos <i>u</i>
        <br />
        <i>y</i> = <i>r</i> sin <i>v</i>
        <br />
        <i>z</i> = (<i>R</i> + <i>r</i> cos <i>v</i>) sin <i>u</i>
      </>
    ),
    params: [
      ['Outer radius', <i>R</i>, '1.00'],
      ['Tube radius', <i>r</i>, '0.38']
    ]
  },
  {
    id: 'hyperboloid',
    shape: 2,
    title: 'Straight lines, curved surface.',
    body: 'Join two rings with straight rods, then twist one ring. Every rod stays straight, yet together they pinch into a waist. Cooling towers are built this way.',
    eq: (
      <>
        <i>P</i>(<i>u</i>, <i>v</i>) = (1 − <i>v</i>) · top(<i>u</i>) + <i>v</i> · bottom(<i>u</i> + <i>τ</i>)
      </>
    ),
    params: [
      ['Twist', <i>τ</i>, '2.30 rad'],
      ['Rod families', null, '2']
    ]
  },
  {
    id: 'mobius',
    shape: 3,
    title: 'One side, one edge.',
    body: 'Carry a short segment once around a circle while it turns half a revolution. The strip that results has no inside and no outside.',
    eq: (
      <>
        <i>x</i> = (1 + <i>s</i> cos <i>u</i>/2) cos <i>u</i>
        <br />
        <i>y</i> = <i>s</i> sin <i>u</i>/2
        <br />
        <i>z</i> = (1 + <i>s</i> cos <i>u</i>/2) sin <i>u</i>
      </>
    ),
    params: [
      ['Half twists', <i>k</i>, '1'],
      ['Strip width', <i>w</i>, '0.90']
    ]
  },
  {
    id: 'superformula',
    shape: 4,
    title: 'One equation, a whole herbarium.',
    body: 'Johan Gielis wrote a single curve that can become a star, a leaf, a shell or a square. Sweep it from pole to pole with a slow twist and it becomes a solid.',
    eq: (
      <>
        <i>r</i>(<i>θ</i>) = ( |cos <i>mθ</i>/4|<sup>{N(2)}</sup> + |sin <i>mθ</i>/4|<sup>{N(3)}</sup> )
        <sup>−1/{N(1)}</sup>
      </>
    ),
    params: [
      ['Symmetry', <i>m</i>, '7'],
      ['Pinch', N(1), '0.20'],
      [
        'Curvature',
        <>
          {N(2)} = {N(3)}
        </>,
        '1.70'
      ]
    ]
  },
  {
    id: 'knot',
    shape: 5,
    title: 'A path that cannot be untied.',
    body: 'Wind a tube twice around the axis while it passes three times through the hole. Pull as hard as you like: without cutting it, the knot stays.',
    eq: (
      <>
        <i>c</i>(<i>t</i>) = ( (2 + cos <i>qt</i>) cos <i>pt</i>, −sin <i>qt</i>, (2 + cos <i>qt</i>) sin <i>pt</i> )
      </>
    ),
    params: [
      ['Turns around the axis', <i>p</i>, '2'],
      ['Turns through the hole', <i>q</i>, '3']
    ]
  }
];

const PRESETS = [
  { name: 'Star', m: 7, n1: 0.2, n2: 1.7, n3: 1.7 },
  { name: 'Starfish', m: 5, n1: 2, n2: 7, n3: 7 },
  { name: 'Trefoil', m: 3, n1: 4.5, n2: 10, n3: 10 },
  { name: 'Cushion', m: 4, n1: 12, n2: 15, n3: 15 },
  { name: 'Gear', m: 16, n1: 0.5, n2: 0.5, n3: 16 }
];

const SLIDERS = [
  { key: 'm', label: 'Symmetry', sym: <i>m</i>, min: 1, max: 16, step: 1 },
  { key: 'n1', label: 'Pinch', sym: N(1), min: 0.1, max: 12, step: 0.05 },
  { key: 'n2', label: 'Curvature, first term', sym: N(2), min: 0.1, max: 16, step: 0.05 },
  { key: 'n3', label: 'Curvature, second term', sym: N(3), min: 0.1, max: 16, step: 0.05 }
];

const fmt = (key, v) => (key === 'm' ? String(v) : Number(v).toFixed(2));

// A tiny outline of each preset so its button shows the shape it will make.
function presetPath({ m, n1, n2, n3 }) {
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

const STEPS = [
  ['You bring a constraint.', 'A site boundary, a load, a budget, a material, a feeling you want the room to have.'],
  ['We write the rule.', 'The smallest equation that respects the constraint and still leaves room to move.'],
  ['We hand you the range.', 'A short list of parameters, what each one changes, and where it breaks.'],
  ['You choose the numbers.', 'We export the geometry for fabrication, for print or for the screen.']
];

export default function App() {
  const root = useRef(null);
  const canvasRef = useRef(null);
  const cloudRef = useRef(null);
  const [params, setParams] = useState(PRESETS[0]);
  const [active, setActive] = useState('hero');
  const [cell, setCell] = useState(3);
  const [noGL, setNoGL] = useState(false);
  const reduced = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  useEffect(() => {
    const shapes = [
      sphere(),
      torus(),
      hyperboloid(),
      mobius(),
      superformula(PRESETS[0]),
      torusKnot(),
      superformula(PRESETS[0])
    ];
    const cloud = new PixelCloud(canvasRef.current, shapes, { reducedMotion: reduced });
    if (cloud.failed) setNoGL(true);
    cloudRef.current = cloud;
    return () => cloud.destroy();
  }, [reduced]);

  useEffect(() => {
    cloudRef.current?.setShape(6, superformula(params));
  }, [params]);

  useEffect(() => {
    cloudRef.current?.setCell(cell);
  }, [cell]);

  useGSAP(
    () => {
      const sections = gsap.utils.toArray('[data-shape]');
      let prev = 0;
      sections.forEach(el => {
        const from = prev;
        const to = Number(el.dataset.shape);
        prev = to;
        ScrollTrigger.create({
          trigger: el,
          start: 'top 85%',
          end: 'top 30%',
          onUpdate: self => cloudRef.current?.setTarget(from + (to - from) * self.progress),
          onLeave: () => cloudRef.current?.setTarget(to),
          onLeaveBack: () => cloudRef.current?.setTarget(from)
        });
        ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          onToggle: self => self.isActive && setActive(el.id)
        });
      });

      ScrollTrigger.create({
        trigger: '#playground',
        start: 'top 55%',
        end: 'bottom 45%',
        onToggle: self => {
          document.documentElement.classList.toggle('is-dark', self.isActive);
          cloudRef.current?.setTheme(self.isActive ? 'dark' : 'light');
        }
      });

      ScrollTrigger.create({
        trigger: '#method',
        start: 'top 60%',
        onEnter: () => {
          document.documentElement.classList.add('is-quiet');
          setActive('method');
        },
        onLeaveBack: () => {
          document.documentElement.classList.remove('is-quiet');
          setActive('playground');
        }
      });

      document.fonts?.ready.then(() => ScrollTrigger.refresh());
    },
    { scope: root }
  );

  // Drag the playground stage to turn the form.
  const dragging = useRef(null);
  const onDown = e => {
    dragging.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = e => {
    if (!dragging.current) return;
    cloudRef.current?.drag(e.clientX - dragging.current.x, e.clientY - dragging.current.y);
    dragging.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = () => {
    dragging.current = null;
  };
  const onKey = e => {
    const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (step) {
      e.preventDefault();
      cloudRef.current?.drag(step[0], step[1]);
    }
  };

  const activeRule = RULES.find(r => r.id === active);
  const NAMES = {
    torus: 'Torus',
    hyperboloid: 'Hyperboloid',
    mobius: 'Möbius strip',
    superformula: 'Superformula',
    knot: 'Torus knot'
  };
  let caption = null;
  if (active === 'hero' || active === 'manifesto') caption = <>Sphere</>;
  else if (activeRule)
    caption = (
      <>
        {NAMES[activeRule.id]}
        {activeRule.params
          .filter(p => p[1])
          .map(p => (
            <span key={p[0]}>
              {' · '}
              <span className="sym">{p[1]}</span> = {p[2]}
            </span>
          ))}
      </>
    );

  return (
    <div ref={root}>
      <canvas ref={canvasRef} className="cloud" aria-hidden="true" />
      {noGL && (
        <p className="no-gl">
          This browser can’t draw WebGL, so the forms are hidden. The equations still describe them.
        </p>
      )}
      <p className={`cloud-caption ${caption ? '' : 'is-hidden'}`}>{caption}</p>

      <header className="nav wrap">
        <a href="#top" className="wordmark">
          Isoline
        </a>
        <nav aria-label="Sections">
          <a href="#rules">Rules</a>
          <a href="#playground">Playground</a>
          <a href="#contact">Commission</a>
        </nav>
      </header>

      <main id="top">
        <section className="hero wrap" id="hero" data-shape="0">
          <div className="hero-text">
            <SplitText
              tag="h1"
              text="Shapes, written as rules."
              className="display hero-title"
              splitType="words"
              effect="blur"
              trigger="load"
              delay={90}
              duration={1.1}
              textAlign="left"
            />
            <p className="lede">
              Isoline is a design lab that never draws a form by hand. We write the rule, set the numbers, and let the
              surface fall out of them. Scroll to run five of them.
            </p>
            <div className="actions">
              <a className="button" href="#playground">
                Open the playground
              </a>
              <a className="text-link" href="#rules">
                Start with the first rule
              </a>
            </div>
          </div>
        </section>

        <section className="manifesto wrap" id="manifesto" data-shape="0">
          <ScrollReveal
            containerClassName="manifesto-reveal"
            textClassName="display manifesto-text"
            baseOpacity={0.14}
            baseRotation={0}
            blurStrength={6}
            effect="fade"
            wordAnimationEnd="bottom 55%"
          >
            A drawing shows one shape. A rule shows every shape it could become, and lets you choose by moving a number.
          </ScrollReveal>
        </section>

        <div id="rules">
          {RULES.map((rule, i) => (
            <section
              className="rule wrap"
              id={rule.id}
              data-shape={rule.shape}
              key={rule.id}
              aria-labelledby={`${rule.id}-title`}
            >
              <div className="panel">
                <p className="count">
                  Rule {i + 1} of {RULES.length}
                </p>
                <h2 className="display rule-title" id={`${rule.id}-title`}>
                  {rule.title}
                </h2>
                <p className="body">{rule.body}</p>
                <p className="equation">{rule.eq}</p>
                <dl className="params">
                  {rule.params.map(([label, sym, val]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        {sym && <span className="sym">{sym} = </span>}
                        {val}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          ))}
        </div>

        <section className="playground wrap" id="playground" data-shape="6" aria-labelledby="pg-title">
          <div className="panel">
            <div className="intro">
              <h2 className="display rule-title" id="pg-title">
                Your turn. Move a number.
              </h2>
              <p className="body">
                This is the superformula again, now with the four numbers handed to you. The outline on each button is
                the slice you’ll get; every pixel in the cloud is recalculated as you drag.
              </p>

              <p className="equation live">
                <i>r</i>(<i>θ</i>) = ( |cos {params.m}
                <i>θ</i>/4|<sup>{fmt('n2', params.n2)}</sup> + |sin {params.m}
                <i>θ</i>/4|<sup>{fmt('n3', params.n3)}</sup> )<sup>−1/{fmt('n1', params.n1)}</sup>
              </p>
            </div>

            <div className="controls">
              <div className="presets" role="group" aria-label="Starting points">
                {PRESETS.map(p => {
                  const on = p.m === params.m && p.n1 === params.n1 && p.n2 === params.n2 && p.n3 === params.n3;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      className="preset"
                      aria-pressed={on}
                      onClick={() => setParams(p)}
                    >
                      <svg viewBox="0 0 32 32" aria-hidden="true">
                        <path d={presetPath(p)} />
                      </svg>
                      {p.name}
                    </button>
                  );
                })}
              </div>

              <div className="sliders">
                {SLIDERS.map(s => (
                  <div className="slider" key={s.key}>
                    <label htmlFor={`s-${s.key}`}>
                      <span>
                        {s.label} <span className="sym">{s.sym}</span>
                      </span>
                      <output htmlFor={`s-${s.key}`}>{fmt(s.key, params[s.key])}</output>
                    </label>
                    <input
                      id={`s-${s.key}`}
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={params[s.key]}
                      onChange={e => setParams(prev => ({ ...prev, name: 'Custom', [s.key]: Number(e.target.value) }))}
                    />
                  </div>
                ))}
                <div className="slider">
                  <label htmlFor="s-cell">
                    <span>Pixel size</span>
                    <output htmlFor="s-cell">{cell} px</output>
                  </label>
                  <input
                    id="s-cell"
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={cell}
                    onChange={e => setCell(Number(e.target.value))}
                  />
                </div>
              </div>
            </div>
          </div>
          <div
            className="stage"
            role="application"
            aria-label="Turn the form. Drag, or use the arrow keys."
            tabIndex={0}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onKeyDown={onKey}
          >
            <span className="stage-hint">Drag to turn it</span>
          </div>
        </section>

        <section className="method wrap" id="method" aria-labelledby="method-title">
          <h2 className="display section-title" id="method-title">
            How a commission runs.
          </h2>
          <ol className="steps">
            {STEPS.map(([title, text], i) => (
              <li key={title}>
                <span className="step-n display" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3 className="display">{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="contact wrap" id="contact" aria-labelledby="contact-title">
          <h2 className="display contact-title" id="contact-title">
            Bring us a constraint.
          </h2>
          <p className="body">
            Write to <a href="#contact">[YOUR EMAIL]</a> with the boundary you’re working inside. We reply with a first
            rule and the three numbers worth arguing about.
          </p>
        </section>
      </main>

      <footer className="footer wrap">
        <p>Isoline is a concept site. Every form on this page is computed in your browser from the equations shown.</p>
        <a href="#top">Back to the top</a>
      </footer>
    </div>
  );
}

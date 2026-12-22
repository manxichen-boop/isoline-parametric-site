import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText as GSAPSplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';

import SplitText from '../components/SplitText/SplitText.jsx';
import ScrollReveal from '../components/ScrollReveal/ScrollReveal.jsx';
import { mount, useCloud } from './common.jsx';
import { noise, sphere, point, circle, torus, mobius, torusKnot, superformula, COUNT } from '../shapes.js';
import { cnn, uml, database } from '../concepts.js';
import { STEPS, GLYPHS, PLATES, CONTOURS, Plate, PRESETS, SLIDERS, fmt, presetPath, METHOD, LESSONS } from './parts.jsx';
import './story.css';
import './parallax.css';
import './intro.css';
import './full.css';

gsap.registerPlugin(ScrollTrigger, GSAPSplitText, useGSAP);

// Shapes in the order the reader meets them. The story steps use indices 2 to 7.
const SHAPE = { noise: 0, sphere: 1, firstStep: 2, bloom: 7, playground: 8, firstLesson: 9, close: 12 };

const TOUR = [...STEPS, ...LESSONS];

function Site() {
  const root = useRef(null);
  const phase = useRef('intro');
  const lift = useRef(0);
  const tlRef = useRef(null);
  const [playing, setPlaying] = useState(true);
  const [step, setStep] = useState(-1);
  const [navAt, setNavAt] = useState(null);
  const readoutRef = useRef(null);
  const [params, setParams] = useState(PRESETS[0]);
  const [cell, setCell] = useState(3);

  const { canvasRef, cloudRef, reduced } = useCloud(
    () => [
      noise(),
      sphere(),
      point(),
      circle(),
      torus(),
      mobius(),
      torusKnot(),
      superformula({ m: 7, n1: 0.2, n2: 1.7, n3: 1.7 }),
      superformula(PRESETS[0]),
      cnn(),
      uml(),
      database(),
      sphere()
    ],
    cloud => {
      cloud.setLayout((w, h, wide, base) => {
        if (phase.current === 'intro') return { x: w / 2, y: h / 2, s: Math.min(w, h) * 0.3 };
        return { ...base, y: base.y - lift.current * h * 0.3 };
      }, true);
      cloud.setMorphNow(SHAPE.noise);
    }
  );

  useEffect(() => {
    cloudRef.current?.setShape(SHAPE.playground, superformula(params));
  }, [params, cloudRef]);

  useEffect(() => {
    cloudRef.current?.setCell(cell);
  }, [cell, cloudRef]);

  const relayout = () => cloudRef.current?.updateLayout();
  // The live number changes on every scroll frame, so it is written straight to the DOM
  // instead of through React state (which would re-render the whole page each frame).
  const setReadout = text => {
    if (readoutRef.current) readoutRef.current.textContent = text;
  };
  const lockScroll = on => {
    document.documentElement.classList.toggle('is-locked', on);
  };

  useGSAP(
    (_, contextSafe) => {
      const html = document.documentElement;

      // ---------- 1. The opening ----------
      const counter = root.current.querySelector('.count-n');
      const morph = { m: 0 };
      const count = { v: 0 };
      let tl = null;
      const linked = window.location.hash.length > 1 && document.getElementById(window.location.hash.slice(1));

      const finishIntro = () => {
        phase.current = 'site';
        relayout();
        cloudRef.current?.setMorphNow(SHAPE.sphere);
        lockScroll(false);
        setPlaying(false);
        ScrollTrigger.refresh();
      };

      // Scrolling, swiping or pressing a key during the opening skips it instead of being ignored.
      const skipOnInput = contextSafe(e => {
        if (!tl || tl.progress() === 1) return;
        if (e.type === 'keydown' && !['Escape', ' ', 'PageDown', 'ArrowDown', 'Enter'].includes(e.key)) return;
        tl.progress(1);
      });
      const inputs = ['wheel', 'touchmove', 'keydown'];
      inputs.forEach(t => window.addEventListener(t, skipOnInput, { passive: true }));

      // Split the text only once the fonts are ready, so the pieces have their final widths (gsap-plugins).
      const build = contextSafe(() => {
        const word = new GSAPSplitText('.intro-word', { type: 'chars', mask: 'chars' });
        const title = new GSAPSplitText('.hero-title', { type: 'words' });
        tl = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: finishIntro });
        tl.addLabel('gather', 0)
          .to(
            morph,
            { m: 1, duration: 2.4, ease: 'power2.inOut', onUpdate: () => cloudRef.current?.setMorphNow(morph.m) },
            'gather'
          )
          .to(
            count,
            {
              v: 100,
              duration: 2.4,
              ease: 'power2.inOut',
              onUpdate: () => {
                counter.textContent = String(Math.round(count.v)).padStart(3, '0');
              }
            },
            'gather'
          )
          .from('.intro-line', { scaleX: 0, duration: 2.4, ease: 'power2.inOut' }, 'gather')
          .addLabel('name', 2.2)
          .from(word.chars, { yPercent: 115, duration: 0.9, stagger: 0.05 }, 'name')
          .to('.intro-meta', { autoAlpha: 0, duration: 0.4 }, 'name+=0.5')
          .addLabel('settle', 'name+=1.5')
          .to(word.chars, { yPercent: -115, duration: 0.6, stagger: 0.03, ease: 'power3.in' }, 'settle')
          .to('.skip', { autoAlpha: 0, duration: 0.3 }, 'settle')
          .call(
            () => {
              phase.current = 'site';
              relayout();
            },
            null,
            'settle+=0.3'
          )
          .from('.nav', { yPercent: -100, autoAlpha: 0, duration: 0.8 }, 'settle+=0.5')
          .from('.full-hero .px-ghost', { autoAlpha: 0, duration: 1.2, ease: 'power1.out' }, 'settle+=0.5')
          .from(
            title.words,
            { yPercent: 60, autoAlpha: 0, filter: 'blur(10px)', duration: 1.1, stagger: 0.06 },
            'settle+=0.6'
          )
          .from(['.intro-lede', '.intro-actions'], { y: 24, autoAlpha: 0, duration: 0.9, stagger: 0.12 }, 'settle+=1.1')
          .from('.full-hero .glyph', { autoAlpha: 0, scale: 0.9, duration: 0.8, stagger: 0.06 }, 'settle+=1.2')
          .set('.intro-stage', { autoAlpha: 0 });
        if (reduced || linked) tl.progress(1);
        // Arriving on a link such as #learn: no opening, straight to that section.
        if (linked) setTimeout(() => linked.scrollIntoView({ behavior: 'instant' }), 60);
      });

      window.scrollTo(0, 0);
      lockScroll(true);
      if (document.fonts?.status === 'loaded' || !document.fonts) build();
      else document.fonts.ready.then(build);

      tlRef.current = {
        progress: v => tl?.progress(v),
        replay: contextSafe(() => {
          if (!tl) return;
          window.scrollTo(0, 0);
          lockScroll(true);
          setPlaying(true);
          gsap.set(['.intro-stage', '.skip'], { autoAlpha: 1 });
          counter.textContent = '000';
          phase.current = 'intro';
          cloudRef.current?.setLayout(cloudRef.current.layoutFn, true);
          cloudRef.current?.setMorphNow(SHAPE.noise);
          tl.restart();
        })
      };

      // ---------- 2. Scroll story: one rule per step ----------
      gsap.utils.toArray('.step').forEach((el, i) => {
        const lesson = i - STEPS.length;
        const to = lesson < 0 ? SHAPE.firstStep + i : SHAPE.firstLesson + lesson;
        const from = i === 0 ? SHAPE.sphere : to - 1;
        ScrollTrigger.create({
          trigger: el,
          start: 'top 80%',
          end: 'top 25%',
          onEnter: () => setStep(i),
          onUpdate: self => {
            cloudRef.current?.setTarget(from + (to - from) * self.progress);
            setReadout(TOUR[i].value(self.progress));
          },
          onLeave: () => {
            cloudRef.current?.setTarget(to);
            setReadout(TOUR[i].value(1));
          },
          onLeaveBack: () => {
            setStep(i === 0 || lesson === 0 ? -1 : i - 1);
            cloudRef.current?.setTarget(from);
            setReadout(i > 0 && lesson !== 0 ? TOUR[i - 1].value(1) : TOUR[i].value(0));
          }
        });
        ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          toggleClass: 'is-active',
          onToggle: self => self.isActive && setStep(i)
        });
      });
      ScrollTrigger.create({
        trigger: '#steps',
        start: 'top 60%',
        end: 'bottom 40%',
        onToggle: self => {
          html.classList.toggle('in-story', self.isActive);
          if (!self.isActive) setStep(-1);
        }
      });

      // ---------- 3. Depth: the cloud steps aside for the layered interlude ----------
      ScrollTrigger.create({
        trigger: '#depth',
        start: 'top 70%',
        endTrigger: '#bands',
        end: 'bottom 55%',
        onToggle: self => {
          html.classList.toggle('cloud-away', self.isActive);
          cloudRef.current?.setVisible(!self.isActive);
        }
      });

      // ---------- 4. Playground ----------
      ScrollTrigger.create({
        trigger: '#playground',
        start: 'top 85%',
        end: 'top 30%',
        onUpdate: self => cloudRef.current?.setTarget(SHAPE.bloom + self.progress),
        onLeave: () => cloudRef.current?.setTarget(SHAPE.playground),
        onLeaveBack: () => cloudRef.current?.setTarget(SHAPE.bloom)
      });
      ScrollTrigger.create({
        trigger: '#playground',
        start: 'top 55%',
        end: 'bottom 45%',
        onToggle: self => {
          html.classList.toggle('is-dark', self.isActive);
          cloudRef.current?.setTheme(self.isActive ? 'dark' : 'light');
        }
      });
      ScrollTrigger.create({
        trigger: '#lessons',
        start: 'top 60%',
        end: 'bottom 40%',
        onToggle: self => {
          html.classList.toggle('in-learn', self.isActive);
          if (!self.isActive) setStep(-1);
        }
      });
      // The last diagram folds back into the sphere the page began with.
      ScrollTrigger.create({
        trigger: '#method',
        start: 'top 95%',
        end: 'top 45%',
        onUpdate: self => cloudRef.current?.setTarget(SHAPE.close - 1 + self.progress),
        onLeave: () => cloudRef.current?.setTarget(SHAPE.close),
        onLeaveBack: () => cloudRef.current?.setTarget(SHAPE.close - 1)
      });
      ScrollTrigger.create({
        trigger: '#method',
        start: 'top 60%',
        onEnter: () => html.classList.add('is-quiet'),
        onLeaveBack: () => html.classList.remove('is-quiet')
      });

      // ---------- Nav shows where you are ----------
      [
        ['story', '#story', '#steps'],
        ['depth', '#depth', '#bands'],
        ['playground', '#playground', '#playground'],
        ['learn', '#learn', '#lessons'],
        ['contact', '#contact', '#contact']
      ].forEach(([id, from, to]) =>
        ScrollTrigger.create({
          trigger: from,
          endTrigger: to,
          start: 'top 50%',
          end: 'bottom 50%',
          onToggle: self => setNavAt(prev => (self.isActive ? id : prev === id ? null : prev))
        })
      );

      // Remove the listeners added for skipping the opening.
      const cleanup = () => inputs.forEach(t => window.removeEventListener(t, skipOnInput));

      if (reduced) return cleanup;

      // ---------- Parallax layers everywhere: data-speed < 1 lags, > 1 runs ahead ----------
      gsap.utils.toArray('[data-speed]').forEach(el => {
        const speed = parseFloat(el.dataset.speed);
        const section = el.closest('section');
        const travel = () => (speed - 1) * window.innerHeight * 0.6;
        gsap.fromTo(
          el,
          { y: () => travel() },
          {
            y: () => -travel(),
            ease: 'none',
            scrollTrigger: {
              trigger: section,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true,
              invalidateOnRefresh: true
            }
          }
        );
      });
      gsap.utils.toArray('.band').forEach((el, i) => {
        gsap.fromTo(
          el,
          { xPercent: i % 2 ? -30 : 0 },
          {
            xPercent: i % 2 ? 0 : -30,
            ease: 'none',
            scrollTrigger: { trigger: '#bands', start: 'top bottom', end: 'bottom top', scrub: true }
          }
        );
      });

      // The cloud is its own depth plane in the opening screen, and the scroll turns it.
      ScrollTrigger.create({
        trigger: '.full-hero',
        start: 'top top',
        end: 'bottom top',
        onUpdate: self => {
          lift.current = self.progress;
          relayout();
        },
        onLeave: () => {
          lift.current = 0;
          relayout();
        }
      });
      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: self => cloudRef.current?.setYaw(self.progress * Math.PI * 3)
      });

      document.fonts?.ready.then(() => ScrollTrigger.refresh());
      return cleanup;
    },
    { scope: root }
  );

  // Drag the playground stage, or use the arrow keys, to turn the form.
  const dragging = useRef(null);
  const onDown = e => {
    if (dragging.current) return;
    dragging.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = e => {
    if (!dragging.current || e.pointerId !== dragging.current.id) return;
    cloudRef.current?.drag(e.clientX - dragging.current.x, e.clientY - dragging.current.y);
    dragging.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onUp = e => {
    if (dragging.current && e.pointerId === dragging.current.id) dragging.current = null;
  };
  const onKey = e => {
    const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (d) {
      e.preventDefault();
      cloudRef.current?.drag(d[0], d[1]);
    }
  };

  const active = TOUR[step];

  return (
    <div ref={root} className="page-full page-intro">
      <canvas ref={canvasRef} className="cloud" aria-hidden="true" />

      {/* The opening */}
      <div className="intro-stage" aria-hidden={!playing}>
        <p className="intro-word display">Isoline</p>
        <div className="intro-meta wrap">
          <span className="intro-line" />
          <p className="intro-count">
            <span className="count-n display">000</span>
            <span className="count-label">Placing {COUNT.toLocaleString('en')} pixels</span>
          </p>
        </div>
      </div>
      {playing && (
        <button type="button" className="skip" onClick={() => tlRef.current?.progress(1)}>
          Skip the opening
        </button>
      )}

      <header className="nav wrap">
        <a href="#top" className="wordmark">
          Isoline
        </a>
        <nav aria-label="Sections">
          {[
            ['story', 'Story'],
            ['depth', 'Depth'],
            ['playground', 'Playground'],
            ['learn', 'Learn'],
            ['contact', 'About']
          ].map(([id, text]) => (
            <a key={id} href={`#${id}`} aria-current={navAt === id ? 'location' : undefined}>
              {text}
            </a>
          ))}
        </nav>
      </header>

      <nav className="rail" aria-label="Story steps">
        <ol>
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} aria-current={i === step ? 'step' : undefined}>
                <span className="rail-n">{i + 1}</span>
                <span className="rail-t">{s.short}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <p className={`readout ${active ? '' : 'is-hidden'}`} aria-hidden="true">
        <span className="sym">{active?.sym}</span> = <span ref={readoutRef} />
      </p>

      <main id="top">
        {/* Opening screen, with parallax layers */}
        <section className="hero full-hero wrap" aria-labelledby="hero-title">
          <p className="px-ghost display" data-speed="0.45" aria-hidden="true">
            isoline
          </p>
          {GLYPHS.map(g => (
            <span
              key={g.t}
              className="glyph display"
              data-speed={g.speed}
              aria-hidden="true"
              style={{ left: `${g.x}%`, top: `${g.y}%`, fontSize: g.size }}
            >
              {g.t}
            </span>
          ))}
          <div className="hero-text">
            <h1 className="display hero-title" id="hero-title">
              Shapes, written as rules.
            </h1>
            <p className="lede intro-lede">
              Isoline is Max Chen’s visual lab. I take an idea, write its rule, and let you move the numbers.
            </p>
            <div className="actions intro-actions">
              <a className="button" href="#story">
                Follow one point
              </a>
              <button
                type="button"
                className="text-link replay"
                onClick={() => tlRef.current?.replay()}
                disabled={playing}
              >
                Replay the opening
              </button>
            </div>
          </div>
        </section>

        <section className="manifesto wrap" id="manifesto">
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

        {/* Scroll story */}
        <section className="story-head wrap" id="story" aria-labelledby="story-title">
          <SplitText
            tag="h2"
            text="From one point to a knot."
            className="display section-title story-head-title"
            splitType="words"
            effect="blur"
            delay={80}
            textAlign="left"
          />
          <p className="body">
            Forget the sphere for a moment. Six steps, each keeping the last rule and adding one more, and the pixels
            follow along.
          </p>
        </section>

        <div id="steps">
          {STEPS.map((s, i) => (
            <section className="step wrap" id={s.id} key={s.id} aria-labelledby={`${s.id}-t`}>
              <div className="panel">
                <h3 className="display rule-title" id={`${s.id}-t`}>
                  <span className="sr-only">
                    Step {i + 1} of {STEPS.length}:{' '}
                  </span>
                  {s.title}
                </h3>
                <p className="body">{s.body}</p>
                <p className="equation">{s.eq}</p>
              </div>
            </section>
          ))}
        </div>

        {/* Depth: a layered interlude */}
        <section className="contours" id="depth" aria-labelledby="ct-title">
          <div className="wrap contours-text">
            <h2 className="display section-title" id="ct-title">
              Seven isolines from one field.
            </h2>
            <p className="body">
              Each ring is drawn on its own plane, with a speed between 0.55 and 1.57. Scroll and they slide apart like
              the levels of a hill.
            </p>
          </div>
          <div className="contour-stack" aria-hidden="true">
            {CONTOURS.map((c, k) => (
              <svg key={k} viewBox="0 0 1000 800" data-speed={c.speed.toFixed(2)} className={`contour c${k}`}>
                <path d={c.d} />
              </svg>
            ))}
          </div>
        </section>

        <section className="plates wrap" id="plates" aria-labelledby="pl-title">
          <h2 className="display section-title" id="pl-title">
            Six forms, three depths.
          </h2>
          <div className="plate-cols">
            {[0, 1, 2].map(col => (
              <div className="plate-col" key={col} data-speed={[0.8, 1.2, 0.95][col]}>
                {PLATES.filter((_, i) => i % 3 === col).map(p => (
                  <figure className="plate" key={p.name}>
                    <Plate make={p.make} />
                    <figcaption>
                      <span className="display">{p.name}</span>
                      <span className="plate-eq">{p.eq}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section className="bands" id="bands" aria-label="Written as rules, drawn by numbers">
          <p className="band display" aria-hidden="true">
            written as rules · written as rules · written as rules ·
          </p>
          <p className="band display" aria-hidden="true">
            drawn by numbers · drawn by numbers · drawn by numbers ·
          </p>
        </section>

        {/* Playground */}
        <section className="playground wrap" id="playground" aria-labelledby="pg-title">
          <div className="panel">
            <div className="intro">
              <h2 className="display rule-title" id="pg-title">
                Your turn. Move a number.
              </h2>
              <p className="body">
                The bloom from step six, with its four numbers handed to you. The outline on each button is the slice
                you’ll get; every pixel is recalculated as you drag.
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

        {/* The same pixels, now following ideas */}
        <section className="story-head wrap" id="learn" aria-labelledby="learn-title">
          <h2 className="display section-title story-head-title" id="learn-title">
            A rule doesn’t have to be a shape.
          </h2>
          <p className="body">
            So far the pixels have followed equations. They can follow an idea just as well. Here are three I took apart
            while studying.
          </p>
        </section>

        <div id="lessons">
          {LESSONS.map(l => (
            <section className="step wrap" id={`learn-${l.id}`} key={l.id} aria-labelledby={`learn-${l.id}-t`}>
              <div className="panel">
                <h3 className="display rule-title" id={`learn-${l.id}-t`}>
                  {l.title}
                </h3>
                <p className="body">{l.body}</p>
                <p className="lesson-open">
                  <a className="button" href={`learn/${l.id}.html`}>
                    Open the explainer
                  </a>
                  <span>Interactive, in Chinese</span>
                </p>
              </div>
            </section>
          ))}
        </div>

        <section className="method wrap" id="method" aria-labelledby="method-title">
          <h2 className="display section-title" id="method-title">
            How it’s drawn.
          </h2>
          <ol className="steps">
            {METHOD.map(([t, text], i) => (
              <li key={t}>
                <span className="step-n display" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3 className="display">{t}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="contact wrap" id="contact" aria-labelledby="contact-title">
          <h2 className="display contact-title" id="contact-title">
            Made by Max Chen.
          </h2>
          <p className="body">
            I study software engineering at Universiti Malaya, and I like turning things I’m learning into something you
            can move. Write to <a href="mailto:manxichen4@gmail.com">manxichen4@gmail.com</a>, or see more on{' '}
            <a href="https://github.com/manxichen-boop">GitHub</a>.
          </p>
        </section>
      </main>

      <footer className="footer wrap">
        <p>Designed and built by Max Chen, with help from Claude. Every form is computed in your browser.</p>
        <a href="#top">Back to the top</a>
      </footer>
    </div>
  );
}

mount(Site);

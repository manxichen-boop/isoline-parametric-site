import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import { mount, useCloud, Nav } from './common.jsx';
import { sphere, torusKnot } from '../shapes.js';
import { GLYPHS, PLATES, CONTOURS, Plate } from './parts.jsx';
import './parallax.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

function Parallax() {
  const root = useRef(null);
  const lift = useRef(0);
  const { canvasRef, cloudRef, reduced } = useCloud(
    () => [sphere(), torusKnot()],
    cloud => cloud.setLayout((w, h, wide, base) => ({ ...base, y: base.y - lift.current * h * 0.35 }), true)
  );

  useGSAP(
    () => {
      const html = document.documentElement;
      // The cloud shows in the opening and the closing, and steps aside for the middle.
      ScrollTrigger.create({
        trigger: '#contours',
        start: 'top 70%',
        endTrigger: '#bands',
        end: 'bottom 30%',
        onToggle: self => html.classList.toggle('cloud-away', self.isActive)
      });
      ScrollTrigger.create({
        trigger: '#close',
        start: 'top 70%',
        onEnter: () => cloudRef.current?.setTarget(1),
        onLeaveBack: () => cloudRef.current?.setTarget(0)
      });

      if (reduced) return;

      // Every element with data-speed drifts against the scroll: < 1 lags behind, > 1 runs ahead.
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

      // The two bands of type slide sideways in opposite directions.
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

      // The cloud is its own depth plane: it rises slower than the page and turns as you scroll.
      ScrollTrigger.create({
        trigger: '#hero',
        start: 'top top',
        end: 'bottom top',
        onUpdate: self => {
          lift.current = self.progress;
          cloudRef.current?.updateLayout();
        },
        // Once the cloud has stepped aside, put it back in place for the closing.
        onLeave: () => {
          lift.current = 0;
          cloudRef.current?.updateLayout();
        }
      });
      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: self => cloudRef.current?.setYaw(self.progress * Math.PI * 2)
      });
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
    },
    { scope: root }
  );

  return (
    <div ref={root} className="page-parallax">
      <canvas ref={canvasRef} className="cloud" aria-hidden="true" />
      <Nav
        label="Parallax"
        links={[
          ['#contours', 'Contours'],
          ['#plates', 'Plates'],
          ['#close', 'End']
        ]}
      />

      <main id="top">
        <section className="px-hero" id="hero">
          <p className="px-ghost display" data-speed="0.45" aria-hidden="true">
            depth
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
          <div className="wrap px-hero-text">
            <h1 className="display px-title">Depth, by rule.</h1>
            <p className="lede">
              Nothing on this page is far away. Each layer just moves at its own speed, set by one number, and your eye
              reads the difference as distance.
            </p>
          </div>
        </section>

        <section className="contours" id="contours" aria-labelledby="ct-title">
          <div className="wrap contours-text" data-speed="1">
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

        <section className="bands" id="bands" aria-label="Written as rules">
          <p className="band display" aria-hidden="true">
            written as rules · written as rules · written as rules ·
          </p>
          <p className="band display" aria-hidden="true">
            drawn by numbers · drawn by numbers · drawn by numbers ·
          </p>
        </section>

        <section className="px-close wrap" id="close" aria-labelledby="close-title">
          <h2 className="display contact-title" id="close-title">
            Scroll is a camera.
          </h2>
          <p className="body">
            The form on the right turned a full circle while you read this page. You never touched it; the scroll did.
          </p>
          <a className="button" href="#top">
            Back to the top
          </a>
        </section>
      </main>
    </div>
  );
}

mount(Parallax);

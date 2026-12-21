import { useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import SplitText from '../components/SplitText/SplitText.jsx';
import { mount, useCloud, Nav } from './common.jsx';
import { point, circle, torus, mobius, torusKnot, superformula } from '../shapes.js';
import { STEPS } from './parts.jsx';
import './story.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

function Story() {
  const root = useRef(null);
  const [active, setActive] = useState(-1);
  const [readout, setReadout] = useState('');
  const { canvasRef, cloudRef, reduced } = useCloud(
    () => [point(), circle(), torus(), mobius(), torusKnot(), superformula({ m: 7, n1: 0.2, n2: 1.7, n3: 1.7 })],
    cloud => cloud.setLayout((w, h, wide, base) => (wide ? { ...base, y: h * 0.47, s: base.s * 0.92 } : base), true)
  );

  useGSAP(
    () => {
      const steps = gsap.utils.toArray('.step');
      steps.forEach((el, i) => {
        const from = Math.max(0, i - 1);
        ScrollTrigger.create({
          trigger: el,
          start: 'top 80%',
          end: 'top 25%',
          onUpdate: self => {
            cloudRef.current?.setTarget(from + (i - from) * self.progress);
            setReadout(STEPS[i].value(self.progress));
          },
          onLeave: () => {
            cloudRef.current?.setTarget(i);
            setReadout(STEPS[i].value(1));
          },
          onLeaveBack: () => {
            cloudRef.current?.setTarget(from);
            setReadout(i > 0 ? STEPS[i - 1].value(1) : STEPS[0].value(0));
          }
        });
        ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          toggleClass: 'is-active',
          onToggle: self => self.isActive && setActive(i)
        });
      });

      ScrollTrigger.create({
        trigger: '#end',
        start: 'top 60%',
        onToggle: self => document.documentElement.classList.toggle('is-quiet', self.isActive),
        end: 'bottom top'
      });

      ScrollTrigger.create({
        trigger: '.story',
        start: 'top 60%',
        end: 'bottom 40%',
        onToggle: self => !self.isActive && setActive(-1)
      });

      // The whole story turns the form half a revolution, so scrolling feels like walking around it.
      if (!reduced) {
        ScrollTrigger.create({
          trigger: '.story',
          start: 'top bottom',
          end: 'bottom top',
          onUpdate: self => cloudRef.current?.setYaw(self.progress * Math.PI)
        });
      }
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
    },
    { scope: root }
  );

  const step = STEPS[active];

  return (
    <div ref={root} className="page-story">
      <canvas ref={canvasRef} className="cloud" aria-hidden="true" />
      <Nav
        label="Scroll story"
        links={[
          ['#story', 'The six steps'],
          ['#end', 'The end']
        ]}
      />

      <nav className="rail" aria-label="Steps">
        <ol>
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} aria-current={i === active ? 'step' : undefined}>
                <span className="rail-n">{i + 1}</span>
                <span className="rail-t">{s.short}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <p className={`readout ${step ? '' : 'is-hidden'}`} aria-hidden="true">
        {step && (
          <>
            <span className="sym">{step.sym}</span> = {readout}
          </>
        )}
      </p>

      <main id="top">
        <section className="story-intro wrap">
          <SplitText
            tag="h1"
            text="From one point to a knot."
            className="display story-title"
            splitType="words"
            effect="blur"
            trigger="load"
            delay={90}
            textAlign="left"
          />
          <p className="lede">
            Six steps, one scroll. Each step keeps the last rule and adds one more, and the pixels on the right follow
            along.
          </p>
          <p className="cue">Scroll to begin</p>
        </section>

        <div className="story" id="story">
          {STEPS.map((s, i) => (
            <section className="step wrap" id={s.id} key={s.id} aria-labelledby={`${s.id}-t`}>
              <div className="panel">
                <h2 className="display rule-title" id={`${s.id}-t`}>
                  <span className="sr-only">
                    Step {i + 1} of {STEPS.length}:{' '}
                  </span>
                  {s.title}
                </h2>
                <p className="body">{s.body}</p>
                <p className="equation">{s.eq}</p>
              </div>
            </section>
          ))}
        </div>

        <section className="story-end wrap" id="end">
          <h2 className="display contact-title">Six rules, one shape.</h2>
          <p className="body">
            Nothing here was drawn. Each form is the previous one with a single rule added, computed again as you
            scrolled.
          </p>
          <a className="button" href="#top">
            Start again from the point
          </a>
        </section>
      </main>
    </div>
  );
}

mount(Story);

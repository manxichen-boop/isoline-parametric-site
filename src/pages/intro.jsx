import { useRef, useState } from 'react';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';

import { mount, useCloud } from './common.jsx';
import { noise, sphere, COUNT } from '../shapes.js';
import './intro.css';

gsap.registerPlugin(SplitText, useGSAP);

function Intro() {
  const root = useRef(null);
  const phase = useRef('intro');
  const tlRef = useRef(null);
  const [playing, setPlaying] = useState(true);
  const { canvasRef, cloudRef, reduced } = useCloud(
    () => [noise(), sphere()],
    cloud => {
      cloud.setLayout(
        (w, h, wide, base) => (phase.current === 'intro' ? { x: w / 2, y: h / 2, s: Math.min(w, h) * 0.3 } : base),
        true
      );
      cloud.setMorphNow(0);
    }
  );

  const toPhase = name => {
    phase.current = name;
    cloudRef.current?.updateLayout();
  };

  useGSAP(
    (_, contextSafe) => {
      const word = new SplitText('.intro-word', { type: 'chars', mask: 'chars' });
      const title = new SplitText('.hero-title', { type: 'words' });
      const counter = root.current.querySelector('.count-n');
      const morph = { m: 0 };
      const count = { v: 0 };

      const tl = gsap.timeline({
        defaults: { ease: 'power3.out' },
        onComplete: () => {
          toPhase('hero');
          cloudRef.current?.setMorphNow(1);
          setPlaying(false);
        }
      });

      // 1. Scattered pixels gather into a sphere while the counter runs to 100.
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

        // 2. The name rises out of its mask.
        .addLabel('name', 2.2)
        .from(word.chars, { yPercent: 115, duration: 0.9, stagger: 0.05 }, 'name')
        .to('.intro-meta', { autoAlpha: 0, duration: 0.4 }, 'name+=0.5')

        // 3. The name leaves, the sphere glides aside, and the page settles in.
        .addLabel('settle', 'name+=1.5')
        .to(word.chars, { yPercent: -115, duration: 0.6, stagger: 0.03, ease: 'power3.in' }, 'settle')
        .to('.skip', { autoAlpha: 0, duration: 0.3 }, 'settle')
        .call(() => toPhase('hero'), null, 'settle+=0.3')
        .from('.nav', { yPercent: -100, autoAlpha: 0, duration: 0.8 }, 'settle+=0.5')
        .from(
          title.words,
          { yPercent: 60, autoAlpha: 0, filter: 'blur(10px)', duration: 1.1, stagger: 0.09 },
          'settle+=0.6'
        )
        .from(['.intro-lede', '.intro-actions'], { y: 24, autoAlpha: 0, duration: 0.9, stagger: 0.12 }, 'settle+=1.1')
        .set('.intro-stage', { autoAlpha: 0 });

      tlRef.current = tl;
      if (reduced) tl.progress(1);

      tlRef.current.replay = contextSafe(() => {
        setPlaying(true);
        gsap.set(['.intro-stage', '.skip'], { autoAlpha: 1 });
        counter.textContent = '000';
        phase.current = 'intro';
        cloudRef.current?.setLayout(cloudRef.current.layoutFn, true);
        cloudRef.current?.setMorphNow(0);
        tl.restart();
      });
    },
    { scope: root }
  );

  const skip = () => tlRef.current?.progress(1);
  const replay = () => tlRef.current?.replay();

  return (
    <div ref={root} className="page-intro">
      <canvas ref={canvasRef} className="cloud" aria-hidden="true" />

      <div className="intro-stage" aria-hidden={!playing}>
        <p className="intro-word display" aria-label="Isoline">
          Isoline
        </p>
        <div className="intro-meta wrap">
          <span className="intro-line" />
          <p className="intro-count">
            <span className="count-n display">000</span>
            <span className="count-label">Placing {COUNT.toLocaleString('en')} pixels</span>
          </p>
        </div>
      </div>

      {playing && (
        <button type="button" className="skip" onClick={skip}>
          Skip the opening
        </button>
      )}

      <header className="nav wrap">
        <a href="#top" className="wordmark">
          Isoline
        </a>
        <nav aria-label="Sections">
          <a href="#top">Rules</a>
          <a href="#top">Playground</a>
          <a href="#top">Commission</a>
        </nav>
      </header>

      <main id="top" className="hero wrap">
        <div className="hero-text">
          <h1 className="display hero-title">Shapes, written as rules.</h1>
          <p className="lede intro-lede">
            Isoline is a design lab that never draws a form by hand. We write the rule, set the numbers, and let the
            surface fall out of them.
          </p>
          <div className="actions intro-actions">
            <button type="button" className="button" onClick={replay} disabled={playing}>
              Replay the opening
            </button>
            <span className="note">The opening takes about five seconds.</span>
          </div>
        </div>
      </main>
    </div>
  );
}

mount(Intro);

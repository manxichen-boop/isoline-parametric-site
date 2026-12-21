import { useLayoutEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource/noto-serif/greek-400.css';
import '@fontsource/noto-serif/greek-400-italic.css';
import '@fontsource-variable/geist/wght.css';
import '../styles.css';

import PixelCloud from '../PixelCloud.js';

export const mount = App => createRoot(document.getElementById('root')).render(<App />);

export const prefersReduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Creates the fixed pixel cloud once and hands back a ref to it.
export function useCloud(makeShapes, setup) {
  const canvasRef = useRef(null);
  const cloudRef = useRef(null);
  const reduced = useMemo(prefersReduced, []);
  // A layout effect, so the cloud exists before useGSAP (also a layout effect) runs below it.
  useLayoutEffect(() => {
    const cloud = new PixelCloud(canvasRef.current, makeShapes(), { reducedMotion: reduced });
    cloudRef.current = cloud;
    setup?.(cloud);
    return () => cloud.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);
  return { canvasRef, cloudRef, reduced };
}

export function Nav({ label, links }) {
  return (
    <header className="nav wrap">
      <a href="#top" className="wordmark">
        Isoline <span className="nav-label">{label}</span>
      </a>
      <nav aria-label="Sections">
        {links.map(([href, text]) => (
          <a key={href} href={href}>
            {text}
          </a>
        ))}
      </nav>
    </header>
  );
}

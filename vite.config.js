import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Each page builds into its own self-contained HTML file:
//   npm run build            -> dist/index.html          (the main site)
//   PAGE=story npm run build -> dist/story/story.html    (and parallax, intro)
const page = process.env.PAGE;

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  // public/learn/ holds the explainers; only the main site ships them.
  publicDir: page ? false : 'public',
  build: {
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    ...(page ? { outDir: `dist/${page}`, rollupOptions: { input: `${page}.html` } } : {})
  }
});

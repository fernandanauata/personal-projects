import { defineConfig } from 'vite';

const jsx = { runtime: 'automatic', importSource: 'preact' } as const;

export default defineConfig({
  base: '/stitch-counter/',
  oxc: { jsx },
  optimizeDeps: {
    rolldownOptions: { transform: { jsx } },
  },
});

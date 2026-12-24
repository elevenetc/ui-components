import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      // One entry per component, so consumers import only what they use
      entry: {
        index: 'src/index.ts',
        timeline: 'src/components/timeline/index.ts',
        graph: 'src/components/graph/index.ts',
        'timeline-compare': 'src/components/timeline-compare/index.ts',
      },
      formats: ['es'],
    },
  },
});

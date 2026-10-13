import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` inlines all JS + CSS into one self-contained
// dist/hive_queen.html, so the game can still be shared as a single file.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    rollupOptions: { input: 'hive_queen.html' },
  },
});

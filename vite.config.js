import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { roomWriter } from './tools/vite-room-writer.js';

// `npm run build` inlines all JS + CSS into one self-contained
// dist/hive_queen.html, so the game can still be shared as a single file.
// roomWriter only runs under `npm run dev`: it lets level_editor.html save
// rooms into src/world/rooms/.
export default defineConfig({
  plugins: [viteSingleFile(), roomWriter()],
  build: {
    rollupOptions: { input: 'hive_queen.html' },
  },
});

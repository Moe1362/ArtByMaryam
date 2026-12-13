import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

// `npm run build` → normal multi-file build for hosting.
// `npm run build:single` → one self-contained index.html (used for the preview).
export default defineConfig(({mode}) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  base: './',
  build: {target: 'es2020', chunkSizeWarningLimit: 900},
}));

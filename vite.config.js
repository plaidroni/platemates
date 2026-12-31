import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
export default defineConfig({
  base: './', // works at any GitHub Pages path
  plugins: [preact()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
});

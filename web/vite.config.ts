import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: '/equipe/',
  plugins: [react()],
  build: { outDir: '../public/equipe', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:4000' } },
});

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// L'app viene pubblicata sotto https://arcamis-register.pages.dev/imprese/
// e i file di build finiscono in ../public/imprese (cartella pubblicata da Cloudflare Pages).
export default defineConfig({
  base: '/imprese/',
  plugins: [vue()],
  build: {
    outDir: '../public/imprese',
    emptyOutDir: true,
  },
})

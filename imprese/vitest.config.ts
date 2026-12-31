import { defineConfig } from 'vitest/config'

// Test delle regole e della logica pura (girano in Node, senza Cloudflare).
export default defineConfig({
  test: {
    include: ['src/lib/__tests__/**/*.test.ts'],
  },
})

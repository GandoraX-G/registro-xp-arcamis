import { defineWorkersConfig, readD1Migrations } from '@cloudflare/vitest-pool-workers/config'

// Test delle API: girano in un Worker con un database D1 vero (Miniflare).
// Le migrazioni sono quelle del progetto Registro (utenti, sessioni, ...) più la 0017 con le tabelle Imprese.
export default defineWorkersConfig(async () => {
  const migrations = await readD1Migrations('../migrations')
  return {
    test: {
      include: ['src/server/__tests__/**/*.test.ts'],
      setupFiles: ['./src/server/__tests__/setup.ts'],
      poolOptions: {
        workers: {
          miniflare: {
            compatibilityDate: '2026-11-12',
            d1Databases: ['DB'],
            bindings: { TEST_MIGRATIONS: migrations },
          },
        },
      },
    },
  }
})

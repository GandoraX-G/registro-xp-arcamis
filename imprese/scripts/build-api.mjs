// Impacchetta il server delle Imprese in un'unica Pages Function JavaScript,
// così Cloudflare Pages la pubblica senza bisogno di compilare TypeScript.
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const qui = path.dirname(fileURLToPath(import.meta.url))
const radice = path.resolve(qui, '..')
const uscita = path.resolve(radice, '..', 'functions', 'api', 'licenze', '[[percorso]].js')

await build({
  entryPoints: [path.join(radice, 'src', 'server', 'entry.ts')],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: uscita,
  logLevel: 'warning',
})
console.log('Funzione API scritta in', path.relative(path.resolve(radice, '..'), uscita))

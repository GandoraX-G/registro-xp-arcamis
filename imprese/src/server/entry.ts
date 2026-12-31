// Punto d'ingresso della Cloudflare Pages Function /api/licenze/...
// Viene impacchettato in functions/api/licenze/[[percorso]].js con scripts/build-api.mjs.
import { gestisci } from './router'
import type { Env } from './db'

interface Contesto {
  request: Request
  env: unknown
}

export const onRequest = (contesto: Contesto): Promise<Response> => gestisci(contesto.request, contesto.env as Env)

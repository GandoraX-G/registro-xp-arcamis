import type { D1Database } from './db'
import { una } from './db'
import type { RuoloUtente, Utente } from '../lib/tipi'

// L'accesso è unico per tutto il sito: la sessione è quella aperta nel Registro
// (cookie __Host-arcamis_session, tabelle users e sessions condivise).
export const NOME_COOKIE = '__Host-arcamis_session'

function tokenDaCookie(request: Request): string {
  const header = request.headers.get('Cookie') ?? ''
  const trovato = header.match(/(?:^|;\s*)__Host-arcamis_session=([^;]+)/)
  return trovato?.[1] ?? ''
}

function base64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Nel Registro il token della sessione è salvato come hash SHA-256 in base64url. */
async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return base64Url(new Uint8Array(digest))
}

interface RigaSessione {
  id: string
  username: string
  role: string
}

export interface SessioneAttiva {
  utente: Utente
}

/** Restituisce l'utente della sessione aperta nel Registro, oppure null. */
export async function leggiSessione(db: D1Database, request: Request): Promise<SessioneAttiva | null> {
  const token = tokenDaCookie(request)
  if (!token) return null
  const riga = await una<RigaSessione>(
    db,
    `SELECT u.id, u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
    await hashToken(token),
    new Date().toISOString(),
  )
  if (!riga) return null
  // Gli amministratori del Registro sono i master delle Imprese; gli altri account sono giocatori.
  // Il ruolo «player» del Registro può usare solo Imprese & Licenze.
  const ruolo: RuoloUtente = riga.role === 'admin' ? 'master' : 'giocatore'
  return { utente: { id: riga.id, username: riga.username, ruolo, attivo: true, soloImprese: riga.role === 'player' } }
}

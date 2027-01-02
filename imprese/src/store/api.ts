import { reactive } from 'vue'
import type { Alleanza, Collegamento, Giocatore, Impresa, JointVenture, Partecipante, PartecipanteJV, Utente } from '../lib/tipi'
import type { RisultatoChiusura } from '../lib/chiusuraMese'
import { MESSAGGIO_CONFLITTO_IMPRESA } from '../lib/versione'

// L'app vive sotto /imprese/ e parla con la Pages Function /api/licenze/...
// La sessione è quella del Registro: il login e gli account si gestiscono da lì.
const BASE = '/api/licenze'

export class ApiErrore extends Error {
  constructor(
    public stato: number,
    messaggio: string,
  ) {
    super(messaggio)
  }
}

/** Vero quando un salvataggio è stato rifiutato perché i dati erano cambiati. */
export const conflittoImpresa = reactive({ attivo: false })

export function azzeraConflitto(): void {
  conflittoImpresa.attivo = false
}

let gestore401: (() => void) | null = null

/** La sessione imposta qui cosa fare quando il server risponde 401 (sessione scaduta). */
export function impostaGestore401(fn: () => void): void {
  gestore401 = fn
}

async function richiesta<T>(
  metodo: string,
  percorso: string,
  corpo?: unknown,
  opzioni: { esente401?: boolean } = {},
): Promise<T> {
  let risposta: Response
  try {
    risposta = await fetch(percorso, {
      method: metodo,
      credentials: 'same-origin',
      headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
  } catch {
    throw new ApiErrore(0, 'Server non raggiungibile: controlla la connessione')
  }
  let dati: unknown = null
  const testo = await risposta.text()
  try {
    dati = testo ? JSON.parse(testo) : null
  } catch {
    dati = null
  }
  if (!risposta.ok) {
    const messaggio = (dati as { errore?: string } | null)?.errore ?? `Richiesta non riuscita (${risposta.status})`
    if (risposta.status === 409 && messaggio === MESSAGGIO_CONFLITTO_IMPRESA) conflittoImpresa.attivo = true
    if (risposta.status === 401 && !opzioni.esente401) gestore401?.()
    throw new ApiErrore(risposta.status, messaggio)
  }
  return dati as T
}

export interface RispostaImpresa {
  impresa: Impresa
  noteMaster: string | null
  collegamenti?: Collegamento[]
}

export interface RispostaAzione {
  impresa: Impresa
  avvisi: string[]
  risultato?: RisultatoChiusura
}

export interface RispostaAlleanze {
  alleanze: Alleanza[]
  jointVenture: JointVenture[]
}

export interface Backup {
  versione: 1
  esportatoIl: string
  imprese: { impresa: Impresa; noteMaster: string; collegamenti: { username: string; socioId: string }[] }[]
  alleanze: Alleanza[]
  jointVenture: JointVenture[]
}

export const api = {
  // Sessione del Registro (sola lettura; l'accesso avviene dalla pagina principale)
  sessione: () => richiesta<{ utente: Utente | null }>('GET', `${BASE}/sessione`, undefined, { esente401: true }),
  logout: () => richiesta<{ ok: boolean }>('POST', '/api/logout', {}),

  // Imprese (giocatore e master)
  imprese: () => richiesta<{ imprese: Impresa[] }>('GET', `${BASE}/imprese`),
  impresa: (id: string) => richiesta<RispostaImpresa>('GET', `${BASE}/imprese/${encodeURIComponent(id)}`),
  azione: (id: string, tipo: string, dati: Record<string, unknown> = {}, versione: number) =>
    richiesta<RispostaAzione>('POST', `${BASE}/imprese/${encodeURIComponent(id)}/azioni`, { tipo, dati, versione }),
  creaImpresa: (input: {
    nome: string
    settore: string
    bonusCompetenza: number
    soci: { nome: string; mestiere: string; livelloMestiere: number; ruolo: string; patenti: string[] }[]
    indiceSocioCreatore: number
  }) => richiesta<{ impresa: Impresa; avvisi: string[] }>('POST', `${BASE}/imprese`, input),

  // Alleanze e Joint Venture
  alleanze: () => richiesta<RispostaAlleanze>('GET', `${BASE}/alleanze`),
  creaAlleanza: (input: { nome: string; partecipanti: Partecipante[]; meseInizio: number; durataMesi: number }) =>
    richiesta<{ alleanza: Alleanza }>('POST', `${BASE}/alleanze`, { tipo: 'commerciale', ...input }),
  creaJointVenture: (input: { nome: string; partecipanti: PartecipanteJV[]; amministratore: string; meseInizio: number }) =>
    richiesta<{ jointVenture: JointVenture }>('POST', `${BASE}/alleanze`, { tipo: 'joint-venture', ...input }),
  aggiornaAlleanza: (id: string, corpo: { attiva?: boolean; nome?: string; durataMesi?: number }) =>
    richiesta<{ alleanza: Alleanza }>('PATCH', `${BASE}/alleanze/${encodeURIComponent(id)}`, corpo),
  eliminaAlleanza: (id: string) => richiesta<{ ok: boolean }>('DELETE', `${BASE}/alleanze/${encodeURIComponent(id)}`),

  // Solo master
  giocatori: () => richiesta<{ giocatori: Giocatore[] }>('GET', `${BASE}/master/giocatori`),
  sanzione: (impresaId: string, gravita: string, descrizione: string, versione: number) =>
    richiesta<RispostaAzione>('POST', `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/sanzioni`, { gravita, descrizione, versione }),
  regolarizza: (impresaId: string, sanzioneId: string, versione: number) =>
    richiesta<RispostaAzione>(
      'POST',
      `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/sanzioni/${encodeURIComponent(sanzioneId)}/regolarizza`,
      { versione },
    ),
  sanzioneGrave: (impresaId: string, sanzioneId: string, versione: number) =>
    richiesta<RispostaAzione>(
      'POST',
      `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/sanzioni/${encodeURIComponent(sanzioneId)}/grave`,
      { versione },
    ),
  multa: (impresaId: string, sanzioneId: string, versione: number) =>
    richiesta<RispostaAzione>(
      'POST',
      `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/sanzioni/${encodeURIComponent(sanzioneId)}/multa`,
      { versione },
    ),
  impostazioni: (impresaId: string, corpo: { approvazioneCamera?: boolean; produzioneFerma?: boolean; noteMaster?: string }, versione: number) =>
    richiesta<RispostaAzione>('PATCH', `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/impostazioni`, { ...corpo, versione }),
  correzione: (impresaId: string, corpo: { campo: string; delta: number; motivo: string }, versione: number) =>
    richiesta<RispostaAzione>('POST', `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/correzioni`, { ...corpo, versione }),
  patenti: (impresaId: string, socioId: string, patenti: string[], versione: number) =>
    richiesta<RispostaAzione>('PUT', `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/patenti`, { socioId, patenti, versione }),
  annullaChiusura: (impresaId: string, motivo: string, versione: number) =>
    richiesta<RispostaAzione>('POST', `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/chiusure/annulla`, { motivo, versione }),
  collegamenti: (impresaId: string, collegamenti: { utenteId: string; socioId: string }[], versione: number) =>
    richiesta<{ impresa: Impresa; collegamenti: Collegamento[] }>('PUT', `${BASE}/master/imprese/${encodeURIComponent(impresaId)}/giocatori`, { collegamenti, versione }),
  eliminaImpresa: (impresaId: string) =>
    richiesta<{ ok: boolean }>('DELETE', `${BASE}/master/imprese/${encodeURIComponent(impresaId)}`),
  backup: () => richiesta<Backup>('GET', `${BASE}/master/backup`),
  importaBackup: (backup: unknown) =>
    richiesta<{ imprese: number; alleanze: number; jointVenture: number }>('POST', `${BASE}/master/backup`, backup),
}

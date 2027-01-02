import type { D1Database } from './db'
import { esegui, tutte, una } from './db'
import { HttpErrore } from './http'
import type { Impresa, Utente } from '../lib/tipi'
import { AZIONI_GIOCATORE, applicaAzione } from '../lib/azioni'
import type { RisultatoChiusura } from '../lib/chiusuraMese'
import { normalizzaOrti } from '../lib/util'
import { MESSAGGIO_CONFLITTO_IMPRESA, versioneImpresa } from '../lib/versione'

export interface RigaImpresa {
  id: string
  dati: string
  note_master: string
  creato_da: string | null
  aggiornata_il: string
}

export function parseImpresa(riga: RigaImpresa): Impresa {
  try {
    const impresa = JSON.parse(riga.dati) as Impresa
    // I dati salvati prima del conteggio degli orti usavano sì/no.
    impresa.orto = normalizzaOrti(impresa.orto)
    impresa.versione = versioneImpresa(impresa)
    return impresa
  } catch {
    throw new HttpErrore(500, "I dati dell'Impresa non sono leggibili")
  }
}

export async function caricaRigaImpresa(db: D1Database, id: string): Promise<RigaImpresa | null> {
  return una<RigaImpresa>(db, 'SELECT id, dati, note_master, creato_da, aggiornata_il FROM imprese WHERE id = ?', id)
}

/** Carica l'Impresa solo se il master o un utente collegato a un suo socio può vederla. */
export async function impresaAccessibile(db: D1Database, utente: Utente, impresaId: string): Promise<RigaImpresa> {
  const riga = await caricaRigaImpresa(db, impresaId)
  if (!riga) throw new HttpErrore(404, 'Impresa non trovata')
  if (utente.ruolo !== 'master') {
    const link = await una<{ socio_id: string }>(
      db,
      'SELECT socio_id FROM impresa_giocatori WHERE impresa_id = ? AND utente_id = ?',
      impresaId,
      utente.id,
    )
    if (!link) throw new HttpErrore(403, 'Non puoi accedere a questa Impresa: non sei collegato a nessun suo socio')
  }
  return riga
}

export function leggiVersione(valore: unknown): number {
  const n = typeof valore === 'number' ? valore : Number(valore)
  if (!Number.isInteger(n) || n < 1) {
    throw new HttpErrore(400, "Versione dell'Impresa mancante: ricarica la pagina prima di salvare.")
  }
  return n
}

/** Salva l'Impresa solo se nessuno l'ha modificata dopo la versione indicata. */
export async function salvaImpresa(
  db: D1Database,
  id: string,
  impresa: Impresa,
  versioneAttesa: number,
  noteMaster?: string,
  datiPrima?: string,
): Promise<void> {
  if (versioneImpresa(impresa) !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA)
  impresa.versione = versioneAttesa + 1
  const ora = new Date().toISOString()
  if (datiPrima === undefined) {
    if (noteMaster === undefined) {
      await esegui(db, 'UPDATE imprese SET dati = ?, aggiornata_il = ? WHERE id = ?', JSON.stringify(impresa), ora, id)
    } else {
      await esegui(db, 'UPDATE imprese SET dati = ?, note_master = ?, aggiornata_il = ? WHERE id = ?', JSON.stringify(impresa), noteMaster, ora, id)
    }
    return
  }
  // Controllo atomico: se i dati nel database sono cambiati nel frattempo, non si sovrascrive nulla.
  const risultato =
    noteMaster === undefined
      ? await db
          .prepare('UPDATE imprese SET dati = ?, aggiornata_il = ? WHERE id = ? AND dati = ?')
          .bind(JSON.stringify(impresa), ora, id, datiPrima)
          .run()
      : await db
          .prepare('UPDATE imprese SET dati = ?, note_master = ?, aggiornata_il = ? WHERE id = ? AND dati = ?')
          .bind(JSON.stringify(impresa), noteMaster, ora, id, datiPrima)
          .run()
  const cambiate = Number((risultato as { meta?: { changes?: number } } | null)?.meta?.changes ?? 0)
  if (cambiate !== 1) {
    impresa.versione = versioneAttesa
    throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA)
  }
}

export async function impreseVisibili(db: D1Database, utente: Utente): Promise<Impresa[]> {
  const righe =
    utente.ruolo === 'master'
      ? await tutte<RigaImpresa>(db, 'SELECT id, dati, note_master, creato_da, aggiornata_il FROM imprese ORDER BY rowid')
      : await tutte<RigaImpresa>(
          db,
          `SELECT i.id, i.dati, i.note_master, i.creato_da, i.aggiornata_il
           FROM imprese i JOIN impresa_giocatori g ON g.impresa_id = i.id
           WHERE g.utente_id = ? ORDER BY i.rowid`,
          utente.id,
        )
  return righe.map(parseImpresa)
}

export async function registraAzione(
  db: D1Database,
  voce: { impresaId: string | null; utente: Utente | null; mese: number | null; azione: string; dettagli?: unknown },
): Promise<void> {
  await esegui(
    db,
    'INSERT INTO storico_azioni (impresa_id, utente_id, username, mese, azione, dettagli, creato_il) VALUES (?, ?, ?, ?, ?, ?, ?)',
    voce.impresaId,
    voce.utente?.id ?? null,
    voce.utente?.username ?? null,
    voce.mese,
    voce.azione,
    voce.dettagli === undefined ? null : JSON.stringify(voce.dettagli).slice(0, 4000),
    new Date().toISOString(),
  )
}

const AZIONI_GIOCATORE_AMMESSE = new Set<string>(AZIONI_GIOCATORE)

export interface RispostaAzione {
  impresa: Impresa
  avvisi: string[]
  risultato?: RisultatoChiusura
}

/** Esegue un'azione di gioco di un giocatore (o del master) su un'Impresa a cui ha accesso. */
export async function eseguiAzioneImpresa(
  db: D1Database,
  utente: Utente,
  impresaId: string,
  tipo: unknown,
  dati: unknown,
  versione: unknown,
): Promise<RispostaAzione> {
  if (typeof tipo !== 'string' || !AZIONI_GIOCATORE_AMMESSE.has(tipo)) throw new HttpErrore(400, `Azione sconosciuta: ${String(tipo)}`)
  const versioneAttesa = leggiVersione(versione)
  const riga = await impresaAccessibile(db, utente, impresaId)
  const impresa = parseImpresa(riga)
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA)
  const statoPrima = riga.dati
  const esito = applicaAzione(impresa, tipo, (dati ?? {}) as Record<string, unknown>)
  await salvaImpresa(db, impresaId, esito.impresa, versioneAttesa, undefined, riga.dati)

  if (tipo === 'chiudiMese' && esito.risultato) {
    await esegui(
      db,
      `INSERT INTO chiusure (impresa_id, mese, dati, stato_prima, eseguita_da, eseguita_il) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(impresa_id, mese) DO UPDATE SET dati = excluded.dati, stato_prima = excluded.stato_prima, eseguita_da = excluded.eseguita_da, eseguita_il = excluded.eseguita_il`,
      impresaId,
      esito.risultato.mese,
      JSON.stringify(esito.risultato),
      statoPrima,
      utente.username,
      new Date().toISOString(),
    )
  }

  await registraAzione(db, {
    impresaId,
    utente,
    mese: impresa.meseCorrente,
    azione: tipo,
    dettagli: { avvisi: esito.avvisi },
  })

  return { impresa: esito.impresa, avvisi: esito.avvisi, risultato: esito.risultato }
}

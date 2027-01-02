import type { D1Database, Env } from './db'
import { esegui, una } from './db'
import { HttpErrore, messaggioErrore, rispostaJson } from './http'
import { leggiSessione } from './auth'
import { eseguiAzioneImpresa, impresaAccessibile, impreseVisibili, parseImpresa, registraAzione } from './imprese'
import {
  elencoGiocatori,
  esportaBackup,
  importaBackup,
  impostaCollegamenti,
  leggiCollegamenti,
  masterAnnullaChiusura,
  masterCorrezione,
  masterEliminaImpresa,
  masterImpostazioni,
  masterMulta,
  masterPatenti,
  masterRegolarizza,
  masterSanzione,
  masterSanzioneGrave,
} from './master'
import { creaAlleanza, creaJointVenture, erroriAlleanza } from '../lib/alleanze'
import { creaImpresa, type SocioFondazione } from '../lib/fondazione'
import type { Alleanza, Impresa, JointVenture, Partecipante, PartecipanteJV, Ruolo, Sigla, Utente } from '../lib/tipi'

async function leggiCorpo(request: Request): Promise<Record<string, unknown>> {
  let dati: unknown
  try {
    dati = await request.json()
  } catch {
    throw new HttpErrore(400, 'Corpo della richiesta non valido')
  }
  if (!dati || typeof dati !== 'object' || Array.isArray(dati)) throw new HttpErrore(400, 'Corpo della richiesta non valido')
  return dati as Record<string, unknown>
}

/** Punto d'ingresso di tutte le API: /api/... */
export async function gestisci(request: Request, env: Env): Promise<Response> {
  const db = env.DB
  const url = new URL(request.url)
  const parti = url.pathname.split('/').filter(Boolean)
  if (parti[0] !== 'api' || parti[1] !== 'licenze') return rispostaJson({ errore: 'Indirizzo non trovato' }, 404)
  const p = parti.slice(2).map((x) => {
    try {
      return decodeURIComponent(x)
    } catch {
      return x
    }
  })
  const metodo = request.method.toUpperCase()

  try {
    if (p[0] === 'sessione' && p.length === 1 && metodo === 'GET') return await sessioneCorrente(request, db)

    // Da qui in poi serve la sessione aperta nel Registro.
    const sessione = await leggiSessione(db, request)
    if (!sessione) return rispostaJson({ errore: 'Sessione mancante o scaduta: accedi dal Registro' }, 401)

    return await instrada(request, db, sessione.utente, p, metodo)
  } catch (e) {
    if (e instanceof HttpErrore) return rispostaJson({ errore: e.message }, e.stato)
    // Errori delle regole di gioco (dati non validi, requisiti mancanti, ...): 400 con il messaggio.
    return rispostaJson({ errore: messaggioErrore(e) }, 400)
  }
}

async function instrada(request: Request, db: D1Database, utente: Utente, p: string[], metodo: string): Promise<Response> {
  if (p[0] === 'master') {
    if (utente.ruolo !== 'master') throw new HttpErrore(403, 'Solo il master può usare questa funzione')
    return await instradaMaster(request, db, utente, p.slice(1), metodo)
  }
  if (p[0] === 'imprese') return await instradaImprese(request, db, utente, p, metodo)
  if (p[0] === 'alleanze') return await instradaAlleanze(request, db, utente, p, metodo)
  throw new HttpErrore(404, 'Indirizzo non trovato')
}

async function instradaMaster(request: Request, db: D1Database, utente: Utente, p: string[], metodo: string): Promise<Response> {
  if (p[0] === 'giocatori' && p.length === 1 && metodo === 'GET') {
    return rispostaJson({ giocatori: await elencoGiocatori(db) })
  }
  if (p[0] === 'backup') {
    if (p.length === 1 && metodo === 'GET') return rispostaJson(await esportaBackup(db))
    if (p.length === 1 && metodo === 'POST') return rispostaJson(await importaBackup(db, utente, await leggiCorpo(request)))
  }
  if (p[0] === 'imprese' && p.length >= 2) {
    const id = p[1]
    if (p.length === 2 && metodo === 'DELETE') {
      await masterEliminaImpresa(db, utente, id)
      return rispostaJson({ ok: true })
    }
    if (p.length === 3 && p[2] === 'giocatori' && metodo === 'PUT') {
      const corpo = await leggiCorpo(request)
      return rispostaJson({ collegamenti: await impostaCollegamenti(db, id, corpo) })
    }
    if (p.length === 3 && p[2] === 'sanzioni' && metodo === 'POST') {
      return rispostaJson(await masterSanzione(db, utente, id, await leggiCorpo(request)))
    }
    if (p.length === 5 && p[2] === 'sanzioni' && p[4] === 'regolarizza' && metodo === 'POST') {
      const corpo = await leggiCorpo(request)
      return rispostaJson(await masterRegolarizza(db, utente, id, p[3], corpo.versione))
    }
    if (p.length === 5 && p[2] === 'sanzioni' && p[4] === 'grave' && metodo === 'POST') {
      const corpo = await leggiCorpo(request)
      return rispostaJson(await masterSanzioneGrave(db, utente, id, p[3], corpo.versione))
    }
    if (p.length === 5 && p[2] === 'sanzioni' && p[4] === 'multa' && metodo === 'POST') {
      const corpo = await leggiCorpo(request)
      return rispostaJson(await masterMulta(db, utente, id, p[3], corpo.versione))
    }
    if (p.length === 3 && p[2] === 'impostazioni' && metodo === 'PATCH') {
      return rispostaJson(await masterImpostazioni(db, utente, id, await leggiCorpo(request)))
    }
    if (p.length === 3 && p[2] === 'patenti' && metodo === 'PUT') {
      return rispostaJson(await masterPatenti(db, utente, id, await leggiCorpo(request)))
    }
    if (p.length === 3 && p[2] === 'correzioni' && metodo === 'POST') {
      return rispostaJson(await masterCorrezione(db, utente, id, await leggiCorpo(request)))
    }
    if (p.length === 4 && p[2] === 'chiusure' && p[3] === 'annulla' && metodo === 'POST') {
      return rispostaJson(await masterAnnullaChiusura(db, utente, id, await leggiCorpo(request)))
    }
  }
  throw new HttpErrore(404, 'Indirizzo non trovato')
}

async function instradaImprese(request: Request, db: D1Database, utente: Utente, p: string[], metodo: string): Promise<Response> {
  if (p.length === 1 && metodo === 'GET') return rispostaJson({ imprese: await impreseVisibili(db, utente) })
  if (p.length === 1 && metodo === 'POST') return await creaImpresaApi(request, db, utente)
  const id = p[1]
  if (p.length === 2 && metodo === 'GET') {
    const riga = await impresaAccessibile(db, utente, id)
    if (utente.ruolo === 'master') {
      return rispostaJson({ impresa: parseImpresa(riga), noteMaster: riga.note_master, collegamenti: await leggiCollegamenti(db, id) })
    }
    return rispostaJson({ impresa: parseImpresa(riga), noteMaster: null })
  }
  if (p.length === 3 && p[2] === 'azioni' && metodo === 'POST') {
    const corpo = await leggiCorpo(request)
    return rispostaJson(await eseguiAzioneImpresa(db, utente, id, corpo.tipo, corpo.dati, corpo.versione))
  }
  throw new HttpErrore(404, 'Indirizzo non trovato')
}

function leggiRuolo(valore: unknown): Ruolo {
  return valore === 'responsabile' || valore === 'contabile' ? valore : 'socio'
}

async function creaImpresaApi(request: Request, db: D1Database, utente: Utente): Promise<Response> {
  const c = await leggiCorpo(request)
  const grezzi = Array.isArray(c.soci) ? c.soci : []
  const soci: SocioFondazione[] = grezzi.map((g) => {
    const v = (g ?? {}) as Record<string, unknown>
    return {
      nome: typeof v.nome === 'string' ? v.nome : '',
      mestiere: typeof v.mestiere === 'string' ? v.mestiere : '',
      livelloMestiere: Number(v.livelloMestiere) || 1,
      ruolo: leggiRuolo(v.ruolo),
      patenti: Array.isArray(v.patenti) ? v.patenti.filter((x): x is Sigla => typeof x === 'string') : [],
    }
  })
  const impresa = creaImpresa({
    nome: typeof c.nome === 'string' ? c.nome : '',
    settore: typeof c.settore === 'string' ? c.settore : '',
    bonusCompetenza: Number(c.bonusCompetenza) || 0,
    soci,
  })
  const avvisi: string[] = []
  let socioCreatore = null as Impresa['soci'][number] | null
  if (utente.ruolo === 'giocatore') {
    const indice = Math.trunc(Number(c.indiceSocioCreatore ?? 0)) || 0
    socioCreatore = impresa.soci[indice] ?? null
    if (!socioCreatore) throw new HttpErrore(400, 'Socio del fondatore non valido')
  }
  await esegui(
    db,
    'INSERT INTO imprese (id, dati, note_master, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)',
    impresa.id,
    JSON.stringify(impresa),
    '',
    utente.id,
    new Date().toISOString(),
  )
  if (socioCreatore) {
    await esegui(db, 'INSERT INTO impresa_giocatori (impresa_id, utente_id, socio_id) VALUES (?, ?, ?)', impresa.id, utente.id, socioCreatore.id)
    avvisi.push(`Sei collegato al socio ${socioCreatore.nome}: d'ora in poi vedi questa Impresa. Il master collega gli altri giocatori ai loro soci`)
  }
  await registraAzione(db, { impresaId: impresa.id, utente, mese: 1, azione: 'fondazione', dettagli: { nome: impresa.nome } })
  return rispostaJson({ impresa, avvisi }, 201)
}

function leggiPartecipanti(valore: unknown): Partecipante[] {
  if (!Array.isArray(valore)) return []
  return valore.map((x) => {
    const v = (x ?? {}) as Record<string, unknown>
    return { impresaId: typeof v.impresaId === 'string' && v.impresaId ? v.impresaId : null, nome: typeof v.nome === 'string' ? v.nome : '' }
  })
}

function leggiPartecipantiJv(valore: unknown): PartecipanteJV[] {
  if (!Array.isArray(valore)) return []
  return valore.map((x) => {
    const v = (x ?? {}) as Record<string, unknown>
    return {
      impresaId: typeof v.impresaId === 'string' && v.impresaId ? v.impresaId : null,
      nome: typeof v.nome === 'string' ? v.nome : '',
      versamento: Number(v.versamento) || 0,
    }
  })
}

async function instradaAlleanze(request: Request, db: D1Database, utente: Utente, p: string[], metodo: string): Promise<Response> {
  if (p.length === 1 && metodo === 'GET') {
    const tutteLeAlleanze = await db.prepare('SELECT id, tipo, dati, creato_da FROM alleanze ORDER BY rowid').all<{ id: string; tipo: string; dati: string; creato_da: string | null }>()
    const alleanze: Alleanza[] = []
    const jointVenture: JointVenture[] = []
    for (const r of tutteLeAlleanze.results) {
      if (r.tipo === 'commerciale') alleanze.push(JSON.parse(r.dati) as Alleanza)
      else jointVenture.push(JSON.parse(r.dati) as JointVenture)
    }
    return rispostaJson({ alleanze, jointVenture })
  }
  if (p.length === 1 && metodo === 'POST') {
    const c = await leggiCorpo(request)
    const ora = new Date().toISOString()
    if (c.tipo === 'commerciale') {
      const a = creaAlleanza(typeof c.nome === 'string' ? c.nome : '', leggiPartecipanti(c.partecipanti), Number(c.meseInizio) || 1, Number(c.durataMesi) || 0)
      await esegui(db, 'INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)', a.id, 'commerciale', JSON.stringify(a), utente.id, ora)
      await registraAzione(db, { impresaId: null, utente, mese: null, azione: 'alleanza:crea', dettagli: { id: a.id, nome: a.nome } })
      return rispostaJson({ alleanza: a }, 201)
    }
    if (c.tipo === 'joint-venture') {
      const jv = creaJointVenture(
        typeof c.nome === 'string' ? c.nome : '',
        leggiPartecipantiJv(c.partecipanti),
        typeof c.amministratore === 'string' ? c.amministratore : '',
        Number(c.meseInizio) || 1,
      )
      await esegui(db, 'INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)', jv.id, 'joint-venture', JSON.stringify(jv), utente.id, ora)
      await registraAzione(db, { impresaId: null, utente, mese: null, azione: 'jointVenture:crea', dettagli: { id: jv.id, nome: jv.nome } })
      return rispostaJson({ jointVenture: jv }, 201)
    }
    throw new HttpErrore(400, "Tipo di alleanza non valido: commerciale o joint-venture")
  }
  if (p.length === 2 && (metodo === 'PATCH' || metodo === 'DELETE')) {
    const riga = await una<{ id: string; tipo: string; dati: string; creato_da: string | null }>(
      db,
      'SELECT id, tipo, dati, creato_da FROM alleanze WHERE id = ?',
      p[1],
    )
    if (!riga) throw new HttpErrore(404, 'Alleanza non trovata')
    if (utente.ruolo !== 'master' && riga.creato_da !== utente.id) {
      throw new HttpErrore(403, 'Puoi modificare o eliminare solo le alleanze che hai creato')
    }
    if (metodo === 'DELETE') {
      await esegui(db, 'DELETE FROM alleanze WHERE id = ?', riga.id)
      await registraAzione(db, { impresaId: null, utente, mese: null, azione: 'alleanza:elimina', dettagli: { id: riga.id, tipo: riga.tipo } })
      return rispostaJson({ ok: true })
    }
    const c = await leggiCorpo(request)
    if (riga.tipo === 'commerciale') {
      const dati = JSON.parse(riga.dati) as Alleanza
      if (typeof c.nome === 'string' && c.nome.trim()) dati.nome = c.nome.trim()
      if (typeof c.attiva === 'boolean') dati.attiva = c.attiva
      if (c.durataMesi !== undefined) {
        const durata = Number(c.durataMesi)
        const errori = erroriAlleanza(dati.partecipanti.length, durata)
        if (errori.length) throw new Error(errori.join('; '))
        dati.durataMesi = Math.trunc(durata)
      }
      await esegui(db, 'UPDATE alleanze SET dati = ?, aggiornata_il = ? WHERE id = ?', JSON.stringify(dati), new Date().toISOString(), riga.id)
      return rispostaJson({ alleanza: dati })
    }
    const dati = JSON.parse(riga.dati) as JointVenture
    if (typeof c.nome === 'string' && c.nome.trim()) dati.nome = c.nome.trim()
    if (typeof c.amministratore === 'string' && c.amministratore.trim()) dati.amministratore = c.amministratore.trim()
    await esegui(db, 'UPDATE alleanze SET dati = ?, aggiornata_il = ? WHERE id = ?', JSON.stringify(dati), new Date().toISOString(), riga.id)
    return rispostaJson({ jointVenture: dati })
  }
  throw new HttpErrore(404, 'Indirizzo non trovato')
}

// --- Sessione ---

async function sessioneCorrente(request: Request, db: D1Database): Promise<Response> {
  const sessione = await leggiSessione(db, request)
  return rispostaJson({ utente: sessione?.utente ?? null })
}

import { env } from 'cloudflare:test'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../router'
import { esegui, una } from '../db'
import type { D1Database, Env } from '../db'
import type { Impresa } from '../../lib/tipi'

// Le API delle Imprese usano gli stessi account e sessioni del Registro:
// qui creiamo utenti e sessioni con lo schema delle migrazioni del Registro (più la 0017).
const db = () => env.DB as unknown as D1Database

const PREFISSO = '/api/licenze'

interface Risposta {
  stato: number
  // I test leggono campi diversi dal JSON: any è comodo qui.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dati: any
}

async function versioneImpresaDaDb(percorso: string): Promise<number | undefined> {
  const match = percorso.match(/^\/(?:master\/)?imprese\/([^/]+)/)
  if (!match) return undefined
  const riga = await una<{ dati: string }>(db(), 'SELECT dati FROM imprese WHERE id = ?', decodeURIComponent(match[1]))
  if (!riga) return undefined
  try {
    const versione = Math.trunc(Number((JSON.parse(riga.dati) as { versione?: unknown }).versione))
    return Number.isFinite(versione) && versione >= 1 ? versione : 1
  } catch {
    return 1
  }
}

async function chiama(
  metodo: string,
  percorso: string,
  opzioni: { corpo?: unknown; cookie?: string } = {},
): Promise<Risposta> {
  let corpo = opzioni.corpo
  // In tutti i test delle Imprese la versione parte da quella attuale, come farebbe il browser.
  // I test sul conflitto passano una versione esplicita e non vengono toccati.
  if (metodo !== 'GET' && metodo !== 'DELETE' && !percorso.startsWith('/alleanze')) {
    const versione = await versioneImpresaDaDb(percorso)
    if (versione !== undefined) {
      const oggetto =
        corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? { ...(corpo as Record<string, unknown>) } : {}
      if (oggetto.versione === undefined) oggetto.versione = versione
      corpo = oggetto
    }
  }
  const headers = new Headers()
  if (corpo !== undefined) headers.set('Content-Type', 'application/json')
  if (opzioni.cookie) headers.set('Cookie', opzioni.cookie)
  const request = new Request('https://arcamis-register.pages.dev' + PREFISSO + percorso, {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const envApi: Env = { DB: db() }
  const risposta = await gestisci(request, envApi)
  const testo = await risposta.text()
  let dati: unknown = null
  try {
    dati = testo ? JSON.parse(testo) : null
  } catch {
    dati = testo
  }
  return { stato: risposta.status, dati }
}

function base64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Crea un utente del Registro (ruolo admin/editor/viewer) e restituisce il suo id. */
async function creaUtente(username: string, role: 'admin' | 'editor' | 'viewer' | 'player', active = 1): Promise<string> {
  const id = 'us_' + username
  await esegui(
    db(),
    'INSERT INTO users (id, username, password_hash, password_salt, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id,
    username,
    'hash-di-prova',
    'sale-di-prova',
    role,
    active,
    new Date().toISOString(),
  )
  return id
}

/** Apre una sessione per l'utente, come farebbe il login del Registro, e restituisce il cookie. */
async function apriSessione(utenteId: string): Promise<string> {
  const token = base64Url(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const scadenza = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
  await esegui(db(), 'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', base64Url(new Uint8Array(digest)), utenteId, scadenza)
  return `__Host-arcamis_session=${token}`
}

function sociFondazione() {
  return [
    { nome: 'Anna', mestiere: 'Oste', livelloMestiere: 1, ruolo: 'responsabile', patenti: ['P.M.C.'] },
    { nome: 'Bruno', mestiere: 'Sarto', livelloMestiere: 1, ruolo: 'contabile', patenti: [] },
  ]
}

async function fonda(cookie: string, nome = 'La Bottega del Corvo'): Promise<Impresa> {
  const r = await chiama('POST', '/imprese', {
    cookie,
    corpo: { nome, settore: 'Osteria', bonusCompetenza: 1, soci: sociFondazione(), indiceSocioCreatore: 0 },
  })
  expect(r.stato, JSON.stringify(r.dati)).toBe(201)
  return r.dati.impresa as Impresa
}

let cookieAdmin = ''
let cookieEditor = ''
let cookieViewer1 = ''
let cookieViewer2 = ''
let cookieSpento = ''
let cookiePlayer = ''
let idEditor = ''
let idViewer1 = ''
let idViewer2 = ''

beforeAll(async () => {
  const idAdmin = await creaUtente('Admin', 'admin')
  idEditor = await creaUtente('giocatore1', 'editor')
  idViewer1 = await creaUtente('giocatore2', 'viewer')
  idViewer2 = await creaUtente('giocatore3', 'viewer')
  const idSpento = await creaUtente('spento', 'viewer', 0)
  const idPlayer = await creaUtente('player1', 'player')
  cookiePlayer = await apriSessione(idPlayer)
  cookieAdmin = await apriSessione(idAdmin)
  cookieEditor = await apriSessione(idEditor)
  cookieViewer1 = await apriSessione(idViewer1)
  cookieViewer2 = await apriSessione(idViewer2)
  cookieSpento = await apriSessione(idSpento)
})

beforeEach(async () => {
  for (const tabella of ['impresa_giocatori', 'chiusure', 'imprese', 'alleanze', 'storico_azioni']) {
    await esegui(db(), `DELETE FROM ${tabella}`)
  }
})

describe('Accesso unificato con il Registro', () => {
  it('senza sessione le API rispondono 401; la sessione è vuota', async () => {
    const r = await chiama('GET', '/imprese')
    expect(r.stato).toBe(401)
    const s = await chiama('GET', '/sessione')
    expect(s.stato).toBe(200)
    expect(s.dati.utente).toBeNull()
    const falsa = await chiama('GET', '/imprese', { cookie: '__Host-arcamis_session=invalido' })
    expect(falsa.stato).toBe(401)
  })

  it('la sessione del Registro vale anche qui: admin è master, editor e viewer sono giocatori', async () => {
    const admin = await chiama('GET', '/sessione', { cookie: cookieAdmin })
    expect(admin.dati.utente).toMatchObject({ id: 'us_Admin', username: 'Admin', ruolo: 'master', attivo: true })
    const editor = await chiama('GET', '/sessione', { cookie: cookieEditor })
    expect(editor.dati.utente).toMatchObject({ username: 'giocatore1', ruolo: 'giocatore' })
    const viewer = await chiama('GET', '/sessione', { cookie: cookieViewer1 })
    expect(viewer.dati.utente).toMatchObject({ username: 'giocatore2', ruolo: 'giocatore' })
  })

  it("il ruolo player del Registro è un giocatore con solo Imprese: soloImprese è vero", async () => {
    const player = await chiama('GET', '/sessione', { cookie: cookiePlayer })
    expect(player.dati.utente).toMatchObject({ username: 'player1', ruolo: 'giocatore', soloImprese: true })
    const editor = await chiama('GET', '/sessione', { cookie: cookieEditor })
    expect(editor.dati.utente.soloImprese).toBe(false)
    // Anche il player vede solo le Imprese a cui è collegato.
    const impresa = await fonda(cookieEditor)
    const elenco = await chiama('GET', '/imprese', { cookie: cookiePlayer })
    expect(elenco.stato).toBe(200)
    expect(elenco.dati.imprese).toHaveLength(0)
    const vietato = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookiePlayer })
    expect(vietato.stato).toBe(403)
  })

  it('una sessione di un utente disattivato nel Registro non vale', async () => {
    const s = await chiama('GET', '/sessione', { cookie: cookieSpento })
    expect(s.dati.utente).toBeNull()
    const r = await chiama('GET', '/imprese', { cookie: cookieSpento })
    expect(r.stato).toBe(401)
  })

  it("un percorso fuori da /api/licenze non è gestito da questa Function", async () => {
    const envApi: Env = { DB: db() }
    const risposta = await gestisci(new Request('https://arcamis-register.pages.dev/api/players'), envApi)
    expect(risposta.status).toBe(404)
  })
})

describe('Accesso alle Imprese', () => {
  it('chi fonda diventa collegato al socio scelto e vede solo le sue Imprese', async () => {
    const impresa = await fonda(cookieEditor)
    expect(impresa.soci).toHaveLength(2)
    const elenco1 = await chiama('GET', '/imprese', { cookie: cookieEditor })
    expect(elenco1.stato).toBe(200)
    expect(elenco1.dati.imprese).toHaveLength(1)
    const elenco2 = await chiama('GET', '/imprese', { cookie: cookieViewer1 })
    expect(elenco2.dati.imprese).toHaveLength(0)
    const link = await una<{ socio_id: string }>(
      db(),
      'SELECT socio_id FROM impresa_giocatori WHERE impresa_id = ? AND utente_id = ?',
      impresa.id,
      idEditor,
    )
    expect(link?.socio_id).toBe(impresa.soci[0].id)
  })

  it("un giocatore non collegato all'Impresa riceve 403 su lettura e azioni", async () => {
    const impresa = await fonda(cookieEditor)
    const lettura = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieViewer1 })
    expect(lettura.stato).toBe(403)
    const azione = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieViewer1,
      corpo: { tipo: 'rilasciaPatente', dati: { socioId: impresa.soci[0].id, sigla: 'P.M.T.' } },
    })
    expect(azione.stato).toBe(403)
    // La cassa non è cambiata.
    const dopo = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieEditor })
    expect(dopo.dati.impresa.cassa).toBe(impresa.cassa)
  })

  it('un giocatore (anche editor del Registro) non può usare nessuna API del master (403)', async () => {
    const impresa = await fonda(cookieEditor)
    const chiamate: [string, string, unknown?][] = [
      ['GET', '/master/giocatori'],
      ['PUT', `/master/imprese/${impresa.id}/giocatori`, { collegamenti: [] }],
      ['POST', `/master/imprese/${impresa.id}/sanzioni`, { gravita: 'lieve', descrizione: 'prova' }],
      ['POST', `/master/imprese/${impresa.id}/sanzioni/x/regolarizza`],
      ['POST', `/master/imprese/${impresa.id}/sanzioni/x/grave`],
      ['POST', `/master/imprese/${impresa.id}/sanzioni/x/multa`],
      ['PATCH', `/master/imprese/${impresa.id}/impostazioni`, { approvazioneCamera: true, noteMaster: 'x' }],
      ['POST', `/master/imprese/${impresa.id}/correzioni`, { campo: 'cassa', delta: 1000, motivo: 'x' }],
      ['PUT', `/master/imprese/${impresa.id}/patenti`, { socioId: impresa.soci[0].id, patenti: ['P.M.T.'] }],
      ['POST', `/master/imprese/${impresa.id}/chiusure/annulla`, { motivo: 'x' }],
      ['DELETE', `/master/imprese/${impresa.id}`],
      ['GET', '/master/backup'],
      ['POST', '/master/backup', { imprese: [] }],
    ]
    for (const cookie of [cookieEditor, cookieViewer1]) {
      for (const [metodo, percorso, corpo] of chiamate) {
        const r = await chiama(metodo, percorso, { cookie, corpo })
        expect(r.stato, `${metodo} ${percorso}`).toBe(403)
      }
    }
    // Nulla è cambiato.
    const dettaglio = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieEditor })
    expect(dettaglio.dati.impresa.cassa).toBe(impresa.cassa)
    expect(dettaglio.dati.impresa.sanzioni).toHaveLength(0)
  })

  it('le note private del master non arrivano ai giocatori', async () => {
    const impresa = await fonda(cookieEditor)
    await chiama('PATCH', `/master/imprese/${impresa.id}/impostazioni`, {
      cookie: cookieAdmin,
      corpo: { noteMaster: 'Segreto del master' },
    })
    const giocatore = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieEditor })
    expect(giocatore.dati.noteMaster).toBeNull()
    expect(giocatore.dati.collegamenti).toBeUndefined()
    expect(JSON.stringify(giocatore.dati)).not.toContain('Segreto del master')
    const master = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieAdmin })
    expect(master.dati.noteMaster).toBe('Segreto del master')
  })
})

describe('Azioni di gioco tramite API', () => {
  it("un'azione valida aggiorna l'Impresa e finisce nello storico", async () => {
    const impresa = await fonda(cookieEditor)
    const r = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'rilasciaPatente', dati: { socioId: impresa.soci[0].id, sigla: 'P.M.T.' } },
    })
    expect(r.stato).toBe(200)
    expect(r.dati.impresa.cassa).toBe(impresa.cassa - 110)
    const storico = await una<{ n: number }>(
      db(),
      "SELECT COUNT(*) AS n FROM storico_azioni WHERE impresa_id = ? AND azione = 'rilasciaPatente'",
      impresa.id,
    )
    expect(storico?.n).toBe(1)
  })

  it('azione sconosciuta o dati non validi: 400 con messaggio, senza modifiche', async () => {
    const impresa = await fonda(cookieEditor)
    const ignota = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'diventaImmortale', dati: {} },
    })
    expect(ignota.stato).toBe(400)
    const nulla = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'rilasciaPatente', dati: { socioId: impresa.soci[1].id, sigla: 'P.O.E.' } },
    })
    expect(nulla.stato).toBe(400)
    expect(nulla.dati.errore).toContain('P.O.E.')
    const dopo = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieEditor })
    expect(dopo.dati.impresa.cassa).toBe(impresa.cassa)
  })

  it('orti e rinnovo patente: azioni e annullo passano dall API', async () => {
    const impresa = await fonda(cookieEditor)
    const attiva = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'impostaOrto', dati: { attivo: true } },
    })
    expect(attiva.stato).toBe(200)
    expect(attiva.dati.impresa.orto).toBe(1)
    expect(attiva.dati.impresa.cassa).toBe(impresa.cassa - 80)
    const disattiva = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'impostaOrto', dati: { attivo: false } },
    })
    expect(disattiva.stato).toBe(200)
    expect(disattiva.dati.impresa.orto).toBe(0)
    expect(disattiva.dati.impresa.cassa).toBe(impresa.cassa)

    const rinnovo = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'rinnovaPatente', dati: { socioId: impresa.soci[0].id, sigla: 'P.M.C.' } },
    })
    expect(rinnovo.stato).toBe(200)
    expect(rinnovo.dati.impresa.cassa).toBe(impresa.cassa - 50)
    const annulla = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'annullaRinnovoPatente', dati: { socioId: impresa.soci[0].id, sigla: 'P.M.C.' } },
    })
    expect(annulla.stato).toBe(200)
    expect(annulla.dati.impresa.cassa).toBe(impresa.cassa)
    expect(annulla.dati.impresa.soci[0].patenti.find((p: { sigla: string }) => p.sigla === 'P.M.C.').scadenzaMese).toBe(37)
  })

  it('apprendisti: il server richiede la P.O.E. e blocca oltre 3', async () => {
    const impresa = await fonda(cookieEditor)
    const senzaPoe = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'aggiungiApprendista', dati: { tipo: 'PNG' } },
    })
    expect(senzaPoe.stato).toBe(400)
    expect(senzaPoe.dati.errore).toContain('P.O.E.')

    const patente = await chiama('PUT', `/master/imprese/${impresa.id}/patenti`, {
      cookie: cookieAdmin,
      corpo: { socioId: impresa.soci[0].id, patenti: ['P.M.C.', 'P.O.E.'] },
    })
    expect(patente.stato).toBe(200)
    for (let i = 1; i <= 3; i++) {
      const r = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
        cookie: cookieEditor,
        corpo: { tipo: 'aggiungiApprendista', dati: { tipo: i === 3 ? 'PG' : 'PNG' } },
      })
      expect(r.stato).toBe(200)
      expect(r.dati.impresa.apprendisti).toHaveLength(i)
    }
    const quarto = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'aggiungiApprendista', dati: { tipo: 'PNG' } },
    })
    expect(quarto.stato).toBe(400)
    expect(quarto.dati.errore).toContain('Massimo 3 apprendisti')
  })

  it("chiusura mese: il master può annullare solo l'ultima e lo stato torna com'era", async () => {
    const impresa = await fonda(cookieEditor)
    const chiusura = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: {
        tipo: 'chiudiMese',
        dati: { entrate: [{ voce: 'Vendita diretta', importo: 100 }], spese: [], note: 'Primo mese' },
      },
    })
    expect(chiusura.stato).toBe(200)
    expect(chiusura.dati.impresa.meseCorrente).toBe(2)
    expect(chiusura.dati.risultato.fatturato).toBe(100)
    const riga = await una<{ mese: number }>(db(), 'SELECT mese FROM chiusure WHERE impresa_id = ?', impresa.id)
    expect(riga?.mese).toBe(1)

    const annulla = await chiama('POST', `/master/imprese/${impresa.id}/chiusure/annulla`, {
      cookie: cookieAdmin,
      corpo: { motivo: 'Errore di digitazione' },
    })
    expect(annulla.stato).toBe(200)
    expect(annulla.dati.impresa.meseCorrente).toBe(1)
    expect(annulla.dati.impresa.cassa).toBe(impresa.cassa)
    expect(annulla.dati.impresa.chiusure).toHaveLength(0)
    expect(annulla.dati.impresa.storico[annulla.dati.impresa.storico.length - 1].testo).toContain('annullata dal master')

    const diNuovo = await chiama('POST', `/master/imprese/${impresa.id}/chiusure/annulla`, {
      cookie: cookieAdmin,
      corpo: {},
    })
    expect(diNuovo.stato).toBe(400)
  })
})

describe('Funzioni del master', () => {
  it('elenco account: tutti gli account attivi, anche amministratori', async () => {
    const r = await chiama('GET', '/master/giocatori', { cookie: cookieAdmin })
    expect(r.stato).toBe(200)
    const nomi = r.dati.giocatori.map((g: { username: string }) => g.username)
    expect(nomi).toEqual(['Admin', 'giocatore1', 'giocatore2', 'giocatore3', 'player1'])
  })

  it('il master vede tutte le Imprese e collega/sgancia i giocatori ai soci', async () => {
    const impresa = await fonda(cookieEditor)
    const elenco = await chiama('GET', '/imprese', { cookie: cookieAdmin })
    expect(elenco.dati.imprese).toHaveLength(1)

    // Collega giocatore2 al secondo socio.
    const link = await chiama('PUT', `/master/imprese/${impresa.id}/giocatori`, {
      cookie: cookieAdmin,
      corpo: {
        collegamenti: [
          { utenteId: idEditor, socioId: impresa.soci[0].id },
          { utenteId: idViewer1, socioId: impresa.soci[1].id },
        ],
      },
    })
    expect(link.stato).toBe(200)
    expect(link.dati.collegamenti).toHaveLength(2)
    const lettura = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieViewer1 })
    expect(lettura.stato).toBe(200)

    // Due giocatori sullo stesso socio: 400.
    const doppio = await chiama('PUT', `/master/imprese/${impresa.id}/giocatori`, {
      cookie: cookieAdmin,
      corpo: {
        collegamenti: [
          { utenteId: idEditor, socioId: impresa.soci[0].id },
          { utenteId: idViewer1, socioId: impresa.soci[0].id },
        ],
      },
    })
    expect(doppio.stato).toBe(400)

    // Anche un amministratore si può collegare a un socio.
    const adminCollegato = await chiama('PUT', `/master/imprese/${impresa.id}/giocatori`, {
      cookie: cookieAdmin,
      corpo: {
        collegamenti: [
          { utenteId: idEditor, socioId: impresa.soci[0].id },
          { utenteId: 'us_Admin', socioId: impresa.soci[1].id },
        ],
      },
    })
    expect(adminCollegato.stato).toBe(200)
    expect(
      adminCollegato.dati.collegamenti.some((c: { username: string; socioId: string }) => c.username === 'Admin' && c.socioId === impresa.soci[1].id),
    ).toBe(true)

    // Toglie giocatore2: non vede più l'Impresa.
    const senza = await chiama('PUT', `/master/imprese/${impresa.id}/giocatori`, {
      cookie: cookieAdmin,
      corpo: { collegamenti: [{ utenteId: idEditor, socioId: impresa.soci[0].id }] },
    })
    expect(senza.stato).toBe(200)
    const vietato = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieViewer1 })
    expect(vietato.stato).toBe(403)
  })

  it('collegamenti: salva solo chi ha la versione aggiornata', async () => {
    const impresa = await fonda(cookieEditor)
    const primo = await chiama('PUT', `/master/imprese/${impresa.id}/giocatori`, {
      cookie: cookieAdmin,
      corpo: {
        collegamenti: [{ utenteId: idEditor, socioId: impresa.soci[0].id }],
        versione: 1,
      },
    })
    expect(primo.stato).toBe(200)
    expect(primo.dati.impresa.versione).toBe(2)
    expect(primo.dati.collegamenti).toHaveLength(1)

    // Un secondo master con la versione vecchia non può sostituire i collegamenti.
    const secondo = await chiama('PUT', `/master/imprese/${impresa.id}/giocatori`, {
      cookie: cookieAdmin,
      corpo: {
        collegamenti: [{ utenteId: idViewer1, socioId: impresa.soci[1].id }],
        versione: 1,
      },
    })
    expect(secondo.stato).toBe(409)
    expect(secondo.dati.errore).toContain('ricarica')
    const dettaglio = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieAdmin })
    expect(dettaglio.dati.impresa.versione).toBe(2)
    expect(dettaglio.dati.collegamenti).toHaveLength(1)
    expect(dettaglio.dati.collegamenti[0].utenteId).toBe(idEditor)
    expect(dettaglio.dati.collegamenti.some((c: { utenteId: string }) => c.utenteId === idViewer1)).toBe(false)
  })

  it('sanzioni, impostazioni e correzioni passano dal master e restano nello storico', async () => {
    const impresa = await fonda(cookieEditor)
    const sanzione = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni`, {
      cookie: cookieAdmin,
      corpo: { gravita: 'lieve', descrizione: 'Registro non aggiornato' },
    })
    expect(sanzione.stato).toBe(200)
    const sanzioneId = sanzione.dati.impresa.sanzioni[0].id as string
    expect(sanzione.dati.impresa.sanzioni[0].multaPagata).toBe(false)
    const scadenza = Date.parse(sanzione.dati.impresa.sanzioni[0].dataScadenza)
    expect(scadenza).not.toBeNaN()
    expect(Math.abs(scadenza - (Date.now() + 15 * 24 * 60 * 60 * 1000))).toBeLessThan(60 * 1000)

    const multa = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni/${sanzioneId}/multa`, { cookie: cookieAdmin })
    expect(multa.dati.impresa.sanzioni[0].multaPagata).toBe(true)

    const regolarizza = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni/${sanzioneId}/regolarizza`, {
      cookie: cookieAdmin,
    })
    expect(regolarizza.dati.impresa.sanzioni[0].regolarizzata).toBe(true)

    const nuovaLieve = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni`, {
      cookie: cookieAdmin,
      corpo: { gravita: 'lieve', descrizione: 'Manutenzione non pagata' },
    })
    const nuovaId = nuovaLieve.dati.impresa.sanzioni[1].id as string
    const grave = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni/${nuovaId}/grave`, { cookie: cookieAdmin })
    expect(grave.stato).toBe(200)
    expect(grave.dati.impresa.sanzioni[1].gravita).toBe('grave')

    const impostazioni = await chiama('PATCH', `/master/imprese/${impresa.id}/impostazioni`, {
      cookie: cookieAdmin,
      corpo: { approvazioneCamera: true, produzioneFerma: true, noteMaster: 'Controllare il magazzino' },
    })
    expect(impostazioni.dati.impresa.approvazioneCamera).toBe(true)
    expect(impostazioni.dati.impresa.produzioneFerma).toBe(true)

    const correzione = await chiama('POST', `/master/imprese/${impresa.id}/correzioni`, {
      cookie: cookieAdmin,
      corpo: { campo: 'cassa', delta: 100, motivo: 'Rimborso dimenticato' },
    })
    expect(correzione.stato).toBe(200)
    expect(correzione.dati.impresa.cassa).toBe(impresa.cassa + 100)
    const storico = correzione.dati.impresa.storico
    expect(storico[storico.length - 1].testo).toContain('Rimborso dimenticato')

    const senzaMotivo = await chiama('POST', `/master/imprese/${impresa.id}/correzioni`, {
      cookie: cookieAdmin,
      corpo: { campo: 'cassa', delta: 10, motivo: '  ' },
    })
    expect(senzaMotivo.stato).toBe(400)

    const note = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieAdmin })
    expect(note.dati.noteMaster).toBe('Controllare il magazzino')
  })

  it('il master modifica le patenti di un socio senza costi e senza toccare le date esistenti', async () => {
    const impresa = await fonda(cookieEditor)
    const socioId = impresa.soci[0].id as string
    const prima = impresa.soci[0].patenti.find((p) => p.sigla === 'P.M.C.')
    expect(prima).toBeDefined()
    const storicoIniziale = impresa.storico.length

    // Aggiunge P.M.T.: P.M.C. resta con le stesse date, la nuova parte dal mese corrente.
    const r = await chiama('PUT', `/master/imprese/${impresa.id}/patenti`, {
      cookie: cookieAdmin,
      corpo: { socioId, patenti: ['P.M.C.', 'P.M.T.'] },
    })
    expect(r.stato).toBe(200)
    const socio = r.dati.impresa.soci.find((s: { id: string }) => s.id === socioId)
    expect(socio.patenti.map((p: { sigla: string }) => p.sigla).sort()).toEqual(['P.M.C.', 'P.M.T.'])
    const pmc = socio.patenti.find((p: { sigla: string }) => p.sigla === 'P.M.C.')
    expect(pmc.rilasciataMese).toBe(prima?.rilasciataMese)
    expect(pmc.scadenzaMese).toBe(prima?.scadenzaMese)
    const pmt = socio.patenti.find((p: { sigla: string }) => p.sigla === 'P.M.T.')
    expect(pmt.rilasciataMese).toBe(impresa.meseCorrente)
    expect(pmt.scadenzaMese).toBe(impresa.meseCorrente + 36)
    expect(r.dati.impresa.cassa).toBe(impresa.cassa)
    expect(r.dati.impresa.storico).toHaveLength(storicoIniziale + 1)
    expect(r.dati.impresa.storico[r.dati.impresa.storico.length - 1].testo).toContain('Patenti di Anna')
    expect(r.dati.impresa.storico[r.dati.impresa.storico.length - 1].testo).toContain('P.M.T.')

    // Stesse patenti (anche ripetute): nessuna modifica, nessun costo, nessuna voce nello storico.
    const stesso = await chiama('PUT', `/master/imprese/${impresa.id}/patenti`, {
      cookie: cookieAdmin,
      corpo: { socioId, patenti: ['P.M.T.', 'P.M.C.', 'P.M.C.'] },
    })
    expect(stesso.stato).toBe(200)
    expect(stesso.dati.impresa.cassa).toBe(impresa.cassa)
    expect(stesso.dati.impresa.storico).toHaveLength(storicoIniziale + 1)

    // Toglie P.M.C.: resta solo P.M.T. con la stessa scadenza e senza costi.
    const toglie = await chiama('PUT', `/master/imprese/${impresa.id}/patenti`, {
      cookie: cookieAdmin,
      corpo: { socioId, patenti: ['P.M.T.'] },
    })
    expect(toglie.stato).toBe(200)
    const dopo = toglie.dati.impresa.soci.find((s: { id: string }) => s.id === socioId)
    expect(dopo.patenti.map((p: { sigla: string }) => p.sigla)).toEqual(['P.M.T.'])
    expect(dopo.patenti[0].scadenzaMese).toBe(pmt.scadenzaMese)
    expect(toglie.dati.impresa.cassa).toBe(impresa.cassa)
    expect(toglie.dati.impresa.storico[toglie.dati.impresa.storico.length - 1].testo).toContain('prima: P.M.T., P.M.C.')

    // Patente sconosciuta, elenco non valido o socio mancante: 400 e nessuna modifica.
    const cattiva = await chiama('PUT', `/master/imprese/${impresa.id}/patenti`, {
      cookie: cookieAdmin,
      corpo: { socioId, patenti: ['X.X.'] },
    })
    expect(cattiva.stato).toBe(400)
    const nonElenco = await chiama('PUT', `/master/imprese/${impresa.id}/patenti`, {
      cookie: cookieAdmin,
      corpo: { socioId, patenti: 'P.M.T.' },
    })
    expect(nonElenco.stato).toBe(400)
    const socioFantasma = await chiama('PUT', `/master/imprese/${impresa.id}/patenti`, {
      cookie: cookieAdmin,
      corpo: { socioId: 'socio-che-non-esiste', patenti: ['P.M.C.'] },
    })
    expect(socioFantasma.stato).toBe(400)
    const finale = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieAdmin })
    expect(finale.dati.impresa.cassa).toBe(impresa.cassa)
    expect(finale.dati.impresa.soci.find((s: { id: string }) => s.id === socioId).patenti.map((p: { sigla: string }) => p.sigla)).toEqual(['P.M.T.'])
  })

  it('elimina Impresa e backup: esporta, cancella tutto e reimporta con i collegamenti', async () => {
    const impresa = await fonda(cookieEditor)
    await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'rilasciaPatente', dati: { socioId: impresa.soci[0].id, sigla: 'P.M.T.' } },
    })
    const backup = await chiama('GET', '/master/backup', { cookie: cookieAdmin })
    expect(backup.stato).toBe(200)
    expect(backup.dati.imprese).toHaveLength(1)
    expect(backup.dati.imprese[0].collegamenti).toEqual([{ username: 'giocatore1', socioId: impresa.soci[0].id }])
    expect(JSON.stringify(backup.dati)).not.toContain('password_hash')

    const eliminata = await chiama('DELETE', `/master/imprese/${impresa.id}`, { cookie: cookieAdmin })
    expect(eliminata.stato).toBe(200)
    const vuoto = await chiama('GET', '/imprese', { cookie: cookieEditor })
    expect(vuoto.dati.imprese).toHaveLength(0)
    const vietato = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieEditor })
    expect(vietato.stato).toBe(404)

    const ripristino = await chiama('POST', '/master/backup', { cookie: cookieAdmin, corpo: backup.dati })
    expect(ripristino.stato).toBe(200)
    expect(ripristino.dati.imprese).toBe(1)
    const tornata = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieEditor })
    expect(tornata.stato).toBe(200)
    expect(tornata.dati.impresa.cassa).toBe(impresa.cassa - 110)
    // giocatore3 non era collegata: resta senza accesso.
    const estranea = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieViewer2 })
    expect(estranea.stato).toBe(403)
  })

  it("versione dell'Impresa: rifiuta il salvataggio se i dati sono cambiati", async () => {
    const impresa = await fonda(cookieEditor)
    expect(impresa.versione).toBe(1)

    // Il primo master salva con la versione 1: l'Impresa passa alla versione 2.
    const primo = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni`, {
      cookie: cookieAdmin,
      corpo: { gravita: 'lieve', descrizione: 'Prima modifica', versione: 1 },
    })
    expect(primo.stato).toBe(200)
    expect(primo.dati.impresa.versione).toBe(2)

    // Il secondo master ha ancora la versione 1: il salvataggio viene rifiutato senza modifiche.
    const secondo = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni`, {
      cookie: cookieAdmin,
      corpo: { gravita: 'grave', descrizione: 'Seconda modifica', versione: 1 },
    })
    expect(secondo.stato).toBe(409)
    expect(secondo.dati.errore).toContain('ricarica')
    const dopo = await chiama('GET', `/imprese/${impresa.id}`, { cookie: cookieAdmin })
    expect(dopo.dati.impresa.versione).toBe(2)
    expect(dopo.dati.impresa.sanzioni).toHaveLength(1)
    expect(dopo.dati.impresa.sanzioni[0].gravita).toBe('lieve')

    // Anche un'azione del giocatore con versione vecchia viene rifiutata.
    const azioneVecchia = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'impostaOrto', dati: { attivo: true }, versione: 1 },
    })
    expect(azioneVecchia.stato).toBe(409)
    const azioneOk = await chiama('POST', `/imprese/${impresa.id}/azioni`, {
      cookie: cookieEditor,
      corpo: { tipo: 'impostaOrto', dati: { attivo: true }, versione: 2 },
    })
    expect(azioneOk.stato).toBe(200)
    expect(azioneOk.dati.impresa.versione).toBe(3)
    expect(azioneOk.dati.impresa.orto).toBe(1)

    // Versione mancante o non valida: 400.
    const senzaVersione = await chiama('POST', `/master/imprese/${impresa.id}/sanzioni`, {
      cookie: cookieAdmin,
      corpo: { gravita: 'lieve', descrizione: 'Senza versione', versione: 0 },
    })
    expect(senzaVersione.stato).toBe(400)
  })
})

describe('Alleanze e Joint Venture', () => {
  it('creazione, regole dei partecipanti, modifica e 403 sulle alleanze altrui', async () => {
    const creata = await chiama('POST', '/alleanze', {
      cookie: cookieEditor,
      corpo: {
        tipo: 'commerciale',
        nome: 'Patto del Corvo',
        partecipanti: [{ nome: 'Impresa A' }, { nome: 'Impresa B' }],
        meseInizio: 2,
        durataMesi: 6,
      },
    })
    expect(creata.stato).toBe(201)
    const id = creata.dati.alleanza.id as string

    const jv = await chiama('POST', '/alleanze', {
      cookie: cookieEditor,
      corpo: {
        tipo: 'joint-venture',
        nome: 'Miniera comune',
        partecipanti: [{ nome: 'Impresa A', versamento: 100 }, { nome: 'Impresa B', versamento: 50 }],
        amministratore: 'Anna',
        meseInizio: 2,
      },
    })
    expect(jv.stato).toBe(201)

    const troppoCorta = await chiama('POST', '/alleanze', {
      cookie: cookieEditor,
      corpo: { tipo: 'commerciale', nome: 'X', partecipanti: [{ nome: 'A' }, { nome: 'B' }], meseInizio: 1, durataMesi: 1 },
    })
    expect(troppoCorta.stato).toBe(400)

    const elenco = await chiama('GET', '/alleanze', { cookie: cookieViewer1 })
    expect(elenco.dati.alleanze).toHaveLength(1)
    expect(elenco.dati.jointVenture).toHaveLength(1)

    // Un altro giocatore non può modificarla né cancellarla; il master sì.
    const vietata = await chiama('PATCH', `/alleanze/${id}`, { cookie: cookieViewer1, corpo: { attiva: false } })
    expect(vietata.stato).toBe(403)
    const vietataDelete = await chiama('DELETE', `/alleanze/${id}`, { cookie: cookieViewer1 })
    expect(vietataDelete.stato).toBe(403)
    const modificata = await chiama('PATCH', `/alleanze/${id}`, { cookie: cookieEditor, corpo: { attiva: false, durataMesi: 8 } })
    expect(modificata.stato).toBe(200)
    expect(modificata.dati.alleanza.attiva).toBe(false)
    expect(modificata.dati.alleanza.durataMesi).toBe(8)
    const cancellata = await chiama('DELETE', `/alleanze/${id}`, { cookie: cookieAdmin })
    expect(cancellata.stato).toBe(200)
  })
})

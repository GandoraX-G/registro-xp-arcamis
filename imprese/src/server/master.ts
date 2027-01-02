import type { D1Database } from './db'
import { esegui, tutte, una } from './db'
import { HttpErrore } from './http'
import { impresaAccessibile, leggiVersione, parseImpresa, registraAzione, salvaImpresa } from './imprese'
import { MESSAGGIO_CONFLITTO_IMPRESA } from '../lib/versione'
import { normalizzaImpresa } from '../lib/normalizza'
import { correzioneMaster, eventoAnnullamento, impostaApprovazioneCamera, impostaProduzioneFerma, type CampoCorrezione } from '../lib/azioni'
import { impostaPatentiMaster } from '../lib/licenze'
import { assegnaSanzione, descrizioneGravita, regolarizzaSanzione, segnaMultaPagata, trasformaSanzioneGrave } from '../lib/sanzioni'
import type { Alleanza, Giocatore, Gravita, Impresa, JointVenture, Utente } from '../lib/tipi'
import type { EsitoAzione } from '../lib/azioni'

// Gli account sono quelli del Registro: gli amministratori sono i master,
// gli altri (editor e visualizzatori) sono i giocatori.
export async function elencoGiocatori(db: D1Database): Promise<Giocatore[]> {
  return tutte<Giocatore>(db, 'SELECT id, username FROM users WHERE active = 1 ORDER BY username')
}

// --- Collegamenti giocatori ↔ soci ---

export interface CollegamentoRiga {
  utenteId: string
  username: string
  socioId: string
}

export async function leggiCollegamenti(db: D1Database, impresaId: string): Promise<CollegamentoRiga[]> {
  return tutte<CollegamentoRiga>(
    db,
    `SELECT g.utente_id AS utenteId, u.username AS username, g.socio_id AS socioId
     FROM impresa_giocatori g JOIN users u ON u.id = g.utente_id
     WHERE g.impresa_id = ? ORDER BY u.username`,
    impresaId,
  )
}

/** Sostituisce tutti i collegamenti di un'Impresa: ogni socio può avere un solo giocatore. */
export async function impostaCollegamenti(
  db: D1Database,
  impresaId: string,
  corpo: Record<string, unknown>,
): Promise<{ impresa: Impresa; collegamenti: CollegamentoRiga[] }> {
  const versioneAttesa = leggiVersione(corpo.versione)
  const riga = await impresaAccessibile(db, { id: '', username: '', ruolo: 'master', attivo: true }, impresaId)
  const impresa = parseImpresa(riga)
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA)
  const grezzi = Array.isArray(corpo.collegamenti) ? corpo.collegamenti : null
  if (!grezzi) throw new HttpErrore(400, 'Manca l\'elenco dei collegamenti')
  const sociIds = new Set(impresa.soci.map((s) => s.id))
  const vistiUtenti = new Set<string>()
  const vistiSoci = new Set<string>()
  const puliti: { utenteId: string; socioId: string }[] = []
  for (const g of grezzi) {
    const voce = (g ?? {}) as Record<string, unknown>
    const utenteId = typeof voce.utenteId === 'string' ? voce.utenteId : ''
    const socioId = typeof voce.socioId === 'string' ? voce.socioId : ''
    if (!utenteId || !socioId) throw new HttpErrore(400, 'Ogni collegamento deve avere un utente e un socio')
    if (!sociIds.has(socioId)) throw new HttpErrore(400, 'Socio non presente in questa Impresa')
    const utente = await una<{ id: string; role: string; active: number }>(db, 'SELECT id, role, active FROM users WHERE id = ?', utenteId)
    if (!utente) throw new HttpErrore(400, 'Utente non trovato')
    if (!utente.active) throw new HttpErrore(400, "L'utente è disattivato")
    if (vistiUtenti.has(utenteId)) throw new HttpErrore(400, 'Un giocatore può avere un solo socio per Impresa')
    if (vistiSoci.has(socioId)) throw new HttpErrore(400, 'Un socio può avere un solo giocatore')
    vistiUtenti.add(utenteId)
    vistiSoci.add(socioId)
    puliti.push({ utenteId, socioId })
  }
  await salvaImpresa(db, impresaId, impresa, versioneAttesa, undefined, riga.dati)
  await esegui(db, 'DELETE FROM impresa_giocatori WHERE impresa_id = ?', impresaId)
  for (const c of puliti) {
    await esegui(db, 'INSERT INTO impresa_giocatori (impresa_id, utente_id, socio_id) VALUES (?, ?, ?)', impresaId, c.utenteId, c.socioId)
  }
  return { impresa, collegamenti: await leggiCollegamenti(db, impresaId) }
}

// --- Azioni del master sulle Imprese ---

async function applicaMaster(
  db: D1Database,
  master: Utente,
  impresaId: string,
  azione: string,
  fn: (impresa: Impresa) => EsitoAzione,
  versione: unknown,
  noteMaster?: string,
): Promise<RispostaAzioneMaster> {
  const versioneAttesa = leggiVersione(versione)
  const riga = await impresaAccessibile(db, master, impresaId)
  const impresa = parseImpresa(riga)
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA)
  const esito = fn(impresa)
  await salvaImpresa(db, impresaId, esito.impresa, versioneAttesa, noteMaster, riga.dati)
  await registraAzione(db, { impresaId, utente: master, mese: impresa.meseCorrente, azione, dettagli: { avvisi: esito.avvisi } })
  return { impresa: esito.impresa, avvisi: esito.avvisi }
}

export interface RispostaAzioneMaster {
  impresa: Impresa
  avvisi: string[]
}

export async function masterSanzione(db: D1Database, master: Utente, impresaId: string, corpo: Record<string, unknown>): Promise<RispostaAzioneMaster> {
  const gravita = corpo.gravita
  if (gravita !== 'lieve' && gravita !== 'grave' && gravita !== 'gravissima') throw new HttpErrore(400, 'Gravità non valida')
  const descrizione = typeof corpo.descrizione === 'string' ? corpo.descrizione.slice(0, 500) : ''
  return applicaMaster(
    db,
    master,
    impresaId,
    'master:assegnaSanzione',
    (impresa) => assegnaSanzione(impresa, gravita as Gravita, descrizione || descrizioneGravita(gravita)),
    corpo.versione,
  )
}

export async function masterRegolarizza(
  db: D1Database,
  master: Utente,
  impresaId: string,
  sanzioneId: string,
  versione: unknown,
): Promise<RispostaAzioneMaster> {
  return applicaMaster(db, master, impresaId, 'master:regolarizzaSanzione', (impresa) => regolarizzaSanzione(impresa, sanzioneId), versione)
}

export async function masterSanzioneGrave(
  db: D1Database,
  master: Utente,
  impresaId: string,
  sanzioneId: string,
  versione: unknown,
): Promise<RispostaAzioneMaster> {
  return applicaMaster(
    db,
    master,
    impresaId,
    'master:trasformaSanzioneGrave',
    (impresa) => trasformaSanzioneGrave(impresa, sanzioneId),
    versione,
  )
}

export async function masterMulta(
  db: D1Database,
  master: Utente,
  impresaId: string,
  sanzioneId: string,
  versione: unknown,
): Promise<RispostaAzioneMaster> {
  return applicaMaster(
    db,
    master,
    impresaId,
    'master:segnaMultaPagata',
    (impresa) => {
      if (!impresa.sanzioni.some((s) => s.id === sanzioneId)) throw new Error('Sanzione non trovata')
      return { impresa: segnaMultaPagata(impresa, sanzioneId), avvisi: ['Multa segnata come pagata'] }
    },
    versione,
  )
}

export async function masterImpostazioni(db: D1Database, master: Utente, impresaId: string, corpo: Record<string, unknown>): Promise<RispostaAzioneMaster> {
  let noteMaster: string | undefined
  if (corpo.noteMaster !== undefined) {
    if (typeof corpo.noteMaster !== 'string') throw new HttpErrore(400, 'Le note del master devono essere un testo')
    noteMaster = corpo.noteMaster.slice(0, 5000)
  }
  const azioni: { chiave: string; valore: boolean; fn: (i: Impresa, v: boolean) => EsitoAzione }[] = [
    { chiave: 'approvazioneCamera', valore: corpo.approvazioneCamera as boolean, fn: (i, v) => impostaApprovazioneCamera(i, v) },
    { chiave: 'produzioneFerma', valore: corpo.produzioneFerma as boolean, fn: (i, v) => impostaProduzioneFerma(i, v) },
  ]
  const daApplicare = azioni.filter((a) => a.valore !== undefined)
  for (const a of daApplicare) {
    if (typeof a.valore !== 'boolean') throw new HttpErrore(400, `Il campo ${a.chiave} deve essere sì o no`)
  }
  const versioneAttesa = leggiVersione(corpo.versione)
  const riga = await impresaAccessibile(db, master, impresaId)
  let impresa = parseImpresa(riga)
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA)
  const avvisi: string[] = []
  for (const a of daApplicare) {
    const esito = a.fn(impresa, a.valore)
    impresa = esito.impresa
    avvisi.push(...esito.avvisi)
  }
  await salvaImpresa(db, impresaId, impresa, versioneAttesa, noteMaster, riga.dati)
  for (const a of daApplicare) {
    await registraAzione(db, { impresaId, utente: master, mese: impresa.meseCorrente, azione: `master:${a.chiave}`, dettagli: { valore: a.valore } })
  }
  if (azioni.length && daApplicare.length === 0 && noteMaster !== undefined) {
    await registraAzione(db, { impresaId, utente: master, mese: impresa.meseCorrente, azione: 'master:note', dettagli: {} })
  }
  return { impresa, avvisi }
}

export async function masterPatenti(db: D1Database, master: Utente, impresaId: string, corpo: Record<string, unknown>): Promise<RispostaAzioneMaster> {
  const socioId = typeof corpo.socioId === 'string' ? corpo.socioId.trim() : ''
  if (!socioId) throw new HttpErrore(400, 'Indica il socio da aggiornare')
  if (!Array.isArray(corpo.patenti) || corpo.patenti.some((p) => typeof p !== 'string')) {
    throw new HttpErrore(400, 'Le patenti devono essere un elenco di sigle')
  }
  return applicaMaster(
    db,
    master,
    impresaId,
    'master:impostaPatenti',
    (impresa) => impostaPatentiMaster(impresa, socioId, corpo.patenti as string[]),
    corpo.versione,
  )
}

export async function masterCorrezione(db: D1Database, master: Utente, impresaId: string, corpo: Record<string, unknown>): Promise<RispostaAzioneMaster> {
  const campo = (typeof corpo.campo === 'string' ? corpo.campo : '') as CampoCorrezione
  const delta = Number(corpo.delta)
  const motivo = typeof corpo.motivo === 'string' ? corpo.motivo : ''
  return applicaMaster(
    db,
    master,
    impresaId,
    'master:correzione',
    (impresa) => correzioneMaster(impresa, campo, delta, motivo),
    corpo.versione,
  )
}

export async function masterAnnullaChiusura(db: D1Database, master: Utente, impresaId: string, corpo: Record<string, unknown>): Promise<RispostaAzioneMaster> {
  const versioneAttesa = leggiVersione(corpo.versione)
  const riga = await impresaAccessibile(db, master, impresaId)
  const impresa = parseImpresa(riga)
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA)
  const ultima = await una<{ mese: number; stato_prima: string }>(
    db,
    'SELECT mese, stato_prima FROM chiusure WHERE impresa_id = ? ORDER BY mese DESC LIMIT 1',
    impresaId,
  )
  if (!ultima) throw new HttpErrore(400, 'Nessuna chiusura da annullare')
  if (ultima.mese !== impresa.meseCorrente - 1) {
    throw new HttpErrore(409, `Si può annullare solo l'ultima chiusura (mese ${impresa.meseCorrente - 1}): l'Impresa è al mese ${impresa.meseCorrente}`)
  }
  let prima: Impresa
  try {
    prima = JSON.parse(ultima.stato_prima) as Impresa
  } catch {
    throw new HttpErrore(500, 'Stato precedente alla chiusura non leggibile')
  }
  const motivo = typeof corpo.motivo === 'string' ? corpo.motivo.trim().slice(0, 500) : ''
  const ripristinata = eventoAnnullamento(prima, ultima.mese, motivo)
  ripristinata.versione = impresa.versione
  await salvaImpresa(db, impresaId, ripristinata, versioneAttesa, undefined, riga.dati)
  await esegui(db, 'DELETE FROM chiusure WHERE impresa_id = ? AND mese = ?', impresaId, ultima.mese)
  await registraAzione(db, {
    impresaId,
    utente: master,
    mese: ultima.mese,
    azione: 'master:annullaChiusura',
    dettagli: { motivo },
  })
  return { impresa: ripristinata, avvisi: [`Chiusura del mese ${ultima.mese} annullata: si torna al mese ${ultima.mese}`] }
}

export async function masterEliminaImpresa(db: D1Database, master: Utente, impresaId: string): Promise<void> {
  const riga = await impresaAccessibile(db, master, impresaId)
  const impresa = parseImpresa(riga)
  await esegui(db, 'DELETE FROM imprese WHERE id = ?', impresaId)
  await registraAzione(db, { impresaId: null, utente: master, mese: null, azione: 'master:eliminaImpresa', dettagli: { id: impresaId, nome: impresa.nome } })
}

// --- Backup completo ---

export interface BackupImpresa {
  impresa: Impresa
  noteMaster: string
  collegamenti: { username: string; socioId: string }[]
}

export interface Backup {
  versione: 1
  esportatoIl: string
  imprese: BackupImpresa[]
  alleanze: Alleanza[]
  jointVenture: JointVenture[]
}

export async function esportaBackup(db: D1Database): Promise<Backup> {
  const righe = await tutte<{ id: string; dati: string; note_master: string }>(db, 'SELECT id, dati, note_master FROM imprese ORDER BY rowid')
  const imprese: BackupImpresa[] = []
  for (const r of righe) {
    const links = await leggiCollegamenti(db, r.id)
    imprese.push({
      impresa: JSON.parse(r.dati) as Impresa,
      noteMaster: r.note_master,
      collegamenti: links.map((l) => ({ username: l.username, socioId: l.socioId })),
    })
  }
  const righeAlleanze = await tutte<{ id: string; tipo: string; dati: string }>(db, 'SELECT id, tipo, dati FROM alleanze ORDER BY rowid')
  const alleanze: Alleanza[] = []
  const jointVenture: JointVenture[] = []
  for (const r of righeAlleanze) {
    if (r.tipo === 'commerciale') alleanze.push(JSON.parse(r.dati) as Alleanza)
    else jointVenture.push(JSON.parse(r.dati) as JointVenture)
  }
  return { versione: 1, esportatoIl: new Date().toISOString(), imprese, alleanze, jointVenture }
}

/** Sostituisce tutti i dati di gioco con quelli del backup. Gli account non si toccano. */
export async function importaBackup(db: D1Database, master: Utente, grezzo: unknown): Promise<{ imprese: number; alleanze: number; jointVenture: number }> {
  if (!grezzo || typeof grezzo !== 'object') throw new HttpErrore(400, 'Backup non valido')
  const corpo = grezzo as Record<string, unknown>
  const voci = Array.isArray(corpo.imprese) ? corpo.imprese : []
  const imprese: Impresa[] = []
  const note: { noteMaster: string; collegamenti: unknown[] }[] = []
  for (const v of voci) {
    const voce = (v ?? {}) as Record<string, unknown>
    imprese.push(normalizzaImpresa(voce.impresa ?? voce))
    note.push({
      noteMaster: typeof voce.noteMaster === 'string' ? voce.noteMaster : '',
      collegamenti: Array.isArray(voce.collegamenti) ? voce.collegamenti : [],
    })
  }
  const alleanze = Array.isArray(corpo.alleanze) ? corpo.alleanze : []
  const jointVenture = Array.isArray(corpo.jointVenture) ? corpo.jointVenture : []
  const ids = new Set<string>()
  for (const imp of imprese) {
    if (ids.has(imp.id)) throw new HttpErrore(400, 'Backup non valido: due Imprese con lo stesso id')
    ids.add(imp.id)
  }
  for (const a of alleanze) {
    const voce = (a ?? {}) as Record<string, unknown>
    if (typeof voce.id !== 'string' || typeof voce.nome !== 'string') throw new HttpErrore(400, 'Backup non valido: Alleanza non leggibile')
  }
  for (const j of jointVenture) {
    const voce = (j ?? {}) as Record<string, unknown>
    if (typeof voce.id !== 'string' || typeof voce.nome !== 'string') throw new HttpErrore(400, 'Backup non valido: Joint Venture non leggibile')
  }

  // Utenti per username, per ricollegare i giocatori
  const utenti = await tutte<{ id: string; username: string; role: string; active: number }>(db, 'SELECT id, username, role, active FROM users')
  const perUsername = new Map(utenti.map((u) => [u.username.toLowerCase(), u]))

  // Validazione dei collegamenti prima di toccare il database
  const collegamentiDaInserire: { impresaId: string; utenteId: string; socioId: string }[] = []
  for (let i = 0; i < imprese.length; i++) {
    const imp = imprese[i]
    const soci = new Set(imp.soci.map((s) => s.id))
    const vistiSoci = new Set<string>()
    for (const c of note[i].collegamenti) {
      const voce = (c ?? {}) as Record<string, unknown>
      const username = typeof voce.username === 'string' ? voce.username.toLowerCase() : ''
      const socioId = typeof voce.socioId === 'string' ? voce.socioId : ''
      const u = perUsername.get(username)
      if (!u || !u.active || !soci.has(socioId) || vistiSoci.has(socioId)) continue
      vistiSoci.add(socioId)
      collegamentiDaInserire.push({ impresaId: imp.id, utenteId: u.id, socioId })
    }
  }

  await esegui(db, 'DELETE FROM impresa_giocatori')
  await esegui(db, 'DELETE FROM chiusure')
  await esegui(db, 'DELETE FROM imprese')
  await esegui(db, 'DELETE FROM alleanze')

  const ora = new Date().toISOString()
  for (let i = 0; i < imprese.length; i++) {
    await esegui(db, 'INSERT INTO imprese (id, dati, note_master, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)', imprese[i].id, JSON.stringify(imprese[i]), note[i].noteMaster, master.id, ora)
  }
  for (const c of collegamentiDaInserire) {
    await esegui(db, 'INSERT INTO impresa_giocatori (impresa_id, utente_id, socio_id) VALUES (?, ?, ?)', c.impresaId, c.utenteId, c.socioId)
  }
  for (const a of alleanze as Alleanza[]) {
    await esegui(db, 'INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)', a.id, 'commerciale', JSON.stringify(a), master.id, ora)
  }
  for (const j of jointVenture as JointVenture[]) {
    await esegui(db, 'INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)', j.id, 'joint-venture', JSON.stringify(j), master.id, ora)
  }
  await registraAzione(db, {
    impresaId: null,
    utente: master,
    mese: null,
    azione: 'master:importaBackup',
    dettagli: { imprese: imprese.length, alleanze: alleanze.length, jointVenture: jointVenture.length },
  })
  return { imprese: imprese.length, alleanze: alleanze.length, jointVenture: jointVenture.length }
}

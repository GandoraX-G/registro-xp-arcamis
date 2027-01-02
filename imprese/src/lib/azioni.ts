import { arrotonda, clona, normalizzaOrti, nuovoId, regolamento } from './util'
import { annullaRinnovoPatente, rilasciaPatente, rinnovaPatente, siglePatenti } from './licenze'
import { aggiungiSocio, cambiaRuolo, rimuoviSocio } from './soci'
import { attivaContratto, chiudiContratto, subentraContratto } from './contratti'
import { eseguiUpgrade } from './requisiti'
import { apprendistiMassimi, patenteApprendisti, puoFormareApprendisti } from './apprendisti'
import { chiudiMese, type RisultatoChiusura } from './chiusuraMese'
import type { Impresa, Ruolo, Sigla, TipoApprendista } from './tipi'

export interface EsitoAzione {
  impresa: Impresa
  avvisi: string[]
  /** Presente solo per 'chiudiMese'. */
  risultato?: RisultatoChiusura
}

/** Azioni che un giocatore può inviare per un'Impresa a cui è collegato. */
export const AZIONI_GIOCATORE = [
  'rilasciaPatente',
  'rinnovaPatente',
  'annullaRinnovoPatente',
  'cambiaRuolo',
  'aggiungiSocio',
  'rimuoviSocio',
  'attivaContratto',
  'subentraContratto',
  'chiudiContratto',
  'impostaOrto',
  'aggiungiAffitto',
  'rimuoviAffitto',
  'aggiungiDipendente',
  'rimuoviDipendente',
  'aggiungiApprendista',
  'rimuoviApprendista',
  'eseguiUpgrade',
  'impostaSceltaL2',
  'chiudiMese',
] as const

export type TipoAzioneGiocatore = (typeof AZIONI_GIOCATORE)[number]

// --- Controlli sui dati che arrivano dal client ---

function testo(valore: unknown, nome: string): string {
  if (typeof valore !== 'string' || valore.trim() === '') throw new Error(`Manca il campo ${nome}`)
  return valore.trim()
}

function numero(valore: unknown, nome: string): number {
  const n = Number(valore)
  if (!Number.isFinite(n)) throw new Error(`Il campo ${nome} non è un numero valido`)
  return n
}

function booleano(valore: unknown, nome: string): boolean {
  if (typeof valore !== 'boolean') throw new Error(`Il campo ${nome} deve essere sì o no`)
  return valore
}

function patente(valore: unknown): Sigla {
  const s = testo(valore, 'patente')
  if (!siglePatenti().includes(s as Sigla)) throw new Error(`Patente sconosciuta: ${s}`)
  return s as Sigla
}

function ruolo(valore: unknown): Ruolo {
  if (valore === 'responsabile' || valore === 'contabile' || valore === 'socio') return valore
  throw new Error('Ruolo del socio non valido')
}

function controllaAttiva(impresa: Impresa): void {
  if (impresa.stato !== 'attiva') throw new Error("L'Impresa è sciolta")
}

// --- Azioni ---

function svuotaDati(impresa: Impresa): Impresa {
  return clona(impresa)
}

/** Orti in sede: investimento per ogni orto, rendita mensile per ogni orto. */
export function impostaOrto(impresaIn: Impresa, attivo: boolean): EsitoAzione {
  controllaAttiva(impresaIn)
  const impresa = svuotaDati(impresaIn)
  const cfg = regolamento.orto
  const attuali = normalizzaOrti(impresa.orto)
  impresa.orto = attuali
  const avvisi: string[] = []
  if (attivo) {
    if (attuali >= cfg.massimo) throw new Error(`Massimo ${cfg.massimo} orti in sede`)
    impresa.orto = attuali + 1
    const costo = cfg.investimento
    impresa.cassa = arrotonda(impresa.cassa - costo)
    impresa.storico.push({
      id: nuovoId('ev'),
      mese: impresa.meseCorrente,
      tipo: 'orto',
      testo: `Orto in sede attivato (${impresa.orto}/${cfg.massimo}): investimento -${costo} ${regolamento.valuta}, rendita ${cfg.rendita} ${regolamento.valuta}/mese`,
      importo: -costo,
    })
    if (impresa.cassa < 0) avvisi.push(`Cassa negativa dopo l'investimento: ${impresa.cassa} ${regolamento.valuta}`)
  } else {
    if (attuali === 0) return { impresa, avvisi: [] }
    impresa.orto = attuali - 1
    // Rimborso solo se l'orto era stato attivato in questo stesso mese: annulla un clic per errore,
    // senza regalare la rendita di un orto usato nei mesi precedenti.
    const eventiOggi = impresa.storico.filter((e) => e.tipo === 'orto' && e.mese === impresa.meseCorrente)
    const attivazioni = eventiOggi.filter((e) => e.importo === -cfg.investimento).length
    const rimborsi = eventiOggi.filter((e) => e.importo === cfg.investimento).length
    if (attivazioni > rimborsi) {
      impresa.cassa = arrotonda(impresa.cassa + cfg.investimento)
      impresa.storico.push({
        id: nuovoId('ev'),
        mese: impresa.meseCorrente,
        tipo: 'orto',
        testo: `Orto in sede disattivato (${impresa.orto}/${cfg.massimo}): annullato investimento del mese, rimborso +${cfg.investimento} ${regolamento.valuta}`,
        importo: cfg.investimento,
      })
    } else {
      impresa.storico.push({
        id: nuovoId('ev'),
        mese: impresa.meseCorrente,
        tipo: 'orto',
        testo: `Orto in sede disattivato (${impresa.orto}/${cfg.massimo}): nessun rimborso`,
      })
    }
  }
  return { impresa, avvisi }
}

/** Affitto di una struttura libera: percentuale come frazione (0,10–0,15). */
export function aggiungiAffitto(impresaIn: Impresa, nome: string, valoreStruttura: number, percentuale: number): EsitoAzione {
  controllaAttiva(impresaIn)
  const cfg = regolamento.affitto
  const nomePulito = testo(nome, 'nome della struttura')
  if (!Number.isFinite(valoreStruttura) || valoreStruttura <= 0) throw new Error('Inserisci il valore della struttura')
  if (!Number.isFinite(percentuale) || percentuale < cfg.percentualeMin || percentuale > cfg.percentualeMax) {
    throw new Error(
      `La percentuale deve essere tra ${Math.round(cfg.percentualeMin * 100)}% e ${Math.round(cfg.percentualeMax * 100)}%`,
    )
  }
  const impresa = svuotaDati(impresaIn)
  impresa.affitti.push({ id: nuovoId('af'), nome: nomePulito, valoreStruttura, percentuale })
  impresa.storico.push({
    id: nuovoId('ev'),
    mese: impresa.meseCorrente,
    tipo: 'affitto',
    testo: `Affitto "${nomePulito}" (${Math.round(percentuale * 100)}% di ${valoreStruttura} ${regolamento.valuta}): ${arrotonda(valoreStruttura * percentuale)} ${regolamento.valuta}/mese`,
  })
  return { impresa, avvisi: [] }
}

export function rimuoviAffitto(impresaIn: Impresa, id: string): EsitoAzione {
  controllaAttiva(impresaIn)
  const impresa = svuotaDati(impresaIn)
  const affitto = impresa.affitti.find((a) => a.id === id)
  if (!affitto) throw new Error('Affitto non trovato')
  impresa.affitti = impresa.affitti.filter((a) => a.id !== id)
  impresa.storico.push({ id: nuovoId('ev'), mese: impresa.meseCorrente, tipo: 'affitto', testo: `Affitto "${affitto.nome}" chiuso` })
  return { impresa, avvisi: [] }
}

export function aggiungiDipendente(impresaIn: Impresa): EsitoAzione {
  controllaAttiva(impresaIn)
  const cfg = regolamento.dipendenti
  if (impresaIn.livello < cfg.livelloMinimo) {
    throw new Error(`I Dipendenti PNG richiedono il Livello ${cfg.livelloMinimo} (ora ${impresaIn.livello})`)
  }
  if (impresaIn.dipendenti.length >= cfg.massimo) throw new Error(`Massimo ${cfg.massimo} Dipendenti PNG`)
  const impresa = svuotaDati(impresaIn)
  impresa.dipendenti.push(nuovoId('dp'))
  impresa.storico.push({
    id: nuovoId('ev'),
    mese: impresa.meseCorrente,
    tipo: 'dipendente',
    testo: `Assunto un Dipendente PNG (${cfg.renditaPerDipendente} ${regolamento.valuta} netti/mese)`,
  })
  return { impresa, avvisi: [] }
}

export function rimuoviDipendente(impresaIn: Impresa): EsitoAzione {
  controllaAttiva(impresaIn)
  if (impresaIn.dipendenti.length === 0) throw new Error('Nessun Dipendente PNG da licenziare')
  const impresa = svuotaDati(impresaIn)
  impresa.dipendenti.pop()
  impresa.storico.push({ id: nuovoId('ev'), mese: impresa.meseCorrente, tipo: 'dipendente', testo: 'Dipendente PNG licenziato' })
  return { impresa, avvisi: [] }
}

export function aggiungiApprendista(impresaIn: Impresa, tipo: TipoApprendista): EsitoAzione {
  controllaAttiva(impresaIn)
  if (tipo !== 'PNG' && tipo !== 'PG') throw new Error('Tipo di apprendista non valido')
  if (!puoFormareApprendisti(impresaIn)) {
    throw new Error(`Per formare apprendisti serve un socio con patente ${patenteApprendisti()} valida`)
  }
  if (impresaIn.apprendisti.length >= apprendistiMassimi()) {
    throw new Error(`Massimo ${apprendistiMassimi()} apprendisti`)
  }
  const impresa = svuotaDati(impresaIn)
  impresa.apprendisti.push({ id: nuovoId('ap'), tipo })
  impresa.storico.push({
    id: nuovoId('ev'),
    mese: impresa.meseCorrente,
    tipo: 'altro',
    testo: `Aggiunto un apprendista ${tipo}: ${regolamento.apprendisti.costoMensile[tipo]} ${regolamento.valuta}/mese`,
  })
  return { impresa, avvisi: [] }
}

export function rimuoviApprendista(impresaIn: Impresa, id: string): EsitoAzione {
  controllaAttiva(impresaIn)
  const impresa = svuotaDati(impresaIn)
  if (!impresa.apprendisti.some((a) => a.id === id)) throw new Error('Apprendista non trovato')
  impresa.apprendisti = impresa.apprendisti.filter((a) => a.id !== id)
  return { impresa, avvisi: [] }
}

/** Scelta del beneficio del Livello 2: materie prime o tempo di crafting. */
export function impostaSceltaL2(impresaIn: Impresa, scelta: 'materie' | 'tempo' | null): EsitoAzione {
  controllaAttiva(impresaIn)
  if (scelta !== null && scelta !== 'materie' && scelta !== 'tempo') throw new Error('Beneficio del Livello 2 non valido')
  if (impresaIn.livello < 2) throw new Error('Il beneficio si sceglie dal Livello 2')
  const impresa = svuotaDati(impresaIn)
  impresa.sceltaBeneficioL2 = scelta
  return { impresa, avvisi: [] }
}

// --- Funzioni solo per il master ---

export function impostaApprovazioneCamera(impresaIn: Impresa, approvata: boolean): EsitoAzione {
  const impresa = svuotaDati(impresaIn)
  if (impresa.approvazioneCamera === approvata) return { impresa, avvisi: [] }
  impresa.approvazioneCamera = approvata
  impresa.storico.push({
    id: nuovoId('ev'),
    mese: impresa.meseCorrente,
    tipo: 'altro',
    testo: approvata ? 'Approvazione della Camera confermata dal master' : 'Approvazione della Camera revocata dal master',
  })
  return { impresa, avvisi: [] }
}

export function impostaProduzioneFerma(impresaIn: Impresa, ferma: boolean): EsitoAzione {
  const impresa = svuotaDati(impresaIn)
  if (impresa.produzioneFerma === ferma) return { impresa, avvisi: [] }
  impresa.produzioneFerma = ferma
  impresa.storico.push({
    id: nuovoId('ev'),
    mese: impresa.meseCorrente,
    tipo: 'altro',
    testo: ferma ? 'Produzione ferma in questo mese (impostazione del master)' : 'Produzione di nuovo attiva (impostazione del master)',
  })
  return { impresa, avvisi: [] }
}

export const CAMPI_CORREZIONE = ['cassa', 'riserva', 'tassaAccantonata', 'bonusCompetenza'] as const
export type CampoCorrezione = (typeof CAMPI_CORREZIONE)[number]

export function nuovoValoreCorrezione(prima: number, delta: number, campo: CampoCorrezione): number {
  return campo === 'bonusCompetenza' ? Math.max(0, Math.trunc(prima + delta)) : arrotonda(prima + delta)
}

/** Correzione manuale del master su cassa, riserva, tassa o Bonus Competenza. Resta nello storico. */
export function correzioneMaster(impresaIn: Impresa, campo: CampoCorrezione, delta: number, motivo: string): EsitoAzione {
  if (!(CAMPI_CORREZIONE as readonly string[]).includes(campo)) throw new Error('Campo da correggere non valido')
  if (!Number.isFinite(delta) || delta === 0) throw new Error('Inserisci una variazione diversa da zero')
  const motivoPulito = motivo.trim()
  if (motivoPulito === '') throw new Error('Scrivi il motivo della correzione: finisce nello storico')
  if (campo === 'bonusCompetenza' && nuovoValoreCorrezione(impresaIn[campo], delta, campo) === impresaIn[campo]) {
    throw new Error('Il Bonus Competenza non può scendere sotto zero')
  }
  const impresa = svuotaDati(impresaIn)
  const prima = impresa[campo]
  const dopo = nuovoValoreCorrezione(prima, delta, campo)
  impresa[campo] = dopo
  impresa.storico.push({
    id: nuovoId('ev'),
    mese: impresa.meseCorrente,
    tipo: 'correzione',
    testo: `Correzione del master (${campo}): da ${prima} a ${dopo}. Motivo: ${motivoPulito}`,
    importo: arrotonda(dopo - prima),
  })
  return { impresa, avvisi: [`Correzione applicata: ${campo} da ${prima} a ${dopo}`] }
}

/** Registra nello storico dell'Impresa un annullamento della chiusura fatta dal master. */
export function eventoAnnullamento(impresaIn: Impresa, mese: number, motivo: string): Impresa {
  const impresa = svuotaDati(impresaIn)
  impresa.storico.push({
    id: nuovoId('ev'),
    mese: impresa.meseCorrente,
    tipo: 'correzione',
    testo: `Chiusura del mese ${mese} annullata dal master: si torna al mese ${mese}.${motivo ? ` Motivo: ${motivo}` : ''}`,
  })
  return impresa
}

// --- Dispatcher delle azioni dei giocatori ---

export function applicaAzione(impresa: Impresa, tipo: string, dati: Record<string, unknown> = {}): EsitoAzione {
  const d = dati ?? {}
  controllaAttiva(impresa)
  switch (tipo) {
    case 'rilasciaPatente':
      return rilasciaPatente(impresa, testo(d.socioId, 'socio'), patente(d.sigla))
    case 'rinnovaPatente':
      return rinnovaPatente(impresa, testo(d.socioId, 'socio'), patente(d.sigla))
    case 'annullaRinnovoPatente':
      return annullaRinnovoPatente(impresa, testo(d.socioId, 'socio'), patente(d.sigla))
    case 'cambiaRuolo':
      return {
        impresa: cambiaRuolo(impresa, testo(d.socioId, 'socio'), ruolo(d.ruolo)),
        avvisi: [],
      }
    case 'aggiungiSocio': {
      const r = aggiungiSocio(
        impresa,
        {
          nome: testo(d.nome, 'nome del socio'),
          mestiere: typeof d.mestiere === 'string' ? d.mestiere : '',
          livelloMestiere: d.livelloMestiere === undefined ? 1 : numero(d.livelloMestiere, 'livello di mestiere'),
          ruolo: ruolo(d.ruolo),
        },
        numero(d.votiFavorevoli ?? 0, 'voti favorevoli'),
      )
      return r
    }
    case 'rimuoviSocio': {
      const motivo = d.motivo === 'voto' ? 'voto' : 'dimissioni'
      const r = rimuoviSocio(impresa, testo(d.socioId, 'socio'), motivo, numero(d.votiFavorevoli ?? 0, 'voti favorevoli'))
      return { impresa: r.impresa, avvisi: r.avvisi }
    }
    case 'attivaContratto':
      return attivaContratto(impresa, patente(d.sigla), testo(d.socioId, 'socio'))
    case 'subentraContratto':
      return subentraContratto(impresa, testo(d.contrattoId, 'contratto'), testo(d.socioId, 'socio'))
    case 'chiudiContratto':
      return chiudiContratto(impresa, testo(d.contrattoId, 'contratto'))
    case 'impostaOrto':
      return impostaOrto(impresa, booleano(d.attivo, 'orto'))
    case 'aggiungiAffitto':
      return aggiungiAffitto(impresa, testo(d.nome, 'nome della struttura'), numero(d.valoreStruttura, 'valore della struttura'), numero(d.percentuale, 'percentuale'))
    case 'rimuoviAffitto':
      return rimuoviAffitto(impresa, testo(d.id, 'affitto'))
    case 'aggiungiDipendente':
      return aggiungiDipendente(impresa)
    case 'rimuoviDipendente':
      return rimuoviDipendente(impresa)
    case 'aggiungiApprendista':
      return aggiungiApprendista(impresa, (d.tipo === 'PNG' || d.tipo === 'PG' ? d.tipo : '') as TipoApprendista)
    case 'rimuoviApprendista':
      return rimuoviApprendista(impresa, testo(d.id, 'apprendista'))
    case 'eseguiUpgrade': {
      const r = eseguiUpgrade(impresa)
      return { impresa: r.impresa, avvisi: r.avvisi }
    }
    case 'impostaSceltaL2':
      return impostaSceltaL2(impresa, (d.scelta === 'materie' || d.scelta === 'tempo' ? d.scelta : null) as 'materie' | 'tempo' | null)
    case 'chiudiMese': {
      const entrate = leggiVoci(d.entrate, 'entrate')
      const spese = leggiVoci(d.spese, 'spese')
      const note = typeof d.note === 'string' ? d.note.slice(0, 2000) : ''
      const r = chiudiMese(impresa, entrate, spese, note)
      return { impresa: r.impresa, avvisi: r.risultato.avvisi, risultato: r.risultato }
    }
    default:
      throw new Error(`Azione sconosciuta: ${tipo}`)
  }
}

function leggiVoci(valore: unknown, nome: string): { voce: string; importo: number; riferimento?: { tipo: 'sanzione' | 'manutenzione'; id: string } }[] {
  if (!Array.isArray(valore)) throw new Error(`Le ${nome} del mese non sono valide`)
  if (valore.length > 100) throw new Error(`Troppe voci nelle ${nome}`)
  return valore.map((v) => {
    const voce = (v ?? {}) as Record<string, unknown>
    const importo = Number(voce.importo)
    if (!Number.isFinite(importo)) throw new Error(`Importo non valido nelle ${nome}`)
    const out: { voce: string; importo: number; riferimento?: { tipo: 'sanzione' | 'manutenzione'; id: string } } = {
      voce: typeof voce.voce === 'string' && voce.voce.trim() ? voce.voce.trim().slice(0, 200) : nome === 'entrate' ? 'Entrata' : 'Spesa',
      importo: arrotonda(importo),
    }
    const rif = voce.riferimento as { tipo?: unknown; id?: unknown } | undefined
    if (rif && (rif.tipo === 'sanzione' || rif.tipo === 'manutenzione') && typeof rif.id === 'string') {
      out.riferimento = { tipo: rif.tipo, id: rif.id }
    }
    return out
  })
}


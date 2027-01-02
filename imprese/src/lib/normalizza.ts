import type { Alleanza, Impresa, JointVenture, StatoDb } from './tipi'
import { livelloMassimo } from './requisiti'
import { normalizzaOrti, nuovoId, regolamento } from './util'

/** Ripulisce un'Impresa arrivata da un file JSON o dal backup: accetta solo campi noti. */
export function normalizzaImpresa(grezza: unknown): Impresa {
  const i = (grezza ?? {}) as Partial<Impresa>
  if (typeof i.nome !== 'string' || i.nome.trim() === '') throw new Error("File JSON non valido: un'Impresa non ha il nome")
  return {
    id: typeof i.id === 'string' && i.id ? i.id : nuovoId('im'),
    versione: Math.max(1, Math.trunc(numero(i.versione, 1))),
    nome: i.nome,
    settore: typeof i.settore === 'string' ? i.settore : '',
    livello: Math.min(livelloMassimo(), Math.max(1, Math.trunc(numero(i.livello, 1)))),
    meseFondazione: Math.max(1, Math.trunc(numero(i.meseFondazione, 1))),
    meseCorrente: Math.max(1, Math.trunc(numero(i.meseCorrente, 1))),
    cassa: numero(i.cassa),
    riserva: numero(i.riserva),
    tassaAccantonata: numero(i.tassaAccantonata),
    bonusCompetenza: Math.max(0, Math.trunc(numero(i.bonusCompetenza))),
    soci: Array.isArray(i.soci)
      ? i.soci.map((s) => ({
          ...s,
          livelloMestiere: Math.min(
            regolamento.mestieri.livelloMassimo,
            Math.max(1, Math.trunc(Number(s.livelloMestiere)) || 1),
          ),
        }))
      : [],
    contratti: Array.isArray(i.contratti) ? i.contratti : [],
    orto: normalizzaOrti(i.orto),
    affitti: Array.isArray(i.affitti) ? i.affitti : [],
    dipendenti: Array.isArray(i.dipendenti) ? i.dipendenti : [],
    apprendisti: Array.isArray(i.apprendisti) ? i.apprendisti : [],
    sceltaBeneficioL2: i.sceltaBeneficioL2 === 'materie' || i.sceltaBeneficioL2 === 'tempo' ? i.sceltaBeneficioL2 : null,
    approvazioneCamera: !!i.approvazioneCamera,
    produzioneFerma: !!i.produzioneFerma,
    sanzioni: Array.isArray(i.sanzioni) ? i.sanzioni : [],
    scadenze: Array.isArray(i.scadenze) ? i.scadenze : [],
    chiusure: Array.isArray(i.chiusure) ? i.chiusure : [],
    storico: Array.isArray(i.storico) ? i.storico : [],
    stato: i.stato === 'sciolta' ? 'sciolta' : 'attiva',
    meseRimedio: i.meseRimedio === null || i.meseRimedio === undefined ? null : numero(i.meseRimedio),
  }
}

function numero(valore: unknown, predefinito = 0): number {
  const n = Number(valore)
  return Number.isFinite(n) ? n : predefinito
}

function statoVuoto(): StatoDb {
  return { versione: 1, imprese: [], alleanze: [], jointVenture: [] }
}

/** Accetta il formato completo, una sola Impresa ({ impresa }) o un elenco di Imprese. */
export function normalizzaDb(grezzo: unknown): StatoDb {
  if (!grezzo || typeof grezzo !== 'object') throw new Error('File JSON non valido')
  const d = grezzo as Partial<StatoDb> & { impresa?: unknown }
  if (d.impresa) return { ...statoVuoto(), imprese: [normalizzaImpresa(d.impresa)] }
  if (!Array.isArray(d.imprese)) throw new Error("File JSON non valido: manca l'elenco delle Imprese")
  return {
    versione: 1,
    imprese: d.imprese.map(normalizzaImpresa),
    alleanze: Array.isArray(d.alleanze) ? (d.alleanze as Alleanza[]) : [],
    jointVenture: Array.isArray(d.jointVenture) ? (d.jointVenture as JointVenture[]) : [],
  }
}

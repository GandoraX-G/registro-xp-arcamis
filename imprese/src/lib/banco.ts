import { arrotonda, formattaPercentuale, regolamento } from './util'
import { contrattiAttivi } from './contratti'
import type { Impresa } from './tipi'

export function materialiMassimi(livello: number): number {
  const m = regolamento.banco.materialiMassimiPerLivello as Record<string, number>
  return m[String(livello)] ?? 0
}

/** Guadagno massimo mensile del Banco: materiali massimi del Livello con il ricarico più alto. */
export function guadagnoMassimo(livello: number): number {
  const ricaricoMassimo = Math.max(...regolamento.banco.regoleRicarico.map((f) => f.ricarico))
  return arrotonda(materialiMassimi(livello) * ricaricoMassimo)
}

export interface Ricarico {
  ricarico: number
  etichetta: string
}

/** Ricarico del Lavoro al Banco in base al totale del tiro di 1d20 + Bonus Competenza. */
export function ricaricoPerTiro(tiro: number): Ricarico {
  const t = Math.floor(Number.isFinite(tiro) ? tiro : 0)
  for (const fascia of regolamento.banco.regoleRicarico) {
    const minimo = fascia.min ?? 0
    const massimo = fascia.max
    if (t >= minimo && (massimo === null || t <= massimo)) {
      return { ricarico: fascia.ricarico, etichetta: formattaPercentuale(fascia.ricarico) }
    }
  }
  return { ricarico: 0, etichetta: formattaPercentuale(0) }
}

export interface VerificaBanco {
  consentito: boolean
  motivo: string
}

export function verificaBanco(impresa: Impresa, mese: number): VerificaBanco {
  if (impresa.stato !== 'attiva') return { consentito: false, motivo: "L'Impresa è sciolta" }
  if (impresa.produzioneFerma) {
    return { consentito: false, motivo: 'Produzione ferma in questo mese: il Lavoro al Banco è vietato' }
  }
  const attivi = contrattiAttivi(impresa, mese)
  if (attivi.length > 0) {
    return { consentito: false, motivo: 'Ci sono contratti attivi in questo mese: il Lavoro al Banco vale solo nei mesi senza contratti attivi' }
  }
  return { consentito: true, motivo: 'Nessun contratto attivo: Lavoro al Banco consentito' }
}

export interface EsitoBanco {
  ok: boolean
  errore: string | null
  ricarico: number
  etichettaRicarico: string
  costo: number
  incasso: number
  guadagno: number
}

/**
 * Lavoro al Banco: materiali (costo, va nelle Spese) e tiro di 1d20 + Bonus Competenza.
 * Fatturato = materiali + ricarico. Materiali massimi per Livello; il ricarico dipende dal tiro.
 */
export function calcolaBanco(impresa: Impresa, mese: number, materialiInput: number, tiroInput: number): EsitoBanco {
  const materiali = arrotonda(Number.isFinite(materialiInput) ? materialiInput : 0)
  const r = ricaricoPerTiro(tiroInput)
  const esito: EsitoBanco = {
    ok: false,
    errore: null,
    ricarico: r.ricarico,
    etichettaRicarico: r.etichetta,
    costo: materiali,
    incasso: 0,
    guadagno: 0,
  }
  const verifica = verificaBanco(impresa, mese)
  if (!verifica.consentito) {
    esito.errore = verifica.motivo
    return esito
  }
  const massimo = materialiMassimi(impresa.livello)
  if (materiali <= 0) {
    esito.errore = 'Inserisci i materiali usati (maggiore di zero)'
    return esito
  }
  if (materiali > massimo) {
    esito.errore = `Al Livello ${impresa.livello} puoi usare al massimo ${massimo} ${regolamento.valuta} di materiali`
    return esito
  }
  if (!Number.isFinite(tiroInput) || tiroInput < 0) {
    esito.errore = 'Inserisci il totale del tiro (0 o più)'
    return esito
  }
  esito.incasso = arrotonda(materiali * (1 + r.ricarico))
  esito.guadagno = arrotonda(esito.incasso - materiali)
  esito.ok = true
  return esito
}

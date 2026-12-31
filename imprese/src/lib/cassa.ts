import { arrotonda } from './util'
import type { Impresa } from './tipi'

export interface RiepilogoCassa {
  cassa: number
  riserva: number
  tassaAccantonata: number
  /** Cassa più Fondo di Riserva: quanto l'Impresa può spendere o usare per le perdite. */
  disponibile: number
}

export interface MovimentoCassa {
  mese: number
  descrizione: string
  /** Positivo = soldi in cassa, negativo = soldi usciti dalla cassa. */
  importo: number
  origine: 'chiusura' | 'evento'
}

export function riepilogoCassa(impresa: Impresa): RiepilogoCassa {
  return {
    cassa: impresa.cassa,
    riserva: impresa.riserva,
    tassaAccantonata: impresa.tassaAccantonata,
    disponibile: arrotonda(impresa.cassa + impresa.riserva),
  }
}

/**
 * Movimenti di cassa dell'Impresa, dal più recente.
 * Le chiusure mensili contano per la variazione reale della cassa (utile netto o perdita coperta dalla cassa).
 * Gli altri movimenti vengono dallo storico: investimenti, patenti, uscite dei soci, sanzioni, correzioni del master.
 */
export function movimentiCassa(impresa: Impresa): MovimentoCassa[] {
  const movimenti: MovimentoCassa[] = []

  for (const c of impresa.chiusure) {
    const daCassa = c.base >= 0 ? c.utileNetto : -arrotonda(c.coperturaPerdita?.cassa ?? 0)
    movimenti.push({
      mese: c.mese,
      descrizione: c.base >= 0 ? `Chiusura mese ${c.mese}: utile netto` : `Chiusura mese ${c.mese}: perdita coperta dalla cassa`,
      importo: daCassa,
      origine: 'chiusura',
    })
  }

  for (const e of impresa.storico) {
    if (e.tipo === 'chiusura') continue
    if (e.importo === undefined || e.importo === 0) continue
    movimenti.push({ mese: e.mese, descrizione: e.testo, importo: e.importo, origine: 'evento' })
  }

  return movimenti.sort((a, b) => b.mese - a.mese)
}

export function totaliMovimenti(movimenti: MovimentoCassa[]): { entrate: number; uscite: number } {
  let entrate = 0
  let uscite = 0
  for (const m of movimenti) {
    if (m.importo >= 0) entrate += m.importo
    else uscite += -m.importo
  }
  return { entrate: arrotonda(entrate), uscite: arrotonda(uscite) }
}

import { nuovoId, regolamento } from './util'
import { datiLivello } from './requisiti'
import type { Impresa, Scadenza } from './tipi'

export function importoManutenzione(impresa: Impresa): number {
  return datiLivello(impresa.livello).manutenzione
}

/** Scadenze di manutenzione non pagate, già scadute o in scadenza nel mese indicato. */
export function manutenzioniDaPagare(impresa: Impresa, mese: number): Scadenza[] {
  return impresa.scadenze.filter((s) => s.tipo === 'manutenzione' && !s.pagata && s.meseScadenza <= mese)
}

export function prossimaManutenzione(impresa: Impresa): Scadenza | null {
  const aperte = impresa.scadenze
    .filter((s) => s.tipo === 'manutenzione' && !s.pagata)
    .sort((a, b) => a.meseScadenza - b.meseScadenza)
  return aperte[0] ?? null
}

/** La manutenzione scade ogni 36 mesi di gioco dalla fondazione, con l'importo del Livello attuale. */
export function nuovaScadenzaManutenzione(livello: number, meseScadenza: number): Scadenza {
  return {
    id: nuovoId('sc'),
    tipo: 'manutenzione',
    meseScadenza,
    importo: datiLivello(livello).manutenzione,
    pagata: false,
  }
}

/** Il versamento della Tassa Camera avviene ogni 3 mesi di gioco dalla fondazione. */
export function isMeseVersamentoTassa(impresa: Impresa, mese: number): boolean {
  const trimestre = regolamento.tempo.mesiTrimestreTassa
  return (mese - impresa.meseFondazione + 1) % trimestre === 0
}

export function prossimoVersamentoTassa(impresa: Impresa): number {
  const trimestre = regolamento.tempo.mesiTrimestreTassa
  const blocco = Math.ceil((impresa.meseCorrente - impresa.meseFondazione + 1) / trimestre)
  return impresa.meseFondazione - 1 + blocco * trimestre
}

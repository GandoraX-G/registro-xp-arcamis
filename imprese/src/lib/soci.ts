import { arrotonda, clona, nuovoId, regolamento } from './util'
import type { Impresa, Ruolo, Socio } from './tipi'

/** Voti favorevoli necessari: almeno 2/3 dei soci, per eccesso. */
export function votiNecessari(numeroSoci: number): number {
  const { numeratore, denominatore } = regolamento.soci.quorumVoto
  if (numeroSoci <= 0) return 0
  return Math.ceil((numeroSoci * numeratore) / denominatore)
}

export function votoValido(numeroSoci: number, votiFavorevoli: number): boolean {
  return votiFavorevoli >= votiNecessari(numeroSoci)
}

/** Chi esce riceve la sua parte uguale della cassa; Riserva e sede restano all'Impresa. */
export function parteCassaUscita(cassa: number, numeroSoci: number): number {
  if (numeroSoci <= 0) return 0
  return arrotonda(Math.max(0, cassa) / numeroSoci)
}

export interface NuovoSocio {
  nome: string
  mestiere: string
  livelloMestiere: number
  ruolo: Ruolo
}

export function aggiungiSocio(
  impresa: Impresa,
  nuovo: NuovoSocio,
  votiFavorevoli: number,
): { impresa: Impresa; avvisi: string[] } {
  if (impresa.stato !== 'attiva') throw new Error("L'Impresa è sciolta")
  if (nuovo.nome.trim().length === 0) throw new Error('Manca il nome del socio')
  const necessari = votiNecessari(impresa.soci.length)
  if (!votoValido(impresa.soci.length, votiFavorevoli)) {
    throw new Error(`Voto insufficiente: servono ${necessari} voti favorevoli su ${impresa.soci.length} soci`)
  }
  const copia = clona(impresa)
  const socio: Socio = {
    id: nuovoId('so'),
    nome: nuovo.nome.trim(),
    mestiere: nuovo.mestiere.trim(),
    livelloMestiere: Math.min(regolamento.mestieri.livelloMassimo, Math.max(1, Math.trunc(nuovo.livelloMestiere) || 1)),
    ruolo: nuovo.ruolo,
    patenti: [],
  }
  copia.soci.push(socio)
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'socio',
    testo: `Ingresso di ${socio.nome} (${socio.mestiere}, livello ${socio.livelloMestiere}) con voto ${votiFavorevoli}/${impresa.soci.length} (servivano ${necessari}). Le patenti si rilasciano dalla sezione Licenze`,
  })
  return { impresa: copia, avvisi: [] }
}

export interface EsitoUscita {
  impresa: Impresa
  rimborso: number
  avvisi: string[]
}

/**
 * Uscita di un socio. Con 'dimissioni' non serve voto; con 'voto' servono 2/3 dei soci.
 */
export function rimuoviSocio(
  impresa: Impresa,
  socioId: string,
  motivo: 'dimissioni' | 'voto',
  votiFavorevoli = 0,
): EsitoUscita {
  const copia = clona(impresa)
  const socio = copia.soci.find((s) => s.id === socioId)
  if (!socio) throw new Error('Socio non trovato')
  const numeroSoci = copia.soci.length
  if (motivo === 'voto') {
    const necessari = votiNecessari(numeroSoci)
    if (!votoValido(numeroSoci, votiFavorevoli)) {
      throw new Error(`Voto insufficiente: servono ${necessari} voti favorevoli su ${numeroSoci} soci`)
    }
  }
  const rimborso = parteCassaUscita(copia.cassa, numeroSoci)
  copia.cassa = arrotonda(copia.cassa - rimborso)
  copia.soci = copia.soci.filter((s) => s.id !== socioId)
  for (const contratto of copia.contratti) {
    if (contratto.socioId === socioId) contratto.socioId = null
  }
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'socio',
    testo: `Uscita di ${socio.nome} (${motivo === 'dimissioni' ? 'dimissioni' : 'voto dei soci'}): riceve la sua parte di cassa, ${rimborso} ${regolamento.valuta}. Riserva e sede restano all'Impresa`,
    importo: -rimborso,
  })
  return {
    impresa: copia,
    rimborso,
    avvisi: [`${socio.nome} esce: quota di cassa ${rimborso} ${regolamento.valuta}. I suoi contratti diventano scoperti`],
  }
}

export function cambiaRuolo(impresa: Impresa, socioId: string, ruolo: Ruolo): Impresa {
  const copia = clona(impresa)
  const socio = copia.soci.find((s) => s.id === socioId)
  if (!socio) throw new Error('Socio non trovato')
  socio.ruolo = ruolo
  return copia
}

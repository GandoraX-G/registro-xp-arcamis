import { arrotonda, clona, nuovoId, regolamento } from './util'
import type { Impresa, Patente, Sigla, Socio } from './tipi'

export function datiPatente(sigla: Sigla) {
  const p = regolamento.patenti.find((x) => x.sigla === sigla)
  if (!p) throw new Error(`Patente sconosciuta: ${sigla}`)
  return p
}

export function siglePatenti(): Sigla[] {
  return regolamento.patenti.map((p) => p.sigla as Sigla)
}

/** La patente vale per i 36 mesi successivi al rilascio (rilasciataMese <= mese < scadenzaMese). */
export function patenteValida(patente: Patente, mese: number): boolean {
  return mese < patente.scadenzaMese
}

export function patenteDelSocio(socio: Socio, sigla: Sigla): Patente | undefined {
  return socio.patenti.find((p) => p.sigla === sigla)
}

export function patenteValidaDelSocio(socio: Socio, sigla: Sigla, mese: number): boolean {
  const p = patenteDelSocio(socio, sigla)
  return !!p && patenteValida(p, mese)
}

/** Costo della patente per l'Impresa: dal Livello 3 c'è lo sconto del 10% sulle licenze dei soci. */
export function costoPatente(impresa: Impresa, sigla: Sigla): number {
  const base = datiPatente(sigla).costo
  const sconto = impresa.livello >= 3 ? regolamento.patentiComuni.scontoLicenzeLivello3 : 0
  return arrotonda(base * (1 - sconto))
}

export function creaPatente(sigla: Sigla, meseRilascio: number, scadenzaMese?: number): Patente {
  return {
    sigla,
    rilasciataMese: meseRilascio,
    scadenzaMese: scadenzaMese ?? meseRilascio + regolamento.tempo.patenteDurataMesi,
  }
}

export interface ScadenzaPatente {
  socio: Socio
  patente: Patente
  mesiRimanenti: number
  scaduta: boolean
  inAvviso: boolean
}

export function scadenzePatenti(impresa: Impresa, mese: number): ScadenzaPatente[] {
  const out: ScadenzaPatente[] = []
  for (const socio of impresa.soci) {
    for (const patente of socio.patenti) {
      const mesiRimanenti = patente.scadenzaMese - mese
      out.push({
        socio,
        patente,
        mesiRimanenti,
        scaduta: mesiRimanenti <= 0,
        inAvviso: mesiRimanenti > 0 && mesiRimanenti <= regolamento.tempo.avvisoPatenteMesi,
      })
    }
  }
  return out.sort((a, b) => a.mesiRimanenti - b.mesiRimanenti)
}

export function avvisiPatenti(impresa: Impresa, mese: number): ScadenzaPatente[] {
  return scadenzePatenti(impresa, mese).filter((s) => s.scaduta || s.inAvviso)
}

export interface EsitoPatente {
  impresa: Impresa
  costo: number
  avvisi: string[]
}

/** Rilascio di una patente nuova a un socio. Il costo si paga subito dalla cassa. */
export function rilasciaPatente(impresa: Impresa, socioId: string, sigla: Sigla): EsitoPatente {
  const copia = clona(impresa)
  const socio = copia.soci.find((s) => s.id === socioId)
  if (!socio) throw new Error('Socio non trovato')
  const dati = datiPatente(sigla)
  if (socio.patenti.some((p) => p.sigla === sigla && patenteValida(p, copia.meseCorrente))) {
    throw new Error(`${socio.nome} ha già una patente ${sigla} valida: usa il rinnovo`)
  }
  if (dati.mestiereMinimo > 0 && socio.livelloMestiere < dati.mestiereMinimo) {
    throw new Error(
      `La patente ${sigla} (${dati.nome}) richiede un mestiere di livello ${dati.mestiereMinimo}+ (ora ${socio.livelloMestiere})`,
    )
  }
  socio.patenti = socio.patenti.filter((p) => p.sigla !== sigla)
  const nuova = creaPatente(sigla, copia.meseCorrente)
  socio.patenti.push(nuova)
  const costo = costoPatente(copia, sigla)
  copia.cassa = arrotonda(copia.cassa - costo)
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'patente',
    testo: `Rilascio patente ${sigla} (${dati.nome}) a ${socio.nome}, valida fino al mese ${nuova.scadenzaMese}: -${costo} ${regolamento.valuta}`,
    importo: -costo,
  })
  const avvisi: string[] = []
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo il pagamento della patente: ${copia.cassa} ${regolamento.valuta}`)
  return { impresa: copia, costo, avvisi }
}

/**
 * Il master imposta le patenti di un socio: quelle già possedute restano con le loro date,
 * quelle nuove partono dal mese corrente, quelle tolte vengono rimosse. Nessun costo per la cassa.
 */
export function impostaPatentiMaster(
  impresa: Impresa,
  socioId: string,
  sigleGrezze: string[],
): { impresa: Impresa; avvisi: string[] } {
  const copia = clona(impresa)
  const socio = copia.soci.find((s) => s.id === socioId)
  if (!socio) throw new Error('Socio non trovato')
  const ammesse = siglePatenti()
  const richieste = [...new Set(sigleGrezze)].filter((s) => s.trim().length > 0)
  for (const sigla of richieste) {
    if (!ammesse.includes(sigla as Sigla)) throw new Error(`Patente sconosciuta: ${sigla}`)
  }
  const prima = socio.patenti.map((p) => p.sigla).sort()
  const esistenti = new Map(socio.patenti.map((p) => [p.sigla, p]))
  socio.patenti = (richieste as Sigla[]).map((sigla) => esistenti.get(sigla) ?? creaPatente(sigla, copia.meseCorrente))
  const dopo = socio.patenti.map((p) => p.sigla).sort()
  const avvisi: string[] = []
  if (prima.join(',') !== dopo.join(',')) {
    copia.storico.push({
      id: nuovoId('ev'),
      mese: copia.meseCorrente,
      tipo: 'patente',
      testo: `Patenti di ${socio.nome} modificate dal master: ${dopo.length ? dopo.join(', ') : 'nessuna'} (prima: ${prima.length ? prima.join(', ') : 'nessuna'})`,
    })
    avvisi.push(`Patenti di ${socio.nome} aggiornate dal master. Nessun costo addebitato alla cassa.`)
  } else {
    avvisi.push(`Le patenti di ${socio.nome} non sono cambiate.`)
  }
  return { impresa: copia, avvisi }
}

/** Rinnovo: costa quanto la patente. Se la patente è ancora valida, aggiunge 36 mesi alla scadenza. */
export function rinnovaPatente(impresa: Impresa, socioId: string, sigla: Sigla): EsitoPatente {
  const copia = clona(impresa)
  const socio = copia.soci.find((s) => s.id === socioId)
  if (!socio) throw new Error('Socio non trovato')
  const patente = socio.patenti.find((p) => p.sigla === sigla)
  if (!patente) throw new Error(`${socio.nome} non ha la patente ${sigla}: prima serve il rilascio`)
  const dati = datiPatente(sigla)
  if (dati.mestiereMinimo > 0 && socio.livelloMestiere < dati.mestiereMinimo) {
    throw new Error(`La patente ${sigla} (${dati.nome}) richiede un mestiere di livello ${dati.mestiereMinimo}+`)
  }
  const mese = copia.meseCorrente
  const base = Math.max(patente.scadenzaMese, mese)
  patente.scadenzaMese = base + regolamento.tempo.patenteDurataMesi
  const costo = costoPatente(copia, sigla)
  copia.cassa = arrotonda(copia.cassa - costo)
  copia.storico.push({
    id: nuovoId('ev'),
    mese,
    tipo: 'patente',
    testo: `Rinnovo patente ${sigla} (${dati.nome}) a ${socio.nome}, valida fino al mese ${patente.scadenzaMese}: -${costo} ${regolamento.valuta}`,
    importo: -costo,
  })
  const avvisi: string[] = []
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo il pagamento del rinnovo: ${copia.cassa} ${regolamento.valuta}`)
  return { impresa: copia, costo, avvisi }
}

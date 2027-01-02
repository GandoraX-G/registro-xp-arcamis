import { arrotonda, clona, formattaData, nuovoId, regolamento } from './util'
import { livelloMassimo } from './requisiti'
import type { Gravita, Impresa, Sanzione } from './tipi'

export function sospensioneGraveAttiva(impresa: Impresa, mese: number): boolean {
  const durata = regolamento.sanzioni.grave.sospensioneMesi
  return impresa.sanzioni.some(
    (s) =>
      s.gravita === 'grave' &&
      s.meseInizioSospensione !== null &&
      mese >= s.meseInizioSospensione &&
      (mese < s.meseInizioSospensione + durata || !s.regolarizzata),
  )
}

/** Da Grave in su i soci sono segnalati alla Camera. */
export function segnalatoAllaCamera(impresa: Impresa): boolean {
  return impresa.sanzioni.some((s) => s.gravita === 'grave' || s.gravita === 'gravissima')
}

export function multaSanzione(sanzione: Sanzione): number {
  if (sanzione.multaPagata) return 0
  if (sanzione.gravita === 'lieve') return regolamento.sanzioni.lieve.multa
  if (sanzione.gravita === 'grave') return regolamento.sanzioni.grave.multa
  return 0
}

export function multeDaPagare(impresa: Impresa): Sanzione[] {
  return impresa.sanzioni.filter((s) => multaSanzione(s) > 0)
}

export function sanzioniAperte(impresa: Impresa): Sanzione[] {
  return impresa.sanzioni.filter((s) => !s.regolarizzata && s.gravita !== 'gravissima')
}

const GIORNO_MS = 24 * 60 * 60 * 1000

export interface TermineSanzioneLieve {
  dataScadenza: Date
  giorniRimasti: number
  scaduta: boolean
}

/** Termine reale dei giorni di regolarizzazione di una sanzione Lieve. */
export function termineSanzioneLieve(sanzione: Sanzione, adesso: Date = new Date()): TermineSanzioneLieve | null {
  if (sanzione.gravita !== 'lieve' || !sanzione.dataScadenza) return null
  const scadenza = new Date(sanzione.dataScadenza)
  if (Number.isNaN(scadenza.getTime())) return null
  const restante = scadenza.getTime() - adesso.getTime()
  const scaduta = restante <= 0
  return {
    dataScadenza: scadenza,
    giorniRimasti: scaduta ? 0 : Math.ceil(restante / GIORNO_MS),
    scaduta,
  }
}

export function testoTermineLieve(termine: TermineSanzioneLieve): string {
  if (termine.scaduta) return 'termine scaduto'
  return `${termine.giorniRimasti} ${termine.giorniRimasti === 1 ? 'giorno rimasto' : 'giorni rimasti'}`
}

/** Riga pronta per l'interfaccia: scadenza e giorni rimasti. */
export function descrizioneTermineLieve(sanzione: Sanzione, adesso: Date = new Date()): string | null {
  const termine = termineSanzioneLieve(sanzione, adesso)
  if (!termine) return null
  if (termine.scaduta) return `termine scaduto il ${formattaData(termine.dataScadenza)}`
  return `scade il ${formattaData(termine.dataScadenza)} · ${testoTermineLieve(termine)}`
}

export function etichettaGravita(gravita: Gravita): string {
  if (gravita === 'lieve') return 'Lieve'
  if (gravita === 'grave') return 'Grave'
  return 'Gravissima'
}

export function descrizioneGravita(gravita: Gravita): string {
  return regolamento.sanzioni[gravita].descrizione
}

export function esempiGravita(gravita: Gravita): string[] {
  return [...regolamento.sanzioni[gravita].esempi]
}

/** Il master assegna una sanzione. Gravissima: scioglimento, confisca della cassa, Sigillo Spezzato. */
export function assegnaSanzione(
  impresa: Impresa,
  gravita: Gravita,
  descrizione: string,
  adesso: Date = new Date(),
): { impresa: Impresa; avvisi: string[] } {
  if (impresa.stato !== 'attiva') throw new Error("L'Impresa è già sciolta")
  const mese = impresa.meseCorrente
  const copia = clona(impresa)
  const avvisi: string[] = []
  const descrizionePulita = descrizione.trim() || esempiGravita(gravita)[0]

  if (gravita === 'gravissima') {
    const confiscata = Math.max(0, copia.cassa)
    copia.cassa = 0
    copia.stato = 'sciolta'
    copia.meseRimedio = null
    if (copia.livello >= livelloMassimo()) copia.approvazioneCamera = false
    copia.sanzioni.push({
      id: nuovoId('sn'),
      gravita,
      descrizione: descrizionePulita,
      mese,
      regolarizzata: false,
      meseInizioSospensione: null,
      multaPagata: true,
    })
    copia.storico.push({
      id: nuovoId('ev'),
      mese,
      tipo: 'sanzione',
      testo: `Sanzione GRAVISSIMA (${descrizionePulita}): Impresa sciolta, cassa confiscata (${arrotonda(confiscata)} ${regolamento.valuta}), Sigillo Spezzato ai soci${copia.livello >= livelloMassimo() ? ', revoca approvazione della Camera' : ''}`,
      importo: -confiscata,
    })
    avvisi.push("Impresa sciolta: cassa confiscata e Sigillo Spezzato ai soci")
    return { impresa: copia, avvisi }
  }

  if (gravita === 'lieve') {
    const dataScadenza = new Date(
      adesso.getTime() + regolamento.sanzioni.lieve.giorniRegolarizzazione * GIORNO_MS,
    ).toISOString()
    copia.sanzioni.push({
      id: nuovoId('sn'),
      gravita,
      descrizione: descrizionePulita,
      mese,
      dataScadenza,
      regolarizzata: false,
      meseInizioSospensione: null,
      multaPagata: false,
    })
    copia.storico.push({
      id: nuovoId('ev'),
      mese,
      tipo: 'sanzione',
      testo: `Sanzione LIEVE (${descrizionePulita}): multa ${regolamento.sanzioni.lieve.multa} ${regolamento.valuta}. Regolarizzare entro ${regolamento.sanzioni.lieve.giorniRegolarizzazione} giorni (scadenza ${formattaData(dataScadenza)}), altrimenti il master la trasforma in Grave`,
    })
    avvisi.push(
      `Sanzione Lieve registrata: regolarizzare entro ${regolamento.sanzioni.lieve.giorniRegolarizzazione} giorni (scadenza ${formattaData(dataScadenza)})`,
    )
    return { impresa: copia, avvisi }
  }

  copia.sanzioni.push({
    id: nuovoId('sn'),
    gravita: 'grave',
    descrizione: descrizionePulita,
    mese,
    regolarizzata: false,
    meseInizioSospensione: mese,
    multaPagata: false,
  })
  copia.storico.push({
    id: nuovoId('ev'),
    mese,
    tipo: 'sanzione',
    testo: `Sanzione GRAVE (${descrizionePulita}): multa ${regolamento.sanzioni.grave.multa} ${regolamento.valuta}. Contratti e affitti fermi per ${regolamento.sanzioni.grave.sospensioneMesi} mesi e fino alla regolarizzazione. Il Lavoro al Banco resta consentito. Soci segnalati alla Camera`,
  })
  avvisi.push(
    `Sanzione Grave registrata: contratti e affitti fermi da subito per ${regolamento.sanzioni.grave.sospensioneMesi} mesi e fino alla regolarizzazione. Soci segnalati alla Camera`,
  )
  return { impresa: copia, avvisi }
}

/** Il master trasforma una sanzione Lieve non regolarizzata in Grave dopo i giorni previsti. */
export function trasformaSanzioneGrave(impresa: Impresa, sanzioneId: string): { impresa: Impresa; avvisi: string[] } {
  const copia = clona(impresa)
  const sanzione = copia.sanzioni.find((s) => s.id === sanzioneId)
  if (!sanzione) throw new Error('Sanzione non trovata')
  if (sanzione.gravita !== 'lieve') throw new Error('Solo una sanzione Lieve può diventare Grave')
  if (sanzione.regolarizzata) throw new Error('La sanzione è già stata regolarizzata')
  const mese = copia.meseCorrente
  sanzione.gravita = 'grave'
  sanzione.meseInizioSospensione = mese
  sanzione.multaPagata = false
  delete sanzione.dataScadenza
  const testo = `Sanzione Lieve non regolarizzata entro ${regolamento.sanzioni.lieve.giorniRegolarizzazione} giorni (${sanzione.descrizione}): diventa GRAVE. Multa ${regolamento.sanzioni.grave.multa} ${regolamento.valuta}, contratti e affitti fermi da subito per ${regolamento.sanzioni.grave.sospensioneMesi} mesi e fino alla regolarizzazione. Soci segnalati alla Camera`
  copia.storico.push({ id: nuovoId('ev'), mese, tipo: 'sanzione', testo })
  return { impresa: copia, avvisi: [testo] }
}

export function regolarizzaSanzione(impresa: Impresa, sanzioneId: string): { impresa: Impresa; avvisi: string[] } {
  const copia = clona(impresa)
  const sanzione = copia.sanzioni.find((s) => s.id === sanzioneId)
  if (!sanzione) throw new Error('Sanzione non trovata')
  if (sanzione.gravita === 'gravissima') throw new Error('Una sanzione Gravissima non si regolarizza')
  sanzione.regolarizzata = true
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'sanzione',
    testo: `Sanzione ${etichettaGravita(sanzione.gravita)} regolarizzata (${sanzione.descrizione})`,
  })
  const avvisi = ['Sanzione regolarizzata']
  if (sanzione.gravita === 'grave') avvisi.push('La sospensione di contratti e affitti è revocata dal mese corrente')
  return { impresa: copia, avvisi }
}

/** Segna la multa come pagata (di norma succede quando la voce compare nelle Spese della chiusura mese). */
export function segnaMultaPagata(impresa: Impresa, sanzioneId: string): Impresa {
  const copia = clona(impresa)
  const sanzione = copia.sanzioni.find((s) => s.id === sanzioneId)
  if (sanzione) sanzione.multaPagata = true
  return copia
}

import { arrotonda, clona, nuovoId, regolamento } from './util'
import { patenteValidaDelSocio } from './licenze'
import { sospensioneGraveAttiva } from './sanzioni'
import type { Contratto, Impresa, Sigla, Socio } from './tipi'

export function datiContratto(sigla: Sigla) {
  const c = regolamento.contratti.find((x) => x.sigla === sigla)
  if (!c) throw new Error(`Contratto sconosciuto: ${sigla}`)
  return c
}

/** Contratti massimi = Livello Impresa + Bonus Competenza del Responsabile. */
export function contrattiMassimi(impresa: Impresa): number {
  return impresa.livello + impresa.bonusCompetenza
}

export type StatoContratto = 'attivo' | 'scoperto' | 'patente-scaduta' | 'sospeso' | 'produzione-ferma'

export interface RigaContratto {
  contratto: Contratto
  dati: ReturnType<typeof datiContratto>
  socio: Socio | null
  stato: StatoContratto
  rendita: number
  motivo: string
}

export function statoContratto(impresa: Impresa, contratto: Contratto, mese: number): { stato: StatoContratto; motivo: string; socio: Socio | null } {
  const socio = contratto.socioId ? impresa.soci.find((s) => s.id === contratto.socioId) ?? null : null
  if (!socio) return { stato: 'scoperto', motivo: 'Nessun socio assegnato: un socio idoneo e libero può subentrare', socio: null }
  if (!patenteValidaDelSocio(socio, contratto.sigla, mese)) {
    return { stato: 'patente-scaduta', motivo: `${socio.nome}: patente ${contratto.sigla} scaduta o mancante`, socio }
  }
  if (sospensioneGraveAttiva(impresa, mese)) {
    return { stato: 'sospeso', motivo: 'Sospeso da sanzione Grave (contratti fermi)', socio }
  }
  if (impresa.produzioneFerma) {
    return { stato: 'produzione-ferma', motivo: 'Produzione ferma in questo mese: rendita zero', socio }
  }
  return { stato: 'attivo', motivo: 'Attivo', socio }
}

export function righeContratti(impresa: Impresa, mese: number): RigaContratto[] {
  return impresa.contratti.map((contratto) => {
    const dati = datiContratto(contratto.sigla)
    const s = statoContratto(impresa, contratto, mese)
    return {
      contratto,
      dati,
      socio: s.socio,
      stato: s.stato,
      motivo: s.motivo,
      rendita: s.stato === 'attivo' ? dati.rendita : 0,
    }
  })
}

/** Contratti che producono rendita: hanno un socio con patente valida e non sono sospesi né fermi. */
export function contrattiAttivi(impresa: Impresa, mese: number): Contratto[] {
  return righeContratti(impresa, mese)
    .filter((r) => r.stato === 'attivo')
    .map((r) => r.contratto)
}

export function totaliRendite(impresa: Impresa, mese: number): number {
  return arrotonda(righeContratti(impresa, mese).reduce((s, r) => s + r.rendita, 0))
}

export function socioLibero(impresa: Impresa, socioId: string, escludiContrattoId?: string): boolean {
  return !impresa.contratti.some((c) => c.socioId === socioId && c.id !== escludiContrattoId)
}

/** Attiva un nuovo Contratto di fornitura: serve un socio idoneo e libero, con la patente giusta. */
export function attivaContratto(impresa: Impresa, sigla: Sigla, socioId: string): { impresa: Impresa; avvisi: string[] } {
  if (impresa.stato !== 'attiva') throw new Error("L'Impresa è sciolta")
  const copia = clona(impresa)
  const socio = copia.soci.find((s) => s.id === socioId)
  if (!socio) throw new Error('Socio non trovato')
  if (!patenteValidaDelSocio(socio, sigla, copia.meseCorrente)) {
    throw new Error(`${socio.nome} non ha una patente ${sigla} valida`)
  }
  if (!socioLibero(copia, socioId)) throw new Error(`${socio.nome} gestisce già un contratto: uno per socio`)
  if (copia.contratti.length >= contrattiMassimi(copia)) {
    throw new Error(`Limite contratti raggiunto: Livello ${copia.livello} + Bonus Competenza ${copia.bonusCompetenza} = ${contrattiMassimi(copia)}`)
  }
  const dati = datiContratto(sigla)
  copia.contratti.push({ id: nuovoId('ct'), sigla, socioId })
  copia.cassa = arrotonda(copia.cassa - dati.investimento)
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'contratto',
    testo: `Nuovo ${dati.nome} affidato a ${socio.nome}: investimento -${dati.investimento} ${regolamento.valuta}, rendita ${dati.rendita} ${regolamento.valuta}/mese`,
    importo: -dati.investimento,
  })
  const avvisi: string[] = []
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo l'investimento: ${copia.cassa} ${regolamento.valuta}`)
  return { impresa: copia, avvisi }
}

/** Un socio idoneo e libero subentra in un contratto senza titolare valido. */
export function subentraContratto(impresa: Impresa, contrattoId: string, nuovoSocioId: string): { impresa: Impresa; avvisi: string[] } {
  const copia = clona(impresa)
  const contratto = copia.contratti.find((c) => c.id === contrattoId)
  if (!contratto) throw new Error('Contratto non trovato')
  const stato = statoContratto(copia, contratto, copia.meseCorrente)
  if (stato.stato !== 'scoperto' && stato.stato !== 'patente-scaduta') {
    throw new Error('Il contratto è già gestito da un socio idoneo')
  }
  const socio = copia.soci.find((s) => s.id === nuovoSocioId)
  if (!socio) throw new Error('Socio non trovato')
  if (!patenteValidaDelSocio(socio, contratto.sigla, copia.meseCorrente)) {
    throw new Error(`${socio.nome} non ha una patente ${contratto.sigla} valida`)
  }
  if (!socioLibero(copia, nuovoSocioId, contrattoId)) throw new Error(`${socio.nome} gestisce già un contratto: uno per socio`)
  const precedente = contratto.socioId ? copia.soci.find((s) => s.id === contratto.socioId)?.nome : null
  contratto.socioId = nuovoSocioId
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'contratto',
    testo: `Subentro nel ${datiContratto(contratto.sigla).nome}: ${socio.nome} prende il posto ${precedente ? `di ${precedente}` : '(contratto scoperto)'}`,
  })
  return { impresa: copia, avvisi: [] }
}

export function chiudiContratto(impresa: Impresa, contrattoId: string): { impresa: Impresa; avvisi: string[] } {
  const copia = clona(impresa)
  const idx = copia.contratti.findIndex((c) => c.id === contrattoId)
  if (idx < 0) throw new Error('Contratto non trovato')
  const [rimosso] = copia.contratti.splice(idx, 1)
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'contratto',
    testo: `Chiuso ${datiContratto(rimosso.sigla).nome}`,
  })
  return { impresa: copia, avvisi: [] }
}

import { arrotonda, nuovoId, regolamento } from './util'
import type { Alleanza, JointVenture, Partecipante, PartecipanteJV } from './tipi'

export function costoAlleanza(numeroPartecipanti: number): number {
  return numeroPartecipanti * regolamento.alleanze.commerciale.costoPerImpresa
}

export function erroriAlleanza(numeroPartecipanti: number, durataMesi: number): string[] {
  const cfg = regolamento.alleanze.commerciale
  const errori: string[] = []
  if (numeroPartecipanti < 2) errori.push('Serve almeno 2 Imprese')
  if (numeroPartecipanti > cfg.maxImprese) errori.push(`Al massimo ${cfg.maxImprese} Imprese`)
  if (!Number.isFinite(durataMesi) || durataMesi < cfg.durataMinMesi || durataMesi > cfg.durataMaxMesi) {
    errori.push(`La durata va da ${cfg.durataMinMesi} a ${cfg.durataMaxMesi} mesi`)
  }
  return errori
}

export function creaAlleanza(nome: string, partecipanti: Partecipante[], meseInizio: number, durataMesi: number): Alleanza {
  if (nome.trim().length === 0) throw new Error("Manca il nome dell'Alleanza")
  const puliti = partecipanti.filter((p) => p.nome.trim().length > 0)
  const errori = erroriAlleanza(puliti.length, durataMesi)
  if (errori.length) throw new Error(errori.join('; '))
  return {
    id: nuovoId('al'),
    nome: nome.trim(),
    partecipanti: puliti.map((p) => ({ impresaId: p.impresaId, nome: p.nome.trim() })),
    meseInizio: Math.max(1, Math.trunc(meseInizio) || 1),
    durataMesi: Math.trunc(durataMesi),
    costoPerImpresa: regolamento.alleanze.commerciale.costoPerImpresa,
    attiva: true,
  }
}

export function costoTotaleAlleanza(alleanza: Alleanza): number {
  return costoAlleanza(alleanza.partecipanti.length)
}

export function meseFineAlleanza(alleanza: Alleanza): number {
  return alleanza.meseInizio + alleanza.durataMesi - 1
}

export function erroriJointVenture(partecipanti: PartecipanteJV[], amministratore: string): string[] {
  const errori: string[] = []
  const validi = partecipanti.filter((p) => p.nome.trim().length > 0)
  if (validi.length < 2) errori.push('Serve almeno 2 Imprese partecipanti')
  if (validi.some((p) => !Number.isFinite(p.versamento) || p.versamento <= 0)) errori.push('Ogni versamento deve essere maggiore di zero')
  if (amministratore.trim().length === 0) errori.push("Manca l'amministratore eletto")
  return errori
}

export function budgetJointVenture(partecipanti: PartecipanteJV[]): number {
  return arrotonda(partecipanti.reduce((s, p) => s + (Number(p.versamento) || 0), 0))
}

export function creaJointVenture(
  nome: string,
  partecipanti: PartecipanteJV[],
  amministratore: string,
  meseInizio: number,
): JointVenture {
  if (nome.trim().length === 0) throw new Error('Manca il nome della Joint Venture')
  const pulite = partecipanti.filter((p) => p.nome.trim().length > 0)
  const errori = erroriJointVenture(pulite, amministratore)
  if (errori.length) throw new Error(errori.join('; '))
  return {
    id: nuovoId('jv'),
    nome: nome.trim(),
    partecipanti: pulite.map((p) => ({ impresaId: p.impresaId, nome: p.nome.trim(), versamento: arrotonda(p.versamento) })),
    amministratore: amministratore.trim(),
    meseInizio: Math.max(1, Math.trunc(meseInizio) || 1),
    costoRegistrazione: regolamento.alleanze.jointVenture.costo,
    budget: budgetJointVenture(pulite),
  }
}

export interface QuotaRiparto {
  nome: string
  versamento: number
  percentuale: number
  importo: number
}

/** Utili e perdite in proporzione ai versamenti. Ogni partecipante risponde solo della propria parte. */
export function ripartoJointVenture(partecipanti: PartecipanteJV[], risultato: number): QuotaRiparto[] {
  const totale = budgetJointVenture(partecipanti)
  if (totale <= 0) throw new Error('Il budget dedicato deve essere maggiore di zero')
  return partecipanti.map((p) => {
    const percentuale = p.versamento / totale
    return {
      nome: p.nome,
      versamento: p.versamento,
      percentuale,
      importo: arrotonda((Number.isFinite(risultato) ? risultato : 0) * percentuale),
    }
  })
}

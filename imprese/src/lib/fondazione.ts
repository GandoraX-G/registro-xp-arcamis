import { nuovoId, regolamento } from './util'
import { creaPatente, datiPatente, siglePatenti } from './licenze'
import { datiLivello } from './requisiti'
import { nuovaScadenzaManutenzione } from './scadenze'
import type { Impresa, Patente, Ruolo, Sigla, Socio } from './tipi'

export interface SocioFondazione {
  nome: string
  mestiere: string
  livelloMestiere: number
  ruolo: Ruolo
  patenti: Sigla[]
}

export interface RequisitoFondazione {
  chiave: string
  etichetta: string
  soddisfatto: boolean
  dettaglio: string
}

export function costoFondazione(): { totale: number; voci: { nome: string; importo: number }[] } {
  return {
    totale: regolamento.fondazione.costoTotale,
    voci: regolamento.fondazione.vociCosto.map((v) => ({ nome: v.nome, importo: v.importo })),
  }
}

export function verificaFondazione(soci: SocioFondazione[]): {
  requisiti: RequisitoFondazione[]
  mancanti: RequisitoFondazione[]
  puoFondare: boolean
} {
  const cfg = regolamento.fondazione
  const requisiti: RequisitoFondazione[] = []

  const completi = soci.filter((s) => s.nome.trim().length > 0)
  requisiti.push({
    chiave: 'minSoci',
    etichetta: `Almeno ${cfg.minSoci} soci PG`,
    soddisfatto: completi.length >= cfg.minSoci,
    dettaglio: `${completi.length} soci inseriti`,
  })

  const responsabili = soci.filter((s) => s.ruolo === cfg.responsabile.ruolo)
  // La P.M.C. è la patente base, ma per fondare basta una patente valida qualsiasi.
  const patentiAmmesse = cfg.responsabile.patenti as Sigla[]
  const conPatente = responsabili.filter((s) => s.patenti.some((p) => patentiAmmesse.includes(p)))
  requisiti.push({
    chiave: 'responsabile',
    etichetta: `Un solo Responsabile con patente valida (${patentiAmmesse.join(', ')})`,
    soddisfatto: responsabili.length === 1 && conPatente.length === 1,
    dettaglio:
      responsabili.length === 0
        ? 'Nessun Responsabile indicato'
        : responsabili.length > 1
          ? `${responsabili.length} Responsabili: deve essere uno solo`
          : conPatente.length === 1
            ? `Responsabile con patente ${responsabili[0].patenti.filter((p) => patentiAmmesse.includes(p)).join(', ')}`
            : `Il Responsabile ${responsabili[0].nome} non ha una patente valida (${patentiAmmesse.join(', ')})`,
  })

  const contabili = soci.filter((s) => s.ruolo === cfg.contabile.ruolo)
  requisiti.push({
    chiave: 'contabile',
    etichetta: 'Un socio addetto alla contabilità',
    soddisfatto: contabili.length >= 1,
    dettaglio: contabili.length === 0 ? 'Nessun socio con ruolo Contabile' : contabili.map((c) => c.nome || '(senza nome)').join(', '),
  })

  const patentiNonCoerenti = soci.filter((s) =>
    s.patenti.some((sigla) => datiPatente(sigla).mestiereMinimo > 0 && s.livelloMestiere < datiPatente(sigla).mestiereMinimo),
  )
  requisiti.push({
    chiave: 'coerenzaPatenti',
    etichetta: 'Patenti coerenti con il livello di mestiere',
    soddisfatto: patentiNonCoerenti.length === 0,
    dettaglio:
      patentiNonCoerenti.length === 0
        ? 'Tutte coerenti'
        : patentiNonCoerenti
            .map((s) => `${s.nome || 'socio'}: la P.O.E. richiede mestiere ${datiPatente('P.O.E.').mestiereMinimo}+`)
            .join(' · '),
  })

  const nomiMancanti = soci.filter((s) => s.nome.trim().length === 0).length
  requisiti.push({
    chiave: 'nomi',
    etichetta: 'Ogni socio ha un nome',
    soddisfatto: nomiMancanti === 0,
    dettaglio: nomiMancanti === 0 ? 'Tutti compilati' : `${nomiMancanti} soci senza nome`,
  })

  const mancanti = requisiti.filter((r) => !r.soddisfatto)
  return { requisiti, mancanti, puoFondare: mancanti.length === 0 }
}

export interface InputNuovaImpresa {
  nome: string
  settore: string
  bonusCompetenza: number
  soci: SocioFondazione[]
}

export function creaImpresa(input: InputNuovaImpresa): Impresa {
  if (input.nome.trim().length === 0) throw new Error("Manca il nome dell'Impresa")
  if (input.settore.trim().length === 0) throw new Error("Manca il settore dell'Impresa")
  const verifica = verificaFondazione(input.soci)
  if (!verifica.puoFondare) {
    throw new Error(`Requisiti di fondazione non soddisfatti: ${verifica.mancanti.map((m) => m.etichetta).join('; ')}`)
  }
  const cfg = regolamento.fondazione
  const livello1 = datiLivello(1)
  const soci: Socio[] = input.soci.map((s) => {
    const patenti: Patente[] = siglePatenti()
      .filter((sigla) => s.patenti.includes(sigla))
      .map((sigla) => creaPatente(sigla, 1))
    return {
      id: nuovoId('so'),
      nome: s.nome.trim(),
      mestiere: s.mestiere.trim(),
      livelloMestiere: Math.min(regolamento.mestieri.livelloMassimo, Math.max(1, Math.trunc(s.livelloMestiere) || 1)),
      ruolo: s.ruolo,
      patenti,
    }
  })
  const bonus = Number.isFinite(input.bonusCompetenza) ? Math.max(0, Math.trunc(input.bonusCompetenza)) : 0
  const impresa: Impresa = {
    id: nuovoId('im'),
    versione: 1,
    nome: input.nome.trim(),
    settore: input.settore.trim(),
    livello: 1,
    meseFondazione: 1,
    meseCorrente: 1,
    cassa: cfg.cassaIniziale,
    riserva: 0,
    tassaAccantonata: 0,
    bonusCompetenza: bonus,
    soci,
    contratti: [],
    orto: 0,
    affitti: [],
    dipendenti: [],
    apprendisti: [],
    sceltaBeneficioL2: null,
    approvazioneCamera: false,
    produzioneFerma: false,
    sanzioni: [],
    scadenze: [nuovaScadenzaManutenzione(1 + regolamento.tempo.manutenzioneMesi)],
    chiusure: [],
    storico: [
      {
        id: nuovoId('ev'),
        mese: 1,
        tipo: 'fondazione',
        testo: `Fondazione ${input.nome.trim()} — Livello 1 (${livello1.nome}). Pacchetto ${regolamento.fondazione.costoTotale} ${regolamento.valuta}: costituzione, sede e cassa iniziale ${cfg.cassaIniziale} ${regolamento.valuta}`,
      },
    ],
    stato: 'attiva',
    meseRimedio: null,
  }
  return impresa
}

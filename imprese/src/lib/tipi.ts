export type Sigla = 'P.M.C.' | 'P.M.T.' | 'P.A.S.V.' | 'P.O.E.'
export type Ruolo = 'responsabile' | 'contabile' | 'socio'
export type Gravita = 'lieve' | 'grave' | 'gravissima'
export type TipoApprendista = 'PNG' | 'PG'

export type TipoEvento =
  | 'fondazione'
  | 'chiusura'
  | 'socio'
  | 'patente'
  | 'contratto'
  | 'upgrade'
  | 'sanzione'
  | 'correzione'
  | 'manutenzione'
  | 'orto'
  | 'affitto'
  | 'dipendente'
  | 'altro'

export interface Patente {
  sigla: Sigla
  rilasciataMese: number
  scadenzaMese: number
}

export interface Socio {
  id: string
  nome: string
  mestiere: string
  livelloMestiere: number
  ruolo: Ruolo
  patenti: Patente[]
}

export interface Contratto {
  id: string
  sigla: Sigla
  socioId: string | null
}

export interface Affitto {
  id: string
  nome: string
  valoreStruttura: number
  percentuale: number
}

export interface Apprendista {
  id: string
  tipo: TipoApprendista
}

export interface Sanzione {
  id: string
  gravita: Gravita
  descrizione: string
  mese: number
  /** Data e ora ISO di scadenza dei giorni di regolarizzazione (solo Lieve, assente nelle sanzioni vecchie). */
  dataScadenza?: string | null
  regolarizzata: boolean
  /** Primo mese di sospensione (solo Grave): contratti e affitti fermi. */
  meseInizioSospensione: number | null
  multaPagata: boolean
}

export interface Scadenza {
  id: string
  tipo: 'manutenzione'
  meseScadenza: number
  pagata: boolean
}

export type RiferimentoVoce = { tipo: 'sanzione' | 'manutenzione'; id: string }

export interface Voce {
  voce: string
  importo: number
  riferimento?: RiferimentoVoce
}

export interface CoperturaPerdita {
  cassa: number
  riserva: number
  soci: number
  quotaSocio: number
}

export interface ChiusuraMese {
  mese: number
  entrate: Voce[]
  spese: Voce[]
  fatturato: number
  tassaCamera: number
  esenteTassa: boolean
  base: number
  quotaRiserva: number
  utileNetto: number
  quotaSocio: number
  perdita: number
  coperturaPerdita: CoperturaPerdita | null
  tassaVersata: number
  cassaDopo: number
  riservaDopo: number
  note: string
  avvisi: string[]
}

export interface Evento {
  id: string
  mese: number
  tipo: TipoEvento
  testo: string
  importo?: number
}

export interface Impresa {
  id: string
  /** Versione dei dati: aumenta a ogni salvataggio, per evitare di sovrascrivere modifiche altrui. */
  versione: number
  nome: string
  settore: string
  livello: number
  meseFondazione: number
  meseCorrente: number
  cassa: number
  riserva: number
  tassaAccantonata: number
  bonusCompetenza: number
  soci: Socio[]
  contratti: Contratto[]
  /** Numero di orti in sede (0..regolamento.orto.massimo). */
  orto: number
  affitti: Affitto[]
  dipendenti: string[]
  apprendisti: Apprendista[]
  sceltaBeneficioL2: 'materie' | 'tempo' | null
  approvazioneCamera: boolean
  produzioneFerma: boolean
  sanzioni: Sanzione[]
  scadenze: Scadenza[]
  chiusure: ChiusuraMese[]
  storico: Evento[]
  stato: 'attiva' | 'sciolta'
  /** Mese di chiusura entro cui rimediare ai requisiti persi. Null se i requisiti sono soddisfatti. */
  meseRimedio: number | null
}

export interface Partecipante {
  impresaId: string | null
  nome: string
}

export interface Alleanza {
  id: string
  nome: string
  partecipanti: Partecipante[]
  meseInizio: number
  durataMesi: number
  costoPerImpresa: number
  attiva: boolean
}

export interface PartecipanteJV {
  impresaId: string | null
  nome: string
  versamento: number
}

export interface JointVenture {
  id: string
  nome: string
  partecipanti: PartecipanteJV[]
  amministratore: string
  meseInizio: number
  costoRegistrazione: number
  budget: number
}

export type RuoloUtente = 'master' | 'giocatore'

export interface Utente {
  id: string
  username: string
  ruolo: RuoloUtente
  attivo: boolean
  /** Account «player» del Registro: può usare solo Imprese & Licenze, non il Registro. */
  soloImprese?: boolean
}

export interface Giocatore {
  id: string
  username: string
}

export interface Collegamento {
  utenteId: string
  username: string
  socioId: string
}

export interface StatoDb {
  versione: number
  imprese: Impresa[]
  alleanze: Alleanza[]
  jointVenture: JointVenture[]
}

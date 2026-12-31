import { arrotonda, clona, nuovoId, regolamento } from './util'
import { patenteValidaDelSocio } from './licenze'
import type { Impresa, Sigla } from './tipi'

export function datiLivello(livello: number) {
  const l = regolamento.livelli.find((x) => x.livello === livello)
  if (!l) throw new Error(`Livello sconosciuto: ${livello}`)
  return l
}

export function livelloMassimo(): number {
  return regolamento.livelli.reduce((m, l) => Math.max(m, l.livello), 0)
}

export interface VoceRequisito {
  chiave: string
  etichetta: string
  soddisfatto: boolean
  dettaglio: string
}

export function requisitiLivello(impresa: Impresa, livello: number, mese: number): VoceRequisito[] {
  const req = datiLivello(livello).requisiti
  const voci: VoceRequisito[] = []

  const nSoci = impresa.soci.length
  voci.push({
    chiave: 'minSoci',
    etichetta: `Almeno ${req.minSoci} soci PG`,
    soddisfatto: nSoci >= req.minSoci,
    dettaglio: `${nSoci} soci attuali`,
  })

  if (req.patenteResponsabile) {
    const grezze = req.patenteResponsabile
    const sigle = (Array.isArray(grezze) ? grezze : [grezze]) as Sigla[]
    const responsabili = impresa.soci.filter((s) => s.ruolo === 'responsabile')
    const idoneo = (s: Impresa['soci'][number]) => sigle.some((sigla) => patenteValidaDelSocio(s, sigla, mese))
    const idonei = responsabili.filter(idoneo)
    const lista = sigle.join(', ')
    voci.push({
      chiave: 'responsabile',
      etichetta: sigle.length === 1 ? `Responsabile con patente ${lista} valida` : `Responsabile con una patente valida (${lista})`,
      soddisfatto: idonei.length > 0,
      dettaglio:
        responsabili.length === 0
          ? 'Nessun socio con ruolo Responsabile'
          : responsabili
              .map((s) => `${s.nome}: ${idoneo(s) ? 'ok' : `patente valida mancante o scaduta (${lista})`}`)
              .join(' · '),
    })
  }

  if (req.contabile) {
    const ok = impresa.soci.some((s) => s.ruolo === 'contabile')
    voci.push({
      chiave: 'contabile',
      etichetta: 'Un socio addetto alla contabilità',
      soddisfatto: ok,
      dettaglio: ok ? 'Presente' : 'Nessun socio con ruolo Contabile',
    })
  }

  for (const siglaGrezza of req.patenteSoci) {
    const sigla = siglaGrezza as Sigla
    const ok = impresa.soci.some((s) => patenteValidaDelSocio(s, sigla, mese))
    voci.push({
      chiave: `socio-${sigla}`,
      etichetta: `Un socio con patente ${sigla} valida`,
      soddisfatto: ok,
      dettaglio: ok ? 'Presente' : `Nessun socio con patente ${sigla} valida`,
    })
  }

  if (req.mastroConPatente) {
    const sigla = req.mastroConPatente as Sigla
    const minimo = req.livelloMestiereMinimo
    const candidati = impresa.soci.filter((s) => s.livelloMestiere >= minimo)
    const ok = candidati.some((s) => patenteValidaDelSocio(s, sigla, mese))
    voci.push({
      chiave: 'mastro',
      etichetta: `Un socio Mastro Artigiano (mestiere ${minimo}+) con patente ${sigla} valida`,
      soddisfatto: ok,
      dettaglio: ok ? 'Presente' : `Soci con mestiere ${minimo}+: ${candidati.length}`,
    })
  }

  if (req.approvazioneCamera) {
    voci.push({
      chiave: 'camera',
      etichetta: 'Approvazione della Camera (conferma del master)',
      soddisfatto: impresa.approvazioneCamera,
      dettaglio: impresa.approvazioneCamera ? 'Confermata' : 'In attesa di conferma del master',
    })
  }

  return voci
}

export function requisitiSoddisfatti(voci: VoceRequisito[]): boolean {
  return voci.every((v) => v.soddisfatto)
}

export interface VerificaUpgrade {
  livelloAttuale: number
  livelloTarget: number | null
  nomeTarget: string | null
  costo: number
  requisiti: VoceRequisito[]
  mancanti: VoceRequisito[]
  puoSalire: boolean
}

export function verificaUpgrade(impresa: Impresa, mese: number = impresa.meseCorrente): VerificaUpgrade {
  const vuoto: VerificaUpgrade = {
    livelloAttuale: impresa.livello,
    livelloTarget: null,
    nomeTarget: null,
    costo: 0,
    requisiti: [],
    mancanti: [],
    puoSalire: false,
  }
  if (impresa.stato !== 'attiva') return vuoto
  if (impresa.livello >= livelloMassimo()) return vuoto
  const target = impresa.livello + 1
  const dati = datiLivello(target)
  const requisiti = requisitiLivello(impresa, target, mese)
  const mancanti = requisiti.filter((r) => !r.soddisfatto)
  return {
    livelloAttuale: impresa.livello,
    livelloTarget: target,
    nomeTarget: dati.nome,
    costo: dati.costo,
    requisiti,
    mancanti,
    puoSalire: mancanti.length === 0,
  }
}

/** Passa al Livello successivo: paga il costo di espansione dalla cassa. */
export function eseguiUpgrade(impresa: Impresa): { impresa: Impresa; costo: number; avvisi: string[] } {
  const verifica = verificaUpgrade(impresa)
  if (impresa.stato !== 'attiva') throw new Error("L'Impresa è sciolta")
  if (verifica.livelloTarget === null) throw new Error('Sei già al Livello massimo')
  if (!verifica.puoSalire) {
    throw new Error(`Requisiti mancanti: ${verifica.mancanti.map((m) => m.etichetta).join('; ')}`)
  }
  const copia = clona(impresa)
  copia.livello = verifica.livelloTarget
  copia.cassa = arrotonda(copia.cassa - verifica.costo)
  copia.meseRimedio = null
  copia.storico.push({
    id: nuovoId('ev'),
    mese: copia.meseCorrente,
    tipo: 'upgrade',
    testo: `Upgrade a Livello ${copia.livello} — ${verifica.nomeTarget}: -${verifica.costo} ${regolamento.valuta}`,
    importo: -verifica.costo,
  })
  const avvisi: string[] = []
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo l'upgrade: ${copia.cassa} ${regolamento.valuta}`)
  return { impresa: copia, costo: verifica.costo, avvisi }
}

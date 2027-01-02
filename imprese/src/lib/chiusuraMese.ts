import { arrotonda, clona, normalizzaOrti, nuovoId, regolamento } from './util'
import { righeContratti } from './contratti'
import { sospensioneGraveAttiva, multeDaPagare, etichettaGravita, multaSanzione } from './sanzioni'
import { manutenzioniDaPagare, isMeseVersamentoTassa, importoManutenzione, nuovaScadenzaManutenzione } from './scadenze'
import { datiLivello, requisitiLivello, requisitiSoddisfatti } from './requisiti'
import type { ChiusuraMese, CoperturaPerdita, Impresa, Voce } from './tipi'

export interface VociProposte {
  entrate: Voce[]
  spese: Voce[]
  note: string[]
}

/** Voci di entrata e di spesa proposte per il mese corrente. L'utente può modificarle. */
export function preparaVoci(impresa: Impresa, mese: number = impresa.meseCorrente): VociProposte {
  const entrate: Voce[] = []
  const spese: Voce[] = []
  const note: string[] = []

  for (const riga of righeContratti(impresa, mese)) {
    if (riga.stato === 'attivo') {
      entrate.push({ voce: `${riga.dati.nome} — ${riga.socio?.nome ?? ''}`.trim(), importo: riga.rendita })
    } else {
      note.push(`${riga.dati.nome}: ${riga.motivo}`)
    }
  }

  const orti = normalizzaOrti(impresa.orto)
  if (orti > 0) {
    entrate.push({
      voce: orti === 1 ? 'Orto in sede' : `Orti in sede (${orti})`,
      importo: arrotonda(orti * regolamento.orto.rendita),
    })
  }

  if (sospensioneGraveAttiva(impresa, mese)) {
    if (impresa.affitti.length) note.push('Affitti sospesi da sanzione Grave')
  } else {
    for (const a of impresa.affitti) {
      entrate.push({
        voce: `Affitto ${a.nome} (${arrotonda(a.percentuale * 100, 0)}% di ${a.valoreStruttura})`,
        importo: arrotonda(a.valoreStruttura * a.percentuale),
      })
    }
  }

  if (impresa.dipendenti.length > 0) {
    if (impresa.livello >= regolamento.dipendenti.livelloMinimo) {
      entrate.push({
        voce: `Dipendenti PNG (${impresa.dipendenti.length})`,
        importo: arrotonda(impresa.dipendenti.length * regolamento.dipendenti.renditaPerDipendente),
      })
    } else {
      note.push(`Dipendenti PNG non attivi sotto il Livello ${regolamento.dipendenti.livelloMinimo}`)
    }
  }

  const png = impresa.apprendisti.filter((a) => a.tipo === 'PNG').length
  const pg = impresa.apprendisti.filter((a) => a.tipo === 'PG').length
  if (png > 0) spese.push({ voce: `Apprendisti PNG (${png})`, importo: arrotonda(png * regolamento.apprendisti.costoMensile.PNG) })
  if (pg > 0) spese.push({ voce: `Apprendisti PG (${pg})`, importo: arrotonda(pg * regolamento.apprendisti.costoMensile.PG) })

  for (const s of multeDaPagare(impresa)) {
    spese.push({
      voce: `Multa sanzione ${etichettaGravita(s.gravita)} — ${s.descrizione}`,
      importo: multaSanzione(s),
      riferimento: { tipo: 'sanzione', id: s.id },
    })
  }

  for (const sc of manutenzioniDaPagare(impresa, mese)) {
    spese.push({
      voce: `Manutenzione (scadenza mese ${sc.meseScadenza})`,
      importo: importoManutenzione(impresa),
      riferimento: { tipo: 'manutenzione', id: sc.id },
    })
  }

  return { entrate, spese, note }
}

export interface RisultatoChiusura {
  mese: number
  entrate: Voce[]
  spese: Voce[]
  fatturato: number
  totaleSpese: number
  tassaCamera: number
  esenteTassa: boolean
  base: number
  quotaRiserva: number
  utileNetto: number
  quotaSocio: number
  perdita: number
  copertura: CoperturaPerdita | null
  tassaVersata: number
  cassaDopo: number
  riservaDopo: number
  tassaAccantonataDopo: number
  avvisi: string[]
}

function sommaVoci(voci: Voce[]): number {
  return arrotonda(voci.reduce((s, v) => s + (Number(v.importo) || 0), 0))
}

export function meseEsenteTassa(impresa: Impresa, mese: number): boolean {
  return mese - impresa.meseFondazione < regolamento.chiusuraMese.mesiEsenzioneTassa
}

/** Anteprima del calcolo: non modifica l'Impresa. */
export function calcolaChiusura(impresa: Impresa, mese: number, entrate: Voce[], spese: Voce[]): RisultatoChiusura {
  const cfg = regolamento.chiusuraMese
  const avvisi: string[] = []
  const fatturato = sommaVoci(entrate)
  const totaleSpese = sommaVoci(spese)
  if (fatturato < 0) avvisi.push('Il fatturato è negativo: controlla le voci di entrata')

  const esenteTassa = meseEsenteTassa(impresa, mese)
  const tassaCamera = esenteTassa ? 0 : arrotonda(fatturato * cfg.tassaCamera)
  const base = arrotonda(fatturato - totaleSpese - tassaCamera)
  const nSoci = impresa.soci.length
  if (nSoci === 0) avvisi.push("Nessun socio: utile e perdita non si possono dividere")

  let quotaRiserva = 0
  let utileNetto = 0
  let quotaSocio = 0
  let perdita = 0
  let copertura: CoperturaPerdita | null = null
  let cassaDopo = impresa.cassa
  let riservaDopo = impresa.riserva

  if (base > 0) {
    quotaRiserva = arrotonda(base * cfg.quotaRiserva)
    utileNetto = arrotonda(base - quotaRiserva)
    quotaSocio = nSoci > 0 ? arrotonda(utileNetto / nSoci) : 0
    riservaDopo = arrotonda(impresa.riserva + quotaRiserva)
    cassaDopo = arrotonda(impresa.cassa + utileNetto)
  } else if (base < 0) {
    perdita = arrotonda(-base)
    // La Tassa Camera è già accantonata a parte e non passa dalla cassa:
    // la cassa copre solo il fabbisogno di cassa del mese (spese meno entrate).
    const fabbisogno = arrotonda(Math.max(0, totaleSpese - fatturato))
    const daCassa = arrotonda(Math.min(Math.max(impresa.cassa, 0), fabbisogno))
    const restoCassa = arrotonda(fabbisogno - daCassa)
    const daRiserva = arrotonda(Math.min(Math.max(impresa.riserva, 0), restoCassa))
    const daSoci = arrotonda(restoCassa - daRiserva)
    quotaSocio = nSoci > 0 ? arrotonda(daSoci / nSoci) : 0
    copertura = { cassa: daCassa, riserva: daRiserva, soci: daSoci, quotaSocio }
    cassaDopo = arrotonda(impresa.cassa - daCassa)
    riservaDopo = arrotonda(impresa.riserva - daRiserva)
  }

  let tassaAccantonataDopo = arrotonda(impresa.tassaAccantonata + tassaCamera)
  let tassaVersata = 0
  if (isMeseVersamentoTassa(impresa, mese) && tassaAccantonataDopo > 0) {
    tassaVersata = tassaAccantonataDopo
    tassaAccantonataDopo = 0
  }

  if (cassaDopo < 0) avvisi.push(`Cassa negativa dopo la chiusura: ${cassaDopo} ${regolamento.valuta}`)

  return {
    mese,
    entrate,
    spese,
    fatturato,
    totaleSpese,
    tassaCamera,
    esenteTassa,
    base,
    quotaRiserva,
    utileNetto,
    quotaSocio,
    perdita,
    copertura,
    tassaVersata,
    cassaDopo,
    riservaDopo,
    tassaAccantonataDopo,
    avvisi,
  }
}

/** Conferma la chiusura del mese: applica il calcolo e fa avanzare il tempo di gioco di un mese. */
export function chiudiMese(
  impresaInput: Impresa,
  entrate: Voce[],
  spese: Voce[],
  note = '',
): { impresa: Impresa; risultato: RisultatoChiusura } {
  if (impresaInput.stato !== 'attiva') throw new Error("L'Impresa è sciolta: non si può chiudere il mese")
  const copia = clona(impresaInput)
  const mese = copia.meseCorrente
  const risultato = calcolaChiusura(copia, mese, entrate, spese)
  const avvisi = risultato.avvisi

  copia.cassa = risultato.cassaDopo
  copia.riserva = risultato.riservaDopo
  copia.tassaAccantonata = risultato.tassaAccantonataDopo

  // Pagamenti registrati nelle voci di spesa
  for (const spesa of spese) {
    if (!spesa.riferimento) continue
    if (spesa.riferimento.tipo === 'sanzione') {
      const s = copia.sanzioni.find((x) => x.id === spesa.riferimento!.id)
      if (s) s.multaPagata = true
    } else {
      const sc = copia.scadenze.find((x) => x.id === spesa.riferimento!.id)
      if (sc && !sc.pagata) {
        sc.pagata = true
        const prossima = sc.meseScadenza + regolamento.tempo.manutenzioneMesi
        copia.scadenze.push(nuovaScadenzaManutenzione(copia.livello, prossima))
        copia.storico.push({
          id: nuovoId('ev'),
          mese,
          tipo: 'manutenzione',
          testo: `Manutenzione pagata (${importoManutenzione(copia)} ${regolamento.valuta}). Prossima scadenza: mese ${prossima}`,
        })
      }
    }
  }

  if (risultato.tassaVersata > 0) {
    copia.storico.push({
      id: nuovoId('ev'),
      mese,
      tipo: 'chiusura',
      testo: `Versamento trimestrale Tassa Camera: ${risultato.tassaVersata} ${regolamento.valuta}`,
    })
  }

  // Sanzioni Lievi non regolarizzate entro la chiusura del mese successivo: diventano Gravi
  for (const s of copia.sanzioni) {
    if (s.gravita === 'lieve' && !s.regolarizzata && s.scadenzaMese !== null && s.scadenzaMese <= mese) {
      s.gravita = 'grave'
      s.scadenzaMese = null
      s.meseInizioSospensione = mese + 1
      s.multaPagata = false
      const testo = `Sanzione Lieve non regolarizzata (${s.descrizione}): diventa GRAVE. Multa ${regolamento.sanzioni.grave.multa} ${regolamento.valuta}, contratti e affitti fermi da ${regolamento.sanzioni.grave.sospensioneMesi} mesi. Soci segnalati alla Camera`
      avvisi.push(testo)
      copia.storico.push({ id: nuovoId('ev'), mese, tipo: 'sanzione', testo })
    }
  }

  // Manutenzioni scadute e non pagate: segnalazione al master (infrazione Lieve)
  for (const sc of manutenzioniDaPagare(copia, mese)) {
    if (!sc.pagata) {
      avvisi.push(`Manutenzione scaduta nel mese ${sc.meseScadenza} non pagata: segnalare un'infrazione Lieve al master`)
    }
  }

  // Requisiti di Livello e mese di rimedio
  const meseProssimo = mese + 1
  const ok = requisitiSoddisfatti(requisitiLivello(copia, copia.livello, meseProssimo))
  if (ok) {
    copia.meseRimedio = null
  } else if (copia.meseRimedio === null) {
    copia.meseRimedio = meseProssimo
    avvisi.push(
      `Requisiti del Livello ${copia.livello} non soddisfatti: hai ${regolamento.soci.mesiRimedioRequisiti} mese per rimediare (entro la chiusura del mese ${meseProssimo})`,
    )
  } else if (meseProssimo >= copia.meseRimedio) {
    let nuovo: number | null = null
    for (let l = copia.livello - 1; l >= 1; l--) {
      if (requisitiSoddisfatti(requisitiLivello(copia, l, meseProssimo))) {
        nuovo = l
        break
      }
    }
    if (nuovo !== null) {
      const vecchio = copia.livello
      copia.livello = nuovo
      copia.meseRimedio = null
      avvisi.push(`Requisiti non rimediati: l'Impresa scende dal Livello ${vecchio} al Livello ${nuovo} (${datiLivello(nuovo).nome}), senza rimborsi`)
      copia.storico.push({
        id: nuovoId('ev'),
        mese,
        tipo: 'upgrade',
        testo: `Requisiti non rimediati: discesa dal Livello ${vecchio} al Livello ${nuovo} (${datiLivello(nuovo).nome}), senza rimborsi`,
      })
    } else {
      copia.stato = 'sciolta'
      copia.meseRimedio = null
      avvisi.push("Requisiti non rimediati: l'Impresa è sciolta, senza confisca della cassa")
      copia.storico.push({
        id: nuovoId('ev'),
        mese,
        tipo: 'sanzione',
        testo: "Impresa sciolta per requisiti non rimediati, senza confisca della cassa",
      })
    }
  } else {
    avvisi.push(`Requisiti ancora non soddisfatti: rimedio entro la chiusura del mese ${copia.meseRimedio}`)
  }

  const record: ChiusuraMese = {
    mese,
    entrate: entrate.map((v) => ({ voce: v.voce, importo: arrotonda(Number(v.importo) || 0) })),
    spese: spese.map((v) => ({ voce: v.voce, importo: arrotonda(Number(v.importo) || 0) })),
    fatturato: risultato.fatturato,
    tassaCamera: risultato.tassaCamera,
    esenteTassa: risultato.esenteTassa,
    base: risultato.base,
    quotaRiserva: risultato.quotaRiserva,
    utileNetto: risultato.utileNetto,
    quotaSocio: risultato.quotaSocio,
    perdita: risultato.perdita,
    coperturaPerdita: risultato.copertura,
    tassaVersata: risultato.tassaVersata,
    cassaDopo: risultato.cassaDopo,
    riservaDopo: risultato.riservaDopo,
    note,
    avvisi,
  }
  copia.chiusure.push(record)
  copia.storico.push({
    id: nuovoId('ev'),
    mese,
    tipo: 'chiusura',
    testo: `Chiusura mese ${mese}: Fatturato ${risultato.fatturato}, Spese ${risultato.totaleSpese}, Tassa ${risultato.tassaCamera}, ${risultato.base >= 0 ? `Utile netto ${risultato.utileNetto}` : `Perdita ${risultato.perdita}`}`,
    importo: risultato.base,
  })
  copia.meseCorrente = mese + 1

  return { impresa: copia, risultato }
}

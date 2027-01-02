import { describe, it, expect } from 'vitest'
import { creaImpresa, verificaFondazione, costoFondazione, type SocioFondazione } from '../fondazione'
import { calcolaChiusura, chiudiMese, preparaVoci } from '../chiusuraMese'
import { calcolaBanco, guadagnoMassimo, materialiMassimi, ricaricoPerTiro, verificaBanco } from '../banco'
import { votiNecessari, votoValido, rimuoviSocio, aggiungiSocio, parteCassaUscita } from '../soci'
import { contrattoTest } from './aiuti'
import { attivaContratto, contrattiMassimi, righeContratti, subentraContratto, totaliRendite } from '../contratti'
import { verificaUpgrade, requisitiLivello, eseguiUpgrade, requisitiSoddisfatti } from '../requisiti'
import {
  patenteValidaDelSocio,
  rinnovaPatente,
  annullaRinnovoPatente,
  rinnovoAnnullabile,
  rilasciaPatente,
  scadenzePatenti,
  costoPatente,
  impostaPatentiMaster,
} from '../licenze'
import { aggiungiApprendista, impostaOrto } from '../azioni'
import {
  assegnaSanzione,
  sospensioneGraveAttiva,
  segnalatoAllaCamera,
  regolarizzaSanzione,
  trasformaSanzioneGrave,
  termineSanzioneLieve,
  testoTermineLieve,
  descrizioneTermineLieve,
} from '../sanzioni'
import { creaAlleanza, creaJointVenture, ripartoJointVenture, erroriAlleanza, costoAlleanza } from '../alleanze'
import { riepilogoDiscord } from '../discord'
import type { Impresa, Sigla } from '../tipi'
import { arrotonda } from '../util'
import { prossimoVersamentoTassa } from '../scadenze'
import { movimentiCassa, riepilogoCassa, totaliMovimenti } from '../cassa'

function impresaBase(over: Partial<Impresa> = {}): Impresa {
  const i = contrattoTest()
  return { ...i, ...over }
}

const sociFondazione: SocioFondazione[] = [
  { nome: 'Aria', mestiere: 'Oste', livelloMestiere: 2, ruolo: 'responsabile', patenti: ['P.M.C.'] },
  { nome: 'Bram', mestiere: 'Sarto', livelloMestiere: 1, ruolo: 'contabile', patenti: ['P.M.C.'] },
]

function impresaFondata(over: Partial<Impresa> = {}, extra: SocioFondazione[] = []): Impresa {
  const imp = creaImpresa({ nome: 'Bottega Test', settore: 'Osteria', bonusCompetenza: 2, soci: [...sociFondazione, ...extra] })
  return { ...imp, ...over }
}

describe('Fondazione', () => {
  it('il pacchetto di fondazione costa 480 Mo: 150 + 300 + 30', () => {
    const c = costoFondazione()
    expect(c.totale).toBe(480)
    expect(c.voci.reduce((s, v) => s + v.importo, 0)).toBe(480)
    expect(c.voci.map((v) => v.importo)).toEqual([150, 300, 30])
  })

  it('servono almeno 2 soci, un Responsabile con P.M.C. e un contabile', () => {
    expect(verificaFondazione(sociFondazione).puoFondare).toBe(true)
    expect(verificaFondazione([sociFondazione[0]]).puoFondare).toBe(false)
    const senzaContabile: SocioFondazione[] = [
      sociFondazione[0],
      { ...sociFondazione[1], ruolo: 'socio' },
    ]
    expect(verificaFondazione(senzaContabile).mancanti.map((m) => m.chiave)).toContain('contabile')
    const respSenzaPatente: SocioFondazione[] = [{ ...sociFondazione[0], patenti: [] }, sociFondazione[1]]
    expect(verificaFondazione(respSenzaPatente).mancanti.map((m) => m.chiave)).toContain('responsabile')
  })

  it('si può fondare anche senza P.M.C.: basta P.M.T., P.A.S.V. o P.O.E. del Responsabile', () => {
    for (const sigla of ['P.M.T.', 'P.A.S.V.', 'P.O.E.'] as const) {
      const soci: SocioFondazione[] = [{ ...sociFondazione[0], livelloMestiere: 4, patenti: [sigla] }, sociFondazione[1]]
      expect(verificaFondazione(soci).puoFondare, sigla).toBe(true)
      const imp = creaImpresa({ nome: 'Bottega Test', settore: 'Osteria', bonusCompetenza: 0, soci })
      expect(imp.soci[0].patenti.map((p) => p.sigla)).toEqual([sigla])
      expect(requisitiSoddisfatti(requisitiLivello(imp, 1, 1))).toBe(true)
    }
  })

  it('il livello mestiere si ferma a 5', () => {
    const imp = creaImpresa({
      nome: 'Bottega Test',
      settore: 'Osteria',
      bonusCompetenza: 0,
      soci: [{ ...sociFondazione[0], livelloMestiere: 9 }, sociFondazione[1]],
    })
    expect(imp.soci[0].livelloMestiere).toBe(5)
    const conCiro = aggiungiSocio(imp, { nome: 'Ciro', mestiere: 'Fabbro', livelloMestiere: 8, ruolo: 'socio' }, 2).impresa
    expect(conCiro.soci[2].livelloMestiere).toBe(5)
  })

  it('crea una Bottega Artigiana al Livello 1 con cassa 30 e 2 soci', () => {
    const imp = impresaFondata()
    expect(imp.livello).toBe(1)
    expect(imp.cassa).toBe(30)
    expect(imp.riserva).toBe(0)
    expect(imp.soci).toHaveLength(2)
    expect(imp.soci[0].patenti[0].scadenzaMese).toBe(37)
    expect(imp.scadenze[0].meseScadenza).toBe(37)
  })
})

describe('Chiusura mese', () => {
  it('Fatturato 500, Spese 100, dopo i primi 3 mesi: Tassa 5, Utile 355,50, Riserva 39,50', () => {
    const imp = impresaBase({ meseFondazione: 1, meseCorrente: 4 })
    const r = calcolaChiusura(imp, 4, [{ voce: 'Vendite', importo: 500 }], [{ voce: 'Materiali', importo: 100 }])
    expect(r.tassaCamera).toBe(5)
    expect(r.base).toBe(395)
    expect(r.quotaRiserva).toBe(39.5)
    expect(r.utileNetto).toBe(355.5)
    expect(r.quotaSocio).toBe(177.75)
  })

  it('nei primi 3 mesi la Tassa Camera è zero', () => {
    const imp = impresaBase({ meseFondazione: 1, meseCorrente: 3 })
    const r = calcolaChiusura(imp, 3, [{ voce: 'Vendite', importo: 500 }], [{ voce: 'Materiali', importo: 100 }])
    expect(r.tassaCamera).toBe(0)
    expect(r.esenteTassa).toBe(true)
    expect(r.utileNetto).toBe(360)
    expect(r.quotaRiserva).toBe(40)
  })

  it('Fatturato 0, Spese 40: perdita di 40, nessuna percentuale', () => {
    const imp = impresaBase({ cassa: 30, riserva: 0, meseFondazione: 1, meseCorrente: 4 })
    const r = calcolaChiusura(imp, 4, [], [{ voce: 'Spese', importo: 40 }])
    expect(r.base).toBe(-40)
    expect(r.perdita).toBe(40)
    expect(r.quotaRiserva).toBe(0)
    expect(r.utileNetto).toBe(0)
    expect(r.copertura).toEqual({ cassa: 30, riserva: 0, soci: 10, quotaSocio: 5 })
    expect(r.cassaDopo).toBe(0)
    expect(r.riservaDopo).toBe(0)
  })

  it('la perdita passa da cassa, poi Riserva, poi soci', () => {
    const imp = impresaBase({ cassa: 10, riserva: 20, meseFondazione: 1, meseCorrente: 4 })
    const r = calcolaChiusura(imp, 4, [], [{ voce: 'Spese', importo: 50 }])
    expect(r.copertura).toEqual({ cassa: 10, riserva: 20, soci: 20, quotaSocio: 10 })
    expect(r.cassaDopo).toBe(0)
    expect(r.riservaDopo).toBe(0)
  })

  it('la perdita comprende la Tassa Camera: Fatturato 100, Spese 120, Tassa 1, perdita 21', () => {
    const imp = impresaBase({ cassa: 10, riserva: 5, meseFondazione: 1, meseCorrente: 4 })
    const r = calcolaChiusura(imp, 4, [{ voce: 'Vendite', importo: 100 }], [{ voce: 'Spese', importo: 120 }])
    expect(r.tassaCamera).toBe(1)
    expect(r.base).toBe(-21)
    expect(r.perdita).toBe(21)
    expect(r.copertura).toEqual({ cassa: 10, riserva: 5, soci: 6, quotaSocio: 3 })
    expect(r.cassaDopo).toBe(0)
    expect(r.riservaDopo).toBe(0)
  })

  it('la Tassa accantonata si versa ogni trimestre (mesi 6, 9, ...)', () => {
    const imp = impresaBase({ meseFondazione: 1, meseCorrente: 4 })
    // mese 4: 5 di tassa accantonata, non versata
    const c4 = chiudiMese(imp, [{ voce: 'Vendite', importo: 500 }], [])
    expect(c4.risultato.tassaVersata).toBe(0)
    expect(c4.impresa.tassaAccantonata).toBe(5)
    expect(c4.impresa.meseCorrente).toBe(5)
    // mese 5: ancora accantonata
    const c5 = chiudiMese(c4.impresa, [{ voce: 'Vendite', importo: 500 }], [])
    expect(c5.impresa.tassaAccantonata).toBe(10)
    // mese 6: versamento di quanto accantonato
    const c6 = chiudiMese(c5.impresa, [{ voce: 'Vendite', importo: 500 }], [])
    expect(c6.risultato.tassaVersata).toBe(15)
    expect(c6.impresa.tassaAccantonata).toBe(0)
  })

  it('il prossimo versamento della Tassa Camera cade sempre a fine trimestre (mesi 3, 6, 9, ...)', () => {
    const imp = (meseCorrente: number) => impresaBase({ meseFondazione: 1, meseCorrente })
    expect(prossimoVersamentoTassa(imp(1))).toBe(3)
    expect(prossimoVersamentoTassa(imp(2))).toBe(3)
    expect(prossimoVersamentoTassa(imp(3))).toBe(3)
    expect(prossimoVersamentoTassa(imp(4))).toBe(6)
    expect(prossimoVersamentoTassa(imp(6))).toBe(6)
    expect(prossimoVersamentoTassa(imp(7))).toBe(9)
  })

  it('la chiusura fa avanzare il mese di gioco e la registra nello storico', () => {
    const imp = impresaBase({ meseFondazione: 1, meseCorrente: 1 })
    const c = chiudiMese(imp, [{ voce: 'Vendite', importo: 100 }], [], 'prima chiusura')
    expect(c.impresa.meseCorrente).toBe(2)
    expect(c.impresa.chiusure).toHaveLength(1)
    expect(c.impresa.chiusure[0].note).toBe('prima chiusura')
    expect(c.impresa.storico.some((e) => e.tipo === 'chiusura')).toBe(true)
  })

  it('le voci proposte includono contratti attivi, orto, affitti e dipendenti', () => {
    const imp = impresaFondata({ livello: 2, meseFondazione: 1, meseCorrente: 4, orto: 1, dipendenti: ['d1', 'd2'] })
    imp.affitti = [{ id: 'a1', nome: 'Magazzino', valoreStruttura: 200, percentuale: 0.1 }]
    imp.contratti = [{ id: 'c1', sigla: 'P.M.C.', socioId: imp.soci[0].id }]
    const voci = preparaVoci(imp, 4)
    expect(voci.entrate.map((v) => v.importo)).toEqual([50, 15, 20, 20])
  })

  it('orti: massimo 2, 15 Mo al mese ciascuno, la disattivazione rimborsa l investimento', () => {
    let imp = impresaFondata({ cassa: 200, meseCorrente: 1 })
    imp = impostaOrto(imp, true).impresa
    expect(imp.orto).toBe(1)
    expect(imp.cassa).toBe(120)
    expect(preparaVoci(imp, 1).entrate.find((v) => v.voce.includes('Orto'))?.importo).toBe(15)
    imp = impostaOrto(imp, true).impresa
    expect(imp.orto).toBe(2)
    expect(imp.cassa).toBe(40)
    expect(preparaVoci(imp, 1).entrate.find((v) => v.voce.toLowerCase().includes('ort'))?.importo).toBe(30)
    expect(() => impostaOrto(imp, true)).toThrow(/Massimo 2/)
    imp = impostaOrto(imp, false).impresa
    expect(imp.orto).toBe(1)
    expect(imp.cassa).toBe(120)
    expect(preparaVoci(imp, 1).entrate.find((v) => v.voce.includes('Orto'))?.importo).toBe(15)
    // Un orto attivato nei mesi precedenti non viene rimborsato.
    imp = impostaOrto({ ...imp, meseCorrente: 2 }, false).impresa
    expect(imp.orto).toBe(0)
    expect(imp.cassa).toBe(120)
    expect(preparaVoci(imp, 2).entrate.some((v) => v.voce.toLowerCase().includes('ort'))).toBe(false)
  })
})

describe('Cassa', () => {
  it('il riepilogo somma cassa e Riserva e tiene la Tassa accantonata a parte', () => {
    const imp = impresaFondata({ cassa: 120, riserva: 30, tassaAccantonata: 5 })
    expect(riepilogoCassa(imp)).toEqual({ cassa: 120, riserva: 30, tassaAccantonata: 5, disponibile: 150 })
  })

  it('i movimenti di cassa vengono dalle chiusure e dallo storico, dal più recente', () => {
    const imp = impresaBase({ meseFondazione: 1, meseCorrente: 1, cassa: 30 })
    const chiusa = chiudiMese(imp, [{ voce: 'Vendite', importo: 100 }], []).impresa
    const conPatente = rilasciaPatente(chiusa, chiusa.soci[0].id, 'P.M.T.').impresa
    const movimenti = movimentiCassa(conPatente)
    expect(movimenti.map((m) => m.mese)).toEqual([2, 1])
    expect(movimenti[0].importo).toBe(-110)
    expect(movimenti[1].importo).toBe(90)
    expect(totaliMovimenti(movimenti)).toEqual({ entrate: 90, uscite: 110 })
  })

  it('una perdita coperta dalla cassa toglie dalla cassa solo la parte coperta', () => {
    const imp = impresaBase({ meseFondazione: 1, meseCorrente: 4, cassa: 30, riserva: 0 })
    const chiusa = chiudiMese(imp, [], [{ voce: 'Spese', importo: 50 }]).impresa
    const movimenti = movimentiCassa(chiusa)
    expect(movimenti[0].importo).toBe(-30)
  })
})

describe('Lavoro al Banco', () => {
  it('Banco L1, materiali 50, tiro 17: Fatturato 65', () => {
    const imp = impresaFondata()
    const b = calcolaBanco(imp, imp.meseCorrente, 50, 17)
    expect(b.ok).toBe(true)
    expect(b.ricarico).toBe(0.3)
    expect(b.incasso).toBe(65)
  })

  it('tabella del ricarico: 9 o meno 0%, 10-14 +20%, 15-19 +30%, 20+ +40%', () => {
    expect(ricaricoPerTiro(9).ricarico).toBe(0)
    expect(ricaricoPerTiro(0).ricarico).toBe(0)
    expect(ricaricoPerTiro(10).ricarico).toBe(0.2)
    expect(ricaricoPerTiro(14).ricarico).toBe(0.2)
    expect(ricaricoPerTiro(15).ricarico).toBe(0.3)
    expect(ricaricoPerTiro(19).ricarico).toBe(0.3)
    expect(ricaricoPerTiro(20).ricarico).toBe(0.4)
    expect(ricaricoPerTiro(27).ricarico).toBe(0.4)
  })

  it('materiali massimi e guadagno massimo per Livello: 50/150/300/750 e 20/60/120/300', () => {
    expect([1, 2, 3, 4].map(materialiMassimi)).toEqual([50, 150, 300, 750])
    expect([1, 2, 3, 4].map(guadagnoMassimo)).toEqual([20, 60, 120, 300])
    const imp = impresaFondata()
    expect(calcolaBanco(imp, 1, 51, 17).ok).toBe(false)
    expect(calcolaBanco(imp, 1, 50, 17).ok).toBe(true)
    expect(calcolaBanco(imp, 1, 50, 20).guadagno).toBe(20)
  })

  it('il Banco è vietato se la produzione è ferma o ci sono contratti attivi', () => {
    const imp = impresaFondata()
    expect(verificaBanco(imp, 1).consentito).toBe(true)
    expect(calcolaBanco({ ...imp, produzioneFerma: true }, 1, 50, 17).ok).toBe(false)

    const conContratto = { ...imp, contratti: [{ id: 'c1', sigla: 'P.M.C.' as Sigla, socioId: imp.soci[0].id }] }
    expect(verificaBanco(conContratto, 1).consentito).toBe(false)
  })

  it('con una sanzione Grave il Banco resta consentito anche con contratti sospesi', () => {
    const imp = impresaFondata()
    imp.contratti = [{ id: 'c1', sigla: 'P.M.C.', socioId: imp.soci[0].id }]
    const s = assegnaSanzione(imp, 'grave', 'Registro falsificato').impresa
    expect(sospensioneGraveAttiva(s, s.meseCorrente)).toBe(true)
    expect(verificaBanco(s, s.meseCorrente).consentito).toBe(true)
    expect(totaliRendite(s, s.meseCorrente)).toBe(0)
  })
})

describe('Soci e voti', () => {
  it('Due soci: per un voto servono entrambi', () => {
    expect(votiNecessari(2)).toBe(2)
    expect(votoValido(2, 1)).toBe(false)
    expect(votoValido(2, 2)).toBe(true)
  })

  it('3 soci: servono 2 voti; 4 soci: servono 3; 5 soci: servono 4', () => {
    expect(votiNecessari(3)).toBe(2)
    expect(votiNecessari(4)).toBe(3)
    expect(votiNecessari(5)).toBe(4)
    expect(votiNecessari(6)).toBe(4)
  })

  it("l'ingresso di un socio richiede il voto di 2/3 dei soci", () => {
    const imp = impresaFondata()
    expect(() => aggiungiSocio(imp, { nome: 'Ciro', mestiere: 'Fabbro', livelloMestiere: 2, ruolo: 'socio' }, 1)).toThrow()
    const dopo = aggiungiSocio(imp, { nome: 'Ciro', mestiere: 'Fabbro', livelloMestiere: 2, ruolo: 'socio' }, 2).impresa
    expect(dopo.soci).toHaveLength(3)
  })

  it('chi esce riceve la sua parte uguale della cassa; Riserva e sede restano', () => {
    const imp = impresaFondata({ cassa: 100, riserva: 50 })
    const esito = rimuoviSocio(imp, imp.soci[1].id, 'dimissioni')
    expect(esito.rimborso).toBe(50)
    expect(esito.impresa.cassa).toBe(50)
    expect(esito.impresa.riserva).toBe(50)
    expect(esito.impresa.soci).toHaveLength(1)
    expect(parteCassaUscita(100, 3)).toBe(arrotonda(33.33))
  })

  it("l'uscita con voto richiede 2/3 dei soci; le dimissioni no", () => {
    const imp = impresaFondata()
    expect(() => rimuoviSocio(imp, imp.soci[0].id, 'voto', 1)).toThrow()
    expect(rimuoviSocio(imp, imp.soci[0].id, 'voto', 2).impresa.soci).toHaveLength(1)
    expect(rimuoviSocio(imp, imp.soci[0].id, 'dimissioni').impresa.soci).toHaveLength(1)
  })

  it("l'uscita di un socio lascia scoperti i suoi contratti", () => {
    const imp = impresaFondata()
    const conContratto = attivaContratto(imp, 'P.M.C.', imp.soci[0].id).impresa
    const dopo = rimuoviSocio(conContratto, imp.soci[0].id, 'dimissioni').impresa
    expect(dopo.contratti[0].socioId).toBeNull()
    expect(totaliRendite(dopo, dopo.meseCorrente)).toBe(0)
  })
})

describe('Requisiti, licenze e upgrade', () => {
  it('la Bottega ha i requisiti del Livello 1 e può salire al Livello 2 solo con i requisiti', () => {
    const imp = impresaFondata()
    expect(requisitiSoddisfatti(requisitiLivello(imp, 1, 1))).toBe(true)
    const v2 = verificaUpgrade(imp)
    expect(v2.livelloTarget).toBe(2)
    expect(v2.costo).toBe(650)
    expect(v2.puoSalire).toBe(false)
    expect(v2.mancanti.map((m) => m.chiave)).toEqual(['minSoci', 'socio-P.M.T.'])
  })

  it('upgrade al Livello 2: servono 3 soci e un socio con P.M.T.', () => {
    let imp = impresaFondata()
    imp = aggiungiSocio(imp, { nome: 'Ciro', mestiere: 'Fabbro', livelloMestiere: 2, ruolo: 'socio' }, 2).impresa
    imp.cassa = 1000
    expect(verificaUpgrade(imp).mancanti.map((m) => m.chiave)).toEqual(['socio-P.M.T.'])
    const ciro = imp.soci[2]
    imp = rilasciaPatente(imp, ciro.id, 'P.M.T.').impresa
    expect(verificaUpgrade(imp).puoSalire).toBe(true)
    const salita = eseguiUpgrade(imp)
    expect(salita.impresa.livello).toBe(2)
    expect(salita.impresa.cassa).toBe(arrotonda(imp.cassa - 650))
    const scadenza = salita.impresa.scadenze.find((s) => s.tipo === 'manutenzione' && !s.pagata)
    const voci = preparaVoci(salita.impresa, scadenza!.meseScadenza)
    expect(voci.spese.find((v) => v.riferimento?.tipo === 'manutenzione')?.importo).toBe(50)
  })

  it('il Livello 4 richiede 5 soci, un Mastro Artigiano con P.O.E. e approvazione della Camera', () => {
    let imp = impresaFondata({ livello: 3, cassa: 20000 })
    const v = verificaUpgrade(imp)
    expect(v.livelloTarget).toBe(4)
    expect(v.puoSalire).toBe(false)
    const chiavi = v.mancanti.map((m) => m.chiave)
    expect(chiavi).toContain('minSoci')
    expect(chiavi).toContain('mastro')
    expect(chiavi).toContain('camera')
    expect(imp.approvazioneCamera).toBe(false)
  })

  it('la P.O.E. richiede un mestiere di livello 4+', () => {
    const imp = impresaFondata()
    expect(() => rilasciaPatente(imp, imp.soci[0].id, 'P.O.E.')).toThrow()
  })

  it('gli apprendisti richiedono una P.O.E. valida e sono al massimo 3', () => {
    let imp = impresaBase()
    expect(() => aggiungiApprendista(imp, 'PNG')).toThrow('P.O.E.')
    imp = impostaPatentiMaster(imp, imp.soci[0].id, ['P.M.C.', 'P.O.E.']).impresa
    for (let i = 0; i < 3; i++) imp = aggiungiApprendista(imp, 'PNG').impresa
    expect(imp.apprendisti).toHaveLength(3)
    expect(() => aggiungiApprendista(imp, 'PG')).toThrow('Massimo 3 apprendisti')
  })

  it('una patente vale 36 mesi, poi scade e il socio non può esercitare', () => {
    const imp = impresaFondata()
    const aria = imp.soci[0]
    expect(patenteValidaDelSocio(aria, 'P.M.C.', 36)).toBe(true)
    expect(patenteValidaDelSocio(aria, 'P.M.C.', 37)).toBe(false)
    const scadenze = scadenzePatenti(imp, 34)
    expect(scadenze.every((s) => s.inAvviso && !s.scaduta)).toBe(true)
    const scadenze37 = scadenzePatenti(imp, 37)
    expect(scadenze37.every((s) => s.scaduta)).toBe(true)
  })

  it('con la patente scaduta il contratto del socio si ferma', () => {
    const imp = impresaFondata({ meseCorrente: 37 })
    imp.contratti = [{ id: 'c1', sigla: 'P.M.C.', socioId: imp.soci[0].id }]
    const righe = righeContratti(imp, 37)
    expect(righe[0].stato).toBe('patente-scaduta')
    expect(righe[0].rendita).toBe(0)
  })

  it('il rinnovo costa quanto la patente e sposta la scadenza di 36 mesi', () => {
    const imp = impresaFondata({ meseCorrente: 37, cassa: 200 })
    const r = rinnovaPatente(imp, imp.soci[0].id, 'P.M.C.')
    expect(r.costo).toBe(50)
    expect(patenteValidaDelSocio(r.impresa.soci[0], 'P.M.C.', 37)).toBe(true)
    expect(patenteValidaDelSocio(r.impresa.soci[0], 'P.M.C.', 72)).toBe(true)
    expect(patenteValidaDelSocio(r.impresa.soci[0], 'P.M.C.', 73)).toBe(false)
  })

  it('un rinnovo fatto per errore si può annullare nello stesso mese', () => {
    const imp = impresaFondata({ meseCorrente: 1, cassa: 200 })
    const r = rinnovaPatente(imp, imp.soci[0].id, 'P.M.C.')
    expect(r.impresa.cassa).toBe(150)
    expect(rinnovoAnnullabile(r.impresa, imp.soci[0].id, 'P.M.C.')).toBe(true)
    const undo = annullaRinnovoPatente(r.impresa, imp.soci[0].id, 'P.M.C.')
    expect(undo.impresa.cassa).toBe(200)
    expect(undo.impresa.soci[0].patenti[0].scadenzaMese).toBe(37)
    expect(rinnovoAnnullabile(undo.impresa, imp.soci[0].id, 'P.M.C.')).toBe(false)
  })

  it('dal Livello 3 le licenze dei soci costano il 10% in meno', () => {
    expect(costoPatente(impresaFondata({ livello: 1 }), 'P.M.T.')).toBe(110)
    expect(costoPatente(impresaFondata({ livello: 3 }), 'P.M.T.')).toBe(99)
  })

  it('il master imposta le patenti di un socio: conserva le date esistenti, aggiunge e toglie senza costi', () => {
    const imp = impresaFondata({ cassa: 100, meseCorrente: 5 })
    const aria = imp.soci[0]
    const esito = impostaPatentiMaster(imp, aria.id, ['P.M.C.', 'P.M.T.'])
    expect(esito.impresa.cassa).toBe(100)
    expect(esito.impresa.soci[0].patenti.map((p) => p.sigla).sort()).toEqual(['P.M.C.', 'P.M.T.'])
    const pmc = esito.impresa.soci[0].patenti.find((p) => p.sigla === 'P.M.C.')
    expect(pmc?.scadenzaMese).toBe(37)
    const pmt = esito.impresa.soci[0].patenti.find((p) => p.sigla === 'P.M.T.')
    expect(pmt?.rilasciataMese).toBe(5)
    expect(pmt?.scadenzaMese).toBe(41)
    expect(esito.impresa.storico[esito.impresa.storico.length - 1].testo).toContain('Patenti di Aria')
    const solo = impostaPatentiMaster(esito.impresa, aria.id, ['P.M.T.']).impresa
    expect(solo.soci[0].patenti.map((p) => p.sigla)).toEqual(['P.M.T.'])
    expect(() => impostaPatentiMaster(imp, aria.id, ['X.X.'])).toThrow(/sconosciuta/)
  })

  it("una patente non si sostituisce con un'altra: la P.M.C. del Responsabile non vale come P.A.S.V.", () => {
    const imp = impresaFondata({ livello: 2 })
    const voci = requisitiLivello(imp, 3, 1)
    const resp = voci.find((v) => v.chiave === 'responsabile')
    expect(resp?.soddisfatto).toBe(false)
    expect(resp?.etichetta).toContain('P.A.S.V.')
    expect(resp?.dettaglio).toContain('P.A.S.V.')
  })
})

describe('Contratti', () => {
  it('contratti massimi = Livello + Bonus Competenza del Responsabile', () => {
    const imp = impresaFondata({ livello: 2, bonusCompetenza: 3 })
    expect(contrattiMassimi(imp)).toBe(5)
  })

  it('un contratto richiede un socio con la patente giusta e libero', () => {
    const imp = impresaFondata()
    expect(() => attivaContratto(imp, 'P.M.C.', imp.soci[0].id)).not.toThrow()
    const con = attivaContratto(imp, 'P.M.C.', imp.soci[0].id).impresa
    expect(() => attivaContratto(con, 'P.M.T.', imp.soci[0].id)).toThrow()
    expect(() => attivaContratto(con, 'P.M.C.', imp.soci[0].id)).toThrow()
    const rendite = totaliRendite(con, 1)
    expect(rendite).toBe(50)
  })

  it('il limite di contratti blocca il contratto in più', () => {
    const imp = impresaFondata({ bonusCompetenza: 0 })
    expect(contrattiMassimi(imp)).toBe(1)
    const con = attivaContratto(imp, 'P.M.C.', imp.soci[0].id).impresa
    expect(() => attivaContratto(con, 'P.M.C.', imp.soci[1].id)).toThrow(/Limite contratti/)
  })

  it('un socio idoneo e libero può subentrare in un contratto scoperto', () => {
    let imp = impresaFondata()
    imp = attivaContratto(imp, 'P.M.C.', imp.soci[0].id).impresa
    imp = rimuoviSocio(imp, imp.soci[0].id, 'dimissioni').impresa
    const restante = imp.soci[0]
    const sub = subentraContratto(imp, imp.contratti[0].id, restante.id).impresa
    expect(sub.contratti[0].socioId).toBe(restante.id)
    expect(totaliRendite(sub, sub.meseCorrente)).toBe(50)
  })
})

describe('Sanzioni', () => {
  it('sanzione Lieve: multa 50, 15 giorni per regolarizzare e poi il master la trasforma in Grave', () => {
    const imp = impresaFondata({ meseFondazione: 1, meseCorrente: 4 })
    const esito = assegnaSanzione(imp, 'lieve', 'Registro non aggiornato')
    expect(esito.avvisi[0]).toContain('15 giorni')
    const sanzionata = esito.impresa
    const voci = preparaVoci(sanzionata, 4)
    expect(voci.spese.find((v) => v.riferimento?.tipo === 'sanzione')?.importo).toBe(50)
    // La chiusura del mese non trasforma da sola la sanzione: servono i 15 giorni.
    const c4 = chiudiMese(sanzionata, [{ voce: 'Vendite', importo: 200 }], [])
    expect(c4.impresa.sanzioni[0].gravita).toBe('lieve')
    expect(c4.impresa.sanzioni[0].multaPagata).toBe(false)
    const c5 = chiudiMese(c4.impresa, [{ voce: 'Vendite', importo: 200 }], [])
    expect(c5.impresa.sanzioni[0].gravita).toBe('lieve')
    // Passati i 15 giorni, il master la trasforma in Grave.
    const grave = trasformaSanzioneGrave(c5.impresa, c5.impresa.sanzioni[0].id)
    expect(grave.impresa.sanzioni[0].gravita).toBe('grave')
    expect(grave.impresa.sanzioni[0].multaPagata).toBe(false)
    expect(sospensioneGraveAttiva(grave.impresa, grave.impresa.meseCorrente)).toBe(true)
    expect(grave.avvisi.some((a) => a.includes('GRAVE'))).toBe(true)
    // Una sanzione già regolarizzata non si trasforma.
    const reg = regolarizzaSanzione(sanzionata, sanzionata.sanzioni[0].id).impresa
    expect(() => trasformaSanzioneGrave(reg, reg.sanzioni[0].id)).toThrow()
  })

  it('sanzione Lieve: registra la scadenza reale di 15 giorni e i giorni rimasti', () => {
    const imp = impresaFondata({ meseFondazione: 1, meseCorrente: 4 })
    const inizio = new Date('2027-01-02T10:00:00.000Z')
    const esito = assegnaSanzione(imp, 'lieve', 'Registro non aggiornato', inizio)
    const sanzione = esito.impresa.sanzioni[0]
    const giorno = 24 * 60 * 60 * 1000
    expect(sanzione.dataScadenza).toBe(new Date(inizio.getTime() + 15 * giorno).toISOString())

    const fra5 = termineSanzioneLieve(sanzione, new Date(inizio.getTime() + 5 * giorno))
    expect(fra5?.scaduta).toBe(false)
    expect(fra5?.giorniRimasti).toBe(10)
    expect(testoTermineLieve(fra5!)).toBe('10 giorni rimasti')
    expect(descrizioneTermineLieve(sanzione, new Date(inizio.getTime() + 5 * giorno))).toContain('10 giorni rimasti')

    const quasi = termineSanzioneLieve(sanzione, new Date(inizio.getTime() + 15 * giorno - 1000))
    expect(quasi?.scaduta).toBe(false)
    expect(quasi?.giorniRimasti).toBe(1)
    expect(testoTermineLieve(quasi!)).toBe('1 giorno rimasto')

    const oltre = termineSanzioneLieve(sanzione, new Date(inizio.getTime() + 17 * giorno))
    expect(oltre?.scaduta).toBe(true)
    expect(oltre?.giorniRimasti).toBe(0)
    expect(testoTermineLieve(oltre!)).toBe('termine scaduto')
    expect(descrizioneTermineLieve(sanzione, new Date(inizio.getTime() + 17 * giorno))).toContain('termine scaduto il')

    const discordInTempo = riepilogoDiscord(esito.impresa, new Date(inizio.getTime() + 5 * giorno))
    expect(discordInTempo).toContain('scade il')
    expect(discordInTempo).toContain('10 giorni rimasti')
    const discordScaduta = riepilogoDiscord(esito.impresa, new Date(inizio.getTime() + 16 * giorno))
    expect(discordScaduta).toContain('termine scaduto')
    expect(discordScaduta).toContain('trasformarla in Grave')

    // Passando a Grave la scadenza della Lieve non serve più.
    const grave = trasformaSanzioneGrave(esito.impresa, sanzione.id).impresa
    expect(grave.sanzioni[0].dataScadenza).toBeUndefined()
    expect(termineSanzioneLieve(grave.sanzioni[0], inizio)).toBeNull()

    // Una sanzione Lieve vecchia, senza data, resta leggibile ma senza countdown.
    const vecchia: Impresa = {
      ...imp,
      sanzioni: [
        {
          id: 'sn-vecchia',
          gravita: 'lieve',
          descrizione: 'Vecchia',
          mese: 1,
          regolarizzata: false,
          meseInizioSospensione: null,
          multaPagata: false,
        },
      ],
    }
    expect(termineSanzioneLieve(vecchia.sanzioni[0], inizio)).toBeNull()
    expect(descrizioneTermineLieve(vecchia.sanzioni[0], inizio)).toBeNull()
    expect(riepilogoDiscord(vecchia, inizio)).toContain('entro 15 giorni')
  })

  it('sanzione Grave: multa 200, contratti e affitti fermi per 3 mesi, soci segnalati alla Camera', () => {
    let imp = impresaFondata({ meseFondazione: 1, meseCorrente: 4 })
    imp.affitti = [{ id: 'a1', nome: 'Magazzino', valoreStruttura: 200, percentuale: 0.1 }]
    imp.contratti = [{ id: 'c1', sigla: 'P.M.C.', socioId: imp.soci[0].id }]
    const grave = assegnaSanzione(imp, 'grave', 'Registro falsificato').impresa
    expect(segnalatoAllaCamera(grave)).toBe(true)
    const voci = preparaVoci(grave, 4)
    expect(voci.entrate).toHaveLength(0)
    expect(voci.spese.find((v) => v.riferimento?.tipo === 'sanzione')?.importo).toBe(200)
    // sospensione attiva per 3 mesi (4, 5, 6); dal 7 si riprende se non regolarizzata? No: fino alla regolarizzazione
    expect(sospensioneGraveAttiva(grave, 4)).toBe(true)
    expect(sospensioneGraveAttiva(grave, 6)).toBe(true)
    expect(sospensioneGraveAttiva(grave, 7)).toBe(true)
    const reg = regolarizzaSanzione(grave, grave.sanzioni[0].id).impresa
    expect(sospensioneGraveAttiva(reg, 7)).toBe(false)
  })

  it('sanzione Gravissima: scioglimento e confisca della cassa', () => {
    const imp = impresaFondata({ cassa: 300 })
    const sciolta = assegnaSanzione(imp, 'gravissima', 'Timbro contraffatto').impresa
    expect(sciolta.stato).toBe('sciolta')
    expect(sciolta.cassa).toBe(0)
  })

  it('la manutenzione non pagata genera un avviso per il master', () => {
    const imp = impresaFondata({ meseFondazione: 1, meseCorrente: 37 })
    const c = chiudiMese(imp, [{ voce: 'Vendite', importo: 100 }], [])
    expect(c.risultato.avvisi.some((a) => a.includes('Manutenzione scaduta'))).toBe(true)
  })

  it('pagando la manutenzione si crea la scadenza dopo 36 mesi', () => {
    const imp = impresaFondata({ meseFondazione: 1, meseCorrente: 37, cassa: 100 })
    const voci = preparaVoci(imp, 37)
    const manut = voci.spese.find((v) => v.riferimento?.tipo === 'manutenzione')
    expect(manut?.importo).toBe(15)
    const c = chiudiMese(imp, [], voci.spese)
    expect(c.impresa.scadenze.find((s) => s.meseScadenza === 37)?.pagata).toBe(true)
    expect(c.impresa.scadenze.some((s) => s.meseScadenza === 73 && !s.pagata)).toBe(true)
  })
})

describe('Requisiti persi e rimedio', () => {
  it('un mese per rimediare, poi si scende di Livello senza rimborsi', () => {
    let imp = impresaFondata()
    imp = aggiungiSocio(imp, { nome: 'Ciro', mestiere: 'Fabbro', livelloMestiere: 2, ruolo: 'socio' }, 2).impresa
    imp = rilasciaPatente(imp, imp.soci[2].id, 'P.M.T.').impresa
    imp.cassa = 5000
    imp = eseguiUpgrade(imp).impresa
    expect(imp.livello).toBe(2)
    // esce Ciro: restano 2 soci (<3) e nessuna P.M.T.
    imp = { ...imp, meseCorrente: 3 }
    imp = rimuoviSocio(imp, imp.soci[2].id, 'dimissioni').impresa
    // chiusura mese 3: requisiti non soddisfatti, parte il mese di rimedio
    const c3 = chiudiMese(imp, [{ voce: 'Vendite', importo: 100 }], [])
    expect(c3.impresa.livello).toBe(2)
    expect(c3.impresa.meseRimedio).toBe(4)
    // chiusura mese 4: ancora non soddisfatti, scende al Livello 1
    const c4 = chiudiMese(c3.impresa, [{ voce: 'Vendite', importo: 100 }], [])
    expect(c4.impresa.livello).toBe(1)
    expect(c4.impresa.stato).toBe('attiva')
  })

  it('una Bottega con meno di 2 soci dopo il mese di rimedio viene sciolta senza confisca', () => {
    let imp = impresaFondata()
    imp = rimuoviSocio(imp, imp.soci[1].id, 'dimissioni').impresa
    const c1 = chiudiMese(imp, [], [], 'chiusura')
    expect(c1.impresa.stato).toBe('attiva')
    expect(c1.impresa.meseRimedio).toBe(2)
    const c2 = chiudiMese(c1.impresa, [], [])
    expect(c2.impresa.stato).toBe('sciolta')
    expect(c2.impresa.cassa).toBeGreaterThan(0)
  })
})

describe('Alleanze e Joint Venture', () => {
  it('Alleanza Commerciale: fino a 3 Imprese, 20 Mo ciascuna, 3-12 mesi', () => {
    expect(erroriAlleanza(4, 6)).toHaveLength(1)
    expect(erroriAlleanza(2, 2)).toHaveLength(1)
    expect(erroriAlleanza(2, 13)).toHaveLength(1)
    expect(erroriAlleanza(3, 12)).toEqual([])
    expect(costoAlleanza(3)).toBe(60)
    const a = creaAlleanza('Rete dei Forni', [{ impresaId: 'a', nome: 'A' }, { impresaId: 'b', nome: 'B' }], 2, 6)
    expect(a.costoPerImpresa).toBe(20)
    expect(a.durataMesi).toBe(6)
  })

  it('Joint Venture: 30 Mo, utili e perdite in proporzione ai versamenti', () => {
    const jv = creaJointVenture('Spedizione', [
      { impresaId: 'a', nome: 'A', versamento: 300 },
      { impresaId: 'b', nome: 'B', versamento: 100 },
    ], 'Aria', 2)
    expect(jv.costoRegistrazione).toBe(30)
    expect(jv.budget).toBe(400)
    const utile = ripartoJointVenture(jv.partecipanti, 200)
    expect(utile.map((r) => r.importo)).toEqual([150, 50])
    const perdita = ripartoJointVenture(jv.partecipanti, -80)
    expect(perdita.map((r) => r.importo)).toEqual([-60, -20])
  })
})

describe('Riepilogo Discord', () => {
  it("contiene i dati dell'Impresa in Markdown", () => {
    const imp = impresaFondata()
    const testo = riepilogoDiscord(imp)
    expect(testo).toContain('## 🏛️ Bottega Test')
    expect(testo).toContain('Livello 1')
    expect(testo).toContain('Bottega Artigiana')
    expect(testo).toContain('Aria')
    expect(testo).toContain('Cassa')
  })
})

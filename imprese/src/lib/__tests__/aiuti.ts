import type { Impresa } from '../tipi'

/** Impresa di base per i test: usa solo i dati, senza passare dalla fondazione. */
export function contrattoTest(): Impresa {
  return {
    id: 'im-test',
    versione: 1,
    nome: 'Impresa Test',
    settore: 'Commercio',
    livello: 1,
    meseFondazione: 1,
    meseCorrente: 4,
    cassa: 30,
    riserva: 0,
    tassaAccantonata: 0,
    bonusCompetenza: 2,
    soci: [
      {
        id: 's1',
        nome: 'Aria',
        mestiere: 'Oste',
        livelloMestiere: 2,
        ruolo: 'responsabile',
        patenti: [{ sigla: 'P.M.C.', rilasciataMese: 1, scadenzaMese: 37 }],
      },
      {
        id: 's2',
        nome: 'Bram',
        mestiere: 'Sarto',
        livelloMestiere: 1,
        ruolo: 'contabile',
        patenti: [{ sigla: 'P.M.C.', rilasciataMese: 1, scadenzaMese: 37 }],
      },
    ],
    contratti: [],
    orto: 0,
    affitti: [],
    dipendenti: [],
    apprendisti: [],
    sceltaBeneficioL2: null,
    approvazioneCamera: false,
    produzioneFerma: false,
    sanzioni: [],
    scadenze: [],
    chiusure: [],
    storico: [],
    stato: 'attiva',
    meseRimedio: null,
  }
}

import { patenteValidaDelSocio } from './licenze'
import { regolamento } from './util'
import type { Impresa, Sigla } from './tipi'

export function apprendistiMassimi(): number {
  return regolamento.apprendisti.massimo
}

export function patenteApprendisti(): Sigla {
  return regolamento.apprendisti.patenteRichiesta as Sigla
}

/** Gli apprendisti si possono formare solo con un socio che ha la P.O.E. valida. */
export function puoFormareApprendisti(impresa: Impresa, mese: number = impresa.meseCorrente): boolean {
  const sigla = patenteApprendisti()
  return impresa.soci.some((s) => patenteValidaDelSocio(s, sigla, mese))
}

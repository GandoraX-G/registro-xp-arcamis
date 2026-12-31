import regolamento from '../data/regolamento.json'

/** Tutti i numeri delle regole vengono da questo file: nessun numero è scritto nei componenti. */
export { regolamento }

let contatore = 0

export function nuovoId(prefisso = 'id'): string {
  contatore += 1
  return `${prefisso}-${Date.now().toString(36)}-${contatore.toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function arrotonda(valore: number, decimali: number = regolamento.chiusuraMese.decimali): number {
  if (!Number.isFinite(valore)) return 0
  const fattore = 10 ** decimali
  return Math.round((valore + Number.EPSILON * Math.sign(valore || 1)) * fattore) / fattore
}

export function formattaMo(valore: number): string {
  return `${formattaNumero(valore)} ${regolamento.valuta}`
}

export function formattaNumero(valore: number, decimali: number = regolamento.chiusuraMese.decimali): string {
  return valore.toLocaleString('it-IT', {
    minimumFractionDigits: decimali,
    maximumFractionDigits: decimali,
  })
}

export function formattaPercentuale(valore: number): string {
  return `${formattaNumero(valore * 100, 0)}%`
}

/** Clona dati semplici (JSON): funziona anche con gli oggetti reattivi di Vue. */
export function clona<T>(valore: T): T {
  return JSON.parse(JSON.stringify(valore)) as T
}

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

/** Numero di orti in sede: accetta anche il vecchio valore sì/no (true → 1, false → 0). */
export function normalizzaOrti(valore: unknown): number {
  if (typeof valore === 'boolean') return valore ? 1 : 0
  const n = Number(valore)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(regolamento.orto.massimo, Math.trunc(n)))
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

/** Data locale italiana da una data ISO o da un oggetto Date. */
export function formattaData(valore: string | Date): string {
  const data = typeof valore === 'string' ? new Date(valore) : valore
  return Number.isNaN(data.getTime()) ? '' : data.toLocaleDateString('it-IT')
}

/** Clona dati semplici (JSON): funziona anche con gli oggetti reattivi di Vue. */
export function clona<T>(valore: T): T {
  return JSON.parse(JSON.stringify(valore)) as T
}

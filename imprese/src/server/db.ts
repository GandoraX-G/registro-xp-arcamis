// Tipi minimi per D1: bastano al codice del server e ai test, senza dipendere
// dai tipi di Cloudflare nel codice del browser.

export interface D1Risultato<T = Record<string, unknown>> {
  results: T[]
  success: boolean
}

export interface D1Istruzione {
  bind(...valori: unknown[]): D1Istruzione
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<D1Risultato<T>>
  run(): Promise<unknown>
}

export interface D1Database {
  prepare(sql: string): D1Istruzione
  batch(istruzioni: D1Istruzione[]): Promise<unknown>
  exec(sql: string): Promise<unknown>
}

export interface Env {
  DB: D1Database
}

export async function tutte<T>(db: D1Database, sql: string, ...parametri: unknown[]): Promise<T[]> {
  const r = await db.prepare(sql).bind(...parametri).all<T>()
  return r.results
}

export async function una<T>(db: D1Database, sql: string, ...parametri: unknown[]): Promise<T | null> {
  return db.prepare(sql).bind(...parametri).first<T>()
}

export async function esegui(db: D1Database, sql: string, ...parametri: unknown[]): Promise<void> {
  await db.prepare(sql).bind(...parametri).run()
}

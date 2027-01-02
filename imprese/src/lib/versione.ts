/** Messaggio mostrato quando due utenti salvano la stessa Impresa. */
export const MESSAGGIO_CONFLITTO_IMPRESA = "I dati dell'Impresa sono cambiati: ricarica la pagina prima di salvare."

/** Versione valida dell'Impresa: i dati vecchi senza versione partono da 1. */
export function versioneImpresa(impresa: { versione?: unknown }): number {
  const n = Math.trunc(Number(impresa.versione))
  return Number.isFinite(n) && n >= 1 ? n : 1
}

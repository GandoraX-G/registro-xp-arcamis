/** Errore con codice HTTP: il router lo trasforma in risposta JSON. */
export class HttpErrore extends Error {
  constructor(
    public stato: number,
    messaggio: string,
  ) {
    super(messaggio)
  }
}

export function rispostaJson(dati: unknown, stato = 200, cookie?: string): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' })
  if (cookie) headers.append('Set-Cookie', cookie)
  return new Response(JSON.stringify(dati), { status: stato, headers })
}

export function messaggioErrore(errore: unknown): string {
  return errore instanceof Error ? errore.message : 'Errore imprevisto'
}

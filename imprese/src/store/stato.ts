import { reactive } from 'vue'
import type { Alleanza, Impresa, JointVenture } from '../lib/tipi'
import { api, ApiErrore, azzeraConflitto, type RispostaAzione } from './api'

export const stato = reactive<{
  imprese: Impresa[]
  alleanze: Alleanza[]
  jointVenture: JointVenture[]
  caricato: boolean
}>({ imprese: [], alleanze: [], jointVenture: [], caricato: false })

export function messaggioErrore(e: unknown): string {
  return e instanceof ApiErrore || e instanceof Error ? e.message : 'Operazione non riuscita'
}

export function reimpostaStato(): void {
  azzeraConflitto()
  stato.imprese = []
  stato.alleanze = []
  stato.jointVenture = []
  stato.caricato = false
}

export async function caricaTutto(): Promise<void> {
  const [imprese, alleanze] = await Promise.all([api.imprese(), api.alleanze()])
  stato.imprese = imprese.imprese
  stato.alleanze = alleanze.alleanze
  stato.jointVenture = alleanze.jointVenture
  stato.caricato = true
}

export async function caricaImprese(): Promise<void> {
  stato.imprese = (await api.imprese()).imprese
  stato.caricato = true
}

export async function caricaAlleanze(): Promise<void> {
  const r = await api.alleanze()
  stato.alleanze = r.alleanze
  stato.jointVenture = r.jointVenture
}

export function trovaImpresa(id: string): Impresa | undefined {
  return stato.imprese.find((i) => i.id === id)
}

/** Sostituisce l'Impresa nello stato del browser con la versione arrivata dal server. */
export function aggiornaImpresa(nuova: Impresa): void {
  const idx = stato.imprese.findIndex((i) => i.id === nuova.id)
  if (idx >= 0) stato.imprese[idx] = nuova
  else stato.imprese.push(nuova)
}

export function rimuoviImpresaDalloStato(id: string): void {
  stato.imprese = stato.imprese.filter((i) => i.id !== id)
}

/** Invia un'azione al server e aggiorna l'Impresa nello stato. */
export async function azioneImpresa(id: string, tipo: string, dati: Record<string, unknown> = {}): Promise<RispostaAzione> {
  const versione = trovaImpresa(id)?.versione ?? 1
  const r = await api.azione(id, tipo, dati, versione)
  aggiornaImpresa(r.impresa)
  return r
}

export function esportaImpresa(impresa: Impresa): string {
  return JSON.stringify({ versione: 1, imprese: [impresa], alleanze: [], jointVenture: [] }, null, 2)
}

export function nomeFile(impresa: Impresa): string {
  return `impresa-${impresa.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'arcamis'}.json`
}

export function scaricaTesto(nome: string, contenuto: string, tipo = 'application/json'): void {
  const blob = new Blob([contenuto], { type: tipo })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  // Il rilascio dell'URL va rimandato: se avviene subito, il browser può scaricare un file vuoto.
  setTimeout(() => {
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, 5000)
}

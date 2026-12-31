import { reactive } from 'vue'
import type { Utente } from '../lib/tipi'
import { api, impostaGestore401 } from './api'
import { reimpostaStato } from './stato'

// L'account è quello del Registro: qui si legge soltanto la sessione già aperta.
export const sessione = reactive<{ utente: Utente | null; caricata: boolean }>({
  utente: null,
  caricata: false,
})

export async function caricaSessione(): Promise<void> {
  try {
    const r = await api.sessione()
    sessione.utente = r.utente
  } catch {
    sessione.utente = null
  } finally {
    sessione.caricata = true
  }
}

// Sessione scaduta o non valida (401): si torna alla schermata di accesso.
impostaGestore401(() => {
  sessione.utente = null
  reimpostaStato()
})

export async function esci(): Promise<void> {
  try {
    await api.logout()
  } catch {
    // Anche se la rete non risponde, l'utente esce da questa schermata.
  }
  sessione.utente = null
  reimpostaStato()
}

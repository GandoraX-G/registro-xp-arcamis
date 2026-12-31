<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '../store/api'
import { sessione } from '../store/sessione'
import { caricaImprese, esportaImpresa, messaggioErrore, nomeFile, rimuoviImpresaDalloStato, scaricaTesto, stato } from '../store/stato'
import { datiLivello } from '../lib/requisiti'
import { formattaMo } from '../lib/util'
import { riepilogoDiscord } from '../lib/discord'
import { segnalatoAllaCamera, sanzioniAperte } from '../lib/sanzioni'
import type { Impresa } from '../lib/tipi'

const emit = defineEmits<{ apri: [id: string]; nuova: [] }>()

const messaggio = ref('')
const errore = ref('')
const discordTesto = ref('')
const discordTitolo = ref('')
const copiato = ref(false)

onMounted(async () => {
  try {
    await caricaImprese()
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
})

function mostra(testo: string) {
  messaggio.value = testo
  errore.value = ''
}

function esportaUna(impresa: Impresa) {
  scaricaTesto(nomeFile(impresa), esportaImpresa(impresa))
  mostra(`Esportata l'Impresa "${impresa.nome}" in JSON.`)
}

async function rimuovi(impresa: Impresa) {
  if (!confirm(`Eliminare l'Impresa "${impresa.nome}" per tutti? L'operazione non si può annullare.`)) return
  try {
    await api.eliminaImpresa(impresa.id)
    rimuoviImpresaDalloStato(impresa.id)
    mostra('Impresa eliminata.')
  } catch (e) {
    errore.value = messaggioErrore(e)
    messaggio.value = ''
  }
}

function apriDiscord(impresa: Impresa) {
  discordTitolo.value = impresa.nome
  discordTesto.value = riepilogoDiscord(impresa)
  copiato.value = false
}

async function copia() {
  try {
    await navigator.clipboard.writeText(discordTesto.value)
    copiato.value = true
  } catch {
    copiato.value = false
    errore.value = 'Copia non riuscita: seleziona il testo e copialo a mano.'
  }
}

const eMaster = () => sessione.utente?.ruolo === 'master'
</script>

<template>
  <section id="sezione-imprese" class="card oro">
    <h2>Le Imprese del Regno</h2>
    <p class="muto">
      Crea e gestisci Imprese e Licenze: fondazione guidata, contratti, chiusura del mese, sanzioni e alleanze.
      I dati sono salvati sul server: ogni giocatore vede le Imprese collegate ai suoi soci, il master le vede tutte.
    </p>
    <div class="riga">
      <button id="nuova-impresa" class="btn primario" @click="emit('nuova')">+ Nuova Impresa</button>
    </div>
  </section>

  <div v-if="messaggio" class="avviso-box ok">{{ messaggio }}</div>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

  <section v-if="stato.imprese.length === 0" class="card">
    <h3>Nessuna Impresa</h3>
    <p class="muto">
      Premi «Nuova Impresa» per fondare la prima Bottega Artigiana. Se un tuo socio è già in un'Impresa, chiedi al master
      di collegarti a lui.
    </p>
  </section>

  <article v-for="impresa in stato.imprese" :key="impresa.id" class="card">
    <div class="riga spuntata">
      <div>
        <div class="societa-nome">{{ impresa.nome }}</div>
        <div class="piccolo muto">{{ impresa.settore || 'Settore non indicato' }}</div>
      </div>
      <div class="riga">
        <span class="badge oro">Liv. {{ impresa.livello }} · {{ datiLivello(impresa.livello).nome }}</span>
        <span class="badge">Mese {{ impresa.meseCorrente }}</span>
      </div>
    </div>

    <p class="spazio-sopra piccolo">
      Cassa <strong>{{ formattaMo(impresa.cassa) }}</strong> · Riserva <strong>{{ formattaMo(impresa.riserva) }}</strong>
      · Soci <strong>{{ impresa.soci.length }}</strong> · Contratti <strong>{{ impresa.contratti.length }}</strong>
    </p>

    <div
      class="riga"
      v-if="impresa.stato === 'sciolta' || segnalatoAllaCamera(impresa) || sanzioniAperte(impresa).length || impresa.meseRimedio !== null"
    >
      <span v-if="impresa.stato === 'sciolta'" class="badge ko">Sciolta</span>
      <span v-if="segnalatoAllaCamera(impresa)" class="badge ko">Segnalata alla Camera</span>
      <span v-if="sanzioniAperte(impresa).length" class="badge avviso">{{ sanzioniAperte(impresa).length }} sanzioni da regolarizzare</span>
      <span v-if="impresa.meseRimedio !== null" class="badge avviso">Requisiti da rimediare entro il mese {{ impresa.meseRimedio }}</span>
    </div>

    <div class="riga spazio-sopra">
      <button class="btn primario piccolo" @click="emit('apri', impresa.id)">Apri scheda</button>
      <button class="btn piccolo" @click="apriDiscord(impresa)">Riepilogo Discord</button>
      <button class="btn piccolo" @click="esportaUna(impresa)">Esporta JSON</button>
      <button v-if="eMaster()" class="btn piccolo pericolo" @click="rimuovi(impresa)">Elimina</button>
    </div>
  </article>

  <div v-if="discordTesto" class="velo" @click.self="discordTesto = ''">
    <div class="modale">
      <div class="riga spuntata">
        <h3>Riepilogo Discord · {{ discordTitolo }}</h3>
        <button class="btn piccolo" @click="discordTesto = ''">Chiudi</button>
      </div>
      <p class="piccolo muto">Copia il testo e incollalo su Discord.</p>
      <textarea readonly :value="discordTesto"></textarea>
      <div class="riga spazio-sopra">
        <button class="btn primario" @click="copia">{{ copiato ? 'Copiato!' : 'Copia testo' }}</button>
      </div>
    </div>
  </div>
</template>

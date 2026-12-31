<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Impresa } from '../lib/tipi'
import { azioneImpresa, messaggioErrore } from '../store/stato'
import { datiLivello, livelloMassimo, verificaUpgrade } from '../lib/requisiti'
import { formattaMo, regolamento } from '../lib/util'

const props = defineProps<{ impresa: Impresa }>()

const messaggio = ref('')
const errore = ref('')

const verifica = computed(() => verificaUpgrade(props.impresa))
const massimo = livelloMassimo()

const livelli = computed(() => regolamento.livelli)

async function sali() {
  messaggio.value = ''
  errore.value = ''
  const costoUpgrade = verifica.value.costo
  try {
    const r = await azioneImpresa(props.impresa.id, 'eseguiUpgrade')
    messaggio.value = `Upgrade fatto: ora sei al Livello ${r.impresa.livello}. Costo ${formattaMo(costoUpgrade)}. ${r.avvisi.join(' · ')}`
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}
</script>

<template>
  <div v-if="messaggio" class="avviso-box ok">{{ messaggio }}</div>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

  <section class="card">
    <h3>Livello attuale: {{ impresa.livello }} · {{ datiLivello(impresa.livello).nome }}</h3>
    <p class="piccolo muto">Manutenzione attuale: {{ formattaMo(datiLivello(impresa.livello).manutenzione) }} ogni {{ regolamento.tempo.manutenzioneMesi }} mesi.</p>

    <h4 class="spazio-sopra">I quattro Livelli</h4>
    <div v-for="l in livelli" :key="l.livello" class="card">
      <div class="riga spuntata">
        <strong>{{ l.livello }} · {{ l.nome }}</strong>
        <span v-if="impresa.livello === l.livello" class="badge oro">Livello attuale</span>
        <span v-else-if="impresa.livello > l.livello" class="badge ok">raggiunto</span>
        <span v-else class="badge">da raggiungere</span>
      </div>
      <div class="piccolo muto">
        Costo {{ formattaMo(l.costo) }} · Manutenzione {{ formattaMo(l.manutenzione) }} ogni {{ regolamento.tempo.manutenzioneMesi }} mesi
      </div>
      <ul class="lista-pulita piccolo">
        <li v-for="b in l.benefici" :key="b">+ {{ b }}</li>
      </ul>
    </div>
  </section>

  <section v-if="impresa.livello >= massimo" class="card">
    <h3>Livello massimo raggiunto</h3>
    <p class="muto">La Grande Corporazione è il Livello più alto.</p>
  </section>

  <section v-else-if="verifica.livelloTarget !== null" class="card oro">
    <h3>Upgrade al Livello {{ verifica.livelloTarget }} · {{ verifica.nomeTarget }}</h3>
    <p class="piccolo muto">
      Costo di espansione: <strong>{{ formattaMo(verifica.costo) }}</strong> (dalla cassa).
      Manutenzione del nuovo Livello: {{ formattaMo(datiLivello(verifica.livelloTarget).manutenzione) }} ogni {{ regolamento.tempo.manutenzioneMesi }} mesi.
    </p>

    <h4>Requisiti</h4>
    <ul class="lista-pulita">
      <li v-for="r in verifica.requisiti" :key="r.chiave">
        <span :class="['badge', r.soddisfatto ? 'ok' : 'ko']">{{ r.soddisfatto ? 'Soddisfatto' : 'Mancante' }}</span>
        <strong> {{ r.etichetta }}</strong>
        <div class="piccolo muto">{{ r.dettaglio }}</div>
      </li>
    </ul>

    <p v-if="!verifica.puoSalire" class="avviso-box spazio-sopra">
      Mancano {{ verifica.mancanti.length }} requisiti. Sistema soci, patenti o chiedi al master la conferma della Camera.
    </p>
    <p v-else class="avviso-box ok spazio-sopra">Tutti i requisiti sono soddisfatti: puoi salire di Livello.</p>

    <button class="btn primario" :disabled="!verifica.puoSalire" @click="sali">
      Sali al Livello {{ verifica.livelloTarget }} · {{ formattaMo(verifica.costo) }}
    </button>
    <p v-if="verifica.livelloTarget === massimo" class="piccolo muto spazio-sopra">
      Il Livello 4 richiede anche l'approvazione della Camera: il master la conferma dalla Vista Master.
    </p>
  </section>
</template>

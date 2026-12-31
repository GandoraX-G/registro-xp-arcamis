<script setup lang="ts">
import { computed } from 'vue'
import type { Impresa } from '../lib/tipi'
import { movimentiCassa, riepilogoCassa, totaliMovimenti } from '../lib/cassa'
import { formattaMo } from '../lib/util'

const props = defineProps<{ impresa: Impresa }>()

const saldi = computed(() => riepilogoCassa(props.impresa))
const movimenti = computed(() => movimentiCassa(props.impresa))
const totali = computed(() => totaliMovimenti(movimenti.value))
const chiusureInverse = computed(() => [...props.impresa.chiusure].reverse())
</script>

<template>
  <div v-if="impresa.cassa < 0" class="avviso-box errore">
    Cassa negativa: {{ formattaMo(impresa.cassa) }}.
  </div>

  <!-- Saldi -->
  <section class="card oro">
    <h3>Cassa dell'Impresa</h3>
    <div class="griglia tre">
      <div>
        <div class="piccolo muto">Cassa</div>
        <strong>{{ formattaMo(saldi.cassa) }}</strong>
      </div>
      <div>
        <div class="piccolo muto">Fondo di Riserva</div>
        <strong>{{ formattaMo(saldi.riserva) }}</strong>
      </div>
      <div>
        <div class="piccolo muto">Tassa Camera accantonata</div>
        <strong>{{ formattaMo(saldi.tassaAccantonata) }}</strong>
      </div>
    </div>
    <p class="piccolo muto spazio-sopra">
      Disponibile tra cassa e Riserva: <strong>{{ formattaMo(saldi.disponibile) }}</strong>.
      La Riserva si usa solo per coprire le perdite, dopo la cassa. La Tassa Camera accantonata si versa a fine trimestre.
    </p>
  </section>

  <!-- Movimenti -->
  <section class="card">
    <h3>Movimenti di cassa</h3>
    <p class="piccolo muto">
      Dal più recente. Le chiusure mensili riportano la variazione reale della cassa (utile netto o perdita coperta dalla
      cassa). Gli altri movimenti vengono dallo storico: investimenti, patenti, uscite dei soci, sanzioni e correzioni del
      master.
    </p>
    <p v-if="movimenti.length === 0" class="muto">Nessun movimento registrato.</p>
    <template v-else>
      <div class="scroll">
        <table class="tabella">
          <thead>
            <tr>
              <th>Mese</th>
              <th>Movimento</th>
              <th class="num">Importo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(m, i) in movimenti" :key="i">
              <td><span class="badge">Mese {{ m.mese }}</span></td>
              <td>{{ m.descrizione }}</td>
              <td class="num">{{ m.importo >= 0 ? '+' : '−' }} {{ formattaMo(Math.abs(m.importo)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="piccolo muto spazio-sopra">
        Entrate totali {{ formattaMo(totali.entrate) }} · Uscite totali {{ formattaMo(totali.uscite) }}.
      </p>
    </template>
  </section>

  <!-- Chiusure -->
  <section class="card">
    <h3>Chiusure mensili</h3>
    <p v-if="chiusureInverse.length === 0" class="muto">Nessuna chiusura registrata.</p>
    <div v-else class="scroll">
      <table class="tabella">
        <thead>
          <tr>
            <th>Mese</th>
            <th class="num">Fatturato</th>
            <th class="num">Spese</th>
            <th class="num">Utile / Perdita</th>
            <th class="num">Cassa dopo</th>
            <th class="num">Riserva dopo</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in chiusureInverse" :key="c.mese">
            <td><span class="badge">Mese {{ c.mese }}</span></td>
            <td class="num">{{ formattaMo(c.fatturato) }}</td>
            <td class="num">{{ formattaMo(c.spese.reduce((s, v) => s + v.importo, 0)) }}</td>
            <td class="num">
              {{ c.base >= 0 ? `+ ${formattaMo(c.utileNetto)}` : `− ${formattaMo(c.perdita)}` }}
            </td>
            <td class="num">{{ formattaMo(c.cassaDopo) }}</td>
            <td class="num">{{ formattaMo(c.riservaDopo) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="piccolo muto spazio-sopra">Il dettaglio di entrate e spese è nella scheda «Chiusura mese».</p>
  </section>
</template>

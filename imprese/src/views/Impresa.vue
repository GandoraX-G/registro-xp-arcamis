<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../store/api'
import { aggiornaImpresa, messaggioErrore, trovaImpresa } from '../store/stato'
import SchedaPanel from '../components/SchedaPanel.vue'
import SociPanel from '../components/SociPanel.vue'
import ContrattiPanel from '../components/ContrattiPanel.vue'
import ChiusuraPanel from '../components/ChiusuraPanel.vue'
import CassaPanel from '../components/CassaPanel.vue'
import RegistroPanel from '../components/RegistroPanel.vue'
import UpgradePanel from '../components/UpgradePanel.vue'
import { datiLivello } from '../lib/requisiti'

const props = defineProps<{ impresaId: string }>()
const emit = defineEmits<{ indietro: [] }>()

const impresa = computed(() => trovaImpresa(props.impresaId))
const erroreCaricamento = ref('')

onMounted(async () => {
  if (trovaImpresa(props.impresaId)) return
  try {
    const r = await api.impresa(props.impresaId)
    aggiornaImpresa(r.impresa)
  } catch (e) {
    erroreCaricamento.value = messaggioErrore(e)
  }
})

// Se l'Impresa viene sciolta mentre si è su un'altra scheda, torna alla Scheda.
watch(
  () => impresa.value?.stato,
  (stato) => {
    if (stato === 'sciolta' && tab.value !== 'scheda' && tab.value !== 'registro') tab.value = 'scheda'
  },
)

const tabs = [
  { id: 'scheda', testo: 'Scheda' },
  { id: 'soci', testo: 'Soci e Licenze' },
  { id: 'contratti', testo: 'Contratti ed Entrate' },
  { id: 'cassa', testo: 'Cassa' },
  { id: 'registro', testo: 'Registro Entrate/Uscite' },
  { id: 'chiusura', testo: 'Chiusura mese' },
  { id: 'upgrade', testo: 'Upgrade' },
] as const

const tab = ref<(typeof tabs)[number]['id']>('scheda')
const tabsVisibili = computed(() =>
  impresa.value?.stato === 'attiva' ? tabs : tabs.filter((t) => t.id === 'scheda' || t.id === 'registro'),
)
</script>

<template>
  <div class="riga spazio-sotto">
    <button class="btn piccolo" @click="emit('indietro')">← Tutte le Imprese</button>
  </div>

  <section v-if="!impresa" class="card">
    <h3>Impresa non trovata</h3>
    <p class="muto">{{ erroreCaricamento || "Può essere stata eliminata, oppure il tuo account non è collegato a nessun suo socio." }}</p>
  </section>

  <template v-else>
    <section class="card oro">
      <div class="riga spuntata">
        <div>
          <h2>{{ impresa.nome }}</h2>
          <div class="piccolo muto">{{ impresa.settore }}</div>
        </div>
        <div class="riga">
          <span class="badge oro">Liv. {{ impresa.livello }} · {{ datiLivello(impresa.livello).nome }}</span>
          <span class="badge">Mese {{ impresa.meseCorrente }}</span>
          <span v-if="impresa.stato === 'sciolta'" class="badge ko">Sciolta</span>
        </div>
      </div>
    </section>

    <div v-if="impresa.stato === 'sciolta'" class="avviso-box errore">
      Impresa sciolta: i dati sono in sola lettura.
    </div>
    <nav class="tabs sottotabs">
      <button v-for="t in tabsVisibili" :key="t.id" :class="{ active: tab === t.id }" @click="tab = t.id">{{ t.testo }}</button>
    </nav>

    <RegistroPanel v-if="tab === 'registro'" :impresa="impresa" />
    <SchedaPanel v-else-if="impresa.stato !== 'attiva' || tab === 'scheda'" :impresa="impresa" />
    <SociPanel v-else-if="tab === 'soci'" :impresa="impresa" />
    <ContrattiPanel v-else-if="tab === 'contratti'" :impresa="impresa" />
    <CassaPanel v-else-if="tab === 'cassa'" :impresa="impresa" />
    <ChiusuraPanel v-else-if="tab === 'chiusura'" :impresa="impresa" />
    <UpgradePanel v-else :impresa="impresa" />
  </template>
</template>

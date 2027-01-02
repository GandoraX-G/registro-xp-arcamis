<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { caricaSessione, esci, sessione } from './store/sessione'
import { useTour } from './composables/useTour'
import { caricaTutto, messaggioErrore } from './store/stato'
import { conflittoImpresa } from './store/api'
import Login from './views/Login.vue'
import Home from './views/Home.vue'
import Fondazione from './views/Fondazione.vue'
import ImpresaView from './views/Impresa.vue'
import Master from './views/Master.vue'
import Alleanze from './views/Alleanze.vue'

type Vista =
  | { nome: 'home' }
  | { nome: 'fondazione' }
  | { nome: 'impresa'; id: string }
  | { nome: 'master' }
  | { nome: 'alleanze' }

type VistaSemplice = 'home' | 'fondazione' | 'master' | 'alleanze'

const vista = ref<Vista>({ nome: 'home' })
const caricamento = ref(false)
const errore = ref('')

const eMaster = computed(() => sessione.utente?.ruolo === 'master')
const soloImprese = computed(() => !!sessione.utente?.soloImprese)
const etichettaRuolo = computed(() => (eMaster.value ? 'Master' : 'Giocatore'))

const testata = computed(() => {
  switch (vista.value.nome) {
    case 'fondazione':
      return { titolo: 'Nuova Impresa', sottotitolo: 'Fondazione guidata: nome, settore, soci e patenti iniziali.' }
    case 'impresa':
      return { titolo: 'Scheda Impresa', sottotitolo: 'Licenze, contratti, chiusura del mese e avanzamento di livello.' }
    case 'master':
      return { titolo: 'Vista Master', sottotitolo: 'Tutte le Imprese, giocatori, sanzioni, correzioni e backup.' }
    case 'alleanze':
      return { titolo: 'Alleanze e Joint Venture', sottotitolo: 'Patti commerciali e società tra le Imprese del Regno.' }
    default:
      return { titolo: 'Imprese & Licenze', sottotitolo: 'Le Imprese del Regno e la Camera del Commercio.' }
  }
})

function sezioneAttiva(): string {
  if (vista.value.nome === 'master') return 'master'
  if (vista.value.nome === 'alleanze') return 'alleanze'
  return 'imprese'
}

async function caricaDati() {
  errore.value = ''
  caricamento.value = true
  try {
    await caricaTutto()
  } catch (e) {
    errore.value = messaggioErrore(e)
  } finally {
    caricamento.value = false
  }
}

onMounted(async () => {
  await caricaSessione()
  if (sessione.utente) {
    await caricaDati()
    await nextTick()
    forseAvviaTour()
  }
})

async function dopoAccesso() {
  await caricaSessione()
  if (!sessione.utente) return
  vista.value = { nome: 'home' }
  await caricaDati()
  await nextTick()
  forseAvviaTour()
}

async function disconnetti() {
  chiudiTour(false)
  await esci()
  vista.value = { nome: 'home' }
  errore.value = ''
}

function apri(id: string) {
  vista.value = { nome: 'impresa', id }
}

function ricaricaPagina() {
  window.location.reload()
}

const visteSemplici: Record<VistaSemplice, Vista> = {
  home: { nome: 'home' },
  fondazione: { nome: 'fondazione' },
  master: { nome: 'master' },
  alleanze: { nome: 'alleanze' },
}

function vaiA(nome: VistaSemplice) {
  // La Vista Master è riservata agli account admin del Registro (ruolo master).
  if (nome === 'master' && !eMaster.value) return
  vista.value = { ...visteSemplici[nome] } as Vista
}

function vai(nome: VistaSemplice) {
  vaiA(nome)
}

// --- Tour guidato ---
const {
  tour,
  tourBox,
  tourCard,
  cardTour,
  passiTour,
  ultimoPasso,
  vaiPasso,
  avviaTour,
  chiudiTour,
  forseAvviaTour,
} = useTour({
  eMaster,
  vistaAttuale: () => vista.value.nome,
  vaiA,
})
</script>

<template>
  <div v-if="!sessione.caricata" class="auth">
    <div class="authbox"><p class="sub">✦ &nbsp;Preparazione degli annali…</p></div>
  </div>

  <main v-else-if="!sessione.utente" class="auth">
    <Login @entrato="dopoAccesso" />
  </main>

  <div v-else class="layout">
    <aside class="side">
      <div class="brand">
        <div class="sigil" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M4 20V9l5-3v14M9 20V4l6-1v17M15 20v-9l5 2v7M3 20h18" />
          </svg>
        </div>
        <div>
          <b>ARCAMIS</b>
          <small>Imprese &amp; Licenze</small>
        </div>
      </div>
      <nav id="nav-principale" class="nav" aria-label="Navigazione Imprese e Licenze">
        <button
          id="nav-imprese"
          type="button"
          class="navtab"
          :class="{ active: sezioneAttiva() === 'imprese' }"
          :aria-current="sezioneAttiva() === 'imprese' ? 'page' : undefined"
          @click="vai('home')"
        >
          <span class="navicon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M4 20V9l5-3v14M9 20V4l6-1v17M15 20v-9l5 2v7M3 20h18" />
            </svg>
          </span>
          <span class="navlabel">Imprese</span>
        </button>
        <button
          v-if="eMaster"
          id="nav-master"
          type="button"
          class="navtab"
          :class="{ active: sezioneAttiva() === 'master' }"
          :aria-current="sezioneAttiva() === 'master' ? 'page' : undefined"
          @click="vai('master')"
        >
          <span class="navicon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M4 7h5M13 7h7M4 12h9M17 12h3M4 17h3M11 17h9" />
              <circle cx="11" cy="7" r="2" />
              <circle cx="15" cy="12" r="2" />
              <circle cx="9" cy="17" r="2" />
            </svg>
          </span>
          <span class="navlabel">Vista Master</span>
        </button>
        <button
          id="nav-alleanze"
          type="button"
          class="navtab"
          :class="{ active: sezioneAttiva() === 'alleanze' }"
          :aria-current="sezioneAttiva() === 'alleanze' ? 'page' : undefined"
          @click="vai('alleanze')"
        >
          <span class="navicon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M8.5 12.5 11 15a2.2 2.2 0 0 0 3.1-3.1L8.6 6.4a3.6 3.6 0 0 0-5.1 5.1l1.7 1.7" />
              <path d="M15.5 11.5 13 9a2.2 2.2 0 0 0-3.1 3.1l5.5 5.5a3.6 3.6 0 0 0 5.1-5.1l-1.7-1.7" />
            </svg>
          </span>
          <span class="navlabel">Alleanze e JV</span>
        </button>
      </nav>
      <div class="sidefoot">
        <span class="tag">{{ etichettaRuolo }} · {{ sessione.utente.username }}</span>
      </div>
    </aside>

    <main class="main">
      <header class="top">
        <div>
          <div class="eyebrow">Camera del Commercio · U.R.V.</div>
          <h1>{{ testata.titolo }}</h1>
          <p class="sub">{{ testata.sottotitolo }}</p>
        </div>
        <div id="barra-account" class="top-actions">
          <button type="button" class="quiet" @click="avviaTour">✦ Guida</button>
          <a v-if="!soloImprese" class="quiet btnlink" href="/">← Registro</a>
          <button type="button" class="quiet" @click="disconnetti">Esci</button>
        </div>
      </header>

      <div v-if="errore" class="avviso-box errore">{{ errore }}</div>
      <div v-if="conflittoImpresa.attivo" class="avviso-box errore riga spuntata" role="alert">
        <span>I dati dell'Impresa sono cambiati: ricarica la pagina prima di salvare.</span>
        <button type="button" class="btn piccolo primario" @click="ricaricaPagina">Ricarica</button>
      </div>
      <section v-if="caricamento" class="card"><p class="sub">Caricamento dei dati…</p></section>
      <Home v-else-if="vista.nome === 'home'" @apri="apri" @nuova="vista = { nome: 'fondazione' }" />
      <Fondazione v-else-if="vista.nome === 'fondazione'" @creata="apri" @annulla="vai('home')" />
      <ImpresaView v-else-if="vista.nome === 'impresa'" :impresa-id="vista.id" @indietro="vai('home')" />
      <Master v-else-if="vista.nome === 'master' && eMaster" @apri="apri" @cambiato="caricaDati" />
      <Alleanze v-else />
    </main>
  </div>

  <div v-if="tour.attiva" id="tourLayer" :class="{ 'tour-dim': !tourBox }">
    <div
      v-if="tourBox"
      id="tourRing"
      :style="{ left: tourBox.left + 'px', top: tourBox.top + 'px', width: tourBox.width + 'px', height: tourBox.height + 'px' }"
    ></div>
    <div
      id="tourCard"
      ref="cardTour"
      role="dialog"
      aria-labelledby="tourTitle"
      :style="{ left: tourCard.left, top: tourCard.top }"
    >
      <div class="tour-meta">Passo {{ tour.indice + 1 }} di {{ passiTour.length }}</div>
      <h3 id="tourTitle">{{ passiTour[tour.indice]?.titolo }}</h3>
      <p>{{ passiTour[tour.indice]?.testo }}</p>
      <div class="tour-actions">
        <button type="button" class="quiet" @click="chiudiTour(true)">Salta</button>
        <button type="button" class="quiet" :disabled="tour.indice === 0" @click="vaiPasso(tour.indice - 1)">Indietro</button>
        <button
          type="button"
          class="action"
          @click="ultimoPasso ? chiudiTour(true) : vaiPasso(tour.indice + 1)"
        >
          {{ ultimoPasso ? 'Fine' : 'Avanti' }}
        </button>
      </div>
    </div>
  </div>
</template>

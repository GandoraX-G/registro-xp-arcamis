<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { caricaSessione, esci, sessione } from './store/sessione'
import { caricaTutto, messaggioErrore } from './store/stato'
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

interface PassoTour {
  titolo: string
  testo: string
  vista?: Vista['nome']
  selettore?: string
}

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
  window.addEventListener('keydown', tastoGlobal)
  await caricaSessione()
  if (sessione.utente) {
    await caricaDati()
    await nextTick()
    forseAvviaTour()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', tastoGlobal)
  window.removeEventListener('scroll', posizionaTour, true)
  window.removeEventListener('resize', posizionaTour)
  cancelAnimationFrame(rafTour)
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

function creaVista(nome: Vista['nome']): Vista {
  if (nome === 'fondazione') return { nome: 'fondazione' }
  if (nome === 'master') return { nome: 'master' }
  if (nome === 'alleanze') return { nome: 'alleanze' }
  if (nome === 'impresa') return { nome: 'impresa', id: '' }
  return { nome: 'home' }
}

function vai(nome: 'home' | 'master' | 'alleanze') {
  vista.value = creaVista(nome)
}

// --- Tour guidato ---
const CHIAVE_TOUR = 'arcamis-imprese-tour-v1-'
const tour = reactive({ attiva: false, indice: 0 })
const tourBox = ref<{ left: number; top: number; width: number; height: number } | null>(null)
const tourCard = ref<{ left: string; top: string }>({ left: '10px', top: '10px' })
const cardTour = ref<HTMLElement | null>(null)
let rafTour = 0

const passiTour = computed<PassoTour[]>(() => {
  const base: PassoTour[] = [
    {
      titolo: 'Tutorial guidato',
      testo: 'Ti mostro in pochi passi come usare Imprese & Licenze. Segui le caselle illuminate e premi «Avanti».',
    },
    {
      titolo: 'Il menu',
      testo: 'Qui scegli la sezione: Imprese (le Imprese a cui sei collegato), Vista Master (solo il master) e Alleanze e JV.',
      selettore: '#nav-principale',
    },
    {
      titolo: 'Le Imprese',
      testo: 'Qui trovi le tue Imprese: ogni giocatore vede quelle collegate ai suoi soci, il master le vede tutte.',
      vista: 'home',
      selettore: '#sezione-imprese',
    },
    {
      titolo: 'Fonda una nuova Impresa',
      testo: 'Da qui parte la fondazione guidata: nome, settore, soci e patenti iniziali.',
      vista: 'home',
      selettore: '#nuova-impresa',
    },
    {
      titolo: 'Alleanze e Joint Venture',
      testo: 'Qui registri le alleanze commerciali e le Joint Venture tra le Imprese.',
      vista: 'alleanze',
      selettore: '#nav-alleanze',
    },
  ]
  if (eMaster.value) {
    base.push(
      {
        titolo: 'La Vista Master',
        testo: 'Solo il master vede tutte le Imprese, collega i giocatori ai soci e assegna sanzioni.',
        vista: 'master',
        selettore: '#master-imprese',
      },
      {
        titolo: 'Giocatori e soci',
        testo: 'Collega ogni giocatore a un socio: da quel momento vede e gestisce l’Impresa.',
        vista: 'master',
        selettore: '#master-collegamenti',
      },
      {
        titolo: 'Il backup',
        testo: 'Esporta il backup JSON di Imprese, alleanze e Joint Venture. Le note private del master sono incluse.',
        vista: 'master',
        selettore: '#master-backup',
      },
    )
  }
  base.push(
    {
      titolo: 'Il tuo account',
      testo: '«✦ Guida» riapre questo tutorial. «Esci» chiude la sessione. «← Registro» riporta al Registro.',
      selettore: '#barra-account',
    },
    { titolo: 'Fine del tutorial', testo: 'Hai finito. Puoi riaprire la guida con «✦ Guida» in alto a destra.' },
  )
  return base
})

const ultimoPasso = computed(() => tour.indice >= passiTour.value.length - 1)

function chiaveTour(): string {
  return CHIAVE_TOUR + (sessione.utente?.ruolo ?? 'giocatore')
}

function posizionaTour() {
  if (!tour.attiva) return
  const passo = passiTour.value[tour.indice]
  const el = passo?.selettore ? document.querySelector<HTMLElement>(passo.selettore) : null
  const vw = window.innerWidth
  const vh = window.innerHeight
  const cw = Math.min(340, vw - 20)
  if (!el) {
    tourBox.value = null
    tourCard.value = { left: `${(vw - cw) / 2}px`, top: `${Math.max(16, (vh - 200) / 2)}px` }
    return
  }
  const r = el.getBoundingClientRect()
  tourBox.value = { left: r.left - 6, top: r.top - 6, width: r.width + 12, height: r.height + 12 }
  const ch = cardTour.value?.offsetHeight ?? 180
  let top = r.bottom + 14
  if (top + ch > vh - 12) top = r.top - 14 - ch
  if (top < 12) top = Math.max(12, vh - ch - 12)
  let left = r.left + r.width / 2 - cw / 2
  left = Math.max(10, Math.min(left, vw - cw - 10))
  tourCard.value = { left: `${left}px`, top: `${top}px` }
}

async function mostraPasso(i: number) {
  const passo = passiTour.value[i]
  if (!passo) return
  if (passo.vista && vista.value.nome !== passo.vista) vista.value = creaVista(passo.vista)
  tour.indice = i
  await nextTick()
  const el = passo.selettore ? document.querySelector<HTMLElement>(passo.selettore) : null
  if (el) {
    el.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }
  let frames = 12
  cancelAnimationFrame(rafTour)
  const attendi = () => {
    posizionaTour()
    if (--frames > 0) rafTour = requestAnimationFrame(attendi)
  }
  rafTour = requestAnimationFrame(attendi)
}

function vaiPasso(i: number) {
  if (i < 0) return
  if (i >= passiTour.value.length) {
    chiudiTour(true)
    return
  }
  void mostraPasso(i)
}

function avviaTour() {
  tour.attiva = true
  tour.indice = 0
  window.addEventListener('scroll', posizionaTour, true)
  window.addEventListener('resize', posizionaTour)
  void mostraPasso(0)
}

function chiudiTour(visto: boolean) {
  if (visto && sessione.utente) {
    try {
      localStorage.setItem(chiaveTour(), '1')
    } catch {
      // Senza localStorage il tour si ripropone al prossimo accesso.
    }
  }
  cancelAnimationFrame(rafTour)
  window.removeEventListener('scroll', posizionaTour, true)
  window.removeEventListener('resize', posizionaTour)
  tour.attiva = false
  tour.indice = 0
  tourBox.value = null
  if (visto) vista.value = { nome: 'home' }
}

function forseAvviaTour() {
  if (!sessione.utente || tour.attiva) return
  try {
    if (localStorage.getItem(chiaveTour())) return
  } catch {
    // Procedi pure: il tour è solo un aiuto.
  }
  avviaTour()
}

function tastoGlobal(e: KeyboardEvent) {
  if (e.key === 'Escape' && tour.attiva && !document.querySelector('.velo')) chiudiTour(true)
}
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
      <section v-if="caricamento" class="card"><p class="sub">Caricamento dei dati…</p></section>
      <Home v-else-if="vista.nome === 'home'" @apri="apri" @nuova="vista = { nome: 'fondazione' }" />
      <Fondazione v-else-if="vista.nome === 'fondazione'" @creata="apri" @annulla="vai('home')" />
      <ImpresaView v-else-if="vista.nome === 'impresa'" :impresa-id="vista.id" @indietro="vai('home')" />
      <Master v-else-if="vista.nome === 'master'" @apri="apri" @cambiato="caricaDati" />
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

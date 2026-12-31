<script setup lang="ts">
import { onMounted, ref } from 'vue'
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

const vista = ref<Vista>({ nome: 'home' })
const caricamento = ref(false)
const errore = ref('')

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
  if (sessione.utente) await caricaDati()
})

async function dopoAccesso() {
  await caricaSessione()
  if (!sessione.utente) return
  vista.value = { nome: 'home' }
  await caricaDati()
}

async function disconnetti() {
  await esci()
  vista.value = { nome: 'home' }
  errore.value = ''
}

function apri(id: string) {
  vista.value = { nome: 'impresa', id }
}
</script>

<template>
  <header class="topbar">
    <h1>Imprese &amp; Licenze <span>di Arcamis</span></h1>
    <div class="sottotitolo">Camera del Commercio · U.R.V.</div>
    <div v-if="sessione.utente" class="riga utente-barra">
      <span class="badge oro">{{ sessione.utente.ruolo === 'master' ? 'Master' : 'Giocatore' }} · {{ sessione.utente.username }}</span>
      <a class="btn piccolo" href="/">← Registro</a>
      <button class="btn piccolo" @click="disconnetti">Esci</button>
    </div>
  </header>

  <main v-if="!sessione.caricata">
    <section class="card"><p class="muto">Caricamento…</p></section>
  </main>

  <main v-else-if="!sessione.utente">
    <Login @entrato="dopoAccesso" />
  </main>

  <template v-else>
    <nav class="tabs">
      <button
        :class="{ active: vista.nome === 'home' || vista.nome === 'impresa' || vista.nome === 'fondazione' }"
        @click="vista = { nome: 'home' }"
      >
        Imprese
      </button>
      <button v-if="sessione.utente.ruolo === 'master'" :class="{ active: vista.nome === 'master' }" @click="vista = { nome: 'master' }">
        Vista Master
      </button>
      <button :class="{ active: vista.nome === 'alleanze' }" @click="vista = { nome: 'alleanze' }">Alleanze e JV</button>
    </nav>

    <main>
      <div v-if="errore" class="avviso-box errore">{{ errore }}</div>
      <section v-if="caricamento" class="card"><p class="muto">Caricamento dei dati…</p></section>
      <Home v-else-if="vista.nome === 'home'" @apri="apri" @nuova="vista = { nome: 'fondazione' }" />
      <Fondazione v-else-if="vista.nome === 'fondazione'" @creata="apri" @annulla="vista = { nome: 'home' }" />
      <ImpresaView v-else-if="vista.nome === 'impresa'" :impresa-id="vista.id" @indietro="vista = { nome: 'home' }" />
      <Master v-else-if="vista.nome === 'master'" @apri="apri" @cambiato="caricaDati" />
      <Alleanze v-else />
    </main>
  </template>
</template>

<script setup lang="ts">
const emit = defineEmits<{ entrato: [] }>()
</script>

<template>
  <div class="authbox">
    <div class="brand auth-brand">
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
    <div class="eyebrow">Camera del Commercio · U.R.V.</div>
    <h1>Accesso richiesto</h1>
    <p class="sub">
      Imprese &amp; Licenze usa gli stessi account del Registro: entra dalla pagina principale, poi torna qui.
    </p>
    <div class="riga auth-azioni">
      <a class="action btnlink" href="/">Vai al Registro per accedere</a>
      <button type="button" class="quiet" @click="emit('entrato')">Ho già fatto l'accesso</button>
    </div>
    <p class="sub piccolo">
      Gli amministratori del Registro sono i master delle Imprese; gli altri account sono giocatori. Gli account
      «Player» possono usare solo Imprese &amp; Licenze.
    </p>
  </div>
</template>

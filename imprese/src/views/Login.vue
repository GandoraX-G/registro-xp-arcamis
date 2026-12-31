<script setup lang="ts">
const emit = defineEmits<{ entrato: [] }>()
</script>

<template>
  <section class="card oro modulo-accesso">
    <h2>Accesso richiesto</h2>
    <p class="muto">
      Imprese &amp; Licenze usa gli stessi account del Registro: entra dalla pagina principale, poi torna qui.
    </p>
    <div class="riga">
      <a class="btn primario" href="/">Vai al Registro per accedere</a>
      <button class="btn" @click="emit('entrato')">Ho già fatto l'accesso</button>
    </div>
    <p class="piccolo muto spazio-sopra">
      Gli amministratori del Registro sono i master delle Imprese; gli altri account sono giocatori.
    </p>
  </section>
</template>

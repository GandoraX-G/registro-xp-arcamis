<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '../store/api'
import { caricaAlleanze, messaggioErrore, stato } from '../store/stato'
import type { Alleanza, JointVenture, Partecipante, PartecipanteJV } from '../lib/tipi'
import {
  budgetJointVenture,
  costoAlleanza,
  costoTotaleAlleanza,
  erroriAlleanza,
  erroriJointVenture,
  meseFineAlleanza,
  ripartoJointVenture,
} from '../lib/alleanze'
import { formattaMo, formattaNumero, formattaPercentuale, regolamento } from '../lib/util'

const messaggio = ref('')
const errore = ref('')

function pulisci() {
  messaggio.value = ''
  errore.value = ''
}

onMounted(async () => {
  try {
    await caricaAlleanze()
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
})

// Alleanza Commerciale
const alleanza = reactive({ nome: '', meseInizio: 1, durataMesi: 6 })
const partecipanti = ref<Partecipante[]>([
  { impresaId: null, nome: '' },
  { impresaId: null, nome: '' },
])

const partecipantiPieni = computed(() => partecipanti.value.filter((p) => p.nome.trim().length > 0))
const erroriAll = computed(() => erroriAlleanza(partecipantiPieni.value.length, Number(alleanza.durataMesi)))
const costoTot = computed(() => costoAlleanza(partecipantiPieni.value.length))

function aggiungiPartecipante() {
  if (partecipanti.value.length >= regolamento.alleanze.commerciale.maxImprese) return
  partecipanti.value.push({ impresaId: null, nome: '' })
}

function togliPartecipante(i: number) {
  partecipanti.value.splice(i, 1)
}

/** Collega una riga partecipante a un'Impresa salvata; il nome resta modificabile a mano. */
function collegaImpresa(p: { impresaId: string | null; nome: string }, id: string) {
  p.impresaId = id || null
  const imp = id ? stato.imprese.find((x) => x.id === id) : undefined
  if (imp) p.nome = imp.nome
}

async function salvaAlleanza() {
  pulisci()
  try {
    const r = await api.creaAlleanza({
      nome: alleanza.nome,
      partecipanti: partecipantiPieni.value,
      meseInizio: Number(alleanza.meseInizio) || 1,
      durataMesi: Number(alleanza.durataMesi) || 0,
    })
    stato.alleanze.push(r.alleanza)
    messaggio.value = 'Alleanza Commerciale registrata.'
    alleanza.nome = ''
    partecipanti.value = [
      { impresaId: null, nome: '' },
      { impresaId: null, nome: '' },
    ]
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

async function eliminaAlleanza(a: Alleanza) {
  if (!confirm(`Eliminare l'alleanza "${a.nome}"?`)) return
  pulisci()
  try {
    await api.eliminaAlleanza(a.id)
    stato.alleanze = stato.alleanze.filter((x) => x.id !== a.id)
    messaggio.value = 'Alleanza eliminata.'
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

async function cambiaAttiva(a: Alleanza) {
  pulisci()
  try {
    const r = await api.aggiornaAlleanza(a.id, { attiva: !a.attiva })
    const i = stato.alleanze.findIndex((x) => x.id === a.id)
    if (i >= 0) stato.alleanze[i] = r.alleanza
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

// Joint Venture
const jv = reactive({ nome: '', meseInizio: 1, amministratore: '' })
const jvPartecipanti = ref<PartecipanteJV[]>([
  { impresaId: null, nome: '', versamento: 0 },
  { impresaId: null, nome: '', versamento: 0 },
])
const jvPieni = computed(() => jvPartecipanti.value.filter((p) => p.nome.trim().length > 0))
const erroriJv = computed(() => erroriJointVenture(jvPieni.value, jv.amministratore))
const budgetJv = computed(() => budgetJointVenture(jvPieni.value))

function aggiungiJvPartecipante() {
  jvPartecipanti.value.push({ impresaId: null, nome: '', versamento: 0 })
}

function togliJvPartecipante(i: number) {
  jvPartecipanti.value.splice(i, 1)
}

async function salvaJv() {
  pulisci()
  try {
    const r = await api.creaJointVenture({
      nome: jv.nome,
      partecipanti: jvPieni.value,
      amministratore: jv.amministratore,
      meseInizio: Number(jv.meseInizio) || 1,
    })
    stato.jointVenture.push(r.jointVenture)
    messaggio.value = `Joint Venture registrata. Registrazione alla Camera: ${r.jointVenture.costoRegistrazione} ${regolamento.valuta}.`
    jv.nome = ''
    jv.amministratore = ''
    jvPartecipanti.value = [
      { impresaId: null, nome: '', versamento: 0 },
      { impresaId: null, nome: '', versamento: 0 },
    ]
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

async function eliminaJv(v: JointVenture) {
  if (!confirm(`Eliminare la Joint Venture "${v.nome}"?`)) return
  pulisci()
  try {
    await api.eliminaAlleanza(v.id)
    stato.jointVenture = stato.jointVenture.filter((x) => x.id !== v.id)
    messaggio.value = 'Joint Venture eliminata.'
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

const risultati = reactive<Record<string, number>>({})
</script>

<template>
  <section class="card oro">
    <h2>Alleanze e Joint Venture</h2>
    <p class="muto">
      Due strumenti per collaborare tra Imprese: l'Alleanza Commerciale per risparmiare insieme per un periodo,
      la Joint Venture per un progetto con budget e responsabilità separati.
    </p>
  </section>

  <div v-if="messaggio" class="avviso-box ok">{{ messaggio }}</div>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

  <!-- Alleanza Commerciale -->
  <section class="card">
    <h3>Alleanza Commerciale</h3>
    <p class="piccolo muto">
      Fino a {{ regolamento.alleanze.commerciale.maxImprese }} Imprese · {{ formattaMo(regolamento.alleanze.commerciale.costoPerImpresa) }} a Impresa ·
      durata da {{ regolamento.alleanze.commerciale.durataMinMesi }} a {{ regolamento.alleanze.commerciale.durataMaxMesi }} mesi ·
      {{ formattaPercentuale(regolamento.alleanze.commerciale.scontoAcquisti) }} sugli acquisti congiunti ·
      bandi oltre {{ regolamento.alleanze.commerciale.bandiOltre }} {{ regolamento.valuta }} nei limiti delle patenti.
    </p>

    <div class="campo">
      <label for="al-nome">Nome dell'Alleanza</label>
      <input id="al-nome" v-model="alleanza.nome" type="text" />
    </div>
    <div class="campo-riga">
      <div class="campo">
        <label for="al-mese">Mese di inizio</label>
        <input id="al-mese" v-model.number="alleanza.meseInizio" type="number" min="1" step="1" />
      </div>
      <div class="campo">
        <label for="al-durata">Durata (mesi, {{ regolamento.alleanze.commerciale.durataMinMesi }}–{{ regolamento.alleanze.commerciale.durataMaxMesi }})</label>
        <input id="al-durata" v-model.number="alleanza.durataMesi" type="number" :min="regolamento.alleanze.commerciale.durataMinMesi" :max="regolamento.alleanze.commerciale.durataMaxMesi" step="1" />
      </div>
    </div>

    <h4>Imprese partecipanti</h4>
    <div v-for="(p, i) in partecipanti" :key="i" class="campo-riga">
      <div class="campo">
        <label :for="`al-imp-${i}`">Da Imprese salvate (facoltativo)</label>
        <select :id="`al-imp-${i}`" :value="p.impresaId ?? ''" @change="collegaImpresa(p, ($event.target as HTMLSelectElement).value)">
          <option value="">— nome libero —</option>
          <option v-for="imp in stato.imprese" :key="imp.id" :value="imp.id">{{ imp.nome }}</option>
        </select>
      </div>
      <div class="campo">
        <label :for="`al-nome-${i}`">Nome Impresa {{ i + 1 }}</label>
        <input :id="`al-nome-${i}`" v-model="p.nome" type="text" />
      </div>
      <button class="btn piccolo pericolo" @click="togliPartecipante(i)">Togli</button>
    </div>
    <p class="piccolo muto">
      Costo di registrazione: {{ formattaMo(regolamento.alleanze.commerciale.costoPerImpresa) }} × {{ partecipantiPieni.length }} = <strong>{{ formattaMo(costoTot) }}</strong>.
      Periodo: dal mese {{ alleanza.meseInizio }} al mese {{ (Number(alleanza.meseInizio) || 1) + (Number(alleanza.durataMesi) || 0) - 1 }}.
    </p>
    <p v-for="(e, i) in erroriAll" :key="i" class="piccolo testo-errore">⚠️ {{ e }}</p>
    <div class="riga">
      <button class="btn" :disabled="partecipanti.length >= regolamento.alleanze.commerciale.maxImprese" @click="aggiungiPartecipante">+ Impresa</button>
      <button class="btn primario" :disabled="erroriAll.length > 0 || alleanza.nome.trim() === ''" @click="salvaAlleanza">Registra Alleanza</button>
    </div>
  </section>

  <section class="card">
    <h3>Alleanze registrate ({{ stato.alleanze.length }})</h3>
    <p v-if="stato.alleanze.length === 0" class="muto">Nessuna alleanza.</p>
    <div v-for="a in stato.alleanze" :key="a.id" class="card">
      <div class="riga spuntata">
        <strong>{{ a.nome }}</strong>
        <span :class="['badge', a.attiva ? 'ok' : '']">{{ a.attiva ? 'Attiva' : 'Conclusa' }}</span>
      </div>
      <div class="piccolo muto">
        Partecipanti: {{ a.partecipanti.map((p) => p.nome).join(', ') }} · dal mese {{ a.meseInizio }} al mese {{ meseFineAlleanza(a) }}
        ({{ a.durataMesi }} mesi) · costo {{ formattaMo(a.costoPerImpresa) }} a Impresa ({{ formattaMo(costoTotaleAlleanza(a)) }} in totale)
      </div>
      <div class="piccolo">
        Sconto {{ formattaPercentuale(regolamento.alleanze.commerciale.scontoAcquisti) }} sugli acquisti congiunti · bandi oltre
        {{ regolamento.alleanze.commerciale.bandiOltre }} {{ regolamento.valuta }} nei limiti delle patenti dei soci coinvolti
      </div>
      <div class="riga spazio-sopra">
        <button class="btn piccolo" @click="cambiaAttiva(a)">{{ a.attiva ? 'Segna conclusa' : 'Riattiva' }}</button>
        <button class="btn piccolo pericolo" @click="eliminaAlleanza(a)">Elimina</button>
      </div>
    </div>
  </section>

  <!-- Joint Venture -->
  <section class="card">
    <h3>Joint Venture</h3>
    <p class="piccolo muto">
      Budget dedicato · registrazione {{ formattaMo(regolamento.alleanze.jointVenture.costo) }} alla Camera · amministratore eletto.
      Utili e perdite si dividono in proporzione ai versamenti; ogni partecipante risponde solo della propria parte.
    </p>

    <div class="campo-riga">
      <div class="campo">
        <label for="jv-nome">Nome del progetto</label>
        <input id="jv-nome" v-model="jv.nome" type="text" />
      </div>
      <div class="campo">
        <label for="jv-mese">Mese di inizio</label>
        <input id="jv-mese" v-model.number="jv.meseInizio" type="number" min="1" step="1" />
      </div>
      <div class="campo">
        <label for="jv-amm">Amministratore eletto</label>
        <input id="jv-amm" v-model="jv.amministratore" type="text" />
      </div>
    </div>

    <h4>Partecipanti e versamenti</h4>
    <div v-for="(p, i) in jvPartecipanti" :key="i" class="campo-riga">
      <div class="campo">
        <label :for="`jv-imp-${i}`">Da Imprese salvate (facoltativo)</label>
        <select :id="`jv-imp-${i}`" :value="p.impresaId ?? ''" @change="collegaImpresa(p, ($event.target as HTMLSelectElement).value)">
          <option value="">— nome libero —</option>
          <option v-for="imp in stato.imprese" :key="imp.id" :value="imp.id">{{ imp.nome }}</option>
        </select>
      </div>
      <div class="campo">
        <label :for="`jv-nome-${i}`">Nome Impresa {{ i + 1 }}</label>
        <input :id="`jv-nome-${i}`" v-model="p.nome" type="text" />
      </div>
      <div class="campo">
        <label :for="`jv-vers-${i}`">Versamento (Mo)</label>
        <input :id="`jv-vers-${i}`" v-model.number="p.versamento" type="number" min="0" step="1" />
      </div>
      <button class="btn piccolo pericolo" @click="togliJvPartecipante(i)">Togli</button>
    </div>
    <p class="piccolo muto">Budget dedicato: <strong>{{ formattaMo(budgetJv) }}</strong> · costo di registrazione {{ formattaMo(regolamento.alleanze.jointVenture.costo) }}</p>
    <p v-for="(e, i) in erroriJv" :key="i" class="piccolo testo-errore">⚠️ {{ e }}</p>
    <div class="riga">
      <button class="btn" @click="aggiungiJvPartecipante">+ Partecipante</button>
      <button class="btn primario" :disabled="erroriJv.length > 0 || jv.nome.trim() === ''" @click="salvaJv">Registra Joint Venture</button>
    </div>
  </section>

  <section class="card">
    <h3>Joint Venture registrate ({{ stato.jointVenture.length }})</h3>
    <p v-if="stato.jointVenture.length === 0" class="muto">Nessuna Joint Venture.</p>
    <div v-for="v in stato.jointVenture" :key="v.id" class="card">
      <div class="riga spuntata">
        <strong>{{ v.nome }}</strong>
        <span class="badge">Budget {{ formattaMo(v.budget) }}</span>
      </div>
      <div class="piccolo muto">
        Amministratore: {{ v.amministratore }} · mese {{ v.meseInizio }} · registrazione {{ formattaMo(v.costoRegistrazione) }} ·
        versamenti: {{ v.partecipanti.map((p) => `${p.nome} ${formattaMo(p.versamento)}`).join(', ') }}
      </div>

      <div class="campo spazio-sopra">
        <label :for="`jv-ris-${v.id}`">Risultato del progetto (utile positivo, perdita negativo)</label>
        <input :id="`jv-ris-${v.id}`" v-model.number="risultati[v.id]" type="number" step="0.01" />
      </div>
      <table v-if="risultati[v.id] !== undefined && Number.isFinite(risultati[v.id])" class="tabella">
        <thead>
          <tr>
            <th>Impresa</th>
            <th class="num">Versamento</th>
            <th class="num">Quota</th>
            <th class="num">{{ (risultati[v.id] || 0) >= 0 ? 'Utile' : 'Perdita' }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in ripartoJointVenture(v.partecipanti, risultati[v.id])" :key="r.nome">
            <td>{{ r.nome }}</td>
            <td class="num">{{ formattaMo(r.versamento) }}</td>
            <td class="num">{{ formattaNumero(r.percentuale * 100, 2) }}%</td>
            <td class="num">{{ r.importo >= 0 ? '+' : '−' }} {{ formattaMo(Math.abs(r.importo)) }}</td>
          </tr>
        </tbody>
      </table>
      <div class="riga spazio-sopra">
        <button class="btn piccolo pericolo" @click="eliminaJv(v)">Elimina</button>
      </div>
    </div>
  </section>
</template>

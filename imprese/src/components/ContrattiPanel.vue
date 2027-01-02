<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { Impresa, Sigla, TipoApprendista } from '../lib/tipi'
import { azioneImpresa, messaggioErrore } from '../store/stato'
import { contrattiMassimi, datiContratto, righeContratti } from '../lib/contratti'
import { patenteValidaDelSocio, siglePatenti } from '../lib/licenze'
import { formattaMo, normalizzaOrti, regolamento } from '../lib/util'
import { apprendistiMassimi, patenteApprendisti, puoFormareApprendisti } from '../lib/apprendisti'

const props = defineProps<{ impresa: Impresa }>()

const messaggio = ref('')
const errore = ref('')
const sigle = siglePatenti()
const mese = computed(() => props.impresa.meseCorrente)

/** Invia un'azione al server; true se è riuscita. */
async function esegui(tipo: string, dati: Record<string, unknown>, ok: string): Promise<boolean> {
  messaggio.value = ''
  errore.value = ''
  try {
    const r = await azioneImpresa(props.impresa.id, tipo, dati)
    messaggio.value = r.avvisi.join(' · ') || ok
    return true
  } catch (e) {
    errore.value = messaggioErrore(e)
    return false
  }
}

// Contratti
const righe = computed(() => righeContratti(props.impresa, mese.value))
const massimo = computed(() => contrattiMassimi(props.impresa))
const nuovaSigla = ref<Sigla>('P.M.C.')
const nuovoSocioId = ref('')
const subentri = reactive<Record<string, string>>({})

/** Soci con la patente richiesta valida e senza altri contratti (il contratto escluso può essere quello scoperto). */
function sociIdonei(sigla: Sigla, escludiContrattoId?: string) {
  return props.impresa.soci.filter(
    (s) =>
      patenteValidaDelSocio(s, sigla, mese.value) &&
      !props.impresa.contratti.some((c) => c.socioId === s.id && c.id !== escludiContrattoId),
  )
}

const idoneiNuovo = computed(() => sociIdonei(nuovaSigla.value))
const datiNuovo = computed(() => datiContratto(nuovaSigla.value))

async function attiva() {
  const ok = await esegui('attivaContratto', { sigla: nuovaSigla.value, socioId: nuovoSocioId.value }, 'Contratto attivato.')
  if (ok) nuovoSocioId.value = ''
}

async function subentra(contrattoId: string) {
  const socioId = subentri[contrattoId]
  if (!socioId) return
  const ok = await esegui('subentraContratto', { contrattoId, socioId }, 'Subentro registrato.')
  if (ok) subentri[contrattoId] = ''
}

function chiudi(contrattoId: string) {
  if (!confirm('Chiudere questo contratto? La rendita sparisce dai prossimi mesi.')) return
  esegui('chiudiContratto', { contrattoId }, 'Contratto chiuso.')
}

// Orti
const orti = computed(() => normalizzaOrti(props.impresa.orto))

function attivaOrto() {
  esegui('impostaOrto', { attivo: true }, 'Orto attivato.')
}

function disattivaOrto() {
  if (orti.value === 0) return
  if (
    !confirm(
      `Disattivare un orto? Se l'hai attivato in questo mese ricevi indietro l'investimento di ${formattaMo(regolamento.orto.investimento)}. La rendita di ${formattaMo(regolamento.orto.rendita)} al mese sparisce dai prossimi mesi.`,
    )
  ) {
    return
  }
  esegui('impostaOrto', { attivo: false }, 'Orto disattivato.')
}

// Affitti
const pctMinAffitto = Math.round(regolamento.affitto.percentualeMin * 100)
const pctMaxAffitto = Math.round(regolamento.affitto.percentualeMax * 100)
const nuovoAffitto = reactive({ nome: '', valore: 0, percentuale: pctMinAffitto })

function aggiungiAffitto() {
  const nome = nuovoAffitto.nome.trim()
  const valore = Number(nuovoAffitto.valore) || 0
  const pct = Number(nuovoAffitto.percentuale) || 0
  if (!nome) {
    errore.value = 'Manca il nome della struttura.'
    return
  }
  if (valore <= 0) {
    errore.value = 'Inserisci il valore della struttura.'
    return
  }
  if (pct < pctMinAffitto || pct > pctMaxAffitto) {
    errore.value = `La percentuale deve essere tra ${pctMinAffitto}% e ${pctMaxAffitto}%.`
    return
  }
  void esegui('aggiungiAffitto', { nome, valoreStruttura: valore, percentuale: pct / 100 }, 'Affitto aggiunto.').then((ok) => {
    if (!ok) return
    nuovoAffitto.nome = ''
    nuovoAffitto.valore = 0
    nuovoAffitto.percentuale = pctMinAffitto
  })
}

function rimuoviAffitto(id: string) {
  esegui('rimuoviAffitto', { id }, 'Affitto rimosso.')
}

// Dipendenti PNG
const maxDipendenti = regolamento.dipendenti.massimo
const puoAggiungereDipendente = computed(
  () => props.impresa.livello >= regolamento.dipendenti.livelloMinimo && props.impresa.dipendenti.length < maxDipendenti,
)

function aggiungiDipendente() {
  if (!puoAggiungereDipendente.value) return
  esegui('aggiungiDipendente', {}, 'Dipendente PNG aggiunto.')
}

function rimuoviDipendente() {
  esegui('rimuoviDipendente', {}, 'Dipendente PNG rimosso.')
}

// Apprendisti
const apprendistiMax = apprendistiMassimi()
const puoFormareApprendistiOra = computed(() => puoFormareApprendisti(props.impresa, mese.value))
const puoAggiungereApprendista = computed(
  () => puoFormareApprendistiOra.value && props.impresa.apprendisti.length < apprendistiMax,
)

function aggiungiApprendista(tipo: TipoApprendista) {
  if (!puoAggiungereApprendista.value) return
  esegui('aggiungiApprendista', { tipo }, `Apprendista ${tipo} aggiunto.`)
}

function rimuoviApprendista(id: string) {
  esegui('rimuoviApprendista', { id }, 'Apprendista rimosso.')
}

const pngCount = computed(() => props.impresa.apprendisti.filter((a) => a.tipo === 'PNG').length)
const pgCount = computed(() => props.impresa.apprendisti.filter((a) => a.tipo === 'PG').length)
</script>

<template>
  <div v-if="messaggio" class="avviso-box ok">{{ messaggio }}</div>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

  <!-- Contratti -->
  <section class="card">
    <h3>Contratti di fornitura</h3>
    <p class="piccolo muto">
      Massimo {{ massimo }} contratti = Livello {{ impresa.livello }} + Bonus Competenza {{ impresa.bonusCompetenza }}.
      Ora: {{ impresa.contratti.length }} attivati. Un contratto per socio, con la patente giusta.
      Un contratto resta attivo finché il socio ha la patente valida; un altro socio idoneo e libero può subentrare.
    </p>

    <p v-if="righe.length === 0" class="muto">Nessun contratto.</p>
    <div v-for="r in righe" :key="r.contratto.id" class="card">
      <div class="riga spuntata">
        <strong>{{ r.dati.sigla }} — {{ r.dati.nome }}</strong>
        <span :class="['badge', r.stato === 'attivo' ? 'ok' : r.stato === 'produzione-ferma' || r.stato === 'sospeso' ? 'avviso' : 'ko']">
          {{ r.stato === 'attivo' ? `Attivo · ${formattaMo(r.rendita)}/mese` : r.motivo }}
        </span>
      </div>
      <div class="piccolo muto">
        Socio: {{ r.socio ? r.socio.nome : 'nessuno' }} · Investimento {{ formattaMo(r.dati.investimento) }} · Rendita
        {{ formattaMo(r.dati.rendita) }}/mese
      </div>
      <div v-if="r.stato === 'scoperto' || r.stato === 'patente-scaduta'" class="riga spazio-sopra">
        <select v-model="subentri[r.contratto.id]" :aria-label="`Socio che subentra in ${r.dati.nome}`">
          <option value="">— scegli un socio idoneo e libero —</option>
          <option v-for="s in sociIdonei(r.contratto.sigla, r.contratto.id)" :key="s.id" :value="s.id">{{ s.nome }}</option>
        </select>
        <button class="btn piccolo primario" :disabled="!subentri[r.contratto.id]" @click="subentra(r.contratto.id)">Subentra</button>
      </div>
      <div class="riga spazio-sopra">
        <button class="btn piccolo pericolo" @click="chiudi(r.contratto.id)">Chiudi contratto</button>
      </div>
    </div>

    <h4 class="spazio-sopra">Nuovo contratto</h4>
    <div class="campo-riga">
      <div class="campo">
        <label for="ct-sigla">Patente</label>
        <select id="ct-sigla" v-model="nuovaSigla">
          <option v-for="s in sigle" :key="s" :value="s">{{ s }} — {{ datiContratto(s).nome }}</option>
        </select>
      </div>
      <div class="campo">
        <label for="ct-socio">Socio idoneo e libero</label>
        <select id="ct-socio" v-model="nuovoSocioId">
          <option value="">— scegli il socio —</option>
          <option v-for="s in idoneiNuovo" :key="s.id" :value="s.id">{{ s.nome }}</option>
        </select>
      </div>
    </div>
    <p class="piccolo muto">
      Investimento una tantum: <strong>{{ formattaMo(datiNuovo.investimento) }}</strong> (dalla cassa) · Rendita mensile:
      <strong>{{ formattaMo(datiNuovo.rendita) }}</strong>
    </p>
    <p v-if="idoneiNuovo.length === 0" class="piccolo muto">Nessun socio libero con patente {{ nuovaSigla }} valida.</p>
    <p v-if="impresa.contratti.length >= massimo" class="piccolo muto">Limite contratti raggiunto: chiudi un contratto o sali di Livello.</p>
    <button class="btn primario" :disabled="!nuovoSocioId || impresa.contratti.length >= massimo" @click="attiva">
      Attiva contratto · {{ formattaMo(datiNuovo.investimento) }}
    </button>
  </section>

  <!-- Orto, affitti, dipendenti -->
  <section class="card">
    <h3>Orto, affitti e Dipendenti PNG</h3>

    <h4>Orti in sede</h4>
    <p class="piccolo muto">
      Fino a {{ regolamento.orto.massimo }} orti. Ogni orto costa {{ formattaMo(regolamento.orto.investimento) }} e rende
      {{ formattaMo(regolamento.orto.rendita) }}/mese. Totale attuale:
      <strong>{{ formattaMo(orti * regolamento.orto.rendita) }}/mese</strong>.
    </p>
    <div class="riga">
      <button class="btn" :disabled="orti >= regolamento.orto.massimo" @click="attivaOrto">
        Attiva orto · {{ formattaMo(regolamento.orto.investimento) }}
      </button>
      <button class="btn" :disabled="orti === 0" @click="disattivaOrto">Disattiva un orto</button>
      <span :class="['badge', orti > 0 ? 'ok' : '']">{{ orti }} / {{ regolamento.orto.massimo }} orti attivi</span>
    </div>
    <p class="piccolo muto">
      Se disattivi un orto attivato in questo mese, ricevi indietro l'investimento di
      {{ formattaMo(regolamento.orto.investimento) }}. La sua rendita sparisce dai prossimi mesi.
    </p>

    <h4 class="spazio-sopra">Affitto di una struttura libera</h4>
    <p class="piccolo muto">
      {{ pctMinAffitto }}–{{ pctMaxAffitto }}% del valore della struttura al mese. Resta attivo salvo sospensione da sanzione Grave.
    </p>
    <ul class="lista-pulita">
      <li v-for="a in impresa.affitti" :key="a.id" class="riga spuntata">
        <span>
          <strong>{{ a.nome }}</strong> — {{ Math.round(a.percentuale * 100) }}% di {{ formattaMo(a.valoreStruttura) }} ·
          rendita {{ formattaMo(a.valoreStruttura * a.percentuale) }}/mese
        </span>
        <button class="btn piccolo pericolo" @click="rimuoviAffitto(a.id)">Togli</button>
      </li>
    </ul>
    <div class="campo-riga spazio-sopra">
      <div class="campo">
        <label for="af-nome">Nome struttura</label>
        <input id="af-nome" v-model="nuovoAffitto.nome" type="text" />
      </div>
      <div class="campo">
        <label for="af-valore">Valore struttura (Mo)</label>
        <input id="af-valore" v-model.number="nuovoAffitto.valore" type="number" min="0" step="1" />
      </div>
      <div class="campo">
        <label for="af-pct">Percentuale ({{ pctMinAffitto }}–{{ pctMaxAffitto }}%)</label>
        <input id="af-pct" v-model.number="nuovoAffitto.percentuale" type="number" :min="pctMinAffitto" :max="pctMaxAffitto" step="1" />
      </div>
    </div>
    <p class="piccolo muto">Rendita: {{ formattaMo((Number(nuovoAffitto.valore) || 0) * ((Number(nuovoAffitto.percentuale) || 0) / 100)) }}/mese</p>
    <button class="btn" @click="aggiungiAffitto">Aggiungi affitto</button>

    <h4 class="spazio-sopra">Dipendenti PNG</h4>
    <p class="piccolo muto">
      Dal Livello {{ regolamento.dipendenti.livelloMinimo }}, massimo {{ maxDipendenti }}, {{ formattaMo(regolamento.dipendenti.renditaPerDipendente) }} netti ciascuno al mese.
    </p>
    <div class="riga">
      <span class="quantita">{{ impresa.dipendenti.length }} / {{ maxDipendenti }}</span>
      <button class="btn piccolo" :disabled="!puoAggiungereDipendente" @click="aggiungiDipendente">+ Assumi</button>
      <button class="btn piccolo pericolo" :disabled="impresa.dipendenti.length === 0" @click="rimuoviDipendente">− Licenzia</button>
    </div>
    <p v-if="impresa.livello < regolamento.dipendenti.livelloMinimo" class="piccolo muto">I Dipendenti PNG si possono avere dal Livello {{ regolamento.dipendenti.livelloMinimo }}.</p>
  </section>

  <!-- Apprendisti -->
  <section class="card">
    <h3>Apprendisti</h3>
    <p class="piccolo muto">
      Spesa mensile: {{ formattaMo(regolamento.apprendisti.costoMensile.PNG) }} per un PNG, {{ formattaMo(regolamento.apprendisti.costoMensile.PG) }} per un PG.
      {{ regolamento.apprendisti.nota }}. Servono un socio con patente {{ patenteApprendisti() }} valida e al massimo
      {{ apprendistiMax }} apprendisti in totale.
    </p>
    <div class="riga">
      <span class="quantita">PNG: {{ pngCount }}</span>
      <span class="quantita">PG: {{ pgCount }}</span>
      <span class="quantita">Totale: {{ impresa.apprendisti.length }} / {{ apprendistiMax }}</span>
    </div>
    <p v-if="!puoFormareApprendistiOra" class="piccolo muto">
      Per aggiungere apprendisti serve un socio con patente {{ patenteApprendisti() }} valida.
    </p>
    <p v-else-if="impresa.apprendisti.length >= apprendistiMax" class="piccolo muto">
      Limite di {{ apprendistiMax }} apprendisti raggiunto.
    </p>
    <div class="riga spazio-sopra">
      <button class="btn piccolo" :disabled="!puoAggiungereApprendista" @click="aggiungiApprendista('PNG')">+ Apprendista PNG</button>
      <button class="btn piccolo" :disabled="!puoAggiungereApprendista" @click="aggiungiApprendista('PG')">+ Apprendista PG</button>
    </div>
    <ul v-if="impresa.apprendisti.length" class="lista-pulita spazio-sopra">
      <li v-for="a in impresa.apprendisti" :key="a.id" class="riga spuntata">
        <span>Apprendista {{ a.tipo }} — {{ formattaMo(regolamento.apprendisti.costoMensile[a.tipo]) }}/mese</span>
        <button class="btn piccolo pericolo" @click="rimuoviApprendista(a.id)">Togli</button>
      </li>
    </ul>
  </section>
</template>

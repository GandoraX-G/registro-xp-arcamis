<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Impresa, Voce } from '../lib/tipi'
import { azioneImpresa, messaggioErrore } from '../store/stato'
import { preparaVoci, calcolaChiusura, type RisultatoChiusura } from '../lib/chiusuraMese'
import { calcolaBanco, guadagnoMassimo, materialiMassimi, verificaBanco } from '../lib/banco'
import { formattaMo, formattaPercentuale, regolamento } from '../lib/util'

const props = defineProps<{ impresa: Impresa }>()

const entrate = ref<Voce[]>([])
const spese = ref<Voce[]>([])
const note = ref('')
const usaBanco = ref(false)
const materialiBanco = ref(0)
const tiroBanco = ref(10)
const errore = ref('')
const esito = ref<RisultatoChiusura | null>(null)
const noteProposte = ref<string[]>([])

function reset() {
  const voci = preparaVoci(props.impresa, props.impresa.meseCorrente)
  entrate.value = voci.entrate
  spese.value = voci.spese
  noteProposte.value = voci.note
  note.value = ''
  usaBanco.value = false
  materialiBanco.value = 0
  tiroBanco.value = 10
}

watch(() => `${props.impresa.id}|${props.impresa.meseCorrente}`, reset, { immediate: true })

const mese = computed(() => props.impresa.meseCorrente)

const testoRicarico = computed(() =>
  regolamento.banco.regoleRicarico
    .map((f) => {
      const tiro = f.max === null ? `${f.min}+` : f.min === 0 ? `fino a ${f.max}` : `${f.min}–${f.max}`
      return `${tiro} → ${formattaPercentuale(f.ricarico)}`
    })
    .join(' · '),
)
const testoVenditaDiretta = computed(
  () => `${formattaPercentuale(regolamento.venditaDiretta.ricaricoMin)}–${formattaPercentuale(regolamento.venditaDiretta.ricaricoMax)}`,
)
const bancoInfo = computed(() => verificaBanco(props.impresa, mese.value))
const banco = computed(() =>
  calcolaBanco(props.impresa, mese.value, Number(materialiBanco.value) || 0, Number(tiroBanco.value) || 0),
)
const massimoMateriali = computed(() => materialiMassimi(props.impresa.livello))
const massimoGuadagno = computed(() => guadagnoMassimo(props.impresa.livello))

const entrateFinali = computed<Voce[]>(() => {
  const out = entrate.value.map((v) => ({ voce: v.voce || 'Entrata', importo: Number(v.importo) || 0 }))
  if (usaBanco.value && banco.value.ok) {
    out.push({ voce: `Lavoro al Banco (ricarico ${banco.value.etichettaRicarico})`, importo: banco.value.incasso })
  }
  return out
})

const speseFinali = computed<Voce[]>(() => {
  const out = spese.value.map((v) => ({ ...v, voce: v.voce || 'Spesa', importo: Number(v.importo) || 0 }))
  if (usaBanco.value && banco.value.ok) {
    out.push({ voce: 'Materiali per il Lavoro al Banco', importo: banco.value.costo })
  }
  return out
})

const anteprima = computed(() => calcolaChiusura(props.impresa, mese.value, entrateFinali.value, speseFinali.value))
const puoConfermare = computed(
  () => props.impresa.stato === 'attiva' && (!usaBanco.value || banco.value.ok),
)

function aggiungiEntrata() {
  entrate.value.push({ voce: '', importo: 0 })
}
function aggiungiSpesa() {
  spese.value.push({ voce: '', importo: 0 })
}
function rimuoviEntrata(i: number) {
  entrate.value.splice(i, 1)
}
function rimuoviSpesa(i: number) {
  spese.value.splice(i, 1)
}

async function conferma() {
  errore.value = ''
  if (!confirm(`Confermi la chiusura del mese ${mese.value}? Il tempo di gioco avanza di un mese.`)) return
  try {
    const r = await azioneImpresa(props.impresa.id, 'chiudiMese', {
      entrate: entrateFinali.value,
      spese: speseFinali.value,
      note: note.value,
    })
    esito.value = r.risultato ?? null
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

const chiusureInverse = computed(() => [...props.impresa.chiusure].reverse())
</script>

<template>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>
  <div v-if="impresa.stato === 'sciolta'" class="avviso-box errore">Impresa sciolta: la chiusura mese non è disponibile.</div>

  <div v-if="esito" class="card oro">
    <h3>Mese {{ esito.mese }} chiuso</h3>
    <p class="piccolo">
      Fatturato {{ formattaMo(esito.fatturato) }} · Spese {{ formattaMo(esito.totaleSpese) }} ·
      {{ esito.base >= 0 ? `Utile netto ${formattaMo(esito.utileNetto)}` : `Perdita ${formattaMo(esito.perdita)}` }}
    </p>
    <ul v-if="esito.avvisi.length" class="lista-pulita">
      <li v-for="(a, i) in esito.avvisi" :key="i">⚠️ {{ a }}</li>
    </ul>
  </div>

  <!-- Banco -->
  <section class="card">
    <h3>Lavoro al Banco</h3>
    <p class="piccolo muto">
      È il modo per far guadagnare l'Impresa nei mesi senza contratti attivi. Un socio con patente valida usa il Downtime:
      {{ regolamento.banco.provePerMese }} tiro di 1d20 + Bonus Competenza al mese per Impresa. Materiali massimi al Livello
      {{ impresa.livello }}: {{ formattaMo(massimoMateriali) }} · guadagno massimo: {{ formattaMo(massimoGuadagno) }}.
      Ricarico: {{ testoRicarico }}.
    </p>
    <p class="piccolo muto">
      Il costo dei materiali va nelle Spese, l'incasso nel Fatturato. Il Banco sostituisce la Vendita diretta per quel mese.
    </p>
    <p v-if="!bancoInfo.consentito" class="piccolo muto">Non consentito: {{ bancoInfo.motivo }}</p>
    <template v-else>
      <label class="etichetta-check">
        <input v-model="usaBanco" type="checkbox" />
        Usa il Lavoro al Banco in questo mese
      </label>
      <div v-if="usaBanco" class="spazio-sopra">
        <div class="campo-riga">
          <div class="campo">
            <label for="bn-materiali">Materiali usati (Mo, max {{ massimoMateriali }})</label>
            <input id="bn-materiali" v-model.number="materialiBanco" type="number" min="0" :max="massimoMateriali" step="1" />
          </div>
          <div class="campo">
            <label for="bn-tiro">Totale del tiro (1d20 + Bonus Competenza)</label>
            <input id="bn-tiro" v-model.number="tiroBanco" type="number" min="0" step="1" />
          </div>
        </div>
        <div v-if="banco.ok" class="avviso-box ok">
          Ricarico {{ banco.etichettaRicarico }} · Incasso {{ formattaMo(banco.incasso) }} (materiali in Spese:
          {{ formattaMo(banco.costo) }}, guadagno {{ formattaMo(banco.guadagno) }})
        </div>
        <div v-else class="avviso-box errore">{{ banco.errore }}</div>
      </div>
    </template>
  </section>

  <!-- Entrate -->
  <section class="card">
    <h3>Entrate dell'Impresa nel mese</h3>
    <p v-if="noteProposte.length" class="piccolo muto">
      <span v-for="(n, i) in noteProposte" :key="i">• {{ n }}<br /></span>
    </p>
    <p class="avviso-box">
      Inserisci solo il denaro che entra davvero nell'Impresa: vendite, contratti, orti, affitti, Dipendenti e Lavoro al Banco.
      Non inserire denaro personale dei PG (per esempio fondi di emergenza guadagnati come avventurieri): non è fatturato
      dell'Impresa, non si paga la Tassa Camera e non si divide con i soci.
    </p>
    <p v-if="usaBanco && banco.ok" class="avviso-box ok">
      Hai scelto il Lavoro al Banco: aggiungi solo le altre entrate.
    </p>
    <p v-else class="piccolo muto">
      Le rendite dei contratti, degli orti, degli affitti e dei Dipendenti sono proposte in automatico. Aggiungi vendita diretta
      ({{ testoVenditaDiretta }} sul costo dei materiali) e le altre entrate dell'Impresa.
    </p>
    <table class="tabella voci-modifica">
      <thead>
        <tr>
          <th>Voce</th>
          <th class="num">Importo</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(v, i) in entrate" :key="i">
          <td><input v-model="v.voce" type="text" :aria-label="`Voce entrata ${i + 1}`" /></td>
          <td class="num"><input v-model.number="v.importo" type="number" step="0.01" class="num" :aria-label="`Importo entrata ${i + 1}`" /></td>
          <td><button class="btn piccolo pericolo" @click="rimuoviEntrata(i)">×</button></td>
        </tr>
        <tr v-if="usaBanco && banco.ok">
          <td>Lavoro al Banco (ricarico {{ banco.etichettaRicarico }})</td>
          <td class="num">{{ formattaMo(banco.incasso) }}</td>
          <td></td>
        </tr>
      </tbody>
    </table>
    <button class="btn piccolo spazio-sopra" @click="aggiungiEntrata">+ Aggiungi entrata</button>
  </section>

  <!-- Spese -->
  <section class="card">
    <h3>Spese del mese</h3>
    <p class="piccolo muto">
      Apprendisti, multe e manutenzione sono proposti in automatico. Aggiungi materiali, acquisti e altre spese.
      Materiali per il Banco: {{ formattaMo(banco.costo) }} se usi il Banco.
    </p>
    <table class="tabella voci-modifica">
      <thead>
        <tr>
          <th>Voce</th>
          <th class="num">Importo</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(v, i) in spese" :key="i">
          <td>
            <input v-model="v.voce" type="text" :aria-label="`Voce spesa ${i + 1}`" />
            <div v-if="v.riferimento" class="piccolo muto">Pagamento collegato: si registra alla conferma</div>
          </td>
          <td class="num"><input v-model.number="v.importo" type="number" step="0.01" class="num" :aria-label="`Importo spesa ${i + 1}`" /></td>
          <td><button class="btn piccolo pericolo" @click="rimuoviSpesa(i)">×</button></td>
        </tr>
        <tr v-if="usaBanco && banco.ok">
          <td>Materiali per il Lavoro al Banco</td>
          <td class="num">{{ formattaMo(banco.costo) }}</td>
          <td></td>
        </tr>
      </tbody>
    </table>
    <button class="btn piccolo spazio-sopra" @click="aggiungiSpesa">+ Aggiungi spesa</button>
  </section>

  <!-- Anteprima -->
  <section class="card oro">
    <h3>Anteprima del calcolo · mese {{ mese }}</h3>
    <table class="voci-calcolo">
      <tbody>
        <tr>
          <td>Fatturato (vendite e rendite)</td>
          <td>{{ formattaMo(anteprima.fatturato) }}</td>
        </tr>
        <tr>
          <td>Spese</td>
          <td>− {{ formattaMo(anteprima.totaleSpese) }}</td>
        </tr>
        <tr>
          <td>
            Tassa Camera ({{ regolamento.chiusuraMese.tassaCamera * 100 }}% del fatturato)
            <span v-if="anteprima.esenteTassa" class="badge ok">esente: primi {{ regolamento.chiusuraMese.mesiEsenzioneTassa }} mesi</span>
          </td>
          <td>− {{ formattaMo(anteprima.tassaCamera) }}</td>
        </tr>
        <tr class="totale">
          <td>Base</td>
          <td>{{ formattaMo(anteprima.base) }}</td>
        </tr>
        <template v-if="anteprima.base > 0">
          <tr>
            <td>Fondo di Riserva ({{ regolamento.chiusuraMese.quotaRiserva * 100 }}%)</td>
            <td>{{ formattaMo(anteprima.quotaRiserva) }}</td>
          </tr>
          <tr>
            <td>Utile netto ({{ regolamento.chiusuraMese.quotaUtileSoci * 100 }}%)</td>
            <td>{{ formattaMo(anteprima.utileNetto) }}</td>
          </tr>
          <tr>
            <td>Quota per socio ({{ impresa.soci.length }} soci)</td>
            <td>{{ formattaMo(anteprima.quotaSocio) }}</td>
          </tr>
        </template>
        <template v-if="anteprima.base < 0 && anteprima.copertura">
          <tr>
            <td>Perdita (nessuna percentuale)</td>
            <td>{{ formattaMo(anteprima.perdita) }}</td>
          </tr>
          <tr>
            <td>Coperta dalla cassa</td>
            <td>{{ formattaMo(anteprima.copertura.cassa) }}</td>
          </tr>
          <tr>
            <td>Coperta dal Fondo di Riserva</td>
            <td>{{ formattaMo(anteprima.copertura.riserva) }}</td>
          </tr>
          <tr>
            <td>Coperta dai soci ({{ formattaMo(anteprima.copertura.quotaSocio) }} a testa)</td>
            <td>{{ formattaMo(anteprima.copertura.soci) }}</td>
          </tr>
        </template>
        <tr v-if="anteprima.tassaVersata > 0">
          <td>Versamento trimestrale Tassa Camera</td>
          <td>{{ formattaMo(anteprima.tassaVersata) }}</td>
        </tr>
        <tr class="totale">
          <td>Cassa dopo la chiusura</td>
          <td>{{ formattaMo(anteprima.cassaDopo) }}</td>
        </tr>
        <tr>
          <td>Fondo di Riserva dopo la chiusura</td>
          <td>{{ formattaMo(anteprima.riservaDopo) }}</td>
        </tr>
      </tbody>
    </table>
    <ul v-if="anteprima.avvisi.length" class="lista-pulita spazio-sopra">
      <li v-for="(a, i) in anteprima.avvisi" :key="i">⚠️ {{ a }}</li>
    </ul>
    <div class="campo spazio-sopra">
      <label for="ch-note">Note del mese (facoltative)</label>
      <textarea id="ch-note" v-model="note"></textarea>
    </div>
    <button class="btn primario" :disabled="!puoConfermare" @click="conferma">
      Conferma chiusura mese {{ mese }}
    </button>
    <p class="piccolo muto spazio-sopra">Il tempo di gioco avanza solo con la conferma della chiusura.</p>
  </section>

  <!-- Storico -->
  <section class="card">
    <h3>Storico delle chiusure</h3>
    <p v-if="chiusureInverse.length === 0" class="muto">Nessuna chiusura registrata.</p>
    <details v-for="c in chiusureInverse" :key="c.mese">
      <summary>
        Mese {{ c.mese }} · Fatturato {{ formattaMo(c.fatturato) }} ·
        {{ c.base >= 0 ? `Utile ${formattaMo(c.utileNetto)}` : `Perdita ${formattaMo(c.perdita)}` }}
      </summary>
      <table class="tabella">
        <tbody>
          <tr v-for="(v, i) in c.entrate" :key="`e-${i}`">
            <td>{{ v.voce }}</td>
            <td class="num">{{ formattaMo(v.importo) }}</td>
          </tr>
          <tr v-for="(v, i) in c.spese" :key="`s-${i}`">
            <td>{{ v.voce }}</td>
            <td class="num">− {{ formattaMo(v.importo) }}</td>
          </tr>
          <tr>
            <td>Tassa Camera{{ c.esenteTassa ? ' (esente)' : '' }}</td>
            <td class="num">{{ formattaMo(c.tassaCamera) }}</td>
          </tr>
          <tr>
            <td>Base</td>
            <td class="num">{{ formattaMo(c.base) }}</td>
          </tr>
          <tr v-if="c.base >= 0">
            <td>Riserva +{{ formattaMo(c.quotaRiserva) }} · Utile netto {{ formattaMo(c.utileNetto) }} ({{ formattaMo(c.quotaSocio) }} a socio)</td>
            <td class="num"></td>
          </tr>
          <tr v-else-if="c.coperturaPerdita">
            <td>
              Cassa {{ formattaMo(c.coperturaPerdita.cassa) }} · Riserva {{ formattaMo(c.coperturaPerdita.riserva) }} · Soci
              {{ formattaMo(c.coperturaPerdita.soci) }}
            </td>
            <td class="num"></td>
          </tr>
          <tr v-if="c.tassaVersata > 0">
            <td>Versamento Tassa Camera</td>
            <td class="num">{{ formattaMo(c.tassaVersata) }}</td>
          </tr>
          <tr>
            <td>Cassa dopo</td>
            <td class="num">{{ formattaMo(c.cassaDopo) }}</td>
          </tr>
          <tr>
            <td>Riserva dopo</td>
            <td class="num">{{ formattaMo(c.riservaDopo) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="c.note" class="piccolo muto">Note: {{ c.note }}</p>
      <ul v-if="c.avvisi.length" class="lista-pulita">
        <li v-for="(a, i) in c.avvisi" :key="i" class="piccolo">⚠️ {{ a }}</li>
      </ul>
    </details>
  </section>
</template>

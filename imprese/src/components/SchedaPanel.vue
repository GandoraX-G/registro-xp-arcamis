<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Impresa } from '../lib/tipi'
import { azioneImpresa, esportaImpresa, messaggioErrore, nomeFile, scaricaTesto } from '../store/stato'
import { datiLivello, livelloMassimo } from '../lib/requisiti'
import { formattaData, formattaMo, regolamento } from '../lib/util'
import { scadenzePatenti } from '../lib/licenze'
import { importoManutenzione, manutenzioniDaPagare, prossimaManutenzione, prossimoVersamentoTassa } from '../lib/scadenze'
import {
  descrizioneTermineLieve,
  etichettaGravita,
  segnalatoAllaCamera,
  sospensioneGraveAttiva,
  multaSanzione,
  sanzioniAperte,
  termineSanzioneLieve,
} from '../lib/sanzioni'
import { riepilogoDiscord } from '../lib/discord'
import { verificaBanco } from '../lib/banco'

const props = defineProps<{ impresa: Impresa }>()

const mese = computed(() => props.impresa.meseCorrente)
const livelliPosseduti = computed(() => {
  const out: { livello: number; nome: string; benefici: string[] }[] = []
  for (let l = 1; l <= props.impresa.livello; l++) {
    const d = datiLivello(l)
    out.push({ livello: l, nome: d.nome, benefici: [...d.benefici] })
  }
  return out
})

const patentiVicine = computed(() => scadenzePatenti(props.impresa, mese.value).filter((s) => s.scaduta || s.inAvviso))
const manutenzioneProssima = computed(() => prossimaManutenzione(props.impresa))
const manutenzioniScadute = computed(() => manutenzioniDaPagare(props.impresa, mese.value))
const prossimaTassa = computed(() => prossimoVersamentoTassa(props.impresa))
const banco = computed(() => verificaBanco(props.impresa, mese.value))
const storicoInverso = computed(() => [...props.impresa.storico].reverse())

const avvisi = computed(() => {
  const out: string[] = []
  const i = props.impresa
  if (i.stato === 'sciolta') out.push("L'Impresa è sciolta: non può più operare.")
  if (i.meseRimedio !== null) out.push(`Requisiti del Livello non soddisfatti: rimedio entro la chiusura del mese ${i.meseRimedio}.`)
  if (segnalatoAllaCamera(i)) out.push('Soci segnalati alla Camera (sanzione Grave o superiore).')
  if (sospensioneGraveAttiva(i, mese.value)) out.push('Sanzione Grave in corso: contratti e affitti fermi.')
  if (i.produzioneFerma) out.push('Produzione ferma: rendite dei contratti a zero, Lavoro al Banco vietato.')
  if (i.cassa < 0) out.push(`Cassa negativa: ${formattaMo(i.cassa)}.`)
  for (const m of manutenzioniScadute.value) out.push(`Manutenzione scaduta nel mese ${m.meseScadenza}: da pagare o da segnalare al master (infrazione Lieve).`)
  for (const s of sanzioniAperte(i)) {
    if (s.gravita === 'lieve') {
      const termine = termineSanzioneLieve(s)
      if (termine?.scaduta) {
        out.push(
          `Sanzione Lieve da regolarizzare: ${s.descrizione}. Termine scaduto il ${formattaData(termine.dataScadenza)}: il master può trasformarla in Grave.`,
        )
      } else if (termine) {
        out.push(`Sanzione Lieve da regolarizzare: ${s.descrizione} (${descrizioneTermineLieve(s)}).`)
      } else {
        out.push(`Sanzione Lieve da regolarizzare: ${s.descrizione}.`)
      }
    } else {
      out.push(`Sanzione ${etichettaGravita(s.gravita)} da regolarizzare: ${s.descrizione}.`)
    }
  }
  return out
})

async function setBeneficio(valore: string) {
  if (valore !== 'materie' && valore !== 'tempo' && valore !== '') return
  errore.value = ''
  try {
    await azioneImpresa(props.impresa.id, 'impostaSceltaL2', { scelta: valore === '' ? null : valore })
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

const mostraDiscord = ref(false)
const copiato = ref(false)
const errore = ref('')
const testoDiscord = computed(() => (mostraDiscord.value ? riepilogoDiscord(props.impresa) : ''))

async function copiaDiscord() {
  try {
    await navigator.clipboard.writeText(testoDiscord.value)
    copiato.value = true
  } catch {
    errore.value = 'Copia non riuscita: seleziona il testo e copialo a mano.'
  }
}

function esporta() {
  scaricaTesto(nomeFile(props.impresa), esportaImpresa(props.impresa))
}
</script>

<template>
  <div v-if="avvisi.length" class="avviso-box">
    <strong>Avvisi</strong>
    <ul class="lista-pulita">
      <li v-for="(a, i) in avvisi" :key="i">{{ a }}</li>
    </ul>
  </div>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

  <!-- Valori -->
  <section class="card">
    <h3>Valori dell'Impresa</h3>
    <div class="griglia tre">
      <div>
        <div class="piccolo muto">Cassa</div>
        <strong>{{ formattaMo(impresa.cassa) }}</strong>
      </div>
      <div>
        <div class="piccolo muto">Fondo di Riserva</div>
        <strong>{{ formattaMo(impresa.riserva) }}</strong>
      </div>
      <div>
        <div class="piccolo muto">Tassa Camera accantonata</div>
        <strong>{{ formattaMo(impresa.tassaAccantonata) }}</strong>
      </div>
    </div>
    <p class="piccolo muto spazio-sopra">
      La Riserva si usa solo per coprire le perdite, dopo la cassa. Multe e manutenzione sono spese del mese.
    </p>
  </section>

  <!-- Livello e benefici -->
  <section class="card">
    <h3>Livello {{ impresa.livello }} — {{ datiLivello(impresa.livello).nome }}</h3>
    <p class="piccolo muto">
      Manutenzione: {{ formattaMo(datiLivello(impresa.livello).manutenzione) }} ogni {{ regolamento.tempo.manutenzioneMesi }} mesi.
      I benefici dei Livelli precedenti si conservano; quelli dello stesso tipo non si sommano.
    </p>
    <div v-for="l in livelliPosseduti" :key="l.livello" class="spazio-sotto">
      <h4>{{ l.livello }} · {{ l.nome }}</h4>
      <ul class="lista-pulita">
        <li v-for="b in l.benefici" :key="b">{{ b }}</li>
      </ul>
    </div>
    <div v-if="impresa.livello >= 2 && impresa.stato === 'attiva'" class="campo">
      <label for="scelta-l2">Scelta del Livello 2: -10% materie oppure -25% tempo di crafting</label>
      <select id="scelta-l2" :value="impresa.sceltaBeneficioL2 ?? ''" @change="setBeneficio(($event.target as HTMLSelectElement).value)">
        <option value="">— da scegliere —</option>
        <option value="materie">-10% materie</option>
        <option value="tempo">-25% tempo di crafting</option>
      </select>
      <small class="muto">Scelta registrata: si applica al tavolo, non entra nei calcoli automatici.</small>
    </div>
    <p v-if="impresa.livello >= livelloMassimo()" class="piccolo muto">Livello massimo raggiunto.</p>
  </section>

  <!-- Scadenze -->
  <section class="card">
    <h3>Scadenze</h3>
    <ul class="lista-pulita">
      <li>
        <strong>Manutenzione</strong>:
        <template v-if="manutenzioneProssima">
          {{ formattaMo(importoManutenzione(impresa)) }} entro il mese {{ manutenzioneProssima.meseScadenza }}
          <span v-if="manutenzioneProssima.meseScadenza <= mese" class="badge ko">scaduta</span>
          <span v-else class="badge">tra {{ manutenzioneProssima.meseScadenza - mese }} mesi</span>
        </template>
        <template v-else>nessuna scadenza aperta</template>
        <div class="piccolo muto">Pagamento come spesa nella chiusura mese. Se non pagata: segnalazione al master (infrazione Lieve).</div>
      </li>
      <li>
        <strong>Tassa Camera</strong>: {{ formattaMo(impresa.tassaAccantonata) }} accantonati ·
        prossimo versamento trimestrale al mese {{ prossimaTassa }}
        <div class="piccolo muto">{{ regolamento.chiusuraMese.tassaCamera * 100 }}% del fatturato, esente nei primi {{ regolamento.chiusuraMese.mesiEsenzioneTassa }} mesi.</div>
      </li>
      <li v-for="s in patentiVicine" :key="`${s.socio.id}-${s.patente.sigla}`">
        <strong>Patente {{ s.patente.sigla }} di {{ s.socio.nome }}</strong>:
        <span v-if="s.scaduta" class="badge ko">scaduta dal mese {{ s.patente.scadenzaMese }}</span>
        <span v-else class="badge avviso">scade tra {{ s.mesiRimanenti }} mesi (mese {{ s.patente.scadenzaMese }})</span>
      </li>
    </ul>
    <p class="piccolo muto spazio-sopra">
      Lavoro al Banco: <strong>{{ banco.consentito ? 'consentito' : 'non consentito' }}</strong> — {{ banco.motivo }}
    </p>
  </section>

  <!-- Sanzioni -->
  <section class="card">
    <h3>Sanzioni</h3>
    <p v-if="impresa.sanzioni.length === 0" class="muto">Nessuna sanzione.</p>
    <ul v-else class="lista-pulita">
      <li v-for="s in impresa.sanzioni" :key="s.id">
        <span :class="['badge', s.gravita === 'lieve' ? 'avviso' : 'ko']">{{ etichettaGravita(s.gravita) }}</span>
        <strong> {{ s.descrizione }}</strong>
        <div class="piccolo muto">
          Mese {{ s.mese }}
          <template v-if="s.regolarizzata"> · regolarizzata</template>
          <template v-else-if="s.gravita !== 'gravissima'"> · da regolarizzare</template>
          <template v-if="s.gravita === 'lieve' && !s.regolarizzata">
            · {{ descrizioneTermineLieve(s) ?? `entro ${regolamento.sanzioni.lieve.giorniRegolarizzazione} giorni` }}, poi il master la trasforma in Grave
          </template>
          <template v-if="multaSanzione(s) > 0"> · multa da pagare: {{ formattaMo(multaSanzione(s)) }}</template>
          <template v-else-if="s.gravita !== 'gravissima'"> · multa pagata</template>
          <template v-if="s.gravita === 'grave'"> · sospensione da mese {{ s.meseInizioSospensione }} ({{ regolamento.sanzioni.grave.sospensioneMesi }} mesi e fino alla regolarizzazione)</template>
        </div>
      </li>
    </ul>
  </section>

  <!-- Azioni -->
  <section class="card">
    <h3>Condividi con il master</h3>
    <div class="riga">
      <button class="btn primario" @click="mostraDiscord = true; copiato = false">Riepilogo Discord</button>
      <button class="btn" @click="esporta">Esporta JSON</button>
    </div>
  </section>

  <!-- Storico -->
  <section class="card">
    <h3>Storico</h3>
    <p v-if="storicoInverso.length === 0" class="muto">Nessun evento.</p>
    <ul v-else class="lista-pulita">
      <li v-for="e in storicoInverso" :key="e.id">
        <span class="badge">Mese {{ e.mese }}</span>
        {{ e.testo }}
      </li>
    </ul>
  </section>

  <div v-if="mostraDiscord" class="velo" @click.self="mostraDiscord = false">
    <div class="modale">
      <div class="riga spuntata">
        <h3>Riepilogo Discord</h3>
        <button class="btn piccolo" @click="mostraDiscord = false">Chiudi</button>
      </div>
      <p class="piccolo muto">Copia il testo e incollalo su Discord.</p>
      <textarea readonly :value="testoDiscord"></textarea>
      <div class="riga spazio-sopra">
        <button class="btn primario" @click="copiaDiscord">{{ copiato ? 'Copiato!' : 'Copia testo' }}</button>
      </div>
    </div>
  </div>
</template>

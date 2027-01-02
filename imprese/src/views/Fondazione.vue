<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { api } from '../store/api'
import { sessione } from '../store/sessione'
import { aggiornaImpresa, messaggioErrore } from '../store/stato'
import { costoFondazione, verificaFondazione, type SocioFondazione } from '../lib/fondazione'
import { datiPatente, siglePatenti } from '../lib/licenze'
import { formattaMo, regolamento } from '../lib/util'
import type { Ruolo, Sigla } from '../lib/tipi'

const emit = defineEmits<{ creata: [id: string]; annulla: [] }>()

const passi = ['Dati Impresa', 'Soci', 'Requisiti e costo', 'Riepilogo']
const passo = ref(1)
const errore = ref('')
const invio = ref(false)

const nome = ref('')
const settore = ref('')
const bonusCompetenza = ref(0)
/** Indice del socio che corrisponde al giocatore collegato (solo per i giocatori). */
const indiceCreatore = ref(0)

let contatore = 0
function nuovoSocio(ruolo: Ruolo = 'socio'): SocioFondazione {
  contatore += 1
  return { nome: '', mestiere: '', livelloMestiere: 1, ruolo, patenti: [] }
}

const soci = reactive<SocioFondazione[]>([nuovoSocio('responsabile'), nuovoSocio('contabile')])

const verifica = computed(() => verificaFondazione(soci))
const costo = computed(() => costoFondazione())
const sigle = siglePatenti()
const eGiocatore = computed(() => sessione.utente?.ruolo === 'giocatore')

function aggiungiSocio() {
  soci.push(nuovoSocio('socio'))
}

function togliSocio(indice: number) {
  soci.splice(indice, 1)
  if (indiceCreatore.value >= soci.length) indiceCreatore.value = Math.max(0, soci.length - 1)
}

function togglePatente(socio: SocioFondazione, sigla: Sigla) {
  const i = socio.patenti.indexOf(sigla)
  if (i >= 0) socio.patenti.splice(i, 1)
  else socio.patenti.push(sigla)
}

const ruoli: { valore: Ruolo; testo: string }[] = [
  { valore: 'responsabile', testo: 'Responsabile' },
  { valore: 'contabile', testo: 'Addetto contabilità' },
  { valore: 'socio', testo: 'Socio' },
]

function avanti() {
  errore.value = ''
  if (passo.value === 1) {
    if (nome.value.trim() === '') {
      errore.value = "Inserisci il nome dell'Impresa."
      return
    }
    if (settore.value.trim() === '') {
      errore.value = "Inserisci il settore principale."
      return
    }
  }
  if (passo.value < 4) passo.value += 1
}

function indietro() {
  errore.value = ''
  if (passo.value === 1) emit('annulla')
  else passo.value -= 1
}

async function conferma() {
  errore.value = ''
  invio.value = true
  try {
    const r = await api.creaImpresa({
      nome: nome.value,
      settore: settore.value,
      bonusCompetenza: Number(bonusCompetenza.value) || 0,
      soci: soci.map((s) => ({
        nome: s.nome,
        mestiere: s.mestiere,
        livelloMestiere: Number(s.livelloMestiere) || 1,
        ruolo: s.ruolo,
        patenti: [...s.patenti],
      })),
      indiceSocioCreatore: indiceCreatore.value,
    })
    aggiornaImpresa(r.impresa)
    emit('creata', r.impresa.id)
  } catch (e) {
    errore.value = messaggioErrore(e)
  } finally {
    invio.value = false
  }
}
</script>

<template>
  <section class="card oro">
    <h2>Fondazione guidata</h2>
    <div class="passi">
      <span v-for="(p, i) in passi" :key="p" :class="{ attivo: passo === i + 1, fatto: passo > i + 1 }">{{ i + 1 }} · {{ p }}</span>
    </div>

    <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

    <!-- Passo 1 -->
    <div v-if="passo === 1">
      <h3>Dati dell'Impresa</h3>
      <div class="campo">
        <label for="f-nome">Nome dell'Impresa</label>
        <input id="f-nome" v-model="nome" type="text" placeholder="Es. La Bottega del Corvo" />
      </div>
      <div class="campo">
        <label for="f-settore">Settore principale</label>
        <input id="f-settore" v-model="settore" type="text" placeholder="Es. Osteria, Fabbri, Alchimia…" />
      </div>
      <div class="campo">
        <label for="f-bonus">Bonus Competenza del Responsabile</label>
        <input id="f-bonus" v-model.number="bonusCompetenza" type="number" min="0" step="1" />
        <small class="muto">Lo inserisci tu. Serve per il numero massimo di Contratti: Livello + Bonus Competenza.</small>
      </div>
      <p class="piccolo muto">Ogni Impresa nasce come Bottega Artigiana (Livello 1).</p>
    </div>

    <!-- Passo 2 -->
    <div v-else-if="passo === 2">
      <h3>Soci</h3>
      <p class="piccolo muto">
        Minimo {{ regolamento.fondazione.minSoci }} soci PG. Un socio è il <strong>Responsabile</strong> (con una patente
        valida: P.M.C. base, oppure P.M.T., P.A.S.V. o P.O.E.), un socio è <strong>addetto alla contabilità</strong>.
      </p>
      <div class="soci-grid">
        <div v-for="(socio, indice) in soci" :key="indice" class="card">
          <div class="riga spuntata">
            <strong>Socio {{ indice + 1 }}</strong>
            <button v-if="soci.length > 1" class="btn piccolo pericolo" @click="togliSocio(indice)">Togli</button>
          </div>
          <div class="campo">
            <label :for="`s-nome-${indice}`">Nome</label>
            <input :id="`s-nome-${indice}`" v-model="socio.nome" type="text" />
          </div>
          <div class="campo-riga">
            <div class="campo">
              <label :for="`s-mest-${indice}`">Mestiere</label>
              <input :id="`s-mest-${indice}`" v-model="socio.mestiere" type="text" />
            </div>
            <div class="campo">
              <label :for="`s-liv-${indice}`">Livello mestiere</label>
              <input :id="`s-liv-${indice}`" v-model.number="socio.livelloMestiere" type="number" min="1" :max="regolamento.mestieri.livelloMassimo" step="1" />
            </div>
            <div class="campo">
              <label :for="`s-ruolo-${indice}`">Ruolo</label>
              <select :id="`s-ruolo-${indice}`" v-model="socio.ruolo">
                <option v-for="r in ruoli" :key="r.valore" :value="r.valore">{{ r.testo }}</option>
              </select>
            </div>
          </div>
          <h4>Patenti del socio</h4>
          <div>
            <label v-for="sigla in sigle" :key="sigla" class="etichetta-check">
              <input type="checkbox" :checked="socio.patenti.includes(sigla)" @change="togglePatente(socio, sigla)" />
              <span>
                <strong>{{ sigla }}</strong> {{ datiPatente(sigla).nome }} — {{ datiPatente(sigla).costo }} {{ regolamento.valuta }}
                <small v-if="datiPatente(sigla).mestiereMinimo > 0" class="muto"> (richiede mestiere {{ datiPatente(sigla).mestiereMinimo }}+)</small>
              </span>
            </label>
          </div>
          <small class="muto">{{ datiPatente('P.M.C.').permette }} La P.M.C. è la patente base.</small>
        </div>
      </div>
      <button class="btn spazio-sopra" @click="aggiungiSocio">+ Aggiungi socio</button>
    </div>

    <!-- Passo 3 -->
    <div v-else-if="passo === 3">
      <h3>Controllo requisiti e costo</h3>
      <ul class="lista-pulita">
        <li v-for="r in verifica.requisiti" :key="r.chiave">
          <span :class="['badge', r.soddisfatto ? 'ok' : 'ko']">{{ r.soddisfatto ? 'Sì' : 'No' }}</span>
          <strong> {{ r.etichetta }}</strong>
          <div class="piccolo muto">{{ r.dettaglio }}</div>
        </li>
      </ul>

      <div v-if="verifica.puoFondare" class="avviso-box ok spazio-sopra">Requisiti di fondazione soddisfatti.</div>
      <div v-else class="avviso-box spazio-sopra">
        Requisiti mancanti: {{ verifica.mancanti.map((m) => m.etichetta).join('; ') }}. Torna ai Soci e correggi.
      </div>

      <h3 class="spazio-sopra">Pacchetto di fondazione</h3>
      <table class="tabella">
        <tbody>
          <tr v-for="v in costo.voci" :key="v.nome">
            <td>{{ v.nome }}</td>
            <td class="num">{{ formattaMo(v.importo) }}</td>
          </tr>
          <tr>
            <td><strong>Totale</strong></td>
            <td class="num"><strong>{{ formattaMo(costo.totale) }}</strong></td>
          </tr>
        </tbody>
      </table>
      <p class="piccolo muto spazio-sopra">
        Cassa iniziale: {{ formattaMo(regolamento.fondazione.cassaIniziale) }}. Manutenzione:
        {{ regolamento.livelli[0].manutenzione }} {{ regolamento.valuta }} ogni {{ regolamento.tempo.manutenzioneMesi }} mesi.
        Le patenti indicate sono registrate come attive dal mese 1 (scadenza mese {{ 1 + regolamento.tempo.patenteDurataMesi }});
        il loro costo non è compreso nel pacchetto.
      </p>
    </div>

    <!-- Passo 4 -->
    <div v-else>
      <h3>Riepilogo</h3>
      <table class="tabella">
        <tbody>
          <tr><th>Impresa</th><td>{{ nome }}</td></tr>
          <tr><th>Settore</th><td>{{ settore }}</td></tr>
          <tr><th>Livello</th><td>1 · {{ regolamento.livelli[0].nome }}</td></tr>
          <tr><th>Bonus Competenza Responsabile</th><td>{{ bonusCompetenza }}</td></tr>
          <tr><th>Cassa iniziale</th><td>{{ formattaMo(regolamento.fondazione.cassaIniziale) }}</td></tr>
          <tr><th>Mese di fondazione</th><td>Mese 1</td></tr>
          <tr><th>Costo pacchetto</th><td>{{ formattaMo(costo.totale) }}</td></tr>
        </tbody>
      </table>
      <h4 class="spazio-sopra">Soci</h4>
      <ul class="lista-pulita">
        <li v-for="(s, i) in soci" :key="i">
          <strong>{{ s.nome || '(senza nome)' }}</strong> — {{ s.mestiere || 'mestiere n/d' }} (liv. {{ s.livelloMestiere }}) ·
          {{ ruoli.find((r) => r.valore === s.ruolo)?.testo }} · patenti: {{ s.patenti.length ? s.patenti.join(', ') : 'nessuna' }}
        </li>
      </ul>
      <div v-if="eGiocatore" class="campo spazio-sopra">
        <label for="f-sei">Quale socio sei tu?</label>
        <select id="f-sei" v-model.number="indiceCreatore">
          <option v-for="(s, i) in soci" :key="i" :value="i">{{ s.nome || `Socio ${i + 1}` }}</option>
        </select>
        <small class="muto">Vieni collegato a questo socio: vedrai l'Impresa e potrai gestirla. Gli altri soci li collega il master.</small>
      </div>
      <div v-if="!verifica.puoFondare" class="avviso-box spazio-sopra">
        Requisiti mancanti: {{ verifica.mancanti.map((m) => m.etichetta).join('; ') }}.
      </div>
    </div>

    <div class="riga spazio-sopra">
      <button class="btn" @click="indietro">{{ passo === 1 ? 'Annulla' : 'Indietro' }}</button>
      <button v-if="passo < 4" class="btn primario" @click="avanti">Avanti</button>
      <button v-else class="btn primario" :disabled="!verifica.puoFondare || invio" @click="conferma">
        {{ invio ? 'Fondazione…' : 'Conferma fondazione' }}
      </button>
    </div>
  </section>
</template>

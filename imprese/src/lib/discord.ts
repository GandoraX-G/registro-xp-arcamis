import { formattaData, formattaMo, formattaNumero, normalizzaOrti, regolamento } from './util'
import { datiLivello } from './requisiti'
import { righeContratti, contrattiMassimi } from './contratti'
import { scadenzePatenti } from './licenze'
import { descrizioneTermineLieve, sanzioniAperte, etichettaGravita, sospensioneGraveAttiva, segnalatoAllaCamera, termineSanzioneLieve } from './sanzioni'
import { importoManutenzione, prossimaManutenzione } from './scadenze'
import type { Impresa } from './tipi'

const RUOLO: Record<string, string> = {
  responsabile: 'Responsabile',
  contabile: 'Contabilità',
  socio: 'Socio',
}

/** Riepilogo dell'Impresa in Markdown, da copiare su Discord. */
export function riepilogoDiscord(impresa: Impresa, adesso: Date = new Date()): string {
  const l = datiLivello(impresa.livello)
  const mese = impresa.meseCorrente
  const out: string[] = []

  out.push(`## 🏛️ ${impresa.nome}`)
  out.push(`**Settore:** ${impresa.settore}`)
  out.push(`**Livello ${l.livello}** — ${l.nome}${impresa.stato === 'sciolta' ? ' · ⛔ **SCIOLTA**' : ''}`)
  out.push(`**Mese di gioco:** ${mese} · fondata nel mese ${impresa.meseFondazione}`)
  if (segnalatoAllaCamera(impresa)) out.push('⚠️ **Soci segnalati alla Camera**')
  out.push('')

  out.push(`💰 **Cassa:** ${formattaMo(impresa.cassa)}`)
  out.push(`🛡️ **Fondo di Riserva:** ${formattaMo(impresa.riserva)}`)
  out.push(`🧾 **Tassa Camera accantonata:** ${formattaMo(impresa.tassaAccantonata)}`)
  out.push('')

  out.push(`### 👥 Soci (${impresa.soci.length})`)
  if (impresa.soci.length === 0) out.push('_Nessun socio_')
  for (const s of impresa.soci) {
    const patenti = s.patenti.length
      ? s.patenti
          .map((p) => {
            const scaduta = mese >= p.scadenzaMese
            return `${p.sigla} (${scaduta ? 'scaduta' : `fino al mese ${p.scadenzaMese}`})`
          })
          .join(', ')
      : 'nessuna patente'
    out.push(`- **${s.nome}** — ${s.mestiere || 'mestiere n/d'} (liv. ${s.livelloMestiere}) · ${RUOLO[s.ruolo] ?? s.ruolo} · ${patenti}`)
  }
  out.push('')

  out.push(`### 📜 Contratti (${impresa.contratti.length}/${contrattiMassimi(impresa)} · Bonus Competenza ${impresa.bonusCompetenza})`)
  const righe = righeContratti(impresa, mese)
  if (righe.length === 0) out.push('_Nessun contratto_')
  for (const r of righe) {
    out.push(
      `- ${r.dati.sigla} — ${r.dati.nome}: ${r.stato === 'attivo' ? `${formattaMo(r.rendita)}/mese con ${r.socio?.nome ?? '—'}` : `⚠️ ${r.motivo}`}`,
    )
  }
  out.push('')

  out.push('### 📈 Altre entrate')
  const orti = normalizzaOrti(impresa.orto)
  out.push(
    `- Orto in sede: ${orti > 0 ? `${orti}/${regolamento.orto.massimo} · ${formattaMo(orti * regolamento.orto.rendita)}/mese` : 'no'}`,
  )
  if (sospensioneGraveAttiva(impresa, mese)) out.push('- Affitti: ⚠️ sospesi da sanzione Grave')
  for (const a of impresa.affitti) {
    out.push(`- Affitto ${a.nome}: ${formattaNumero(a.valoreStruttura * a.percentuale)} ${regolamento.valuta}/mese (${Math.round(a.percentuale * 100)}% di ${a.valoreStruttura})`)
  }
  if (impresa.dipendenti.length) {
    out.push(
      `- Dipendenti PNG: ${impresa.dipendenti.length}${impresa.livello >= regolamento.dipendenti.livelloMinimo ? ` (${formattaMo(impresa.dipendenti.length * regolamento.dipendenti.renditaPerDipendente)} netti/mese)` : ' (non attivi sotto il Livello 2)'}`,
    )
  }
  if (impresa.apprendisti.length) {
    const png = impresa.apprendisti.filter((a) => a.tipo === 'PNG').length
    const pg = impresa.apprendisti.filter((a) => a.tipo === 'PG').length
    out.push(
      `- Apprendisti: ${[png ? `${png} PNG (${formattaMo(png * regolamento.apprendisti.costoMensile.PNG)}/mese)` : '', pg ? `${pg} PG (${formattaMo(pg * regolamento.apprendisti.costoMensile.PG)}/mese)` : ''].filter(Boolean).join(', ')}`,
    )
  }
  out.push('')

  out.push('### ⏳ Scadenze')
  const man = prossimaManutenzione(impresa)
  if (man) out.push(`- Manutenzione: ${formattaMo(importoManutenzione(impresa))} entro il mese ${man.meseScadenza}${man.meseScadenza <= mese ? ' ⚠️ SCADUTA' : ''}`)
  const pat = scadenzePatenti(impresa, mese).filter((s) => s.scaduta || s.inAvviso)
  for (const s of pat) {
    out.push(`- Patente ${s.patente.sigla} di ${s.socio.nome}: ${s.scaduta ? '⚠️ scaduta' : `scade tra ${s.mesiRimanenti} mesi (mese ${s.patente.scadenzaMese})`}`)
  }
  const aperte = sanzioniAperte(impresa)
  for (const s of aperte) {
    let termine: string
    if (s.gravita === 'lieve' && !s.regolarizzata) {
      const fine = termineSanzioneLieve(s, adesso)
      termine = fine?.scaduta
        ? ` (⚠️ termine scaduto il ${formattaData(fine.dataScadenza)}: il master può trasformarla in Grave)`
        : fine
          ? ` (${descrizioneTermineLieve(s, adesso)})`
          : ` (da regolarizzare entro ${regolamento.sanzioni.lieve.giorniRegolarizzazione} giorni)`
    } else {
      termine = s.regolarizzata ? ' (regolarizzata)' : ' (da regolarizzare)'
    }
    out.push(`- ⚖️ Sanzione ${etichettaGravita(s.gravita)}: ${s.descrizione}${termine}`)
  }
  out.push('')

  const ultima = impresa.chiusure[impresa.chiusure.length - 1]
  if (ultima) {
    out.push(`### 📊 Ultima chiusura (mese ${ultima.mese})`)
    out.push(`- Fatturato ${formattaMo(ultima.fatturato)} · Spese ${formattaMo(ultima.spese.reduce((s, v) => s + v.importo, 0))} · Tassa ${formattaMo(ultima.tassaCamera)}`)
    out.push(
      ultima.base >= 0
        ? `- Utile netto ${formattaMo(ultima.utileNetto)} (${formattaMo(ultima.quotaSocio)} a socio) · Riserva +${formattaMo(ultima.quotaRiserva)}`
        : `- Perdita ${formattaMo(ultima.perdita)} · Cassa ${formattaMo(ultima.cassaDopo)} · Riserva ${formattaMo(ultima.riservaDopo)}`,
    )
  }

  return out.join('\n')
}

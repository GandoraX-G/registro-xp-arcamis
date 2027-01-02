// src/server/db.ts
async function tutte(db, sql, ...parametri) {
  const r = await db.prepare(sql).bind(...parametri).all();
  return r.results;
}
async function una(db, sql, ...parametri) {
  return db.prepare(sql).bind(...parametri).first();
}
async function esegui(db, sql, ...parametri) {
  await db.prepare(sql).bind(...parametri).run();
}

// src/server/http.ts
var HttpErrore = class extends Error {
  constructor(stato, messaggio) {
    super(messaggio);
    this.stato = stato;
  }
};
function rispostaJson(dati, stato = 200, cookie) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8" });
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify(dati), { status: stato, headers });
}
function messaggioErrore(errore) {
  return errore instanceof Error ? errore.message : "Errore imprevisto";
}

// src/server/auth.ts
function tokenDaCookie(request) {
  const header = request.headers.get("Cookie") ?? "";
  const trovato = header.match(/(?:^|;\s*)__Host-arcamis_session=([^;]+)/);
  return trovato?.[1] ?? "";
}
function base64Url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function hashToken(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return base64Url(new Uint8Array(digest));
}
async function leggiSessione(db, request) {
  const token = tokenDaCookie(request);
  if (!token) return null;
  const riga = await una(
    db,
    `SELECT u.id, u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
    await hashToken(token),
    (/* @__PURE__ */ new Date()).toISOString()
  );
  if (!riga) return null;
  const ruolo2 = riga.role === "admin" ? "master" : "giocatore";
  return { utente: { id: riga.id, username: riga.username, ruolo: ruolo2, attivo: true, soloImprese: riga.role === "player" } };
}

// src/data/regolamento.json
var regolamento_default = {
  valuta: "Mo",
  regno: "Arcamis",
  mestieri: {
    livelloMassimo: 5
  },
  tempo: {
    manutenzioneMesi: 36,
    patenteDurataMesi: 36,
    avvisoPatenteMesi: 3,
    mesiTrimestreTassa: 3
  },
  fondazione: {
    minSoci: 2,
    costoTotale: 480,
    vociCosto: [
      { nome: "Tassa di costituzione", importo: 150 },
      { nome: "Sede modesta", importo: 300 },
      { nome: "Cassa iniziale", importo: 30 }
    ],
    cassaIniziale: 30,
    responsabile: {
      ruolo: "responsabile",
      patenteBase: "P.M.C.",
      patenti: ["P.M.C.", "P.M.T.", "P.A.S.V.", "P.O.E."]
    },
    contabile: {
      ruolo: "contabile"
    }
  },
  livelli: [
    {
      livello: 1,
      nome: "Bottega Artigiana",
      costo: 480,
      manutenzione: 15,
      requisiti: {
        minSoci: 2,
        patenteResponsabile: ["P.M.C.", "P.M.T.", "P.A.S.V.", "P.O.E."],
        contabile: true,
        patenteSoci: [],
        mastroConPatente: null,
        livelloMestiereMinimo: 0,
        approvazioneCamera: false
      },
      benefici: [
        "Cassa e magazzino comuni",
        "Crafting il 10% pi\xF9 rapido in sede",
        "Vendita diretta a prezzo pieno"
      ]
    },
    {
      livello: 2,
      nome: "Fondaco / Officina",
      costo: 650,
      manutenzione: 50,
      requisiti: {
        minSoci: 3,
        patenteResponsabile: null,
        contabile: false,
        patenteSoci: ["P.M.T."],
        mastroConPatente: null,
        livelloMestiereMinimo: 0,
        approvazioneCamera: false
      },
      benefici: [
        "A scelta: -10% materie oppure -25% tempo di crafting",
        "Dipendenti PNG (fino a 2)",
        "Magazzino sicuro da furti"
      ]
    },
    {
      livello: 3,
      nome: "Compagnia Commerciale",
      costo: 2e3,
      manutenzione: 200,
      requisiti: {
        minSoci: 4,
        patenteResponsabile: "P.A.S.V.",
        contabile: false,
        patenteSoci: [],
        mastroConPatente: null,
        livelloMestiereMinimo: 0,
        approvazioneCamera: false
      },
      benefici: [
        "Appalti prioritari del Regno",
        "Materiali rari fuori mercato comune",
        "Sconto del 10% sulle licenze dei soci"
      ]
    },
    {
      livello: 4,
      nome: "Grande Corporazione",
      costo: 1e4,
      manutenzione: 500,
      requisiti: {
        minSoci: 5,
        patenteResponsabile: null,
        contabile: false,
        patenteSoci: [],
        mastroConPatente: "P.O.E.",
        livelloMestiereMinimo: 4,
        approvazioneCamera: true
      },
      benefici: [
        "Materie e tempi di crafting dimezzati per il gruppo",
        "Influenza politica, contatti e supporto logistico"
      ]
    }
  ],
  patenti: [
    {
      sigla: "P.M.C.",
      nome: "Base",
      costo: 50,
      chi: "Osti, Sarti, Falegnami, Artisti",
      permette: "Beni comuni (cibo, abiti, mobili, arte non magica), commesse fino a 500 Mo anche statali, alcol fino a Grado II",
      limiti: "Vietato produrre veleni o sostanze alchemiche pure",
      commesseStataliOltre: null,
      mestiereMinimo: 0,
      apprendistiMax: 0
    },
    {
      sigla: "P.M.T.",
      nome: "Tecnica",
      costo: 110,
      chi: "Fabbri, Gioiellieri, Architetti, Cartografi",
      permette: "Armi, armature pesanti, strutture, oggetti magici Comuni, mappe e documenti ufficiali",
      limiti: "Le armi da guerra vanno tracciate",
      commesseStataliOltre: 1e3,
      mestiereMinimo: 0,
      apprendistiMax: 0
    },
    {
      sigla: "P.A.S.V.",
      nome: "Alchemica",
      costo: 180,
      chi: "Alchimisti, Artigiani Hextech",
      permette: "Pozioni fino a Non Comuni, veleni etichettati, motori Hextech, Inchiostri Magici",
      limiti: "Ogni boccetta \xE8 tracciata col Marchio Spettrale e registrata nel Libretto Acquisti",
      commesseStataliOltre: 1e3,
      mestiereMinimo: 0,
      apprendistiMax: 0
    },
    {
      sigla: "P.O.E.",
      nome: "Maestra",
      costo: 400,
      chi: "Maestri Artigiani (mestiere 4+)",
      permette: "Commesse di Corte, +20% valore delle opere di pregio, formazione fino a 3 apprendisti",
      limiti: "Materiali speciali su approvazione del Consiglio",
      commesseStataliOltre: 1e3,
      mestiereMinimo: 4,
      apprendistiMax: 3
    }
  ],
  patentiComuni: {
    scontoLicenzeLivello3: 0.1,
    vantaggi: [
      "Intervento prioritario della Guardia in caso di truffe",
      "Vantaggio alle prove di Persuasione sul proprio mestiere",
      "Copertura assicurativa del 30% sugli incidenti in laboratorio",
      "Esenzione dai controlli arbitrari"
    ],
    commesseStataliOltre: 1e3,
    soloPatentiCommesseStatali: ["P.M.T.", "P.A.S.V.", "P.O.E."]
  },
  contratti: [
    { sigla: "P.M.C.", nome: "Contratto di fornitura P.M.C.", investimento: 45, rendita: 50 },
    { sigla: "P.M.T.", nome: "Contratto di fornitura P.M.T.", investimento: 120, rendita: 150 },
    { sigla: "P.A.S.V.", nome: "Contratto di fornitura P.A.S.V.", investimento: 300, rendita: 250 },
    { sigla: "P.O.E.", nome: "Contratto di fornitura P.O.E.", investimento: 750, rendita: 500 }
  ],
  orto: {
    massimo: 2,
    investimento: 80,
    rendita: 15
  },
  affitto: {
    percentualeMin: 0.1,
    percentualeMax: 0.15,
    descrizione: "Affitto di una struttura libera: 10\u201315% del suo valore al mese"
  },
  dipendenti: {
    livelloMinimo: 2,
    massimo: 2,
    renditaPerDipendente: 10
  },
  venditaDiretta: {
    ricaricoMin: 0.2,
    ricaricoMax: 0.4
  },
  banco: {
    regoleRicarico: [
      { min: 0, max: 9, ricarico: 0 },
      { min: 10, max: 14, ricarico: 0.2 },
      { min: 15, max: 19, ricarico: 0.3 },
      { min: 20, max: null, ricarico: 0.4 }
    ],
    materialiMassimiPerLivello: {
      "1": 50,
      "2": 150,
      "3": 300,
      "4": 750
    },
    provePerMese: 1
  },
  chiusuraMese: {
    tassaCamera: 0.01,
    mesiEsenzioneTassa: 3,
    quotaRiserva: 0.1,
    quotaUtileSoci: 0.9,
    decimali: 2
  },
  apprendisti: {
    massimo: 3,
    patenteRichiesta: "P.O.E.",
    costoMensile: {
      PNG: 8,
      PG: 20
    },
    nota: "Non firmano documenti legali"
  },
  soci: {
    quorumVoto: { numeratore: 2, denominatore: 3 },
    mesiRimedioRequisiti: 1,
    nota: "Le dimissioni non richiedono voto. Chi esce riceve la sua parte uguale della cassa; Riserva e sede restano."
  },
  sanzioni: {
    lieve: {
      multa: 50,
      giorniRegolarizzazione: 15,
      descrizione: "Multa 50 Mo e regolarizzazione entro 15 giorni. Se non avviene, diventa Grave.",
      esempi: [
        "Registro non aggiornato",
        "Tassa Camera non pagata (primo richiamo)",
        "Manutenzione non pagata",
        "Insegna non conforme",
        "Apprendista senza contratto",
        "Dichiarazione armi mancata la prima volta"
      ]
    },
    grave: {
      multa: 200,
      sospensioneMesi: 3,
      descrizione: "Multa 200 Mo e sospensione di 3 mesi di Contratti e affitti, prolungata finch\xE9 la situazione non \xE8 regolarizzata. Il Lavoro al Banco resta consentito.",
      esempi: [
        "Registro falsificato",
        "Dichiarazione armi mancata pi\xF9 volte",
        "Produzione magica fuori dai permessi della patente",
        "Ispezione U.R.V. fallita"
      ]
    },
    gravissima: {
      descrizione: "Scioglimento coatto, confisca della cassa e Sigillo Spezzato ai soci. Per la Grande Corporazione anche revoca dell'approvazione.",
      esempi: [
        "Contraffazione del Timbro d'Impresa",
        "Esercizio senza patente valida",
        "Uso scorretto del Sigillo"
      ]
    },
    segnalazioneCameraDa: "grave"
  },
  alleanze: {
    commerciale: {
      maxImprese: 3,
      costoPerImpresa: 20,
      durataMinMesi: 3,
      durataMaxMesi: 12,
      scontoAcquisti: 0.05,
      bandiOltre: 1e3
    },
    jointVenture: {
      costo: 30
    }
  }
};

// src/lib/util.ts
var contatore = 0;
function nuovoId(prefisso = "id") {
  contatore += 1;
  return `${prefisso}-${Date.now().toString(36)}-${contatore.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
function arrotonda(valore, decimali = regolamento_default.chiusuraMese.decimali) {
  if (!Number.isFinite(valore)) return 0;
  const fattore = 10 ** decimali;
  return Math.round((valore + Number.EPSILON * Math.sign(valore || 1)) * fattore) / fattore;
}
function normalizzaOrti(valore) {
  if (typeof valore === "boolean") return valore ? 1 : 0;
  const n = Number(valore);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(regolamento_default.orto.massimo, Math.trunc(n)));
}
function formattaData(valore) {
  const data = typeof valore === "string" ? new Date(valore) : valore;
  return Number.isNaN(data.getTime()) ? "" : data.toLocaleDateString("it-IT");
}
function clona(valore) {
  return JSON.parse(JSON.stringify(valore));
}

// src/lib/licenze.ts
function datiPatente(sigla) {
  const p = regolamento_default.patenti.find((x) => x.sigla === sigla);
  if (!p) throw new Error(`Patente sconosciuta: ${sigla}`);
  return p;
}
function siglePatenti() {
  return regolamento_default.patenti.map((p) => p.sigla);
}
function patenteValida(patente2, mese) {
  return mese < patente2.scadenzaMese;
}
function patenteDelSocio(socio, sigla) {
  return socio.patenti.find((p) => p.sigla === sigla);
}
function patenteValidaDelSocio(socio, sigla, mese) {
  const p = patenteDelSocio(socio, sigla);
  return !!p && patenteValida(p, mese);
}
function costoPatente(impresa, sigla) {
  const base = datiPatente(sigla).costo;
  const sconto = impresa.livello >= 3 ? regolamento_default.patentiComuni.scontoLicenzeLivello3 : 0;
  return arrotonda(base * (1 - sconto));
}
function creaPatente(sigla, meseRilascio, scadenzaMese) {
  return {
    sigla,
    rilasciataMese: meseRilascio,
    scadenzaMese: scadenzaMese ?? meseRilascio + regolamento_default.tempo.patenteDurataMesi
  };
}
function rilasciaPatente(impresa, socioId, sigla) {
  const copia = clona(impresa);
  const socio = copia.soci.find((s) => s.id === socioId);
  if (!socio) throw new Error("Socio non trovato");
  const dati = datiPatente(sigla);
  if (socio.patenti.some((p) => p.sigla === sigla && patenteValida(p, copia.meseCorrente))) {
    throw new Error(`${socio.nome} ha gi\xE0 una patente ${sigla} valida: usa il rinnovo`);
  }
  if (dati.mestiereMinimo > 0 && socio.livelloMestiere < dati.mestiereMinimo) {
    throw new Error(
      `La patente ${sigla} (${dati.nome}) richiede un mestiere di livello ${dati.mestiereMinimo}+ (ora ${socio.livelloMestiere})`
    );
  }
  socio.patenti = socio.patenti.filter((p) => p.sigla !== sigla);
  const nuova = creaPatente(sigla, copia.meseCorrente);
  socio.patenti.push(nuova);
  const costo = costoPatente(copia, sigla);
  copia.cassa = arrotonda(copia.cassa - costo);
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "patente",
    testo: `Rilascio patente ${sigla} (${dati.nome}) a ${socio.nome}, valida fino al mese ${nuova.scadenzaMese}: -${costo} ${regolamento_default.valuta}`,
    importo: -costo
  });
  const avvisi = [];
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo il pagamento della patente: ${copia.cassa} ${regolamento_default.valuta}`);
  return { impresa: copia, costo, avvisi };
}
function impostaPatentiMaster(impresa, socioId, sigleGrezze) {
  const copia = clona(impresa);
  const socio = copia.soci.find((s) => s.id === socioId);
  if (!socio) throw new Error("Socio non trovato");
  const ammesse = siglePatenti();
  const richieste = [...new Set(sigleGrezze.filter((s) => s.trim().length > 0))];
  if (richieste.some((s) => !ammesse.includes(s))) {
    throw new Error(`Patente sconosciuta: ${richieste.find((s) => !ammesse.includes(s))}`);
  }
  const prima = socio.patenti.map((p) => p.sigla);
  const esistenti = new Map(socio.patenti.map((p) => [p.sigla, p]));
  socio.patenti = richieste.map((sigla) => esistenti.get(sigla) ?? creaPatente(sigla, copia.meseCorrente));
  const dopo = socio.patenti.map((p) => p.sigla);
  const cambiata = prima.length !== dopo.length || prima.some((s) => !dopo.includes(s));
  if (cambiata) {
    copia.storico.push({
      id: nuovoId("ev"),
      mese: copia.meseCorrente,
      tipo: "patente",
      testo: `Patenti di ${socio.nome}: ${dopo.join(", ") || "nessuna"} (prima: ${prima.join(", ") || "nessuna"})`
    });
  }
  return {
    impresa: copia,
    avvisi: [cambiata ? `Patenti di ${socio.nome} aggiornate dal master. Nessun costo addebitato alla cassa.` : `Le patenti di ${socio.nome} non sono cambiate.`]
  };
}
function rinnovaPatente(impresa, socioId, sigla) {
  const copia = clona(impresa);
  const socio = copia.soci.find((s) => s.id === socioId);
  if (!socio) throw new Error("Socio non trovato");
  const patente2 = socio.patenti.find((p) => p.sigla === sigla);
  if (!patente2) throw new Error(`${socio.nome} non ha la patente ${sigla}: prima serve il rilascio`);
  const dati = datiPatente(sigla);
  if (dati.mestiereMinimo > 0 && socio.livelloMestiere < dati.mestiereMinimo) {
    throw new Error(`La patente ${sigla} (${dati.nome}) richiede un mestiere di livello ${dati.mestiereMinimo}+`);
  }
  const mese = copia.meseCorrente;
  const base = Math.max(patente2.scadenzaMese, mese);
  patente2.scadenzaMese = base + regolamento_default.tempo.patenteDurataMesi;
  const costo = costoPatente(copia, sigla);
  copia.cassa = arrotonda(copia.cassa - costo);
  copia.storico.push({
    id: nuovoId("ev"),
    mese,
    tipo: "patente",
    testo: `Rinnovo patente ${sigla} (${dati.nome}) a ${socio.nome}, valida fino al mese ${patente2.scadenzaMese}: -${costo} ${regolamento_default.valuta}`,
    importo: -costo
  });
  const avvisi = [];
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo il pagamento del rinnovo: ${copia.cassa} ${regolamento_default.valuta}`);
  return { impresa: copia, costo, avvisi };
}
function trovaRinnovoAnnullabile(impresa, socioId, sigla) {
  const socio = impresa.soci.find((s) => s.id === socioId);
  if (!socio) return -1;
  const inizio = `Rinnovo patente ${sigla} (${datiPatente(sigla).nome}) a ${socio.nome},`;
  for (let i = impresa.storico.length - 1; i >= 0; i--) {
    const e = impresa.storico[i];
    if (e.tipo === "patente" && e.mese === impresa.meseCorrente && e.testo.startsWith(inizio)) return i;
  }
  return -1;
}
function annullaRinnovoPatente(impresa, socioId, sigla) {
  const copia = clona(impresa);
  const socio = copia.soci.find((s) => s.id === socioId);
  if (!socio) throw new Error("Socio non trovato");
  const patente2 = socio.patenti.find((p) => p.sigla === sigla);
  if (!patente2) throw new Error(`${socio.nome} non ha la patente ${sigla}`);
  const indice = trovaRinnovoAnnullabile(copia, socioId, sigla);
  if (indice < 0) throw new Error("Nessun rinnovo da annullare in questo mese per questa patente");
  const evento = copia.storico[indice];
  const costo = evento.importo !== void 0 ? Math.abs(evento.importo) : costoPatente(copia, sigla);
  patente2.scadenzaMese -= regolamento_default.tempo.patenteDurataMesi;
  copia.cassa = arrotonda(copia.cassa + costo);
  copia.storico.splice(indice, 1);
  const dati = datiPatente(sigla);
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "patente",
    testo: `Rinnovo patente ${sigla} (${dati.nome}) a ${socio.nome} annullato: rimborso +${costo} ${regolamento_default.valuta}`
  });
  return { impresa: copia, costo, avvisi: [`Rinnovo patente ${sigla} annullato: restituiti ${costo} ${regolamento_default.valuta}`] };
}

// src/lib/soci.ts
function votiNecessari(numeroSoci) {
  const { numeratore, denominatore } = regolamento_default.soci.quorumVoto;
  if (numeroSoci <= 0) return 0;
  return Math.ceil(numeroSoci * numeratore / denominatore);
}
function votoValido(numeroSoci, votiFavorevoli) {
  return votiFavorevoli >= votiNecessari(numeroSoci);
}
function parteCassaUscita(cassa, numeroSoci) {
  if (numeroSoci <= 0) return 0;
  return arrotonda(Math.max(0, cassa) / numeroSoci);
}
function aggiungiSocio(impresa, nuovo, votiFavorevoli) {
  if (impresa.stato !== "attiva") throw new Error("L'Impresa \xE8 sciolta");
  if (nuovo.nome.trim().length === 0) throw new Error("Manca il nome del socio");
  const necessari = votiNecessari(impresa.soci.length);
  if (!votoValido(impresa.soci.length, votiFavorevoli)) {
    throw new Error(`Voto insufficiente: servono ${necessari} voti favorevoli su ${impresa.soci.length} soci`);
  }
  const copia = clona(impresa);
  const socio = {
    id: nuovoId("so"),
    nome: nuovo.nome.trim(),
    mestiere: nuovo.mestiere.trim(),
    livelloMestiere: Math.min(regolamento_default.mestieri.livelloMassimo, Math.max(1, Math.trunc(nuovo.livelloMestiere) || 1)),
    ruolo: nuovo.ruolo,
    patenti: []
  };
  copia.soci.push(socio);
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "socio",
    testo: `Ingresso di ${socio.nome} (${socio.mestiere}, livello ${socio.livelloMestiere}) con voto ${votiFavorevoli}/${impresa.soci.length} (servivano ${necessari}). Le patenti si rilasciano dalla sezione Licenze`
  });
  return { impresa: copia, avvisi: [] };
}
function rimuoviSocio(impresa, socioId, motivo, votiFavorevoli = 0) {
  const copia = clona(impresa);
  const socio = copia.soci.find((s) => s.id === socioId);
  if (!socio) throw new Error("Socio non trovato");
  const numeroSoci = copia.soci.length;
  if (motivo === "voto") {
    const necessari = votiNecessari(numeroSoci);
    if (!votoValido(numeroSoci, votiFavorevoli)) {
      throw new Error(`Voto insufficiente: servono ${necessari} voti favorevoli su ${numeroSoci} soci`);
    }
  }
  const rimborso = parteCassaUscita(copia.cassa, numeroSoci);
  copia.cassa = arrotonda(copia.cassa - rimborso);
  copia.soci = copia.soci.filter((s) => s.id !== socioId);
  for (const contratto of copia.contratti) {
    if (contratto.socioId === socioId) contratto.socioId = null;
  }
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "socio",
    testo: `Uscita di ${socio.nome} (${motivo === "dimissioni" ? "dimissioni" : "voto dei soci"}): riceve la sua parte di cassa, ${rimborso} ${regolamento_default.valuta}. Riserva e sede restano all'Impresa`,
    importo: -rimborso
  });
  return {
    impresa: copia,
    rimborso,
    avvisi: [`${socio.nome} esce: quota di cassa ${rimborso} ${regolamento_default.valuta}. I suoi contratti diventano scoperti`]
  };
}
function cambiaRuolo(impresa, socioId, ruolo2) {
  const copia = clona(impresa);
  const socio = copia.soci.find((s) => s.id === socioId);
  if (!socio) throw new Error("Socio non trovato");
  socio.ruolo = ruolo2;
  return copia;
}

// src/lib/requisiti.ts
function datiLivello(livello) {
  const l = regolamento_default.livelli.find((x) => x.livello === livello);
  if (!l) throw new Error(`Livello sconosciuto: ${livello}`);
  return l;
}
function livelloMassimo() {
  return regolamento_default.livelli.reduce((m, l) => Math.max(m, l.livello), 0);
}
function requisitiLivello(impresa, livello, mese) {
  const req = datiLivello(livello).requisiti;
  const voci = [];
  const nSoci = impresa.soci.length;
  voci.push({
    chiave: "minSoci",
    etichetta: `Almeno ${req.minSoci} soci PG`,
    soddisfatto: nSoci >= req.minSoci,
    dettaglio: `${nSoci} soci attuali`
  });
  if (req.patenteResponsabile) {
    const grezze = req.patenteResponsabile;
    const sigle = Array.isArray(grezze) ? grezze : [grezze];
    const responsabili = impresa.soci.filter((s) => s.ruolo === "responsabile");
    const idoneo = (s) => sigle.some((sigla) => patenteValidaDelSocio(s, sigla, mese));
    const idonei = responsabili.filter(idoneo);
    const lista = sigle.join(", ");
    voci.push({
      chiave: "responsabile",
      etichetta: sigle.length === 1 ? `Responsabile con patente ${lista} valida` : `Responsabile con una patente valida (${lista})`,
      soddisfatto: idonei.length > 0,
      dettaglio: responsabili.length === 0 ? "Nessun socio con ruolo Responsabile" : responsabili.map((s) => `${s.nome}: ${idoneo(s) ? "ok" : `patente valida mancante o scaduta (${lista})`}`).join(" \xB7 ")
    });
  }
  if (req.contabile) {
    const ok = impresa.soci.some((s) => s.ruolo === "contabile");
    voci.push({
      chiave: "contabile",
      etichetta: "Un socio addetto alla contabilit\xE0",
      soddisfatto: ok,
      dettaglio: ok ? "Presente" : "Nessun socio con ruolo Contabile"
    });
  }
  for (const siglaGrezza of req.patenteSoci) {
    const sigla = siglaGrezza;
    const ok = impresa.soci.some((s) => patenteValidaDelSocio(s, sigla, mese));
    voci.push({
      chiave: `socio-${sigla}`,
      etichetta: `Un socio con patente ${sigla} valida`,
      soddisfatto: ok,
      dettaglio: ok ? "Presente" : `Nessun socio con patente ${sigla} valida`
    });
  }
  if (req.mastroConPatente) {
    const sigla = req.mastroConPatente;
    const minimo = req.livelloMestiereMinimo;
    const candidati = impresa.soci.filter((s) => s.livelloMestiere >= minimo);
    const ok = candidati.some((s) => patenteValidaDelSocio(s, sigla, mese));
    voci.push({
      chiave: "mastro",
      etichetta: `Un socio Mastro Artigiano (mestiere ${minimo}+) con patente ${sigla} valida`,
      soddisfatto: ok,
      dettaglio: ok ? "Presente" : `Soci con mestiere ${minimo}+: ${candidati.length}`
    });
  }
  if (req.approvazioneCamera) {
    voci.push({
      chiave: "camera",
      etichetta: "Approvazione della Camera (conferma del master)",
      soddisfatto: impresa.approvazioneCamera,
      dettaglio: impresa.approvazioneCamera ? "Confermata" : "In attesa di conferma del master"
    });
  }
  return voci;
}
function requisitiSoddisfatti(voci) {
  return voci.every((v) => v.soddisfatto);
}
function verificaUpgrade(impresa, mese = impresa.meseCorrente) {
  const vuoto = {
    livelloAttuale: impresa.livello,
    livelloTarget: null,
    nomeTarget: null,
    costo: 0,
    requisiti: [],
    mancanti: [],
    puoSalire: false
  };
  if (impresa.stato !== "attiva") return vuoto;
  if (impresa.livello >= livelloMassimo()) return vuoto;
  const target = impresa.livello + 1;
  const dati = datiLivello(target);
  const requisiti = requisitiLivello(impresa, target, mese);
  const mancanti = requisiti.filter((r) => !r.soddisfatto);
  return {
    livelloAttuale: impresa.livello,
    livelloTarget: target,
    nomeTarget: dati.nome,
    costo: dati.costo,
    requisiti,
    mancanti,
    puoSalire: mancanti.length === 0
  };
}
function eseguiUpgrade(impresa) {
  const verifica = verificaUpgrade(impresa);
  if (impresa.stato !== "attiva") throw new Error("L'Impresa \xE8 sciolta");
  if (verifica.livelloTarget === null) throw new Error("Sei gi\xE0 al Livello massimo");
  if (!verifica.puoSalire) {
    throw new Error(`Requisiti mancanti: ${verifica.mancanti.map((m) => m.etichetta).join("; ")}`);
  }
  const copia = clona(impresa);
  copia.livello = verifica.livelloTarget;
  copia.cassa = arrotonda(copia.cassa - verifica.costo);
  copia.meseRimedio = null;
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "upgrade",
    testo: `Upgrade a Livello ${copia.livello} \u2014 ${verifica.nomeTarget}: -${verifica.costo} ${regolamento_default.valuta}`,
    importo: -verifica.costo
  });
  const avvisi = [];
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo l'upgrade: ${copia.cassa} ${regolamento_default.valuta}`);
  return { impresa: copia, costo: verifica.costo, avvisi };
}

// src/lib/sanzioni.ts
function sospensioneGraveAttiva(impresa, mese) {
  const durata = regolamento_default.sanzioni.grave.sospensioneMesi;
  return impresa.sanzioni.some(
    (s) => s.gravita === "grave" && s.meseInizioSospensione !== null && mese >= s.meseInizioSospensione && (mese < s.meseInizioSospensione + durata || !s.regolarizzata)
  );
}
var GIORNO_MS = 24 * 60 * 60 * 1e3;
function etichettaGravita(gravita) {
  if (gravita === "lieve") return "Lieve";
  if (gravita === "grave") return "Grave";
  return "Gravissima";
}
function descrizioneGravita(gravita) {
  return regolamento_default.sanzioni[gravita].descrizione;
}
function esempiGravita(gravita) {
  return [...regolamento_default.sanzioni[gravita].esempi];
}
function assegnaSanzione(impresa, gravita, descrizione, adesso = /* @__PURE__ */ new Date()) {
  if (impresa.stato !== "attiva") throw new Error("L'Impresa \xE8 gi\xE0 sciolta");
  const mese = impresa.meseCorrente;
  const copia = clona(impresa);
  const avvisi = [];
  const descrizionePulita = descrizione.trim() || esempiGravita(gravita)[0];
  if (gravita === "gravissima") {
    const confiscata = Math.max(0, copia.cassa);
    copia.cassa = 0;
    copia.stato = "sciolta";
    copia.meseRimedio = null;
    if (copia.livello >= livelloMassimo()) copia.approvazioneCamera = false;
    copia.sanzioni.push({
      id: nuovoId("sn"),
      gravita,
      descrizione: descrizionePulita,
      mese,
      regolarizzata: false,
      meseInizioSospensione: null,
      multaPagata: true
    });
    copia.storico.push({
      id: nuovoId("ev"),
      mese,
      tipo: "sanzione",
      testo: `Sanzione GRAVISSIMA (${descrizionePulita}): Impresa sciolta, cassa confiscata (${arrotonda(confiscata)} ${regolamento_default.valuta}), Sigillo Spezzato ai soci${copia.livello >= livelloMassimo() ? ", revoca approvazione della Camera" : ""}`,
      importo: -confiscata
    });
    avvisi.push("Impresa sciolta: cassa confiscata e Sigillo Spezzato ai soci");
    return { impresa: copia, avvisi };
  }
  if (gravita === "lieve") {
    const dataScadenza = new Date(
      adesso.getTime() + regolamento_default.sanzioni.lieve.giorniRegolarizzazione * GIORNO_MS
    ).toISOString();
    copia.sanzioni.push({
      id: nuovoId("sn"),
      gravita,
      descrizione: descrizionePulita,
      mese,
      dataScadenza,
      regolarizzata: false,
      meseInizioSospensione: null,
      multaPagata: false
    });
    copia.storico.push({
      id: nuovoId("ev"),
      mese,
      tipo: "sanzione",
      testo: `Sanzione LIEVE (${descrizionePulita}): multa ${regolamento_default.sanzioni.lieve.multa} ${regolamento_default.valuta}. Regolarizzare entro ${regolamento_default.sanzioni.lieve.giorniRegolarizzazione} giorni (scadenza ${formattaData(dataScadenza)}), altrimenti il master la trasforma in Grave`
    });
    avvisi.push(
      `Sanzione Lieve registrata: regolarizzare entro ${regolamento_default.sanzioni.lieve.giorniRegolarizzazione} giorni (scadenza ${formattaData(dataScadenza)})`
    );
    return { impresa: copia, avvisi };
  }
  copia.sanzioni.push({
    id: nuovoId("sn"),
    gravita: "grave",
    descrizione: descrizionePulita,
    mese,
    regolarizzata: false,
    meseInizioSospensione: mese,
    multaPagata: false
  });
  copia.storico.push({
    id: nuovoId("ev"),
    mese,
    tipo: "sanzione",
    testo: `Sanzione GRAVE (${descrizionePulita}): multa ${regolamento_default.sanzioni.grave.multa} ${regolamento_default.valuta}. Contratti e affitti fermi per ${regolamento_default.sanzioni.grave.sospensioneMesi} mesi e fino alla regolarizzazione. Il Lavoro al Banco resta consentito. Soci segnalati alla Camera`
  });
  avvisi.push(
    `Sanzione Grave registrata: contratti e affitti fermi da subito per ${regolamento_default.sanzioni.grave.sospensioneMesi} mesi e fino alla regolarizzazione. Soci segnalati alla Camera`
  );
  return { impresa: copia, avvisi };
}
function trasformaSanzioneGrave(impresa, sanzioneId) {
  const copia = clona(impresa);
  const sanzione = copia.sanzioni.find((s) => s.id === sanzioneId);
  if (!sanzione) throw new Error("Sanzione non trovata");
  if (sanzione.gravita !== "lieve") throw new Error("Solo una sanzione Lieve pu\xF2 diventare Grave");
  if (sanzione.regolarizzata) throw new Error("La sanzione \xE8 gi\xE0 stata regolarizzata");
  const mese = copia.meseCorrente;
  sanzione.gravita = "grave";
  sanzione.meseInizioSospensione = mese;
  sanzione.multaPagata = false;
  delete sanzione.dataScadenza;
  const testo2 = `Sanzione Lieve non regolarizzata entro ${regolamento_default.sanzioni.lieve.giorniRegolarizzazione} giorni (${sanzione.descrizione}): diventa GRAVE. Multa ${regolamento_default.sanzioni.grave.multa} ${regolamento_default.valuta}, contratti e affitti fermi da subito per ${regolamento_default.sanzioni.grave.sospensioneMesi} mesi e fino alla regolarizzazione. Soci segnalati alla Camera`;
  copia.storico.push({ id: nuovoId("ev"), mese, tipo: "sanzione", testo: testo2 });
  return { impresa: copia, avvisi: [testo2] };
}
function regolarizzaSanzione(impresa, sanzioneId) {
  const copia = clona(impresa);
  const sanzione = copia.sanzioni.find((s) => s.id === sanzioneId);
  if (!sanzione) throw new Error("Sanzione non trovata");
  if (sanzione.gravita === "gravissima") throw new Error("Una sanzione Gravissima non si regolarizza");
  sanzione.regolarizzata = true;
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "sanzione",
    testo: `Sanzione ${etichettaGravita(sanzione.gravita)} regolarizzata (${sanzione.descrizione})`
  });
  const avvisi = ["Sanzione regolarizzata"];
  if (sanzione.gravita === "grave") avvisi.push("La sospensione di contratti e affitti \xE8 revocata dal mese corrente");
  return { impresa: copia, avvisi };
}
function segnaMultaPagata(impresa, sanzioneId) {
  const copia = clona(impresa);
  const sanzione = copia.sanzioni.find((s) => s.id === sanzioneId);
  if (sanzione) sanzione.multaPagata = true;
  return copia;
}

// src/lib/contratti.ts
function datiContratto(sigla) {
  const c = regolamento_default.contratti.find((x) => x.sigla === sigla);
  if (!c) throw new Error(`Contratto sconosciuto: ${sigla}`);
  return c;
}
function contrattiMassimi(impresa) {
  return impresa.livello + impresa.bonusCompetenza;
}
function statoContratto(impresa, contratto, mese) {
  const socio = contratto.socioId ? impresa.soci.find((s) => s.id === contratto.socioId) ?? null : null;
  if (!socio) return { stato: "scoperto", motivo: "Nessun socio assegnato: un socio idoneo e libero pu\xF2 subentrare", socio: null };
  if (!patenteValidaDelSocio(socio, contratto.sigla, mese)) {
    return { stato: "patente-scaduta", motivo: `${socio.nome}: patente ${contratto.sigla} scaduta o mancante`, socio };
  }
  if (sospensioneGraveAttiva(impresa, mese)) {
    return { stato: "sospeso", motivo: "Sospeso da sanzione Grave (contratti fermi)", socio };
  }
  if (impresa.produzioneFerma) {
    return { stato: "produzione-ferma", motivo: "Produzione ferma in questo mese: rendita zero", socio };
  }
  return { stato: "attivo", motivo: "Attivo", socio };
}
function socioLibero(impresa, socioId, escludiContrattoId) {
  return !impresa.contratti.some((c) => c.socioId === socioId && c.id !== escludiContrattoId);
}
function attivaContratto(impresa, sigla, socioId) {
  if (impresa.stato !== "attiva") throw new Error("L'Impresa \xE8 sciolta");
  const copia = clona(impresa);
  const socio = copia.soci.find((s) => s.id === socioId);
  if (!socio) throw new Error("Socio non trovato");
  if (!patenteValidaDelSocio(socio, sigla, copia.meseCorrente)) {
    throw new Error(`${socio.nome} non ha una patente ${sigla} valida`);
  }
  if (!socioLibero(copia, socioId)) throw new Error(`${socio.nome} gestisce gi\xE0 un contratto: uno per socio`);
  if (copia.contratti.length >= contrattiMassimi(copia)) {
    throw new Error(`Limite contratti raggiunto: Livello ${copia.livello} + Bonus Competenza ${copia.bonusCompetenza} = ${contrattiMassimi(copia)}`);
  }
  const dati = datiContratto(sigla);
  copia.contratti.push({ id: nuovoId("ct"), sigla, socioId });
  copia.cassa = arrotonda(copia.cassa - dati.investimento);
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "contratto",
    testo: `Nuovo ${dati.nome} affidato a ${socio.nome}: investimento -${dati.investimento} ${regolamento_default.valuta}, rendita ${dati.rendita} ${regolamento_default.valuta}/mese`,
    importo: -dati.investimento
  });
  const avvisi = [];
  if (copia.cassa < 0) avvisi.push(`Cassa negativa dopo l'investimento: ${copia.cassa} ${regolamento_default.valuta}`);
  return { impresa: copia, avvisi };
}
function subentraContratto(impresa, contrattoId, nuovoSocioId) {
  const copia = clona(impresa);
  const contratto = copia.contratti.find((c) => c.id === contrattoId);
  if (!contratto) throw new Error("Contratto non trovato");
  const stato = statoContratto(copia, contratto, copia.meseCorrente);
  if (stato.stato !== "scoperto" && stato.stato !== "patente-scaduta") {
    throw new Error("Il contratto \xE8 gi\xE0 gestito da un socio idoneo");
  }
  const socio = copia.soci.find((s) => s.id === nuovoSocioId);
  if (!socio) throw new Error("Socio non trovato");
  if (!patenteValidaDelSocio(socio, contratto.sigla, copia.meseCorrente)) {
    throw new Error(`${socio.nome} non ha una patente ${contratto.sigla} valida`);
  }
  if (!socioLibero(copia, nuovoSocioId, contrattoId)) throw new Error(`${socio.nome} gestisce gi\xE0 un contratto: uno per socio`);
  const precedente = contratto.socioId ? copia.soci.find((s) => s.id === contratto.socioId)?.nome : null;
  contratto.socioId = nuovoSocioId;
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "contratto",
    testo: `Subentro nel ${datiContratto(contratto.sigla).nome}: ${socio.nome} prende il posto ${precedente ? `di ${precedente}` : "(contratto scoperto)"}`
  });
  return { impresa: copia, avvisi: [] };
}
function chiudiContratto(impresa, contrattoId) {
  const copia = clona(impresa);
  const idx = copia.contratti.findIndex((c) => c.id === contrattoId);
  if (idx < 0) throw new Error("Contratto non trovato");
  const [rimosso] = copia.contratti.splice(idx, 1);
  copia.storico.push({
    id: nuovoId("ev"),
    mese: copia.meseCorrente,
    tipo: "contratto",
    testo: `Chiuso ${datiContratto(rimosso.sigla).nome}`
  });
  return { impresa: copia, avvisi: [] };
}

// src/lib/apprendisti.ts
function apprendistiMassimi() {
  return regolamento_default.apprendisti.massimo;
}
function patenteApprendisti() {
  return regolamento_default.apprendisti.patenteRichiesta;
}
function puoFormareApprendisti(impresa, mese = impresa.meseCorrente) {
  const sigla = patenteApprendisti();
  return impresa.soci.some((s) => patenteValidaDelSocio(s, sigla, mese));
}

// src/lib/scadenze.ts
function importoManutenzione(impresa) {
  return datiLivello(impresa.livello).manutenzione;
}
function manutenzioniDaPagare(impresa, mese) {
  return impresa.scadenze.filter((s) => s.tipo === "manutenzione" && !s.pagata && s.meseScadenza <= mese);
}
function nuovaScadenzaManutenzione(meseScadenza) {
  return {
    id: nuovoId("sc"),
    tipo: "manutenzione",
    meseScadenza,
    pagata: false
  };
}
function isMeseVersamentoTassa(impresa, mese) {
  const trimestre = regolamento_default.tempo.mesiTrimestreTassa;
  return (mese - impresa.meseFondazione + 1) % trimestre === 0;
}

// src/lib/chiusuraMese.ts
function sommaVoci(voci) {
  return arrotonda(voci.reduce((s, v) => s + (Number(v.importo) || 0), 0));
}
function meseEsenteTassa(impresa, mese) {
  return mese - impresa.meseFondazione < regolamento_default.chiusuraMese.mesiEsenzioneTassa;
}
function calcolaChiusura(impresa, mese, entrate, spese) {
  const cfg = regolamento_default.chiusuraMese;
  const avvisi = [];
  const fatturato = sommaVoci(entrate);
  const totaleSpese = sommaVoci(spese);
  if (fatturato < 0) avvisi.push("Il fatturato \xE8 negativo: controlla le voci di entrata");
  const esenteTassa = meseEsenteTassa(impresa, mese);
  const tassaCamera = esenteTassa ? 0 : arrotonda(fatturato * cfg.tassaCamera);
  const base = arrotonda(fatturato - totaleSpese - tassaCamera);
  const nSoci = impresa.soci.length;
  if (nSoci === 0) avvisi.push("Nessun socio: utile e perdita non si possono dividere");
  let quotaRiserva = 0;
  let utileNetto = 0;
  let quotaSocio = 0;
  let perdita = 0;
  let copertura = null;
  let cassaDopo = impresa.cassa;
  let riservaDopo = impresa.riserva;
  if (base > 0) {
    quotaRiserva = arrotonda(base * cfg.quotaRiserva);
    utileNetto = arrotonda(base - quotaRiserva);
    quotaSocio = nSoci > 0 ? arrotonda(utileNetto / nSoci) : 0;
    riservaDopo = arrotonda(impresa.riserva + quotaRiserva);
    cassaDopo = arrotonda(impresa.cassa + utileNetto);
  } else if (base < 0) {
    perdita = arrotonda(-base);
    const fabbisogno = arrotonda(Math.max(0, totaleSpese - fatturato));
    const daCassa = arrotonda(Math.min(Math.max(impresa.cassa, 0), fabbisogno));
    const restoCassa = arrotonda(fabbisogno - daCassa);
    const daRiserva = arrotonda(Math.min(Math.max(impresa.riserva, 0), restoCassa));
    const daSoci = arrotonda(restoCassa - daRiserva);
    quotaSocio = nSoci > 0 ? arrotonda(daSoci / nSoci) : 0;
    copertura = { cassa: daCassa, riserva: daRiserva, soci: daSoci, quotaSocio };
    cassaDopo = arrotonda(impresa.cassa - daCassa);
    riservaDopo = arrotonda(impresa.riserva - daRiserva);
  }
  let tassaAccantonataDopo = arrotonda(impresa.tassaAccantonata + tassaCamera);
  let tassaVersata = 0;
  if (isMeseVersamentoTassa(impresa, mese) && tassaAccantonataDopo > 0) {
    tassaVersata = tassaAccantonataDopo;
    tassaAccantonataDopo = 0;
  }
  if (cassaDopo < 0) avvisi.push(`Cassa negativa dopo la chiusura: ${cassaDopo} ${regolamento_default.valuta}`);
  return {
    mese,
    entrate,
    spese,
    fatturato,
    totaleSpese,
    tassaCamera,
    esenteTassa,
    base,
    quotaRiserva,
    utileNetto,
    quotaSocio,
    perdita,
    copertura,
    tassaVersata,
    cassaDopo,
    riservaDopo,
    tassaAccantonataDopo,
    avvisi
  };
}
function chiudiMese(impresaInput, entrate, spese, note = "") {
  if (impresaInput.stato !== "attiva") throw new Error("L'Impresa \xE8 sciolta: non si pu\xF2 chiudere il mese");
  const copia = clona(impresaInput);
  const mese = copia.meseCorrente;
  const risultato = calcolaChiusura(copia, mese, entrate, spese);
  const avvisi = risultato.avvisi;
  copia.cassa = risultato.cassaDopo;
  copia.riserva = risultato.riservaDopo;
  copia.tassaAccantonata = risultato.tassaAccantonataDopo;
  for (const spesa of spese) {
    if (!spesa.riferimento) continue;
    if (spesa.riferimento.tipo === "sanzione") {
      const s = copia.sanzioni.find((x) => x.id === spesa.riferimento.id);
      if (s) s.multaPagata = true;
    } else {
      const sc = copia.scadenze.find((x) => x.id === spesa.riferimento.id);
      if (sc && !sc.pagata) {
        sc.pagata = true;
        const prossima = sc.meseScadenza + regolamento_default.tempo.manutenzioneMesi;
        copia.scadenze.push(nuovaScadenzaManutenzione(prossima));
        copia.storico.push({
          id: nuovoId("ev"),
          mese,
          tipo: "manutenzione",
          testo: `Manutenzione pagata (${importoManutenzione(copia)} ${regolamento_default.valuta}). Prossima scadenza: mese ${prossima}`
        });
      }
    }
  }
  if (risultato.tassaVersata > 0) {
    copia.storico.push({
      id: nuovoId("ev"),
      mese,
      tipo: "chiusura",
      testo: `Versamento trimestrale Tassa Camera: ${risultato.tassaVersata} ${regolamento_default.valuta}`
    });
  }
  for (const sc of manutenzioniDaPagare(copia, mese)) {
    if (!sc.pagata) {
      avvisi.push(`Manutenzione scaduta nel mese ${sc.meseScadenza} non pagata: segnalare un'infrazione Lieve al master`);
    }
  }
  const meseProssimo = mese + 1;
  const ok = requisitiSoddisfatti(requisitiLivello(copia, copia.livello, meseProssimo));
  if (ok) {
    copia.meseRimedio = null;
  } else if (copia.meseRimedio === null) {
    copia.meseRimedio = meseProssimo;
    avvisi.push(
      `Requisiti del Livello ${copia.livello} non soddisfatti: hai ${regolamento_default.soci.mesiRimedioRequisiti} mese per rimediare (entro la chiusura del mese ${meseProssimo})`
    );
  } else if (meseProssimo >= copia.meseRimedio) {
    let nuovo = null;
    for (let l = copia.livello - 1; l >= 1; l--) {
      if (requisitiSoddisfatti(requisitiLivello(copia, l, meseProssimo))) {
        nuovo = l;
        break;
      }
    }
    if (nuovo !== null) {
      const vecchio = copia.livello;
      copia.livello = nuovo;
      copia.meseRimedio = null;
      avvisi.push(`Requisiti non rimediati: l'Impresa scende dal Livello ${vecchio} al Livello ${nuovo} (${datiLivello(nuovo).nome}), senza rimborsi`);
      copia.storico.push({
        id: nuovoId("ev"),
        mese,
        tipo: "upgrade",
        testo: `Requisiti non rimediati: discesa dal Livello ${vecchio} al Livello ${nuovo} (${datiLivello(nuovo).nome}), senza rimborsi`
      });
    } else {
      copia.stato = "sciolta";
      copia.meseRimedio = null;
      avvisi.push("Requisiti non rimediati: l'Impresa \xE8 sciolta, senza confisca della cassa");
      copia.storico.push({
        id: nuovoId("ev"),
        mese,
        tipo: "sanzione",
        testo: "Impresa sciolta per requisiti non rimediati, senza confisca della cassa"
      });
    }
  } else {
    avvisi.push(`Requisiti ancora non soddisfatti: rimedio entro la chiusura del mese ${copia.meseRimedio}`);
  }
  const record = {
    mese,
    entrate: entrate.map((v) => ({ voce: v.voce, importo: arrotonda(Number(v.importo) || 0) })),
    spese: spese.map((v) => ({ voce: v.voce, importo: arrotonda(Number(v.importo) || 0) })),
    fatturato: risultato.fatturato,
    tassaCamera: risultato.tassaCamera,
    esenteTassa: risultato.esenteTassa,
    base: risultato.base,
    quotaRiserva: risultato.quotaRiserva,
    utileNetto: risultato.utileNetto,
    quotaSocio: risultato.quotaSocio,
    perdita: risultato.perdita,
    coperturaPerdita: risultato.copertura,
    tassaVersata: risultato.tassaVersata,
    cassaDopo: risultato.cassaDopo,
    riservaDopo: risultato.riservaDopo,
    note,
    avvisi
  };
  copia.chiusure.push(record);
  copia.storico.push({
    id: nuovoId("ev"),
    mese,
    tipo: "chiusura",
    testo: `Chiusura mese ${mese}: Fatturato ${risultato.fatturato}, Spese ${risultato.totaleSpese}, Tassa ${risultato.tassaCamera}, ${risultato.base >= 0 ? `Utile netto ${risultato.utileNetto}` : `Perdita ${risultato.perdita}`}`,
    importo: risultato.base
  });
  copia.meseCorrente = mese + 1;
  return { impresa: copia, risultato };
}

// src/lib/azioni.ts
var AZIONI_GIOCATORE = [
  "rilasciaPatente",
  "rinnovaPatente",
  "annullaRinnovoPatente",
  "cambiaRuolo",
  "aggiungiSocio",
  "rimuoviSocio",
  "attivaContratto",
  "subentraContratto",
  "chiudiContratto",
  "impostaOrto",
  "aggiungiAffitto",
  "rimuoviAffitto",
  "aggiungiDipendente",
  "rimuoviDipendente",
  "aggiungiApprendista",
  "rimuoviApprendista",
  "eseguiUpgrade",
  "impostaSceltaL2",
  "chiudiMese"
];
function testo(valore, nome) {
  if (typeof valore !== "string" || valore.trim() === "") throw new Error(`Manca il campo ${nome}`);
  return valore.trim();
}
function numero(valore, nome) {
  const n = Number(valore);
  if (!Number.isFinite(n)) throw new Error(`Il campo ${nome} non \xE8 un numero valido`);
  return n;
}
function booleano(valore, nome) {
  if (typeof valore !== "boolean") throw new Error(`Il campo ${nome} deve essere s\xEC o no`);
  return valore;
}
function patente(valore) {
  const s = testo(valore, "patente");
  if (!siglePatenti().includes(s)) throw new Error(`Patente sconosciuta: ${s}`);
  return s;
}
function ruolo(valore) {
  if (valore === "responsabile" || valore === "contabile" || valore === "socio") return valore;
  throw new Error("Ruolo del socio non valido");
}
function controllaAttiva(impresa) {
  if (impresa.stato !== "attiva") throw new Error("L'Impresa \xE8 sciolta");
}
function svuotaDati(impresa) {
  return clona(impresa);
}
function impostaOrto(impresaIn, attivo) {
  controllaAttiva(impresaIn);
  const impresa = svuotaDati(impresaIn);
  const cfg = regolamento_default.orto;
  const attuali = normalizzaOrti(impresa.orto);
  impresa.orto = attuali;
  const avvisi = [];
  if (attivo) {
    if (attuali >= cfg.massimo) throw new Error(`Massimo ${cfg.massimo} orti in sede`);
    impresa.orto = attuali + 1;
    const costo = cfg.investimento;
    impresa.cassa = arrotonda(impresa.cassa - costo);
    impresa.storico.push({
      id: nuovoId("ev"),
      mese: impresa.meseCorrente,
      tipo: "orto",
      testo: `Orto in sede attivato (${impresa.orto}/${cfg.massimo}): investimento -${costo} ${regolamento_default.valuta}, rendita ${cfg.rendita} ${regolamento_default.valuta}/mese`,
      importo: -costo
    });
    if (impresa.cassa < 0) avvisi.push(`Cassa negativa dopo l'investimento: ${impresa.cassa} ${regolamento_default.valuta}`);
  } else {
    if (attuali === 0) return { impresa, avvisi: [] };
    impresa.orto = attuali - 1;
    const eventiOggi = impresa.storico.filter((e) => e.tipo === "orto" && e.mese === impresa.meseCorrente);
    const attivazioni = eventiOggi.filter((e) => e.importo === -cfg.investimento).length;
    const rimborsi = eventiOggi.filter((e) => e.importo === cfg.investimento).length;
    if (attivazioni > rimborsi) {
      impresa.cassa = arrotonda(impresa.cassa + cfg.investimento);
      impresa.storico.push({
        id: nuovoId("ev"),
        mese: impresa.meseCorrente,
        tipo: "orto",
        testo: `Orto in sede disattivato (${impresa.orto}/${cfg.massimo}): annullato investimento del mese, rimborso +${cfg.investimento} ${regolamento_default.valuta}`,
        importo: cfg.investimento
      });
    } else {
      impresa.storico.push({
        id: nuovoId("ev"),
        mese: impresa.meseCorrente,
        tipo: "orto",
        testo: `Orto in sede disattivato (${impresa.orto}/${cfg.massimo}): nessun rimborso`
      });
    }
  }
  return { impresa, avvisi };
}
function aggiungiAffitto(impresaIn, nome, valoreStruttura, percentuale) {
  controllaAttiva(impresaIn);
  const cfg = regolamento_default.affitto;
  const nomePulito = testo(nome, "nome della struttura");
  if (!Number.isFinite(valoreStruttura) || valoreStruttura <= 0) throw new Error("Inserisci il valore della struttura");
  if (!Number.isFinite(percentuale) || percentuale < cfg.percentualeMin || percentuale > cfg.percentualeMax) {
    throw new Error(
      `La percentuale deve essere tra ${Math.round(cfg.percentualeMin * 100)}% e ${Math.round(cfg.percentualeMax * 100)}%`
    );
  }
  const impresa = svuotaDati(impresaIn);
  impresa.affitti.push({ id: nuovoId("af"), nome: nomePulito, valoreStruttura, percentuale });
  impresa.storico.push({
    id: nuovoId("ev"),
    mese: impresa.meseCorrente,
    tipo: "affitto",
    testo: `Affitto "${nomePulito}" (${Math.round(percentuale * 100)}% di ${valoreStruttura} ${regolamento_default.valuta}): ${arrotonda(valoreStruttura * percentuale)} ${regolamento_default.valuta}/mese`
  });
  return { impresa, avvisi: [] };
}
function rimuoviAffitto(impresaIn, id) {
  controllaAttiva(impresaIn);
  const impresa = svuotaDati(impresaIn);
  const affitto = impresa.affitti.find((a) => a.id === id);
  if (!affitto) throw new Error("Affitto non trovato");
  impresa.affitti = impresa.affitti.filter((a) => a.id !== id);
  impresa.storico.push({ id: nuovoId("ev"), mese: impresa.meseCorrente, tipo: "affitto", testo: `Affitto "${affitto.nome}" chiuso` });
  return { impresa, avvisi: [] };
}
function aggiungiDipendente(impresaIn) {
  controllaAttiva(impresaIn);
  const cfg = regolamento_default.dipendenti;
  if (impresaIn.livello < cfg.livelloMinimo) {
    throw new Error(`I Dipendenti PNG richiedono il Livello ${cfg.livelloMinimo} (ora ${impresaIn.livello})`);
  }
  if (impresaIn.dipendenti.length >= cfg.massimo) throw new Error(`Massimo ${cfg.massimo} Dipendenti PNG`);
  const impresa = svuotaDati(impresaIn);
  impresa.dipendenti.push(nuovoId("dp"));
  impresa.storico.push({
    id: nuovoId("ev"),
    mese: impresa.meseCorrente,
    tipo: "dipendente",
    testo: `Assunto un Dipendente PNG (${cfg.renditaPerDipendente} ${regolamento_default.valuta} netti/mese)`
  });
  return { impresa, avvisi: [] };
}
function rimuoviDipendente(impresaIn) {
  controllaAttiva(impresaIn);
  if (impresaIn.dipendenti.length === 0) throw new Error("Nessun Dipendente PNG da licenziare");
  const impresa = svuotaDati(impresaIn);
  impresa.dipendenti.pop();
  impresa.storico.push({ id: nuovoId("ev"), mese: impresa.meseCorrente, tipo: "dipendente", testo: "Dipendente PNG licenziato" });
  return { impresa, avvisi: [] };
}
function aggiungiApprendista(impresaIn, tipo) {
  controllaAttiva(impresaIn);
  if (tipo !== "PNG" && tipo !== "PG") throw new Error("Tipo di apprendista non valido");
  if (!puoFormareApprendisti(impresaIn)) {
    throw new Error(`Per formare apprendisti serve un socio con patente ${patenteApprendisti()} valida`);
  }
  if (impresaIn.apprendisti.length >= apprendistiMassimi()) {
    throw new Error(`Massimo ${apprendistiMassimi()} apprendisti`);
  }
  const impresa = svuotaDati(impresaIn);
  impresa.apprendisti.push({ id: nuovoId("ap"), tipo });
  impresa.storico.push({
    id: nuovoId("ev"),
    mese: impresa.meseCorrente,
    tipo: "altro",
    testo: `Aggiunto un apprendista ${tipo}: ${regolamento_default.apprendisti.costoMensile[tipo]} ${regolamento_default.valuta}/mese`
  });
  return { impresa, avvisi: [] };
}
function rimuoviApprendista(impresaIn, id) {
  controllaAttiva(impresaIn);
  const impresa = svuotaDati(impresaIn);
  if (!impresa.apprendisti.some((a) => a.id === id)) throw new Error("Apprendista non trovato");
  impresa.apprendisti = impresa.apprendisti.filter((a) => a.id !== id);
  return { impresa, avvisi: [] };
}
function impostaSceltaL2(impresaIn, scelta) {
  controllaAttiva(impresaIn);
  if (scelta !== null && scelta !== "materie" && scelta !== "tempo") throw new Error("Beneficio del Livello 2 non valido");
  if (impresaIn.livello < 2) throw new Error("Il beneficio si sceglie dal Livello 2");
  const impresa = svuotaDati(impresaIn);
  impresa.sceltaBeneficioL2 = scelta;
  return { impresa, avvisi: [] };
}
function impostaApprovazioneCamera(impresaIn, approvata) {
  const impresa = svuotaDati(impresaIn);
  if (impresa.approvazioneCamera === approvata) return { impresa, avvisi: [] };
  impresa.approvazioneCamera = approvata;
  impresa.storico.push({
    id: nuovoId("ev"),
    mese: impresa.meseCorrente,
    tipo: "altro",
    testo: approvata ? "Approvazione della Camera confermata dal master" : "Approvazione della Camera revocata dal master"
  });
  return { impresa, avvisi: [] };
}
function impostaProduzioneFerma(impresaIn, ferma) {
  const impresa = svuotaDati(impresaIn);
  if (impresa.produzioneFerma === ferma) return { impresa, avvisi: [] };
  impresa.produzioneFerma = ferma;
  impresa.storico.push({
    id: nuovoId("ev"),
    mese: impresa.meseCorrente,
    tipo: "altro",
    testo: ferma ? "Produzione ferma in questo mese (impostazione del master)" : "Produzione di nuovo attiva (impostazione del master)"
  });
  return { impresa, avvisi: [] };
}
var CAMPI_CORREZIONE = ["cassa", "riserva", "tassaAccantonata", "bonusCompetenza"];
function nuovoValoreCorrezione(prima, delta, campo) {
  return campo === "bonusCompetenza" ? Math.max(0, Math.trunc(prima + delta)) : arrotonda(prima + delta);
}
function correzioneMaster(impresaIn, campo, delta, motivo) {
  if (!CAMPI_CORREZIONE.includes(campo)) throw new Error("Campo da correggere non valido");
  if (!Number.isFinite(delta) || delta === 0) throw new Error("Inserisci una variazione diversa da zero");
  const motivoPulito = motivo.trim();
  if (motivoPulito === "") throw new Error("Scrivi il motivo della correzione: finisce nello storico");
  if (campo === "bonusCompetenza" && nuovoValoreCorrezione(impresaIn[campo], delta, campo) === impresaIn[campo]) {
    throw new Error("Il Bonus Competenza non pu\xF2 scendere sotto zero");
  }
  const impresa = svuotaDati(impresaIn);
  const prima = impresa[campo];
  const dopo = nuovoValoreCorrezione(prima, delta, campo);
  impresa[campo] = dopo;
  impresa.storico.push({
    id: nuovoId("ev"),
    mese: impresa.meseCorrente,
    tipo: "correzione",
    testo: `Correzione del master (${campo}): da ${prima} a ${dopo}. Motivo: ${motivoPulito}`,
    importo: arrotonda(dopo - prima)
  });
  return { impresa, avvisi: [`Correzione applicata: ${campo} da ${prima} a ${dopo}`] };
}
function eventoAnnullamento(impresaIn, mese, motivo) {
  const impresa = svuotaDati(impresaIn);
  impresa.storico.push({
    id: nuovoId("ev"),
    mese: impresa.meseCorrente,
    tipo: "correzione",
    testo: `Chiusura del mese ${mese} annullata dal master: si torna al mese ${mese}.${motivo ? ` Motivo: ${motivo}` : ""}`
  });
  return impresa;
}
function applicaAzione(impresa, tipo, dati = {}) {
  const d = dati ?? {};
  controllaAttiva(impresa);
  switch (tipo) {
    case "rilasciaPatente":
      return rilasciaPatente(impresa, testo(d.socioId, "socio"), patente(d.sigla));
    case "rinnovaPatente":
      return rinnovaPatente(impresa, testo(d.socioId, "socio"), patente(d.sigla));
    case "annullaRinnovoPatente":
      return annullaRinnovoPatente(impresa, testo(d.socioId, "socio"), patente(d.sigla));
    case "cambiaRuolo":
      return {
        impresa: cambiaRuolo(impresa, testo(d.socioId, "socio"), ruolo(d.ruolo)),
        avvisi: []
      };
    case "aggiungiSocio": {
      const r = aggiungiSocio(
        impresa,
        {
          nome: testo(d.nome, "nome del socio"),
          mestiere: typeof d.mestiere === "string" ? d.mestiere : "",
          livelloMestiere: d.livelloMestiere === void 0 ? 1 : numero(d.livelloMestiere, "livello di mestiere"),
          ruolo: ruolo(d.ruolo)
        },
        numero(d.votiFavorevoli ?? 0, "voti favorevoli")
      );
      return r;
    }
    case "rimuoviSocio": {
      const motivo = d.motivo === "voto" ? "voto" : "dimissioni";
      const r = rimuoviSocio(impresa, testo(d.socioId, "socio"), motivo, numero(d.votiFavorevoli ?? 0, "voti favorevoli"));
      return { impresa: r.impresa, avvisi: r.avvisi };
    }
    case "attivaContratto":
      return attivaContratto(impresa, patente(d.sigla), testo(d.socioId, "socio"));
    case "subentraContratto":
      return subentraContratto(impresa, testo(d.contrattoId, "contratto"), testo(d.socioId, "socio"));
    case "chiudiContratto":
      return chiudiContratto(impresa, testo(d.contrattoId, "contratto"));
    case "impostaOrto":
      return impostaOrto(impresa, booleano(d.attivo, "orto"));
    case "aggiungiAffitto":
      return aggiungiAffitto(impresa, testo(d.nome, "nome della struttura"), numero(d.valoreStruttura, "valore della struttura"), numero(d.percentuale, "percentuale"));
    case "rimuoviAffitto":
      return rimuoviAffitto(impresa, testo(d.id, "affitto"));
    case "aggiungiDipendente":
      return aggiungiDipendente(impresa);
    case "rimuoviDipendente":
      return rimuoviDipendente(impresa);
    case "aggiungiApprendista":
      return aggiungiApprendista(impresa, d.tipo === "PNG" || d.tipo === "PG" ? d.tipo : "");
    case "rimuoviApprendista":
      return rimuoviApprendista(impresa, testo(d.id, "apprendista"));
    case "eseguiUpgrade": {
      const r = eseguiUpgrade(impresa);
      return { impresa: r.impresa, avvisi: r.avvisi };
    }
    case "impostaSceltaL2":
      return impostaSceltaL2(impresa, d.scelta === "materie" || d.scelta === "tempo" ? d.scelta : null);
    case "chiudiMese": {
      const entrate = leggiVoci(d.entrate, "entrate");
      const spese = leggiVoci(d.spese, "spese");
      const note = typeof d.note === "string" ? d.note.slice(0, 2e3) : "";
      const r = chiudiMese(impresa, entrate, spese, note);
      return { impresa: r.impresa, avvisi: r.risultato.avvisi, risultato: r.risultato };
    }
    default:
      throw new Error(`Azione sconosciuta: ${tipo}`);
  }
}
function leggiVoci(valore, nome) {
  if (!Array.isArray(valore)) throw new Error(`Le ${nome} del mese non sono valide`);
  if (valore.length > 100) throw new Error(`Troppe voci nelle ${nome}`);
  return valore.map((v) => {
    const voce = v ?? {};
    const importo = Number(voce.importo);
    if (!Number.isFinite(importo)) throw new Error(`Importo non valido nelle ${nome}`);
    const out = {
      voce: typeof voce.voce === "string" && voce.voce.trim() ? voce.voce.trim().slice(0, 200) : nome === "entrate" ? "Entrata" : "Spesa",
      importo: arrotonda(importo)
    };
    const rif = voce.riferimento;
    if (rif && (rif.tipo === "sanzione" || rif.tipo === "manutenzione") && typeof rif.id === "string") {
      out.riferimento = { tipo: rif.tipo, id: rif.id };
    }
    return out;
  });
}

// src/lib/versione.ts
var MESSAGGIO_CONFLITTO_IMPRESA = "I dati dell'Impresa sono cambiati: ricarica la pagina prima di salvare.";
function versioneImpresa(impresa) {
  const n = Math.trunc(Number(impresa.versione));
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

// src/server/imprese.ts
function parseImpresa(riga) {
  try {
    const impresa = JSON.parse(riga.dati);
    impresa.orto = normalizzaOrti(impresa.orto);
    impresa.versione = versioneImpresa(impresa);
    return impresa;
  } catch {
    throw new HttpErrore(500, "I dati dell'Impresa non sono leggibili");
  }
}
async function caricaRigaImpresa(db, id) {
  return una(db, "SELECT id, dati, note_master, creato_da, aggiornata_il FROM imprese WHERE id = ?", id);
}
async function impresaAccessibile(db, utente, impresaId) {
  const riga = await caricaRigaImpresa(db, impresaId);
  if (!riga) throw new HttpErrore(404, "Impresa non trovata");
  if (utente.ruolo !== "master") {
    const link = await una(
      db,
      "SELECT socio_id FROM impresa_giocatori WHERE impresa_id = ? AND utente_id = ?",
      impresaId,
      utente.id
    );
    if (!link) throw new HttpErrore(403, "Non puoi accedere a questa Impresa: non sei collegato a nessun suo socio");
  }
  return riga;
}
function leggiVersione(valore) {
  const n = typeof valore === "number" ? valore : Number(valore);
  if (!Number.isInteger(n) || n < 1) {
    throw new HttpErrore(400, "Versione dell'Impresa mancante: ricarica la pagina prima di salvare.");
  }
  return n;
}
async function salvaImpresa(db, id, impresa, versioneAttesa, noteMaster, datiPrima) {
  if (versioneImpresa(impresa) !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA);
  impresa.versione = versioneAttesa + 1;
  const ora = (/* @__PURE__ */ new Date()).toISOString();
  if (datiPrima === void 0) {
    if (noteMaster === void 0) {
      await esegui(db, "UPDATE imprese SET dati = ?, aggiornata_il = ? WHERE id = ?", JSON.stringify(impresa), ora, id);
    } else {
      await esegui(db, "UPDATE imprese SET dati = ?, note_master = ?, aggiornata_il = ? WHERE id = ?", JSON.stringify(impresa), noteMaster, ora, id);
    }
    return;
  }
  const risultato = noteMaster === void 0 ? await db.prepare("UPDATE imprese SET dati = ?, aggiornata_il = ? WHERE id = ? AND dati = ?").bind(JSON.stringify(impresa), ora, id, datiPrima).run() : await db.prepare("UPDATE imprese SET dati = ?, note_master = ?, aggiornata_il = ? WHERE id = ? AND dati = ?").bind(JSON.stringify(impresa), noteMaster, ora, id, datiPrima).run();
  const cambiate = Number(risultato?.meta?.changes ?? 0);
  if (cambiate !== 1) {
    impresa.versione = versioneAttesa;
    throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA);
  }
}
async function impreseVisibili(db, utente) {
  const righe = utente.ruolo === "master" ? await tutte(db, "SELECT id, dati, note_master, creato_da, aggiornata_il FROM imprese ORDER BY rowid") : await tutte(
    db,
    `SELECT i.id, i.dati, i.note_master, i.creato_da, i.aggiornata_il
           FROM imprese i JOIN impresa_giocatori g ON g.impresa_id = i.id
           WHERE g.utente_id = ? ORDER BY i.rowid`,
    utente.id
  );
  return righe.map(parseImpresa);
}
async function registraAzione(db, voce) {
  await esegui(
    db,
    "INSERT INTO storico_azioni (impresa_id, utente_id, username, mese, azione, dettagli, creato_il) VALUES (?, ?, ?, ?, ?, ?, ?)",
    voce.impresaId,
    voce.utente?.id ?? null,
    voce.utente?.username ?? null,
    voce.mese,
    voce.azione,
    voce.dettagli === void 0 ? null : JSON.stringify(voce.dettagli).slice(0, 4e3),
    (/* @__PURE__ */ new Date()).toISOString()
  );
}
var AZIONI_GIOCATORE_AMMESSE = new Set(AZIONI_GIOCATORE);
async function eseguiAzioneImpresa(db, utente, impresaId, tipo, dati, versione) {
  if (typeof tipo !== "string" || !AZIONI_GIOCATORE_AMMESSE.has(tipo)) throw new HttpErrore(400, `Azione sconosciuta: ${String(tipo)}`);
  const versioneAttesa = leggiVersione(versione);
  const riga = await impresaAccessibile(db, utente, impresaId);
  const impresa = parseImpresa(riga);
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA);
  const statoPrima = riga.dati;
  const esito = applicaAzione(impresa, tipo, dati ?? {});
  await salvaImpresa(db, impresaId, esito.impresa, versioneAttesa, void 0, riga.dati);
  if (tipo === "chiudiMese" && esito.risultato) {
    await esegui(
      db,
      `INSERT INTO chiusure (impresa_id, mese, dati, stato_prima, eseguita_da, eseguita_il) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(impresa_id, mese) DO UPDATE SET dati = excluded.dati, stato_prima = excluded.stato_prima, eseguita_da = excluded.eseguita_da, eseguita_il = excluded.eseguita_il`,
      impresaId,
      esito.risultato.mese,
      JSON.stringify(esito.risultato),
      statoPrima,
      utente.username,
      (/* @__PURE__ */ new Date()).toISOString()
    );
  }
  await registraAzione(db, {
    impresaId,
    utente,
    mese: impresa.meseCorrente,
    azione: tipo,
    dettagli: { avvisi: esito.avvisi }
  });
  return { impresa: esito.impresa, avvisi: esito.avvisi, risultato: esito.risultato };
}

// src/lib/normalizza.ts
function normalizzaImpresa(grezza) {
  const i = grezza ?? {};
  if (typeof i.nome !== "string" || i.nome.trim() === "") throw new Error("File JSON non valido: un'Impresa non ha il nome");
  return {
    id: typeof i.id === "string" && i.id ? i.id : nuovoId("im"),
    versione: Math.max(1, Math.trunc(numero2(i.versione, 1))),
    nome: i.nome,
    settore: typeof i.settore === "string" ? i.settore : "",
    livello: Math.min(livelloMassimo(), Math.max(1, Math.trunc(numero2(i.livello, 1)))),
    meseFondazione: Math.max(1, Math.trunc(numero2(i.meseFondazione, 1))),
    meseCorrente: Math.max(1, Math.trunc(numero2(i.meseCorrente, 1))),
    cassa: numero2(i.cassa),
    riserva: numero2(i.riserva),
    tassaAccantonata: numero2(i.tassaAccantonata),
    bonusCompetenza: Math.max(0, Math.trunc(numero2(i.bonusCompetenza))),
    soci: Array.isArray(i.soci) ? i.soci.map((s) => ({
      ...s,
      livelloMestiere: Math.min(
        regolamento_default.mestieri.livelloMassimo,
        Math.max(1, Math.trunc(Number(s.livelloMestiere)) || 1)
      )
    })) : [],
    contratti: Array.isArray(i.contratti) ? i.contratti : [],
    orto: normalizzaOrti(i.orto),
    affitti: Array.isArray(i.affitti) ? i.affitti : [],
    dipendenti: Array.isArray(i.dipendenti) ? i.dipendenti : [],
    apprendisti: Array.isArray(i.apprendisti) ? i.apprendisti : [],
    sceltaBeneficioL2: i.sceltaBeneficioL2 === "materie" || i.sceltaBeneficioL2 === "tempo" ? i.sceltaBeneficioL2 : null,
    approvazioneCamera: !!i.approvazioneCamera,
    produzioneFerma: !!i.produzioneFerma,
    sanzioni: Array.isArray(i.sanzioni) ? i.sanzioni : [],
    scadenze: Array.isArray(i.scadenze) ? i.scadenze : [],
    chiusure: Array.isArray(i.chiusure) ? i.chiusure : [],
    storico: Array.isArray(i.storico) ? i.storico : [],
    stato: i.stato === "sciolta" ? "sciolta" : "attiva",
    meseRimedio: i.meseRimedio === null || i.meseRimedio === void 0 ? null : numero2(i.meseRimedio)
  };
}
function numero2(valore, predefinito = 0) {
  const n = Number(valore);
  return Number.isFinite(n) ? n : predefinito;
}

// src/server/master.ts
async function elencoGiocatori(db) {
  return tutte(db, "SELECT id, username FROM users WHERE active = 1 ORDER BY username");
}
async function leggiCollegamenti(db, impresaId) {
  return tutte(
    db,
    `SELECT g.utente_id AS utenteId, u.username AS username, g.socio_id AS socioId
     FROM impresa_giocatori g JOIN users u ON u.id = g.utente_id
     WHERE g.impresa_id = ? ORDER BY u.username`,
    impresaId
  );
}
async function impostaCollegamenti(db, impresaId, corpo) {
  const versioneAttesa = leggiVersione(corpo.versione);
  const riga = await impresaAccessibile(db, { id: "", username: "", ruolo: "master", attivo: true }, impresaId);
  const impresa = parseImpresa(riga);
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA);
  const grezzi = Array.isArray(corpo.collegamenti) ? corpo.collegamenti : null;
  if (!grezzi) throw new HttpErrore(400, "Manca l'elenco dei collegamenti");
  const sociIds = new Set(impresa.soci.map((s) => s.id));
  const vistiUtenti = /* @__PURE__ */ new Set();
  const vistiSoci = /* @__PURE__ */ new Set();
  const puliti = [];
  for (const g of grezzi) {
    const voce = g ?? {};
    const utenteId = typeof voce.utenteId === "string" ? voce.utenteId : "";
    const socioId = typeof voce.socioId === "string" ? voce.socioId : "";
    if (!utenteId || !socioId) throw new HttpErrore(400, "Ogni collegamento deve avere un utente e un socio");
    if (!sociIds.has(socioId)) throw new HttpErrore(400, "Socio non presente in questa Impresa");
    const utente = await una(db, "SELECT id, role, active FROM users WHERE id = ?", utenteId);
    if (!utente) throw new HttpErrore(400, "Utente non trovato");
    if (!utente.active) throw new HttpErrore(400, "L'utente \xE8 disattivato");
    if (vistiUtenti.has(utenteId)) throw new HttpErrore(400, "Un giocatore pu\xF2 avere un solo socio per Impresa");
    if (vistiSoci.has(socioId)) throw new HttpErrore(400, "Un socio pu\xF2 avere un solo giocatore");
    vistiUtenti.add(utenteId);
    vistiSoci.add(socioId);
    puliti.push({ utenteId, socioId });
  }
  await salvaImpresa(db, impresaId, impresa, versioneAttesa, void 0, riga.dati);
  await esegui(db, "DELETE FROM impresa_giocatori WHERE impresa_id = ?", impresaId);
  for (const c of puliti) {
    await esegui(db, "INSERT INTO impresa_giocatori (impresa_id, utente_id, socio_id) VALUES (?, ?, ?)", impresaId, c.utenteId, c.socioId);
  }
  return { impresa, collegamenti: await leggiCollegamenti(db, impresaId) };
}
async function applicaMaster(db, master, impresaId, azione, fn, versione, noteMaster) {
  const versioneAttesa = leggiVersione(versione);
  const riga = await impresaAccessibile(db, master, impresaId);
  const impresa = parseImpresa(riga);
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA);
  const esito = fn(impresa);
  await salvaImpresa(db, impresaId, esito.impresa, versioneAttesa, noteMaster, riga.dati);
  await registraAzione(db, { impresaId, utente: master, mese: impresa.meseCorrente, azione, dettagli: { avvisi: esito.avvisi } });
  return { impresa: esito.impresa, avvisi: esito.avvisi };
}
async function masterSanzione(db, master, impresaId, corpo) {
  const gravita = corpo.gravita;
  if (gravita !== "lieve" && gravita !== "grave" && gravita !== "gravissima") throw new HttpErrore(400, "Gravit\xE0 non valida");
  const descrizione = typeof corpo.descrizione === "string" ? corpo.descrizione.slice(0, 500) : "";
  return applicaMaster(
    db,
    master,
    impresaId,
    "master:assegnaSanzione",
    (impresa) => assegnaSanzione(impresa, gravita, descrizione || descrizioneGravita(gravita)),
    corpo.versione
  );
}
async function masterRegolarizza(db, master, impresaId, sanzioneId, versione) {
  return applicaMaster(db, master, impresaId, "master:regolarizzaSanzione", (impresa) => regolarizzaSanzione(impresa, sanzioneId), versione);
}
async function masterSanzioneGrave(db, master, impresaId, sanzioneId, versione) {
  return applicaMaster(
    db,
    master,
    impresaId,
    "master:trasformaSanzioneGrave",
    (impresa) => trasformaSanzioneGrave(impresa, sanzioneId),
    versione
  );
}
async function masterMulta(db, master, impresaId, sanzioneId, versione) {
  return applicaMaster(
    db,
    master,
    impresaId,
    "master:segnaMultaPagata",
    (impresa) => {
      if (!impresa.sanzioni.some((s) => s.id === sanzioneId)) throw new Error("Sanzione non trovata");
      return { impresa: segnaMultaPagata(impresa, sanzioneId), avvisi: ["Multa segnata come pagata"] };
    },
    versione
  );
}
async function masterImpostazioni(db, master, impresaId, corpo) {
  let noteMaster;
  if (corpo.noteMaster !== void 0) {
    if (typeof corpo.noteMaster !== "string") throw new HttpErrore(400, "Le note del master devono essere un testo");
    noteMaster = corpo.noteMaster.slice(0, 5e3);
  }
  const azioni = [
    { chiave: "approvazioneCamera", valore: corpo.approvazioneCamera, fn: (i, v) => impostaApprovazioneCamera(i, v) },
    { chiave: "produzioneFerma", valore: corpo.produzioneFerma, fn: (i, v) => impostaProduzioneFerma(i, v) }
  ];
  const daApplicare = azioni.filter((a) => a.valore !== void 0);
  for (const a of daApplicare) {
    if (typeof a.valore !== "boolean") throw new HttpErrore(400, `Il campo ${a.chiave} deve essere s\xEC o no`);
  }
  const versioneAttesa = leggiVersione(corpo.versione);
  const riga = await impresaAccessibile(db, master, impresaId);
  let impresa = parseImpresa(riga);
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA);
  const avvisi = [];
  for (const a of daApplicare) {
    const esito = a.fn(impresa, a.valore);
    impresa = esito.impresa;
    avvisi.push(...esito.avvisi);
  }
  await salvaImpresa(db, impresaId, impresa, versioneAttesa, noteMaster, riga.dati);
  for (const a of daApplicare) {
    await registraAzione(db, { impresaId, utente: master, mese: impresa.meseCorrente, azione: `master:${a.chiave}`, dettagli: { valore: a.valore } });
  }
  if (azioni.length && daApplicare.length === 0 && noteMaster !== void 0) {
    await registraAzione(db, { impresaId, utente: master, mese: impresa.meseCorrente, azione: "master:note", dettagli: {} });
  }
  return { impresa, avvisi };
}
async function masterPatenti(db, master, impresaId, corpo) {
  const socioId = typeof corpo.socioId === "string" ? corpo.socioId.trim() : "";
  if (!socioId) throw new HttpErrore(400, "Indica il socio da aggiornare");
  if (!Array.isArray(corpo.patenti) || corpo.patenti.some((p) => typeof p !== "string")) {
    throw new HttpErrore(400, "Le patenti devono essere un elenco di sigle");
  }
  return applicaMaster(
    db,
    master,
    impresaId,
    "master:impostaPatenti",
    (impresa) => impostaPatentiMaster(impresa, socioId, corpo.patenti),
    corpo.versione
  );
}
async function masterCorrezione(db, master, impresaId, corpo) {
  const campo = typeof corpo.campo === "string" ? corpo.campo : "";
  const delta = Number(corpo.delta);
  const motivo = typeof corpo.motivo === "string" ? corpo.motivo : "";
  return applicaMaster(
    db,
    master,
    impresaId,
    "master:correzione",
    (impresa) => correzioneMaster(impresa, campo, delta, motivo),
    corpo.versione
  );
}
async function masterAnnullaChiusura(db, master, impresaId, corpo) {
  const versioneAttesa = leggiVersione(corpo.versione);
  const riga = await impresaAccessibile(db, master, impresaId);
  const impresa = parseImpresa(riga);
  if (impresa.versione !== versioneAttesa) throw new HttpErrore(409, MESSAGGIO_CONFLITTO_IMPRESA);
  const ultima = await una(
    db,
    "SELECT mese, stato_prima FROM chiusure WHERE impresa_id = ? ORDER BY mese DESC LIMIT 1",
    impresaId
  );
  if (!ultima) throw new HttpErrore(400, "Nessuna chiusura da annullare");
  if (ultima.mese !== impresa.meseCorrente - 1) {
    throw new HttpErrore(409, `Si pu\xF2 annullare solo l'ultima chiusura (mese ${impresa.meseCorrente - 1}): l'Impresa \xE8 al mese ${impresa.meseCorrente}`);
  }
  let prima;
  try {
    prima = JSON.parse(ultima.stato_prima);
  } catch {
    throw new HttpErrore(500, "Stato precedente alla chiusura non leggibile");
  }
  const motivo = typeof corpo.motivo === "string" ? corpo.motivo.trim().slice(0, 500) : "";
  const ripristinata = eventoAnnullamento(prima, ultima.mese, motivo);
  ripristinata.versione = impresa.versione;
  await salvaImpresa(db, impresaId, ripristinata, versioneAttesa, void 0, riga.dati);
  await esegui(db, "DELETE FROM chiusure WHERE impresa_id = ? AND mese = ?", impresaId, ultima.mese);
  await registraAzione(db, {
    impresaId,
    utente: master,
    mese: ultima.mese,
    azione: "master:annullaChiusura",
    dettagli: { motivo }
  });
  return { impresa: ripristinata, avvisi: [`Chiusura del mese ${ultima.mese} annullata: si torna al mese ${ultima.mese}`] };
}
async function masterEliminaImpresa(db, master, impresaId) {
  const riga = await impresaAccessibile(db, master, impresaId);
  const impresa = parseImpresa(riga);
  await esegui(db, "DELETE FROM imprese WHERE id = ?", impresaId);
  await registraAzione(db, { impresaId: null, utente: master, mese: null, azione: "master:eliminaImpresa", dettagli: { id: impresaId, nome: impresa.nome } });
}
async function esportaBackup(db) {
  const righe = await tutte(db, "SELECT id, dati, note_master FROM imprese ORDER BY rowid");
  const imprese = [];
  for (const r of righe) {
    const links = await leggiCollegamenti(db, r.id);
    imprese.push({
      impresa: JSON.parse(r.dati),
      noteMaster: r.note_master,
      collegamenti: links.map((l) => ({ username: l.username, socioId: l.socioId }))
    });
  }
  const righeAlleanze = await tutte(db, "SELECT id, tipo, dati FROM alleanze ORDER BY rowid");
  const alleanze = [];
  const jointVenture = [];
  for (const r of righeAlleanze) {
    if (r.tipo === "commerciale") alleanze.push(JSON.parse(r.dati));
    else jointVenture.push(JSON.parse(r.dati));
  }
  return { versione: 1, esportatoIl: (/* @__PURE__ */ new Date()).toISOString(), imprese, alleanze, jointVenture };
}
async function importaBackup(db, master, grezzo) {
  if (!grezzo || typeof grezzo !== "object") throw new HttpErrore(400, "Backup non valido");
  const corpo = grezzo;
  const voci = Array.isArray(corpo.imprese) ? corpo.imprese : [];
  const imprese = [];
  const note = [];
  for (const v of voci) {
    const voce = v ?? {};
    imprese.push(normalizzaImpresa(voce.impresa ?? voce));
    note.push({
      noteMaster: typeof voce.noteMaster === "string" ? voce.noteMaster : "",
      collegamenti: Array.isArray(voce.collegamenti) ? voce.collegamenti : []
    });
  }
  const alleanze = Array.isArray(corpo.alleanze) ? corpo.alleanze : [];
  const jointVenture = Array.isArray(corpo.jointVenture) ? corpo.jointVenture : [];
  const ids = /* @__PURE__ */ new Set();
  for (const imp of imprese) {
    if (ids.has(imp.id)) throw new HttpErrore(400, "Backup non valido: due Imprese con lo stesso id");
    ids.add(imp.id);
  }
  for (const a of alleanze) {
    const voce = a ?? {};
    if (typeof voce.id !== "string" || typeof voce.nome !== "string") throw new HttpErrore(400, "Backup non valido: Alleanza non leggibile");
  }
  for (const j of jointVenture) {
    const voce = j ?? {};
    if (typeof voce.id !== "string" || typeof voce.nome !== "string") throw new HttpErrore(400, "Backup non valido: Joint Venture non leggibile");
  }
  const utenti = await tutte(db, "SELECT id, username, role, active FROM users");
  const perUsername = new Map(utenti.map((u) => [u.username.toLowerCase(), u]));
  const collegamentiDaInserire = [];
  for (let i = 0; i < imprese.length; i++) {
    const imp = imprese[i];
    const soci = new Set(imp.soci.map((s) => s.id));
    const vistiSoci = /* @__PURE__ */ new Set();
    for (const c of note[i].collegamenti) {
      const voce = c ?? {};
      const username = typeof voce.username === "string" ? voce.username.toLowerCase() : "";
      const socioId = typeof voce.socioId === "string" ? voce.socioId : "";
      const u = perUsername.get(username);
      if (!u || !u.active || !soci.has(socioId) || vistiSoci.has(socioId)) continue;
      vistiSoci.add(socioId);
      collegamentiDaInserire.push({ impresaId: imp.id, utenteId: u.id, socioId });
    }
  }
  await esegui(db, "DELETE FROM impresa_giocatori");
  await esegui(db, "DELETE FROM chiusure");
  await esegui(db, "DELETE FROM imprese");
  await esegui(db, "DELETE FROM alleanze");
  const ora = (/* @__PURE__ */ new Date()).toISOString();
  for (let i = 0; i < imprese.length; i++) {
    await esegui(db, "INSERT INTO imprese (id, dati, note_master, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)", imprese[i].id, JSON.stringify(imprese[i]), note[i].noteMaster, master.id, ora);
  }
  for (const c of collegamentiDaInserire) {
    await esegui(db, "INSERT INTO impresa_giocatori (impresa_id, utente_id, socio_id) VALUES (?, ?, ?)", c.impresaId, c.utenteId, c.socioId);
  }
  for (const a of alleanze) {
    await esegui(db, "INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)", a.id, "commerciale", JSON.stringify(a), master.id, ora);
  }
  for (const j of jointVenture) {
    await esegui(db, "INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)", j.id, "joint-venture", JSON.stringify(j), master.id, ora);
  }
  await registraAzione(db, {
    impresaId: null,
    utente: master,
    mese: null,
    azione: "master:importaBackup",
    dettagli: { imprese: imprese.length, alleanze: alleanze.length, jointVenture: jointVenture.length }
  });
  return { imprese: imprese.length, alleanze: alleanze.length, jointVenture: jointVenture.length };
}

// src/lib/alleanze.ts
function erroriAlleanza(numeroPartecipanti, durataMesi) {
  const cfg = regolamento_default.alleanze.commerciale;
  const errori = [];
  if (numeroPartecipanti < 2) errori.push("Serve almeno 2 Imprese");
  if (numeroPartecipanti > cfg.maxImprese) errori.push(`Al massimo ${cfg.maxImprese} Imprese`);
  if (!Number.isFinite(durataMesi) || durataMesi < cfg.durataMinMesi || durataMesi > cfg.durataMaxMesi) {
    errori.push(`La durata va da ${cfg.durataMinMesi} a ${cfg.durataMaxMesi} mesi`);
  }
  return errori;
}
function creaAlleanza(nome, partecipanti, meseInizio, durataMesi) {
  if (nome.trim().length === 0) throw new Error("Manca il nome dell'Alleanza");
  const puliti = partecipanti.filter((p) => p.nome.trim().length > 0);
  const errori = erroriAlleanza(puliti.length, durataMesi);
  if (errori.length) throw new Error(errori.join("; "));
  return {
    id: nuovoId("al"),
    nome: nome.trim(),
    partecipanti: puliti.map((p) => ({ impresaId: p.impresaId, nome: p.nome.trim() })),
    meseInizio: Math.max(1, Math.trunc(meseInizio) || 1),
    durataMesi: Math.trunc(durataMesi),
    costoPerImpresa: regolamento_default.alleanze.commerciale.costoPerImpresa,
    attiva: true
  };
}
function erroriJointVenture(partecipanti, amministratore) {
  const errori = [];
  const validi = partecipanti.filter((p) => p.nome.trim().length > 0);
  if (validi.length < 2) errori.push("Serve almeno 2 Imprese partecipanti");
  if (validi.some((p) => !Number.isFinite(p.versamento) || p.versamento <= 0)) errori.push("Ogni versamento deve essere maggiore di zero");
  if (amministratore.trim().length === 0) errori.push("Manca l'amministratore eletto");
  return errori;
}
function budgetJointVenture(partecipanti) {
  return arrotonda(partecipanti.reduce((s, p) => s + (Number(p.versamento) || 0), 0));
}
function creaJointVenture(nome, partecipanti, amministratore, meseInizio) {
  if (nome.trim().length === 0) throw new Error("Manca il nome della Joint Venture");
  const pulite = partecipanti.filter((p) => p.nome.trim().length > 0);
  const errori = erroriJointVenture(pulite, amministratore);
  if (errori.length) throw new Error(errori.join("; "));
  return {
    id: nuovoId("jv"),
    nome: nome.trim(),
    partecipanti: pulite.map((p) => ({ impresaId: p.impresaId, nome: p.nome.trim(), versamento: arrotonda(p.versamento) })),
    amministratore: amministratore.trim(),
    meseInizio: Math.max(1, Math.trunc(meseInizio) || 1),
    costoRegistrazione: regolamento_default.alleanze.jointVenture.costo,
    budget: budgetJointVenture(pulite)
  };
}

// src/lib/fondazione.ts
function verificaFondazione(soci) {
  const cfg = regolamento_default.fondazione;
  const requisiti = [];
  const completi = soci.filter((s) => s.nome.trim().length > 0);
  requisiti.push({
    chiave: "minSoci",
    etichetta: `Almeno ${cfg.minSoci} soci PG`,
    soddisfatto: completi.length >= cfg.minSoci,
    dettaglio: `${completi.length} soci inseriti`
  });
  const responsabili = soci.filter((s) => s.ruolo === cfg.responsabile.ruolo);
  const patentiAmmesse = cfg.responsabile.patenti;
  const conPatente = responsabili.filter((s) => s.patenti.some((p) => patentiAmmesse.includes(p)));
  requisiti.push({
    chiave: "responsabile",
    etichetta: `Un solo Responsabile con patente valida (${patentiAmmesse.join(", ")})`,
    soddisfatto: responsabili.length === 1 && conPatente.length === 1,
    dettaglio: responsabili.length === 0 ? "Nessun Responsabile indicato" : responsabili.length > 1 ? `${responsabili.length} Responsabili: deve essere uno solo` : conPatente.length === 1 ? `Responsabile con patente ${responsabili[0].patenti.filter((p) => patentiAmmesse.includes(p)).join(", ")}` : `Il Responsabile ${responsabili[0].nome} non ha una patente valida (${patentiAmmesse.join(", ")})`
  });
  const contabili = soci.filter((s) => s.ruolo === cfg.contabile.ruolo);
  requisiti.push({
    chiave: "contabile",
    etichetta: "Un socio addetto alla contabilit\xE0",
    soddisfatto: contabili.length >= 1,
    dettaglio: contabili.length === 0 ? "Nessun socio con ruolo Contabile" : contabili.map((c) => c.nome || "(senza nome)").join(", ")
  });
  const patentiNonCoerenti = soci.filter(
    (s) => s.patenti.some((sigla) => datiPatente(sigla).mestiereMinimo > 0 && s.livelloMestiere < datiPatente(sigla).mestiereMinimo)
  );
  requisiti.push({
    chiave: "coerenzaPatenti",
    etichetta: "Patenti coerenti con il livello di mestiere",
    soddisfatto: patentiNonCoerenti.length === 0,
    dettaglio: patentiNonCoerenti.length === 0 ? "Tutte coerenti" : patentiNonCoerenti.map((s) => `${s.nome || "socio"}: la P.O.E. richiede mestiere ${datiPatente("P.O.E.").mestiereMinimo}+`).join(" \xB7 ")
  });
  const nomiMancanti = soci.filter((s) => s.nome.trim().length === 0).length;
  requisiti.push({
    chiave: "nomi",
    etichetta: "Ogni socio ha un nome",
    soddisfatto: nomiMancanti === 0,
    dettaglio: nomiMancanti === 0 ? "Tutti compilati" : `${nomiMancanti} soci senza nome`
  });
  const mancanti = requisiti.filter((r) => !r.soddisfatto);
  return { requisiti, mancanti, puoFondare: mancanti.length === 0 };
}
function creaImpresa(input) {
  if (input.nome.trim().length === 0) throw new Error("Manca il nome dell'Impresa");
  if (input.settore.trim().length === 0) throw new Error("Manca il settore dell'Impresa");
  const verifica = verificaFondazione(input.soci);
  if (!verifica.puoFondare) {
    throw new Error(`Requisiti di fondazione non soddisfatti: ${verifica.mancanti.map((m) => m.etichetta).join("; ")}`);
  }
  const cfg = regolamento_default.fondazione;
  const livello1 = datiLivello(1);
  const soci = input.soci.map((s) => {
    const patenti = siglePatenti().filter((sigla) => s.patenti.includes(sigla)).map((sigla) => creaPatente(sigla, 1));
    return {
      id: nuovoId("so"),
      nome: s.nome.trim(),
      mestiere: s.mestiere.trim(),
      livelloMestiere: Math.min(regolamento_default.mestieri.livelloMassimo, Math.max(1, Math.trunc(s.livelloMestiere) || 1)),
      ruolo: s.ruolo,
      patenti
    };
  });
  const bonus = Number.isFinite(input.bonusCompetenza) ? Math.max(0, Math.trunc(input.bonusCompetenza)) : 0;
  const impresa = {
    id: nuovoId("im"),
    versione: 1,
    nome: input.nome.trim(),
    settore: input.settore.trim(),
    livello: 1,
    meseFondazione: 1,
    meseCorrente: 1,
    cassa: cfg.cassaIniziale,
    riserva: 0,
    tassaAccantonata: 0,
    bonusCompetenza: bonus,
    soci,
    contratti: [],
    orto: 0,
    affitti: [],
    dipendenti: [],
    apprendisti: [],
    sceltaBeneficioL2: null,
    approvazioneCamera: false,
    produzioneFerma: false,
    sanzioni: [],
    scadenze: [nuovaScadenzaManutenzione(1 + regolamento_default.tempo.manutenzioneMesi)],
    chiusure: [],
    storico: [
      {
        id: nuovoId("ev"),
        mese: 1,
        tipo: "fondazione",
        testo: `Fondazione ${input.nome.trim()} \u2014 Livello 1 (${livello1.nome}). Pacchetto ${regolamento_default.fondazione.costoTotale} ${regolamento_default.valuta}: costituzione, sede e cassa iniziale ${cfg.cassaIniziale} ${regolamento_default.valuta}`
      }
    ],
    stato: "attiva",
    meseRimedio: null
  };
  return impresa;
}

// src/server/router.ts
async function leggiCorpo(request) {
  let dati;
  try {
    dati = await request.json();
  } catch {
    throw new HttpErrore(400, "Corpo della richiesta non valido");
  }
  if (!dati || typeof dati !== "object" || Array.isArray(dati)) throw new HttpErrore(400, "Corpo della richiesta non valido");
  return dati;
}
async function gestisci(request, env) {
  const db = env.DB;
  const url = new URL(request.url);
  const parti = url.pathname.split("/").filter(Boolean);
  if (parti[0] !== "api" || parti[1] !== "licenze") return rispostaJson({ errore: "Indirizzo non trovato" }, 404);
  const p = parti.slice(2).map((x) => {
    try {
      return decodeURIComponent(x);
    } catch {
      return x;
    }
  });
  const metodo = request.method.toUpperCase();
  try {
    if (p[0] === "sessione" && p.length === 1 && metodo === "GET") return await sessioneCorrente(request, db);
    const sessione = await leggiSessione(db, request);
    if (!sessione) return rispostaJson({ errore: "Sessione mancante o scaduta: accedi dal Registro" }, 401);
    return await instrada(request, db, sessione.utente, p, metodo);
  } catch (e) {
    if (e instanceof HttpErrore) return rispostaJson({ errore: e.message }, e.stato);
    return rispostaJson({ errore: messaggioErrore(e) }, 400);
  }
}
async function instrada(request, db, utente, p, metodo) {
  if (p[0] === "master") {
    if (utente.ruolo !== "master") throw new HttpErrore(403, "Solo il master pu\xF2 usare questa funzione");
    return await instradaMaster(request, db, utente, p.slice(1), metodo);
  }
  if (p[0] === "imprese") return await instradaImprese(request, db, utente, p, metodo);
  if (p[0] === "alleanze") return await instradaAlleanze(request, db, utente, p, metodo);
  throw new HttpErrore(404, "Indirizzo non trovato");
}
async function instradaMaster(request, db, utente, p, metodo) {
  if (p[0] === "giocatori" && p.length === 1 && metodo === "GET") {
    return rispostaJson({ giocatori: await elencoGiocatori(db) });
  }
  if (p[0] === "backup") {
    if (p.length === 1 && metodo === "GET") return rispostaJson(await esportaBackup(db));
    if (p.length === 1 && metodo === "POST") return rispostaJson(await importaBackup(db, utente, await leggiCorpo(request)));
  }
  if (p[0] === "imprese" && p.length >= 2) {
    const id = p[1];
    if (p.length === 2 && metodo === "DELETE") {
      await masterEliminaImpresa(db, utente, id);
      return rispostaJson({ ok: true });
    }
    if (p.length === 3 && p[2] === "giocatori" && metodo === "PUT") {
      const corpo = await leggiCorpo(request);
      return rispostaJson(await impostaCollegamenti(db, id, corpo));
    }
    if (p.length === 3 && p[2] === "sanzioni" && metodo === "POST") {
      return rispostaJson(await masterSanzione(db, utente, id, await leggiCorpo(request)));
    }
    if (p.length === 5 && p[2] === "sanzioni" && p[4] === "regolarizza" && metodo === "POST") {
      const corpo = await leggiCorpo(request);
      return rispostaJson(await masterRegolarizza(db, utente, id, p[3], corpo.versione));
    }
    if (p.length === 5 && p[2] === "sanzioni" && p[4] === "grave" && metodo === "POST") {
      const corpo = await leggiCorpo(request);
      return rispostaJson(await masterSanzioneGrave(db, utente, id, p[3], corpo.versione));
    }
    if (p.length === 5 && p[2] === "sanzioni" && p[4] === "multa" && metodo === "POST") {
      const corpo = await leggiCorpo(request);
      return rispostaJson(await masterMulta(db, utente, id, p[3], corpo.versione));
    }
    if (p.length === 3 && p[2] === "impostazioni" && metodo === "PATCH") {
      return rispostaJson(await masterImpostazioni(db, utente, id, await leggiCorpo(request)));
    }
    if (p.length === 3 && p[2] === "patenti" && metodo === "PUT") {
      return rispostaJson(await masterPatenti(db, utente, id, await leggiCorpo(request)));
    }
    if (p.length === 3 && p[2] === "correzioni" && metodo === "POST") {
      return rispostaJson(await masterCorrezione(db, utente, id, await leggiCorpo(request)));
    }
    if (p.length === 4 && p[2] === "chiusure" && p[3] === "annulla" && metodo === "POST") {
      return rispostaJson(await masterAnnullaChiusura(db, utente, id, await leggiCorpo(request)));
    }
  }
  throw new HttpErrore(404, "Indirizzo non trovato");
}
async function instradaImprese(request, db, utente, p, metodo) {
  if (p.length === 1 && metodo === "GET") return rispostaJson({ imprese: await impreseVisibili(db, utente) });
  if (p.length === 1 && metodo === "POST") return await creaImpresaApi(request, db, utente);
  const id = p[1];
  if (p.length === 2 && metodo === "GET") {
    const riga = await impresaAccessibile(db, utente, id);
    if (utente.ruolo === "master") {
      return rispostaJson({ impresa: parseImpresa(riga), noteMaster: riga.note_master, collegamenti: await leggiCollegamenti(db, id) });
    }
    return rispostaJson({ impresa: parseImpresa(riga), noteMaster: null });
  }
  if (p.length === 3 && p[2] === "azioni" && metodo === "POST") {
    const corpo = await leggiCorpo(request);
    return rispostaJson(await eseguiAzioneImpresa(db, utente, id, corpo.tipo, corpo.dati, corpo.versione));
  }
  throw new HttpErrore(404, "Indirizzo non trovato");
}
function leggiRuolo(valore) {
  return valore === "responsabile" || valore === "contabile" ? valore : "socio";
}
async function creaImpresaApi(request, db, utente) {
  const c = await leggiCorpo(request);
  const grezzi = Array.isArray(c.soci) ? c.soci : [];
  const soci = grezzi.map((g) => {
    const v = g ?? {};
    return {
      nome: typeof v.nome === "string" ? v.nome : "",
      mestiere: typeof v.mestiere === "string" ? v.mestiere : "",
      livelloMestiere: Number(v.livelloMestiere) || 1,
      ruolo: leggiRuolo(v.ruolo),
      patenti: Array.isArray(v.patenti) ? v.patenti.filter((x) => typeof x === "string") : []
    };
  });
  const impresa = creaImpresa({
    nome: typeof c.nome === "string" ? c.nome : "",
    settore: typeof c.settore === "string" ? c.settore : "",
    bonusCompetenza: Number(c.bonusCompetenza) || 0,
    soci
  });
  const avvisi = [];
  let socioCreatore = null;
  if (utente.ruolo === "giocatore") {
    const indice = Math.trunc(Number(c.indiceSocioCreatore ?? 0)) || 0;
    socioCreatore = impresa.soci[indice] ?? null;
    if (!socioCreatore) throw new HttpErrore(400, "Socio del fondatore non valido");
  }
  await esegui(
    db,
    "INSERT INTO imprese (id, dati, note_master, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)",
    impresa.id,
    JSON.stringify(impresa),
    "",
    utente.id,
    (/* @__PURE__ */ new Date()).toISOString()
  );
  if (socioCreatore) {
    await esegui(db, "INSERT INTO impresa_giocatori (impresa_id, utente_id, socio_id) VALUES (?, ?, ?)", impresa.id, utente.id, socioCreatore.id);
    avvisi.push(`Sei collegato al socio ${socioCreatore.nome}: d'ora in poi vedi questa Impresa. Il master collega gli altri giocatori ai loro soci`);
  }
  await registraAzione(db, { impresaId: impresa.id, utente, mese: 1, azione: "fondazione", dettagli: { nome: impresa.nome } });
  return rispostaJson({ impresa, avvisi }, 201);
}
function leggiPartecipanti(valore) {
  if (!Array.isArray(valore)) return [];
  return valore.map((x) => {
    const v = x ?? {};
    return { impresaId: typeof v.impresaId === "string" && v.impresaId ? v.impresaId : null, nome: typeof v.nome === "string" ? v.nome : "" };
  });
}
function leggiPartecipantiJv(valore) {
  if (!Array.isArray(valore)) return [];
  return valore.map((x) => {
    const v = x ?? {};
    return {
      impresaId: typeof v.impresaId === "string" && v.impresaId ? v.impresaId : null,
      nome: typeof v.nome === "string" ? v.nome : "",
      versamento: Number(v.versamento) || 0
    };
  });
}
async function instradaAlleanze(request, db, utente, p, metodo) {
  if (p.length === 1 && metodo === "GET") {
    const tutteLeAlleanze = await db.prepare("SELECT id, tipo, dati, creato_da FROM alleanze ORDER BY rowid").all();
    const alleanze = [];
    const jointVenture = [];
    for (const r of tutteLeAlleanze.results) {
      if (r.tipo === "commerciale") alleanze.push(JSON.parse(r.dati));
      else jointVenture.push(JSON.parse(r.dati));
    }
    return rispostaJson({ alleanze, jointVenture });
  }
  if (p.length === 1 && metodo === "POST") {
    const c = await leggiCorpo(request);
    const ora = (/* @__PURE__ */ new Date()).toISOString();
    if (c.tipo === "commerciale") {
      const a = creaAlleanza(typeof c.nome === "string" ? c.nome : "", leggiPartecipanti(c.partecipanti), Number(c.meseInizio) || 1, Number(c.durataMesi) || 0);
      await esegui(db, "INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)", a.id, "commerciale", JSON.stringify(a), utente.id, ora);
      await registraAzione(db, { impresaId: null, utente, mese: null, azione: "alleanza:crea", dettagli: { id: a.id, nome: a.nome } });
      return rispostaJson({ alleanza: a }, 201);
    }
    if (c.tipo === "joint-venture") {
      const jv = creaJointVenture(
        typeof c.nome === "string" ? c.nome : "",
        leggiPartecipantiJv(c.partecipanti),
        typeof c.amministratore === "string" ? c.amministratore : "",
        Number(c.meseInizio) || 1
      );
      await esegui(db, "INSERT INTO alleanze (id, tipo, dati, creato_da, aggiornata_il) VALUES (?, ?, ?, ?, ?)", jv.id, "joint-venture", JSON.stringify(jv), utente.id, ora);
      await registraAzione(db, { impresaId: null, utente, mese: null, azione: "jointVenture:crea", dettagli: { id: jv.id, nome: jv.nome } });
      return rispostaJson({ jointVenture: jv }, 201);
    }
    throw new HttpErrore(400, "Tipo di alleanza non valido: commerciale o joint-venture");
  }
  if (p.length === 2 && (metodo === "PATCH" || metodo === "DELETE")) {
    const riga = await una(
      db,
      "SELECT id, tipo, dati, creato_da FROM alleanze WHERE id = ?",
      p[1]
    );
    if (!riga) throw new HttpErrore(404, "Alleanza non trovata");
    if (utente.ruolo !== "master" && riga.creato_da !== utente.id) {
      throw new HttpErrore(403, "Puoi modificare o eliminare solo le alleanze che hai creato");
    }
    if (metodo === "DELETE") {
      await esegui(db, "DELETE FROM alleanze WHERE id = ?", riga.id);
      await registraAzione(db, { impresaId: null, utente, mese: null, azione: "alleanza:elimina", dettagli: { id: riga.id, tipo: riga.tipo } });
      return rispostaJson({ ok: true });
    }
    const c = await leggiCorpo(request);
    if (riga.tipo === "commerciale") {
      const dati2 = JSON.parse(riga.dati);
      if (typeof c.nome === "string" && c.nome.trim()) dati2.nome = c.nome.trim();
      if (typeof c.attiva === "boolean") dati2.attiva = c.attiva;
      if (c.durataMesi !== void 0) {
        const durata = Number(c.durataMesi);
        const errori = erroriAlleanza(dati2.partecipanti.length, durata);
        if (errori.length) throw new Error(errori.join("; "));
        dati2.durataMesi = Math.trunc(durata);
      }
      await esegui(db, "UPDATE alleanze SET dati = ?, aggiornata_il = ? WHERE id = ?", JSON.stringify(dati2), (/* @__PURE__ */ new Date()).toISOString(), riga.id);
      return rispostaJson({ alleanza: dati2 });
    }
    const dati = JSON.parse(riga.dati);
    if (typeof c.nome === "string" && c.nome.trim()) dati.nome = c.nome.trim();
    if (typeof c.amministratore === "string" && c.amministratore.trim()) dati.amministratore = c.amministratore.trim();
    await esegui(db, "UPDATE alleanze SET dati = ?, aggiornata_il = ? WHERE id = ?", JSON.stringify(dati), (/* @__PURE__ */ new Date()).toISOString(), riga.id);
    return rispostaJson({ jointVenture: dati });
  }
  throw new HttpErrore(404, "Indirizzo non trovato");
}
async function sessioneCorrente(request, db) {
  const sessione = await leggiSessione(db, request);
  return rispostaJson({ utente: sessione?.utente ?? null });
}

// src/server/entry.ts
var onRequest = (contesto) => gestisci(contesto.request, contesto.env);
export {
  onRequest
};

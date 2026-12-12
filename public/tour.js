/* Tutorial guidato per ruolo: evidenzia gli elementi reali dell'interfaccia. */
(function(){
  const KEY='arcamis-tour-v1-';
  let steps=[],idx=0,layer,ring,card,started=false,token=0;
  const MAX_FRAMES=20;

  const S={
    welcome:{title:'Tutorial guidato',text:'Ti mostro in pochi passi come si usa il registro. Segui le caselle illuminate e premi «Avanti».',page:'home'},
    nav:{title:'Il menu',text:'Qui scegli la sezione: Home, PG, Registro, Calendario, Note, Documentazione.',page:'home',sel:'.nav'},
    home:{title:'La panoramica',text:'La Home riassume la compagnia: PG attivi, sessioni, XP assegnati e classifica.',page:'home',sel:'.cards'},
    newSession:{title:'Nuova sessione',text:'Qui registri una sessione completa: data, avventura, diario e XP di ogni partecipante.',page:'home',sel:'#newSession'},
    addEntry:{title:'Singolo XP',text:'Qui aggiungi o togli XP a un solo PG. Utile per una correzione veloce.',page:'home',sel:'#addEntry'},
    players:{title:'Le schede PG',text:'Qui cerchi, filtri e ordini i personaggi. Premi una scheda per aprire la sua storia.',page:'players',sel:'.player-toolbar'},
    newPlayer:{title:'Nuovo avventuriero',text:'Qui aggiungi un PG. Il collegamento a Google Fogli lo imposta solo l’amministratore.',page:'players',sel:'#newPlayer'},
    sheetSync:{title:'Aggiorna tutte le schede',text:'Questo pulsante legge i fogli Google di tutti i PG, a blocchi. Se una scheda non si legge, qui sotto compare l’elenco con il motivo e il pulsante per riprovare solo quelle.',page:'players',sel:'#syncSheets'},
    sheetState:{title:'Stato della scheda',text:'Su ogni PG la riga in basso dice se il foglio Google è stato letto e quando. Se la lettura non riesce, la riga lo segnala.',page:'players',sel:'#pcards'},
    sessions:{title:'Il Registro',text:'Qui trovi tutte le sessioni. Apri una riga per leggere partecipanti, XP e diario.',page:'sessions',sel:'#sessionRows'},
    trash:{title:'Il Cestino',text:'Qui recuperi le voci XP e i diari eliminati.',page:'sessions',sel:'#openTrash'},
    calendar:{title:'Il Calendario',text:'Qui vedi le sessioni programmate, mese per mese.',page:'calendar',sel:'.calendar-grid'},
    newplan:{title:'Programma una sessione',text:'Qui scegli data e ora e raccogli la disponibilità dei PG.',page:'calendar',sel:'#newplan'},
    notes:{title:'Note sui PG',text:'Qui i master annotano azioni compiute e conseguenze future.',page:'notes',sel:'.main'},
    newNote:{title:'Nuova nota',text:'Qui scrivi una nota su un personaggio.',page:'notes',sel:'#newNote'},
    docs:{title:'Documentazione',text:'Qui trovi lore, cronache, libri, regole XP e quota di gilda.',page:'docs',sel:'.docs-toc'},
    account:{title:'Il tuo account',text:'«Cambia password» aggiorna la password, «Sicurezza» attiva un secondo codice al login. «Esci» chiude la sessione.',page:'home',sel:'#changePassword'},
    adminNav:{title:'La sezione Admin',text:'Questa voce è solo per l’amministratore. Contiene account, dati e backup.',page:'admin',sel:'[data-page="admin"]'},
    newUser:{title:'Gli account',text:'Qui crei un account, scegli il ruolo e reimposti una password.',page:'admin',sel:'#newUser'},
    backup:{title:'Il backup',text:'Qui scarichi il backup completo del registro. Fallo con regolarità.',page:'admin',sel:'#backup'},
    restore:{title:'Il ripristino',text:'Qui scegli un file di backup. Il contenuto si unisce ai dati già presenti.',page:'admin',sel:'#restoreBackupFile'},
    settings:{title:'I promemoria',text:'Qui imposti la soglia di XP per l’avviso di livello e i compleanni.',page:'admin',sel:'#settingsForm'},
    end:{title:'Fine del tutorial',text:'Hai finito. Puoi riaprire la guida con «✦ Guida» in alto a destra.'}
  };

  function build(role){
    const base=[S.welcome,S.nav,S.home];
    const viewer=[S.players,S.sheetState,S.sessions,S.calendar,S.notes,S.docs,S.account,S.end];
    const editor=[S.newSession,S.addEntry,S.players,S.newPlayer,S.sheetSync,S.sheetState,S.sessions,S.trash,S.calendar,S.newplan,S.notes,S.newNote,S.docs,S.account,S.end];
    const admin=[S.adminNav,S.newUser,S.backup,S.restore,S.settings,S.end];
    if(role==='admin')return base.concat(editor.slice(0,-1),admin);
    if(role==='editor')return base.concat(editor);
    return base.concat(viewer);
  }

  function target(){return steps[idx]&&steps[idx].sel?document.querySelector(steps[idx].sel):null}

  function place(){
    if(!layer||!card)return;
    const t=target(),vw=innerWidth,vh=innerHeight,cw=Math.min(360,vw-20);
    card.style.width=cw+'px';
    if(!t){
      ring.style.display='none';
      if(layer)layer.classList.add('tour-dim');
      card.style.left=((vw-cw)/2)+'px';
      card.style.top=Math.max(16,(vh-(card.offsetHeight||200))/2)+'px';
      return;
    }
    const r=t.getBoundingClientRect();
    layer.classList.remove('tour-dim');
    ring.style.display='block';
    ring.style.left=(r.left-6)+'px';
    ring.style.top=(r.top-6)+'px';
    ring.style.width=(r.width+12)+'px';
    ring.style.height=(r.height+12)+'px';
    const h=card.offsetHeight||200;
    let top=r.bottom+14;
    if(top+h>vh-12)top=r.top-14-h;
    if(top<12)top=Math.max(12,vh-h-12);
    let left=r.left+r.width/2-cw/2;
    left=Math.max(10,Math.min(left,vw-cw-10));
    card.style.top=top+'px';
    card.style.left=left+'px';
  }

  function paint(){
    const s=steps[idx];
    card.innerHTML='<div class="tour-meta">Passo '+(idx+1)+' di '+steps.length+'</div>'
      +'<h3 id="tourTitle">'+s.title+'</h3>'
      +'<p>'+s.text+'</p>'
      +'<div class="tour-actions">'
      +'<button type="button" class="quiet" id="tourSkip">Salta</button>'
      +'<button type="button" class="quiet" id="tourBack"'+(idx===0?' disabled':'')+'>Indietro</button>'
      +'<button type="button" class="action" id="tourNext">'+(idx===steps.length-1?'Fine':'Avanti')+'</button>'
      +'</div>';
    card.querySelector('#tourSkip').onclick=()=>close(true);
    card.querySelector('#tourBack').onclick=()=>go(idx-1);
    card.querySelector('#tourNext').onclick=()=>{if(idx===steps.length-1)close(true);else go(idx+1)};
    card.querySelector('#tourNext').focus({preventScroll:true});
    const t=target();
    if(t)t.scrollIntoView({block:'center',behavior:'smooth'});
    settle(12);
  }

  // Tiene l'alone sul bersaglio per ~200ms: la pagina nuova entra con una
  // piccola animazione e lo scorrimento finisce dopo il primo frame.
  function settle(frames){
    if(!layer)return;
    place();
    if(frames>0)requestAnimationFrame(()=>settle(frames-1));
  }

  // Apre la pagina del passo e aspetta al massimo MAX_FRAMES frame
  // che l'elemento esista. Se non arriva, mostra la scheda senza alone.
  function step(i,frames,t){
    const s=steps[i];
    if((!s.page||page===s.page)&&(!s.sel||document.querySelector(s.sel))){idx=i;paint();return}
    if(!frames&&s.page&&page!==s.page)setPage(s.page);
    if(frames>=MAX_FRAMES){idx=i;paint();return}
    requestAnimationFrame(()=>{if(t===token)step(i,frames+1,t)});
  }

  function go(i){
    if(i<0)i=0;
    if(i>=steps.length){close(true);return}
    step(i,0,++token);
  }

  function close(seen){
    if(seen&&me){try{localStorage.setItem(KEY+me.role,'1')}catch{}}
    window.removeEventListener('scroll',onMove,true);
    window.removeEventListener('resize',onMove);
    document.removeEventListener('keydown',onKey);
    if(layer)layer.remove();
    layer=ring=card=null;
    steps=[];idx=0;
  }

  function onMove(){requestAnimationFrame(place)}
  function onKey(e){if(e.key==='Escape'&&!document.querySelector('#modal.open'))close(true)}

  function start(role){
    if(!me)return;
    if(layer)close(false);
    steps=build(role||me.role||'viewer');
    idx=0;
    layer=document.createElement('div');
    layer.id='tourLayer';
    ring=document.createElement('div');
    ring.id='tourRing';
    card=document.createElement('div');
    card.id='tourCard';
    card.setAttribute('role','dialog');
    card.setAttribute('aria-labelledby','tourTitle');
    layer.appendChild(ring);
    layer.appendChild(card);
    document.body.appendChild(layer);
    window.addEventListener('scroll',onMove,true);
    window.addEventListener('resize',onMove);
    document.addEventListener('keydown',onKey);
    go(0);
  }
  window.startTour=start;

  function addButton(){
    const bar=document.querySelector('#app .top-actions');
    if(!bar||bar.querySelector('#tourStart'))return;
    const b=document.createElement('button');
    b.type='button';
    b.id='tourStart';
    b.className='quiet';
    b.textContent='✦ Guida';
    b.title='Ripeti il tutorial guidato';
    b.onclick=()=>start(me.role);
    bar.insertBefore(b,bar.firstChild);
  }

  const app=document.getElementById('app');
  if(app)new MutationObserver(()=>{
    addButton();
    if(started||layer||!me||page!=='home'||!document.querySelector('#app .top-actions'))return;
    try{if(localStorage.getItem(KEY+me.role))return}catch{}
    started=true;
    start(me.role);
  }).observe(app,{childList:true,subtree:true});
})();

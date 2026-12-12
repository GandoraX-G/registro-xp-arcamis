(()=>{
const MOBILE=matchMedia('(max-width:760px)');
const PRIMARY=['home','players','sessions','calendar'];
const SUBS={home:'La campagna a colpo d’occhio.',players:'Schede, livelli e progressi dei personaggi.',sessions:'Tutte le sessioni giocate e gli XP assegnati.',calendar:'Le prossime sessioni in programma.',notes:'Appunti e annotazioni sui personaggi.',docs:'Documenti e materiale di riferimento della campagna.',pending:'Resoconti in attesa di registrazione.',admin:'Account, archivio e manutenzione.',adventure:'Partecipanti, XP e diario della sessione.'};
const svg=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
const I={more:svg('<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>'),filter:svg('<path d="M4 6h16M7 12h10M10 18h4"/>'),plus:svg('<path d="M12 5v14M5 12h14"/>'),close:svg('<path d="M6 6l12 12M18 6 6 18"/>'),chev:svg('<path d="m9 6 6 6-6 6"/>'),check:svg('<path d="m5 12.5 4.2 4.2L19 7"/>')};
const h=(tag,cls,html)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(html!=null)n.innerHTML=html;return n};

function openSheet(title,body,{onClose}={}){
  closeSheet();
  const back=h('div','ux-sheet-back');
  const sheet=h('div','ux-sheet');
  sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-label',title);
  const head=h('div','ux-sheet-head','<span class="ux-grip" aria-hidden="true"></span><h2>'+esc(title)+'</h2>');
  const x=h('button','ux-icon-btn',I.close);x.type='button';x.setAttribute('aria-label','Chiudi');
  head.append(x);sheet.append(head,body);back.append(sheet);document.body.append(back);
  const close=()=>{back.classList.remove('open');setTimeout(()=>back.remove(),180);document.removeEventListener('keydown',esc_);onClose?.()};
  const esc_=e=>{if(e.key==='Escape')close()};
  back.addEventListener('click',e=>{if(e.target===back)close()});x.onclick=close;document.addEventListener('keydown',esc_);
  requestAnimationFrame(()=>back.classList.add('open'));
  back._close=close;return close;
}
function closeSheet(){document.querySelectorAll('.ux-sheet-back').forEach(b=>b._close?b._close():b.remove())}

/* 1. Bottom navigation: 4 primary tabs + "Altro" */
function enhanceNav(){
  const nav=document.querySelector('.side .nav');if(!nav)return;
  const tabs=[...nav.querySelectorAll('.navtab[data-page]')];
  const extra=tabs.filter(t=>!PRIMARY.includes(t.dataset.page));
  tabs.forEach(t=>t.classList.toggle('ux-primary',PRIMARY.includes(t.dataset.page)));
  if(!extra.length)return;
  const inExtra=extra.some(t=>t.classList.contains('active'));
  const more=h('button','navtab ux-more'+(inExtra?' active':''),'<span class="navicon" aria-hidden="true">'+I.more+'</span><span class="navlabel">Altro</span><span class="navshort" aria-hidden="true">Altro</span>');
  more.type='button';more.setAttribute('aria-label','Altre sezioni');more.setAttribute('aria-haspopup','dialog');
  more.onclick=()=>{
    const list=h('div','ux-more-list');
    extra.forEach(t=>{const b=h('button','ux-more-item'+(t.classList.contains('active')?' active':''),t.querySelector('.navicon').outerHTML+'<span>'+esc(t.getAttribute('aria-label'))+'</span>'+I.chev);b.type='button';b.onclick=()=>{closeSheet();setPage(t.dataset.page)};list.append(b)});
    openSheet('Altre sezioni',list);
  };
  nav.append(more);
}

/* 2. Header: page-specific subtitle, FAB, Singolo XP in account menu */
function enhanceHeader(){
  const sub=document.querySelector('.top .sub');
  if(sub)sub.textContent=page.startsWith('detail-')?'Storia e progressi del personaggio.':(SUBS[page]||sub.textContent);
  if(!canEdit())return;
  const pop=document.querySelector('.account-pop');
  if(pop&&!pop.querySelector('.ux-menu-xp')){
    const b=h('button','quiet ux-menu-xp','Assegna singolo XP');b.type='button';
    b.onclick=()=>{document.querySelector('.account-menu')?.removeAttribute('open');entryForm()};
    pop.prepend(b);
  }
  if(page!=='admin'){
    const fab=h('button','ux-fab',I.plus+'<span>Sessione</span>');fab.type='button';fab.setAttribute('aria-label','Nuova sessione');
    fab.onclick=()=>sessionForm();document.querySelector('.layout')?.append(fab);
  }
}

/* 3. Registro: search + filters sheet + actions sheet + chips */
const FILTERS=[['sType','Tipo'],['sPlayer','PG'],['sAuthor','Autore'],['sFrom','Dal'],['sTo','Al']];
function enhanceSessions(){
  const bar=document.querySelector('.searchrow.filters');if(!bar||!MOBILE.matches)return;
  const search=bar.querySelector('#sSearch');
  const filterBody=h('div','ux-filter-body');
  const grid=h('div','ux-filter-grid');
  const field=(label,el)=>{const l=h('label','ux-field');l.append(document.createTextNode(label),el);return l};
  [['sType','Tipo'],['sPlayer','Personaggio'],['sAuthor','Autore']].forEach(([id,l])=>{const el=bar.querySelector('#'+id);if(el)grid.append(field(l,el))});
  const dates=h('div','ux-filter-dates');
  [['sFrom','Dal'],['sTo','Al']].forEach(([id,l])=>{const el=bar.querySelector('#'+id);if(el)dates.append(field(l,el))});
  grid.append(dates);
  const sort=bar.querySelector('#sSort');if(sort)grid.append(field('Ordina',sort));
  const foot=h('div','ux-sheet-foot');
  const reset=h('button','quiet','Azzera');reset.type='button';
  const apply=h('button','action','Mostra risultati');apply.type='button';
  foot.append(reset,apply);filterBody.append(grid,foot);
  const actions=h('div','ux-more-list');
  ['csvExport','sessionPresetSave','openTrash'].forEach(id=>{const el=bar.querySelector('#'+id);if(el){el.classList.add('ux-more-item');el.addEventListener('click',()=>closeSheet());actions.append(el)}});
  const preset=bar.querySelector('#sessionPreset');if(preset)actions.prepend(field('Filtri salvati',preset));
  const store=h('div','ux-hidden');store.hidden=true;store.append(filterBody,actions);
  const row=h('div','ux-search-row');
  const fBtn=h('button','quiet ux-filter-btn',I.filter+'<span>Filtri</span><b class="ux-count" hidden></b>');fBtn.type='button';fBtn.setAttribute('aria-haspopup','dialog');
  const mBtn=h('button','quiet ux-icon-btn',I.more);mBtn.type='button';mBtn.setAttribute('aria-label','Altre azioni del registro');mBtn.setAttribute('aria-haspopup','dialog');
  row.append(search,fBtn);if(actions.children.length)row.append(mBtn);
  const chips=h('div','ux-chips');chips.setAttribute('aria-label','Filtri attivi');
  bar.replaceChildren(row,chips,store);bar.classList.add('ux-filters');
  const back=()=>store.append(filterBody,actions);
  fBtn.onclick=()=>openSheet('Filtri',filterBody,{onClose:back});
  mBtn.onclick=()=>openSheet('Azioni del registro',actions,{onClose:back});
  apply.onclick=closeSheet;
  const fire=el=>el.dispatchEvent(new Event('input',{bubbles:true}));
  reset.onclick=()=>{FILTERS.forEach(([id])=>{const el=document.getElementById(id);if(el&&el.value){el.value='';fire(el)}});sync()};
  const sync=()=>{
    const active=FILTERS.map(([id,l])=>{const el=document.getElementById(id);if(!el||!el.value)return null;return {id,el,text:l+': '+(el.type==='date'?date(el.value):el.value)}}).filter(Boolean);
    const c=fBtn.querySelector('.ux-count');c.hidden=!active.length;c.textContent=active.length;
    fBtn.setAttribute('aria-label','Filtri'+(active.length?', '+active.length+' attivi':''));
    chips.replaceChildren(...active.map(a=>{const b=h('button','ux-chip','<span>'+esc(a.text)+'</span>'+I.close);b.type='button';b.setAttribute('aria-label','Rimuovi filtro '+a.text);b.onclick=()=>{a.el.value='';fire(a.el);sync()};return b}));
    chips.hidden=!active.length;
  };
  FILTERS.forEach(([id])=>document.getElementById(id)?.addEventListener('input',sync));
  sync();
}

/* 4. Empty states with a next step */
function enhanceEmpty(){
  const ctas=[
    [/Nessuna avventura ancora/i,'Registra una sessione',()=>sessionForm()],
    [/Aggiungi i PG/i,'Crea il primo PG',()=>playerForm()],
  ];
  document.querySelectorAll('.main .empty').forEach(e=>{
    if(e.querySelector('.ux-cta'))return;
    if(e.closest('.chart'))e.closest('.chart').classList.add('ux-chart-empty');
    if(!canEdit())return;
    const m=ctas.find(([re])=>re.test(e.textContent));if(!m)return;
    const b=h('button','quiet ux-cta',I.plus+'<span>'+m[1]+'</span>');b.type='button';b.onclick=m[2];
    e.classList.add('ux-empty');e.append(b);
  });
  document.querySelectorAll('.main td').forEach(td=>{if(/Nessuna avventura ancora/i.test(td.textContent))td.closest('table')?.classList.add('ux-table-empty')});
}

/* 5. Home onboarding when the archive is empty */
function enhanceHome(){
  if(page!=='home')return;
  const cards=document.querySelector('.main .cards');if(!cards)return;
  if(entries.length){cards.classList.add('ux-cards-compact');return}
  const hasPlayers=players.length>0;
  const steps=[
    {done:hasPlayers,title:'Crea i personaggi',text:'Aggiungi gli avventurieri della compagnia.',label:'Crea PG',run:()=>playerForm()},
    {done:false,title:'Registra una sessione',text:'Data, partecipanti e XP di ogni PG.',label:'Nuova sessione',run:()=>sessionForm(),locked:!hasPlayers},
    {done:false,title:'Assegna XP singoli',text:'Ricompense extra fuori dalle sessioni.',label:'Singolo XP',run:()=>entryForm(),locked:!hasPlayers},
  ];
  const box=h('section','panel ux-onboard');
  box.innerHTML='<div class="panelhead"><h2>Per iniziare</h2><span class="tag">'+steps.filter(s=>s.done).length+' di 3</span></div><p class="sub">Tre passi per aprire il registro della campagna.</p>';
  const ol=h('ol','ux-steps');
  steps.forEach((s,i)=>{
    const li=h('li','ux-step'+(s.done?' done':'')+(s.locked?' locked':''));
    li.innerHTML='<span class="ux-step-no" aria-hidden="true">'+(s.done?I.check:i+1)+'</span><div><b>'+s.title+'</b><small>'+s.text+'</small></div>';
    if(!s.done&&canEdit()){const b=h('button',(!s.locked&&!steps.slice(0,i).some(p=>!p.done)?'action':'quiet')+' ux-step-btn',s.label);b.type='button';b.disabled=!!s.locked;b.onclick=s.run;li.append(b)}
    else if(s.done)li.insertAdjacentHTML('beforeend','<span class="sr-only">completato</span>');
    ol.append(li);
  });
  box.append(ol);cards.replaceWith(box);
}

/* 6. Admin: compact schema line and account rows */
function enhanceAdmin(){
  if(page!=='admin')return;
  const schema=[...document.querySelectorAll('.main > .panel')].find(p=>p.querySelector('h2')?.textContent.trim()==='Stato del database');
  if(schema&&schemaStatus?.ok){
    const line=h('div','ux-status-line','<span class="ux-dot" aria-hidden="true"></span><span>Database allineato · '+esc(schemaStatus.tables)+' tabelle</span>');
    schema.replaceWith(line);
  }
  if(!MOBILE.matches)return;
  const panel=[...document.querySelectorAll('.main .panel')].find(p=>p.querySelector('h2')?.textContent.trim()==='Account della compagnia');
  const table=panel?.querySelector('table');if(!table)return;
  const list=h('ul','ux-users');
  table.querySelectorAll('tbody tr').forEach(tr=>{
    const td=[...tr.children];if(td.length<5)return;
    const tags=[...td[0].querySelectorAll('.tag')];
    const name=td[0].childNodes[0]?.textContent.trim()||'';
    const roleSel=td[1].querySelector('select');
    const roleTxt=roleSel?roleSel.options[roleSel.selectedIndex]?.text:'';
    const activeTxt=td[3].textContent.trim();
    const li=h('li');
    const d=h('details','ux-user');
    const s=h('summary');
    s.innerHTML='<span class="avatar" aria-hidden="true">'+esc(name.slice(0,1).toUpperCase())+'</span><span class="ux-user-main"><b>'+esc(name)+'</b><small>'+esc(roleTxt)+' · <span class="'+(activeTxt==='Attivo'?'ux-ok':'ux-off')+'">'+esc(activeTxt)+'</span></small></span>';
    const tagWrap=h('span','ux-user-tags');tags.forEach(t=>tagWrap.append(t));s.append(tagWrap);
    s.insertAdjacentHTML('beforeend','<span class="ux-chev" aria-hidden="true">'+I.chev+'</span>');
    const body=h('div','ux-user-body');
    if(roleSel){const l=h('label','ux-field');l.append(document.createTextNode('Ruolo'),roleSel);body.append(l)}
    body.append(h('p','sub','Creato il '+esc(td[2].textContent.trim())));
    const acts=h('div','ux-user-acts');[...td[4].querySelectorAll('button')].forEach(b=>{b.classList.remove('link');b.classList.add('quiet');if(b.classList.contains('danger'))b.classList.add('ux-danger');acts.append(b)});
    body.append(acts);d.append(s,body);li.append(d);list.append(li);
  });
  (table.closest('.scroll')||table).replaceWith(list);
}

function enhance(){
  if(!document.querySelector('.layout'))return;
  document.querySelectorAll('.ux-fab').forEach(f=>f.remove());
  enhanceNav();enhanceHeader();
  if(page==='sessions')enhanceSessions();
  enhanceHome();enhanceAdmin();enhanceEmpty();
}

const baseRender=window.render;
window.render=function(){closeSheet();const r=baseRender.apply(this,arguments);try{enhance()}catch(e){console.error('[ux]',e)}return r};
let wasMobile=MOBILE.matches;
MOBILE.addEventListener('change',e=>{if(e.matches!==wasMobile&&me&&document.querySelector('.layout')){wasMobile=e.matches;render()}});
new MutationObserver(()=>{if(page==='sessions'||page==='home')try{enhanceEmpty()}catch{}}).observe(document.getElementById('app'),{childList:true,subtree:true});
if(document.querySelector('.layout'))try{enhance()}catch(e){console.error('[ux]',e)}
})();

async function getTypeVolume(typeId){
  const key=`volume:${typeId}`;if(state.cache.has(key))return state.cache.get(key);
  const r=await api(`${ESI}/universe/types/${typeId}/?datasource=tranquility`);const d=await r.json();
  const volume=Number(d.volume);if(!(volume>0))throw Error(`Volume indisponible pour ${d.name||typeId}`);
  state.cache.set(key,volume);return volume;
}
function renderMining(){
  const hub=$('miningHub').value,filter=$('securityFilter').value||'all';let rawRows=[],compressedRows=[];
  const stationMap=new Map();
  for(const item of state.miningData)for(const market of item.markets)if(market.buy!=null&&market.buyVol>0)stationMap.set(market.id,market);
  const stations=[...stationMap.values()];
  const unknown=stations.filter(row=>securityKind(row.securityStatus)==='unknown').length;
  const allowed=stations.filter(row=>matchesSecurity(row,filter)).length;
  const status=$('miningSecurityStatus');
  status.hidden=false;
  status.textContent=`${securityLabels[filter]||securityLabels.all} · ${allowed} / ${stations.length} marchés avec ordres d’achat${unknown?' · '+unknown+' sécurité(s) inconnue(s)'+(filter==='all'?'':' exclue(s)'):''}.${$('miningScope').value==='main'&&(filter==='low'||filter==='null')?' Élargis la recherche à toutes les régions.':''}`;

  for(const item of state.miningData){
    const candidates=item.markets.filter(x=>x.buy!=null&&x.buyVol>0&&matchesSecurity(x,filter));
    let chosen;
    if(hub==='best')chosen=[...candidates].sort((a,b)=>b.buy-a.buy)[0];
    else chosen=candidates.find(x=>String(x.id)===hub);
    if(!chosen)continue;
    const row={...item,market:chosen,iskM3:chosen.buy/item.volume};
    (item.compressed?compressedRows:rawRows).push(row);
  }
  rawRows.sort((a,b)=>b.iskM3-a.iskM3);compressedRows.sort((a,b)=>b.iskM3-a.iskM3);
  $('miningResults').innerHTML='';
  if(!rawRows.length&&!compressedRows.length){$('miningResults').innerHTML='<div class="notice">Aucun ordre d’achat trouvé pour ce hub dans les zones sélectionnées. Change le hub, le filtre de sécurité ou le périmètre.</div>';return}
  const makeTable=(rows,title,description,unitLabel)=>{
    if(!rows.length)return '';
    return `<article class="item-result"><div class="item-title"><h3>${title}</h3><small>${description}</small></div><div class="table-scroll"><table><thead><tr><th>CLASSEMENT / MINERAI</th><th>HUB DE VENTE</th><th>SÉCURITÉ</th><th>MEILLEUR ORDRE D’ACHAT</th><th>${unitLabel}</th><th>VOLUME D’ACHAT</th></tr></thead><tbody>${rows.map((x,i)=>`<tr><td><b class="rank">#${i+1}</b> ${esc(x.name)}${/\b(?:0|I|II|III|IV)-Grade\b/i.test(x.name)?'<span class="hub-region">GRADE '+(x.name.match(/\b(0|I|II|III|IV)-Grade\b/i)||[])[1]+'</span>':''}</td><td>${esc(x.market.station)}<span class="hub-region">${esc(x.market.region||'')}</span></td><td class="security-cell">${securityBadge(x.market.securityStatus)}</td><td class="price">${fmt(x.market.buy)} ISK<span class="hub-region">${x.market.buyCount} ordres actifs</span></td><td class="price ${i===0?'best':''}">${fmt(x.iskM3)}</td><td class="volume">${compact(x.market.buyVol)} unités</td></tr>`).join('')}</tbody></table></div></article>`;
  };
  const bestRaw=rawRows[0]||compressedRows[0];
  if(bestRaw){const summary=document.createElement('article');summary.className='item-result';summary.innerHTML=`<div class="mining-summary"><div><strong>${esc(bestRaw.name)}</strong><span>MEILLEURE VALEUR · ${esc(bestRaw.market.station)}</span></div><div><strong>${fmt(bestRaw.iskM3)} ISK/m³</strong><span>VALEUR PAR m³</span></div></div>`;$('miningResults').appendChild(summary)}
  $('miningResults').insertAdjacentHTML('beforeend',makeTable(rawRows,'Minerais bruts et grades','RENDEMENT PAR VOLUME MINÉ','ISK / m³ BRUT'));
  $('miningResults').insertAdjacentHTML('beforeend',makeTable(compressedRows,'Minerais compressés','DENSITÉ DE VALEUR POUR LE TRANSPORT','ISK / m³ COMPRESSÉ'));
}

// The selection is a set of exact catalogue candidate names. Family and
// individual checkboxes manipulate the same set, including when filtered.
const orePicker=$('orePicker');
const oreStorageKey='nem-mining-selection-v1';
const miningGroups=new Map();
const rawCatalogue=getMiningCatalog().filter(name=>!isCompressed(name));
for(const family of oreFamilies()){
  const names=rawCatalogue.filter(name=>matchesFamily(name,family));
  if(names.length)miningGroups.set(family,names);
}
const selectableOres=new Set([...miningGroups.values()].flat());
let oreSelection=new Set();
if(orePicker){
  try{
    const previous=JSON.parse(localStorage.getItem(oreStorageKey)||'[]');
    if(Array.isArray(previous))oreSelection=new Set(previous.filter(name=>selectableOres.has(name)));
  }catch{}
}
function selectedMiningNames(){
  if(orePicker)return rawCatalogue.filter(name=>oreSelection.has(name));
  const family=$('miningFamily').value;
  return getMiningCatalog().filter(name=>isCompressed(name)&&matchesFamily(name,family));
}
function syncOrePicker(){
  if(!orePicker)return;
  const list=$('oreGroups');
  for(const checkbox of list.querySelectorAll('[data-ore-family]')){
    const variants=miningGroups.get(checkbox.dataset.oreFamily)||[];
    const n=variants.filter(name=>oreSelection.has(name)).length;
    checkbox.checked=n===variants.length&&n>0;
    checkbox.indeterminate=n>0&&n<variants.length;
    const card=checkbox.closest('.ore-group');
    card.classList.toggle('has-selection',n>0);
    card.querySelector('.ore-grade-count').textContent=`Grades · ${n}/${variants.length}`;
  }
  for(const checkbox of list.querySelectorAll('[data-ore-name]'))checkbox.checked=oreSelection.has(checkbox.dataset.oreName);
  const familyCount=[...miningGroups.values()].filter(names=>names.some(name=>oreSelection.has(name))).length;
  $('oreSelectionCount').textContent=oreSelection.size?`${familyCount} famille(s) · ${oreSelection.size} type(s) candidat(s) sélectionné(s)`:'Aucun minerai sélectionné';
  $('oreSelectAll').disabled=state.miningRunning||oreSelection.size===selectableOres.size;
  $('oreClear').disabled=state.miningRunning||oreSelection.size===0;
  $('miningScan').disabled=state.miningRunning||oreSelection.size===0;
}
function renderOreGroups(){
  if(!orePicker)return;
  const filter=$('oreFilter').value.trim().toLowerCase();
  const openGroups=new Set([...$('oreGroups').querySelectorAll('details[open]')].map(el=>el.dataset.oreDetails));
  const visible=[...miningGroups.entries()].filter(([family])=>family.toLowerCase().includes(filter));
  $('oreGroups').innerHTML=visible.map(([family,names])=>`<div class="ore-group"><label class="ore-family-check"><input type="checkbox" data-ore-family="${esc(family)}"><span>${esc(family)}</span></label><details class="ore-variants" data-ore-details="${esc(family)}"${openGroups.has(family)?' open':''}><summary class="ore-grade-count">Grades</summary><div class="ore-variant-list">${names.map(name=>`<label class="ore-variant-check"><input type="checkbox" data-ore-name="${esc(name)}"><span>${esc(name)}</span></label>`).join('')}</div></details></div>`).join('')||'<p class="ore-empty-filter">Aucune famille ne correspond à la recherche.</p>';
  syncOrePicker();
}
function invalidateMining(){
  state.miningData=[];$('miningSecurityStatus').hidden=true;
  $('miningResults').innerHTML='';
  $('miningStatus').textContent=orePicker?(oreSelection.size?'Sélection prête. Lance l’analyse pour obtenir le classement.':'Choisis au moins un minerai, puis lance l’analyse.'):'Lance l’analyse pour mettre à jour le classement.';
}
function setMiningSelection(names,checked){
  if(state.miningRunning)return;
  for(const name of names){
    if(!selectableOres.has(name))continue;
    if(checked)oreSelection.add(name);else oreSelection.delete(name);
  }
  try{localStorage.setItem(oreStorageKey,JSON.stringify([...oreSelection]))}catch{}
  syncOrePicker();
  invalidateMining();
}
function setMiningBusy(busy){
  state.miningRunning=busy;
  $('miningScan').disabled=busy;
  $('miningHub').disabled=busy;
  $('miningScope').disabled=busy;$('securityFilter').disabled=busy;
  if(orePicker){orePicker.disabled=busy;syncOrePicker()}
  else $('miningFamily').disabled=busy;
}
async function scanMining(){
  if(state.miningRunning)return;
  const names=selectedMiningNames();
  if(!names.length){$('miningStatus').textContent='Choisis au moins un minerai, puis lance l’analyse.';return}
  const scope=$('miningScope').value;
  setMiningBusy(true);
  state.miningData=[];$('miningSecurityStatus').hidden=true;
  $('miningResults').innerHTML='';
  $('miningStatus').textContent=`Vérification de ${names.length} type(s) candidat(s)…`;
  try{
    const resolved=await pool(names,8,async name=>resolveType(name));
    const byId=new Map();
    for(const item of resolved)if(item&&!item.error&&!byId.has(item.id))byId.set(item.id,item);
    const valid=[...byId.values()];
    const notFound=resolved.filter(item=>item&&item.error&&item.error.startsWith('Objet EVE introuvable')).length;
    const lookupErrors=resolved.filter(item=>item&&item.error&&!item.error.startsWith('Objet EVE introuvable')).length;
    if(!valid.length){
      $('miningStatus').textContent=`Aucun type sélectionné n’a pu être analysé. ${notFound} non trouvé(s), ${lookupErrors} erreur(s) de recherche. Vérifie la sélection ou réessaie.`;
      return;
    }
    const data=await pool(valid,3,async(item,index)=>{
      $('miningStatus').textContent=`Analyse du marché ${index+1}/${valid.length} : ${item.name}…`;
      const [markets,volume]=await Promise.all([(scope==='main'?scanMainHubs(item):scanAllRegions(item)),getTypeVolume(item.id)]);
      return{name:item.name,id:item.id,volume,markets,compressed:isCompressed(item.name),family:item.name.replace(/^(?:Batch )?Compressed /,'')};
    });
    state.miningData=data.filter(x=>x&&!x.error);
    // Resolve each distinct station once for the complete analysis. The
    // filter can subsequently recalculate the ranking without more API calls.
    $('miningStatus').textContent='Vérification de la sécurité des marchés…';
    const marketMap=new Map();
    for(const item of state.miningData)for(const market of item.markets)if(market.buy!=null&&market.buyVol>0)marketMap.set(market.id,market);
    const classified=await attachMarketSecurity([...marketMap.values()]);
    const securityById=new Map(classified.map(m=>[m.id,m.securityStatus]));
    state.miningData=state.miningData.map(item=>({...item,markets:item.markets.map(m=>({...m,securityStatus:securityById.get(m.id)??null}))}));
    const failed=data.filter(x=>x&&x.error).length;
    const stations=new Map();
    for(const item of state.miningData)for(const m of item.markets)if(m.buy!=null)stations.set(String(m.id),m);
    const select=$('miningHub'),current=select.value;
    const options=new Map(HUBS.map(h=>[String(h.stationId),h.name]));
    for(const [id,m] of stations){if(!options.has(id))options.set(id,`${m.station} · ${m.region||''}`)}
    // Retain a selected secondary market even if it has no new orders.
    if(current!=='best'&&!options.has(current))options.set(current,select.selectedOptions?.[0]?.textContent||'Hub sélectionné (aucun ordre)');
    select.innerHTML='<option value="best">Meilleur hub pour chaque minerai</option>'+[...options.entries()].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('');
    select.value=current||'best';
    const details=[notFound?`${notFound} nom(s) non trouvé(s)`:'',lookupErrors?`${lookupErrors} recherche(s) en erreur`:'',failed?`${failed} analyse(s) en erreur`:''].filter(Boolean);
    $('miningStatus').textContent=`${state.miningData.length} type(s) analysé(s) sur ${names.length} candidat(s) · ${stations.size} marchés avec ordres d’achat${details.length?' · '+details.join(' · '):''}.`;
    $('updatedAt').textContent='Mis à jour à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    if(state.miningData.length)renderMining();
    else $('miningResults').innerHTML='<div class="notice">Aucune donnée exploitable pour la sélection. Réessaie dans quelques instants.</div>';
  }catch(e){$('miningStatus').textContent=`Erreur pendant l’analyse : ${e.message}`}
  finally{setMiningBusy(false)}
}
$('miningScan').addEventListener('click',scanMining);
$('miningHub').addEventListener('change',()=>{if(state.miningData.length)renderMining()});
$('securityFilter').addEventListener('change',()=>{if(state.miningData.length)renderMining()});
$('miningScope').addEventListener('change',invalidateMining);
if(orePicker){
  $('oreGroups').addEventListener('change',event=>{
    const target=event.target;
    if(target.dataset.oreFamily!==undefined)setMiningSelection(miningGroups.get(target.dataset.oreFamily)||[],target.checked);
    else if(target.dataset.oreName!==undefined)setMiningSelection([target.dataset.oreName],target.checked);
  });
  $('oreFilter').addEventListener('input',renderOreGroups);
  $('oreSelectAll').addEventListener('click',()=>setMiningSelection(selectableOres,true));
  $('oreClear').addEventListener('click',()=>setMiningSelection(selectableOres,false));
  renderOreGroups();
  invalidateMining();
}else{
  setupFamilies('miningFamily');
  $('miningFamily').addEventListener('change',invalidateMining);
}

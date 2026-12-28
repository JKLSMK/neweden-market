function showNotice(msg,error=false){$('notice').hidden=false;$('notice').textContent=msg;$('notice').style.borderColor=error?'#814c48':'';$('notice').style.color=error?'var(--red)':''}
function renderPresets(){
 const family=$('oreFamily').value,form=$('oreForm').value;
 let names=state.category==='all'?Object.values(PRESETS).flat():PRESETS[state.category];
 if(family||state.category==='ore') names=getMiningCatalog().filter(n=>matchesFamily(n,family)&&(form==='all'||isCompressed(n)===(form==='compressed')));
 if(state.category==='ore'&&!family)names=names.filter(n=>!isCompressed(n)&&!n.endsWith('-Grade'));
 $('presetList').innerHTML=names.map(n=>`<button class="preset ${state.selected.has(n.toLowerCase())?'chosen':''}" data-name="${esc(n)}">${esc(n)}</button>`).join('')
}
function renderSelected(){$('selectedItems').innerHTML=state.selected.size?[...state.selected.values()].map(x=>`<span class="chip">${esc(x.name)} <button data-remove="${x.id}" aria-label="Retirer ${esc(x.name)}">×</button></span>`).join(''):'<span class="empty">Sélectionne un élément ci-dessus ou recherche un objet.</span>';renderPresets()}
async function addByName(name){if(!name||$('compareBtn').disabled)return;try{const item=await resolveType(name);if($('compareBtn').disabled)return;state.selected.set(item.name.toLowerCase(),item);renderSelected();invalidateMarket();$('itemSearch').value='';$('suggestions').hidden=true}catch(e){showNotice(e.message,true)}}
async function suggest(){
 const q=$('itemSearch').value.trim();if(q.length<2){$('suggestions').hidden=true;return}
 const normalized=normalizeGradeQuery(q).toLowerCase();
 const names=[...new Set([...getMiningCatalog(),...Object.values(PRESETS).flat()])].filter(n=>n.toLowerCase().includes(normalized)).slice(0,30);
 if(names.length){$('suggestions').innerHTML=names.map(n=>`<button class="suggestion" data-add="${esc(n)}"><span>${esc(n)}</span><small>Ajouter · vérifier le type</small></button>`).join('');$('suggestions').hidden=false}
 else try{const item=await resolveType(q);if($('itemSearch').value.trim()!==q)return;$('suggestions').innerHTML=`<button class="suggestion" data-add="${esc(item.name)}">${esc(item.name)}</button>`;$('suggestions').hidden=false}catch{$('suggestions').hidden=true}
}
async function setOrigin(){if($('compareBtn').disabled||$('saveOrigin').disabled)return;const name=$('originSystem').value.trim();if(!name){$('originStatus').textContent='Saisis ton système solaire actuel.';return}const button=$('saveOrigin');button.disabled=true;$('originStatus').textContent='Recherche du système dans New Eden…';try{state.origin=await resolveSystem(name);$('originSystem').value=state.origin.name;$('originStatus').textContent=`Départ défini : ${state.origin.name}. Les distances seront calculées en nombre de sauts.`;state.routeCache.clear();try{localStorage.setItem('nem-origin-system',state.origin.name)}catch{}if($('results').children.length)compare()}catch(e){state.origin=null;$('originStatus').textContent=e.message}finally{button.disabled=false}}
// Keep the full fetched snapshot so that changing a filter or sort order
// never needs to repeat a price scan or include excluded stations in the summary.
let marketData=[];
let lastMarketScope='all';
async function prepareMarketRows(rows){
  const classified=await attachMarketSecurity(rows);
  const systems=[...new Set(classified.map(row=>row.systemId).filter(id=>Number.isSafeInteger(id)&&id>0))];
  const distances=state.origin?await pool(systems,6,async id=>jumpsTo(id)):[];
  const bySystem=new Map(systems.map((id,i)=>[id,Number.isFinite(distances[i])?distances[i]:null]));
  return classified.map(row=>({...row,jumps:bySystem.get(row.systemId)??null}));
}
function renderItem(item,allRows){
  const filter=$('securityFilter').value||'all';
  const entries=allRows.filter(row=>matchesSecurity(row,filter));
  const sells=entries.filter(x=>x.sell!=null),buys=entries.filter(x=>x.buy!=null);
  const bestSell=sells.length?Math.min(...sells.map(x=>x.sell)):null,bestBuy=buys.length?Math.max(...buys.map(x=>x.buy)):null;
  const bestSellRow=sells.find(x=>x.sell===bestSell),bestBuyRow=buys.find(x=>x.buy===bestBuy);
  const spread=bestSellRow&&bestBuyRow?bestBuy-bestSell:null,spreadPct=spread!=null&&bestSell>0?spread/bestSell*100:null;
  const sort=$('marketSort').value||'jumps';
  entries.sort((a,b)=>{
    if(sort==='security-desc')return compareNullable(a.securityStatus,b.securityStatus,true);
    if(sort==='security-asc')return compareNullable(a.securityStatus,b.securityStatus);
    if(sort==='sell')return compareNullable(a.sell,b.sell);
    if(sort==='buy')return compareNullable(a.buy,b.buy,true);
    return compareNullable(a.jumps,b.jumps);
  });
  const title=`<div class="item-title"><h3>${esc(item.name)}</h3><small>${entries.length} / ${allRows.length} stations affichées</small></div>`;
  const summary=title+`<div class="hero-stats" style="margin:12px 0 18px"><div><strong>${fmt(bestSell)}</strong><span>ACHAT LE MOINS CHER · ${esc(bestSellRow?.station||'—')}</span></div><div><strong>${fmt(bestBuy)}</strong><span>REVENTE AU MEILLEUR ACHAT · ${esc(bestBuyRow?.station||'—')}</span></div><div><strong>${fmt(spread)}</strong><span>MARGE BRUTE / UNITÉ · ${spreadPct==null?'—':fmt(spreadPct)+' %'}</span></div></div>`;
  const body=entries.map(x=>`<tr><td>${esc(x.station)}<span class="hub-region">${esc(x.region)}</span></td><td class="security-cell">${securityBadge(x.securityStatus)}</td><td class="route-cell">${x.jumps==null?'—':x.jumps+' saut'+(x.jumps!==1?'s':'')}</td><td class="price ${x.sell!=null&&x.sell===bestSell?'best':''}">${fmt(x.sell)}${x.sell!=null&&x.sell===bestSell?'<span class="best-tag">MEILLEUR</span>':''}<span class="hub-region">${compact(x.sellVol)} unités · ${x.sellCount} ordres</span></td><td class="price ${x.buy!=null&&x.buy===bestBuy?'best':''}">${fmt(x.buy)}${x.buy!=null&&x.buy===bestBuy?'<span class="best-tag">MEILLEUR</span>':''}<span class="hub-region">${compact(x.buyVol)} unités · ${x.buyCount} ordres</span></td><td class="volume">${x.sell!=null&&x.buy!=null?fmt(x.buy-x.sell):'—'}</td></tr>`).join('');
  const el=document.createElement('article');
  el.className='item-result';
  el.innerHTML=entries.length?`${summary}<div class="table-scroll"><table><thead><tr><th>STATION / RÉGION</th><th>SÉCURITÉ</th><th>DISTANCE</th><th>ACHETER IMMÉDIATEMENT <span class="hub-region">Meilleur ordre de vente</span></th><th>VENDRE IMMÉDIATEMENT <span class="hub-region">Meilleur ordre d'achat</span></th><th>ÉCART</th></tr></thead><tbody>${body}</tbody></table></div>`:`${title}<div class="notice">${allRows.length?'Aucune station ne correspond au filtre de sécurité.':'Aucun ordre trouvé pour cet objet.'}</div>`;
  $('results').appendChild(el);
}
function renderMarketResults(){
  $('results').innerHTML='';
  const filter=$('securityFilter').value||'all';
  const status=$('marketSecurityStatus');
  status.hidden=!marketData.length;
  const all=marketData.flatMap(entry=>entry.rows||[]);
  const unique=new Map(all.map(row=>[row.id,row]));
  const total=[...unique.values()];
  const unknown=total.filter(row=>securityKind(row.securityStatus)==='unknown').length;
  const shown=total.filter(row=>matchesSecurity(row,filter)).length;
  status.textContent=`${securityLabels[filter]||securityLabels.all} · ${shown} station(s) sur ${total.length}${unknown?' · '+unknown+' sécurité(s) inconnue(s)'+(filter==='all'?'':' exclue(s)'):''}.${lastMarketScope==='main'&&(filter==='low'||filter==='null')?' Le scan rapide ne couvre que les cinq hubs majeurs : élargis la recherche à toutes les régions.':''}`;
  for(const entry of marketData){
    if(entry.error){
      const el=document.createElement('article');el.className='item-result';el.textContent=`${entry.item.name} : ${entry.error}`;$('results').appendChild(el);
    }else renderItem(entry.item,entry.rows);
  }
}
function invalidateMarket(){
  if($('compareBtn').disabled)return;
  marketData=[];
  $('results').innerHTML='';
  $('marketSecurityStatus').hidden=true;
  $('resultStatus').textContent='Relance la comparaison';
}
async function compare(){
  if($('compareBtn').disabled)return;
  if(!state.selected.size){showNotice('Ajoute au moins un objet avant de lancer la comparaison.');return}
  const items=[...state.selected.values()];
  lastMarketScope=state.scope;
  marketData=[];
  $('notice').hidden=true;$('loading').hidden=false;$('compareBtn').disabled=true;$('refreshBtn').disabled=true;$('scopeSelect').disabled=true;
  $('saveOrigin').disabled=true;
  $('resultStatus').textContent='Préparation du scan…';$('results').innerHTML='';$('marketSecurityStatus').hidden=true;
  let errors=0;
  try{
    for(const item of items){
      try{
        const rows=lastMarketScope==='all'?await scanAllRegions(item):await scanMainHubs(item);
        $('resultStatus').textContent=`${item.name} · vérification des systèmes et des distances…`;
        marketData.push({item,rows:await prepareMarketRows(rows)});
      }catch(e){errors++;marketData.push({item,error:e.message})}
      renderMarketResults();
    }
  }finally{
    $('loading').hidden=true;$('compareBtn').disabled=false;$('refreshBtn').disabled=false;$('scopeSelect').disabled=false;$('saveOrigin').disabled=false;
    $('updatedAt').textContent='Mis à jour à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
    $('resultStatus').textContent=`${items.length} objet(s) · ${lastMarketScope==='all'?'toutes les régions':'5 hubs majeurs'}${errors?' · '+errors+' erreur(s)':''}`;
  }
}
let debounce;$('itemSearch').addEventListener('input'
,()=>{clearTimeout(debounce);debounce=setTimeout(suggest,350)});$('itemSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addByName($('itemSearch').value.trim())}});$('addItem').onclick=()=>addByName($('itemSearch').value.trim());$('suggestions').addEventListener('click',e=>{const el=e.target.closest('[data-add]');if(el)addByName(el.dataset.add)});$('presetList').addEventListener('click',e=>{const el=e.target.closest('[data-name]');if(el)addByName(el.dataset.name)});$('selectedItems').addEventListener('click',e=>{const el=e.target.closest('[data-remove]');if(el&&!$('compareBtn').disabled){for(const[k,v]of state.selected)if(String(v.id)===el.dataset.remove)state.selected.delete(k);renderSelected();invalidateMarket()}});document.querySelector('.category-row').addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b)return;state.category=b.dataset.category;$('oreFamily').value='';document.querySelectorAll('.category').forEach(x=>x.classList.toggle('active',x===b));renderPresets()});$('scopeSelect').addEventListener('change',e=>{state.scope=e.target.value;invalidateMarket()});$('saveOrigin').onclick=setOrigin;$('originSystem').addEventListener('keydown',e=>{if(e.key==='Enter')setOrigin()});try{const saved=localStorage.getItem('nem-origin-system');if(saved){$('originSystem').value=saved;resolveSystem(saved).then(x=>{state.origin=x;$('originSystem').value=x.name;$('originStatus').textContent=`Départ défini : ${x.name}. Distances calculées en sauts.`}).catch(()=>localStorage.removeItem('nem-origin-system'))}}catch{}$('compareBtn').onclick=compare;$('marketSort').addEventListener('change',renderMarketResults);$('securityFilter').addEventListener('change',renderMarketResults);$('refreshBtn').onclick=()=>{state.cache.clear();systemSecurityCache.clear();compare()};renderPresets();

setupFamilies('oreFamily');$('oreFamily').addEventListener('change',renderPresets);$('oreForm').addEventListener('change',renderPresets);

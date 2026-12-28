const ESI='https://esi.evetech.net/latest';
const HUBS=[
 {name:'Jita',regionId:10000002,stationId:60003760,region:'The Forge'},
 {name:'Amarr',regionId:10000043,stationId:60008494,region:'Domain'},
 {name:'Dodixie',regionId:10000032,stationId:60011866,region:'Sinq Laison'},
 {name:'Rens',regionId:10000030,stationId:60004588,region:'Heimatar'},
 {name:'Hek',regionId:10000042,stationId:60005686,region:'Metropolis'}
];
const PRESETS={
 ore:['Veldspar','Scordite','Pyroxeres','Plagioclase','Omber','Kernite','Jaspet','Hemorphite','Hedbergite','Gneiss','Dark Ochre','Crokite','Bistot','Arkonor','Mercoxit'],
 gas:['Fullerite-C50','Fullerite-C60','Fullerite-C70','Fullerite-C72','Fullerite-C84','Fullerite-C28','Fullerite-C32','Fullerite-C320','Fullerite-C540'],
 moon:['Atmospheric Gases','Hydrocarbons','Evaporite Deposits','Silicates','Titanium','Tungsten','Cobalt','Zirconium','Chromium','Vanadium','Cadmium','Platinum','Mercury','Caesium','Technetium','Hafnium','Dysprosium','Neodymium','Promethium','Thulium'],
 mineral:['Tritanium','Pyerite','Mexallon','Isogen','Nocxium','Zydrine','Megacyte','Morphite']
};
const state={category:'all',selected:new Map(),cache:new Map(),stationCache:new Map(),regionCache:null,regionMeta:new Map(),scope:'all',origin:null,routeCache:new Map(),miningData:[],miningRunning:false};
const $=id=>document.getElementById(id);
const fmt=n=>n==null||!Number.isFinite(n)?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n);
const compact=n=>n==null?'—':new Intl.NumberFormat('fr-FR',{notation:'compact',maximumFractionDigits:1}).format(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function showNotice(msg,error=false){$('notice').hidden=false;$('notice').textContent=msg;$('notice').style.borderColor=error?'#814c48':'';$('notice').style.color=error?'var(--red)':''}
async function api(url,attempt=0){const r=await fetch(url,{headers:{'Accept':'application/json'}});if((r.status===420||r.status===429||r.status>=500)&&attempt<3){await new Promise(ok=>setTimeout(ok,700*(attempt+1)));return api(url,attempt+1)}if(!r.ok)throw Error(`ESI ${r.status}`);return r}
async function pool(items,limit,fn){const out=new Array(items.length);let next=0;async function worker(){while(true){const i=next++;if(i>=items.length)return;try{out[i]=await fn(items[i],i)}catch(e){out[i]={error:e.message}}}}await Promise.all(Array.from({length:Math.min(limit,items.length)},worker));return out}
function renderPresets(){const names=state.category==='all'?Object.values(PRESETS).flat():PRESETS[state.category];$('presetList').innerHTML=names.map(n=>`<button class="preset ${state.selected.has(n.toLowerCase())?'chosen':''}" data-name="${esc(n)}">${esc(n)}</button>`).join('')}
function renderSelected(){$('selectedItems').innerHTML=state.selected.size?[...state.selected.values()].map(x=>`<span class="chip">${esc(x.name)} <button data-remove="${x.id}" aria-label="Retirer ${esc(x.name)}">×</button></span>`).join(''):'<span class="empty">Sélectionne un élément ci-dessus ou recherche un objet.</span>';renderPresets()}
async function resolveType(name){const key=name.toLowerCase();if(state.selected.has(key))return state.selected.get(key);const r=await api(`https://www.fuzzwork.co.uk/api/typeid.php?typename=${encodeURIComponent(name)}`);const d=await r.json();const id=Number(d.typeID||d.type_id||d.typeId);if(!id)throw Error('Objet EVE introuvable');return{id,name:d.typeName||d.type_name||name}}
async function addByName(name){if(!name)return;try{const item=await resolveType(name);state.selected.set(item.name.toLowerCase(),item);renderSelected();$('itemSearch').value='';$('suggestions').hidden=true}catch(e){showNotice(e.message,true)}}
async function suggest(){const q=$('itemSearch').value.trim();if(q.length<2){$('suggestions').hidden=true;return}try{const r=await api(`https://www.fuzzwork.co.uk/api/typeid.php?typename=${encodeURIComponent(q)}`);const d=await r.json();const id=Number(d.typeID||d.type_id||d.typeId);if(id){$('suggestions').innerHTML=`<div class="suggestion" data-add="${esc(d.typeName||q)}"><span>${esc(d.typeName||q)}</span><small>TYPE ID ${id} · AJOUTER</small></div>`;$('suggestions').hidden=false}else $('suggestions').hidden=true}catch{$('suggestions').hidden=true}}
async function getRegions(){if(state.regionCache)return state.regionCache;const r=await api(`${ESI}/universe/regions/?datasource=tranquility`);const ids=await r.json();const metas=await pool(ids,6,async id=>{if(state.regionMeta.has(id))return state.regionMeta.get(id);const x=await api(`${ESI}/universe/regions/${id}/?datasource=tranquility`);const d=await x.json();const m={id,name:d.name};state.regionMeta.set(id,m);return m});state.regionCache=metas.filter(x=>x&&!x.error).sort((a,b)=>a.name.localeCompare(b.name));return state.regionCache}
async function getStation(id){if(state.stationCache.has(id))return state.stationCache.get(id);const p=(async()=>{const r=await api(`${ESI}/universe/stations/${id}/?datasource=tranquility`);const d=await r.json();return{id,name:d.name,systemId:d.system_id,regionId:d.region_id}})();state.stationCache.set(id,p);try{return await p}catch(e){state.stationCache.delete(id);throw e}}
async function resolveSystem(name){const r=await fetch(`${ESI}/universe/ids/?datasource=tranquility`,{method:'POST',headers:{'Accept':'application/json','Content-Type':'application/json'},body:JSON.stringify([name])});if(!r.ok)throw Error(`ESI ${r.status}`);const d=await r.json();const found=d.systems?.[0];if(!found)throw Error('Système solaire introuvable. Vérifie l’orthographe.');return{id:found.id,name:found.name}}
async function setOrigin(){const name=$('originSystem').value.trim();if(!name){$('originStatus').textContent='Saisis ton système solaire actuel.';return}const button=$('saveOrigin');button.disabled=true;$('originStatus').textContent='Recherche du système dans New Eden…';try{state.origin=await resolveSystem(name);$('originSystem').value=state.origin.name;$('originStatus').textContent=`Départ défini : ${state.origin.name}. Les distances seront calculées en nombre de sauts.`;state.routeCache.clear();try{localStorage.setItem('nem-origin-system',state.origin.name)}catch{}if($('results').children.length)compare()}catch(e){state.origin=null;$('originStatus').textContent=e.message}finally{button.disabled=false}}
async function jumpsTo(systemId){if(!state.origin||!systemId)return null;const key=`${state.origin.id}:${systemId}`;if(state.routeCache.has(key))return state.routeCache.get(key);try{const r=await api(`${ESI}/route/${state.origin.id}/${systemId}/?datasource=tranquility&flag=shortest`);const route=await r.json();const jumps=Math.max(0,route.length-1);state.routeCache.set(key,jumps);return jumps}catch{return null}}
async function fetchRegionOrders(region,typeId){const url=`${ESI}/markets/${region.id}/orders/?datasource=tranquility&order_type=all&type_id=${typeId}`;const r=await api(url);let orders=await r.json();const pages=Number(r.headers.get('X-Pages')||1);if(pages>1){const extra=await pool(Array.from({length:Math.min(pages-1,10)},(_,i)=>i+2),3,async page=>{const x=await api(`${url}&page=${page}`);return x.json()});for(const a of extra)if(Array.isArray(a))orders.push(...a)}return orders}
function summarize(orders){const byLocation=new Map();for(const o of orders){if(!o||!o.location_id||o.volume_remain<=0)continue;const id=Number(o.location_id);if(id>99999999999)continue;let x=byLocation.get(id);if(!x){x={id,sells:[],buys:[],sellVol:0,buyVol:0,sellCount:0,buyCount:0};byLocation.set(id,x)}if(o.is_buy_order){x.buys.push(o.price);x.buyVol+=o.volume_remain;x.buyCount++}else{x.sells.push(o.price);x.sellVol+=o.volume_remain;x.sellCount++}}for(const x of byLocation.values()){x.sell=x.sells.length?Math.min(...x.sells):null;x.buy=x.buys.length?Math.max(...x.buys):null;delete x.sells;delete x.buys}return [...byLocation.values()]}
async function scanAllRegions(item){const cached=state.cache.get(`all:${item.id}`);if(cached&&Date.now()-cached.time<240000)return cached.data;const regions=await getRegions();$('resultStatus').textContent=`Analyse de ${regions.length} régions…`;let finished=0;const batches=await pool(regions,5,async region=>{const orders=await fetchRegionOrders(region,item.id);finished++;$('resultStatus').textContent=`${item.name} · ${finished}/${regions.length} régions`;return{region,orders}});const all=[];for(const b of batches){if(!b||b.error)continue;for(const x of summarize(b.orders)){x.region=b.region.name;x.regionId=b.region.id;all.push(x)}}const details=await pool(all,7,async x=>{const s=await getStation(x.id);return{...x,station:s.name,region:x.region||''}});const valid=details.filter(x=>x&&!x.error);valid.sort((a,b)=>{if(a.sell==null)return 1;if(b.sell==null)return-1;return a.sell-b.sell});state.cache.set(`all:${item.id}`,{time:Date.now(),data:valid});return valid}
async function scanMainHubs(item){const cached=state.cache.get(`main:${item.id}`);if(cached&&Date.now()-cached.time<240000)return cached.data;const rows=await pool(HUBS,5,async h=>{const r=await api(`${ESI}/markets/${h.regionId}/orders/?datasource=tranquility&order_type=all&type_id=${item.id}`);const orders=await r.json();const x=summarize(orders).find(o=>o.id===h.stationId);return x?{...x,station:h.name,region:h.region}: {id:h.stationId,station:h.name,region:h.region,sell:null,buy:null,sellVol:0,buyVol:0,sellCount:0,buyCount:0}});const valid=rows.filter(x=>x&&!x.error);state.cache.set(`main:${item.id}`,{time:Date.now(),data:valid});return valid}
async function renderItem(item,rows){
  rows=await pool(rows,6,async x=>{if(x.systemId)return x;try{return{...x,...await getStation(x.id)}}catch{return x}});
  const routes=state.origin?await pool(rows,6,async x=>jumpsTo(x.systemId)):[];
  const entries=rows.map((row,i)=>({...row,jumps:routes[i]??null}));
  const sells=rows.filter(x=>x.sell!=null),buys=rows.filter(x=>x.buy!=null);
  const bestSell=sells.length?Math.min(...sells.map(x=>x.sell)):null,bestBuy=buys.length?Math.max(...buys.map(x=>x.buy)):null;
  const bestSellRow=sells.find(x=>x.sell===bestSell),bestBuyRow=buys.find(x=>x.buy===bestBuy);
  const spread=bestSellRow&&bestBuyRow?bestBuy-bestSell:null,spreadPct=bestSellRow&&bestBuyRow&&bestSell>0?spread/bestSell*100:null;
  const sort=$('marketSort')?.value||'jumps';
  entries.sort((a,b)=>{
    if(sort==='jumps'){if(a.jumps==null)return 1;if(b.jumps==null)return -1;return a.jumps-b.jumps}
    if(sort==='sell'){if(a.sell==null)return 1;if(b.sell==null)return -1;return a.sell-b.sell}
    if(a.buy==null)return 1;if(b.buy==null)return -1;return b.buy-a.buy;
  });
  const summary=`<div class="item-title"><h3>${esc(item.name)}</h3><small>TYPE ID ${item.id} · ${rows.length} marchés trouvés</small></div><div class="hero-stats" style="margin:12px 0 18px"><div><strong>${fmt(bestSell)}</strong><span>ACHAT LE MOINS CHER · ${esc(bestSellRow?.station||'—')}</span></div><div><strong>${fmt(bestBuy)}</strong><span>MEILLEUR ACHAT · ${esc(bestBuyRow?.station||'—')}</span></div><div><strong>${spread==null?'—':fmt(spread)}</strong><span>MARGE BRUTE / UNITÉ · ${spreadPct==null?'—':fmt(spreadPct)+' %'}</span></div></div>`;
  const body=entries.map(x=>`<tr><td>${esc(x.station)}<span class="hub-region">${esc(x.region)}</span></td><td class="route-cell">${state.origin?(x.jumps==null?'—':`${x.jumps} saut${x.jumps>1?'s':''}`):'—'}</td><td class="price ${x.sell===bestSell?'best':''}">${fmt(x.sell)}${x.sell===bestSell?'<span class="best-tag">MEILLEUR</span>':''}<span class="hub-region">${compact(x.sellVol)} unités · ${x.sellCount} ordres</span></td><td class="price ${x.buy===bestBuy?'best':''}">${fmt(x.buy)}${x.buy===bestBuy?'<span class="best-tag">MEILLEUR</span>':''}<span class="hub-region">${compact(x.buyVol)} unités · ${x.buyCount} ordres</span></td><td class="volume">${x.sell!=null&&x.buy!=null?fmt(x.buy-x.sell):'—'}</td></tr>`).join('');
  const el=document.createElement('article');el.className='item-result';el.innerHTML=`${summary}<div class="table-scroll"><table><thead><tr><th>STATION / RÉGION</th><th>DISTANCE</th><th>ACHETER IMMÉDIATEMENT <span class="hub-region">Meilleur ordre de vente</span></th><th>VENDRE IMMÉDIATEMENT <span class="hub-region">Meilleur ordre d'achat</span></th><th>ÉCART</th></tr></thead><tbody>${body||'<tr><td colspan="5">Aucun ordre trouvé pour cet objet.</td></tr>'}</tbody></table></div>`;$('results').appendChild(el);
}
async function compare(){if(!state.selected.size){showNotice('Ajoute au moins un objet avant de lancer la comparaison.');return}const items=[...state.selected.values()];$('notice').hidden=true;$('loading').hidden=false;$('compareBtn').disabled=true;$('resultStatus').textContent='Préparation du scan…';$('results').innerHTML='';let errors=0;try{for(const item of items){try{const rows=state.scope==='all'?await scanAllRegions(item):await scanMainHubs(item);await renderItem(item,rows)}catch(e){errors++;const el=document.createElement('article');el.className='item-result';el.textContent=`${item.name} : ${e.message}`;$('results').appendChild(el)}}}finally{$('loading').hidden=true;$('compareBtn').disabled=false;$('updatedAt').textContent='Mis à jour à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});$('resultStatus').textContent=`${items.length} objet(s) · ${state.scope==='all'?'toutes les régions':'5 hubs majeurs'}${errors?' · '+errors+' erreur(s)':''}`}}
async function getTypeVolume(typeId){
  const key=`volume:${typeId}`;if(state.cache.has(key))return state.cache.get(key);
  const r=await api(`${ESI}/universe/types/${typeId}/?datasource=tranquility`);const d=await r.json();
  const volume=Number(d.volume);if(!(volume>0))throw Error(`Volume indisponible pour ${d.name||typeId}`);
  state.cache.set(key,volume);return volume;
}
function renderMining(){
  const hub=$('miningHub').value;let rawRows=[],compressedRows=[];
  for(const item of state.miningData){
    const candidates=item.markets.filter(x=>x.buy!=null&&x.buyVol>0);
    let chosen;
    if(hub==='best')chosen=[...candidates].sort((a,b)=>b.buy-a.buy)[0];
    else chosen=candidates.find(x=>String(x.id)===hub);
    if(!chosen)continue;
    const row={...item,market:chosen,iskM3:chosen.buy/item.volume};
    (item.compressed?compressedRows:rawRows).push(row);
  }
  rawRows.sort((a,b)=>b.iskM3-a.iskM3);compressedRows.sort((a,b)=>b.iskM3-a.iskM3);
  $('miningResults').innerHTML='';
  if(!rawRows.length&&!compressedRows.length){$('miningResults').innerHTML='<div class="notice">Aucun ordre d’achat trouvé pour ce hub. Essaie un autre marché ou relance l’analyse.</div>';return}
  const makeTable=(rows,title,description,unitLabel)=>{
    if(!rows.length)return '';
    return `<article class="item-result"><div class="item-title"><h3>${title}</h3><small>${description}</small></div><div class="table-scroll"><table><thead><tr><th>CLASSEMENT / MINERAI</th><th>HUB DE VENTE</th><th>MEILLEUR ORDRE D’ACHAT</th><th>${unitLabel}</th><th>VOLUME D’ACHAT</th></tr></thead><tbody>${rows.map((x,i)=>`<tr><td><b class="rank">#${i+1}</b> ${esc(x.name)}</td><td>${esc(x.market.station)}<span class="hub-region">${esc(x.market.region||'')}</span></td><td class="price">${fmt(x.market.buy)} ISK<span class="hub-region">${x.market.buyCount} ordres actifs</span></td><td class="price ${i===0?'best':''}">${fmt(x.iskM3)}</td><td class="volume">${compact(x.market.buyVol)} unités</td></tr>`).join('')}</tbody></table></div></article>`;
  };
  const bestRaw=rawRows[0];
  if(bestRaw){const summary=document.createElement('article');summary.className='item-result';summary.innerHTML=`<div class="mining-summary"><div><strong>${esc(bestRaw.name)}</strong><span>MEILLEUR MINERAI BRUT · ${esc(bestRaw.market.station)}</span></div><div><strong>${fmt(bestRaw.iskM3)} ISK/m³</strong><span>VALEUR BRUTE PAR VOLUME MINÉ</span></div></div>`;$('miningResults').appendChild(summary)}
  $('miningResults').insertAdjacentHTML('beforeend',makeTable(rawRows,'Minerais bruts et grades','RENDEMENT PAR VOLUME MINÉ','ISK / m³ BRUT'));
  $('miningResults').insertAdjacentHTML('beforeend',makeTable(compressedRows,'Minerais compressés','DENSITÉ DE VALEUR POUR LE TRANSPORT','ISK / m³ COMPRESSÉ'));
}

function getMiningCatalog(){
  // Asteroid ores: include the current grade tiers and their compressed market variants.
  const asteroid=['Veldspar','Scordite','Pyroxeres','Plagioclase','Omber','Kernite','Jaspet','Hemorphite','Hedbergite','Gneiss','Dark Ochre','Crokite','Spodumain','Arkonor','Bistot','Mercoxit','Ducinium','Eifyrium','Mordunium','Ytirium','Bezdnacine','Rakovene','Talassonite','Griemeer','Hezorime','Kylixium','Nocxite','Ueganite','Prismaticite'];
  const names=new Set();
  for(const ore of asteroid){
    const grades=['', ' II-Grade', ' III-Grade', ' IV-Grade'];
    for(const grade of grades){
      const name=ore+grade;names.add(name);names.add('Compressed '+name);
    }
  }
  // Moon ores: base, +10% and jackpot (+20%) variants, compressed and uncompressed.
  const moon=[
    ['Bitumens','Brimful','Glistening'],['Coesite','Brimful','Glistening'],['Sylvite','Brimful','Glistening'],['Zeolites','Brimful','Glistening'],
    ['Scheelite','Copious','Twinkling'],['Euxenite','Copious','Twinkling'],['Cobaltite','Copious','Twinkling'],['Titanite','Copious','Twinkling'],
    ['Chromite','Lavish','Shimmering'],['Otavite','Lavish','Shimmering'],['Sperrylite','Lavish','Shimmering'],['Vanadinite','Lavish','Shimmering'],
    ['Carnotite','Replete','Glowing'],['Cinnabar','Replete','Glowing'],['Pollucite','Replete','Glowing'],['Zircon','Replete','Glowing'],
    ['Loparite','Bountiful','Shining'],['Monazite','Bountiful','Shining'],['Xenotime','Bountiful','Shining'],['Ytterbite','Bountiful','Shining']
  ];
  for(const [ore,plus,jackpot] of moon){for(const name of [ore,plus+' '+ore,jackpot+' '+ore]){names.add(name);names.add('Compressed '+name)}}
  return [...names];
}
async function scanMining(){
  if(state.miningRunning)return;state.miningRunning=true;$('miningScan').disabled=true;$('miningStatus').textContent='Découverte des minerais, grades et variantes compressées…';$('miningResults').innerHTML='';
  try{
    const names=getMiningCatalog();
    $('miningStatus').textContent=`Recherche des types EVE Online (${names.length} noms candidats). Les variantes absentes du jeu seront ignorées…`;
    const resolved=await pool(names,8,async name=>resolveType(name));
    const byId=new Map();for(const item of resolved)if(item&&!item.error&&!byId.has(item.id))byId.set(item.id,item);
    const valid=[...byId.values()];
    if(!valid.length)throw Error('Aucun type de minerai trouvé dans le catalogue EVE.');
    const data=await pool(valid,3,async(item,index)=>{
      $('miningStatus').textContent=`Analyse du marché ${index+1}/${valid.length} : ${item.name}…`;
      const [markets,volume]=await Promise.all([scanAllRegions(item),getTypeVolume(item.id)]);
      return{name:item.name,id:item.id,volume,markets,compressed:item.name.startsWith('Compressed '),family:item.name.startsWith('Compressed ')?item.name.slice(10):item.name};
    });
    state.miningData=data.filter(x=>x&&!x.error);
    const stations=new Map();for(const item of state.miningData)for(const m of item.markets)if(m.buy!=null)stations.set(String(m.id),m);
    const select=$('miningHub'),current=select.value;
    select.innerHTML='<option value="best">Meilleur hub pour chaque minerai</option>'+[...stations.entries()].sort((a,b)=>a[1].station.localeCompare(b[1].station)).map(([id,m])=>`<option value="${id}">${esc(m.station)} · ${esc(m.region||'')}</option>`).join('');
    if([...select.options].some(o=>o.value===current))select.value=current;
    $('miningStatus').textContent=`Catalogue résolu : ${state.miningData.length} types (minerais d’astéroïdes, grades et minerais lunaires, avec variantes compressées). ${stations.size} marchés avec ordres d’achat détectés. Le scan complet peut prendre plusieurs minutes.`;
    renderMining();
  }catch(e){$('miningStatus').textContent=`Erreur pendant l’analyse : ${e.message}`}
  finally{state.miningRunning=false;$('miningScan').disabled=false}
}
$('miningScan').addEventListener('click',scanMining);$('miningHub').addEventListener('change',renderMining);

let debounce;$('itemSearch').addEventListener('input'
,()=>{clearTimeout(debounce);debounce=setTimeout(suggest,350)});$('itemSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addByName($('itemSearch').value.trim())}});$('addItem').onclick=()=>addByName($('itemSearch').value.trim());$('suggestions').addEventListener('click',e=>{const el=e.target.closest('[data-add]');if(el)addByName(el.dataset.add)});$('presetList').addEventListener('click',e=>{const el=e.target.closest('[data-name]');if(el)addByName(el.dataset.name)});$('selectedItems').addEventListener('click',e=>{const el=e.target.closest('[data-remove]');if(el){for(const[k,v]of state.selected)if(String(v.id)===el.dataset.remove)state.selected.delete(k);renderSelected()}});document.querySelector('.category-row').addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b)return;state.category=b.dataset.category;document.querySelectorAll('.category').forEach(x=>x.classList.toggle('active',x===b));renderPresets()});$('scopeSelect').addEventListener('change',e=>{state.scope=e.target.value});$('saveOrigin').onclick=setOrigin;$('originSystem').addEventListener('keydown',e=>{if(e.key==='Enter')setOrigin()});try{const saved=localStorage.getItem('nem-origin-system');if(saved){$('originSystem').value=saved;resolveSystem(saved).then(x=>{state.origin=x;$('originSystem').value=x.name;$('originStatus').textContent=`Départ défini : ${x.name}. Distances calculées en sauts.`}).catch(()=>localStorage.removeItem('nem-origin-system'))}}catch{}$('compareBtn').onclick=compare;$('marketSort').addEventListener('change',()=>{if(state.selected.size&&$('results').children.length)compare()});$('refreshBtn').onclick=()=>{state.cache.clear();compare()};renderPresets();

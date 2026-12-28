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
async function api(url,attempt=0){const r=await fetch(url,{headers:{'Accept':'application/json'}});if((r.status===420||r.status===429||r.status>=500)&&attempt<3){await new Promise(ok=>setTimeout(ok,700*(attempt+1)));return api(url,attempt+1)}if(!r.ok)throw Error(`ESI ${r.status}`);return r}
async function pool(items,limit,fn){const out=new Array(items.length);let next=0;async function worker(){while(true){const i=next++;if(i>=items.length)return;try{out[i]=await fn(items[i],i)}catch(e){out[i]={error:e.message}}}}await Promise.all(Array.from({length:Math.min(limit,items.length)},worker));return out}
function normalizeGradeQuery(name){
  const value=String(name||'').trim();
  const match=value.match(/^(.+?)\s+(?:(?:grade|-grade)\s*)?(0|I|II|III|IV)(?:\s*[- ]?grade)?$/i);
  if(!match)return value;
  return `${match[1].trim()} ${match[2].toUpperCase()}-Grade`;
}
async function resolveType(name){
  const normalized=normalizeGradeQuery(name);
  const candidates=[normalized,name].filter((v,i,a)=>v&&a.indexOf(v)===i);
  for(const candidate of candidates){
    const key=candidate.toLowerCase();
    if(state.selected.has(key))return state.selected.get(key);
    const r=await api(`https://www.fuzzwork.co.uk/api/typeid.php?typename=${encodeURIComponent(candidate)}`);
    const d=await r.json();
    const id=Number(d.typeID||d.type_id||d.typeId);
    const actual=d.typeName||d.type_name||candidate;if(id>0&&actual.toLowerCase()===candidate.toLowerCase())return{id,name:actual};
  }
  throw Error('Objet EVE introuvable. Essaie le nom exact, par exemple « Veldspar III-Grade ».');
}
async function getRegions(){if(state.regionCache)return state.regionCache;const r=await api(`${ESI}/universe/regions/?datasource=tranquility`);const ids=await r.json();const metas=await pool(ids,6,async id=>{if(state.regionMeta.has(id))return state.regionMeta.get(id);const x=await api(`${ESI}/universe/regions/${id}/?datasource=tranquility`);const d=await x.json();const m={id,name:d.name};state.regionMeta.set(id,m);return m});state.regionCache=metas.filter(x=>x&&!x.error).sort((a,b)=>a.name.localeCompare(b.name));return state.regionCache}
async function getStation(id){if(state.stationCache.has(id))return state.stationCache.get(id);const p=(async()=>{const r=await api(`${ESI}/universe/stations/${id}/?datasource=tranquility`);const d=await r.json();return{id,name:d.name,systemId:d.system_id,regionId:d.region_id}})();state.stationCache.set(id,p);try{return await p}catch(e){state.stationCache.delete(id);throw e}}
async function resolveSystem(name){const r=await fetch(`${ESI}/universe/ids/?datasource=tranquility`,{method:'POST',headers:{'Accept':'application/json','Content-Type':'application/json'},body:JSON.stringify([name])});if(!r.ok)throw Error(`ESI ${r.status}`);const d=await r.json();const found=d.systems?.[0];if(!found)throw Error('Système solaire introuvable. Vérifie l’orthographe.');return{id:found.id,name:found.name}}
async function jumpsTo(systemId){if(!state.origin||!systemId)return null;if(state.origin.id===systemId)return 0;const key=`${state.origin.id}:${systemId}`;if(state.routeCache.has(key))return state.routeCache.get(key);try{const r=await api(`${ESI}/route/${state.origin.id}/${systemId}/?datasource=tranquility&flag=shortest`);const route=await r.json();const jumps=Math.max(0,route.length-1);state.routeCache.set(key,jumps);return jumps}catch{return null}}
async function fetchRegionOrders(region,typeId){const url=`${ESI}/markets/${region.id}/orders/?datasource=tranquility&order_type=all&type_id=${typeId}`;const r=await api(url);let orders=await r.json();const pages=Number(r.headers.get('X-Pages')||1);if(pages>1){const extra=await pool(Array.from({length:pages-1},(_,i)=>i+2),3,async page=>{const x=await api(`${url}&page=${page}`);return x.json()});for(const a of extra)if(Array.isArray(a))orders.push(...a)}return orders}
function summarize(orders){const byLocation=new Map();for(const o of orders){if(!o||!o.location_id||o.volume_remain<=0)continue;const id=Number(o.location_id);if(id>99999999999)continue;let x=byLocation.get(id);if(!x){x={id,systemId:Number(o.system_id)||null,sells:[],buys:[],sellVol:0,buyVol:0,sellCount:0,buyCount:0};byLocation.set(id,x)}if(o.is_buy_order){x.buys.push(o.price);x.buyVol+=o.volume_remain;x.buyCount++}else{x.sells.push(o.price);x.sellVol+=o.volume_remain;x.sellCount++}}for(const x of byLocation.values()){x.sell=x.sells.length?Math.min(...x.sells):null;x.buy=x.buys.length?Math.max(...x.buys):null;delete x.sells;delete x.buys}return [...byLocation.values()]}
async function scanAllRegions(item){const cached=state.cache.get(`all:${item.id}`);if(cached&&Date.now()-cached.time<240000)return cached.data;const regions=await getRegions();progress().textContent=`Analyse de ${regions.length} régions…`;let finished=0;const batches=await pool(regions,5,async region=>{const orders=await fetchRegionOrders(region,item.id);finished++;progress().textContent=`${item.name} · ${finished}/${regions.length} régions`;return{region,orders}});const all=[];for(const b of batches){if(!b||b.error)continue;for(const x of summarize(b.orders)){x.region=b.region.name;x.regionId=b.region.id;all.push(x)}}const details=await pool(all,7,async x=>{const s=await getStation(x.id);return{...x,station:s.name,systemId:s.systemId,region:x.region||''}});const valid=details.filter(x=>x&&!x.error);valid.sort((a,b)=>{if(a.sell==null&&b.sell==null)return 0;if(a.sell==null)return 1;if(b.sell==null)return-1;return a.sell-b.sell});state.cache.set(`all:${item.id}`,{time:Date.now(),data:valid});return valid}
async function scanMainHubs(item){const cached=state.cache.get(`main:${item.id}`);if(cached&&Date.now()-cached.time<240000)return cached.data;const rows=await pool(HUBS,5,async h=>{const orders=await fetchRegionOrders({id:h.regionId},item.id);const x=summarize(orders).find(o=>o.id===h.stationId);return x?{...x,station:h.name,region:h.region}: {id:h.stationId,station:h.name,region:h.region,sell:null,buy:null,sellVol:0,buyVol:0,sellCount:0,buyCount:0}});const valid=rows.filter(x=>x&&!x.error);state.cache.set(`main:${item.id}`,{time:Date.now(),data:valid});return valid}
function getMiningCatalog(){
  // Noms de types du SDE EVE : grades 0/II/III/IV et versions compressées.
  // Les variantes inexistantes sont ignorées lors de la résolution Fuzzwork.
  const asteroid=['Veldspar','Scordite','Pyroxeres','Plagioclase','Omber','Kernite','Jaspet','Hemorphite','Hedbergite','Gneiss','Dark Ochre','Crokite','Spodumain','Arkonor','Bistot','Mercoxit','Ducinium','Eifyrium','Mordunium','Ytirium','Bezdnacine','Rakovene','Talassonite','Griemeer','Hezorime','Kylixium','Nocxite','Ueganite','Prismaticite','Tyranite'];
  const names=new Set();
  for(const ore of asteroid){
    for(const variant of [ore,`${ore} 0-Grade`,`${ore} I-Grade`,`${ore} II-Grade`,`${ore} III-Grade`,`${ore} IV-Grade`]){
      names.add(variant); names.add(`Compressed ${variant}`); names.add(`Batch Compressed ${variant}`);
    }
  }
  const moon=[
    ['Bitumens','Brimful','Glistening'],['Coesite','Brimful','Glistening'],['Sylvite','Brimful','Glistening'],['Zeolites','Brimful','Glistening'],
    ['Scheelite','Copious','Twinkling'],['Euxenite','Copious','Twinkling'],['Cobaltite','Copious','Twinkling'],['Titanite','Copious','Twinkling'],
    ['Chromite','Lavish','Shimmering'],['Otavite','Lavish','Shimmering'],['Sperrylite','Lavish','Shimmering'],['Vanadinite','Lavish','Shimmering'],
    ['Carnotite','Replete','Glowing'],['Cinnabar','Replete','Glowing'],['Pollucite','Replete','Glowing'],['Zircon','Replete','Glowing'],
    ['Loparite','Bountiful','Shining'],['Monazite','Bountiful','Shining'],['Xenotime','Bountiful','Shining'],['Ytterbite','Bountiful','Shining']
  ];
  for(const [ore,plus,jackpot] of moon) for(const variant of [ore,`${plus} ${ore}`,`${jackpot} ${ore}`]){
    names.add(variant); names.add(`Compressed ${variant}`); names.add(`Batch Compressed ${variant}`);
  }
  return [...names];
}

function progress(){return $('resultStatus')||$('miningStatus')||{textContent:''}}

function isCompressed(name){return /^(?:Batch )?Compressed /i.test(name)}
function oreFamilies(){return [...new Set(getMiningCatalog().filter(n=>!isCompressed(n)&&!/[ -]Grade$/i.test(n)))].filter(n=>! /^(Brimful|Glistening|Copious|Twinkling|Lavish|Shimmering|Replete|Glowing|Bountiful|Shining) /i.test(n)).sort((a,b)=>a.localeCompare(b))}
function matchesFamily(name,family){const raw=name.replace(/^(?:Batch )?Compressed /i,'');return !family||raw===family||raw.startsWith(family+' ')||raw.endsWith(' '+family)}
function setupFamilies(id){$(id).insertAdjacentHTML('beforeend',oreFamilies().map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join(''))}

// Système de sécurité ESI : utiliser la valeur exacte pour classifier.
// Référence : https://developers.eveonline.com/docs/guides/system-security/
const systemSecurityCache=new Map();
const securityLabels={high:'High Sec',low:'Low Sec',null:'Null Sec',unknown:'Inconnue',empire:'High Sec + Low Sec',all:'Toutes les zones'};
function securityKind(value){
  if(typeof value!=='number'||!Number.isFinite(value)||value < -1||value > 1)return 'unknown';
  return value>=0.45?'high':value>0?'low':'null';
}
function securityDisplay(value){
  if(securityKind(value)==='unknown')return '—';
  const rounded=value>0&&value<0.05?0.1:Math.round(value*10)/10;
  return rounded.toLocaleString('fr-FR',{minimumFractionDigits:1,maximumFractionDigits:1});
}
function matchesSecurity(row,filter){
  const kind=securityKind(row.securityStatus);
  return filter==='all'||!filter||(filter==='empire'?(kind==='high'||kind==='low'):kind===filter);
}
function securityBadge(value){
  const kind=securityKind(value);
  return `<span class="security-badge sec-${kind}" title="${kind==='unknown'?'Donnée ESI indisponible':'Sécurité exacte : '+esc(value)}">${securityLabels[kind]}${kind==='unknown'?'':' · '+securityDisplay(value)}</span>`;
}
async function getSystemSecurity(systemId){
  if(!Number.isSafeInteger(systemId)||systemId<=0)return null;
  const cached=systemSecurityCache.get(systemId);
  if(cached&&cached.until>Date.now())return cached.promise;
  const entry={until:Infinity,promise:null};
  entry.promise=(async()=>{
    try{
      const response=await api(`${ESI}/universe/systems/${systemId}/?datasource=tranquility`);
      const data=await response.json();
      const value=data.security_status;
      if(securityKind(value)==='unknown'){entry.until=Date.now()+60000;return null}
      entry.until=Date.now()+60*60*1000;return value;
    }catch{entry.until=Date.now()+60000;return null}
  })();
  systemSecurityCache.set(systemId,entry);
  return entry.promise;
}
async function attachMarketSecurity(rows){
  // Les stations d'un même système partagent une seule requête, même en parallèle.
  const stations=await pool(rows,6,async row=>{
    let systemId=row.systemId;
    if(!Number.isSafeInteger(systemId)||systemId<=0){
      try{systemId=(await getStation(row.id)).systemId}catch{systemId=null}
    }
    const securityStatus=await getSystemSecurity(systemId);
    return {...row,systemId,securityStatus};
  });
  return stations.map((row,i)=>row&&!row.error?row:{...rows[i],securityStatus:null});
}
function compareNullable(a,b,descending=false){
  const x=Number.isFinite(a),y=Number.isFinite(b);
  if(!x&&!y)return 0;
  if(!x)return 1;
  if(!y)return -1;
  return descending?b-a:a-b;
}

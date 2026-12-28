async function calculateRoutes(){
 if($('routeCalculate').disabled)return;
 const name=$('routeOrigin').value.trim(),extra=$('routeDestination').value.trim();
 if(!name){$('routeStatus').textContent='Saisis ton système de départ.';return}
 $('routeCalculate').disabled=true;$('routeResults').innerHTML='';$('routeStatus').textContent='Calcul des trajets…';
 try{
  state.origin=await resolveSystem(name);$('routeOrigin').value=state.origin.name;
  try{localStorage.setItem('nem-origin-system',state.origin.name)}catch{}
  const dest=HUBS.map(h=>({name:h.name,region:h.region}));
  if(extra&&!dest.some(h=>h.name.toLowerCase()===extra.toLowerCase()))dest.push({name:extra,region:'Destination personnalisée'});
  const data=await pool(dest,4,async h=>{try{const sys=await resolveSystem(h.name);return {...h,name:sys.name,jumps:await jumpsTo(sys.id)}}catch{return {...h,jumps:null}}});
  data.sort((a,b)=>(a.jumps??Infinity)-(b.jumps??Infinity));
  $('routeResults').innerHTML=data.map(h=>`<article class="item-result route-result"><div><h3>${esc(h.name)}</h3><span class="hub-region">${esc(h.region)}</span></div><strong>${h.jumps==null?'Indisponible':h.jumps+' saut'+(h.jumps!==1?'s':'')}</strong></article>`).join('');
  $('routeStatus').textContent='Départ : '+state.origin.name+' · mémorisé dans ce navigateur.';
 }catch(e){$('routeStatus').textContent=e.message}
 finally{$('routeCalculate').disabled=false}
}
$('routeCalculate').onclick=calculateRoutes;
for(const id of ['routeOrigin','routeDestination'])$(id).addEventListener('keydown',e=>{if(e.key==='Enter')calculateRoutes()});
try{$('routeOrigin').value=localStorage.getItem('nem-origin-system')||''}catch{}

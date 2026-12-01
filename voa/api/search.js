const validCode=s=>typeof s==='string'&&/^[A-Z]{3}(,[A-Z]{3}){0,9}$/.test(s);
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s&&s>=new Date().toISOString().slice(0,10);
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const text=x=>typeof x==='string'?x:'';
const safeGoogle=s=>typeof s==='string'&&s.startsWith('https://www.google.com/travel/')?s:null;
export function params(b){
 const {slices,adults,ages,mode,type,cabin}=b;
 if(!Array.isArray(slices)||!slices.length||slices.length>6||!Array.isArray(ages)||!Number.isInteger(adults)||adults<1||adults+ages.length>9||ages.some(a=>!Number.isInteger(a)||a<0||a>17)||ages.filter(a=>a<2).length>adults)throw Error('Passageiros ou trechos inválidos.');
 if(!['single','alternatives','br','world','all'].includes(mode)||!['one','round','multi'].includes(type))throw Error('Modo inválido.');
 const explore=['br','world','all'].includes(mode);if(explore&&type==='multi')throw Error('Exploração não aceita múltiplos trechos.');
 if(slices.some((s,i)=>!validCode(s.origin)||(!explore&&!validCode(s.destination))||!validDate(s.departure_date)||(i&&s.departure_date<slices[i-1].departure_date)))throw Error('Confira aeroportos e datas.');
 if(type==='round'&&(!validDate(b.back)||b.back<slices[0].departure_date))throw Error('Confira a data de volta.');
 if(type==='multi'&&slices.length<2)throw Error('Inclua pelo menos dois trechos.');
 const p={engine:explore?'google_travel_explore':'google_flights',gl:'br',hl:'pt-br',currency:'BRL',adults:adults+ages.filter(a=>a>=12).length,children:ages.filter(a=>a>=2&&a<12).length,infants_on_lap:b.infantSeat?0:ages.filter(a=>a<2).length,infants_in_seat:b.infantSeat?ages.filter(a=>a<2).length:0,travel_class:({economy:1,premium_economy:2,business:3,first:4})[cabin]||1,type:({one:2,round:1,multi:3})[type]};
 if(type==='multi')p.multi_city_json=JSON.stringify(slices.map(s=>({departure_id:s.origin,arrival_id:s.destination,date:s.departure_date})));else{p.departure_id=slices[0].origin;p.outbound_date=slices[0].departure_date;if(type==='round')p.return_date=b.back;if(!explore)p.arrival_id=slices[0].destination;}
 if(explore){p.travel_mode=1;if(mode==='br')p.arrival_area_id='/m/015fr';}else p.sort_by=2;
 if(b.departureToken&&!explore&&type==='round'&&typeof b.departureToken==='string'&&b.departureToken.length<12000)p.departure_token=b.departureToken;
 return p;
}
export function normalize(j,b){
 const explore=['br','world','all'].includes(b.mode);
 if(explore)return (j.destinations||[]).filter(d=>num(d.flight_price)!==null&&d.destination_airport?.code&&d.country&&(b.mode==='all'||(/^(brasil|brazil)$/i.test(d.country)=== (b.mode==='br')))&&d.start_date===b.slices[0].departure_date&&(b.type!=='round'||d.end_date===b.back)).map(d=>({source:'Google Explore',price:d.flight_price,currency:'BRL',destination:d.destination_airport.code,name:d.name,country:d.country,airline:d.airline,minutes:num(d.flight_duration),stops:num(d.number_of_stops),date:d.start_date,back:d.end_date,link:safeGoogle(d.link),kind:'explore'}));
 const seen=new Set();return [...(j.best_flights||[]),...(j.other_flights||[])].filter(f=>num(f.price)!==null&&f.flights?.length).map(f=>{const segments=f.flights.map(t=>({from:t.departure_airport?.id,to:t.arrival_airport?.id,depart:t.departure_airport?.time,arrive:t.arrival_airport?.time,airline:t.airline,flight:t.flight_number,aircraft:t.airplane,legroom:t.legroom,features:t.extensions||[],overnight:t.overnight||false}));const destination=b.departureToken?segments[0].from:segments.at(-1).to;return {source:'Google Flights',price:f.price,currency:'BRL',destination,airline:segments.map(s=>s.airline).filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i).join(' / '),minutes:num(f.total_duration),stops:segments.length-1,segments,layovers:f.layovers||[],features:f.extensions||[],departureToken:f.departure_token||null,kind:'flight',partial:b.type!=='one',returnLeg:!!b.departureToken};}).filter(f=>{let k=JSON.stringify([f.price,f.segments]);if(seen.has(k))return false;seen.add(k);return true;});
}
const cache=new Map();
async function cachedFetch(url,ttl){const old=cache.get(url);if(old&&Date.now()-old.at<ttl)return old.data;let r,j;for(let i=0;i<2;i++){try{r=await fetch(url,{signal:AbortSignal.timeout(i?20000:30000)});j=await r.json();break}catch(e){if(i||e.name!=='TimeoutError')throw e}}if(j.error&&/hasn't returned any results|no results/i.test(String(j.error)))return {};if(!r.ok||j.error||j.success===false){const e=Error('Provedor recusou a consulta ou a franquia foi atingida. Verifique a conta e a chave.');e.provider=typeof j.error==='string'?j.error:'';throw e;}if(cache.size>=150)cache.delete(cache.keys().next().value);cache.set(url,{at:Date.now(),data:j});return j;}
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({error:'Use POST'});
 if(process.env.VOA_ACCESS_CODE&&String(req.headers['x-voa-code']||'').trim().toLowerCase()!==process.env.VOA_ACCESS_CODE.trim().toLowerCase())return res.status(401).json({error:'Código de acesso incorreto.'});
 let b,p;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;p=params(b);}catch(e){return res.status(400).json({error:e.message});}
 try{
 if(b.provider==='cache'){
  if(!process.env.TRAVELPAYOUTS_TOKEN)return res.status(503).json({error:'Configure TRAVELPAYOUTS_TOKEN para consultar referências.'});
  if(b.type==='multi'||b.cabin!=='economy'||b.mode==='alternatives'||b.slices[0].origin.includes(',')||b.slices[0].destination?.includes(','))return res.status(400).json({error:'Referências: use econômica, um aeroporto de origem e um destino ou explorar.'});
  const s=b.slices[0],q={origin:s.origin,departure_at:s.departure_date,one_way:String(b.type==='one'),currency:'brl',sorting:'price',limit:200,token:process.env.TRAVELPAYOUTS_TOKEN};if(b.type==='round')q.return_at=b.back;if(b.mode==='single')q.destination=s.destination;
  const j=await cachedFetch('https://api.travelpayouts.com/aviasales/v3/prices_for_dates?'+new URLSearchParams(q),3600000);
  // No country field: only use country filter if country is known in catalog, never infer from airport spelling.
  const br=new Set('SAO GRU CGH VCP RIO GIG SDU BSB CNF BHZ SSA REC FOR NAT MCZ JPA AJU FLN CWB POA IGU VIX BEL MAO SLZ THE CGR GYN PMW BPS IOS JJD NVT UDI RAO PVH RBR MCP BVB CGB MGF LDB JOI XAP CXJ PET STM JDO PNZ FEN ARU BAU PPB SJP'.split(' '));
  const world=new Set('EZE AEP BUE SCL MVD LIM BOG PTY ASU MIA MCO JFK NYC EWR FLL LAX IAH ATL DFW YYZ CUN MEX LIS MAD BCN CDG PAR LHR LON FCO ROM AMS FRA ZRH DXB DOH JNB NRT HND TYO ICN SYD'.split(' '));
  let offers=(j.data||[]).filter(d=>num(d.price)!==null&&text(d.departure_at).slice(0,10)===s.departure_date&&(b.type==='one'?!d.return_at:text(d.return_at).slice(0,10)===b.back)).filter(d=>b.mode==='br'?br.has(d.destination):b.mode==='world'?world.has(d.destination):true).map(d=>({source:'Travelpayouts • cache',kind:'cache',price:d.price,currency:'BRL',destination:d.destination_airport||d.destination,airline:d.airline,minutes:num(d.duration),stops:num(d.transfers)===null?null:Math.max(d.transfers,d.return_transfers||0),date:d.departure_at,back:d.return_at,link:typeof d.link==='string'&&d.link.startsWith('/search/')?'https://www.aviasales.com'+d.link:null}));
  return res.status(200).json({offers,note:'Referências por passageiro, não cotação do grupo. Cache de até 48h. Brasil/exterior no cache usa catálogo limitado.'});
 }
 if(!process.env.SERPAPI_KEY)return res.status(503).json({error:'Configure SERPAPI_KEY (plano Free) para consultar Google Flights e Explore.'});
 const j=await cachedFetch('https://serpapi.com/search.json?'+new URLSearchParams({...p,api_key:process.env.SERPAPI_KEY}),900000);
 return res.status(200).json({offers:normalize(j,b),note:['br','world','all'].includes(b.mode)?'Preços indicados pelo Explore para as datas selecionadas; confirme o valor para o grupo ao pesquisar um destino.':b.type==='one'?'Preços do provedor para a pesquisa; confirme na compra.':b.type==='multi'?'Preço indicado pelo provedor; detalhes apenas do trecho apresentado. Confira o roteiro completo no Google Flights.':'Preço indicado para a viagem; detalhes de ida inicialmente. Consulte a volta para confirmar a combinação.'});
 }catch(e){return res.status(502).json({error:e.name==='TimeoutError'?'Tempo limite do provedor. Tente novamente mais tarde.': 'Consulta indisponível'+(e.provider?' (provedor: '+e.provider+')':'')+'. Verifique a chave, a franquia e a disponibilidade do provedor.'});}
}

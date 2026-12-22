// Oráculo 12: TRANSICIONES ATÓMICAS. En vez de mirar el estado al final del turno, vigila cada cambio elemental (cada vez que un bloque cambia de lugar o de
// orientación) y cada frontera de decisión/notificación, con un modelo propio de lo que el reglamento permite en cualquier instante:
//  - un bloque sólo puede estar en un lugar legal para su bando y tipo (2.3, 3.1): soviéticos nunca en Irán/Pakistán, insurgentes nunca en el HQ de Turkestán,
//    DRAF nunca en la URSS, Spetsnaz sólo en el mapa o «aparte», Rumores soviéticos sólo en el mapa o en el HQ, reservas sólo con bloques del tipo/bando correcto;
//  - una orientación sólo puede ser una de las que tiene el tipo de bloque (3.1) en TODA asignación, no sólo al final del turno;
//  - los bloques eliminados van al sitio que dice 4.0/3.1: Infantería/Blindados/Spetsnaz soviéticos a «eliminados», DRAF y Rumores soviéticos a reserva/HQ,
//    bloques insurgentes a reserva; nunca se «pierde» ni se duplica un bloque (conservación por tipo y bando);
//  - en toda frontera (decisión o notificación) con tablero estable: nadie con Control/Fatiga fuera de 0..9; si los insurgentes controlan Kabul, o no queda
//    ninguno en Afganistán, o Fatiga/Control = 9, la partida ya ha terminado (4.0, «tan pronto como»);
//  - Soviéticos y insurgentes sólo conviven en un área si hay un combate pendiente en ella (8.0), salvo áreas URSS donde conviven de forma estable (3.2/4.0).
// Uso: node audit_trans.js N semilla0 salida.json   (mitad de las partidas con políticas aleatorias, mitad IA)
const fs=require('fs');
const m=require('./lib.js');const {Game,BTYPE,AREAS,AREA,ADJ,S,I,Brain,AIAgent,makeRng}=m;
const N=+process.argv[2]||40,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_trans.json';
const W=JSON.parse(fs.readFileSync(__dirname+'/weights.json','utf8'));
const F={games:0,transitions:0,boundaries:0,issues:{},ex:[],limites:[]};
const rep=(k,d,seed)=>{F.issues[k]=(F.issues[k]||0)+1;if(F.ex.length<25)F.ex.push({k,d,seed})};
const HW=new Set(JSON.parse(fs.readFileSync(__dirname+'/map.json','utf8')).highway_path);const kindOf=a=>AREA[a].kind;const SOVT=['inf','arm','spz','srum','draf'];
const MAPKIND_OK={ // lugares legales por tipo (modelo propio a partir de 2.3 y 3.1)
  side:(t)=>SOVT.includes(t)?S:I};
function legalLoc(b,loc){
  if(AREA[loc]){const k=kindOf(loc);
    if(b.side===S&&(k==='iran'||k==='pak'))return 'soviético en '+k;
    if(b.side===I&&k==='hq')return 'insurgente en el HQ de Turkestán';
    if(b.type==='draf'&&(k==='ssr'||k==='hq'))return 'DRAF en la URSS';
    if(b.type==='war'&&k==='city')return 'Fortaleza en una Ciudad (10.0 paso 6: nunca en Ciudad)';
    return null}
  if(loc==='pool')return (b.side===S&&b.type!=='draf')?'soviético no DRAF en reserva':null;
  if(loc==='elim')return b.side===I?'insurgente en «eliminados»':(b.type==='draf'||b.type==='srum')?b.type+' en «eliminados»':null;
  if(loc==='aside')return b.type==='spz'?null:'bloque no Spetsnaz «aparte»';
  return 'lugar desconocido '+loc}
function hook(g,seed){
  const count0={};for(const b of Object.values(g.blocks))count0[b.type]=(count0[b.type]||0)+1;
  const mb=g.moveBlock.bind(g);
  g.moveBlock=function(id,to){const b=g.blocks[id],from=b.loc;mb(id,to);F.transitions++;
    const e=legalLoc(b,to);if(e)rep('lugar ilegal',e+' ('+b.type+' '+from+'→'+to+') '+(process.env.DBG?new Error().stack.split('\n').slice(2,5).map(x=>x.trim().slice(0,70)).join(' < '):'')+' log:'+(g.logs.length?g.logs[g.logs.length-1].text.slice(0,70):''),seed);
    if(to==='elim'&&b.side===S&&!['inf','arm','spz'].includes(b.type))rep('destino de eliminado',b.type+' a «eliminados»',seed);
    if(to==='pool'&&b.side===S&&b.type==='srum')rep('destino de eliminado','Rumores soviético a reserva',seed)};
  const wrap=b=>{let o=b.orient;Object.defineProperty(b,'orient',{get(){return o},set(v){
    if(BTYPE[b.type].or[v]===undefined)rep('orientación inválida',b.type+' → '+v,seed);o=v},configurable:true,enumerable:true})};
  for(const b of Object.values(g.blocks))wrap(b);const nb=g.newBlock.bind(g);g.newBlock=function(...a){const b=nb(...a);wrap(b);return b};
  return count0}
function boundary(g,seed,count0,tag){
  if(g.over)return;F.boundaries++;
  const cnt={};for(const b of Object.values(g.blocks))cnt[b.type]=(cnt[b.type]||0)+1;
  for(const t in BTYPE)if(cnt[t]!==BTYPE[t].n)rep('conservación','tipo '+t+': '+cnt[t]+' de '+BTYPE[t].n,seed);
  const seen=new Set();for(const a of AREAS)for(const id of g.at[a]){if(seen.has(id))rep('duplicado','bloque '+id+' en dos sitios',seed);seen.add(id);if(g.blocks[id].loc!==a)rep('índice','at/loc desincronizados '+id,seed)}
  for(const b of Object.values(g.blocks))if(AREA[b.loc]&&!g.at[b.loc].includes(b.id))rep('índice','bloque en el mapa sin índice '+b.id,seed);
  if(!(g.control>=0&&g.control<=9&&g.fatigue>=0&&g.fatigue<=9))rep('marcadores','Control '+g.control+' Fatiga '+g.fatigue,seed);
  if(g.fatigue>=9||g.control>=9)rep('victoria','Fatiga/Control 9 sin fin de partida ('+tag+')',seed);
  const bl=a=>g.at[a].map(i=>g.blocks[i]);const sov=b=>SOVT.includes(b.type);
  const mixed=AREAS.filter(a=>bl(a).some(sov)&&bl(a).some(b=>!sov(b)));
  const k=bl('kabul');if(!mixed.length&&k.some(b=>!sov(b))&&!k.some(sov))rep('victoria','insurgentes controlan Kabul sin fin de partida ('+tag+')',seed);
  if(!mixed.length&&!AREAS.some(a=>AREA[a].country==='AF'&&bl(a).some(b=>!sov(b))))rep('victoria','sin insurgentes en Afganistán sin fin de partida ('+tag+') '+JSON.stringify(g.logs.slice(-4).map(e=>e.text)),seed);
  for(const a of mixed){if(tag==='overrun')break;if(AREA[a].kind==='ssr'||AREA[a].kind==='hq')continue;if(!g.pending.has(a)&&!(g.C&&g.C.area===a))rep('convivencia','soviéticos e insurgentes en '+a+' sin combate pendiente ('+tag+') '+JSON.stringify(g.logs.slice(-3).map(e=>e.text))+JSON.stringify([...g.pending.keys()]),seed)}
}
async function game(seed,mode){
  const sc=['standard','standard','intro','medias'][seed%4];const hc=sc==='standard'&&seed%3===0?{fatigue:seed%5,control:(seed>>2)%5}:{};
  const rng=makeRng(seed*13+5);let box=null,live=false;
  const mk=side=>mode==='ia'?new AIAgent(side,new Brain(W[side]),['easy','medium','hard'][seed%3],{rng:makeRng(seed*7+side.charCodeAt(0)),learn:false}):
    {async ask(g,q){return Math.floor(rng()*q.options.length)},async multi(g,q){const k=q.min+Math.floor(rng()*(Math.min(q.max,q.items.length)-q.min+1));return q.items.slice(0,k)},async notify(){}};
  const g=new Game({seed,scenario:sc,handicap:hc,agents:{S:mk('S'),I:mk('I')}});
  for(const side of [S,I]){const ag=g.agents[side];const oa=ag.ask.bind(ag),on=ag.notify&&ag.notify.bind(ag);
    ag.ask=async function(gg,req){if(req.kind==='turntype'){live=true;if(seed%2===0&&rng()<.6){const KS={S:['russian','ebp','spetsnaz','hearts','normative','airstrikes','pnr','landmines'],I:['warriors','warlords','identity','lion','cia','iran','pakistan','media']}[side];g.hand[side].push(g.mkCard(KS[Math.floor(rng()*KS.length)]))}}if(box&&live)boundary(g,seed,box,'decisión '+req.kind);return oa(gg,req)};
    ag.notify=async function(...x){if(box&&live)boundary(g,seed,box,(x[2]&&x[2].kind==='overrun')?'overrun':'notificación');return on?on(...x):undefined}}
  const rn=g.run.bind(g);box=hook(g,seed);
  try{await rn()}catch(e){if(e.constructor.name!=='GameEnd'&&!/fin/.test(String(e)))rep('excepción',String(e.stack).split('\n').slice(0,2).join('|'),seed)}
  F.games++}
(async()=>{F.limites=['En las partidas de semilla par se reparten cartas estratégicas adicionales al azar (60 % de los turnos) para alcanzar todas las cartas de acción y reacción','Durante la colocación inicial (start/setup) los bloques se mueven por pasos: se vigila desde la primera decisión de partida','La notificación de arrollamiento precede a la eliminación de los arrollados: en ese instante se permite la convivencia','Soviéticos e insurgentes pueden convivir de forma estable en áreas URSS (3.2) y en cualquier área con combate pendiente (8.0)','La Fortaleza sólo se prohíbe en Ciudades en cualquier momento; «no Autopista» rige en la preparación (5.0) y en la reacción de Señores de la guerra, que verifican audit_setup.js y audit_react.js; en Ginebra (paso 6) el texto sólo excluye Ciudad, Pueblo y control soviético','Los destinos de bloques eliminados se comprueban por tipo; la contabilidad de Fatiga por bajas la verifican audit_play.js y audit_oracles3.js'];
  for(let n=0;n<N;n++)await game(S0+n,n%2?'ia':'azar');
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));console.log(JSON.stringify({games:F.games,transitions:F.transitions,boundaries:F.boundaries,issues:F.issues}));
  for(const e of F.ex.slice(0,12))console.log(JSON.stringify(e));process.exit(Object.keys(F.issues).length?1:0)})();

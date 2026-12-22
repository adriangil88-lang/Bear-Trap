// Oráculo 16: RAMIFICACIÓN EXHAUSTIVA, VARIANTE 2 (decisiones de SELECCIÓN MÚLTIPLE + COLAS CON LA IA DEL JUEGO). Igual que el oráculo 15 pero (a) ramifica también las decisiones multi (elige subconjuntos: el mínimo, el máximo, los extremos y 8 al azar) y (b) en las ramas pares la cola la juega la IA real (AIAgent, 3 niveles) en vez de una política aleatoria, con lo que se llega a finales que el azar casi nunca alcanza. [Texto del oráculo 15:] RAMIFICACIÓN EXHAUSTIVA DE OPCIONES. Los demás oráculos juegan una sola línea por partida; éste toma partidas reales, elige puntos de
// decisión al azar y, en cada uno, juega HASTA EL FINAL cada una de las opciones que el motor ofrece (todas, no una muestra). Para cada rama exige:
//  (1) fidelidad: el prefijo reproduce exactamente las mismas decisiones (tipo y nº de opciones) que la línea base; si no, el motor no es determinista;
//  (2) ninguna opción ofrecida lleva a excepción, a bucle (tope de decisiones) ni a estado corrupto: ¡toda opción legal debe poder jugarse hasta el fin!;
//  (3) conservación: el nº de bloques por bando y tipo al final es el del inicio (nunca se crea ni se pierde un bloque);
//  (4) rangos: Fatiga, Control 0..9 y Ginebra ≥0; ningún bloque en lugar inexistente;
//  (5) coherencia del final con un modelo propio: «Fatiga 9» ⇒ fatiga≥9 y gana I; «Control 9» ⇒ control≥9 y gana S; «Kabul» ⇒ hay bloque I en Kabul y gana I;
//      «sin insurgentes» ⇒ ningún bloque I en Afganistán y gana S; Ginebra 7ª ⇒ ganador = quien tiene más (Control>Fatiga ⇒ S; Fatiga>Control ⇒ I; igual ⇒ nadie);
//  (6) determinismo: la misma rama jugada dos veces da el mismo resultado y el mismo registro (no hay estado oculto que la decisión no controle).
// Uso: node audit_branch.js N semilla0 salida.json [MUT]
const fs=require('fs');const m=require('./lib.js');const {Game,AREA,AREAS,Brain,AIAgent,makeRng}=m;const W=JSON.parse(fs.readFileSync(__dirname+'/weights.json','utf8'));
const N=+process.argv[2]||20,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_branch2.json',MUT=+process.argv[5]||0;
const F={partidas:0,ramas:0,opciones_distintas:0,issues:{},ex:[],kinds:{},limites:[
 'Las decisiones multi se ramifican con un máximo de 12 subconjuntos por punto (mínimo, máximo y al azar), no todos los subconjuntos posibles.',
 'Tras la rama se juega con una política aleatoria con sesgo hacia jugar cartas: no es exhaustivo en profundidad, sólo en anchura en cada punto elegido.',
 'La coherencia del final se comprueba con un modelo propio para los 5 finales de partida; el escenario introductorio usa el criterio del motor (empate ⇒ insurgente), documentado en audit_victory.js.']};
let CEN=null;const rep=(k,d,seed)=>{F.issues[k]=(F.issues[k]||0)+1;if(F.ex.length<25)F.ex.push({k,d,seed})};
const mk=seed=>{let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const cfg=seed=>({sc:['standard','intro','medias'][seed%3],hc:seed%5===0?{fatigue:2,control:1}:{}});
const hash=g=>g.logs.reduce((h,e)=>{const s=(e.text||'')+'|'+(e.side||'');for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;return h},7);
const census=g=>{const c={};for(const b of Object.values(g.blocks)){const k=b.side+b.type;c[k]=(c[k]||0)+1}return JSON.stringify(Object.entries(c).sort())};
const isAfg=a=>AREA[a]&&AREA[a].kind!=='ssr'&&AREA[a].kind!=='iran'&&AREA[a].kind!=='pak'&&AREA[a].kind!=='hq';
// una partida con prefijo fijo, rama en la decisión D (opción j) y cola aleatoria
async function play(seed,prefix,D,j,tail,useAI,msel){
  const {sc,hc}=cfg(seed);const rnd=mk(tail);let n=0;const rec=[];let desync=null;let cap=false;
  const lv=['easy','medium','hard'][seed%3];const AI={};const aiOf=r=>{const s=r.side||'S';return AI[s]||(AI[s]=new AIAgent(s,new Brain(W[s]),lv,{rng:makeRng(seed*7+s.charCodeAt(0)+tail),learn:false}))};let c0=null;const ag={async ask(g,r){if(c0===null)c0=census(g);if(++n>30000){cap=true;throw new Error('tope')}const o=r.options,i=n-1;let v;
      if(i<prefix.length){const p=prefix[i];if(p.kind!==r.kind||p.len!==o.length)desync=desync||('decisión '+i+' esperaba '+p.kind+'/'+p.len+' y salió '+r.kind+'/'+o.length);v=p.v;if(i===D&&j!==null)v=j}
      else if(useAI){v=await aiOf(r).ask(g,r)}
      else{if(r.kind==='turntype'){const q=o.findIndex(x=>x.k==='strategy');if(q>=0&&rnd()<.45)v=q}
        if(v===undefined){const q=o.findIndex(x=>x.k==='play'||x.k==='yes');if(q>=0&&rnd()<.6)v=q}
        if(v===undefined)v=Math.floor(rnd()*o.length)}
      rec.push({kind:r.kind,len:o.length,v});return v},
    async multi(g,r){if(c0===null)c0=census(g);const i=n++;let pick;
      if(i<prefix.length){const p=prefix[i];if(p.kind!=='multi'||p.len!==r.items.length)desync=desync||('decisión '+i+' esperaba multi/'+p.len+' y salió '+r.kind+'/'+r.items.length);pick=p.v;if(i===D&&msel)pick=msel}
      else{const idx=r.items.map((_,q)=>q),k=r.min+Math.floor(rnd()*(r.max-r.min+1));pick=[];for(let q=0;q<k&&idx.length;q++)pick.push(idx.splice(Math.floor(rnd()*idx.length),1)[0])}
      rec.push({kind:'multi',len:r.items.length,v:pick,min:r.min,max:Math.min(r.max,r.items.length)});return pick.map(q=>r.items[q])},
    async notify(){}};
  const g=new Game({seed,scenario:sc,handicap:hc,agents:{S:ag,I:{ask:ag.ask,multi:ag.multi,notify:ag.notify}}});let err=null;
  try{await g.run()}catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))err=String(e&&e.stack||e).split('\n').slice(0,3).join('|')}
  return {g,rec,err,cap,desync,get c0(){return c0},h:hash(g),over:g.over&&{w:g.over.winner,r:g.over.reason}}}
function final(g,seed,tag){const o=g.over;
  if(g.fatigue<0||g.fatigue>9||g.control<0||g.control>9||g.geneva<0)rep('rango','fat='+g.fatigue+' ctl='+g.control+' gin='+g.geneva+' '+tag,seed);
  for(const b of Object.values(g.blocks))if(!(AREA[b.loc]||['pool','elim','aside','hold','res'].includes(b.loc)||/^(res|box|hq|pool|elim|aside)/.test(b.loc)))rep('lugar inexistente',b.id+':'+b.loc+' '+tag,seed);
  if(!o){rep('sin final','la partida terminó sin ganador ni empate '+tag,seed);return}
  const r=o.reason,w=o.winner;
  if(/^Fatiga soviética 9/.test(r)&&!(g.fatigue>=9&&w==='I'))rep('final incoherente','Fatiga 9: '+JSON.stringify(o)+' fat='+g.fatigue+' '+tag,seed);
  else if(/^Control soviético 9/.test(r)&&!(g.control>=9&&w==='S'))rep('final incoherente','Control 9: '+JSON.stringify(o)+' ctl='+g.control+' '+tag,seed);
  else if(/controlan Kabul/.test(r)&&!(w==='I'&&Object.values(g.blocks).some(b=>b.side==='I'&&b.loc==='kabul')))rep('final incoherente','Kabul: '+JSON.stringify(o)+' '+tag,seed);
  else if(/No quedan bloques insurgentes/.test(r)&&!(w==='S'&&!Object.values(g.blocks).some(b=>b.side==='I'&&isAfg(b.loc))))rep('final incoherente','sin insurgentes: '+JSON.stringify(o)+' '+tag,seed);
  else if(/^Séptima/.test(r)){const e=g.control>g.fatigue?'S':g.fatigue>g.control?'I':null;if(w!==e)rep('final incoherente','Ginebra 7: '+JSON.stringify(o)+' esperado '+e+' '+tag,seed)}
  else if(/^Escenario introductorio/.test(r)){if(g.scenario!=='intro')rep('final incoherente','final de introductorio fuera de escenario introductorio '+tag,seed)}
  else if(!/^(Fatiga|Control|Los insurgentes|No quedan|Séptima|Escenario)/.test(r))rep('final desconocido',r+' '+tag,seed)}
(async()=>{
 for(let n=0;n<N;n++){const seed=S0+n,rp=mk(seed*5+9);
  const base=await play(seed,[],-1,null,seed*17+3);F.partidas++;
  if(base.err){rep('excepción línea base',base.err,seed);continue}
  const asks=base.rec.map((r,i)=>({i,r})).filter(x=>(x.r.kind==='multi'?x.r.max>x.r.min:x.r.len>=2));
  const B=Math.min(asks.length,6);const pick=new Set();while(pick.size<B)pick.add(asks[Math.floor(rp()*asks.length)].i);
  for(const D of [...pick].sort((a,b)=>a-b)){const pre=base.rec.slice(0,D+1),len=base.rec[D].len,kind=base.rec[D].kind;F.kinds[kind]=(F.kinds[kind]||0)+1;
   const mb=base.rec[D];let subs=null;
   if(kind==='multi'){const L=mb.len,mn=mb.min,mx=mb.max,S=new Map();const add=a=>{const s=[...new Set(a)].sort((x,y)=>x-y);if(s.length>=mn&&s.length<=mx)S.set(s.join(','),s)};
     const R=n=>Array.from({length:L},(_,i)=>i);add(R().slice(0,mn));add(R().slice(0,mx));add(R().slice(L-mx));add(R().slice(L-mn));
     for(let q=0;q<8;q++){const k=mn+Math.floor(rp()*(mx-mn+1));const idx=R();const a=[];for(let z=0;z<k;z++)a.push(idx.splice(Math.floor(rp()*idx.length),1)[0]);add(a)}
     subs=[...S.values()]}
   for(let j=0;j<(subs?subs.length:len);j++){
    let jj=j;
    const ms=subs?subs[j]:undefined;const useAI=j%2===0;const tag='seed '+seed+' decisión '+D+' ('+kind+') opción '+j+'/'+(subs?subs.length:len)+(subs?' ['+ms+']':'')+(useAI?' cola IA':' cola azar');
    const r1=await play(seed,pre,D,jj,seed*17+3+j,useAI,ms);F.ramas++;F.opciones_distintas++;
    if(r1.desync)rep('desincronización del prefijo',r1.desync+' '+tag,seed);
    if(r1.cap)rep('bucle',tag+' (más de 30000 decisiones)',seed);
    else if(r1.err)rep('excepción en rama',r1.err+' '+tag,seed);
    else{ if(MUT===1&&j===1){const k=Object.keys(r1.g.blocks)[0];delete r1.g.blocks[k]}   // mutación: se pierde un bloque
      if(MUT===3&&j===0&&r1.g.over)r1.g.over={winner:r1.g.over.winner==='S'?'I':'S',reason:r1.g.over.reason}   // mutación: ganador cambiado
      if(census(r1.g)!==r1.c0)rep('conservación de bloques',tag,seed);if(CEN&&r1.c0!==CEN)rep('censo distinto entre partidas',tag,seed);CEN=CEN||r1.c0;
      if(MUT===2&&j===0&&r1.g.fatigue>0)r1.g.fatigue=10;   // mutación: estado corrupto
      final(r1.g,seed,tag);
      const r2=await play(seed,pre,D,jj,seed*17+3+j,useAI,ms);
      if(r2.h!==r1.h||JSON.stringify(r2.over)!==JSON.stringify(r1.over)||r2.g.fatigue!==r1.g.fatigue||r2.g.control!==r1.g.control)rep('no determinista',tag,seed)}}}
 }
 fs.writeFileSync(OUT,JSON.stringify(F,null,1));console.log(JSON.stringify({partidas:F.partidas,ramas:F.ramas,issues:F.issues,kinds:Object.keys(F.kinds).length}));
 for(const e of F.ex.slice(0,10))console.log(JSON.stringify(e));process.exit(Object.keys(F.issues).length?1:0)})();

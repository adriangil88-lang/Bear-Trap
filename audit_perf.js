// Oráculo 19: RENDIMIENTO, VIVEZA Y MEMORIA (no mira reglas sino que el juego sea JUGABLE en un iPhone 14 Pro / iPad mini). Con la IA real en los 3 niveles:
//  P1 latencia: tiempo de cada decisión de la IA (p50/p99/máx por tipo de decisión) con tope de 60 ms en p99 y 600 ms en el máximo en Node (el móvil es
//     varias veces más lento: estos topes dejan margen);  P2 partida completa: duración y nº de decisiones acotados (sin bucles ni partidas eternas);
//  P3 tamaño: registro, foto de estado (snapshot) y texto de guardado con topes (para IndexedDB/localStorage y deshacer);  P4 memoria: tras recolectar basura el
//  montón no crece entre bloques de partidas (sin fugas);  P5 viveza: toda partida termina con ganador/empate dentro de un nº de turnos razonable.
// Uso: node --expose-gc audit_perf.js N semilla0 salida.json [MUT]
const fs=require('fs');const m=require('./lib.js');const {Game,Brain,AIAgent,makeRng}=m;
const N=+process.argv[2]||30,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_perf.json',MUT=+process.argv[5]||0;
const W=JSON.parse(fs.readFileSync(__dirname+'/weights.json','utf8'));
const F={partidas:0,issues:{},ex:[],lat:{},partida_ms:[],decisiones:[],logs:[],snap_kb:[],snap_ms:[],heap_mb:[],turnos:[],limites:[
 'Los tiempos son de Node en este equipo (sin GPU ni escena 3D): no sustituyen una medición en el iPhone; los topes dejan un margen de varias veces para móviles.',
 'El tiempo de dibujo de la escena 3D y del DOM no se mide aquí (lo vigilan ui_test.py y las pruebas en navegador).',
 'La memoria se mide con el montón de Node tras recolectar basura; no incluye texturas ni modelos del navegador.']};
const rep=(k,d)=>{F.issues[k]=(F.issues[k]||0)+1;if(F.ex.length<25)F.ex.push({k,d})};
const pct=(a,p)=>{if(!a.length)return 0;const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))]};
const now=()=>Number(process.hrtime.bigint())/1e6;
const gc=()=>{if(global.gc){global.gc();global.gc()}};
const LEAK=[];
(async()=>{
 for(let n=0;n<N;n++){const seed=S0+n,sc=['standard','intro','medias'][seed%3],lv=['easy','medium','hard'][seed%3];
  const mk=side=>{const a=new AIAgent(side,new Brain(W[side]),lv,{rng:makeRng(seed*7+side.charCodeAt(0)),learn:false});const o=a.ask.bind(a);let first=true;
    a.ask=async(g,r)=>{const t=now();if(MUT===1&&first&&n===2){first=false;while(now()-t<700);}   // mutación: una decisión tarda 0,7 s
      const v=await o(g,r);const d=now()-t;(F.lat[r.kind]=F.lat[r.kind]||[]).push(d);return v};return a};
  const g=new Game({seed,scenario:sc,agents:{S:mk('S'),I:mk('I')}});let dec=0;for(const s of ['S','I']){const a=g.agents[s],o=a.ask;a.ask=async(...x)=>{if(++dec>30000)throw new Error('tope de decisiones');return o(...x)}}
  const t0=now();let err=null;try{await g.run()}catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))err=String(e).slice(0,100)}const dt=now()-t0;
  F.partidas++;F.partida_ms.push(Math.round(dt));F.decisiones.push(dec);
  if(MUT===3&&n===1)for(let i=0;i<40000;i++)g.say('relleno '+i);   // mutación: registro desmesurado
  F.logs.push(g.logs.length);F.turnos.push(g.turnNo);
  if(err)rep('P2 excepción/tope',err+' seed '+seed);
  if(!g.over)rep('P5 sin final','la partida no terminó seed '+seed);
  if(g.turnNo>200)rep('P5 demasiados turnos','seed '+seed+' turno '+g.turnNo);
  if(dt>20000)rep('P2 partida lenta','seed '+seed+' '+Math.round(dt)+' ms');
  if(dec>20000)rep('P2 demasiadas decisiones','seed '+seed+' '+dec);
  if(g.logs.length>20000)rep('P3 registro enorme','seed '+seed+' '+g.logs.length+' líneas');
  const t1=now();const sn=JSON.stringify(g.snapshot().data);const sm=now()-t1;F.snap_kb.push(Math.round(sn.length/1024));F.snap_ms.push(+sm.toFixed(1));
  if(sn.length>2e6)rep('P3 foto enorme','seed '+seed+' '+Math.round(sn.length/1024)+' KB');if(sm>50)rep('P3 foto lenta','seed '+seed+' '+sm.toFixed(1)+' ms');
  if(MUT===2)LEAK.push(new Array(2e6).fill(n));   // mutación: fuga de memoria
  if((n+1)%10===0){gc();F.heap_mb.push(+(process.memoryUsage().heapUsed/1048576).toFixed(1))}
 }
 const L={};for(const k of Object.keys(F.lat)){const a=F.lat[k];L[k]={n:a.length,p50:+pct(a,.5).toFixed(2),p99:+pct(a,.99).toFixed(2),max:+Math.max(...a).toFixed(1)};
  if(L[k].p99>60)rep('P1 p99 alto',k+' p99='+L[k].p99+' ms');if(L[k].max>600)rep('P1 máximo alto',k+' máx='+L[k].max+' ms')}
 const hm=F.heap_mb;if(hm.length>=3){const base=hm[1],fin=hm[hm.length-1];if(fin-base>25)rep('P4 fuga de memoria','montón '+base+' → '+fin+' MB entre bloques de 10 partidas (checkpoints '+hm.join(', ')+')')}
 F.lat=L;fs.writeFileSync(OUT,JSON.stringify(F,null,1));
 const all=Object.values(L);const worst=all.reduce((x,y)=>y.max>x.max?y:x,{max:0});
 console.log(JSON.stringify({partidas:F.partidas,tipos_decision:all.length,lat_max_ms:worst.max,partida_p50_ms:pct(F.partida_ms,.5),partida_max_ms:Math.max(...F.partida_ms),decisiones_max:Math.max(...F.decisiones),logs_max:Math.max(...F.logs),turnos_max:Math.max(...F.turnos),snap_kb_max:Math.max(...F.snap_kb),snap_ms_max:Math.max(...F.snap_ms),heap_mb:hm,issues:F.issues}));
 for(const e of F.ex.slice(0,8))console.log(JSON.stringify(e));process.exit(Object.keys(F.issues).length?1:0)})();

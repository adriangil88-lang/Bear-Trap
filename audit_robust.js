// Oráculo 5 (tercer método): robustez, vivacidad y determinismo bajo políticas ADVERSARIAS.
// No usa reglas ni información oculta: comprueba que el juego nunca se bloquea, nunca falla y siempre es reproducible
// aunque el jugador (humano o IA) haga lo peor: primera opción, última, aleatoria, pasiva, agresiva, derrochadora.
//  - sin excepciones ni opciones vacías/ inválidas; sin etiquetas rotas (undefined/NaN/[object]); sin opciones indistinguibles
//  - el juego termina (turnos y decisiones acotados) con un fin de partida válido
//  - invariantes de estado (inv.js) al final de cada turno
//  - determinismo: misma semilla + misma política => mismo rastro y mismo final
// Uso: node audit_robust.js N semilla0 salida.json
const m=require('./lib.js');const check=require('./inv.js');const fs=require('fs');const crypto=require('crypto');
const {Game,AREA}=m;
const N=+process.argv[2]||20,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_robust.json';
const F={runs:0,asks:0,turns:0,issues:[],warn:{},policies:{},slow:[],maxAsks:0,maxTurns:0,ends:{}};
const issue=(t,msg)=>{if(F.issues.length<100)F.issues.push({tag:t,msg})};
const warn=k=>{F.warn[k]=(F.warn[k]||0)+1};
const PASSIVE=/^(done|pass|none|skip|no|cancel|decline|ok|end|stop|keep)/i,AGG=/^(move|commit|play|attack|place|activate|elim|take|yes|go)/i;
const POL={
 first:(o,r)=>0,
 last:(o,r)=>o.length-1,
 random:(o,r)=>Math.floor(r()*o.length),
 pasiva:(o,r)=>{const i=o.findIndex(x=>PASSIVE.test(String(x.k)));return i>=0?i:0},
 agresiva:(o,r)=>{const i=o.findIndex(x=>AGG.test(String(x.k)));return i>=0?i:o.length-1},
 derrochadora:(o,r)=>{const i=o.findIndex(x=>/discard|descart|swap|force/i.test(String(x.k)+String(x.label)));return i>=0?i:Math.floor(r()*o.length)},
};
function agent(pol,rng,tr,seedTag){
  const P=POL[pol];
  return {async ask(g,req){F.asks++;const o=req.options;
    if(!o.length)issue('vacío','ask sin opciones '+req.kind);
    const labs=new Set();
    for(const x of o){if(x.k===undefined)issue('opción','sin k en '+req.kind);
      const l=x.label;if(l!==undefined&&(typeof l!=='string'||!l.length||/undefined|NaN|\[object|null/.test(l)))issue('etiqueta',`etiqueta rota en ${req.kind}: ${JSON.stringify(l)}`);
      if(typeof l==='string'){if(labs.has(l))warn('etiqueta-duplicada:'+req.kind);labs.add(l)}}
    if(req.kind==='turntype')g._esc=(g._esc||0)+(o.length>1?1:0),g._tt=(g._tt||0)+1;const i=P(o,rng);tr.push(req.kind+':'+i+'/'+o.length);return i},
   async multi(g,req){const it=req.items,min=req.min,max=Math.min(req.max,it.length);const n=pol==='pasiva'?min:(pol==='agresiva'?max:min+Math.floor(rng()*(max-min+1)));
     const idx=it.map((_,i)=>i);if(pol==='last')idx.reverse();else if(pol==='random'||pol==='derrochadora')idx.sort(()=>rng()-.5);
     const ch=idx.slice(0,n).map(i=>it[i]);tr.push('multi:'+req.kind+':'+ch.length);return ch}};
}
async function play(seed,pol){
  let a=seed*7919+pol.length*104729;const rng=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};
  const tr=[];const g=new Game({seed,agents:{S:agent(pol,rng,tr),I:agent(pol,rng,tr)}});
  const orig=g.endOfTurn.bind(g);let turns=0;
  g.endOfTurn=async function(side){await orig(side);turns++;if(g.over)return;
    if(turns>800){const vol=g._tt&&g._esc>=g._tt*0.9;if(vol)warn('estancamiento-voluntario:'+pol);else issue('vivacidad',`turnos>800 seed ${seed} ${pol} (hubo turnos sin escapatoria)`);throw new Error('cap')}
    const e=check(g,'end');if(e.length){issue('invariante',`seed ${seed} ${pol} turno ${g.turnNo}: ${e.slice(0,3)}`);throw new Error('cap')}};
  const t0=Date.now();let err=null;
  const a0=F.asks;
  try{await g.run()}catch(e){if(e.message!=='cap')err=e}
  const dt=Date.now()-t0;if(dt>15000)F.slow.push({seed,pol,ms:dt});
  if(err)issue('excepción',`seed ${seed} ${pol}: ${String(err.stack).split('\n').slice(0,3).join(' | ')}`);
  else if(!g.over&&turns<=800&&!err)issue('fin',`seed ${seed} ${pol}: run() terminó sin fin de partida`);
  if(g.over){F.ends[g.over.reason]=(F.ends[g.over.reason]||0)+1;
    if(!['S','I',null,undefined].includes(g.over.winner))issue('fin','ganador inválido '+g.over.winner);
    if(g.fatigue<0||g.control<0||g.fatigue>12||g.control>16)issue('pistas',`fatiga ${g.fatigue} control ${g.control}`)}
  F.turns+=turns;F.maxTurns=Math.max(F.maxTurns,turns);F.maxAsks=Math.max(F.maxAsks,F.asks-a0);
  const h=crypto.createHash('sha1').update(tr.join(',')+JSON.stringify([g.fatigue,g.control,g.geneva,g.turnNo,g.over&&g.over.reason,g.over&&g.over.winner])).digest('hex');
  return h;
}
(async()=>{
 for(let s=S0;s<S0+N;s++)for(const pol of Object.keys(POL)){
  const h1=await play(s,pol);F.runs++;F.policies[pol]=(F.policies[pol]||0)+1;
  if(s%4===0){const h2=await play(s,pol);if(h1!==h2)issue('determinismo',`seed ${s} ${pol}: dos ejecuciones distintas`)}
 }
 fs.writeFileSync(OUT,JSON.stringify(F,null,1));
 console.log(JSON.stringify({runs:F.runs,asks:F.asks,turns:F.turns,maxTurns:F.maxTurns,maxAsks:F.maxAsks,issues:F.issues.length,slow:F.slow.length,ends:F.ends,warn:F.warn}));
})();

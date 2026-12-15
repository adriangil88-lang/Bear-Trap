// Oráculo 8 (sexto método): SECUENCIA DE JUEGO y TURNO DE ESTRATEGIA (reglamento 6.0, 6.1, 6.1.2 y texto de las cartas).
// Modelo propio y sin código del motor: quién juega cada turno, qué tipos de turno se ofrecen (Reabastecimiento nunca dos veces seguidas,
// bloqueos por Corazones y mentes / El León del Panjshir), qué cartas pueden jugarse como ACCIÓN, y la contabilidad exacta de cartas
// de un turno de estrategia (jugar → descarte; retirar → caja + nueva carta del fondo disponible al descarte).
// Uso: node audit_turns.js NPARTIDAS semilla0 salida.json
const m=require('./lib.js');const fs=require('fs');
const {Game,AREAS,AREA,S,I,Brain,AIAgent,makeRng}=m;
const N=+process.argv[2]||40,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_turns.json';
const F={partidas:0,turnos:0,issues:[],cases:{}};const issue=(t,msg)=>{if(F.issues.length<60)F.issues.push({t,msg})};const cs=k=>F.cases[k]=(F.cases[k]||0)+1;
// cartas con efecto de ACCIÓN según el texto impreso (las demás son sólo REACCIÓN)
const ACCION={S:['hearts','normative','airstrikes','spetsnaz','russian','ebp','pnr'],I:['warriors','warlords','lion','iran','pakistan']};
const SOLO_REACCION={S:['landmines'],I:['cia','media','identity']};
const STRAT={S:['landmines','airstrikes','spetsnaz','pnr','russian','hearts','normative','ebp'],I:['cia','media','iran','pakistan','warlords','warriors','lion','identity']};
const cnt=(arr,k)=>arr.filter(x=>(x.k||x)===k).length;
function rngf(seed){let a=seed*2654435761>>>0;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296}}
async function partida(seed,mode){
  const W=JSON.parse(fs.readFileSync('weights.json','utf8'));const r=rngf(seed*3);
  const sc=['standard','standard','intro','medias'][seed%4];
  const mk=side=>mode==='ia'?new AIAgent(side,new Brain(W[side]),['easy','medium','hard'][seed%3],{rng:makeRng(seed*7+side.charCodeAt(0)),learn:false}):
    {async ask(g,q){return Math.floor(r()*q.options.length)},async multi(g,q){const mx=Math.min(q.max===undefined?q.items.length:q.max,q.items.length),mn=q.min||0;return q.items.slice(0,mn+Math.floor(r()*(mx-mn+1)))},async notify(){}};
  const g=new Game({seed,scenario:sc,agents:{S:mk('S'),I:mk('I')}});g.notify=async()=>{};
  // ---- estado del modelo ----
  const M={src:{S:false,I:false},consumed:{S:false,I:false},seen:{},next:'S',lastRes:{S:false,I:false},blockedBy:{S:false,I:false},evt:[],inTurn:false};
  const tag=()=>`${sc} seed ${seed} t${g.turnNo}`;
  // 1) orden de turnos
  const opt=g.playTurn.bind(g);
  g.playTurn=async function(side){
    F.turnos++;
    if(side!==M.next)issue('orden',`${tag()}: juega ${side} pero tocaba ${M.next}`);
    M.next=side==='S'?'I':'S';M.cur=side;M.hadStrat=false;
    return opt(side)};
  // 2) tipos de turno ofrecidos y 3) turno de estrategia
  for(const side of ['S','I']){
    const ag=g.agents[side],oa=ag.ask.bind(ag);
    ag.ask=async function(gg,req){
      const ops=req.options||[];
      if(req.kind==='turntype'){
        const ks=ops.map(o=>o.k);const hasStrat=gg.hand[side].some(c=>STRAT[side].includes(c.k));
        // modelo: Reabastecimiento prohibido si el turno anterior propio fue Reabastecimiento o hay bloqueo de carta
        const bloqueado=M.lastRes[side]||gg.noResupply[side];
        if(gg.noResupply[side]){if(!M.src[side])issue('bloqueo',`${tag()}: ${side} bloqueado sin que el rival jugara Corazones y mentes / León del Panjshir (A)`);
          if(M.seen[side]===gg.turnNo-1&&false){}
          if(M.consumed[side])issue('bloqueo',`${tag()}: el bloqueo de ${side} dura más de un turno`);M.consumed[side]=true}
        else if(M.consumed[side]){M.consumed[side]=false;M.src[side]=false}
        if(ks.includes('resupply')&&M.lastRes[side])issue('reabastecimiento',`${tag()}: ${side} puede Reabastecerse dos veces seguidas`);
        if(!ks.includes('resupply')&&!bloqueado)issue('reabastecimiento',`${tag()}: ${side} no puede Reabastecerse sin motivo`);
        if(gg.noResupply[side]&&ks.includes('resupply'))issue('reabastecimiento',`${tag()}: ${side} bloqueado por carta pero se ofrece`);
        if(ks.includes('strategy')!==hasStrat)issue('estrategia',`${tag()}: turno de estrategia ofrecido=${ks.includes('strategy')} con cartas estratégicas=${hasStrat}`);
        if(!ks.includes('activation'))issue('activación',`${tag()}: no se ofrece Activación`);
        if(ks.length!==new Set(ks).size)issue('turno','opciones repetidas');
        cs('turntype '+ks.join('/'));
      }
      if(req.kind==='strat'){
        const hand=gg.hand[side].filter(c=>STRAT[side].includes(c.k)).map(c=>c.k);
        for(const o of ops){
          if(o.k==='play'&&!ACCION[side].includes(o.card))issue('estrategia',`${tag()}: se ofrece jugar como ACCIÓN la carta de reacción ${o.card}`);
          if(!hand.includes(o.card))issue('estrategia',`${tag()}: se ofrece ${o.card} que no está en la mano`)}
        for(const k of new Set(hand)){
          if(!ops.some(o=>o.k==='swap'&&o.card===k))issue('estrategia',`${tag()}: falta retirar/cambiar ${k}`);
          if(ACCION[side].includes(k)&&k!=='pnr'&&!ops.some(o=>o.k==='play'&&o.card===k))issue('estrategia',`${tag()}: falta jugar ${k} como acción`)}
        if(!hand.includes('pnr')===false&&!gg.find('arm').some(b=>AREAS.includes(b.loc))&&ops.some(o=>o.k==='play'&&o.card==='pnr'))issue('estrategia',`${tag()}: PNR sin Blindados en el mapa`);
        if(hand.includes('pnr')&&gg.find('arm').some(b=>AREAS.includes(b.loc))&&!ops.some(o=>o.k==='play'&&o.card==='pnr'))issue('estrategia',`${tag()}: PNR jugable pero no se ofrece`);
        // foto antes
        M.snap={hand:gg.hand[side].map(c=>c.k),disc:gg.disc[side].map(c=>c.k),box:gg.box[side].slice(),spool:gg.spool[side].slice(),side,ops:ops.map(o=>({...o}))};
      }
      const j=await oa(gg,req);
      if(req.kind==='strat'){M.snap.pick=ops[j]}
      if(req.kind==='strat_new'){M.snap.newk=ops[j].k;M.snap.newOpts=ops.map(o=>o.k).sort().join()}
      return j};
  }
  const osa=g.stratAction.bind(g);
  g.stratAction=async function(side,k){if(k==='hearts'){const t=side==='S'?'I':'S';M.src[t]=true;M.consumed[t]=false}return osa(side,k)};
  const ag0=g.agents[S];
  for(const sd of ['S','I']){const ag=g.agents[sd],oa=ag.ask.bind(ag);ag.ask=async function(gg,req){const j=await oa(gg,req);if(req.kind==='lion_opt'&&req.options[j].k==='a'){M.src.S=true;M.consumed.S=false}return j}}
  // contabilidad: tras el turno de estrategia
  const os=g.strategyTurn.bind(g);
  g.strategyTurn=async function(side){
    M.snap=null;const r0=await os(side);const s=M.snap;
    if(!s||!s.pick)return r0;
    const k=s.pick.card;
    if(s.pick.k==='swap'){cs('estrategia: cambio');
      const exp=[...new Set(s.spool)].sort().join();if(s.newk!==undefined&&s.newOpts!==exp)issue('estrategia',`${tag()}: cartas ofrecidas al cambiar ${s.newOpts} esperado ${exp}`);
      const nb=g.box[side];if(cnt(nb,k)!==cnt(s.box,k)+1)issue('estrategia',`${tag()}: la carta retirada ${k} no pasa a la caja`);
      if(cnt(g.hand[side],k)!==cnt(s.hand,k)-1)issue('estrategia',`${tag()}: ${k} sigue en la mano tras retirarla`);
      if(s.newk!==undefined){
        if(cnt(g.disc[side],s.newk)!==cnt(s.disc,s.newk)+1)issue('estrategia',`${tag()}: la carta nueva ${s.newk} no está en el descarte`);
        if(g.spool[side].length!==s.spool.length-1)issue('estrategia',`${tag()}: el fondo disponible no baja en 1`);
        if(g.disc[side].length!==s.disc.length+1)issue('estrategia',`${tag()}: el descarte debe crecer exactamente en 1 (${s.disc.length}→${g.disc[side].length})`)}
    }else{cs('estrategia: jugar '+k);
      const enMesa=k==='russian'&&g.russianOnTable;
      if(k!=='russian'&&cnt(g.hand[side],k)>cnt(s.hand,k)-1&&!['spetsnaz','normative','lion'].includes(k))issue('estrategia',`${tag()}: ${k} sigue en la mano tras jugarla`);
      if(!enMesa&&cnt(g.disc[side],k)<cnt(s.disc,k)+1&&!(k==='russian'))issue('estrategia',`${tag()}: ${k} jugada no está en el descarte`);
    }
    return r0};
  // 4) estado de bloqueos de Reabastecimiento: sólo pueden surgir de Corazones y mentes (S→I) o León del Panjshir A (I→S)
  const orp=g.resupplyTurn.bind(g);
  g.resupplyTurn=async function(side,o){M.lastRes[side]=true;return orp(side,o)};
  const oet=g.endOfTurn.bind(g);
  g.endOfTurn=async function(side){
    if(!M.resTurn&&false){}
    const r0=await oet(side);return r0};
  // el motor llama a playTurn → turntype: «no es Reabastecimiento» se anota con el tipo elegido
  for(const side of ['S','I']){const ag=g.agents[side],oa=ag.ask.bind(ag);
    ag.ask=async function(gg,req){const j=await oa(gg,req);if(req.kind==='turntype'){const ch=req.options[j].k;if(ch!=='resupply')M.lastRes[side]=false;else M.lastRes[side]=true;M.chosen=ch}return j}}
  // bloqueos: sólo tras jugar Corazones/León (observado por el registro)
  const osay=g.say.bind(g);
  g.say=function(t){if(g.noResupply&&(g.noResupply.S||g.noResupply.I)){const who=g.noResupply.S?'S':'I';if(!M.evt.some(e=>e===who))M.evt.push(who);
      const sayHM=/Corazones y mentes/i.test(t)||/Panjshir/i.test(t);}return osay(t)};
  let err=null;try{await g.run()}catch(e){err=e}
  if(err&&!(err.constructor&&err.constructor.name==='GameEnd'))return issue('excepción',`seed ${seed}: ${err.stack||err}`);
  F.partidas++;
}
(async()=>{
  for(let i=0;i<N;i++)await partida(S0+i,i%2?'ia':'aleatorio');
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));
  console.log(JSON.stringify({partidas:F.partidas,turnos:F.turnos,issues:F.issues.length,cases:F.cases}));
  for(const x of F.issues.slice(0,12))console.log(x.t,x.msg.slice(0,260));
  process.exit(F.issues.length?1:0);
})();

// Oráculo 23: MODELO INDEPENDIENTE DEL COMBATE (8.6 completo). Un modelo escrito aparte, sólo con el texto del reglamento (8.2, 8.5, 8.6.1–8.6.3, 3.2, 4.0),
// recibe el mismo combate que el motor (estado previo + decisiones del jugador registradas) y se comparan: ganador, orden y parada de las bajas, Rumores,
// opciones de retirada de cada bloque (conjunto exacto) y eliminación de los que no pueden retirarse, orientaciones finales, Fatiga y Control.
// Las elecciones del jugador (qué baja, a dónde retirarse) son aleatorias y se REPITEN en el modelo: sólo se juzga lo que las reglas determinan.
// Uso: node audit_combate_modelo.js N semilla [salida.json]
const {M,Game,S,I,BTYPE,AREAS,AREA,ADJ,mkAgent,scene,put,cards}=require('./cov/h.js');
const N=+process.argv[2]||2000,SEED=+process.argv[3]||1;
let st=SEED*2654435761>>>0;const rnd=()=>{st=(st+0x6D2B79F5)>>>0;let t=st;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
const ri=n=>Math.floor(rnd()*n),pick=a=>a[ri(a.length)];
const bad=[];const viol=(k,m)=>{if(bad.length<30)bad.push(k+': '+m)};
// --- datos del reglamento (no del motor) ---
const CAP={S:{difficult:1,local:2,highway:3},I:{difficult:3,local:2,highway:1}};        // 8.6.2: bloques por frontera
const IMP={draf:{mob:2,fort:5,fire:3,amb:0,dis:1}};                                        // sólo se usa el valor impreso del motor para orientaciones no especiales (verificado en cov C92)
const isAF=a=>AREA[a].country==='AF',isSSR=a=>AREA[a].kind==='ssr',isUSSR=a=>AREA[a].kind==='ssr'||AREA[a].kind==='hq';
const val=(b,how)=>{                                                                       // 8.6.1 valor de un bloque como baja
  if(b.type==='war')return 1;
  if(b.o==='amb'){if(b.type==='lash')return 1;if(BTYPE[b.type].muj)return(how&&how.diff)?3:2;return BTYPE[b.type].or.amb}
  return BTYPE[b.type].or[b.o]||0};
function border(a,b,side){const t=ADJ[a][b];if(isSSR(a)&&isSSR(b))return side==='S'?'highway':'local';return t}
(async()=>{
 let n=0,casos=0,ret=0,elimRet=0,asks=0;
 for(let it=0;it<N;it++){
  const g=scene({seed:1+it});g.notify=async()=>{};
  const areas=AREAS.filter(a=>isAF(a)&&AREA[a].kind!=='special'||isSSR(a));const front=areas.filter(a=>Object.entries(ADJ[a]).some(([x,tt])=>tt!=='impassable'&&(isUSSR(x)||AREA[x].kind==='pak'||AREA[x].kind==='iran')));const area=pick(rnd()<0.4&&front.length?front:areas);
  const att=rnd()<0.5?'S':'I',def=att==='S'?'I':'S';
  const nbs=Object.entries(ADJ[area]).filter(([x,t])=>t!=='impassable'&&isAF(x)).map(x=>x[0]);
  try{
  const T={S:['inf','arm','draf','srum','spz'],I:['lash','sun','shi','irum','art','war']};
  const ORI=t=>Object.keys(BTYPE[t].or);
  const inArea=[];
  for(const side of ['S','I']){
    if(side==='S'&&isUSSR(area)===false&&AREA[area].kind==='hq')continue;
    const k=1+ri(4);for(let i=0;i<k;i++){const t=pick(T[side]);if(t==='draf'&&isSSR(area))continue;if(t==='war'&&(side!=='I'||g.find('war').some(b=>AREA[b.loc])))continue;if(t==='spz'&&g.find('spz').some(b=>AREA[b.loc]))continue;
      try{const b=put(g,t,area,pick(ORI(t)));inArea.push(b)}catch(e){}}}
  if(!g.blocksIn(area,'S').length||!g.blocksIn(area,'I').length){continue}
  g.pending.set(area,def);
  // origen de los atacantes (8.6.2: el defensor no puede volver a donde entró el atacante)
  g.attackFrom[area]=new Set(nbs.filter(()=>rnd()<0.4));
  const C={area,att,def,imp:{S:ri(13),I:ri(13)},committed:new Set(),how:{},cimp:{},warlord:false,drafCity:false,elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,conceded:false,init:att,adjSrc:{}};
  for(const b of inArea){if(!BTYPE[b.type].rumor&&rnd()<0.55){C.committed.add(b.id);C.how[b.id]={how:'free'};if(b.type==='war')C.warlord=true}}
  // bloques comprometidos desde áreas adyacentes (Emboscada del defensor / Fuego del atacante)
  for(const x of nbs){if(rnd()<0.3){
    const side=rnd()<0.5?def:att;const t=pick(side==='S'?['inf','arm','spz']:['lash','sun','shi']);
    if(t==='spz'&&g.find('spz').some(b=>AREA[b.loc]))continue;
    const ori=side===def?'amb':'fire';if(BTYPE[t].or[ori]===undefined)continue;
    if(ori==='fire'&&ADJ[area][x]==='difficult')continue;                                   // 8.3.1.4: sólo por frontera no difícil
    try{const b=put(g,t,x,ori);C.committed.add(b.id);C.how[b.id]={how:'card',adj:true,diff:ADJ[area][x]==='difficult'};
      if(ori==='amb'&&rnd()<0.3){try{put(g,side==='S'?'lash':'inf',x)}catch(e){}}}catch(e){}}}
  // ocupantes de las áreas vecinas (control 3.2, retirada a áreas propias o ya ocupadas, SSR con insurgentes, Pueblos con soviéticos)
  for(const x of Object.keys(ADJ[area])){if(ADJ[area][x]==='impassable'||AREA[x].kind==='iran'||AREA[x].kind==='pak'||AREA[x].kind==='special'&&false)continue;if(g.blocksIn(x).length||rnd()>0.35)continue;
    const side=rnd()<0.5?'S':'I';let t2=pick(T[side].filter(q=>q!=='spz'&&q!=='war'&&!/rum/.test(q)));if(t2==='draf'&&isUSSR(x))t2='inf';if(side==='I'&&AREA[x].kind==='hq')continue;
    try{put(g,t2,x,'mob')}catch(e){}}
  g.C=C;g.elimThisCombat=new Set();
  // --- estado previo para el modelo ---
  const pre={};for(const id of Object.keys(g.blocks)){const b=g.blocks[id];if(AREA[b.loc])pre[id]={id:id,type:b.type,side:b.side,o:b.orient,loc:b.loc}}
  const at0={};for(const a of AREAS)at0[a]=g.blocksIn(a).map(b=>b.id);
  const fat0=g.fatigue!==undefined?g.fatigue:null,ctl0=g.control!==undefined?g.control:null;
  // --- registro de decisiones ---
  const AF0=new Set(g.attackFrom[area]);
  const log=[],elim=[];const eo=g.eliminate.bind(g);g.eliminate=(id,why)=>{elim.push({id:id,why});return eo(id,why)};
  const rr=side=>({async ask(gg,r){asks++;
     if(r.kind==='casualty'){const j=ri(r.options.length);log.push({k:'cas',opts:r.options.map(o=>o.block),pick:r.options[j].block});return j}
     if(r.kind==='retreat'){const j=ri(r.options.length);log.push({k:'ret',block:r.ctx&&r.ctx.block,opts:r.options.map(o=>o.area).sort(),pick:r.options[j].area});return j}
     if(r.kind==='art_swap'||r.kind==='art_lash')return 0;
     if(r.kind==='react_warlords')return r.options.findIndex(o=>o.k==='no');
     return ri(r.options.length)},async multi(gg,r){return r.items.slice(0,r.min)},async notify(){}});
  g.agents.S=rr('S');g.agents.I=rr('I');
  const conV=g.control,fatV=g.fatigue;
  const fat1=()=>({f:g.fatigue,c:g.control});const before=fat1();
  await g.resolveCombat(C);
  const after=fat1();
  // ================= MODELO =================
  const P=JSON.parse(JSON.stringify(pre));const comm=new Set([...C.committed]);
  const win=C.imp.S>C.imp.I?'S':C.imp.I>C.imp.S?'I':(C.warlord?'I':'S');const lose=win==='S'?'I':'S';const diff=Math.abs(C.imp.S-C.imp.I);
  if(C.winner!==win)viol('ganador 8.5','S='+C.imp.S+' I='+C.imp.I+' warlord='+C.warlord+': modelo '+win+' motor '+C.winner);
  // 8.6.1 Rumores del perdedor sin comprometer
  const LB=Object.values(P).filter(b=>b.side===lose&&b.loc===area);
  const rumors=LB.filter(b=>/rum/.test(b.type)&&!comm.has(b.id));
  for(const b of rumors){const e=g.blocks[b.id];if(e.loc==='hq'&&b.type==='srum'){}else if(AREA[e.loc]&&e.loc===area)viol('Rumores 8.6.1','el Rumor sin comprometer del perdedor sigue en el área')}
  // categorías y bajas
  const real=LB.filter(b=>!/rum/.test(b.type));
  const cats=[[],[],[],[],[]];
  for(const b of real){if(b.o==='dis')cats[0].push(b);else if(comm.has(b.id)&&b.o==='fort')cats[1].push(b);else if(comm.has(b.id))cats[2].push(b);else cats[4].push(b)}
  for(const id of comm){const b=P[id];if(b&&b.side===lose&&b.loc!==area)cats[3].push(b)}
  let rem=diff;const gone=new Set();const casLog=log.filter(x=>x.k==='cas');let ci=0;
  for(const cat of cats){if(rem<=0)break;let pool=cat.slice();
    while(rem>0&&pool.length){const tot=pool.reduce((s,b)=>s+val(b,C.how[b.id]),0);let p;
      if(tot<=rem){p=pool[0]}
      else{const L=casLog[ci++];if(!L){viol('Bajas 8.6.1','el modelo exige elegir baja y el motor no preguntó (rem='+rem+' pool='+pool.length+')');break}
        const ids=new Set(pool.map(b=>b.id));if(!L.opts.every(i=>ids.has(i)))viol('Bajas 8.6.1','el motor ofrece una baja fuera de la categoría vigente');
        const clases=new Set(pool.map(b=>b.type+'/'+b.o+'/'+val(b,C.how[b.id])));if(new Set(L.opts.map(i=>P[i].type+'/'+P[i].o+'/'+val(P[i],C.how[i]))).size!==clases.size)viol('Bajas 8.6.1','las opciones no recogen todas las clases distintas del conjunto: pool '+[...clases].join(';')+' opciones '+L.opts.map(i=>P[i].type+'/'+P[i].o+'/'+val(P[i],C.how[i])).join(';'));
        p=P[L.pick]}
      pool=pool.filter(x=>x!==p);rem-=val(p,C.how[p.id]);gone.add(p.id)}}
  if(ci!==casLog.length)viol('Bajas 8.6.1','el motor preguntó más bajas ('+casLog.length+') que el modelo ('+ci+')');
  const eng=elim.map(e=>e.id);const firstK=new Set(eng.slice(0,gone.size));
  if(![...gone].every(i=>firstK.has(i))||firstK.size!==gone.size)viol('Bajas 8.6.1','conjunto de bajas distinto: modelo '+[...gone].sort()+' motor '+[...firstK].sort());
  // 8.6.2 retirada
  const restantes=at0[area].filter(id=>P[id]&&P[id].side===lose&&!/rum/.test(P[id].type)&&!gone.has(id));
  const used={};const retLog=log.filter(x=>x.k==='ret');let ri2=0;const eliminadosRet=new Set();
  const occ=a=>Object.values(P).filter(b=>b.loc===a&&!gone.has(b.id)&&!eliminadosRet.has(b.id));
  const mov={};  // posición final de bloques retirados (para el recuento por área)
  for(const id of restantes){const b=P[id];
    if(b.type==='war'){eliminadosRet.add(id);continue}
    const op=[];
    for(const [nb,t] of Object.entries(ADJ[area])){
      if(t==='impassable'||!isAF(nb)&&!isSSR(nb)&&AREA[nb].kind!=='hq')continue;
      if(AREA[nb].kind==='pak'||AREA[nb].kind==='iran')continue;
      if(lose==='I'&&isUSSR(nb))continue;
      if(lose==='S'&&b.type==='draf'&&isUSSR(nb))continue;
      const o=occ(nb);if(o.some(x=>x.side===win))continue;
      const k=AREA[nb].kind;                                              // 3.2 control
      if(lose==='I'&&k==='city'&&!o.some(x=>x.side==='I'))continue;
      if(lose==='S'&&k==='town'&&!o.some(x=>x.side==='S'))continue;
      if(lose===def&&AF0.has(nb))continue;
      const key=area+'>'+nb;if((used[key]||0)>=CAP[lose][border(area,nb,lose)])continue;
      op.push(nb)}
    if(!op.length){eliminadosRet.add(id);elimRet++;if(retLog[ri2]&&retLog[ri2].block===id)viol('Retirada 8.6.2','el motor pregunta destino de un bloque sin destinos legales');continue}
    const L=retLog[ri2++];ret++;
    if(!L){viol('Retirada 8.6.2','el motor no preguntó la retirada del bloque '+id+' (destinos legales: '+op+')');break}
    if(L.block&&L.block!==id)viol('Retirada 8.6.2','orden de retirada distinto: modelo bloque '+id+' motor '+L.block);
    if(JSON.stringify(op.slice().sort())!==JSON.stringify(L.opts))viol('Retirada 8.6.2','destinos de '+id+' ('+b.type+'/'+b.o+' '+lose+') modelo '+op.sort()+' motor '+L.opts);
    used[area+'>'+L.pick]=(used[area+'>'+L.pick]||0)+1;mov[id]=L.pick;P[id].loc=L.pick;P[id].o='dis'}
  // estado final
  for(const id of restantes){const e=g.blocks[id];
    if(eliminadosRet.has(id)){if(AREA[e.loc])viol('Retirada 8.6.2','bloque sin destino sigue en el tablero')}
    else{if(e.loc!==mov[id])viol('Retirada 8.6.2','bloque '+id+' debía quedar en '+mov[id]+' y está en '+e.loc);if(e.orient!=='dis')viol('8.6.2','el bloque retirado debe quedar Desordenado')}}
  for(const b of real){if(gone.has(b.id))continue;}
  // comprometidos del perdedor desde áreas adyacentes quedan Desordenados
  for(const id of comm){const b=P[id];if(b&&b.side===lose&&b.loc!==area&&!gone.has(id)&&g.blocks[id].orient!=='dis'&&AREA[g.blocks[id].loc]&&g.blocks[id].loc!==area)viol('8.6.2','comprometido adyacente del perdedor debe quedar Desordenado')}
  // 8.6.3 ganador
  for(const id of comm){const b=pre[id];if(!b||b.side!==win)continue;const e=g.blocks[id];if(!AREA[e.loc])continue;
    let exp='mob';if(b.o==='dis')exp='dis';else if(b.loc!==area&&b.o==='amb'&&Object.values(pre).some(x=>x.loc===b.loc&&x.side===lose&&!gone.has(x.id)&&!eliminadosRet.has(x.id)&&!mov[x.id]))exp='dis';
    if(e.orient!==exp)viol('Ganador 8.6.3','bloque '+id+' ('+b.type+' '+b.o+' desde '+(b.loc===area?'el área':'adyacente')+') debía quedar '+exp+' y quedó '+e.orient)}
  // 4.0 Fatiga y Control
  const elimAll=new Set([...gone,...eliminadosRet]);
  let dF=0,dC=0;for(const id of elimAll){const b=pre[id];if(b.side==='S'&&['inf','arm','spz'].includes(b.type))dF++;if(b.type==='war')dC++}
  if(g.adjFatigue===undefined){}
  if(before.f!==undefined){if(process.env.DBG&&after.c-before.c!==dC)console.log('DBG',it,'war:',JSON.stringify(Object.values(pre).filter(b=>b.type==='war')),'area',area,'gone',[...gone],'ret',[...eliminadosRet],'elimEng',eng.map(i=>g.blocks[i].type),[...elimAll].map(i=>pre[i].type+'/'+pre[i].side),'cons',C.warlord,win,JSON.stringify(log.map(x=>x.k)));if(after.f-before.f!==dF)viol('Fatiga 4.0','modelo +'+dF+' motor +'+(after.f-before.f));if(after.c-before.c!==dC)viol('Control 4.0','modelo +'+dC+' motor +'+(after.c-before.c))}
  // el área queda controlada por un solo bando
  const fin=Object.values(g.blocks).filter(b=>b.loc===area);if(new Set(fin.map(b=>b.side)).size>1)viol('8.6.3','el área sigue con bloques de los dos bandos');
  casos++;
  }catch(e){viol('error','it='+it+' '+(e.stack||e).toString().split('\n').slice(0,2).join(' | '))}
 }
 console.log('combates modelados',casos,'de',N,'| decisiones del jugador',asks,'| retiradas verificadas',ret,'| bloques sin destino',elimRet);
 console.log(bad.length?bad.join('\n'):'0 discrepancias');
 if(process.argv[4])require('fs').writeFileSync(process.argv[4],JSON.stringify({casos,asks,ret,elimRet,discrepancias:bad}));
 process.exit(bad.length?1:0);
})();

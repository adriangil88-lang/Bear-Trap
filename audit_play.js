// Auditor de autojuego: partidas IA-vs-IA (aprendiendo) con oráculos independientes del motor.
// uso: node audit_play.js N [semilla0] [salida.json]
const m=require('./lib.js');const fs=require('fs');const check=require('./inv.js');
const {Game,Brain,AIAgent,makeRng,BTYPE,AREAS,AREA,ADJ,S,I}=m;
const N=+process.argv[2]||50,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_play.json';
const CIT=['herat','kandahar','kabul'],SSR=['ssr_west','ssr_east','ssr_uzbek','ssr_tajik'];
const afg=a=>AREA[a].country==='AF';
// ---- oráculo independiente: control de área (3.2), sin combate pendiente
function ctl(g,a){if(g.pending&&g.pending.has(a))return g.pending.get(a);const bl=g.at[a].map(i=>g.blocks[i]);const s=bl.some(b=>b.side===S),i=bl.some(b=>b.side===I);const k=AREA[a].kind;
  if(k==='city'||k==='ssr')return i?I:S;if(k==='hq')return S;if(k==='town'&&!g.dev[a])return s?S:I;return s?S:(i?I:null)}
// ---- oráculo: autopista (4.0): ciudades todas soviéticas y camino de espacios de autopista sin control insurgente hasta la URSS
function hw(g){if(!CIT.every(c=>ctl(g,c)===S))return false;
  const seen=new Set(SSR),q=[...SSR];
  while(q.length){const a=q.shift();for(const [b,t] of Object.entries(ADJ[a])){if(t!=='highway'||seen.has(b)||AREA[b].kind==='hq')continue;if(ctl(g,b)===I)continue;seen.add(b);q.push(b)}}
  return CIT.every(c=>seen.has(c))}
const F={fat:{},ctl:{},games:0,turns:0,geneva:0,decisions:0,wins:{S:0,I:0,none:0},reasons:{},issues:[],kinds:{},scen:{}};
const issue=(seed,tag,msg)=>{if(F.issues.length<200)F.issues.push({seed,tag,msg})};
function instrument(g,seed){
  // 0) libro de cuentas: toda variación de Fatiga/Control debe tener una causa de 4.0
  {const f0=g.adjFatigue.bind(g),c0=g.adjControl.bind(g);
   const okF=/^(Infantería|Blindado|Spetsnaz|Fuerza|Infantería soviética|Armor)|eliminado$|Intervención de la CIA|Medios occidentales|Reconciliación Nacional|Ginebra/;
   g.adjFatigue=(d,w)=>{const k=(w||'').replace(/^.* eliminado$/,'bloque soviético eliminado');F.fat[k]=(F.fat[k]||0)+1;
     if(!okF.test(w||''))issue(seed,'fatiga','causa no prevista: '+w);
     if(/eliminado$/.test(w||'')&&/DRAF|Fuerza/i.test(w))issue(seed,'fatiga','DRAF no debe dar fatiga');
     if(d<0&&!/Reconciliación/.test(w||''))issue(seed,'fatiga','bajada inesperada '+w);
     if(d>1&&!/Ginebra/.test(w||''))issue(seed,'fatiga','subida >1 fuera de Ginebra '+w);
     return f0(d,w)};
   g.adjControl=(d,w)=>{const k=w||'';F.ctl[k]=(F.ctl[k]||0)+1;
     if(!/Ginebra|Fortaleza del señor de la guerra|Determinación rusa/.test(w||''))issue(seed,'control','causa no prevista: '+w);
     return c0(d,w)};}
  // 1) cada decisión: opción elegida legal
  const oa=g.ask.bind(g);g.ask=async function(side,kind,opts,info){F.decisions++;F.kinds[kind]=(F.kinds[kind]||0)+1;
    if(!opts||!opts.length)issue(seed,'ask','sin opciones '+kind);const r=await oa(side,kind,opts,info);
    if(r!==undefined&&opts&&(typeof r==='number')&&(r<0||r>=opts.length))issue(seed,'ask','índice fuera de rango '+kind);return r};
  // 2) Ginebra: recálculo independiente de deltas
  const og=g.genevaTalks.bind(g);
  g.genevaTalks=async function(side){
    const f0=g.fatigue,c0=g.control,n0=g.geneva;
    // lo que hace el paso 1 (rumores) afecta a hw? no (rumores no son bloques de combate para control de SSR salvo irum). Calculamos tras el paso 1 con el estado vivo
    const exp={};
    const og1=g.adjControl.bind(g),og2=g.adjFatigue.bind(g);let dc=0,df=0,first=true;
    const res=[];g.adjControl=(d,w)=>{dc+=d;res.push(['C',d,w]);return og1(d,w)};g.adjFatigue=(d,w)=>{if(/Ginebra/.test(w||''))df+=d;return og2(d,w)};
    // calculamos oráculo justo antes del primer ajuste: hook en highwayConnected
    const oh=g.highwayConnected.bind(g);let oracle=null,snap=null;
    g.highwayConnected=function(){const r=oh();if(snap)return r;oracle=hw(g);snap={rus:g.russianOnTable&&CIT.every(c=>ctl(g,c)!==I)&&SSR.every(a=>ctl(g,a)!==I),fi:CIT.filter(c=>ctl(g,c)===I).length+(SSR.some(a=>ctl(g,a)===I)?1:0)};if(r!==oracle)issue(seed,'geneva','autopista motor='+r+' oráculo='+oracle+' turno '+g.turnNo);return r};
    // oráculo de Fatiga por ciudades/URSS controladas por insurgentes, evaluado en el momento del paso 3 (tras paso 2)
    let expF=null;const ocf=g.controlOf.bind(g);
    try{
      F.geneva++;
      const p=og(side);const r=await p;return r;
    }finally{
      g.adjControl=og1;g.adjFatigue=og2;g.highwayConnected=oh;
      if(oracle!==null){
        let expC=oracle?4:-1;
        const rus=snap.rus;
        if(rus)expC+=1;
        const fi=snap.fi;
        // Fatiga/Control no bajan de 0 y el juego acaba al llegar a 9
        const cEsp=Math.max(0,c0+(oracle?4:-1)),cEsp2=Math.max(0,cEsp+(rus?1:0));
        if(!g.over||!/Control soviético 9/.test(g.over.reason)){
          if(g.control!==cEsp2&&!(g.over&&g.over.reason.includes('Fatiga')))issue(seed,'geneva',`Control ${c0}→${g.control}, esperado ${cEsp2} (autopista=${oracle}, rusa=${rus})`);}
        if(!g.over||!/Fatiga soviética 9/.test(g.over.reason)){
          if(g.fatigue!==Math.min(9,f0+fi)&&!g.over)issue(seed,'geneva',`Fatiga ${f0}→${g.fatigue}, esperado ${f0+fi}`);}
      }
    }
  };

  // 4) oráculo de resolución de combate (8.5 y 8.6) independiente del motor
  {const orc=g.resolveCombat.bind(g);const ocv=(C,b)=>{if(b.type==='war')return 1;const T=BTYPE[b.type];
      if(b.orient==='amb'){if(b.type==='lash')return 1;if(T.muj){const o=C.how[b.id];return (o&&o.diff)?3:2}return T.or.amb}return T.or[b.orient]||0};
   const CAP={S:{difficult:1,local:2,highway:3},I:{difficult:3,local:2,highway:1}};
   g.resolveCombat=async function(C){
    F.combats=(F.combats||0)+1;
    const A=C.area,iS=C.imp.S,iI=C.imp.I,wl=C.warlord;
    const win=iS>iI?S:(iI>iS?I:(wl?I:S)),lose=win===S?I:S,diff=Math.abs(iS-iI);
    const pre={};for(const b of Object.values(g.blocks))if(b&&(b.loc===A||AREA[b.loc]))pre[b.id]={loc:b.loc,orient:b.orient,side:b.side,type:b.type};
    // categorías según 8.6.1
    const cat={};
    for(const id in pre){const b=g.blocks[id];if(b.side!==lose||BTYPE[b.type].rumor)continue;const com=C.committed.has(b.id);
      if(pre[id].loc===A){cat[id]=b.orient==='dis'?0:(com&&b.orient==='fort')?1:com?2:4}else if(com)cat[id]=3}
    const seq=[];const oel=g.eliminate.bind(g);g.eliminate=function(id,why,o){if(why==='combat'){if(id===undefined)console.log('ELIM undefined',new Error().stack.split('\n')[2]);seq.push(id)}return oel(id,why,o)};
    const f0=g.fatigue,ctl0=g.control;
    try{await orc(C)}finally{g.eliminate=oel}
    if(C.winner!==win)issue(seed,'combate','ganador '+C.winner+' esperado '+win+` (${iS}-${iI}, warlord=${wl})`);
    // casualties: prefijo hasta alcanzar la diferencia
    let cum=0,k=0;const catIds=Object.keys(cat);
    const elim=new Set(seq);const live=new Set(catIds);
    for(const id of seq){if(cum>=diff)break;if(cat[id]===undefined)continue;
      const c=cat[id];for(const o of catIds)if(cat[o]<c&&!elim.has(o)&&!(pre[o].type==='war'&&false))issue(seed,'bajas',`se eliminó cat ${c} con bloque de cat ${cat[o]} vivo`);
      // y en orden: ninguno de categoría menor eliminado después
      const pos=seq.indexOf(id);for(const o of catIds)if(cat[o]<c&&elim.has(o)&&seq.indexOf(o)>pos&&pre[o].type!=='war')issue(seed,'bajas','orden de categorías incumplido');
      cum+=ocv(C,{type:pre[id].type,orient:pre[id].orient,id:id});k++}
    // exceso: tras alcanzar la diferencia no pueden eliminarse bloques comprometidos adyacentes; si no se alcanza, todos los elegibles caen
    {const idx=(()=>{let c=0;for(let q=0;q<seq.length;q++){if(c>=diff)return q;if(cat[seq[q]]!==undefined)c+=ocv(C,{type:pre[seq[q]].type,orient:pre[seq[q]].orient,id:seq[q]});}return seq.length})();
     for(const id of seq.slice(idx))if(cat[id]===3)issue(seed,'bajas','exceso: baja adyacente tras alcanzar la diferencia '+diff);
     if(cum<diff){for(const o of catIds)if(!elim.has(o)&&pre[o].type!=='war')issue(seed,'bajas','faltan bajas: diferencia '+diff+' no alcanzada y sobrevive un elegible '+pre[o].type)}
     else{ // tras el reparto, un bloque del área eliminado debe ser la Fortaleza o no tener destino de retirada
       const used2={};for(const id in pre){const b=g.blocks[id];if(b.side!==lose||pre[id].loc!==A||elim.has(id)||BTYPE[b.type].rumor||b.loc===A)continue;const kk=A+'>'+b.loc;used2[kk]=(used2[kk]||0)+1}
       for(const id of seq.slice(idx)){if(pre[id].type==='war'||pre[id].side!==lose||pre[id].loc!==A)continue;
         for(const [nb,t] of Object.entries(ADJ[A])){if(t==='impassable')continue;const k=AREA[nb].kind;if(lose===S&&(k==='iran'||k==='pak'))continue;if(lose===I&&k==='hq')continue;
           if(k==='iran'||k==='pak'||(lose===I&&AREA[nb].country==='SU')||(lose===S&&pre[id].type==='draf'&&AREA[nb].country==='SU'))continue;
           if(g.at[nb].some(i=>g.blocks[i].side===win&&!elim.has(i)))continue;if(ctl(g,nb)===win&&!(g.pending&&g.pending.has(nb)))continue;
           if(lose===C.def&&g.attackFrom[A]&&g.attackFrom[A].has(nb))continue;
           const cp=CAP[lose][t];if(cp===undefined||(used2[A+'>'+nb]||0)>=cp)continue;
           issue(seed,'retirada','bloque eliminado por «sin retirada» teniendo destino '+nb+' libre ('+pre[id].type+')');break}}}}
    if(false){
      // si no se alcanzó la diferencia, todos los elegibles debieron eliminarse (los que se retiraron lo hicieron tras el reparto)
      const stay=catIds.filter(o=>!elim.has(o)&&cat[o]===3);if(stay.length)issue(seed,'bajas','faltan bajas: diferencia '+diff+' y quedan bloques adyacentes comprometidos vivos');}
    // los bloques adyacentes comprometidos nunca se retiran ni se eliminan después de las bajas
    // retirada: supervivientes del perdedor que estaban en el área
    const used={};
    for(const id in pre){const b=g.blocks[id];if(b.side!==lose||pre[id].loc!==A||elim.has(id)||BTYPE[b.type].rumor)continue;
      if(b.type==='war'){issue(seed,'retirada','Fortaleza superviviente');continue}
      if(b.loc===A){issue(seed,'retirada','bloque perdedor sigue en el área '+b.type);continue}
      const nb=b.loc,t=ADJ[A][nb];
      if(!t)issue(seed,'retirada','destino no adyacente');
      if(['iran','pakistan'].includes(AREA[nb].country)||/ir|pak/i.test(AREA[nb].kind)&&AREA[nb].country!=='AF'&&AREA[nb].country!=='SSR')issue(seed,'retirada','a Irán/Pakistán');
      if(lose===I&&AREA[nb].country==='SSR')issue(seed,'retirada','insurgente a la URSS');
      if(g.at[nb].some(i=>g.blocks[i].side===win&&!elim.has(i)))issue(seed,'retirada','a área con bloques enemigos');
      if(lose===C.def&&g.attackFrom[A]&&g.attackFrom[A].has(nb))issue(seed,'retirada','el defensor se retira hacia un origen del ataque');
      if(b.orient!=='dis')issue(seed,'retirada','bloque retirado no queda Desordenado');
      const key=A+'>'+nb;used[key]=(used[key]||0)+1;const cp=CAP[lose][t];if(cp!==undefined&&used[key]>cp)issue(seed,'retirada',`límite de frontera ${t} superado (${used[key]}>${cp})`);
    }
    // ganador: bloques comprometidos
    for(const id of C.committed){const b=g.blocks[id];if(!b||b.side!==win||!AREA[b.loc])continue;if(elim.has(id))continue;
      const o=C.how[id],po=pre[id]&&pre[id].orient;const adjAmb=o&&o.adj&&o.how==='card'&&g.at[b.loc].some(i=>g.blocks[i].side===lose);
      const exp=(po==='dis'||adjAmb)?'dis':'mob';if(b.orient!==exp)issue(seed,'ganador',`bloque comprometido ${b.type} queda ${b.orient}, esperado ${exp}`)}
    // Fatiga/Control por bajas
    const sovLost=seq.filter(i=>pre[i]&&['inf','arm','spz'].includes(pre[i].type)&&pre[i].side===S).length;
    const dF=g.fatigue-f0;if(!g.over&&dF!==sovLost)issue(seed,'combate',`Fatiga ${dF} por bajas, esperado ${sovLost}; seq=${JSON.stringify(seq.map(i=>[i,typeof i,g.blocks[i]&&g.blocks[i].type,g.blocks[i]&&g.blocks[i].loc,pre[i]?1:0]))} A=${A} imp=${iS}-${iI} winner=${C.winner}`);
    if(seq.some(i=>pre[i]&&pre[i].type==='war')&&!g.over){const dC=g.control-ctl0;if(dC!==1&&dC!==0)issue(seed,'combate','Control tras perder la Fortaleza '+dC)}
   };}
  // 3) fin de turno: invariantes de bloques/cartas/marcadores
  const oe=g.endOfTurn.bind(g);
  g.endOfTurn=async function(side){await oe(side);F.turns++;if(g.over)return;
    for(const e of check(g,'end'))issue(seed,'inv',e);
    if(g.fatigue<0||g.fatigue>8)issue(seed,'marcador','Fatiga '+g.fatigue);
    if(g.control<0||g.control>8)issue(seed,'marcador','Control '+g.control);
    if(g.geneva<0||g.geneva>6)issue(seed,'marcador','Ginebra '+g.geneva);
    // victoria instantánea: debería haber terminado
    if(ctl(g,'kabul')===I&&g.at.kabul.some(i=>g.blocks[i].side===I))issue(seed,'victoria','Kabul insurgente y la partida sigue');
    if(!AREAS.some(a=>afg(a)&&g.at[a].some(i=>g.blocks[i].side===I)))issue(seed,'victoria','sin insurgentes en Afganistán y sigue');
    // control: ninguna zona con bloques de ambos bandos tras el turno
    for(const a of AREAS)if(g.controlOf(a)!==ctl(g,a))issue(seed,'control','controlOf difiere en '+a);
    // conservación de cartas por bando
    for(const sd of [S,I]){const t=g.hand[sd].length+g.deck[sd].length+g.disc[sd].length+g.cdisc[sd].length+g.box[sd].length+g.spool[sd].length+(sd===S&&g.russianCard?1+g.russianExtra.length:0);
      g._ct=g._ct||{};if(g._ct[sd]===undefined)g._ct[sd]=t;else if(g._ct[sd]!==t)issue(seed,'cartas','total cartas '+sd+' '+g._ct[sd]+'→'+t);}
  };
}

if(process.env.COMBAT){(async()=>{
  const H=require('./cov/h.js');const {scene,put}=H;const NC=+process.env.COMBAT;
  const afAreas=AREAS.filter(a=>AREA[a].country==='AF'&&AREA[a].kind!=='hq');
  const SB=['inf','arm','draf','draf','draf','spz','srum'],IB=['lash','lash','sun','shi','art','war','irum'];
  const STRATS=['airstrikes','spetsnaz','normative','hearts','landmines','media','cia','warlords','pnr','fire2'];
  for(let n=0;n<NC;n++){const seed=800000+n;let a=seed*7919+3;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};const pk=l=>l[Math.floor(r()*l.length)];
    const ag=()=>({async ask(g,q){return Math.floor(r()*q.options.length)},async multi(g,q){const k=q.min+Math.floor(r()*(Math.min(q.max,q.items.length)-q.min+1));return q.items.slice().sort(()=>r()-.5).slice(0,k)},async notify(){}});
    const g=scene({seed});g.agents.S=ag();g.agents.I=ag();g.notify=async()=>{};instrument(g,seed);
    const A=pk(afAreas),nbs=Object.entries(ADJ[A]).filter(([b,t])=>t!=='impassable'&&AREA[b].kind!=='hq'&&AREA[b].country==='AF').map(x=>x[0]);
    const ors=['mob','mob','fort','amb','dis','fire'];
    const place=(t,loc)=>{try{const b=put(g,t,loc,pk(ors));if(!BTYPE[t].or||BTYPE[t].or[b.orient]===undefined&&b.orient!=='amb')b.orient='mob';if(t==='lash'&&false)b.orient='mob';
        if(b.orient==='amb'&&!(BTYPE[t].or&&BTYPE[t].or.amb!==undefined)&&t!=='lash'&&!BTYPE[t].muj)b.orient='mob';if(BTYPE[t].rumor)b.orient='mob';return b}catch(e){}};
    const ns=1+Math.floor(r()*4),ni=1+Math.floor(r()*4);
    for(let i=0;i<ns;i++)place(pk(SB),A);for(let i=0;i<ni;i++)place(pk(IB),A);
    for(const nb of nbs){if(r()<.5)for(let i=0;i<1+Math.floor(r()*3);i++)place(pk(SB),nb);if(r()<.5)for(let i=0;i<1+Math.floor(r()*3);i++)place(pk(IB),nb)}
    const mk=(l,k)=>Array.from({length:k},()=>g.mkCard(pk(l)));
    g.hand.S=[...mk(['INF','ARM','DRAF','KHAD'],3),...mk(STRATS,3)];g.hand.I=[...mk(['LASH','SUN','SHI','DEFECT'],3),...mk(STRATS,3)];
    g.deck.S=Array.from({length:40},()=>g.mkCard('INF'));g.deck.I=Array.from({length:40},()=>g.mkCard('SUN'));
    g.attackFrom={};if(nbs.length)g.attackFrom[A]=new Set([pk(nbs)]);
    const att=r()<.5?S:I;
    try{await g.combat(A,att)}catch(e){if(e.constructor.name!=='GameEnd')issue(seed,'excepción',(e.stack||e.message).split('\n').slice(0,4).join(' | '))}
  }
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));console.log(JSON.stringify({combats:F.combats,issues:F.issues.length}));console.log(F.issues.slice(0,15).map(x=>JSON.stringify(x)).join('\n'));
})();return}
(async()=>{
  const w=fs.existsSync('weights.json')?JSON.parse(fs.readFileSync('weights.json','utf8')):{S:{},I:{}};
  const bS=new Brain(w.S),bI=new Brain(w.I);
  for(let n=0;n<N;n++){
    const seed=S0+n,rng=makeRng(seed*13+5);
    const sc=['standard','standard','standard','intro','medias'][n%5];
    const lv=['easy','medium','hard'];const aS=new AIAgent(S,bS,lv[n%3],{rng,learn:true}),aI=new AIAgent(I,bI,lv[(n+1)%3],{rng,learn:true});
    const hc=sc==='standard'?[{},{control:2},{control:4},{fatigue:2},{control:6}][n%5]:{};
    const rnd=process.env.RANDOM?(()=>{let a=seed*7919+3;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};
      return {async ask(g,q){return Math.floor(r()*q.options.length)},async multi(g,q){const k=q.min+Math.floor(r()*(Math.min(q.max,q.items.length)-q.min+1));return q.items.slice().sort(()=>r()-.5).slice(0,k)}}}):null;
    const g=new Game({seed,scenario:sc,handicap:hc,agents:rnd?{S:rnd(),I:rnd()}:{S:aS,I:aI}});instrument(g,seed);
    F.scen[sc]=(F.scen[sc]||0)+1;
    try{await g.run()}catch(e){if(e.constructor.name!=='GameEnd'&&e.message!=='inv')issue(seed,'excepción',(e.stack||e.message).split('\n').slice(0,4).join(' | '))}
    F.games++;
    if(g.over){const wn=g.over.winner;F.wins[wn||'none']++;const r=g.over.reason.replace(/\(.*\)/,'').replace(/\d/g,'#');F.reasons[r]=(F.reasons[r]||0)+1;
      // oráculo fin de partida
      const rs=g.over.reason;
      if(/Séptima/.test(rs)){const exp=g.control>g.fatigue?S:(g.fatigue>g.control?I:null);if(exp!==wn)issue(seed,'final','ganador '+wn+' esperado '+exp)}
      if(/Fatiga soviética 9/.test(rs)&&g.fatigue<9)issue(seed,'final','fin por Fatiga con '+g.fatigue);
      if(/Control soviético 9/.test(rs)&&g.control<9)issue(seed,'final','fin por Control con '+g.control);
      if(/Kabul/.test(rs)&&ctl(g,'kabul')!==I)issue(seed,'final','fin por Kabul sin control insurgente');
      if(/No quedan/.test(rs)&&AREAS.some(a=>afg(a)&&g.at[a].some(i=>g.blocks[i].side===I)))issue(seed,'final','fin sin insurgentes pero quedan');
      if(sc!=='intro'&&/Séptima/.test(rs)&&g.geneva!==7)issue(seed,'final','Ginebra '+g.geneva);
    }else issue(seed,'final','la partida terminó sin g.over');
  }
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));
  console.log(JSON.stringify({games:F.games,turns:F.turns,geneva:F.geneva,decisions:F.decisions,wins:F.wins,reasons:F.reasons,issues:F.issues.length}));
  console.log(F.issues.slice(0,15).map(x=>JSON.stringify(x)).join('\n'));
})();

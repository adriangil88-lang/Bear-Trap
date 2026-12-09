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
    const f0=g.fatigue,c0=g.control,n0=g.geneva;const rus0=g.russianCard?(1+g.russianExtra.length)*((CIT.every(c=>ctl(g,c)!==I)&&SSR.every(a=>ctl(g,a)!==I))?1:0):0;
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
        const rus=rus0;
        const fi=snap.fi;
        // Fatiga/Control no bajan de 0 y el juego acaba al llegar a 9
        const cEsp2=Math.max(0,Math.min(9,c0+rus0)+(oracle?4:-1));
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

  // 5) oráculos de 8.3 (compromiso), 8.5 (impacto), 8.4 (lealtad), 8.6.4 (artillería), 8.6.5 (reposición)
  {const KIND={draf:['DRAF'],inf:['INF'],arm:['ARM'],spz:['INF','ARM'],lash:['LASH'],sun:['SUN'],shi:['SHI'],art:['SUN','SHI'],war:[]};
   const HAS=(side,ks)=>g.hand[side].some(c=>ks.includes(c.k));
   const isCity_=a=>AREA[a].kind==='city';
   // 5a) opciones de compromiso
   const oco=g.commitOptions.bind(g);
   g.commitOptions=function(C,side){const res=oco(C,side);F.commitChecks=(F.commitChecks||0)+1;
     const A=C.area,def=side===C.def,exp=new Map();const add=(id,tag)=>{if(!exp.has(id))exp.set(id,new Set());exp.get(id).add(tag)};
     for(const i of g.at[A]){const b=g.blocks[i];if(b.side!==side||BTYPE[b.type].rumor||C.committed.has(i))continue;
       if(b.type==='war'){add(i,'free');continue}
       if(def&&b.orient==='amb'){add(i,'free');continue}
       if(def&&side===S&&isCity_(A)&&b.type==='draf'&&!C.drafCity)add(i,'free');
       for(const k of KIND[b.type])if(HAS(side,[k]))add(i,'card:'+k)}
     for(const [nb,t] of Object.entries(ADJ[A])){if(t==='impassable')continue;
       for(const i of g.at[nb]){const b=g.blocks[i];if(b.side!==side||C.committed.has(i)||BTYPE[b.type].rumor)continue;
         if(def&&b.orient==='amb'&&AREA[nb].country==='AF'){for(const k of KIND[b.type])if(HAS(side,[k]))add(i,'card:'+k+'@'+nb)}
         if(!def&&b.orient==='fire'&&t!=='difficult')add(i,'free@'+nb)}}
     const got=new Map();for(const o of res)for(const i of o.blocks){if(!got.has(i))got.set(i,new Set());got.get(i).add((o.how==='free'?'free':'card:'+o.card)+(o.adj?'@'+o.from:''))}
     // un bloque con opción gratuita en el área no necesita además opción por carta
     for(const [i,set] of exp){const b=g.blocks[i];if(set.has('free')&&(b.type==='war'||(def&&b.orient==='amb'))){for(const x of [...set])if(x.startsWith('card:')&&!x.includes('@'))set.delete(x)}}
     const ids=new Set([...exp.keys(),...got.keys()]);
     for(const i of ids){const a=[...(exp.get(i)||[])].sort().join(','),b=[...(got.get(i)||[])].sort().join(',');
       if(a!==b)issue(seed,'compromiso',`bloque ${g.blocks[i].type}/${g.blocks[i].orient} en ${g.blocks[i].loc}: esperado [${a}] motor [${b}]`)}
     return res};
   if(process.env.DBGSEED&&+process.env.DBGSEED===seed){const ocb=g.commitBlock.bind(g);g.commitBlock=async function(C,side,o){const b=g.blocks[o.block];console.log('COMMIT',b.type,b.orient,o.how,'ambL',JSON.stringify(C.ambL),'imp',JSON.stringify(C.imp));await ocb(C,side,o);console.log(' ->','ambL',JSON.stringify(C.ambL),'imp',JSON.stringify(C.imp),'cm',C.committed.has(b.id))}}
   // 5b) iniciativa
   const oin=g.initiative.bind(g);g.initiative=function(C){const r=oin(C);const e=C.imp.S<C.imp.I?S:C.imp.I<C.imp.S?I:(C.warlord?S:I);if(r!==e)issue(seed,'iniciativa',`motor ${r} esperado ${e} (${C.imp.S}-${C.imp.I})`);return r};
   // 5c) valor de impacto independiente
   const val=(C,b)=>{const T=BTYPE[b.type].or;if(b.loc!==C.area&&b.orient==='amb'&&BTYPE[b.type].muj)return ADJ[b.loc][C.area]==='difficult'?3:2;
     if(b.type==='war')return 1;return T[b.orient]};
   const oca=g.resolveCombat.bind(g);
   const orc2=g.resolveCombat;
   g.resolveCombat=async function(C){
     for(const sd of [S,I]){let tot=0,la=0;for(const id of C.committed){const b=g.blocks[id];if(!b||b.side!==sd)continue;if(b.type==='lash'&&b.orient==='amb'){la++;continue}tot+=val(C,b)}
       if(process.env.DBG&&tot!==C.imp[sd])console.log('DBG',seed,[...C.committed].map(i=>g.blocks[i].type+'/'+g.blocks[i].orient+'@'+g.blocks[i].loc+' cimp='+C.cimp[i]+' how='+(C.how[i]&&C.how[i].how)));
       tot+=Math.floor(la/2)*3+(la%2)+(C.extraWar&&C.extraWar[sd]||0);
       if(tot!==C.imp[sd])issue(seed,'impacto',`${sd}: motor ${C.imp[sd]} esperado ${tot} (comprometidos ${[...C.committed].filter(i=>g.blocks[i]&&g.blocks[i].side===sd).map(i=>g.blocks[i].type+'/'+g.blocks[i].orient+'@'+g.blocks[i].loc).join(' ')})`)}
     return orc2(C)};
   // Guerreros de Dios: guarda el impacto que se suma al quitar el muyahidín
   const opw=g.playWarriors.bind(g);g.playWarriors=async function(C){const before=new Set(C.committed);const vals={};for(const id of before){const b=g.blocks[id];if(b&&b.side===I&&BTYPE[b.type].muj)vals[id]=val(C,b)}
     await opw(C);for(const id of before)if(!C.committed.has(id)&&vals[id]!==undefined){C.extraWar=C.extraWar||{S:0,I:0};C.extraWar.I+=2*vals[id]}};
   // 5d) desafío de lealtad
   const olo=g.loyalty.bind(g);
   g.loyalty=async function(C,side,b){const opp=side===S?I:S;F.loyalty=F.loyalty||{asked:0,succ:0,fail:0,cancel:0};
     const lcK=opp===S?'KHAD':'DEFECT';const had=g.hand[opp].some(c=>c.k===lcK);
     const target=opp===S?['lash','sun','shi'].includes(b.type):['draf','inf'].includes(b.type);
     const capBefore=KIND[b.type].length&&g.hand[side].some(c=>KIND[b.type].includes(c.k));
     const russ0=g.cdisc.S.filter(c=>c.k==='russian').length,def0=g.cdisc.I.filter(c=>c.k==='DEFECT').length,kh0=g.cdisc.S.filter(c=>c.k==='KHAD').length;
     const btype=b.type,borient=b.orient,poolDraf=g.pool(S,['draf']).length,poolMuj=g.pool(I,['sun','shi']).length;
     const nCommit0=C.committed.size;const lp0=g._lp||0;const russHad=opp===I&&g.hand.S.some(c=>c.k==='russian');g._rqs=g._rqs||[];const rl0=g._rqs.length;
     const ret=await olo(C,side,b);
     const played=(opp===S?g.cdisc.S.filter(c=>c.k==='KHAD').length-kh0:g.cdisc.I.filter(c=>c.k==='DEFECT').length-def0)>0;
     if(!had||!target){if(!ret)issue(seed,'lealtad','desafío sin carta o contra blanco no válido ('+btype+')');return ret}
     if(!played){if(!ret)issue(seed,'lealtad','falló sin jugarse la carta');return ret}
     F.loyalty.asked++;
     const cancel=opp===I&&g.cdisc.S.filter(c=>c.k==='russian').length>russ0;
     const nestedNow=(g._lp||0)>lp0;
     if(!nestedNow&&opp===I){const rq=g._rqs[rl0];if(russHad&&!rq)issue(seed,'lealtad','no se ofrece Determinación rusa teniéndola');if(!russHad&&rq)issue(seed,'lealtad','se ofrece Determinación rusa sin tenerla');if(rq&&(rq.play!==cancel))issue(seed,'lealtad','Determinación rusa: elegido '+rq.play+' efecto '+cancel)}
g._lp=(g._lp||0)+1;const succ=!cancel&&!capBefore;
     if(cancel)F.loyalty.cancel++;
     if(!nestedNow&&ret===succ)issue(seed,'lealtad',`resultado motor=${ret?'falla':'éxito'} esperado=${succ?'éxito':'falla'} (${btype}, cancela=${cancel}, puede revelar=${!!capBefore})`);
     const nested=nestedNow;if(succ){F.loyalty.succ++;
       if(C.committed.has(b.id)&&!(g.blocks[b.id].orient==='dis'&&C.how[b.id]&&C.how[b.id].how==='free'&&C.how[b.id].from===C.area&&nested))issue(seed,'lealtad',`bloque desafiado sigue comprometido (${btype}/${borient}, ret=${ret}, cancel=${cancel}, cap=${!!capBefore}, opp=${opp}, nivel=${C.lvl||0}, loc=${g.blocks[b.id].loc})`);
       const nb=b; if(opp===S){if(!nested&&g.blocks[b.id]&&AREA[g.blocks[b.id].loc])issue(seed,'lealtad','bloque insurgente desafiado no eliminado '+btype+'/'+borient+' loc='+g.blocks[b.id].loc+' area='+C.area);
         const dr=[...C.committed].filter(i=>g.blocks[i].type==='draf'&&g.blocks[i].orient==='dis'&&g.blocks[i].side===S);
         const want=poolDraf>0&&!(AREA[C.area].kind==='ssr');if(want&&!dr.length&&!nested)issue(seed,'lealtad','falta DRAF desordenado comprometido');if(!want&&dr.some(i=>g.blocks[i].loc===C.area&&!C.how[i]))0}
       else{if(btype==='draf'&&g.blocks[b.id]&&AREA[g.blocks[b.id].loc]&&!nested)issue(seed,'lealtad','DRAF desafiado no eliminado');
         if(btype==='inf'&&!nested&&(g.blocks[b.id].orient!=='dis'||g.blocks[b.id].loc==='pool'))issue(seed,'lealtad','infantería desafiada no queda desordenada');
         if(poolMuj>0&&!nested&&![...C.committed].some(i=>BTYPE[g.blocks[i].type].muj&&g.blocks[i].orient==='dis'&&g.blocks[i].side===I))issue(seed,'lealtad','falta muyahidín desordenado comprometido')}
     }else{F.loyalty.fail++;if(C.committed.size<nCommit0&&!cancel&&ret)issue(seed,'lealtad','falla pero se descomprometió')}
     return ret};
   // 5e) reposición (8.6.5) y desertores retirados
   {const played={S:0,I:0},elim={S:0,I:0};let infE=0,def=0;
    const odc=g.discardCard.bind(g);g.discardCard=function(side,card,temp){if(temp&&g.C)played[side]++;return odc(side,card,temp)};
    const oel2=g.eliminate.bind(g);g.eliminate=function(id,why,o){const b=g.blocks[id];if(g.C&&b&&AREA[b.loc]&&!BTYPE[b.type].rumor){elim[b.side]++;if(b.side===S&&b.type==='inf')infE++}return oel2(id,why,o)};
    const oc=g.combat.bind(g);g.combat=async function(area,att){played.S=played.I=elim.S=elim.I=0;infE=0;return oc(area,att)};
    const oa2=g.ask.bind(g);g.ask=async function(side,kind,opts,info){
      if(kind==='combat_draw'){const exp=played[side]+elim[side];if(info.max!==exp)issue(seed,'reposición',`${side}: máximo ${info.max} esperado ${exp} (cartas ${played[side]}+bajas ${elim[side]})`);
        if(opts.length!==exp+1)issue(seed,'reposición','opciones '+opts.length)}
      if(kind==='react_russian'){const _r=await oa2(side,kind,opts,info);(g._rqs=g._rqs||[]).push({play:opts[_r].k==='play'});return _r}
      if(kind==='art_swap'){F.art=(F.art||0)+1;const lashN=g.blocksIn(info.area,I).filter(b=>b.type==='lash').length;if(!lashN||!g.pool(I,['art']).length)issue(seed,'artillería','se ofrece sin Lashkar o sin Artillería disponible')}
      return oa2(side,kind,opts,info)};
    const oce=g.combatEnd.bind(g);g.combatEnd=async function(C,o){const d0=g.cdisc.I.filter(c=>c.k==='DEFECT').length;const bx0=g.box.I.filter(k=>k==='DEFECT').length;const inf=infE;
      await oce(C,o);const bx1=g.box.I.filter(k=>k==='DEFECT').length;const exp=Math.min(inf,d0);if(bx1-bx0!==exp)issue(seed,'desertores',`retiradas ${bx1-bx0} esperadas ${exp} (infantería eliminada ${inf}, jugadas ${d0})`)};
    // artillería: efecto de la sustitución
    const oas=g.combatEnd;}
  }
  require('./audit_oracles2.js')(g,seed,F,issue,ctl);
  require('./audit_oracles3.js')(g,seed,F,issue,ctl);
  // 3) fin de turno: invariantes de bloques/cartas/marcadores
  const oe=g.endOfTurn.bind(g);
  g.endOfTurn=async function(side){await oe(side);F.turns++;if(g.over)return;
    for(const e of check(g,'end'))issue(seed,'inv',e);
    if(g.fatigue<0||g.fatigue>8)issue(seed,'marcador','Fatiga '+g.fatigue);
    if(g.control<0||g.control>8)issue(seed,'marcador','Control '+g.control);
    if(g.geneva<0||g.geneva>6)issue(seed,'marcador','Ginebra '+g.geneva);
    // victoria instantánea: debería haber terminado
    if(!g._fuzz&&ctl(g,'kabul')===I&&g.at.kabul.some(i=>g.blocks[i].side===I))issue(seed,'victoria','Kabul insurgente y la partida sigue');
    if(!g._fuzz&&!AREAS.some(a=>afg(a)&&g.at[a].some(i=>g.blocks[i].side===I)))issue(seed,'victoria','sin insurgentes en Afganistán y sigue');
    // control: ninguna zona con bloques de ambos bandos tras el turno
    for(const a of AREAS)if(g.controlOf(a)!==ctl(g,a))issue(seed,'control','controlOf difiere en '+a);
    // conservación de cartas por bando
    for(const sd of [S,I]){const t=g.hand[sd].length+g.deck[sd].length+g.disc[sd].length+g.cdisc[sd].length+g.box[sd].length+g.spool[sd].length+(sd===S&&g.russianCard?1+g.russianExtra.length:0);
      g._ct=g._ct||{};if(g._ct[sd]===undefined)g._ct[sd]=t;else if(g._ct[sd]!==t)issue(seed,'cartas','total cartas '+sd+' '+g._ct[sd]+'→'+t);}
  };
}


// ---- fuzzers de escena: FUZZ=geneva|cards|move FN=N  (tablero aleatorio + agentes aleatorios + los mismos oráculos)
if(process.env.FUZZ){(async()=>{
  const H=require('./cov/h.js');const {scene,put}=H;const NC=+process.env.FN||1000,mode=process.env.FUZZ;
  const afAreas=AREAS.filter(a=>AREA[a].country==='AF');
  const STR_S=['landmines','airstrikes','spetsnaz','pnr','russian','hearts','normative','ebp'],STR_I=['cia','media','iran','pakistan','warlords','warriors','lion','identity'];
  const SB=['inf','arm','draf','draf','draf','spz','srum'],IB=['lash','lash','sun','shi','art','war','irum'];
  for(let n=0;n<NC;n++){const seed=900000+n;let a=seed*7919+3;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};const pk=l=>l[Math.floor(r()*l.length)];
    const ag=()=>({async ask(g,q){if(q.kind==='move_step'&&r()<.75){const i=q.options.findIndex(o=>o.mode==='overrun');if(i>=0)return i}return Math.floor(r()*q.options.length)},async multi(g,q){if(q.kind==='act_group'&&r()<.7)return q.items.slice(0,q.max);const k=q.min+Math.floor(r()*(Math.min(q.max,q.items.length)-q.min+1));return q.items.slice().sort(()=>r()-.5).slice(0,k)},async notify(){}});
    const g=scene({seed});g._fuzz=true;g.agents.S=ag();g.agents.I=ag();g.notify=async()=>{};instrument(g,seed);
    const ors=['mob','mob','fort','amb','dis','fire'];
    const place=(t,loc)=>{try{const b=put(g,t,loc,pk(ors));if(!BTYPE[t].or||(BTYPE[t].or[b.orient]===undefined&&b.orient!=='amb'))b.orient='mob';
        if(b.orient==='amb'&&!(BTYPE[t].or&&BTYPE[t].or.amb!==undefined)&&t!=='lash'&&!BTYPE[t].muj)b.orient='mob';if(BTYPE[t].rumor)b.orient='mob';return b}catch(e){}};
    const nS=Math.floor(r()*14),nI=Math.floor(r()*14);
    for(let i=0;i<nS;i++){const t=pk(SB);const loc=r()<.12?pk(['hq','ssr_west','ssr_east','ssr_uzbek','ssr_tajik']):(r()<.3?pk(['herat','kandahar','kabul']):pk(afAreas));if(t==='draf'&&(loc==='hq'||AREA[loc].kind==='ssr'))continue;place(t,loc)}
    for(let i=0;i<nI;i++){const t=pk(IB);const loc=r()<.1?pk(['iran','balochistan','waziristan','ssr_west','ssr_east']):pk(afAreas);if(AREA[loc].kind==='city'&&r()<.6)continue;place(t,loc)}
    for(const b of Object.values(g.blocks)){if(b.side===S&&b.loc==='pool'&&(b.type==='inf'||b.type==='arm'))g.moveBlock(b.id,'elim');if(b.type==='srum'&&b.loc==='pool')g.moveBlock(b.id,'hq')}
    for(const t of ['town']){for(const a of AREAS)if(AREA[a].kind==='town'&&r()<.25)g.dev[a]=true}
    const mk=(l,k)=>Array.from({length:k},()=>g.mkCard(pk(l)));
    const CS=['INF','ARM','DRAF','KHAD'],CI=['LASH','SUN','SHI','DEFECT'];
    g.hand.S=[...mk(CS,Math.floor(r()*5)),...mk(STR_S,Math.floor(r()*4))];g.hand.I=[...mk(CI,Math.floor(r()*5)),...mk(STR_I,Math.floor(r()*4))];
    const dn=()=>Math.floor(r()*12);g.deck.S=Array.from({length:dn()},()=>g.mkCard('INF'));g.deck.I=Array.from({length:dn()},()=>g.mkCard('SUN'));
    g.disc.S=mk(CS.concat(STR_S),Math.floor(r()*8));g.disc.I=mk(CI.concat(STR_I),Math.floor(r()*8));
    g.spool.S=[];for(const k of STR_S)if(r()<.6)g.spool.S.push(k,k);g.spool.I=STR_I.filter(()=>r()<.7);
    g.fatigue=Math.floor(r()*8);g.control=Math.floor(r()*8);g.geneva=Math.floor(r()*5);g.gcount={S:2,I:2};
    if(r()<.4){g.russianCard=g.mkCard('russian');g.russianOnTable=true;if(r()<.2)g.russianExtra=[g.mkCard('russian')]}
    let side=r()<.5?S:I;
    if(mode==='move'&&r()<.7){ // montaje de arrollamiento: grupo grande junto a 1-2 enemigos
      side=r()<.5?S:I;const A=pk(afAreas);const nbs=Object.keys(ADJ[A]).filter(x=>ADJ[A][x]!=='impassable'&&AREA[x].kind!=='hq'&&(side===I?(AREA[x].kind!=='iran'&&AREA[x].kind!=='pak'):true));
      if(nbs.length){const B=pk(nbs);const mine=side===S?(r()<.4?['arm']:['inf','arm','draf','srum']):(r()<.4?['lash','irum']:['lash','sun','shi','irum']);const theirs=side===S?['lash','sun','shi','irum']:['inf','arm','draf','srum'];
        const k=3+Math.floor(r()*7);for(let i=0;i<k;i++){const t=pk(mine);if(t==='draf'&&AREA[A].kind==='ssr')continue;place(t,A);}
        const e=1+Math.floor(r()*2);for(let i=0;i<e;i++){const t=pk(theirs);if(t==='draf'&&AREA[B].kind==='ssr')continue;place(t,B)}
        for(const b of g.blocksIn(A,side))if(b.orient==='dis'&&r()<.8)b.orient='mob'}}
    try{
      if(mode==='geneva')await g.genevaTalks(side);
      else if(mode==='cards'){const ks=side===S?STR_S:STR_I;const k=pk(ks.filter(x=>!['landmines','cia','media','identity'].includes(x)));
        {const cd=g.mkCard(k);g.hand[side].push(cd);g.hand[side].splice(g.hand[side].indexOf(cd),1);g.disc[side].push(cd)}if(k==='pnr'&&!g.stratPlayable(side,'pnr'))continue;await g.stratAction(side,k);await g.endOfTurn(side)}
      else{g.rsUsed={S:false,I:false};g.noResupply={S:false,I:false};g.activeTurn=side;g.resetTurnState();g.noEnterSov=r()<.15;
        await g.activationTurn(side,{type:pk(['urgent','essential','restricted','major'])});await g.endOfTurn(side)}
    }catch(e){if(e.constructor.name!=='GameEnd')issue(seed,'excepción',(e.stack||e.message).split('\n').slice(0,4).join(' | '))}
    F.games++;
  }
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));console.log(JSON.stringify({fuzz:mode,runs:F.games,issues:F.issues.length}));console.log(F.issues.slice(0,15).map(x=>JSON.stringify(x)).join('\n'));
})();return}
if(process.env.COMBAT){(async()=>{
  const H=require('./cov/h.js');const {scene,put}=H;const NC=+process.env.COMBAT;
  const afAreas=AREAS.filter(a=>AREA[a].country==='AF'&&AREA[a].kind!=='hq');
  const SB=['inf','arm','draf','draf','draf','spz','srum'],IB=['lash','lash','lash','sun','shi','art','war','irum'];
  const STRATS=['airstrikes','spetsnaz','normative','hearts','landmines','media','cia','warlords','pnr','russian','warriors','identity','warriors','spetsnaz'];
  for(let n=0;n<NC;n++){const seed=800000+n;let a=seed*7919+3;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};const pk=l=>l[Math.floor(r()*l.length)];
    const ag=()=>({async ask(g,q){return Math.floor(r()*q.options.length)},async multi(g,q){const k=q.min+Math.floor(r()*(Math.min(q.max,q.items.length)-q.min+1));return q.items.slice().sort(()=>r()-.5).slice(0,k)},async notify(){}});
    const g=scene({seed});g.agents.S=ag();g.agents.I=ag();g.notify=async()=>{};instrument(g,seed);
    const A=process.env.CAREA||pk(afAreas),nbs=Object.entries(ADJ[A]).filter(([b,t])=>(process.env.CAREA?true:t!=='impassable')&&AREA[b].kind!=='hq'&&(process.env.CAREA?true:AREA[b].country==='AF')).map(x=>x[0]);
    const ors=['mob','mob','fort','amb','dis','fire'];
    const place=(t,loc)=>{try{const b=put(g,t,loc,pk(ors));if(!BTYPE[t].or||BTYPE[t].or[b.orient]===undefined&&b.orient!=='amb')b.orient='mob';if(t==='lash'&&false)b.orient='mob';
        if(b.orient==='amb'&&!(BTYPE[t].or&&BTYPE[t].or.amb!==undefined)&&t!=='lash'&&!BTYPE[t].muj)b.orient='mob';if(BTYPE[t].rumor)b.orient='mob';return b}catch(e){}};
    const ns=1+Math.floor(r()*4),ni=1+Math.floor(r()*4);
    for(let i=0;i<ns;i++)place(pk(SB),A);for(let i=0;i<ni;i++)place(pk(IB),A);
    for(const nb of nbs){if(r()<.5)for(let i=0;i<1+Math.floor(r()*3);i++)place(pk(SB),nb);if(r()<.5)for(let i=0;i<1+Math.floor(r()*3);i++)place(pk(IB),nb)}
    const mk=(l,k)=>Array.from({length:k},()=>g.mkCard(pk(l)));
    g.hand.S=[...mk(['INF','ARM','DRAF','KHAD','KHAD'],3),...mk(STRATS,3)];g.hand.I=[...mk(['LASH','SUN','SHI','DEFECT','DEFECT','LASH'],4),...mk(STRATS,3)];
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

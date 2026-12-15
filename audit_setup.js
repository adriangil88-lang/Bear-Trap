// Oráculo 7 (quinto método): PREPARACIÓN DE LA PARTIDA y CONSERVACIÓN DE COMPONENTES (reglamento 5.0–5.2, Playbook: handicap,
// Escenario introductorio e In Medias Res) y 2.0 (componentes: 115 cartas, 63 bloques).
// Tras ejecutar setup() con decisiones aleatorias de ambos bandos, el estado completo se compara con un modelo propio escrito
// desde el texto (cantidades de cartas por tipo, manos, mazos, cartas retiradas, bloques por zona/orientación, marcadores).
// Después se juegan varios turnos y se comprueba la CONSERVACIÓN: cada carta y cada bloque está exactamente en un sitio, siempre.
// Uso: node audit_setup.js NSEMILLAS semilla0 salida.json
const m=require('./lib.js');const fs=require('fs');
const {Game,AREAS,AREA,ADJ,S,I}=m;
const N=+process.argv[2]||300,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_setup.json';
const F={runs:0,issues:[],cases:{}};const issue=(t,msg)=>{if(F.issues.length<80)F.issues.push({t,msg})};const cs=k=>F.cases[k]=(F.cases[k]||0)+1;
const SSTRAT=['landmines','airstrikes','spetsnaz','pnr','russian','hearts','normative','ebp'],ISTRAT=['cia','media','iran','pakistan','warlords','warriors','lion','identity'];
const SSTART=['airstrikes','spetsnaz','normative','hearts'],ISTART=['lion','warriors','identity','warlords'];
const SOVT=['inf','arm','spz','srum','draf'];const sov=b=>SOVT.includes(b.type);
const kind=a=>AREA[a].kind;
// áreas con frontera de autopista (derivado de las aristas, no de la lista del motor)
const HW=new Set();for(const a of AREAS)for(const [b,t] of Object.entries(ADJ[a]))if(t==='highway'){HW.add(a);HW.add(b)}
const isAfg=a=>!['ssr','hq','iran','pak'].includes(kind(a))&&AREA[a].country==='AF';
const CITY=['herat','kandahar','kabul'],SSR=['ssr_west','ssr_east','ssr_uzbek','ssr_tajik'];
const count=(arr,f)=>{const o={};for(const x of arr){const k=f(x);o[k]=(o[k]||0)+1}return o};
const eqn=(a,b)=>JSON.stringify(Object.entries(a).sort())===JSON.stringify(Object.entries(b).sort());
function rngf(seed){let a=seed*2654435761>>>0;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296}}
const mkAg=r=>({async ask(g,q){return Math.floor(r()*q.options.length)},async multi(g,q){const mx=Math.min(q.max===undefined?q.items.length:q.max,q.items.length),mn=q.min||0;const k=mn+Math.floor(r()*(mx-mn+1));const it=q.items.slice();for(let i=it.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[it[i],it[j]]=[it[j],it[i]]}return it.slice(0,k)},async notify(){}});
const blocksAt=(g,a)=>g.at[a].map(i=>g.blocks[i]);
const mapped=g=>Object.values(g.blocks).filter(b=>AREAS.includes(b.loc));
// ---- conservación (2.0): 115 cartas jugables y 63 bloques; cada una en un único sitio ----
function conserva(g,tag){
  const seen=new Map();let n=0;
  for(const s of [S,I])for(const z of ['deck','hand','disc','cdisc'])for(const c of (g[z]&&g[z][s])||[]){n++;if(seen.has(c.id))issue('conservación',`${tag}: carta ${c.k} duplicada (${z}/${seen.get(c.id)})`);seen.set(c.id,z)}
  for(const c of [g.russianCard,...(g.russianExtra||[])])if(c){n++;if(seen.has(c.id))issue('conservación',`${tag}: Determinación rusa duplicada`);seen.set(c.id,'mesa')}
  const bl=Object.values(g.blocks);
  const bt=count(bl,b=>b.type);const exp={draf:14,inf:9,arm:5,spz:1,srum:1,lash:11,sun:7,shi:7,art:4,war:1,irum:3};
  if(!eqn(bt,exp))issue('conservación',`${tag}: bloques por tipo ${JSON.stringify(bt)}`);
  const ids=new Set(bl.map(b=>b.id));if(ids.size!==bl.length)issue('conservación',`${tag}: ids de bloque repetidos`);
  // cada bloque está en el área que dice y sólo en ella
  const pl=new Map();for(const a of AREAS)for(const i of g.at[a]){if(pl.has(i))issue('conservación',`${tag}: bloque ${i} en dos áreas`);pl.set(i,a);if(!g.blocks[i]||g.blocks[i].loc!==a)issue('conservación',`${tag}: bloque ${i} desincronizado en ${a}`)}
  for(const b of bl)if(AREAS.includes(b.loc)&&pl.get(b.id)!==b.loc)issue('conservación',`${tag}: bloque ${b.id} (${b.type}) dice ${b.loc} pero no está en la lista del área`);
  for(const s of [S,I]){const strat=[...(g.spool&&g.spool[s]||[]),...(g.box&&g.box[s]||[])];}
}
const STY=(arr,list)=>arr.filter(c=>list.includes(c.k));
function cartasPorTipo(g,s){const all=[...g.deck[s],...g.hand[s],...g.disc[s]];return all}
async function run(seed,scn,hc){
  const r=rngf(seed*7+scn.length);
  const g=new Game({seed,scenario:scn,handicap:hc,agents:{S:mkAg(r),I:mkAg(r)}});g.notify=async()=>{};
  const log=[];const oa={S:g.agents.S.ask,I:g.agents.I.ask};
  try{await g.setup()}catch(e){return issue('excepción',`${scn} seed ${seed}: ${e.stack||e}`)}
  F.runs++;cs(scn);const tag=`${scn} seed ${seed}`;
  const d=(k,msg)=>issue(k,`${tag}: ${msg}`);
  conserva(g,tag+' (tras preparar)');
  // ---- marcadores ----
  const eF=scn==='medias'?5:Math.min(8,hc.fatigue||0),eC=scn==='medias'?5:Math.min(8,hc.control||0),eG=scn==='medias'?4:0;
  if(g.fatigue!==eF)d('marcadores',`Fatiga ${g.fatigue}≠${eF}`);if(g.control!==eC)d('marcadores',`Control ${g.control}≠${eC}`);if(g.geneva!==eG)d('marcadores',`Ginebra ${g.geneva}≠${eG}`);
  // ---- bloques en el mapa ----
  const on=mapped(g),sB=on.filter(sov),iB=on.filter(b=>!sov(b));
  for(const b of on)if(!b.orient)d('bloques',`bloque ${b.type} en ${b.loc} sin orientación`);
  for(const a of AREAS){const bs=blocksAt(g,a);if(bs.some(sov)&&bs.some(b=>!sov(b)))d('bloques',`contacto de bandos en ${a} tras preparar`)}
  for(const b of sB){if(b.type==='draf'&&(kind(b.loc)==='ssr'||kind(b.loc)==='hq'))d('bloques','DRAF en URSS '+b.loc);if(['iran','pak'].includes(kind(b.loc)))d('bloques','soviético fuera de Afganistán '+b.loc)}
  for(const b of iB)if(kind(b.loc)==='hq'||kind(b.loc)==='ssr')d('bloques','insurgente en zona URSS '+b.loc);
  // ---- cartas: ningún bando tiene cartas del otro; estratégicas ≤2 copias por tipo en todo el sistema ----
  const sAll=cartasPorTipo(g,S),iAll=cartasPorTipo(g,I);
  for(const c of sAll)if(!(['DRAF','ARM','INF','KHAD'].includes(c.k)||SSTRAT.includes(c.k)))d('cartas','carta soviética ajena '+c.k);
  for(const c of iAll)if(!(['LASH','SUN','SHI','DEFECT'].includes(c.k)||ISTRAT.includes(c.k)))d('cartas','carta insurgente ajena '+c.k);
  const sStr=count(STY(sAll,SSTRAT),c=>c.k),iStr=count(STY(iAll,ISTRAT),c=>c.k);
  const sStd=count(sAll.filter(c=>!SSTRAT.includes(c.k)),c=>c.k),iStd=count(iAll.filter(c=>!ISTRAT.includes(c.k)),c=>c.k);
  if(!eqn(sStd,{DRAF:15,ARM:7,INF:10,KHAD:1}))d('cartas',`cartas estándar soviéticas ${JSON.stringify(sStd)} (deben ser 33)`);
  if(!eqn(iStd,{LASH:12,SUN:8,SHI:8,DEFECT:3}))d('cartas',`cartas estándar insurgentes ${JSON.stringify(iStd)} (deben ser 31)`);
  const box=g.box,spool=g.spool;const bS=count(box.S,k=>k),bI=count(box.I,k=>k),pS=count(spool.S,k=>k),pI=count(spool.I,k=>k);
  const totS=k=>(sStr[k]||0)+(bS[k]||0)+(pS[k]||0),totI=k=>(iStr[k]||0)+(bI[k]||0)+(pI[k]||0);
  for(const k of SSTRAT)if(totS(k)!==2)d('cartas',`estratégica soviética ${k}: ${totS(k)} copias en total (deben ser 2)`);
  for(const k of ISTRAT)if(totI(k)!==2)d('cartas',`estratégica insurgente ${k}: ${totI(k)} copias en total (deben ser 2)`);
  const dS=Object.entries(sStr),dI=Object.entries(iStr);
  if(scn==='medias'){
    // Soviéticos: par inicial normal (no Spetsnaz) + Spetsnaz×2 + PNR×2 + otro par; 2 pares aleatorios disponibles; el resto retirado
    const sp=dS.filter(([k,n])=>n===2).map(([k])=>k);
    if(dS.length!==4||dS.some(([k,n])=>n!==2)||!sStr.spetsnaz||!sStr.pnr)d('cartas',`mazo soviético medias res: ${JSON.stringify(sStr)}`);
    const startPair=sp.filter(k=>SSTART.includes(k)&&k!=='spetsnaz');if(startPair.length<1)d('cartas','par inicial soviético: '+sp);
    if(spool.S.length!==4||new Set(spool.S).size!==2||Object.values(pS).some(n=>n!==2))d('cartas',`pares disponibles soviéticos tras barajar: ${spool.S}`);
    if(box.S.length!==4||Object.values(bS).some(n=>n!==2))d('cartas',`soviéticas retiradas: ${box.S}`);
    const tot=sAll.length;if(tot!==33+8)d('cartas',`mazo soviético+mano+descarte ${tot}≠41`);
    // Insurgentes: inicial(1)+identidad+Irán+Pakistán+2 distintas a elegir ; 4 disponibles
    if(Object.values(iStr).reduce((a,b)=>a+b,0)!==6)d('cartas',`estratégicas insurgentes en mazo ${JSON.stringify(iStr)} (deben ser 6)`);
    if(!iStr.identity||!iStr.iran||!iStr.pakistan)d('cartas','faltan Identidad/Irán/Pakistán');
    if(spool.I.length!==4)d('cartas','insurgentes disponibles: '+spool.I.length);if(box.I.length!==6)d('cartas','insurgentes retiradas: '+box.I.length);
    if(iAll.length!==31+6)d('cartas',`mazo insurgente total ${iAll.length}≠37`);
    const ch=Object.keys(iStr).filter(k=>!['identity','iran','pakistan'].includes(k));
    // manos: roban 12 (S) / 14 (I), descartan 6–12 / 7–12, quedan ≤6 / ≤7 (y recuperan hasta 6/7); luego 5 cartas del mazo al descarte
    const sh=g.hand.S.length,ih=g.hand.I.length;
    if(sh>6||sh<0)d('manos',`mano soviética ${sh} (máximo 6)`);if(sh<6&&g.deck.S.length===0)d('manos','sin mazo');if(ih>7)d('manos',`mano insurgente ${ih} (máximo 7)`);
    if(g.disc.S.length<5+6||g.disc.I.length<5+7)d('manos',`descartes S ${g.disc.S.length} I ${g.disc.I.length}: deben incluir ≥6/7 descartados + 5 del mazo`);
    if(g.hand.S.length+g.deck.S.length+g.disc.S.length!==41)d('manos','suma soviética');
    cs('medias: mano S '+sh+', I '+ih);
  }else{
    const intro=scn==='intro';
    const pairs=dS.filter(([k,n])=>n===2).map(([k])=>k);
    if(dS.length!==1||pairs.length!==1||!SSTART.includes(pairs[0]))d('cartas',`mazo soviético: debe haber 1 par inicial: ${JSON.stringify(sStr)}`);
    if(intro&&pairs[0]!=='airstrikes')d('intro','Soviéticos deben empezar con Ataques aéreos: '+pairs[0]);
    if(sAll.length!==35)d('cartas',`mazo soviético ${sAll.length}≠35`);
    if(g.hand.S.length!==8)d('manos',`mano soviética ${g.hand.S.length}≠8`);if(g.deck.S.length!==27-g.disc.S.length)d('mazo','mazo soviético '+g.deck.S.length+'≠27−descartadas '+g.disc.S.length);
    // 16 cartas: 2 del par, 14 restantes: sacar 1 al azar y retirar su pareja → 12 disponibles
    if(box.S.length!==2||box.S[0]!==box.S[1]||box.S[0]===pairs[0])d('cartas','retiradas soviéticas: '+box.S);
    if(spool.S.length!==12)d('cartas',`soviéticas disponibles ${spool.S.length}≠12`);
    if(intro&&box.S[0]==='spetsnaz')d('intro','no puede retirarse Spetsnaz (se elegirá tras la 1.ª Ginebra)');
    // insurgentes
    if(dI.length!==1||dI[0][1]!==1||!ISTART.includes(dI[0][0]))d('cartas',`mazo insurgente: 1 copia de una carta inicial: ${JSON.stringify(iStr)}`);
    if(intro&&dI[0][0]!=='lion')d('intro','Insurgentes deben empezar con El León del Panjshir');
    if(iAll.length!==32)d('cartas',`mazo insurgente ${iAll.length}≠32`);
    if(g.hand.I.length!==6)d('manos',`mano insurgente ${g.hand.I.length}≠6`);if(g.deck.I.length!==26-g.disc.I.length)d('mazo','mazo insurgente '+g.deck.I.length+'≠26−descartadas '+g.disc.I.length);
    if(box.I.length!==3)d('cartas',`insurgentes retiradas ${box.I.length}≠3`);if(spool.I.length!==12)d('cartas',`insurgentes disponibles ${spool.I.length}≠12`);
    if(intro&&(box.I.includes('cia')||box.I.includes('pakistan')))d('intro','CIA y Campos paquistaníes deben seguir disponibles (se eligen tras la 1.ª Ginebra)');
    if(intro&&!(spool.S.includes('spetsnaz')))d('intro','Spetsnaz debe seguir disponible');
    // bloques soviéticos: 2 al azar en cada SSR (inf/arm/rumores), el resto en el HQ; 1 DRAF desordenado en cada Ciudad
    for(const a of SSR){const bs=blocksAt(g,a);if(bs.length!==2||bs.some(b=>!['inf','arm','srum'].includes(b.type)||b.orient!=='mob'))d('bloques',`SSR ${a}: ${bs.map(b=>b.type+'/'+b.orient)}`)}
    const hq=blocksAt(g,'hq');if(hq.length!==7||hq.some(b=>!['inf','arm','srum'].includes(b.type)||b.orient!=='mob'))d('bloques','HQ: '+hq.map(b=>b.type+'/'+b.orient));
    const all15=[...SSR.flatMap(a=>blocksAt(g,a)),...hq];if(!eqn(count(all15,b=>b.type),{inf:9,arm:5,srum:1}))d('bloques','reparto de bloques soviéticos '+JSON.stringify(count(all15,b=>b.type)));
    for(const c of CITY){const bs=blocksAt(g,c);if(bs.length!==1||bs[0].type!=='draf'||bs[0].orient!=='dis')d('bloques',`${c}: ${bs.map(b=>b.type+'/'+b.orient)}`)}
    if(blocksAt(g,'hq').concat(...SSR.map(a=>blocksAt(g,a))).some(b=>b.type==='spz'))d('bloques','Spetsnaz no entra en la preparación');
    if(g.find('spz').some(b=>AREAS.includes(b.loc)))d('bloques','Spetsnaz en el mapa');
    // insurgentes: 3 bloques en 3 áreas afganas distintas NO autopista
    if(iB.length!==3)d('bloques','bloques insurgentes iniciales: '+iB.length);
    const ty=count(iB,b=>BTYPE_(b.type));if(!eqn(ty,{muj:1,irum:1,war:1}))d('bloques','tipos iniciales insurgentes '+JSON.stringify(ty));
    const ar=iB.map(b=>b.loc);if(new Set(ar).size!==3)d('bloques','áreas repetidas '+ar);
    for(const b of iB){if(HW.has(b.loc)||!isAfg(b.loc)||kind(b.loc)==='city')d('bloques',`${b.type} en ${b.loc}: debe ser área afgana fuera de la autopista`);
      if(BTYPE_(b.type)==='muj'&&b.orient!=='dis')d('bloques','muyahidín inicial debe ir desordenado');if(b.type!=='muj'&&BTYPE_(b.type)!=='muj'&&b.orient!=='mob')d('bloques',`${b.type} orientación ${b.orient}`)}
    if(intro&&!iB.every(b=>['tarinkot','panjshir','farah'].includes(b.loc)))d('intro','bloques iniciales fuera de Tārin Kot/Panjshir/Farāh: '+ar);
  }
  if(scn==='medias'){
    const sOn=sB;const inf_arm=sOn.filter(b=>b.type==='inf'||b.type==='arm');
    const gone=Object.values(g.blocks).filter(b=>(b.type==='inf'||b.type==='arm')&&!AREAS.includes(b.loc));
    if(gone.length!==4)d('bloques',`infantería/blindados retirados ${gone.length}≠4`);
    if(sOn.length!==23)d('bloques',`soviéticos en juego ${sOn.length}≠23 (10+1+1+11)`);
    if(!eqn(count(sOn,b=>b.type),{inf:count(inf_arm,b=>b.type).inf||0,arm:count(inf_arm,b=>b.type).arm||0,srum:1,spz:1,draf:11}.inf===undefined?{}:{inf:count(inf_arm,b=>b.type).inf||0,arm:count(inf_arm,b=>b.type).arm||0,srum:1,spz:1,draf:11}))d('bloques','tipos soviéticos '+JSON.stringify(count(sOn,b=>b.type)));
    for(const c of CITY){const bs=blocksAt(g,c).filter(sov);if(bs.length<3||bs.filter(b=>b.type!=='draf').length>3)d('bloques',`${c}: ${bs.length} bloques`)}
    for(const a of SSR){const bs=blocksAt(g,a);if(bs.filter(b=>b.type!=='draf').length<2)d('bloques',`${a}: menos de 2 no-DRAF`)}
    if(iB.length!==15)d('bloques',`insurgentes en juego ${iB.length}≠15`);
    const ty=count(iB,b=>b.type);if(ty.lash!==5||ty.irum!==2||ty.war!==1||(ty.sun||0)+(ty.shi||0)!==7||(ty.sun||0)<2||(ty.shi||0)<1||ty.art)d('bloques','tipos insurgentes '+JSON.stringify(ty));
    const ir=blocksAt(g,'iran'),ba=blocksAt(g,'balochistan');
    if(ir.length!==1||ir[0].type!=='shi'||ir[0].orient!=='dis')d('bloques','Irán: '+ir.map(b=>b.type+'/'+b.orient));
    if(ba.length!==2||ba.some(b=>b.type!=='sun'||b.orient!=='dis'))d('bloques','Baluchistán: '+ba.map(b=>b.type+'/'+b.orient));
    const tw=AREAS.filter(a=>kind(a)==='town'&&blocksAt(g,a).some(b=>!sov(b)));
    const dev=AREAS.filter(a=>g.dev[a]);if(dev.length!==2)d('devastación','In Medias Res (vii): exactamente 2 contadores, una sola vez; hay '+dev.length);
    for(const a of dev)if(kind(a)!=='town')d('devastación','fuera de un Pueblo: '+a);
    cs('medias devastación '+dev.length);
    if(tw.filter(a=>blocksAt(g,a).length>=3&&(blocksAt(g,a).some(b=>b.orient==='dis')||blocksAt(g,a).every(b=>['war','irum'].includes(b.type)))).length<3)d('bloques','menos de 3 Pueblos con 3 insurgentes y un desordenado');
  }
  // ---- jugar un tramo con IA y comprobar la conservación en cada turno ----
  if(seed%4===0){
    const W=JSON.parse(fs.readFileSync('weights.json','utf8'));const {Brain,AIAgent,makeRng}=m;
    const g2=new Game({seed,scenario:scn,handicap:hc,agents:{}});g2.notify=async()=>{};
    g2.agents.S=new AIAgent('S',new Brain(W.S),'medium',{rng:makeRng(seed),learn:false});g2.agents.I=new AIAgent('I',new Brain(W.I),'medium',{rng:makeRng(seed+1),learn:false});
    const ot=g2.endTurn?g2.endTurn.bind(g2):null;let nT=0;
    for(const s of [S,I]){const ag=g2.agents[s];const oa=ag.ask.bind(ag);ag.ask=async(gg,req)=>{if(++nT%60===0)conserva(g2,tag+' (en juego, decisión '+nT+')');return oa(gg,req)}}
    try{await g2.run()}catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))issue('excepción',tag+' '+(e.stack||e))}
    conserva(g2,tag+' (final)');cs('partida completa')}
}
const BTYPE_=t=>(t==='sun'||t==='shi')?'muj':t;
(async()=>{
  for(let n=0;n<N;n++){const seed=S0+n;const scn=['standard','standard','intro','medias'][n%4];const hc=scn==='standard'&&n%3===0?{fatigue:n%6,control:(n>>1)%6}:{};await run(seed,scn,hc)}
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));
  console.log(JSON.stringify({runs:F.runs,issues:F.issues.length,cases:Object.fromEntries(Object.entries(F.cases).slice(0,14))}));
  for(const x of F.issues.slice(0,14))console.log(x.t,x.msg.slice(0,260));
  process.exit(F.issues.length?1:0);
})();

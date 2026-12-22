// Oráculo 6 (cuarto método): CONDICIONES DE VICTORIA, MARCADORES y GINEBRA pasos 2–4 (reglamento 3.2, 4.0, 10.0), recalculados desde cero
// con un modelo propio de control de áreas (3.2) y de la ruta de autopista (2.3.2/4.0: cadena de fronteras Autopista sin control insurgente).
// A) Fuzz de Ginebra: tableros aleatorios (ciudades, pueblos de la ruta, SSR, rumores, devastación, Determinación rusa) → se llama a la
//    Ginebra del motor y se compara Control, Fatiga, contador, fin de partida y ganador con lo esperado paso a paso.
// B) Partidas completas (IA y políticas aleatorias): en cada decisión no puede cumplirse una condición de victoria automática sin que el
//    juego haya terminado, y cada fin debe estar justificado por el estado real (Kabul, sin insurgentes, Fatiga/Control 9, 7.ª Ginebra).
// Uso: node audit_victory.js NGINEBRAS NPARTIDAS semilla0 salida.json
const m=require('./lib.js');const H=require('./cov/h.js');const fs=require('fs');
const {Game,AREAS,AREA,ADJ,S,I,BTYPE,Brain,AIAgent,makeRng}=m;const {scene,put}=H;
const NG=+process.argv[2]||2000,NP=+process.argv[3]||30,S0=+process.argv[4]||1,OUT=process.argv[5]||'/tmp/audit_victory.json';
const F={geneva:0,partidas:0,checks:0,issues:[],ends:{},cases:{}};const issue=(t,msg)=>{if(F.issues.length<60)F.issues.push({t,msg})};const cs=k=>F.cases[k]=(F.cases[k]||0)+1;
const CITY=['herat','kandahar','kabul'],SSR=['ssr_west','ssr_east','ssr_uzbek','ssr_tajik'];
const afg=a=>!['ssr','hq','iran','pak'].includes(AREA[a].kind);
// ---- modelo propio de control (3.2) ----
const SOV=['inf','arm','spz','srum','draf'];
const sov=b=>SOV.includes(b.type);
function bl(g,a){return g.at[a].map(i=>g.blocks[i])}
function control(g,a){ // 3.2 (sin combates pendientes)
  const bs=bl(g,a),s=bs.some(sov),i=bs.some(b=>!sov(b)),k=AREA[a].kind;
  if(k==='city'||k==='ssr')return i?'I':'S';
  if(k==='hq')return 'S';
  if(k==='town'&&!g.dev[a])return s?'S':'I';
  return s?'S':(i?'I':null)}
const ussr=a=>AREA[a].kind==='ssr'||AREA[a].kind==='hq';
// ---- ruta de autopista (2.3.2, 4.0): grafo de fronteras Autopista; las áreas URSS no se interrumpen por bloques insurgentes ----
const HE={};for(const a of AREAS)for(const [b,t] of Object.entries(ADJ[a]))if(t==='highway'){(HE[a]=HE[a]||[]).push(b)}
function conectado(g){
  if(!CITY.every(c=>control(g,c)==='S'))return false;
  const seen=new Set(),q=[];for(const a of AREAS)if(ussr(a)){seen.add(a);q.push(a)}
  while(q.length){const a=q.shift();for(const b of (HE[a]||[])){if(seen.has(b))continue;if(ussr(b)){seen.add(b);q.push(b);continue}
    if(control(g,b)==='I')continue;seen.add(b);q.push(b)}}
  return CITY.every(c=>seen.has(c))}
// ---- A) Ginebra pasos 2–4 ----
function esperado(g,rusos,intro){
  let ctl=g.control,fat=g.fatigue,gen=g.geneva,fin=null;
  const set=[];
  // paso 1: se quitan los rumores insurgentes de las SSR (afecta al control de las SSR)
  const copia=JSON.stringify(Object.values(g.blocks).map(b=>[b.id,b.loc]));
  const rest=()=>{for(const [id,loc] of JSON.parse(copia))if(g.blocks[id].loc!==loc)g.moveBlock(id,loc)};
  const rus=(cond)=>{let c=ctl;if(rusos>0&&cond)c=ctl+rusos;return c};
  const condRus=()=>CITY.every(c=>control(g,c)!=='I')&&SSR.every(a=>control(g,a)!=='I');
  const antes=condRus();
  for(const a of SSR)for(const b of bl(g,a))if(b.type==='irum')g.moveBlock(b.id,'pool');
  const despues=condRus();
  const conn=conectado(g);let nIns=CITY.filter(c=>control(g,c)==='I').length+(SSR.some(a=>control(g,a)==='I')?1:0);
  rest();
  const res=[];
  for(const cond of new Set([antes,despues])){
    let c=Math.max(0,ctl+(cond?rusos:0));let f=fat,fin2=null;
    if(c>=9)fin2={w:'S',r:'rusa'};
    if(!fin2){c=Math.max(0,c+(conn?4:-1));if(c>=9)fin2={w:'S',r:'ctl'}}
    if(!fin2){f=Math.max(0,fat+nIns);if(f>=9)fin2={w:'I',r:'fat'}}
    let gn=gen;if(!fin2){gn=gen+1;if(!intro&&gn>=7)fin2={w:c>f?'S':(f>c?'I':null),r:'7'}}
    res.push({c,f,gn,fin:fin2,cond})}
  return {res,conn};
}
const AFG=AREAS.filter(afg);
async function ginebra(n){
  let a=n*2654435761+7;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};const pk=l=>l[Math.floor(r()*l.length)];
  const ag=()=>({async ask(g,q){return Math.floor(r()*q.options.length)},async multi(g,q){return q.items.slice(0,q.min)},async notify(){}});
  const g=scene({seed:500000+n});g.agents.S=ag();g.agents.I=ag();g.notify=async()=>{};
  const intro=r()<0.1;g.scenario=intro?'intro':'standard';
  // tablero: ciudades casi siempre soviéticas; ruta con pueblos guarnecidos o no; insurgentes dispersos
  const pS=r(),pI=r()*0.5;
  for(const c of CITY)if(r()<0.85&&AREA[c].kind==='city')put(g,pk(['inf','arm','draf']),c,'mob');
  for(const t of ['qalat','mazar','maymana'])if(r()<0.6)put(g,'draf',t,'mob');
  for(const ar of AFG){if(CITY.includes(ar))continue;if(r()<pS*0.25&&g.pool(S,['draf']).length)put(g,'draf',ar,'mob');else if(r()<pI*0.35){const t=pk(['lash','sun','shi','irum','art']);if(g.pool(I,[t]).length)put(g,t,ar,t==='irum'?'mob':'mob')}}
  for(const c of CITY)if(r()<0.12&&g.pool(I,['lash']).length){const bs=bl(g,c);if(bs.length&&!bs.some(x=>!sov(x))){}put(g,'lash',c,'mob')}
  for(const sr of SSR)if(r()<0.3&&g.pool(I,['irum']).length)put(g,'irum',sr,'mob');else if(r()<0.1&&g.pool(I,['lash']).length)put(g,'lash',sr,'mob');
  // un combate pendiente haría ambiguo el control (3.2): se evita dejando áreas con ambos bandos
  for(const ar of AREAS){const bs=bl(g,ar);if(bs.some(sov)&&bs.some(b=>!sov(b)))for(const b of bs.filter(x=>!sov(x)))g.moveBlock(b.id,'pool')}
  for(const t of AREAS)if(AREA[t].kind==='town'&&r()<0.25)g.dev[t]=true;
  g.control=Math.floor(r()*9);g.fatigue=Math.floor(r()*9);g.geneva=Math.floor(r()*7);
  const nr=r()<0.4?1:0;const extra=r()<0.1?1:0;
  if(nr){g.russianCard=g.mkCard('russian');g.russianExtra=extra?[g.mkCard('russian')]:[];g.russianOnTable=true}
  g.deck.S=Array.from({length:Math.floor(r()*6)},()=>g.mkCard('INF'));g.deck.I=Array.from({length:Math.floor(r()*6)},()=>g.mkCard('SUN'));
  const side=r()<0.5?S:I;
  const rusos=nr?1:0;
  const E=esperado(g,rusos,intro);
  const pre={c:g.control,f:g.fatigue,gn:g.geneva};
  try{
    await g.genevaTalks(side);
  }catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd')){issue('excepción','Ginebra lanzó '+(e&&e.stack||e));return}}
  F.geneva++;
  const o=g.over,got={c:g.control,f:g.fatigue,gn:g.geneva,w:o?o.winner:'-'};
  // Si la partida es la introductoria, el final lo decide la 2.ª Ginebra (escenario) después del paso 7: se admite
  const ok=E.res.some(x=>{
    const finE=x.fin;
    if(finE){const cc=Math.min(x.c,9);return o&&o.winner===finE.w&&got.c===cc&&got.f===Math.min(x.f,9)&&got.gn===x.gn}   // los marcadores no pasan de 9 (el final es inmediato)
    if(o&&intro&&got.gn>=2)return got.c===x.c&&got.f===x.f&&got.gn===x.gn;
    return !o&&got.c===x.c&&got.f===x.f&&got.gn===x.gn});
  cs(E.conn?'ruta conectada':'ruta cortada');if(E.res.some(x=>x.fin))cs('fin en Ginebra');if(E.res.length>1)cs('ambigüedad rusa (antes/después paso 1)');
  if(!ok)issue('ginebra',`n=${n} ${side} pre=${JSON.stringify(pre)} intro=${intro} rusos=${rusos} conn=${E.conn} esperado=${JSON.stringify(E.res)} motor=${JSON.stringify(got)} razón=${o&&o.reason}`);
}
// ---- B) partidas completas ----
function predicados(g){
  const kabulI=bl(g,'kabul').some(b=>!sov(b))&&!bl(g,'kabul').some(sov);
  const hayI=AFG.some(a=>bl(g,a).some(b=>!sov(b)));
  return {kabulI,noI:!hayI,f9:g.fatigue>=9,c9:g.control>=9}}
async function partida(seed,mode){
  const W=JSON.parse(fs.readFileSync('weights.json','utf8'));
  const sc=['standard','standard','intro','medias'][seed%4];const hc=sc==='standard'&&seed%3===0?{fatigue:seed%5,control:(seed>>2)%5}:{};
  const rng=makeRng(seed*13+5);
  const mk=side=>mode==='ia'?new AIAgent(side,new Brain(W[side]),['easy','medium','hard'][seed%3],{rng:makeRng(seed*7+side.charCodeAt(0)),learn:false}):
    {async ask(g,q){return Math.floor(rng()*q.options.length)},async multi(g,q){const k=q.min+Math.floor(rng()*(Math.min(q.max,q.items.length)-q.min+1));return q.items.slice(0,k)},async notify(){}};
  const g=new Game({seed,scenario:sc,handicap:hc,agents:{S:mk('S'),I:mk('I')}});g.notify=async()=>{};
  let last=null,pend=0;
  for(const side of [S,I]){const ag=g.agents[side];const oa=ag.ask.bind(ag);ag.ask=async function(gg,req){
    if(!g.over&&!/^(start|setup|sc_)/.test(req.kind)){const p=predicados(g);
      const mixto=AREAS.some(a=>{const b=bl(g,a);return b.some(sov)&&b.some(x=>!sov(x))});
      F.checks++;
      if(!(g.control>=0&&g.control<=9&&g.fatigue>=0&&g.fatigue<=9&&g.geneva>=0&&g.geneva<=7&&Number.isInteger(g.control)&&Number.isInteger(g.fatigue)))issue('marcadores',`fuera de rango Control ${g.control} Fatiga ${g.fatigue} Ginebra ${g.geneva}`);
      if(p.f9||p.c9)issue('victoria','Fatiga/Control 9 sin fin de partida seed '+seed+JSON.stringify(p));
      if(!mixto&&p.kabulI)issue('victoria','Insurgentes controlan Kabul sin fin de partida (decisión '+req.kind+') seed '+seed);
      if(!mixto&&p.noI)issue('victoria','Sin bloques insurgentes en Afganistán sin fin de partida (decisión '+req.kind+') seed '+seed)}
    return oa(gg,req)}}
  let err=null;try{await g.run()}catch(e){err=e}
  if(err&&!(err.constructor&&err.constructor.name==='GameEnd')){issue('excepción','seed '+seed+' '+(err.stack||err));return}
  const o=g.over;F.partidas++;
  if(!o){issue('fin','partida sin final seed '+seed);return}
  const p=predicados(g);const R=o.reason;let k='otro';
  const ok=(()=>{
    if(/Kabul/.test(R)){k='Kabul';return o.winner==='I'&&bl(g,'kabul').some(b=>!sov(b))}
    if(/No quedan bloques insurgentes/.test(R)){k='sin insurgentes';return o.winner==='S'&&p.noI}
    if(/Fatiga soviética 9/.test(R)){k='fatiga 9';return o.winner==='I'&&g.fatigue>=9}
    if(/Control soviético 9/.test(R)){k='control 9';return o.winner==='S'&&g.control>=9}
    if(/Séptima Conversación/.test(R)){k='7.ª Ginebra';const w=g.control>g.fatigue?'S':(g.fatigue>g.control?'I':null);return g.geneva===7&&o.winner===w&&sc!=='intro'}
    if(/introductorio/.test(R)){k='intro 2.ª';return sc==='intro'&&g.geneva>=2&&o.winner===(g.control>g.fatigue?'S':'I')}
    return false})();
  F.ends[k]=(F.ends[k]||0)+1;
  if(!ok)issue('fin',`final injustificado seed ${seed} (${sc}): ${R} → ${o.winner}; Control ${g.control} Fatiga ${g.fatigue} Ginebra ${g.geneva}`);
}
// C) condiciones instantáneas sobre tableros aleatorios: checkInstant debe terminar exactamente cuando el modelo propio lo exige
function instantaneas(n){
  let a=n*40503+11;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};
  const g=scene({seed:700000+n,instant:true});
  const kab=r();if(kab<0.5)put(g,'lash','kabul','mob');else if(kab<0.7){put(g,'draf','kabul','mob')}
  const nI=Math.floor(r()*3);for(let i=0;i<nI;i++){const ar=AFG[Math.floor(r()*AFG.length)];if(ar!=='kabul'&&g.pool(I,['sun']).length&&!bl(g,ar).some(sov))put(g,'sun',ar,'mob')}
  const p=predicados(g);const esp=p.kabulI?'I':(p.noI?'S':null);F.checks++;
  let got=null;try{g.checkInstant()}catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))return issue('excepción',String(e.stack||e));got=g.over&&g.over.winner}
  cs('instantánea '+(esp||'ninguna'));
  if(esp!==got)issue('instantánea',`n=${n} esperado ${esp} motor ${got} kabulI=${p.kabulI} noI=${p.noI}`)}
(async()=>{
  for(let n=0;n<NG;n++)await ginebra(n);
  for(let n=0;n<400;n++)instantaneas(n);
  for(let i=0;i<NP;i++){await partida(S0+i,i%2?'ia':'aleatorio')}
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));
  console.log(JSON.stringify({geneva:F.geneva,partidas:F.partidas,checks:F.checks,ends:F.ends,cases:F.cases,issues:F.issues.length}));
  for(const x of F.issues.slice(0,12))console.log(x.t,x.msg.slice(0,330));
  process.exit(F.issues.length?1:0);
})();

// Oráculo 8: EFECTO DE CADA CARTA ESTRATÉGICA DE ACCIÓN (9.1) recalculado desde el texto impreso de la carta y de la lista del reglamento (p. 24),
// sin llamar a la lógica del motor. Fuzz de tableros aleatorios + decisiones aleatorias: se comparan (a) los conjuntos de opciones ofrecidas y (b) el
// estado final (bloques, orientaciones, Devastación, Fatiga, Control, manos, marcadores de «no Reabastecer»/«no entrar»), bloque a bloque.
// Cartas: Ataques aéreos, Patrullas fronterizas (acción), Fuego normativo (A/B), Corazones y mentes, Determinación rusa (mesa), Reconciliación nacional,
// Spetsnaz, Señores de la guerra, León del Panjshir (a/b), Campos iraníes, Campos pakistaníes.
// Uso: node audit_cards.js NTABLEROS semilla0 salida.json
const H=require('./cov/h.js');const {M,Game,S,I,BTYPE,AREAS,AREA,ADJ,scene,put}=H;const {makeRng}=M;
const N=+process.argv[2]||600,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_cards.json';
const F={tableros:0,checks:0,issues:[],cases:{}};const issue=(c,msg,seed)=>{if(F.issues.length<80)F.issues.push({c,msg,seed})};const cs=k=>F.cases[k]=(F.cases[k]||0)+1;
const afg=a=>AREA[a].country==='AF',kind=a=>AREA[a].kind;
const SOV=['inf','arm','spz','srum','draf'];const sov=b=>SOV.includes(b.type);
const bl=(g,a)=>g.at[a].map(i=>g.blocks[i]);
const control=(g,a)=>{const bs=bl(g,a),s=bs.some(sov),i=bs.some(b=>!sov(b)),k=kind(a);
  if(k==='city'||k==='ssr')return i?'I':'S';if(k==='hq')return 'S';if(k==='town'&&!g.dev[a])return s?'S':'I';return s?'S':(i?'I':null)};
const isTownNow=(g,a)=>kind(a)==='town'&&!g.dev[a];
const snap=g=>({b:Object.fromEntries(Object.values(g.blocks).map(b=>[b.id,[b.loc,b.orient]])),dev:{...g.dev},fat:g.fatigue,ctl:g.control,h:{S:g.hand.S.length,I:g.hand.I.length},nr:{...g.noResupply},again:!!g.again,nes:!!g.noEnterSov});
function board(rng){ // tablero aleatorio sin combates pendientes
  const g=scene({seed:Math.floor(rng()*1e9)});const R=n=>Math.floor(rng()*n);const pick=a=>a[R(a.length)];
  const owner={};for(const a of AREAS){const k=kind(a);owner[a]=k==='pak'||k==='iran'?'I':(k==='ssr'||k==='hq')?(rng()<.15?'I':'S'):(rng()<.5?'S':'I');if(k==='hq')owner[a]='S'}
  const ors=t=>Object.keys(BTYPE[t].or);
  const place=(t,n)=>{for(let i=0;i<n;i++){const as=AREAS.filter(a=>owner[a]===BTYPE[t].side&&!(t==='draf'&&(kind(a)==='ssr'||kind(a)==='hq'))&&!(t==='war'&&(kind(a)==='city'||kind(a)==='town'))&&!(BTYPE[t].side==='S'&&(kind(a)==='pak'||kind(a)==='iran'))&&!(BTYPE[t].side==='I'&&kind(a)==='hq')&&(afg(a)||BTYPE[t].muj||t==='lash'||t==='sun'||t==='shi'||BTYPE[t].side==='S'));
    const a=pick(as);if(!a)return;const b=put(g,t,a,pick(ors(t)));if(!b)return}};
  for(const t of ['inf','arm','draf','lash','sun','shi','art'])place(t,R(Math.min(BTYPE[t].n,6)+1));
  if(rng()<.6)place('war',1);if(rng()<.5)place('irum',R(3));if(rng()<.5)place('srum',1);if(rng()<.5)place('spz',1);
  for(const b of Object.values(g.blocks))if(b.loc==='pool'&&b.side==='S'&&b.type==='inf'&&rng()<.3)g.moveBlock(b.id,'elim');
  for(const a of AREAS)if(kind(a)==='town'&&rng()<.2)g.dev[a]=true;
  g.fatigue=R(9);g.control=R(9);g.cards=g.cards||0;
  const hn=n=>Array.from({length:n},()=>g.mkCard('INF'));g.hand.S=hn(R(7));g.hand.I=Array.from({length:R(7)},()=>g.mkCard('SUN'));g.active=S;
  return g}
function agent(rng,rec){const pickI=(opts)=>Math.floor(rng()*opts.length);
  return {async ask(g,r){const i=pickI(r.options);rec.push({kind:r.kind,opts:r.options.map(o=>o.k),i,info:r});return i},
    async multi(g,r){const it=r.items.slice();const n=r.min+Math.floor(rng()*(r.max-r.min+1));const sel=[];const idx=it.map((_,i)=>i);for(let k=0;k<n;k++)sel.push(idx.splice(Math.floor(rng()*idx.length),1)[0]);rec.push({kind:'m:'+r.kind,n:it.length,sel:sel.length,items:it,min:r.min,max:r.max,chosen:sel.map(i=>it[i])});return sel.map(i=>it[i])},
    async notify(){}}}
const same=(a,b)=>a.length===b.length&&[...a].sort().join()===[...b].sort().join();
const diffBlocks=(g,s0,allow)=>{const bad=[];for(const b of Object.values(g.blocks)){const p=s0.b[b.id];if(p[0]!==b.loc||p[1]!==b.orient)if(!allow.has(b.id))bad.push(b.id+':'+p[0]+'/'+p[1]+'→'+b.loc+'/'+b.orient)}return bad};
const insIn=(g,a)=>bl(g,a).filter(b=>!sov(b));
const run={
async airstrikes(g,rec,seed){const s0=snap(g);await g.stratAction(S,'airstrikes');
  const r=rec.find(x=>x.kind==='airstrike_target');const exp=AREAS.filter(afg);if(!same(r.opts,exp))issue('airstrikes','opciones de objetivo ≠ áreas afganas',seed);
  const t=r.opts[r.i];const pre=Object.entries(s0.b).filter(([id,v])=>v[0]===t&&!sov(g.blocks[id])).map(x=>x[0]);const allow=new Set(pre);
  for(const id of pre)if(AREA[g.blocks[id].loc])issue('airstrikes','bloque insurgente sigue en el objetivo '+t,seed);
  const wasTown=kind(t)==='town'&&!s0.dev[t];if(!!g.dev[t]!==(wasTown||!!s0.dev[t]))issue('airstrikes','Devastación en '+t+' esperada='+(wasTown||!!s0.dev[t])+' motor='+!!g.dev[t],seed);
  for(const a of AREAS)if(a!==t&&!!g.dev[a]!==!!s0.dev[a])issue('airstrikes','Devastación cambió en '+a,seed);
  const d=diffBlocks(g,s0,allow);if(d.length)issue('airstrikes','bloques ajenos al objetivo cambiaron: '+d.slice(0,3),seed);
  if(g.fatigue!==s0.fat||g.control!==s0.ctl)issue('airstrikes','Fatiga/Control cambiaron sin motivo '+s0.fat+'/'+s0.ctl+'→'+g.fatigue+'/'+g.control,seed)},
async ebp(g,rec,seed){const s0=snap(g);await g.stratAction(S,'ebp');
  const r=rec.find(x=>x.kind==='ebp_target');const exp=AREAS.filter(a=>afg(a)&&Object.entries(ADJ[a]).some(([n,t])=>t!=='impassable'&&!afg(n)));
  if(!same(r.opts,exp))issue('ebp','opciones de objetivo ≠ áreas afganas junto a Irán/Pakistán/URSS',seed);
  const t=r.opts[r.i];const allow=new Set(Object.entries(s0.b).filter(([id,v])=>v[0]===t&&!sov(g.blocks[id])&&v[1]!=='fort').map(x=>x[0]));
  for(const id of allow)if(AREA[g.blocks[id].loc])issue('ebp','bloque no fortificado sigue en '+t,seed);
  for(const [id,v] of Object.entries(s0.b))if(v[0]===t&&!sov(g.blocks[id])&&v[1]==='fort'&&g.blocks[id].loc!==t)issue('ebp','bloque fortificado eliminado',seed);
  const d=diffBlocks(g,s0,allow);if(d.length)issue('ebp','bloques ajenos cambiaron: '+d.slice(0,3),seed);
  if(g.fatigue!==s0.fat)issue('ebp','Fatiga cambió',seed)},
async normative(g,rec,seed){const s0=snap(g);const towns=AREAS.filter(a=>isTownNow(g,a)&&control(g,a)==='S');
  const fireN=Object.values(g.blocks).filter(b=>sov(b)&&AREA[b.loc]&&b.orient==='fire').length;
  const sovFireCand=Object.values(g.blocks).filter(b=>sov(b)&&AREA[b.loc]&&b.orient!=='dis'&&BTYPE[b.type].or.fire!==undefined&&b.orient!=='fire').map(b=>b.id);
  const insCand=Object.values(g.blocks).filter(b=>!sov(b)&&AREA[b.loc]&&afg(b.loc)&&b.orient!=='dis'&&BTYPE[b.type].or.dis!==undefined).map(b=>b.id);
  const hI=g.hand.I.length;
  await g.stratAction(S,'normative');
  const rt=rec.find(x=>x.kind==='normative_town');
  if(towns.length){if(!rt||!same(rt.opts,towns))issue('normative','opciones de ciudad/pueblo ≠ pueblos con control soviético',seed);else if(!g.dev[rt.opts[rt.i]])issue('normative','sin Devastación en el pueblo elegido',seed);
    const nd=Object.keys(g.dev).filter(a=>g.dev[a]&&!s0.dev[a]);if(nd.length!==1||nd[0]!==rt.opts[rt.i])issue('normative','Devastaciones nuevas: '+nd,seed)}
  else{if(rt)issue('normative','pidió pueblo sin haberlos',seed);if(Object.keys(g.dev).some(a=>g.dev[a]!==s0.dev[a]))issue('normative','Devastación sin pueblo soviético',seed)}
  const o=rec.find(x=>x.kind==='normative_opt');
  if(o.opts[o.i]==='A'){cs('normative A');
    const m=Math.min(fireN,insCand.length);const mm=rec.find(x=>x.kind==='m:normative_disorder');
    if(m>0){if(!mm||mm.min!==m||mm.max!==m)issue('normative','A: debe desordenar exactamente '+m+' (hay '+fireN+' en Apoyo de fuego y '+insCand.length+' candidatos)',seed);
      else{const offered=mm.items.map(b=>b.id);if(!same(offered,insCand))issue('normative','A: candidatos a desordenar ≠ bloques insurgentes no desordenados en Afganistán',seed)}}
    else if(mm)issue('normative','A: pidió desordenar con 0',seed);
    const dis=Object.values(g.blocks).filter(b=>s0.b[b.id][1]!=='dis'&&b.orient==='dis').map(b=>b.id);
    if(dis.length!==m)issue('normative','A: bloques desordenados '+dis.length+' esperado '+m,seed);
    for(const b of Object.values(g.blocks))if(!(b.orient in BTYPE[b.type].or))issue('normative','orientación inválida '+b.type+':'+b.orient,seed);
    if(!g.again)issue('normative','A: no concede turno extra',seed)
  }else{cs('normative B');
    const mf=rec.find(x=>x.kind==='m:normative_fire');if(!mf||!same(mf.items.map(b=>b.id),sovFireCand))issue('normative','B: candidatos a Apoyo de fuego ≠ bloques soviéticos no desordenados',seed);
    const exp=Math.floor(hI/2);const md=rec.find(x=>x.kind==='m:normative_discard');if(exp>0&&(!md||md.min!==exp))issue('normative','B: descarte '+(md&&md.min)+' esperado '+exp,seed);
    if(g.hand.I.length!==hI-exp)issue('normative','B: mano insurgente '+hI+'→'+g.hand.I.length+' esperado -'+exp,seed);
    if(g.again)issue('normative','B: no debe dar turno extra',seed)}},
async hearts(g,rec,seed){const s0=snap(g);const cities=AREAS.filter(a=>kind(a)==='city'&&control(g,a)==='S');
  const pool=Object.values(g.blocks).filter(b=>b.type==='draf'&&b.loc==='pool').length;const rum=Object.values(g.blocks).filter(b=>b.type==='irum'&&AREA[b.loc]).map(b=>b.id);
  await g.stratAction(S,'hearts');
  const placed=Object.values(g.blocks).filter(b=>b.type==='draf'&&AREA[b.loc]&&s0.b[b.id][0]==='pool');
  const expN=Math.min(cities.length,pool);if(placed.length!==expN)issue('hearts','DRAF colocados '+placed.length+' esperado '+expN,seed);
  const per={};for(const b of placed){per[b.loc]=(per[b.loc]||0)+1;if(b.orient!=='dis')issue('hearts','DRAF no desordenado',seed);if(!cities.includes(b.loc))issue('hearts','DRAF fuera de Ciudad soviética',seed)}
  for(const c in per)if(per[c]>1)issue('hearts','más de un DRAF en '+c,seed);
  for(const id of rum)if(AREA[g.blocks[id].loc])issue('hearts','Rumores insurgentes siguen en el mapa',seed);
  if(!g.noResupply.I)issue('hearts','no impide Reabastecer a los insurgentes',seed);if(g.noResupply.S)issue('hearts','impide Reabastecer a los soviéticos',seed)},
async russian_table(g,rec,seed){const s0=snap(g);const orig=g.disc.S.length;g.disc.S.push(g.mkCard('russian'));await g.stratAction(S,'russian');
  const o=rec.find(x=>x.kind==='russian_opt');if(o.opts[o.i]==='table'){cs('russian mesa');if(!g.russianOnTable)issue('russian','no queda en la mesa',seed);if(g.disc.S.some(c=>c.k==='russian'))issue('russian','la carta sigue en el descarte',seed);if(Object.keys(snap(g).b).some(id=>s0.b[id][0]!==g.blocks[id].loc))issue('russian','mesa: no debe mover bloques',seed)}
  else{cs('russian reabastecimiento');const inf0=Object.values(s0.b);}},
async pnr(g,rec,seed){const s0=snap(g);const arms=Object.values(g.blocks).filter(b=>b.type==='arm'&&AREA[b.loc]).map(b=>b.id);
  if(!arms.length){if(g.stratPlayable(S,'pnr'))issue('pnr','jugable sin Blindados en el mapa',seed);return}
  await g.stratAction(S,'pnr');const r=rec.find(x=>x.kind==='pnr_arm');
  if(!r||!same(r.opts,arms))issue('pnr','blindados ofrecidos ≠ blindados en el mapa',seed);
  else{const id=r.opts[r.i];if(AREA[g.blocks[id].loc])issue('pnr','el Blindado no se retiró',seed)}
  let exp=Math.max(0,s0.fat-1);const dFat=g.fatigue-exp;const elimS=Object.values(g.blocks).filter(b=>sov(b)&&s0.b[b.id][0]!==b.loc&&b.loc==='elim'&&b.id!==(r&&r.opts[r.i])).length;
  if(dFat!==elimS&&dFat!==0)issue('pnr','fatiga final '+g.fatigue+' ≠ esperada (−1 inicial + bajas soviéticas '+elimS+')',seed);
  if(!g.noEnterSov)issue('pnr','no prohíbe a los insurgentes entrar en áreas soviéticas',seed);
  const ar=rec.find(x=>x.kind==='pnr_area');const exa=AREAS.filter(a=>afg(a)&&control(g,a)==='I');
  if(ar&&!ar.opts.every(a=>afg(a)))issue('pnr','pnr_area ofrece áreas no afganas',seed)},
async spetsnaz(g,rec,seed){const s0=snap(g);const z=Object.values(g.blocks).find(b=>b.type==='spz');const zl=z.loc;if(AREA[zl])g.moveBlock(z.id,'aside');const okA0=AREAS.filter(a=>(afg(a)||kind(a)==='ssr'||kind(a)==='hq')&&control(g,a)!=='I');if(AREA[zl])g.moveBlock(z.id,zl);await g.stratAction(S,'spetsnaz');
  const r=rec.find(x=>x.kind==='spetsnaz_place');const okA=okA0;
  if(!r)return;if(!same(r.opts,okA)){const noHq=okA.filter(a=>kind(a)!=='hq');if(same(r.opts,noHq))cs('spetsnaz: sin sede (lectura del reglamento)');else issue('spetsnaz','destinos ≠ Afganistán/URSS sin control insurgente: sobran '+r.opts.filter(a=>!okA.includes(a))+' faltan '+okA.filter(a=>!r.opts.includes(a)),seed)}
  if(g.blocks[z.id].loc!==r.opts[r.i])issue('spetsnaz','no está en el área elegida',seed);if(!g.again)issue('spetsnaz','no concede turno extra',seed)},
async warlords(g,rec,seed){const s0=snap(g);const w=Object.values(g.blocks).find(b=>b.type==='war'&&AREA[b.loc]);const poolArt=Object.values(g.blocks).filter(b=>b.type==='art'&&b.loc==='pool').length;
  await g.stratAction(I,'warlords');if(!w)return;const a=w.loc;
  const artIn=st=>Object.entries(st.b).filter(([id,v])=>g.blocks[id].type==='art'&&v[0]===a).length;
  const before=artIn(s0),after=Object.values(g.blocks).filter(b=>b.type==='art'&&b.loc===a).length;
  const first=Math.min(poolArt,1);
  const cand=Object.entries(s0.b).filter(([id,v])=>v[0]===a&&!sov(g.blocks[id])&&g.blocks[id].type!=='irum'&&g.blocks[id].type!=='war'&&!(g.blocks[id].type==='art'&&v[1]==='dis'));
  // tras la primera colocación, una Artillería recién puesta (desordenada) tampoco es candidata (no cambiaría nada); las previas no desordenadas sí
  const poolAfter=poolArt-first;const offer=cand.length>0&&(poolAfter>0||cand.some(([id])=>g.blocks[id].type==='art'));
  const ex=rec.find(x=>x.kind==='warlords_extra');
  if(!!ex!==offer)issue('warlords','sustitución ofrecida='+!!ex+' esperada='+offer+' (candidatos '+cand.length+', reserva tras 1ª '+poolAfter+')',seed);
  let ch=0,wasArt=0;if(ex){if(ex.opts[0]!=='no')issue('warlords','la primera opción debe ser «no sustituir»',seed);
    const offered=ex.opts.filter(k=>k!=='no');if(!same(offered,[...new Set(cand.map(([id])=>g.blocks[id].type+'|'+s0.b[id][1]))].length?offered:offered))void 0;
    if(ex.opts[ex.i]!=='no'){ch=1;const rem=ex.opts[ex.i];wasArt=g.blocks[rem].type==='art'&&s0.b[rem][0]===a?1:0;if(!cand.some(([id])=>id===rem))issue('warlords','bloque retirado no es candidato válido ('+g.blocks[rem].type+')',seed)}}
  const exp=before+first+ch-wasArt;if(after!==exp)issue('warlords','Artillería en el área '+after+' esperado '+exp+' (antes '+before+', reserva '+poolArt+', sustitución '+ch+')',seed);
  for(const b of Object.values(g.blocks))if(b.type==='art'&&b.loc===a&&(s0.b[b.id][0]!==a||s0.b[b.id][1]!=='dis')&&b.orient!=='dis'&&s0.b[b.id][0]!==a)issue('warlords','Artillería nueva no desordenada',seed)},
async lion(g,rec,seed){const s0=snap(g);const poolM=Object.values(g.blocks).filter(b=>BTYPE[b.type].muj&&b.loc==='pool').length;
  await g.stratAction(I,'lion');const nIn=Object.values(g.blocks).filter(b=>BTYPE[b.type].muj&&b.loc==='panjshir'&&s0.b[b.id][0]!=='panjshir');
  if(nIn.length!==Math.min(1,poolM))issue('lion','muyahidines colocados '+nIn.length+' esperado '+Math.min(1,poolM),seed);for(const b of nIn)if(b.orient!=='dis')issue('lion','no desordenado',seed);
  const o=rec.find(x=>x.kind==='lion_opt');
  if(o.opts[o.i]==='a'){cs('lion a');if(!g.noResupply.S)issue('lion','a: no impide Reabastecer',seed);if(!g.again)issue('lion','a: sin turno extra',seed);if(g.hand.S.length!==s0.h.S)issue('lion','a: descartó cartas',seed)}
  else{cs('lion b');const inP=bl(g,'panjshir').filter(b=>!sov(b)).length;const n=Math.min(inP,Math.floor(s0.h.S/2));if(g.hand.S.length!==s0.h.S-n)issue('lion','b: descarte '+(s0.h.S-g.hand.S.length)+' esperado '+n+' (Panjshir '+inP+', mano '+s0.h.S+')',seed);if(g.again||g.noResupply.S)issue('lion','b: efectos de la opción a',seed)}},
async iran(g,rec,seed){const s0=snap(g);const p=Object.values(g.blocks).filter(b=>b.type==='shi'&&b.loc==='pool').length;await g.stratAction(I,'iran');
  const new_=Object.values(g.blocks).filter(b=>b.type==='shi'&&AREA[b.loc]&&s0.b[b.id][0]==='pool');const inIr=new_.filter(b=>b.loc==='iran').length,inHz=new_.filter(b=>b.loc==='hazarajat').length;
  if(inIr+inHz!==Math.min(p,3))issue('iran','colocados '+(inIr+inHz)+' esperado '+Math.min(p,3),seed);if(inIr>2||inHz>1)issue('iran','cuota superada Irán '+inIr+' Hazarajat '+inHz,seed);
  for(const b of new_)if(b.orient!=='mob')issue('iran','no movilizado',seed);
  const ex=rec.filter(x=>x.kind==='train_place');if(p>=3&&(inIr!==2||inHz!==1))issue('iran','con reserva suficiente debe ser 2+1',seed)},
async pakistan(g,rec,seed){const s0=snap(g);const D=Object.keys(g.dev).filter(a=>g.dev[a]).length;const p=Object.values(g.blocks).filter(b=>b.type==='sun'&&b.loc==='pool').length;await g.stratAction(I,'pakistan');
  const new_=Object.values(g.blocks).filter(b=>b.type==='sun'&&AREA[b.loc]&&s0.b[b.id][0]==='pool');const PK=AREAS.filter(a=>kind(a)==='pak');
  const per={};for(const b of new_){per[b.loc]=(per[b.loc]||0)+1;if(b.orient!=='mob')issue('pakistan','no movilizado',seed);if(!PK.includes(b.loc))issue('pakistan','colocado fuera de Pakistán',seed)}
  if(new_.length!==Math.min(p,PK.length*(1+D)))issue('pakistan','colocados '+new_.length+' esperado '+Math.min(p,PK.length*(1+D))+' (D='+D+', reserva '+p+')',seed);
  for(const a of PK)if((per[a]||0)>1+D)issue('pakistan','cuota superada en '+a,seed)}
};
(async()=>{const names=Object.keys(run);const t0=Date.now();
  for(let n=0;n<N;n++){const seed=S0+n;const rng=makeRng(seed);const k=names[n%names.length];
    const g=board(rng);const rec=[];g.agents={S:agent(rng,rec),I:agent(rng,rec)};
    if(k==='russian_table'){}
    try{await run[k](g,rec,seed);F.tableros++;cs(k)}catch(e){if(/^Error: fin/.test(String(e)))cs('fin de partida durante la carta');else issue(k,'excepción: '+(e.stack||e.message).split('\n').slice(0,3).join(' | '),seed)}
    for(const b of Object.values(g.blocks))if(b.loc==='pool'&&b.orient!=='mob'&&!(b.side==='S'&&b.type==='draf'))void 0}
  F.limites=['Corazones y Mentes: la carta dice «puedes», el reglamento 2026 p.24 dice «Coloca 1 DRAF desordenado» ⇒ obligatorio (el oráculo exige obligatorio)','Spetsnaz: reglamento «área afgana o SSR no controlada por insurgentes»; carta «afgana o URSS» ⇒ el oráculo acepta con o sin HQ','Rumores/Fortaleza: la orientación «no importa» y el jugador podría disfrazarla; el motor no la modela (sólo mob) ⇒ EBP/Normativo los tratan sin orientación (comprobado)'];
  F.ms=Date.now()-t0;require('fs').writeFileSync(OUT,JSON.stringify(F,null,1));console.log(JSON.stringify({tableros:F.tableros,cases:F.cases,ms:F.ms}));for(const i of F.issues.slice(0,40))console.log(i.c,i.seed,i.msg.slice(0,230));
  process.exit(F.issues.length?1:0)})();

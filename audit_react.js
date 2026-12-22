// Oráculo 10: CARTAS DE REACCIÓN y reacciones de combate/movimiento (9.2), recalculadas desde el texto impreso de la carta y de la lista del reglamento:
//  Minas terrestres (inicio del combate, defensor) + Medios occidentales; Intervención de la CIA (contra Ataques aéreos / Patrullas fronterizas / Puente-Transporte aéreo);
//  Medios occidentales (Fuego normativo con Devastación, arrollamiento); La identidad afgana (contra Corazones y mentes / tras el combate); Determinación rusa
//  (contra Guerreros de Dios); Guerreros de Dios (acción y reacción); Señores de la guerra (reacción); Spetsnaz (reacción); Patrullas fronterizas (reacción).
// Para cada una: ¿se ofrece exactamente cuando el texto lo permite (y no antes)?, ¿qué opciones?, ¿qué estado resulta (bloques, orientación, Fatiga, Control, manos)?
// Uso: node audit_react.js NCASOS semilla0 salida.json
const fs=require('fs');
const H=require('./cov/h.js');const {M,Game,S,I,BTYPE,AREAS,AREA,ADJ,scene,put}=H;const {makeRng}=M;
const MAPJ=JSON.parse(fs.readFileSync(__dirname+'/map.json','utf8'));const HW=new Set(MAPJ.highway_path);
const N=+process.argv[2]||600,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_react.json';
const F={casos:0,issues:[],cases:{},limites:[]};
const issue=(c,msg,seed)=>{if(F.issues.length<80)F.issues.push({c,msg,seed})};const cs=k=>F.cases[k]=(F.cases[k]||0)+1;
const afg=a=>AREA[a].country==='AF',kind=a=>AREA[a].kind;
const SOV=['inf','arm','spz','srum','draf'];const sov=b=>SOV.includes(b.type);
const bl=(g,a)=>g.at[a].map(i=>g.blocks[i]);
const control=(g,a)=>{const bs=bl(g,a),s=bs.some(sov),i=bs.some(b=>!sov(b)),k=kind(a);
  if(k==='city'||k==='ssr')return i?'I':'S';if(k==='hq')return 'S';if(k==='town'&&!g.dev[a])return s?'S':'I';return s?'S':(i?'I':null)};
class Stop extends Error{}
const same=(a,b)=>a.length===b.length&&[...a].sort().join()===[...b].sort().join();
const sub=(a,b)=>a.every(x=>b.includes(x));
const hasCard=(g,s,k)=>g.hand[s].some(c=>c.k===k);
function board(rng){
  const g=scene({seed:Math.floor(rng()*1e9)});const R=n=>Math.floor(rng()*n);const pick=a=>a[R(a.length)];
  const owner={};for(const a of AREAS){const k=kind(a);owner[a]=k==='pak'||k==='iran'?'I':(k==='ssr'||k==='hq')?(rng()<.15?'I':'S'):(rng()<.5?'S':'I');if(k==='hq')owner[a]='S'}
  const place=(t,n)=>{for(let i=0;i<n;i++){const as=AREAS.filter(a=>owner[a]===BTYPE[t].side&&!(t==='draf'&&(kind(a)==='ssr'||kind(a)==='hq'))&&!(t==='war'&&(kind(a)==='city'||kind(a)==='town'||HW.has(a)))&&!(BTYPE[t].side==='I'&&kind(a)==='hq'));
    const a=pick(as);if(!a)return;const b=put(g,t,a,pick(Object.keys(BTYPE[t].or)));if(!b)return}};
  for(const t of ['inf','arm','draf','lash','sun','shi','art'])place(t,R(Math.min(BTYPE[t].n,6)+1));
  if(rng()<.6)place('war',1);if(rng()<.5)place('irum',R(3));if(rng()<.5)place('srum',1);if(rng()<.5)place('spz',1);
  for(const a of AREAS)if(kind(a)==='town'&&rng()<.2)g.dev[a]=true;
  g.fatigue=R(8);g.control=R(8);
  const SK=['landmines','russian','spetsnaz','ebp','airstrikes','hearts','KHAD','INF'],IK=['cia','media','identity','warlords','warriors','DEFECT','SUN'];
  g.hand.S=SK.filter(()=>rng()<.5).map(k=>g.mkCard(k));g.hand.I=IK.filter(()=>rng()<.5).map(k=>g.mkCard(k));g.active=S;
  return g}
function agent(rng,rec,stopKinds){return {
  async ask(g,r){if(stopKinds&&!stopKinds.has(r.kind))throw new Stop(r.kind);const i=Math.floor(rng()*r.options.length);rec.push({kind:r.kind,opts:r.options.map(o=>o.k),i,r});return i},
  async multi(g,r){const idx=r.items.map((_,i)=>i);const n=r.min+Math.floor(rng()*(r.max-r.min+1));const sel=[];for(let k=0;k<n&&idx.length;k++)sel.push(idx.splice(Math.floor(rng()*idx.length),1)[0]);
    rec.push({kind:r.kind,multi:true,items:r.items.map(x=>x&&x.id?x.id:x),sel:sel.map(i=>r.items[i]),r});return sel.map(i=>r.items[i])},
  async notify(){}}}
const snap=g=>({b:Object.fromEntries(Object.values(g.blocks).map(b=>[b.id,[b.loc,b.orient]])),dev:{...g.dev},fat:g.fatigue,ctl:g.control,hS:g.hand.S.map(c=>c.k).join(),hI:g.hand.I.map(c=>c.k).join(),nr:{...g.noResupply}});
const ids=(g,a,s)=>bl(g,a).filter(b=>s?b.side===s:true).map(b=>b.id);
const changed=(g,s0)=>Object.values(g.blocks).filter(b=>{const p=s0.b[b.id];return p[0]!==b.loc||p[1]!==b.orient}).map(b=>b.id);
const cnt=(h,k)=>h.split(',').filter(x=>x===k).length;
const mkC=(g,area,att)=>({area,att,def:att===S?I:S,imp:{S:0,I:0},committed:new Set(),how:{},cimp:{},warlord:false,drafCity:false,elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,conceded:false,init:att,adjSrc:{}});
const afgAreas=()=>AREAS.filter(afg);
const run={
// --- Minas terrestres + Medios occidentales (inicio del combate) ---
async landmines(g,rec,seed,rng){
  const cands=afgAreas().filter(a=>bl(g,a).some(b=>!sov(b)));if(!cands.length)return 'skip';
  const area=cands[Math.floor(rng()*cands.length)];const att=rng()<.6?I:S;const def=att===S?I:S;
  const haveLM=hasCard(g,S,'landmines'),haveMedia=hasCard(g,I,'media');const ins0=ids(g,area,I);const s0=snap(g);
  const allowed=new Set(['react_landmines','react_media','landmine_elim']);g.agents={S:agent(rng,rec,allowed),I:agent(rng,rec,allowed)};
  let end=false;try{await g.combat(area,att)}catch(e){if(!(e instanceof Stop)){if(/^Error: fin|GameEnd/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}else{end=true;g._stopKind=e.message}}
  const first=rec.find(x=>x.kind==='react_landmines');
  const expectOffer=def===S&&haveLM;
  if(expectOffer&&!first){issue('landmines','Minas terrestres no ofrecidas al defensor soviético con la carta en mano',seed);return}
  if(!expectOffer&&first){issue('landmines','Minas terrestres ofrecidas '+(def!==S?'a un defensor insurgente':'sin tener la carta'),seed);return}
  if(!expectOffer){if(g.fatigue!==s0.fat)issue('landmines','Fatiga cambió sin jugar Minas',seed);return}
  if(!same(first.opts,['play','no']))issue('landmines','opciones de Minas ≠ jugar/no jugar',seed);
  const played=first.opts[first.i]==='play';
  if(!played){if(snap(g).hS!==s0.hS||g.fatigue!==s0.fat||changed(g,s0).length)issue('landmines','no jugar Minas modificó el estado',seed);if(rec.some(x=>x.kind==='react_media'||x.kind==='landmine_elim'))issue('landmines','Medios/eliminación sin jugar Minas',seed);cs('landmines no');return}
  cs('landmines sí');
  if(hasCard(g,S,'landmines'))issue('landmines','Minas no descartada tras jugarla',seed);
  const med=rec.find(x=>x.kind==='react_media');
  if(haveMedia&&!med)issue('landmines','Medios occidentales no ofrecida en respuesta a Minas',seed);
  if(!haveMedia&&med)issue('landmines','Medios ofrecida sin tenerla',seed);
  let fat=s0.fat;if(med){if(!same(med.opts,['play','no']))issue('landmines','opciones de Medios incorrectas',seed);if(med.opts[med.i]==='play'){fat++;if(hasCard(g,I,'media'))issue('landmines','Medios no descartada',seed)}}
  if(g.fatigue!==fat)issue('landmines','Fatiga '+g.fatigue+' ≠ esperada '+fat,seed);
  const el=rec.find(x=>x.kind==='landmine_elim');
  const grp=new Set(ins0.map(i=>g.blocks[i].type+'/'+s0.b[i][1]));
  if(!el){issue('landmines','no se pide qué bloque insurgente eliminar',seed);return}
  const offeredGrp=new Set(el.opts.map(i=>g.blocks[i].type+'/'+s0.b[i][1]));
  if(el.opts.length!==grp.size||![...grp].every(x=>offeredGrp.has(x))||!el.opts.every(i=>ins0.includes(i)))issue('landmines','opciones de eliminación ≠ un bloque por tipo/orientación del área',seed);
  const ch=el.opts[el.i];if(g.blocks[ch].loc!=='pool')issue('landmines','el bloque elegido no se eliminó',seed);
  const left=ids(g,area,I).length;if(left!==ins0.length-1)issue('landmines','deben quedar '+(ins0.length-1)+' insurgentes y quedan '+left,seed);
  for(const i of ins0)if(i!==ch&&(g.blocks[i].loc!==area||g.blocks[i].orient!==s0.b[i][1]))issue('landmines','otro bloque insurgente se alteró',seed);
  const sk=g._stopKind;const expK=ins0.length===1?['combat_draw']:['combat_commit'];
  if(end&&!expK.includes(sk))issue('landmines','tras las Minas el combate '+(ins0.length===1?'debe terminar (sin insurgentes) y se pidió ':'debe continuar con el compromiso y se pidió ')+sk,seed);
  if(!end&&ins0.length>1)issue('landmines','el combate terminó con insurgentes aún en el área',seed)
},
// --- CIA contra Ataques aéreos / Patrullas fronterizas (acción) ---
async cia_vs(g,rec,seed,rng){
  const k=rng()<.5?'airstrikes':'ebp';const haveCia=hasCard(g,I,'cia');const s0=snap(g);
  const tk=k==='airstrikes'?'airstrike_target':'ebp_target';
  const all=new Set([tk,'react_cia']);g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  try{await g.stratAction(S,k)}catch(e){if(/^Error: fin/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}
  const tg=rec.find(x=>x.kind===tk);if(!tg)return 'skip';
  const ci=rec.find(x=>x.kind==='react_cia');
  if(haveCia&&!ci){issue('cia','CIA no ofrecida contra '+k,seed);return}
  if(!haveCia&&ci){issue('cia','CIA ofrecida sin tenerla',seed);return}
  if(!haveCia)return;
  if(!same(ci.opts,['play','no']))issue('cia','opciones ≠ jugar/no jugar',seed);
  const t=tg.opts[tg.i];
  if(ci.opts[ci.i]==='play'){cs('cia '+k+' sí');
    if(hasCard(g,I,'cia'))issue('cia','CIA no descartada',seed);
    if(g.fatigue!==s0.fat+1)issue('cia','Fatiga '+g.fatigue+' ≠ '+(s0.fat+1)+' (+1 por jugar la CIA)',seed);
    if(changed(g,s0).length)issue('cia','la carta cancelada tuvo efecto sobre bloques: '+changed(g,s0).join(),seed);
    for(const a of AREAS)if(!!g.dev[a]!==!!s0.dev[a])issue('cia','la carta cancelada puso Devastación',seed);
  }else{cs('cia '+k+' no');if(!hasCard(g,I,'cia'))issue('cia','CIA descartada sin jugarla',seed);if(k==='airstrikes'){for(const i of Object.keys(s0.b))if(s0.b[i][0]===t&&g.blocks[i].side===I&&g.blocks[i].loc===t)issue('cia','sin jugar CIA, los Ataques aéreos no eliminaron',seed)}}
},
// --- Medios occidentales contra Fuego normativo / Devastación ---
async media_normative(g,rec,seed,rng){
  const haveMedia=hasCard(g,I,'media');const s0=snap(g);
  const towns=AREAS.filter(a=>kind(a)==='town'&&!g.dev[a]&&control(g,a)==='S');
  g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  try{await g.stratAction(S,'normative')}catch(e){if(/^Error: fin/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}
  const med=rec.find(x=>x.kind==='react_media');
  if(towns.length&&haveMedia&&!med)issue('media','Medios no ofrecida tras colocar Devastación (Fuego normativo)',seed);
  if(!(towns.length&&haveMedia)&&med)issue('media','Medios ofrecida '+(towns.length?'sin tenerla':'sin que se coloque Devastación'),seed);
  if(!med)return;if(!same(med.opts,['play','no']))issue('media','opciones ≠ jugar/no jugar',seed);
  const play=med.opts[med.i]==='play';cs('media normativo '+(play?'sí':'no'));
  if(play&&(hasCard(g,I,'media')||g.fatigue!==s0.fat+1))issue('media','jugar Medios: Fatiga '+g.fatigue+' (esperado '+(s0.fat+1)+') o carta no descartada',seed);
  const no=rec.find(x=>x.kind==='normative_opt');const discB=no&&no.opts[no.i]==='B';
  if(!play&&(g.fatigue!==s0.fat||(!hasCard(g,I,'media')&&!discB)))issue('media','no jugar Medios alteró Fatiga/mano',seed);
},
// --- La identidad afgana contra Corazones y mentes ---
async identity_hearts(g,rec,seed,rng){
  const have=hasCard(g,I,'identity');const s0=snap(g);g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  try{await g.stratAction(S,'hearts')}catch(e){if(/^Error: fin/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}
  const id=rec.find(x=>x.kind==='react_identity');
  if(have&&!id){issue('identity','La identidad afgana no ofrecida contra Corazones y mentes',seed);return}
  if(!have&&id){issue('identity','Identidad ofrecida sin tenerla',seed);return}
  if(!have)return;if(!same(id.opts,['play','no']))issue('identity','opciones ≠ jugar/no jugar',seed);
  if(id.opts[id.i]!=='play'){cs('identity no');return}
  cs('identity sí');if(hasCard(g,I,'identity'))issue('identity','no descartada',seed);
  if(g.noResupply.I)issue('identity','Corazones y mentes cancelada pero impide el Reabastecimiento',seed);
  // bloques soviéticos no cambian (no se colocan DRAF) y los Rumores insurgentes no se retiran
  for(const b of Object.values(g.blocks)){const p=s0.b[b.id];if(b.side===S&&(p[0]!==b.loc))issue('identity','Corazones cancelada pero se movió un bloque soviético',seed);if(b.type==='irum'&&p[0]!==b.loc)issue('identity','Corazones cancelada pero se retiraron Rumores',seed)}
  const mu=rec.find(x=>x.kind==='identity_amb');
  const A=Object.values(g.blocks).filter(b=>b.side===I&&AREA[s0.b[b.id][0]]&&afg(s0.b[b.id][0])&&s0.b[b.id][1]!=='dis'&&BTYPE[b.type].or.amb!==undefined).map(b=>b.id);
  const need=A.filter(i=>s0.b[i][1]!=='amb');
  if(!mu){if(need.length)issue('identity','no se ofrece poner bloques en Emboscada habiendo '+need.length+' elegibles',seed);return}
  if(!sub(need,mu.items)||!sub(mu.items,A))issue('identity','bloques elegibles para Emboscada ≠ no desordenados, afganos y capaces de Emboscada',seed);
  const chosen=new Set(mu.sel.map(x=>x&&x.id?x.id:x));
  for(const b of Object.values(g.blocks)){const p=s0.b[b.id];if(b.side!==I)continue;const e=chosen.has(b.id)?'amb':p[1];if(b.orient!==e)issue('identity','orientación de '+b.id+' '+b.orient+' ≠ '+e,seed)}
},
// --- Determinación rusa contra Guerreros de Dios (acción) + efecto de la acción ---
async warriors_act(g,rec,seed,rng){
  const haveRD=hasCard(g,S,'russian');const s0=snap(g);
  const cand=Object.values(g.blocks).filter(b=>b.side===I&&AREA[b.loc]&&afg(b.loc)&&!['irum'].includes(b.type)).map(b=>b.id);
  g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  try{await g.stratAction(I,'warriors')}catch(e){if(/^Error: fin/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}
  const wa=rec.find(x=>x.kind==='warriors_act');
  if(!cand.length){if(wa||changed(g,s0).length)issue('warriors','sin bloques insurgentes no Rumores en Afganistán la carta debía no tener efecto',seed);cs('warriors sin candidatos');return}
  if(!wa){issue('warriors','no se pide el bloque a retirar',seed);return}
  if(!same(wa.opts,cand))issue('warriors','bloques a retirar ≠ bloques insurgentes no Rumores en Afganistán',seed);
  const rd=rec.find(x=>x.kind==='react_russian');
  if(haveRD&&!rd){issue('warriors','Determinación rusa no ofrecida en respuesta a Guerreros de Dios',seed);return}
  if(!haveRD&&rd)issue('warriors','Determinación rusa ofrecida sin tenerla',seed);
  const b=wa.opts[wa.i];
  if(rd&&rd.opts[rd.i]==='play'){cs('warriors cancelada');if(hasCard(g,S,'russian'))issue('warriors','Determinación no descartada',seed);if(changed(g,s0).length)issue('warriors','cancelada pero hubo cambios',seed);return}
  cs('warriors efecto');
  if(g.blocks[b].loc!=='pool')issue('warriors','el bloque insurgente no se retiró',seed);
  const a=s0.b[b][0];const dr=[];for(const nb of Object.keys(ADJ[a]))for(const i of ids(g,nb,S))if(s0.b[i]&&s0.b[i][0]===nb&&g.blocks[i].type==='draf')dr.push(i);
  // DRAF adyacentes tal y como estaban al jugar
  const dr0=Object.entries(s0.b).filter(([i,v])=>g.blocks[i].type==='draf'&&Object.keys(ADJ[a]).includes(v[0])).map(x=>x[0]);
  const wd=rec.find(x=>x.kind==='warriors_draf');
  const gone=dr0.filter(i=>g.blocks[i].loc==='pool');
  if(!dr0.length){if(wd||gone.length)issue('warriors','sin DRAF adyacentes no se debía eliminar ninguno',seed)}
  else{if(!wd&&dr0.length)issue('warriors','habiendo DRAF adyacentes no se pide cuál eliminar',seed);else{
      if(!sub(wd.opts,dr0))issue('warriors','opción de DRAF fuera de las áreas adyacentes',seed);
      const sig=new Set(dr0.map(i=>s0.b[i][0]+'/'+s0.b[i][1]));if(new Set(wd.opts.map(i=>s0.b[i][0]+'/'+s0.b[i][1])).size!==sig.size)issue('warriors','no se ofrece un DRAF de cada área/orientación adyacente',seed);
      if(gone.length!==1)issue('warriors','deben eliminarse exactamente 1 DRAF y se eliminaron '+gone.length,seed)}}
  if(g.fatigue!==s0.fat)issue('warriors','la Fatiga cambió (eliminar DRAF no aumenta Fatiga)',seed);
},
// --- La identidad afgana tras el combate ---
async identity_combat(g,rec,seed,rng){
  const have=hasCard(g,I,'identity');const cands=afgAreas();const area=cands[Math.floor(rng()*cands.length)];const s0=snap(g);
  const C=mkC(g,area,rng()<.5?S:I);g.C=C;g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  const zone=[area,...Object.keys(ADJ[area]).filter(n=>ADJ[area][n]!=='impassable')];
  const el=Object.values(g.blocks).filter(b=>b.side===I&&zone.includes(b.loc)&&!['irum','war'].includes(b.type)).map(b=>b.id);
  try{await g.identityAfterCombat(C)}catch(e){if(/^Error: fin/.test(String(e)))return 'skip';throw e}
  const ic=rec.find(x=>x.kind==='react_identity_c');
  if(have&&el.length&&!ic){issue('identity_c','La identidad no se ofrece tras el combate habiendo bloques insurgentes en/junto al área',seed);return}
  if(!(have&&el.length)&&ic){issue('identity_c','ofrecida '+(have?'sin bloques insurgentes en/junto al área':'sin tenerla'),seed);return}
  if(!ic)return;if(ic.opts[ic.i]!=='play'){cs('identity_c no');if(changed(g,s0).length)issue('identity_c','no jugar cambió bloques',seed);return}
  cs('identity_c sí');if(hasCard(g,I,'identity'))issue('identity_c','no descartada',seed);
  const oo=rec.filter(x=>x.kind==='identity_orient');
  const need=el.filter(i=>Object.keys(BTYPE[g.blocks[i].type].or).length>1);
  if(oo.length!==need.length)issue('identity_c','se pide orientación de '+oo.length+' bloques; deben ser los '+need.length+' con ≥2 orientaciones',seed);
  for(const x of oo){const bid=x.r.ctx.block;const exp=Object.keys(BTYPE[g.blocks[bid].type].or);if(!same(x.opts,exp))issue('identity_c','orientaciones ofrecidas a '+bid+' ≠ las del bloque',seed);if(g.blocks[bid].orient!==x.opts[x.i])issue('identity_c','orientación no aplicada',seed)}
  for(const b of Object.values(g.blocks))if(!el.includes(b.id)&&s0.b[b.id][1]!==b.orient)issue('identity_c','cambió la orientación de un bloque fuera del área/adyacentes',seed);
},
// --- Señores de la guerra (reacción): Fortaleza eliminada en combate ---
async warlords_react(g,rec,seed,rng){
  const w=Object.values(g.blocks).find(b=>b.type==='war'&&AREA[b.loc]);if(!w)return 'skip';
  const area=w.loc;const have=hasCard(g,I,'warlords');const s0=snap(g);const C=mkC(g,area,S);g.C=C;g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  // tablero tras eliminar la Fortaleza (para el cálculo de áreas insurgentes)
  const wasIn=area;g.moveBlock(w.id,'pool');const dests=AREAS.filter(a=>afg(a)&&!HW.has(a)&&a!==wasIn&&control(g,a)==='I');g.moveBlock(w.id,wasIn);w.orient=s0.b[w.id][1];
  try{await g.eliminateCombat(C,w)}catch(e){if(/^Error: fin/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}
  const rw=rec.find(x=>x.kind==='react_warlords');
  const offer=have&&dests.length>0;
  if(offer&&!rw){issue('warlords_react','no se ofrece la reacción con la carta y áreas insurgentes no Autopista',seed);return}
  if(!offer&&rw){issue('warlords_react','ofrecida sin carta o sin área válida',seed);return}
  if(!rw){if(g.control!==s0.ctl+1)issue('warlords_react','sin reacción: +1 Control esperado, Control '+g.control+' desde '+s0.ctl,seed);if(w.loc!=='pool')issue('warlords_react','la Fortaleza eliminada no está en la reserva',seed);cs('warlords sin oferta');return}
  if(rw.opts[rw.i]!=='play'){cs('warlords no');if(g.control!==s0.ctl+1)issue('warlords_react','no jugar: +1 Control esperado',seed);return}
  cs('warlords sí');const wp=rec.find(x=>x.kind==='warlord_place');
  if(!same(wp.opts,dests))issue('warlords_react','destinos ofrecidos ≠ áreas afganas insurgentes, no Autopista y distintas del área de combate',seed);
  if(g.control!==s0.ctl)issue('warlords_react','con la carta no debe aumentar el Control ('+g.control+' vs '+s0.ctl+')',seed);
  if(w.loc!==wp.opts[wp.i])issue('warlords_react','la Fortaleza no se colocó en el destino elegido',seed);
  if(hasCard(g,I,'warlords'))issue('warlords_react','carta no descartada',seed);
},
// --- Guerreros de Dios (reacción en combate): eliminar 1 muyahidín comprometido y sumar de nuevo su Impacto ---
async warriors_react(g,rec,seed,rng){
  const area=afgAreas()[Math.floor(rng()*afgAreas().length)];const mj=Object.values(g.blocks).filter(b=>b.side===I&&(b.type==='sun'||b.type==='shi'));
  if(!mj.length)return 'skip';const haveRD=hasCard(g,S,'russian');
  const C=mkC(g,area,I);const k=1+Math.floor(rng()*Math.min(3,mj.length));const com=mj.slice(0,k);
  for(const b of com){g.moveBlock(b.id,area);b.orient=['mob','fort','amb','dis'][Math.floor(rng()*4)];C.committed.add(b.id);C.cimp[b.id]=1+Math.floor(rng()*3);C.imp.I+=C.cimp[b.id]}
  if(!hasCard(g,I,'warriors'))g.hand.I.push(g.mkCard('warriors'));g.C=C;const s0=snap(g);const imp0=C.imp.I;
  g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  try{await g.playWarriors(C)}catch(e){if(/^Error: fin/.test(String(e)))return 'skip';throw e}
  const wt=rec.find(x=>x.kind==='warriors_target');if(!same(wt.opts,com.map(b=>b.id)))issue('warriors_react','objetivos ≠ muyahidines comprometidos',seed);
  const b=wt.opts[wt.i];const rd=rec.find(x=>x.kind==='react_russian');
  if(haveRD&&!rd)issue('warriors_react','Determinación rusa no ofrecida contra Guerreros de Dios (reacción)',seed);
  if(!haveRD&&rd)issue('warriors_react','Determinación ofrecida sin tenerla',seed);
  if(hasCard(g,I,'warriors'))issue('warriors_react','Guerreros no descartada',seed);
  if(rd&&rd.opts[rd.i]==='play'){cs('warriors_react cancelada');if(C.imp.I!==imp0||g.blocks[b].loc!==area)issue('warriors_react','cancelada pero hubo efecto',seed);return}
  cs('warriors_react efecto');
  if(C.imp.I!==imp0+C.cimp[b])issue('warriors_react','Impacto '+C.imp.I+' ≠ '+(imp0+C.cimp[b])+' (suma otra vez el Impacto del muyahidín)',seed);
  if(g.blocks[b].loc!=='pool')issue('warriors_react','el muyahidín no se eliminó',seed);
  if(g.fatigue!==s0.fat)issue('warriors_react','Fatiga cambió',seed);
},
// --- Spetsnaz (reacción): colocar en un área adyacente al combate no insurgente, en Emboscada ---
async spetsnaz_react(g,rec,seed,rng){
  const area=AREAS.filter(a=>afg(a)||kind(a)==='ssr')[Math.floor(rng()*40)%AREAS.filter(a=>afg(a)||kind(a)==='ssr').length];
  const C=mkC(g,area,I);g.C=C;g.hand.S=g.hand.S.filter(c=>c.k!=='spetsnaz');g.hand.S.push(g.mkCard('spetsnaz'));const s0=snap(g);
  const z=Object.values(g.blocks).find(b=>b.type==='spz');
  const exp=Object.keys(ADJ[area]).filter(n=>ADJ[area][n]!=='impassable'&&(afg(n)||kind(n)==='ssr'||kind(n)==='hq')&&control(g,n)!=='I');
  g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  const got=g.spetsnazDestinations(C);
  if(!same(got,exp))issue('spetsnaz_react','destinos {'+got.join()+'} ≠ {'+exp.join()+'}',seed);
  if(!exp.length)return 'skip';
  try{await g.playSpetsnazCombat(C)}catch(e){if(/^Error: fin/.test(String(e)))return 'skip';throw e}
  const sd=rec.find(x=>x.kind==='spetsnaz_dest');const d=sd.opts[sd.i];cs('spetsnaz_react');
  if(z.loc!==d||z.orient!=='amb')issue('spetsnaz_react','el Spetsnaz debe quedar en '+d+' en Emboscada; está en '+z.loc+'/'+z.orient,seed);
  if(hasCard(g,S,'spetsnaz'))issue('spetsnaz_react','carta no descartada',seed);
},
// --- Intervención de la CIA contra Puente/Transporte aéreo ---
async cia_air(g,rec,seed,rng){
  const sb=Object.values(g.blocks).filter(b=>b.side===S&&['inf','arm'].includes(b.type));if(sb.length<2)return 'skip';
  const to=afgAreas().filter(a=>!bl(g,a).some(b=>!sov(b)))[0];if(!to)return 'skip';
  const k=1+Math.floor(rng()*2);const grp=sb.slice(0,k);const from=grp.map(b=>b.loc);
  if(!hasCard(g,I,'cia')&&rng()<.7)g.hand.I.push(g.mkCard('cia'));const have=hasCard(g,I,'cia');const s0=snap(g);
  g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  try{await g.doSpecial(S,grp,from[0],{to,sp:'airlift'})}catch(e){if(/^Error: fin/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}
  const ci=rec.find(x=>x.kind==='react_cia_air');
  if(have&&!ci){issue('cia_air','CIA no ofrecida tras Transporte aéreo',seed);return}
  if(!have&&ci){issue('cia_air','CIA ofrecida sin tenerla',seed);return}
  if(!have){for(const b of grp)if(g.blocks[b.id].loc!==to)issue('cia_air','el grupo no llegó a destino',seed);return}
  if(ci.opts[ci.i]!=='play'){cs('cia_air no');if(g.fatigue!==s0.fat)issue('cia_air','Fatiga cambió sin jugar',seed);return}
  cs('cia_air sí:'+k);
  const el=grp.filter(b=>b.loc==='elim');const rest=grp.filter(b=>b.loc===to);
  if(el.length!==1)issue('cia_air','debe eliminarse exactamente 1 bloque del grupo ('+el.length+')',seed);
  for(const b of rest)if(b.orient!=='dis')issue('cia_air','el otro bloque debe quedar Desordenado',seed);
  // Fatiga: +1 por jugar la CIA y +1 por cada Infantería/Blindados/Spetsnaz eliminado por la CIA
  const fe=el.filter(b=>['inf','arm','spz'].includes(b.type)).length;
  if(g.fatigue!==Math.min(s0.fat+1+fe,9))issue('cia_air','Fatiga '+g.fatigue+' ≠ '+(s0.fat+1+fe)+' (+1 CIA, +'+fe+' bloque eliminado)',seed);
  if(k===2){const o=rec.find(x=>x.kind==='cia_elim');if(!o||!same(o.opts,grp.map(b=>b.id)))issue('cia_air','el soviético debe elegir cuál de los 2 bloques eliminar',seed)}
},
// --- Medios occidentales contra un arrollamiento soviético ---
async media_overrun(g,rec,seed,rng){
  const sb=Object.values(g.blocks).filter(b=>b.side===S&&b.type==='arm'&&AREA[b.loc]);const tg=afgAreas().filter(a=>bl(g,a).some(b=>!sov(b)));if(!sb.length||!tg.length)return 'skip';
  const area=tg[Math.floor(rng()*tg.length)];const grp=[sb[0]];const have=hasCard(g,I,'media');const s0=snap(g);const en=ids(g,area,I);
  g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  try{await g.doOverrun(S,grp,area,{need:1})}catch(e){if(/^Error: fin/.test(String(e))||e.constructor.name==='GameEnd'){cs('fin de partida durante la carta');return 'skip'}throw e}
  const md=rec.find(x=>x.kind==='react_media');
  if(have&&!md){issue('media_overrun','Medios no ofrecida ante un arrollamiento soviético',seed);return}
  if(!have&&md)issue('media_overrun','Medios ofrecida sin tenerla',seed);
  for(const i of en)if(g.blocks[i].loc!=='pool')issue('media_overrun','bloque arrollado no eliminado',seed);
  let fat=s0.fat;if(md&&md.opts[md.i]==='play')fat++;cs('media_overrun '+(md&&md.opts[md.i]));
  if(g.fatigue!==fat)issue('media_overrun','Fatiga '+g.fatigue+' ≠ '+fat,seed);
  // El arrollamiento insurgente NO permite Medios (sólo el soviético)
},
// --- Patrullas fronterizas (reacción): grupo insurgente que cruza una frontera internacional ---
async ebp_react(g,rec,seed,rng){
  const have=hasCard(g,S,'ebp');const ins=Object.values(g.blocks).filter(b=>b.side===I&&AREA[b.loc]&&!['irum','war'].includes(b.type));if(!ins.length)return 'skip';
  const b0=ins[Math.floor(rng()*ins.length)];const grp=[b0.id];const in0=b0.loc;
  g.intlGroups=[{ids:grp,area:in0}];g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
  const s0=snap(g);
  try{await g.ebpReaction()}catch(e){if(/^Error: fin/.test(String(e)))return 'skip';throw e}
  const re=rec.find(x=>x.kind==='react_ebp');
  if(have&&!re){issue('ebp_react','Patrullas no ofrecidas ante un grupo que cruzó una frontera internacional',seed);return}
  if(!have&&re){issue('ebp_react','Patrullas ofrecidas sin tenerla',seed);return}
  if(!have)return;
  if(re.opts.includes('no')===false)issue('ebp_react','falta «no jugar»',seed);
  if(re.opts[re.i]==='no'){cs('ebp_react no');if(g.blocks[b0.id].loc!==in0)issue('ebp_react','no jugar movió el grupo',seed);return}
  cs('ebp_react sí');const ci=rec.find(x=>x.kind==='react_cia');
  if(hasCard(g,I,'cia')&&!ci)issue('ebp_react','CIA no ofrecida contra la reacción de Patrullas',seed);
  if(ci&&ci.opts[ci.i]==='play'){if(g.blocks[b0.id].loc!==in0)issue('ebp_react','CIA cancela pero el grupo se eliminó',seed);if(g.fatigue!==s0.fat+1)issue('ebp_react','Fatiga tras CIA ≠ +1',seed);return}
  if(g.blocks[b0.id].loc!=='pool')issue('ebp_react','el grupo no se eliminó',seed);
}
};
(async()=>{const names=Object.keys(run);const t0=Date.now();
  F.limites=['Guerreros de Dios (acción): la carta dice «1 bloque insurgente no Rumores de un área de Afganistán»; se admite la Fortaleza del señor de la guerra (es un bloque, no Rumores)','Identidad afgana tras combate: «todos los bloques insurgentes en o adyacentes»; los Rumores y la Fortaleza sólo tienen la orientación Movilizado, por lo que no se pide elegir','Medios occidentales «en respuesta a… un arrollamiento soviético»: sólo ofrecida cuando arrolla el soviético','CIA contra Puente/Transporte aéreo: +1 Fatiga por jugar la carta (4.0) y +1 por cada Infantería/Blindados/Spetsnaz que elimine'];
  for(let n=0;n<N;n++){const seed=S0+n;const rng=makeRng(seed);const k=names[n%names.length];
    const g=board(rng);const rec=[];g.agents={S:agent(rng,rec,null),I:agent(rng,rec,null)};
    try{const r=await run[k](g,rec,seed,rng);if(r!=='skip'){F.casos++;cs(k)}}catch(e){if(process.env.DBG)console.log(e.stack);issue(k,'excepción: '+(e.stack||e.message).split('\n').slice(0,3).join(' | '),seed)}}
  F.ms=Date.now()-t0;fs.writeFileSync(OUT,JSON.stringify(F,null,1));console.log(JSON.stringify({casos:F.casos,cases:F.cases,ms:F.ms}));
  const by={};for(const i of F.issues){const key=i.c+': '+i.msg.replace(/\d+/g,'N').slice(0,100);(by[key]=by[key]||[]).push(i.seed)}
  for(const [k,v] of Object.entries(by))console.log(v.length+'× '+k+' (semillas '+v.slice(0,4)+')');process.exit(F.issues.length?1:0)})();

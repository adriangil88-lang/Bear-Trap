const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const gp=(g,side,bs)=>g.groupProps(side,bs);
const mk=(g,side,type,n,area)=>Array.from({length:n},()=>put(g,type,area));
const opts=(g,side,bs,from,fm=false)=>g.stepOptions(side,bs,g.groupProps(side,bs),[from],fm,from);
T([136,187],'Grupos de 1 a 9; 10 no se mueven',async()=>{
  const g=scene({});const b=[...mk(g,S,'inf',9,'kabul'),put(g,'arm','kabul')];A(!g.hasMoves(S,b,'kabul'),'10 bloques');
  const c=mk(g,S,'arm',1,'kandahar');A(g.hasMoves(S,c,'kandahar'),'1 bloque');
});
T([165,166,167,179,180,187],'Asignación base y por número de bloques',async()=>{
  const g=scene({});const f=(side,type,n,path,fm)=>{const bs=Array.from({length:n},()=>g.newBlock(type,'pool'));return g.allowance(side,g.groupProps(side,bs),path,fm)};
  const loc=['kabul','jalalabad'],hw=['kabul','z22'];
  eq(f(S,'inf',1,loc),1,'base');eq(f(S,'inf',3,loc),1);eq(f(S,'inf',4,loc),0,'4-6: -1');eq(f(S,'inf',6,loc),0);eq(f(S,'inf',7,loc),-1,'7-9: -2');
  eq(f(S,'inf',4,hw),2,'4 por autopista: 1+2-1');eq(f(S,'inf',7,hw),1,'7 por autopista: 1+2-2');
  eq(f(S,'inf',4,loc,true),1,'marcha forzada permite 4');
  const b=Array.from({length:4},()=>g.newBlock('inf','kabul'));A(g.stepOptions(S,b,g.groupProps(S,b),['kabul'],false,'kabul').every(o=>o.k!=='step'||o.to&&g.allowance(S,g.groupProps(S,b),['kabul',o.to],o.fm)>=1),'sin bono no se mueve');
  A(!g.stepOptions(S,b,g.groupProps(S,b),['kabul'],false,'kabul').some(o=>o.to==='jalalabad'&&!o.fm),'4 bloques por camino local necesitan marcha forzada');
});
T([173,148],'Sólo autopista: +1 insurgente, +2 soviético; entre SSR no cuenta para insurgentes',async()=>{
  const g=scene({});const bs=n=>Array.from({length:n},()=>g.newBlock('sun','pool'));
  eq(g.allowance(I,g.groupProps(I,bs(2)),['kabul','z22'],false),2);
  eq(g.allowance(I,g.groupProps(I,bs(2)),['ssr_east','ssr_uzbek'],false),1);
  eq(g.allowance(S,g.groupProps(S,[g.newBlock('inf','pool')]),['ssr_east','ssr_uzbek'],false),3);
  eq(M.AREA['ssr_east'].kind,'ssr');
});
T([174,175],'Marcha forzada +1, una vez por grupo',async()=>{
  const g=scene({});const bs=[g.newBlock('inf','pool')];const p=g.groupProps(S,bs);
  eq(g.allowance(S,p,['kabul','jalalabad'],true),2);
  const o=g.stepOptions(S,[put(g,'inf','kabul')],p,['kabul','jalalabad'],true,'jalalabad');
  A(o.every(x=>!x.fm),'ya marchado: no exige otra');
});
T([176,177,178,169],'Sólo blindados +1 (no por Difícil); Difícil −1 salvo 1 bloque/sólo Lashkar',async()=>{
  const g=scene({});const f=(side,type,n,path)=>{const bs=Array.from({length:n},()=>g.newBlock(type,'pool'));return g.allowance(side,g.groupProps(side,bs),path,false)};
  eq(f(S,'arm',2,['kandahar','jalalabad']),2,'solo blindados local');
  eq(f(S,'arm',2,['kandahar','tarinkot']),0,'difícil: sin bono y −1');
  eq(f(S,'inf',1,['kandahar','tarinkot']),1,'1 bloque: sin −1');
  eq(f(I,'lash',3,['kandahar','tarinkot']),1,'solo Lashkar: sin −1');
  eq(f(I,'sun',2,['kandahar','tarinkot']),0,'2 muyahidines: −1');
  eq(f(I,'lash',1,['z01','z02']),1);
});
T([172],'Ejemplo: 3 blindados + autopista + marcha forzada = 5',async()=>{
  const g=scene({});const a=[1,2,3].map(()=>g.newBlock('arm','pool'));
  eq(g.allowance(S,g.groupProps(S,a),['ssr_west','z03','herat'],true),5);
});
T([141],'Insurgentes paran al cruzar frontera internacional',async()=>{
  const g=scene({});const b=put(g,'sun','ssr_west');
  const ag=mkAgent({move_step:r=>r.options.findIndex(o=>o.to==='z03')});g.agents.I=ag;g.movedBlocks=new Set();g.handled=new Set();
  await g.moveGroup(I,[b],'ssr_west');eq(b.loc,'z03','para en z03 pudiendo seguir por autopista');
});
T([141,148],'Insurgentes paran de SSR a SSR',async()=>{
  const g=scene({});const b=put(g,'sun','ssr_east');g.agents.I=mkAgent({move_step:byK('step')});g.handled=new Set();
  const o=g.stepOptions(I,[b],g.groupProps(I,[b]),['ssr_east'],false,'ssr_east');const to=o.find(x=>x.to==='ssr_uzbek');A(to,'SSR→SSR permitido');
  g.agents.I=mkAgent({move_step:r=>r.options.findIndex(x=>x.to==='ssr_uzbek')});
  await g.moveGroup(I,[b],'ssr_east');eq(b.loc,'ssr_uzbek');
});
T([144],'DRAF no entra en la URSS',async()=>{
  const g=scene({});const d=put(g,'draf','z03');A(!opts(g,S,[d],'z03').some(o=>M.AREA[o.to].kind==='ssr'||M.AREA[o.to].kind==='hq'));
  A(opts(g,S,[put(g,'inf','z03')],'z03').some(o=>o.to==='ssr_west'),'infantería sí');
});
T([145],'Soviéticos no entran en Paquistán/Irán',async()=>{
  const g=scene({});const b=put(g,'inf','z25');A(!opts(g,S,[b],'z25').some(o=>o.to==='balochistan'||o.to==='iran'));
  A(opts(g,I,[put(g,'sun','z25')],'z25').some(o=>o.to==='balochistan'),'insurgentes sí');
});
T([146],'Insurgentes no entran en el Cuartel de Turkestán',async()=>{
  const g=scene({});const b=put(g,'sun','ssr_west');A(!opts(g,I,[b],'ssr_west').some(o=>o.to==='hq'));
});
T([147,31],'Sin movimiento directo entre Irán, Paquistán o SSR',async()=>{
  const g=scene({});for(const [a,b] of [['balochistan','iran'],['iran','ssr_west'],['waziristan','balochistan'],['iran','hq']]){
    const x=put(g,'sun',a);A(!opts(g,I,[x],a).some(o=>o.to===b),a+'→'+b)}
});
T([149],'Tras mover el bloque queda Movilizado',async()=>{
  const g=scene({});const b=put(g,'lash','z01','fort');g.agents.I=mkAgent({move_step:r=>r.options.findIndex(o=>o.k==='step')});g.handled=new Set();
  await g.moveGroup(I,[b],'z01');eq(b.orient,'mob');
});
T([143,159],'Cada frontera se cruza una vez por turno',async()=>{
  const g=scene({});const a=put(g,'lash','z01'),b=put(g,'lash','z01');g.handled=new Set();
  g.agents.I=mkAgent({move_step:r=>r.options.findIndex(o=>o.to==='maymana')});await g.moveGroup(I,[a],'z01');
  A(!opts(g,I,[b],'z01').some(o=>o.to==='maymana'),'frontera ya cruzada');A(opts(g,I,[b],'z01').some(o=>o.to==='z02'),'otra dirección');
});
T([150,156,157],'Restringida: no entrar en combate, sí arrollar',async()=>{
  const g=scene({});g.restricted=true;const e=put(g,'lash','z22');
  const two=mk(g,S,'inf',2,'kabul');A(!opts(g,S,two,'kabul').some(o=>o.to==='z22'),'2 contra 1: sin combate');
  const four=mk(g,S,'inf',4,'kabul');const o=opts(g,S,four,'kabul',true).filter(x=>x.to==='z22');
  A(o.some(x=>x.mode==='overrun')&&!o.some(x=>x.mode==='enter'),'solo arrollar');
  g.restricted=false;A(opts(g,S,two,'kabul').some(o=>o.to==='z22'&&o.mode==='enter'),'normal: entrar');
});
T([140],'El grupo para al entrar en área enemiga',async()=>{
  const g=scene({});put(g,'lash','z22');const b=put(g,'inf','kabul');g.handled=new Set();
  g.agents.S=mkAgent({move_step:r=>r.options.findIndex(o=>o.to==='z22'&&o.mode==='enter')});await g.moveGroup(S,[b],'kabul');
  eq(b.loc,'z22');A(g.pending.has('z22'),'combate pendiente');
});
T([181,182],'Puente aéreo: ≤2 bloques, no DRAF, HQ↔Kabul',async()=>{
  const g=scene({});const sp=(bs,a)=>g.specialMoves(S,bs,a).filter(x=>x.sp==='airbridge');
  A(sp([put(g,'inf','hq'),put(g,'arm','hq')],'hq').length===1);
  A(sp(mk(g,S,'inf',3,'hq'),'hq').length===0,'3 bloques');A(sp([put(g,'draf','hq')],'hq').length===0,'DRAF');
  eq(sp([put(g,'inf','kabul')],'kabul')[0].to,'hq');
  eq(g.specialMoves(I,[put(g,'sun','kabul')],'kabul').length,0,'solo soviético');
  A(sp([put(g,'inf','z22')],'z22').length===0,'solo desde HQ/Kabul');
});
// ---- Arrollamientos
T([189,190,191,192],'Umbrales de arrollamiento',async()=>{
  const g=scene({});const o=(side,type,n,from,to,n2,type2)=>{
    for(let i=0;i<n2;i++)put(g,type2,to);const bs=mk(g,side,type,n,from);
    return g.stepOptions(side,bs,g.groupProps(side,bs),[from],true,from).filter(x=>x.to===to&&x.mode==='overrun').length>0};
  A(o(S,'inf',4,'kabul','z22',1,'lash'),'4 vs 1');
  const g2=scene({});const t=(...a)=>{};
  const h=scene({});for(const [ty,n,cond] of [['inf',3,false],['arm',3,true]]){
    const hh=scene({});put(hh,'lash','z22');const bs=mk(hh,S,ty,n,'kabul');
    eq(hh.stepOptions(S,bs,hh.groupProps(S,bs),['kabul'],true,'kabul').some(x=>x.to==='z22'&&x.mode==='overrun'),cond,ty+n);}
  const h2=scene({});put(h2,'lash','z22');const bs2=[...mk(h2,S,'arm',2,'kabul'),put(h2,'srum','kabul')];
  A(h2.stepOptions(S,bs2,h2.groupProps(S,bs2),['kabul'],true,'kabul').some(x=>x.mode==='overrun'),'2 blindados + Rumores = 3 → arrolla');
  // insurgentes: 4 mixtos / 5 sólo Lashkar
  for(const [ty,n,cond] of [['lash',4,false],['lash',5,true],['sun',4,true]]){
    const hh=scene({});put(hh,'inf','z15');const bs=mk(hh,I,ty,n,'kabul');
    hh.pending=new Map();const o=hh.stepOptions(I,bs,hh.groupProps(I,bs),['kabul'],true,'kabul').some(x=>x.to==='z15'&&x.mode==='overrun');eq(o,cond,'insurgentes '+ty+n)}
  const h3=scene({});put(h3,'inf','z15');const bs3=[...mk(h3,I,'lash',4,'kabul'),put(h3,'irum','kabul')];
  A(h3.stepOptions(I,bs3,h3.groupProps(I,bs3),['kabul'],true,'kabul').some(x=>x.to==='z15'&&x.mode==='overrun'),'4 Lashkar + Rumores = 5');
});
T([193,195,194,196,197],'Efectos del arrollamiento',async()=>{
  const g=scene({ri:{ovr_art:byK('yes')}});g.gcount={S:0,I:0};
  const e=[put(g,'inf','z15'),put(g,'arm','z15')];const grp=mk(g,I,'lash',10,'kabul').slice(0,9);
  // eliminación + fatiga
  g.handled=new Set();g.movedBlocks=new Set();grp.forEach(b=>g.moveBlock(b.id,'z15'));
  await g.doOverrun(I,grp,'z15',{need:8});
  eq(g.blocksIn('z15',S).length,0,'enemigos eliminados');eq(g.fatigue,2,'+1 Fatiga por Infantería y Blindado');
  eq(g.blocksIn('z15',I).filter(b=>b.type==='art').length,1,'Lashkar → Artillería capturada');eq(g.blocksIn('z15',I).find(b=>b.type==='art').orient,'dis');
  A(g.lastOverrunStop,'cesa el movimiento');
  // opcionalidad: entrar y combatir en vez de arrollar
  const h=scene({});put(h,'lash','z22');const bs=mk(h,S,'inf',4,'kabul');
  const o=h.stepOptions(S,bs,h.groupProps(S,bs),['kabul'],true,'kabul').filter(x=>x.to==='z22');A(o.some(x=>x.mode==='overrun')&&o.some(x=>x.mode==='enter'),'no obligatorio');
  // los bloques soviéticos DRAF eliminados no dan Fatiga
  const k=scene({});const d=put(k,'draf','z15');k.eliminate(d.id,'overrun');eq(k.fatigue,0);
});
T([200,199],'Combate tras Reabastecimiento / movimiento: áreas con ambos bandos',async()=>{
  const g=scene({});put(g,'inf','kandahar');put(g,'lash','kandahar');put(g,'sun','z01');
  eq(g.combatAreas().join(),'kandahar');
});
T([1057],'Insurgentes que arrollan al cruzar una frontera internacional deben detenerse',async()=>{
  const log=[];const g=scene({ri:{move_step:r=>{const i=r.options.findIndex(o=>o.to==='z25'&&o.mode==='overrun');return i<0?r.options.findIndex(o=>o.k==='stop'):i}},logI:log});
  g.notify=async()=>{};g.handled=new Set();cards(g,'I',['SUN']);
  const grp=[1,2,3,4,5].map(()=>put(g,'lash','balochistan'));put(g,'draf','z25');
  const n0=g.find('draf').filter(b=>b.loc==='z25').length;eq(n0,1);
  await g.moveGroup(I,grp,'balochistan');
  eq(g.blocksIn('z25',S).length,0,'arrollado');
  eq(log.filter(x=>x.kind==='move_step').length,1,'sin segundo paso tras cruzar frontera internacional');
  A(grp.every(b=>b.loc==='z25'));
});
T([1368],'Medios occidentales en respuesta a un arrollamiento soviético: +1 Fatiga y se descarta',async()=>{
  const g=scene({ri:{react_media:byK('play')}});g.notify=async()=>{};g.handled=new Set();
  put(g,'lash','z15');cards(g,'I',['media']);const grp=mk(g,S,'inf',4,'kabul');grp.forEach(b=>g.moveBlock(b.id,'z15'));
  await g.doOverrun(S,grp,'z15',{need:4});
  eq(g.fatigue,1,'+1 Fatiga');eq(g.hand.I.length,0,'carta jugada');eq(g.disc.I.length,1,'al descarte insurgente');
  const h=scene({ri:{react_media:byK('no')}});h.notify=async()=>{};h.handled=new Set();put(h,'lash','z15');cards(h,'I',['media']);
  const g2=mk(h,S,'inf',4,'kabul');g2.forEach(b=>h.moveBlock(b.id,'z15'));await h.doOverrun(S,g2,'z15',{need:4});eq(h.fatigue,0);eq(h.hand.I.length,1,'si no juega la conserva');
});
T([1972],'CIA tras Puente aéreo de 2 bloques: el soviético elige cuál se elimina y el otro queda desordenado',async()=>{
  const g=scene({ri:{react_cia_air:byK('play')},rs:{cia_elim:r=>r.options.length-1}});g.notify=async()=>{};
  cards(g,'I',['cia']);const a=put(g,'inf','hq'),b=put(g,'arm','hq');
  await g.doSpecial(S,[a,b],'hq',{to:'kabul',sp:'airbridge'});
  eq(g.find('arm','elim').length,1,'eliminado el elegido (último)');eq(g.fatigue,2,'+1 Fatiga por Medios… no: CIA +1 y bloque eliminado +1');
  eq(a.orient,'dis','el otro queda desordenado');eq(g.hand.I.length,0);
});

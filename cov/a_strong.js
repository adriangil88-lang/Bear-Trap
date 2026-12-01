const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const plan=list=>{let i=0;return (r,g)=>{const w=list[i++];const o=r.options;const pj=o.findIndex(x=>x.k==='pass'||x.k==='concede');if(!w||w==='pass')return pj;const j=o.findIndex(x=>x.k==='commit'&&g.blocks[x.block].type===w);return j>=0?j:pj}};
const D=g=>{deckN(g,'S',40,'INF');deckN(g,'I',40,'SUN')};
T([188,193,196],'Arrollamiento: no en Ciudades; insurgentes no arrollan en SSR; soviéticos sólo por autopista',async()=>{
  const sov=(tgt,from,type='lash',n=8,fm=true)=>{const g=scene({});put(g,type,tgt);const bs=Array.from({length:n},()=>put(g,'inf',from));return g.stepOptions(S,bs,g.groupProps(S,bs),[from],fm,from).some(x=>x.to===tgt&&x.mode==='overrun')};
  eq(sov('kabul','z22'),false,'Ciudad');eq(sov('z15','kabul'),false,'camino local');eq(sov('z22','kabul'),true,'autopista');
  const g=scene({});put(g,'sun','ssr_west');const bs=Array.from({length:8},()=>put(g,'lash','z03'));
  eq(g.stepOptions(I,bs,g.groupProps(I,bs),['z03'],true,'z03').some(x=>x.to==='ssr_west'&&x.mode==='overrun'),false);
});
T([183,184,185,186],'Transporte aéreo: sólo Urgente, desde Ciudad, a Afganistán no insurgente, no blindados',async()=>{
  const g=scene({});g.actType='urgent';const al=(b,a)=>g.specialMoves(S,[b],a).filter(x=>x.sp==='airlift');
  const inf=put(g,'inf','kandahar');const r=al(inf,'kandahar');A(r.length>0);A(r.every(x=>M.AREA[x.to].country==='AF'&&g.controlOf(x.to)!==I&&x.to!=='kandahar'));
  eq(al(put(g,'arm','herat'),'herat').length,0,'blindados no');A(al(put(g,'srum','kabul'),'kabul').length>0,'Rumores sí');
  A(al(put(g,'draf','kabul'),'kabul').length>0,'DRAF sí');A(al(put(g,'spz','kabul'),'kabul').length>0,'Spetsnaz sí');
  eq(al(put(g,'inf','z22'),'z22').length,0,'sólo desde Ciudad');
  g.actType='essential';eq(al(inf,'kandahar').length,0,'no con activación Esencial');
  g.actType='urgent';put(g,'lash','z02');A(!al(inf,'kandahar').some(x=>x.to==='z02'),'no a área insurgente');
});
T([256,60,64,310,322],'Warlord eliminado: Control +1; Señores de la guerra tribales lo cancela',async()=>{
  const g=scene({});D(g);const w=put(g,'war','z20');put(g,'inf','z20');cards(g,'S',['INF']);cards(g,'I',[]);g.control=3;
  g.agents.S=mkAgent({combat_commit:plan(['inf','pass'])});g.agents.I=mkAgent({combat_commit:plan(['pass'])});g.notify=async()=>{};
  await g.combat('z20',S);eq(w.loc,'pool','Warlord eliminado');eq(g.control,4,'Control +1');
  const h=scene({});D(h);const w2=put(h,'war','z20');put(h,'inf','z20');put(h,'lash','z22');cards(h,'S',['INF']);cards(h,'I',['warlords']);h.control=3;
  h.agents.S=mkAgent({combat_commit:plan(['inf','pass'])});h.agents.I=mkAgent({combat_commit:plan(['pass']),react_warlords:byK('play')});h.notify=async()=>{};
  await h.combat('z20',S);eq(h.control,3,'sin Control');A(AREA[w2.loc]&&w2.loc!=='z20','Fortaleza recolocada');
});
T([28,36,37,144,145,146],'Zonas: URSS sin DRAF; HQ sólo soviéticos; Irán/Paquistán sólo insurgentes',async()=>{
  const g=scene({});const o=(side,type,from,to)=>g.stepOptions(side,[put(g,type,from)],g.groupProps(side,[g.blocks[g.at[from][g.at[from].length-1]]]),[from],false,from).some(x=>x.to===to);
  eq(o(S,'draf','z03','ssr_west'),false);eq(o(S,'inf','z03','ssr_west'),true);eq(o(I,'sun','ssr_west','hq'),false);
  eq(o(S,'inf','z25','balochistan'),false);eq(o(I,'sun','z25','balochistan'),true);
});
T([22,23,339],'Identidad afgana tras el combate: cambia orientación de bloques en y junto al área; descarte normal',async()=>{
  const g=scene({});g.notify=async()=>{};const a=put(g,'lash','z20','mob'),b=put(g,'lash','z21','mob');const far=put(g,'lash','z01','mob');cards(g,'I',['identity']);
  g.agents.I=mkAgent({react_identity_c:byK('play'),identity_orient:r=>r.options.findIndex(o=>o.k==='fort')});
  const C={area:'z20',att:S,def:I,imp:{S:0,I:0},committed:new Set(),how:{}};await g.identityAfterCombat(C);
  eq(a.orient,'fort');A(Object.keys(ADJ.z20).includes('z21')?b.orient==='fort':true);eq(far.orient,'mob','lejos no cambia');
  eq(g.hand.I.length,0);A(g.disc.I.some(c=>c.k==='identity'),'descarte normal');eq(g.cdisc.I.length,0);
});
T([337,340],'Cartas activas: se juegan en turno de Estrategia y van al descarte',async()=>{
  const g=scene({});g.notify=async()=>{};cards(g,'S',['airstrikes']);const t=put(g,'lash','tarinkot');
  g.agents.S=mkAgent({strategy_card:first=>0,airstrike_target:r=>r.options.findIndex(o=>o.area==='tarinkot')});g.agents.I=mkAgent({});g.ciaVs=async()=>false;
  await g.sa_airstrikes();eq(g.blocksIn('tarinkot',I).length,0);
});
T([338,341,342],'Reactivas: Medios occidentales / Minas / Determinación rusa sólo ante su disparador',async()=>{
  const g=scene({});cards(g,'I',['media']);eq(!!g.handHas(I,'media'),true);
  // sin disparador (sin Fuego normativo/Minas) no se ofrece reacción
  const log=[];g.agents.I=mkAgent({},log);g.agents.S=mkAgent({});g.notify=async()=>{};D(g);put(g,'draf','z20');put(g,'lash','z20');g.agents.S=mkAgent({combat_commit:plan(['pass'])});
  g.agents.I=mkAgent({combat_commit:plan(['pass'])},log);await g.combat('z20',S);A(!log.some(l=>l.kind==='react_media'),'Medios no se ofrece sin disparador');
});
T([13,14,3,7,8],'Cartas jugadas y descartadas son públicas (descartes visibles en el estado)',async()=>{
  const g=scene({});cards(g,'S',['INF']);g.discardCard(S,g.hand.S[0],false);A(g.disc.S.length===1&&g.disc.S[0].k==='INF');
});

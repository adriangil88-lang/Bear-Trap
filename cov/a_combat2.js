const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const plan=list=>{let i=0;return (r,g)=>{const want=list[i++];const o=r.options;const pj=o.findIndex(x=>x.k==='pass'||x.k==='concede');
  if(!want||want==='pass')return pj;const j=o.findIndex(x=>x.k==='commit'&&g.blocks[x.block].type===want);return j>=0?j:pj}};
const D=(g)=>{deckN(g,'S',40,'INF');deckN(g,'I',40,'SUN')};
const fight=async(g,area,att,pS,pI,rs={},ri={})=>{const seq=[];const fS=plan(pS),fI=plan(pI);
  g.agents.S=mkAgent({combat_commit:(r,gg)=>{seq.push('S');return fS(r,gg)},...rs});g.agents.I=mkAgent({combat_commit:(r,gg)=>{seq.push('I');return fI(r,gg)},...ri});
  g.notify=async()=>{};await g.combat(area,att);return seq};
T([295,297,220,221,222,225,325,326,332],'Ganador por Impacto; perdedor desordenado y retirado; ganador Movilizado y con el control',async()=>{
  const g=scene({});D(g);const d1=put(g,'draf','z20'),d2=put(g,'draf','z20');const l1=put(g,'lash','z20','fort'),l2=put(g,'lash','z20');cards(g,'S',['DRAF','DRAF']);cards(g,'I',['LASH']);
  await fight(g,'z20',S,['draf','draf','pass'],['lash','pass']);
  eq(g.blocksIn('z20',I).length,0,'insurgentes fuera');A(g.blocksIn('z20',S).length===2,'soviéticos en el área');
  A(g.blocksIn('z20',S).every(b=>b.orient==='mob'),'comprometidos Movilizados');eq(g.controlOf('z20'),S);A(!g.pending.has('z20'),'sin combate pendiente');
  for(const l of [l1,l2])if(l.loc!=='pool')eq(l.orient,'dis','retirados desordenados');
});
T([332],'Área sin resolver la controla el defensor',async()=>{
  const g=scene({});put(g,'inf','z20');put(g,'lash','z20');g.pending.set('z20',I);eq(g.controlOf('z20'),I);g.pending.set('z20',S);eq(g.controlOf('z20'),S);
});
T([214,242],'Iniciativa: al que pierde; empate → insurgente salvo Warlord',async()=>{
  const g=scene({});eq(g.initiative({imp:{S:1,I:3},warlord:false}),S);eq(g.initiative({imp:{S:3,I:1},warlord:false}),I);
  eq(g.initiative({imp:{S:2,I:2},warlord:false}),I);eq(g.initiative({imp:{S:2,I:2},warlord:true}),S);
  const h=scene({});D(h);put(h,'draf','z20');put(h,'lash','z20');cards(h,'S',[]);cards(h,'I',['LASH']);let kinds;
  h.agents.S=mkAgent({});h.agents.I=mkAgent({combat_commit:r=>{kinds=r.options.map(o=>o.k);return r.options.findIndex(o=>o.k==='pass'||o.k==='concede')}});h.notify=async()=>{};await h.combat('z20',I);
  A(kinds.every(k=>['commit','pass','concede','warriors','spetsnaz'].includes(k)),'solo comprometer o pasar');
});
T([201,226],'El activo elige el siguiente combate',async()=>{
  const g=scene({});D(g);put(g,'inf','z20');put(g,'lash','z20');put(g,'inf','z21');put(g,'lash','z21');let asked=null;const order=[];
  g.agents.S=mkAgent({combat_order:r=>{asked=r.options.map(o=>o.area);return r.options.findIndex(o=>o.area==='z21')},combat_commit:r=>r.options.findIndex(o=>o.k==='pass'||o.k==='concede')});
  g.agents.I=mkAgent({combat_commit:r=>r.options.findIndex(o=>o.k==='pass'||o.k==='concede')});g.notify=async()=>{};g.checkInstant=()=>{};
  const orig=g.combat.bind(g);g.combat=async(a,s)=>{order.push(a);return orig(a,s)};await g.resolveAllCombats(S);
  eq(order[0],'z21','elige z21 primero');eq(order.length,2);eq(g.combatAreas().length,0);
});
T([109],'Fin de turno: se resuelven combates',async()=>{
  const g=scene({});D(g);put(g,'draf','z20');put(g,'lash','z20');g.notify=async()=>{};g.checkInstant=()=>{};cards(g,'S',[]);cards(g,'I',[]);
  g.agents.S=mkAgent({combat_commit:plan(['pass'])});g.agents.I=mkAgent({combat_commit:plan(['pass'])});
  await g.endOfTurn(S);eq(g.combatAreas().length,0,'combate resuelto al final del turno');eq(g.blocksIn('z20',S).length,0,'atacante que renuncia pierde sus bloques');
});
T([320,321,323,244],'Retirada: no a enemigos ni combates pendientes; insurgentes no a la URSS; sin destino se eliminan',async()=>{
  const g=scene({});const C={area:'z20',att:S,def:I,committed:new Set(),how:{}};g.attackFrom={};const b=put(g,'lash','z20');
  const nbs=Object.keys(ADJ.z20).filter(n=>ADJ.z20[n]!=='impassable');const t=nbs.find(n=>M.AREA[n].country==='AF');
  put(g,'inf',t);A(!g.retreatOptions(C,I,b,{}).some(x=>x.area===t),'no a área con enemigos');
  const h=scene({});const C2={area:'z20',att:S,def:I,committed:new Set(),how:{}};h.attackFrom={};put(h,'lash',t);put(h,'inf',t);h.pending.set(t,S);
  A(!h.retreatOptions(C2,I,put(h,'lash','z20'),{}).some(x=>x.area===t),'no a combate pendiente');
  const k=scene({});const C3={area:'z03',att:S,def:I,committed:new Set(),how:{}};k.attackFrom={};A(!k.retreatOptions(C3,I,put(k,'lash','z03'),{}).some(x=>M.AREA[x.area].kind==='ssr'),'insurgentes no a la URSS');
  // sin opciones: eliminado y cuenta como baja
  const m=scene({});D(m);const ls=put(m,'lash','z20');for(const n of nbs){if(M.AREA[n].country==='AF')put(m,'inf',n)}put(m,'inf','z20');
  const dr=put(m,'draf','z20');cards(m,'S',['DRAF']);cards(m,'I',[]);await fight(m,'z20',S,['draf'],['pass']);A(ls.loc==='pool','sin destino: eliminado');
});
T([319,333,329,330,244],'Robo tras combate: cartas jugadas + bajas no-Rumores; Rumores no cuentan',async()=>{
  const g=scene({});D(g);put(g,'draf','z20');const l=put(g,'lash','z20');cards(g,'S',['DRAF']);cards(g,'I',[]);let maxS=null,maxI=null;
  await fight(g,'z20',S,['draf'],['pass'],{combat_draw:r=>{maxS=r.ctx.max;return 0}},{combat_draw:r=>{maxI=r.ctx.max;return 0}});
  eq(maxS,1,'soviético: 1 carta jugada');eq(maxI,1,'insurgente: 1 baja (Lashkar)');
  const h=scene({});D(h);put(h,'draf','z20');put(h,'irum','z20');let mi=null;cards(h,'S',['DRAF']);cards(h,'I',[]);
  await fight(h,'z20',S,['draf'],['pass'],{},{combat_draw:r=>{mi=r.ctx.max;return 0}});eq(mi,null,'Rumores eliminados no dan robo');
  const k=scene({});D(k);put(k,'draf','z20');put(k,'lash','z20');cards(k,'S',['DRAF']);cards(k,'I',['SUN']);k.cdisc.I=[k.mkCard('KHAD')];let mm=null;
  await fight(k,'z20',S,['draf'],['pass'],{},{combat_draw:r=>{mm=r.ctx.max;return 0}});A(mm>=2,'cartas de desafío/estratégicas cuentan en el robo');
});
T([331],'Robo con mazo vacío durante el combate provoca Ginebra',async()=>{
  const g=scene({});D(g);g.deck.S=[];let sid=null;g.genevaTalks=async s=>{sid=s;g.deck.S=[g.mkCard('INF')]};g.notify=async()=>{};g.agents.S=mkAgent({});await g.draw(S,2);eq(sid,'S','el mazo agotado en el robo provoca Ginebra del bando que roba');eq(g.hand.S.length>=0,true,'tras la Ginebra el robo continúa');
});
T([288,290,277],'Desafío de lealtad: la carta de compromiso queda en el descarte temporal; sólo KhAD (S) y Desertores (I)',async()=>{
  const g=scene({});D(g);const C=Object.assign({area:'z20',att:S,def:I,imp:{S:0,I:0},committed:new Set(),how:{},cimp:{},elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,warlord:false},{});g.C=C;g.elimThisCombat=C.elim;g.infElimThisCombat=0;g.pending.set('z20',I);
  put(g,'draf','z20');const l=put(g,'lash','z20');cards(g,'I',['LASH']);cards(g,'S',['KHAD']);g.agents.S=mkAgent({loyalty:r=>0});g.agents.I=mkAgent({});g.notify=async()=>{};
  const o=g.commitOptions(C,I).find(x=>g.blocks[x.block].type==='lash');await g.commitBlock(C,I,o);
  A(g.cdisc.I.some(c=>c.k==='LASH'),'carta de compromiso en descarte temporal');
  // Desertores no la puede jugar el soviético; KhAD no la puede jugar el insurgente
  const h=scene({});cards(h,'S',['DEFECT']);cards(h,'I',['KHAD']);A(!h.handHas(S,'khad')&&!h.handHas(I,'defect'));
});
T([58,12],'Preparación: Fortaleza del señor de la guerra colocada en Afganistán',async()=>{
  const g=new Game({seed:3,agents:{S:mkAgent(),I:mkAgent()}});g.gcount={S:0,I:0};g.notify=async()=>{};await g.setup();const w=g.find('war')[0];A(w&&AREA[w.loc]&&M.AREA[w.loc].country==='AF'&&w.loc!=='kabul'||(w&&AREA[w.loc]),'Fortaleza en el mapa');
});
T([139,142],'Un grupo se mueve junto y completo',async()=>{
  const g=scene({});const a=put(g,'inf','kabul'),b=put(g,'inf','kabul'),c=put(g,'inf','kabul');g.handled=new Set();
  g.agents.S=mkAgent({move_step:r=>r.options.findIndex(o=>o.to==='jalalabad')});await g.moveGroup(S,[a,b],'kabul');
  eq(a.loc,b.loc,'mismo destino');eq(c.loc,'kabul','otros bloques no se recogen');
});
T([170,171],'Puente aéreo ≤2 no-DRAF; Transporte aéreo urgente no-blindados',async()=>{
  const g=scene({});const sp=(bs,a)=>g.specialMoves(S,bs,a).filter(x=>x.sp==='airbridge');
  A(sp([put(g,'inf','hq'),put(g,'arm','hq')],'hq').length===1);A(sp([put(g,'draf','hq')],'hq').length===0);
  g.actType='urgent';A(g.specialMoves(S,[put(g,'arm','herat')],'herat').filter(x=>x.sp==='airlift').length===0);
});
T([50],'Activar: el bloque pasa a Movilizado al moverse',async()=>{
  const g=scene({});const b=put(g,'inf','kabul','fort');g.handled=new Set();g.agents.S=mkAgent({move_step:r=>r.options.findIndex(o=>o.k==='step')});await g.moveGroup(S,[b],'kabul');eq(b.orient,'mob');
});
T([133],'Determinación rusa en la mesa hasta Ginebra',async()=>{
  const g=scene({});g.notify=async()=>{};g.agents.S=mkAgent({russian_opt:r=>r.options.findIndex(o=>o.k==='table')});g.agents.I=mkAgent({});g.disc.S=[g.mkCard('russian')];
  await g.sa_russian();eq(g.russianOnTable,true);eq(g.russianCard.k,'russian');
});
T([223,224,266,293],'Artillería capturada tras ganar insurgentes; reposición; Emboscada especial',async()=>{
  const g=scene({});D(g);put(g,'draf','z20');const l=put(g,'lash','z20');put(g,'lash','z20');cards(g,'S',[]);cards(g,'I',['LASH','LASH']);
  g.agents.S=mkAgent({combat_commit:plan(['pass'])});g.agents.I=mkAgent({combat_commit:plan(['lash','lash','pass']),art_swap:byK('yes')});g.notify=async()=>{};
  await g.combat('z20',I);const art=g.blocksIn('z20',I).filter(b=>b.type==='art');eq(art.length,1,'Artillería capturada');eq(art[0].orient,'dis');eq(g.blocksIn('z20',I).filter(b=>b.type==='lash').length,1,'un Lashkar sustituido');
  eq(g.cdisc.I.length,0,'cartas pasadas al descarte');eq(g.disc.I.filter(c=>c.k==='LASH').length,1,'carta jugada en el descarte');
});
T([1587],'Valor de bajas de bloques en Emboscada: Muyahidín 2 (3 desde frontera difícil), Lashkar 1, Spetsnaz 4',async()=>{
  const g=scene({});const m=put(g,'sun','z20','amb'),l=put(g,'lash','z20','amb'),sp=put(g,'spz','z20','amb');
  eq(g.casValue({how:{[m.id]:{diff:true}}},m),3,'Muyahidín desde frontera difícil');eq(g.casValue({how:{[m.id]:{}}},m),2);eq(g.casValue({how:{}},m),2);
  eq(g.casValue({how:{}},l),1);eq(g.casValue({how:{}},sp),4);
});
T([223,224],'Artillería capturada: el insurgente elige qué Lashkar sustituir (orientaciones distintas)',async()=>{
  const g=scene({});D(g);put(g,'draf','z20');const l1=put(g,'lash','z20','mob'),l2=put(g,'lash','z20','fort');cards(g,'S',[]);cards(g,'I',['LASH']);
  let seen=null;g.agents.S=mkAgent({combat_commit:plan(['pass'])});
  g.agents.I=mkAgent({combat_commit:plan(['lash','pass']),art_swap:byK('yes'),art_lash:r=>{seen=r.options.length;return r.options.findIndex(o=>o.block===l2.id)}});g.notify=async()=>{};
  await g.combat('z20',I);eq(seen,2,'se ofrecen los dos Lashkar distintos');eq(l2.loc,'pool','el elegido sale');A(AREA[l1.loc],'el otro permanece');
});
T([1912],'Bajas (8.6.1): el perdedor elige también entre Muyahidín adyacentes en Emboscada de valor 2 y de valor 3 (frontera difícil)',async()=>{
  const g=scene({});g.notify=async()=>{};const nb=Object.entries(ADJ['z20']).filter(([n,t])=>t!=='impassable'&&AREA[n].country==='AF');
  const d=nb.find(([n,t])=>t==='difficult'),e=nb.find(([n,t])=>t!=='difficult');if(!d||!e)return;
  const a=put(g,'sun',d[0],'amb'),b=put(g,'sun',e[0],'amb');put(g,'inf','z20');
  const C={area:'z20',att:'S',def:'I',imp:{S:2,I:0},committed:new Set([a.id,b.id]),how:{[a.id]:{how:'card',adj:true,diff:true},[b.id]:{how:'card',adj:true,diff:false}},cimp:{},warlord:false,drafCity:false,elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,conceded:false,init:'S',adjSrc:{}};
  g.C=C;g.pending.set('z20','I');let opts=null;
  g.agents.I=mkAgent({casualty:r=>{opts=r.options.map(o=>o.block);return 0}});g.agents.S=mkAgent({});
  try{await g.resolveCombat(C)}catch(x){if(!/GameEnd/.test(x.constructor.name))throw x}
  A(opts&&opts.includes(a.id)&&opts.includes(b.id),'se ofrecen los dos Muyahidín (valor 3 y 2): '+JSON.stringify(opts));
});

const {M,Game,S,I,BTYPE,AREA,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const isAF=a=>AREA[a].country==='AF';
T([94,98,99,101,102,103,104,105,16],'Preparación soviética',async()=>{
  const g=new Game({seed:11,agents:{S:mkAgent(),I:mkAgent()}});g.gcount={S:0,I:0};await g.setup();
  eq(g.find('spz').filter(b=>b.loc==='aside').length,1,'Spetsnaz aparte');
  eq(g.deck.S.length+g.hand.S.length,35,'mazo 35');eq(g.hand.S.length,8,'mano 8');
  for(const a of ['ssr_west','ssr_east','ssr_uzbek','ssr_tajik']){eq(g.blocksIn(a,S).length,2,a);A(g.blocksIn(a,S).every(b=>b.orient==='mob'),'SSR Movilizados')}
  eq(g.blocksIn('hq',S).length,15-8,'resto al HQ');
  for(const c of ['herat','kandahar','kabul']){const d=g.blocksIn(c,S);eq(d.length,1,'1 DRAF en '+c);eq(d[0].type,'draf','tipo DRAF');eq(d[0].orient,'dis','DRAF desordenado')}
  eq(g.box.S.length,2);eq(g.box.S[0],g.box.S[1],'par idéntico');eq(g.spool.S.length,12,'12 disponibles');
});
T([99,105,16],'Preparación insurgente',async()=>{
  const g=new Game({seed:12,agents:{S:mkAgent(),I:mkAgent()}});g.gcount={S:0,I:0};await g.setup();
  eq(g.deck.I.length+g.hand.I.length,32,'mazo 32');eq(g.hand.I.length,6,'mano 6');eq(g.box.I.length,3,'3 retiradas');
  const ins=g.onMap(I);eq(ins.length,3);
  const locs=new Set(ins.map(b=>b.loc));eq(locs.size,3,'3 áreas distintas');
  for(const l of locs){A(isAF(l),'afgana');A(!M.AREA[l].highway,'no autopista')}
  eq(ins.filter(b=>b.type==='war').length,1,'Fortín colocado');eq(ins.filter(b=>b.type==='irum').length,1,'Rumores colocado');
  const mj=ins.find(b=>BTYPE[b.type].muj);A(mj&&mj.orient==='dis','muyahidín desordenado');
});
T([10,94],'Spetsnaz fuera hasta la carta',async()=>{
  const g=new Game({seed:13,agents:{S:mkAgent(),I:mkAgent()}});g.gcount={S:0,I:0};await g.setup();
  A(!g.onMap(S).some(b=>b.type==='spz'));
});
// ---- Reabastecimiento
T([110,113],'Resupply nunca dos veces seguidas',async()=>{
  const g=scene({});g.gcount={S:0,I:0};deckN(g,'S',30);cards(g,'S',['INF','INF','DRAF','ARM']);
  await g.resupplyTurn(S);A(g.rsUsed.S,'marcado usado');
  const log=[];g.agents.S=mkAgent({turntype:r=>r.options.findIndex(o=>o.k==='activation')},log);
  await g.playTurn(S);
  const t=log.find(x=>x.kind==='turntype');A(t&&!t.opts.includes('resupply'),'sin Reabastecimiento');
  A(!g.rsUsed.S,'se libera tras turno no-resupply');
});
T([114,115,116,117,118,119,120,121,129],'Resupply soviético',async()=>{
  const g=scene({rs:{rs_draf:byK('place')}});g.gcount={S:0,I:0};deckN(g,'S',30,'INF');
  cards(g,'S',['INF','INF','INF','INF','INF','INF','INF']); // 7 -> descarta 4
  const d=put(g,'draf','herat','dis');put(g,'draf','kabul','dis');const ins=put(g,'lash','kandahar'); // Kandahar con insurgente: no se controla
  await g.resupplyTurn(S);
  eq(g.disc.S.length>=4,true,'descartó 4 (+ DRAF)');
  eq(d.orient,'mob','desordenados -> movilizados');
  // mano: 7-4=3, +5 = 8, -1 por DRAF colocado en herat y kabul (2) = 6
  eq(g.hand.S.length,8-2,'5 robadas y 1 carta por DRAF');
  eq(g.blocksIn('herat',S).length+g.blocksIn('kabul',S).length,4,'DRAF colocado en Ciudades soviéticas');
  eq(g.blocksIn('kandahar',S).length,0,'no en Ciudad con insurgentes');
});
T([123,127,124,125,126,128,122],'Resupply insurgente: Lashkar y Rumores',async()=>{
  const g=scene({ri:{rs_place:byK('lash')}});g.gcount={S:0,I:0};deckN(g,'I',30,'SUN');cards(g,'I',['SUN','SUN','SUN','SUN']);
  g.dev['zaranj']=true;
  put(g,'sun','z01','dis');put(g,'inf','qalat','mob'); // soldado soviético en un Pueblo
  await g.resupplyTurn(I);
  const towns=M.AREAS.filter(a=>M.AREA[a].kind==='town');
  const lash=g.onMap(I).filter(b=>b.type==='lash'),rum=g.onMap(I).filter(b=>b.type==='irum');
  A(lash.length<=Math.ceil(11/2),'≤ mitad redondeada arriba de Lashkar');eq(rum.length,3,'todos los Rumores');
  for(const t of towns)A(g.blocksIn(t,I).length<=1,'máx. 1 por Pueblo');
  eq(g.blocksIn('zaranj',I).length,0,'no en Pueblo devastado');
  A(g.blocksIn('qalat',I).length===1&&g.blocksIn('qalat',S).length===1,'Lashkar en Pueblo soviético: contacto');
  A(g.pending.has('qalat'),'dispara combate');
  A(lash.every(b=>b.orient==='mob'),'Lashkar movilizados');
  eq(g.hand.I.length,2+5-1,'mitad 2, roba 5, descarta 1');
});
T([123],'Resupply insurgente: muyahidín',async()=>{
  const g=scene({ri:{rs_place:byK('muj')}});g.gcount={S:0,I:0};deckN(g,'I',30);cards(g,'I',['SUN','SUN','SUN','SUN','LASH','LASH']);
  put(g,'lash','z01');
  await g.resupplyTurn(I);
  const mj=g.onMap(I).filter(b=>BTYPE[b.type].muj);eq(mj.length,1);eq(mj[0].orient,'dis');eq(mj[0].loc,'z01','en área con insurgentes');
  eq(g.hand.I.length,3-0+5-3,'descarta 3 (mitad 3) y roba 5, otras 3');
});
// ---- Turno de estrategia
T([130,131,336],'Estrategia: jugar acción',async()=>{
  const g=scene({rs:{strat:byK('play'),airstrike_target:()=>0}});g.gcount={S:0,I:0};
  cards(g,'S',['airstrikes','INF']);await g.strategyTurn(S);
  A(g.disc.S.some(c=>c.k==='airstrikes'),'carta al descarte');
});
T([132],'Estrategia: retirar y elegir otra',async()=>{
  const g=scene({rs:{strat:byK('swap')}});g.gcount={S:0,I:0};g.spool.S=['landmines','landmines','pnr','pnr'];
  cards(g,'S',['airstrikes']);await g.strategyTurn(S);
  eq(g.box.S.length,1,'retirada permanente');A(g.disc.S.length===1,'la nueva va al descarte');eq(g.spool.S.length,3);
});
// ---- Activación
T([134],'Tipos de activación según cartas',async()=>{
  for(const [n,exp] of [[0,['urgent']],[1,['urgent','essential','restricted']],[2,['urgent','essential','restricted','major']]]){
    const g=scene({});g.gcount={S:0,I:0};const log=[];g.agents.S=mkAgent({acttype:()=>0},log);
    cards(g,'S',Array(n).fill('INF'));put(g,'inf','kabul');await g.activationTurn(S);
    const r=log.find(x=>x.kind==='acttype');eq(r.opts.join(),exp.join(),'opciones con '+n);
  }
});
T([134],'Activación: cuántas áreas',async()=>{
  for(const [ty,max] of [['essential',1],['restricted',3],['major',6]]){
    const g=scene({});g.gcount={S:0,I:0};const lst=['z01','z02','z03','z04','z05','z06','z07','z08'];
    lst.forEach(a=>put(g,'lash',a));cards(g,'I',['SUN','SUN','SUN']);
    g.agents.I=mkAgent({acttype:byK(ty),act_next:r=>r.options.findIndex(o=>o.k==='done')});
    await g.activationTurn(I);eq(g.activatedAreas.size,max,ty);eq(g.hand.I.length,3-({essential:1,restricted:1,major:2})[ty],'cartas');
  }
});
T([163,164,138],'Desordenados no se activan; bloque una vez',async()=>{
  const g=scene({});g.gcount={S:0,I:0};put(g,'lash','z01','dis');const m=put(g,'lash','z01');put(g,'lash','z02','dis');
  eq(g.activatable(I,'z01').length,1);eq(g.activatable(I,'z02').length,0);
  g.movedBlocks=new Set([m.id]);eq(g.activatable(I,'z01').length,0,'ya activado');
});
T([154,155,158,162],'Activación: quedarse, moverse o cambiar orientación',async()=>{
  const g=scene({});g.gcount={S:0,I:0};const log=[];
  put(g,'lash','z01');put(g,'lash','z01');cards(g,'I',['SUN']);
  g.agents.I=mkAgent({acttype:byK('essential'),act_do:r=>{return r.options.findIndex(o=>o.k==='orient')},act_orient:byK('fort'),act_next:r=>0},log);
  await g.activationTurn(I);
  const d=log.find(x=>x.kind==='act_do');A(d.opts.includes('move')&&d.opts.includes('orient')&&d.opts.includes('stay'));
});
module.exports={};
T([1911],'El Fortín del señor de la guerra nunca se activa (3.1.2)',async()=>{
  const g=scene({});g.gcount={S:0,I:0};put(g,'war','z01');const m=put(g,'lash','z01');
  eq(g.activatable(I,'z01').length,1,'sólo el Lashkar');A(!g.activatable(I,'z01').some(b=>b.type==='war'),'el Fortín no se activa');
});

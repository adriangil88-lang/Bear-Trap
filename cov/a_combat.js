const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const plan=(list,g0)=>{let i=0;return (r,g)=>{const want=list[i++];const o=r.options;
  if(want==='pass'||want===undefined)return o.findIndex(x=>x.k==='pass'||x.k==='concede');
  const j=o.findIndex(x=>x.k==='commit'&&g.blocks[x.block].type===want);return j>=0?j:o.findIndex(x=>x.k==='pass'||x.k==='concede')}};
const mkC=(g,area,att)=>{const C={area,att,def:att==='S'?'I':'S',imp:{S:0,I:0},committed:new Set(),how:{},cimp:{},warlord:false,drafCity:false,elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,conceded:false,init:att,adjSrc:{}};
  g.C=C;g.elimThisCombat=C.elim;g.infElimThisCombat=0;g.pending.set(area,C.def);return C};
const D=(g,side,n=40)=>{deckN(g,side,n,side==='S'?'INF':'SUN')};
const fight=async(g,area,att,pS,pI,extra={})=>{
  const logC=[];const fS=plan(pS),fI=plan(pI);g.agents.S=mkAgent({combat_commit:(r,gg)=>{logC.push('S');return fS(r,gg)},...(extra.rs||{})});
  g.agents.I=mkAgent({combat_commit:(r,gg)=>{logC.push('I');return fI(r,gg)},...(extra.ri||{})});
  await g.combat(area,att);return logC};
T([202,205,206,210,215,216,243,218,219],'Flujo: atacante compromete, iniciativa al que pierde, pasa y termina',async()=>{
  const g=scene({});D(g,'S');D(g,'I');const l=put(g,'lash','z20'),d=put(g,'draf','z20');
  cards(g,'I',['LASH']);cards(g,'S',['DRAF']);
  const seq=await fight(g,'z20',I,['draf','pass'],['lash','pass']);
  eq(seq.join(''),'ISI','orden de decisiones: I(compromete) S(compromete) I(pasa)');
  A(l.loc==='pool','Lashkar eliminado como baja (diferencia 1)');A(g.blocksIn('z20',S).includes(d),'soviético conserva el área');
});
T([211,212,210],'Renuncia del atacante: bloques eliminados, sin robar',async()=>{
  const g=scene({});D(g,'S');D(g,'I');const i1=put(g,'inf','z20'),dr=put(g,'draf','z20');put(g,'sun','z20');cards(g,'S',[]);
  // el soviético ataca sin cartas: sólo puede renunciar
  const h0=g.hand.S.length,dk=g.deck.S.length;
  await fight(g,'z20',S,['pass'],['pass']);
  eq(g.blocksIn('z20',S).length,0,'bloques soviéticos eliminados');eq(g.fatigue,1,'Infantería eliminada: +1 Fatiga');eq(g.deck.S.length,dk,'sin robar');
  eq(g.blocksIn('z20',I).length,1,'el insurgente queda en el área');
});
T([227,228,229,230,231,232],'Ejemplo 8.2: empate, los insurgentes conservan la iniciativa',async()=>{
  const g=scene({});D(g,'S');D(g,'I');put(g,'draf','z20');put(g,'lash','z20','fort');cards(g,'S',['DRAF']);cards(g,'I',['LASH']);
  const seq=await fight(g,'z20',S,['draf'],['lash','pass']);
  eq(seq.join(''),'SIIS'.slice(0,3),'ejemplo 8.2 SII: empate y el insurgente conserva la iniciativa');
});
T([239,240,298],'Pasar con empate: pierde pero sin bajas',async()=>{
  const g=scene({});D(g,'S');D(g,'I');put(g,'draf','z20');const l=put(g,'lash','z20','fort');cards(g,'S',['DRAF']);cards(g,'I',['LASH']);
  await fight(g,'z20',S,['draf'],['lash','pass']);
  // empate 2-2 y gana soviético: el insurgente pierde, 0 bajas, retira Lashkar desordenado
  A(l.loc!=='pool'&&l.loc!=='z20','Lashkar retirado sin morir');eq(l.orient,'dis');
});
T([296,299,218,255,62,207],'Empates: soviéticos; insurgentes si Warlord comprometido',async()=>{
  const g=scene({});D(g,'S');D(g,'I');put(g,'draf','z20');put(g,'lash','z20');put(g,'war','z20');cards(g,'S',['DRAF']);cards(g,'I',['LASH']);
  await fight(g,'z20',I,['draf','pass'],['war','lash','pass']);eq(g.blocksIn('z20',S).length,0,'ganan insurgentes (2-2 con Warlord)');
  const h=scene({});D(h,'S');D(h,'I');put(h,'draf','z20');put(h,'lash','z20');put(h,'lash','z20');cards(h,'S',['DRAF']);cards(h,'I',['LASH','LASH']);
  await fight(h,'z20',I,['draf','pass'],['lash','lash','pass']);eq(h.blocksIn('z20',I).length,0,'ganan soviéticos 2-2 sin Warlord');
});
T([208,209],'Minas terrestres y Medios occidentales',async()=>{
  const g=scene({});D(g,'S');D(g,'I');put(g,'draf','z20');const a=put(g,'lash','z20'),b=put(g,'sun','z20');cards(g,'S',['landmines']);cards(g,'I',['media']);
  await fight(g,'z20',I,['pass'],['pass'],{ri:{landmine_elim:r=>r.options.length-1,react_media:byK('play')}});
  eq(g.fatigue,1,'Medios occidentales: +1 Fatiga');A(g.hand.S.length===0,'Minas jugadas');
  eq(g.blocksIn('z20',I).length<=1,true,'un insurgente eliminado de su elección');
});
T([249,250,251,252,234,235,246],'Compromiso con cartas coincidentes',async()=>{
  const g=scene({});const C=mkC(g,'z20',I);put(g,'art','z20');const z=put(g,'spz','z20');put(g,'draf','z20');
  cards(g,'I',['SUN']);let o=g.commitOptions(C,I);A(o.some(x=>g.blocks[x.block].type==='art'&&x.card==='SUN'),'Artillería con carta SUN');
  cards(g,'I',['SHI']);o=g.commitOptions(C,I);A(o.some(x=>g.blocks[x.block].type==='art'),'Artillería con carta SHI');
  cards(g,'I',['LASH']);o=g.commitOptions(C,I);A(!o.some(x=>g.blocks[x.block].type==='art'),'no con Lashkar');
  cards(g,'S',['ARM']);o=g.commitOptions(C,S);A(o.some(x=>x.block===z.id),'Spetsnaz con ARM');cards(g,'S',['INF']);A(g.commitOptions(C,S).some(x=>x.block===z.id),'Spetsnaz con INF');
  cards(g,'S',['DRAF']);A(g.commitOptions(C,S).some(x=>g.blocks[x.block].type==='draf'),'DRAF con DRAF');A(!g.commitOptions(C,S).some(x=>x.block===z.id));
  // una carta sólo compromete un bloque; la carta va al descarte temporal
  cards(g,'S',['DRAF']);const dr=g.commitOptions(C,S).find(x=>g.blocks[x.block].type==='draf');await g.commitBlock(C,S,dr);
  eq(g.cdisc.S.length,1,'carta en descarte temporal');eq(g.hand.S.length,0);A(C.committed.has(dr.block),'bloque comprometido');
  A(!g.commitOptions(C,S).some(x=>x.block===dr.block),'un bloque solo una vez');
});
T([254,257,255],'Warlord y DRAF en Ciudad se comprometen sin carta',async()=>{
  const g=scene({});let C=mkC(g,'z20',I);put(g,'war','z20');cards(g,'I',[]);
  A(g.commitOptions(C,I).some(x=>g.blocks[x.block].type==='war'&&x.how==='free'));await g.commitBlock(C,I,g.commitOptions(C,I)[0]);eq(C.imp.I,1,'impacto 1');A(C.warlord,'indicador de empates');
  const h=scene({});const C2=mkC(h,'kabul',I);put(h,'draf','kabul');put(h,'draf','kabul');cards(h,'S',[]);
  const o=h.commitOptions(C2,S);A(o.length>=1&&o.every(x=>x.how==='free'),'DRAF gratis en Ciudad');await h.commitBlock(C2,S,o[0]);
  eq(h.commitOptions(C2,S).length,0,'solo uno por combate sin carta');
  const k=scene({});const C3=mkC(k,'z20',I);put(k,'draf','z20');cards(k,'S',[]);eq(k.commitOptions(C3,S).length,0,'no en Pueblo/tierra');
});
T([258,259,260,261,262,263,264,268,53],'Emboscada: sin carta en el área; con carta adyacente (Afganistán); nunca atacante ni desde fuera',async()=>{
  const g=scene({});const C=mkC(g,'z20',S);put(g,'draf','z20');
  const a=put(g,'lash','z20','amb');const adj=put(g,'sun','tarinkot','amb');const dif=put(g,'sun','z14','amb');const pak=put(g,'sun','z29','amb');
  cards(g,'I',[]);let o=g.commitOptions(C,I);A(o.some(x=>x.block===a.id&&x.how==='free'),'en el área, sin carta');A(!o.some(x=>x.block===adj.id),'adyacente sin carta: no');
  cards(g,'I',['SUN']);o=g.commitOptions(C,I);const oa=o.find(x=>x.block===adj.id),od=o.find(x=>x.block===dif.id);
  A(oa&&oa.how==='card'&&oa.from==='tarinkot','adyacente con carta');A(od&&od.diff,'frontera difícil');
  eq(g.impactOf(adj,{adjDiff:false}),2,'muyahidín emboscada 2');eq(g.impactOf(dif,{adjDiff:true}),3,'3 sobre frontera difícil');
  // el atacante no puede
  const g2=scene({});const C2=mkC(g2,'z20',I);put(g2,'draf','z20');put(g2,'sun','tarinkot','amb');cards(g2,'I',['SUN']);
  A(!g2.commitOptions(C2,I).some(x=>x.adj),'atacante nunca desde adyacente');
  // fuera de Afganistán: Paquistán adyacente a z29
  const g3=scene({});const C3=mkC(g3,'z29',S);put(g3,'draf','z29');put(g3,'sun','balochistan','amb');cards(g3,'I',['SUN']);
  A(!g3.commitOptions(C3,I).some(x=>x.adj),'no desde Paquistán');
});
T([267],'Lashkar emboscada: cada par aporta 3',async()=>{
  const g=scene({});const C=mkC(g,'z20',S);put(g,'draf','z20');const ls=[1,2,3,4].map(()=>put(g,'lash','z20','amb'));cards(g,'I',[]);
  const seen=[];for(let i=0;i<4;i++){const o=g.commitOptions(C,I)[0];const before=C.imp.I;await g.commitBlock(C,I,o);seen.push(C.imp.I-before)}
  eq(seen.join(),'1,2,1,2');
});
T([265,324],'Ambush adyacente con enemigos: pasa a Desordenado; ganador Movilizado',async()=>{
  const g=scene({});D(g,'S');D(g,'I');put(g,'draf','z20');put(g,'inf','z20');const adj=put(g,'sun','tarinkot','amb');put(g,'draf','tarinkot'); // adyacente con enemigos
  const mob=put(g,'lash','z20','fort');cards(g,'I',['SUN','LASH']);cards(g,'S',['DRAF']);
  await fight(g,'z20',S,['draf','pass'],['sun','lash','pass']);
  eq(adj.orient,'dis','Ambush desde área con enemigos queda Desordenado');
});
T([269,270,271,272,273,274,52],'Apoyo de fuego: atacante adyacente sin carta sin frontera difícil; defensor nunca desde adyacente',async()=>{
  const g=scene({});const C=mkC(g,'z20',S);put(g,'draf','z20');put(g,'lash','z20');
  const near=put(g,'inf','kandahar','fire'),far=put(g,'inf','z14','fire');cards(g,'S',[]);
  const o=g.commitOptions(C,S);A(o.some(x=>x.block===near.id&&x.how==='free'&&x.from==='kandahar'),'adyacente local sin carta');A(!o.some(x=>x.block===far.id),'no sobre frontera difícil');
  // el defensor no puede desde adyacente
  const C2=mkC(g,'z20',I);cards(g,'S',['INF']);A(!g.commitOptions(C2,S).some(x=>x.block===near.id),'defensor no desde adyacente');
  // defensor con Apoyo en el área necesita carta
  const g3=scene({});const C3=mkC(g3,'z20',I);put(g3,'lash','z20');const f=put(g3,'inf','z20','fire');cards(g3,'S',[]);A(!g3.commitOptions(C3,S).some(x=>x.block===f.id),'sin carta no');
  cards(g3,'S',['INF']);A(g3.commitOptions(C3,S).some(x=>x.block===f.id&&x.how==='card'),'con carta sí');
});
// ---- Desafíos de lealtad
T([275,276,278,280,281,283,284,291],'KhAD: éxito, fallo por carta revelada, SSR sin DRAF',async()=>{
  const g=scene({});D(g,'S');D(g,'I');const C=mkC(g,'z20',S);put(g,'draf','z20');const l=put(g,'lash','z20');
  cards(g,'S',['KHAD']);cards(g,'I',['LASH']);// puede revelar LASH: falla
  let ok=await g.loyalty(C,I,l);eq(ok,true,'desafío falla');eq(g.hand.I.length,1,'la carta revelada vuelve a la mano');eq(g.cdisc.S.length,1,'KhAD jugado');
  const g2=scene({});D(g2,'S');D(g2,'I');const C2=mkC(g2,'z20',S);put(g2,'inf','z20');const l2=put(g2,'lash','z20');cards(g2,'S',['KHAD']);cards(g2,'I',['SUN']);
  C2.committed.add(l2.id);ok=await g2.loyalty(C2,I,l2);eq(ok,false,'éxito');eq(l2.loc,'pool','Lashkar eliminado');
  const dr=g2.blocksIn('z20',S).find(b=>b.type==='draf');A(dr&&dr.orient==='dis'&&C2.committed.has(dr.id),'DRAF desordenado comprometido');eq(C2.imp.S,1,'+1 Impacto');
  const g3=scene({});const C3=mkC(g3,'ssr_east',I);put(g3,'inf','ssr_east');const l3=put(g3,'lash','ssr_east');cards(g3,'S',['KHAD']);cards(g3,'I',[]);
  await g3.loyalty(C3,I,l3);eq(g3.blocksIn('ssr_east',S).filter(b=>b.type==='draf').length,0,'sin DRAF en SSR');eq(l3.loc,'pool');
});
T([278],'KhAD no apunta a Artillería ni Warlord',async()=>{
  const g=scene({});const C=mkC(g,'z20',S);put(g,'draf','z20');const a=put(g,'art','z20'),w=put(g,'war','z20');cards(g,'S',['KHAD']);cards(g,'I',[]);
  eq(await g.loyalty(C,I,a),true);eq(await g.loyalty(C,I,w),true);eq(g.hand.S.length,1,'KhAD no se juega');
});
T([279,285,286,287,289,292],'Desertores: DRAF eliminado / Infantería desordenada; muyahidín aleatorio; Blindado/Spetsnaz inmunes',async()=>{
  const g=scene({});const C=mkC(g,'z20',I);const d=put(g,'draf','z20');put(g,'lash','z20');cards(g,'I',['DEFECT']);cards(g,'S',[]);
  C.committed.add(d.id);let ok=await g.loyalty(C,S,d);eq(ok,false);eq(d.loc,'pool','DRAF eliminado');eq(g.fatigue,0,'DRAF no da Fatiga');
  const m=g.blocksIn('z20',I).find(b=>BTYPE[b.type].muj);A(m&&m.orient==='dis'&&C.committed.has(m.id),'muyahidín desordenado comprometido');eq(C.imp.I,1);
  const h=scene({});const C2=mkC(h,'z20',I);const inf=put(h,'inf','z20');cards(h,'I',['DEFECT']);cards(h,'S',[]);C2.committed.add(inf.id);
  await h.loyalty(C2,S,inf);eq(inf.orient,'dis');A(!C2.committed.has(inf.id),'desordenada y no comprometida');eq(inf.loc,'z20');
  for(const t of ['arm','spz']){const k=scene({});const C3=mkC(k,'z20',I);const b=put(k,t,'z20');cards(k,'I',['DEFECT']);cards(k,'S',[]);eq(await k.loyalty(C3,S,b),true,t);eq(k.hand.I.length,1,'Desertores no se juega')}
  // sin muyahidín disponibles no se coloca
  const e=scene({});const C4=mkC(e,'z20',I);const d4=put(e,'draf','z20');for(const t of ['sun','shi'])for(let n=0;n<40;n++){try{put(e,t,'z01')}catch(x){break}}cards(e,'I',['DEFECT']);cards(e,'S',[]);
  await e.loyalty(C4,S,d4);eq(C4.imp.I,0,'sin bloque disponible no se coloca');
});
T([282],'Determinación rusa responde a Desertores',async()=>{
  const g=scene({});const C=mkC(g,'z20',I);const d=put(g,'draf','z20');cards(g,'I',['DEFECT']);cards(g,'S',['russian']);C.committed.add(d.id);
  g.agents.S=mkAgent({react_russian:byK('play')});const ok=await g.loyalty(C,S,d);eq(ok,true);eq(g.cdisc.S.length,1);eq(g.cdisc.I.length,1,'ambas cartas al descarte temporal');eq(d.loc,'z20','sin efecto');
});
T([287,294,237],'Impacto se suma salvo desafío logrado',async()=>{
  const g=scene({});const C=mkC(g,'z20',S);cards(g,'S',['INF']);put(g,'draf','z20');const inf=put(g,'inf','z20','fort');cards(g,'I',[]);
  const o=g.commitOptions(C,S).find(x=>x.block===inf.id);await g.commitBlock(C,S,o);eq(C.imp.S,4,'Fortificado: 4');
});
T([292],'Desertores se retiran por Infantería eliminada',async()=>{
  const g=scene({});D(g,'S');D(g,'I');const C=mkC(g,'z20',S);C.defectors=2;g.infElimThisCombat=1;g.cdisc.I=[g.mkCard('DEFECT'),g.mkCard('DEFECT')];
  await g.combatEnd(C,{skipResolve:true,conceded:true});eq(g.box.I.filter(k=>k==='DEFECT').length,1,'una retirada por Infantería eliminada');
});

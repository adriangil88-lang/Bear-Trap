const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const run=async(g,fn)=>{g.notify=async()=>{};try{await fn()}catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))throw e}};
T([1901],'Determinación rusa (Acción): la Infantería recuperada se coloca en la sede con la orientación que elige el soviético',async()=>{
  const g=scene({});const inf=g.find('inf')[0];g.moveBlock(inf.id,'elim');let seen=null;
  g.agents.S=mkAgent({russian_opt:byK('resup'),russian_orient:r=>{seen=r.options.map(o=>o.k);return r.options.findIndex(o=>o.k==='fort')},rs_discard:()=>0,rs_draw:r=>r.options.length-1});g.agents.I=mkAgent({});
  g.resupplyTurn=async()=>{};await run(g,()=>g.sa_russian());
  eq(inf.loc,'hq');eq(inf.orient,'fort','orientación elegida');A(seen&&seen.includes('mob')&&seen.includes('dis'),'se ofrecen todas las orientaciones');
});
T([1902],'Corazones y mentes: coloca un DRAF desordenado en cada Ciudad soviética (obligatorio) y retira los Rumores',async()=>{
  const g=scene({});deckN(g,'S',3);let asked=false;g.agents.S=mkAgent({hearts_draf:()=>{asked=true;return 0}});g.agents.I=mkAgent({});
  put(g,'irum','z20');await run(g,()=>g.sa_hearts());
  for(const c of ['herat','kandahar','kabul']){const d=g.blocksIn(c,S).filter(b=>b.type==='draf');eq(d.length,1,'un DRAF en '+c);eq(d[0].orient,'dis')}
  eq(asked,false,'sin elección si hay DRAF suficientes');eq(g.blocksIn('z20',I).length,0,'Rumores retirados');A(g.noResupply.I);
});
T([1903],'Patrullas fronterizas (reacción): se eliminan todos los bloques del grupo, no sólo uno',async()=>{
  const g=scene({});g.hand.S=[g.mkCard('ebp')];const a=put(g,'lash','iran'),b=put(g,'lash','iran'),c=put(g,'sun','iran');
  g.intlGroups=[{ids:[a.id,b.id,c.id],area:'iran'}];g.agents.S=mkAgent({react_ebp:r=>0});g.agents.I=mkAgent({});
  await run(g,()=>g.ebpReaction());for(const x of [a,b,c])eq(x.loc,'pool','bloque eliminado');
});
T([1904,133],'Ginebra: la Determinación rusa en la mesa da +1 Control al inicio y se baraja con el nuevo mazo',async()=>{
  const g=scene({});deckN(g,'S',2,'INF');deckN(g,'I',2,'SUN');g.control=2;g.highwayConnected=()=>false;
  const rc=g.mkCard('russian');g.russianCard=rc;g.russianOnTable=true;g.agents.S=mkAgent({gen_cards:()=>0,gen_move_hq:()=>0});g.agents.I=mkAgent({});
  await run(g,()=>g.genevaTalks(S));eq(g.control,2,'+1 de la carta y −1 por la autopista');eq(g.russianCard,null);
  A(g.deck.S.some(c=>c.id===rc.id),'la carta descartada entra en el mazo reorganizado');
});
T([1905],'Ginebra: con un Rumor insurgente en una SSR al inicio, la Determinación rusa no da Control',async()=>{
  const g=scene({});deckN(g,'S',2,'INF');deckN(g,'I',2,'SUN');g.control=2;g.highwayConnected=()=>false;put(g,'irum','ssr_west');
  g.russianCard=g.mkCard('russian');g.russianOnTable=true;g.agents.S=mkAgent({gen_cards:()=>0});g.agents.I=mkAgent({});
  await run(g,()=>g.genevaTalks(S));eq(g.control,1,'sólo −1 por la autopista');
});
T([1906],'Guerreros de Dios: el muyahidín se ELIMINA (cuenta como baja para la reposición) y su impacto se suma otra vez',async()=>{
  const g=scene({});const m1=put(g,'sun','z10');g.hand.I=[g.mkCard('warriors')];const C={area:'z10',att:S,def:I,imp:{S:0,I:0},committed:new Set([m1.id]),how:{},cimp:{[m1.id]:2},elim:{S:0,I:0}};g.C=C;g.elimThisCombat=C.elim;
  g.agents.I=mkAgent({warriors_target:()=>0});g.agents.S=mkAgent({});await run(g,()=>g.playWarriors(C));
  eq(C.imp.I,2,'impacto sumado');eq(m1.loc,'pool');eq(C.committed.has(m1.id),false);eq(C.elim.I,1,'cuenta como baja en la reposición');
});
T([1907],'Artillería capturada: tiene orientación de Apoyo de fuego con 2 de Impacto (pegatina impresa)',async()=>{
  A(BTYPE.art.or.fire===2,'Fire 2');const g=scene({});const a=put(g,'art','z10','fire');eq(g.impactOf(a),2);
});
T([1908],'Spetsnaz reactivo: un Pueblo vacío es de control insurgente y no es destino válido',async()=>{
  const g=scene({});const area='z10';const nbs=Object.entries(ADJ[area]).filter(([n,t])=>t!=='impassable'&&AREA[n].kind==='town').map(x=>x[0]);
  const t=nbs[0];if(!t)return;const C={area,committed:new Set()};
  A(!g.spetsnazDestinations(C).includes(t),'pueblo vacío insurgente excluido');put(g,'inf',t);A(g.spetsnazDestinations(C).includes(t),'con un bloque soviético sí');
});
T([1909],'Campos de entrenamiento iraníes: 2 muyahidín chiíes en Irán y 1 en Hazarajat, Movilizados',async()=>{
  const g=scene({});g.agents.S=mkAgent({});g.agents.I=mkAgent({});await run(g,()=>g.sa_iran());
  const n=a=>g.blocksIn(a,I).filter(b=>b.type==='shi');eq(n('iran').length,2,'Irán');eq(n('hazarajat').length,1,'Hazarajat');
  A([...n('iran'),...n('hazarajat')].every(b=>b.orient==='mob'),'Movilizados');
});
T([1910],'León del Panjshir: aparece un muyahidín desordenado; opción A = sin reabastecer y turno extra; opción B = descarte soviético',async()=>{
  for(const op of ['a','b']){
    const g=scene({});g.agents.S=mkAgent({});g.agents.I=mkAgent({lion_opt:byK(op)});cards(g,'S',['INF','INF','INF','ARM','ARM','ARM']);
    await run(g,()=>g.sa_lion());
    const m=g.blocksIn('panjshir',I);eq(m.length,1,'un bloque en el Panjshir');A(['sun','shi'].includes(m[0].type)&&m[0].orient==='dis','muyahidín desordenado');
    if(op==='a'){A(g.noResupply.S,'los soviéticos no reabastecen');A(g.again,'turno inmediato extra');eq(g.hand.S.length,6)}
    else{eq(g.hand.S.length,5,'descartan min(bloques en el Panjshir, mitad de la mano)=1');A(!g.noResupply.S)}
  }
});

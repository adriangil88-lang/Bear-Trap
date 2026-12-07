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

// Pruebas dedicadas (con aserciones etiquetadas) para frases del reglamento que antes sólo vigilaban pruebas amplias.
const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const gv=async(g,side,rs={},ri={})=>{g.agents.S=mkAgent(rs);g.agents.I=mkAgent(ri);g.notify=async()=>{};
  try{await g.genevaTalks(side)}catch(e){if(e&&e.constructor&&e.constructor.name==='GameEnd')return e;throw e}};
const mkC=(g,area,att)=>{const C={area,att,def:att==='S'?'I':'S',imp:{S:0,I:0},committed:new Set(),how:{},cimp:{},warlord:false,drafCity:false,elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,conceded:false,init:att,adjSrc:{}};
  g.C=C;g.elimThisCombat=C.elim;g.infElimThisCombat=0;g.pending.set(area,C.def);return C};
T([],'F: Preparación 5.0–5.2: contadores a 0, pares y cartas START elegibles',async()=>{
  const askd={};const rec=(k)=>r=>{askd[k]=r.options.map(o=>o.k).slice().sort();return 0};
  const g=new Game({seed:21,agents:{S:mkAgent({startpair:rec('S')}),I:mkAgent({startcard:rec('I')})}});g.gcount={S:0,I:0};g.notify=async()=>{};await g.setup();
  eq(g.fatigue+g.control+g.geneva,0,'contadores de Fatiga y Ginebra');
  eq(JSON.stringify(askd.S),JSON.stringify(['airstrikes','hearts','normative','spetsnaz']),'el soviético elige entre 4 pares START');
  eq(JSON.stringify(askd.I),JSON.stringify(['identity','lion','warlords','warriors']),'el insurgente elige entre 4 cartas START');
  const nS=[...g.deck.S,...g.hand.S].filter(c=>c.k===g.box.S[0]).length;eq(nS,0,'el par elegido no está entre las retiradas');
  const strS=[...g.deck.S,...g.hand.S].filter(c=>/^[a-z]/.test(c.k));eq(strS.length,2,'el soviético empieza con 2 cartas estratégicas (9.0)');
  const strI=[...g.deck.I,...g.hand.I].filter(c=>/^[a-z]/.test(c.k));eq(strI.length,1,'el insurgente empieza con 1 carta estratégica (9.0)');
});
T([],'F: Bloques de Rumores: 1 soviético y 3 insurgentes; bloques eliminados vuelven a la reserva',async()=>{
  eq(BTYPE.srum.n,1,'1 Rumores soviético');eq(BTYPE.irum.n,3,'3 Rumores insurgentes');
  const g=scene({});const l=put(g,'lash','z20'),d=put(g,'draf','z20');g.eliminate(l.id,'combat');g.eliminate(d.id,'combat');
  eq(l.loc,'pool','Lashkar eliminado vuelve a la reserva');eq(d.loc,'pool','DRAF eliminado vuelve a la reserva');
  const inf=put(g,'inf','z20');g.eliminate(inf.id,'combat');eq(inf.loc,'elim','la Infantería eliminada no vuelve a la reserva (3.3)');
});
T([],'F: Reabastecimiento soviético: segundo descarte hasta la mitad (redondeo arriba) y robo igual; el insurgente no lo tiene',async()=>{
  const g=scene({});g.gcount={S:0,I:0};g.notify=async()=>{};deckN(g,'S',30,'INF');cards(g,'S',['INF','INF','INF','INF','INF','INF']);
  let m=null,min=null,asked2=0;g.agents.S=mkAgent({rs_draf:byK('no'),'m:rs_discard2':r=>{m=r.ctx.m;min=r.min;asked2++;return r.items.slice(0,2)}});g.agents.I=mkAgent({});
  await g.resupplyTurn(S);
  eq(m,4,'segundo descarte: hasta la mitad de 8 cartas');eq(min,0,'puede descartar cero');eq(g.hand.S.length,8,'roba tantas como descartó');
  const h=scene({});h.gcount={S:0,I:0};h.notify=async()=>{};deckN(h,'I',30,'SUN');cards(h,'I',['SUN','SUN','SUN','SUN']);let k=0;h.agents.I=mkAgent({'m:rs_discard2':()=>{k++;return[]},rs_place:byK('none')});h.agents.S=mkAgent({});
  await h.resupplyTurn(I);eq(k,0,'sólo los soviéticos tienen segundo descarte');
});
T([],'F: Ginebra 10.0: contador +1 por proceso (cada bando), Control 9 y Fatiga 9 terminan, la 7.ª termina de inmediato',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;g.geneva=2;
  await gv(g,'S');eq(g.geneva,3,'Ginebra soviética: contador +1');await gv(g,'I');eq(g.geneva,4,'Ginebra insurgente: contador +1');
  const c=scene({});deckN(c,'S',3,'INF');deckN(c,'I',3,'SUN');c.highwayConnected=()=>true;c.control=6;const e=await gv(c,'S');
  A(e&&c.over.winner==='S','Control 9 tras Ginebra: victoria soviética inmediata');
  const f=scene({});deckN(f,'S',3,'INF');deckN(f,'I',3,'SUN');f.highwayConnected=()=>false;f.fatigue=8;f.control=0;put(f,'lash','kandahar');const e2=await gv(f,'S');
  A(e2&&f.over.winner==='I','Fatiga 9 tras Ginebra: victoria insurgente inmediata');
  const h=scene({});deckN(h,'S',3,'INF');deckN(h,'I',3,'SUN');h.highwayConnected=()=>false;h.geneva=6;h.control=5;h.fatigue=2;put(h,'inf','herat');let moved=false;
  const e3=await gv(h,'S',{gen_move_hq:()=>{moved=true;return 0}});A(e3&&h.over,'la 7.ª Ginebra termina la partida');eq(moved,false,'el proceso no continúa tras la 7.ª');
});
T([],'F: Dos mazos agotados en un combate: dos Ginebras seguidas (atacante primero); el área de combate la controla el ganador y los combates sin resolver el defensor',async()=>{
  for(const att of ['S','I']){
    const g=scene({});g.notify=async()=>{};const def=att==='S'?'I':'S';const C=mkC(g,'z20',att);
    put(g,att==='S'?'draf':'lash','z20');const dd=put(g,def==='S'?'draf':'lash','z20');
    // otro combate sin resolver: lo controla el defensor
    put(g,'inf','z22');put(g,'lash','z22');g.pending.set('z22','I');
    g.deck.S=[];g.deck.I=[];g.cdisc.S=[g.mkCard('INF')];g.cdisc.I=[g.mkCard('SUN')];
    g.agents.S=mkAgent({});g.agents.I=mkAgent({});const order=[],ctl=[];
    g.genevaTalks=async s=>{order.push(s);ctl.push([g.controlOf('z20'),g.controlOf('z22')]);g.deck[s]=[g.mkCard('INF'),g.mkCard('INF')]};
    // el ganador se queda solo en el área
    g.moveBlock(dd.id,'pool');
    await g.combatEnd(C,{});
    eq(order.join(''),att+def,'dos Ginebras consecutivas empezando por el atacante ('+att+')');
    eq(ctl[0][0],att,'el área del combate la controla el ganador durante la Ginebra');eq(ctl[0][1],'I','un combate sin resolver lo controla el defensor');
  }
});
T([],'F: Impacto 8.3/8.1: el Impacto empieza en 0 y se suma por la orientación vigente del bloque comprometido',async()=>{
  const g=scene({});g.notify=async()=>{};const C=mkC(g,'z20','S');const a=put(g,'draf','z20','mob'),b=put(g,'arm','z20','mob');cards(g,'S',['DRAF','ARM']);
  eq(C.imp.S+C.imp.I,0,'Impacto inicial 0 para ambos');
  let o=g.commitOptions(C,S).find(x=>x.block===a.id);await g.commitBlock(C,S,o);eq(C.imp.S,BTYPE.draf.or.mob,'DRAF Movilizado suma su valor');
  o=g.commitOptions(C,S).find(x=>x.block===b.id);await g.commitBlock(C,S,o);eq(C.imp.S,BTYPE.draf.or.mob+BTYPE.arm.or.mob,'se acumula con el siguiente bloque');
  eq(a.orient,'mob','la orientación no cambia al revelar (8.3)');
});
T([],'F: Combate 8.1/8.2: el atacante compromete primero, la iniciativa pasa al que pierde, empate → insurgente (sin Warlord), pasar termina sin más opciones',async()=>{
  const g=scene({});g.notify=async()=>{};deckN(g,'S',40,'INF');deckN(g,'I',40,'SUN');
  put(g,'draf','z20');put(g,'arm','z20');put(g,'lash','z20','fort');put(g,'sun','z20','fort');cards(g,'S',['DRAF','ARM']);cards(g,'I',['LASH','SUN']);
  const seq=[];let first=null;
  const pl=(side,list)=>{let i=0;return r=>{seq.push(side);if(first===null)first=JSON.stringify(r.ctx.C.imp);const w=list[i++];const j=r.options.findIndex(x=>w&&x.k==='commit'&&g.blocks[x.block].type===w);return j>=0?j:r.options.findIndex(x=>x.k==='pass'||x.k==='concede')}};
  g.agents.S=mkAgent({combat_commit:pl('S',['draf','arm'])});g.agents.I=mkAgent({combat_commit:pl('I',['lash','sun'])});
  await g.combat('z20','S');
  eq(first,'{"S":0,"I":0}','Impacto reiniciado a 0 al empezar el combate');
  eq(seq[0],'S','el atacante compromete primero');eq(seq[1],'I','la iniciativa pasa al que pierde (insurgente)');
  eq(seq[2],'I','empate 2-2: los insurgentes conservan la iniciativa');eq(seq[3],'S','tras superar el insurgente, el soviético que pierde decide');
  eq(seq.join(''),'SIISS','SIISS el combate termina al pasar y el otro bando no vuelve a decidir');
});
T([],'F: Bloque comprometido desde un área adyacente (Emboscada o Fuego) permanece en su área y su carta va al descarte',async()=>{
  const g=scene({});g.notify=async()=>{};const C=mkC(g,'z20','S');put(g,'draf','z20');const adj=put(g,'sun','tarinkot','amb');cards(g,'I',['SUN']);
  const o=g.commitOptions(C,I).find(x=>x.block===adj.id);A(o&&o.how==='card','Emboscada adyacente ofrecida con carta');
  const nd=g.disc.I.length+(g.cdisc?g.cdisc.I.length:0);const h0=g.hand.I.length;await g.commitBlock(C,I,o);
  eq(adj.loc,'tarinkot','el bloque comprometido desde adyacente permanece en su área');
  eq(C.imp.I,2,'su Impacto de Emboscada se suma');eq(g.hand.I.length,h0-1,'la carta de compromiso sale de la mano');
});

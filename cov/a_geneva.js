const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const first=r=>0;
const ctl=(g,a,side)=>{put(g,side==='S'?'inf':'lash',a)};
const gv=async(g,side,rs={},ri={})=>{g.agents.S=mkAgent(rs);g.agents.I=mkAgent(ri);g.notify=async()=>{};
  try{await g.genevaTalks(side)}catch(e){if(e&&e.constructor&&e.constructor.name==='GameEnd')return e;throw e}};
T([345,346,347],'Ginebra: se elimina Rumores insurgentes de la URSS',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');put(g,'irum','ssr_west');put(g,'irum','kabul');
  await gv(g,'S');eq(g.blocksIn('ssr_west',I).length,0,'Rumores en SSR eliminados');eq(g.blocksIn('kabul',I).length,1,'Rumores en Afganistán se quedan');
});
T([348,349,350],'Ginebra: +4 Control con autopista conectada; si no, −1',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.control=3;
  g.highwayConnected=()=>true;await gv(g,'S');eq(g.control,7);
  const h=scene({});deckN(h,'S',3,'INF');deckN(h,'I',3,'SUN');h.control=3;h.highwayConnected=()=>false;await gv(h,'S');eq(h.control,2);
});
T([351,352],'Ginebra: highwayConnected exige ciudades soviéticas y autopista libre',async()=>{
  const g=scene({});['kabul','herat','kandahar'].forEach(c=>put(g,'inf',c));
  const real=g.highwayConnected();eq(typeof real,'boolean');
  const h=scene({});A(!h.highwayConnected(),'sin controlar ciudades: no');
});
T([353],'Determinación rusa en la mesa: +1 Control si no hay ciudades ni SSR insurgentes',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.control=3;g.highwayConnected=()=>false;g.russianOnTable=true;g.russianCard=g.mkCard('russian');
  await gv(g,'S');eq(g.control,3,'−1 +1');eq(g.russianCard,null,'carta descartada');eq(g.russianOnTable,false);
});
T([354,355],'Ginebra: Fatiga por cada ciudad controlada por insurgentes y +1 por URSS',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;
  put(g,'lash','herat');put(g,'lash','kandahar');put(g,'lash','ssr_west');g.fatigue=0;
  await gv(g,'S');eq(g.fatigue,3,'2 ciudades + URSS (una sola vez)');
  const h=scene({});deckN(h,'S',3,'INF');deckN(h,'I',3,'SUN');h.highwayConnected=()=>false;put(h,'lash','ssr_west');put(h,'lash','ssr_uzbek');h.fatigue=0;await gv(h,'S');eq(h.fatigue,1,'URSS cuenta una vez');
});
T([356,357],'Ginebra: contador, 7.ª termina; mayor marcador gana',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;g.geneva=6;g.control=10;g.fatigue=5;
  const e=await gv(g,'S');A(e&&g.over.winner==='S','Control mayor: soviético');
  const h=scene({});deckN(h,'S',3,'INF');deckN(h,'I',3,'SUN');h.highwayConnected=()=>false;h.geneva=6;h.control=4;h.fatigue=9;await gv(h,'S');eq(h.over.winner,'I');
  const k=scene({});deckN(k,'S',3,'INF');deckN(k,'I',3,'SUN');k.highwayConnected=()=>false;k.geneva=6;k.control=6;k.fatigue=7;await gv(k,'S');
  A(k.over,'termina');eq(k.over.winner,'I','Control 6 − 1 Ginebra=5 < Fatiga 7');
});
T([358,359],'Ginebra soviética: revela y retira una unidad por ciudad; DRAF desordena la mitad',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>true;
  const inf=put(g,'inf','kabul');put(g,'draf','kabul');
  await gv(g,'S',{gen_move_hq:first});eq(inf.loc,'hq','sale la Infantería a la sede');
  const h=scene({});deckN(h,'S',3,'INF');deckN(h,'I',3,'SUN');h.highwayConnected=()=>true;put(h,'draf','herat');put(h,'draf','herat');put(h,'draf','herat');
  await gv(h,'S');eq(h.blocksIn('herat',S).filter(b=>b.orient==='dis').length,1,'3 DRAF: mitad abajo = 1');
  const k=scene({});deckN(k,'S',3,'INF');deckN(k,'I',3,'SUN');k.highwayConnected=()=>true;put(k,'draf','herat');put(k,'draf','herat');put(k,'draf','herat');put(k,'draf','herat');
  await gv(k,'S');eq(k.blocksIn('herat',S).filter(b=>b.orient==='dis').length,2,'4 DRAF: 2');
});
T([360],'Ginebra insurgente: Fortaleza del señor de la guerra y Rumores en áreas controladas',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;
  put(g,'lash','z20');
  await gv(g,'I',{},{gen_warlord:r=>r.options.findIndex(o=>o.area==='z10'),gen_rumor:first});
  const w=g.find('war')[0];eq(w.loc,'z10','Fortaleza colocada donde elige');
  const ru=Object.values(g.blocks).filter(b=>b.type==='irum'&&AREA[b.loc]).length;A(ru>=1,'Rumores colocados');
});
T([361,238],'Ginebra: mazo = mazo + descarte + cartas nuevas, barajado',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;
  g.disc.S=[g.mkCard('INF'),g.mkCard('INF')];g.cdisc.S=[g.mkCard('INF')];const n=g.deck.S.length+3;
  await gv(g,'S',{gen_cards:byK('none')});eq(g.deck.S.length,n,'todo al mazo');eq(g.disc.S.length,0);eq(g.cdisc.S.length,0);
  eq(g.gcount.S,1);
});
T([361],'Ginebra soviética: 2 cartas iguales de la reserva',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;const n=g.deck.S.length;g.spool.S=['spetsnaz','spetsnaz','pnr'];
  await gv(g,'S',{gen_cards:r=>r.options.findIndex(o=>o.k==='spetsnaz')});eq(g.deck.S.length,n+2);eq(g.spool.S.length,1);
});
T([361],'Ginebra insurgente: hasta 2 cartas distintas',async()=>{
  const g=scene({});deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;const n=g.deck.I.length;g.spool.I=['cia','pakistan','iran'];
  await gv(g,'I',{},{gen_cards:r=>r.options.findIndex(o=>o.k!=='none'),gen_warlord:first,gen_rumor:first});eq(g.deck.I.length,n+2);eq(g.spool.I.length,1);
});
// ---- Bajas, retirada, victoria
T([300,301,302,303,304,305,306,307,308],'Orden de bajas y valores',async()=>{
  const g=scene({});const C={area:'z20',att:S,def:I,committed:new Set(),how:{}};
  const d=put(g,'lash','z20','mob'),f=put(g,'lash','z20','fort'),k=put(g,'sun','z20','mob'),ds=put(g,'sun','z20','dis');
  C.committed.add(f.id);C.committed.add(k.id);
  const c=g.casCat(C,I);eq(c[0].map(b=>b.id).join(),String(ds.id),'1º desordenados');eq(c[1].map(b=>b.id).join(),String(f.id),'2º comprometidos fortificados');
  eq(c[2].map(b=>b.id).join(),String(k.id),'3º comprometidos movilizados');eq(c[4].map(b=>b.id).join(),String(d.id),'último no comprometidos');
  eq(g.casValue(C,f),2,'fortificado');eq(g.casValue(C,d),1,'movilizado Lashkar');
  eq(g.casValue(C,put(g,'war','z20')),1);
});
T([309,310,311,312,313,314,315,316,317,318],'Retirada: topes por tipo de frontera y restricciones',async()=>{
  const g=scene({});const C={area:'z20',att:S,def:I,committed:new Set(),how:{}};g.attackFrom={};const b=put(g,'lash','z20');
  const o=g.retreatOptions(C,I,b,{});A(o.length>0);A(o.every(x=>x.area!=='ssr_west'),'no a la URSS');
  A(!g.retreatOptions(C,I,b,{[o[0].key]:9}).some(x=>x.key===o[0].key),'tope alcanzado');
  const h=scene({});const C2={area:'z20',att:S,def:I,committed:new Set(),how:{}};h.attackFrom={};put(h,'inf','z21');
  A(!h.retreatOptions(C2,I,put(h,'lash','z20'),{}).some(x=>x.area==='z21'),'no a área con enemigos');
});
T([65,66,67,68,69,70],'Control: bloques insurgentes o soviéticos; combate pendiente',async()=>{
  const g=scene({});eq(g.controlOf('z20'),null);put(g,'sun','z20');eq(g.controlOf('z20'),I);
  const h=scene({});put(h,'draf','z20');eq(h.controlOf('z20'),S);
  const k=scene({});put(k,'inf','z20');put(k,'lash','z20');k.pending.set('z20',S);eq(k.controlOf('z20'),S,'pendiente: defensor');
  const m=scene({});put(m,'irum','z20');eq(m.controlOf('z20'),I,'Rumores son bloques: dan Control (3.2)');
});
T([71,72,73,74,75,76,77,78,79,80],'Marcadores: límites 0–?; Control/Fatiga',async()=>{
  const g=scene({});g.control=5;g.fatigue=0;g.adjFatigue(2,'t');eq(g.fatigue,2);g.adjControl(-9,'t');A(g.control>=0,'no negativo');
});
T([81,82,83,84,85,86,87,88,89,90,91],'Muerte súbita: Kabul insurgente o Afganistán sin insurgentes',async()=>{
  const g=scene({instant:true});put(g,'lash','kabul');try{g.checkInstant()}catch(e){}A(g.over&&g.over.winner==='I','Kabul insurgente');
});
T([353],'Determinación rusa: una segunda copia jugada con otra en la mesa no se pierde',async()=>{
  const g=scene({});g.russianCard=g.mkCard('russian');g.russianOnTable=true;
  g.disc.S.push(g.mkCard('russian'));const before=g.disc.S.length+1;
  g.agents.S=mkAgent({russian_opt:byK('table')});g.notify=async()=>{};
  await g.sa_russian();eq(g.russianExtra.length,1,'segunda copia conservada');eq(g.disc.S.length,before-2);
  deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;
  await gv(g,'S');eq(g.russianCard,null);eq(g.russianExtra.length,0);eq(g.disc.S.length+g.deck.S.length>=2,true);
});
T([1742],'Escenario introductorio: el par forzado de Ginebra no crea cartas que ya no existen',async()=>{
  const g=scene({});g.scenario='intro';g.gcount={S:0,I:0};g.spool.S=['spetsnaz','pnr'];g.spool.I=['cia','pakistan'];
  deckN(g,'S',3,'INF');deckN(g,'I',3,'SUN');g.highwayConnected=()=>false;
  const tot=()=>g.hand.S.length+g.deck.S.length+g.disc.S.length+g.cdisc.S.length+g.box.S.length+g.spool.S.length;const t0=tot();
  await gv(g,'S');eq(tot(),t0,'cartas conservadas con una sola copia disponible');eq(g.deck.S.filter(c=>c.k==='spetsnaz').length,1);
});

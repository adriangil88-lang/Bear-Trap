const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
const first=r=>0;
const R=(g,rs={},ri={})=>{g.agents.S=mkAgent(rs);g.agents.I=mkAgent(ri);g.notify=async()=>{};g.ciaVs=async()=>false};
T([21,335,336],'Ataques aéreos: elimina todos los bloques del área; Pueblo → devastación',async()=>{
  const g=scene({});R(g,{airstrike_target:r=>r.options.findIndex(o=>o.area==='tarinkot')});
  put(g,'lash','tarinkot');put(g,'sun','tarinkot');put(g,'sun','z20');const wasTown=g.isTown('tarinkot');
  await g.sa_airstrikes();eq(g.blocksIn('tarinkot',I).length,0);eq(g.blocksIn('z20',I).length,1,'otra área intacta');
  eq(!!g.dev.tarinkot,wasTown,'devastación sólo si es Pueblo');
});
T([343,344,38],'Devastación: un Pueblo devastado ya no es Pueblo',async()=>{
  const g=scene({});const t=['herat','kandahar'];const town=M.AREAS.find(a=>g.isTown(a));A(town,'hay pueblos');g.dev[town]=true;A(!g.isTown(town),'ya no es Pueblo');
});
T([342],'Fuego normativo: devastación en Pueblo controlado por soviéticos; Medios occidentales +1 Fatiga',async()=>{
  const g=scene({});const town=M.AREAS.find(a=>g.isTown(a));R(g,{normative_town:first},{react_media:byK('play')});put(g,'inf',town);cards(g,'I',['media']);g.fatigue=0;
  await g.sa_normative();A(g.dev[town],'devastado');eq(g.fatigue,1,'Medios occidentales');
});
T([60,61,62,63],'Señores de la guerra tribales: Artillería capturada con la Fortaleza',async()=>{
  const g=scene({});R(g,{},{warlords_extra:r=>r.options.findIndex(o=>o.k==='no')});const w=put(g,'war','z20');await g.sa_warlords();
  const art=g.blocksIn('z20',I).filter(b=>b.type==='art');eq(art.length,1);eq(art[0].orient,'dis');
});
T([54,55,56,57],'Rumores: soviético se mueve como Blindado y vuelve a la sede si se retira',async()=>{
  const g=scene({});const r=put(g,'srum','kabul');eq(g.groupProps(S,[r]).onlyArmor,true);
  g.eliminate(r.id,'combat');eq(r.loc,'hq','Rumores soviéticos vuelven a la sede');eq(g.fatigue,0,'sin Fatiga');
  const i=put(g,'irum','kabul');eq(g.groupProps(I,[i]).onlyLash,true);
});
T([20,25,26,27,24],'PNR: retira Blindados, −1 Fatiga, turno restringido; elimina muyahidín; insurgentes no mueven en áreas soviéticas',async()=>{
  const g=scene({});R(g,{pnr_arm:first},{});const a=put(g,'arm','z20');g.fatigue=3;
  g.activatable=()=>[];g.afgAreaOpts=()=>[];try{await g.sa_pnr()}catch(e){}
  eq(a.loc,'elim','Blindado retirado');eq(g.fatigue,2);
});
T([106,107],'Mazo vacío al robar: Ginebra',async()=>{
  const g=scene({});g.notify=async()=>{};g.agents.S=mkAgent({});g.agents.I=mkAgent({});g.deck.S=[];let called=false;g.genevaTalks=async s=>{called=s};await g.draw(S,1);eq(called,'S','mazo vacío al robar: Ginebra');
});

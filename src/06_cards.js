// ===== Cartas estratégicas (9.0) =====
Game.prototype.stratPlayable=function(side,k){
  if(k==='pnr')return this.find('arm').some(b=>AREA[b.loc]);
  return true;
};
Game.prototype.afgAreaOpts=function(f){return AREAS.filter(a=>isAfg(a)&&(!f||f(a))).map(a=>({k:a,area:a,label:AREA[a].name}))};
Game.prototype.ciaVs=async function(k){ // Intervención de la CIA contra Ataques aéreos / EBP. true = cancelado
  const c=this.handHas(I,'cia');if(!c)return false;
  const o=[{k:'play',label:'Jugar Intervención de la CIA (cancela la carta, +1 Fatiga)'},{k:'no',label:'No jugar'}];
  const j=await this.ask(I,'react_cia',o,{vs:k,force:1});
  if(o[j].k==='no')return false;
  this.discardCard(I,c,false);
  await this.notify([S,I],{kind:'card',title:STRAT_NAME.cia,text:`Intervención de la CIA: ${STRAT_NAME[k]} se descarta sin efecto y aumenta la Fatiga soviética en 1.`,card:'cia',opt:0});
  this.adjFatigue(1,'Intervención de la CIA');return true;
};
Game.prototype.stratAction=async function(side,k){
  const F=this['sa_'+k];if(!F)return;await F.call(this,side);this.checkInstant();
};
// ----- Soviéticos -----
Game.prototype.sa_airstrikes=async function(){
  const o=this.afgAreaOpts();
  const j=await this.ask(S,'airstrike_target',o,{force:1});const a=o[j].area;
  this.say('Ataque aéreo sobre '+AREA[a].name);
  if(await this.ciaVs('airstrikes'))return;
  const bs=this.blocksIn(a,I);
  await this.notify([S,I],{kind:'info',title:'Ataques aéreos soviéticos',text:`Objetivo: ${AREA[a].name}. Los insurgentes eliminan todos sus bloques allí${bs.length?': '+bs.map(b=>BTYPE[b.type].name).join(', '):' (no había ninguno)'}${this.isTown(a)?'. Se coloca una ficha de devastación.':'.'}`,area:a});
  for(const b of bs)this.eliminate(b.id,'card');
  if(this.isTown(a))this.dev[a]=true;
};
Game.prototype.sa_normative=async function(){
  const towns=TOWNS.filter(t=>this.isTown(t)&&this.controlOf(t)===S);
  if(towns.length){
    const o=towns.map(a=>({k:a,area:a,label:AREA[a].name}));
    const j=await this.ask(S,'normative_town',o,{force:1});const a=o[j].area;
    await this.notify([S,I],{kind:'info',title:'Fuego normativo',text:`Los soviéticos colocan una ficha de devastación en ${AREA[a].name}.`,area:a});
    this.dev[a]=true;
    const wm=this.handHas(I,'media');
    if(wm){
      const o2=[{k:'play',label:'Jugar Medios occidentales (+1 Fatiga)'},{k:'no',label:'No jugar'}];
      const q=await this.ask(I,'react_media',o2,{why:'normative',force:1});
      if(o2[q].k==='play'){this.discardCard(I,wm,false);await this.notify([S,I],{kind:'card',title:STRAT_NAME.media,text:'Medios occidentales: +1 Fatiga soviética.',card:'media'});this.adjFatigue(1,'Medios occidentales')}
    }
  }
  const o=[{k:'A',label:'Declarar los bloques en Apoyo de fuego: los insurgentes desordenan tantos bloques; turno inmediato extra'},{k:'B',label:'Poner bloques no desordenados en Apoyo de fuego; los insurgentes descartan la mitad de su mano'}];
  const j=await this.ask(S,'normative_opt',o,{force:1});
  await this.notify([S,I],{kind:'card',card:'normative',opt:o[j].k==='A'?0:1,title:STRAT_NAME.normative,text:'Los soviéticos eligen: '+o[j].label+'.'});
  if(o[j].k==='A'){
    const n=this.onMap(S).filter(b=>b.orient==='fire'&&AREA[b.loc]).length;
    await this.notify([S,I],{kind:'info',title:'Fuego normativo',text:`Los soviéticos declaran ${n} bloque(s) en Apoyo de fuego. Los insurgentes deben desordenar ${n} bloques en áreas afganas.`});
    const cand=this.onMap(I).filter(b=>isAfg(b.loc)&&b.orient!=='dis'&&BTYPE[b.type].or.dis!==undefined);
    const m=Math.min(n,cand.length);
    if(m>0){const ch=await this.askMulti(I,'normative_disorder',cand,{min:m,max:m,label:b=>BTYPE[b.type].name+' en '+AREA[b.loc].name,ctx:{n:m}});for(const b of ch)b.orient='dis'}
    this.again=true;
  }else{
    const cand=this.onMap(S).filter(b=>b.orient!=='dis'&&BTYPE[b.type].or.fire&&b.orient!=='fire');
    const ch=await this.askMulti(S,'normative_fire',cand,{min:0,max:cand.length,label:b=>BTYPE[b.type].name+' en '+AREA[b.loc].name});
    for(const b of ch)b.orient='fire';
    const n=Math.floor(this.hand.I.length/2);
    if(n>0){const cc=await this.askMulti(I,'normative_discard',this.hand.I.slice(),{min:n,max:n,label:c=>this.cardName(c),ctx:{n}});for(const c of cc)this.discardCard(I,c,false)}
    this.say('Los insurgentes descartan '+n+' cartas');
  }
};
Game.prototype.sa_spetsnaz=async function(){
  const z=this.find('spz').find(b=>b.loc==='aside'||AREA[b.loc]);
  // «You may remove the Spetsnaz, if it's in play. Then place…»: primero se retira y después se mira el control (un pueblo que sólo ocupaba el Spetsnaz pasa a ser insurgente)
  const z0=z&&z.loc;const zo=z&&z.orient;if(z&&AREA[z.loc])this.moveBlock(z.id,'aside');
  const o=AREAS.filter(a=>(isAfg(a)||isUSSR(a))&&this.controlOf(a)!==I).map(a=>({k:a,area:a,label:AREA[a].name}));
  if(!o.length||!z){if(z&&z0&&AREA[z0]){this.moveBlock(z.id,z0);z.orient=zo}return}
  const j=await this.ask(S,'spetsnaz_place',o,{force:1});
  const ors=['mob','fort','fire','amb','dis'].filter(x=>BTYPE.spz.or[x]!==undefined);
  const oo=ors.map(x=>({k:x,label:ORI_NAME[x]}));const q=await this.ask(S,'spetsnaz_orient',oo,{force:1});
  this.moveBlock(z.id,o[j].area);z.orient=oo[q].k;
  await this.notify([S,I],{kind:'card',card:'spetsnaz',opt:0,title:STRAT_NAME.spetsnaz,text:'Los soviéticos eligen colocar el Spetsnaz en un área (cualquier orientación) y pueden tomar otro turno.'});
  this.say('Spetsnaz colocado en '+AREA[o[j].area].name);
  this.again=true;
};
Game.prototype.sa_hearts=async function(){
  const ia=this.handHas(I,'identity');
  if(ia){
    const o=[{k:'play',label:'Jugar La identidad afgana (cancela Corazones y mentes)'},{k:'no',label:'No jugar'}];
    const j=await this.ask(I,'react_identity',o,{force:1});
    if(o[j].k==='play'){
      this.discardCard(I,ia,false);
      await this.notify([S,I],{kind:'card',title:STRAT_NAME.identity,text:'La identidad afgana cancela Corazones y mentes (se descarta sin efecto). Los insurgentes pueden poner bloques en Emboscada.',opt:0,card:'identity'});
      const cand=this.onMap(I).filter(b=>isAfg(b.loc)&&b.orient!=='dis'&&this.orientsOf(b).includes('amb')&&b.orient!=='amb');
      const ch=await this.askMulti(I,'identity_amb',cand,{min:0,max:cand.length,label:b=>BTYPE[b.type].name+' en '+AREA[b.loc].name});
      for(const b of ch)b.orient='amb';
      return;
    }
  }
  // «Place 1 Disordered DRAF in each Soviet-controlled City»: obligatorio; sólo si faltan DRAF el soviético elige en qué Ciudades
  {const cs=CITIES.filter(c=>this.controlOf(c)===S);const placed=[];
   while(cs.length&&this.pool(S,['draf']).length){
     let c;
     if(this.pool(S,['draf']).length>=cs.length)c=cs[0];
     else{const oh=cs.map(x=>({k:x,area:x,label:'Colocar un DRAF desordenado en '+AREA[x].name}));const jh=await this.ask(S,'hearts_draf',oh,{left:this.pool(S,['draf']).length,force:1});c=oh[jh].area}
     cs.splice(cs.indexOf(c),1);const d=this.pool(S,['draf'])[0];this.moveBlock(d.id,c);d.orient='dis';placed.push(c)}
   if(placed.length)await this.notify([S,I],{kind:'info',title:'Corazones y mentes',text:'Se coloca un DRAF desordenado en: '+placed.map(c=>AREA[c].name).join(', ')+'.',area:placed[0]});
   else await this.notify([S,I],{kind:'info',title:'Corazones y mentes',text:'No hay Ciudades soviéticas o DRAF disponibles: no se coloca ningún DRAF.'})}
  const rs=this.onMap(I).filter(b=>b.type==='irum');
  for(const b of rs)this.moveBlock(b.id,'pool');
  this.noResupply[I]=true;
  await this.notify([S,I],{kind:'info',title:'Corazones y mentes',text:`Los insurgentes retiran ${rs.length} bloque(s) de rumores y no podrán reabastecerse en su próximo turno.`});
};
Game.prototype.sa_russian=async function(){
  const o=[{k:'resup',label:'Colocar una infantería eliminada en la sede y tomar un turno de Reabastecimiento'},{k:'table',label:'Dejar la carta en la mesa hasta las próximas Conversaciones de Ginebra (+1 Control)'}];
  const j=await this.ask(S,'russian_opt',o,{force:1});
  await this.notify([S,I],{kind:'card',card:'russian',opt:o[j].k==='resup'?0:1,title:STRAT_NAME.russian,text:'Los soviéticos eligen: '+o[j].label+'.'});
  if(o[j].k==='resup'){
    const inf=this.find('inf','elim')[0];
    if(inf){
      // «set to any orientation»: elige el jugador
      const ors=Object.keys(BTYPE.inf.or);const oo=ors.map(x=>({k:x,label:ORI_NAME[x]}));
      const q=await this.ask(S,'russian_orient',oo,{block:inf.id,force:1});
      this.moveBlock(inf.id,'hq');inf.orient=oo[q].k;this.say('Infantería soviética recuperada en la sede ('+ORI_NAME[inf.orient]+')',{pub:'Bloque soviético recuperado en la sede',own:'S'});
    }
    await this.resupplyTurn(S);
  }else{
    // la carta ya está en el descarte: sacarla y ponerla sobre la mesa
    const c=this.disc.S.pop();if(this.russianCard)this.russianExtra.push(c);else this.russianCard=c;this.russianOnTable=true;
    this.say('Determinación rusa queda sobre la mesa hasta las próximas Conversaciones de Ginebra');
  }
};
Game.prototype.sa_pnr=async function(){
  const arms=this.find('arm').filter(b=>AREA[b.loc]);
  const o=arms.map(b=>({k:b.id,block:b.id,label:'Blindados en '+AREA[b.loc].name}));
  const j=await this.ask(S,'pnr_arm',o,{force:1});
  const b=this.blocks[o[j].block];
  await this.notify([S,I],{kind:'info',title:STRAT_NAME.pnr,text:`Los soviéticos revelan y retiran Blindados de ${AREA[b.loc].name}. Fatiga soviética −1.`});
  this.moveBlock(b.id,'elim');b.orient='mob';
  this.adjFatigue(-1,'Reconciliación Nacional');
  // turno restringido: cualquier número de áreas
  this.restricted=true;this.actType='restricted';this.urgentOnly=null;this.handled=new Set();
  const areas=[];
  while(true){
    const el=AREAS.filter(a=>!areas.includes(a)&&this.activatable(S,a).length>0);if(!el.length)break;
    const oo=el.map(a=>({k:a,area:a,label:AREA[a].name}));oo.push({k:'done',label:'Hecho'});
    const q=await this.ask(S,'act_area',oo,{chosen:areas.slice(),max:99,force:1});
    if(oo[q].k==='done')break;areas.push(oo[q].area);
  }
  await this.activationLoop(S,areas);
  // 2.2.2: 1 área afgana controlada por insurgentes; si hay suníes y chiíes, eliminan 1 muyahidín
  const ia=this.afgAreaOpts(a=>this.controlOf(a)===I);
  if(ia.length){
    const q=await this.ask(S,'pnr_area',ia,{force:1});const a=ia[q].area;
    const bs=this.blocksIn(a,I);
    if(bs.some(x=>x.type==='sun')&&bs.some(x=>x.type==='shi')){
      const mj=bs.filter(x=>BTYPE[x.type].muj);
      const g=this.dedupe(mj);const oo=g.map(x=>({k:x.blocks[0].id,block:x.blocks[0].id,label:BTYPE[x.blocks[0].type].name}));
      const z=await this.ask(I,'pnr_elim',oo,{force:1});
      await this.notify([S,I],{kind:'info',title:STRAT_NAME.pnr,text:`Hay muyahidines suníes y chiíes en ${AREA[a].name}: los insurgentes eliminan uno.`});
      this.eliminate(oo[z].block,'card');
    }else await this.notify([S,I],{kind:'info',title:STRAT_NAME.pnr,text:`No hay muyahidines de ambos tipos en ${AREA[a].name}.`});
  }
  this.noEnterSov=true;this.say('Los insurgentes no podrán mover ni colocar bloques en áreas controladas por soviéticos en su próximo turno');
};
Game.prototype.sa_ebp=async function(){
  const o=this.afgAreaOpts(a=>Object.entries(ADJ[a]).some(([n,t])=>t!=='impassable'&&!isAfg(n)));
  const j=await this.ask(S,'ebp_target',o,{force:1});const a=o[j].area;
  if(await this.ciaVs('ebp'))return;
  const bs=this.blocksIn(a,I).filter(b=>b.orient!=='fort');
  await this.notify([S,I],{kind:'card',card:'ebp',opt:0,title:STRAT_NAME.ebp,text:`Objetivo ${AREA[a].name}: los insurgentes eliminan todos los bloques no fortificados (${bs.length}).`,area:a});
  for(const b of bs)this.eliminate(b.id,'card');
};
Game.prototype.ebpReaction=async function(){ // tras el movimiento insurgente, antes del combate
  const c=this.handHas(S,'ebp');if(!c||!this.intlGroups.length)return;
  const gs=this.intlGroups.filter(g=>g.ids.some(i=>AREA[this.blocks[i].loc]));
  if(!gs.length)return;
  const o=gs.map((g,i)=>({k:'g'+i,g,label:`Grupo de ${g.ids.length} bloque(s) en ${AREA[this.blocks[g.ids[0]].loc].name}`}));o.push({k:'no',label:'No jugar'});
  const j=await this.ask(S,'react_ebp',o,{force:1});
  if(o[j].k==='no')return;
  this.discardCard(S,c,false);
  await this.notify([S,I],{kind:'card',title:STRAT_NAME.ebp,text:'Los soviéticos juegan «Patrullas fronterizas reforzadas» contra un grupo que cruzó una frontera internacional.',card:'ebp',opt:1});
  if(await this.ciaVs('ebp'))return;
  const g=o[j].g;
  for(const id of g.ids){const b=this.blocks[id];if(AREA[b.loc]&&b.loc===g.area){this.moveBlock(id,'pool');b.orient='mob'}}
  this.say('El grupo es revelado y retirado');
};
// ----- Insurgentes -----
Game.prototype.sa_warriors=async function(){
  const cand=this.onMap(I).filter(b=>isAfg(b.loc)&&!BTYPE[b.type].rumor);
  if(!cand.length)return;
  const g=this.dedupe(cand);
  const o=cand.map(b=>({k:b.id,block:b.id,label:BTYPE[b.type].name+' en '+AREA[b.loc].name}));
  const j=await this.ask(I,'warriors_act',o,{force:1});const b=this.blocks[o[j].block];const a=b.loc;
  const rd=this.handHas(S,'russian');
  if(rd){
    const o2=[{k:'play',label:'Jugar Determinación rusa (cancela Guerreros de Dios)'},{k:'no',label:'No jugar'}];
    const q=await this.ask(S,'react_russian',o2,{why:'warriors_act',force:1});
    if(o2[q].k==='play'){this.discardCard(S,rd,false);await this.notify([S,I],{kind:'card',title:STRAT_NAME.russian,text:'Determinación rusa: Guerreros de Dios se descarta sin efecto.',card:'russian'});return}
  }
  await this.notify([S,I],{kind:'card',card:'warriors',opt:0,title:STRAT_NAME.warriors,text:`Los insurgentes revelan y retiran ${BTYPE[b.type].name} de ${AREA[a].name}. Los soviéticos deben eliminar un DRAF en un área adyacente.`});
  this.removeBlock(b.id);
  const dr=[];for(const nb of Object.keys(ADJ[a]))for(const d of this.blocksIn(nb,S).filter(x=>x.type==='draf'))dr.push(d);
  if(dr.length){const gg=[...new Map(dr.map(x=>[x.loc+'|'+x.orient,{blocks:[x]}])).values()];const oo=gg.map(x=>({k:x.blocks[0].id,block:x.blocks[0].id,label:'DRAF en '+AREA[x.blocks[0].loc].name+' ('+ORI_NAME[x.blocks[0].orient]+')'}));
    const q=await this.ask(S,'warriors_draf',oo,{force:1});this.eliminate(oo[q].block,'card');this.say('Un DRAF es eliminado')}
  else this.say('Los soviéticos declaran que no hay DRAF adyacentes');
};
Game.prototype.sa_warlords=async function(){
  const w=this.find('war').find(b=>AREA[b.loc]);if(!w)return;
  const a=w.loc;const art=this.pool(I,['art']);
  if(art.length){const x=art[0];this.moveBlock(x.id,a);x.orient='dis';this.say('Artillería capturada colocada en '+AREA[a].name+' (con la Fortaleza)',{pub:'Bloque insurgente colocado en '+AREA[a].name,own:'I'})}
  const cand=this.blocksIn(a,I).filter(b=>!BTYPE[b.type].rumor&&b.type!=='war'&&!(b.type==='art'&&b.orient==='dis'));
  const art2=this.pool(I,['art']);
  // «remove a non-Rumors block from the same area»: también una Artillería (vuelve a la reserva y puede ser la que se coloque); no el Fortín ni una Artillería ya desordenada (no cambiaría nada)
  const cand2=art2.length?cand:cand.filter(b=>b.type==='art'); // sin Artillería en reserva sólo se puede retirar una Artillería (vuelve a la reserva y se recoloca)
  if(cand2.length){
    const o=[{k:'no',label:'No sustituir ningún bloque'},...this.dedupe(cand2).map(g=>({k:g.blocks[0].id,block:g.blocks[0].id,label:'Retirar '+BTYPE[g.blocks[0].type].name+' ('+ORI_NAME[g.blocks[0].orient]+') y colocar otra Artillería'}))];
    const j=await this.ask(I,'warlords_extra',o,{force:1});
    if(o[j].k!=='no'){this.moveBlock(o[j].block,'pool');this.blocks[o[j].block].orient='mob';const x=this.pool(I,['art'])[0];this.moveBlock(x.id,a);x.orient='dis';this.say('Otra Artillería capturada sustituye a un bloque (sin revelar)')}
  }
};
Game.prototype.sa_lion=async function(){
  const m=this.randomFrom(this.pool(I,['sun','shi']));
  if(m){this.moveBlock(m.id,'panjshir');m.orient='dis';this.markContact('panjshir',I);this.say('Un muyahidín desordenado aparece en el Valle del Panjshir',{pub:'Un bloque insurgente aparece en el Valle del Panjshir',own:'I'})}
  const o=[{k:'a',label:'Los soviéticos no pueden reabastecerse en su próximo turno; turno inmediato extra'},{k:'b',label:'Los soviéticos descartan cartas (bloques en el Panjshir o la mitad de su mano, lo menor)'}];
  const j=await this.ask(I,'lion_opt',o,{force:1});
  await this.notify([S,I],{kind:'card',card:'lion',opt:o[j].k==='a'?0:1,title:STRAT_NAME.lion,text:'Los insurgentes eligen: '+o[j].label+'.'});
  if(o[j].k==='a'){this.noResupply[S]=true;this.again=true}
  else{
    const n=Math.min(this.blocksIn('panjshir',I).length,Math.floor(this.hand.S.length/2));
    if(n>0){const cc=await this.askMulti(S,'lion_discard',this.hand.S.slice(),{min:n,max:n,label:c=>this.cardName(c),ctx:{n}});for(const c of cc)this.discardCard(S,c,false)}
    this.say('Los soviéticos descartan '+n+' cartas');
  }
};
Game.prototype.placeMob=function(type,area,n){
  let c=0;for(let i=0;i<n;i++){const b=this.pool(I,[type])[0];if(!b)break;this.moveBlock(b.id,area);b.orient='mob';c++}
  this.markContact(area,I);return c;
};
// Coloca bloques según una cuota por área; si faltan bloques en la reserva, el insurgente reparte los que haya
Game.prototype.placeQuota=async function(type,quota){
  const got={};Object.keys(quota).forEach(a=>got[a]=0);
  const q={...quota};let left=this.pool(I,[type]).length;
  while(left>0){
    const areas=Object.keys(q).filter(a=>q[a]>0);if(!areas.length)break;
    const o=areas.map(a=>({k:a,area:a,label:AREA[a].name}));
    const j=await this.ask(I,'train_place',o,{type,left,force:1});
    const a=o[j].area;this.placeMob(type,a,1);q[a]--;got[a]++;left--;
  }
  return got;
};
Game.prototype.sa_iran=async function(){
  const g=await this.placeQuota('shi',{iran:2,hazarajat:1});const a=g.iran,b=g.hazarajat;
  await this.notify([S,I],{kind:'info',title:STRAT_NAME.iran,text:`Se colocan ${a} muyahidín chiíes en Irán y ${b} en Hazarajat.`});
};
Game.prototype.sa_pakistan=async function(){
  const D=Object.keys(this.dev).filter(k=>this.dev[k]).length;
  const g=await this.placeQuota('sun',{balochistan:1+D,waziristan:1+D});const n=g.balochistan+g.waziristan;
  await this.notify([S,I],{kind:'info',title:STRAT_NAME.pakistan,text:`Se colocan ${n} muyahidín suníes en Pakistán (devastaciones: ${D}).`});
};
Game.prototype.identityAfterCombat=async function(C){
  const c=this.handHas(I,'identity');if(!c)return;
  const bl=[];for(const a of [C.area,...Object.keys(ADJ[C.area])])if(a===C.area||ADJ[C.area][a]!=='impassable')for(const b of this.blocksIn(a,I))if(!BTYPE[b.type].rumor&&b.type!=='war')bl.push(b);
  if(!bl.length)return;
  const o=[{k:'play',label:'Jugar La identidad afgana: cambiar la orientación de bloques en y junto al área de combate'},{k:'no',label:'No jugar'}];
  const j=await this.ask(I,'react_identity_c',o,{C:this.cview(C),force:1});
  if(o[j].k==='no')return;
  this.discardCard(I,c,false);
  await this.notify([S,I],{kind:'card',title:STRAT_NAME.identity,text:'La identidad afgana: los insurgentes cambian la orientación de sus bloques en o junto al área de combate.',card:'identity',opt:1});
  for(const b of bl){
    const ors=this.orientsOf(b);if(ors.length<2)continue;
    const oo=ors.map(x=>({k:x,label:ORI_NAME[x]}));
    const q=await this.ask(I,'identity_orient',oo,{block:b.id,force:1});b.orient=oo[q].k;
  }
};

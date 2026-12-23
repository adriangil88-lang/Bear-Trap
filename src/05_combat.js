// ===== Combate (8.0) =====
const CARDS_FOR={draf:['DRAF'],inf:['INF'],arm:['ARM'],spz:['INF','ARM'],lash:['LASH'],sun:['SUN'],shi:['SHI'],art:['SUN','SHI'],war:[]};
const RETREAT_CAP={S:{difficult:1,local:2,highway:3},I:{difficult:3,local:2,highway:1}};
Game.prototype.combatAreas=function(){return AREAS.filter(a=>this.at[a].some(i=>this.blocks[i].side===S)&&this.at[a].some(i=>this.blocks[i].side===I))};
Game.prototype.resolveAllCombats=async function(active){
  while(!this.over){
    const list=this.combatAreas();if(!list.length)break;
    let area=list[0];
    if(list.length>1){
      const o=list.map(a=>({k:a,area:a,label:AREA[a].name}));
      const j=await this.ask(active,'combat_order',o,{force:1});area=o[j].area;
    }
    await this.combat(area,active);
    this.checkInstant();
  }
  this.pending.clear();
};
Game.prototype.cardKindsFor=function(b){return CARDS_FOR[b.type]||[]};
Game.prototype.hasCardFor=function(side,b){const ks=this.cardKindsFor(b);return this.hand[side].find(c=>ks.includes(c.k))};
Game.prototype.combat=async function(area,att){
  const def=other(att);
  const C={area,att,def,imp:{S:0,I:0},committed:new Set(),how:{},cimp:{},warlord:false,drafCity:false,elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,conceded:false,init:att,adjSrc:{}};
  this.C=C;this.elimThisCombat=C.elim;this.infElimThisCombat=0;this.stats.combats++;
  this.pending.set(area,def);
  const sv=this.blocksIn(area,S).length,iv=this.blocksIn(area,I).length;
  await this.notify([S,I],{kind:'combat',title:'Combate en '+AREA[area].name,text:`Comienza el combate en ${AREA[area].name}. Atacante: ${att==='S'?'soviéticos':'insurgentes'} (${att==='S'?sv:iv} bloques). Defensor: ${att==='S'?iv:sv} bloques.`,area});
  // 1. Inicio: Minas terrestres
  if(def===S){
    const lm=this.handHas(S,'landmines');
    if(lm){
      const o=[{k:'play',label:'Jugar Minas terrestres'},{k:'no',label:'No jugar'}];
      const j=await this.ask(S,'react_landmines',o,{area,force:1});
      if(o[j].k==='play'){
        this.discardCard(S,lm,true);
        await this.notify([S,I],{kind:'card',title:STRAT_NAME.landmines,text:'Los soviéticos juegan «Minas terrestres» al inicio del combate.',card:'landmines'});
        const wm=this.handHas(I,'media');
        if(wm){
          const o2=[{k:'play',label:'Jugar Medios occidentales (+1 Fatiga)'},{k:'no',label:'No jugar'}];
          const q=await this.ask(I,'react_media',o2,{why:'landmines',force:1});
          if(o2[q].k==='play'){this.discardCard(I,wm,true);await this.notify([S,I],{kind:'card',title:STRAT_NAME.media,text:'Medios occidentales: +1 Fatiga soviética.',card:'media'});this.adjFatigue(1,'Medios occidentales')}
        }
        const bs=this.blocksIn(area,I);
        const oo=this.dedupe(bs).map(g=>({k:g.blocks[0].id,block:g.blocks[0].id,label:BTYPE[g.blocks[0].type].name+' ('+ORI_NAME[g.blocks[0].orient]+')'}));
        const q=await this.ask(I,'landmine_elim',oo,{area,force:1});
        const b=this.blocks[oo[q].block];
        await this.notify([S,I],{kind:'info',title:'Minas terrestres',text:`Los insurgentes eliminan ${BTYPE[b.type].name} (${ORI_NAME[b.orient]}).`});
        this.eliminate(b.id,'card');
        if(!this.blocksIn(area,I).length){this.say('Ya no hay insurgentes en el área: no hay combate');return await this.combatEnd(C,{skipResolve:true})}
      }
    }
  }
  // 2. Compromiso de fuerzas
  let first=true;
  while(true){
    const side=C.init;
    const cm=this.commitOptions(C,side);
    const o=[...cm];
    if(!first||side!==att){ }
    if(first&&side===att)o.push({k:'concede',label:'Renunciar: se eliminan todos tus bloques en el área'});
    else o.push({k:'pass',label:'Pasar (pierdes el combate)'});
    // cartas de reacción de combate
    if(side===I&&this.handHas(I,'warriors')&&this.committedMuj(C,I).length)o.splice(o.length-1,0,{k:'warriors',label:'Jugar Guerreros de Dios'});
    if(side===S&&this.handHas(S,'spetsnaz')&&this.spetsnazDestinations(C).length)o.splice(o.length-1,0,{k:'spetsnaz',label:'Jugar Spetsnaz (colocar en área adyacente, Emboscada)'});
    let j;
    if(o.length===1&&o[0].k==='pass'&&false)j=0;
    j=await this.ask(side,'combat_commit',o,{C:this.cview(C),first,force:1});
    const ch=o[j];
    if(ch.k==='concede'){
      C.conceded=true;
      await this.notify([S,I],{kind:'info',title:'Combate',text:`${side==='S'?'Los soviéticos renuncian':'Los insurgentes renuncian'} al combate: se eliminan todos sus bloques en ${AREA[area].name}.`});
      for(const b of this.blocksIn(area,side).slice())await this.eliminateCombat(C,b);
      return await this.combatEnd(C,{skipResolve:true,conceded:true});
    }
    if(ch.k==='pass')break;
    first=false;
    if(ch.k==='warriors'){await this.playWarriors(C);}
    else if(ch.k==='spetsnaz'){await this.playSpetsnazCombat(C)}
    else await this.commitBlock(C,side,ch);
    C.init=this.initiative(C);
    if(this.over)return;
  }
  await this.resolveCombat(C);
  await this.combatEnd(C,{});
  if(!this.over)await this.identityAfterCombat(C);
};
Game.prototype.cview=function(C){return {area:C.area,att:C.att,def:C.def,imp:{...C.imp},committed:[...C.committed],warlord:C.warlord,init:C.init}};
Game.prototype.dedupe=function(bs){
  const m=new Map();for(const b of bs){const k=b.type+'|'+b.orient;if(!m.has(k))m.set(k,{blocks:[]});m.get(k).blocks.push(b)}return [...m.values()];
};
Game.prototype.initiative=function(C){
  // pierde (tiene la iniciativa) el de menor impacto; empate: insurgentes salvo que el Señor de la guerra esté comprometido
  if(C.imp.S<C.imp.I)return S;if(C.imp.I<C.imp.S)return I;
  return C.warlord?S:I;
};
Game.prototype.committedMuj=function(C,side){return [...C.committed].map(id=>this.blocks[id]).filter(b=>b.side===side&&BTYPE[b.type].muj&&b.loc!=='pool')};
Game.prototype.commitOptions=function(C,side){
  const res=[];const area=C.area;const defending=side===C.def;
  const seen=new Map();
  const push=(b,how,card,info)=>{
    const key=b.type+'|'+b.orient+'|'+how+'|'+(card||'')+'|'+(info.from||'')+'|'+(info.drafCity?1:0);
    if(seen.has(key)){seen.get(key).blocks.push(b.id);return}
    const o={k:'commit',block:b.id,blocks:[b.id],how,card:card||null,from:info.from||area,adj:!!info.from,diff:!!info.diff,drafCity:!!info.drafCity,label:''};
    const ori=ORI_NAME[b.orient];
    o.label=`${BTYPE[b.type].name} (${ori})${how==='free'?' — sin carta':' — carta '+STRAT_NAME[card]}${info.from?' desde '+AREA[info.from].name:''}`;
    seen.set(key,o);res.push(o);
  };
  for(const b of this.blocksIn(area,side)){
    if(C.committed.has(b.id)||BTYPE[b.type].rumor)continue;
    if(b.type==='war'){push(b,'free',null,{});continue}
    if(defending&&b.orient==='amb'){push(b,'free',null,{});continue}
    if(defending&&side===S&&isCity(area)&&b.type==='draf'&&!C.drafCity){push(b,'free',null,{drafCity:1});}
    const ks=this.cardKindsFor(b);
    for(const k of ks)if(this.hand[side].some(c=>c.k===k))push(b,'card',k,{});
  }
  // adyacentes
  for(const [nb,t] of Object.entries(ADJ[area])){
    if(t==='impassable')continue;
    for(const b of this.blocksIn(nb,side)){
      if(C.committed.has(b.id))continue;
      if(defending&&b.orient==='amb'&&isAfg(nb)){
        const ks=this.cardKindsFor(b);
        const bt=borderType(nb,area,side);
        for(const k of ks)if(this.hand[side].some(c=>c.k===k))push(b,'card',k,{from:nb,diff:bt==='difficult'});
      }
      if(!defending&&b.orient==='fire'&&t!=='difficult'){
        push(b,'free',null,{from:nb});
      }
    }
  }
  return res;
};
Game.prototype.reveal=async function(side,b,txt){await this.notify([S,I],{kind:'reveal',title:'Bloque comprometido',text:txt,block:b.id,type:b.type,orient:b.orient})};
Game.prototype.commitBlock=async function(C,side,o){
  const b=this.blocks[o.block];
  let cardPlayed=null;
  if(o.how==='card'){cardPlayed=this.hand[side].find(c=>c.k===o.card);this.discardCard(side,cardPlayed,true)}
  if(o.drafCity)C.drafCity=true;
  if(b.type==='war')C.warlord=true;
  C.committed.add(b.id);
  let val=this.impactOf(b,{adjDiff:o.diff});
  if(b.type==='lash'&&b.orient==='amb'){C.ambL[side]++;val=(C.ambL[side]%2===0)?2:1}
  C.cimp[b.id]=val;C.how[b.id]=o;
  await this.reveal(side,b,`${side==='S'?'Soviéticos':'Insurgentes'} comprometen ${BTYPE[b.type].name} (${ORI_NAME[b.orient]}) → Impacto ${val}${o.adj?' desde '+AREA[o.from].name:''}`);
  // Desafío de lealtad
  const wasAmbL=b.type==='lash'&&b.orient==='amb';
  let ok=await this.loyalty(C,side,b);
  if(ok)C.imp[side]+=val;
  else if(wasAmbL)C.ambL[side]--;
  this.say(`Impacto: soviético ${C.imp.S} / insurgente ${C.imp.I}`);
};
Game.prototype.loyalty=async function(C,side,b){
  const opp=other(side);
  const lc=opp===S?this.handHas(S,'KHAD'):this.handHas(I,'DEFECT');
  const target=opp===S?['lash','sun','shi'].includes(b.type):['draf','inf'].includes(b.type);
  if(!lc||!target)return true;
  const name=opp===S?'KhAD':'Desertores';
  const o=[{k:'play',label:`Jugar ${name}: desafío de lealtad`},{k:'no',label:'No jugar'}];
  const j=await this.ask(opp,'loyalty',o,{C:this.cview(C),block:b.id,force:1});
  if(o[j].k==='no')return true;
  this.discardCard(opp,lc,true);
  if(opp===I)C.defectors++;
  await this.notify([S,I],{kind:'card',title:name,text:`${opp==='S'?'Los soviéticos':'Los insurgentes'} juegan «${name}» sobre ${BTYPE[b.type].name}.`,card:lc.k});
  // Determinación rusa en respuesta a Desertores
  if(opp===I){
    const rd=this.handHas(S,'russian');
    if(rd){
      const o2=[{k:'play',label:'Jugar Determinación rusa (cancela Desertores)'},{k:'no',label:'No jugar'}];
      const q=await this.ask(S,'react_russian',o2,{why:'defectors',force:1});
      if(o2[q].k==='play'){this.discardCard(S,rd,true);await this.notify([S,I],{kind:'card',title:STRAT_NAME.russian,text:'Determinación rusa: la carta Desertores se descarta sin efecto.',card:'russian'});return true}
    }
  }
  // el desafiado revela una carta capaz de comprometer el bloque
  const cap=this.hasCardFor(side,b);
  if(cap){await this.notify([S,I],{kind:'info',title:'Desafío de lealtad fallido',text:`${side==='S'?'Los soviéticos':'Los insurgentes'} revelan ${STRAT_NAME[cap.k]}: el desafío falla.`});return true}
  await this.notify([S,I],{kind:'info',title:'Desafío de lealtad con éxito',text:`No se puede revelar una carta capaz de comprometer ${BTYPE[b.type].name}: el desafío tiene éxito.`});
  C.committed.delete(b.id);
  if(opp===S){
    this.eliminate(b.id,'combat');
    const d=this.pool(S,['draf'])[0];
    if(d&&!isSSR(C.area)){this.moveBlock(d.id,C.area);d.orient='dis';C.committed.add(d.id);C.imp.S+=1;C.cimp[d.id]=1;C.how[d.id]={how:'free',from:C.area};this.say('Un DRAF desordenado se une al combate (+1 Impacto)');
      const lc3=await this.loyalty(C,S,d);if(!lc3){C.imp.S-=1}}
  }else{
    if(b.type==='draf')this.eliminate(b.id,'combat');else b.orient='dis';
    const m=this.randomFrom(this.pool(I,['sun','shi'])||[]);
    if(m){this.moveBlock(m.id,C.area);m.orient='dis';C.committed.add(m.id);C.imp.I+=1;C.cimp[m.id]=1;C.how[m.id]={how:'free',from:C.area};this.say('Un muyahidín desordenado se une al combate (+1 Impacto)');
      const lc2=await this.loyalty(C,I,m);if(!lc2){C.imp.I-=1}}
  }
  return false;
};
Game.prototype.playWarriors=async function(C){
  const c=this.handHas(I,'warriors');const mj=this.committedMuj(C,I);
  const o=mj.map(b=>({k:b.id,block:b.id,label:BTYPE[b.type].name+' (impacto '+C.cimp[b.id]+')'}));
  const j=await this.ask(I,'warriors_target',o,{force:1});const b=this.blocks[o[j].block];
  this.discardCard(I,c,true);
  await this.notify([S,I],{kind:'card',title:STRAT_NAME.warriors,text:'Guerreros de Dios: el insurgente suma otra vez el impacto de un muyahidín comprometido y lo elimina.',card:'warriors',opt:1});
  const rd=this.handHas(S,'russian');
  if(rd){
    const o2=[{k:'play',label:'Jugar Determinación rusa (cancela Guerreros de Dios)'},{k:'no',label:'No jugar'}];
    const q=await this.ask(S,'react_russian',o2,{why:'warriors',force:1});
    if(o2[q].k==='play'){this.discardCard(S,rd,true);await this.notify([S,I],{kind:'card',title:STRAT_NAME.russian,text:'Determinación rusa: Guerreros de Dios se descarta sin efecto.',card:'russian'});return}
  }
  C.imp.I+=C.cimp[b.id];C.committed.delete(b.id);this.eliminate(b.id,'card');
  this.say(`Impacto insurgente ${C.imp.I}`);
};
Game.prototype.spetsnazDestinations=function(C){
  const z=this.find('spz').find(b=>(b.loc==='aside'||AREA[b.loc])&&!C.committed.has(b.id));if(!z)return [];
  return Object.entries(ADJ[C.area]).filter(([nb,t])=>t!=='impassable'&&canHold(S,nb)&&this.controlOf(nb)!==I).map(([nb])=>nb);
};
Game.prototype.playSpetsnazCombat=async function(C){
  const c=this.handHas(S,'spetsnaz');const ds=this.spetsnazDestinations(C);
  const o=ds.map(a=>({k:a,area:a,label:AREA[a].name}));
  const j=await this.ask(S,'spetsnaz_dest',o,{force:1});
  this.discardCard(S,c,true);
  const z=this.find('spz').find(b=>(b.loc==='aside'||AREA[b.loc])&&!C.committed.has(b.id));this.moveBlock(z.id,o[j].area);z.orient='amb';
  await this.notify([S,I],{kind:'card',title:STRAT_NAME.spetsnaz,text:`Los soviéticos colocan el Spetsnaz (Emboscada) en ${AREA[o[j].area].name}.`,card:'spetsnaz',opt:1});
};
// --- resolución ---
Game.prototype.casCat=function(C,loser){
  const area=C.area;
  const all=this.blocksIn(area,loser).filter(b=>!BTYPE[b.type].rumor);
  const adj=[...C.committed].map(i=>this.blocks[i]).filter(b=>b.side===loser&&b.loc!==area&&AREA[b.loc]);
  const cat=[[],[],[],[],[]];
  for(const b of all){
    if(b.orient==='dis')cat[0].push(b);
    else if(C.committed.has(b.id)&&b.orient==='fort')cat[1].push(b);
    else if(C.committed.has(b.id))cat[2].push(b);
    else cat[4].push(b);
  }
  for(const b of adj)cat[3].push(b);
  return cat;
};
Game.prototype.casValue=function(C,b){
  if(b.type==='war')return 1;
  if(b.orient==='amb'){
    if(b.type==='lash')return 1;
    if(BTYPE[b.type].muj){const o=C.how[b.id];return (o&&o.diff)?3:2}
    return BTYPE[b.type].or.amb;
  }
  return BTYPE[b.type].or[b.orient]||0;
};
Game.prototype.resolveCombat=async function(C){
  const area=C.area;
  let winner=C.imp.S>C.imp.I?S:(C.imp.I>C.imp.S?I:(C.warlord?I:S));
  if(C.imp.S===C.imp.I)winner=C.warlord?I:S;
  const loser=other(winner);const diff=Math.abs(C.imp.S-C.imp.I);
  C.winner=winner;
  await this.notify([S,I],{kind:'resolve',title:'Resolución del combate',text:`Impacto soviético ${C.imp.S} — insurgente ${C.imp.I}. Gana ${winner==='S'?'el soviético':'el insurgente'}${C.imp.S===C.imp.I?' (empate)':''}. El perdedor sufre bajas por ${diff} de Impacto y se retira.`,area,imp:{...C.imp},diff});
  // el perdedor revela sus bloques sin comprometer: los Rumores se eliminan
  for(const b of this.blocksIn(area,loser)){
    if(BTYPE[b.type].rumor&&!C.committed.has(b.id)){this.say('Rumores revelados y retirados');this.removeBlock(b.id)}
  }
  // bajas
  let rem=diff;
  const cats=this.casCat(C,loser);
  for(const cat of cats){
    if(rem<=0)break;
    let pool=cat.slice();
    while(rem>0&&pool.length){
      const tot=pool.reduce((s,b)=>s+this.casValue(C,b),0);
      let pick;
      if(tot<=rem){pick=pool[0]}
      else{
        const gm=new Map();for(const b of pool){const k=b.type+'|'+b.orient+'|'+this.casValue(C,b);if(!gm.has(k))gm.set(k,{blocks:[]});gm.get(k).blocks.push(b)} // 8.6.1: el perdedor elige también entre Muyahidín en Emboscada de valor 2 y 3
        const g=[...gm.values()];
        const o=g.map(x=>({k:x.blocks[0].id,block:x.blocks[0].id,label:BTYPE[x.blocks[0].type].name+' ('+ORI_NAME[x.blocks[0].orient]+') valor '+this.casValue(C,x.blocks[0])}));
        const j=await this.ask(loser,'casualty',o,{C:this.cview(C),rem,force:1});pick=this.blocks[o[j].block];
      }
      pool=pool.filter(x=>x!==pick);rem-=this.casValue(C,pick);
      await this.eliminateCombat(C,pick);
    }
  }
  // retirada
  const used={};
  const retreating=[];
  for(const b of this.blocksIn(area,loser)){retreating.push(b)}
  for(const id of C.committed){const b=this.blocks[id];if(b&&b.side===loser&&b.loc!==area&&AREA[b.loc]&&b.type!=='war')b.orient='dis'}
  for(const b of retreating){if(b.loc===area&&b.type!=='war'){b.orient='dis'}}
  for(const b of retreating.slice()){
    if(b.loc!==area)continue;
    if(b.type==='war'){await this.eliminateCombat(C,b);continue}
    const opts=this.retreatOptions(C,loser,b,used);
    if(!opts.length){await this.eliminateCombat(C,b);continue}
    const j=await this.ask(loser,'retreat',opts,{C:this.cview(C),block:b.id,force:1});
    const o=opts[j];used[o.key]=(used[o.key]||0)+1;this.moveBlock(b.id,o.area);b.orient='dis';
  }
  // ganador
  for(const id of C.committed){
    const b=this.blocks[id];if(!b||b.side!==winner||!AREA[b.loc])continue;
    const o=C.how[id];
    if(b.orient==='dis')continue;
    if(o&&o.adj&&o.how==='card'&&this.blocksIn(b.loc,other(winner)).length){b.orient='dis';continue}
    b.orient='mob';
  }
  this.pending.delete(area);
  this.checkInstant(); // 4.0: victoria automática «tan pronto como» se cumple, aun a mitad de turno (el control de Kabul cambia al resolverse el combate)
  // artillería capturada
  if(winner===I){
    const las=this.blocksIn(area,I).filter(b=>b.type==='lash');const art=this.pool(I,['art']);
    if(las.length&&art.length){
      const o=[{k:'yes',label:'Sustituir 1 Lashkar por Artillería capturada (desordenada)'},{k:'no',label:'No sustituir'}];
      const j=await this.ask(I,'art_swap',o,{area,force:1});
      if(o[j].k==='yes'){
        // el jugador elige qué Lashkar sustituye (distinta orientación = distinta elección)
        let tgt=las[0];const gr=this.dedupe(las);
        if(gr.length>1){const lo=gr.map(g=>({k:g.blocks[0].id,block:g.blocks[0].id,label:BTYPE.lash.name+' ('+ORI_NAME[g.blocks[0].orient]+')'}));const q=await this.ask(I,'art_lash',lo,{area,force:1});tgt=this.blocks[lo[q].block]}
        this.moveBlock(tgt.id,'pool');tgt.orient='mob';this.moveBlock(art[0].id,area);art[0].orient='dis';this.say('Artillería capturada sustituye a un Lashkar')}
    }
  }
};
Game.prototype.eliminateCombat=async function(C,b){
  const wasWar=b.type==='war';
  await this.notify([S,I],{kind:'info',title:'Baja',text:`Se elimina ${BTYPE[b.type].name} (${ORI_NAME[b.orient]}).`,block:b.id,type:b.type});
  this.eliminate(b.id,'combat');
  if(wasWar){
    const tw=this.handHas(I,'warlords');let cancel=false;
    if(tw){
      const areas=AREAS.filter(a=>isAfg(a)&&!HWAREAS.has(a)&&this.controlOf(a)===I&&a!==C.area);
      if(areas.length){
        const o=[{k:'play',label:'Jugar Señores de la guerra tribales (sin Control soviético; recolocar la Fortaleza)'},{k:'no',label:'No jugar'}];
        const j=await this.ask(I,'react_warlords',o,{force:1});
        if(o[j].k==='play'){
          this.discardCard(I,tw,true);cancel=true;
          const oa=areas.map(a=>({k:a,area:a,label:AREA[a].name}));
          const q=await this.ask(I,'warlord_place',oa,{force:1});
          this.moveBlock(b.id,oa[q].area);b.orient='mob';
          await this.notify([S,I],{kind:'card',title:STRAT_NAME.warlords,text:'Los soviéticos no ganan Control; la Fortaleza se recoloca en otra área.',card:'warlords'});
        }
      }
    }
    if(!cancel)this.adjControl(1,'Fortaleza del señor de la guerra eliminada');
  }
};
Game.prototype.retreatOptions=function(C,side,b,used){
  const res=[];const area=C.area;const o=other(side);
  for(const [nb,t] of Object.entries(ADJ[area])){
    if(t==='impassable')continue;
    if(!canHold(side,nb))continue;
    if(isIran(nb)||isPak(nb))continue;
    if(side===I&&isUSSR(nb))continue;
    if(side===S&&b.type==='draf'&&isUSSR(nb))continue;
    if(this.at[nb].some(i=>this.blocks[i].side===o))continue;
    if(this.controlOf(nb)===o&&!this.pending.has(nb))continue;
    if(side===C.def&&this.attackFrom[area]&&this.attackFrom[area].has(nb))continue;
    const bt=borderType(area,nb,side);const key=area+'>'+nb;
    if((used[key]||0)>=RETREAT_CAP[side][bt])continue;
    res.push({k:nb,area:nb,key,label:'Retirarse a '+AREA[nb].name});
  }
  return res;
};
Game.prototype.combatEnd=async function(C,{skipResolve,conceded}){
  this.pending.delete(C.area);
  const played={S:this.cdisc.S.length,I:this.cdisc.I.length};
  // Desertores retirados por cada infantería eliminada
  if(this.infElimThisCombat>0&&C.defectors>0){
    let n=Math.min(this.infElimThisCombat,C.defectors);
    for(const c of this.cdisc.I.slice()){if(n<=0)break;if(c.k==='DEFECT'){this.cdisc.I.splice(this.cdisc.I.indexOf(c),1);this.box.I.push('DEFECT');n--;this.say('Una carta de Desertores se retira del juego')}}
  }
  const order=[C.att,C.def];
  for(const s of order){this.disc[s].push(...this.cdisc[s]);this.cdisc[s]=[]}
  if(!conceded){
    for(const s of order){
      const max=played[s]+C.elim[s];if(max<=0)continue;
      const o=Array.from({length:max+1},(_,k)=>({k:'n',n:max-k,label:`Robar ${max-k}`}));
      const j=await this.ask(s,'combat_draw',o,{max,deck:this.deck[s].length,force:1});
      await this.draw(s,o[j].n);
    }
  }
  this.C=null;this.elimThisCombat=null;
};

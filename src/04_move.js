// ===== Activación y movimiento (6.1.3, 7.0) =====
const bkey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
Game.prototype.markContact=function(area,attacker){
  const o=other(attacker);
  if(this.at[area].some(i=>this.blocks[i].side===o)&&this.at[area].some(i=>this.blocks[i].side===attacker))this.pending.set(area,o);
};
Game.prototype.activatable=function(side,area){
  return this.blocksIn(area,side).filter(b=>b.orient!=='dis'&&b.type!=='war'&&!this.movedBlocks.has(b.id));
};
Game.prototype.activationTurn=async function(side,opts={}){
  const hand=this.hand[side];
  let type=opts.type;
  if(!type){
    const o=[{k:'urgent',label:'Urgente (0 cartas): activar 1 bloque'}];
    if(hand.length>=1){o.push({k:'essential',label:'Esencial (1 carta): todos los bloques de 1 área'});o.push({k:'restricted',label:'Restringida (1 carta): hasta 3 áreas, sin provocar combate'})}
    if(hand.length>=2)o.push({k:'major',label:'Mayor (2 cartas): hasta 6 áreas'});
    const i=await this.ask(side,'acttype',o,{force:1});type=o[i].k;
    const n={urgent:0,essential:1,restricted:1,major:2}[type];
    if(n>0){
      const ch=await this.askMulti(side,'act_discard',hand.slice(),{min:n,max:n,label:c=>this.cardName(c),ctx:{n,type}});
      for(const c of ch)this.discardCard(side,c,false);
      this.say(`Descarta ${n} carta(s) para activación ${type}`);
    }
  }
  this.restricted=(type==='restricted');this.actType=type;
  let areas=[];
  const eligible=()=>AREAS.filter(a=>!areas.includes(a)&&this.activatable(side,a).length>0);
  if(type==='urgent'){
    const all=[];for(const a of AREAS)for(const b of this.activatable(side,a))all.push(b);
    if(!all.length)return;
    const o=all.map(b=>({k:b.id,block:b.id,label:BTYPE[b.type].name+' en '+AREA[b.loc].name}));
    const j=await this.ask(side,'act_block',o,{force:1});
    this.urgentBlock=o[j].block;
    areas=[this.blocks[this.urgentBlock].loc];this.urgentOnly=this.urgentBlock;
  }else{
    this.urgentOnly=null;
    const max={essential:1,restricted:3,major:6}[type];
    while(areas.length<max){
      const el=eligible();if(!el.length)break;
      const o=el.map(a=>({k:a,area:a,label:AREA[a].name}));
      if(areas.length>=1)o.push({k:'done',label:'Hecho'});
      const j=await this.ask(side,'act_area',o,{chosen:areas.slice(),max,force:1});
      if(o[j].k==='done')break;
      areas.push(o[j].area);
    }
  }
  this.activatedAreas=new Set(areas);
  this.handled=new Set();
  await this.activationLoop(side,areas);
  this.checkInstant();
};
Game.prototype.availAct=function(side,areas){
  const r=[];
  for(const a of areas){
    let bs=this.activatable(side,a).filter(b=>!this.handled.has(b.id));
    if(this.urgentOnly)bs=bs.filter(b=>b.id===this.urgentOnly);
    if(bs.length)r.push([a,bs]);
  }
  return r;
};
Game.prototype.activationLoop=async function(side,areas){
  while(true){
    const av=this.availAct(side,areas);if(!av.length)break;
    const o=av.map(([a,bs])=>({k:a,area:a,label:AREA[a].name+' ('+bs.length+')'}));
    o.push({k:'done',label:'Terminar activación'});
    const j=await this.ask(side,'act_next',o,{force:1});
    if(o[j].k==='done')break;
    const [area,bs]=av[j];
    let grp=bs;
    if(bs.length>1&&!this.urgentOnly){
      grp=await this.askMulti(side,'act_group',bs.slice(),{min:1,max:Math.min(9,bs.length),label:b=>BTYPE[b.type].name+' ('+ORI_NAME[b.orient]+')',ctx:{area}});
    }
    // acción para el grupo
    const acts=[];
    if(this.hasMoves(side,grp,area))acts.push({k:'move',label:'Mover el grupo'});
    acts.push({k:'orient',label:'Quedarse y cambiar orientación'});
    acts.push({k:'stay',label:'Quedarse tal como está'});
    const q=await this.ask(side,'act_do',acts,{grp:grp.map(b=>b.id),area,force:1});
    const act=acts[q].k;
    if(act==='move'){await this.moveGroup(side,grp,area)}
    else{
      for(const b of grp){
        if(act==='orient'){
          const ors=this.orientsOf(b).filter(x=>x!==b.orient);
          if(ors.length){
            const oo=ors.map(x=>({k:x,label:ORI_NAME[x]}));oo.push({k:b.orient,label:'Dejar '+ORI_NAME[b.orient]});
            const z=await this.ask(side,'act_orient',oo,{block:b.id,area,force:1});
            b.orient=oo[z].k;
          }
        }
        this.handled.add(b.id);
      }
    }
  }
};
// --- propiedades de grupo y asignación de movimiento ---
Game.prototype.groupProps=function(side,blocks){
  const n=blocks.length;
  const onlyArmor=side===S&&blocks.every(b=>b.type==='arm'||b.type==='srum');
  const onlyLash=side===I&&blocks.every(b=>b.type==='lash'||b.type==='irum');
  return {n,onlyArmor,onlyLash,single:n===1,hasDraf:blocks.some(b=>b.type==='draf')};
};
Game.prototype.allowance=function(side,gp,path,fm){
  // path: [areas] (incluye origen). Devuelve asignación máxima de movimiento
  let hw=true,diff=false;
  for(let i=1;i<path.length;i++){const t=borderType(path[i-1],path[i],side);if(t!=='highway')hw=false;if(t==='difficult')diff=true}
  let al=1;
  if(path.length>1&&hw)al+=side===S?2:1;
  if(fm)al+=1;
  if(gp.onlyArmor&&!diff)al+=1;
  if(diff&&!gp.single&&!gp.onlyLash)al-=1;
  if(gp.n>=7)al-=2;else if(gp.n>=4)al-=1;
  return al;
};
Game.prototype.overrunNeed=function(side,gp,defCount){
  let m=4;if(side===S&&gp.onlyArmor)m=3;if(side===I&&gp.onlyLash)m=5;return m*defCount;
};
// opciones de siguiente paso desde "cur" con camino "path"
Game.prototype.stepOptions=function(side,grp,gp,path,fm,cur){
  const res=[];const origin=path[0];
  for(const [nb,t0] of Object.entries(ADJ[cur])){
    if(t0==='impassable')continue;
    if(path.length>1&&nb===path[path.length-2]&&false)continue;
    if(!canHold(side,nb))continue;
    if(gp.hasDraf&&isUSSR(nb))continue;
    if(this.crossed.has(bkey(cur,nb)))continue;
    if(side===I&&this.noEnterSov&&this.controlOf(nb)===S)continue;
    const np=[...path,nb];
    if(np.length>2&&np.slice(0,-1).includes(nb)&&false)continue;
    const enemy=this.blocksIn(nb,other(side));
    let needFM=false;
    let al=this.allowance(side,gp,np,fm);
    if(np.length-1>al){
      if(!fm&&this.hand[side].length>0&&np.length-1<=this.allowance(side,gp,np,true))needFM=true;else continue;
    }
    if(enemy.length){
      // opciones: invadir y parar (combate) / arrollar
      let canOver=!isCity(nb)&&!(side===I&&isSSR(nb))&&!(side===S&&borderType(cur,nb,S)!=='highway');
      const need=this.overrunNeed(side,gp,enemy.length);
      if(canOver&&gp.n>=need)res.push({k:'step',to:nb,mode:'overrun',fm:needFM,need,def:enemy.length,label:`Arrollar en ${AREA[nb].name} (${gp.n} ≥ ${need})`});
      if(!this.restricted)res.push({k:'step',to:nb,mode:'enter',fm:needFM,def:enemy.length,need,label:`Entrar en ${AREA[nb].name} y combatir`});
    }else{
      res.push({k:'step',to:nb,mode:'move',fm:needFM,label:`Mover a ${AREA[nb].name}`});
    }
  }
  return res;
};
Game.prototype.specialMoves=function(side,grp,area){
  const r=[];if(side!==S)return r;
  const gp=this.groupProps(S,grp);
  // Puente aéreo
  if(grp.length<=2&&grp.every(b=>b.type!=='draf')&&(area==='hq'||area==='kabul')){
    const to=area==='hq'?'kabul':'hq';
    const enemy=this.blocksIn(to,I).length>0;
    if(!(this.restricted&&enemy))r.push({k:'special',sp:'airbridge',to,label:`Puente aéreo a ${AREA[to].name}`});
  }
  // Puente aéreo (transporte): bloque único no blindado desde una ciudad, sólo con activación urgente
  if(grp.length===1&&this.actType==='urgent'&&isCity(area)&&grp[0].type!=='arm'){
    for(const a of AREAS){if(!isAfg(a)||a===area)continue;if(this.controlOf(a)===I)continue;r.push({k:'special',sp:'airlift',to:a,label:`Transporte aéreo a ${AREA[a].name}`})}
  }
  return r;
};
Game.prototype.hasMoves=function(side,grp,area){
  const gp=this.groupProps(side,grp);
  if(grp.length>=10)return false;
  if(this.specialMoves(side,grp,area).length)return true;
  return this.stepOptions(side,grp,gp,[area],false,area).length>0;
};
Game.prototype.moveGroup=async function(side,grp,origin){
  const gp=this.groupProps(side,grp);
  let path=[origin],cur=origin,fm=false,movedAny=false;
  const ids=grp.map(b=>b.id);
  ids.forEach(id=>this.handled.add(id));
  for(const b of grp)this.movedBlocks.add(b.id);
  const first=true;let stop=false;
  while(!stop){
    let opts=this.stepOptions(side,grp,gp,path,fm,cur);
    if(path.length===1)opts=[...opts,...this.specialMoves(side,grp,origin)];
    if(path.length>1)opts.push({k:'stop',label:'Detener el movimiento aquí'});
    if(opts.length===0||(opts.length===1&&opts[0].k==='stop'))break;
    const j=await this.ask(side,'move_step',opts,{grp:ids,path:path.slice(),fm,origin,force:1});
    const o=opts[j];
    if(o.k==='stop')break;
    if(o.k==='special'){await this.doSpecial(side,grp,origin,o);movedAny=true;break}
    if(o.fm&&!fm){
      const ch=await this.askMulti(side,'fm_discard',this.hand[side].slice(),{min:1,max:1,label:c=>this.cardName(c),ctx:{}});
      this.discardCard(side,ch[0],false);fm=true;this.say('Marcha forzada (se descarta una carta)');
    }
    // ejecutar paso
    const from=cur,to=o.to;
    this.crossed.add(bkey(from,to));
    for(const b of grp){this.moveBlock(b.id,to);b.orient='mob'}
    path.push(to);cur=to;movedAny=true;
    this.attackFrom[to]=this.attackFrom[to]||new Set();this.attackFrom[to].add(from);
    if(side===I&&isIntl(from,to)){this.intlGroups.push({ids:ids.slice(),area:to})}
    this.say(`Grupo de ${grp.length} bloque(s) se mueve a ${AREA[to].name}`);
    // 4.0: «tan pronto como» los insurgentes controlan Kabul la partida termina, aun a mitad de la activación; si en el área hay enemigos aún no hay control (primero el combate/arrollamiento)
    if(!this.blocksIn(to,other(side)).length)this.checkInstant();
    if(o.mode==='overrun'){
      await this.doOverrun(side,grp,to,o);
      this.checkInstant();
      if(side===I&&this.lastOverrunStop){this.lastOverrunStop=false;break}
      if(side===I&&(isIntl(from,to)||(isSSR(from)&&isSSR(to))))break;
      continue;
    }
    if(o.mode==='enter'){this.pending.set(to,other(side));break}
    if(side===I&&(isIntl(from,to)||(isSSR(from)&&isSSR(to))))break;
  }
};
Game.prototype.doSpecial=async function(side,grp,origin,o){
  const to=o.to;
  for(const b of grp){this.moveBlock(b.id,to);b.orient='mob'}
  this.say(`${o.sp==='airbridge'?'Puente aéreo':'Transporte aéreo'}: ${grp.length} bloque(s) a ${AREA[to].name}`);
  if(this.blocksIn(to,I).length&&this.blocksIn(to,S).length)this.pending.set(to,I);
  // CIA Intervention (reacción insurgente)
  const c=this.handHas(I,'cia');
  if(c){
    const oo=[{k:'play',label:'Jugar Intervención de la CIA'},{k:'no',label:'No jugar'}];
    const j=await this.ask(I,'react_cia_air',oo,{grp:grp.map(b=>b.id),force:1});
    if(oo[j].k==='play'){
      this.discardCard(I,c,false);
      await this.notify([S,I],{kind:'card',title:STRAT_NAME.cia,text:'Los insurgentes juegan «Intervención de la CIA» tras el movimiento aéreo: los soviéticos deben eliminar 1 bloque del grupo y, si eran 2, el otro queda Desordenado. Fatiga soviética +1 por jugar la carta (4.0).',card:'cia',opt:1});
      this.adjFatigue(1,'Intervención de la CIA');
      const alive=grp.filter(b=>b.loc===to);
      let ek=alive[0];
      if(alive.length>1){const oe=alive.map(b=>({k:b.id,block:b.id,label:BTYPE[b.type].name}));const q=await this.ask(S,'cia_elim',oe,{force:1});ek=this.blocks[oe[q].block]}
      for(const b of alive)if(b!==ek)b.orient='dis';
      this.eliminate(ek.id,'card');
      await this.notify([S,I],{kind:'info',title:'Bloque eliminado',text:`Se elimina ${BTYPE[ek.type].name}.`});
    }
  }
};
Game.prototype.doOverrun=async function(side,grp,area,o){
  const enemy=this.blocksIn(area,other(side));
  const names=enemy.map(b=>BTYPE[b.type].name);
  await this.notify([S,I],{kind:'overrun',title:'Arrollamiento',text:`Un grupo de ${grp.length} bloques arrolla ${enemy.length} bloque(s) enemigo(s) en ${AREA[area].name} (necesitaba ${o.need}). Se eliminan: ${names.join(', ')}.`,area});
  this.stats.ovr++;
  let warBlocks=[];
  for(const b of enemy)this.eliminate(b.id,'overrun',{cnt:false});
  if(side===S){
    // Medios occidentales (reacción insurgente)
    const c=this.handHas(I,'media');
    if(c){
      const oo=[{k:'play',label:'Jugar Medios occidentales (+1 Fatiga)'},{k:'no',label:'No jugar'}];
      const j=await this.ask(I,'react_media',oo,{why:'overrun',force:1});
      if(oo[j].k==='play'){this.discardCard(I,c,false);await this.notify([S,I],{kind:'card',title:STRAT_NAME.media,text:'Los insurgentes juegan «Medios occidentales»: +1 Fatiga soviética.',card:'media'});this.adjFatigue(1,'Medios occidentales')}
    }
  }else{
    // Lashkar -> Artillería capturada
    const las=grp.filter(b=>b.type==='lash'&&b.loc===area);
    const art=this.pool(I,['art']);
    if(las.length&&art.length){
      const oo=[{k:'yes',label:'Cesar el movimiento y sustituir 1 Lashkar por Artillería capturada (desordenada)'},{k:'no',label:'Seguir moviendo'}];
      const j=await this.ask(I,'ovr_art',oo,{area,force:1});
      if(oo[j].k==='yes'){
        const pick=las[0];this.moveBlock(pick.id,'pool');const a=art[0];this.moveBlock(a.id,area);a.orient='dis';
        grp.splice(grp.indexOf(pick),1);this.movedBlocks.add(a.id);this.handled.add(a.id);
        this.say('Un Lashkar es sustituido por Artillería capturada');this.lastOverrunStop=true;
      }
    }
  }
};

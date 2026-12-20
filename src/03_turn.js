// ===== Secuencia de juego, reabastecimiento, turno de estrategia, Ginebra =====
Game.prototype.run=async function(){
  try{
    await this.setup();
  }catch(e){if(e instanceof GameEnd)return this.over;throw e}
  return this.resume();
};
Game.prototype.resetTurnState=function(){this.crossed=new Set();this.intlGroups=[];this.attackFrom={};this.movedBlocks=new Set();this.activatedAreas=new Set()};
Game.prototype.playTurn=async function(side){
  this.active=side;
  let again=true,first=true;
  while(again&&!this.over){
    again=false;this.again=false;
    this.turnNo++;this.resetTurnState();this.resDone=false;
    const opts=[];
    const canRes=!this.rsUsed[side]&&!this.noResupply[side];
    if(canRes)opts.push({k:'resupply',label:'Reabastecimiento'});
    if(this.hand[side].some(c=>isStrat(c.k)))opts.push({k:'strategy',label:'Turno de estrategia'});
    opts.push({k:'activation',label:'Turno de activación'});
    const i=await this.ask(side,'turntype',opts,{force:1,first});
    const ch=opts[i].k;first=false;
    this.say(`Turno ${this.turnNo} (${side==='S'?'soviético':'insurgente'}): ${opts[i].label}`);
    const noRes=this.noResupply[side];
    if(ch==='resupply')await this.resupplyTurn(side);
    else if(ch==='strategy')await this.strategyTurn(side);
    else await this.activationTurn(side);
    // 6.1.1: nunca dos Reabastecimientos seguidos. También cuenta el que se toma dentro de otro turno (Determinación rusa)
    this.rsUsed[side]=!!this.resDone;
    await this.endOfTurn(side);
    if(noRes)this.noResupply[side]=false;
    if(side===I&&this.noEnterSov&&!this.pnrKeep)this.noEnterSov=false;
    this.pnrKeep=false;
    if(this.again){again=true}
  }
};
Game.prototype.endOfTurn=async function(side){
  // EBP (reacción soviética) se gestiona antes de los combates, dentro de movimiento. Aquí combates:
  if(side===I)await this.ebpReaction();
  await this.resolveAllCombats(side);
  this.checkInstant();
};
// ---------- Reabastecimiento (6.1.1) ----------
Game.prototype.resupplyTurn=async function(side,opts={}){
  const h=this.hand[side];
  const n=Math.ceil(h.length/2);
  if(n>0){
    const ch=await this.askMulti(side,'rs_discard',h.slice(),{min:n,max:n,label:c=>this.cardName(c),ctx:{n,side}});
    for(const c of ch)this.discardCard(side,c,false);
    this.say(`${side==='S'?'Soviéticos':'Insurgentes'} descartan ${n} cartas`);
  }
  for(const b of this.onMap(side))if(b.orient==='dis')b.orient='mob';
  this.say('Los bloques desordenados pasan a movilizados');
  let k=await this.ask(side,'rs_draw',Array.from({length:6},(_,j)=>({k:'n',n:5-j,label:`Robar ${5-j}`})),{max:5,force:1});
  await this.draw(side,5-k);
  if(side===S){
    const hh=this.hand.S;const m=Math.ceil(hh.length/2);
    const ch=await this.askMulti(S,'rs_discard2',hh.slice(),{min:0,max:m,label:c=>this.cardName(c),ctx:{m}});
    for(const c of ch)this.discardCard(S,c,false);
    if(ch.length)await this.draw(S,ch.length);
    // colocar DRAF
    for(const c of CITIES){
      if(this.controlOf(c)!==S||!this.hand.S.length)continue;
      const pool=this.pool(S,['draf']);if(!pool.length)break;
      const o=[{k:'place',label:`Colocar DRAF en ${AREA[c].name} (descartando una carta)`},{k:'no',label:'No colocar'}];
      const j=await this.ask(S,'rs_draf',o,{area:c,force:1});
      if(o[j].k==='place'){
        const cc=await this.askMulti(S,'rs_draf_disc',this.hand.S.slice(),{min:1,max:1,label:x=>this.cardName(x),ctx:{}});
        this.discardCard(S,cc[0],false);
        const b=pool[0];this.moveBlock(b.id,c);b.orient='mob';this.say(`DRAF colocado en ${AREA[c].name}`,{pub:`Bloque soviético colocado en ${AREA[c].name}`,own:'S'});
      }
    }
  }else{
    const o=[{k:'muj',label:'Descartar 3 cartas: colocar 1 muyahidín aleatorio (desordenado)'},{k:'lash',label:'Descartar 1 carta: colocar rumores y Lashkar'},{k:'none',label:'No colocar bloques'}];
    const ok=[];
    if(this.hand.I.length>=3&&this.pool(I,['sun','shi']).length&&AREAS.some(a=>isAfg(a)&&this.at[a].some(i=>this.blocks[i].side===I)&&!(this.noEnterSov&&this.controlOf(a)===S)))ok.push(0);
    if(this.hand.I.length>=1&&(this.pool(I,['lash','irum']).length)&&TOWNS.some(t=>this.isTown(t)))ok.push(1);
    ok.push(2);
    const j=await this.ask(I,'rs_place',ok.map(x=>o[x]),{force:1});
    const pick=o[ok[j]].k;
    if(pick==='muj'){
      const cc=await this.askMulti(I,'rs_muj_disc',this.hand.I.slice(),{min:3,max:3,label:x=>this.cardName(x),ctx:{}});
      for(const c of cc)this.discardCard(I,c,false);
      const b=this.randomFrom(this.pool(I,['sun','shi']));
      const areas=AREAS.filter(a=>isAfg(a)&&this.at[a].some(i=>this.blocks[i].side===I)&&!(this.noEnterSov&&this.controlOf(a)===S));
      const ao=areas.map(a=>({k:a,area:a,label:AREA[a].name}));
      const q=await this.ask(I,'rs_muj_area',ao,{block:b.id,force:1});
      this.moveBlock(b.id,ao[q].area);b.orient='dis';this.markContact(ao[q].area,I);this.say(`Muyahidín colocado (desordenado) en ${AREA[ao[q].area].name}`,{pub:`Bloque insurgente colocado en ${AREA[ao[q].area].name}`,own:'I'});
    }else if(pick==='lash'){
      const cc=await this.askMulti(I,'rs_lash_disc',this.hand.I.slice(),{min:1,max:1,label:x=>this.cardName(x),ctx:{}});
      this.discardCard(I,cc[0],false);
      const rum=this.pool(I,['irum']);const las=this.pool(I,['lash']);
      const maxL=Math.ceil(las.length/2);
      const towns=TOWNS.filter(t=>this.isTown(t)&&!(this.noEnterSov&&this.controlOf(t)===S));
      let placedTowns=new Set();let nl=0;const todo=[...rum.map(b=>({b})),...las.slice(0,maxL).map(b=>({b}))];
      // el insurgente elige: para cada bloque disponible, un pueblo libre o no colocarlo
      for(const it of todo){
        const free=towns.filter(t=>!placedTowns.has(t));if(!free.length)break;
        const o2=free.map(t=>({k:t,area:t,label:AREA[t].name}));o2.push({k:'skip',label:'No colocar'});
        const q=await this.ask(I,'rs_town',o2,{block:it.b.id,type:it.b.type,force:1});
        if(o2[q].k==='skip')continue;
        this.moveBlock(it.b.id,o2[q].area);it.b.orient='mob';this.markContact(o2[q].area,I);placedTowns.add(o2[q].area);
        this.say(`${BTYPE[it.b.type].name} colocado en ${AREA[o2[q].area].name}`,{pub:`Bloque insurgente colocado en ${AREA[o2[q].area].name}`,own:'I'});
      }
    }
  }
  this.rsUsed[side]=true;this.resDone=true;
};
// ---------- Turno de estrategia (6.1.2) ----------
Game.prototype.activeStrat=function(side){return side===S?['russian','ebp','spetsnaz','hearts','normative','airstrikes','pnr']:['warriors','warlords','lion','iran','pakistan']};
Game.prototype.strategyTurn=async function(side){
  const kinds=[...new Set(this.hand[side].filter(c=>isStrat(c.k)).map(c=>c.k))];
  const opts=[];
  for(const k of kinds){
    if(this.activeStrat(side).includes(k)&&this.stratPlayable(side,k))opts.push({k:'play',card:k,label:`Jugar ${STRAT_NAME[k]} (acción)`});
    opts.push({k:'swap',card:k,label:`Retirar ${STRAT_NAME[k]} del juego y elegir otra carta estratégica`});
  }
  const i=await this.ask(side,'strat',opts,{force:1});
  const o=opts[i];const card=this.hand[side].find(c=>c.k===o.card);
  if(o.k==='play'){
    this.say(`${side==='S'?'Soviéticos':'Insurgentes'} juegan ${STRAT_NAME[o.card]}`);
    await this.notify([S,I],{kind:'card',title:STRAT_NAME[o.card],text:`${side==='S'?'Los soviéticos':'Los insurgentes'} juegan «${STRAT_NAME[o.card]}» (acción).`,card:o.card});
    this.discardCard(side,card,false);
    await this.stratAction(side,o.card);
  }else{
    const h=this.hand[side];h.splice(h.indexOf(card),1);this.box[side].push(card.k);
    const ks=[...new Set(this.spool[side])];
    if(!ks.length){this.say('No quedan cartas estratégicas disponibles');return}
    const o2=ks.map(k=>({k,label:STRAT_NAME[k]}));
    const j=await this.ask(side,'strat_new',o2,{force:1});
    const nk=o2[j].k;this.spool[side].splice(this.spool[side].indexOf(nk),1);
    this.disc[side].push(this.mkCard(nk));
    await this.notify([S,I],{kind:'info',title:'Cambio de carta estratégica',text:`${side==='S'?'Los soviéticos':'Los insurgentes'} retiran una carta del juego y añaden «${STRAT_NAME[nk]}» a su mazo de descarte.`,card:nk});
  }
};
// ---------- Ginebra (10.0) ----------
Game.prototype.highwayConnected=function(){
  if(!CITIES.every(c=>this.controlOf(c)===S))return false;
  const seen=new Set(['ssr_west','ssr_uzbek']);const q=['ssr_west','ssr_uzbek'];
  while(q.length){const a=q.shift();
    for(const [b,t] of Object.entries(ADJ[a])){
      if(t!=='highway'||!HWAREAS.has(b)||seen.has(b)||isUSSR(b))continue;
      if(this.controlOf(b)===I)continue;
      seen.add(b);q.push(b);
    }
  }
  return CITIES.every(c=>seen.has(c));
};
Game.prototype.genevaTalks=async function(side){
  await this.notify([S,I],{kind:'geneva',title:'Conversaciones de Ginebra',text:`${side==='S'?'Los soviéticos agotan':'Los insurgentes agotan'} su mazo: se inician las Conversaciones de Ginebra (${this.geneva+1}ª).`});
  this.gcount[side]++;
  // Determinación rusa (carta en la mesa): «al inicio de las próximas Conversaciones de Ginebra, +1 Control (una sola vez, 10.0) si ninguna Ciudad ni SSR es insurgente; luego se descarta»
  if(this.russianCard){
    const nr=1; // 10.0: «+1 si la carta está en juego» (no se acumula por copias)
    if(CITIES.every(c=>this.controlOf(c)!==I)&&SSRS.every(a=>this.controlOf(a)!==I))for(let r=0;r<nr;r++)this.adjControl(1,'Determinación rusa');
    this.disc.S.push(this.russianCard,...this.russianExtra);this.russianCard=null;this.russianExtra=[];this.russianOnTable=false;
  }
  // 1
  for(const a of SSRS)for(const b of this.blocksIn(a,I)){if(b.type==='irum'){this.moveBlock(b.id,'pool');this.say('Rumores insurgentes eliminados de un área de la URSS')}}
  // 2
  if(this.highwayConnected()){this.adjControl(4,'Ginebra: ciudades conectadas por la autopista')}
  else this.adjControl(-1,'Ginebra: autopista/ciudades no controladas');
  // 3
  let f=0;for(const c of CITIES)if(this.controlOf(c)===I)f++;
  if(SSRS.some(a=>this.controlOf(a)===I))f++;
  if(f)this.adjFatigue(f,'Ginebra: ciudades/URSS controladas por insurgentes');
  // 4
  this.geneva++;this.say(`Contador de Ginebra: ${this.geneva}`);
  if(this.geneva>=(this.scenario==='intro'?99:7)){
    const w=this.control>this.fatigue?S:(this.fatigue>this.control?I:null);
    this.end(w,`Séptima Conversación de Ginebra (Control ${this.control} / Fatiga ${this.fatigue})`);
  }
  // 5
  if(side===S){
    for(const c of CITIES){
      if(this.controlOf(c)!==S)continue;
      const el=this.blocksIn(c,S).filter(b=>['inf','arm','spz','srum'].includes(b.type));
      if(el.length){
        const o=el.map(b=>({k:b.id,block:b.id,label:BTYPE[b.type].name+' ('+ORI_NAME[b.orient]+')'}));
        const j=await this.ask(S,'gen_move_hq',o,{city:c,force:1});
        const b=this.blocks[o[j].block];this.moveBlock(b.id,'hq');b.orient='mob';
        await this.notify([S,I],{kind:'info',title:'Ginebra: retirada a la sede',text:`Se revela y traslada ${BTYPE[b.type].name} de ${AREA[c].name} al Cuartel Militar de Turkestán.`});
      }else{
        const dr=this.blocksIn(c,S).filter(b=>b.type==='draf');const n=Math.floor(dr.length/2);
        if(n){
          const ch=await this.askMulti(S,'gen_disorder',dr,{min:n,max:n,label:b=>'DRAF '+ORI_NAME[b.orient],ctx:{city:c}});
          for(const b of ch)b.orient='dis';
          this.say(`${n} DRAF de ${AREA[c].name} pasan a desordenados`);
        }
      }
    }
  }
  // 6
  if(side===I){
    const war=this.find('war','pool')[0];
    if(war){
      const areas=AREAS.filter(a=>isAfg(a)&&!isCity(a)&&!this.isTown(a)&&this.controlOf(a)!==S);
      const o=areas.map(a=>({k:a,area:a,label:AREA[a].name}));
      if(o.length){const j=await this.ask(I,'gen_warlord',o,{force:1});this.moveBlock(war.id,o[j].area);war.orient='mob';this.say(`Fortaleza del señor de la guerra colocada en ${AREA[o[j].area].name}`,{pub:`Bloque insurgente colocado en ${AREA[o[j].area].name}`,own:'I'})}
    }
    for(const r of this.pool(I,['irum'])){
      const areas=AREAS.filter(a=>isAfg(a)&&this.controlOf(a)===I);
      const o=areas.map(a=>({k:a,area:a,label:AREA[a].name}));o.push({k:'skip',label:'No colocar'});
      const j=await this.ask(I,'gen_rumor',o,{force:1});
      if(o[j].k==='skip')break;
      this.moveBlock(r.id,o[j].area);r.orient='mob';
    }
  }
  // 7
  const add=[];
  const introForced=this.scenario==='intro'&&this.gcount[side]===1;
  if(introForced){
    const ks=side===S?['spetsnaz','spetsnaz']:['cia','pakistan'];
    for(const k of ks){const ix=this.spool[side].indexOf(k);if(ix<0)continue; /* sólo existen las copias físicas que quedan disponibles */ this.spool[side].splice(ix,1);add.push(this.mkCard(k))}
    await this.notify([S,I],{kind:'info',title:'Escenario introductorio',text:side==='S'?'Los soviéticos añaden Spetsnaz como su par de cartas estratégicas.':'Los insurgentes añaden Intervención de la CIA y Campos de entrenamiento paquistaníes.'});
  }else if(side===S){
    const ks=[...new Set(this.spool.S)].filter(k=>this.spool.S.filter(x=>x===k).length>=2);
    const o=[{k:'none',label:'No añadir cartas'},...ks.map(k=>({k,label:'Añadir 2× '+STRAT_NAME[k]}))];
    const j=await this.ask(S,'gen_cards',o,{force:1});
    if(o[j].k!=='none'){const k=o[j].k;for(let n=0;n<2;n++){this.spool.S.splice(this.spool.S.indexOf(k),1);add.push(this.mkCard(k))}}
  }else{
    let avail=[...this.spool.I];
    for(let n=0;n<2;n++){
      const ks=[...new Set(avail)].filter(k=>!add.some(c=>c.k===k));
      if(!ks.length)break;
      const o=[{k:'none',label:'No añadir más'},...ks.map(k=>({k,label:'Añadir '+STRAT_NAME[k]}))];
      const j=await this.ask(I,'gen_cards',o,{force:1,n});
      if(o[j].k==='none')break;
      const k=o[j].k;avail.splice(avail.indexOf(k),1);this.spool.I.splice(this.spool.I.indexOf(k),1);add.push(this.mkCard(k));
    }
  }
  this.say(`${side==='S'?'Soviéticos':'Insurgentes'} añaden ${add.length} cartas estratégicas (en secreto)`);
  const dk=[...this.deck[side],...this.disc[side],...this.cdisc[side],...add];
  this.disc[side]=[];this.cdisc[side]=[];this.deck[side]=shuffle(dk,this.rng);
  this.say('Mazo barajado');
  if(this.scenario==='intro'&&this.geneva>=2){
    const w=this.control>this.fatigue?S:I;
    this.end(w,`Escenario introductorio: segunda Conversación de Ginebra (Control ${this.control} / Fatiga ${this.fatigue})`);
  }
};
Game.prototype.isTownOrDevTown=function(a){return AREA[a].kind==='town'};

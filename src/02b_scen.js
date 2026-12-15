// ===== Escenarios y handicap del Playbook (Reglas opcionales y escenarios) =====
// 'standard' | 'intro' (Escenario introductorio) | 'medias' (In Medias Res, corto)
Game.prototype.initScenario=function(opts){
  this.scenario=opts.scenario||'standard';this.handicap=opts.handicap||{};this.gcount={S:0,I:0};
};
Game.prototype.applyHandicap=function(){
  // Handicap: se empieza con Fatiga soviética / Control soviético iniciales (sin disparar victorias)
  const h=this.handicap||{};
  if(h.fatigue)this.fatigue=Math.max(0,Math.min(8,h.fatigue|0));
  if(h.control)this.control=Math.max(0,Math.min(8,h.control|0));
  if(this.fatigue||this.control)this.say(`Handicap: Fatiga soviética ${this.fatigue}, Control soviético ${this.control}`);
};
Game.prototype.oriOptions=function(type){return Object.keys(BTYPE[type].or).map(k=>({k,label:ORI_NAME[k]||k}))};
Game.prototype.placeOrient=async function(side,b,force){
  const o=this.oriOptions(b.type);
  if(o.length===1){b.orient=o[0].k;return}
  const j=await this.ask(side,'sc_orient',o,{block:b.id,force:1});b.orient=o[j].k;
};
// Reparto de cartas estratégicas de In Medias Res
Game.prototype.medCards=async function(){
  const mk=(k,n)=>Array.from({length:n},()=>this.mkCard(k));
  const sstd=[...mk('DRAF',15),...mk('ARM',7),...mk('INF',10),...mk('KHAD',1)];
  const istd=[...mk('LASH',12),...mk('SUN',8),...mk('SHI',8),...mk('DEFECT',3)];
  // Soviéticos: par inicial normal (salvo Spetsnaz, que ya se añade) + Spetsnaz×2 + PNR×2 + otro par a elegir
  const so=SOV_START.filter(k=>k!=='spetsnaz');
  let i=await this.ask(S,'startpair',so.map(k=>({k,label:STRAT_NAME[k]})),{force:1});const sp=so[i];
  let others=SOV_STRAT.filter(k=>!['spetsnaz','pnr',sp].includes(k));
  const o2=others.map(k=>({k,label:STRAT_NAME[k]}));
  i=await this.ask(S,'sc_pair',o2,{force:1});const ex=o2[i].k;
  const sdeck=[...sstd,...mk(sp,2),...mk('spetsnaz',2),...mk('pnr',2),...mk(ex,2)];
  const rem=SOV_STRAT.filter(k=>![sp,'spetsnaz','pnr',ex].includes(k));
  const keep=shuffle(rem.slice(),this.rng).slice(0,2);
  this.spool.S=[];keep.forEach(k=>this.spool.S.push(k,k));this.box.S=rem.filter(k=>!keep.includes(k)).flatMap(k=>[k,k]);
  this.deck.S=shuffle(sdeck,this.rng);
  // Insurgentes: inicial normal (1 copia) + Identidad, Irán, Pakistán + 2 distintas a elegir
  const ic0=INS_START;
  i=await this.ask(I,'startcard',ic0.map(k=>({k,label:STRAT_NAME[k]})),{force:1});const ic=ic0[i];
  const copies={};INS_STRAT.forEach(k=>copies[k]=2);
  const addI=[ic,'identity','iran','pakistan'];
  const chosen=[];
  const pickable=INS_STRAT.filter(k=>!['identity','iran','pakistan'].includes(k));
  for(let n=0;n<2;n++){
    const ks=pickable.filter(k=>!chosen.includes(k)&&(copies[k]-addI.filter(x=>x===k).length-chosen.filter(x=>x===k).length)>0);
    const oo=ks.map(k=>({k,label:STRAT_NAME[k]}));
    const j=await this.ask(I,'sc_card',oo,{force:1,n});chosen.push(oo[j].k);
  }
  const all=[...addI,...chosen];
  const left=[];INS_STRAT.forEach(k=>{const r=copies[k]-all.filter(x=>x===k).length;for(let n=0;n<r;n++)left.push(k)});
  shuffle(left,this.rng);this.spool.I=left.slice(0,4);this.box.I=left.slice(4);
  this.deck.I=shuffle([...istd,...all.map(k=>this.mkCard(k))],this.rng);
};
Game.prototype.medHands=async function(){
  // Soviéticos: roban 12, descartan de 6 a 12; si quedan menos de 6, roban hasta 6
  const cfg={S:{draw:12,min:6,max:12,keep:6},I:{draw:14,min:7,max:12,keep:7}};
  for(const side of [S,I]){
    const c=cfg[side];this.hand[side]=this.deck[side].splice(0,c.draw);
    const ch=await this.askMulti(side,'sc_discard',this.hand[side].slice(),{min:c.min,max:c.max,label:x=>this.cardName(x),ctx:{side}});
    for(const x of ch)this.discardCard(side,x,false);
    // «if they then have less than 6 cards, they MAY redraw until they have 6»: la libertad es del jugador (0 hasta lo que falta)
    const need=Math.min(c.keep-this.hand[side].length,this.deck[side].length);
    if(need>0){
      const oo=[];for(let n=need;n>=0;n--)oo.push({k:'r'+n,n,label:n?`Robar ${n} carta${n>1?'s':''}`+(n===need?` (hasta ${c.keep})`:''):'No robar'});
      const j=await this.ask(side,'sc_redraw',oo,{force:1,keep:c.keep});
      for(let n=0;n<oo[j].n;n++)this.hand[side].push(this.deck[side].shift());
    }
    // 5 cartas de la parte superior del mazo al descarte
    this.disc[side].push(...this.deck[side].splice(0,5));
  }
};
Game.prototype.setupMedias=async function(){
  this.say('Preparación: escenario In Medias Res');
  for(const [t,def] of Object.entries(BTYPE))for(let i=0;i<def.n;i++)this.newBlock(t,t==='spz'?'aside':'pool');
  this.fatigue=5;this.control=5;this.geneva=4;
  await this.medCards();await this.medHands();
  // --- bloques soviéticos en juego ---
  const bag=shuffle([...this.pool(S,['inf']),...this.pool(S,['arm'])],this.rng);
  const gone=bag.splice(0,4);
  gone.forEach(b=>{b.loc='aside'});
  await this.notify([S,I],{kind:'info',title:'In Medias Res',text:`Se retiran del juego 4 bloques soviéticos al azar: ${gone.map(b=>BTYPE[b.type].name).join(', ')}.`});
  const spz=this.find('spz')[0];
  const draf=shuffle(this.pool(S,['draf']),this.rng).slice(0,11);
  const sov=[...bag,...this.pool(S,['srum']),spz,...draf];
  // --- bloques insurgentes en juego ---
  const sh=shuffle(this.pool(I,['shi']),this.rng),su=shuffle(this.pool(I,['sun']),this.rng);
  const iranB=sh.shift(),balB=su.splice(0,2);
  const restMuj=shuffle([...sh,...su],this.rng).slice(0,4);
  const insPlay=[...shuffle(this.pool(I,['lash']),this.rng).slice(0,5),...this.pool(I,['irum']).slice(0,2),...this.pool(I,['war']),...restMuj];
  const placeIn=(b,a,o)=>{this.moveBlock(b.id,a);b.orient=o;this.markContact(a,b.side)};
  // i. Insurgentes: chií en Irán y 2 suníes en Baluchistán, desordenados
  placeIn(iranB,'iran','dis');balB.forEach(b=>placeIn(b,'balochistan','dis'));
  // ii. Soviéticos: 3 bloques en cada Ciudad (a lo sumo 1 no DRAF)
  for(const c of CITIES){
    let nonD=0;
    for(let n=0;n<3;n++){
      const ts=[...new Set(sov.filter(b=>b.loc==='pool'||b.loc==='aside'&&b===spz).filter(b=>b.type==='draf'||nonD<1).map(b=>b.type))];
      const oo=ts.map(t=>({k:t,label:BTYPE[t].name}));
      const j=await this.ask(S,'sc_block',oo,{area:c,force:1});
      const b=sov.find(x=>x.type===oo[j].k&&(x.loc==='pool'||x===spz&&x.loc==='aside'));
      if(b.type!=='draf')nonD++;
      this.moveBlock(b.id,c);await this.placeOrient(S,b);
    }
  }
  const inPlay=b=>b.loc==='pool'||(b===spz&&b.loc==='aside');
  // iii. Insurgentes: 9 bloques al azar, 3 en cada uno de 3 Pueblos (uno desordenado en cada Pueblo)
  const nine=shuffle(insPlay.filter(b=>b.loc==='pool'),this.rng).slice(0,9);
  const towns=[];
  for(let n=0;n<3;n++){
    const oo=TOWNS.filter(t=>!towns.includes(t)&&this.isTown(t)).map(t=>({k:t,area:t,label:AREA[t].name}));
    const j=await this.ask(I,'sc_town',oo,{force:1,n});towns.push(oo[j].area);
  }
  const bytown={};towns.forEach(t=>bytown[t]=[]);
  for(const b of nine){
    const oo=towns.filter(t=>bytown[t].length<3).map(t=>({k:t,area:t,label:AREA[t].name}));
    const j=await this.ask(I,'sc_block_town',oo,{block:b.id,force:1});bytown[oo[j].area].push(b);
  }
  for(const t of towns){
    const bs=bytown[t];bs.forEach(b=>this.moveBlock(b.id,t));
    const dis=bs.filter(b=>BTYPE[b.type].or.dis!==undefined);
    let d=null;
    if(dis.length){const oo=dis.map(b=>({k:b.id,block:b.id,label:BTYPE[b.type].name}));const j=await this.ask(I,'sc_dis',oo,{area:t,force:1});d=dis[j]}
    for(const b of bs){if(b===d)b.orient='dis';else await this.placeOrient(I,b)}
  }
  // iv. Soviéticos: 2 bloques no DRAF en cada área de la URSS
  for(const a of SSRS)for(let n=0;n<2;n++){
    const ts=[...new Set(sov.filter(inPlay).filter(b=>b.type!=='draf').map(b=>b.type))];
    const oo=ts.map(t=>({k:t,label:BTYPE[t].name}));
    const j=await this.ask(S,'sc_block',oo,{area:a,force:1});
    const b=sov.find(x=>x.type===oo[j].k&&inPlay(x));this.moveBlock(b.id,a);await this.placeOrient(S,b);
  }
  // v-vii. Alternar un bloque soviético al azar y uno insurgente al azar; devastación tras cada par
  const randPick=arr=>arr.splice(Math.floor(this.rng()*arr.length),1)[0];
  let sRest=sov.filter(inPlay),iRest=insPlay.filter(b=>b.loc==='pool');
  let devDone=false;
  while(sRest.length||iRest.length){
    if(sRest.length){
      const b=randPick(sRest);
      const as=AREAS.filter(a=>isAfg(a)&&canHold(S,a)&&!this.blocksIn(a,I).length);
      const oo=as.map(a=>({k:a,area:a,label:AREA[a].name}));
      const j=await this.ask(S,'sc_area',oo,{block:b.id,force:1});this.moveBlock(b.id,oo[j].area);await this.placeOrient(S,b);
    }
    if(iRest.length){
      const b=randPick(iRest);
      const as=AREAS.filter(a=>isAfg(a)&&!isCity(a)&&canHold(I,a)&&!this.blocksIn(a,S).length);
      const oo=as.map(a=>({k:a,area:a,label:AREA[a].name}));
      const j=await this.ask(I,'sc_area',oo,{block:b.id,force:1});this.moveBlock(b.id,oo[j].area);await this.placeOrient(I,b);this.markContact(oo[j].area,I);
    }
    if(!devDone){devDone=true;for(let n=0;n<2;n++){ // vii (Playbook): UNA sola vez, «then repeat steps v-vi»; no se repite
      const ts=TOWNS.filter(t=>this.isTown(t)&&!this.blocksIn(t,I).length);
      if(!ts.length||Object.values(this.dev).filter(Boolean).length>=10)break;
      const oo=ts.map(t=>({k:t,area:t,label:AREA[t].name}));
      const j=await this.ask(S,'sc_dev',oo,{force:1});this.dev[oo[j].area]=true;this.say(`Devastación colocada en ${AREA[oo[j].area].name}`);
    }}
  }
  this.say('Preparación completa. Empiezan los soviéticos.');
};

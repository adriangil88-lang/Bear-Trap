// ===== Bear Trap — clase Game: estado, utilidades, preparación =====
class GameEnd extends Error{constructor(w,r){super('fin');this.winner=w;this.reason=r}}
class Game{
  constructor(opts={}){
    this.seed=opts.seed??((Math.random()*2**31)|0);
    this.rng=makeRng(this.seed);
    this.agents=opts.agents||{};
    this.logs=[];this.onLog=opts.onLog||null;
    this.blocks={};this.at={};AREAS.forEach(a=>this.at[a]=[]);
    this.nextId=1;this.nextCard=1;
    this.hold={};                     // cajas de reserva (2.3.5): área -> caja (solo ayuda visual)
    this.dev={};                      // fichas de devastación por área
    this.hand={S:[],I:[]};this.deck={S:[],I:[]};this.disc={S:[],I:[]};this.cdisc={S:[],I:[]};
    this.box={S:[],I:[]};             // cartas fuera del juego
    this.spool={S:[],I:[]};           // reserva de cartas estratégicas disponibles
    this.fatigue=0;this.control=0;this.geneva=0;
    this.rsUsed={S:false,I:false};    // ficha de Reabastecimiento "usada"
    this.noResupply={S:false,I:false};// no puede reabastecer en su próximo turno
    this.noEnterSov=false;            // PNR (2.2.2): insurgentes no pueden mover ni colocar en áreas controladas por soviéticos
    this.russianOnTable=false;this.russianExtra=[];
    this.turnNo=0;this.active=S;this.over=null;
    this.pending=new Map();           // áreas con combate sin resolver -> defensor
    this.crossed=new Set();           // fronteras cruzadas en este turno
    this.intlGroups=[];               // grupos insurgentes que cruzaron frontera internacional este turno
    this.attackFrom={};               // áreas de origen de los grupos que entraron a cada área
    this.stats={ovr:0,combats:0};
    this.params=opts.params||{};
    if(this.initScenario)this.initScenario(opts);
  }
  // ---------- utilidades de registro / comunicación ----------
  say(text,extra){const e={text,turn:this.turnNo,side:this.active,...extra};this.logs.push(e);if(this.onLog)this.onLog(e)}
  async notify(sides,info){ // información automática: ventana + OK (sólo humanos la ven)
    this.say(info.text||info.title||'',{info:1});
    if(this.tape&&this.tape.replaying)return;   // al rehacer un tramo deshecho no se repiten las ventanas ya vistas
    for(const s of (Array.isArray(sides)?sides:[sides])){const ag=this.agents[s];if(ag&&ag.notify)await ag.notify(this,s,info)}
  }
  async ask(side,kind,options,ctx={}){
    if(options.length===0)throw new Error('ask sin opciones '+kind);
    if(options.length===1&&!ctx.force)return 0;
    const ag=this.agents[side];if(!ag)return 0;
    const T=this.tape;
    if(T){const r=T.replay(side,kind,options.length,'i');if(r!==undefined)return r;T.before(side)}
    const i=await ag.ask(this,{side,kind,options,ctx});
    if(!(i>=0&&i<options.length))throw new Error('respuesta inválida '+kind+':'+i);
    if(T)T.record(side,kind,i,'i');
    return i;
  }
  // selección múltiple por pasos: devuelve subconjunto de items
  async askMulti(side,kind,items,{min=0,max=items.length,label=x=>String(x),ctx={}}={}){
    const ag=this.agents[side];
    if(ag&&ag.multi){
      const T=this.tape;
      if(T){const r=T.replay(side,kind,items.length,'m');if(r!==undefined)return r.map(j=>items[j]);T.before(side)}
      const r=await ag.multi(this,{side,kind,items,min,max,ctx,label});
      if(T)T.record(side,kind,r.map(x=>items.indexOf(x)),'m');
      return r}
    const chosen=[];let rest=items.slice();
    while(rest.length&&chosen.length<max){
      const opts=rest.map(x=>({k:'pick',item:x,label:label(x)}));
      if(chosen.length>=min)opts.push({k:'done',label:'Hecho'});
      const i=await this.ask(side,kind,opts,{...ctx,chosen:chosen.slice(),multi:1,force:1});
      if(opts[i].k==='done')break;
      chosen.push(opts[i].item);rest=rest.filter(x=>x!==opts[i].item);
    }
    return chosen;
  }
  // ---------- bloques ----------
  newBlock(type,loc='pool',orient='mob'){
    const id='b'+(this.nextId++);const t=BTYPE[type];
    const b={id,type,side:t.side,orient:t.rumor?'mob':orient,loc};this.blocks[id]=b;if(AREA[loc])this.at[loc].push(id);return b;
  }
  B(id){return this.blocks[id]}
  blocksIn(area,side){return this.at[area].map(i=>this.blocks[i]).filter(b=>!side||b.side===side)}
  // 2.3.5 Cajas de reserva: los bloques de un área abarrotada se colocan en una caja libre con su marcador de desbordamiento.
  // Las tres cajas de ciudad solo valen para su ciudad; las tres de Ejército sirven para cualquier área.
  holdOptions(area){
    if(!AREA[area]||this.blocksIn(area).length===0)return [];
    const used=new Set(Object.values(this.hold));
    return BOXIDS.filter(b=>!used.has(b)&&(!BOXES[b].city||BOXES[b].city===area));
  }
  holdSet(area,box){
    if(box===null||box===undefined){delete this.hold[area];return true}
    if(this.hold[area]===box)return true;
    if(!this.holdOptions(area).includes(box))return false;
    delete this.hold[area];this.hold[area]=box;return true;
  }
  holdClean(){for(const a of Object.keys(this.hold))if(this.blocksIn(a).length===0)delete this.hold[a]}
  moveBlock(id,to){
    const b=this.blocks[id];if(AREA[b.loc]){const a=this.at[b.loc];a.splice(a.indexOf(id),1)}
    b.loc=to;if(AREA[to])this.at[to].push(id);
  }
  pool(side,types){return Object.values(this.blocks).filter(b=>b.side===side&&b.loc==='pool'&&(!types||types.includes(b.type)))}
  onMap(side){return Object.values(this.blocks).filter(b=>b.side===side&&AREA[b.loc])}
  find(type,loc){return Object.values(this.blocks).filter(b=>b.type===type&&(!loc||b.loc===loc))}
  // control de áreas (3.2)
  controlOf(area){
    if(this.pending.has(area))return this.pending.get(area);
    const bs=this.at[area];let sov=false,ins=false;
    for(const i of bs){if(this.blocks[i].side===S)sov=true;else ins=true}
    const k=AREA[area].kind;
    if(k==='city'||k==='ssr')return ins?I:S;
    if(k==='hq')return S;
    if(k==='town'&&!this.dev[area])return sov?S:I;
    return sov?S:(ins?I:null);
  }
  isTown(area){return AREA[area].kind==='town'&&!this.dev[area]}
  // impacto de un bloque según orientación; fromAdjDiff: emboscada desde zona adyacente cruzando frontera difícil
  impactOf(b,{adjDiff=false}={}){
    const t=BTYPE[b.type];if(b.type==='war')return 1;
    if(b.orient==='amb'){if(b.type==='lash')return 1;if(t.muj)return adjDiff?3:2;return t.or.amb}
    return t.or[b.orient]||0;
  }
  orientsOf(b){return Object.keys(BTYPE[b.type].or)}
  // ---------- marcadores ----------
  adjFatigue(d,why){
    const old=this.fatigue;this.fatigue=Math.min(9,Math.max(0,this.fatigue+d));
    if(this.fatigue!==old)this.say(`Fatiga soviética ${old}→${this.fatigue}${why?' ('+why+')':''}`);
    if(this.fatigue>=9)this.end(I,'Fatiga soviética 9');
  }
  adjControl(d,why){
    const old=this.control;this.control=Math.min(9,Math.max(0,this.control+d));
    if(this.control!==old)this.say(`Control soviético ${old}→${this.control}${why?' ('+why+')':''}`);
    if(this.control>=9)this.end(S,'Control soviético 9');
  }
  end(w,r){if(this.over)return;this.over={winner:w,reason:r};this.say('FIN DE LA PARTIDA: '+r+(w?' — victoria '+(w==='S'?'soviética':'insurgente'):' — ambos pierden'));throw new GameEnd(w,r)}
  checkInstant(){
    const kabul=this.blocksIn('kabul');
    if(kabul.some(b=>b.side===I)&&this.controlOf('kabul')===I)this.end(I,'Los insurgentes controlan Kabul');
    if(!this.pending.size||true){
      let any=false;for(const a of AREAS){if(isAfg(a)&&this.at[a].some(i=>this.blocks[i].side===I)){any=true;break}}
      if(!any)this.end(S,'No quedan bloques insurgentes en Afganistán');
    }
  }
  // eliminar un bloque del mapa. why: 'combat'|'overrun'|'card'|'other'. Devuelve true si cuenta fatiga
  eliminate(id,why,opts={}){
    const b=this.blocks[id];if(!b)return;const from=b.loc;
    if(b.side===S){
      if(b.type==='srum'){this.moveBlock(id,'hq');b.orient='mob';return}
      if(b.type==='draf'){this.moveBlock(id,'pool')}
      else if(b.type==='spz'){this.moveBlock(id,'elim');this.adjFatigue(1,'Spetsnaz eliminado')}
      else{this.moveBlock(id,'elim');this.adjFatigue(1,BTYPE[b.type].name+' eliminado')}
      if(!BTYPE[b.type].rumor&&opts.cnt!==false)this.elimThisCombat&&(this.elimThisCombat.S++);
      if(b.type==='inf')this.infElimThisCombat=(this.infElimThisCombat||0)+1;
    }else{
      this.moveBlock(id,'pool');b.orient='mob';
      if(!BTYPE[b.type].rumor&&opts.cnt!==false)this.elimThisCombat&&(this.elimThisCombat.I++);
    }
  }
  // quitar del juego (no eliminación): vuelve a la reserva
  removeBlock(id){const b=this.blocks[id];if(b.side===S&&b.type==='srum'){this.moveBlock(id,'hq');b.orient='mob'}else if(b.type==='spz')this.moveBlock(id,'aside');else if(b.side===S&&b.type!=='draf')this.moveBlock(id,'elim');else this.moveBlock(id,'pool');b.orient='mob'}
  randomFrom(arr){return arr[Math.floor(this.rng()*arr.length)]}
  // ---------- cartas ----------
  mkCard(k){return {id:'c'+(this.nextCard++),k}}
  cardName(c){return STRAT_NAME[c.k]||c.k}
  async draw(side,n){ // roba hasta n cartas; si el mazo está vacío -> Ginebra
    let got=0;
    for(let i=0;i<n;i++){
      if(!this.deck[side].length){await this.genevaTalks(side);if(!this.deck[side].length)break}
      this.hand[side].push(this.deck[side].shift());got++;
    }
    return got;
  }
  discardCard(side,card,temp){const h=this.hand[side];const i=h.indexOf(card);if(i>=0)h.splice(i,1);(temp?this.cdisc[side]:this.disc[side]).push(card)}
  handHas(side,k){return this.hand[side].find(c=>c.k===k)}
  // ---------- preparación (5.0) ----------
  async setup(){
    this.say('Preparación de la partida');
    this.applyHandicap&&this.applyHandicap();
    if(this.scenario==='medias')return await this.setupMedias();
    const intro=this.scenario==='intro';
    // bloques
    for(const [t,def] of Object.entries(BTYPE))for(let i=0;i<def.n;i++)this.newBlock(t,t==='spz'?'aside':'pool');
    // mazos estándar
    const mk=(k,n)=>Array.from({length:n},()=>this.mkCard(k));
    const sstd=[...mk('DRAF',15),...mk('ARM',7),...mk('INF',10),...mk('KHAD',1)];
    const istd=[...mk('LASH',12),...mk('SUN',8),...mk('SHI',8),...mk('DEFECT',3)];
    // --- Soviéticos ---
    let i=intro?SOV_START.indexOf('airstrikes'):await this.ask(S,'startpair',SOV_START.map(k=>({k,label:STRAT_NAME[k]})),{force:1});
    const sp=SOV_START[i];
    this.deck.S=shuffle([...sstd,this.mkCard(sp),this.mkCard(sp)],this.rng);
    this.hand.S=this.deck.S.splice(0,8);
    await this.setupDiscard(S);
    const rest=[];SOV_STRAT.forEach(k=>{const n=k===sp?0:2;for(let j=0;j<n;j++)rest.push(k)});
    const rem=this.randomFrom(intro?rest.filter(k=>k!=='spetsnaz'):rest);let removed=0;this.spool.S=rest.filter(k=>{if(k===rem&&removed<2){removed++;return false}return true});
    this.box.S=[rem,rem];
    // bloques soviéticos
    const bag=shuffle([...Array(9).fill('inf'),...Array(5).fill('arm'),'srum'],this.rng);
    // asignar bloques concretos sin repetir
    const used=new Set();const take=t=>{const b=this.pool(S,[t]).find(x=>!used.has(x.id));used.add(b.id);return b};
    for(const a of SSRS){for(let j=0;j<2;j++){const b=take(bag.pop());this.moveBlock(b.id,a);b.orient='mob'}}
    while(bag.length){const b=take(bag.pop());this.moveBlock(b.id,'hq');b.orient='mob'}
    for(const c of CITIES){const b=this.pool(S,['draf'])[0];this.moveBlock(b.id,c);b.orient='dis'}
    // --- Insurgentes ---
    i=intro?INS_START.indexOf('lion'):await this.ask(I,'startcard',INS_START.map(k=>({k,label:STRAT_NAME[k]})),{force:1});
    const ic=INS_START[i];
    this.deck.I=shuffle([...istd,this.mkCard(ic)],this.rng);
    this.hand.I=this.deck.I.splice(0,6);
    await this.setupDiscard(I);
    const irest=[];INS_STRAT.forEach(k=>{irest.push(k);if(k!==ic)irest.push(k)});
    shuffle(irest,this.rng);if(intro){const cand=irest.filter(k=>k!=='cia'&&k!=='pakistan');this.box.I=[];for(let n=0;n<3;n++){const k=cand.splice(Math.floor(this.rng()*cand.length),1)[0];irest.splice(irest.indexOf(k),1);this.box.I.push(k)}this.spool.I=irest}else{this.box.I=irest.splice(0,3);this.spool.I=irest}
    // 3 bloques: muyahidín aleatorio (desordenado), rumores y fortaleza en 3 áreas afganas distintas no-autopista
    const free=AREAS.filter(a=>isAfg(a)&&!HWAREAS.has(a));
    const mj=this.randomFrom(this.pool(I,['sun','shi']));
    const things=[{b:mj,n:'muyahidín (desordenado)'},{b:this.pool(I,['irum'])[0],n:'bloque de rumores'},{b:this.pool(I,['war'])[0],n:'Fortaleza del señor de la guerra'}];
    const usedA=[];
    if(intro){
      const dest=shuffle(['tarinkot','panjshir','farah'],this.rng);
      shuffle(things,this.rng).forEach((t,k)=>{this.moveBlock(t.b.id,dest[k]);t.b.orient=t.b.type==='war'||t.b.type==='irum'?'mob':'dis'});
      await this.notify([S,I],{kind:'info',title:'Escenario introductorio',text:'Los tres bloques iniciales insurgentes se colocan al azar en Tārin Kot, el Valle del Panjshir y Farāh.'});
    }else for(const t of things){
      const opts=free.filter(a=>!usedA.includes(a)).map(a=>({k:a,label:AREA[a].name,area:a}));
      const j=await this.ask(I,'setupplace',opts,{what:t.n,force:1});
      this.moveBlock(t.b.id,opts[j].area);usedA.push(opts[j].area);
      t.b.orient=t.b.type==='war'?'mob':(t.b.type==='irum'?'mob':'dis');
    }
    this.say('Preparación completa. Empiezan los soviéticos.');
  }
  async setupDiscard(side){
    const h=this.hand[side];
    const ch=await this.askMulti(side,'setupdiscard',h.slice(),{label:c=>this.cardName(c),ctx:{side}});
    for(const c of ch)this.discardCard(side,c,false);
    for(let k=0;k<ch.length;k++)this.hand[side].push(this.deck[side].shift());
  }
}

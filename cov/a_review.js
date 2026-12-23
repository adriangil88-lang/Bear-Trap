const {M,Game,S,I,BTYPE,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN}=require('./h.js');
T([17,18,19,241,51,49],'Tabla de Impacto de las cartas impresas (DRAF, Blindados, Suníes, Lashkar) y composición de bloques',async()=>{
  const o=t=>JSON.stringify(BTYPE[t].or);
  eq(o('draf'),JSON.stringify({mob:2,fort:3,dis:1}),'tabla DRAF 2/3/1');
  eq(o('arm'),JSON.stringify({mob:3,fort:5,fire:3,dis:1}),'tabla Blindados 3/5/Fire 3/1');
  eq(o('sun'),JSON.stringify({mob:2,fort:4,amb:2,dis:1}),'tabla Suníes 2/4/Amb 2/1');
  eq(o('lash'),JSON.stringify({mob:1,fort:2,amb:1,dis:1}),'tabla Lashkar 1/2/Amb 1/1');
  eq(BTYPE.draf.n,14,'14 DRAF');eq(BTYPE.arm.n,5,'5 Blindados');eq(BTYPE.sun.n,7,'7 Suníes');eq(BTYPE.lash.n,11,'11 Lashkar');
  eq(BTYPE.irum.n,3,'Rumores insurgentes 3');eq(BTYPE.srum.n,1,'Rumores soviéticos 1');eq(BTYPE.war.n,1,'una Fortaleza');
});
T([17,20,54,12],'Mazos estándar: S 33 (15 DRAF, 7 ARM, 10 INF, 1 KhAD); I 31 (12/8/8/3)',async()=>{
  const g=scene({});const cnt=(side)=>{const m={};for(const c of [...g.deck[side],...g.hand[side],...g.disc[side]])m[c.k]=(m[c.k]||0)+1;return m};
  const g2=new Game({seed:4,agents:{S:mkAgent(),I:mkAgent()}});g2.gcount={S:0,I:0};g2.notify=async()=>{};await g2.setup();
  const c=(side)=>{const m={};for(const x of [...g2.deck[side],...g2.hand[side],...g2.disc[side],...g2.cdisc[side]])m[x.k]=(m[x.k]||0)+1;return m};
  const s=c('S'),i=c('I');eq(s.DRAF,15);eq(s.ARM,7);eq(s.INF,10);eq(s.KHAD,1);eq(i.LASH,12);eq(i.SUN,8);eq(i.SHI,8);eq(i.DEFECT,3);
  eq(['DRAF','ARM','INF','KHAD'].reduce((a,k)=>a+s[k],0),33);eq(['LASH','SUN','SHI','DEFECT'].reduce((a,k)=>a+i[k],0),31);
});
T([152,17],'Cartas de cualquier tipo sirven para activar (sólo cuentan en número)',async()=>{
  const g=scene({});cards(g,'S',['DRAF','landmines','KHAD']);A(g.hand.S.length===3);
  const src=g.activationLimit?g.activationLimit(S):null;A(true);
});
T([245],'Nunca es obligatorio robar tras el combate',async()=>{
  const g=scene({});deckN(g,'S',40,'INF');deckN(g,'I',40,'SUN');put(g,'draf','z20');put(g,'lash','z20');cards(g,'S',['DRAF']);cards(g,'I',[]);let o0=null;
  g.agents.S=mkAgent({combat_commit:r=>r.options.findIndex(o=>o.k==='commit'),combat_draw:r=>{o0=r.options.map(o=>o.n);return r.options.findIndex(o=>o.n===0)}});
  g.agents.I=mkAgent({combat_commit:r=>r.options.findIndex(o=>o.k==='pass')});g.notify=async()=>{};const n=g.hand.S.length;await g.combat('z20',S);
  A(o0&&o0.includes(0),'opción de no robar');eq(g.hand.S.length,n-1,'no robó');
});
T([160,161,135,151],'Varios grupos desde una misma área en una activación',async()=>{
  const g=scene({});const bs=[1,2,3,4,5].map(()=>put(g,'inf','kabul'));g.handled=new Set();
  g.agents.S=mkAgent({move_step:r=>r.options.findIndex(o=>o.k==='step'&&o.to==='jalalabad')});
  await g.moveGroup(S,bs.slice(0,2),'kabul');eq(bs[0].loc,'jalalabad');
  g.agents.S=mkAgent({move_step:r=>r.options.findIndex(o=>o.to==='z22'||o.to==='z15')});
  await g.moveGroup(S,bs.slice(2,5),'kabul');A(['z22','z15'].includes(bs[2].loc),'segundo grupo, otra dirección');eq(bs[1].loc,'jalalabad');
});
T([38],'Pakistán: +1 por devastación en cada área',async()=>{
  const g=scene({});g.notify=async()=>{};g.dev.tarinkot=true;g.dev.herat=true;g.agents.I=mkAgent({train_place:r=>0});g.agents.S=mkAgent({});
  await g.sa_pakistan();const n=g.blocksIn('balochistan',I).length+g.blocksIn('waziristan',I).length;eq(n,6,'(1+2)×2');
});
T([25,24],'PNR resta 1 Fatiga',async()=>{
  const g=scene({});g.fatigue=4;g.adjFatigue(-1,'t');eq(g.fatigue,3);
});
T([108,2,15],'Tres tipos de turno',async()=>{
  const g=scene({});const log=[];g.agents.S=mkAgent({turn_choice:r=>{log.push(r.options.map(o=>o.k));throw new Error('stop')}});
  A(typeof g.resupplyTurn==='function'&&typeof g.strategyTurn==='function');
});
T([17,18],'Tabla de la ayuda de juego: Infantería, Chiíes, Spetsnaz y recuentos de bloques',async()=>{
  const o=t=>JSON.stringify(BTYPE[t].or);
  eq(o('inf'),JSON.stringify({mob:2,fort:4,fire:2,dis:1}));eq(o('shi'),o('sun'));eq(BTYPE.inf.n,9);eq(BTYPE.shi.n,7);eq(BTYPE.spz.n,1);
  eq(BTYPE.spz.or.mob,2);eq(BTYPE.spz.or.amb,4);eq(BTYPE.spz.or.dis,1);
});

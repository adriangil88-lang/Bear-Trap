// Oráculos independientes (3): Minas terrestres (8.1), Guerreros de Dios (8.3/9.2), Spetsnaz reactivo (9.2),
// La identidad afgana tras el combate (9.2) y Fatiga/Control recalculados de forma global (4.0, 6.0, 8.6, 10.0).
const m=require('./lib.js');
const {BTYPE,AREAS,AREA,ADJ,S,I}=m;
module.exports=function install(g,seed,F,issue,ctl){
  const C3=F.o3=F.o3||{};const cnt=k=>{C3[k]=(C3[k]||0)+1};
  const held=(s,k)=>g.hand[s].some(c=>c.k===k);
  const cap=k=>k==='iran'||k==='pak';
  const orients=t=>Object.keys(BTYPE[t].or);
  const keyOf=b=>b.type+'|'+b.orient;
  // ---------- registro de decisiones dentro del combate ----------
  let L=null;const elimLog=[];
  {const oa=g.ask.bind(g);g.ask=async function(side,kind,opts,info){
     const r=await oa(side,kind,opts,info);if(L)L.push({side,kind,opts,ch:opts[r],ks:opts.map(o=>o.k),info,fat:g.fatigue,ctl:g.control,n:elimLog.length});return r}}
  {const oe=g.eliminate.bind(g);g.eliminate=function(id,why,o){const b=g.blocks[id];const c0=g.control;const ent=(L&&b)?{id,why,type:b.type,orient:b.orient,side:b.side,loc:b.loc}:null;if(ent)elimLog.push(ent);const r=oe(id,why,o);if(ent)ent.dC=g.control-c0;return r}}
  const discards=[];{const od=g.discardCard.bind(g);g.discardCard=function(side,card,temp){discards.push({side,k:card&&card.k});return od(side,card,temp)}}
  // ---------- Minas terrestres, inicio del combate (8.1) ----------
  {const oc=g.combat.bind(g);
   g.combat=async function(area,att){
     const def=att===S?I:S;
     const pre={lm:def===S&&held(S,'landmines'),media:held(I,'media'),
       iBlocks:g.at[area].map(i=>g.blocks[i]).filter(b=>b.side===I).map(b=>({id:b.id,type:b.type,orient:b.orient})),f0:g.fatigue,c0:g.control,d0:discards.length};
     L=[];elimLog.length=0;let err=null;
     try{await oc(area,att)}catch(e){err=e}
     const log=L;L=null;
     if(err)throw err;
     const cut=log.findIndex(x=>x.kind==='combat_commit');const head=cut<0?log:log.slice(0,cut);
     const ask=head.find(x=>x.kind==='react_landmines');
     if(!!ask!==pre.lm){issue(seed,'minas','react_landmines '+(ask?'ofrecida sin tenerla o sin ser defensor':'no ofrecida teniendo Minas siendo defensor'));return}
     if(!ask)return;
     cnt('minas_ofrecidas');
     const played=ask.ch.k==='play';
     const rm=head.find(x=>x.kind==='react_media'),el=head.find(x=>x.kind==='landmine_elim');
     if(!played){if(rm||el)issue(seed,'minas','se pide Medios/eliminación sin jugar Minas');return}
     cnt('minas_jugadas');
     const dl=discards.slice(pre.d0).filter(x=>x.k==='landmines'&&x.side===S).length;
     if(dl!==1)issue(seed,'minas','Minas descartada '+dl+' veces');
     if(!!rm!==pre.media)issue(seed,'minas','Medios occidentales '+(rm?'ofrecidos sin tenerlos':'no ofrecidos teniéndolos'));
     const mediaPlayed=!!rm&&rm.ch.k==='play';
     if(mediaPlayed)cnt('minas_medios');
     // opciones de eliminación: un tipo|orientación por cada clase de bloque insurgente presente
     if(!el){issue(seed,'minas','no se pide qué bloque insurgente se elimina');return}
     const expSet=new Set(pre.iBlocks.map(keyOf));
     const gotSet=new Set(el.opts.map(o=>{const b=pre.iBlocks.find(x=>x.id===o.block);return b?keyOf(b):'??'+o.block}));
     for(const x of expSet)if(!gotSet.has(x))issue(seed,'minas','opción de eliminación ausente: '+x);
     for(const x of gotSet)if(!expSet.has(x))issue(seed,'minas','opción de eliminación indebida: '+x);
     // exactamente una eliminación por carta y es el bloque elegido
     const nHead=cut<0?elimLog.length:log[cut].n;const cardEl=elimLog.slice(0,nHead).filter(x=>x.why==='card'&&x.side===I);
     if(cardEl.length!==1)issue(seed,'minas','eliminaciones por Minas: '+cardEl.length);
     else if(cardEl[0].id!==el.ch.block)issue(seed,'minas','se eliminó un bloque distinto del elegido');
     // Fatiga: sólo +1 si se juega Medios; sin Control por perder la Fortaleza (playbook)
     const fAt=el.fat-pre.f0;if(!g.over&&fAt!==(mediaPlayed?1:0))issue(seed,'minas','Fatiga tras Minas '+fAt+' esperada '+(mediaPlayed?1:0));
     if(pre.iBlocks.length===1&&!g.over){const nc=head.some(x=>x.kind==='combat_commit');if(nc)issue(seed,'minas','hay combate sin bloques insurgentes')}
     if(cardEl.length===1&&cardEl[0].type==='war'&&cardEl[0].dC!==0)issue(seed,'minas','Control cambia al eliminar la Fortaleza con Minas');
   };}
  // ---------- Guerreros de Dios y Spetsnaz reactivo (opciones en el compromiso) ----------
  {const oa=g.ask.bind(g);
   g.ask=async function(side,kind,opts,info){
     if(kind==='combat_commit'&&g.C){const C=g.C;
       const ks=opts.map(o=>o.k);
       if(side===I){const muj=[...C.committed].map(i=>g.blocks[i]).filter(b=>b&&b.side===I&&(b.type==='sun'||b.type==='shi')&&AREA[b.loc]);
         const exp=held(I,'warriors')&&muj.length>0;if(exp!==ks.includes('warriors'))issue(seed,'guerreros','Guerreros de Dios '+(exp?'no ofrecida':'ofrecida sin poder'));}
       if(side===S){const spz=Object.values(g.blocks).filter(b=>b.type==='spz'&&!C.committed.has(b.id)&&(b.loc==='aside'||AREA[b.loc]));
         const ds=Object.keys(ADJ[C.area]).filter(nb=>ADJ[C.area][nb]!=='impassable'&&!cap(AREA[nb].kind)&&ctl(g,nb)!==I);
         const exp=held(S,'spetsnaz')&&spz.length>0&&ds.length>0;if(exp!==ks.includes('spetsnaz'))issue(seed,'spetsnaz-reac','Spetsnaz reactivo '+(exp?'no ofrecido':'ofrecido sin poder'));}
     }
     if(kind==='spetsnaz_dest'&&g.C){const C=g.C;const ds=new Set(Object.keys(ADJ[C.area]).filter(nb=>ADJ[C.area][nb]!=='impassable'&&!cap(AREA[nb].kind)&&ctl(g,nb)!==I));
       const got=new Set(opts.map(o=>o.area));for(const a of ds)if(!got.has(a))issue(seed,'spetsnaz-reac','destino válido ausente '+a);for(const a of got)if(!ds.has(a))issue(seed,'spetsnaz-reac','destino no válido '+a+' ('+ctl(g,a)+')');cnt('spz_dest')}
     if(kind==='warriors_target'&&g.C){const C=g.C;const muj=[...C.committed].map(i=>g.blocks[i]).filter(b=>b&&b.side===I&&(b.type==='sun'||b.type==='shi')&&AREA[b.loc]).map(b=>b.id).sort();
       const got=opts.map(o=>o.block).sort();if(JSON.stringify(muj)!==JSON.stringify(got))issue(seed,'guerreros','blancos ofrecidos '+got+' esperados '+muj);cnt('war_target')}
     return oa(side,kind,opts,info)};
   // efecto
   const opw=g.playWarriors.bind(g);
   g.playWarriors=async function(C){
     const cm=[...C.committed].map(i=>g.blocks[i]).filter(b=>b&&b.side===I&&(b.type==='sun'||b.type==='shi'));
     const val=b=>(b.loc!==C.area&&b.orient==='amb')?(ADJ[b.loc][C.area]==='difficult'?3:2):BTYPE[b.type].or[b.orient];
     const vals=Object.fromEntries(cm.map(b=>[b.id,val(b)]));
     const rus=held(S,'russian'),i0=C.imp.I,k0=C.committed.size,d0=discards.length,e0=g.elimThisCombat?g.elimThisCombat.I:0,n0=elimLog.length;
     const rq0=(g._rqs||[]).length;
     let ret;ret=await opw(C);
     const dl=discards.slice(d0);
     if(!dl.some(x=>x.side===I&&x.k==='warriors'))issue(seed,'guerreros','la carta no se descarta');
     const rq=(g._rqs||[])[rq0];
     if(!!rq!==rus)issue(seed,'guerreros','Determinación rusa '+(rus?'no ofrecida':'ofrecida sin tenerla'));
     const cancelled=dl.some(x=>x.side===S&&x.k==='russian');
     if(rq&&rq.play!==cancelled)issue(seed,'guerreros','Determinación rusa '+(rq.play?'elegida pero no cancela':'rechazada pero cancela'));
     if(cancelled){if(C.imp.I!==i0||C.committed.size!==k0)issue(seed,'guerreros','cancelada pero cambia el impacto o los comprometidos');cnt('war_cancel');return ret}
     const gone=cm.filter(b=>!C.committed.has(b.id));
     if(gone.length!==1){issue(seed,'guerreros','bloques descomprometidos '+gone.length);return ret}
     const b=gone[0];const gain=C.imp.I-i0;
     if(gain!==vals[b.id])issue(seed,'guerreros','impacto sumado '+gain+' esperado '+vals[b.id]+' ('+b.type+'/'+b.orient+')');
     if(b.loc!=='pool')issue(seed,'guerreros','el muyahidín no vuelve a la reserva');
     if(!elimLog.slice(n0).some(x=>x.id===b.id))issue(seed,'guerreros','es una eliminación (8.6.5): no pasa por eliminate');
     if((g.elimThisCombat?g.elimThisCombat.I:0)!==e0+1)issue(seed,'guerreros','la baja no cuenta para la reposición');
     cnt('war_play');return ret};}
  // ---------- La identidad afgana tras el combate (9.2) ----------
  {const oi=g.identityAfterCombat.bind(g);
   g.identityAfterCombat=async function(C){
     const has=held(I,'identity');
     const elig=[];for(const a of [C.area,...Object.keys(ADJ[C.area])])if(a===C.area||ADJ[C.area][a]!=='impassable')for(const i of g.at[a]){const b=g.blocks[i];if(b.side===I&&!BTYPE[b.type].rumor&&b.type!=='war')elig.push(b.id)}
     const before=Object.fromEntries(Object.values(g.blocks).filter(b=>AREA[b.loc]).map(b=>[b.id,b.orient]));
     const rec=[];const oa=g.ask.bind(g);g.ask=async function(sd,kind,opts,info){const r=await oa(sd,kind,opts,info);rec.push({kind,ks:opts.map(o=>o.k),ch:opts[r],info});return r};
     const d0=discards.length;
     try{await oi(C)}finally{g.ask=oa}
     const offered=rec.some(x=>x.kind==='react_identity_c');
     if(offered!==(has&&elig.length>0)){issue(seed,'identidad','react_identity_c '+(offered?'ofrecida':'no ofrecida')+' con carta='+has+' elegibles='+elig.length);return}
     if(!offered)return;
     cnt('identidad_ofrecida');
     const played=rec.find(x=>x.kind==='react_identity_c').ch.k==='play';
     if(!played){for(const id in before)if(g.blocks[id].orient!==before[id])issue(seed,'identidad','cambia orientación sin jugarla');return}
     cnt('identidad_jugada');
     const orq=rec.filter(x=>x.kind==='identity_orient');
     const seen=new Set();
     for(const x of orq){const b=g.blocks[x.info.block];seen.add(b.id);
       const exp=orients(b.type).sort(),got=[...x.ks].sort();if(JSON.stringify(exp)!==JSON.stringify(got))issue(seed,'identidad','orientaciones ofrecidas '+got+' esperadas '+exp+' ('+b.type+')');
       if(g.blocks[b.id].orient!==x.ch.k)issue(seed,'identidad','orientación final '+g.blocks[b.id].orient+' elegida '+x.ch.k);
       if(!elig.includes(b.id))issue(seed,'identidad','bloque no elegible reorientado')}
     for(const id of elig)if(orients(g.blocks[id].type).length>1&&!seen.has(id))issue(seed,'identidad','bloque elegible sin ofrecer orientación '+g.blocks[id].type);
     for(const id in before)if(!elig.includes(id)&&g.blocks[id].orient!==before[id])issue(seed,'identidad','bloque no elegible cambia de orientación');
     if(!discards.slice(d0).some(x=>x.side===I&&x.k==='identity'))issue(seed,'identidad','la carta no se descarta')};}

  // ---------- Libro de cuentas global de Fatiga y Control (4.0, 8.6, 9.0, 10.0) ----------
  // Se recalcula desde los hechos observables (bloques que llegan a la pila de eliminados, cartas jugadas, Fortaleza eliminada en combate),
  // sin mirar las llamadas adjFatigue/adjControl del motor. Ginebra se verifica con su propio oráculo y sirve de punto de resincronización.
  {const sh={f:null,c:null,inGen:0};
   const sync=()=>{sh.f=g.fatigue;sh.c=g.control};
   const chk=(where)=>{if(g.over||sh.inGen)return;if(process.env.DBGL&&+process.env.DBGL===seed)console.log('CHK',where,g.fatigue,sh.f);if(sh.f===null){sync();return}
     if(g.fatigue!==sh.f)issue(seed,'libro-fatiga',`${where}: marcador ${g.fatigue} recalculado ${sh.f}`),sh.f=g.fatigue;
     if(g.control!==sh.c)issue(seed,'libro-control',`${where}: marcador ${g.control} recalculado ${sh.c}`),sh.c=g.control;cnt('libro_comprobaciones')};
   const oa=g.ask.bind(g);
   g.ask=async function(side,kind,opts,info){chk('antes de '+kind);const r=await oa(side,kind,opts,info);
     if((kind==='react_media'||kind==='react_cia'||kind==='react_cia_air')&&opts[r].k==='play'&&sh.f!==null&&!sh.inGen)sh.f=Math.max(0,sh.f+1);
     if(kind==='pnr_arm'&&sh.f!==null&&!sh.inGen)sh.f=Math.max(0,sh.f-1);
     return r};
   const oe=g.eliminate.bind(g);
   g.eliminate=function(id,why,o){const b=g.blocks[id];const t=b&&b.type,sd=b&&b.side;if(process.env.DBGL&&+process.env.DBGL===seed)console.log('ELIM',t,sd,why,g.fatigue);const r=oe(id,why,o);
     if(sh.f!==null&&!sh.inGen&&sd===S&&(t==='inf'||t==='arm'||t==='spz'))sh.f=Math.max(0,sh.f+1);
     if(b){const dest=sd===S?(t==='srum'?'hq':t==='draf'?'pool':'elim'):'pool';if(b.loc!==dest)issue(seed,'eliminacion','destino de '+t+' eliminado: '+b.loc+' esperado '+dest+' ('+why+')');
       if(t==='srum'||sd===I||t==='draf'){cnt('elim_sin_fatiga')}}
     return r};
   const oec=g.eliminateCombat.bind(g);
   g.eliminateCombat=async function(C,b){const war=b.type==='war';let cancel=false;const oa2=g.ask;
     if(war){g.ask=async function(sd,kind,opts,info){const r=await oa2.call(g,sd,kind,opts,info);if(kind==='react_warlords'&&opts[r].k==='play')cancel=true;return r}}
     try{await oec(C,b)}finally{g.ask=oa2}
     if(war&&!cancel&&sh.c!==null&&!sh.inGen)sh.c+=1};
   const og=g.genevaTalks.bind(g);
   g.genevaTalks=async function(side){chk('antes de Ginebra');sh.inGen++;try{return await og(side)}finally{sh.inGen--;sync()}};
   const oet=g.endOfTurn&&g.endOfTurn.bind(g);if(oet)g.endOfTurn=async function(...a){chk('fin de turno');return oet(...a)};
  }

  // ---------- Conservación de cartas (2.2, 5.0, 6.1.2, 8.6.5, 9.0, 10.0) ----------
  {let base=null;let n=0;
   const sig=side=>{const m={};const add=k=>{m[k]=(m[k]||0)+1};
     for(const z of ['hand','deck','disc','cdisc'])for(const c of g[z][side])add(c.k);
     for(const k of g.box[side])add(typeof k==='string'?k:k.k);
     for(const k of g.spool[side])add(typeof k==='string'?k:k.k);
     if(side==='S'&&g.russianCard){add(g.russianCard.k);for(const c of g.russianExtra)add(c.k)}
     return m};
   const ids=side=>{const seen=new Set();for(const z of ['hand','deck','disc','cdisc'])for(const c of g[z][side]){if(seen.has(c.id))return 'dup '+c.k+'#'+c.id;seen.add(c.id)}return null};
   const oa=g.ask.bind(g);
   g.ask=async function(side,kind,opts,info){
     if(!g.over&&!(F._fuzz||g._fuzz)&&!/^(setup|startcard|startpair|start|gen_cards|sc_)/.test(kind)){for(const sd of [S,I]){const sg=sig(sd);
       if(!base)base={};
       if(!base[sd]){base[sd]=sg;const tot=Object.values(sg).reduce((a,b)=>a+b,0);const exp=sd===S?33+16:31+16;if(g.gcount&&false)0;continue}
       const a=JSON.stringify(Object.entries(base[sd]).sort()),b=JSON.stringify(Object.entries(sg).sort());
       if(a!==b&&!process.env.CARDS_NOCHK){issue(seed,'cartas','conservación de cartas '+sd+' antes de '+kind+': '+b+' ≠ '+a);base[sd]=sg}
       const d=ids(sd);if(d){issue(seed,'cartas','carta duplicada '+sd+': '+d)}}
       cnt('cartas_comprobadas')}
     const r=await oa(side,kind,opts,info);
     if(kind==='strat_new'&&base&&base[side]){const t0=Object.values(base[side]).reduce((a,b)=>a+b,0);const sg=sig(side);const t1=Object.values(sg).reduce((a,b)=>a+b,0);if(t0!==t1)issue(seed,'cartas','cambio de carta estratégica altera el total '+side+' '+t0+'→'+t1);base[side]=sg}
     return r};
  }
};

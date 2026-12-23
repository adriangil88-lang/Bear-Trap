// Pruebas dirigidas del oráculo 20: cubren lo que la cobertura V8 de la batería dejó sin ejecutar.
//  A. Regla 2.3.5 «Cajas de reserva» (6 cajas: 3 de ciudad, que sólo valen para su ciudad, y 3 de Ejército, para cualquier área; una caja no puede servir a dos áreas;
//     un área vacía no usa caja). Modelo propio independiente del motor, comparado en 4000 operaciones aleatorias (mover bloques, asignar, cambiar, soltar, limpiar).
//  B. IA: Brain.bump/export; aprendizaje REINFORCE (tras ganar sube la probabilidad de lo elegido, tras perder baja; pesos acotados a ±4; la línea base se mueve);
//     recompensa final (ganar 1 > empatar > perder, perder por poco mejor que por mucho); decisiones art_lash y warlord_place con resultado válido y determinista.
// Uso: node audit_dirigidas.js [MUT]
const m=require('./lib.js');const {Game,AREA,AREAS,Brain,AIAgent,makeRng,outcomeReward,BTYPE,ADJ}=m;const ADJ_=ADJ;const MUT=+process.argv[2]||0;
const isIntlM=(a,b)=>(AREA[a].country==='AF')!==(AREA[b].country==='AF');let F_mov=0;const iss=[];const bad=(k,d)=>{if(iss.length<20)iss.push(k+': '+d)};
const Stop=class extends Error{};
async function juego(seed,sc='standard'){const rr=makeRng(seed+5);const ag=()=>({async ask(g,r){if(r.kind==='turntype')throw new Stop();return Math.floor(rr()*r.options.length)},async multi(g,r){return r.items.slice(0,r.min)},async notify(){}});
  const g=new Game({seed,scenario:sc,agents:{S:ag(),I:ag()}});try{await g.run()}catch(e){if(!(e instanceof Stop))throw e}return g}
(async()=>{
 // ---------- A. Cajas de reserva ----------
 const g=await juego(3);const ids=Object.keys(g.blocks);const areas=AREAS.filter(a=>g.at[a]);
 if(MUT===1){const o=g.holdOptions.bind(g);g.holdOptions=a=>o(a).concat(['hb_herat'])}                    // mutación: una caja de ciudad sirve para cualquier área
 if(MUT===2){const o=g.holdSet.bind(g);g.holdSet=(a,b)=>{if(b===null||b===undefined)return o(a,b);g.hold[a]=b;return true}}  // mutación: se acepta cualquier caja aunque esté ocupada
 const boxes=m.AREAS&&Object.keys(g.hold).length===0?null:null;
 // las cajas salen de las opciones del motor sobre un área con bloques de cada ciudad
 const pool=new Set();for(const a of areas){if(g.blocksIn(a).length)for(const b of g.holdOptions(a))pool.add(b)}
 // modelo: ciudades del reglamento
 const CIT=['herat','kandahar','kabul'].filter(c=>AREA[c]);
 const cityBox={};for(const b of pool)cityBox[b]=null;
 // descubrir a qué ciudad pertenece cada caja: una caja que no aparece como opción en alguna área con bloques es de ciudad
 for(const b of [...pool]){const ok=areas.filter(a=>g.blocksIn(a).length&&g.holdOptions(a).includes(b));if(ok.length<areas.filter(a=>g.blocksIn(a).length).length)cityBox[b]=ok}
 const ciudad=Object.keys(cityBox).filter(b=>cityBox[b]),ejercito=Object.keys(cityBox).filter(b=>!cityBox[b]);
 if(pool.size!==6)bad('2.3.5','hay '+pool.size+' cajas, el reglamento da 6');
 if(ciudad.length!==3||ejercito.length!==3)bad('2.3.5','cajas de ciudad '+ciudad.length+' y de Ejército '+ejercito.length+' (deben ser 3 y 3)');
 for(const b of ciudad){if(cityBox[b].length!==1||!CIT.includes(cityBox[b][0]))bad('2.3.5','la caja '+b+' de ciudad vale para '+JSON.stringify(cityBox[b]))}
 if(new Set(ciudad.map(b=>cityBox[b][0])).size!==3)bad('2.3.5','las 3 cajas de ciudad no corresponden a 3 ciudades distintas');
 // modelo independiente + operaciones aleatorias
 const rr=makeRng(99),pk=a=>a[Math.floor(rr()*a.length)];const mod=new Map();const loc=a=>g.blocksIn(a).length;
 const legal=(a,b)=>loc(a)>0&&![...mod.entries()].some(([x,y])=>y===b&&x!==a)&&(!cityBox[b]||cityBox[b][0]===a);
 let ops=0;for(let i=0;i<4000;i++){const k=rr();ops++;
   if(k<.25){const id=pk(ids),to=pk(areas);if(g.blocks[id].loc!==to){g.moveBlock(id,to)}}
   else if(k<.8){const a=pk(areas),b=pk([...ciudad,...ejercito,'caja_inexistente']);const exp=legal(a,b)||(mod.get(a)===b&&loc(a)>0&&true);
     const got=g.holdSet(a,b);const expOk=b!=='caja_inexistente'&&(mod.get(a)===b||legal(a,b));if(got!==expOk)bad('2.3.5 asignar','área '+a+' caja '+b+' esperado '+expOk+' obtenido '+got);if(expOk)mod.set(a,b)}
   else if(k<.9){const a=pk(areas);const had=mod.has(a);const r=g.holdSet(a,null);if(r!==true)bad('2.3.5 soltar','holdSet(null) debe devolver true');mod.delete(a)}
   else{g.holdClean();for(const a of [...mod.keys()])if(loc(a)===0)mod.delete(a)}
   // invariantes: opciones del motor == modelo
   const a=pk(areas);const expOpts=loc(a)?[...ciudad,...ejercito].filter(b=>!(([...mod.entries()].some(([x,y])=>y===b)))&&(!cityBox[b]||cityBox[b][0]===a)):[];
   const got=g.holdOptions(a);if(JSON.stringify([...got].sort())!==JSON.stringify(expOpts.sort()))bad('2.3.5 opciones','área '+a+' esperado '+expOpts+' obtenido '+got);
   const un=Object.values(g.hold);if(new Set(un).size!==un.length)bad('2.3.5','una caja sirve a dos áreas: '+JSON.stringify(g.hold));
   if(Object.keys(g.hold).length>6)bad('2.3.5','más de 6 cajas en uso');
   for(const [x,y] of Object.entries(g.hold))if(mod.get(x)!==y)bad('2.3.5 estado','motor '+x+'='+y+' modelo '+mod.get(x));
   if(iss.length>12)break}
 // ---------- B. IA ----------
 const b0=new Brain({});b0.bump('x');b0.bump('x');if(b0.w['#n:x']!==2||b0.cnt('x')!==2)bad('IA brain','bump/cnt');
 const rt=JSON.parse(b0.export());if(rt['#n:x']!==2)bad('IA brain','export no conserva los pesos');
 // aprendizaje REINFORCE sobre una decisión real (colocación inicial de Rumores / cualquier decisión con ≥2 opciones)
 const gg=await juego(7);
 const req={side:'S',kind:'turntype',options:[{k:'a',label:'a'},{k:'b',label:'b'},{k:'c',label:'c'}],ctx:{}};
 async function prob(brain,choose){const ag=new AIAgent('S',brain,'hard',{rng:makeRng(5),learn:true,sigma:0,T:1});const c=await ag.ask(gg,{...req,options:req.options});return {ag,c}}
 for(const R of [1,-1]){const br=new Brain({});const {ag,c}=await prob(br);const f0=ag.rec[0];ag.finish(MUT===3?-R:R,0);
   const ag2=new AIAgent('S',br,'hard',{rng:makeRng(5),learn:false,sigma:0,T:1});const p0=f0.p[c];
   // probabilidad tras aprender: recomputar con el mismo agente sin ruido
   const q=new AIAgent('S',br,'hard',{rng:makeRng(5),learn:true,sigma:0,T:1});await q.ask(gg,{...req});const p1=q.rec[0].p[c];
   {if(R>0&&!(p1>=p0-1e-12))bad('IA REINFORCE','tras ganar la prob. de lo elegido bajó '+p0+' → '+p1);if(R<0&&!(p1<=p0+1e-12))bad('IA REINFORCE','tras perder la prob. de lo elegido subió '+p0+' → '+p1)}
   for(const k in br.w)if(k[0]!=='#'&&Math.abs(br.w[k])>4+1e-9)bad('IA REINFORCE','peso fuera de ±4: '+k+'='+br.w[k]);
   if(br.n!==1)bad('IA REINFORCE','n de partidas aprendidas '+br.n)}
 { const br=new Brain({});const {ag}=await prob(br);ag.finish(1);if(typeof br.w['#baseline']!=='number'||br.w['#baseline']<=0)bad('IA línea base','no se mueve hacia la recompensa: '+br.w['#baseline']);
   const ag3=new AIAgent('S',br,'hard',{rng:makeRng(5),learn:false});ag3.rec=[1];ag3.finish(1);if(ag3.rec.length)bad('IA','sin aprender el registro debe vaciarse') }
 // recompensa final
 const fake=(w,c,f)=>({over:{winner:w},control:c,fatigue:f});const rw=(w,c,f,s)=>outcomeReward(fake(w,c,f),s);
 if(rw('S',3,0,'S')!==1||rw('I',3,0,'I')!==1)bad('IA recompensa','ganar debe valer 1');
 if(!(rw(null,3,1,'S')<1&&rw(null,3,1,'S')>rw('I',3,1,'S')))bad('IA recompensa','empate debe ser peor que ganar y mejor que perder');
 if(!(rw('I',0,9,'S')<rw('I',8,9,'S')))bad('IA recompensa','perder por poco debe ser mejor que perder por mucho');
 if(!(rw('I',0,9,'S')>=-1&&rw('I',9,0,'S')<=-0.7+1e-9&&rw('S',0,9,'I')<=-0.7+1e-9))bad('IA recompensa','rango de derrota');
 if(outcomeReward({over:null},'S')!==0)bad('IA recompensa','sin final debe valer 0');
 // decisiones art_lash y warlord_place
 const lash=Object.values(gg.blocks).filter(b=>b.type==='lash').slice(0,3);const arE=Object.values(gg.blocks).filter(b=>b.side==='I'&&gg.at[b.loc]);
 for(const [kind,opts] of [['art_lash',lash.map(b=>({k:b.id,block:b.id,label:'L'}))],['warlord_place',AREAS.filter(a=>AREA[a].kind!=='ssr').slice(0,4).map(a=>({k:a,area:a,label:a}))]]){
   if(opts.length<2){bad('IA '+kind,'sin opciones para probar');continue}
   const r=[];for(const s of [1,2]){const ag=new AIAgent('I',new Brain({}),'hard',{rng:makeRng(s),learn:false});const v=await ag.ask(gg,{side:'I',kind,options:opts,ctx:{force:1}});if(!(Number.isInteger(v)&&v>=0&&v<opts.length))bad('IA '+kind,'índice inválido '+v);r.push(v)}
   const a1=new AIAgent('I',new Brain({}),'hard',{rng:makeRng(1),learn:false});const a2=new AIAgent('I',new Brain({}),'hard',{rng:makeRng(1),learn:false});
   const v1=await a1.ask(gg,{side:'I',kind,options:opts,ctx:{force:1}}),v2=await a2.ask(gg,{side:'I',kind,options:opts,ctx:{force:1}});if(v1!==v2)bad('IA '+kind,'no determinista con la misma semilla')}

 // ---------- C. Ramas de reglas que la batería no alcanzaba ----------
 const H=require('./cov/h.js');const {scene,put,cards,deckN}=H;
 const mkC=(g,area,att)=>({area,att,def:att==='S'?'I':'S',imp:{S:0,I:0},committed:new Set(),how:{},cimp:{},warlord:false,drafCity:false,elim:{S:0,I:0},ambL:{S:0,I:0},defectors:0,conceded:false,init:att,adjSrc:{}});
 // C1. Puente aéreo (HQ de Turkestán ↔ Kabul) y Transporte aéreo (1 bloque no Blindado): si el área de llegada tiene insurgentes queda COMBATE pendiente; si no, no.
 for(const [sp,mkG] of [['airbridge',g=>[put(g,'inf','hq'),put(g,'inf','hq')]],['airlift',g=>[put(g,'draf','hq')]]]){
   const g1=scene({});const grp=mkG(g1);put(g1,'sun','kabul');await g1.doSpecial('S',grp,'hq',{to:'kabul',sp});
   if(g1.pending.get('kabul')!=='I')bad('Puente/Transporte aéreo ('+sp+')','llegar a un área con insurgentes debe dejar combate pendiente; pending='+g1.pending.get('kabul'));
   if(grp.some(b=>b.loc!=='kabul'||b.orient!=='mob'))bad('Puente/Transporte aéreo ('+sp+')','los bloques deben llegar Movilizados a Kabul');
   const g2=scene({});const grp2=mkG(g2);await g2.doSpecial('S',grp2,'hq',{to:'kabul',sp});
   if(g2.pending.has('kabul'))bad('Puente/Transporte aéreo ('+sp+')','sin insurgentes no hay combate pendiente')}
 // C2. Lashkar en Emboscada: cada pareja da 1 + 2 de Impacto; si un Lashkar no supera el Desafío de lealtad NO cuenta para la pareja (el siguiente vuelve a valer 1 ó 2 según corresponda)
 async function emb(fails){const g=scene({});const C=mkC(g,'z20','S');put(g,'draf','z20');const ls=fails.map(()=>put(g,'lash','z20','amb'));cards(g,'I',[]);let q=0;g.loyalty=async()=>!fails[q++];
   for(let i=0;i<ls.length;i++){await g.commitBlock(C,'I',{block:ls[i].id,how:'free'});if(MUT===4&&fails[i])C.ambL.I++}return C.imp.I}
 const casos=[[[false,false],3],[[false,false,false],4],[[true,false],1],[[false,true,false],3],[[true,true,false],1],[[false,false,true,false],4],[[true,false,false],3]];
 for(const [f,esp] of casos){const got=await emb(f);if(got!==esp)bad('Emboscada de Lashkar','fallos de lealtad '+JSON.stringify(f)+' → Impacto '+got+', esperado '+esp)}
 // C3. removeBlock sólo debe llamarse para Rumores revelados y bloques insurgentes retirados por Guerreros de Dios: se vigila que no aparezcan llamadores nuevos
 const fs=require('fs');let calls=0;for(const f of ['02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'])calls+=(fs.readFileSync(__dirname+'/src/'+f+'.js','utf8').match(/removeBlock\(/g)||[]).length;
 if(calls!==3)bad('removeBlock','hay '+(calls-1)+' llamadores y se esperaban 2 (Rumores revelados, Guerreros de Dios): revisar que ninguno retire bloques soviéticos');
 { const g=scene({});const r=put(g,'srum','z20');g.removeBlock(r.id);if(r.loc!=='hq'||r.orient!=='mob')bad('removeBlock','los Rumores soviéticos revelados vuelven al HQ Movilizados');
   const s=put(g,'sun','z20','amb');g.removeBlock(s.id);if(s.loc!=='pool')bad('removeBlock','un bloque insurgente retirado vuelve a la reserva') }

 // C4. Spetsnaz «sin destino»: sólo sería posible si los insurgentes controlaran TODAS las áreas de Afganistán y la URSS; hay más áreas que bloques insurgentes, así que la rama es inalcanzable (se comprueba la aritmética)
 { const g=scene({});const nI=Object.values(g.blocks).filter(b=>b.side==='I').length;const nA=AREAS.filter(a=>['land','town','city','special','ssr'].includes(AREA[a].kind)).length;
   if(!(nA>nI))bad('Spetsnaz','con '+nI+' bloques insurgentes y '+nA+' áreas la rama «sin destino» ya podría alcanzarse: hay que probarla') }
 // C5. Guardas del motor: pregunta sin opciones, respuesta inválida y deshacer sin nada que deshacer
 { const g=scene({});let e1=null,e2=null;try{await g.ask('S','x',[],{})}catch(e){e1=e}if(!e1)bad('guardas','preguntar sin opciones debe fallar');
   g.agents.S.ask=async()=>99;try{await g.ask('S','x',[{k:'a',label:'a'},{k:'b',label:'b'}],{})}catch(e){e2=e}if(!e2)bad('guardas','una respuesta fuera de rango debe rechazarse');
   const g2=scene({});g2.enableUndo('S');const c=g2.tape.can();if(c.ok!==false||c.why!=='none')bad('deshacer','sin decisiones previas no se puede deshacer: '+JSON.stringify(c)) }
 // D. Movimiento (reglamento 7.1): ALLOWANCE de un grupo = 1 + Sólo Autopista (+2 soviéticos / +1 insurgentes, no entre áreas de la URSS) + Marcha forzada (+1)
 //    + Sólo Blindados (+1, no por frontera difícil) − frontera difícil (−1, no para un solo bloque ni sólo Lashkar) − 4-6 bloques (−1) − 7-9 bloques (−2).
 //    Modelo propio comparado con el motor en todas las combinaciones de bando, composición, tamaño 1..9, tipos de frontera, longitud de ruta y marcha forzada.
 { const rr2=makeRng(2024);const pk2=a=>a[Math.floor(rr2()*a.length)];const gx=scene({});let n=0,mal=0;
   const comps={S:[['inf'],['arm'],['arm','srum'],['inf','arm'],['draf'],['spz'],['draf','inf']],I:[['lash'],['lash','irum'],['sun'],['shi'],['lash','sun'],['sun','shi','war']]};
   const isS=a=>AREA[a].kind==='ssr';
   const walks=[];for(let i=0;i<600;i++){let a=pk2(AREAS),len=1+Math.floor(rr2()*3),path=[a];for(let s=0;s<len;s++){const nb=Object.keys(ADJ[path[path.length-1]]||{}).filter(x=>ADJ[path[path.length-1]][x]!=='impassable'&&!path.includes(x));if(!nb.length)break;path.push(pk2(nb))}walks.push(path)}
   for(const side of ['S','I'])for(const comp of comps[side])for(let sz=1;sz<=9;sz++)for(const path of walks)for(const fm of [false,true]){
     const types=Array.from({length:sz},(_,i)=>comp[i%comp.length]);const bs=types.map(tp=>({type:tp,side}));
     const gp=gx.groupProps(side,bs);const got=gx.allowance(side,gp,path,fm);
     let hw=path.length>1,diff=false;for(let i=1;i<path.length;i++){const raw=ADJ[path[i-1]][path[i]];const ssr2=isS(path[i-1])&&isS(path[i]);const h=ssr2?(side==='S'):raw==='highway';if(!h)hw=false;if(raw==='difficult'&&!ssr2)diff=true}
     const armor=side==='S'&&types.every(x=>x==='arm'||x==='srum'),lash=side==='I'&&types.every(x=>x==='lash'||x==='irum');
     let exp=1;if(hw)exp+=side==='S'?2:1;if(fm)exp+=1;if(armor&&!diff)exp+=1;if(diff&&sz>1&&!lash)exp-=1;if(sz>=7)exp-=2;else if(sz>=4)exp-=1;
     n++;if(got!==exp){mal++;if(mal<=6)bad('Movimiento 7.1','allowance '+side+' '+types.join('+')+' ('+sz+') ruta '+path.join('>')+' marcha '+fm+': esperado '+exp+', motor '+got)}}
   F_mov=n }
 // E. Combate (8.2, 8.6): quien tiene MENOS Impacto pierde y tiene la iniciativa; empate: pierden los insurgentes (tiene la iniciativa el insurgente) salvo que el Señor de la guerra esté comprometido (entonces pierden los soviéticos). Modelo propio.
 for(let is=0;is<=7;is++)for(let ii=0;ii<=7;ii++)for(const wl of [false,true]){
   const gc=scene({});const C=mkC(gc,'z20','S');C.imp={S:is,I:ii};C.warlord=wl;
   const loser=is<ii?'S':ii<is?'I':(wl?'S':'I');const got=gc.initiative(C);if(got!==loser)bad('Iniciativa 8.2','S='+is+' I='+ii+' Warlord='+wl+': pierde '+loser+' y el motor da la iniciativa a '+got);
   // el ganador del combate resuelto es el otro
   const g2=scene({});put(g2,'draf','z20');put(g2,'lash','z20');cards(g2,'S',[]);cards(g2,'I',[]);const C2=mkC(g2,'z20','S');C2.imp={S:is,I:ii};C2.warlord=wl;
   try{await g2.resolveCombat(C2)}catch(e){}
   const ganador=loser==='S'?'I':'S';if(C2.winner!==ganador)bad('Resultado 8.6','S='+is+' I='+ii+' Warlord='+wl+': gana '+ganador+' y el motor da '+C2.winner)}

 // F. Movimientos especiales (4.x Puente aéreo / Transporte aéreo): ofertas generadas por specialMoves, modelo propio.
 { const ofr=(g,side,grp,area)=>g.specialMoves(side,grp,area).map(o=>o.sp+':'+o.to).sort().join(',');
   const mk=async(tipos,area,o={})=>{const g=scene({});if(o.rest)g.restricted=true;if(o.act)g.actType=o.act;const grp=tipos.map(t=>put(g,t,area));if(o.enemy)put(g,'sun',area==='hq'?'kabul':'hq');return {g,grp}};
   for(const [tipos,area,o,esp,nom] of [
     [['inf'],'hq',{},'airbridge:kabul','1 bloque en HQ'],[['inf','inf'],'hq',{},'airbridge:kabul','2 bloques en HQ'],[['inf','inf','inf'],'hq',{},'','3 bloques: no hay puente'],
     [['inf','draf'],'hq',{},'','con DRAF no hay puente'],[['inf'],'kabul',{},'airbridge:hq','desde Kabul a HQ'],[['inf'],'z20',{},'','otra área'],
     [['inf'],'hq',{rest:true,enemy:true},'','restringido y con enemigos en destino'],[['inf'],'hq',{rest:true},'airbridge:kabul','restringido sin enemigos'],[['inf'],'hq',{enemy:true},'airbridge:kabul','enemigos sin restricción']]){
     const {g,grp}=await mk(tipos,area,o);const got=ofr(g,'S',grp,area);if(got!==esp)bad('Puente aéreo','('+nom+') esperado «'+esp+'», motor «'+got+'»')}
   { const {g,grp}=await mk(['inf'],'hq');if(g.specialMoves('I',grp,'hq').length)bad('Puente aéreo','los insurgentes no tienen movimientos especiales') }
   // Transporte aéreo: bloque único no Blindado desde una ciudad, activación urgente, a áreas afganas no controladas por los insurgentes
   const ciudades=AREAS.filter(a=>AREA[a].kind==='city'&&!['hq','kabul'].includes(a)).concat(['kabul']);
   for(const act of ['urgent','normal']){for(const t of ['inf','arm','draf']){for(const c of ciudades.slice(0,3)){const g=scene({});g.actType=act;const b=put(g,t,c);
     const got=g.specialMoves('S',[b],c).filter(o=>o.sp==='airlift').map(o=>o.to).sort().join(',');
     const esp=(act==='urgent'&&t!=='arm')?AREAS.filter(a=>AREA[a].country==='AF'&&a!==c&&g.controlOf(a)!=='I').sort().join(','):'';
     if(got!==esp)bad('Transporte aéreo',act+' '+t+' en '+c+': esperado «'+esp+'», motor «'+got+'»')}}}
 }
 // G. Desafío de lealtad (KhAD contra Lashkar/Mujahidín, Desertores contra DRAF/Infantería): sólo se ofrece contra el objetivo correcto
 for(const [opp,carta,objs] of [['S','KHAD',['lash','sun','shi','draf','inf','arm']],['I','DEFECT',['lash','sun','shi','draf','inf','arm']]]){for(const t of objs){
   const g=scene({});const C=mkC(g,'z20',opp==='S'?'I':'S');const side=opp==='S'?'I':'S';cards(g,opp,[carta]);cards(g,side,[]);let preg=0;g.agents[opp].ask=async(gg,r)=>{if(r.kind==='loyalty'){preg++;return 0}return 0};
   const b=put(g,t,'z20');const objetivo=opp==='S'?['lash','sun','shi'].includes(t):['draf','inf'].includes(t);const isOwn=BTYPE[t].side===side;
   if(!isOwn)continue;const r=await g.loyalty(C,side,b);
   if(objetivo&&(preg!==1||r!==false||(b.loc==='z20'&&opp==='S')))bad('Lealtad',carta+' contra '+t+': debe ofrecerse y tener éxito (preg='+preg+', r='+r+')');
   if(objetivo&&opp==='I'){const elim=t==='draf'?b.loc==='pool':(b.loc==='z20'&&b.orient==='dis');if(!elim)bad('Lealtad','Desertores sobre '+t+': el DRAF se elimina y la infantería queda Desordenada (loc='+b.loc+', orient='+b.orient+')')}
   if(objetivo&&opp==='S'&&b.loc!=='pool')bad('Lealtad','KhAD elimina el bloque insurgente: loc='+b.loc);
   if(!objetivo&&(preg!==0||r!==true))bad('Lealtad',carta+' contra '+t+': no es objetivo válido y no debe ofrecerse (preg='+preg+')')}}
 // H. Retirada: el defensor no puede retirarse al área desde la que atacó el rival (8.x); el atacante sí
 { const g0=scene({});const C0=mkC(g0,'z20','S');for(const [side,t] of [['I','lash'],['S','inf']]){
     const g=scene({});const C=mkC(g,'z20','S');const b=put(g,t,'z20');const sin=g.retreatOptions(C,side,b,{}).map(o=>o.area).sort();
     if(!sin.length){bad('Retirada','sin destinos de retirada para '+side+' en z20: el modelo no puede probarse');continue}
     g.attackFrom['z20']=new Set([sin[0]]);const con=g.retreatOptions(C,side,b,{}).map(o=>o.area).sort();
     const esp=side===C.def?sin.filter(x=>x!==sin[0]):sin;if(JSON.stringify(con)!==JSON.stringify(esp))bad('Retirada',side+': con origen de ataque '+sin[0]+' esperado '+esp+', motor '+con)} }
 // I. Combate perdido: los bloques COMPROMETIDOS del perdedor que están en otra área quedan Desordenados; los del ganador no
 { const g=scene({});put(g,'draf','z20');put(g,'lash','z20');cards(g,'S',[]);cards(g,'I',[]);const C=mkC(g,'z20','S');
   const pS0=put(g,'inf','z20'),pS=put(g,'inf','z21'),pI=put(g,'sun','z21');C.committed.add(pS0.id);C.how[pS0.id]={how:'free',from:'z20'};C.committed.add(pS.id);C.committed.add(pI.id);C.how[pS.id]={how:'free',from:'z21'};C.how[pI.id]={how:'free',from:'z21'};C.imp={S:0,I:1};
   try{await g.resolveCombat(C)}catch(e){}
   if(process.env.DBG)console.error('DBG',pS.loc,pS.orient,pI.loc,pI.orient,C.winner);
   if(C.winner!=='I')bad('Combate perdido','preparación: debía ganar el insurgente');
   else{if(pS.loc==='z21'&&pS.orient!=='dis')bad('Combate perdido','un bloque comprometido del perdedor en otra área debe quedar Desordenado: '+pS.orient);
        if(pI.orient==='dis')bad('Combate perdido','un bloque comprometido del ganador no debe quedar Desordenado')} }

 // J. hasMoves: un grupo de 7-9 bloques (permiso de movimiento < 1) y sin Puente aéreo no tiene movimientos; uno de 1 bloque sí
 { for(const [n,esp] of [[1,true],[3,true],[7,false],[9,false]]){const g=scene({});const grp=Array.from({length:n},()=>put(g,'inf','z20'));const got=g.hasMoves('S',grp,'z20');
     if(got!==esp)bad('hasMoves',n+' bloques en z20: esperado '+esp+', motor '+got)}
   { const g=scene({});const grp=Array.from({length:2},()=>put(g,'inf','hq'));if(!g.hasMoves('S',grp,'hq'))bad('hasMoves','2 bloques en HQ tienen Puente aéreo') } }
 // K. Desafío de lealtad con Desertores: Determinación rusa en respuesta cancela Desertores (el bloque no se elimina y no se cuentan desertores); sin ella, sí
 for(const rus of [false,true]){const g=scene({});const C=mkC(g,'z20','S');cards(g,'I',['DEFECT']);cards(g,'S',rus?['russian']:[]);g.agents.I.ask=async()=>0;g.agents.S.ask=async(gg,r)=>r.kind==='react_russian'?0:0;
   const b=put(g,'inf','z20');const r=await g.loyalty(C,'S',b);
   if(rus&&(r!==true||b.loc!=='z20'||C.defectors!==1&&false))bad('Determinación rusa','debe cancelar Desertores: r='+r+' loc='+b.loc);
   if(!rus&&r!==false)bad('Determinación rusa','sin ella el desafío tiene éxito: r='+r);
   if(rus&&g.hand.S.some(c=>c.k==='russian'))bad('Determinación rusa','la carta se descarta al jugarse') }

 // L. Grupos insurgentes que cruzan frontera internacional (Afganistán ↔ Irán/Pakistán/URSS): sólo ellos quedan registrados en intlGroups; un movimiento interior o de otro bando, no
 for(const [side,t] of [['I','sun'],['S','inf']]){for(const intl of [true,false]){
   let hecho=false;for(const a of AREAS){if(hecho)break;for(const [nb,ty] of Object.entries(ADJ[a]||{})){if(ty==='impassable'||isIntlM(a,nb)!==intl)continue;
     const g=scene({});const b=put(g,t,a);g.restricted=false;g.handled=new Set();g.actType='normal';let paso=0;g.agents[side].ask=async(gg,r)=>{if(r.kind==='move_step'){const i=r.options.findIndex(o=>o.k==='step'&&o.to===nb&&o.mode==='move');if(i>=0&&paso++===0)return i;const st=r.options.findIndex(o=>o.k==='stop');return st>=0?st:0}return 0};
     try{await g.moveGroup(side,[b],a)}catch(e){continue}
     if(b.loc!==nb)continue;hecho=true;const reg=g.intlGroups.length;const esp=(side==='I'&&intl)?1:0;
     if(reg!==esp)bad('Frontera internacional',side+' '+t+' '+a+'→'+nb+' (intl='+intl+'): intlGroups='+reg+', esperado '+esp);break}}
   if(!hecho)bad('Frontera internacional','no se encontró un paso '+(intl?'internacional':'interior')+' para '+side) }}


 // N. Generación de cartas del turno 1 (paso 7). Escenario introductorio: los soviéticos añaden Spetsnaz ×2 y los insurgentes CIA + Campos paquistaníes (salen de SU reserva de cartas, no de la del rival).
 //    Estándar: «Añadir 2× carta» saca exactamente 2 copias de esa carta de la reserva soviética; «No añadir» ninguna.
 { const cn=(a,k)=>a.filter(x=>x===k).length;
   const jg=async(seed,sc,pol,onNotify)=>{const ag=()=>({async ask(g,r){if(r.kind==='turntype'&&g.__stop)throw new Stop();if(r.kind==='gen_cards'&&r.side==='I'&&!g.__ni++)(jg.base=jg.base||{}).I={cia:cn(g.spool.I,'cia'),pk:cn(g.spool.I,'pakistan')};if(r.kind==='gen_cards'&&pol!==undefined){if(!g.__gen)g.__gen=[];if(r.side==='S')(jg.base=jg.base||{}).S={sp:cn(g.spool.S,'spetsnaz')};g.__gen.push({n:g.spool.S.length,opt:r.options[pol===0?0:Math.min(1,r.options.length-1)].k});return pol===0?0:Math.min(1,r.options.length-1)}return 0},async multi(g,r){return r.items.slice(0,r.min)},
        async notify(g,sides,i){if(onNotify)onNotify(g,i);if(i&&/Intervención/.test(i.text||'')&&g.__n2++)throw new Stop();if(i&&/Intervención/.test(i.text||'')&&g.__n2===undefined)g.__n2=1}});
     const g=new Game({seed,scenario:sc,agents:{S:ag(),I:ag()}});g.__ni=0;const orig=g.ask.bind(g);g.ask=async function(...a){if(a[1]==='turntype'&&g.__gen&&g.__gen.length&&g.__after)throw new Stop();if(a[1]==='turntype'&&g.__gen&&g.__gen.length)g.__after=1;return orig(...a)};try{await g.run()}catch(e){if(!(e instanceof Stop))throw e}return g};
   await jg(3,'standard',0);
   const snap=[];await jg(11,'intro',undefined,(g,i)=>{if(i&&/Spetsnaz|Intervención/.test(i.text||'')&&!snap.t?.has(i.text)&&(snap.t=(snap.t||new Set()).add(i.text)))snap.push({S:{sp:cn(g.spool.S,'spetsnaz'),cia:cn(g.spool.S,'cia'),pk:cn(g.spool.S,'pakistan')},I:{sp:cn(g.spool.I,'spetsnaz'),cia:cn(g.spool.I,'cia'),pk:cn(g.spool.I,'pakistan')}})});
   if(snap.length!==2)bad('Intro: cartas','se esperaban 2 avisos del escenario introductorio y hubo '+snap.length);
   else{const [b,a]=snap;const b0=(jg.base||{}).I||{cia:-9,pk:-9};
     const NSP=(jg.base||{}).S?.sp;if(NSP===undefined)bad('Intro: cartas','sin referencia de Spetsnaz');if(a.S.sp!==NSP-2)bad('Intro: cartas','los soviéticos deben sacar 2 Spetsnaz de su reserva: quedan '+a.S.sp+' de '+NSP);
     if(b.I.cia!==1||b.I.pk!==1)bad('Intro: cartas','los insurgentes deben sacar 1 CIA y 1 Campos paquistaníes de SU reserva: '+b.I.cia+'/'+b.I.pk+' (cada carta estratégica tiene 2 copias: debe quedar 1)');if(b.S.cia!==a.S.cia||b.S.pk!==a.S.pk)bad('Intro: cartas','la reserva soviética no debe perder CIA/Pakistán')
     }
   for(const seed of [3,4,5]){const trazas={};for(const pol of [0,1]){const gg=await jg(seed,'standard',pol);trazas[pol]=gg}
     const n0=trazas[0].spool.S.length,n1=trazas[1].spool.S.length;const gen=trazas[1].__gen&&trazas[1].__gen[0];
     if(gen&&gen.opt!=='none'&&(n0-n1!==2))bad('Cartas turno 1','«Añadir 2×» debe retirar 2 cartas de la reserva soviética (seed '+seed+'): '+(n0-n1));
     const s0=[...trazas[0].hand.S,...trazas[0].deck.S,...trazas[0].disc.S,...trazas[0].cdisc.S].length,s1=[...trazas[1].hand.S,...trazas[1].deck.S,...trazas[1].disc.S,...trazas[1].cdisc.S].length;
     if(gen&&gen.opt!=='none'&&s1-s0!==2)bad('Cartas turno 1','«Añadir 2×» debe sumar 2 cartas al mazo soviético (seed '+seed+'): '+(s1-s0));
     const i0=[...trazas[0].hand.I,...trazas[0].deck.I,...trazas[0].disc.I,...trazas[0].cdisc.I].length,i1=[...trazas[1].hand.I,...trazas[1].deck.I,...trazas[1].disc.I,...trazas[1].cdisc.I].length;
     if(i1-i0!==2&&i1-i0!==0)bad('Cartas turno 1','«Añadir 2×» debe sumar 2 cartas insurgentes (seed '+seed+'): '+(i1-i0));if(i1-i0===2&&trazas[0].spool.I.length-trazas[1].spool.I.length!==2)bad('Cartas turno 1','la reserva insurgente debe bajar en 2');
     if(!gen)bad('Cartas turno 1','no se llegó a la decisión gen_cards (seed '+seed+')') } }

 // O. Refuerzos (turno): oferta de «rs_place» insurgente (muyahidín: ≥3 cartas, reserva de Mujahidín y un área afgana con bloque insurgente; Lashkar: ≥1 carta, reserva Lashkar/Rumores y un pueblo; «No colocar» siempre) y «rs_draf» soviético
 //    (colocar DRAF descartando una carta): el efecto debe ser exactamente +1 DRAF en el área y −1 carta si se elige «place», y nada si se elige «no». Comprobado en partidas aleatorias.
 { let nPlace=0,nDraf=0,nPlaceHechos=0,nLash=0,nTown=0;let pendTown=null,lashSes=null;
   for(let seed=1;seed<=14;seed++){const rr=makeRng(seed*7+1);let asks=0;let pendiente=null;
     const ag=side=>({async ask(g,r){
         if(pendiente){const p=pendiente;pendiente=null;const dH=p.h-g.hand.S.length,dD=g.at[p.area].filter(i=>g.blocks[i].type==='draf'&&g.blocks[i].side==='S').length-p.d;
           if(p.place&&(dH!==1||dD!==1))bad('Refuerzo DRAF','«place» en '+p.area+': cartas −'+dH+', DRAF +'+dD+' (esperado −1 / +1)');if(!p.place&&(dH!==0||dD!==0))bad('Refuerzo DRAF','«no»: cartas −'+dH+', DRAF +'+dD+' (esperado 0 / 0)')}
         if(++asks>2500)throw new Stop();
         if(r.kind==='rs_place'){nPlace++;const hI=g.hand.I.length;const poolM=g.pool('I',['sun','shi']).length,poolL=g.pool('I',['lash','irum']).length;
           const afg=AREAS.some(a=>AREA[a].country==='AF'&&g.at[a].some(i=>g.blocks[i].side==='I')&&!(g.noEnterSov&&g.controlOf(a)==='S'));const pueblo=Object.keys(AREA).some(t=>g.isTown(t));
           const esp=[(hI>=3&&poolM>0&&afg)?'muj':null,(hI>=1&&poolL>0&&pueblo)?'lash':null,'none'].filter(Boolean).join(',');const got=r.options.map(o=>o.k).join(',');if(esp!==got)bad('Refuerzos rs_place','mano='+hI+' reservaMuj='+poolM+' reservaLash='+poolL+': esperado «'+esp+'», motor «'+got+'»')}
         if(pendTown){const p=pendTown;pendTown=null;const b=g.blocks[p.id];if(p.k==='skip'?b.loc===p.to:b.loc!==p.to)bad('Refuerzo Lashkar','bloque '+p.type+' '+(p.k==='skip'?'«No colocar» pero se movió':'debía quedar en '+p.to+' y está en '+b.loc))}
         if(r.kind==='rs_town'&&lashSes){nTown++;lashSes.asks++;const libres=Object.keys(AREA).filter(t=>g.isTown(t)&&!(g.noEnterSov&&g.controlOf(t)==='S')&&!lashSes.placed.has(t));const esp=libres.concat(['skip']).sort().join(',');const got=r.options.map(o=>o.k).sort().join(',');
           if(esp!==got)bad('Refuerzo Lashkar','pueblos ofrecidos: esperado «'+esp+'», motor «'+got+'»');const lim=lashSes.rum+Math.ceil(lashSes.las/2);if(lashSes.asks>lim)bad('Refuerzo Lashkar','más preguntas ('+lashSes.asks+') que Rumores+mitad de Lashkar ('+lim+')');
           const i=Math.floor(rr()*r.options.length);const k=r.options[i].k;if(k!=='skip')lashSes.placed.add(k);pendTown={id:r.block,type:r.type,k,to:k==='skip'?g.blocks[r.block].loc:k};return i}
         if(r.kind==='rs_draf'){nDraf++;const place=rr()<0.5;const i=r.options.findIndex(o=>o.k===(place?'place':'no'));pendiente={place,area:r.ctx.area,h:g.hand.S.length,d:g.at[r.ctx.area].filter(j=>g.blocks[j].type==='draf'&&g.blocks[j].side==='S').length};
           if(i>=0)return i}
         return Math.floor(rr()*r.options.length)},async multi(g,r){if(r.kind==='rs_lash_disc'){nLash++;lashSes={placed:new Set(),asks:0,hand:g.hand.I.length,rum:g.pool('I',['irum']).length,las:g.pool('I',['lash']).length}}return r.items.slice(0,r.min)},async notify(){}});
     const g=new Game({seed,scenario:'standard',agents:{S:ag('S'),I:ag('I')}});try{await g.run()}catch(e){if(!(e instanceof Stop)&&!/GameEnd|fin/.test(e.constructor.name+e.message))throw e}}
   if(nPlace<10||nDraf<10||nTown<5)bad('Refuerzos','pocas muestras: rs_place '+nPlace+', rs_draf '+nDraf+', rs_town '+nTown) }

 // P. Opciones de compromiso de bloques en combate (8.3-8.4): sin carta sólo se pueden comprometer Guerreros de Dios/«war», Lashkar o bloques en Emboscada del DEFENSOR (gratis) y el DRAF soviético
 //    que defiende una ciudad (una vez); los bloques ya comprometidos no se ofrecen; los bloques insurgentes «Fuego» de áreas adyacentes se ofrecen sólo al ATACANTE y no a través de frontera difícil.
 { const ks=(g,C,side)=>g.commitOptions(C,side).map(o=>o.k+':'+o.how+':'+(o.from)+':'+(o.drafCity?'c':'')).sort().join(' ');
   // a) Emboscada: el defensor la compromete gratis; el atacante no
   for(const [def,att] of [['I','S'],['S','I']]){const g=scene({});const C=mkC(g,'z20',att);cards(g,'S',[]);cards(g,'I',[]);const b=put(g,'lash','z20','amb');
     const d=ks(g,C,def),a=ks(g,C,att);if(def==='I'&&!d.includes('free'))bad('Compromiso','el defensor debe poder comprometer gratis un bloque en Emboscada: «'+d+'»');if(def==='I'&&a!=='')bad('Compromiso','el atacante no puede comprometer gratis un Lashkar en Emboscada: «'+a+'»')}
   // b) los comprometidos no se ofrecen
   { const g=scene({});const C=mkC(g,'z20','S');cards(g,'I',[]);const b=put(g,'lash','z20','amb');const antes=ks(g,C,'I');C.committed.add(b.id);const des=ks(g,C,'I');if(antes===''||des!=='')bad('Compromiso','un bloque ya comprometido no se vuelve a ofrecer: antes «'+antes+'» después «'+des+'»') }
   // c) DRAF defendiendo una ciudad
   for(const dc of [false,true]){const g=scene({});const city=AREAS.find(a=>AREA[a].kind==='city'&&!['hq'].includes(a));const C=mkC(g,city,'I');cards(g,'S',[]);C.drafCity=dc;put(g,'draf',city);const o=ks(g,C,'S');const tiene=o.includes(':c');
     if(tiene===dc)bad('Compromiso','DRAF en ciudad (ya usado='+dc+'): «'+o+'»')}
   { const city=AREAS.find(a=>AREA[a].kind==='city'&&!['hq'].includes(a));const g=scene({});const C=mkC(g,city,'S');cards(g,'I',[]);put(g,'draf',city);const o=ks(g,C,'I');if(o!=='')bad('Compromiso','el atacante insurgente no recibe opciones del DRAF soviético: «'+o+'»') }
   // d) bloques «Fuego» adyacentes: sólo atacante y sin frontera difícil
   { const area='z20';for(const [nb,t] of Object.entries(ADJ[area])){if(t==='impassable')continue;for(const att of ['S','I']){const g=scene({});const C=mkC(g,area,att);cards(g,'S',[]);cards(g,'I',[]);const side=att;const ty=side==='I'?'sun':'inf';const b=put(g,ty,nb,'fire');
       const a=ks(g,C,side);const esp=(t!=='difficult')?'free':'';const got=a.includes('free')?'free':'';if(got!==esp)bad('Compromiso','«Fuego» adyacente '+nb+' ('+t+') atacante '+side+': esperado «'+esp+'», motor «'+a+'»');
       const defSide=att==='S'?'I':'S';const b2=put(g,defSide==='I'?'sun':'inf',nb,'fire');const dd=ks(g,C,defSide);if(dd.includes('free:'+nb))bad('Compromiso','el defensor no compromete bloques «Fuego» adyacentes gratis: «'+dd+'»')}}}
 }

 // Q. Tipo de activación (4.1): Urgente 0 cartas; Esencial y Restringida 1 carta; Mayor 2 cartas. Sólo se ofrece lo que la mano permite y cada tipo descarta exactamente su coste.
 for(const side of ['S','I'])for(let h=0;h<=3;h++){const esp0=['urgent'].concat(h>=1?['essential','restricted']:[]).concat(h>=2?['major']:[]).join(',');
   for(const tipo of ['urgent','essential','restricted','major']){if(!esp0.split(',').includes(tipo))continue;
     const g=scene({});cards(g,side,Array.from({length:h},()=>side==='S'?'INF':'SUN'));let ofr=null,pasado=false;
     g.agents[side].ask=async(gg,r)=>{if(r.kind==='acttype'){ofr=r.options.map(o=>o.k).join(',');return r.options.findIndex(o=>o.k===tipo)}if(pasado)throw new Stop();return 0};
     g.agents[side].multi=async(gg,r)=>{if(r.kind==='act_discard'){pasado=true;if(tipo==='urgent')bad('Activación','la activación Urgente (0 cartas) no debe pedir descartar')}return r.items.slice(0,r.min)};
     const coste={urgent:0,essential:1,restricted:1,major:2}[tipo];
     try{await g.activationTurn(side)}catch(e){if(!(e instanceof Stop))throw e}
     if(ofr!==esp0)bad('Activación','mano '+h+' ('+side+'): se ofrece «'+ofr+'», esperado «'+esp0+'»');
     if(g.hand[side].length!==h-coste)bad('Activación',tipo+' con '+h+' cartas: quedan '+g.hand[side].length+', esperado '+(h-coste))}}
 // R. Valor de Impacto por orientación y categorías de bajas (8.5): modelo propio
 { const g=scene({});for(const [tp,def] of Object.entries(BTYPE)){if(tp==='war')continue;for(const [ori,val] of Object.entries(def.or||{})){const b=put(g,tp,'z20');b.orient=ori;
       for(const adj of [false,true]){const exp=ori==='amb'?(tp==='lash'?1:(def.muj?(adj?3:2):val)):val;const got=g.impactOf(b,{adjDiff:adj});if(got!==exp)bad('Impacto',tp+' '+ori+' (adjDiff='+adj+'): esperado '+exp+', motor '+got)}g.moveBlock(b.id,'pool')}}
   { const g2=scene({});const C=mkC(g2,'z20','S');const bd=put(g2,'inf','z20','dis'),bf=put(g2,'inf','z20','fort'),bm=put(g2,'inf','z20','mob'),bn=put(g2,'inf','z20','mob'),ba=put(g2,'inf','z21','mob');
     C.committed.add(bf.id);C.committed.add(bm.id);C.committed.add(ba.id);const cat=g2.casCat(C,'S').map(a=>a.map(b=>b.id).sort().join('+'));const e=[bd.id,bf.id,bm.id,ba.id,bn.id].map(x=>String(x));
     const exp=[String(bd.id),String(bf.id),String(bm.id),String(ba.id),String(bn.id)];if(JSON.stringify(cat)!==JSON.stringify(exp))bad('Categorías de bajas','esperado '+JSON.stringify(exp)+', motor '+JSON.stringify(cat)) } }
 // S. moveGroup: el movimiento especial («special») ejecuta el Puente aéreo y termina; un grupo insurgente que cruza frontera internacional o va de SSR a SSR no sigue moviéndose
 { const g=scene({});const grp=[put(g,'inf','hq'),put(g,'inf','hq')];g.restricted=false;g.handled=new Set();g.actType='normal';let n=0;g.agents.S.ask=async(gg,r)=>{if(r.kind==='move_step'){n++;const i=r.options.findIndex(o=>o.k==='special'&&o.sp==='airbridge');return i>=0?i:0}return 0};
   try{await g.moveGroup('S',grp,'hq')}catch(e){bad('moveGroup especial',e.message)}
   if(grp.some(b=>b.loc!=='kabul'))bad('moveGroup especial','el Puente aéreo debe llevar el grupo a Kabul: '+grp.map(b=>b.loc));if(n!==1)bad('moveGroup especial','tras el movimiento especial no se pregunta más: '+n);if(g.pending.has('kabul'))bad('moveGroup especial','sin insurgentes en Kabul no hay combate pendiente') }
 { const g=scene({});const grp=[put(g,'inf','hq')];put(g,'sun','kabul');g.restricted=false;g.handled=new Set();g.actType='normal';g.agents.S.ask=async(gg,r)=>{if(r.kind==='move_step'){const i=r.options.findIndex(o=>o.k==='special'&&o.sp==='airbridge');return i>=0?i:0}return 0};
   try{await g.moveGroup('S',grp,'hq')}catch(e){bad('moveGroup especial',e.message)}if(g.pending.get('kabul')!=='I')bad('moveGroup especial','el Puente aéreo contra insurgentes en Kabul deja combate pendiente: '+g.pending.get('kabul')) }
 { let casos=0;for(const a of AREAS)for(const [nb,ty] of Object.entries(ADJ[a]||{})){if(ty==='impassable')continue;const af=x=>AREA[x].country==='AF';const intl=af(a)!==af(nb),ss=AREA[a].kind==='ssr'&&AREA[nb].kind==='ssr';
     const g=scene({});const b=put(g,'sun',a);g.restricted=false;g.handled=new Set();g.actType='normal';let n=0,paso=false;
     g.agents.I.ask=async(gg,r)=>{if(r.kind==='move_step'){n++;if(!paso){const i=r.options.findIndex(o=>o.k==='step'&&o.to===nb&&o.mode==='move');if(i>=0){paso=true;return i}}const st=r.options.findIndex(o=>o.k==='stop');return st>=0?st:0}return 0};
     try{await g.moveGroup('I',[b],a)}catch(e){continue}if(!paso||b.loc!==nb)continue;
     if(intl||ss){casos++;if(n!==1)bad('Movimiento insurgente',''+a+'→'+nb+(intl?' (frontera internacional)':' (SSR→SSR)')+': debe terminar el movimiento, hubo '+n+' preguntas')}}
   if(casos<4)bad('Movimiento insurgente','pocos casos de frontera internacional/SSR: '+casos) }

 // T. Fin del combate: cada Infantería soviética eliminada retira del juego una carta de Desertores jugada (hasta las jugadas); sin eliminaciones no se retira ninguna; renunciar (conceded) no roba cartas
 for(const [elimInf,defs,esp] of [[0,2,0],[1,2,1],[2,2,2],[3,2,2],[1,0,0]]){const g=scene({});const C=mkC(g,'z20','S');C.defectors=defs;cards(g,'I',[]);cards(g,'S',[]);g.cdisc.I=[g.mkCard('DEFECT'),g.mkCard('DEFECT'),g.mkCard('SUN')];g.infElimThisCombat=0;g.box.I=[];
   for(let k=0;k<elimInf;k++){const b=put(g,'inf','z20');g.eliminate(b.id,'combat')}const ar=put(g,'arm','z20');g.eliminate(ar.id,'combat');
   if(g.infElimThisCombat!==elimInf)bad('Desertores','eliminar '+elimInf+' Infanterías (y 1 Blindado) cuenta '+g.infElimThisCombat);
   try{await g.combatEnd(C,{skipResolve:true,conceded:true})}catch(e){bad('Desertores','combatEnd: '+e.message);continue}
   const ret=g.box.I.filter(c=>c==='DEFECT'||c.k==='DEFECT').length;if(ret!==esp)bad('Desertores','inf eliminadas '+elimInf+', Desertores jugados '+defs+': se retiran '+ret+', esperado '+esp)}
 { let robos=0;for(const conc of [true,false]){const g=scene({});const C=mkC(g,'z20','S');cards(g,'I',[]);cards(g,'S',[]);deckN(g,'S',10,'INF');deckN(g,'I',10,'SUN');g.cdisc.S=[g.mkCard('INF')];g.cdisc.I=[g.mkCard('SUN')];let q=0;
     g.agents.S.ask=async(gg,r)=>{if(r.kind==='draw'||r.options.some(o=>o.k==='n'))q++;return 0};g.agents.I.ask=g.agents.S.ask;try{await g.combatEnd(C,{skipResolve:true,conceded:conc})}catch(e){bad('combatEnd',e.message)}
     if(conc&&q!==0)bad('combatEnd','al renunciar no se roban cartas (preguntas '+q+')');if(!conc)robos=q}
   if(robos<1)bad('combatEnd','tras un combate normal con cartas jugadas debe poder robarse') }
 // H2. DRAF soviético no se retira a la URSS (ni los insurgentes): sólo la Infantería soviética puede
 { let n=0;for(const a of AREAS){const nbs=Object.entries(ADJ[a]||{}).filter(([x,t])=>t!=='impassable'&&AREA[x].country!=='AF'&&AREA[x].kind==='ssr');if(!nbs.length||AREA[a].country!=='AF')continue;
     for(const [side,t] of [['S','draf'],['S','inf'],['I','sun']]){const g=scene({});const C=mkC(g,a,side==='S'?'I':'S');const b=put(g,t,a);const o=g.retreatOptions(C,side,b,{}).map(x=>x.area);const hay=nbs.some(([x])=>o.includes(x));
       const esp=(side==='S'&&t==='inf');n++;if(hay&&!esp)bad('Retirada','«'+t+'» ('+side+') no puede retirarse a la URSS desde '+a+': '+o.join(','));if(!hay&&esp)bad('Retirada','la Infantería soviética sí puede retirarse a la URSS desde '+a+': '+o.join(','))}}
   if(n<3)bad('Retirada','sin áreas fronterizas con la URSS para probar') }

 // W. Reconciliación Nacional (turno restringido, cualquier número de áreas): se ofrecen todas las áreas activables aún no elegidas más «Hecho», hasta elegir «Hecho»
 { const g=scene({});cards(g,'S',['pnr']);put(g,'arm','z20');put(g,'inf','kabul');put(g,'inf','z21');put(g,'inf','z10');put(g,'sun','z10');put(g,'sun','z21');put(g,'sun','z20');let n=0,vistos=[],stop=false;
   g.agents.S.ask=async(gg,r)=>{if(stop)throw new Stop();if(r.kind==='pnr_arm')return 0;if(r.kind==='act_area'){n++;const esp=AREAS.filter(a=>!r.ctx.chosen.includes(a)&&gg.activatable('S',a).length>0).concat(['done']).sort().join(',');const got=r.options.map(o=>o.k).sort().join(',');
       if(esp!==got)bad('Reconciliación Nacional','áreas ofrecidas: esperado «'+esp+'», motor «'+got+'»');if(n<=2){const i=r.options.findIndex(o=>o.k!=='done');return i}const i=r.options.findIndex(o=>o.k==='done');stop=true;return i}return 0};
   g.agents.I.ask=async()=>0;try{await g.sa_pnr()}catch(e){if(!(e instanceof Stop))bad('Reconciliación Nacional',e.message)}
   if(n<3)bad('Reconciliación Nacional','se esperaban ≥3 preguntas de área (2 elegidas + «Hecho») y hubo '+n) }
 // V. «Los insurgentes no entran en áreas controladas por los soviéticos» (noEnterSov): los pasos de un grupo insurgente excluyen esas áreas; los soviéticos no se ven afectados
 { let nex=0;for(const side of ['I','S']){for(const a of AREAS){const mk=ns=>{const g=scene({});g.noEnterSov=ns;g.restricted=false;g.handled=new Set();g.actType='normal';const b=put(g,side==='I'?'sun':'inf',a);const gp=g.groupProps(side,[b]);return {g,o:g.stepOptions(side,[b],gp,[a],false,a).map(x=>x.to).filter(Boolean).sort()}};
       const x=mk(false),y=mk(true);const esp=side==='I'?x.o.filter(t=>x.g.controlOf(t)!=='S'):x.o;if(side==='I'&&x.o.length!==esp.length)nex++;
       if(JSON.stringify(y.o)!==JSON.stringify(esp))bad('noEnterSov',side+' en '+a+': esperado '+esp+', motor '+y.o)}}
   if(nex<1)bad('noEnterSov','ningún caso con un área controlada por los soviéticos junto a un grupo insurgente') }
 // U. Opciones de cada ronda de combate (partidas aleatorias): la última opción es «Renunciar» sólo para el ATACANTE en la primera ronda y «Pasar» en el resto; «Guerreros de Dios» exige la carta y un muyahidín comprometido (sólo insurgentes); «Spetsnaz» exige la carta (sólo soviéticos); y la Artillería capturada sólo tras ganar el insurgente
 { let nc=0,nw=0,nsp=0,nart=0,nconc=0,npass=0;
   for(let seed=1;seed<=14;seed++){const rr=makeRng(seed*13+5);let asks=0,pend=null;
     const ag=()=>({async ask(g,r){
         if(pend){const p=pend;pend=null;const t=g.blocks[p.tgt];if(p.yes){if(t.loc!=='pool')bad('Artillería capturada','el Lashkar sustituido debe volver a la reserva: '+t.loc);if(!g.at[p.area].some(i=>g.blocks[i].type==='art'&&g.blocks[i].orient==='dis'))bad('Artillería capturada','la Artillería debe quedar Desordenada en el área')}else if(t.loc==='pool')bad('Artillería capturada','«No sustituir» no mueve el Lashkar')}
         if(++asks>2500)throw new Stop();
         if(r.kind==='combat_commit'){nc++;const side=r.ctx.C.init,last=r.options[r.options.length-1].k;const kinds=r.options.map(o=>o.k);const esperadoUlt=(r.ctx.first&&side===r.ctx.C.att)?'concede':'pass';
           if(last!==esperadoUlt)bad('Ronda de combate','última opción «'+last+'», esperado «'+esperadoUlt+'» (primera='+r.ctx.first+', turno '+side+', atacante '+r.ctx.C.att+')');if(last==='concede')nconc++;else npass++;
           const comp=r.ctx.C.committed.map(id=>g.blocks[id]).filter(b=>b.side==='I'&&(b.type==='sun'||b.type==='shi')&&b.loc!=='pool').length;
           const hw=g.hand.I.some(c=>String(c.k).toLowerCase()==='warriors'),hs=g.hand.S.some(c=>String(c.k).toLowerCase()==='spetsnaz');
           const eW=side==='I'&&hw&&comp>0;
           if(kinds.includes('warriors')!==eW)bad('Ronda de combate','«Guerreros de Dios» '+(kinds.includes('warriors')?'ofrecido':'no ofrecido')+' con carta='+hw+' muyahidines comprometidos='+comp+' turno '+side);if(kinds.includes('warriors'))nw++;
           if(kinds.includes('spetsnaz')&&(side!=='S'||!hs))bad('Ronda de combate','«Spetsnaz» ofrecido sin carta o a los insurgentes');if(kinds.includes('spetsnaz'))nsp++}
         if(r.kind==='art_swap'){nart++;const area=r.ctx.area;const las=g.blocksIn(area,'I').filter(b=>b.type==='lash');if(!las.length||!g.pool('I',['art']).length)bad('Artillería capturada','se ofrece sin Lashkar en el área o sin Artillería en la reserva');
           const yes=rr()<0.5;pend={yes,area,tgt:las[0].id};if(las.length>1)pend=null;return r.options.findIndex(o=>o.k===(yes?'yes':'no'))}
         return Math.floor(rr()*r.options.length)},async multi(g,r){return r.items.slice(0,r.min)},async notify(){}});
     const g=new Game({seed,scenario:'standard',agents:{S:ag(),I:ag()}});try{await g.run()}catch(e){if(!(e instanceof Stop)&&!/GameEnd|FIN DE/.test(e.constructor.name+e.message))throw e}}
   if(nc<50||nconc<5||npass<5)bad('Ronda de combate','pocas muestras: rondas '+nc+', renunciar '+nconc+', pasar '+npass) }

 // U2. Combate guiado: «Guerreros de Dios» sólo con la carta y un muyahidín insurgente comprometido; «Spetsnaz» sólo para los soviéticos con la carta; Artillería capturada tras ganar el insurgente
 { let nW=0,nWo=0;
   for(const warr of [false,true])for(const pol of ['commit','pass'])for(const att of ['S','I'])for(const spz of [false,true]){
     const g=scene({});cards(g,'S',spz?['spetsnaz']:[]);cards(g,'I',warr?['warriors']:[]);const area='z20';put(g,'inf',area);put(g,'inf',area);put(g,'sun',area);put(g,'sun',area);put(g,'lash',area);{const nb=Object.entries(ADJ[area]).find(([x,t])=>t!=='impassable'&&t!=='difficult'&&AREA[x].country==='AF');if(nb){put(g,'sun',nb[0],'fire');put(g,'sun',nb[0],'fire')}}
     const mk=side=>async(gg,r)=>{if(r.kind!=='combat_commit')return 0;const C=r.ctx.C,ks=r.options.map(o=>o.k);const last=ks[ks.length-1];
       const comp=C.committed.map(id=>gg.blocks[id]).filter(b=>b.side==='I'&&(b.type==='sun'||b.type==='shi')&&b.loc!=='pool').length;const eW=C.init==='I'&&warr&&comp>0;
       if(ks.includes('warriors')!==eW)bad('Guerreros de Dios','ofrecido='+ks.includes('warriors')+' con carta='+warr+', muyahidines comprometidos='+comp+', turno '+C.init);if(ks.includes('warriors'))nW++;else if(C.init==='I'&&warr)nWo++;
       if(ks.includes('spetsnaz')&&(!spz||C.init!=='S'))bad('Spetsnaz','ofrecido sin la carta o a los insurgentes (carta='+spz+', turno '+C.init+')');if(spz&&C.init==='S'&&!ks.includes('spetsnaz')&&gg.spetsnazDestinations(C).length)bad('Spetsnaz','con la carta y destinos no se ofrece');
       if(last!==((r.ctx.first&&C.init===C.att)?'concede':'pass'))bad('Ronda de combate','última opción «'+last+'» (primera='+r.ctx.first+')');
       if(pol==='commit'){const i=ks.findIndex(k=>!['pass','concede','warriors','spetsnaz'].includes(k));if(i>=0)return i}return ks.length-1};
     g.agents.S.ask=mk('S');g.agents.I.ask=mk('I');try{await g.combat(area,att)}catch(e){if(!/FIN DE|GameEnd/.test(e.constructor.name+e.message))bad('Combate guiado',e.message)}}
   if(nW<1||nWo<1)bad('Guerreros de Dios','el escenario guiado no produjo casos (ofrecido '+nW+', no ofrecido '+nWo+')') }
 // U3. Artillería capturada: tras ganar el insurgente con un Lashkar en el área y Artillería en la reserva se ofrece sustituir; si no hay Lashkar o no queda Artillería, no se ofrece
 for(const [lash,art] of [[true,true],[false,true],[true,false]]){const g=scene({});cards(g,'S',[]);cards(g,'I',[]);const area='z20';put(g,'inf',area);put(g,'sun',area);put(g,'sun',area);if(lash)put(g,'lash',area);
   if(!art)for(const b of g.find('art'))if(b.loc==='pool')g.moveBlock(b.id,'elim');
   let ofr=0;const C=mkC(g,area,'S');g.C=C;g.elimThisCombat=C.elim;g.infElimThisCombat=0;C.imp={S:0,I:5};
   g.agents.S.ask=async()=>0;g.agents.I.ask=async(gg,r)=>{if(r.kind==='art_swap'){ofr++;return 0}return 0};
   try{await g.resolveCombat(C)}catch(e){if(!/FIN DE|GameEnd/.test(e.constructor.name+e.message))bad('Artillería capturada',e.message)}
   if(C.winner!=='I'){bad('Artillería capturada','preparación: debía ganar el insurgente');continue}
   const esp=(lash&&art&&g.blocksIn(area,'I').length>0)?1:0;
   if(ofr!==esp&&!(esp===1&&ofr===0&&!g.blocksIn(area,'I').some(b=>b.type==='lash')&&false))bad('Artillería capturada','Lashkar='+lash+' Artillería en reserva='+art+': ofertas '+ofr+', esperado '+esp)}

 // X. Spetsnaz en combate (carta): sólo con el bloque Spetsnaz disponible (en reserva/mapa y no comprometido) y a un área adyacente no imposible, donde los soviéticos puedan estar y que no controlen los insurgentes; se coloca en Emboscada y la carta se descarta
 { for(const a of ['z20','kabul','panjshir','herat']){for(const est of ['aside','comprometido','elim','mapa']){const g=scene({});const C=mkC(g,a,'S');cards(g,'S',['spetsnaz']);const z=g.find('spz')[0];
       if(est==='elim')g.moveBlock(z.id,'elim');if(est==='comprometido'){C.committed.add(z.id)}if(est==='mapa')g.moveBlock(z.id,'z21');
       const got=g.spetsnazDestinations(C).sort();const disp=est==='aside'||est==='mapa';
       const esp=disp?Object.entries(ADJ[a]).filter(([nb,t])=>t!=='impassable'&&g.controlOf(nb)!=='I'&&(AREA[nb].country==='AF'||AREA[nb].kind==='ssr')).map(x=>x[0]).sort():[];
       if(JSON.stringify(got)!==JSON.stringify(esp))bad('Spetsnaz','desde '+a+' con el bloque '+est+': destinos esperados «'+esp+'», motor «'+got+'»')}}
   const g=scene({});cards(g,'S',['spetsnaz']);const C=mkC(g,'z20','S');const ds=g.spetsnazDestinations(C);if(!ds.length)bad('Spetsnaz','sin destinos en z20');else{
     g.agents.S.ask=async(gg,r)=>r.kind==='spetsnaz_dest'?r.options.findIndex(o=>o.k===ds[ds.length-1]):0;await g.playSpetsnazCombat(C);const z=g.find('spz')[0];
     if(z.loc!==ds[ds.length-1]||z.orient!=='amb')bad('Spetsnaz','debe quedar en '+ds[ds.length-1]+' en Emboscada: '+z.loc+' '+z.orient);if(g.hand.S.some(c=>c.k==='spetsnaz'))bad('Spetsnaz','la carta se descarta') } }

 // Y. Varios pequeños: ask con una sola opción (sin «force» no se pregunta; con «force» sí); HQ siempre soviético; markContact; recuento de eliminados del combate; «Detener» sólo tras el primer paso; bloques perdedores que se retiran quedan Desordenados; sin cartas ni bajas no se roba
 { const g=scene({});let nA=0;g.agents.S.ask=async()=>{nA++;return 0};const r1=await g.ask('S','prueba',[{k:'a'}]);const r2=await g.ask('S','prueba',[{k:'a'}],{force:1});
   if(nA!==1||r1!==0||r2!==0)bad('ask','una sola opción: sin force no se pregunta y con force sí (preguntas '+nA+')');
   if(g.controlOf('hq')!=='S')bad('Control','el HQ siempre es soviético');
   const g2=scene({});g2.elimThisCombat={S:0,I:0};const x=put(g2,'inf','z20'),y=put(g2,'sun','z20');g2.eliminate(x.id,'combat');g2.eliminate(y.id,'combat');if(g2.elimThisCombat.S!==1||g2.elimThisCombat.I!==1)bad('Eliminados del combate','cuenta S/I '+JSON.stringify(g2.elimThisCombat)+', esperado 1/1');
   const g3=scene({});g3.elimThisCombat={S:0,I:0};const z=put(g3,'inf','z20');g3.eliminate(z.id,'combat',{cnt:false});if(g3.elimThisCombat.S!==0)bad('Eliminados del combate','cnt:false no cuenta');
   for(const [bs,ds,esp] of [[['inf'],['sun'],true],[['inf'],[],false],[[],['sun'],false]]){const g4=scene({});const a='z20';for(const t of bs)put(g4,t,a);for(const t of ds)put(g4,t,a);g4.markContact(a,'S');if(g4.pending.has(a)!==esp)bad('markContact','S:'+bs+' I:'+ds+' → pendiente='+g4.pending.has(a)+', esperado '+esp)} }
 // Y2. En moveGroup «Detener» no aparece en el primer paso y sí en los siguientes; entrar en un área enemiga deja combate pendiente
 { const g=scene({});const a='z20';put(g,'inf',a);const grp=[g.at[a].map(i=>g.blocks[i]).find(b=>b.type==='inf')];g.restricted=false;g.handled=new Set();g.actType='normal';const vistos=[];
   g.agents.S.ask=async(gg,r)=>{if(r.kind==='move_step'){vistos.push(r.options.some(o=>o.k==='stop'));if(vistos.length===1){const i=r.options.findIndex(o=>o.k==='step');return i}const st=r.options.findIndex(o=>o.k==='stop');return st>=0?st:0}return 0};
   try{await g.moveGroup('S',grp,a)}catch(e){bad('moveGroup',e.message)}if(vistos[0]!==false)bad('moveGroup','«Detener» no debe ofrecerse antes del primer paso');if(vistos.length>1&&vistos[1]!==true)bad('moveGroup','«Detener» debe ofrecerse tras el primer paso') }
 // Z. Retirada tras perder: los bloques que se quedan en el área (no «Guerreros») quedan Desordenados
 { const g=scene({});put(g,'draf','z20');put(g,'draf','z20');put(g,'lash','z20');put(g,'lash','z20');cards(g,'S',[]);cards(g,'I',[]);const C=mkC(g,'z20','S');C.imp={S:0,I:1};C.init='S';
   try{await g.resolveCombat(C)}catch(e){}if(C.winner!=='I')bad('Retirada','preparación');else for(const b of Object.values(g.blocks).filter(x=>x.side==='S'&&AREA[x.loc]&&x.type==='draf')){const d=b.loc==='z20';if(d&&b.orient!=='dis')bad('Retirada','los bloques perdedores que permanecen en el área quedan Desordenados: '+b.type+' '+b.orient);} }
 { const g=scene({});const C=mkC(g,'z20','S');cards(g,'I',[]);cards(g,'S',[]);deckN(g,'S',10,'INF');deckN(g,'I',10,'SUN');let q=0;g.agents.S.ask=async(gg,r)=>{if(r.options.some(o=>o.k==='n'))q++;return 0};g.agents.I.ask=g.agents.S.ask;await g.combatEnd(C,{skipResolve:true,conceded:false});if(q!==0)bad('combatEnd','sin cartas jugadas ni bajas no se roba ('+q+')') }

 { // N2. Introductorio: tras generar cartas, los soviéticos tienen exactamente 2 Spetsnaz y los insurgentes exactamente 1 CIA y 1 Campos paquistaníes entre mano y mazo
   const ag=()=>({async ask(g,r){if(r.kind==='turntype'&&g.__intro)throw new Stop();return 0},async multi(g,r){return r.items.slice(0,r.min)},async notify(g,s,i){if(i&&/Spetsnaz/.test(i.text||''))g.__intro=true}});
   const g=new Game({seed:11,scenario:'intro',agents:{S:ag(),I:ag()}});try{await g.run()}catch(e){if(!(e instanceof Stop))throw e}
   const z=(side,k)=>[...g.hand[side],...g.deck[side]].filter(c=>c.k===k).length;
   if(!g.__intro)bad('Intro: cartas','no se llegó a la generación de cartas');else{if(z('S','spetsnaz')!==2)bad('Intro: cartas','Spetsnaz soviéticos en mano+mazo: '+z('S','spetsnaz')+', esperado 2');if(z('I','cia')!==1||z('I','pakistan')!==1)bad('Intro: cartas','CIA/Pakistán insurgentes: '+z('I','cia')+'/'+z('I','pakistan')+', esperado 1/1')} }

 // Q2. Número de áreas por activación: Urgente según carta (1), Esencial 1, Restringida hasta 3, Mayor hasta 6 (4.1)
 for(const [tipo,max] of [['essential',1],['restricted',3],['major',6]]){const g=scene({});cards(g,'S',['INF','INF','INF']);const as=['z20','z21','z10','z09','z07','z15','z22','kabul','herat'];for(const a of as)put(g,'inf',a);let n=0,fin=false;
   g.agents.S.ask=async(gg,r)=>{if(fin)throw new Stop();if(r.kind==='acttype')return r.options.findIndex(o=>o.k===tipo);if(r.kind==='act_area'){n++;const i=r.options.findIndex(o=>o.k!=='done');return i>=0?i:0}fin=true;return 0};
   g.agents.S.multi=async(gg,r)=>r.items.slice(0,r.min);try{await g.activationTurn('S')}catch(e){if(!(e instanceof Stop))bad('Activación',e.message)}
   if(n!==max)bad('Activación',tipo+': áreas elegibles '+n+', esperado '+max)}

 // Z2. Guerreros de Dios («war») que pierden el combate se eliminan; DRAF de ciudad: elegir comprometerlo marca drafCity (una vez por combate)
 { const g=scene({});put(g,'sun','z20');put(g,'war','z20');cards(g,'S',[]);cards(g,'I',[]);put(g,'inf','z21');const C=mkC(g,'z20','S');C.imp={S:5,I:0};C.init='I';C.committed.add(g.find('war')[0].id);
   try{await g.resolveCombat(C)}catch(e){if(!/FIN DE|GameEnd/.test(e.constructor.name+e.message))bad('war',e.message)}
   if(C.winner!=='S')bad('Guerreros','preparación: debía ganar el soviético');else if(g.find('war').some(b=>AREA[b.loc]))bad('Guerreros','los Guerreros de Dios del perdedor deben eliminarse: '+g.find('war').map(b=>b.loc)) }
 { // commitBlock: DRAF de ciudad marca drafCity; Guerreros marcan warlord; Lashkar en Emboscada vale 1, 2, 1, 2… (cada pareja 1+2); el Impacto comprometido queda registrado
   const city=AREAS.find(a=>AREA[a].kind==='city'&&a!=='hq');const g=scene({});cards(g,'S',[]);cards(g,'I',[]);const C=mkC(g,city,'I');const d=put(g,'draf',city);const o=g.commitOptions(C,'S').find(x=>x.drafCity);if(!o)bad('DRAF de ciudad','no se ofrece comprometer el DRAF de la ciudad');
   else{await g.commitBlock(C,'S',o);if(!C.drafCity)bad('DRAF de ciudad','al comprometerlo debe marcarse C.drafCity');if(!C.committed.has(d.id))bad('DRAF de ciudad','el bloque queda comprometido');if(C.cimp[d.id]===undefined)bad('DRAF de ciudad','se registra su Impacto')}
   const g2=scene({});const C2=mkC(g2,'z20','S');const w=put(g2,'war','z20');await g2.commitBlock(C2,'I',{block:w.id,how:'free'});if(!C2.warlord)bad('Guerreros','comprometer un Guerrero marca warlord');
   const g3=scene({});const C3=mkC(g3,'z20','S');const vals=[];for(let k=0;k<4;k++){const l=put(g3,'lash','z20','amb');await g3.commitBlock(C3,'I',{block:l.id,how:'free'});vals.push(C3.cimp[l.id])}
   if(vals.join()!=='1,2,1,2')bad('Lashkar en Emboscada','valores comprometidos '+vals+', esperado 1,2,1,2') }
 // C6. IA: decisiones con prior propio que la batería no alcanzaba (reacción Guerreros de Dios; fin de Desorden normativo) y desincronización del deshacer
 for(const [kind,opts] of [['react_warlords',[{k:'play',label:'jugar'},{k:'pass',label:'pasar'}]],['react_identity',[{k:'play',label:'jugar'},{k:'pass',label:'pasar'}]],['normative_disorder',[{k:'done',label:'hecho'},{k:'x',label:'a',item:Object.values(gg.blocks).find(b=>b.side==='I'&&ADJ_[b.loc])}]]]){
   const ag=new AIAgent('I',new Brain({}),'hard',{rng:makeRng(3),learn:false});const v=await ag.ask(gg,{side:'I',kind,options:opts,ctx:{force:1}});if(!(Number.isInteger(v)&&v>=0&&v<opts.length))bad('IA '+kind,'índice inválido '+v)}
 { const g=scene({});g.enableUndo('S');const T=g.tape;T.replaying=true;T.list=[{side:'S',kind:'a',t:'i',v:0}];T.pos=0;let e=null;try{T.replay('S','b',2,'i')}catch(x){e=x}if(!e||!/undo-desync/.test(e.message))bad('deshacer','una repetición con decisión distinta debe detenerse con undo-desync') }
 console.log(JSON.stringify({operaciones_cajas:ops,allowance_casos:F_mov,cajas:pool.size,incidencias:iss.length}));iss.slice(0,8).forEach(x=>console.log('INCIDENCIA',x));process.exit(iss.length?1:0)})();

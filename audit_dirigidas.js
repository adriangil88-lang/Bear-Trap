// Pruebas dirigidas del oráculo 20: cubren lo que la cobertura V8 de la batería dejó sin ejecutar.
//  A. Regla 2.3.5 «Cajas de reserva» (6 cajas: 3 de ciudad, que sólo valen para su ciudad, y 3 de Ejército, para cualquier área; una caja no puede servir a dos áreas;
//     un área vacía no usa caja). Modelo propio independiente del motor, comparado en 4000 operaciones aleatorias (mover bloques, asignar, cambiar, soltar, limpiar).
//  B. IA: Brain.bump/export; aprendizaje REINFORCE (tras ganar sube la probabilidad de lo elegido, tras perder baja; pesos acotados a ±4; la línea base se mueve);
//     recompensa final (ganar 1 > empatar > perder, perder por poco mejor que por mucho); decisiones art_lash y warlord_place con resultado válido y determinista.
// Uso: node audit_dirigidas.js [MUT]
const m=require('./lib.js');const {Game,AREA,AREAS,Brain,AIAgent,makeRng,outcomeReward,BTYPE,ADJ}=m;const ADJ_=ADJ;const MUT=+process.argv[2]||0;
const iss=[];const bad=(k,d)=>{if(iss.length<20)iss.push(k+': '+d)};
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
 const H=require('./cov/h.js');const {scene,put,cards}=H;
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
 // C6. IA: decisiones con prior propio que la batería no alcanzaba (reacción Guerreros de Dios; fin de Desorden normativo) y desincronización del deshacer
 for(const [kind,opts] of [['react_warlords',[{k:'play',label:'jugar'},{k:'pass',label:'pasar'}]],['react_identity',[{k:'play',label:'jugar'},{k:'pass',label:'pasar'}]],['normative_disorder',[{k:'done',label:'hecho'},{k:'x',label:'a',item:Object.values(gg.blocks).find(b=>b.side==='I'&&ADJ_[b.loc])}]]]){
   const ag=new AIAgent('I',new Brain({}),'hard',{rng:makeRng(3),learn:false});const v=await ag.ask(gg,{side:'I',kind,options:opts,ctx:{force:1}});if(!(Number.isInteger(v)&&v>=0&&v<opts.length))bad('IA '+kind,'índice inválido '+v)}
 { const g=scene({});g.enableUndo('S');const T=g.tape;T.replaying=true;T.list=[{side:'S',kind:'a',t:'i',v:0}];T.pos=0;let e=null;try{T.replay('S','b',2,'i')}catch(x){e=x}if(!e||!/undo-desync/.test(e.message))bad('deshacer','una repetición con decisión distinta debe detenerse con undo-desync') }
 console.log(JSON.stringify({operaciones_cajas:ops,cajas:pool.size,incidencias:iss.length}));iss.slice(0,8).forEach(x=>console.log('INCIDENCIA',x));process.exit(iss.length?1:0)})();

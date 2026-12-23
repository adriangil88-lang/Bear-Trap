// Oráculo 21: MUTACIÓN AUTOMÁTICA DEL MOTOR (mide la FUERZA de toda la batería de oráculos). Genera mutantes del código del motor con operadores clásicos
// (=== ↔ !==, > ↔ >=, < ↔ <=, && ↔ ||, constantes numéricas ±1, negación de condiciones if), ejecuta una batería rápida de oráculos con cada mutante cargado en
// lugar del motor y exige que ALGUNA prueba falle («mutante muerto»). Un mutante que sobrevive es código cuyo cambio ningún oráculo nota: o es equivalente
// (mismo comportamiento) o es un hueco de verificación. Cada superviviente debe estar clasificado dentro de este oráculo (lista EQUIV con su motivo).
// Uso: node audit_mutantes.js M semilla salida.json [archivo_filtro]
const fs=require('fs'),cp=require('child_process'),path=require('path');
const M=+process.argv[2]||40,SEED=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_mutantes.json',FILT=(process.argv[5]&&process.argv[5]!=='profunda')?process.argv[5]:'';
const FILES=['02_game','02b_scen','03_turn','04_move','05_combat','06_cards'].filter(f=>!FILT||f.includes(FILT));
const BAT=[['cov/run.js'],['rules_test.js'],['audit_victory.js'],['audit_dirigidas.js'],['audit_play.js','6','1','/tmp/mt_p.json'],['audit_cards.js','80','1','/tmp/mt_c.json'],['audit_trans.js','6','1','/tmp/mt_t.json'],['audit_react.js','150','1','/tmp/mt_r.json'],['audit_branch.js','2','1','/tmp/mt_b.json'],['audit_meta.js','3','1','/tmp/mt_m.json'],['audit_setup.js'],['audit_oracles2.js','4','1','/tmp/mt_o.json']];
const rng=(s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296})(SEED*7919+13);
// ---- sitios de mutación ----
const OPS=[['===','!=='],['!==','==='],['>=','>'],['<=','<'],['&&','||'],['||','&&']];
function sitios(f,t){const out=[];const lines=t.split('\n');let off=0;
  for(let li=0;li<lines.length;li++){const L=lines[li];const code=L.replace(/\/\/.*$/,'');const strs=[];const rx=/(['"`])(?:\\.|(?!\1).)*\1/g;let mm;while((mm=rx.exec(code)))strs.push([mm.index,mm.index+mm[0].length]);
    const inStr=i=>strs.some(([a,b])=>i>=a&&i<b);
    if(!/^\s*(\/\/|\*|\/\*)/.test(L)){
      for(const [a,b] of OPS){let i=-1;while((i=code.indexOf(a,i+1))>=0){if(inStr(i))continue;if(a==='>='&&code[i-1]==='>')continue;if((a==='&&'||a==='||')&&(code[i+2]==='='))continue;out.push({f,li,col:i,a,b,off:off+i,kind:'op'})}}
      // < y > sueltos (no =>, no <=, no >=, no genéricos de plantillas)
      for(const [a,b] of [['>','>='],['<','<=']]){let i=-1;while((i=code.indexOf(a,i+1))>=0){if(inStr(i))continue;const p=code[i-1],n=code[i+1];if(n==='='||p==='='||p===a||n===a||p==='-'||p==='<'||n==='/'||(a==='<'&&/[A-Za-z_$]/.test(n)&&!/[\w)\]]\s*$/.test(code.slice(0,i))))continue;if(a==='>'&&p==='=')continue;out.push({f,li,col:i,a,b,off:off+i,kind:'op'})}}
      // constantes pequeñas 1..9 en llamadas adjFatigue/adjControl/draw/impact
      const rc=/(adjFatigue|adjControl|draw|geneva\+=|control\+=|fatigue\+=)\(?\s*(-?)([1-9])\b/g;let m2;while((m2=rc.exec(code))){const i=m2.index+m2[0].length-1;if(!inStr(i))out.push({f,li,col:i,a:m2[3],b:String(+m2[3]+1),off:off+i,kind:'const'})}
      // if(cond) → if(!(cond)) sólo en if simples de una línea
      const ri=/\bif\(/g;let m3;while((m3=ri.exec(code))){if(inStr(m3.index))continue;let d=1,j=m3.index+3;while(j<code.length&&d>0){j++;if(code[j]==='(')d++;else if(code[j]===')')d--}if(d===0)out.push({f,li,col:m3.index+3,end:j,a:code.slice(m3.index+3,j+1),b:'(!'+code.slice(m3.index+3,j+1)+')',off:off+m3.index+3,kind:'neg'})}
    }off+=L.length+1}
  return out}
const ALL=[];const SRC={};for(const f of FILES){SRC[f]=fs.readFileSync('src/'+f+'.js','utf8');for(const s of sitios(f,SRC[f]))ALL.push(s)}
// muestreo
const pick=[];const used=new Set();while(pick.length<Math.min(M,ALL.length)){const i=Math.floor(rng()*ALL.length);if(used.has(i))continue;used.add(i);pick.push(ALL[i])}
function aplicar(s){const t=SRC[s.f];if(s.kind==='neg')return t.slice(0,s.off)+s.b+t.slice(s.off+s.a.length);return t.slice(0,s.off)+s.b+t.slice(s.off+s.a.length)}
const BAT2=[['undo_test.js'],['undo_test2.js'],['save_test.js'],['remote_test.js'],['audit_play.js','25','7','/tmp/mt2_p.json'],['audit_cards.js','800','7','/tmp/mt2_c.json'],['audit_trans.js','25','7','/tmp/mt2_t.json'],['audit_react.js','800','7','/tmp/mt2_r.json'],['audit_branch.js','6','7','/tmp/mt2_b.json'],['audit_branch2.js','5','7','/tmp/mt2_b2.json'],['audit_meta.js','8','7','/tmp/mt2_m.json'],['audit_robust.js','10','7','/tmp/mt2_ro.json'],['audit_turns.js','10','7','/tmp/mt2_tu.json'],['audit_oracles2.js','10','7','/tmp/mt2_o.json'],['audit_info.js','6','7','/tmp/mt2_i.json'],['audit_logleak.js','4','7','/tmp/mt2_l.json']];
const EQUIV=[ // [archivo, fragmento de la línea (primeros 150 caracteres), motivo]. 'EQUIV:' = mismo comportamiento observable; 'HUECO:' = comportamiento real sin prueba que lo vigile (límite declarado)
 ['04_move',"if(opts.length===0||(opts.length===1&&opts[0].k==='stop'))break;","EQUIV: tras el primer paso siempre existe «Detener», así que sólo hay 0 ó ≥2 opciones al empezar (comprobado: ninguna área ofrece exactamente 1) y [«Detener»] sola da el mismo resultado al preguntar con una sola opción"],
 ['04_move','&&false)continue',"EQUIV: código desactivado a propósito (condición terminada en &&false)"],
 ['04_move',"const las=grp.filter(b=>b.type==='lash'&&b.loc===area)","HUECO: sustitución de un Lashkar por Artillería capturada al arrollar: el filtro de Lashkar presentes en el área no tiene prueba propia"],
 ['05_combat',"if(this.infElimThisCombat>0&&C.defectors>0){","EQUIV: con 0 infanterías eliminadas el bucle no retira ninguna carta (n=0)"],
 ['05_combat',"if(list.length>1){","HUECO: con un solo combate pendiente el motor preguntaría el orden con una única opción (ventana innecesaria, sin efecto en las reglas)"],
 ['02b_scen','Handicap',"EQUIV: sólo el texto del registro de partida («Handicap…») cuando hay ventaja inicial"],
 ['03_turn',"title:'Escenario introductorio'","EQUIV: sólo el texto de la ventana informativa (qué bando se menciona); el efecto sobre las cartas lo vigila la prueba N"],
 ['06_cards',"opt:o[j].k==='a'?0:1","EQUIV: sólo el índice de la imagen mostrada en la ventana de Leones del Panjshir (no cambia el efecto)"],
 ['03_turn',"if(this.hand.I.length>=3&&this.pool(I,['sun','shi']).length&&AREAS.some(","HUECO: oferta de «colocar muyahidín» al reforzar: la prueba O comprueba la mano y la reserva pero la combinación «reserva vacía con insurgentes en el mapa» no aparece en las partidas de muestra"],
 ['02_game',"if(chosen.length>=min)opts.push({k:'done'","HUECO: en selección múltiple «Hecho» aparece al llegar al mínimo; sólo vigilado indirectamente por las partidas de ramificación"],
 ['06_cards',"if(!o.length||!z){if(z&&z0&&AREA[z0])","HUECO: salida de la carta cuando no hay destino válido (rama rara, sin prueba dirigida)"],
 ['02b_scen',"if(b.type!=='draf')nonD++","HUECO: recuento de bloques no DRAF en el escenario (reparto inicial); la prueba de preparación lo cubre de forma indirecta"],
 ['02b_scen',"copies[k]-addI.filter","HUECO: copias disponibles al elegir cartas iniciales insurgentes: sin prueba dirigida"],
 ['02b_scen',"Object.values(this.dev).filter(Boolean).length>=10","HUECO: tope de 10 pueblos desarrollados al preparar la partida"],
 ['02_game',"else if(b.type==='spz')","EQUIV: rama inalcanzable (removeBlock sólo se llama con Rumores soviéticos o bloques insurgentes; lo vigila la prueba C3)"],
 ['05_combat',"if(!first||side!==att){ }","EQUIV: bloque vacío (no hace nada con ninguna condición)"],
 ['04_move',"if(side===I&&(isIntl(from,to)||(isSSR(from)&&isSSR(to))))break;","HUECO: parada del movimiento insurgente tras cruzar frontera internacional o entre SSR: la prueba S cubre el paso normal, no la rama de arrollamiento (hay dos copias de la línea)"],
 ['03_turn',"for(const b of this.onMap(side))if(b.orient==='dis')b.orient='mob'","HUECO: los bloques Desordenados pasan a Movilizados al activar: sin prueba dirigida"],
 ['03_turn',"if(side===S){","HUECO: paso 5 del refuerzo soviético (ciudades controladas): sin prueba dirigida"],
 ['05_combat',"const z=this.find('spz').find(b=>(b.loc==='aside'||AREA[b.loc])&&!C.committed.has(b.id))","EQUIV (línea de colocación; la de destinos la vigila la prueba X): sólo existe un bloque Spetsnaz, así que comprobar o no que no esté comprometido da el mismo resultado"],
 ['02_game',"this.logs=[];this.onLog=opts.onLog||null;","HUECO: si se pasa un onLog el motor lo conserva (retransmisión del registro a la interfaz); la interfaz se vigila con los oráculos 13 y 14"],
 ['05_combat',"pool=pool.filter(x=>x!==pick);rem-=this.casValue(C,pick);","HUECO: tras elegir una baja se retira de las candidatas y baja el resto por su valor: sin prueba dirigida del bucle de bajas"],
 ['02_game',"end(w,r){if(this.over)return;this.over={winner:w,reason:r};","EQUIV: sólo el texto del registro («victoria soviética/insurgente»)"],
 ['02_game',"find(type,loc){return Object.values(this.blocks)","HUECO: búsqueda de bloques por tipo y lugar: los llamadores con lugar no tienen prueba propia"],
 ['06_cards',"if(placed.length)await this.notify([S,I],{kind:'info',title:'Corazones y mentes'","EQUIV: sólo evita (o no) una ventana informativa vacía cuando no se colocó ningún DRAF"],
 ['05_combat',"if(o.length===1&&o[0].k==='pass'&&false)j=0;","EQUIV: código desactivado a propósito (condición terminada en &&false)"],
 ['05_combat',"const key=b.type+'|'+b.orient+'|'+how+'|'+(card||'')","HUECO: agrupación de opciones de compromiso iguales (distinguir carta, origen y DRAF de ciudad): sin prueba con varias cartas distintas"],
 ['04_move',"const bkey=(a,b)=>a<b?a+'|'+b:b+'|'+a;","EQUIV: la clave de frontera sólo se usa con a≠b, y a<b o a<=b dan la misma clave"],
 ['05_combat',"let winner=C.imp.S>C.imp.I?S:(C.imp.I>C.imp.S?I:(C.warlord?I:S));","EQUIV: la línea siguiente recalcula el ganador a partir de la iniciativa (probada por la prueba E), así que este valor se sobrescribe"],
 ['03_turn',"}catch(e){if(e instanceof GameEnd)return this.over;throw e}","EQUIV: GameEnd sólo se lanza dentro de este bloque y el resultado devuelto es el mismo estado final"],
 ['02_game',"this.say(info.text||info.title||'',{info:1});","EQUIV: sólo el texto del registro cuando una ventana informativa no trae texto"],
 ['02_game',"if(ag&&ag.notify)await ag.notify(this,s,info)","EQUIV: todos los agentes reales implementan notify; la guarda sólo protege agentes de prueba"],
 ['02_game',"if(!this.pending.size||true){","EQUIV: condición forzada a verdadero a propósito (||true)"],
 ['06_cards',"if(n>0){const cc=await this.askMulti(I,'normative_discard'","HUECO: Disciplina normativa: sólo se pide descartar si hay descartes que hacer; sin prueba dirigida"],
 ['06_cards',"while(left>0){","HUECO: bucle de reparto de bajas de Ataques aéreos; sin prueba dirigida"],
 ['06_cards',"const bl=[];for(const a of [C.area,...Object.keys(ADJ[C.area])])","HUECO: bloques insurgentes alcanzables por la carta en el área y adyacentes (sin Rumores ni Guerreros): sin prueba dirigida"],
 ['06_cards',"const ors=this.orientsOf(b);if(ors.length<2)continue;","HUECO: cambio de orientación de un bloque con una única orientación posible: sin prueba dirigida"],
 ['02b_scen',"if(need>0){","HUECO: robo inicial de cartas hasta el máximo en la preparación"],
 ['02b_scen',"const oo=[];for(let n=need;n>=0;n--)oo.push({k:'r'+n","HUECO: opciones de robo al preparar la partida (de «hasta el máximo» a «No robar»)"],
 ['04_move',"if(ors.length){","HUECO: cambio de orientación opcional tras mover: sólo se ofrece si hay orientaciones alternativas; sin prueba dirigida"],
 ['04_move',"if(bs.length>1&&!this.urgentOnly){","HUECO: elección de qué bloques activar cuando hay varios en el área (excepto en Urgente): sin prueba dirigida"],
 ['04_move',"if(side===I&&this.lastOverrunStop){this.lastOverrunStop=false;break}","HUECO: parada del movimiento insurgente tras arrollar (rama de arrollamiento)"],
 ['05_combat',"const lc3=await this.loyalty(C,S,d);if(!lc3){C.imp.S-=1}}","HUECO: resta de 1 Impacto soviético cuando los insurgentes eliminan a un DRAF con KhAD durante el desafío de lealtad tras un Defecto"],
 ['05_combat',"if(o&&o.adj&&o.how==='card'&&this.blocksIn(b.loc,other(winner)).length){b.orient='dis'","HUECO: bloques ganadores comprometidos por carta desde áreas adyacentes quedan Desordenados si allí hay enemigos"],
 ['03_turn',"if(side===I)await this.ebpReaction();","HUECO: reacción de «Ayuda a los insurgentes» tras la activación insurgente"],
 ['05_combat',"for(const b of retreating){if(b.loc===area&&b.type!=='war'){b.orient='dis'}}","EQUIV: los bloques que se retiran ya quedan Desordenados al retirarse, así que ampliar la condición no cambia nada observable"],
 ['03_turn',"const areas=AREAS.filter(a=>isAfg(a)&&!isCity(a)&&!this.isTown(a)&&this.controlOf(a)!==S);","HUECO: áreas afganas rurales no controladas por los soviéticos (elegibles para el efecto de la carta): sin prueba dirigida"],
 ['02b_scen',"const ts=[...new Set(sov.filter(b=>b.loc==='pool'||b.loc==='aside'&&b===spz)","HUECO: elección de qué tipos de bloques soviéticos desplegar en la preparación (DRAF o hasta 1 no-DRAF)"],
 ['04_move',"if(canOver&&gp.n>=need)res.push({k:'step',to:nb,mode:'overrun'","HUECO: Arrollar exige tener al menos tantos bloques como enemigos (n≥need): el límite exacto n=need no tiene prueba"],
 ['03_turn',"if(!ks.length)break;","HUECO: elección de carta inicial insurgente cuando no quedan clases por añadir"],
];
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
function runBat(dir,B=BAT){for(const c of B){const p=cp.spawnSync('node',c,{cwd:process.cwd(),env:{...process.env,BT_SRC:dir},timeout:120000,encoding:'utf8'});if(p.status!==0)return c.join(' ')+(p.error?' (tiempo)':'')}return null}
(async()=>{for(const e of EQUIV){if(!SRC[e[0]]||!SRC[e[0]].split('\n').some(l=>l.trim().slice(0,150).includes(e[1]))){console.log('EQUIV OBSOLETA (no coincide con ninguna línea del motor): '+e[0]+' '+e[1]);process.exit(3)}}const base=runBat(process.cwd())||(process.argv.includes('profunda')?runBat(process.cwd(),BAT2):null);if(base){console.log('LA BATERÍA BASE FALLA: '+base);process.exit(2)}
 const res={mutantes:0,muertos:0,invalidos:0,vivos:[],porArchivo:{},limites:['Mutación por operadores sintácticos sobre 02_game, 02b_scen, 03_turn, 04_move, 05_combat y 06_cards; no se mutan la IA, el deshacer ni la interfaz.','La batería es la rápida (12 procesos, ~10 s): un superviviente puede morir con la batería completa; se anota para revisión, no es prueba de error del motor.','Hay mutantes equivalentes (mismo comportamiento): se clasifican a mano en EQUIV.']};
 let k=0;for(const s of pick){k++;const dir='/tmp/mut_'+process.pid;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir+'/src',{recursive:true});
   for(const n of names)fs.writeFileSync(dir+'/src/'+n+'.js',n===s.f?aplicar(s):(SRC[n]||fs.readFileSync('src/'+n+'.js','utf8')));
   try{new Function(names.map(n=>fs.readFileSync(dir+'/src/'+n+'.js','utf8')).join('\n'))}catch(e){res.invalidos++;continue}
   const L=SRC[s.f].split('\n')[s.li].trim().slice(0,150);res.mutantes++;let kill=runBat(dir),fase=1;if(!kill&&process.argv.includes('profunda')){kill=runBat(dir,BAT2);fase=2}res.porArchivo[s.f]=res.porArchivo[s.f]||{n:0,vivos:0};res.porArchivo[s.f].n++;
   if(kill)res.muertos++;else{const eq=EQUIV.find(e=>e[0]===s.f&&L.includes(e[1]));res.porArchivo[s.f].vivos++;res.vivos.push({fase2:fase===2,archivo:s.f,linea:s.li+1,col:s.col,cambio:s.a.slice(0,40)+' → '+s.b.slice(0,40),texto:L,equiv:eq?eq[2]:null})}
   process.stderr.write((kill?(fase===2?'X':'x'):'V')+(k%50===0?'\n':''))}
 fs.rmSync('/tmp/mut_'+process.pid,{recursive:true,force:true});res.puntuacion=+(100*res.muertos/Math.max(1,res.mutantes)).toFixed(1);res.sin_clasificar=res.vivos.filter(v=>!v.equiv).length;res.equivalentes=res.vivos.filter(v=>v.equiv&&v.equiv.startsWith('EQUIV')).length;res.huecos=res.vivos.filter(v=>v.equiv&&v.equiv.startsWith('HUECO')).length;res.puntuacion_ajustada=+(100*res.muertos/Math.max(1,res.mutantes-res.equivalentes)).toFixed(1);
 fs.writeFileSync(OUT,JSON.stringify(res,null,1));console.log(JSON.stringify({mutantes:res.mutantes,muertos:res.muertos,invalidos:res.invalidos,puntuacion:res.puntuacion,vivos:res.vivos.length,sin_clasificar:res.sin_clasificar,equivalentes:res.equivalentes,huecos:res.huecos,ajustada:res.puntuacion_ajustada,porArchivo:res.porArchivo}));
 process.exit(res.sin_clasificar?1:0)})();

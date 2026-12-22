// Oráculo 20: COBERTURA ESTRUCTURAL REAL DEL MOTOR (V8). Todos los oráculos son tan buenos como el código que EJERCITAN. Éste ejecuta la batería de
// oráculos y pruebas (procesos hijos con el motor cargado como módulo y cobertura de bloques de V8), une la cobertura de todos ellos y señala cada región
// del motor (src/*.js) que NINGUNA prueba ejecutó: son reglas o ramas sin verificar. Cada región sin cubrir debe estar en la lista BLANCA de abajo con su
// motivo (código defensivo imposible de alcanzar, rama de interfaz, etc.); una región nueva sin clasificar es incidencia. Así lo no verificado queda DENTRO del oráculo.
// Uso: node audit_cobertura.js [rapido] salida.json
const fs=require('fs'),cp=require('child_process'),path=require('path');
const QUICK=process.argv.includes('rapido');const OUT=process.argv.filter(a=>a.endsWith('.json'))[0]||'/tmp/audit_cobertura.json';
const DIR='/tmp/v8cov_bt',BUNDLE='/tmp/bt_bundle_cov.js';fs.rmSync(DIR,{recursive:true,force:true});fs.mkdirSync(DIR,{recursive:true});
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
const PRE='module.exports=function(){';const files=[];let off=PRE.length;const srcs={};
for(const n of names){const t=fs.readFileSync(__dirname+'/src/'+n+'.js','utf8');srcs[n]=t;files.push({n,a:off,b:off+t.length});off+=t.length+1}
const RUNS=QUICK?[['node','cov/run.js'],['node','test.js'],['node','audit_play.js','4','1','/tmp/c1.json'],['node','audit_dirigidas.js']]:[
 ['node','cov/run.js'],['node','test.js'],['node','rules_test.js'],['node','undo_test.js'],['node','undo_test2.js'],['node','save_test.js'],['node','remote_test.js'],
 ['node','audit_play.js','12','1','/tmp/c1.json'],['node','audit_cards.js','400','1','/tmp/c2.json'],['node','audit_react.js','600','1','/tmp/c3.json'],['node','audit_trans.js','25','1','/tmp/c4.json'],
 ['node','audit_branch.js','6','1','/tmp/c5.json'],['node','audit_branch2.js','6','1','/tmp/c6.json'],['node','audit_meta.js','10','1','/tmp/c7.json'],['node','audit_victory.js'],
 ['node','audit_setup.js'],['node','audit_robust.js','10','1','/tmp/c8.json'],['node','audit_turns.js','10','1','/tmp/c9.json'],['node','audit_oracles2.js','10','1','/tmp/c10.json'],
 ['node','audit_info.js','6','1','/tmp/c11.json'],['node','audit_ai.js','4','1','/tmp/c12.json'],['node','audit_azar.js','150','1','/tmp/c13.json'],['node','audit_dirigidas.js']];
const ran=[];for(const r of RUNS){const t0=Date.now();const p=cp.spawnSync(r[0],r.slice(1),{cwd:__dirname,env:{...process.env,BT_BUNDLE:BUNDLE,NODE_V8_COVERAGE:DIR},timeout:900000,encoding:'utf8'});ran.push({cmd:r.slice(1).join(' '),rc:p.status,s:Math.round((Date.now()-t0)/1000)});process.stderr.write(r.slice(1).join(' ')+' rc='+p.status+'\n')}
// unir cobertura por byte
const N=off,cov=new Uint8Array(N+2),seen=new Uint8Array(N+2);
for(const f of fs.readdirSync(DIR)){let j;try{j=JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8'))}catch(e){continue}
  for(const sc of j.result){if(!sc.url.endsWith(path.basename(BUNDLE)))continue;
    const state=new Int8Array(N+2).fill(-1);                 // por proceso: pintar rangos de fuera a dentro
    const fns=sc.functions.filter(fn=>fn.ranges&&fn.ranges.length);
    const rs=[];for(const fn of fns)for(const r of fn.ranges)rs.push(r);
    rs.sort((x,y)=>x.startOffset-y.startOffset||y.endOffset-x.endOffset);
    for(const r of rs){const v=r.count>0?1:0;for(let i=r.startOffset;i<Math.min(r.endOffset,N);i++)state[i]=v}
    for(let i=0;i<N;i++){if(state[i]>=0){seen[i]=1;if(state[i]===1)cov[i]=1}}}}
// regiones sin cubrir por archivo (líneas con código real)
const WL=[ // [archivo, fragmento de texto, motivo]: lo único que puede quedar sin ejecutar
 ['07_ai','return {i:ex.length-1,p}','salvaguarda de redondeo en coma flotante: sólo se alcanza si el acumulado queda por debajo de u por error de redondeo'],
 ['08_undo','return this.over','salida normal del bucle de turnos: la partida termina siempre lanzando GameEnd (lo comprueba audit_branch/audit_branch2)']];
const isCode=l=>{const s=l.trim();return s&&!/^(\/\/|\/\*|\*)/.test(s)&&!/^[})\];,]+$/.test(s)};
const res={archivos:{},sin_cubrir:[],ran,limites:[
 'La cobertura de bloques de V8 mide que el código se EJECUTÓ, no que su resultado se comparase con el reglamento: el resto de oráculos hacen la comparación; éste sólo garantiza que no hay motor sin ejecutar.',
 'La interfaz (ui/*.js) no se mide aquí: la cubren ui_test.py y los oráculos 13 y 14 en navegador.',
 'Sólo se ejecutan las semillas y tamaños de esta batería: una región sin cubrir puede alcanzarse con más partidas; se anota como pendiente en el informe, no como fallo de regla.']};
let tot=0,cub=0;
for(const f of files){const t=srcs[f.n];const lines=t.split('\n');let pos=f.a,t1=0,c1=0;const regs=[];let cur=null;
  for(let li=0;li<lines.length;li++){const L=lines[li],a=pos,b=pos+L.length;pos=b+1;if(!isCode(L)){continue}
    // la línea cuenta como ejecutada si algún byte de código no-espacio está cubierto; sin cubrir si hay bytes vistos y ninguno cubierto
    let anyS=false,anyC=false;for(let i=a;i<b;i++){if(/\s/.test(t[i-f.a]))continue;if(seen[i]){anyS=true;if(cov[i])anyC=true}}
    if(!anyS)anyC=true;   // código que V8 nunca llegó a cargar (comentarios/declaraciones): no cuenta
    t1++;if(anyC)c1++;else{(cur&&cur.fin===li-1?(cur.fin=li,cur.txt.push(L.trim().slice(0,160))):regs.push(cur={ini:li+1,fin:li,txt:[L.trim().slice(0,160)]}))}}
  tot+=t1;cub+=c1;res.archivos[f.n]={lineas:t1,cubiertas:c1,pct:+(100*c1/Math.max(1,t1)).toFixed(2)};
  for(const r of regs){const j=r.txt.join(' ');const wl=WL.find(w=>w[0]===f.n&&j.includes(w[1]));res.sin_cubrir.push({archivo:f.n,lineas:r.ini+(r.fin>r.ini?'-'+r.fin:''),texto:r.txt.slice(0,3).join(' ⏎ '),motivo:wl?wl[2]:null})}}

// ---- ramas DENTRO de líneas ejecutadas (V8 mide bloques): tramos sin cubrir con ≥ 14 caracteres de código ----
const WLB=[['02_game','Math.random','semilla aleatoria por omisión cuando no se indica semilla: no es reproducible a propósito'],
 ['02_game','||info.title','texto por omisión de un aviso sin título (cosmético)'],
 ['02_game',"moveBlock(id,'aside')",'rama inalcanzable: removeBlock sólo se llama con bloques insurgentes y Rumores (audit_dirigidas C3 vigila los llamadores)'],
 ['02_game',"b.type!=='draf'",'rama inalcanzable: removeBlock no recibe bloques soviéticos distintos de Rumores (audit_dirigidas C3)'],
 ['02_game',"moveBlock(id,'elim')",'rama inalcanzable: removeBlock no recibe bloques soviéticos (los eliminados pasan por eliminate, comprobado por audit_trans)'],
 ['03_turn','return this.over','salida normal del bucle de turnos: la partida termina siempre lanzando GameEnd (audit_branch/audit_branch2)'],
 ['08_undo','return this.over','salida normal del bucle de turnos tras reanudar: ídem'],
 ['06_cards','AREA[z0]','Spetsnaz sin destino: inalcanzable porque hay más áreas que bloques insurgentes (audit_dirigidas C4 prueba la aritmética)'],
 ['07_ai','return {i:ex.length-1,p}','salvaguarda de redondeo en coma flotante: sólo se alcanza por error de redondeo']];
res.ramas_sin_cubrir=[];
for(const f of files){const t=srcs[f.n];let i=f.a;while(i<f.b){if(seen[i]&&!cov[i]){let j=i;while(j<f.b&&seen[j]&&!cov[j])j++;const seg=t.slice(i-f.a,j-f.a);const code=seg.replace(/\s+/g,'');
    // línea completa ya contada como región sin cubrir: no repetir
    const ls=t.lastIndexOf('\n',i-f.a-1)+1,le=t.indexOf('\n',j-f.a);const linea=t.slice(ls,le<0?undefined:le);const lnum=t.slice(0,i-f.a).split('\n').length;
    if(code.length>=14&&!res.sin_cubrir.some(x=>x.archivo===f.n&&(+String(x.lineas).split('-')[0])<=lnum&&lnum<=(+String(x.lineas).split('-').pop()))){const tr=seg.trim().slice(0,110),wl=WLB.find(w=>w[0]===f.n&&(linea.includes(w[1])||seg.includes(w[1])));res.ramas_sin_cubrir.push({archivo:f.n,linea:lnum,tramo:tr,motivo:wl?wl[2]:null})}i=j}else i++}}
res.total={lineas:tot,cubiertas:cub,pct:+(100*cub/tot).toFixed(2)};
const sinClasificar=res.sin_cubrir.filter(x=>!x.motivo);res.sin_clasificar=sinClasificar.length+res.ramas_sin_cubrir.filter(x=>!x.motivo).length;
fs.writeFileSync(OUT,JSON.stringify(res,null,1));
console.log(JSON.stringify({total:res.total,archivos:res.archivos,regiones_sin_cubrir:res.sin_cubrir.length,ramas_sin_cubrir:res.ramas_sin_cubrir.length,sin_clasificar:res.sin_clasificar,fallos_de_pruebas:ran.filter(r=>r.rc!==0).map(r=>r.cmd)}));
process.exit(res.sin_clasificar||ran.some(r=>r.rc!==0)?1:0);

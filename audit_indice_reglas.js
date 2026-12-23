// Oráculo 22: ÍNDICE FRASE A FRASE del reglamento contra las pruebas.
// 1) reglas/reglas_indice.json lista las 516 frases del reglamento (págs. 1-16, sin solitario) con su estado: «cubierta» (nombra las pruebas que la
//    vigilan), «no_normativa» (ejemplo, nota de diseño, componentes, interfaz) o «hueco» (normativa sin prueba).
// 2) Este programa comprueba, sin intervención humana, que: (a) toda frase tiene estado; (b) cada prueba citada EXISTE y PASA (cov/, 124 pruebas);
//    (c) cada comprobación dirigida/oráculo citado existe en el código; (d) el reglamento no ha cambiado (se vuelve a extraer del PDF con reglas/extraer.py
//    y se compara frase a frase por huella: una frase nueva o distinta sale sin clasificar y da error); (e) el propio índice detecta sus corrupciones
//    (autoprueba: se estropea una copia de 8 formas y cada una debe dar error).
// Uso: node audit_indice_reglas.js [salida.json]   (PDF: BT_RULEBOOK=ruta | pdf_src/rulebook.pdf | /mnt/user-data/uploads/*Rulebook*.pdf)
// Código de salida: 0 todo bien (los huecos declarados no fallan, se listan); 1 hay errores.
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const D=__dirname,IDX=path.join(D,'reglas','reglas_indice.json');
const F={errores:[],limites:[],avisos:[]};
const err=m=>F.errores.push(m);
const norm=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const huella=s=>crypto.createHash('sha1').update(norm(s)).digest('hex').slice(0,12);
const ESTADOS=['cubierta','no_normativa','hueco'];
function rutaPdf(){
  const c=[process.env.BT_RULEBOOK,path.join(D,'pdf_src','rulebook.pdf')];
  try{for(const f of fs.readdirSync('/mnt/user-data/uploads'))if(/Rulebook.*\.pdf$/i.test(f))c.push('/mnt/user-data/uploads/'+f)}catch(e){}
  return c.find(p=>p&&fs.existsSync(p))||null;
}
function extraer(pdf){
  const r=cp.spawnSync('python3',['-I',path.join(D,'reglas','extraer.py'),pdf],{encoding:'utf8',maxBuffer:1<<26});
  if(r.status!==0)return null;try{return JSON.parse(r.stdout)}catch(e){return null}
}
// Comprobaciones puras sobre un índice (data) con el catálogo de pruebas y el código de las comprobaciones dirigidas
function verificar(data,ctx,frasesPdf){
  const E=[];const e=m=>E.push(m);
  const fr=data.frases||[];const vistos=new Set();
  fr.forEach((f,i)=>{
    if(f.n!==i)e('frase '+i+': numeración rota (n='+f.n+')');
    if(!ESTADOS.includes(f.estado))e('frase '+i+': estado inválido «'+f.estado+'»');
    if(vistos.has(f.n))e('frase '+i+': repetida');vistos.add(f.n);
    if(f.estado==='cubierta'&&!(f.pruebas&&f.pruebas.length))e('frase '+i+' («'+f.ini+'»): cubierta sin pruebas');
    if(f.estado==='hueco'&&!f.nota)e('frase '+i+': hueco sin nota');
    for(const p of f.pruebas||[]){
      if(p.startsWith('T:')){const [nm,lab]=p.slice(2).split('#');if(lab!==undefined&&ctx.pruebas.has(nm)&&!(ctx.asserts[nm]&&ctx.asserts[nm].has(lab)))e('frase '+i+': la prueba «'+nm+'» no ejecuta la aserción «'+lab+'»');if(!ctx.pruebas.has(nm))e('frase '+i+': la prueba «'+nm+'» no existe');else if(!ctx.pasan.has(nm))e('frase '+i+': la prueba «'+nm+'» FALLA')}
      else if(p.startsWith('D:')){const l=p.slice(2);if(!ctx.dirigidas.includes("bad('"+l)&&!ctx.dirigidas.includes("'"+l+"'"))e('frase '+i+': la comprobación dirigida «'+l+'» no existe')}
      else if(p==='M'){if(!ctx.modelo)e('frase '+i+': falta audit_combate_modelo.js o no pasa')}
      else if(p==='V'){if(!ctx.victoria)e('frase '+i+': falta audit_victory.js')}
      else if(p==='L'){if(!ctx.logleak)e('frase '+i+': falta audit_logleak.js')}
      else e('frase '+i+': referencia desconocida «'+p+'»');
    }
  });
  if(frasesPdf){
    if(frasesPdf.length!==fr.length)e('el reglamento tiene '+frasesPdf.length+' frases y el índice '+fr.length+' (frases nuevas o eliminadas sin clasificar)');
    for(let i=0;i<Math.min(fr.length,frasesPdf.length);i++)if(fr[i].h!==huella(frasesPdf[i][2]))e('frase '+i+' del reglamento cambió o es nueva («'+frasesPdf[i][2].slice(0,60)+'…»): sin clasificar');
  }
  return E;
}
(async()=>{
  // catálogo y resultado de las pruebas por frase
  for(const f of fs.readdirSync(path.join(D,'cov')).filter(x=>/^a_.*\.js$/.test(x)).sort())require(path.join(D,'cov',f));
  const h=require(path.join(D,'cov','h.js'));
  const pruebas=new Set(h.tests.map(t=>t.name));
  const r=await h.runAll();
  const fallan=new Set(r.fails.map(x=>x.split(' :: ')[0]));
  const pasan=new Set([...pruebas].filter(n=>!fallan.has(n)));
  const asserts={};for(const t of h.tests)asserts[t.name]=t.asserts||new Set();
  const mod=fs.existsSync(path.join(D,'audit_combate_modelo.js'))&&cp.spawnSync('node',[path.join(D,'audit_combate_modelo.js'),'300','7'],{encoding:'utf8'}).status===0;
  const ctx={pruebas,pasan,asserts,modelo:mod,dirigidas:fs.readFileSync(path.join(D,'audit_dirigidas.js'),'utf8'),victoria:fs.existsSync(path.join(D,'audit_victory.js')),logleak:fs.existsSync(path.join(D,'audit_logleak.js'))};
  const data=JSON.parse(fs.readFileSync(IDX,'utf8'));
  // extracción del PDF
  const pdf=rutaPdf();let frasesPdf=null;
  if(pdf){frasesPdf=extraer(pdf);if(!frasesPdf)F.limites.push('no se pudo ejecutar la extracción del PDF (¿falta python3 con PyMuPDF?): no se re-verificó que el reglamento siga igual')}
  else F.limites.push('el PDF del reglamento no está disponible aquí (BT_RULEBOOK, pdf_src/rulebook.pdf): se verifican las pruebas citadas pero no que el reglamento siga igual');
  for(const m of verificar(data,ctx,frasesPdf))err(m);
  // dudas del reglamento resueltas por la filosofía de diseño: cada una nombra su prueba y se lista para revisión humana
  for(const q of data.dudas||[]){
    const pr=q.prueba||'';
    if(pr.startsWith('T:')){if(!ctx.pruebas.has(pr.slice(2)))err('duda '+q.id+': la prueba «'+pr.slice(2)+'» no existe');else if(!ctx.pasan.has(pr.slice(2)))err('duda '+q.id+': la prueba FALLA')}
    else if(pr.startsWith('V:')){if(!fs.existsSync(path.join(D,pr.slice(2))))err('duda '+q.id+': falta '+pr.slice(2))}
    else err('duda '+q.id+': sin prueba');
    F.limites.push('DUDA '+q.id+' (§'+q.sec+', '+q.tema+'): el motor hace «'+q.motor+'». Pregunta para una persona: '+q.pregunta);
  }
  // límites declarados
  F.limites.push('la asignación frase→prueba se hizo leyendo el reglamento frase a frase (juicio humano/IA, no semántico automático): el oráculo garantiza que existe, pasa y no se pierde, no que sea la prueba más estricta posible (para eso está la mutación, oráculo 21)');
  F.limites.push('las frases «no_normativa» (ejemplos, notas de diseño, componentes, pegatinas, referencias de página) se clasificaron a mano; se listan por sección en el informe para poder revisarlas');
  for(const f of data.frases)if(f.estado==='hueco')F.limites.push('HUECO frase '+f.n+' (§'+f.sec+' p.'+f.pag+' «'+f.ini+'…»): '+f.nota);
  // informe
  const sec={};for(const f of data.frases){const s=f.sec.split('.')[0];const o=sec[s]||(sec[s]={cubierta:0,no_normativa:0,hueco:0});o[f.estado]++}
  console.log('Sección  cubiertas  no-normativas  huecos');
  for(const s of Object.keys(sec).sort((a,b)=>a-b))console.log(String(s+'.0').padEnd(9)+String(sec[s].cubierta).padEnd(11)+String(sec[s].no_normativa).padEnd(15)+sec[s].hueco);
  const tot={cubierta:0,no_normativa:0,hueco:0};for(const f of data.frases)tot[f.estado]++;
  const norm_=tot.cubierta+tot.hueco;
  console.log('TOTAL frases',data.frases.length,'| normativas',norm_,'→ cubiertas',tot.cubierta,'('+(100*tot.cubierta/Math.max(1,norm_)).toFixed(1)+'%) huecos',tot.hueco,'| no normativas',tot.no_normativa);
  // pruebas sin ancla a ninguna frase, y frases con una sola prueba
  const citadas=new Set();for(const f of data.frases)for(const p of f.pruebas||[])if(p.startsWith('T:'))citadas.add(p.slice(2).split('#')[0]);
  const huerf=[...pruebas].filter(n=>!citadas.has(n));
  console.log('pruebas de cov/ citadas por alguna frase:',citadas.size+'/'+pruebas.size);
  if(huerf.length)for(const n of huerf)F.avisos.push('prueba sin frase asignada: «'+n+'»');
  const unaSola=data.frases.filter(f=>f.estado==='cubierta'&&f.pruebas.length===1).length;
  // frases cuyas únicas anclas son pruebas «paraguas» (citadas por más de 6 frases): vigiladas, pero sin prueba propia de esa frase
  const uso={};for(const f of data.frases)for(const p of f.pruebas||[])uso[p]=(uso[p]||0)+1;
  const amplia=p=>p.startsWith('T:')&&!p.includes('#')&&uso[p]>6;
  const paraguas=data.frases.filter(f=>f.estado==='cubierta'&&f.pruebas.every(amplia));
  console.log('frases con prueba propia (alguna ancla específica):',tot.cubierta-paraguas.length,'| sólo con pruebas amplias sin aserción propia (>6 frases):',paraguas.length);
  F.limites.push(paraguas.length+' frases normativas están vigiladas sólo por pruebas amplias (compartidas con más de 6 frases, p. ej. «Preparación soviética», «Orden de bajas»): se comprueban, pero no hay una prueba dedicada a esa frase sola; ids en la salida JSON (paraguas)');
  console.log('frases vigiladas por una sola comprobación:',unaSola,'de',tot.cubierta);
  console.log('re-extracción del PDF:',frasesPdf?('sí ('+frasesPdf.length+' frases, '+pdf+')'):'no');
  // autoprueba del índice: cada corrupción debe ser detectada
  const clon=()=>JSON.parse(JSON.stringify(data));
  const mut=[
    ['quitar el estado de una frase',d=>{delete d.frases[40].estado}],
    ['frase cubierta sin pruebas',d=>{const f=d.frases.find(x=>x.estado==='cubierta');f.pruebas=[]}],
    ['prueba inexistente',d=>{d.frases.find(x=>x.estado==='cubierta').pruebas=['T:no existe esta prueba']}],
    ['comprobación dirigida inexistente',d=>{d.frases.find(x=>x.estado==='cubierta').pruebas=['D:inexistente-xyz']}],
    ['frase borrada',d=>{d.frases.splice(100,1)}],
    ['huella cambiada (el reglamento cambió)',d=>{d.frases[200].h='000000000000'}],
    ['prueba que falla',null],
    ['hueco sin nota',d=>{const f=d.frases.find(x=>x.estado==='cubierta');f.estado='hueco';delete f.nota}],
  ];
  for(const [nom,fn] of mut){
    let E;
    if(!fn){const c1=[...citadas][0];const c2={...ctx,pasan:new Set([...ctx.pasan].filter(n=>n!==c1))};E=verificar(data,c2,frasesPdf)}
    else{if(!frasesPdf&&/huella|borrada/.test(nom)){continue}const d=clon();fn(d);E=verificar(d,ctx,frasesPdf)}
    if(!E.length)err('AUTOPRUEBA: la corrupción «'+nom+'» no fue detectada');
  }
  console.log('autoprueba del índice: '+mut.length+' corrupciones'+(frasesPdf?'':' (2 requieren el PDF)'));
  F.avisos.forEach(a=>console.log('AVISO',a));F.limites.forEach(l=>console.log('LÍMITE',l));
  F.errores.forEach(x=>console.log('ERROR',x));
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({paraguas:paraguas.map(f=>f.n),totales:tot,porSeccion:sec,errores:F.errores,limites:F.limites,avisos:F.avisos},null,1));
  console.log(F.errores.length?'FALLA: '+F.errores.length+' errores':'OK: índice íntegro');
  process.exit(F.errores.length?1:0);
})();

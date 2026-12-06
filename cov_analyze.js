// une cobertura V8 de varias ejecuciones y devuelve líneas del motor (por archivo fuente) sin ejecutar
const fs=require('fs');
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
const pre='module.exports=function(){'.length;
const parts=names.map(f=>fs.readFileSync(__dirname+'/src/'+f+'.js','utf8'));
const starts=[];let off=pre;for(const p of parts){starts.push(off);off+=p.length+1}
const total=off;
function dirCov(dir,bundle){
  const hit=new Uint8Array(total);const seen=new Uint8Array(total);
  for(const f of fs.readdirSync(dir)){const j=JSON.parse(fs.readFileSync(dir+'/'+f,'utf8'));
    for(const r of j.result){if(!r.url.endsWith(bundle))continue;
      // rangos anidados: el más interno manda; ordenar por tamaño descendente y pintar
      const rs=[];for(const fn of r.functions)for(const g of fn.ranges)rs.push(g);
      rs.sort((a,b)=>(b.endOffset-b.startOffset)-(a.endOffset-a.startOffset));
      const cnt=new Int32Array(total).fill(-1);
      for(const g of rs)for(let i=g.startOffset;i<g.endOffset&&i<total;i++)cnt[i]=g.count;
      for(let i=0;i<total;i++){if(cnt[i]>=0){seen[i]=1;if(cnt[i]>0)hit[i]=1}}
    }}
  return {hit,seen};
}
module.exports={parts,starts,total,dirCov,names};
if(require.main===module){
  const A=dirCov('/tmp/cv_a','bt_engine_a.js'),T=dirCov('/tmp/cv_t','bt_engine_t.js');
  const out={};let tot=0,ca=0,ct=0,cu=0;
  parts.forEach((p,fi)=>{const lines=p.split('\n');let o=starts[fi];const miss=[];
    lines.forEach((ln,li)=>{const s=o,e=o+ln.length;o=e+1;if(!ln.trim()||/^\s*(\/\/|\}|\)|\];?)\s*$/.test(ln))return;
      let a=0,t=0,any=0;for(let i=s;i<e;i++){if(/\s/.test(p[i-starts[fi]]))continue;any++;if(A.hit[i])a++;if(T.hit[i])t++}
      if(!any)return;tot++;const A1=a>0,T1=t>0;if(A1)ca++;if(T1)ct++;if(A1||T1)cu++;
      // línea "no ejecutada" si ni el autojuego ni las pruebas la tocan en la mayoría de sus caracteres
      if(a/any<0.5&&t/any<0.5)miss.push([li+1,ln.trim().slice(0,150)]);});
    out[names[fi]]=miss});
  console.log('líneas con código',tot,'| autojuego',ca,'| pruebas por frase',ct,'| unión',cu);
  fs.writeFileSync('/tmp/cov_miss.json',JSON.stringify(out,null,1));
  for(const k in out)console.log(k,out[k].length);
}

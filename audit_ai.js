// Oráculo 9 (séptimo método): CALIDAD Y AUTOAPRENDIZAJE DE LA IA (sin reglas: estadística sobre torneos y decisiones).
//  A. Niveles: Difícil > Medio > Fácil con intervalo de confianza (Wilson 95 %) en ambos bandos.
//  B. Aprendizaje: el cerebro entrenado (weights.json) no puede ser peor que uno sin entrenar al mismo nivel.
//  C. Decisiones: ninguna decisión opcional se toma «siempre igual» (norma: las decisiones opcionales salen del autoaprendizaje, no se hacen siempre).
//  D. Cobertura del aprendizaje: todo tipo de decisión no forzada con peso entrenado (#n:) en weights.json.
// Uso: node audit_ai.js NPARTIDAS_POR_DUELO semilla0 salida.json
const m=require('./lib.js');const fs=require('fs');
const {Game,Brain,AIAgent,makeRng}=m;
const N=+process.argv[2]||40,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_ai.json';
const W=JSON.parse(fs.readFileSync('weights.json','utf8'));
const F={duelos:[],issues:[],decisiones:{},sinPeso:[],fijas:[]};const issue=(t,msg)=>{F.issues.push({t,msg})};
const wilson=(k,n)=>{if(!n)return[0,1];const z=1.96,p=k/n,d=1+z*z/n,c=p+z*z/(2*n),a=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));return[(c-a)/d,(c+a)/d]};
async function duelo(lS,lI,wS,wI,n,seed0,rec){
  let s=0,i=0,dr=0;
  for(let k=0;k<n;k++){
    const rng=makeRng(seed0+k*31);
    const aS=new AIAgent('S',new Brain(wS),lS,{rng,learn:false}),aI=new AIAgent('I',new Brain(wI),lI,{rng,learn:false});
    if(rec){for(const [side,ag] of [['S',aS],['I',aI]]){const oa=ag.ask.bind(ag);ag.ask=async(g,req)=>{const j=await oa(g,req);const key=side+':'+req.kind;const d=rec[key]=rec[key]||{n:0,ks:{},opts:0,forced:0};d.n++;d.opts+=req.options.length;if(req.options.length>1){const o=req.options[j];const kk=String(o.k)+(req.options.every(x=>x.k===req.options[0].k)?'|'+String(o.label||o.n):'');d.ks[kk]=(d.ks[kk]||0)+1}else d.forced++;return j}}}
    const g=new Game({seed:seed0+k*101+7,agents:{S:aS,I:aI}});g.notify=async()=>{};
    await g.run();const w=g.over&&g.over.winner;if(w==='S')s++;else if(w==='I')i++;else dr++}
  return {s,i,dr,n}}
(async()=>{
  // A. niveles: puntuación del primero (victorias de cada nivel jugando ambos bandos)
  const pares=[['hard','easy'],['hard','medium'],['medium','easy']];
  for(const [a,b] of pares){
    const r1=await duelo(a,b,W.S,W.I,N,S0*1000,null),r2=await duelo(b,a,W.S,W.I,N,S0*1000+500,null);
    const ganaA=r1.s+r2.i,ganaB=r1.i+r2.s,tot=r1.n+r2.n;const dec=ganaA+ganaB;
    const ci=wilson(ganaA,dec||1);F.duelos.push({a,b,ganaA,ganaB,empates:tot-dec,ic:ci.map(x=>+x.toFixed(2)),comoS:[r1.s,r1.i],comoI:[r2.i,r2.s]});
    if(ci[1]<0.5)issue('niveles',`${a} pierde frente a ${b} con significación (${ganaA}-${ganaB}, IC ${ci.map(x=>x.toFixed(2))})`);
    else if(ci[0]<0.5)F.warn=(F.warn||[]).concat(`${a} no supera a ${b} con significación (${ganaA}-${ganaB}, IC ${ci.map(x=>x.toFixed(2))})`)}
  // B. entrenado vs sin entrenar (mismo nivel difícil); ambos bandos
  {const t1=await duelo('hard','hard',W.S,{},N,S0*1000+900,null),t2=await duelo('hard','hard',{},W.I,N,S0*1000+950,null);
   // t1: S entrenado vs I sin entrenar ; t2: S sin entrenar vs I entrenado
   const ent=t1.s+t2.i,sin=t1.i+t2.s,ci=wilson(ent,ent+sin||1);F.entrenado={ent,sin,empates:2*N-ent-sin,ic:ci.map(x=>+x.toFixed(2))};
   if(ci[1]<0.5)issue('aprendizaje',`el cerebro entrenado pierde frente al no entrenado (${ent}-${sin})`)}
  // C/D. decisiones registradas en partidas Difícil vs Difícil
  const rec={};await duelo('medium','medium',W.S,W.I,N,S0*1000+700,rec);await duelo('hard','hard',W.S,W.I,N,S0*1000+800,rec);
  for(const [key,d] of Object.entries(rec)){
    const kind=key.split(':')[1],side=key.split(':')[0];const multi=Object.keys(d.ks).length;const tot=Object.values(d.ks).reduce((a,b)=>a+b,0);
    F.decisiones[key]={n:d.n,libres:tot,distintas:multi};
    if(tot>=150){const top=Math.max(...Object.values(d.ks))/tot;if((multi===1||top>0.995)&&Object.keys(d.ks)[0]!=='pick')F.fijas.push({key,tot,top:+top.toFixed(3),op:Object.keys(d.ks)[0]})}
    if(tot>0&&!(W[side]['#n:'+kind]>0))F.sinPeso.push({key,tot})}
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));
  console.log(JSON.stringify({duelos:F.duelos,entrenado:F.entrenado,warn:F.warn,issues:F.issues.length}));
  console.log('FIJAS:',JSON.stringify(F.fijas));console.log('SIN PESO:',JSON.stringify(F.sinPeso));
  for(const x of F.issues)console.log(x.t,x.msg);
  process.exit(F.issues.length?1:0)
})();

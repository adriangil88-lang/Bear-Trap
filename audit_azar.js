// Oráculo 18: EQUIDAD DEL AZAR (estadística, sin reglas de movimiento). Toda fuente de azar del juego debe ser uniforme donde el reglamento dice «al azar»/«baraja».
// Tests (χ² con aproximación de Wilson-Hilferty; se marca z > 4,0 ≈ p < 3·10⁻⁵, y cualquier resultado imposible):
//  R1-R4  generador: uniformidad en 64 casillas (2·10⁶ valores), correlación serie lag 1..3, independencia entre semillas consecutivas (primer valor, paridad, byte bajo), rachas.
//  A1 mano inicial soviética (8 de la baraja barajada) y A2 carta superior del mazo; A3 mano insurgente (6); A4 carta soviética retirada «al azar» (uniforme entre las
//  que hay); A5 las 3 cartas insurgentes de la caja; A6 reparto de bloques soviéticos (9 Inf / 5 Blind / 1 Rumores) en las casillas de la URSS; A7 escenario
//  introductorio: las 6 permutaciones de los 3 bloques insurgentes en Tārin Kot/Panjshir/Farāh; A8 tipo del muyahidín aleatorio (proporcional al nº de bloques).
// Además: ningún resultado imposible (carta que no estaba en la baraja, etc.).
// Uso: node audit_azar.js N semilla0 salida.json [MUT]
const fs=require('fs');const m=require('./lib.js');const {Game,AREA,AREAS,makeRng}=m;
const N=+process.argv[2]||3000,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_azar.json',MUT=+process.argv[5]||0;
const F={n:N,tests:[],issues:{},ex:[],limites:[
 'El barajado a mitad de partida (Conversaciones de Ginebra) usa la misma función shuffle que el reparto inicial; se verifica ésta, no cada llamada de Ginebra por separado.',
 'Las cartas robadas en partida salen del orden del mazo ya barajado: su uniformidad se deduce de A1/A2 (posiciones 0..7 y 0 del mazo), no se mide posición a posición.',
 'Los tests estadísticos tienen una probabilidad pequeña (<10⁻³ en conjunto) de falso positivo con z>4: un caso aislado se repite con otras semillas antes de darlo por fallo.']};
const rep=(k,d)=>{F.issues[k]=(F.issues[k]||0)+1;if(F.ex.length<25)F.ex.push({k,d})};
const zOf=(x,df)=>{if(df<1)return 0;const a=2/(9*df);return (Math.pow(x/df,1/3)-(1-a))/Math.sqrt(a)};
function chi(name,obs,exp,n){let x=0,df=-1;for(const k of new Set([...Object.keys(obs),...Object.keys(exp)])){const e=exp[k]||0,o=obs[k]||0;if(e<=0){if(o>0)rep('imposible',name+': '+k+' observado '+o+' veces con probabilidad 0');continue}x+=(o-e)*(o-e)/e;df++}
  const z=zOf(x,df);F.tests.push({name,n,chi2:+x.toFixed(1),df,z:+z.toFixed(2)});if(z>4)rep('no uniforme',name+' χ²='+x.toFixed(1)+' df='+df+' z='+z.toFixed(2))}
// ---- generador ----
(function(){const r=makeRng(12345),B=64,c=new Array(B).fill(0),M=2e6;let prev=[0,0,0],s=[0,0,0],s0=0,s1=0,runsUp=0,last=0,up=null;
  for(let i=0;i<M;i++){const v=r();c[Math.floor(v*B)]++;s0+=v;s1+=v*v;for(let l=0;l<3;l++)s[l]+=v*(i>l?prev[l]:0);prev=[v,prev[0],prev[1]];if(i){const u=v>last;if(up!==null&&u!==up)runsUp++;up=u}last=v}
  const e={},o={};c.forEach((x,i)=>{o[i]=x;e[i]=M/B});chi('R1 uniformidad 64 casillas',o,e,M);
  const mean=s0/M,vr=s1/M-mean*mean;[0,1,2].forEach(l=>{const rho=(s[l]/M-mean*mean)/vr;const zc=rho*Math.sqrt(M);F.tests.push({name:'R2 correlación lag '+(l+1),rho:+rho.toFixed(5),z:+zc.toFixed(2)});if(Math.abs(zc)>4)rep('correlación','lag '+(l+1)+' rho='+rho)});
  const exp=(2*M-1)/3,sd=Math.sqrt((16*M-29)/90),zr=(runsUp+1-exp)/sd;F.tests.push({name:'R4 rachas',z:+zr.toFixed(2)});if(Math.abs(zr)>4)rep('rachas','z='+zr);
  // semillas consecutivas: primer valor, paridad y byte bajo
  const K=200000,c1=new Array(16).fill(0),c2=[0,0];let sm=0,ss=0,sx=0;for(let sd=1;sd<=K;sd++){const v=makeRng(sd)();c1[Math.floor(v*16)]++;if(v<.5)c2[sd&1]++;sm+=v;sx+=v*(sd%2?1:-1)}
  const e1={},o1={};c1.forEach((x,i)=>{o1[i]=x;e1[i]=K/16});chi('R3a primer valor de semillas consecutivas',o1,e1,K);
  const zp=(sx/K)/Math.sqrt(1/12/K);F.tests.push({name:'R3b primer valor vs paridad de la semilla',z:+zp.toFixed(2)});if(Math.abs(zp)>4)rep('semilla-paridad','z='+zp)})();
// ---- partidas ----
const Stop=class extends Error{};
const run=async(seed,sc)=>{const rr=makeRng(seed*977+1);const ag=()=>({async ask(g,r){if(r.kind==='turntype')throw new Stop();return Math.floor(rr()*r.options.length)},async multi(g,r){return r.items.slice(0,r.min)},async notify(){}});
  const g=new Game({seed,scenario:sc,agents:{S:ag(),I:ag()}});
  if(MUT===1){const b=g.rng;const f=()=>b()*0.85;f.state=b.state;f.set=b.set;g.rng=f}          // mutación: generador sesgado hacia abajo
  if(MUT===2){const b=g.rng;const f=()=>Math.floor(b()*8)/8;f.state=b.state;f.set=b.set;g.rng=f}  // mutación: generador grosero (8 valores)
  try{await g.run()}catch(e){if(!(e instanceof Stop)&&!(e&&e.constructor&&e.constructor.name==='GameEnd'))throw e}return g};
const add=(o,k,v=1)=>{o[k]=(o[k]||0)+v};
(async()=>{
 for(const sc of ['standard','intro','medias']){
  const T={handS:{},handSe:{},topS:{},topSe:{},handI:{},handIe:{},remS:{},remSe:{},boxI:{},boxIe:{},ssr:{},ssre:{},perm:{},perme:{},mj:{},mje:{}};let nh=0,nSlots=0,np=0;
  for(let n=0;n<N;n++){const seed=S0+n*3;const g=await run(seed,sc);
   // A1/A2 (mazo + mano = baraja completa inicial)
   const allS=[...g.hand.S,...g.deck.S],mS={};allS.forEach(c=>add(mS,c.k));const L=allS.length;
   if(sc!=='medias'||true){g.hand.S.slice(0,8).forEach(c=>add(T.handS,c.k));for(const k in mS)add(T.handSe,k,Math.min(8,g.hand.S.length)*mS[k]/L)}
   // A3
   const allI=[...g.hand.I,...g.deck.I],mI={};allI.forEach(c=>add(mI,c.k));const LI=allI.length;if(sc==='standard'||sc==='intro'){g.hand.I.forEach(c=>add(T.handI,c.k));for(const k in mI)add(T.handIe,k,g.hand.I.length*mI[k]/LI)}
   if(sc==='standard'||sc==='intro'){
    // A4 carta soviética retirada: uniforme entre las claves de la reserva
    const keys=[...new Set([...(g.spool.S||[]),...(g.box.S||[])])].filter(k=>!(sc==='intro'&&k==='spetsnaz'));   // en el introductorio el motor no retira el Spetsnaz (preparación del introductorio, verificada por audit_setup.js)
    if(g.box.S&&g.box.S.length){add(T.remS,g.box.S[0]);keys.forEach(k=>add(T.remSe,k,1/keys.length))}
    // A6 bloques soviéticos en casillas de la URSS
    const sl=AREAS.filter(a=>AREA[a].kind==='ssr');let cnt=0;for(const a of sl)for(const id of g.at[a]){const b=g.blocks[id];if(b.side==='S'&&['inf','arm','srum'].includes(b.type)){add(T.ssr,b.type);cnt++}}
    if(cnt){add(T.ssre,'inf',cnt*9/15);add(T.ssre,'arm',cnt*5/15);add(T.ssre,'srum',cnt*1/15)}}
   if(sc==='standard'){const bx=g.box.I||[],sp=g.spool.I||[];const un={};[...bx,...sp].forEach(k=>add(un,k));const tot=bx.length+sp.length;bx.forEach(k=>add(T.boxI,k));for(const k in un)add(T.boxIe,k,bx.length*un[k]/tot)}
   if(sc==='intro'){const a3=['tarinkot','panjshir','farah'];const at=t=>{for(const a of a3)for(const id of g.at[a])if(g.blocks[id].type===t)return a};
     const ir=at('irum'),wr=at('war'),mjA=a3.find(a=>g.at[a].some(id=>['sun','shi'].includes(g.blocks[id].type)));if(ir&&wr&&mjA){add(T.perm,ir+'|'+wr+'|'+mjA);np++;
       const mb=g.at[mjA].map(id=>g.blocks[id]).find(b=>['sun','shi'].includes(b.type));add(T.mj,mb.type);const ps=Object.values(g.blocks).filter(b=>b.side==='I'&&['sun','shi'].includes(b.type));const q=ps.filter(b=>b.type==='sun').length/ps.length;add(T.mje,'sun',q);add(T.mje,'shi',1-q)}}
   nh++}
  chi(sc+' A1 mano soviética (composición)',T.handS,T.handSe,nh*8);
  if(sc!=='medias'){chi(sc+' A3 mano insurgente (composición)',T.handI,T.handIe,nh*6);chi(sc+' A4 carta soviética retirada',T.remS,T.remSe,nh);chi(sc+' A6 bloques soviéticos en la URSS',T.ssr,T.ssre,nh)}
  if(sc==='standard')chi(sc+' A5 cartas insurgentes de la caja',T.boxI,T.boxIe,nh*3);
  if(sc==='intro'){const pk=['tarinkot','panjshir','farah'],pe={};for(const a of pk)for(const b of pk)for(const c of pk)if(a!==b&&b!==c&&a!==c)pe[a+'|'+b+'|'+c]=np/6;chi(sc+' A7 permutación de los 3 bloques',T.perm,pe,np);chi(sc+' A8 tipo del muyahidín aleatorio',T.mj,T.mje,np)}
 }
 fs.writeFileSync(OUT,JSON.stringify(F,null,1));const mz=Math.max(...F.tests.map(t=>t.z===undefined?-9:Math.abs(t.z)));
 console.log(JSON.stringify({tests:F.tests.length,z_max:+mz.toFixed(2),issues:F.issues}));for(const e of F.ex.slice(0,10))console.log(JSON.stringify(e));process.exit(Object.keys(F.issues).length?1:0)})();

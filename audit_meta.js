// Oráculo 17: EQUIVALENCIA METAMÓRFICA DE GUARDAR/CARGAR Y DESHACER. Propiedad que cualquier implementación correcta debe cumplir y que ningún otro
// oráculo prueba de principio a fin: con una política que es una FUNCIÓN PURA del estado visible (semilla, nº de líneas del registro, tipo de decisión y nº de
// opciones), (a) guardar la partida en un punto cualquiera, cargarla en un juego nuevo y seguir hasta el final, y (b) deshacer una decisión propia en un punto
// cualquiera y seguir hasta el final, deben dar EXACTAMENTE la misma partida que la línea continua: mismo registro, mismo ganador, mismo turno y el mismo
// estado final completo (bloques, orientaciones, manos, mazos, descartes, marcadores). Cualquier diferencia delata estado que no se guarda/restaura
// (azar, cartas, marcadores, reservas, pendientes de combate...).
// Uso: node audit_meta.js N semilla0 salida.json [MUT]
const fs=require('fs');const m=require('./lib.js');const {Game}=m;
const N=+process.argv[2]||20,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_meta.json',MUT=+process.argv[5]||0;
const F={partidas:0,guardados:0,cargados_ok:0,deshacer_ok:0,deshacer_bloqueado:0,issues:{},ex:[],limites:[
 'Sólo se guarda/deshace desde el bando soviético (bando con cinta de deshacer); el bando insurgente lo juega la política pura.',
 'Se prueban hasta 4 puntos de guardado y 4 de deshacer por partida, elegidos al azar; no todos los puntos de decisión.',
 'Deshacer sólo es posible hasta el último azar o decisión del rival (regla de diseño): los puntos bloqueados se cuentan aparte y no se prueban.']};
const rep=(k,d,seed)=>{F.issues[k]=(F.issues[k]||0)+1;if(F.ex.length<25)F.ex.push({k,d,seed})};
const H=s=>{let h=7;for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;return h};
const u=(seed,g,r,tag)=>{const x=H(seed+'|'+g.logs.length+'|'+(r.kind||'')+'|'+(r.options?r.options.length:r.items.length)+'|'+tag);return((x>>>0)%100000)/100000};
const pol=seed=>({async ask(g,r){const o=r.options;
    if(r.kind==='turntype'){const q=o.findIndex(x=>x.k==='strategy');if(q>=0&&u(seed,g,r,'a')<.45)return q}
    const q=o.findIndex(x=>x.k==='play'||x.k==='yes');if(q>=0&&u(seed,g,r,'b')<.6)return q;
    return Math.floor(u(seed,g,r,'c')*o.length)},
  async multi(g,r){const idx=r.items.map((_,i)=>i),k=r.min+Math.floor(u(seed,g,r,'d')*(r.max-r.min+1)),sel=[];let z=0;for(let q=0;q<k&&idx.length;q++)sel.push(r.items[idx.splice(Math.floor(u(seed,g,r,'e'+(z++))*idx.length),1)[0]]);return sel},
  async notify(){}});
const full=g=>{const o={};for(const k of Object.keys(g)){if(['agents','onLog','tape','logs','rng'].includes(k)||typeof g[k]==='function')continue;o[k]=g[k]}
  return H(JSON.stringify(o,(k,v)=>v instanceof Map?[...v]:v instanceof Set?[...v]:v))};
const summ=g=>({h:H(g.logs.map(e=>(e.text||'')+'|'+(e.side||'')).join('\n')),n:g.logs.length,over:g.over&&{w:g.over.winner,r:g.over.reason},turn:g.turnNo,fat:g.fatigue,ctl:g.control,gin:g.geneva,st:full(g)});
const mkGame=seed=>{const sc=['standard','intro','medias'][seed%3],hc=seed%5===0?{fatigue:2,control:1}:{};const a=pol(seed),b=pol(seed);
  const g=new Game({seed,scenario:sc,handicap:hc,agents:{S:a,I:b}});g.enableUndo('S');return {g,a,b}};
class UndoStop extends Error{}
(async()=>{
 if(MUT===2){const P=Game.prototype,o=P.restoreSnapshot;P.restoreSnapshot=function(s){const h0=this.hand;o.call(this,s);if(this.tape&&this.tape.replaying)this.hand=h0}}   // mutación: deshacer no restaura las manos
 for(let n=0;n<N;n++){const seed=S0+n;
  // línea continua, anotando los puntos de decisión del bando S con cinta activa
  const {g,a}=mkGame(seed);const pts=[];const oa=a.ask.bind(a);let k=0;
  a.ask=async function(gg,r){if(g.tape.active&&!g.tape.replaying){k++;pts.push({k,save:g.saveState(),can:g.tape.can().ok})}return oa(gg,r)};
  try{await g.run()}catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))rep('excepción línea base',String(e&&e.stack||e).split('\n').slice(0,2).join('|'),seed)}
  F.partidas++;const B=summ(g);const rp=(s=>{let a=s;return()=>{a=(Math.imul(a,1103515245)+12345)>>>0;return a/4294967296}})(seed*31+7);
  const pick=(arr,c)=>{const o=[],c2=arr.slice();while(o.length<c&&c2.length)o.push(c2.splice(Math.floor(rp()*c2.length),1)[0]);return o};
  // (a) guardar → cargar → seguir hasta el final
  for(const p of pick(pts.filter(x=>x.save),4)){F.guardados++;
    let txt=p.save;if(MUT===1)txt=txt.replace(/"k":"(\w+)"/,'"k":"landmines"');   // mutación: se corrompe una carta guardada
    const {g:g2}=mkGame(seed);let ok=true;
    try{g2.loadState(txt);if(MUT===3)g2.fatigue+=1;await g2.resume()}catch(e){ok=false;if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))rep('excepción al cargar',String(e&&e.stack||e).split('\n').slice(0,2).join('|')+' punto '+p.k,seed)}
    const R=summ(g2);if(JSON.stringify(R)!==JSON.stringify(B))rep('guardar/cargar distinto',JSON.stringify({punto:p.k,base:B,carga:R}),seed);else F.cargados_ok++}
  // (b) deshacer en un punto y seguir
  const cand=pts.filter(x=>x.can);F.deshacer_bloqueado+=pts.length-cand.length;
  for(const p of pick(cand,4)){
    const {g:g3,a:a3}=mkGame(seed);const o3=a3.ask.bind(a3);let k3=0,done=false;
    a3.ask=async function(gg,r){if(g3.tape.active&&!g3.tape.replaying){k3++;if(k3===p.k&&!done){done=true;if(!g3.tape.undo()){rep('deshacer no disponible',' punto '+p.k,seed);return o3(gg,r)}throw new UndoStop()}}return o3(gg,r)};
    try{try{await g3.run()}catch(e){if(!(e instanceof UndoStop))throw e;await g3.resume()}}catch(e){if(!(e&&e.constructor&&e.constructor.name==='GameEnd'))rep('excepción al deshacer',String(e&&e.stack||e).split('\n').slice(0,2).join('|')+' punto '+p.k,seed)}
    const R=summ(g3);if(JSON.stringify(R)!==JSON.stringify(B))rep('deshacer distinto',JSON.stringify({punto:p.k,base:B,deshecho:R}).slice(0,600),seed);else F.deshacer_ok++}
 }
 fs.writeFileSync(OUT,JSON.stringify(F,null,1));console.log(JSON.stringify({partidas:F.partidas,guardados:F.guardados,cargados_ok:F.cargados_ok,deshacer_ok:F.deshacer_ok,deshacer_bloqueado:F.deshacer_bloqueado,issues:F.issues}));
 for(const e of F.ex.slice(0,8))console.log(JSON.stringify(e).slice(0,700));process.exit(Object.keys(F.issues).length?1:0)})();

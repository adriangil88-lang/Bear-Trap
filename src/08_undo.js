// ===== Deshacer (turno propio) =====
// Se guarda una foto del estado al empezar el turno del jugador y la cinta de todas las respuestas (suyas y del rival).
// Deshacer = restaurar la foto y volver a jugar la cinta menos la última decisión del jugador.
// Se bloquea más allá de un punto en que se haya usado el azar (barajar, sorteos) o el rival haya decidido algo
// (reacciones, desafíos): deshacerlo permitiría repetir un resultado aleatorio ya aprovechado por el rival.
const SNAP_SKIP=new Set(['agents','onLog','rng','logs','tape']);
class Tape{
  constructor(g,hs){
    this.g=g;this.hs=hs;this.snap=null;this.entries=[];this.replaying=false;this.list=null;this.pos=0;
    this.rngN=0;this.mark=0;this.oppSince=false;this.active=false;
    const base=g.rng;const T=this;const w=()=>{T.rngN++;return base()};w.state=base.state;w.set=base.set;g.rng=w;
    const od=g.draw;g.draw=function(...a){T.rngN++;return od.apply(g,a)};   // robar cartas también cuenta como azar (evita «mirar» el mazo y deshacer)
  }
  start(){ // al empezar el turno del jugador
    this.snap=this.g.snapshot();this.entries=[];this.replaying=false;this.list=null;this.pos=0;this.active=true;
    this.mark=this.rngN;this.oppSince=false;
  }
  stop(){this.active=false;this.entries=[];this.snap=null}
  flag(){ // marca la última decisión del jugador si después hubo azar o decisión del rival
    if(this.rngN!==this.mark||this.oppSince){
      for(let k=this.entries.length-1;k>=0;k--)if(this.entries[k].h){this.entries[k].barrier=true;break}
    }
    this.mark=this.rngN;this.oppSince=false;
  }
  before(side){if(!this.active||this.replaying)return;if(side===this.hs)this.flag()}
  record(side,kind,v,t){
    if(!this.active||this.replaying)return;
    if(side!==this.hs){this.flag();this.oppSince=true;this.entries.push({h:false,side,kind,v,t});this.mark=this.rngN;return}
    this.entries.push({h:true,side,kind,v,t,barrier:false});this.mark=this.rngN;this.oppSince=false;
  }
  replay(side,kind,n,t){
    if(!this.replaying)return undefined;
    if(this.pos>=this.list.length){this.replaying=false;this.entries=this.list.slice();this.mark=this.rngN;this.oppSince=false;return undefined}
    const e=this.list[this.pos];
    if(e.side!==side||e.kind!==kind||e.t!==t)throw new Error('undo-desync '+kind+' esperado '+e.kind);
    this.pos++;return e.v;
  }
  // ¿se puede deshacer la última decisión del jugador?
  can(){
    if(!this.active||this.replaying)return {ok:false,why:'none'};
    this.flag();
    let L=-1;for(let k=this.entries.length-1;k>=0;k--)if(this.entries[k].h){L=k;break}
    if(L<0)return {ok:false,why:'none'};
    if(this.entries[L].barrier)return {ok:false,why:'random',n:0};
    let n=0;for(let k=L;k>=0;k--){const e=this.entries[k];if(e.h){if(e.barrier&&k!==L)break;n++;if(e.barrier)break}}
    return {ok:true,n,L};
  }
  // restaura y prepara la repetición del tramo anterior; devuelve false si no es posible
  undo(){
    const c=this.can();if(!c.ok)return false;
    this.list=this.entries.slice(0,c.L);this.pos=0;this.replaying=true;
    this.g.restoreSnapshot(this.snap);this.mark=this.rngN;this.oppSince=false;
    return true;
  }
}
Game.prototype.snapshot=function(){
  const o={};for(const k of Object.keys(this)){const v=this[k];if(SNAP_SKIP.has(k)||typeof v==='function')continue;o[k]=v}
  return {data:structuredClone(o),rng:this.rng.state(),logLen:this.logs.length};
};
Game.prototype.restoreSnapshot=function(s){
  const d=structuredClone(s.data);for(const k of Object.keys(this))if(!SNAP_SKIP.has(k)&&typeof this[k]!=='function'&&!(k in d))delete this[k];
  Object.assign(this,d);this.rng.set(s.rng);this.logs.length=s.logLen;
};
Game.prototype.enableUndo=function(side){this.tape=new Tape(this,side);return this.tape};
// continúa la partida desde el estado actual (tras restaurar un turno)
Game.prototype.resume=async function(){
  try{
    while(!this.over){
      if(this.tape&&!this.tape.replaying){if(this.active===this.tape.hs)this.tape.start();else this.tape.stop()}
      await this.playTurn(this.active);this.active=other(this.active)}
  }catch(e){if(e instanceof GameEnd)return this.over;throw e}
  return this.over;
};
// ===== Partidas guardadas =====
// Se guarda la foto del inicio del turno del jugador + la cinta de decisiones tomadas desde entonces; al cargar se restaura y se
// repiten las decisiones hasta quedar de nuevo ante la decisión pendiente (mismo mecanismo que deshacer).
const saveSer=o=>JSON.stringify(o,(k,v)=>v instanceof Map?{$M:[...v]}:v instanceof Set?{$S:[...v]}:v);
const saveDeser=t=>JSON.parse(t,(k,v)=>v&&typeof v==='object'&&v.$M?new Map(v.$M):v&&typeof v==='object'&&v.$S?new Set(v.$S):v);
Game.prototype.saveState=function(){const T=this.tape;if(!T||!T.active||T.replaying||!T.snap||this.over)return null;
  return saveSer({snap:T.snap,entries:T.entries,logs:this.logs.slice(0,T.snap.logLen)})};
Game.prototype.loadState=function(txt){const d=saveDeser(txt);const T=this.tape;this.restoreSnapshot(d.snap);this.logs=d.logs;
  T.snap=d.snap;T.list=d.entries;T.pos=0;T.replaying=true;T.active=true;T.entries=[];T.mark=T.rngN;T.oppSince=false};

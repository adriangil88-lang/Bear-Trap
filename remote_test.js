// Prueba del juego a distancia por código: dos «dispositivos» se pasan la lista de decisiones y los dos acaban en la misma partida.
const m=require('./lib.js');const {Game,Brain,AIAgent,makeRng}=m;const fs=require('fs');
const w=JSON.parse(fs.readFileSync('weights.json','utf8'));
class LogTape{constructor(list){this.list=list;this.pos=0;this.hs=null;this.active=false}
  get replaying(){return this.pos<this.list.length}
  start(){}stop(){}before(){}
  replay(side,kind,n,t){if(process.env.DBG)console.log('replay',side,kind,this.pos,this.list.length);if(this.pos>=this.list.length)return undefined;const e=this.list[this.pos];
    if(e.side!==side||e.kind!==kind||e.t!==t)throw new Error('incompatible '+kind+' '+JSON.stringify(e)+' side='+side+' t='+t+' pos='+this.pos);this.pos++;return e.v}
  record(side,kind,v,t){this.list.push({side,kind,v,t});this.pos=this.list.length}}
const sig=g=>JSON.stringify([g.blocks,g.hand,g.deck,g.disc,g.fatigue,g.control,g.geneva,g.turnNo,g.active,[...g.crossed],g.over&&g.over.winner]);
const WAIT={};
function dev(mine,list,seed,pol){ // un dispositivo: yo decido con una política IA; el rival => se acaba el turno
  const tape=new LogTape(list.slice());
  const me=new AIAgent(mine,new Brain(w[mine]),'medium',{rng:pol,learn:false});
  const rv=mine==='S'?'I':'S';
  const remote={async notify(){},async ask(){throw WAIT}};
  const agents={};agents[mine]=me;agents[rv]=remote;
  const g=new Game({seed,scenario:'standard',handicap:{},agents});g.tape=tape;return {g,tape}}
(async()=>{let ok=0,bad=0;
  for(let n=1;n<=12;n++){
    const seed=500+n;let list=[];let cur='S';let turns=0;let over=null;
    const pol={S:makeRng(900+n),I:makeRng(1900+n)};
    for(let it=0;it<3000&&!over;it++){
      const {g,tape}=dev(cur,list,seed,pol[cur]);
      try{await g.run();over=sig(g);list=tape.list}catch(e){if(e!==WAIT){console.log('ERROR',e.stack||e);bad++;over='x';break}list=tape.list;cur=cur==='S'?'I':'S';turns++}
    }
    if(!over||over==='x'){if(!over){console.log('partida',n,'sin terminar');bad++}continue}
    // reconstrucciones independientes desde el código final: las dos deben dar la misma partida terminada
    const fin=[];for(const side of['S','I']){const {g}=dev(side,list,seed,makeRng(1));await g.run();fin.push(sig(g))}
    if(fin[0]===fin[1]&&fin[0]===over){ok++}else{bad++;console.log('partida',n,'DIFIERE')}
    // el código (JSON) sobrevive al viaje
    const rt=JSON.parse(JSON.stringify(list));const {g:g3}=dev('S',rt,seed,makeRng(1));await g3.run();if(sig(g3)!==over){bad++;console.log('JSON difiere',n)}
    console.log('partida',n,'turnos de intercambio',turns,'decisiones',list.length)
  }
  console.log('remoto: iguales',ok,'distintas',bad);process.exit(bad?1:0)})();

const m=require('./lib.js');const {Game,Brain,AIAgent,makeRng}=m;const fs=require('fs');const util=require('util');const W=JSON.parse(fs.readFileSync('./weights.json','utf8'));
const mk=(seed,side)=>{const rng=makeRng(seed);return {S:new AIAgent('S',new Brain(W.S),'medium',{rng,learn:false}),I:new AIAgent('I',new Brain(W.I),'medium',{rng,learn:false})}};
(async()=>{let ok=0,bad=0;
 for(let seed=1;seed<=25;seed++){
  const a=mk(seed);const g=new Game({seed:seed*3,agents:a});g.enableUndo('S');
  let saved=null,ref=null,cnt=0;const target=2+seed%9;
  const oa=a.S.ask.bind(a.S);a.S.ask=async(gg,req)=>{ if(!saved&&g.tape.active&&!g.tape.replaying&&++cnt>=target){saved=g.saveState();ref=util.inspect(g.snapshot(),{depth:null,maxArrayLength:null});} return oa(gg,req)};
  await g.run();if(!saved){continue}
  const b=mk(seed+100);const g2=new Game({seed:seed*3,agents:b});g2.enableUndo('S');
  let got=null;const ob=b.S.ask.bind(b.S);b.S.ask=async(gg,req)=>{if(got===null){got=util.inspect(g2.snapshot(),{depth:null,maxArrayLength:null});throw new Error('stop')}return ob(gg,req)};
  g2.loadState(saved);try{await g2.resume()}catch(e){if(e.message!=='stop')throw e}
  if(got===ref)ok++;else{bad++;console.log('seed',seed,'difiere');}
 }
 console.log('guardar/cargar: iguales',ok,'distintos',bad);
})();

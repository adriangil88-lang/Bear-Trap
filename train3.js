// currículo: aprende un bando contra un rival de nivel/pesos dados
const m=require('./lib.js');const fs=require('fs');
const {Game,Brain,AIAgent,outcomeReward,makeRng}=m;
const out=process.argv[2];const learner=process.argv[3];const N=+process.argv[4];const oppLvl=process.argv[5]||'medium';const oppW=process.argv[6];
const init=fs.existsSync(out)?JSON.parse(fs.readFileSync(out,'utf8')):{S:{},I:{}};
const bL=new Brain(init[learner]);const opp=other=learner==='S'?'I':'S';
const bO=new Brain(oppW&&oppW!=='none'?JSON.parse(fs.readFileSync(oppW,'utf8'))[opp]:{});
(async()=>{let seed=Date.now()%100000;const st={S:0,I:0,draw:0};
 for(let n=1;n<=N;n++){const rng=makeRng(seed++);
  const lvl=['hard','medium'][n%2];
  const a={};a[learner]=new AIAgent(learner,bL,lvl,{rng,learn:true});a[opp]=new AIAgent(opp,bO,oppLvl,{rng,learn:false});
  const sc=['standard','standard','standard','intro','medias'][n%5];const hcs=[{},{control:2},{control:4},{control:6},{fatigue:2},{control:3}];const g=new Game({seed:seed*7+1,scenario:sc,handicap:sc==='standard'?hcs[n%6]:{},agents:a});await g.run();a[learner].finish(outcomeReward(g,learner));st[g.over.winner||'draw']++;
  if(n%500===0)console.log(n,JSON.stringify(st));}
 init[learner]=bL.w;fs.writeFileSync(out,JSON.stringify(init));console.log('fin',learner,JSON.stringify(st));})();

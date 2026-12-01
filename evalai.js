const m=require('./lib.js');const fs=require('fs');
const {Game,Brain,AIAgent,outcomeReward,makeRng}=m;
const wf=process.argv[2];const N=+process.argv[3]||100;const lS=process.argv[4]||'medium',lI=process.argv[5]||'medium';
const w=wf&&wf!=='none'?JSON.parse(fs.readFileSync(wf,'utf8')):{S:{},I:{}};
(async()=>{
  const st={S:0,I:0,draw:0};const rs={};let turns=0,flog=null;
  for(let n=1;n<=N;n++){
    const rng=makeRng(5000+n*17);
    const aS=new AIAgent('S',new Brain(w.S),lS,{rng,learn:false}),aI=new AIAgent('I',new Brain(w.I),lI,{rng,learn:false});
    const g=new Game({seed:n*101+3,agents:{S:aS,I:aI}});
    await g.run();st[g.over.winner||'draw']++;turns+=g.turnNo;
    const r=g.over.reason.replace(/\(.*\)/,'').trim();rs[r]=(rs[r]||0)+1;
    if(n===1)flog=g;
  }
  console.log(lS,'vs',lI,JSON.stringify(st),'avgTurns',Math.round(turns/N),JSON.stringify(rs));
  if(process.argv[6]==='log'){console.log(flog.logs.slice(0,80).map(l=>l.text).join('\n'))}
})();

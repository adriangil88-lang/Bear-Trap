// determinismo: misma semilla y mismos agentes (sin aprendizaje) => misma partida
const m=require('./lib.js');const fs=require('fs');const {Game,Brain,AIAgent,makeRng,S,I}=m;
const w=JSON.parse(fs.readFileSync('weights.json','utf8'));
const run=async seed=>{const rng=makeRng(seed);const g=new Game({seed,agents:{S:new AIAgent(S,new Brain(w.S),'hard',{rng,learn:false}),I:new AIAgent(I,new Brain(w.I),'medium',{rng,learn:false})}});await g.run();return JSON.stringify([g.over,g.fatigue,g.control,g.geneva,g.logs.length,g.logs.slice(-5).map(l=>l.text)])};
(async()=>{let bad=0;for(let s=1;s<=30;s++){const a=await run(s),b=await run(s);if(a!==b){bad++;console.log('NO determinista seed',s)}}console.log('determinismo: 30 semillas, distintas',bad)})();

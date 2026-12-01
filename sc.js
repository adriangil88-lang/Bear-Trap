const m=require('./lib.js');const {Game,Brain,AIAgent,makeRng,AREA,AREAS}=m;const fs=require('fs');
const w=JSON.parse(fs.readFileSync('weights.json'));
(async()=>{const sc=process.argv[2],N=+process.argv[3]||20;const res={};let bad=0;
for(let n=0;n<N;n++){const rng=makeRng(900+n);
 const g=new Game({seed:n*7+1,scenario:sc,handicap:process.argv[4]?{fatigue:+process.argv[4],control:+process.argv[5]}:{},agents:{S:new AIAgent('S',new Brain(w.S),'medium',{rng,learn:false}),I:new AIAgent('I',new Brain(w.I),'medium',{rng,learn:false})}});
 try{await g.run()}catch(e){console.log('ERR',e.stack.split('\n').slice(0,4).join('|'));bad++;continue}
 const r=g.over&&g.over.reason.replace(/\(.*\)/,'');res[r]=(res[r]||0)+1;
 if(n===0){const cnt={S:0,I:0};}
 // mezcla
 for(const a of AREAS){const s=new Set(g.at[a].map(i=>g.blocks[i].side));if(s.size>1&&!g.pending.has(a)){}}
}
console.log(sc,'bad',bad,res)})();

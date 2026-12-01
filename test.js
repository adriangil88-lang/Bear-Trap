const fs=require('fs');
const src=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','08_undo'].map(f=>fs.readFileSync(__dirname+'/src/'+f+'.js','utf8')).join('\n');
const mod=new Function(src+'\nreturn {Game,GameEnd,BTYPE,AREAS,AREA,ADJ,S,I};')();
module.exports=mod;
if(require.main===module){
  const {Game}=mod;
  function randAgent(rng){return{
    async ask(g,req){return Math.floor(rng()*req.options.length)},
    async multi(g,req){const {items,min,max}=req;const n=min+Math.floor(rng()*(Math.min(max,items.length)-min+1));return items.slice().sort(()=>rng()-.5).slice(0,n)}}}
  let ok=0,fail=0;const N=+process.argv[2]||20;const t0=Date.now();const res={};
  for(let s=1;s<=N;s++){
    const r=(()=>{let a=s*7919;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296}})();
    const g=new Game({seed:s,agents:{S:randAgent(r),I:randAgent(r)}});
    try{ const o=await_(g.run()); }catch(e){console.log('seed',s,e.stack.split('\n').slice(0,6).join('\n'));fail++;continue}
  }
  function await_(p){return p}
  (async()=>{
    for(let s=1;s<=N;s++){
      const r=(()=>{let a=s*7919;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296}})();
      const g=new Game({seed:s,agents:{S:randAgent(r),I:randAgent(r)}});
      try{const o=await Promise.race([g.run(),new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),20000))]);res[o?o.reason:'?']=(res[o?o.reason:'?']||0)+1;ok++}
      catch(e){console.log('seed',s,e.stack.split('\n').slice(0,7).join('\n'));fail++;if(fail>3)break}
    }
    console.log('ok',ok,'fail',fail,(Date.now()-t0)+'ms',res);
  })();
}

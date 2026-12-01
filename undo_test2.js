const m=require('./lib.js');const {Game,Brain,AIAgent,makeRng,S,I}=m;const fs=require('fs');
const w=JSON.parse(fs.readFileSync('weights.json','utf8'));
const sig=g=>JSON.stringify([g.blocks,g.hand,g.deck,g.disc,g.fatigue,g.control,g.geneva,g.turnNo,g.active,[...g.crossed],g.rng.state()]);
(async()=>{let undos=0,blocked=0,fail=0,games=0,asks=0;
 for(let n=1;n<=60;n++){
  const rng=makeRng(300+n);const aiI=new AIAgent('I',new Brain(w.I),'medium',{rng,learn:false});
  const inner=new AIAgent('S',new Brain(w.S),'medium',{rng:makeRng(9+n),learn:false});
  const pre=[];let expect=null,k=0;const R=makeRng(n*77);
  const hook=gg=>{ // decisión humana viva
    if(gg.active!==S||!gg.tape||!gg.tape.active||gg.tape.replaying)return;
    asks++;
    if(expect!==null){if(sig(gg)!==expect){fail++;if(fail<3)console.log('desincronizado',n,gg.turnNo)}expect=null}
    // histórico de estados por decisión (para verificar)
    pre.push({s:sig(gg),turn:gg.turnNo});
    if(R()<0.35){const c=gg.tape.can();if(c.ok){const prev=pre[pre.length-2];if(prev&&prev.turn===gg.turnNo){expect=prev.s;pre.length-=2;undos++;gg.tape.undo();throw new Error('undo')}}else blocked++}
  };
  const human={async ask(gg,req){hook(gg);return inner.ask(gg,req)},async multi(gg,req){hook(gg);const items=req.items;const chosen=[];let rest=items.slice();
    while(rest.length&&chosen.length<req.max){const opts=rest.map(x=>({k:'pick',item:x,label:''}));if(chosen.length>=req.min)opts.push({k:'done'});
      const i=await inner.ask(gg,{side:req.side,kind:req.kind,options:opts,ctx:{...req.ctx,chosen:chosen.slice(),multi:1}});if(opts[i].k==='done')break;chosen.push(opts[i].item);rest=rest.filter(x=>x!==opts[i].item)}return chosen},async notify(){}};
  const g=new Game({seed:n*29+1,agents:{S:human,I:aiI}});g.enableUndo(S);
  let first=true,over=null;
  while(!over){try{over=first?await g.run():await g.resume();first=false;break}catch(e){if(e.message!=='undo')throw e;first=false}}
  games++;
 }
 console.log('partidas',games,'decisiones',asks,'deshacer',undos,'bloqueados',blocked,'desincronizaciones',fail);
})().catch(e=>console.log('ERR',e.stack.split('\n').slice(0,6).join('\n')));

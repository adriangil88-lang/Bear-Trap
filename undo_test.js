const m=require('./lib.js');const {Game,Brain,AIAgent,makeRng,S,I}=m;const fs=require('fs');
const w=JSON.parse(fs.readFileSync('weights.json','utf8'));
const sig=g=>JSON.stringify([g.blocks,g.hand,g.deck,g.disc,g.fatigue,g.control,g.geneva,g.turnNo,g.active,[...g.crossed]]);
(async()=>{
  let ok=0,fail=0,blocked=0,total=0;
  for(let n=1;n<=40;n++){
    const rng=makeRng(100+n);
    const aiI=new AIAgent('I',new Brain(w.I),'medium',{rng,learn:false});
    // jugador "humano" = política IA que, en un punto fijado, pide deshacer
    const inner=new AIAgent('S',new Brain(w.S),'medium',{rng:makeRng(7+n),learn:false});
    let g,seen=[],undoAt=3+(n%9),count=0,done=false,check=null,undone=0;
    const human={async ask(gg,req){
        if(gg.active===S&&gg.tape&&gg.tape.active&&!gg.tape.replaying){
          const pre=sig(gg);const c=gg.tape.can();
          seen.push({pre,c});
          if(!done&&++count===undoAt){
            total++;
            if(c.ok){const before=seen[seen.length-2];  // estado antes de la decisión anterior
              // el estado justo antes de la última decisión humana respondida
              done=true;check=seen[seen.length-2]?seen[seen.length-2].pre:null;gg.tape.undo();throw new Error('undo')}
            else{blocked++;done=true}
          }
        }
        return inner.ask(gg,req)},
      async multi(gg,req){if(gg.active===S&&gg.tape&&gg.tape.active&&!gg.tape.replaying){seen.push({pre:sig(gg),c:gg.tape.can()});if(human.firstHook)human.firstHook(gg)}const items=req.items;const chosen=[];let rest=items.slice();
        while(rest.length&&chosen.length<req.max){const opts=rest.map(x=>({k:'pick',item:x,label:''}));if(chosen.length>=req.min)opts.push({k:'done'});
          const i=await inner.ask(gg,{side:req.side,kind:req.kind,options:opts,ctx:{...req.ctx,chosen:chosen.slice(),multi:1}});if(opts[i].k==='done')break;chosen.push(opts[i].item);rest=rest.filter(x=>x!==opts[i].item)}return chosen},
      async notify(){}};
    g=new Game({seed:n*13+5,agents:{S:human,I:aiI}});g.enableUndo(S);
    let r;
    try{r=await g.run()}catch(e){
      if(e.message!=='undo')throw e;
      // tras restaurar, reanudar: la primera petición humana debe tener el estado de la decisión anterior
      let first=true;
      const chk=gg=>{if(first&&gg.tape&&!gg.tape.replaying){first=false;const s=sig(gg);if(check&&s===check)ok++;else{fail++;if(fail<3){const A=JSON.parse(check),B=JSON.parse(s);const names=['blocks','hand','deck','disc','fat','con','gen','turnNo','active','crossed'];names.forEach((nm,ix)=>{if(JSON.stringify(A[ix])!==JSON.stringify(B[ix]))console.log('DIF',n,nm,JSON.stringify(A[ix]).slice(0,150),'|',JSON.stringify(B[ix]).slice(0,150))})}}}
      };human.firstHook=chk;const o2=human.ask;human.ask=async(gg,req)=>{chk(gg);return o2(gg,req)};
      r=await g.resume();
    }
  }
  console.log('deshacer: OK',ok,'FALLO',fail,'bloqueados',blocked,'de',total);
})().catch(e=>{console.log('ERR',e.stack.split('\n').slice(0,5).join('\n'))});

const m=require('./test.js');const {Game,BTYPE,AREAS,AREA,S,I}=m;
function check(g,tag){
  const err=[];
  const cnt={};for(const b of Object.values(g.blocks))cnt[b.type]=(cnt[b.type]||0)+1;
  for(const t in BTYPE)if(cnt[t]!==BTYPE[t].n)err.push('count '+t+' '+cnt[t]);
  const ids=new Set();
  for(const a of AREAS)for(const id of g.at[a]){if(ids.has(id))err.push('dup '+id);ids.add(id);if(g.blocks[id].loc!==a)err.push('loc mismatch');}
  for(const b of Object.values(g.blocks)){if(AREA[b.loc]&&!g.at[b.loc].includes(b.id))err.push('missing at '+b.id);
    if(AREA[b.loc]){const k=AREA[b.loc].kind;
      if(b.side===S&&(k==='iran'||k==='pak'))err.push('S in '+b.loc);
      if(b.side===I&&k==='hq')err.push('I in hq');
      if(b.type==='draf'&&(k==='ssr'||k==='hq'))err.push('draf in ussr');
      if(!BTYPE[b.type].or[b.orient]&&b.orient!=='mob'&&!BTYPE[b.type].rumor)err.push('bad orient '+b.type+b.orient);
      if(BTYPE[b.type].or[b.orient]===undefined&&!BTYPE[b.type].rumor)err.push('orient not allowed '+b.type+' '+b.orient);}
    if(!AREA[b.loc]&&!['pool','elim','aside'].includes(b.loc))err.push('bad loc '+b.loc);
    if(b.side===S&&b.loc==='pool'&&!['draf'].includes(b.type))err.push('S pool '+b.type);
  }
  for(const a of AREAS){const s=g.at[a].map(i=>g.blocks[i].side);if(s.includes(S)&&s.includes(I)&&tag==='end')err.push('mixed '+a)}
  // cartas
  const tot=(s)=>g.hand[s].length+g.deck[s].length+g.disc[s].length+g.cdisc[s].length+g.box[s].length+g.spool[s].length+(s==='S'&&g.russianCard?1+g.russianExtra.length:0);
  if(g.dbgcards===undefined)g.dbgcards={};
  return err;
}
module.exports=check;
if(require.main===module){
  function randAgent(rng){return{async ask(g,req){return Math.floor(rng()*req.options.length)},
    async multi(g,req){const {items,min,max}=req;const n=min+Math.floor(rng()*(Math.min(max,items.length)-min+1));return items.slice().sort(()=>rng()-.5).slice(0,n)}}}
  (async()=>{
    let bad=0;
    for(let s=1;s<=+process.argv[2];s++){
      let a=s*7919;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};
      const g=new Game({seed:s,agents:{S:randAgent(r),I:randAgent(r)}});
      const orig=g.endOfTurn.bind(g);
      g.endOfTurn=async function(side){await orig(side);if(g.over)return;const e=check(g,'end');if(e.length){console.log('seed',s,'turn',g.turnNo,e.slice(0,5));bad++;throw new Error('inv')}};
      try{await g.run()}catch(e){if(e.message!=='inv'){console.log('seed',s,e.stack.split('\n').slice(0,5).join('\n'));bad++}}
      if(bad>3)break;
    }
    console.log('inv done bad=',bad);
  })();
}

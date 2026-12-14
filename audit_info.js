// Oráculo 4 (distinto de los anteriores): «la IA no hace trampas».
// No comprueba reglas, sino INFORMACIÓN: ante cada decisión de la IA, sus puntuaciones (a priori y rasgos)
// no deben cambiar si se altera lo que el reglamento oculta a su bando (1.0/2.1/2.2/8.0):
//  - cartas en mano y orden del mazo del rival, - tipo y orientación de los bloques rivales NO comprometidos (siempre erguidos),
//  - qué bloques hay en la reserva del rival.
// Uso: node audit_info.js N semilla0 salida.json
const fs=require('fs');
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
const src=names.map(f=>fs.readFileSync(__dirname+'/src/'+f+'.js','utf8')).join('\n');
const m=new Function(src+'\nreturn {Game,BTYPE,AREA,S,I,Brain,AIAgent,makeRng,priors,features};')();
const {Game,BTYPE,AREA,S,I,Brain,AIAgent,makeRng,priors,features}=m;
const N=+process.argv[2]||20,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_info.json';
const W=JSON.parse(fs.readFileSync(__dirname+'/weights.json','utf8'));
const F={games:0,asks:0,checks:0,leaks:{},ex:[]};
const rep=(kind,det)=>{F.leaks[kind]=(F.leaks[kind]||0)+1;if(F.ex.length<30)F.ex.push({kind,det})};
const ser=(g,side,req)=>{const p=priors(g,side,req);const f=req.options.map((_,i)=>features(g,side,req,i));return JSON.stringify([p,f])};
function perturb(g,side,rng){
  const en=side===S?I:S,undo=[];
  // 1) cartas del rival: otro contenido, misma cantidad
  const kinds=[...new Set([...g.hand[en],...g.deck[en],...g.disc[en]].map(c=>c.k))];
  for(const c of g.hand[en]){const o=c.k;c.k=kinds[Math.floor(rng()*kinds.length)];undo.push(()=>{c.k=o})}
  // 2) orden del mazo del rival
  {const d=g.deck[en],o=d.slice();for(let i=d.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[d[i],d[j]]=[d[j],d[i]]}undo.push(()=>{g.deck[en]=o;})}
  // 2b) orden de MI propio mazo (boca abajo): tampoco debe influir
  {const d=g.deck[side],o=d.slice();for(let i=d.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[d[i],d[j]]=[d[j],d[i]]}undo.push(()=>{g.deck[side]=o;})}
  // 3) bloques rivales ocultos en el tablero: orientaciones y tipos intercambiados dentro de su bando
  const shown=new Set(g.C?g.C.committed:[]);
  const hid=Object.values(g.blocks).filter(b=>b.side===en&&AREA[b.loc]&&!shown.has(b.id)&&!(g.C&&g.C.adjSrc&&0));
  const ty=hid.map(b=>b.type),or=hid.map(b=>b.orient);
  const perm=hid.map((_,i)=>i).sort(()=>rng()-.5);
  hid.forEach((b,i)=>{const p=hid[perm[i]];b._t=b.type;b._o=b.orient;
    if(p.type===b.type||(BTYPE[p.type].rumor===BTYPE[b.type].rumor&&(BTYPE[p.type].or[b.orient]!==undefined||BTYPE[p.type].rumor))){b.type=p.type}
    const ors=Object.keys(BTYPE[b.type].or||{});if(ors.length&&rng()<.7)b.orient=ors[Math.floor(rng()*ors.length)];});
  // 3b) reserva del rival (fuera del tablero): qué bloques hay es oculto
  const pool=Object.values(g.blocks).filter(b=>b.side===en&&b.loc==='pool'&&BTYPE[b.type].or&&!BTYPE[b.type].rumor);
  const tys=[...new Set(Object.values(g.blocks).filter(b=>b.side===en&&!BTYPE[b.type].rumor).map(b=>b.type))];pool.forEach(b=>{b._pt=b.type;b.type=tys[Math.floor(rng()*tys.length)]});
  undo.push(()=>{for(const b of pool){b.type=b._pt;delete b._pt}});
  undo.push(()=>{for(const b of hid){b.type=b._t;b.orient=b._o;delete b._t;delete b._o}});
  return ()=>{for(let i=undo.length-1;i>=0;i--)undo[i]()};
}
(async()=>{
 for(let seed=S0;seed<S0+N;seed++){
  const rng=makeRng(seed),prng=makeRng(seed*7+1);
  const mk=side=>{const a=new AIAgent(side,new Brain(W[side]),['easy','medium','hard'][seed%3],{rng,learn:false});const oa=a.ask.bind(a);
    a.ask=async(g,req)=>{F.asks++;
      if(!g.over&&true){const base=ser(g,side,req);const un=perturb(g,side,prng);let alt;try{alt=ser(g,side,req)}finally{un()}
        F.checks++;if(alt!==base)rep(req.kind,{seed,kind:req.kind,side});
        const again=ser(g,side,req);if(again!==base)rep('NO-RESTAURA '+req.kind,{seed})}
      return oa(g,req)};return a};
  const g=new Game({seed:seed*5+3,agents:{S:mk('S'),I:mk('I')}});
  try{await g.run()}catch(e){if(e.message!=='fin'&&!e.winner)throw e}F.games++;
 }
 fs.writeFileSync(OUT,JSON.stringify(F,null,1));
 console.log(JSON.stringify({games:F.games,asks:F.asks,checks:F.checks,leaks:F.leaks}));
})();

// Pruebas de reglas exactas (reglamento 2026): se ejecutan con  node rules_test.js
const M=require('./lib.js');const {Game,S,I}=M;
let bad=0;const ok=(c,m)=>{if(!c){bad++;console.log('FALLO:',m)}else console.log('ok  ',m)};
const first={async ask(g,r){return 0},async multi(g,r){return r.items.slice(0,r.min)},async notify(){}};
const mk=()=>new Game({seed:3,agents:{S:first,I:first}});
(async()=>{
  // 7.1 ejemplo: 3 blindados, sólo autopista, marcha forzada = 5
  let g=mk();const arm=[1,2,3].map(()=>g.newBlock('arm','kabul'));
  const gp=g.groupProps(S,arm);
  // cadena de 5 fronteras de autopista desde la URSS
  let path=['ssr_west'];while(path.length<6){const cur=path[path.length-1];const nx=Object.entries(M.ADJ[cur]).find(([n,t])=>t==='highway'&&!path.includes(n));if(!nx)break;path.push(nx[0])}
  const L=path.length-1;
  ok(g.allowance(S,gp,path,true)===1+2+1+1,'3 blindados, sólo autopista + marcha forzada = 5 (cadena '+L+')');
  ok(g.allowance(S,g.groupProps(S,[arm[0]]),path.slice(0,2),false)===1+2+1,'blindado solo en autopista = 4');
  ok((()=>{const ss=M.AREAS.filter(x=>x.startsWith('ssr'));const pr=[];for(const x of ss)for(const y of ss)if(x<y&&M.ADJ[x][y])pr.push([x,y]);return pr.length>0&&g.allowance(I,g.groupProps(I,[g.newBlock('sun','kabul')]),pr[0],false)===1&&g.allowance(S,g.groupProps(S,[g.newBlock('inf','kabul')]),pr[0],false)===3})(),'insurgente entre dos SSR: sin bono de autopista');
  // 7.2 umbrales de arrollamiento
  ok(g.overrunNeed(S,{onlyArmor:true},1)===3,'arrollamiento blindados 3x');
  ok(g.overrunNeed(S,{onlyArmor:false},2)===8,'arrollamiento soviético 4x');
  ok(g.overrunNeed(I,{onlyLash:true},1)===5,'arrollamiento Lashkar 5x');
  ok(g.overrunNeed(I,{onlyLash:false},1)===4,'arrollamiento insurgente 4x');
  // 8.2/8.6 el Señor de la guerra comprometido da los empates a los insurgentes
  g=mk();const a='tarinkot';
  const w=g.newBlock('war',a),l=g.newBlock('lash',a),d=g.newBlock('draf',a);
  g.hand.S=[g.mkCard('DRAF')];g.hand.I=[g.mkCard('LASH')];
  await g.combat(a,I);
  ok(g.blocksIn(a,S).length===0&&g.blocksIn(a,I).length>0,'empate con Warlord comprometido: ganan insurgentes');
  // sin Warlord el empate es soviético
  g=mk();const l2=g.newBlock('lash',a),l3=g.newBlock('lash',a),d2=g.newBlock('draf',a);
  g.hand.S=[g.mkCard('DRAF')];g.hand.I=[g.mkCard('LASH'),g.mkCard('LASH')];
  // I: mob 1 + 1 = 2 ; S: DRAF mob 2 -> empate -> soviéticos
  await g.combat(a,I);
  ok(g.blocksIn(a,I).length===0||g.blocksIn(a,S).length>0,'empate sin Warlord: ganan soviéticos');
  console.log(bad?('FALLOS '+bad):'todas las pruebas de reglas OK');process.exit(bad?1:0);
})().catch(e=>{console.log(e.stack);process.exit(2)});

// Arnés de pruebas por frase: cada prueba declara los ids de frase del reglamento que verifica.
const M=require('../lib.js');
const {Game,S,I,BTYPE,AREAS,AREA,ADJ}=M;
const results=[];let cur=null;
let CUR=null;const rec=m=>{if(CUR&&m)CUR.asserts.add(m)};
const A=(c,m)=>{if(!c)throw new Error(m||'aserción');rec(m)};
const eq=(a,b,m)=>{if(a!==b)throw new Error((m||'')+' esperado '+b+' obtenido '+a);rec(m)};
const tests=[];
const T=(ids,name,fn)=>tests.push({ids,name,fn});
const mkAgent=(rules={},log=null)=>({
  async ask(g,r){if(log)log.push({kind:r.kind,opts:r.options.map(o=>o.k)});const f=rules[r.kind];if(f){const i=f(r,g);if(i!==undefined&&i!==null)return i}return 0},
  async multi(g,r){const f=rules['m:'+r.kind];if(f)return f(r,g);return r.items.slice(0,r.min)},
  async notify(g,s,info){}});
const byK=k=>r=>{const i=r.options.findIndex(o=>o.k===k);return i<0?undefined:i};
function scene(o={}){
  const g=new Game({seed:o.seed||5,agents:{S:mkAgent(o.rs||{},o.logS),I:mkAgent(o.ri||{},o.logI)}});
  for(const [t,def] of Object.entries(BTYPE))for(let i=0;i<def.n;i++)g.newBlock(t,t==='spz'?'aside':'pool');
  g.gcount={S:0,I:0};g.resetTurnState();if(!o.instant)g.checkInstant=()=>{};
  return g;
}
const put=(g,type,area,orient='mob')=>{const side=BTYPE[type].side;const b=g.pool(side,[type])[0]||g.find(type).find(x=>x.loc==='aside');g.moveBlock(b.id,area);b.orient=BTYPE[type].rumor?'mob':orient;return b};
const cards=(g,side,ks)=>{g.hand[side]=ks.map(k=>g.mkCard(k))};
const deckN=(g,side,n,k)=>{g.deck[side]=Array.from({length:n},()=>g.mkCard(k||(side==='S'?'INF':'SUN')))};
async function runAll(filter){
  const cov=new Map();let pass=0,fail=0;const fails=[];
  for(const t of tests){
    if(filter&&!t.name.includes(filter))continue;
    CUR=t;t.asserts=new Set();
    try{await t.fn();pass++;for(const id of t.ids)cov.set(id,(cov.get(id)||[]).concat(t.name));}
    catch(e){fail++;fails.push(t.name+' :: '+e.message.split('\n')[0]+(e.stack&&!/aserción|esperado/.test(e.message)?' @'+(e.stack.split('\n')[1]||'').trim():''))}
  }
  return {pass,fail,fails,cov};
}
module.exports={M,Game,S,I,BTYPE,AREAS,AREA,ADJ,A,eq,T,mkAgent,byK,scene,put,cards,deckN,runAll,tests};

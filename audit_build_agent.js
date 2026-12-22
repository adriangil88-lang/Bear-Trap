// Política aleatoria determinista (misma en Node y en el navegador): sólo depende de la semilla y de la secuencia de decisiones.
(function(){
  function mk(seed){let a=seed>>>0;const rnd=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
    const ag={async ask(g,r){const o=r.options;
        // sesgo determinista: provoca cartas de estrategia y reacciones para cubrir más reglas
        if(r.kind==='turntype'){const j=o.findIndex(x=>x.k==='strategy');if(j>=0&&rnd()<.45)return j}
        const j=o.findIndex(x=>x.k==='play'||x.k==='yes');if(j>=0&&rnd()<.6)return j;
        return Math.floor(rnd()*o.length)},
      async multi(g,r){const idx=r.items.map((_,i)=>i),n=r.min+Math.floor(rnd()*(r.max-r.min+1)),sel=[];for(let k=0;k<n&&idx.length;k++)sel.push(r.items[idx.splice(Math.floor(rnd()*idx.length),1)[0]]);return sel},
      async notify(){}};return ag}
  async function play(Game,seed,cap){
    const SC=['standard','intro','medias'][seed%3],HC=seed%5===0?{fatigue:2,control:1}:{};
    const g=new Game({seed,scenario:SC,handicap:HC,agents:{S:mk(seed*2+1),I:mk(seed*2+2)}});let asks=0;const ks={};
    for(const s of ['S','I']){const a=g.agents[s],o=a.ask;a.ask=async function(...x){if(++asks>cap)throw new Error('cap');ks[x[1].kind]=(ks[x[1].kind]||0)+1;return o.apply(this,x)}}
    let err=null;try{await g.run()}catch(e){err=e&&e.constructor&&e.constructor.name==='GameEnd'?'end':String(e).slice(0,80)}
    return {seed,sc:SC,err,over:g.over&&{w:g.over.winner,r:g.over.reason},turn:g.turnNo,ks,fat:g.fatigue,ctl:g.control,asks,logs:g.logs.length,
      h:g.logs.reduce((h,e)=>{const s=(e.text||'')+'|'+(e.side||'');for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;return h},7)}}
  const api={play};if(typeof module!=='undefined')module.exports=api;else window.__AB=api;
})();

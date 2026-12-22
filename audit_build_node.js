// Lado Node del oráculo 11: ejecuta las partidas con el motor de src (lib.js) y guarda los resultados en /tmp/ab/src.json
const m=require('./lib.js');const ab=require('./audit_build_agent.js');
const N=+process.argv[2],S0=+process.argv[3];(async()=>{const out=[];for(let i=0;i<N;i++)out.push(await ab.play(m.Game,S0+i,200000));require('fs').mkdirSync('/tmp/ab',{recursive:true});require('fs').writeFileSync('/tmp/ab/src.json',JSON.stringify(out));console.log('src',out.length,out.filter(x=>x.err&&x.err!=='end').length,'errores')})();

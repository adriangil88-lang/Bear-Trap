const fs=require('fs');
for(const f of fs.readdirSync(__dirname).filter(x=>/^a_.*\.js$/.test(x)).sort())require('./'+f);
const {runAll}=require('./h.js');
(async()=>{const r=await runAll(process.argv[2]);
 console.log('pasan',r.pass,'fallan',r.fail);r.fails.forEach(f=>console.log(' ✗',f));
 fs.writeFileSync(__dirname+'/cov.json',JSON.stringify([...r.cov.entries()]));
})();

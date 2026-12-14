const fs=require('fs'),path=require('path');const esbuild=require('esbuild');
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
const src=names.map(f=>fs.readFileSync(__dirname+'/src/'+f+'.js','utf8')).join('\n');
fs.writeFileSync(__dirname+'/ui/engine.js',src+'\nexport {Game,GameEnd,BTYPE,AREAS,AREA,ADJ,BOXES,BOXIDS,TRACKS,S,I,Brain,AIAgent,LEVELS,outcomeReward,makeRng,STRAT_NAME,ORI_NAME,isSSR,other};\n');
// assets -> data URLs
const man=JSON.parse(fs.readFileSync('assets/manifest.json'));const files=[];
const walk=d=>{for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())walk(p);else if(!p.endsWith('manifest.json'))files.push(p)}};walk('assets');
const mime={jpg:'image/jpeg',png:'image/png'};const A={};
for(const p of files){const rel=path.relative('assets',p);A[rel]='data:'+mime[p.split('.').pop()]+';base64,'+fs.readFileSync(p).toString('base64')}
fs.writeFileSync('ui/assets_data.js','export default '+JSON.stringify(A)+';');
// PDFs del proyecto (reglamento, playbook, ayuda) dentro del juego; PDFMAX=1 usa los originales
const PD=[['rules','Reglamento (2026)','rulebook'],['aid','Ayuda de jugador','aid'],['play','Playbook (ejemplos de juego)','playbook']];
if(process.env.LAZY){ // versión para GitHub Pages: los PDF van aparte (se descargan al abrirlos y quedan guardados para jugar sin conexión)
  fs.mkdirSync('dist/pdf',{recursive:true});
  fs.writeFileSync('ui/pdfs_data.js','export default '+JSON.stringify(PD.map(([id,title,f])=>{const n=f+(process.env.PDFMAX?'':'_s')+'.pdf';fs.copyFileSync('pdf_src/'+n,'dist/pdf/'+f+'.pdf');return {id,title,url:'pdf/'+f+'.pdf'}}))+';');
}else fs.writeFileSync('ui/pdfs_data.js','export default '+JSON.stringify(PD.map(([id,title,f])=>({id,title,data:fs.readFileSync('pdf_src/'+f+(process.env.PDFMAX?'':'_s')+'.pdf').toString('base64')})))+';');
fs.writeFileSync('ui/pdf_worker_data.js','export default '+JSON.stringify(fs.readFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.js','utf8'))+';');
fs.writeFileSync('ui/weights_data.js','export default '+fs.readFileSync('weights.json','utf8')+';');
esbuild.buildSync({entryPoints:['ui/main.js'],bundle:true,minify:true,format:'iife',outfile:'dist/app.js',target:['safari15','chrome100'],loader:{'.js':'js'},logLevel:'warning'});
const html=fs.readFileSync('ui/index.html','utf8').replace('/*CSS*/',()=>fs.readFileSync('ui/style.css','utf8')).replace('<!--JS-->',()=>'<script>'+fs.readFileSync('dist/app.js','utf8').replace(/<\/script/g,'<\\/script')+'</script>');
const BID=process.env.BUILD||'dev';const html2=html.replace('<script>','<script>window.__BUILD__="'+BID+'";</script><script>');
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync(process.env.OUT||'dist/BearTrap.html',html2);
console.log('ok',(html2.length/1e6).toFixed(1)+'MB',BID);

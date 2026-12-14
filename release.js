// Publicación: node release.js  -> construye (Pages: PDFs aparte; independiente: todo en un archivo), estampa la versión y copia al repositorio.
// Después: cd ../bear-trap && git add -A && git commit && git push   (GitHub Pages sirve el repositorio; las apps instaladas ven la versión nueva y avisan).
const fs=require('fs'),cp=require('child_process');
const REPO=process.env.REPO||'/home/claude/bear-trap';
const id=new Date().toISOString().replace(/[-:T]/g,'').slice(0,12);
const run=(env,out)=>cp.execSync('node build.js',{stdio:'inherit',env:{...process.env,...env,BUILD:id,OUT:out}});
fs.rmSync('dist/pdf',{recursive:true,force:true});
run({LAZY:'1'},'dist/BearTrap_pages.html');                       // Pages: ~11 MB + PDFs a demanda
run({LAZY:'',PDFMAX:''},'dist/BearTrap_standalone.html');          // un solo archivo, PDFs adecuados
run({LAZY:'',PDFMAX:'1'},'dist/BearTrap_max.html');                // un solo archivo, PDFs originales
run({LAZY:'1'},'dist/BearTrap_pages.html');                        // vuelve a dejar dist/pdf con los PDFs de la versión Pages
fs.mkdirSync(REPO+'/pdf',{recursive:true});
fs.copyFileSync('dist/BearTrap_pages.html',REPO+'/index.html');
for(const f of fs.readdirSync('dist/pdf'))fs.copyFileSync('dist/pdf/'+f,REPO+'/pdf/'+f);
fs.copyFileSync('dist/BearTrap_standalone.html',REPO+'/BearTrap_offline.html');
fs.copyFileSync('dist/BearTrap_max.html',REPO+'/BearTrap_max.html');
fs.writeFileSync(REPO+'/sw.js',fs.readFileSync('pwa/sw.js','utf8').replace('@BUILD@',id));
fs.copyFileSync('pwa/manifest.webmanifest',REPO+'/manifest.webmanifest');fs.copyFileSync('pwa/icon.png',REPO+'/icon.png');
fs.writeFileSync(REPO+'/version.json',JSON.stringify({v:id}));
for(const f of ['src','ui'])cp.execSync(`rm -rf ${REPO}/${f} && cp -r ${f} ${REPO}/${f}`);cp.execSync(`cp release.js build.js ${REPO}/ && mkdir -p ${REPO}/pwa && cp pwa/* ${REPO}/pwa/`);
console.log('versión',id);

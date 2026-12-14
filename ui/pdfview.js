// Visor de PDF sin conexión: desplegable de documentos, navegación, zoom y buscador de palabras.
import * as pdfjs from 'pdfjs-dist/build/pdf.min.js';
import WORKER from './pdf_worker_data.js';
import PDFS from './pdfs_data.js';
const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
let inited=false;
function init(){if(inited)return;inited=true;
  const blob=new Blob([WORKER],{type:'text/javascript'});pdfjs.GlobalWorkerOptions.workerSrc=URL.createObjectURL(blob)}
const b64=d=>{const s=atob(d);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
const DOCS=PDFS.map(p=>({id:p.id,title:p.title,pdf:null,text:null,pages:0}));
async function load(d){
  if(d.pdf)return d.pdf;init();
  const meta=PDFS.find(p=>p.id===d.id);
  const data=meta.data?b64(meta.data):new Uint8Array(await (await fetch(meta.url)).arrayBuffer());
  d.pdf=await pdfjs.getDocument({data,disableFontFace:false}).promise;d.pages=d.pdf.numPages;return d.pdf}
// texto de cada página (cadena + rangos por elemento), para buscar y resaltar
async function pageText(d,n){
  d.text=d.text||{};if(d.text[n])return d.text[n];
  const pdf=await load(d);const pg=await pdf.getPage(n);const tc=await pg.getTextContent();
  let s='';const items=[];
  for(const it of tc.items){if(!it.str)continue;const st=s.length;s+=it.str;items.push({it,st,en:s.length});s+=it.hasEOL?'\n':' '}
  return d.text[n]={s,ns:norm(s),items};
}
function matches(ns,q){const out=[];if(!q)return out;let i=0;while((i=ns.indexOf(q,i))>=0){out.push([i,i+q.length]);i+=q.length}return out}
export function openPdfViewer(root,{onClose,initial}={}){
  root.innerHTML=`<div class="pv"><div class="pvbar">
    <select id="pvDoc">${DOCS.map(d=>`<option value="${d.id}">${d.title}</option>`).join('')}</select>
    <button class="btn" id="pvPrev">◀</button><span class="pvpg"><input id="pvN" type="number" min="1" value="1"> / <b id="pvT">–</b></span><button class="btn" id="pvNext">▶</button>
    <button class="btn" id="pvZm">−</button><button class="btn" id="pvZp">＋</button><button class="btn" id="pvFit">↔</button>
    <button class="btn" id="pvX">✕</button></div>
    <div class="pvbar"><input id="pvQ" type="search" placeholder="Buscar palabra o frase…" autocomplete="off"><label class="pvall"><input type="checkbox" id="pvAll"> todos los documentos</label>
    <button class="btn" id="pvGo">Buscar</button><button class="btn" id="pvPv">▲</button><button class="btn" id="pvNx">▼</button><span id="pvCnt" class="pvcnt"></span></div>
    <div class="pvbody"><div class="pvres" id="pvRes"></div><div class="pvpage" id="pvPage"><div class="pvwrap" id="pvWrap"><canvas id="pvCv"></canvas><canvas id="pvHl"></canvas></div></div></div></div>`;
  const $=s=>root.querySelector(s);
  const st={doc:DOCS.find(d=>d.id===initial)||DOCS[0],page:1,zoom:0,q:'',hits:[],hi:-1,tok:0};
  $('#pvDoc').value=st.doc.id;
  const fitScale=(vp1)=>{const w=$('#pvPage').clientWidth-16;return w/vp1.width};
  async function render(){
    const my=++st.tok;const pdf=await load(st.doc);const n=Math.min(Math.max(1,st.page),pdf.numPages);st.page=n;
    $('#pvN').value=n;$('#pvT').textContent=pdf.numPages;
    const pg=await pdf.getPage(n);const v1=pg.getViewport({scale:1});const sc=st.zoom||fitScale(v1);
    const dpr=Math.min(devicePixelRatio||1,3);const vp=pg.getViewport({scale:sc*dpr});
    const cv=$('#pvCv'),hl=$('#pvHl');cv.width=hl.width=Math.floor(vp.width);cv.height=hl.height=Math.floor(vp.height);
    cv.style.width=hl.style.width=Math.floor(vp.width/dpr)+'px';cv.style.height=hl.style.height=Math.floor(vp.height/dpr)+'px';
    $('#pvWrap').style.width=cv.style.width;
    await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
    if(my!==st.tok)return;
    await highlight(vp,n);
  }
  async function highlight(vp,n){
    const ctx=$('#pvHl').getContext('2d');ctx.clearRect(0,0,vp.width,vp.height);
    const q=norm(st.q.trim());if(!q)return;
    const t=await pageText(st.doc,n);const ms=matches(t.ns,q);
    // el hit activo de esta página
    const act=st.hits[st.hi];const actIdx=act&&act.doc===st.doc.id&&act.page===n?act.k:-1;let scrolled=false;
    ms.forEach(([a,b],k)=>{
      for(const e of t.items){const lo=Math.max(a,e.st),hi=Math.min(b,e.en);if(hi<=lo)continue;
        const it=e.it;const len=Math.max(1,e.en-e.st);const tx=pdfjs.Util.transform(vp.transform,it.transform);
        const w=it.width*vp.scale,h=Math.hypot(tx[2],tx[3]);const x=tx[4]+w*((lo-e.st)/len),wd=w*((hi-lo)/len);
        ctx.fillStyle=k===actIdx?'rgba(255,140,0,.55)':'rgba(255,230,0,.45)';ctx.fillRect(x,tx[5]-h,wd,h*1.15);
        if(k===actIdx&&!scrolled){scrolled=true;const dpr=Math.min(devicePixelRatio||1,3);const pgEl=$('#pvPage');pgEl.scrollTop=Math.max(0,(tx[5]-h)/dpr-pgEl.clientHeight/3)}}
    });
  }
  async function search(){
    const q=norm(st.q=$('#pvQ').value.trim());st.hits=[];st.hi=-1;const res=$('#pvRes');res.innerHTML='';
    if(!q){$('#pvCnt').textContent='';render();return}
    $('#pvCnt').textContent='Buscando…';
    const docs=$('#pvAll').checked?DOCS:[st.doc];let total=0;
    for(const d of docs){const pdf=await load(d);
      for(let n=1;n<=pdf.numPages;n++){const t=await pageText(d,n);const ms=matches(t.ns,q);
        ms.forEach(([a,b],k)=>{st.hits.push({doc:d.id,page:n,k,a,b,txt:t.s})});}
    }
    total=st.hits.length;$('#pvCnt').textContent=total?`${total} resultado${total>1?'s':''}`:'Sin resultados';
    res.innerHTML=st.hits.slice(0,400).map((h,i)=>{const s=h.txt;const a=Math.max(0,h.a-40),b=Math.min(s.length,h.b+60);
      const snip=(a>0?'…':'')+esc(s.slice(a,h.a))+'<mark>'+esc(s.slice(h.a,h.b))+'</mark>'+esc(s.slice(h.b,b))+(b<s.length?'…':'');
      return `<div class="pvhit" data-i="${i}"><b>${DOCS.find(d=>d.id===h.doc).title} · p. ${h.page}</b><br>${snip.replace(/\n/g,' ')}</div>`}).join('');
    res.querySelectorAll('.pvhit').forEach(e=>e.onclick=()=>go(+e.dataset.i));
    if(total)go(0);else render();
  }
  const esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  async function go(i){
    if(!st.hits.length)return;st.hi=(i+st.hits.length)%st.hits.length;const h=st.hits[st.hi];
    if(st.doc.id!==h.doc){st.doc=DOCS.find(d=>d.id===h.doc);$('#pvDoc').value=h.doc}
    st.page=h.page;await render();
    root.querySelectorAll('.pvhit').forEach(e=>e.classList.toggle('on',+e.dataset.i===st.hi));
    const on=root.querySelector('.pvhit.on');if(on)on.scrollIntoView({block:'nearest'});
    $('#pvCnt').textContent=`${st.hi+1} / ${st.hits.length}`;
  }
  $('#pvDoc').onchange=()=>{st.doc=DOCS.find(d=>d.id===$('#pvDoc').value);st.page=1;st.hits=[];st.hi=-1;$('#pvRes').innerHTML='';if(st.q)search();else render()};
  $('#pvPrev').onclick=()=>{st.page--;render()};$('#pvNext').onclick=()=>{st.page++;render()};
  $('#pvN').onchange=()=>{st.page=+$('#pvN').value||1;render()};
  const zoom=f=>async()=>{const pdf=await load(st.doc);const pg=await pdf.getPage(st.page);const cur=st.zoom||fitScale(pg.getViewport({scale:1}));st.zoom=Math.max(0.4,Math.min(5,cur*f));render()};
  $('#pvZp').onclick=zoom(1.25);$('#pvZm').onclick=zoom(0.8);$('#pvFit').onclick=()=>{st.zoom=0;render()};
  $('#pvGo').onclick=search;$('#pvQ').onkeydown=e=>{if(e.key==='Enter')search()};
  $('#pvNx').onclick=()=>go(st.hi+1);$('#pvPv').onclick=()=>go(st.hi-1);
  $('#pvX').onclick=()=>{st.tok++;onClose&&onClose()};
  addEventListener('resize',()=>{if(root.firstChild&&!st.zoom)render()});
  render();
  return {search:q=>{$('#pvQ').value=q;return search()},state:st};
}

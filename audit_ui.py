# Oráculo 13: NO INTERFERENCIA EN LA INTERFAZ 3D. Con el juego entregado (HTML) en un Chrome real, se toman estados reales de partida (a mitad de partida,
# muchas semillas y puntos de corte) y se dibuja el tablero con la propia escena 3D del juego desde el punto de vista de cada bando. Después se perturba
# TODO lo que ese bando no debe poder saber de los bloques rivales NO revelados (tipo, orientación, y hasta el número de identificación interno, que está
# correlacionado con el tipo) y se vuelve a dibujar: todo lo que el jugador puede ver (posiciones de cada ficha por orden de llegada, cara visible,
# adhesivo visible, rotación, color, apilamiento ×N) debe ser EXACTAMENTE igual. También se comprueba que lo revelado sí se enseña.
# Uso: python3 audit_ui.py N semilla0 fichero.html
import asyncio,sys,json
from playwright.async_api import async_playwright
N,S0,FILE=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3];MUT=int(sys.argv[4]) if len(sys.argv)>4 else 0
JS=r"""
async([N,S0,MUT])=>{
const G=window.__g.constructor,sc=window.__scene;
const mkrng=seed=>{let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
class Stop extends Error{}
async function state(seed,K){const rnd=mkrng(seed*3+1);let n=0;
  const ag=()=>({async ask(g,r){if(++n>K)throw new Stop();return Math.floor(rnd()*r.options.length)},async multi(g,r){const idx=r.items.map((_,i)=>i),k=r.min+Math.floor(rnd()*(r.max-r.min+1)),sel=[];for(let j=0;j<k&&idx.length;j++)sel.push(r.items[idx.splice(Math.floor(rnd()*idx.length),1)[0]]);return sel},async notify(){}});
  const g=new G({seed,scenario:['standard','intro','medias'][seed%3],agents:{S:ag(),I:ag()}});
  try{await g.run()}catch(e){if(!(e instanceof Stop)&&e.constructor.name!=='GameEnd')throw e}return g}
function reset(){for(const m of Object.values(sc.meshes))sc.scene.remove(m);sc.meshes={};sc._draf=[];sc.shown=new Set();sc._seen=false;sc.stacks={}}
if(MUT===1){const os=sc.sync.bind(sc);sc.sync=function(g,v){os(g,v);for(const m of Object.values(sc.meshes)){m.userData.st.visible=true;m.rotation.y=0;m.userData.flip=0}}} // mutación: fichas rivales boca arriba
if(MUT===2){const os=sc.angleFor.bind(sc);sc.angleFor=function(b){return os(b)} ;const o2=sc.sync.bind(sc);sc.sync=function(g,v){o2(g,v);for(const m of Object.values(sc.meshes)){const b=g.blocks[m.userData.blockId];if(b&&b.side!==v)m.userData.target={x:m.userData.target.x+(b.type==='arm'?0.01:0),z:m.userData.target.z}}}} // mutación: desplazamiento según el tipo
const r3=v=>Math.round(v*1000)/1000;
function eff(o){while(o){if(o.visible===false)return false;o=o.parent}return true}
function ser(g,view){reset();sc.sync(g,view);const out={};
  for(const a of Object.keys(g.at)){const L=[];g.at[a].forEach((id,i)=>{const b=g.blocks[id],m=sc.meshes[id];if(!m){L.push(null);return}
    const u=m.userData,hidden=b.side!==view&&!sc.shown.has(id),stv=eff(u.st)&&eff(m);
    const o={side:b.side,x:r3(u.target.x),z:r3(u.target.z),vis:m.visible,flip:r3(u.flip),ry:r3(m.rotation.y),stv,bodyCol:u.body.material.color.getHex()};
    const hs=t=>{let h=7;for(let i=0;i<t.length;i++)h=(Math.imul(h,31)+t.charCodeAt(i))|0;return h};
    const im=u.st.material.map&&u.st.material.map.image;const tx=im&&im.src?hs(im.src):0;
    if(hidden){o.hid=1;if(stv){o.tx=tx;o.rz=r3(u.st.rotation.z)}}else{o.type=b.type;o.orient=b.orient;o.rz=r3(u.st.rotation.z)}
    L.push(o)});out[a]=L}
  out.__stacks=Object.fromEntries(Object.entries(sc.stacks||{}).map(([a,s])=>[a,[s.n,r3(s.pos.x),r3(s.pos.z)]]));return out}
const bad=[];let checked=0,hiddenSeen=0,perturbed={tipo:0,orient:0,id:0};
function perturb(g,view,kind,rnd){const en=view==='S'?'I':'S';const xs=Object.values(g.blocks).filter(b=>b.side===en&&g.at[b.loc]);if(xs.length<2)return false;
  if(kind==='tipo'){const x=xs[Math.floor(rnd()*xs.length)],y=xs[Math.floor(rnd()*xs.length)];if(x===y||(x.type===y.type&&x.orient===y.orient))return false;const t=[x.type,x.orient];x.type=y.type;x.orient=y.orient;y.type=t[0];y.orient=t[1];return true}
  if(kind==='orient'){const x=xs[Math.floor(rnd()*xs.length)];const ors=Object.keys(window.__BTYPE?window.__BTYPE[x.type].or:{mob:1,dis:1,fort:1});const o=ors[Math.floor(rnd()*ors.length)];if(o===x.orient)return false;x.orient=o;return true}
  if(kind==='id'){const ids=xs.map(b=>b.id),perm=ids.slice();for(let i=perm.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[perm[i],perm[j]]=[perm[j],perm[i]]}
    const map={};ids.forEach((id,i)=>map[id]=perm[i]);if(ids.every(id=>map[id]===id))return false;
    const nb={};for(const b of Object.values(g.blocks)){const old=b.id;if(map[old]){b.id=map[old]}nb[b.id]=b}g.blocks=nb;
    for(const a of Object.keys(g.at))g.at[a]=g.at[a].map(i=>map[i]||i);return true}}
for(let n=0;n<N;n++){const seed=S0+n,rnd=mkrng(seed*7+5);const K=20+Math.floor(rnd()*900);
  for(const view of ['S','I']){for(const kind of ['tipo','orient','id']){
    const A=await state(seed,K),B=await state(seed,K);if(!perturb(B,view,kind,rnd))continue;perturbed[kind]++;
    const a=ser(A,view),b=ser(B,view);checked++;
    if(JSON.stringify(a)!==JSON.stringify(b)){const k=Object.keys(a).find(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]));if(bad.length<25)bad.push({seed,K,view,kind,area:k,a:JSON.stringify(a[k]).slice(0,200),b:JSON.stringify(b[k]).slice(0,200)})}
    for(const L of Object.values(a))if(Array.isArray(L))for(const o of L)if(o&&o.hid)hiddenSeen++;
  }}}
// control positivo: lo REVELADO (scene.shown) sí se enseña con su tipo y su adhesivo
let pos=0,posBad=0;for(let n=0;n<Math.min(N,6);n++){const g=await state(S0+n,300);const x=Object.values(g.blocks).find(b=>b.side==='I'&&g.at[b.loc]);if(!x)continue;
  reset();sc.shown=new Set([x.id]);sc.sync(g,'S');const m=sc.meshes[x.id];pos++;if(!(eff(m.userData.st)&&m.rotation.y===0))posBad++}
return {checked,perturbed,hiddenSeen,controlPositivo:{casos:pos,fallos:posBad},bad:posBad?bad.concat([{kind:'control',view:'-',msg:'bloque revelado no se muestra'}]):bad}}
"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page(viewport={'width':900,'height':600});errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file://'+FILE);await pg.wait_for_timeout(2500)
        await pg.evaluate("document.querySelector('#nw')?.click()");await pg.wait_for_timeout(800);await pg.evaluate("document.querySelector('#go')?.click()");await pg.wait_for_timeout(1500)
        if not await pg.evaluate("!!(window.__g&&window.__scene)"):print('FALLO: sin escena');sys.exit(1)
        r=await pg.evaluate(JS,[N,S0,MUT])
        print('LÍMITES: la información de interfaz fuera de la escena 3D (mano y mazo del rival, registro, ventanas) la verifican audit_info.js (la IA), audit_logleak.js (registro) y audit_react.js/audit_cards.js (cartas); aquí se cubre la escena 3D (fichas, adhesivos, pilas ×N)')
        print(json.dumps({k:v for k,v in r.items() if k!='bad'}),'errores de página:',len(errs))
        by={}
        for x in r['bad']:by.setdefault(x['kind']+'/'+x['view'],[]).append(x)
        for k,v in by.items():print(len(v),'× FUGA',k,'ej.',v[0])
        await b.close();sys.exit(1 if r['bad'] or errs else 0)
asyncio.run(main())

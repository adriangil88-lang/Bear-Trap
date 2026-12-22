# Oráculo 14: NO INTERFERENCIA EN EL DOM REAL (HUD, mano, historial, cajas de reserva y ventana de inspección de cada área).
# Complementa al oráculo 13 (escena 3D). Con el HTML entregado en Chrome y como cada bando humano, se vuelcan estados reales de
# partida en el juego vivo, se abren las ventanas REALES de la interfaz (pulsando los botones y con el doble toque de cada área)
# y se guarda su HTML. Después se perturba TODO lo que ese bando no debe saber (tipo/orientación/identificador de bloques rivales
# ocultos, identidad de las cartas de la mano y del mazo del rival, texto privado de entradas del registro con versión pública)
# y se repite: el HTML debe ser IDÉNTICO. Controles positivos: perturbar lo PROPIO o lo público SÍ debe cambiar el HTML.
# Prueba de mutación: se rompe el HTML entregado (registro, visibilidad, mano) y el oráculo debe saltar.
# Uso: python3 audit_dom.py N semilla0 fichero.html [MUT 0..3]
import asyncio,sys,json
from playwright.async_api import async_playwright
N,S0,FILE=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3];MUT=int(sys.argv[4]) if len(sys.argv)>4 else 0
import re
if MUT:
    t=open(FILE,encoding='utf8').read();o=t
    if MUT==1:t=t.replace('return a.pub&&a.own&&a.own!==A?a.pub:a.text}','return a.text}',1)           # el registro enseña el texto privado
    if MUT==2:t=re.sub(r'function (\w+)\((\w),(\w)\)\{return \2\.side===\3\|\|',r'function \1(\2,\3){return true||',t,count=1)  # todo bloque es visible
    if MUT==3:t=t.replace('.hand[A]||[]','.hand[A==="S"?"I":"S"]||[]')                                    # se enseña la mano del rival
    assert t!=o,'mutación no aplicada';FILE='/tmp/mut_dom_%d.html'%MUT;open(FILE,'w',encoding='utf8').write(t)
JS=r"""
async([N,S0,SIDE])=>{
const sc=window.__scene;const G=window.__g.constructor;
const mkrng=seed=>{let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
class Stop extends Error{}
async function state(seed,K){const rnd=mkrng(seed*3+1);let n=0;
  const ag=()=>({async ask(g,r){if(++n>K)throw new Stop();return Math.floor(rnd()*r.options.length)},async multi(g,r){const idx=r.items.map((_,i)=>i),k=r.min+Math.floor(rnd()*(r.max-r.min+1)),sel=[];for(let j=0;j<k&&idx.length;j++)sel.push(r.items[idx.splice(Math.floor(rnd()*idx.length),1)[0]]);return sel},async notify(){}});
  const g=new G({seed,scenario:['standard','intro','medias'][seed%3],agents:{S:ag(),I:ag()}});
  try{await g.run()}catch(e){if(!(e instanceof Stop)&&e.constructor.name!=='GameEnd')throw e}return g}
const live=window.__g,M=document.querySelector('#modal');
const SKIP=new Set(['agents','onLog','rng','hooks']);
function load(F){for(const k of Object.keys(F)){if(SKIP.has(k)||typeof F[k]==='function')continue;live[k]=F[k]}}
const close=()=>{M.className='';M.innerHTML=''};
const click=s=>{const e=document.querySelector(s);if(!e)throw new Error('sin '+s);e.click()};
const tool=id=>{close();click('#bTools');click(id)};
function cap(){const o={};close();
  tool('#tTok');tool('#tTok');                        // dos pulsaciones: redibuja el HUD y la mano y deja todo como estaba
  o.hud=document.querySelector('#hud').innerHTML;o.hand=document.querySelector('#hand').innerHTML;
  tool('#tHand');o.handPopup=M.innerHTML;close();
  tool('#tLog');o.log=M.innerHTML;for(const f of ['me','rv']){const b=M.querySelector('[data-f="'+f+'"]');if(b){b.click();o['log_'+f]=M.innerHTML}}close();
  tool('#tBox');o.box=M.innerHTML;close();
  o.areas={};for(const a of Object.keys(live.at)){sc.onTap(a);sc.onTap(a);o.areas[a]=M.innerHTML;close()}
  return o}
const cmp=(a,b)=>{for(const k of Object.keys(a)){if(k==='areas'){for(const x of Object.keys(a.areas))if(a.areas[x]!==b.areas[x])return 'area '+x}else if(a[k]!==b[k])return k}return null}
const en=SIDE==='S'?'I':'S';
function perturb(g,kind,rnd){
  const P=a=>a[Math.floor(rnd()*a.length)];
  const eb=Object.values(g.blocks).filter(b=>b.side===en&&g.at[b.loc]);
  if(kind==='tipo'){if(eb.length<2)return false;const x=P(eb),y=P(eb);if(x.type===y.type&&x.orient===y.orient)return false;[x.type,y.type]=[y.type,x.type];[x.orient,y.orient]=[y.orient,x.orient];return true}
  if(kind==='orient'){if(!eb.length)return false;const x=P(eb);const ors=['mob','dis','fort','reg'].filter(o=>o!==x.orient);x.orient=P(ors);return true}
  if(kind==='id'){if(eb.length<2)return false;const ids=eb.map(b=>b.id),perm=ids.slice();for(let i=perm.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[perm[i],perm[j]]=[perm[j],perm[i]]}
    const map={};ids.forEach((id,i)=>map[id]=perm[i]);if(ids.every(id=>map[id]===id))return false;const nb={};for(const b of Object.values(g.blocks)){if(map[b.id])b.id=map[b.id];nb[b.id]=b}g.blocks=nb;for(const a of Object.keys(g.at))g.at[a]=g.at[a].map(i=>map[i]||i);return true}
  const keys=[...new Set([...(g.hand.S||[]),...(g.hand.I||[]),...(g.deck.S||[]),...(g.deck.I||[])].map(c=>c.k))];
  const swap=(arr)=>{if(!arr||!arr.length||keys.length<2)return false;let ch=false;for(const c of arr){const k=P(keys);if(k!==c.k){c.k=k;ch=true}}return ch};
  if(kind==='mano')return swap(g.hand[en]);
  if(kind==='mazo')return swap(g.deck[en]);
  if(kind==='log'){let ch=false;for(const l of g.logs)if(l.pub&&l.own===en){l.text='SECRETO '+Math.floor(rnd()*1e6);ch=true}return ch}
  // controles positivos (deben CAMBIAR el HTML)
  if(kind==='+mano_propia')return swap(g.hand[SIDE]);
  if(kind==='+bloque_propio'){const mine=Object.values(g.blocks).filter(b=>b.side===SIDE&&g.at[b.loc]);if(mine.length<2)return false;const x=P(mine),y=P(mine);if(x.type===y.type&&x.orient===y.orient)return false;[x.type,y.type]=[y.type,x.type];[x.orient,y.orient]=[y.orient,x.orient];return true}
  if(kind==='+log_publico'){let ch=false;for(const l of g.logs)if(l.pub&&l.own===en){l.pub='PUBLICO '+Math.floor(rnd()*1e6);ch=true}return ch}
  return false}
const res={checked:0,perturbed:{},control:{},estable:{n:0,mal:0},bad:[],visto:{log_pub:0,rival_oculto:0}};
for(let n=0;n<N;n++){const seed=S0+n,rnd=mkrng(seed*11+3);const K=30+Math.floor(rnd()*900);
  const A=await state(seed,K);load(A);scene_reset();const a=cap();
  const a2=cap();res.estable.n++;const e0=cmp(a,a2);if(e0){res.estable.mal++;if(res.bad.length<20)res.bad.push({seed,K,kind:'estabilidad',campo:e0})}
  for(const l of A.logs)if(l.pub&&l.own===en)res.visto.log_pub++;
  res.visto.rival_oculto+=Object.values(A.blocks).filter(b=>b.side===en&&A.at[b.loc]).length;
  for(const kind of ['tipo','orient','id','mano','mazo','log','+mano_propia','+bloque_propio','+log_publico']){
    const B=await state(seed,K);if(!perturb(B,kind,rnd))continue;load(B);const b=cap();const d=cmp(a,b);
    const ctl=kind[0]==='+';const tag=ctl?'control':'perturbed';res[tag][kind]=(res[tag][kind]||0)+1;if(!ctl)res.checked++;
    if(ctl?!d:d){if(res.bad.length<20)res.bad.push({seed,K,kind,campo:d||'(sin cambio: el control no cambió nada)'})}}
}
function scene_reset(){sc.shown=new Set()}
return res}
"""
async def run(side):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page(viewport={'width':900,'height':600});errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto('file://'+FILE);await pg.wait_for_timeout(2500)
        await pg.evaluate("document.querySelector('#nw')?.click()");await pg.wait_for_timeout(800)
        await pg.evaluate("document.querySelector('[data-s=\"%s\"]')?.click()"%side);await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#go')?.click()");await pg.wait_for_timeout(2500)
        if not await pg.evaluate("!!(window.__g&&window.__scene)"):print('FALLO: sin escena');sys.exit(1)
        vs=await pg.evaluate("window.__scene.viewSide")
        if vs!=side:print('FALLO: el humano no es',side,'sino',vs);sys.exit(1)
        r=await pg.evaluate(JS,[N,S0,side]);await b.close();return r,errs
async def main():
    tot=0;bad=[];errs=[]
    for side in ['S','I']:
        r,e=await run(side);errs+=e
        print(side,json.dumps({k:v for k,v in r.items() if k!='bad'}));tot+=r['checked'];bad+=[dict(x,side=side) for x in r['bad']]
        if r['estable']['mal']:bad.append({'kind':'estabilidad'})
    print('LÍMITES: no se prueba la ventana de elección entre varias fichas (usa la misma función de visibilidad que la inspección) ni textos de tutorial; la escena 3D la cubre el oráculo 13; la semántica de los textos del registro, audit_logleak.')
    print('perturbaciones comprobadas:',tot,'| errores de página:',len(errs))
    for x in bad[:15]:print('FUGA/FALLO',x)
    sys.exit(1 if bad or errs else 0)
asyncio.run(main())

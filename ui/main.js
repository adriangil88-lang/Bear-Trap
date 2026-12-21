import {Game,BTYPE,AREA,AREAS,BOXES,BOXIDS,Brain,AIAgent,outcomeReward,makeRng,STRAT_NAME,ORI_NAME,other} from './engine.js';
import {Scene3D} from './scene.js';
import {mountCover} from './cover.js';
import ASSETS from './assets_data.js';
import W0 from './weights_data.js';
import {openPdfViewer} from './pdfview.js';
const $=s=>document.querySelector(s);
const url=n=>ASSETS[n]||'';
const CARDS=['airstrikes','spetsnaz','normative','pnr','russian','ebp','landmines','cia','media','lion','identity','warlords','warriors','iran','pakistan','KHAD','DEFECT','hearts','ARM','INF','DRAF','SHI','SUN','LASH'];
const cardUrl=k=>CARDS.includes(k)?url('cards/'+k+'.png'):'';
const SIDE_N={S:'Soviéticos',I:'Insurgentes'};
const KT={sc_orient:'Elige la orientación',sc_redraw:'¿Cuántas cartas robas para reponer la mano?',sc_block:'Elige el bloque a colocar',sc_pair:'Elige otro par de cartas estratégicas',sc_card:'Elige una carta estratégica adicional',sc_town:'Elige un pueblo',sc_block_town:'¿En qué pueblo va este bloque?',sc_dis:'Elige el bloque que queda desordenado',sc_area:'Elige el área de colocación',sc_dev:'Coloca una ficha de devastación',sc_discard:'Descarta cartas de tu mano inicial',setupdiscard:'Descarta cartas de tu mano inicial',act_discard:'Descarta las cartas de la activación',act_group:'Elige los bloques del grupo',rs_discard:'Descarta cartas',turntype:'Elige tu tipo de turno',strat:'Carta estratégica',strat_new:'Elige una nueva carta estratégica',startpair:'Elige tu carta estratégica inicial',startcard:'Elige tu carta estratégica inicial',setupplace:'Colocación inicial',acttype:'Tipo de activación',act_block:'Elige el bloque a activar',act_area:'Elige un área a activar',act_next:'Elige qué área activar ahora',act_do:'¿Qué hace el grupo?',act_orient:'Nueva orientación',move_step:'Movimiento: elige el siguiente paso',combat_order:'Elige el siguiente combate',combat_commit:'Combate: compromete fuerzas',loyalty:'Desafío de lealtad',casualty:'Elige la baja',retreat:'Retirada',combat_draw:'Robar cartas',rs_place:'Reabastecimiento',rs_town:'Elige una población',rs_muj_area:'Coloca el muyahidín',rs_draw:'Robar cartas',airstrike_target:'Objetivo del ataque aéreo',ebp_target:'Objetivo de patrullas fronterizas',spetsnaz_dest:'Destino del Spetsnaz',gen_rumor:'Coloca el rumor',lion_opt:'El León del Panjshir'};
let landPrev=false;
const dev=()=>{const w=innerWidth,h=innerHeight;const land=w>h&&h<560;document.body.className=(w<700?'phone':w<1100?'tablet':'pc')+(matchMedia('(pointer:coarse)').matches?' touch':'')+(land?' land':'');
  if(land!==landPrev){landPrev=land;if(typeof pendingArgs!=='undefined'&&pendingArgs&&typeof g!=='undefined'&&g)setTimeout(()=>{if(pendingArgs)decide(pendingArgs.req,pendingArgs.res)},0)}};
addEventListener('resize',dev);addEventListener('orientationchange',()=>setTimeout(dev,200));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let scene,g=null,human=null,token=0,speed=260,hot=false,rmt=null;
// ---- ajustes: cámara guiada y velocidad (apagada / normal / ½) ----
const LSS='beartrap_set_v1';
const SETD={guide:'1',confirm:'1',snd:'1',mus:'0',hap:'1',saver:'0',cb:'0',fs:'1',hints:'1',tour:'0'};
const SET=(()=>{try{return Object.assign(SETD,JSON.parse(localStorage.getItem(LSS))||{})}catch(e){return Object.assign({},SETD)}})();
if(SET.cfm2!=='1'){SET.confirm='1';SET.cfm2='1'}
const saveSet=()=>{try{localStorage.setItem(LSS,JSON.stringify(SET));if(typeof IDB!=='undefined')IDB.set(LSS,JSON.stringify(SET))}catch(e){}};
const factor=()=>SET.guide==='off'?null:SET.guide==='0.5'?2:1;   // ½ velocidad = el doble de tiempo
let replaying=false,replayStop=false;
const REC={frames:[],sig:'',prev:null,last:null,flown:null,flownAt:0};let REP={frames:null};
const modal=$('#modal');
function closeModal(){modal.className='';modal.innerHTML=''}
function openBox(html,{closable=true,cls='',float=true}={}){return new Promise(res=>{const fl=float&&!/cozy/.test(cls);modal.innerHTML=`<div class="box ${cls}">${fl?'<div class="gb"><span>⠿ arrastra</span><button class="mn" aria-label="Minimizar">—</button></div>':''}${closable?'<button class="x">✕</button>':''}${html}${fl?'<div class="rz"></div>':''}</div>`;modal.className='on';if(fl)makeFloat(modal.querySelector('.box'));
  const x=modal.querySelector('.x');if(x)x.onclick=()=>{closeModal();res('x')};modal.onclick=null;const okb=modal.querySelector('#ok');if(okb)okb.onclick=()=>{closeModal();res('ok')}})}
function makeFloat(bx){
  const gb=bx.querySelector('.gb'),rz=bx.querySelector('.rz'),mn=bx.querySelector('.mn');if(!gb)return;
  const fix=()=>{if(bx.style.position!=='fixed'){const r=bx.getBoundingClientRect();bx.style.position='fixed';bx.style.left=r.left+'px';bx.style.top=r.top+'px';bx.style.width=r.width+'px';bx.style.margin='0';bx.style.maxWidth='98vw'}};
  let d=null;
  gb.addEventListener('pointerdown',e=>{if(e.target===mn)return;fix();const r=bx.getBoundingClientRect();d={x:e.clientX-r.left,y:e.clientY-r.top};gb.setPointerCapture(e.pointerId)});
  gb.addEventListener('pointermove',e=>{if(!d)return;bx.style.left=Math.max(-bx.offsetWidth+60,Math.min(innerWidth-60,e.clientX-d.x))+'px';bx.style.top=Math.max(0,Math.min(innerHeight-40,e.clientY-d.y))+'px'});
  const up=()=>{d=null};gb.addEventListener('pointerup',up);gb.addEventListener('pointercancel',up);
  let z=null;
  rz.addEventListener('pointerdown',e=>{fix();const r=bx.getBoundingClientRect();z={x:e.clientX,y:e.clientY,w:r.width,h:r.height};rz.setPointerCapture(e.pointerId);e.stopPropagation()});
  rz.addEventListener('pointermove',e=>{if(!z)return;bx.style.width=Math.max(180,Math.min(innerWidth,z.w+e.clientX-z.x))+'px';bx.style.height=Math.max(90,Math.min(innerHeight,z.h+e.clientY-z.y))+'px';bx.style.maxHeight='none'});
  rz.addEventListener('pointerup',()=>{z=null});
  mn.onclick=()=>{const m=bx.classList.toggle('min');modal.classList.toggle('min',m);if(m){bx.dataset.h=bx.style.height||'';bx.style.height='auto'}else bx.style.height=bx.dataset.h||'';mn.textContent=m?'▢':'—';mn.setAttribute('aria-label',m?'Restaurar':'Minimizar')}}
function blockImg(b,own=true){const k=scene.blockTexName(b,scene.drafIdx(b));const ang=scene.angleFor(b);return `<img src="${url(k)}" style="transform:rotate(${(-ang).toFixed(3)}rad)">`}
// zonas (px sobre 722) de cada opción en las cartas estratégicas
const CARD_OPT={ebp:[[286,412],[472,676]],normative:[[408,532],[586,678]],russian:[[190,310],[358,508],[556,682]],spetsnaz:[[280,394],[446,604]],cia:[[250,416],[464,660]],lion:[[364,452],[512,637]],identity:[[254,454],[510,686]],warriors:[[308,462],[514,662]]};
function logT(e,hs){return e.pub&&e.own&&e.own!==hs?e.pub:e.text}
function visible(b,hs){return b.side===hs||scene.shown.has(b.id)}
// ---------- HUD ----------
const ICO={
 undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
 replay:'<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v5l3 2"/>',
 tools:'<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
 cam:'<rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 11 5-3v8l-5-3"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 eyeoff:'<path d="M3 3l18 18"/><path d="M10.6 6.1A9.6 9.6 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.7A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4.2-1"/>',
 book:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
 log:'<path d="M5 4h14v16H5z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
 box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
 view:'<circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
 hand:'<rect x="5" y="6" width="9" height="14" rx="1.5" transform="rotate(-12 9 13)"/><rect x="10" y="4" width="9" height="14" rx="1.5" transform="rotate(8 14 11)"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h0"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
 trail:'<path d="M4 18c4-10 8-2 12-10"/><path d="m13 6 4 1-1 4"/>',
 learn:'<path d="M12 3a6 6 0 0 0-6 6c0 2 1 3 2 4v3h8v-3c1-1 2-2 2-4a6 6 0 0 0-6-6z"/><path d="M9 20h6"/>',
 save:'<path d="M5 4h12l3 3v13H5z"/><path d="M8 4v6h8V4M8 20v-6h8v6"/>'};
const ic=(n,s=22)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]||''}</svg>`;
let trailOn=true;
// ---------- HUD ----------
const trk=(cls,lab,v,mx)=>`<span class="chip ${cls}" title="${lab}"><span class="cl">${lab}</span><span class="cs">${lab.slice(0,3)}</span> <b>${v}</b>/${mx}<i class="tb"><u style="width:${Math.min(100,Math.round(100*v/mx))}%"></u></i></span>`;
function hud(){
  const h=$('#hud');const hs=human?human.side:'S';
  h.innerHTML=`${trk('S','Fatiga',g?g.fatigue:0,9)}${trk('I','Control',g?g.control:0,9)}${trk('G','Ginebra',g?g.geneva:0,7)}<span class="chip ${g?g.active:'S'} tn">Turno ${g?g.turnNo:0} · ${g?SIDE_N[g.active]:''}</span><span class="sp"></span><button class="ib ${undoOk()?'':'off'}" id="bUndo" title="Deshacer" aria-label="Deshacer">${ic('undo')}</button><button class="ib ${REP.frames&&!replaying&&g&&human&&g.active===human.side?'':'off'}" id="bRep" title="Repetir el turno del rival" aria-label="Repetir el turno del rival">${ic('replay')}</button><button class="ib ${tokHidden?'on':''}" id="bTok" title="Ocultar / mostrar fichas" aria-label="Ocultar o mostrar fichas">${ic(tokHidden?'eyeoff':'eye')}</button><button class="ib" id="bTools" title="Herramientas" aria-label="Herramientas">${ic('tools')}</button><button class="ib" id="bMenu" title="Menú" aria-label="Menú">${ic('menu')}</button>`;
  $('#bUndo').onclick=doUndo;$('#bRep').onclick=replayMenu;$('#bTok').onclick=toggleTok;$('#bTools').onclick=toolsMenu;$('#bMenu').onclick=menu;
  const hd=$('#hand');if(!g){hd.innerHTML='';return}
  const cs=g.hand[hs]||[];const playable=new Set();if(pending)for(const o of pending.options){const k=o.card||o.k;if(k&&cardUrl(k))playable.add(k)}
  const n=cs.length;const cw=Math.round((innerHeight<560?70:96)*0.72);const avail=innerWidth-96;const ov=n>1?Math.max(-cw+16,Math.min(6,(avail-cw*n)/(n-1))):0;
  hd.style.setProperty('--ov',ov+'px');
  hd.innerHTML=`<span class="lbl">Mano ${n}<br>Mazo ${g.deck[hs].length}</span><div class="fan">`+cs.map((c,i)=>{const r=n>1?(i-(n-1)/2)*(Math.min(5,24/n)):0;return `<img data-k="${c.k}" alt="${STRAT_NAME[c.k]||c.k}" class="${playable.has(c.k)?'play':pending&&playable.size?'dim':''}" style="--r:${r.toFixed(1)}deg" src="${cardUrl(c.k)}">`}).join('')+`</div>`;
  hd.querySelectorAll('img').forEach(im=>im.onclick=()=>cardTap(im));
}
// ---------- herramientas (menú secundario) ----------
function toolsMenu(){
  if(modal.className==='on')return;
  const T=[['cam','Cámara guiada','tCam',()=>camMenu()],[tokHidden?'eye':'eyeoff',tokHidden?'Mostrar fichas':'Ocultar fichas','tTok',()=>{closeModal();toggleTok()}],
   ['trail',trailOn?'Ocultar huellas del rival':'Mostrar huellas del rival','tTrail',()=>{closeModal();toggleTrail()}],
   ['view','Encuadrar','tView',()=>{closeModal();frameCtx()}],['hand','Mi mano','tHand',()=>{closeModal();handPopup()}],['log','Historial','tLog',()=>showLog()],['box','Cajas de reserva','tBox',()=>{closeModal();showHold()}],
   ['book','Reglas y ayudas','tPdf',()=>{closeModal();openDocs()}],['help','Tutorial','tHelp',()=>{closeModal();startTour()}],['gear','Ajustes','tSet',()=>settingsMenu()]];
  openBox(`<h2>Herramientas</h2><div class="tgrid">${T.map(t=>`<button class="tile" id="${t[2]}">${ic(t[0],28)}<span>${t[1]}</span></button>`).join('')}</div>`);
  T.forEach(t=>{$('#'+t[2]).onclick=t[3]})}
function frameCtx(){if(pending){const ar=[...new Set(pending.act.filter(x=>x.a).map(x=>x.a))];if(ar.length){scene.frameAreas(ar);return}}scene.resetView()}
function toggleTrail(){trailOn=!trailOn;if(!trailOn)scene.clearTrail();else if(REP.frames&&REC.base)try{showRivalTrail([REC.base,...REP.frames])}catch(e){}tip(trailOn?'Huellas del rival activadas.':'Huellas del rival ocultas.',1500)}
let cardLast={k:null,t:0};
function cardTap(im){const k=im.dataset.k,now=performance.now();
  if(cardLast.k===k&&now-cardLast.t<380){cardLast={k:null,t:0};showCard(k);return}
  cardLast={k,t:now};document.querySelectorAll('#hand img.up').forEach(e=>{if(e!==im)e.classList.remove('up')});im.classList.toggle('up');tip('Toca dos veces la carta para ampliarla',1200)}
function handPopup(){if(!g||modal.className==='on')return;const hs=human?human.side:'S';const cs=g.hand[hs]||[];
  openBox(`<h2>Mi mano (${cs.length}) · mazo ${g.deck[hs].length}</h2><div class="grid">${cs.map(c=>`<div class="it card" data-k="${c.k}"><div class="im"><img src="${cardUrl(c.k)}"></div><div class="cap">${STRAT_NAME[c.k]||c.k}</div></div>`).join('')}</div>`);
  modal.querySelectorAll('.it.card').forEach(e=>e.onclick=()=>{closeModal();showCard(e.dataset.k)})}
// ---------- ocultar fichas ----------
let tokHidden=false;
function toggleTok(){tokHidden=!tokHidden;scene.setTokensHidden(tokHidden);hud();tip(tokHidden?'Mapa sin fichas. Vuelve a pulsar el ojo para verlas.':'Fichas visibles otra vez.',2200)}
function showCard(k){openBox(`<h2>${STRAT_NAME[k]||k}</h2><img class="bigcard" src="${cardUrl(k)}">`)}
function showHold(){
  if(!g||modal.className==='on')return;g.holdClean();
  const bn=b=>BOXES[b].name.replace('Caja de reserva ','');
  const rows=AREAS.filter(a=>g.blocksIn(a).length>0).map(a=>{const n=g.blocksIn(a).length,cur=g.hold[a];
    const opts=g.holdOptions(a);
    return `<div class="hrow"><b>${AREA[a].name}</b> (${n}) ${cur?`en <i>${bn(cur)}</i> <button class="btn" data-a="${a}" data-b="">Sacar de la caja</button>`:''}${opts.map(b=>`<button class="btn" data-a="${a}" data-b="${b}">${cur?'Mover a ':'Poner en '}${bn(b)}</button>`).join('')}</div>`}).join('');
  openBox(`<h2>Cajas de reserva</h2><p>Para grandes grupos de bloques que no caben en el mapa (2.3.5): se colocan en una caja libre y un marcador de desbordamiento señala el área. Las cajas de ciudad solo sirven para su ciudad; las de Ejército, para cualquier área.</p>${rows||'<p>No hay bloques en el mapa.</p>'}`,{cls:'logbox'});
  modal.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{g.holdSet(b.dataset.a,b.dataset.b||null);closeModal();sync();showHold()});
}
function showLog(){
  const L=g?g.logs.slice(-400):[];let flt='all';
  const draw=()=>{const hs=human?human.side:'S';const grp=[];
    for(const l of L){if(flt==='me'&&l.side!==hs)continue;if(flt==='rv'&&l.side===hs)continue;
      let G=grp[grp.length-1];if(!G||G.t!==l.turn||G.side!==l.side){G={t:l.turn,side:l.side,it:[]};grp.push(G)}G.it.push(l)}
    const rows=grp.reverse().map(G=>`<div class="tlh ${G.side}"><span>Turno ${G.t}</span> ${SIDE_N[G.side]||''}</div>`+G.it.slice().reverse().map(l=>`<div class="l tl ${G.side}">${logT(l,hs)}</div>`).join(''));
    openBox(`<h2>Historial de turnos</h2><div class="sel2"><button class="btn ${flt==='all'?'on':''}" data-f="all">Todo</button><button class="btn ${flt==='me'?'on':''}" data-f="me">Mis acciones</button><button class="btn ${flt==='rv'?'on':''}" data-f="rv">Rival</button></div><div class="tline">${rows.join('')||'<p>Aún no hay acciones.</p>'}</div>`,{cls:'logbox'});
    modal.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{flt=b.dataset.f;draw()})};
  draw()}

// ---------- sonido, música y vibración (sintetizados: sin archivos) ----------
const AU={ctx:null,master:null,mus:null};
function ac(){if(!AU.ctx){try{const C=window.AudioContext||window.webkitAudioContext;AU.ctx=new C();AU.master=AU.ctx.createGain();AU.master.gain.value=0.5;AU.master.connect(AU.ctx.destination)}catch(e){return null}}
  if(AU.ctx.state==='suspended')AU.ctx.resume();return AU.ctx}
function tone(f,d,type='sine',v=0.2,f2){const c=ac();if(!c)return;const o=c.createOscillator(),g2=c.createGain();o.type=type;o.frequency.setValueAtTime(f,c.currentTime);if(f2)o.frequency.exponentialRampToValueAtTime(f2,c.currentTime+d);
  g2.gain.setValueAtTime(v,c.currentTime);g2.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+d);o.connect(g2);g2.connect(AU.master);o.start();o.stop(c.currentTime+d+0.02)}
function noise(d,v,fc){const c=ac();if(!c)return;const n=c.sampleRate*d,b=c.createBuffer(1,n,c.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n);
  const sr=c.createBufferSource();sr.buffer=b;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=fc;const g2=c.createGain();g2.gain.value=v;sr.connect(f);f.connect(g2);g2.connect(AU.master);sr.start()}
const SFX={click:()=>tone(620,0.05,'triangle',0.12),place:()=>{tone(150,0.12,'sine',0.3,70);noise(0.05,0.1,1400)},move:()=>tone(280,0.1,'triangle',0.15,430),
  combat:()=>{noise(0.4,0.35,600);tone(95,0.35,'sawtooth',0.2,40)},turn:()=>{tone(523,0.15,'sine',0.18);setTimeout(()=>tone(784,0.25,'sine',0.18),130)},
  err:()=>tone(160,0.15,'square',0.1),undo:()=>tone(430,0.1,'triangle',0.14,250),win:()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,0.25,'sine',0.2),i*140))}};
const HAP={click:8,place:14,combat:[30,40,30],turn:18,undo:10,win:[20,30,20,30,40]};
function play(n){if(SET.snd!=='0'){try{SFX[n]()}catch(e){}}if(SET.hap!=='0'&&navigator.vibrate&&HAP[n])try{navigator.vibrate(HAP[n])}catch(e){}}
function music(on){const c=AU.ctx||ac();if(!c)return;if(on&&!AU.mus){const g2=c.createGain();g2.gain.value=0.0001;g2.gain.exponentialRampToValueAtTime(0.05,c.currentTime+3);const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=420;
    const os=[110,164.8,220.5].map((fr,i)=>{const o=c.createOscillator();o.type=i?'triangle':'sine';o.frequency.value=fr;o.detune.value=(i-1)*7;o.connect(f);o.start();return o});
    const lfo=c.createOscillator(),lg=c.createGain();lfo.frequency.value=0.08;lg.gain.value=140;lfo.connect(lg);lg.connect(f.frequency);lfo.start();f.connect(g2);g2.connect(AU.master);AU.mus={g:g2,os:[...os,lfo]}}
  else if(!on&&AU.mus){const m=AU.mus;AU.mus=null;m.g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+0.8);setTimeout(()=>m.os.forEach(o=>{try{o.stop()}catch(e){}}),900)}}
document.addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('.btn,.ib,.tile,.it'))play('click');if(SET.mus==='1'&&!AU.mus)music(true)},true);
// ---------- ajustes ----------
function applyPrefs(){document.documentElement.style.setProperty('--fsm',SET.fs);document.body.classList.toggle('cb',SET.cb==='1');scene&&scene.setCB(SET.cb==='1');scene&&scene.setSaver(SET.saver==='1');music(SET.mus==='1')}
function settingsMenu(back){
  const tg=(k,t,on='1',off='0',lOn='Sí',lOff='No')=>`<div>${t}</div><div class="sel2"><button class="btn ${SET[k]===on?'on':''}" data-k="${k}" data-v="${on}">${lOn}</button><button class="btn ${SET[k]!==on?'on':''}" data-k="${k}" data-v="${off}">${lOff}</button></div>`;
  const draw=()=>{openBox(`<h2>Ajustes</h2>${tg('confirm','Confirmar mis acciones (resumen + Confirmar/Cancelar)')}${tg('snd','Efectos de sonido')}${tg('mus','Música ambiental suave')}${tg('hap','Vibración (sólo en móviles que la permiten)')}
    ${tg('saver','Ahorro de batería (menos resolución, sin sombras, 30 fps)')}${tg('cb','Modo daltónico (paleta alternativa)')}${tg('hints','Pistas contextuales')}
    <div>Tamaño del texto</div><div class="sel2">${[['0.9','A−'],['1','A'],['1.15','A+'],['1.3','A++']].map(([v,t])=>`<button class="btn ${SET.fs===v?'on':''}" data-k="fs" data-v="${v}">${t}</button>`).join('')}</div>
    <div class="row"><button class="btn" id="bk">Volver</button></div>`);
    modal.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{SET[b.dataset.k]=b.dataset.v;saveSet();applyPrefs();draw()});$('#bk').onclick=()=>{if(back)back();else{closeModal();toolsMenu()}}};
  draw()}
// ---------- tutorial interactivo (marcas de ayuda) ----------
let coachEl=null;
function endTour(){if(coachEl){coachEl.remove();coachEl=null}SET.tour='1';saveSet()}
function startTour(){
  const steps=[
    {sel:'#hud .chip.S',t:'<b>Marcadores.</b> Fatiga (soviética), Control y Ginebra. Las barras muestran lo cerca que están del límite.'},
    {sel:'#view',t:'<b>El mapa.</b> Arrastra para moverlo, pellizca para acercar. Toca un área resaltada para elegirla; toca <b>dos veces</b> cualquier área para ver sus unidades.',box:true},
    {sel:'#panel',t:'<b>Acciones.</b> Aquí aparecen sólo las acciones que las reglas permiten ahora. En horizontal se eligen en un desplegable.',opt:true},
    {sel:'#hand',t:'<b>Tu mano.</b> Toca una carta para levantarla y <b>dos veces</b> para ampliarla. Las jugables ahora brillan.'},
    {sel:'#bUndo',t:'<b>Deshacer.</b> Vuelve atrás tus decisiones de este turno, hasta el último punto en que intervino el azar o el rival.'},
    {sel:'#bRep',t:'<b>Repetir el turno del rival</b> a velocidad normal o a la mitad. Las flechas y anillos del mapa muestran lo que hizo.'},
    {sel:'#bTools',t:'<b>Herramientas.</b> Cámara, ocultar fichas, historial, reglas en PDF y ajustes (sonido, daltonismo, tamaño de texto…).'}];
  let i=0;endTour();SET.tour='0';
  const el=coachEl=document.createElement('div');el.id='coach';document.body.appendChild(el);
  const show=()=>{const st=steps[i];let tg=document.querySelector(st.sel);
    if(st.sel==='#panel'&&(!tg||tg.style.display==='none')){tg=null}
    const r=tg&&tg.getBoundingClientRect();const has=r&&r.width>0&&!st.box;
    el.innerHTML=`${has?`<div class="cspot" style="left:${r.left-6}px;top:${r.top-6}px;width:${r.width+12}px;height:${r.height+12}px"></div>`:'<div class="cdim"></div>'}
      <div class="cbub" style="${has&&r.top>innerHeight/2?'top:calc(env(safe-area-inset-top) + 70px)':'bottom:calc(env(safe-area-inset-bottom) + 110px)'}"><div>${st.t}${st.sel==='#panel'&&!has?'<br><i>(Aparecerá cuando te toque decidir.)</i>':''}</div><div class="row"><span class="cn">${i+1}/${steps.length}</span><button class="btn" id="cs">Saltar</button><button class="btn pri" id="cx">${i<steps.length-1?'Siguiente':'Terminar'}</button></div></div>`;
    $('#cs').onclick=endTour;$('#cx').onclick=()=>{if(i<steps.length-1){i++;show()}else endTour()}};
  show()}
// pistas contextuales: se muestran una sola vez
const HINTS_SEEN=(()=>{try{return JSON.parse(localStorage.getItem('beartrap_hints')||'{}')}catch(e){return {}}})();
function hint(k,txt){if(SET.hints==='0'||HINTS_SEEN[k]||SET.tour!=='1')return;HINTS_SEEN[k]=1;try{localStorage.setItem('beartrap_hints',JSON.stringify(HINTS_SEEN))}catch(e){}tip('💡 '+txt,5200)}
// ---------- agente humano ----------
const KIND_AREA=o=>o.area||o.to||(o.block&&g.blocks[o.block]&&g.blocks[o.block].loc)||(o.item&&o.item.loc)||null;
class Human{
  constructor(side){this.side=side}
  async take(){ // dos jugadores en el mismo dispositivo: cortina opaca antes de enseñar la vista del otro
    if(!hot||human===this)return;
    scene.setTokensHidden(true);
    await openBox(`<h2>Pasa el dispositivo</h2><p>Turno de <b>${SIDE_N[this.side]}</b>. Que el otro jugador no mire la pantalla.</p><div class="row"><button class="btn pri" id="ok">Soy ${SIDE_N[this.side]}</button></div>`,{closable:false,float:false});
    human=this;scene.shown.clear();scene.viewSide=this.side;scene.setTokensHidden(false);sync()}
  async notify(gg,side,info){
    if(token!==this.tok)throw new Error('cancel');
    if(hot&&human!==this)return; // el aviso lo ve quien tiene el dispositivo; el otro lo tiene en el registro
    sync();
    if(info.kind==='reveal'&&info.block)scene.shown.add(info.block);
    if(info.kind==='combat'){scene.shown.clear()}
    const key=info.card||Object.keys(STRAT_NAME).find(k=>STRAT_NAME[k]===info.title);
    let im='';if(info.kind==='reveal'&&info.type){const b=g.blocks[info.block];if(b)im=`<div class="grid"><div class="it"><div class="im">${blockImg(b)}</div></div></div>`}
    else if(key&&cardUrl(key)){const R=CARD_OPT[key],oi=info.opt;const hl=(R&&oi!=null&&R[oi])?`<div class="ho" style="top:${((R[oi][0]-9)/722*100).toFixed(1)}%;height:${((R[oi][1]-R[oi][0]+18)/722*100).toFixed(1)}%"><span>✔ Opción elegida</span></div>`:'';
      im=`<div class="cw"><img class="bigcard" style="max-height:44vh" src="${cardUrl(key)}">${hl}</div>`}
    sync();await openBox(`<h2>${info.title||'Aviso'}</h2>${im}<p>${info.text||''}</p><div class="row"><button class="btn pri" id="ok">OK</button></div>`,{closable:false});
  }
  async ask(gg,req){if(token!==this.tok)throw new Error('cancel');await this.take();await rmtSummary();sync();autosave();return new Promise((res,rej)=>{this.rej=rej;decide(req,res)})}
  async multi(gg,req){if(token!==this.tok)throw new Error('cancel');await this.take();await rmtSummary();sync();autosave();return await pickMulti(req)}
}
let pending=null,pendingArgs=null;
// resumen de una acción elegida (para «Confirmar mis acciones»)
function actSummary(req,o){const area=KIND_AREA(o);return `<b>${KT[req.kind]||req.kind.replace(/_/g,' ')}</b><br>${o.label||''}${area&&AREA[area]?`<br><i>Lugar: ${AREA[area].name}</i>`:''}`}
let cbarEl=null;
function hideBar(){if(cbarEl){cbarEl.remove();cbarEl=null}scene.setSel(null)}
// confirmación flotante sobre el mapa: no tapa el tablero y se puede deshacer
function confirmAct(req,o){
  const ar=KIND_AREA(o);hideBar();
  if(ar&&AREA[ar]){scene.setSel(ar);scene.flyToArea(ar,{dur:450})}
  const im=(o.card&&cardUrl(o.card))||(cardUrl(o.k)?cardUrl(o.k):'');
  return new Promise(res=>{const d=document.createElement('div');d.id='cbar';cbarEl=d;
    d.innerHTML=`${im?`<img src="${im}">`:''}<div class="ct"><b>${KT[req.kind]||req.kind.replace(/_/g,' ')}</b><span>${(o.label||'').replace(/</g,'&lt;')}${ar&&AREA[ar]&&!(o.label||'').includes(AREA[ar].name)?' · '+AREA[ar].name:''}</span></div><button class="btn" id="cn">Cancelar</button>${undoOk()?'<button class="btn" id="cu">⟲ Deshacer</button>':''}<button class="btn pri" id="cy">Confirmar</button>`;
    document.body.appendChild(d);
    $('#cy').onclick=()=>{hideBar();res(true)};
    $('#cn').onclick=()=>{hideBar();if(pending)scene.highlight([...new Set(pending.act.filter(x=>x.a).map(x=>x.a))],false);res(false)};
    const cu=$('#cu');if(cu)cu.onclick=()=>{hideBar();res(false);doUndo()}})}
function decide(req,res){decide0(req,res);const P=$('#panel');if(undoOk()&&P.querySelector('h3')&&!P.querySelector('#pUndo')){const u=document.createElement('button');u.className='ib sm';u.id='pUndo';u.title='Deshacer la última decisión';u.setAttribute('aria-label','Deshacer');u.innerHTML=ic('undo',18);u.onclick=()=>doUndo();P.querySelector('h3').appendChild(u)}}
function decide0(req,res){
  const {kind,options,ctx}=req;const P=$('#panel');pendingArgs={req,res};
  const act=options.map(o=>({o,a:KIND_AREA(o)}));const onMap=act.filter(x=>x.a);
  const areas=[...new Set(onMap.map(x=>x.a))];
  hint('first','Toca un área resaltada del mapa o elige en el panel. Con «?» ves qué puedes hacer.');
  const fin=i=>{hideBar();play('place');pending=null;pendingArgs=null;P.style.display='none';scene.highlight([]);scene.clearTrail();res(i)};
  let busy=false;
  const done=i=>{if(busy)return;
    if(SET.confirm==='1'){busy=true;confirmAct(req,options[i]).then(ok=>{busy=false;if(ok)fin(i)});return}
    fin(i)};
  const land=document.body.classList.contains('land');
  const mapMode=onMap.length>0;
  let h=`<h3>${KT[kind]||kind.replace(/_/g,' ')}</h3>`;
  if(ctx.C){const C=ctx.C;h+=`<div class="sub">Combate en <b>${AREA[C.area].name}</b> · Impacto soviético <b>${C.imp.S}</b> — insurgente <b>${C.imp.I}</b> · Atacan: ${SIDE_N[C.att]} · Iniciativa: ${SIDE_N[C.init]}</div>`}
  if(mapMode)h+=`<div class="sub">Toca un área sombreada del mapa y confirma. Toca dos veces para ver sus fichas.</div>`;
  h+='<div class="opts" id="opts"></div>';P.innerHTML=h;P.style.display='block';
  const box=$('#opts');
  const mk=(x,i)=>{const o=x.o;const b=document.createElement('button');b.className='btn';b.dataset.t=(o.label||'').toLowerCase()+' '+(x.a&&AREA[x.a]?AREA[x.a].name.toLowerCase():'');
    const im=(cardUrl(o.card)||cardUrl(o.k))||'';b.innerHTML=(im?`<img src="${im}">`:'')+`<span>${o.label}</span>`;b.onclick=()=>done(i);
    if(x.a){const pv=()=>scene.highlight([x.a],true),un=()=>scene.highlight(areas,kind.startsWith('combat')||kind==='casualty');b.onmouseenter=pv;b.onfocus=pv;b.onmouseleave=un;b.onblur=un}return b};
  act.forEach((x,i)=>{x.i=i});
  if(mapMode){
    // el mapa sombreado basta: sin lista de áreas; sólo se muestran las opciones que no están en el mapa
    const hid=document.createElement('div');hid.className='opts';hid.id='optsAll';hid.style.display='none';
    act.forEach(x=>hid.appendChild(mk(x,x.i)));
    box.innerHTML='';act.filter(x=>!x.a).forEach(x=>box.appendChild(mk(x,x.i)));
    const tg=document.createElement('button');tg.className='btn sm';tg.textContent='☰ Ver lista';tg.onclick=()=>{const v=hid.style.display==='none';hid.style.display=v?'':'none';tg.textContent=v?'✕ Ocultar lista':'☰ Ver lista'};
    box.appendChild(tg);P.appendChild(hid);
    const hb2=document.createElement('button');hb2.className='ib sm';hb2.id='pHelp';hb2.setAttribute('aria-label','Ayuda sobre esta decisión');hb2.innerHTML=ic('help',18);hb2.onclick=()=>whyHelp(kind,ctx);P.querySelector('h3').appendChild(hb2);
    pending={options,done,act};scene.highlight(areas,kind.startsWith('combat')||kind==='casualty');
    if(areas.length)scene.frameAreas(areas,600);
    hud();return;
  }
  if(land){
    // horizontal: el mapa ocupa toda la pantalla y la acción se elige en un desplegable
    box.innerHTML=`<select id="asel">${act.map((x,i)=>`<option value="${i}">${(x.o.label||'').replace(/</g,'&lt;')}${x.a&&AREA[x.a]?' · '+AREA[x.a].name:''}</option>`).join('')}</select><button class="btn pri" id="ago">Ejecutar</button>`;
    const sel=$('#asel');const show=()=>{const x=act[+sel.value];scene.highlight(x&&x.a?[x.a]:[],true)};
    sel.onchange=show;$('#ago').onclick=()=>done(+sel.value);
    pending={options,done,act};scene.highlight(areas,kind.startsWith('combat')||kind==='casualty');hud();return;
  }
  const many=act.length>8;
  if(many){const f=document.createElement('input');f.type='search';f.id='osr';f.placeholder='Filtrar opciones…';f.setAttribute('aria-label','Filtrar opciones');
    f.oninput=()=>{const q=f.value.trim().toLowerCase();box.querySelectorAll('.btn').forEach(b=>{b.style.display=!q||b.dataset.t.includes(q)?'':'none'});box.querySelectorAll('.ogrp').forEach(gh=>{let n=gh.nextElementSibling,vis=false;while(n&&!n.classList.contains('ogrp')){if(n.style.display!=='none')vis=true;n=n.nextElementSibling}gh.style.display=vis?'':'none'})};
    P.insertBefore(f,box)}
  if(many){const gr={};act.forEach(x=>{const k=x.a&&AREA[x.a]?AREA[x.a].name:'Otras';(gr[k]=gr[k]||[]).push(x)});
    Object.entries(gr).sort((a,b)=>(a[0]==='Otras')-(b[0]==='Otras')||a[0].localeCompare(b[0])).forEach(([k,xs])=>{const gh=document.createElement('div');gh.className='ogrp';gh.textContent=k+' ('+xs.length+')';box.appendChild(gh);xs.forEach(x=>box.appendChild(mk(x,x.i)))})}
  else act.forEach((x,i)=>box.appendChild(mk(x,i)));
  const hb=document.createElement('button');hb.className='ib sm';hb.id='pHelp';hb.title='¿Qué puedo hacer aquí?';hb.setAttribute('aria-label','Ayuda sobre esta decisión');hb.innerHTML=ic('help',18);hb.onclick=()=>whyHelp(kind,ctx);P.querySelector('h3').appendChild(hb);
  pending={options,done,act};
  scene.highlight(areas,kind.startsWith('combat')||kind==='casualty');
  hud();
}
function stack(cands0,done){
  const seen=new Map();for(const x of cands0){const b=x.o.block&&g.blocks[x.o.block];const key=b?b.type+'|'+b.orient+'|'+x.o.label:x.o.label+'|'+(x.o.card||'');if(!seen.has(key))seen.set(key,x)}const cands=[...seen.values()];
  if(cands.length===1){done(cands[0].i);return}
  // popup tipo Combat Commander: fichas reales + «Elegir»
  const hs=human.side;
  const html=cands.map((x,j)=>{const o=x.o;const b=o.block&&g.blocks[o.block];let im='';
    if(b&&visible(b,hs))im=blockImg(b);else if(b)im='<div style="font-size:40px">▮</div>';else if(cardUrl(o.card||o.k))im=`<img src="${cardUrl(o.card||o.k)}">`;
    return `<div class="it"><div class="im">${im}</div><div class="cap">${o.label}</div><button class="btn pri" data-j="${j}">Elegir</button></div>`}).join('');
  openBox(`<h2>${AREA[cands[0].a]?AREA[cands[0].a].name:''}</h2><div class="grid">${html}</div>`).then(()=>{});
  modal.querySelectorAll('[data-j]').forEach(bt=>bt.onclick=()=>{const j=+bt.dataset.j;closeModal();done(cands[j].i)});
}
function inspect(area){
  const hs=human?human.side:'S';const bs=g?g.blocks:{};const here=Object.values(bs).filter(b=>b.loc===area);
  const html=here.map(b=>{const v=visible(b,hs);return `<div class="it"><div class="im">${v?blockImg(b):'<div style="font-size:40px">▮</div>'}</div><div class="cap">${v?BTYPE[b.type].name+'<br>'+ORI_NAME[b.orient]:(b.side==='S'?'Bloque soviético':'Bloque insurgente')}</div></div>`}).join('')||'<p>Sin bloques.</p>';
  openBox(`<h2>${AREA[area].name}${g&&g.dev[area]?' · Devastación':''}</h2><div class="grid">${html}</div>`);
}
let tapLast={a:null,t:0},tapTimer=null;
function onTap(area,block){
  if(modal.className==='on'||replaying)return;
  const now=performance.now();
  if(tapLast.a===area&&now-tapLast.t<380){clearTimeout(tapTimer);tapTimer=null;tapLast={a:null,t:0};inspect(area);return}
  tapLast={a:area,t:now};clearTimeout(tapTimer);
  if(pending){
    const c=pending.act.filter(x=>x.a===area);
    if(c.length){
      // se espera un instante por si es el primer toque de un doble toque (desglose de unidades)
      tapTimer=setTimeout(()=>{tapTimer=null;if(!pending||modal.className==='on')return;const c2=pending.act.filter(x=>x.a===area);
        if(c2.length===1){scene.setSel(area);pending.done(c2[0].i)}else if(c2.length>1)stack(c2,i=>{scene.setSel(area);pending.done(i)})},300);
      return}
  }
  const n=g?Object.values(g.blocks).filter(b=>b.loc===area).length:0;
  tip(`${AREA[area].name} · ${n} bloque${n===1?'':'s'} — toca dos veces para ver las unidades`,1600);
}
async function pickMulti(req){
  const {items,min,max,label,kind}=req;const hs=human.side;
  return new Promise((res,rej)=>{human.rej=rej;mpend=true;
    const sel=new Set();
    const body=()=>items.map((it,j)=>{const isB=it.type&&it.loc;const im=isB?(visible(it,hs)?blockImg(it):'▮'):(cardUrl(it.k)?`<img src="${cardUrl(it.k)}">`:'');
      return `<div class="it ${isB?'':'card'} ${sel.has(j)?'sel':''}" data-j="${j}"><div class="im">${im}</div><div class="cap">${label(it)}</div></div>`}).join('');
    const draw=()=>{const ok=sel.size>=min&&sel.size<=max;
      openBox(`<h2>${KT[kind]||'Selecciona'}</h2><p>Elige ${min===max?min:`de ${min} a ${max}`} (${sel.size} elegidos)</p><div class="grid">${body()}</div><div class="row">${undoOk()?'<button class="btn" id="cu2">⟲ Deshacer</button>':''}<button class="btn pri ${ok?'':'off'}" id="cf">Confirmar</button></div>`,{closable:false});
      const cu2=$('#cu2');if(cu2)cu2.onclick=()=>doUndo();
      modal.querySelectorAll('.it').forEach(e=>e.onclick=()=>{const j=+e.dataset.j;if(sel.has(j))sel.delete(j);else if(sel.size<max)sel.add(j);draw()});
      $('#cf').onclick=()=>{if(!ok)return;closeModal();mpend=false;res(items.filter((_,j)=>sel.has(j)))}};
    draw();
  });
}
function whyHelp(kind,ctx){
  const t=KT[kind]||kind.replace(/_/g,' ');
  openBox(`<h2>¿Qué puedo hacer aquí?</h2><p><b>${t}</b></p><p>Sólo se ofrecen las acciones que las reglas permiten en este momento. Si falta la que buscas, suele ser porque el bloque o el área ya actuó este turno, no hay camino válido, falta una carta o iniciativa, o esa acción corresponde a otra fase.</p><p>Para ver la regla exacta, búscala en el reglamento.</p><div class="row"><button class="btn" id="bk">Cerrar</button><button class="btn pri" id="rb">📖 Buscar «${t}» en el reglamento</button></div>`);
  $('#bk').onclick=closeModal;$('#rb').onclick=()=>{closeModal();openDocs('rulebook',t.split(':')[0].split(',')[0])}}
// ---------- sincronización ----------
let sq=0,fxSig='',fxAct=null,fxC=null,fxAt=0;
function fx(){if(!g)return;const sg=Object.values(g.blocks).map(b=>b.loc).join('|');const now=performance.now();
  if(sg!==fxSig&&fxSig&&now-fxAt>140){fxAt=now;play('place')}fxSig=sg;
  const ca=g.C?g.C.area:null;if(ca&&ca!==fxC)play('combat');fxC=ca;
  if(fxAct&&g.active!==fxAct){play('turn');if(human&&g.active===human.side)hint('rv','Las flechas y anillos muestran lo que hizo el rival. Con ⟲ puedes repetir su turno.');else hint('ai','La cámara sigue a la IA. Puedes cambiar la velocidad en Herramientas → Cámara guiada.')}fxAct=g.active}
function sync(){if(!g||replaying)return;g.holdClean();scene.lastGame=g;scene.sync(g,human?human.side:'S');hud();capture();fx()}
// ---------- grabación del turno del rival (para repetirlo) ----------
function snapFrame(){
  const bl={};for(const b of Object.values(g.blocks))bl[b.id]={id:b.id,type:b.type,side:b.side,loc:b.loc,orient:b.orient};
  return {blocks:bl,hold:{...g.hold},dev:{...g.dev},fatigue:g.fatigue,control:g.control,geneva:g.geneva,C:g.C?{imp:{...g.C.imp},area:g.C.area}:null,
    shown:[...scene.shown],text:g.logs.length?logT(g.logs[g.logs.length-1],human?human.side:'S'):'',turn:g.turnNo};
}
const frameSig=f=>JSON.stringify([Object.values(f.blocks).map(b=>b.loc+b.orient),f.fatigue,f.control,f.geneva,f.C&&f.C.imp,f.shown.length,f.text]);
function focusOf(f,prev){
  if(!prev)return null;let dest=null;
  for(const id in f.blocks){const b=f.blocks[id],o=prev.blocks[id];if(!o)continue;
    if(b.loc!==o.loc||b.orient!==o.orient){if(AREA[b.loc])return b.loc;if(!dest&&AREA[o.loc])dest=o.loc}}
  return dest||(f.C&&f.C.area)||null;
}
function capture(){if(hot||rmt)return;
  if(!human||!g)return;const ai=other(human.side);
  if(g.active!==REC.last){if(REC.last===ai&&REC.frames.length>1){REP.frames=REC.frames;try{showRivalTrail([REC.base,...REC.frames])}catch(e){console.error(e)}}if(g.active===ai){REC.frames=[];REC.sig='';REC.prev=null;REC.base=snapFrame()}REC.last=g.active}
  if(g.active!==ai)return;
  const f=snapFrame();const sg=frameSig(f);if(sg===REC.sig)return;REC.sig=sg;f.focus=focusOf(f,REC.prev);REC.prev=f;REC.frames.push(f);
  // acciones automáticas del motor durante el turno de la IA: la cámara también las sigue
  const k=factor();if(k&&f.focus&&f.focus!==REC.flown&&performance.now()-REC.flownAt>350*k){REC.flown=f.focus;REC.flownAt=performance.now();scene.flyToArea(f.focus,{dist:11,dur:600*k})}
}
// ---------- huellas del rival: qué fichas movió, por dónde pasaron y dónde hubo combate ----------
function showRivalTrail(fr){
  if(!trailOn)return;
  const paths={},glow=new Set(),fights=new Set(),acts=new Set();let nMove=0;
  for(let i=1;i<fr.length;i++){const p=fr[i-1],f=fr[i];if(!p||!f)continue;
    for(const id in f.blocks){const b=f.blocks[id],o=p.blocks[id];if(!o)continue;
      if(b.loc!==o.loc&&AREA[b.loc]&&AREA[o.loc]){(paths[id]=paths[id]||[o.loc]).push(b.loc);glow.add(id)}
      else if(b.orient!==o.orient&&AREA[b.loc]){acts.add(b.loc);glow.add(id)}}
    if(f.C&&f.C.area)fights.add(f.C.area)}
  const groups={};for(const id in paths){const pa=paths[id].filter((a,j,A)=>j===0||a!==A[j-1]);if(pa.length<2)continue;const k=pa.join('>');(groups[k]=groups[k]||{path:pa,n:0}).n++;nMove++}
  const moves=Object.values(groups);if(!moves.length&&!fights.size&&!acts.size)return;
  scene.showTrail({moves,fights:[...fights],acts:[...acts],glow:[...glow]});
  tip(`Rival: ${nMove} bloque${nMove===1?'':'s'} movido${nMove===1?'':'s'}${fights.size?` · ${fights.size} combate${fights.size===1?'':'s'}`:''}${acts.size?` · ${acts.size} ${acts.size===1?'activación':'activaciones'}`:''}. Flecha = recorrido · rojo = combate · cian = activación`,6000);
}
// ---------- repetición del turno anterior del rival ----------
function replayMenu(){
  if(!REP.frames||replaying||!g||!human||g.active!==human.side)return;
  openBox(`<h2>Repetir el turno del rival</h2><p>Vuelve a ver, en el tablero, lo que hizo el rival en su último turno (${REP.frames.length} pasos).</p>
    <div class="row"><button class="btn pri" id="r1">▶ Velocidad normal</button><button class="btn pri" id="r2">▶ Mitad de velocidad (½×)</button></div>`);
  $('#r1').onclick=()=>{closeModal();playReplay(1)};$('#r2').onclick=()=>{closeModal();playReplay(2)};
}
async function playReplay(k){
  const frames=REP.frames;if(!frames||replaying)return;replaying=true;replayStop=false;
  const P=$('#panel');const panelWas=P.style.display;P.style.display='none';scene.highlight([]);
  const view=scene.view();const savedShown=scene.shown;const bar=$('#rbar');
  const stopBtn=()=>{bar.innerHTML=`<span id="rtx"></span><button class="btn" id="rst">■ Detener</button><span class="rk">${k===1?'×1':'×½'}</span>`;$('#rst').onclick=()=>{replayStop=true}};
  stopBtn();bar.style.display='flex';
  try{
    for(let i=0;i<frames.length&&!replayStop;i++){
      const f=frames[i];const fake={blocks:f.blocks,hold:f.hold,dev:f.dev,fatigue:f.fatigue,control:f.control,geneva:f.geneva,C:f.C};
      scene.shown=new Set(f.shown);scene.lastGame=fake;scene.sync(fake,human.side);
      if(f.focus)scene.flyToArea(f.focus,{dist:10,dur:550*k});
      $('#rtx').textContent=`${i+1}/${frames.length} · ${f.text||''}`;
      await sleep((i===0?900:1100)*k);
    }
  }finally{
    scene.shown=savedShown;scene.lastGame=g;replaying=false;bar.style.display='none';scene.setView(view,500);
    sync();if(pending){P.style.display=panelWas||'block';scene.highlight([...new Set(pending.act.filter(x=>x.a).map(x=>x.a))])}
  }
}
// ---------- cámara guiada (turno de la IA) ----------
function camMenu(){
  const draw=()=>{const g0=SET.guide;
    openBox(`<h2>Cámara guiada</h2><p>Durante el turno de la IA la cámara te lleva a la zona donde actúa, resalta el área y muestra qué hace. Elige la velocidad:</p>
      <div class="sel2"><button class="btn ${g0==='1'?'on':''}" data-gv="1">Velocidad normal</button><button class="btn ${g0==='0.5'?'on':''}" data-gv="0.5">½ velocidad</button><button class="btn ${g0==='off'?'on':''}" data-gv="off">Sin guía (rápido)</button></div>
      <p style="font-size:.9em;opacity:.85">La repetición del turno del rival (botón ⟲) te deja elegir también ×1 o ×½.</p>`);
    modal.querySelectorAll('[data-gv]').forEach(b=>b.onclick=()=>{SET.guide=b.dataset.gv;saveSet();draw()})};
  draw();
}
let tipT=null;
function tip(txt,ms=1800){const t=$('#tip');t.textContent=txt;try{t.style.top=Math.round($('#hud').getBoundingClientRect().bottom+6)+'px'}catch(e){}t.style.display='block';clearTimeout(tipT);tipT=setTimeout(()=>{t.style.display='none'},ms)}
let lastShown={a:null,at:0};
async function aiShow(gg,req,i){
  const k=factor();const o=req.options[i];
  if(k===null){await sleep(speed);return}
  const area=KIND_AREA(o)||(req.ctx&&(req.ctx.area||req.ctx.origin||(req.ctx.C&&req.ctx.C.area)))||null;
  const what=(KT[req.kind]||req.kind.replace(/_/g,' '));
  if(area&&AREA[area]){
    const same=lastShown.a===area&&performance.now()-lastShown.at<4000;
    scene.highlight([area],true);
    tip(`${SIDE_N[req.side]} · ${what}${o.label?': '+o.label:''}`,(same?700:1300)*k);
    if(!same){REC.flown=area;REC.flownAt=performance.now();scene.flyToArea(area,{dist:10,dur:650*k})}
    lastShown={a:area,at:performance.now()};
    await sleep((same?450:1000)*k);scene.highlight([]);
  }else{ if(o.label&&req.options.length>1)tip(`${SIDE_N[req.side]} · ${what}${o.label?': '+o.label:''}`,500*k);await sleep(180*k) }
}
// ---------- deshacer ----------
let mpend=false;
function undoOk(){const T=g&&g.tape;if(!T||!human||g.over||g.active!==human.side||!(pending||mpend))return false;try{return T.can().ok}catch(e){return false}}
function doUndo(){
  const T=g&&g.tape;if(!T||!human||g.over||replaying)return;
  if(g.active!==human.side||!(pending||mpend)){tip('Sólo puedes deshacer en tu turno, mientras eliges.',2200);return}
  const c=T.can();
  if(!c.ok){openBox(`<h2>No se puede deshacer más</h2><p>${c.why==='random'?'Después de esa decisión se robaron o barajaron cartas, o el rival tomó una decisión. Deshacerla permitiría repetir un resultado aleatorio ya aprovechado por el rival (y el nuevo resultado podría no ser el mismo).':'Todavía no has tomado ninguna decisión en este turno.'}</p>`);return}
  if(!T.undo())return;
  closeModal();hideBar();mpend=false;const P=$('#panel');P.style.display='none';scene.highlight([]);pending=null;scene.shown.clear();
  const r=human.rej;human.rej=null;if(r)r(new Error('undo'));
  tip('Decisión deshecha.',1500);play('undo');
}
// ---------- reglamento y ayudas (PDF) ----------
function openDocs(initial,q){
  const root=$('#pdfroot');root.style.display='block';
  const v=openPdfViewer(root,{initial,onClose:()=>{root.style.display='none';root.innerHTML=''}});
  if(q&&v&&v.search)setTimeout(()=>{try{v.search(q)}catch(e){}},400);
}
// ---------- IA ----------
const LS='beartrap_ai_v1';
function loadW(){try{const s=JSON.parse(localStorage.getItem(LS));if(s&&s.S&&s.I)return s}catch(e){}return JSON.parse(JSON.stringify(W0))}
function saveW(w){try{lsSet(LS,JSON.stringify(w))}catch(e){}}
class AIW extends AIAgent{async ask(gg,req){if(token!==this.tok)throw new Error('cancel');const i=await super.ask(gg,req);await aiShow(gg,req,i);if(token!==this.tok)throw new Error('cancel');return i}async notify(gg,s,info){if(token!==this.tok)throw new Error('cancel');}}
// ---------- partida ----------
// ---------- partidas guardadas ----------
const SV='beartrap_sv_';let CUR=null;
// almacenamiento duradero: se pide al navegador que no lo borre y se duplica en IndexedDB
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
const IDB={db:null,open(){return new Promise(r=>{try{const q=indexedDB.open('beartrap',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{IDB.db=q.result;r(true)};q.onerror=()=>r(false)}catch(e){r(false)}})},
  set(k,v){try{if(IDB.db)IDB.db.transaction('kv','readwrite').objectStore('kv').put(v,k)}catch(e){}},del(k){try{if(IDB.db)IDB.db.transaction('kv','readwrite').objectStore('kv').delete(k)}catch(e){}},
  all(){return new Promise(r=>{try{const o={};const c=IDB.db.transaction('kv').objectStore('kv').openCursor();c.onsuccess=()=>{const x=c.result;if(x){o[x.key]=x.value;x.continue()}else r(o)};c.onerror=()=>r({})}catch(e){r({})}})}};
async function restoreFromIdb(){if(!(await IDB.open()))return;const all=await IDB.all();let n=0;
  for(const k in all){if((k.startsWith(SV)||k===LS||k===LSS)&&localStorage.getItem(k)===null){try{localStorage.setItem(k,all[k]);n++}catch(e){}}}
  if(n){const t=JSON.parse(localStorage.getItem(LSS)||'null');if(t)Object.assign(SET,t)}}
const lsSet=(k,v)=>{localStorage.setItem(k,v);IDB.set(k,v)};
function exportAll(){const o={};for(const k of Object.keys(localStorage))if(k.startsWith('beartrap_'))o[k]=localStorage.getItem(k);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));a.download='beartrap_copia.json';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function importAll(file,done){const fr=new FileReader();fr.onload=()=>{try{const o=JSON.parse(fr.result);let n=0;for(const k in o)if(k.startsWith('beartrap_')&&typeof o[k]==='string'){lsSet(k,o[k]);n++}tip(n+' elementos importados.',2200);done()}catch(e){tip('El archivo no es una copia válida.',2500)}};fr.readAsText(file)}
function saveSlot(slot){if(!g||!CUR||CUR.tcb||g.over)return false;const st=g.saveState();if(!st)return false;
  try{lsSet(SV+slot,JSON.stringify({meta:{side:CUR.side,level:CUR.level,scn:CUR.scn,hc:CUR.hc,seed:CUR.seed,time:Date.now(),turn:g.turnNo,fat:g.fatigue,con:g.control,gen:g.geneva,active:g.active},state:st}));return true}catch(e){return false}}
function autosave(){if(tour||!CUR)return;saveSlot('auto')}
function readSave(slot){try{return JSON.parse(localStorage.getItem(SV+slot))}catch(e){return null}}
function delSave(slot){try{localStorage.removeItem(SV+slot);IDB.del(SV+slot)}catch(e){}}
const SLOTS=['auto','1','2','3'];
const ago=t=>{const m=Math.round((Date.now()-t)/60000);return m<1?'ahora mismo':m<60?`hace ${m} min`:m<1440?`hace ${Math.round(m/60)} h`:`hace ${Math.round(m/1440)} d`};
function savesBox(title,canSave){
  const rows=SLOTS.map(sl=>{const d=readSave(sl);const nm=sl==='auto'?'Autoguardado':'Ranura '+sl;
    const info=d?`Turno ${d.meta.turn} · juegas con ${SIDE_N[d.meta.side]} · IA ${({easy:'fácil',medium:'media',hard:'difícil'})[d.meta.level]||d.meta.level} · Fatiga ${d.meta.fat} · Control ${d.meta.con} · ${ago(d.meta.time)}`:'vacía';
    return `<div class="srow"><div class="sinfo"><b>${nm}</b><br><small>${info}</small></div>${d?`<button class="btn pri" data-ld="${sl}">Cargar</button>`:''}${canSave&&sl!=='auto'?`<button class="btn" data-sv="${sl}">Guardar aquí</button>`:''}${d?`<button class="btn" data-dl="${sl}">🗑</button>`:''}</div>`}).join('');
  return `<h2>${title}</h2><div class="saves">${rows}</div>`}
function wireSaves(redraw){
  modal.querySelectorAll('[data-ld]').forEach(b=>b.onclick=()=>{const d=readSave(b.dataset.ld);if(!d)return;newGame(d.meta.side,d.meta.level,d.meta.scn,d.meta.hc,null,{state:d.state,seed:d.meta.seed})});
  modal.querySelectorAll('[data-sv]').forEach(b=>b.onclick=()=>{if(saveSlot(b.dataset.sv)){tip('Partida guardada.',1400)}else tip('Sólo se puede guardar en tu turno, mientras eliges.',2200);redraw()});
  modal.querySelectorAll('[data-dl]').forEach(b=>b.onclick=()=>{delSave(b.dataset.dl);redraw()});
  const ex=$('#svx');if(ex)ex.onclick=exportAll;const im=$('#svi'),fi=$('#svf');if(im&&fi){im.onclick=()=>fi.click();fi.onchange=()=>{if(fi.files[0])importAll(fi.files[0],redraw)}}}
function savesMenu(back){
  const draw=()=>{openBox(savesBox('Partidas guardadas',!!(g&&!g.over&&human))+`<div class="row"><button class="btn" id="svx">⬇ Exportar copia</button><button class="btn" id="svi">⬆ Importar</button><input type="file" id="svf" accept="application/json" hidden><button class="btn" id="bk">Volver</button></div>`);wireSaves(draw);$('#bk').onclick=()=>back()};draw()}
const coverHtml=(sm)=>`<div class="cv${sm?' sm':''}"><div class="cvc" id="cvc"></div><div class="cvs"></div><div class="cvt"><small>GMT · Guerra soviético-afgana 1979-89</small><b>BEAR <i>TRAP</i></b><span>☕ Sin conexión · la IA aprende de cada partida</span></div></div>`;
const mountCv=(sm)=>{const e=$('#cvc');if(e)try{mountCover(e,url,sm)}catch(err){console.error(err)}};
function startScreen(){
  const has=SLOTS.some(sl=>readSave(sl));
  const draw=()=>{openBox(`${coverHtml(false)}<div class="cz">${has?savesBox('Continúa donde lo dejaste',false):''}
    <button class="go" id="nw">▶ Empezar</button>
    <div class="row sm"><button class="btn" id="pd">📖 Reglas y ayudas</button><button class="btn" id="st">Ajustes</button><button class="btn" id="tr">🧠 Entrenar IA</button></div></div>`,{closable:false,cls:'cozy'});mountCv(false);
    $('#st').onclick=()=>settingsMenu(()=>startScreen());
    wireSaves(()=>startScreen());$('#pd').onclick=()=>openDocs();$('#tr').onclick=()=>trainMenu(startScreen);$('#nw').onclick=()=>menu(true)};draw()}
// ---------- entrenamiento de la IA entre partidas (IA contra IA) ----------
let trainStop=false,training=false;
async function runTraining(N,lvl,upd){
  training=true;trainStop=false;const W=loadW();const bL={S:new Brain(W.S),I:new Brain(W.I)};
  const frz=()=>({S:new Brain(JSON.parse(bL.S.export())),I:new Brain(JSON.parse(bL.I.export()))});let fz=frz();
  const stt={S:{w:0,n:0},I:{w:0,n:0}};let seed=(Date.now()%1000000);const hcs=[{},{control:2},{control:4},{control:6},{fatigue:2},{control:3}];
  const persist=()=>{W.S=JSON.parse(bL.S.export());W.I=JSON.parse(bL.I.export());saveW(W)};
  try{
    for(let n=1;n<=N&&!trainStop;n++){
      const learner=n%2?'S':'I',opp=other(learner);const rng=makeRng(seed++);const lv=['hard','medium'][n%2];
      const a={};a[learner]=new AIAgent(learner,bL[learner],lv,{rng,learn:true});a[opp]=new AIAgent(opp,fz[opp],lvl,{rng,learn:false});
      const sc=['standard','standard','standard','intro','medias'][n%5];
      const gg=new Game({seed:seed*7+1,scenario:sc,handicap:sc==='standard'?hcs[n%6]:{},agents:a});await gg.run();
      a[learner].finish(outcomeReward(gg,learner));stt[learner].n++;if(gg.over&&gg.over.winner===learner)stt[learner].w++;
      if(n%10===0){fz=frz();persist()}
      upd(n,N,stt);await sleep(0);
    }
  }finally{persist();training=false}
  return stt}
function trainMenu(back){
  const st={n:60,lvl:'hard'};
  const pct=o=>o.n?Math.round(100*o.w/o.n)+'%':'–';
  const draw=()=>{openBox(`<h2>🧠 Entrenar la IA</h2><p>La IA juega partidas contra sí misma, sin que tengas que jugar, y aprende de cada una. Lo aprendido se guarda en este dispositivo y se usa en tus próximas partidas. Mientras entrena la pantalla puede ir más lenta; puedes detenerlo cuando quieras (lo aprendido hasta ese momento se conserva).</p>
    <div>Partidas de entrenamiento</div><div class="sel2">${[20,60,200,600].map(n=>`<button class="btn ${st.n===n?'on':''}" data-n="${n}">${n}</button>`).join('')}</div>
    <div>Nivel del rival de práctica</div><div class="sel2">${[['easy','Fácil'],['medium','Medio'],['hard','Difícil']].map(([k,t])=>`<button class="btn ${st.lvl===k?'on':''}" data-l="${k}">${t}</button>`).join('')}</div>
    <div id="trp" class="trp">${training?'Entrenando…':''}</div><div class="row"><button class="btn" id="tx">${training?'Ocultar':'Volver'}</button><button class="btn pri" id="ts">${training?'■ Detener':'▶ Empezar'}</button></div>`,{closable:false});
    modal.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{if(!training){st.n=+b.dataset.n;draw()}});modal.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{if(!training){st.lvl=b.dataset.l;draw()}});
    $('#tx').onclick=()=>{back?back():closeModal()};
    $('#ts').onclick=async()=>{if(training){trainStop=true;return}
      $('#ts').textContent='■ Detener';const trp=$('#trp');
      const stt=await runTraining(st.n,st.lvl,(n,N,s)=>{const e=$('#trp');if(e)e.innerHTML=`Partida ${n} de ${N}<div class="bar"><i style="width:${Math.round(100*n/N)}%"></i></div>Victorias del aprendiz — como soviético: ${pct(s.S)} (${s.S.n} partidas) · como insurgente: ${pct(s.I)} (${s.I.n} partidas)`});
      const e=$('#trp');if(e)e.innerHTML+='<br><b>Entrenamiento terminado: pesos guardados.</b>';const b=$('#ts');if(b)b.textContent='▶ Empezar'}};
  draw()}
async function hotGame(scn='standard',hc={}){
  closeModal();token++;const my=token;hot=true;rmt=null;const rng=makeRng((Math.random()*2**31)|0);
  const hS=new Human('S'),hI=new Human('I');hS.tok=my;hI.tok=my;human=hS;scene.shown.clear();scene.viewSide='S';scene.clearTrail();pendingArgs=null;pending=null;CUR=null;
  g=new Game({seed:(Math.random()*2**31)|0,scenario:scn,handicap:hc,agents:{S:hS,I:hI},onLog:()=>{sq++;requestAnimationFrame(sync)}});
  window.__g=g;REC.frames=[];REC.sig='';REC.prev=null;sync();
  try{await g.run();if(token!==my)return;const o=g.over;
    await openBox(`<h2>${o&&o.winner===null?'Fin de la partida':'Gana '+SIDE_N[o.winner]}</h2><p>${o?o.reason||'':''}</p><div class="row"><button class="btn pri" id="ok">Nueva partida</button></div>`,{closable:false});
    hot=false;menu(true)
  }catch(e){if(e.message!=='cancel'){console.error(e);openBox(`<h2>Error</h2><p>${e.message}</p>`)}}
}

// ---------- dos jugadores a distancia por código ----------
// Las dos partidas son idénticas (misma semilla) y se reproducen con la lista de decisiones; cada jugador manda su código al otro.
// Límite honesto: no hay privacidad real (el código contiene todas las decisiones y el motor local conoce toda la partida): juego de confianza.
class LogTape{constructor(list){this.list=list;this.pos=0;this.hs=null;this.active=false}
  get replaying(){return this.pos<this.list.length}
  start(){}stop(){}before(){}
  replay(side,kind,n,t){if(this.pos>=this.list.length)return undefined;const e=this.list[this.pos];
    if(e.side!==side||e.kind!==kind||e.t!==t)throw new Error('código incompatible ('+kind+')');this.pos++;return e.v}
  record(side,kind,v,t){this.list.push({side,kind,v,t});this.pos=this.list.length}}
const b64u={enc:u=>{let s='';for(const c of u)s+=String.fromCharCode(c);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')},
  dec:t=>{t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';const s=atob(t);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}};
async function pipe(u8,Cls,mode){const st=new Blob([u8]).stream().pipeThrough(new Cls('deflate-raw'));return new Uint8Array(await new Response(st).arrayBuffer())}
async function packCode(o){const raw=new TextEncoder().encode(JSON.stringify(o));
  if(typeof CompressionStream!=='undefined')return 'BT1.'+b64u.enc(await pipe(raw,CompressionStream));return 'BT0.'+b64u.enc(raw)}
async function unpackCode(t){t=(t||'').trim().replace(/^.*#c=/,'').replace(/\s+/g,'');const k=t.slice(0,4),b=t.slice(4);let raw;
  if(k==='BT1.'){if(typeof DecompressionStream==='undefined')throw new Error('Este navegador no puede abrir el código');raw=await pipe(b64u.dec(b),DecompressionStream)}
  else if(k==='BT0.')raw=b64u.dec(b);else throw new Error('Código no válido');
  const o=JSON.parse(new TextDecoder().decode(raw));if(!o||o.v!==1||!Array.isArray(o.e))throw new Error('Código no válido');return o}
window.__pack={packCode,unpackCode};
async function rmtSummary(){if(!rmt||rmt.sumShown||(g.tape&&g.tape.replaying))return;rmt.sumShown=true;
  const L=g.logs.slice(rmt.mark).map(e=>logT(e,human?human.side:'S')).filter(Boolean);if(!L.length)return;
  await openBox(`<h2>Lo que ha pasado desde tu último turno</h2><div style="max-height:50vh;overflow:auto;text-align:left;font-size:14px">${L.slice(-60).map(t=>'• '+t).join('<br>')}</div><div class="row"><button class="btn pri" id="ok">OK</button></div>`,{closable:false})}
class RemoteAgent{constructor(side){this.side=side}
  async notify(){}
  ask(gg,req){return this.wait()}
  multi(gg,req){return this.wait()}
  wait(){return new Promise(()=>{})}}   // queda pendiente hasta que se importe el código del rival (se reconstruye la partida)
async function showCode(msg,final=false){
  rmt.mark=g.logs.length;const o={v:1,seed:rmt.seed,sc:rmt.scn,hc:rmt.hc,host:rmt.host,e:rmt.tape.list};
  const code=await packCode(o);const link=location.href.split('#')[0]+'#c='+code;
  try{localStorage.setItem('bt_remote',JSON.stringify({code,mine:rmt.mine,mark:rmt.mark}))}catch(e){}
  openBox(`<h2>${final?'Fin de la partida':'Tu turno ha terminado'}</h2><p>${msg}</p><p>Envía este ${final?'código':'código (o enlace)'} a tu rival; cuando te mande el suyo, pulsa «Pegar código del rival».</p>
   <textarea id="cd" readonly style="width:100%;height:90px;font:12px monospace">${code}</textarea>
   <div class="row"><button class="btn pri" id="cp">Copiar código</button><button class="btn" id="cl">Copiar enlace</button><button class="btn" id="sh">Compartir…</button><button class="btn" id="pj">Pegar código del rival</button><button class="btn" id="mn">Menú</button></div>`,{closable:false});
  const cp=(t,b)=>{const done=()=>{b.textContent='¡Copiado!'};if(navigator.clipboard)navigator.clipboard.writeText(t).then(done,()=>{$('#cd').select()});else $('#cd').select()};
  $('#cp').onclick=e=>cp(code,e.target);$('#cl').onclick=e=>cp(link,e.target);
  $('#sh').onclick=()=>{if(navigator.share)navigator.share({title:'Bear Trap',text:'Mi turno en Bear Trap',url:link}).catch(()=>{});else cp(link,$('#cl'))};
  $('#pj').onclick=()=>pasteCode();$('#mn').onclick=()=>menu(true)}
function pasteCode(pre=''){openBox(`<h2>Código del rival</h2><textarea id="pc" style="width:100%;height:110px;font:12px monospace" placeholder="BT1.…">${pre}</textarea><div id="pe" style="color:#e88"></div><div class="row"><button class="btn pri" id="pg">Cargar</button><button class="btn" id="px">Cancelar</button></div>`,{closable:false});
  $('#px').onclick=()=>menu(true);$('#pg').onclick=async()=>{try{const o=await unpackCode($('#pc').value);await remoteStart(o)}catch(e){$('#pe').textContent=e.message}}}
async function remoteStart(o,hostSide){
  const mine=hostSide?o.host:(rmt&&rmt.seed===o.seed?rmt.mine:other(o.host));
  let mark=0;try{const sv=JSON.parse(localStorage.getItem('bt_remote')||'null');if(sv&&sv.mine===mine&&sv.code){const q=await unpackCode(sv.code);if(q.seed===o.seed)mark=sv.mark|0}}catch(e){}
  closeModal();token++;const my=token;hot=false;
  const tape=new LogTape(o.e.slice());const hm=new Human(mine);hm.tok=my;human=hm;
  rmt={seed:o.seed,scn:o.sc,hc:o.hc,host:o.host,mine,tape,mark,sumShown:o.e.length===0};
  scene.shown.clear();scene.viewSide=mine;scene.clearTrail();pendingArgs=null;pending=null;CUR=null;
  const ra=new RemoteAgent(other(mine));const agents={};agents[mine]=hm;agents[other(mine)]=new Proxy(ra,{get:(t,k)=>k==='ask'||k==='multi'?async()=>{await showCode('Esperando a que juegue tu rival.');return t.wait()}:t[k]});
  g=new Game({seed:o.seed,scenario:o.sc,handicap:o.hc,agents,onLog:()=>{sq++;requestAnimationFrame(sync)}});g.tape=tape;
  window.__g=g;REC.frames=[];REC.sig='';REC.prev=null;
  try{await g.run();if(token!==my)return;const w=g.over;
    await showCode((w&&w.winner===null?'Empate. ':w?'Gana '+SIDE_N[w.winner]+'. ':'')+(w&&w.reason||''),true)
  }catch(e){if(e.message!=='cancel'){console.error(e);openBox(`<h2>Error</h2><p>${e.message}</p><div class="row"><button class="btn" id="mn">Menú</button></div>`);const m=$('#mn');if(m)m.onclick=()=>menu(true)}}
}
function remoteMenu(){
  let sv=null;try{sv=JSON.parse(localStorage.getItem('bt_remote')||'null')}catch(e){}
  openBox(`<h2>Dos jugadores a distancia</h2><p>Cada uno juega en su dispositivo y os pasáis un código (o enlace) al terminar cada turno. Funciona sin conexión; el código se envía por el medio que queráis. Es una partida de confianza: no hay información oculta de verdad.</p>
   <div>Empezar partida nueva como…</div><div class="row"><button class="btn" data-h="S">Soviéticos</button><button class="btn" data-h="I">Insurgentes</button></div>
   <div class="row"><button class="btn" id="rj">Pegar código del rival</button>${sv?'<button class="btn" id="rl2">Reabrir mi último código</button>':''}<button class="btn" id="rb">Volver</button></div>`);
  modal.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>remoteStart({v:1,seed:(Math.random()*2**31)|0,sc:'standard',hc:{},host:b.dataset.h,e:[]},true));
  $('#rj').onclick=()=>pasteCode();$('#rb').onclick=()=>menu(true);const r2=$('#rl2');if(r2)r2.onclick=()=>pasteCode(sv.code)}
const dailySeed=()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()};
async function newGame(side,level,scn='standard',hc={},tcb=null,rf=null,fixedSeed=null){
  hot=false;rmt=null;closeModal();token++;const my=token;const W=loadW();const rng=makeRng((Math.random()*2**31)|0);
  const ai=other(side);const agent=new AIW(ai,new Brain(W[ai]),level,{rng,learn:true});agent.tok=my;
  human=new Human(side);human.tok=my;scene.shown.clear();scene.viewSide=side;
  const agents={};agents[side]=human;agents[ai]=agent;
  const gseed=rf?rf.seed:(fixedSeed||(Math.random()*2**31)|0);CUR={side,level,scn,hc,seed:gseed,tcb};scene.clearTrail();pendingArgs=null;pending=null;
  g=new Game({seed:gseed,scenario:scn,handicap:hc,agents,onLog:()=>{sq++;requestAnimationFrame(sync)}});
  g.enableUndo(side);if(rf)g.loadState(rf.state);if(SET.tour!=='1'&&!rf){let tries=0;const tt=()=>{if(token!==my||SET.tour==='1'||coachEl||++tries>40)return;if(modal.className==='on'||replaying)setTimeout(tt,1000);else startTour()};setTimeout(tt,1500)}REC.frames=[];REC.sig='';REC.prev=null;REC.last=null;REP={frames:null};replaying=false;
  window.__g=g;sync();
  try{let first=!rf;
    while(true){try{await (first?g.run():g.resume());break}catch(e){if(e&&e.message==='undo'){first=false;sync();continue}throw e}}
    if(token!==my)return;if(!tcb)delSave('auto');
    const R=outcomeReward(g,ai);agent.finish(R);W[ai]=JSON.parse(agent.brain.export());saveW(W);
    const o=g.over;const win=o&&o.winner===side;if(win)play('win');
    if(tcb){tcb(o&&o.winner===null?'draw':win?'win':'loss',o);return}
    await openBox(`<h2>${o&&o.winner===null?'Fin de la partida':win?'¡Victoria!':'Derrota'}</h2><p>${o?o.reason||'':''}</p><p>La IA ha aprendido de esta partida y la guarda para la próxima.</p><div class="row"><button class="btn pri" id="nw">Nueva partida</button></div>`,{closable:false});
    $('#nw').onclick=()=>{closeModal();menu(true)};
  }catch(e){if(e.message!=='cancel'){console.error(e);openBox(`<h2>Error</h2><p>${e.message}</p>`)}}
}

// ---------- Puja de bandos (Playbook: "Bidding to Determine Sides") ----------
// Probabilidad estimada (partidas IA contra IA) de victoria soviética según la puja
const pS_fat=f=>Math.max(0.01,0.16-0.02*f), pS_con=c=>Math.min(0.6,0.16+0.04*c);
const bidName=b=>b.side==='S'?`Soviéticos, ${b.n} de Fatiga inicial`:`Insurgentes, ${b.n} de Control soviético inicial`;
const bidKey=b=>b.side+b.n;
async function bidFlow(allowFriendlyRandom=true){
  const used=new Set();
  const pick=(title,msg,extra='')=>new Promise(res=>{
    const draw=()=>{openBox(`<h2>${title}</h2><p>${msg}</p>
      <div>Bando que quieres jugar</div><div class="sel2"><button class="btn" data-sd="S">Soviéticos (Fatiga inicial)</button><button class="btn" data-sd="I">Insurgentes (Control soviético inicial)</button></div>
      ${extra}`,{closable:false});
      modal.querySelectorAll('[data-sd]').forEach(b=>b.onclick=()=>{const sd=b.dataset.sd;
        openBox(`<h2>${title}</h2><p>${sd==='S'?'¿Con cuánta Fatiga inicial jugarías de soviético?':'¿Con cuánto Control soviético inicial jugarías de insurgente?'}</p><div class="sel2">${[0,1,2,3,4,5,6,7,8].map(n=>`<button class="btn" data-n="${n}" ${used.has(sd+n)?'disabled':''}>${n}</button>`).join('')}</div><div class="row"><button class="btn" id="bk">Atrás</button></div>`,{closable:false});
        modal.querySelectorAll('[data-n]').forEach(c=>c.onclick=()=>{closeModal();res({side:sd,n:+c.dataset.n})});$('#bk').onclick=draw})};
    draw();
  });
  const confirm=(b,who)=>new Promise(res=>{openBox(`<h2>Puja de la IA</h2><p>La IA propone: <b>${bidName(b)}</b>. Tú jugarías de ${b.side==='S'?'insurgente':'soviético'}${b.side==='S'?' (la IA, soviética, empieza con esa Fatiga)':' (la IA, insurgente, concede ese Control)'}.</p><div class="row"><button class="btn pri" id="ac">Aceptar</button><button class="btn" id="rj">Rechazar</button></div>`,{closable:false});$('#ac').onclick=()=>{closeModal();res(true)};$('#rj').onclick=()=>{closeModal();res(false)}});
  let msg='Un jugador nomina un bando y una puja; el otro la acepta o la rechaza. Si la rechaza, debe hacer una puja distinta. No se puede repetir una puja ya hecha.';
  while(true){
    if(used.size>=18){
      const r=await new Promise(res=>{openBox(`<h2>Puja agotada</h2><p>Se rechazaron todas las pujas posibles: según el Playbook ambos pierden la partida. En una partida amistosa se pueden asignar los bandos al azar.</p><div class="row"><button class="btn pri" id="rn">Bandos al azar</button></div>`,{closable:false});$('#rn').onclick=()=>{closeModal();res({side:Math.random()<0.5?'S':'I',fat:0,con:0})}});return r}
    const b=await pick('Puja de bandos',msg);used.add(bidKey(b));
    // La IA acepta si, con esa puja, su propio bando tiene al menos un 50% de victoria
    const aiSide=b.side==='S'?'I':'S';
    const pAI=b.side==='S'?1-pS_fat(b.n):pS_con(b.n);
    if(pAI>=0.5){await openBox(`<h2>Puja aceptada</h2><p>La IA acepta: <b>${bidName(b)}</b>. Juegas de ${b.side==='S'?'soviético':'insurgente'}.</p><div class="row"><button class="btn pri" id="ok">Empezar</button></div>`,{closable:false});
      return {side:b.side,fat:b.side==='S'?b.n:0,con:b.side==='I'?b.n:0}}
    // la IA rechaza y hace su propia puja (distinta de todas las anteriores): la más favorable que aún no se ha usado
    const cand=[];for(const sd of ['I','S'])for(let n=0;n<=8;n++){if(used.has(sd+n))continue;const p=sd==='S'?pS_fat(n):(1-pS_con(n));cand.push({side:sd,n,p})}
    if(!cand.length){msg='';continue}
    cand.sort((a,b)=>b.p-a.p||a.n-b.n);const cb=cand[0];used.add(bidKey(cb));
    await openBox(`<h2>La IA rechaza tu puja</h2><p>${bidName(b)} no le conviene. Hace su propia puja.</p><div class="row"><button class="btn pri" id="ok">Ver puja</button></div>`,{closable:false});
    const acc=await confirm(cb);
    if(acc){return {side:cb.side==='S'?'I':'S',fat:cb.side==='S'?cb.n:0,con:cb.side==='I'?cb.n:0,aiBid:cb}}
    msg='Rechazaste la puja de la IA: debes hacer una puja distinta de las ya hechas.';
  }
}
function newBidGame(level){bidFlow().then(r=>{const hc=r.side==='S'?{fatigue:r.fat,control:0}:{fatigue:0,control:r.con};
  // si aceptas la puja de la IA, el handicap lo recibe el bando que tú juegas con el valor pujado por la IA
  if(r.aiBid){hc.fatigue=r.aiBid.side==='S'?r.aiBid.n:0;hc.control=r.aiBid.side==='I'?r.aiBid.n:0}
  newGame(r.side,level,'standard',hc)})}
// ---------- Torneo (Playbook: "Tournament Rules") ----------
let tour=null;
async function aiVsAi(lS,lI,seed){const W=loadW();const rng=makeRng(seed);
  const aS=new AIAgent('S',new Brain(W.S),lS,{rng,learn:false}),aI=new AIAgent('I',new Brain(W.I),lI,{rng,learn:false});
  const gg=new Game({seed,agents:{S:aS,I:aI}});await gg.run();return gg.over&&gg.over.winner}
function tourTable(){const rows=tour.players.map(p=>`<tr><td>${p.name}</td><td>${p.pts}</td></tr>`).join('');return `<table class="tt"><tr><th>Participante</th><th>Puntos</th></tr>${rows}</table>`}
async function tourStart(){
  tour={round:0,total:3,limit:3*3600*1000,players:[{id:'h',name:'Tú',pts:0},{id:'a1',name:'Rival A (fácil)',pts:0,lvl:'easy'},{id:'a2',name:'Rival B (medio)',pts:0,lvl:'medium'},{id:'a3',name:'Rival C (difícil)',pts:0,lvl:'hard'}],tie:false};
  await tourRound();
}
async function tourRound(){
  const T=tour;const r=T.round;
  const pair=T.tie?T.tiePairs:[['h','a'+(r+1)],r===0?['a2','a3']:r===1?['a1','a3']:['a1','a2']];
  // partidas IA contra IA (puntos: victoria 1, derrota 0; cada bando al azar)
  for(const [x,y] of pair){if(x==='h'||y==='h')continue;
    const px=T.players.find(p=>p.id===x),py=T.players.find(p=>p.id===y);const sx=Math.random()<0.5;
    const w=await aiVsAi(sx?px.lvl:py.lvl,sx?py.lvl:px.lvl,(Math.random()*2**31)|0);
    const wx=w===null?null:(w==='S')===sx?px:py;if(wx)wx.pts+=1;else{px.pts+=0.5;py.pts+=0.5}}
  const hp=pair.find(q=>q.includes('h'));if(!hp)return tourEnd();
  const opp=T.players.find(p=>p.id===hp.find(i=>i!=='h'));
  openBox(`<h2>Torneo · ronda ${T.tie?'de desempate':(r+1)+' de '+T.total}</h2><p>Tu rival: <b>${opp.name}</b>. Los bandos se deciden por puja. Límite de 3 horas: si no hay resultado, gana quien tenga más Control que Fatiga.</p>${tourTable()}<div class="row"><button class="btn pri" id="tg">Pujar bandos</button></div>`,{closable:false});
  $('#tg').onclick=async()=>{closeModal();const b=await bidFlow(false);
    const hc=b.side==='S'?{fatigue:b.fat,control:0}:{fatigue:0,control:b.con};if(b.aiBid){hc.fatigue=b.aiBid.side==='S'?b.aiBid.n:0;hc.control=b.aiBid.side==='I'?b.aiBid.n:0}
    T.start=Date.now();T.cur={opp,b};
    newGame(b.side,opp.lvl,'standard',hc,(res)=>{clearTimeout(T.timer);tourAfter(res,opp)});
    T.timer=setTimeout(()=>tourTimeUp(opp),T.limit)}
}
function tourTimeUp(opp){if(!g||g.over)return;const w=g.control>g.fatigue?'S':(g.fatigue>g.control?'I':null);
  try{g.end(w,`Límite de 3 horas: Control ${g.control} / Fatiga ${g.fatigue}`)}catch(e){}
  token++;const win=w===human.side;tourAfter(w===null?'draw':win?'win':'loss',opp)}
function tourAfter(res,opp){
  const T=tour;const hp=T.players[0];
  if(res==='win')hp.pts+=1;else if(res==='draw'){hp.pts+=0.5;opp.pts+=0.5}else opp.pts+=1;
  if(T.tie){return tourEnd()}
  T.round++;
  openBox(`<h2>Resultado de la ronda: ${res==='win'?'victoria (+1)':res==='draw'?'empate (+½ cada uno)':'derrota (0)'}</h2>${tourTable()}<div class="row"><button class="btn pri" id="nx">${T.round>=T.total?'Ver clasificación':'Siguiente ronda'}</button></div>`,{closable:false});
  $('#nx').onclick=()=>{closeModal();T.round>=T.total?tourEnd():tourRound()}
}
async function tourEnd(){
  const T=tour;const max=Math.max(...T.players.map(p=>p.pts));const top=T.players.filter(p=>p.pts===max);
  if(top.length>1&&!T.tie){T.tie=true;
    // desempate entre los empatados en cabeza; si interviene el jugador, se juega la partida
    const ids=top.map(p=>p.id);T.tiePairs=[];
    if(ids.includes('h')){const o=ids.find(i=>i!=='h');T.tiePairs.push(['h',o]);const rest=ids.filter(i=>i!=='h'&&i!==o);if(rest.length>=2)T.tiePairs.push([rest[0],rest[1]])}
    else for(let i=0;i+1<ids.length;i+=2)T.tiePairs.push([ids[i],ids[i+1]]);
    for(const p of T.players)p.pts0=p.pts;
    openBox(`<h2>Empate en cabeza</h2>${tourTable()}<p>Según el Playbook se juega una partida de desempate.</p><div class="row"><button class="btn pri" id="tb">Jugar el desempate</button></div>`,{closable:false});
    $('#tb').onclick=()=>{closeModal();tourRound()};return}
  const best=Math.max(...T.players.map(p=>p.pts));const w=T.players.filter(p=>p.pts===best);
  openBox(`<h2>Torneo terminado</h2>${tourTable()}<p>${w.length===1?'Gana el torneo: <b>'+w[0].name+'</b>.':'Empate final entre: '+w.map(p=>p.name).join(', ')+'.'}</p><div class="row"><button class="btn pri" id="nw2">Menú</button></div>`,{closable:false});
  $('#nw2').onclick=()=>{closeModal();tour=null;menu(true)};
}
function menu(first){
  const st={side:'S',level:'medium',scn:'standard',fat:0,con:0,o1:false,o2:false};
  const draw=()=>{openBox(`${coverHtml(true)}<div class="cz"><div class="lb">Tu bando</div><div class="sel2">${['S','I'].map(s=>`<button class="btn ${st.side===s?'on':''}" data-s="${s}">${SIDE_N[s]}</button>`).join('')}</div>
   <div class="lb">Dificultad de la IA</div><div class="sel2">${[['easy','Fácil'],['medium','Medio'],['hard','Difícil']].map(([k,n])=>`<button class="btn ${st.level===k?'on':''}" data-l="${k}">${n}</button>`).join('')}</div>
   <button class="go" id="go">▶ Empezar la partida</button>
   ${g&&!g.over&&first!==true?'<div class="row sm"><button class="btn" id="rs">Reanudar la partida en curso</button></div>':''}
   <details id="d1" ${st.o1?'open':''}><summary>🛠 Opciones de la partida</summary>
    <div class="lb">Escenario</div><div class="sel2">${[['standard','Estándar'],['intro','Introductorio'],['medias','In Medias Res']].map(([k,n])=>`<button class="btn ${st.scn===k?'on':''}" data-c="${k}">${n}</button>`).join('')}</div>
    ${st.scn==='standard'?`<div class="lb">Handicap (Fatiga soviética inicial / Control soviético inicial)</div><div class="sel2"><button class="btn" id="fm">Fatiga ${st.fat} ＋</button><button class="btn" id="cm">Control ${st.con} ＋</button></div>`:''}
    <div class="lb">Confirmar mis acciones</div><div class="sel2"><button class="btn ${SET.confirm==='1'?'on':''}" data-cf="1">Sí (resumen + Confirmar/Cancelar)</button><button class="btn ${SET.confirm!=='1'?'on':''}" data-cf="0">No</button></div>
    <div class="row sm"><button class="btn" id="rl">Olvidar lo aprendido</button></div></details>
   <details id="d2" ${st.o2?'open':''}><summary>🎲 Otros modos de juego</summary><div class="row sm"><button class="btn" id="hs">👥 Dos jugadores (mismo dispositivo)</button><button class="btn" id="rm">🌐 Dos jugadores (a distancia)</button><button class="btn" id="dy">📅 Partida del día</button><button class="btn" id="bd">Elegir bando por puja</button><button class="btn" id="tn">Torneo (3 rondas)</button></div></details>
   <div class="row sm"><button class="btn" id="sx">Ajustes</button><button class="btn" id="sg">💾 Partidas guardadas</button><button class="btn" id="tr">🧠 Entrenar IA</button><button class="btn" id="pd">📖 Reglas y ayudas</button></div></div>`,{closable:!!(g&&!g.over),cls:'cozy'});mountCv(true);
   $('#d1').ontoggle=e=>{st.o1=e.target.open};$('#d2').ontoggle=e=>{st.o2=e.target.open};
   modal.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{st.side=b.dataset.s;draw()});modal.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{st.level=b.dataset.l;draw()});
   modal.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{st.scn=b.dataset.c;draw()});const fm=$('#fm'),cm=$('#cm');if(fm)fm.onclick=()=>{st.fat=(st.fat+1)%5;draw()};if(cm)cm.onclick=()=>{st.con=(st.con+1)%5;draw()};
   $('#go').onclick=()=>newGame(st.side,st.level,st.scn,st.scn==='standard'?{fatigue:st.fat,control:st.con}:{});const rs=$('#rs');if(rs)rs.onclick=closeModal;
   modal.querySelectorAll('[data-cf]').forEach(b=>b.onclick=()=>{SET.confirm=b.dataset.cf;saveSet();draw()});$('#sx').onclick=()=>settingsMenu(()=>menu(first));$('#sg').onclick=()=>savesMenu(()=>menu(first));$('#tr').onclick=()=>trainMenu(()=>menu(first));$('#pd').onclick=()=>openDocs();$('#bd').onclick=()=>{closeModal();newBidGame(st.level)};$('#tn').onclick=()=>{closeModal();tourStart()};$('#hs').onclick=()=>hotGame(st.scn,st.scn==='standard'?{fatigue:st.fat,control:st.con}:{});$('#rm').onclick=remoteMenu;$('#dy').onclick=()=>newGame(st.side,st.level,'standard',{},null,null,dailySeed());
   $('#rl').onclick=()=>{try{localStorage.removeItem(LS)}catch(e){}};};
  draw();
}
// ---------- arranque ----------
scene=new Scene3D($('#view'),url);scene.onTap=onTap;
window.__prog=(i,t)=>{const l=$('#loading');if(l&&l.style.display!=='none')l.innerHTML=`Cargando Bear Trap…<div class="bar" style="width:220px;margin-left:12px"><i style="width:${Math.round(100*i/Math.max(1,t))}%"></i></div>`};
let started=false;const go=async()=>{if(started)return;started=true;await restoreFromIdb();$('#loading').style.display='none';dev();applyPrefs();hud();startScreen();
  if(/[#&]c=BT[01]\./.test(location.hash)){const c=location.hash.replace(/^.*c=/,'');history.replaceState(null,'',location.pathname+location.search);pasteCode(c)}};
window.__ready=()=>setTimeout(go,150);setTimeout(go,6000);
window.__scene=scene;window.__setSpeed=v=>{speed=v};

// doble toque / doble clic sobre cualquier carta (popups, barra de confirmación, mano) → ampliarla sin cerrar nada
(()=>{let last={s:'',t:0};
  const zoom=src=>{let z=$('#zoomc');if(z)z.remove();z=document.createElement('div');z.id='zoomc';z.innerHTML=`<img src="${src}"><button aria-label="Cerrar">✕</button>`;z.onclick=ev=>{ev.stopPropagation();z.remove()};document.body.appendChild(z)};
  document.addEventListener('pointerup',e=>{const im=e.target;if(!im||im.tagName!=='IMG'||im.closest('#zoomc'))return;
    if(!/\/cards\/|cards%2F|data:image/.test(im.src)&&!im.classList.contains('bigcard')&&!im.closest('#cbar')&&!im.closest('.it.card'))return;
    if(im.closest('#hand'))return;
    const n=performance.now();if(last.s===im.src&&n-last.t<400){last={s:'',t:0};zoom(im.src)}else last={s:im.src,t:n}},true);
})();

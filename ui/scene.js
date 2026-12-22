import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {AREA,AREAS,BOXES,BOXIDS,TRACKS,BTYPE,isSSR} from './engine.js';
const PX=137,BW=2936,BH=1900;
const wx=x=>(x-BW/2)/PX, wz=y=>(y-BH/2)/PX;
// borde del adhesivo que contiene cada orientación (según la imagen original de la ficha)
const EDGES={
  spz:{mob:'bottom',dis:'top',amb:'left',fire:'right'},
  arm:{mob:'top',fort:'right',fire:'left',dis:'bottom'},inf:{mob:'top',fort:'right',fire:'left',dis:'bottom'},
  draf:{mob:'top',fort:'right',dis:'bottom'},draf2:{dis:'top',mob:'bottom',fort:'left'},
  lash:{mob:'top',fort:'right',amb:'left',dis:'bottom'},
  art:{dis:'top',mob:'bottom',fire:'right'},
  sun:{dis:'top',mob:'bottom',fort:'left',amb:'right'},shi:{dis:'top',mob:'bottom',fort:'left',amb:'right'},
};
const ROT={top:0,right:Math.PI/2,bottom:Math.PI,left:-Math.PI/2};
export class Scene3D{
  constructor(el,assetUrl){
    this.el=el;this.url=assetUrl;this.meshes={};this.hl=[];this.shown=new Set();this.viewSide='S';this.onTap=null;
    const r=this.r=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    r.setPixelRatio(Math.min(window.devicePixelRatio||1,3));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;
    r.outputColorSpace=THREE.SRGBColorSpace;el.appendChild(r.domElement);r.domElement.style.touchAction='none';
    const s=this.scene=new THREE.Scene();s.background=new THREE.Color(0x1b1812);
    this.cam=new THREE.PerspectiveCamera(40,1,0.1,200);
    s.add(new THREE.HemisphereLight(0xfff3dd,0x403526,1.0));
    const d=this.sun=new THREE.DirectionalLight(0xffffff,1.6);d.position.set(-6,14,8);d.castShadow=true;d.shadow.mapSize.set(2048,2048);
    Object.assign(d.shadow.camera,{left:-11,right:11,top:9,bottom:-9,near:1,far:40});d.shadow.bias=-0.0004;s.add(d);
    const mgr=new THREE.LoadingManager();mgr.onProgress=(u,i,t)=>{if(window.__prog)window.__prog(i,t)};mgr.onLoad=()=>{if(window.__ready)window.__ready()};this.loader=new THREE.TextureLoader(mgr);this.tex={};
    this.buildTable();this.buildAreas();
    const c=this.controls=new OrbitControls(this.cam,r.domElement);
    c.enableDamping=true;c.dampingFactor=0.12;c.maxPolarAngle=1.2;c.minPolarAngle=0.05;c.minDistance=3;c.maxDistance=26;c.screenSpacePanning=false;
    c.touches={ONE:THREE.TOUCH.PAN,TWO:THREE.TOUCH.DOLLY_ROTATE};c.mouseButtons={LEFT:THREE.MOUSE.PAN,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.ROTATE};
    this.resize();window.addEventListener('resize',()=>this.resize());
    this.resetView();
    // toque corto = seleccionar
    let down=null;const dom=r.domElement;
    dom.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,t:performance.now()}});
    dom.addEventListener('pointerup',e=>{if(!down)return;const m=Math.hypot(e.clientX-down.x,e.clientY-down.y),dt=performance.now()-down.t;down=null;if(m<8&&dt<500)this.pick(e)});
    this.last=performance.now();this.anims=[];
    const loop=()=>{requestAnimationFrame(loop);this.tick()};loop();
  }
  // calidad: 'alta' o 'ahorro' (menos resolución, sin sombras, 30 fps)
  setSaver(on){this.saver=!!on;this.r.setPixelRatio(on?Math.min(window.devicePixelRatio||1,1.5):Math.min(window.devicePixelRatio||1,3));this.sun.castShadow=!on;this.r.shadowMap.enabled=!on;this.resize();
    this.scene.traverse(o=>{if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.needsUpdate=true)}})}
  setCB(on){this.cb=!!on}
  // encuadre contextual: ajusta la cámara para ver todas las áreas dadas
  frameAreas(areas,dur=700){
    const P=areas.map(a=>this.areaPos[a]).filter(Boolean);if(!P.length)return this.resetView();
    const xs=P.map(p=>p.x),zs=P.map(p=>p.z);const cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
    const span=Math.max(Math.max(...xs)-Math.min(...xs),(Math.max(...zs)-Math.min(...zs))*this.cam.aspect)+2.4;
    const c=this.view();const l=Math.hypot(c.ox,c.oy,c.oz)||1;const d=Math.max(7,Math.min(this.controls.maxDistance,span/(Math.tan(THREE.MathUtils.degToRad(20))*this.cam.aspect*2)*1.15));
    this.setView({tx:cx,ty:0,tz:cz,ox:c.ox*d/l,oy:c.oy*d/l,oz:c.oz*d/l},dur)}
  tex_(name){if(!this.tex[name]){const t=this.loader.load(this.url(name));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;this.tex[name]=t}return this.tex[name]}
  buildTable(){
    const W=BW/PX,H=BH/PX;
    const g=new THREE.PlaneGeometry(W,H);const m=new THREE.MeshStandardMaterial({map:this.tex_('board.jpg'),roughness:0.9});
    const b=this.board=new THREE.Mesh(g,m);b.rotation.x=-Math.PI/2;b.receiveShadow=true;this.scene.add(b);
    const t=new THREE.Mesh(new THREE.PlaneGeometry(80,60),new THREE.MeshStandardMaterial({color:0x3a2c1c,roughness:1}));t.rotation.x=-Math.PI/2;t.position.y=-0.02;t.receiveShadow=true;this.scene.add(t);
    const f=new THREE.Mesh(new THREE.BoxGeometry(W+0.3,0.1,H+0.3),new THREE.MeshStandardMaterial({color:0x2a2018}));f.position.y=-0.06;f.receiveShadow=true;this.scene.add(f);
  }
  polyGeo(id){
    const a=AREA[id];const sh=new THREE.Shape();
    a.poly.forEach(([px,py],i)=>{const x=wx(px),y=-wz(py);if(i===0)sh.moveTo(x,y);else sh.lineTo(x,y)});sh.closePath();
    return new THREE.ShapeGeometry(sh);
  }
  buildAreas(){
    this.areaPos={};this.hit=[];this.geo={};
    for(const id of AREAS){const a=AREA[id];const x=wx(a.x),z=wz(a.y);this.areaPos[id]={x,z};
      const g=this.geo[id]=this.polyGeo(id);
      const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
      m.rotation.x=-Math.PI/2;m.position.set(0,0.02,0);m.userData.area=id;this.scene.add(m);this.hit.push(m);}
    this.devGroup=new THREE.Group();this.scene.add(this.devGroup);this.ovGroup=new THREE.Group();this.scene.add(this.ovGroup);this.boxHit=[];
    for(const id of BOXIDS){const b=BOXES[id];const sh=new THREE.Shape();b.poly.forEach(([px,py],i)=>{const x=wx(px),y=-wz(py);if(i===0)sh.moveTo(x,y);else sh.lineTo(x,y)});sh.closePath();
      const m=new THREE.Mesh(new THREE.ShapeGeometry(sh),new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=0.02;m.userData.box=id;this.scene.add(m);this.boxHit.push(m)}
    this.buildTracks();
  }
  buildTracks(){
    const T=this.T=TRACKS;
    const mk=(txt,col,fg)=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle=col;g.fillRect(0,0,128,128);g.strokeStyle='#fff';g.lineWidth=10;g.strokeRect(5,5,118,118);g.fillStyle=fg;g.font='bold 78px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,64,70);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
    const cnt=(txt,col,fg='#fff')=>{const m=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.12,0.28),[0,1,2,3,4,5].map(i=>new THREE.MeshStandardMaterial(i===2?{map:mk(txt,col,fg),roughness:0.6}:{color:col,roughness:0.6})));m.castShadow=true;this.scene.add(m);return m};
    this.mk={fat:cnt('F','#a42a26'),con:cnt('C','#d4a63a','#222'),gen:cnt('G','#3a6a8a'),impS:cnt('S','#a42a26'),impI:cnt('I','#c2a068','#222')};
    this.mk.impS.visible=this.mk.impI.visible=false;
  }
  placeTrack(m,tr,n,off=0){const t=this.T[tr];n=Math.max(0,Math.min(t.length-1,n));m.position.set(wx(t[n][0]+off),0.09,wz(t[n][1]+(tr==='soviet'?off*0.9:0)))}
  syncTracks(g){
    this.placeTrack(this.mk.fat,'soviet',g.fatigue,-12);this.placeTrack(this.mk.con,'soviet',g.control,12);this.placeTrack(this.mk.gen,'geneva',g.geneva);
    const C=g.C;const vis=!!C;this.mk.impS.visible=this.mk.impI.visible=vis;
    if(C){this.placeTrack(this.mk.impS,'combat',C.imp.S,-12);this.placeTrack(this.mk.impI,'combat',C.imp.I,12)}
  }
  slotPos(a,i,n,box){
    if(box){const B=BOXES[box],sl=B.slots;const k=Math.min(i,sl.length-1);const ex=Math.max(0,i-sl.length+1);return {x:wx(sl[k][0])+ex*0.04,z:wz(sl[k][1])+ex*0.04}}
    const A=AREA[a],sl=A.slots||[];
    if(i<sl.length)return {x:wx(sl[i][0]),z:wz(sl[i][1])};
    const k=i-sl.length;const ang=k*2.4+0.6,rad=0.42+0.16*Math.floor(k/6);return {x:wx(A.x)+Math.cos(ang)*rad,z:wz(A.y)+Math.sin(ang)*rad};
  }
  resize(){const w=this.el.clientWidth||innerWidth,h=this.el.clientHeight||innerHeight;this.r.setSize(w,h);this.cam.aspect=w/h;this.cam.updateProjectionMatrix()}
  resetView(){
    const asp=this.cam.aspect;const W=BW/PX;
    const dist=Math.max(9,(W/2+0.6)/(Math.tan(THREE.MathUtils.degToRad(20))*asp)/Math.cos(0.5));
    this.controls.target.set(0,0,0.5);this.cam.position.set(0,dist*Math.cos(0.5),dist*Math.sin(0.5)+0.5);this.controls.update();
  }
  focus(area){const p=this.areaPos[area];if(!p)return;const t=this.controls.target;const dx=p.x-t.x,dz=p.z-t.z;this.anims.push({k:'focus',t:0,dx,dz,tx:t.x,tz:t.z})}
  // cámara guiada: vuela suavemente hasta un área (o a una vista guardada)
  view(){const t=this.controls.target,p=this.cam.position;return {tx:t.x,ty:t.y,tz:t.z,ox:p.x-t.x,oy:p.y-t.y,oz:p.z-t.z}}
  setView(v,dur=600){const c=this.view();this.anims=this.anims.filter(a=>a.k!=='fly');this.anims.push({k:'fly',t:0,dur:Math.max(60,dur)/1000,from:c,to:v})}
  flyToArea(area,{dist=0,dur=700}={}){
    const p=this.areaPos[area];if(!p)return;const c=this.view();let ox=c.ox,oy=c.oy,oz=c.oz;
    if(dist){const l=Math.hypot(ox,oy,oz)||1;const d=Math.max(this.controls.minDistance,Math.min(dist,this.controls.maxDistance));ox*=d/l;oy*=d/l;oz*=d/l}
    this.setView({tx:p.x,ty:0,tz:p.z,ox,oy,oz},dur)}
  // ---- fichas ----
  blockTexName(b,idx){let k=b.type;if(k==='draf'&&idx>=11)k='draf2';return 'tiles/'+k+'.jpg'}
  makeBlock(b){
    const side=b.side,t=BTYPE[b.type];const S=0.30;
    const grp=new THREE.Group();
    const col=side==='S'?0x9a2d2a:0xc2a068;
    const body=new THREE.Mesh(new THREE.BoxGeometry(S,S,0.13),new THREE.MeshStandardMaterial({color:col,roughness:0.65}));
    body.position.y=S/2;body.castShadow=true;body.receiveShadow=true;grp.add(body);
    const idx=parseInt(b.id.slice(1));
    // adhesivo delantero
    const st=new THREE.Mesh(new THREE.PlaneGeometry(S*0.92,S*0.92),new THREE.MeshStandardMaterial({map:this.tex_(this.blockTexName(b,this.drafIdx(b))),roughness:0.6}));
    st.position.set(0,S/2,0.066);grp.add(st);grp.userData={body,st,S};
    const back=new THREE.Mesh(new THREE.PlaneGeometry(S*0.92,S*0.92),new THREE.MeshStandardMaterial({color:side==='S'?0x7e2220:0xa8864f,roughness:0.8}));
    back.rotation.y=Math.PI;back.position.set(0,S/2,-0.066);grp.add(back);
    grp.userData.blockId=b.id;body.userData.blockId=b.id;st.userData.blockId=b.id;
    this.scene.add(grp);this.meshes[b.id]=grp;return grp;
  }
  drafIdx(b){if(b.type!=='draf')return 0;if(!this._draf)this._draf=[];if(!this._draf.includes(b.id))this._draf.push(b.id);return this._draf.indexOf(b.id)}
  angleFor(b){
    let k=b.type;if(k==='draf'&&this.drafIdx(b)>=11)k='draf2';
    const e=EDGES[k];if(!e)return 0;const edge=e[b.orient]||e.mob;return ROT[edge]||0;
  }
  sync(g,viewSide){
    this.viewSide=viewSide;const byArea={};
    for(const b of Object.values(g.blocks)){
      if(!AREA[b.loc]){const m=this.meshes[b.id];if(m)m.visible=false;continue}
      (byArea[b.loc]=byArea[b.loc]||[]).push(b);
    }
    const now=performance.now();if(!this.newG){this.newG=new THREE.Group();this.scene.add(this.newG)}
    const MIND=0.46;this.stacks={};
    for(const [a,bs] of Object.entries(byArea)){
      // el orden de colocación NO puede depender del número de identificación (está correlacionado con el tipo de bloque): se usa el orden de llegada al área, que es público
      const ord={};g.at[a].forEach((id,i)=>ord[id]=i);bs.sort((x,y)=>(x.side===y.side?0:(x.side==='S'?-1:1))||ord[x.id]-ord[y.id]);
      // bloques rivales ocultos: un solo bloque con ×N (los demás se esconden bajo él)
      const eh=bs.filter(b=>b.side!==viewSide&&!this.shown.has(b.id));
      const hidden=new Set(eh.length>=2?eh.slice(1).map(b=>b.id):[]);
      const list=bs.filter(b=>!hidden.has(b.id));
      const box=g.hold&&g.hold[a];
      const pts=list.map((b,i)=>this.slotPos(a,i,list.length,box));
      if(!box)for(let it=0;it<30;it++){let mv=false;
        for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){let dx=pts[j].x-pts[i].x,dz=pts[j].z-pts[i].z;let d=Math.hypot(dx,dz);
          if(d<MIND){if(d<1e-4){dx=Math.cos(i*2.1+j);dz=Math.sin(i*2.1+j);d=1}const p=(MIND-Math.hypot(pts[j].x-pts[i].x,pts[j].z-pts[i].z))/2+0.001;dx/=d;dz/=d;pts[i].x-=dx*p;pts[i].z-=dz*p;pts[j].x+=dx*p;pts[j].z+=dz*p;mv=true}}
        if(!mv)break}
      const posOf={};
      list.forEach((b,i)=>{posOf[b.id]=pts[i];const {x,z}=pts[i];
        let m=this.meshes[b.id]||this.makeBlock(b);m.visible=!this.hideTok;
        m.userData.target={x,z};
        const own=b.side===viewSide;const show=own||this.shown.has(b.id);
        m.userData.st.visible=show;
        m.userData.flip=show?0:Math.PI;
        m.userData.st.rotation.z=this.angleFor(b);
        m.rotation.y=show?0:Math.PI;
        if(!m.userData.placed){m.position.set(x,0,z);m.userData.placed=true}
      });
      for(const b of bs)if(hidden.has(b.id)){const m=this.meshes[b.id]||this.makeBlock(b);const r=posOf[eh[0].id];m.visible=false;m.userData.target={x:r.x,z:r.z};m.position.set(r.x,0,r.z);m.userData.placed=true;m.userData.st.visible=false}
      if(eh.length>=2)this.stacks[a]={n:eh.length,pos:posOf[eh[0].id]};
    }
    // marca de «nuevo» para fichas que acaban de entrar en el mapa
    const seen=this._seen;
    for(const b of Object.values(g.blocks)){const m=this.meshes[b.id];if(!m)continue;const inMap=!!AREA[b.loc];
      if(inMap&&!m.userData.wasIn&&seen){const p=m.userData.target||this.areaPos[b.loc];this.addNew(p.x,p.z)}
      m.userData.wasIn=inMap}
    this._seen=true;
    for(const m of Object.values(this.meshes)){const bb=g.blocks[m.userData.blockId];if(bb&&!AREA[bb.loc])m.userData.wasIn=false}
    this.syncTracks(g);
    if(!this.cntGroup){this.cntGroup=new THREE.Group();this.scene.add(this.cntGroup)}
    for(const c of [...this.cntGroup.children]){this.cntGroup.remove(c);if(c.material.map)c.material.map.dispose();c.material.dispose()}
    this.cntGroup.visible=!this.hideTok;
    for(const [a,st] of Object.entries(this.stacks)){const p=st.pos;
      const cv=document.createElement('canvas');cv.width=cv.height=96;const x=cv.getContext('2d');x.fillStyle='#000d';x.beginPath();x.arc(48,48,44,0,7);x.fill();x.strokeStyle='#ffd24a';x.lineWidth=6;x.stroke();
      x.fillStyle='#fff';x.font='bold 50px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('×'+st.n,48,52);
      const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));
      sp.scale.set(0.4,0.4,1);sp.position.set(p.x+0.17,0.5,p.z-0.17);sp.renderOrder=10;sp.userData.cnt=true;this.cntGroup.add(sp)}
    // marcadores de desbordamiento (2.3.5): en el área, del color del bando que usa la caja
    for(const c of [...this.ovGroup.children])this.ovGroup.remove(c);
    for(const [a,bx] of Object.entries(g.hold||{})){const bs=byArea[a];if(!bs)continue;
      const ns=bs.filter(b=>b.side==='S').length,ni=bs.length-ns;const side=ns>=ni?'S':'I';
      const c=document.createElement('canvas');c.width=c.height=128;const cx=c.getContext('2d');cx.fillStyle=side==='S'?'#a42a26':'#c2a068';cx.fillRect(0,0,128,128);cx.strokeStyle='#fff';cx.lineWidth=8;cx.strokeRect(4,4,120,120);
      cx.fillStyle=side==='S'?'#fff':'#222';cx.textAlign='center';cx.textBaseline='middle';cx.font='bold 40px sans-serif';cx.fillText('Caja',64,34);cx.font='bold 56px sans-serif';
      const lab={hb_herat:'H',hb_a:'A',hb_b:'B',hb_c:'C',hb_kabul:'K',hb_kandahar:'D'}[bx];cx.fillText(lab,64,92);
      const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
      const m=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.06,0.32),[0,1,2,3,4,5].map(i=>new THREE.MeshStandardMaterial(i===2?{map:t,roughness:0.6}:{color:side==='S'?0x7e2220:0xa8864f})));
      const p=this.areaPos[a];m.position.set(p.x,0.05,p.z);m.castShadow=true;m.userData.area=a;this.ovGroup.add(m)}
    // devastación
    for(const c of [...this.devGroup.children])this.devGroup.remove(c);
    for(const [a,v] of Object.entries(g.dev)){if(!v)continue;
      const p=this.areaPos[a];const m=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.05,24),new THREE.MeshStandardMaterial({map:this.tex_('ui/devastation.png'),roughness:0.7}));
      m.position.set(p.x-0.5,0.03,p.z-0.35);m.castShadow=true;this.devGroup.add(m)}
  }
  addNew(x,z){
    const col=this.cb?0x56b4e9:0x6dff9c;
    const mk=(r0,r1,op)=>{const m=new THREE.Mesh(new THREE.RingGeometry(r0,r1,40),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:op,side:THREE.DoubleSide,depthWrite:false,depthTest:false}));m.rotation.x=-Math.PI/2;m.position.set(x,0.1,z);m.renderOrder=9;return m};
    const g=new THREE.Group();g.add(mk(0.26,0.32,0.95));g.userData={until:performance.now()+9000,t0:performance.now(),nw:1};this.newG.add(g)}
  setSel(a){
    if(this.selG){this.scene.remove(this.selG);this.selG=null}
    if(!a||!this.areaPos[a])return;const p=this.areaPos[a];
    const m=new THREE.Mesh(new THREE.RingGeometry(0.36,0.42,48),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.95,side:THREE.DoubleSide,depthWrite:false,depthTest:false}));
    m.rotation.x=-Math.PI/2;m.position.set(p.x,0.11,p.z);m.renderOrder=9;m.userData.selring=true;this.selG=m;this.scene.add(m)}
  highlight(areas,strong){
    for(const m of this.hl)this.scene.remove(m);this.hl=[];
    for(const a of areas){if(!this.geo[a])continue;
      const col=strong?(this.cb?0xf0e442:0xffd24a):(this.cb?0x56b4e9:0x58e0ff);
      const m=new THREE.Mesh(this.geo[a],new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.4,side:THREE.DoubleSide,depthWrite:false}));
      m.rotation.x=-Math.PI/2;m.position.set(0,0.04,0);m.userData.pulse=true;this.scene.add(m);this.hl.push(m);
      const pts=AREA[a].poly.map(([px,py])=>new THREE.Vector3(wx(px),0.05,wz(py)));pts.push(pts[0].clone());
      const ln=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:col,linewidth:2}));
      ln.userData.pulse=false;this.scene.add(ln);this.hl.push(ln)}
  }
  setTokensHidden(h){this.hideTok=!!h;this.ovGroup.visible=!h;this.devGroup.visible=!h;if(this.cntGroup)this.cntGroup.visible=!h;
    if(h){for(const m of Object.values(this.meshes))m.visible=false}else if(this.lastGame)this.sync(this.lastGame,this.viewSide)}
  // ---- huellas del turno del rival: flechas por donde pasó, anillos en destinos/combates, fichas brillantes ----
  clearTrail(){if(this.trailG){this.scene.remove(this.trailG);this.trailG=null}
    for(const m of Object.values(this.meshes)){m.userData.glow=0;if(m.userData.body){m.userData.body.material.emissive.setHex(0);m.userData.st.material.emissive.setHex(0)}}}
  showTrail({moves=[],fights=[],acts=[],glow=[]}){
    this.clearTrail();const G=this.trailG=new THREE.Group();this.scene.add(G);
    const ring=(a,col,r=0.45)=>{const p=this.areaPos[a];if(!p)return;const m=new THREE.Mesh(new THREE.RingGeometry(r,r+0.08,48),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.9,side:THREE.DoubleSide,depthWrite:false}));
      m.rotation.x=-Math.PI/2;m.position.set(p.x,0.09,p.z);m.userData.ring=true;G.add(m)};
    const C1=this.cb?{act:0xcc79a7,mv:0x0072b2,fi:0xd55e00,mv2:0x56b4e9}:{act:0x66e0ff,mv:0xffd24a,fi:0xff4a3a,mv2:0xffe27a};
    for(const a of acts)ring(a,C1.act,0.38);
    for(const mv of moves){
      const P=mv.path.map(a=>this.areaPos[a]).filter(Boolean);if(P.length<2)continue;
      ring(mv.path[0],0xffffff,0.3);ring(mv.path[mv.path.length-1],C1.mv,0.5);
      for(let i=0;i<P.length-1;i++){
        const A=new THREE.Vector3(P[i].x,0.15,P[i].z),B=new THREE.Vector3(P[i+1].x,0.15,P[i+1].z);const d=A.distanceTo(B);
        const C=A.clone().lerp(B,0.5);C.y=0.25+Math.min(1.2,d*0.22);
        const cv=new THREE.QuadraticBezierCurve3(A,C,B);const pts=cv.getPoints(24);
        const ln=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:C1.mv}));G.add(ln);
        const tube=new THREE.Mesh(new THREE.TubeGeometry(cv,24,0.028,6,false),new THREE.MeshBasicMaterial({color:C1.mv,transparent:true,opacity:0.85,depthWrite:false}));G.add(tube);
        if(i===P.length-2){const dir=pts[pts.length-1].clone().sub(pts[pts.length-3]).normalize();
          const cone=new THREE.Mesh(new THREE.ConeGeometry(0.12,0.3,14),new THREE.MeshBasicMaterial({color:C1.mv2}));cone.position.copy(B).addScaledVector(dir,-0.12);cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);G.add(cone)}
      }
    }
    for(const a of fights)ring(a,C1.fi,0.58);
    for(const id of glow){const m=this.meshes[id];if(m)m.userData.glow=1}
  }
  pick(e){
    const rc=new THREE.Raycaster();const rect=this.r.domElement.getBoundingClientRect();
    const v=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);rc.setFromCamera(v,this.cam);
    // bloques primero
    const objs=[];for(const m of Object.values(this.meshes))if(m.visible)objs.push(m.userData.body);
    const hb=rc.intersectObjects(objs,false)[0];
    const ha=rc.intersectObjects(this.hit,false)[0];
    let area=null,block=null;
    if(hb){block=hb.object.userData.blockId;const id=block;const bb=this.lastGame&&this.lastGame.blocks[id];if(bb)area=bb.loc}
    if(!area&&ha)area=ha.object.userData.area;
    if(!area){const hx=rc.intersectObjects(this.boxHit,false)[0];if(hx&&this.lastGame){const bx=hx.object.userData.box;area=Object.keys(this.lastGame.hold||{}).find(k=>this.lastGame.hold[k]===bx)||null}}
    if(this.onTap&&area)this.onTap(area,block);
  }
  tick(){
    const nw=performance.now();const dt=Math.min(0.05,(nw-this.last)/1000);this.last=nw;const t=performance.now()/1000;
    const cd=this.cam.position.distanceTo(this.controls.target);const bsc=Math.max(1,Math.min(1.45,0.72+cd*0.05));
    for(const m of Object.values(this.meshes)){const T=m.userData.target;if(!T||!m.visible)continue;m.scale.setScalar(bsc);
      const k=1-Math.pow(0.004,dt);const dx=T.x-m.position.x,dz=T.z-m.position.z;m.position.x+=dx*k;m.position.z+=dz*k;
      const dist=Math.hypot(dx,dz);m.position.y=dist<0.01?0:Math.min(0.55,dist*0.22);   // la ficha se levanta y se desliza hasta su sitio
      if(m.userData.glow){const q=0.28+0.28*Math.sin(t*4.5);m.userData.body.material.emissive.setRGB(q,q*0.75,0);m.userData.st.material.emissive.setRGB(q*0.6,q*0.45,0)}}
    if(this.selG){const q=0.5+0.5*Math.sin(t*6);this.selG.scale.setScalar(1+0.25*q);this.selG.material.opacity=0.5+0.45*q}
    if(this.newG)for(const g of [...this.newG.children]){const u=g.userData;if(nw>u.until){this.newG.remove(g);continue}
      const k=((nw-u.t0)/1000)%1.2/1.2;g.children.forEach((c,i)=>{c.scale.setScalar(1+k*2.2);c.material.opacity=Math.max(0,0.95*(1-k))});
      const rem=(u.until-nw)/9000;if(rem<0.25)g.children.forEach(c=>c.material.opacity*=rem*4)}
    for(const h of this.hl)if(h.userData.pulse)h.material.opacity=0.25+0.25*Math.sin(t*5);
    if(this.trailG)for(const c of this.trailG.children)if(c.userData.ring){const q=0.5+0.5*Math.sin(t*4);c.material.opacity=0.45+0.5*q;c.scale.setScalar(1+0.08*q)}
    for(let i=this.anims.length-1;i>=0;i--){const a=this.anims[i];
      if(a.k==='fly'){a.t+=dt/a.dur;const f=Math.min(1,a.t);const e=f*f*(3-2*f);const L=(x,y)=>x+(y-x)*e;const F=a.from,T=a.to;
        const tx=L(F.tx,T.tx),ty=L(F.ty,T.ty),tz=L(F.tz,T.tz);this.controls.target.set(tx,ty,tz);this.cam.position.set(tx+L(F.ox,T.ox),ty+L(F.oy,T.oy),tz+L(F.oz,T.oz));if(f>=1)this.anims.splice(i,1);continue}
      a.t+=dt*3;const f=Math.min(1,a.t);const e=f*(2-f);
      const prev=a.done||0;const df=e-prev;a.done=e;this.controls.target.x+=a.dx*df;this.controls.target.z+=a.dz*df;this.cam.position.x+=a.dx*df;this.cam.position.z+=a.dz*df;if(f>=1)this.anims.splice(i,1)}
    this.controls.update();if(this.saver&&nw-(this._lr||0)<32)return;this._lr=nw;if(!window.__noRender)this.r.render(this.scene,this.cam);
  }
}

// Carátula del menú: fichas del propio juego (adhesivos del módulo) girando sobre el tablero, en una plataforma con borde dorado.
import * as THREE from 'three';
let cur=null;
export function mountCover(el,url,small=false){
  if(cur){cur.dispose();cur=null}
  const w=()=>Math.max(160,el.clientWidth),h=()=>Math.max(120,el.clientHeight);
  const r=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});r.setPixelRatio(Math.min(devicePixelRatio||1,2));r.setSize(w(),h());el.appendChild(r.domElement);
  r.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%';
  const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(34,w()/h(),0.1,50);
  sc.add(new THREE.HemisphereLight(0xffe2b0,0x3a2a40,1.05));
  const d=new THREE.DirectionalLight(0xffb060,1.5);d.position.set(3,5,3);sc.add(d);
  const bl=new THREE.DirectionalLight(0x7090ff,0.5);bl.position.set(-4,2,-3);sc.add(bl);
  const L=new THREE.TextureLoader(),tex=n=>{const t=L.load(url(n));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t};
  const g=new THREE.Group();sc.add(g);
  const plat=new THREE.Mesh(new THREE.CylinderGeometry(2.3,2.4,0.14,64),new THREE.MeshStandardMaterial({color:0x2a2018,roughness:.8}));plat.position.y=-0.08;g.add(plat);
  const top=new THREE.Mesh(new THREE.CircleGeometry(2.22,64),new THREE.MeshStandardMaterial({map:tex('board.jpg'),roughness:.9}));top.rotation.x=-Math.PI/2;top.position.y=0.002;g.add(top);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(2.3,0.045,12,96),new THREE.MeshStandardMaterial({color:0xe8c46a,metalness:.6,roughness:.35}));rim.rotation.x=Math.PI/2;rim.position.y=0.0;g.add(rim);
  const kinds=[['spz','S'],['arm','S'],['inf','S'],['lash','I'],['shi','I'],['sun','I'],['art','S'],['draf','I']];
  const blocks=[];
  kinds.forEach(([k,side],i)=>{const a=i/kinds.length*Math.PI*2,R=1.45,S=0.8;
    const grp=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(S,S,0.34),new THREE.MeshStandardMaterial({color:side==='S'?0x9a2d2a:0xc2a068,roughness:.6}));body.position.y=S/2;grp.add(body);
    const st=new THREE.Mesh(new THREE.PlaneGeometry(S*0.92,S*0.92),new THREE.MeshStandardMaterial({map:tex('tiles/'+k+'.jpg'),roughness:.55}));st.position.set(0,S/2,0.171);grp.add(st);
    grp.position.set(Math.sin(a)*R,0,Math.cos(a)*R);grp.rotation.y=a;grp.userData.ph=i;g.add(grp);blocks.push(grp)});
  const fit=()=>{const W=w(),H=h();r.setSize(W,H);cam.aspect=W/H;const far=W/H<1.4?9.2:7.2;cam.position.set(0,small?3.6:4.2,far);cam.lookAt(0,small?0.6:0.5,0);cam.updateProjectionMatrix()};
  fit();let raf=0,alive=true,t0=performance.now();
  const loop=t=>{if(!alive)return;if(!el.isConnected){api.dispose();return}
    const s=(t-t0)/1000;g.rotation.y=s*0.28;blocks.forEach(b=>{b.position.y=0.04*Math.sin(s*1.3+b.userData.ph)});
    r.render(sc,cam);raf=requestAnimationFrame(loop)};
  const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(fit):null;if(ro)ro.observe(el);
  const api={dispose(){if(!alive)return;alive=false;cancelAnimationFrame(raf);if(ro)ro.disconnect();sc.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){[].concat(o.material).forEach(m=>{if(m.map)m.map.dispose();m.dispose()})}});r.dispose();if(r.domElement.parentNode)r.domElement.remove()}};
  cur=api;raf=requestAnimationFrame(loop);return api}

// Auditoría estática de datos contra el reglamento impreso (pág. 2-3: pegatinas y cartas estándar) y el mapa (2.3, 2.3.1, 7.0).
const m=require('./lib.js');const {BTYPE,AREA,ADJ,AREAS}=m;let bad=0;const say=(ok,msg)=>{if(!ok){bad++;console.log('FALLO',msg)}};
// pegatinas: tipo -> [cantidad, {orientación:impacto}]  (Mob/Fort/Fire/Amb/Dis impresos; Amb de muyahidín 2(3) y Lashkar 1+ se tratan aparte)
const ST={draf:[14,{mob:2,fort:3,dis:1}],inf:[9,{mob:2,fort:4,fire:2,dis:1}],arm:[5,{mob:3,fort:5,fire:3,dis:1}],spz:[1,{mob:2,fire:3,amb:4,dis:1}],
 srum:[1,null],shi:[7,{mob:2,fort:4,amb:2,dis:1}],sun:[7,{mob:2,fort:4,amb:2,dis:1}],lash:[11,{mob:1,fort:2,amb:1,dis:1}],art:[4,{mob:3,fire:2,dis:1}],war:[1,null],irum:[3,null]};
for(const [t,[n,o]] of Object.entries(ST)){const B=BTYPE[t];say(!!B,'tipo '+t);if(!B)continue;say(B.n===n,`${t}: cantidad ${B.n} impresa ${n}`);
  if(o){const a=JSON.stringify(Object.entries(B.or).sort()),b=JSON.stringify(Object.entries(o).sort());say(a===b,`${t}: valores ${a} impresos ${b}`)}}
say(Object.keys(BTYPE).length===Object.keys(ST).length,'tipos de bloque extra o ausentes');
say(Object.values(BTYPE).filter(b=>b.side==='S').reduce((s,b)=>s+b.n,0)===30,'bloques soviéticos ≠ 30');
say(Object.values(BTYPE).filter(b=>b.side==='I').reduce((s,b)=>s+b.n,0)===33,'bloques insurgentes ≠ 33');
// mapa
const kinds={};AREAS.forEach(a=>kinds[AREA[a].kind]=(kinds[AREA[a].kind]||0)+1);
say(kinds.city===3,'ciudades '+kinds.city);say(kinds.town===10,'pueblos '+kinds.town);say(kinds.iran===1&&kinds.pak===2&&kinds.hq===1,'Irán/Pakistán/sede');
for(const a of AREAS)for(const [b,t] of Object.entries(ADJ[a]))say(ADJ[b]&&ADJ[b][a]===t,`adyacencia asimétrica ${a}-${b}`);
const imp=[];for(const a of AREAS)for(const [b,t] of Object.entries(ADJ[a]))if(t==='impassable'&&a<b)imp.push(a+'-'+b);
say(imp.length===4,'fronteras infranqueables '+imp);
// 7.0: Irán, Pakistán y las SSR no son adyacentes entre sí
const foreign=a=>['iran','pak','ssr'].includes(AREA[a].kind);
for(const a of AREAS)for(const [b,t] of Object.entries(ADJ[a]))if(foreign(a)&&foreign(b)&&AREA[a].kind!=='ssr'&&t!=='impassable')say(false,`áreas extranjeras adyacentes sin frontera infranqueable: ${a}-${b}`);
console.log(bad?('FALLOS: '+bad):'datos OK: bloques, cantidades, valores, mazos y mapa coherentes');process.exit(bad?1:0);

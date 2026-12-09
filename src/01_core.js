// ===== Bear Trap — núcleo: datos, estado, utilidades =====
const S='S', I='I';
const other=s=>s==='S'?'I':'S';
// Tipos de bloque. or = valor de impacto por orientación (mob fort fire amb dis). amb: 'L' = Lashkar 1+, 'M' = muyahidín 2(3)
const BTYPE={
  draf:{side:S,name:'DRAF',or:{mob:2,fort:3,dis:1},n:14,card:'DRAF',img:'draf'},
  inf:{side:S,name:'Infantería soviética',or:{mob:2,fort:4,fire:2,dis:1},n:9,card:'INF',img:'inf'},
  arm:{side:S,name:'Blindados soviéticos',or:{mob:3,fort:5,fire:3,dis:1},n:5,card:'ARM',img:'arm'},
  spz:{side:S,name:'Spetsnaz',or:{mob:2,fire:3,amb:4,dis:1},n:1,card:null,img:'spz'},
  srum:{side:S,name:'Rumores soviéticos',or:{mob:0},n:1,card:null,img:'srum',rumor:true},
  lash:{side:I,name:'Lashkar',or:{mob:1,fort:2,amb:1,dis:1},n:11,card:'LASH',img:'lash'},
  sun:{side:I,name:'Muyahidín suníes',or:{mob:2,fort:4,amb:2,dis:1},n:7,card:'SUN',img:'sun',muj:true},
  shi:{side:I,name:'Muyahidín chiíes',or:{mob:2,fort:4,amb:2,dis:1},n:7,card:'SHI',img:'shi',muj:true},
  art:{side:I,name:'Artillería capturada',or:{mob:3,fire:2,dis:1},n:4,card:null,img:'art'},
  war:{side:I,name:'Fortaleza del señor de la guerra',or:{mob:1},n:1,card:null,img:'war',fixed:true},
  irum:{side:I,name:'Rumores insurgentes',or:{mob:0},n:3,card:null,img:'irum',rumor:true},
};
const ORI_NAME={mob:'Movilizado',fort:'Fortificado',fire:'Apoyo de fuego',amb:'Emboscada',dis:'Desordenado'};
const SOV_STRAT=['landmines','airstrikes','spetsnaz','pnr','russian','hearts','normative','ebp'];
const INS_STRAT=['cia','media','iran','pakistan','warlords','warriors','lion','identity'];
const SOV_START=['airstrikes','spetsnaz','normative','hearts'];
const INS_START=['lion','warriors','identity','warlords'];
const STRAT_NAME={landmines:'Minas terrestres',airstrikes:'Ataques aéreos soviéticos',spetsnaz:'Spetsnaz',pnr:'Política de Reconciliación Nacional',
 russian:'Determinación rusa',hearts:'Corazones y mentes',normative:'Fuego normativo',ebp:'Patrullas fronterizas reforzadas',
 cia:'Intervención de la CIA',media:'Medios occidentales',iran:'Campos de entrenamiento iraníes',pakistan:'Campos de entrenamiento paquistaníes',
 warlords:'Señores de la guerra tribales insurgentes',warriors:'Guerreros de Dios',lion:'El León del Panjshir',identity:'La identidad afgana',
 DRAF:'Fuerzas DRA',INF:'Infantería soviética',ARM:'Blindados soviéticos',KHAD:'KhAD',LASH:'Fuerzas Lashkar',SUN:'Muyahidín suníes',SHI:'Muyahidín chiíes',DEFECT:'Desertores'};
const STRAT_SIDE={};SOV_STRAT.forEach(k=>STRAT_SIDE[k]=S);INS_STRAT.forEach(k=>STRAT_SIDE[k]=I);
const isStrat=k=>k in STRAT_SIDE;

// PRNG determinista (mulberry32)
function makeRng(seed){let a=seed>>>0;const f=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};f.state=()=>a;f.set=v=>{a=v|0};return f}
function shuffle(arr,rng){for(let i=arr.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}return arr}

// Mapa
const AREA={},ADJ={};
MAP_DATA.areas.forEach(a=>{AREA[a.id]=a;ADJ[a.id]={}});
MAP_DATA.edges.forEach(([a,b,t])=>{ADJ[a][b]=t;ADJ[b][a]=t});
const AREAS=MAP_DATA.areas.map(a=>a.id);
const TRACKS=MAP_DATA.tracks;
const BOXES={};MAP_DATA.boxes.forEach(b=>{BOXES[b.id]=b});const BOXIDS=MAP_DATA.boxes.map(b=>b.id);
const isAfg=id=>AREA[id].country==='AF';
const isSSR=id=>AREA[id].kind==='ssr';
const isUSSR=id=>AREA[id].kind==='ssr'||AREA[id].kind==='hq';
const isCity=id=>AREA[id].kind==='city';
const isTownKind=id=>AREA[id].kind==='town';
const isPak=id=>AREA[id].kind==='pak';
const isIran=id=>AREA[id].kind==='iran';
const CITIES=['herat','kandahar','kabul'];
const SSRS=['ssr_west','ssr_east','ssr_uzbek','ssr_tajik'];
const TOWNS=AREAS.filter(isTownKind);
const HWAREAS=new Set(MAP_DATA.highway_path);
const HW_PATH=MAP_DATA.highway_path;

// Tipo de frontera visto por un bando (frontera entre SSR: autopista sólo para soviéticos)
function borderType(a,b,side){
  const t=ADJ[a][b];if(!t)return null;
  if(isSSR(a)&&isSSR(b))return side===S?'highway':'local';
  return t;
}
const isIntl=(a,b)=>isAfg(a)!==isAfg(b);
function canHold(side,area){
  const k=AREA[area].kind;
  if(side===S){return !(k==='iran'||k==='pak')}
  return k!=='hq';
}

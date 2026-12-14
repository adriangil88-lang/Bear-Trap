// ===== IA de Bear Trap: política softmax + aprendizaje por refuerzo (REINFORCE) =====
// Toda decisión opcional se decide muestreando de una política aprendida (peso por característica);
// no hay jugadas fijas. Los niveles cambian temperatura, peso del conocimiento previo y ruido.
const LEVELS={
  easy:  {T:1.6,prior:0.35,eps:0.18,lr:0.02,sigma:0.5,name:'Fácil'},
  medium:{T:0.8,prior:0.8, eps:0.05,lr:0.03,sigma:0.3,name:'Medio'},
  hard:  {T:0.5,prior:1.0,eps:0.02,lr:0.03,sigma:0.25,name:'Difícil'},
};
class Brain{
  constructor(w){this.w=w||{};this.n=0}
  get(k){return this.w[k]||0}
  cnt(kind){return this.w['#n:'+kind]||0}
  bump(kind){this.w['#n:'+kind]=(this.w['#n:'+kind]||0)+1}
  export(){return JSON.stringify(this.w)}
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function ctxVec(g,side){
  const hs=g.hand[side].length;
  return [1,hs/8,g.geneva/7,(g.fatigue-g.control)/9,Math.min(g.deck[side].length,20)/20];
}
// valor estratégico de un área para un bando
function areaValue(g,side,a){
  const k=AREA[a].kind;let v=0;
  if(side===S){
    if(k==='city')v+=2.5;if(HWAREAS.has(a))v+=1.2;if(k==='ssr')v+=0.8;
    if(g.controlOf(a)===I&&HWAREAS.has(a))v+=1.5;      // recuperar la autopista
    if(k==='town'&&HWAREAS.has(a)&&!g.blocksIn(a,S).length)v+=1.5; // guarnecer el pueblo de la autopista
    if((k==='ssr'||k==='city')&&g.blocksIn(a,I).length)v+=2.5; // desalojar insurgentes de la URSS / ciudades (Fatiga en Ginebra)
  }else{
    if(a==='kabul')v+=3;else if(k==='city')v+=1.8;
    if(HWAREAS.has(a)&&!isUSSR(a))v+=1.5;               // cortar la autopista
    if(k==='town'&&!g.dev[a])v+=0.5;
    if(isSSR(a))v+=0.3;
  }
  return v;
}
function garrisonPen(g,side,a){ // los soviéticos no deben vaciar la URSS: Fatiga en Ginebra por insurgentes allí
  if(side!==S)return 0;
  let need=0;for(const n of nbList(a))if(isSSR(n)&&g.blocksIn(n,I).length)need++;
  if(AREA[a].kind==='hq')return -Math.min(2.4,1.2*need);
  if(!isSSR(a))return 0;
  return (myCount(g,S,a)<=2?1.6:0)-Math.min(1.5,0.8*need)}
function enemyCount(g,side,a){return g.at[a].reduce((n,i)=>n+(g.blocks[i].side!==side?1:0),0)}
function myCount(g,side,a){return g.at[a].reduce((n,i)=>n+(g.blocks[i].side===side?1:0),0)}
function nbList(a){return Object.entries(ADJ[a]).filter(([n,t])=>t!=='impassable').map(([n])=>n)}
function threat(g,side,a){ // enemigos adyacentes (recuento visible)
  let t=0;for(const n of nbList(a))t+=enemyCount(g,side,n);return t;
}
function commitCap(g,side,blocks){
  const used=new Set();let n=0,pw=0;
  const bs=blocks.slice().sort((a,b)=>(BTYPE[b.type].or.mob||0)-(BTYPE[a.type].or.mob||0));
  for(const b of bs){
    const ks=g.cardKindsFor(b);const c=g.hand[side].find(c=>ks.includes(c.k)&&!used.has(c));
    if(c){used.add(c);n++;pw+=BTYPE[b.type].or.mob||1}
  }
  return {n,pw};
}
function groupPower(g,ids){return ids.reduce((s,i)=>{const b=g.blocks[i];return s+(BTYPE[b.type].or.mob||1)},0)}

// ---------- conocimiento previo (heurísticas) ----------

// Probabilidad de que el rival tenga en la mano una carta capaz de comprometer el bloque (8.4), usando SOLO información pública:
// composición fija del mazo básico, cartas ya descartadas/jugadas/retiradas (públicas, 2.2) y tamaños de su mano y mazo.
const BASIC_N={DRAF:15,INF:10,ARM:7,KHAD:1,LASH:12,SUN:8,SHI:8,DEFECT:3};
function pOppHasCard(g,side,b){
  const en=other(side),ks=g.cardKindsFor(b);
  let m=0;for(const k of ks){let seen=0;for(const z of ['disc','cdisc'])for(const c of g[z][en])if(c.k===k)seen++;for(const c of g.box[en])if((typeof c==='string'?c:c.k)===k)seen++;m+=Math.max(0,BASIC_N[k]-seen)}
  const h=g.hand[en].length,u=g.hand[en].length+g.deck[en].length;
  if(h<=0||m<=0)return 0;if(u<=m||h>u-m)return 1;
  let pn=1;for(let i=0;i<h;i++)pn*=(u-m-i)/(u-i);
  return 1-pn;
}
function priors(g,side,req){
  const {kind,options:O,ctx}=req;const n=O.length;const r=new Array(n).fill(0);
  const hs=g.hand[side].length;
  const conn=g.highwayConnected();
  switch(kind){
    case 'startpair':case 'startcard':O.forEach((o,i)=>{r[i]=({airstrikes:0.4,spetsnaz:0.2,normative:0.3,hearts:0.1,warriors:0.4,lion:0.3,warlords:0.2,identity:0.1})[o.k]||0});break;
    case 'setupplace':O.forEach((o,i)=>{const a=o.area;r[i]=(HWAREAS.has(a)?-9:0)+areaValue(g,I,a)*0.2+(ctx.what.includes('Fortaleza')&&isTownKind(a)?-3:0)});break;
    case 'turntype':O.forEach((o,i)=>{
      if(o.k==='resupply')r[i]=(hs<=3?1.6:hs<=5?0.4:-0.8)+(side===S&&g.pool(S,['draf']).length&&CITIES.some(c=>g.controlOf(c)===S)?0.5:0)+(side===I&&g.pool(I,['lash']).length>=4?0.8:0);
      else if(o.k==='strategy')r[i]=0.2+(hs>=5?0.2:0);
      else r[i]=(hs>=2?0.6:0.1);
    });break;
    case 'rs_draw':O.forEach((o,i)=>{const d=g.deck[side].length;const trig=o.n>d;
      let v=o.n*0.25;
      if(trig){v+=(side===S?(conn?1.8:-1.2):(conn?-1.4:1.4))+(g.geneva>=5?(side===S?(g.control>=g.fatigue?0.8:-0.8):(g.fatigue>=g.control?0.8:-0.8)):0)}
      r[i]=v});break;
    case 'combat_draw':O.forEach((o,i)=>{const d=g.deck[side].length;const trig=o.n>d;let v=o.n*0.5;if(trig)v+=(side===S?(conn?1.5:-1.5):(conn?-1.5:1.0));r[i]=v});break;
    case 'rs_place':O.forEach((o,i)=>{r[i]=o.k==='lash'?1.2:o.k==='muj'?0.9:(-0.5)});break;
    case 'rs_draf':O.forEach((o,i)=>{r[i]=o.k==='place'?0.8:0});break;
    case 'train_place':O.forEach((o,i)=>{r[i]=areaValue(g,I,o.area)*0.3});break;
    case 'rs_town':O.forEach((o,i)=>{if(o.k==='skip')r[i]=-0.5;else{const t=o.area;const sov=g.blocksIn(t,S).length;r[i]=sov?(sov===1?0.4:-1):0.7+(HWAREAS.has(t)?0.3:0)}});break;
    case 'rs_muj_area':O.forEach((o,i)=>{r[i]=areaValue(g,I,o.area)*0.4+myCount(g,I,o.area)*0.1-threat(g,I,o.area)*0.1});break;
    case 'strat':O.forEach((o,i)=>{r[i]=o.k==='play'?0.9:-0.6});break;
    case 'strat_new':O.forEach((o,i)=>{r[i]=({airstrikes:.5,normative:.3,spetsnaz:.3,russian:.4,landmines:.4,ebp:.3,pnr:.1,hearts:.2,cia:.4,media:.4,warriors:.4,pakistan:.5,iran:.2,lion:.3,warlords:.3,identity:.3})[o.k]||0});break;
    case 'gen_cards':O.forEach((o,i)=>{r[i]=o.k==='none'?-1:0.5});break;
    case 'gen_warlord':O.forEach((o,i)=>{r[i]=-threat(g,I,o.area)*0.5+(HWAREAS.has(o.area)?-9:0)});break;
    case 'gen_rumor':O.forEach((o,i)=>{r[i]=o.k==='skip'?-0.2:areaValue(g,I,o.area)*0.2});break;
    case 'gen_move_hq':O.forEach((o,i)=>{const b=g.blocks[o.block];r[i]=b.type==='srum'?0.5:b.type==='inf'?0.2:b.type==='arm'?-0.3:0});break;
    case 'acttype':O.forEach((o,i)=>{
      const nact=AREAS.filter(a=>g.activatable(side,a).length).length;
      const need=({urgent:0,essential:1,restricted:1,major:2})[o.k];
      const keep=hs-need;
      r[i]=(({urgent:-0.4,essential:0.5,restricted:0.4,major:Math.min(1,nact/4)})[o.k]||0)+(side===S&&keep<3?-0.9*(3-keep):0)});break;
    case 'act_block':O.forEach((o,i)=>{const b=g.blocks[o.block];r[i]=areaValue(g,side,b.loc)*-0.1+(b.type==='arm'?0.4:0)-garrisonPen(g,side,b.loc)});break;
    case 'act_area':O.forEach((o,i)=>{
      if(o.k==='done'){r[i]=(ctx.chosen.length>=2?0.3:-1);return}
      const a=o.area;const n2=g.activatable(side,a).length;
      r[i]=n2*0.35+threat(g,side,a)*0.15+(side===S&&isCity(a)?-0.5:0)-garrisonPen(g,side,a)});break;
    case 'act_next':O.forEach((o,i)=>{if(o.k==='done'){r[i]=-0.6;return}r[i]=g.activatable(side,o.area).length*0.2+threat(g,side,o.area)*0.2-garrisonPen(g,side,o.area)});break;
    case 'act_group':O.forEach((o,i)=>{
      if(o.k==='done'){r[i]=ctx.chosen.length>=Math.min(3,ctx.chosen.length+1)?0.5+ctx.chosen.length*0.1:-0.5;return}
      const b=o.item;r[i]=(side===S?(b.type==='arm'?0.5:b.type==='inf'?0.3:-0.1):(b.type==='lash'?0.3:0.1))});break;
    case 'act_do':O.forEach((o,i)=>{const a=ctx.area;const tn=Math.min(3,threat(g,side,a));const gp=garrisonPen(g,side,a);r[i]=o.k==='move'?0.8+0.5*tn-(gp>0?gp:0)-(gp<0?gp*1.4:0):o.k==='orient'?0.3:0.0});break;
    case 'act_orient':O.forEach((o,i)=>{
      const b=g.blocks[ctx.block];const a=ctx.area;const th=threat(g,side,a);const x=o.k;let v=0;
      if(side===S){
        if(x==='fort')v=(isCity(a)||th>0)?0.9:(HWAREAS.has(a)?0.7:0.2);
        if(x==='fire')v=(BTYPE[b.type].or.fire&&nbList(a).some(n=>enemyCount(g,S,n)>0&&ADJ[a][n]!=='difficult'))?1.0:-0.2;
        if(x==='amb')v=th>0?0.6:0;
        if(x==='mob')v=0.3;
      }else{
        if(x==='amb')v=th>0?1.1:0.3;
        if(x==='fort')v=th>0?0.5:0.1;
        if(x==='fire')v=nbList(a).some(n=>enemyCount(g,I,n)>0&&ADJ[a][n]!=='difficult')?0.9:-0.3;
        if(x==='mob')v=0.2;
      }
      if(x===b.orient)v-=0.3;r[i]=v});break;
    case 'move_step':{
      const ids=ctx.grp;const pw=groupPower(g,ids);const cur=ctx.path[ctx.path.length-1];
      O.forEach((o,i)=>{
        if(o.k==='stop'){r[i]=-0.2+(HWAREAS.has(cur)&&side===I?0.3:0);return}
        if(o.k==='special'){r[i]=1.0+areaValue(g,S,o.to)*0.3;return}
        const to=o.to;let v=(areaValue(g,side,to)-areaValue(g,side,ctx.origin))*0.5;
        if(side===S&&isCity(ctx.origin)&&ctx.path.length===1){const left=g.blocksIn(ctx.origin,S).length-ids.length;const th=threat(g,S,ctx.origin);v-=(left<2?1.0:0)+(left<1?1.0:0)+(th>0?0.5:0)*(ctx.origin==='kabul'?2:1)}
        if(side===S&&isCity(to)&&g.blocksIn(to,S).length<3)v+=0.7*(to==='kabul'?1.5:1);
        v+=(o.fm?(hs<=3?-1.6:-0.7):0);
        if(o.mode==='overrun'){v+=1.6+0.3*o.def}
        else if(o.mode==='enter'){
          const cap=commitCap(g,side,ids.map(i=>g.blocks[i]));
          const est=o.def*2.0+1;const win=cap.pw-est;
          v+=cap.n===0?-6:(win>=2?0.8:win>=0?0:win>=-2?-1.2:-2.5);
          if(side===I)v+=g.blocksIn(to,S).length===1?0.5:-0.3;
        }else{
          v+=(side===I&&HWAREAS.has(to)&&!isUSSR(to)?0.8:0);
          v-=(threat(g,side,to)>3?0.6:0);
          if(side===S&&HWAREAS.has(to)&&g.controlOf(to)!==S)v+=0.6;
          if(isIntl(cur,to)&&side===I)v+=(isPak(to)||isIran(to))?-1:0.2;
        }
        if(side===I&&isUSSR(to))v+=(isSSR(to)?0.3:-5);
        r[i]=v});break}
    case 'fm_discard':O.forEach((o,i)=>{const c=o.item;r[i]=isStrat(c.k)?-1:(c.k==='KHAD'||c.k==='DEFECT'?-0.6:0.2)});break;
    case 'ovr_art':O.forEach((o,i)=>{r[i]=o.k==='yes'?0.7:0});break;
    case 'react_media':O.forEach((o,i)=>{r[i]=o.k==='play'?1.0:-1});break;
    case 'react_cia':case 'react_cia_air':O.forEach((o,i)=>{r[i]=o.k==='play'?1.2:-1});break;
    case 'react_landmines':O.forEach((o,i)=>{r[i]=o.k==='play'?0.8:-0.3});break;
    case 'react_russian':O.forEach((o,i)=>{r[i]=o.k==='play'?1.0:-0.5});break;
    case 'react_ebp':O.forEach((o,i)=>{r[i]=o.k==='no'?-0.3:0.8});break;
    case 'react_warlords':case 'react_identity':case 'react_identity_c':O.forEach((o,i)=>{r[i]=o.k==='play'?0.7:-0.2});break;
    case 'landmine_elim':case 'cia_elim':O.forEach((o,i)=>{const b=g.blocks[o.block];r[i]=-(BTYPE[b.type].or[b.orient]||0)*0.3+(BTYPE[b.type].rumor?1:0)});break;
    case 'combat_order':O.forEach((o,i)=>{r[i]=areaValue(g,side,o.area)*0.2+(g.blocksIn(o.area,side).length-g.blocksIn(o.area,other(side)).length)*0.2});break;
    case 'combat_commit':{
      const C=ctx.C;const my=C.imp[side],op=C.imp[other(side)];
      O.forEach((o,i)=>{
        if(o.k==='concede'){r[i]=-2;return}
        if(o.k==='pass'){const losing=my<op||(my===op);r[i]=ctx.first?-3:(my===op?-0.5:-0.5)+(g.hand[side].length===0?1:0);return}
        if(o.k==='warriors'||o.k==='spetsnaz'){r[i]=o.k==='warriors'?1.2:0.6;return}
        const b=g.blocks[o.block];let imp=g.impactOf(b,{adjDiff:o.diff});
        r[i]=imp*0.35+(o.how==='free'?0.8:-0.2)+(o.adj?0.2:0)-(b.type==='arm'||b.type==='sun'||b.type==='shi'?0.1:0);
        if(b.orient==='dis')r[i]-=0.2;
      })}break;
    case 'loyalty':O.forEach((o,i)=>{r[i]=o.k==='play'?0.9-0.8*pOppHasCard(g,side,g.blocks[ctx.block]):-0.2});break;
    case 'casualty':O.forEach((o,i)=>{const b=g.blocks[o.block];const v=g.casValue(g.C,b);r[i]=-(BTYPE[b.type].or.mob||1)*0.2-v*0.1+(b.type==='war'?-1.5:0)+(side===S&&(b.type==='arm'||b.type==='inf')?-0.8:0)+(side===I&&b.type==='lash'?0.8:0)});break;
    case 'retreat':O.forEach((o,i)=>{const a=o.area;r[i]=-threat(g,side,a)*0.25+areaValue(g,side,a)*0.2+myCount(g,side,a)*0.2+(side===I&&isTownKind(a)?0.2:0)});break;
    case 'art_lash':O.forEach((o,i)=>{const b=g.blocks[o.block];r[i]=-(BTYPE.lash.or[b.orient]||0)*0.3+(b.orient==='dis'?0.4:0)});break;
    case 'art_swap':O.forEach((o,i)=>{r[i]=o.k==='yes'?1.0:0});break;
    case 'warriors_target':O.forEach((o,i)=>{r[i]=ctx.C?0:0;const b=g.blocks[o.block];r[i]=(g.C?g.C.cimp[o.block]:0)*0.5});break;
    case 'spetsnaz_dest':O.forEach((o,i)=>{r[i]=areaValue(g,S,o.area)*0.2-threat(g,S,o.area)*0.1});break;
    case 'airstrike_target':case 'ebp_target':O.forEach((o,i)=>{const a=o.area;r[i]=enemyCount(g,S,a)*0.8-myCount(g,S,a)*1.5+(g.isTown(a)&&enemyCount(g,S,a)?0.5:0)});break;
    case 'normative_town':O.forEach((o,i)=>{r[i]=0.3});break;
    case 'normative_opt':O.forEach((o,i)=>{r[i]=o.k==='A'?0.4:0.2});break;
    case 'normative_disorder':O.forEach((o,i)=>{if(o.k==='done'){r[i]=-0.5;return}const b=o.item;r[i]=threat(g,I,b.loc)*0.3+(BTYPE[b.type].muj?0.4:0)});break;
    case 'normative_fire':O.forEach((o,i)=>{if(o.k==='done'){r[i]=-0.2;return}const b=o.item;r[i]=nbList(b.loc).some(n=>enemyCount(g,S,n)>0&&ADJ[b.loc][n]!=='difficult')?0.9:-0.4});break;
    case 'spetsnaz_place':O.forEach((o,i)=>{r[i]=areaValue(g,S,o.area)*0.4-threat(g,S,o.area)*0.1});break;
    case 'spetsnaz_orient':O.forEach((o,i)=>{r[i]=o.k==='amb'?0.3:o.k==='fire'?0.4:0});break;
    case 'identity_amb':O.forEach((o,i)=>{if(o.k==='done'){r[i]=-0.3;return}r[i]=threat(g,I,o.item.loc)*0.3+0.3});break;
    case 'identity_orient':O.forEach((o,i)=>{r[i]=o.k==='amb'?0.7:o.k==='fort'?0.3:o.k==='mob'?0.2:0});break;
    case 'hearts_draf':O.forEach((o,i)=>{const c=o.area;r[i]=(g.blocksIn(c,S).length<3?0.5:0)});break;
    case 'russian_orient':O.forEach((o,i)=>{r[i]=o.k==='fort'?0.5:o.k==='mob'?0.3:o.k==='fire'?0.2:0});break;
    case 'russian_opt':O.forEach((o,i)=>{r[i]=o.k==='resup'?(hs<=3?0.8:0.2):(g.highwayConnected()?0.6:0.0)});break;
    case 'pnr_arm':O.forEach((o,i)=>{r[i]=-areaValue(g,S,g.blocks[o.block].loc)*0.2});break;
    case 'pnr_area':O.forEach((o,i)=>{const n=g.blocksIn(o.area,I).length;r[i]=n<2?0:Math.min(n,5)/5});break;  // solo el número de bloques es público: el tipo de cada uno está oculto (2.1)
    case 'pnr_elim':O.forEach((o,i)=>{r[i]=0});break;
    case 'warriors_act':O.forEach((o,i)=>{const b=g.blocks[o.block];r[i]=-(BTYPE[b.type].or.mob||0)*0.3+(g.blocksIn(b.loc,I).length>=3?0:0.2)});break;
    case 'warriors_draf':O.forEach((o,i)=>{r[i]=areaValue(g,S,g.blocks[o.block].loc)*-0.1});break;
    case 'warlords_extra':O.forEach((o,i)=>{r[i]=o.k==='no'?0:0.4});break;
    case 'lion_opt':O.forEach((o,i)=>{r[i]=o.k==='a'?0.6:0.3});break;
    case 'warlord_place':O.forEach((o,i)=>{r[i]=-threat(g,I,o.area)*0.4});break;
    case 'gen_disorder':O.forEach((o,i)=>{r[i]=0});break;
    case 'rs_discard':case 'rs_discard2':case 'act_discard':case 'setupdiscard':case 'rs_draf_disc':case 'rs_muj_disc':case 'rs_lash_disc':case 'lion_discard':case 'normative_discard':{
      O.forEach((o,i)=>{
        if(o.k==='done'){r[i]=kind==='setupdiscard'?(ctx.chosen.length>=3?0.3:-0.2):(kind==='rs_discard2'?(ctx.chosen.length>=1?0.2:0.0):0);return}
        const c=o.item;r[i]=-cardValue(g,side,c,kind)});break}
    default:break;
  }
  return r;
}
function cardValue(g,side,c,kind){
  // valor de conservar una carta (más alto = más valiosa)
  const sc=g.hand[side].filter(x=>x.k===c.k).length;
  let v={DRAF:0.35,INF:0.6,ARM:0.8,KHAD:0.7,LASH:0.3,SUN:0.7,SHI:0.7,DEFECT:0.7}[c.k]??0;
  if(isStrat(c.k)){v=({landmines:.9,airstrikes:1.0,spetsnaz:.8,pnr:.6,russian:.9,hearts:.7,normative:.9,ebp:.8,cia:.9,media:.9,iran:.7,pakistan:.8,warlords:.8,warriors:.9,lion:.8,identity:.8})[c.k]||.7}
  if(sc>=3)v-=0.15*(sc-2);
  if(kind==='act_discard'&&isStrat(c.k))v+=0.3;
  return v;
}
// ---------- características aprendibles ----------
const bin3=n=>n<=0?0:n<=2?1:2;
function stateFeats(g,side,kind,o,req,f){
  // Rasgos de posición: lo que la opción deja en el tablero (para aprender sacrificios, posicionamiento,
  // forzar decisiones del rival, defensa y ataque de objetivos). Todo se aprende; nada está fijado aquí.
  const en=other(side);const add=(k,v)=>{f[kind+':s:'+k]=v};
  const area=o.to||o.area;
  if(area&&AREA[area]){
    const mine=myCount(g,side,area),foe=enemyCount(g,side,area),th=threat(g,side,area);
    add('dest_foe'+bin3(foe),1);add('dest_mine'+bin3(mine),1);add('dest_thr'+bin3(th),1);
    const ctl=g.controlOf(area);add('dest_ctl'+(ctl===side?'me':ctl===en?'foe':'none'),1);
    add('dest_val',areaValue(g,side,area)/3);
    if(AREA[area].kind==='city')add('dest_city'+(ctl===side?'me':'foe'),1);
    if(HWAREAS.has(area))add('dest_hw',1);
    if(isUSSR(area))add('dest_ussr',1);
    let sup=0;for(const n of nbList(area))sup+=myCount(g,side,n);add('dest_support',Math.min(sup,8)/8);
  }
  const org=(req.ctx&&(req.ctx.origin||req.ctx.area))||null;
  if(org&&AREA[org]){
    const grp=req.ctx.grp?req.ctx.grp.length:0;const left=myCount(g,side,org)-grp;
    add('org_left'+bin3(left),1);add('org_thr'+bin3(threat(g,side,org)),1);
    if(AREA[org].kind==='city')add('org_city_left'+bin3(left),1);
    if(grp)add('grp'+bin3(grp-2),1);
  }
  if(o.def!==undefined)add('def'+Math.min(o.def,4),1);
  if(o.mode)add('mode_'+o.mode+'_foe'+bin3(o.def||0),1);
  if(o.fm)add('forcemarch_hand'+(g.hand[side].length<=3?'low':'ok'),1);
  if(o.block!==undefined&&g.blocks[o.block]){const b=g.blocks[o.block];
    add('blk_'+b.type+'_'+b.orient+'_thr'+bin3(threat(g,side,b.loc)),1);
    add('blk_loc_foe'+bin3(enemyCount(g,side,b.loc)),1);
    if(g.C){add('committed',g.C.committed&&g.C.committed.has(o.block)?1:0);
      const my=g.C.imp[side],op=g.C.imp[en];const imp=g.impactOf?g.impactOf(b,{adjDiff:o.diff}):0;
      const d=my+imp-op;add('after_commit'+(d>0?'lead':d===0?'tie':'behind'),1);add('imp',imp/4);
      if(kind==='casualty')add('cas_val',(g.casValue?g.casValue(g.C,b):0)/3)}
  }
  if(kind==='combat_commit'&&g.C&&ctx2(req)){const C=g.C;const d=C.imp[side]-C.imp[en];
    if(o.k==='pass'||o.k==='concede')add(o.k+'_'+(d>0?'lead':d===0?'tie':'behind')+(req.ctx.first?'_first':''),1)}
  if(kind==='act_do'||kind==='turntype'||kind==='acttype'){
    add('hand'+Math.min(g.hand[side].length,8),1);add('conn'+(g.highwayConnected()?1:0),1);
    add('gen'+Math.min(g.geneva,7),1);
  }
}
const ctx2=r=>r&&r.ctx;
function features(g,side,req,i){
  const o=req.options[i];const kind=req.kind;const f={};
  const base=kind+':'+o.k;
  const cv=ctxVec(g,side);
  for(let j=0;j<cv.length;j++)f[base+'#'+j]=cv[j];
  // características específicas
  if(o.item&&o.item.k)f[kind+':card:'+o.item.k]=1;
  if(o.item&&o.item.type)f[kind+':blk:'+o.item.type]=1;
  if(o.card)f[kind+':usecard:'+o.card]=1;
  if(o.block){const b=g.blocks[o.block];if(b){f[kind+':b:'+b.type+':'+b.orient]=1}}
  if(o.area){f[kind+':area:'+o.area]=1;f[kind+':akind:'+AREA[o.area].kind]=1}
  if(o.to){f[kind+':to:'+AREA[o.to].kind]=1;if(HWAREAS.has(o.to))f[kind+':to:hw']=1;f[kind+':mode:'+o.mode]=1}
  if(o.n!==undefined)f[kind+':n']=o.n/5;
  if(!o.item&&!o.block&&!o.area&&!o.to&&o.n===undefined&&!o.card)f[kind+':idx:'+i]=1; // opciones sin rasgos: se distinguen por posición
  try{stateFeats(g,side,kind,o,req,f)}catch(e){if(globalThis.__AIDBG)throw e}
  return f;
}
function softmaxPick(scores,T,rng){
  let m=-Infinity;for(const s of scores)if(s>m)m=s;
  const ex=scores.map(s=>Math.exp((s-m)/T));const sum=ex.reduce((a,b)=>a+b,0);
  const p=ex.map(x=>x/sum);let u=rng()*sum;let acc=0;
  for(let i=0;i<ex.length;i++){acc+=ex[i];if(u<=acc)return {i,p}}
  return {i:ex.length-1,p};
}
class AIAgent{
  constructor(side,brain,level='medium',opts={}){
    this.side=side;this.brain=brain;this.L=typeof level==='string'?LEVELS[level]:level;this.level=level;this.rng=opts.rng||Math.random;
    this.learn=opts.learn!==false;this.rec=[];this.T=opts.T||this.L.T;
    this.nz={};this.sigma=opts.sigma!==undefined?opts.sigma:this.L.sigma;  // ruido de parámetros: estilo distinto en cada partida
  }
  noise(k){if(!this.sigma)return 0;let v=this.nz[k];if(v===undefined){const u=Math.max(1e-9,this.rng()),w=this.rng();v=this.sigma*Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*w);this.nz[k]=v}return v}
  priorScale(kind){const n=this.brain.cnt(kind);return this.L.prior*(0.25+0.75/(1+n/1500))}  // el conocimiento previo se desvanece según se aprende
  async notify(){}
  async ask(g,req){
    const side=this.side;const n=req.options.length;
    const pr=priors(g,side,req);const F=[],sc=[];const ps=this.priorScale(req.kind);
    for(let i=0;i<n;i++){
      const f=features(g,side,req,i);F.push(f);
      let w=0;for(const k in f)w+=f[k]*(this.brain.get(k)+this.noise(k));
      sc.push(pr[i]*ps*2+w);
    }
    let pick;
    if(this.rng()<this.L.eps&&!req.ctx.multi)pick={i:Math.floor(this.rng()*n),p:sc.map(()=>1/n)};
    else pick=softmaxPick(sc,this.T,this.rng);
    if(this.learn)this.rec.push({kind:req.kind,F,p:pick.p,c:pick.i});
    return pick.i;
  }
  // REINFORCE: R en [-1,1]
  finish(R,base){
    if(!this.learn){this.rec=[];return}
    const bl=this.brain.w['#baseline']||0;if(base===undefined)base=bl;this.brain.w['#baseline']=bl*0.98+R*0.02;  // línea base móvil: aprende de ganar/perder relativo a lo habitual
    const lr=this.L.lr*(R-base);
    const rec=this.rec;const norm=1/Math.sqrt(Math.max(1,rec.length/40));
    for(const d of rec){
      this.brain.bump(d.kind);
      const grad={};
      for(let i=0;i<d.F.length;i++){
        const coef=(i===d.c?1:0)-d.p[i];if(Math.abs(coef)<1e-6)continue;
        for(const k in d.F[i])grad[k]=(grad[k]||0)+coef*d.F[i][k];
      }
      for(const k in grad){this.brain.w[k]=clamp((this.brain.w[k]||0)+lr*norm*grad[k],-4,4)}
    }
    this.brain.n++;this.rec=[];
  }
}
function outcomeReward(g,side){
  const o=g.over;if(!o)return 0;
  const m=(g.control-g.fatigue)/9;
  const mine=side===S?m:-m;
  if(o.winner===side)return 1;
  if(o.winner===null)return -0.65+mine*0.15;
  return -1+0.3*(mine+1)/2;   // perder por poco es mejor que perder por mucho: hay gradiente también en las derrotas
}

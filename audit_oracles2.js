// Oráculos independientes (2): activación y movimiento (6.1.3, 7.0-7.2), Reabastecimiento (6.1.1),
// cartas estratégicas (6.1.2, 9.0) y pasos de Ginebra (10.0). Escritos desde el reglamento y el playbook,
// sin llamar a la lógica del motor (sólo leen estado y datos del mapa).
const m=require('./lib.js');
const {BTYPE,AREAS,AREA,ADJ,S,I}=m;
const afg=a=>AREA[a].country==='AF';
const onMapAll=g=>Object.values(g.blocks).filter(b=>AREA[b.loc]);
const own=(g,s)=>onMapAll(g).filter(b=>b.side===s);
const inA=(g,a,s)=>g.at[a].map(i=>g.blocks[i]).filter(b=>!s||b.side===s);
const kindOf=a=>AREA[a].kind;
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;
// tipo de frontera visto por un bando (7.0, última viñeta)
const bt=(a,b,s)=>{const t=ADJ[a]&&ADJ[a][b];if(!t)return null;return (kindOf(a)==='ssr'&&kindOf(b)==='ssr')?(s===S?'highway':'local'):t};
const isIntl=(a,b)=>afg(a)!==afg(b);
const KIND={draf:['DRAF'],inf:['INF'],arm:['ARM']};

module.exports=function install(g,seed,F,issue,ctl){
  const C2=F.o2=F.o2||{};const cnt=k=>{C2[k]=(C2[k]||0)+1};
  const mv={crossed:new Set(),moved:new Set(),areas:[],handled:new Set(),urgent:null,grpDone:[]};
  const reset=()=>{mv.crossed=new Set();mv.moved=new Set();mv.areas=[];mv.handled=new Set();mv.urgent=null};
  const ors=g.resetTurnState.bind(g);g.resetTurnState=function(){reset();return ors()};
  // ---------- propiedades de grupo (7.1) ----------
  const armor=(s,bs)=>s===S&&bs.every(b=>b.type==='arm'||b.type==='srum');
  const lashOnly=(s,bs)=>s===I&&bs.every(b=>b.type==='lash'||b.type==='irum');
  const allow=(s,bs,path,fm)=>{let hw=path.length>1,diff=false;
    for(let i=1;i<path.length;i++){const t=bt(path[i-1],path[i],s);if(t!=='highway')hw=false;if(t==='difficult')diff=true}
    let a=1;if(hw)a+=s===S?2:1;if(fm)a+=1;if(armor(s,bs)&&!diff)a+=1;if(diff&&bs.length>1&&!lashOnly(s,bs))a-=1;
    if(bs.length>=7)a-=2;else if(bs.length>=4)a-=1;return a};
  const canEnter=(s,bs,a)=>{const k=kindOf(a);if(s===S&&(k==='iran'||k==='pak'))return false;if(s===I&&k==='hq')return false;
    if(bs.some(b=>b.type==='draf')&&(k==='ssr'||k==='hq'))return false;return true};
  // ---------- opciones de paso esperadas ----------
  const expSteps=(s,bs,path,fm,cur)=>{const out=new Map();const n=bs.length;
    for(const nb of Object.keys(ADJ[cur])){if(ADJ[cur][nb]==='impassable')continue;
      if(!canEnter(s,bs,nb))continue;if(mv.crossed.has(key(cur,nb)))continue;
      if(s===I&&g.noEnterSov&&ctl(g,nb)===S)continue;
      const np=[...path,nb];let needFM=false;
      if(np.length-1>allow(s,bs,np,fm)){if(!fm&&g.hand[s].length>0&&np.length-1<=allow(s,bs,np,true))needFM=true;else continue}
      const en=inA(g,nb,s===S?I:S).length;
      if(en){const canOver=kindOf(nb)!=='city'&&!(s===I&&kindOf(nb)==='ssr')&&!(s===S&&bt(cur,nb,S)!=='highway');
        const mult=(s===S&&armor(s,bs))?3:(s===I&&lashOnly(s,bs))?5:4;const need=mult*en;
        if(canOver&&n>=need)out.set(nb+'|overrun',{fm:needFM,need,def:en});
        if(!g.restricted)out.set(nb+'|enter',{fm:needFM,def:en,need});
      }else out.set(nb+'|move',{fm:needFM})}
    return out};
  const expSpecial=(s,bs,area)=>{const r=new Map();if(s!==S)return r;
    if(bs.length<=2&&bs.every(b=>b.type!=='draf')&&(area==='hq'||area==='kabul')){const to=area==='hq'?'kabul':'hq';
      if(!(g.restricted&&inA(g,to,I).length))r.set('airbridge|'+to,1)}
    if(bs.length===1&&g.actType==='urgent'&&kindOf(area)==='city'&&bs[0].type!=='arm'){
      for(const a of AREAS){if(!afg(a)||a===area)continue;if(ctl(g,a)===I)continue;r.set('airlift|'+a,1)}}
    return r};
  // 1) paso a paso
  const ost=g.stepOptions.bind(g);
  g.stepOptions=function(side,grp,gp,path,fm,cur){const res=ost(side,grp,gp,path,fm,cur);cnt('stepChecks');
    if(path.length===1)mv.checkCross=true;
    // el libro de fronteras cruzadas del motor coincide con el mío
    const mine=[...mv.crossed].sort().join(','),theirs=[...g.crossed].sort().join(',');
    if(mine!==theirs)issue(seed,'mov-fronteras','fronteras cruzadas: oráculo ['+mine+'] motor ['+theirs+']');
    const exp=expSteps(side,grp,path,fm,cur);const got=new Map();
    for(const o of res)if(o.k==='step')got.set(o.to+'|'+o.mode,o);
    for(const [k,v] of exp){const o=got.get(k);if(!o){issue(seed,'mov-paso','falta opción '+k+' (grupo '+grp.map(b=>b.type).join('+')+', camino '+path.join('>')+', fm='+fm+')');continue}
      if(!!o.fm!==!!v.fm)issue(seed,'mov-paso','marcha forzada en '+k+': motor '+!!o.fm+' esperado '+!!v.fm);
      if(k.endsWith('|overrun')&&(o.need!==v.need))issue(seed,'mov-paso','umbral de arrollamiento '+o.need+' esperado '+v.need);
      if(k.endsWith('|overrun'))cnt('overrunOffered')}
    for(const k of got.keys())if(!exp.has(k))issue(seed,'mov-paso','opción ilegal '+k+' (grupo '+grp.map(b=>b.type).join('+')+', camino '+path.join('>')+', fm='+fm+')');
    return res};
  // 2) movimientos especiales
  const osp=g.specialMoves.bind(g);
  g.specialMoves=function(side,grp,area){const res=osp(side,grp,area);cnt('specialChecks');
    const exp=expSpecial(side,grp,area);const got=new Set(res.map(o=>o.sp+'|'+o.to));
    for(const k of exp.keys())if(!got.has(k))issue(seed,'mov-especial','falta '+k);
    for(const k of got)if(!exp.has(k))issue(seed,'mov-especial','ilegal '+k);return res};
  // 3) grupos
  const omg=g.moveGroup.bind(g);
  g.moveGroup=async function(side,grp,origin){cnt('groups');
    if(grp.length<1||grp.length>9)issue(seed,'mov-grupo','tamaño de grupo '+grp.length);
    for(const b of grp){if(b.side!==side||b.loc!==origin)issue(seed,'mov-grupo','bloque ajeno o fuera del origen');
      if(b.orient==='dis')issue(seed,'mov-grupo','bloque desordenado movido');if(b.type==='war')issue(seed,'mov-grupo','Fortaleza movida');
      if(mv.moved.has(b.id))issue(seed,'mov-grupo','bloque movido dos veces en un turno');mv.moved.add(b.id)}
    const ids=grp.map(b=>b.id);const sizeBefore=grp.length;
    mv.last=null;await omg(side,grp,origin);
    // tras el movimiento, los bloques del grupo que siguen en el mapa están todos en el mismo área y Movilizados
    const alive=ids.map(i=>g.blocks[i]).filter(b=>AREA[b.loc]);
    if(mv.stepMade&&alive.length){const loc=alive[0].loc;
      for(const b of alive){if(b.loc!==loc&&b.type!=='art')issue(seed,'mov-grupo','el grupo se ha partido');}
    }mv.stepMade=false};
  // 4) hook de decisiones
  const oa=g.ask.bind(g);
  g.ask=async function(side,kind,opts,info){
    const ks=opts.map(o=>o.k);
    if(kind==='acttype'){cnt('acttype');const h=g.hand[side].length;const e=['urgent'];if(h>=1)e.push('essential','restricted');if(h>=2)e.push('major');
      if(e.join()!==ks.join())issue(seed,'activación','tipos de activación '+ks+' esperado '+e)}
    if(kind==='act_area'){cnt('act_area');const mx={essential:1,restricted:3,major:6}[g.actType];
      if(g.actType!=='restricted'||info.max!==99){if(info.max!==mx)issue(seed,'activación','máximo de áreas '+info.max+' esperado '+mx)}
      if(info.chosen.length>=info.max)issue(seed,'activación','se ofrecen más áreas de las permitidas');
      const exp=AREAS.filter(a=>!info.chosen.includes(a)&&inA(g,a,side).some(b=>b.orient!=='dis'&&b.type!=='war'&&!mv.moved.has(b.id)));
      const got=opts.filter(o=>o.k!=='done').map(o=>o.k);
      if(exp.slice().sort().join()!==got.slice().sort().join())issue(seed,'activación','áreas activables: motor ['+got+'] esperado ['+exp+']');
      if(info.max!==99&&(info.chosen.length>=1)!==ks.includes('done'))issue(seed,'activación','opción «Hecho» incorrecta')}
    if(kind==='act_block'){cnt('act_block');const exp=[];for(const a of AREAS)for(const b of inA(g,a,side))if(b.orient!=='dis'&&b.type!=='war'&&!mv.moved.has(b.id))exp.push(b.id);
      if(exp.slice().sort().join()!==opts.map(o=>o.block).sort().join())issue(seed,'activación','bloques activables (urgente) difieren')}
    if(kind==='act_do'){cnt('act_do');const bs=info.grp.map(i=>g.blocks[i]);
      const can=bs.length<10&&(expSpecial(side,bs,info.area).size>0||expSteps(side,bs,[info.area],false,info.area).size>0);
      if(can!==ks.includes('move'))issue(seed,'activación','«Mover el grupo» '+ks.includes('move')+' esperado '+can+' ('+bs.map(b=>b.type)+' en '+info.area+')')}
    if(kind==='act_orient'){const b=g.blocks[info.block];const e=Object.keys(BTYPE[b.type].or).filter(x=>x!==b.orient);
      const got=ks.filter(x=>x!==b.orient||true).filter(x=>x!==b.orient);
      if(e.slice().sort().join()!==got.slice().sort().join())issue(seed,'activación','orientaciones '+got+' esperado '+e+' para '+b.type)}
    if(kind==='move_step'){cnt('move_step');const path=info.path,cur=path[path.length-1];
      // paradas obligatorias: cruce de frontera internacional (insurgentes), SSR→SSR, entrada a área con enemigos
      if(path.length>=2){const prev=path[path.length-2];
        if(side===I&&(isIntl(prev,cur)||(kindOf(prev)==='ssr'&&kindOf(cur)==='ssr')))issue(seed,'mov-parada','el grupo insurgente debía detenerse en '+cur);
        if(inA(g,cur,side===S?I:S).length&&info.grp.some(i=>AREA[g.blocks[i].loc]))issue(seed,'mov-parada','el grupo debía detenerse en '+cur+' (enemigos presentes)')}
    }
    const r=await oa(side,kind,opts,info);
    if(kind==='move_step'){const o=opts[r];if(o&&o.k==='step'){const cur=info.path[info.path.length-1];mv.crossed.add(key(cur,o.to));mv.stepMade=true}}
    return r};
  // 5) arrollamientos (7.2)
  const odo=g.doOverrun.bind(g);
  g.doOverrun=async function(side,grp,area,o){cnt('overruns');
    const en=inA(g,area,side===S?I:S).slice();const fat0=g.fatigue;
    const sovLost=en.filter(b=>b.side===S&&['inf','arm','spz'].includes(b.type)).length;
    const mediaHeld=side===S&&g.hand.I.some(c=>c.k==='media');const handBefore=g.hand.I.length;
    if(kindOf(area)==='city')issue(seed,'arrollamiento','arrollamiento en Ciudad');
    if(side===I&&kindOf(area)==='ssr')issue(seed,'arrollamiento','arrollamiento de soviéticos en SSR');
    await odo(side,grp,area,o);
    const left=inA(g,area,side===S?I:S);if(left.length)issue(seed,'arrollamiento','quedan bloques enemigos tras arrollar');
    const dF=g.fatigue-fat0;let exp=side===I?sovLost:0;
    // Medios occidentales: +1 si se juega (decisión del insurgente) sólo ante arrollamiento soviético
    if(side===S&&dF===exp+1&&!mediaHeld)issue(seed,'arrollamiento','+1 Fatiga sin Medios occidentales');
    else if(dF!==exp&&!(side===S&&dF===exp+1&&mediaHeld))issue(seed,'arrollamiento','Fatiga '+fat0+'→'+g.fatigue+' esperado +'+exp)};
  // ---------- Reabastecimiento (6.1.1) ----------
  const orsu=g.resupplyTurn.bind(g);
  g.resupplyTurn=async function(side,opts){cnt('resupply');
    const h0=g.hand[side].length,hand0=g.hand[side].map(c=>c.id);let nd=0;const odc=g.discardCard.bind(g);g.discardCard=function(sd,c,t){if(sd===side&&!t)nd++;return odc(sd,c,t)};
    const pre=own(g,side).map(b=>[b.id,b.orient,b.loc]);const pre1=Object.fromEntries(pre.map(x=>[x[0],x]));
    mv.rs={side,ask:[],h0};
    const gn0=g.geneva;const poolL=Object.values(g.blocks).filter(b=>b.type==='lash'&&b.loc==='pool').length,poolR=Object.values(g.blocks).filter(b=>b.type==='irum'&&b.loc==='pool').length;
    const townsFree=AREAS.filter(a=>kindOf(a)==='town'&&!g.dev[a]&&!(g.noEnterSov&&ctl(g,a)===S)).length;
    const townAsks=[];const oaT=g.ask.bind(g);g.ask=async function(sd,kind,opts2,info){const r=await oaT(sd,kind,opts2,info);if(kind==='rs_town')townAsks.push({type:info.type,skip:opts2[r].k==='skip'});return r};
    try{await orsu(side,opts)}finally{g.discardCard=odc;g.ask=oaT}
    if(g.geneva!==gn0){cnt('resupplyWithGeneva');mv.rs=null;return}
    const post=own(g,side);const placed=post.filter(b=>!pre1[b.id]);
    // 2) los bloques desordenados previos pasan a movilizados (los recién colocados pueden estar desordenados)
    for(const b of post){const p=pre1[b.id];if(p&&p[1]==='dis'&&b.orient==='dis'&&b.loc===p[2])issue(seed,'resupply','bloque sigue Desordenado tras Reabastecimiento')}
    if(side===S){
      // 5) DRAF: a lo sumo uno por Ciudad, Movilizado, y se descarta una carta por cada uno
      const dr=placed.filter(b=>b.type==='draf');const byC={};for(const b of dr){byC[b.loc]=(byC[b.loc]||0)+1;if(kindOf(b.loc)!=='city')issue(seed,'resupply','DRAF colocado fuera de Ciudad');if(b.orient!=='mob')issue(seed,'resupply','DRAF colocado no Movilizado')}
      for(const c of Object.keys(byC))if(byC[c]>1)issue(seed,'resupply','más de un DRAF en '+c);
      if(placed.some(b=>b.type!=='draf'))issue(seed,'resupply','soviéticos colocan bloques que no son DRAF')
      mv.rs.draf=dr.length;
    }else{
      const lash=placed.filter(b=>b.type==='lash'),rum=placed.filter(b=>b.type==='irum'),muj=placed.filter(b=>BTYPE[b.type].muj);
      const towns=placed.filter(b=>kindOf(b.loc)==='town');const tc={};for(const b of [...lash,...rum])tc[b.loc]=(tc[b.loc]||0)+1;
      for(const k of Object.keys(tc))if(tc[k]>1)issue(seed,'resupply','más de un bloque en el pueblo '+k);
      for(const b of [...lash,...rum])if(kindOf(b.loc)!=='town'||g.dev[b.loc])issue(seed,'resupply','colocado fuera de Pueblo o en Pueblo devastado '+b.loc);
      for(const b of lash)if(b.orient!=='mob')issue(seed,'resupply','Lashkar no Movilizado');
      if(muj.length>1)issue(seed,'resupply','más de un Muyahidín');
      if(muj.length&&(lash.length||rum.length))issue(seed,'resupply','Muyahidín y Lashkar/Rumores a la vez');
      for(const b of muj){if(b.orient!=='dis')issue(seed,'resupply','Muyahidín colocado no Desordenado');
        if(!afg(b.loc)||!pre.some(x=>x[2]===b.loc&&AREA[x[2]]))issue(seed,'resupply','Muyahidín en área sin bloques insurgentes previos '+b.loc)}
      mv.rs.lash=lash.length;mv.rs.rum=rum.length;mv.rs.muj=muj.length;
      if(lash.length>Math.ceil(poolL/2))issue(seed,'resupply','Lashkar colocados '+lash.length+' > mitad redondeada hacia arriba de '+poolL);
      if(townAsks.length&&!townAsks.some(x=>x.skip)){const e=Math.min(poolR+Math.ceil(poolL/2),townsFree);if(townAsks.length!==e)issue(seed,'resupply','bloques ofrecidos para colocar '+townAsks.length+' esperados '+e+' (rumores '+poolR+', Lashkar '+poolL+', pueblos '+townsFree+')')}
    }
    // descartes: 1) mitad redondeando hacia arriba; opciones posteriores aportan los demás
    const disc=nd;const minDisc=Math.ceil(h0/2);
    if(disc<minDisc)issue(seed,'resupply','descartes '+disc+' < '+minDisc);
    if(side===I){const extra=(mv.rs.muj?3:0)+((mv.rs.lash||mv.rs.rum)?1:0);if(mv.rs.muj&&disc<minDisc+3)issue(seed,'resupply','Muyahidín sin descartar 3');
      if((mv.rs.lash||mv.rs.rum)&&disc<minDisc+1)issue(seed,'resupply','Lashkar sin descartar 1')}
    if(side===S&&mv.rs.draf&&disc<minDisc+mv.rs.draf)issue(seed,'resupply','DRAF sin descartar una carta por cada uno');
    // mano tras el turno: hasta 5 robadas + sustituciones
    mv.rs=null};
  // opciones de decisión del Reabastecimiento
  const oa2=g.ask.bind(g);
  g.ask=async function(side,kind,opts,info){
    if(kind==='rs_discard'||kind==='rs_discard2'){}
    if(kind==='rs_place'){const e=[];const h=g.hand.I.length;
      if(h>=3&&Object.values(g.blocks).some(b=>b.side===I&&b.loc==='pool'&&BTYPE[b.type].muj)&&AREAS.some(a=>afg(a)&&inA(g,a,I).length&&!(g.noEnterSov&&ctl(g,a)===S)))e.push('muj');
      const poolL=Object.values(g.blocks).filter(b=>b.side===I&&b.loc==='pool'&&(b.type==='lash'||b.type==='irum')).length;
      if(h>=1&&poolL>0&&AREAS.some(a=>kindOf(a)==='town'&&!g.dev[a]))e.push('lash');e.push('none');
      if(e.join()!==opts.map(o=>o.k).join())issue(seed,'resupply','opciones de colocación '+opts.map(o=>o.k)+' esperado '+e)}
    if(kind==='rs_draf'){const e=ctl(g,info.area)===S&&g.hand.S.length>0;if(!e)issue(seed,'resupply','DRAF ofrecido en '+info.area+' sin ser Ciudad soviética con cartas')}
    return oa2(side,kind,opts,info)};

  // ---------- Ginebra (10.0): pasos 1, 5, 6 y 7 ----------
  const ogv=g.genevaTalks.bind(g);
  g.genevaTalks=async function(side){cnt('genevaSteps');
    const pre={};for(const b of Object.values(g.blocks))pre[b.id]=[b.loc,b.orient];
    const rusIn=g.russianCard?[g.russianCard,...g.russianExtra].map(c=>c.id):[];
    const deckN=g.deck[side].length,discN=g.disc[side].length+g.cdisc[side].length,spool0=g.spool[side].slice();
    const cityCtl0=['herat','kandahar','kabul'].map(c=>[c,ctl(g,c)]);
    const eligBy={};for(const [c] of cityCtl0)eligBy[c]=inA(g,c,S).filter(b=>['inf','arm','spz','srum'].includes(b.type)).map(b=>b.id);
    const drafBy={};for(const [c] of cityCtl0)drafBy[c]=inA(g,c,S).filter(b=>b.type==='draf').length;
    const g0=g.geneva;const ctl0=Object.fromEntries(AREAS.map(a=>[a,ctl(g,a)]));
    await ogv(side);
    if(g.over)return;
    const moved=[];for(const b of Object.values(g.blocks))if(pre[b.id][0]!==b.loc)moved.push(b);
    // paso 1
    for(const a of ['ssr_west','ssr_east','ssr_uzbek','ssr_tajik'])if(inA(g,a,I).some(b=>b.type==='irum'))issue(seed,'ginebra','paso 1: quedan Rumores insurgentes en '+a);
    const allowed=new Set();
    for(const b of moved){
      if(b.type==='irum'&&b.loc==='pool'&&AREA[pre[b.id][0]]&&kindOf(pre[b.id][0])==='ssr'){continue}
      if(side===S&&b.side===S&&b.loc==='hq'&&['inf','arm','spz','srum'].includes(b.type)&&pre[b.id][0] in eligBy){allowed.add(b.id);continue}
      if(side===I&&b.type==='war'&&pre[b.id][0]==='pool'){continue}
      if(side===I&&b.type==='irum'&&(pre[b.id][0]==='pool'||(AREA[pre[b.id][0]]&&kindOf(pre[b.id][0])==='ssr'))){continue}
      issue(seed,'ginebra','bloque movido sin causa en Ginebra: '+b.type+' '+pre[b.id][0]+'→'+b.loc)}
    if(side===S){
      for(const [c,cc] of cityCtl0){if(cc!==S)continue;
        const mv_=moved.filter(b=>b.loc==='hq'&&pre[b.id][0]===c&&allowed.has(b.id));
        if(eligBy[c].length){if(mv_.length!==1)issue(seed,'ginebra','paso 5: '+c+' debía enviar 1 bloque a la sede, envió '+mv_.length);
          else{if(mv_[0].orient!=='mob')issue(seed,'ginebra','paso 5: bloque en la sede no Movilizado')}}
        else{if(mv_.length)issue(seed,'ginebra','paso 5: se movió un bloque sin elegibles');
          const dis=inA(g,c,S).filter(b=>b.type==='draf'&&b.orient==='dis').length;const disBefore=Object.keys(pre).filter(i=>g.blocks[i].type==='draf'&&pre[i][0]===c&&pre[i][1]==='dis').length;
          if(dis<Math.floor(drafBy[c]/2))issue(seed,'ginebra','paso 5: DRAF desordenados '+dis+' < '+Math.floor(drafBy[c]/2)+' en '+c);
          if(dis<disBefore)issue(seed,'ginebra','paso 5: DRAF desordenados bajan');if(dis>disBefore+Math.floor(drafBy[c]/2))issue(seed,'ginebra','paso 5: se desordenan más DRAF de la mitad redondeada hacia abajo')}
      }
    }else{
      const w=g.find('war')[0];
      if(pre[w.id][0]==='pool'){
        const valid=AREAS.filter(a=>afg(a)&&kindOf(a)!=='city'&&!(kindOf(a)==='town'&&!g.dev[a])&&ctl(g,a)!==S);
        // control previo (el propio Warlord podría cambiarlo): usamos el control tras retirar el bloque
        if(AREA[w.loc]){const pv=valid.concat([w.loc]);if(!valid.includes(w.loc)){const others=inA(g,w.loc,S).length;if(others||kindOf(w.loc)==='city'||(kindOf(w.loc)==='town'&&!g.dev[w.loc])||!afg(w.loc))issue(seed,'ginebra','paso 6: Fortaleza en área no válida '+w.loc)}}
        else if(valid.length)issue(seed,'ginebra','paso 6: la Fortaleza no se colocó habiendo áreas válidas')
      }
      {const wl=Object.values(g.blocks).find(b=>b.type==='war'&&pre[b.id][0]==='pool'&&AREA[b.loc]);for(const b of moved)if(b.type==='irum'&&b.loc!=='pool'){if(!AREA[b.loc]||!afg(b.loc)||!(ctl0[b.loc]===I||(wl&&wl.loc===b.loc)||(ctl0[b.loc]===null&&moved.some(x=>x.type==='irum'&&x!==b&&x.loc===b.loc))))issue(seed,'ginebra','paso 6: Rumores en área no válida '+b.loc+' (control previo '+ctl0[b.loc]+')')}}
    }
    // paso 7: cartas
    const dN=g.deck[side].length;const added=[...spool0];for(const k of g.spool[side]){const ix=added.indexOf(k);if(ix>=0)added.splice(ix,1)}
    // added = cartas retiradas del conjunto disponible
    if(added.length>2)issue(seed,'ginebra','paso 7: más de 2 cartas estratégicas añadidas');
    const introForced=g.scenario==='intro'&&g.gcount[side]===1;
    if(!introForced){
      if(side===S&&added.length===1)issue(seed,'ginebra','paso 7: los soviéticos añaden 1 carta (deben ser 2 idénticas)');
      if(side===S&&added.length===2&&added[0]!==added[1])issue(seed,'ginebra','paso 7: cartas soviéticas no idénticas '+added);
      if(side===I&&added.length===2&&added[0]===added[1])issue(seed,'ginebra','paso 7: cartas insurgentes repetidas '+added)}
    if(g.disc[side].length||g.cdisc[side].length)issue(seed,'ginebra','paso 7: el descarte no se barajó');
    if(dN<deckN+discN+added.length-0&&dN!==deckN+discN+added.length+(side===S?rusIn.length:0))issue(seed,'ginebra','paso 7: mazo nuevo '+dN+' esperado '+(deckN+discN+added.length+(side===S?rusIn.length:0)));
    if(side===S){if(g.russianCard||g.russianOnTable)issue(seed,'ginebra','Determinación rusa sigue en la mesa');
      for(const id of rusIn)if(!g.deck.S.some(c=>c.id===id)&&!g.hand.S.some(c=>c.id===id))issue(seed,'ginebra','la Determinación rusa descartada no se baraja con el nuevo mazo')}
  };

  // ---------- Cartas estratégicas de acción (6.1.2, 9.0, texto de carta y notas del playbook) ----------
  let rec=null;
  {const oaR=g.ask.bind(g);g.ask=async function(side,kind,opts,info){const ctlA=(rec&&kind==='pnr_area')?Object.fromEntries(AREAS.map(a=>[a,ctl(g,a)])):null;const r=await oaR(side,kind,opts,info);if(rec)rec.push({side,kind,opts,ch:opts[r],ks:opts.map(o=>o.k),info,ctlA,hI:g.hand.I.length,fat:g.fatigue});return r}}
  const snap=()=>{const m={};for(const b of Object.values(g.blocks))m[b.id]=[b.loc,b.orient];return m};
  const diff=pre=>{const d=[];for(const b of Object.values(g.blocks)){const p=pre[b.id];if(p[0]!==b.loc||p[1]!==b.orient)d.push({b,from:p})}return d};
  const same=(a,b)=>[...a].sort().join('|')===[...b].sort().join('|');
  const held=(s,k)=>g.hand[s].some(c=>c.k===k);
  const town=a=>kindOf(a)==='town'&&!g.dev[a];
  const CH={
    airstrikes(P,G,R){const t=R.find(r=>r.kind==='airstrike_target');if(!t){issue(seed,'carta-aire','sin elección de objetivo');return}
      if(!same(t.ks,AREAS.filter(afg)))issue(seed,'carta-aire','objetivos distintos de las áreas afganas');
      const a=t.ch.area;const cia=R.find(r=>r.kind==='react_cia');
      if(!!cia!==P.ciaHeld)issue(seed,'carta-aire','CIA '+(cia?'ofrecida sin tenerla':'no ofrecida teniéndola'));
      const d=diff(P.snap);
      if(cia&&cia.ch.k==='play'){if(d.length)issue(seed,'carta-aire','cancelada pero cambian bloques');if(g.fatigue!==G.fat+1)issue(seed,'carta-aire','CIA sin +1 Fatiga');return}
      const exp=P.ins[a]||[];
      for(const {b,from} of d){if(!(exp.includes(b.id)&&b.loc==='pool'))issue(seed,'carta-aire','cambio inesperado '+b.type+' '+from+'→'+b.loc)}
      if(d.length!==exp.length)issue(seed,'carta-aire','eliminados '+d.length+' esperados '+exp.length);
      if(!!g.dev[a]!==(!!G.dev[a]||P.town[a]))issue(seed,'carta-aire','devastación en '+a+' incorrecta');
      if(g.fatigue!==G.fat||g.control!==G.ctl)issue(seed,'carta-aire','marcadores alterados')},
    normative(P,G,R){const tw=AREAS.filter(a=>town(a)&&inA(g,a,S).length&&false);
      const towns=P.townsS;const nt=R.find(r=>r.kind==='normative_town');
      if(towns.length){if(!nt)issue(seed,'carta-normativo','falta elegir Pueblo');else{if(!same(nt.ks,towns))issue(seed,'carta-normativo','Pueblos ofrecidos '+nt.ks+' esperados '+towns);if(!g.dev[nt.ch.area])issue(seed,'carta-normativo','sin devastación')}}
      else if(nt)issue(seed,'carta-normativo','Pueblo ofrecido sin haber');
      const wm=R.find(r=>r.kind==='react_media');if(!!wm!==(towns.length>0&&P.mediaHeld))issue(seed,'carta-normativo','Medios occidentales '+(wm?'ofrecida':'no ofrecida')+' incorrectamente');
      const op=R.find(r=>r.kind==='normative_opt');if(!op||!same(op.ks,['A','B']))issue(seed,'carta-normativo','opciones A/B');
      else if(op.ch.k==='A'){const n=P.fire; /* Rumores y Fortaleza no tienen orientación Desordenada: no pueden desordenarse (3.1) */const cand=Object.values(g.blocks).filter(b=>b.side===I&&AREA[P.snap[b.id][0]]&&afg(P.snap[b.id][0])&&P.snap[b.id][1]!=='dis'&&BTYPE[b.type].or.dis!==undefined).length;
        const want=Math.min(n,cand);const dis=diff(P.snap).filter(x=>x.b.side===I&&x.b.orient==='dis').length;
        if(dis!==want)issue(seed,'carta-normativo','desordenados '+dis+' esperado '+want+' (fuego '+n+', candidatos '+cand+')');
        if(!g.again)issue(seed,'carta-normativo','sin turno extra')}
      else{const hI=op.hI,want=hI-Math.floor(hI/2);if(g.hand.I.length!==want)issue(seed,'carta-normativo','mano insurgente '+g.hand.I.length+' esperado '+want);
        if(g.again)issue(seed,'carta-normativo','turno extra en la opción B');
        for(const {b,from} of diff(P.snap)){if(b.side!==S||b.orient!=='fire'||from[1]==='dis'||!BTYPE[b.type].or.fire)issue(seed,'carta-normativo','cambio inesperado en B: '+b.type+' '+from[1]+'→'+b.orient)}}},
    spetsnaz(P,G,R){const t=R.find(r=>r.kind==='spetsnaz_place');
            // control previo: se calcula con el bloque ya colocado; comparamos con el estado previo guardado
      // «Retira el Spetsnaz, si está en juego. Después colócalo…»: el control se calcula SIN el Spetsnaz (un Pueblo que sólo ocupaba él pasa a ser insurgente)
      const ctlSinZ=a=>{const ids=Object.keys(P.snap).filter(i=>P.snap[i][0]===a&&g.blocks[i].type!=='spz');const sv=ids.some(i=>g.blocks[i].side===S),iv=ids.some(i=>g.blocks[i].side===I),k=kindOf(a);
        if(k==='city'||k==='ssr')return iv?I:S;if(k==='hq')return S;if(k==='town'&&!g.dev[a])return sv?S:I;return sv?S:(iv?I:null)};
      const expPre=AREAS.filter(a=>(afg(a)||kindOf(a)==='ssr'||kindOf(a)==='hq')&&ctlSinZ(a)!==I);
      if(t){if(!same(t.ks,expPre))issue(seed,'carta-spetsnaz','destinos '+t.ks.filter(x=>!expPre.includes(x))+' sobran / faltan '+expPre.filter(x=>!t.ks.includes(x)));
        const z=g.find('spz')[0];if(z.loc!==t.ch.area)issue(seed,'carta-spetsnaz','Spetsnaz no está en el destino');
        if(!g.again)issue(seed,'carta-spetsnaz','sin turno inmediato extra')}},
    hearts(P,G,R){const idn=R.find(r=>r.kind==='react_identity');if(!!idn!==P.idHeld)issue(seed,'carta-corazones','Identidad afgana '+(idn?'ofrecida sin tenerla':'no ofrecida'));
      if(idn&&idn.ch.k==='play'){if(Object.values(g.blocks).some(b=>b.side===S&&P.snap[b.id][0]!==b.loc))issue(seed,'carta-corazones','cancelada pero se mueven bloques soviéticos');
        for(const {b,from} of diff(P.snap)){if(b.side!==I||b.orient!=='amb'||from[1]==='dis'||!AREA[b.loc]||!afg(b.loc))issue(seed,'carta-corazones','cambio inesperado tras Identidad '+b.type+' '+from[1]+'→'+b.orient)}return}
      const cs=['herat','kandahar','kabul'].filter(c=>P.ctl[c]===S);const dr=P.drafPool;const want=Math.min(cs.length,dr);
      const placed=diff(P.snap).filter(x=>x.b.type==='draf'&&x.from[0]==='pool');
      if(placed.length!==want)issue(seed,'carta-corazones','DRAF colocados '+placed.length+' esperado '+want+' (ciudades '+cs.length+', reserva '+dr+')');
      for(const {b} of placed){if(b.orient!=='dis'||!cs.includes(b.loc))issue(seed,'carta-corazones','DRAF mal colocado '+b.loc+'/'+b.orient)}
      const per={};for(const {b} of placed)per[b.loc]=(per[b.loc]||0)+1;for(const k of Object.keys(per))if(per[k]>1)issue(seed,'carta-corazones','más de un DRAF en '+k);
      if(Object.values(g.blocks).some(b=>b.type==='irum'&&AREA[b.loc]))issue(seed,'carta-corazones','quedan Rumores insurgentes');
      if(!g.noResupply.I)issue(seed,'carta-corazones','el insurgente podrá reabastecerse')},
    russian(P,G,R){const op=R.find(r=>r.kind==='russian_opt');
      if(!op||!same(op.ks,['resup','table']))issue(seed,'carta-rusa','opciones');
      else if(op.ch.k==='table'){if(!g.russianCard||!g.russianOnTable)issue(seed,'carta-rusa','la carta no queda en la mesa')}
      else{const e=P.infElim;const o=R.find(r=>r.kind==='russian_orient');
        if(e){if(!o)issue(seed,'carta-rusa','no se elige orientación («any orientation»)');else if(!same(o.ks,Object.keys(BTYPE.inf.or)))issue(seed,'carta-rusa','orientaciones '+o.ks);
          const inf=Object.values(g.blocks).filter(b=>b.type==='inf'&&b.loc==='hq');if(!inf.length)issue(seed,'carta-rusa','la Infantería no llega a la sede')}
        else if(o)issue(seed,'carta-rusa','orientación sin Infantería eliminada');
        if(!R.some(r=>r.kind==='turntype'||r.kind==='rs_discard'||r.kind==='rs_draw')&&P.handS>0)issue(seed,'carta-rusa','no se toma turno de Reabastecimiento')}},
    pnr(P,G,R){const a=R.find(r=>r.kind==='pnr_arm');if(!a){issue(seed,'carta-pnr','sin elegir Blindados');return}
      if(!same(a.ks,P.arms))issue(seed,'carta-pnr','Blindados elegibles difieren');
      const b=g.blocks[a.ch.block];if(b.loc!=='elim')issue(seed,'carta-pnr','Blindados no retirados');
      {const ix=R.indexOf(a),nx=R[ix+1];if(nx&&nx.fat!==Math.max(0,G.fat-1))issue(seed,'carta-pnr','Fatiga tras retirar Blindados '+nx.fat+' esperado '+Math.max(0,G.fat-1))}
      const ia=R.find(r=>r.kind==='pnr_area');const cA=ia?ia.ctlA:Object.fromEntries(AREAS.map(a=>[a,ctl(g,a)]));const iaE=AREAS.filter(x=>afg(x)&&cA[x]===I);
      if(iaE.length&&!ia)issue(seed,'carta-pnr','falta elegir área insurgente');
      if(ia&&!same(ia.ks,iaE))issue(seed,'carta-pnr','áreas insurgentes ofrecidas difieren');
      if(!g.noEnterSov)issue(seed,'carta-pnr','sin restricción de movimiento insurgente')},
    ebp(P,G,R){const t=R.find(r=>r.kind==='ebp_target');const e=AREAS.filter(a=>afg(a)&&Object.keys(ADJ[a]).some(n=>ADJ[a][n]!=='impassable'&&!afg(n)));
      if(!t||!same(t.ks,e))issue(seed,'carta-ebp','objetivos distintos');if(!t)return;const a=t.ch.area;const cia=R.find(r=>r.kind==='react_cia');
      if(!!cia!==P.ciaHeld)issue(seed,'carta-ebp','CIA incorrecta');if(cia&&cia.ch.k==='play'){if(diff(P.snap).length)issue(seed,'carta-ebp','cancelada con cambios');return}
      const exp=(P.ins[a]||[]).filter(i=>P.snap[i][1]!=='fort');const d=diff(P.snap);
      if(!same(d.map(x=>x.b.id),exp))issue(seed,'carta-ebp','eliminados '+d.length+' esperados '+exp.length);
      for(const {b} of d)if(b.loc!=='pool')issue(seed,'carta-ebp','bloque no eliminado')},
    warriors(P,G,R){const t=R.find(r=>r.kind==='warriors_act');if(!t)return;
      const cand=Object.values(g.blocks).filter(b=>b.side===I&&AREA[P.snap[b.id][0]]&&afg(P.snap[b.id][0])&&!BTYPE[b.type].rumor).map(b=>b.id);
      if(!same(t.ks,cand))issue(seed,'carta-guerreros','bloques elegibles difieren');
      const ru=R.find(r=>r.kind==='react_russian');if(!!ru!==P.russHeld)issue(seed,'carta-guerreros','Determinación rusa '+(ru?'ofrecida':'no ofrecida')+' incorrectamente');
      const b=g.blocks[t.ch.block];
      if(ru&&ru.ch.k==='play'){if(b.loc!==P.snap[b.id][0])issue(seed,'carta-guerreros','cancelada pero el bloque se retira');return}
      if(AREA[b.loc])issue(seed,'carta-guerreros','el bloque no se retira');
      const adj=Object.keys(ADJ[P.snap[b.id][0]]).filter(n=>Object.values(g.blocks).some(x=>x.type==='draf'&&P.snap[x.id][0]===n));
      const dr=R.find(r=>r.kind==='warriors_draf');if(adj.length&&!dr)issue(seed,'carta-guerreros','falta eliminar DRAF adyacente');if(!adj.length&&dr)issue(seed,'carta-guerreros','DRAF sin adyacentes');
      if(dr){const e=diff(P.snap).filter(x=>x.b.type==='draf');if(e.length!==1||e[0].b.loc!=='pool')issue(seed,'carta-guerreros','debe eliminarse exactamente 1 DRAF');
        else if(!adj.includes(e[0].from[0]))issue(seed,'carta-guerreros','DRAF eliminado no adyacente')}},
    warlords(P,G,R){const w=P.warLoc;if(!w){if(diff(P.snap).length)issue(seed,'carta-señores','sin Fortaleza en el mapa pero cambian bloques');return}
      const placed=diff(P.snap).filter(x=>x.b.type==='art'&&x.from[0]==='pool');
      const artAvail=P.artPool;const ex=R.find(r=>r.kind==='warlords_extra');
      const removed=ex&&ex.ch.k!=='no'?1:0;
      const wantArt=Math.min(artAvail,1)+(removed?1:0);
      if(placed.length!==Math.min(artAvail,wantArt))issue(seed,'carta-señores','Artillería colocada '+placed.length+' esperada '+wantArt);
      for(const {b} of placed)if(b.loc!==w||b.orient!=='dis')issue(seed,'carta-señores','Artillería mal colocada');
      if(ex){const c=Object.values(g.blocks).filter(b=>P.snap[b.id][0]===w&&b.side===I&&!BTYPE[b.type].rumor&&b.type!=='war'&&!(b.type==='art'&&P.snap[b.id][1]==='dis')).length; /* la carta admite quitar «un bloque insurgente no Rumores», también Artillería capturada (no Desordenada: sería no-op) */
        if(c===0)issue(seed,'carta-señores','ofrece sustituir sin bloques');if(artAvail-1<1&&!Object.values(g.blocks).some(b=>P.snap[b.id][0]===w&&b.type==='art'&&P.snap[b.id][1]!=='dis'))issue(seed,'carta-señores','ofrece 2ª Artillería sin reserva')}},
    lion(P,G,R){const placed=diff(P.snap).filter(x=>x.from[0]==='pool'&&x.b.loc==='panjshir'&&BTYPE[x.b.type].muj);
      if(P.mujPool>0&&placed.length!==1)issue(seed,'carta-león','Muyahidín en el Panjshir '+placed.length);if(placed[0]&&placed[0].b.orient!=='dis')issue(seed,'carta-león','Muyahidín no Desordenado');
      const o=R.find(r=>r.kind==='lion_opt');if(!o)return;
      if(o.ch.k==='a'){if(!g.noResupply.S||!g.again)issue(seed,'carta-león','opción A sin efecto')}
      else{const n=Math.min(inA(g,'panjshir',I).length,Math.floor(P.handS/2));if(g.hand.S.length!==P.handS-n)issue(seed,'carta-león','descartes '+(P.handS-g.hand.S.length)+' esperado '+n)}},
    iran(P,G,R){const pl=diff(P.snap).filter(x=>x.from[0]==='pool');const n=Math.min(3,P.shiPool);
      if(pl.length!==n)issue(seed,'carta-irán','colocados '+pl.length+' esperado '+n);
      const ir=pl.filter(x=>x.b.loc==='iran').length,hz=pl.filter(x=>x.b.loc==='hazarajat').length;
      if(ir>2||hz>1||ir+hz!==pl.length)issue(seed,'carta-irán','reparto Irán '+ir+' Hazarajat '+hz);
      for(const {b} of pl)if(b.type!=='shi'||b.orient!=='mob')issue(seed,'carta-irán','bloque no es Muyahidín chií Movilizado')},
    pakistan(P,G,R){const D=P.devN;const pl=diff(P.snap).filter(x=>x.from[0]==='pool');const n=Math.min(2*(1+D),P.sunPool);
      if(pl.length!==n)issue(seed,'carta-pakistán','colocados '+pl.length+' esperado '+n+' (devastaciones '+D+')');
      const bz=pl.filter(x=>x.b.loc==='balochistan').length,wz=pl.filter(x=>x.b.loc==='waziristan').length;
      if(bz>1+D||wz>1+D||bz+wz!==pl.length)issue(seed,'carta-pakistán','reparto '+bz+'/'+wz);
      for(const {b} of pl)if(b.type!=='sun'||b.orient!=='mob')issue(seed,'carta-pakistán','bloque no es Muyahidín suní Movilizado')}
  };
  const osa=g.stratAction.bind(g);
  g.stratAction=async function(side,k){cnt('card_'+k);
    const P={snap:snap(),ciaHeld:held(I,'cia'),mediaHeld:held(I,'media'),idHeld:held(I,'identity'),russHeld:held(S,'russian'),hI:g.hand.I.length,handS:g.hand.S.length,
      fire:Object.values(g.blocks).filter(b=>b.side===S&&AREA[b.loc]&&b.orient==='fire').length,
      ctl:Object.fromEntries(AREAS.map(a=>[a,ctl(g,a)])),townsS:AREAS.filter(a=>town(a)&&ctl(g,a)===S),
      drafPool:Object.values(g.blocks).filter(b=>b.type==='draf'&&b.loc==='pool').length,
      infElim:Object.values(g.blocks).some(b=>b.type==='inf'&&b.loc==='elim'),
      arms:Object.values(g.blocks).filter(b=>b.type==='arm'&&AREA[b.loc]).map(b=>b.id),
      warLoc:(Object.values(g.blocks).find(b=>b.type==='war'&&AREA[b.loc])||{}).loc,
      artPool:Object.values(g.blocks).filter(b=>b.type==='art'&&b.loc==='pool').length,
      mujPool:Object.values(g.blocks).filter(b=>BTYPE[b.type].muj&&b.loc==='pool').length,
      shiPool:Object.values(g.blocks).filter(b=>b.type==='shi'&&b.loc==='pool').length,
      sunPool:Object.values(g.blocks).filter(b=>b.type==='sun'&&b.loc==='pool').length,
      devN:Object.keys(g.dev).filter(x=>g.dev[x]).length,ins:{},town:{},ctlA:Object.fromEntries(AREAS.map(a=>[a,ctl(g,a)]))};
    for(const a of AREAS){P.ins[a]=inA(g,a,I).map(b=>b.id);P.town[a]=town(a)}
    const G={fat:g.fatigue,ctl:g.control,dev:{...g.dev}};
    const ag=g.again;
    rec=[];let err=null;try{await osa(side,k)}catch(e){err=e}
    const R=rec;rec=null;if(err)throw err;
    if(g.over)return;
    if(CH[k])CH[k](P,G,R);
  };

  // ---------- CIA tras Puente aéreo/Transporte aéreo y Patrullas fronterizas (reacción) ----------
  const intl=[];const ors2=g.resetTurnState.bind(g);g.resetTurnState=function(){intl.length=0;return ors2()};
  {const oaX=g.ask.bind(g);g.ask=async function(side,kind,opts,info){const r=await oaX(side,kind,opts,info);
     if(kind==='move_step'&&side===I){const o=opts[r];if(o&&o.k==='step'){const cur=info.path[info.path.length-1];if(isIntl(cur,o.to))intl.push({ids:info.grp.slice(),to:o.to})}}
     return r}}
  const odsp=g.doSpecial.bind(g);
  g.doSpecial=async function(side,grp,origin,o){cnt('doSpecial');const ciaH=g.hand.I.some(c=>c.k==='cia');const f0=g.fatigue;
    const rc=[];const oaS=g.ask.bind(g);g.ask=async function(sd,kind,opts,info){const r=await oaS(sd,kind,opts,info);rc.push({kind,ch:opts[r],ks:opts.map(x=>x.k),info});return r};
    try{await odsp(side,grp,origin,o)}finally{g.ask=oaS}
    const q=rc.find(r=>r.kind==='react_cia_air');if(!!q!==ciaH)issue(seed,'carta-cia','CIA tras movimiento aéreo '+(q?'ofrecida sin tenerla':'no ofrecida teniéndola'));
    const alive=grp.filter(b=>b.loc===o.to);
    if(q&&q.ch.k==='play'&&grp.some(b=>b.type==='srum')&&o.to==='hq'){cnt('ciaAirSkippedRumorsHQ');return}
    if(q&&q.ch.k==='play'){cnt('ciaAir');
      const dead=grp.filter(b=>b.loc!==o.to);
      if(dead.length!==1)issue(seed,'carta-cia','debe eliminarse exactamente 1 bloque, se eliminan '+dead.length+' grupo '+grp.map(b=>b.type+'@'+b.loc+'/'+b.orient).join(',')+' destino '+o.to);
      const lost=dead[0]&&['inf','arm','spz'].includes(dead[0].type)?1:0;
      if(g.fatigue!==f0+1+lost)issue(seed,'carta-cia','Fatiga '+f0+'→'+g.fatigue+' esperado +'+(1+lost));
      for(const b of grp)if(b.loc===o.to&&b.orient!=='dis')issue(seed,'carta-cia','el otro bloque debía quedar Desordenado');
    }else if(g.fatigue!==f0)issue(seed,'carta-cia','Fatiga cambia sin jugar la CIA')};
  const oeb=g.ebpReaction.bind(g);
  g.ebpReaction=async function(){const h=g.hand.S.some(c=>c.k==='ebp');const live=intl.filter(x=>x.ids.some(i=>AREA[g.blocks[i].loc]));
    const rc=[];const oaS=g.ask.bind(g);g.ask=async function(sd,kind,opts,info){const r=await oaS(sd,kind,opts,info);rc.push({kind,ch:opts[r],ks:opts.map(x=>x.k),info});return r};
    const pre=snap();let err=null;try{await oeb()}catch(e){err=e}finally{g.ask=oaS}if(err)throw err;
    const q=rc.find(r=>r.kind==='react_ebp');cnt('ebpReact');
    if(!!q!==(h&&live.length>0))issue(seed,'carta-ebp','reacción de Patrullas fronterizas '+(q?'ofrecida':'no ofrecida')+' incorrectamente (carta '+h+', grupos '+live.length+')');
    if(q&&q.ch.k!=='no'){const cia=rc.find(r=>r.kind==='react_cia');
      if(cia&&cia.ch.k==='play'){if(diff(pre).some(x=>x.b.side===I))issue(seed,'carta-ebp','cancelada pero se eliminan bloques')}
      else{const grpI=q.ch.g.ids;const gone=grpI.filter(i=>AREA[pre[i][0]]&&!AREA[g.blocks[i].loc]);const stay=grpI.filter(i=>AREA[g.blocks[i].loc]&&g.blocks[i].loc===pre[i][0]);
        const loc0=pre[grpI[0]][0];if(grpI.some(i=>pre[i][0]===loc0&&AREA[g.blocks[i].loc]))issue(seed,'carta-ebp','quedan bloques del grupo en '+loc0)}}};
  return mv;
};

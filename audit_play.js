// Auditor de autojuego: partidas IA-vs-IA (aprendiendo) con oráculos independientes del motor.
// uso: node audit_play.js N [semilla0] [salida.json]
const m=require('./lib.js');const fs=require('fs');const check=require('./inv.js');
const {Game,Brain,AIAgent,makeRng,BTYPE,AREAS,AREA,ADJ,S,I}=m;
const N=+process.argv[2]||50,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_play.json';
const CIT=['herat','kandahar','kabul'],SSR=['ssr_west','ssr_east','ssr_uzbek','ssr_tajik'];
const afg=a=>AREA[a].country==='AF';
// ---- oráculo independiente: control de área (3.2), sin combate pendiente
function ctl(g,a){if(g.pending&&g.pending.has(a))return g.pending.get(a);const bl=g.at[a].map(i=>g.blocks[i]);const s=bl.some(b=>b.side===S),i=bl.some(b=>b.side===I);const k=AREA[a].kind;
  if(k==='city'||k==='ssr')return i?I:S;if(k==='hq')return S;if(k==='town'&&!g.dev[a])return s?S:I;return s?S:(i?I:null)}
// ---- oráculo: autopista (4.0): ciudades todas soviéticas y camino de espacios de autopista sin control insurgente hasta la URSS
function hw(g){if(!CIT.every(c=>ctl(g,c)===S))return false;
  const seen=new Set(SSR),q=[...SSR];
  while(q.length){const a=q.shift();for(const [b,t] of Object.entries(ADJ[a])){if(t!=='highway'||seen.has(b)||AREA[b].kind==='hq')continue;if(ctl(g,b)===I)continue;seen.add(b);q.push(b)}}
  return CIT.every(c=>seen.has(c))}
const F={fat:{},ctl:{},games:0,turns:0,geneva:0,decisions:0,wins:{S:0,I:0,none:0},reasons:{},issues:[],kinds:{},scen:{}};
const issue=(seed,tag,msg)=>{if(F.issues.length<200)F.issues.push({seed,tag,msg})};
function instrument(g,seed){
  // 0) libro de cuentas: toda variación de Fatiga/Control debe tener una causa de 4.0
  {const f0=g.adjFatigue.bind(g),c0=g.adjControl.bind(g);
   const okF=/^(Infantería|Blindado|Spetsnaz|Fuerza|Infantería soviética|Armor)|eliminado$|Intervención de la CIA|Medios occidentales|Reconciliación Nacional|Ginebra/;
   g.adjFatigue=(d,w)=>{const k=(w||'').replace(/^.* eliminado$/,'bloque soviético eliminado');F.fat[k]=(F.fat[k]||0)+1;
     if(!okF.test(w||''))issue(seed,'fatiga','causa no prevista: '+w);
     if(/eliminado$/.test(w||'')&&/DRAF|Fuerza/i.test(w))issue(seed,'fatiga','DRAF no debe dar fatiga');
     if(d<0&&!/Reconciliación/.test(w||''))issue(seed,'fatiga','bajada inesperada '+w);
     if(d>1&&!/Ginebra/.test(w||''))issue(seed,'fatiga','subida >1 fuera de Ginebra '+w);
     return f0(d,w)};
   g.adjControl=(d,w)=>{const k=w||'';F.ctl[k]=(F.ctl[k]||0)+1;
     if(!/Ginebra|Fortaleza del señor de la guerra|Determinación rusa/.test(w||''))issue(seed,'control','causa no prevista: '+w);
     return c0(d,w)};}
  // 1) cada decisión: opción elegida legal
  const oa=g.ask.bind(g);g.ask=async function(side,kind,opts,info){F.decisions++;F.kinds[kind]=(F.kinds[kind]||0)+1;
    if(!opts||!opts.length)issue(seed,'ask','sin opciones '+kind);const r=await oa(side,kind,opts,info);
    if(r!==undefined&&opts&&(typeof r==='number')&&(r<0||r>=opts.length))issue(seed,'ask','índice fuera de rango '+kind);return r};
  // 2) Ginebra: recálculo independiente de deltas
  const og=g.genevaTalks.bind(g);
  g.genevaTalks=async function(side){
    const f0=g.fatigue,c0=g.control,n0=g.geneva;
    // lo que hace el paso 1 (rumores) afecta a hw? no (rumores no son bloques de combate para control de SSR salvo irum). Calculamos tras el paso 1 con el estado vivo
    const exp={};
    const og1=g.adjControl.bind(g),og2=g.adjFatigue.bind(g);let dc=0,df=0,first=true;
    const res=[];g.adjControl=(d,w)=>{dc+=d;res.push(['C',d,w]);return og1(d,w)};g.adjFatigue=(d,w)=>{if(/Ginebra/.test(w||''))df+=d;return og2(d,w)};
    // calculamos oráculo justo antes del primer ajuste: hook en highwayConnected
    const oh=g.highwayConnected.bind(g);let oracle=null,snap=null;
    g.highwayConnected=function(){const r=oh();if(snap)return r;oracle=hw(g);snap={rus:g.russianOnTable&&CIT.every(c=>ctl(g,c)!==I)&&SSR.every(a=>ctl(g,a)!==I),fi:CIT.filter(c=>ctl(g,c)===I).length+(SSR.some(a=>ctl(g,a)===I)?1:0)};if(r!==oracle)issue(seed,'geneva','autopista motor='+r+' oráculo='+oracle+' turno '+g.turnNo);return r};
    // oráculo de Fatiga por ciudades/URSS controladas por insurgentes, evaluado en el momento del paso 3 (tras paso 2)
    let expF=null;const ocf=g.controlOf.bind(g);
    try{
      F.geneva++;
      const p=og(side);const r=await p;return r;
    }finally{
      g.adjControl=og1;g.adjFatigue=og2;g.highwayConnected=oh;
      if(oracle!==null){
        let expC=oracle?4:-1;
        const rus=snap.rus;
        if(rus)expC+=1;
        const fi=snap.fi;
        // Fatiga/Control no bajan de 0 y el juego acaba al llegar a 9
        const cEsp=Math.max(0,c0+(oracle?4:-1)),cEsp2=Math.max(0,cEsp+(rus?1:0));
        if(!g.over||!/Control soviético 9/.test(g.over.reason)){
          if(g.control!==cEsp2&&!(g.over&&g.over.reason.includes('Fatiga')))issue(seed,'geneva',`Control ${c0}→${g.control}, esperado ${cEsp2} (autopista=${oracle}, rusa=${rus})`);}
        if(!g.over||!/Fatiga soviética 9/.test(g.over.reason)){
          if(g.fatigue!==Math.min(9,f0+fi)&&!g.over)issue(seed,'geneva',`Fatiga ${f0}→${g.fatigue}, esperado ${f0+fi}`);}
      }
    }
  };
  // 3) fin de turno: invariantes de bloques/cartas/marcadores
  const oe=g.endOfTurn.bind(g);
  g.endOfTurn=async function(side){await oe(side);F.turns++;if(g.over)return;
    for(const e of check(g,'end'))issue(seed,'inv',e);
    if(g.fatigue<0||g.fatigue>8)issue(seed,'marcador','Fatiga '+g.fatigue);
    if(g.control<0||g.control>8)issue(seed,'marcador','Control '+g.control);
    if(g.geneva<0||g.geneva>6)issue(seed,'marcador','Ginebra '+g.geneva);
    // victoria instantánea: debería haber terminado
    if(ctl(g,'kabul')===I&&g.at.kabul.some(i=>g.blocks[i].side===I))issue(seed,'victoria','Kabul insurgente y la partida sigue');
    if(!AREAS.some(a=>afg(a)&&g.at[a].some(i=>g.blocks[i].side===I)))issue(seed,'victoria','sin insurgentes en Afganistán y sigue');
    // control: ninguna zona con bloques de ambos bandos tras el turno
    for(const a of AREAS)if(g.controlOf(a)!==ctl(g,a))issue(seed,'control','controlOf difiere en '+a);
    // conservación de cartas por bando
    for(const sd of [S,I]){const t=g.hand[sd].length+g.deck[sd].length+g.disc[sd].length+g.cdisc[sd].length+g.box[sd].length+g.spool[sd].length+(sd===S&&g.russianCard?1+g.russianExtra.length:0);
      g._ct=g._ct||{};if(g._ct[sd]===undefined)g._ct[sd]=t;else if(g._ct[sd]!==t)issue(seed,'cartas','total cartas '+sd+' '+g._ct[sd]+'→'+t);}
  };
}
(async()=>{
  const w=fs.existsSync('weights.json')?JSON.parse(fs.readFileSync('weights.json','utf8')):{S:{},I:{}};
  const bS=new Brain(w.S),bI=new Brain(w.I);
  for(let n=0;n<N;n++){
    const seed=S0+n,rng=makeRng(seed*13+5);
    const sc=['standard','standard','standard','intro','medias'][n%5];
    const lv=['easy','medium','hard'];const aS=new AIAgent(S,bS,lv[n%3],{rng,learn:true}),aI=new AIAgent(I,bI,lv[(n+1)%3],{rng,learn:true});
    const hc=sc==='standard'?[{},{control:2},{control:4},{fatigue:2},{control:6}][n%5]:{};
    const rnd=process.env.RANDOM?(()=>{let a=seed*7919+3;const r=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296};
      return {async ask(g,q){return Math.floor(r()*q.options.length)},async multi(g,q){const k=q.min+Math.floor(r()*(Math.min(q.max,q.items.length)-q.min+1));return q.items.slice().sort(()=>r()-.5).slice(0,k)}}}):null;
    const g=new Game({seed,scenario:sc,handicap:hc,agents:rnd?{S:rnd(),I:rnd()}:{S:aS,I:aI}});instrument(g,seed);
    F.scen[sc]=(F.scen[sc]||0)+1;
    try{await g.run()}catch(e){if(e.constructor.name!=='GameEnd'&&e.message!=='inv')issue(seed,'excepción',(e.stack||e.message).split('\n').slice(0,4).join(' | '))}
    F.games++;
    if(g.over){const wn=g.over.winner;F.wins[wn||'none']++;const r=g.over.reason.replace(/\(.*\)/,'').replace(/\d/g,'#');F.reasons[r]=(F.reasons[r]||0)+1;
      // oráculo fin de partida
      const rs=g.over.reason;
      if(/Séptima/.test(rs)){const exp=g.control>g.fatigue?S:(g.fatigue>g.control?I:null);if(exp!==wn)issue(seed,'final','ganador '+wn+' esperado '+exp)}
      if(/Fatiga soviética 9/.test(rs)&&g.fatigue<9)issue(seed,'final','fin por Fatiga con '+g.fatigue);
      if(/Control soviético 9/.test(rs)&&g.control<9)issue(seed,'final','fin por Control con '+g.control);
      if(/Kabul/.test(rs)&&ctl(g,'kabul')!==I)issue(seed,'final','fin por Kabul sin control insurgente');
      if(/No quedan/.test(rs)&&AREAS.some(a=>afg(a)&&g.at[a].some(i=>g.blocks[i].side===I)))issue(seed,'final','fin sin insurgentes pero quedan');
      if(sc!=='intro'&&/Séptima/.test(rs)&&g.geneva!==7)issue(seed,'final','Ginebra '+g.geneva);
    }else issue(seed,'final','la partida terminó sin g.over');
  }
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));
  console.log(JSON.stringify({games:F.games,turns:F.turns,geneva:F.geneva,decisions:F.decisions,wins:F.wins,reasons:F.reasons,issues:F.issues.length}));
  console.log(F.issues.slice(0,15).map(x=>JSON.stringify(x)).join('\n'));
})();

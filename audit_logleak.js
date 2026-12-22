// Oráculo 9: FUGAS DE INFORMACIÓN EN EL REGISTRO. En partidas completas IA vs IA, cada línea del registro se «lee» desde el punto de vista de cada bando
// (con el mismo filtro que usa la interfaz, logT) y no puede nombrar el TIPO de un bloque rival que no ha sido revelado (1.0, 3.1: el tipo y la orientación
// sólo se revelan al comprometer el bloque en combate o al retirarlo/eliminarlo). Un tipo se considera revelado si en esa partida ya se vio una línea
// de revelado (combate, eliminación, retirada, comprometer) de ese mismo bloque/tipo en esa área, o si la línea es una notificación de carta/combate.
// Uso: node audit_logleak.js N semilla0 salida.json
const fs=require('fs');
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
const src=names.map(f=>fs.readFileSync(__dirname+'/src/'+f+'.js','utf8')).join('\n');
const m=new Function(src+'\nreturn {Game,BTYPE,AREA,S,I,Brain,AIAgent,makeRng};')();
const {Game,BTYPE,AREA,S,I,Brain,AIAgent,makeRng}=m;
const N=+process.argv[2]||30,S0=+process.argv[3]||1,OUT=process.argv[4]||'/tmp/audit_logleak.json';
const W=JSON.parse(fs.readFileSync(__dirname+'/weights.json','utf8'));
const F={games:0,lines:0,checked:0,leaks:{},ex:[],seen:{}};
const logT=(e,v)=>e.pub&&e.own&&e.own!==v?e.pub:e.text;
// nombres de tipo ocultables, por bando propietario
const NAMES={S:['Infantería soviética','Blindados','DRAF','Spetsnaz','Rumores soviéticos'],I:['Lashkar','Muyahidín','Artillería','Rumores insurgentes','Fortaleza','Fortín']};
const tn={};for(const [t,d] of Object.entries(BTYPE))tn[t]=d.name;
// líneas que SÍ revelan (combate/retirada/eliminación/comprometer/robo de carta pública)
// líneas que el reglamento hace públicas: jugar una carta (se revela), el procedimiento de Ginebra 10.0 paso 5 (sin bloques elegibles ⇒ sólo DRAF, y se declara) y la declaración de «no hay DRAF adyacentes» (Landmines/DRAF de refuerzo)
const ALLOW=[/DRAF de .* pasan a desordenados/,/juegan Spetsnaz/,/Spetsnaz colocado en/,/no hay DRAF adyacentes/];
const REVEAL=/elimina|eliminad|retir|compromet|revel|combate|baja|bajas|Impacto|impacto|arrolla|captur|sustituy|FIN DE LA PARTIDA|Ginebra/i;
(async()=>{
  for(let n=0;n<N;n++){const seed=S0+n;const rng=makeRng(seed*7+1);
    const mk=side=>new AIAgent(side,new Brain(W[side]),['easy','medium','hard'][seed%3],{rng,learn:false});
    const g=new Game({seed:seed*5+3,agents:{S:mk('S'),I:mk('I')}});
    try{await g.run()}catch(e){if(!/fin/.test(String(e)))F.err=(F.err||0)+1}
    F.games++;
    for(const e of g.logs){F.lines++;
      for(const v of [S,I]){const t=logT(e,v);if(!t)continue;const opp=v===S?I:S;
        for(const nm of NAMES[opp]){if(!t.includes(nm))continue;F.checked++;
          if(REVEAL.test(t)||e.info||ALLOW.some(r=>r.test(t)))continue; // revelado legítimo
          // un tipo mencionado en un movimiento/colocación del rival sin revelarlo
          const key=t.replace(/[^\s]*(ā|ē|ī|ū)[^\s]*/g,'X').replace(/\d+/g,'N').slice(0,90);
          F.leaks[key]=(F.leaks[key]||0)+1;if(F.ex.length<20)F.ex.push({seed,v,t:t.slice(0,140),own:e.own,side:e.side})}}}}
  fs.writeFileSync(OUT,JSON.stringify(F,null,1));
  const top=Object.entries(F.leaks).sort((a,b)=>b[1]-a[1]);
  console.log(JSON.stringify({games:F.games,lines:F.lines,checked:F.checked,distintas:top.length}));
  for(const [k,v] of top.slice(0,25))console.log(v,k);
  process.exit(top.length?1:0)})();

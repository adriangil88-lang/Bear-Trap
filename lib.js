const fs=require('fs');
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
const SRCD=process.env.BT_SRC||__dirname;const src=names.map(f=>fs.readFileSync(SRCD+'/src/'+f+'.js','utf8')).join('\n');
const RET='\nreturn {Game,GameEnd,BTYPE,AREAS,AREA,ADJ,S,I,Brain,AIAgent,LEVELS,outcomeReward,makeRng};';
if(process.env.BT_BUNDLE){ // modo cobertura: el motor se carga como módulo con nombre de archivo propio
  const f=process.env.BT_BUNDLE;fs.writeFileSync(f,'module.exports=function(){'+src+RET+'}');module.exports=require(f)();
}else module.exports=new Function(src+RET)();

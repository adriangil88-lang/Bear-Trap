const fs=require('fs');
const names=['00_map','01_core','02_game','02b_scen','03_turn','04_move','05_combat','06_cards','07_ai','08_undo'];
const src=names.map(f=>fs.readFileSync(__dirname+'/src/'+f+'.js','utf8')).join('\n');
module.exports=new Function(src+'\nreturn {Game,GameEnd,BTYPE,AREAS,AREA,ADJ,S,I,Brain,AIAgent,LEVELS,outcomeReward,makeRng};')();

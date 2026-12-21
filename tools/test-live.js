const assert=require('node:assert/strict');
global.window=global;
global.document={querySelector:()=>true};
global.location={href:'http://localhost/'};
require('../js/chess-core');
require('../js/analysis');
let worker;
global.Worker=class {
  constructor(){worker=this;this.log=[]}
  postMessage(cmd){this.log.push(cmd)}
  emit(data){this.onmessage({data})}
  terminate(){this.closed=true}
};
for(const level of [1200,1500,1700,2000]){
  const game=new ChessGame();
  let chosen,score;
  liveSearch(game,level,v=>score=v,m=>chosen=m.san,assert.fail,true);
  worker.emit('uciok');worker.emit('readyok');
  worker.emit('info depth 10 score cp 35 pv e2e4');
  worker.emit('bestmove e2e4');
  assert.equal(score,35);
  assert(worker.log.includes(level===1200?'setoption name Skill Level value 0':'setoption name UCI_Elo value '+level));
  assert.equal(worker.log.includes('setoption name UCI_LimitStrength value true'),level!==1200);
  worker.emit('info depth 6 score cp 2 pv d2d4');
  worker.emit('bestmove g1f3 ponder d7d5');
  assert.equal(chosen,'Nf3');
  assert.equal(score,35);
  assert.equal(game.history().length,0);
  assert(worker.closed);
}
for(const level of [1200,1500,1700,2000]){
  const game=new ChessGame();
  let chosen,depth;
  liveSearch(game,level,()=>{},(move,why,d)=>{chosen=move.san;depth=d},assert.fail);
  worker.emit('uciok');worker.emit('readyok');
  worker.emit('info depth 11 score cp 30 pv e2e4');
  worker.emit('bestmove e2e4');
  assert(worker.log.includes('setoption name Skill Level value 20'));
  assert(!worker.log.some(s=>/UCI_Elo|LimitStrength value true|Skill Level value 0/.test(s)));
  assert.equal(worker.log.at(-1),'go nodes '+hintNodes[level]);
  worker.emit('info depth 16 multipv 1 score cp 32 pv d2d4');
  worker.emit('bestmove d2d4');
  assert.equal(chosen,'d4');
  assert.equal(depth,16);
}
assert(hintNodes[1200]<hintNodes[1500]&&hintNodes[1500]<hintNodes[1700]&&hintNodes[1700]<hintNodes[2000]);
liveSearch(new ChessGame(),1200,assert.fail,assert.fail,assert.fail);
stopAnalysis();worker.emit('bestmove e2e4');assert(worker.closed);
console.log('Live coach level, evaluation and cancellation tests passed');

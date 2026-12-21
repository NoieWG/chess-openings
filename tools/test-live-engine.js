// Exercise the actual bundled WASM through the same UCI exchange used by liveSearch.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const readline=require('node:readline');
const path=require('node:path');
global.window=global;
global.document={querySelector:()=>true};
global.location={href:'http://localhost/'};
require('../js/chess-core');
require('../js/analysis');
global.Worker=class {
  constructor(url){
    this.proc=spawn(process.execPath,[path.join(__dirname,'..',url.pathname)]);
    readline.createInterface({input:this.proc.stdout}).on('line',data=>this.onmessage({data}));
    this.proc.on('error',()=>this.onerror());
    this.proc.stderr.pipe(process.stderr);
  }
  postMessage(cmd){this.proc.stdin.write(cmd+'\n')}
  terminate(){this.proc.kill()}
};
const line='e4 c5 Nf3 Nc6 Nc3 g6 g3 Bg7 d4 d6 dxc5 dxc5 Nd5 Bg4 Qd3 e6 Nf6+ Bxf6 Qxd8+ Rxd8 Bg5 Bxf3 Bxf6 Nxf6 Rg1 Nxe4 Bd3 Nb4 c3 Nxd3+ Kf1 O-O b4'.split(' ');
function check(n,level,bot=false){
  const g=new ChessGame();
  line.slice(0,n).forEach(s=>assert(g.move(s)));
  return new Promise((resolve,reject)=>{
    let evaluation;
    liveSearch(g,level,v=>evaluation=v,(m,why,depth)=>{
      resolve({move:m.san,depth,evaluation});
    },()=>reject(Error('Stockfish failed')),bot);
  });
}
(async()=>{
  const opening=await check(9,1700);
  assert.equal(opening.move,'cxd4');
  assert.deepEqual(await check(9,1700),opening);
  for(const n of [9,13,25,31,33]){
    const result=await check(n,1700),deep=await check(n,2000);
    console.log((n+1)/2,result.move,result.depth,deep.move,deep.depth);
    assert.equal(result.evaluation,deep.evaluation);
    if(n>=31)assert.equal(result.move,'Nd2#');
  }
  for(const level of [1200,1500,1700,2000]){
    assert((await check(9,level)).depth>0);
    assert((await check(9,level,true)).move);
  }
})().catch(err=>{console.error(err);process.exitCode=1});

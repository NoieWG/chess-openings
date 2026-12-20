const assert=require('node:assert/strict');
global.window=global;
global.location={hash:'',search:'?tgWebAppStartParam=player_Example'};
const store=new Map();
global.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
require('../js/sync');
const sample=(time,result='0-1')=>'[Event "Test"]\n[White "Opponent"]\n[Black "Example"]\n[EndDate "2026.12.20"]\n[EndTime "'+time+'"]\n[Result "'+result+'"]\n\n1. e4 c5 '+result;
(async()=>{
  assert.equal(chessSync.player(),'Example');
  location.search='';
  assert.equal(chessSync.player(),'Example');
  const early=sample('01:00:00'),late=sample('16:35:00');
  let data=[early,late,sample('21:00:00','*')].join('\n\n'),calls=0;
  global.fetch=async url=>{
    calls++;assert.ok(url.endsWith('/pgn'));
    return {ok:true,text:async()=>data};
  };
  const [games]=await Promise.all([chessSync.update('Example'),chessSync.update('example')]);
  assert.equal(calls,1);
  assert.equal(games.length,2);
  assert.equal(games[0].pgn,late);
  data=early;
  assert.equal((await chessSync.update('example'))[0].pgn,late);
  global.fetch=async()=>{throw Error('offline')};
  await assert.rejects(chessSync.update('example'));
  assert.equal(chessSync.cached('Example')[0].pgn,late);
  assert.deepEqual(chessSync.cached('other'),[]);
  console.log('Sync tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});

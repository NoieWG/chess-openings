(function(){
  const valid=name=>/^[a-z0-9_-]{1,50}$/i.test(name||'');
  const get=k=>{try{return localStorage.getItem(k)}catch{return null}};
  function player(){
    const hash=new URLSearchParams(location.hash.slice(1));
    const param=window.Telegram?.WebApp?.initDataUnsafe?.start_param||hash.get('tgWebAppStartParam')||new URLSearchParams(location.search).get('tgWebAppStartParam');
    const link=hash.get('player')||param?.match(/^player_(.+)$/)?.[1];
    const saved=get('chesscom');
    if(valid(saved))return saved;
    if(!valid(link))return '';
    try{localStorage.setItem('chesscom',link)}catch{}
    return link;
  }
  const cacheKey=name=>'games-v1:'+name.toLowerCase();
  function cached(name){
    try{return JSON.parse(get(cacheKey(name)))?.games||[]}catch{return []}
  }
  function parse(text,name){
    const games=[];
    for(const pgn of text.trim().split(/(?=^\[Event\s+")/m)){
      const headers=Object.fromEntries([...pgn.matchAll(/^\[(\w+) "([^"]*)"\]/gm)].map(m=>[m[1],m[2]]));
      const {White,Black,Result,EndDate,EndTime,Variant,FEN}=headers;
      if(FEN||Variant&&!/^(standard|chess)$/i.test(Variant)||!White||!Black||
        ![White,Black].some(x=>x.toLowerCase()===name.toLowerCase())||
        !['1-0','0-1','1/2-1/2'].includes(Result))continue;
      const end_time=Date.parse(String(EndDate).replaceAll('.','-')+'T'+EndTime+'Z')/1000;
      if(Number.isFinite(end_time))games.push({end_time,white:{username:White},black:{username:Black},pgn:pgn.trim()});
    }
    return games.sort((a,b)=>b.end_time-a.end_time);
  }
  async function download(path,format){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
    try{
      const r=await fetch('https://api.chess.com/pub/player/'+path,{credentials:'omit',cache:'no-cache',signal:ctrl.signal});
      if(!r.ok)throw Error('Chess.com · '+r.status);
      return format==='text'?await r.text():await r.json();
    }finally{clearTimeout(timer)}
  }
  async function downloadMonth(name,month){
    const path=name.toLowerCase()+'/games/'+month;
    try{
      const games=parse(await download(path+'/pgn','text'),name);
      if(games.length)return games;
    }catch{}
    const data=await download(path);
    return data.games.filter(g=>g.rules==='chess'&&g.pgn).sort((a,b)=>b.end_time-a.end_time);
  }
  function merge(fresh,old){
    const unique=new Map();
    for(const g of [...old,...fresh]){
      const key=[g.end_time,g.white.username.toLowerCase(),g.black.username.toLowerCase()].join('/');
      unique.set(key,g);
    }
    return [...unique.values()].sort((a,b)=>b.end_time-a.end_time);
  }
  async function monthly(name,month){
    const fresh=await downloadMonth(name,month);
    const saved=cached(name).filter(g=>new Date(g.end_time*1000).toISOString().slice(0,7).replace('-','/')===month);
    return merge(fresh,saved);
  }
  const pending=new Map();
  async function latest(name){
    const now=new Date(),month=now.toISOString().slice(0,7).replace('-','/');
    let fresh;
    try{fresh=await monthly(name,month)}catch{}
    if(!fresh?.length){
      const archives=await download(name.toLowerCase()+'/games/archives');
      const m=archives.archives.at(-1)?.slice(-7);
      if(!m)return [];
      if(!/^\d{4}\/\d{2}$/.test(m))throw Error();
      fresh=await monthly(name,m);
    }
    const games=merge(fresh,cached(name)).slice(0,30);
    try{localStorage.setItem(cacheKey(name),JSON.stringify({games}))}catch{}
    return games;
  }
  function update(name){
    const key=name.toLowerCase();
    if(!valid(name))return Promise.reject(Error('Проверь ник Chess.com.'));
    if(!pending.has(key))pending.set(key,latest(name).finally(()=>pending.delete(key)));
    return pending.get(key);
  }
  function watch(el,name,render){
    let busy=false,last=0;
    const sync=async(force=false)=>{
      if(busy||!el.isConnected||document.hidden||!force&&Date.now()-last<60000)return;
      busy=true;last=Date.now();
      render(cached(name),'Проверяю новые партии…');
      try{
        const games=await update(name);
        if(el.isConnected)render(games,games.length?'Обновлено в '+new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'}):'Завершённых партий пока нет.');
      }catch{
        if(el.isConnected)render(cached(name),'Нет связи с Chess.com. Повторю автоматически.');
      }finally{busy=false}
    };
    const resume=()=>sync();
    const timer=setInterval(resume,90000);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('focus',resume);
    window.Telegram?.WebApp?.onEvent?.('activated',resume);
    const cleanup=new MutationObserver(()=>{
      if(el.isConnected)return;
      clearInterval(timer);document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('focus',resume);window.Telegram?.WebApp?.offEvent?.('activated',resume);cleanup.disconnect();
    });
    cleanup.observe(document.getElementById('app'),{childList:true,subtree:true});
    render(cached(name),'Ожидаю обновления…');
    sync();
    return ()=>sync(true);
  }
  window.chessSync={player,monthly,parse,watch,update,cached};
})();

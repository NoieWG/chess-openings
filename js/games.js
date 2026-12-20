(function(){
  function tag(pgn,name){
    return pgn.match(new RegExp('^\\s*\\['+name+'\\s+"([^"]*)"\\s*\\]','m'))?.[1]||'';
  }
  window.parseGame=pgn=>{
    if(pgn.length>500000||tag(pgn,'FEN')||/\[Event\s+"/g.test(pgn.replace(/\[Event\s+"/,'')))
      throw Error('Вставь одну обычную партию из начальной позиции.');
    const raw=pgn.replace(/^\s*\[.*\]\s*$/gm,' ').replace(/\{[^}]*\}|;[^\n]*/g,' ');
    let line='',depth=0;
    for(const c of raw){
      if(c==='(')depth++;
      else if(c===')')depth--;
      else if(!depth)line+=c;
      if(depth<0)break;
    }
    if(depth)throw Error('Проверь скобки в PGN.');
    const game=new ChessGame(),moves=[];
    for(const token of line.replace(/\$\d+|\d+\.+|[!?]/g,' ').trim().split(/\s+/)){
      if(!token||/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token))break;
      const m=game.move(token.replace(/0/g,'O'));
      if(!m||moves.length>=1200)throw Error('Не удалось прочитать ход '+(1+(moves.length>>1))+' · '+token.slice(0,20));
      moves.push(m);
    }
    if(!moves.length)throw Error('Вставь PGN или список ходов.');
    return moves;
  };
  function node(type,text='',cls=''){
    const e=document.createElement(type);e.className=cls;e.textContent=text;return e;
  }
  async function request(path){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
    let res;
    try{res=await fetch('https://api.chess.com/pub/player/'+path,{credentials:'omit',signal:ctrl.signal})}
    finally{clearTimeout(timer)}
    if(!res.ok)throw Error(res.status===404?'Игрок или архив не найден. Проверь ник.':'Архив временно недоступен.');
    return res.json();
  }
  window.latestCard=(panel,ui)=>{
    const name=chessSync.player();
    if(!name)return;
    const card=node('section','','card-block analysis');
    const info=node('strong'),status=node('small'),actions=node('div','','switches');
    let latest;
    const start=ui.btn('Разобрать партию',()=>myGames(ui,latest.pgn),true);
    const refresh=ui.btn('Обновить',()=>reload());
    actions.append(start,refresh);
    card.append(node('small','ПОСЛЕДНЯЯ ПАРТИЯ · '+name),info,actions,status);
    panel.append(card);
    const reload=chessSync.watch(card,name,(games,message)=>{
      latest=games[0]||latest;
      start.hidden=!latest;refresh.disabled=message.startsWith('Проверяю');
      status.textContent=message;
      info.textContent=latest?latest.white.username+' — '+latest.black.username+' · '+tag(latest.pgn,'Result'):'';
      if(latest)status.textContent+=' · Игра от '+new Date(latest.end_time*1000).toLocaleString('ru');
    });
  };
  window.myGames=({screen,btn,home,position,explore},initial)=>{
    let imported=[],nick='',months=[],month='',games=[],pgn='',side='white',moves=[],report=null,index=0;
    let stopScan,partial=[],paint,finalMate,failed=false,deep=false;
    function stop(){stopScan?.();stopScan=null}
    nick=chessSync.player();
    function setGame(text){
      moves=parseGame(text);pgn=text;report=null;index=0;partial=[];failed=deep=false;finalMate=undefined;
      side=nick&&tag(text,'Black').toLowerCase()===nick.toLowerCase()?'black':'white';
    }
    function library(){
      stop();
      const el=screen('Мои партии',home);
      const form=node('section','','card-block analysis');
      const input=node('input'),select=node('select'),status=node('small'),list=node('div');
      input.placeholder='Ник на Chess.com';input.value=nick;input.autocapitalize='none';
      input.setAttribute('aria-label',input.placeholder);
      select.setAttribute('aria-label','Месяц');
      const load=btn('Загрузить партии',()=>{
        const name=input.value.trim();
        if(!/^[a-z0-9_-]{1,50}$/i.test(name)){status.textContent='Укажи ник без адреса сайта.';return}
        if(name===nick)return fetchGames(true);
        nick=name;month='';months=[];games=[];library();
      },true);
      form.append(node('strong','Chess.com'),input,load,node('small','Только публичные партии. Ник сохранится на этом устройстве. Свежие игры могут появиться с задержкой.'),select,status,list);
      const paste=node('section','','card-block analysis'),area=node('textarea'),file=node('input'),msg=node('small');
      area.rows=4;area.placeholder='1. e4 c5 2. Nf3 d6 …';area.value=imported.length>1?'':pgn;
      file.type='file';file.accept='.pgn,.txt';
      file.onchange=async()=>{
        try{if(file.files[0].size>5000000)throw Error();area.value=await file.files[0].text();readArchive()}
        catch{msg.textContent='Выбери PGN до 5 МБ.'}
      };
      function open(text){
        try{
          setGame(text);review();
        }catch(e){msg.textContent=e.message;msg.scrollIntoView()}
      }
      const archive=node('div');
      function drawArchive(){
        archive.replaceChildren();
        if(imported.length<2)return;
        archive.append(node('strong','Партий в PGN · '+imported.length));
        let i=0;
        function more(){
          for(const text of imported.slice(i,i+15)){
            const label=(++i)+'. '+(tag(text,'White')||'Белые')+' — '+(tag(text,'Black')||'Чёрные')+' · '+tag(text,'Result');
            archive.append(btn(label,()=>open(text)));
          }
          if(i<imported.length){
            const next=btn('Ещё партии',()=>{next.remove();more()});archive.append(next);
          }
        }
        more();
      }
      function readArchive(){
        msg.textContent='';
        if(area.value.length>5000000){msg.textContent='Выбери PGN до 5 МБ.';return}
        imported=area.value.trim().split(/(?=^\[Event\s+")/m);
        drawArchive();
        if(imported.length===1)open(imported[0]);
      }
      drawArchive();
      paste.append(node('strong','Вставить партию или открыть файл'),node('small','На Chess.com открой завершённую партию, выбери «Поделиться» и скопируй PGN. Подойдут и список ходов, и файл с несколькими партиями.'),area,file,btn('Открыть PGN',readArchive),msg,archive);
      el.append(form,paste);
      function draw(){
        select.replaceChildren();select.hidden=!months.length;
        for(const m of months)select.add(new Option(m,m,false,m===month));
        list.replaceChildren();
        if(!month)return;
        status.textContent='Партий · '+games.length;
        let count=0;
        function page(){
          for(const g of games.slice(count,count+10)){
            const label=new Date(g.end_time*1000).toLocaleDateString('ru')+' · '+g.white.username+' — '+g.black.username+' · '+tag(g.pgn,'Result');
            list.append(btn(label,()=>open(g.pgn)));
          }
          count+=10;
          if(count<games.length){const more=btn('Ещё партии',()=>{more.remove();page()});list.append(more)}
        }
        page();
      }
      async function fetchGames(refresh){
        input.disabled=select.disabled=load.disabled=true;list.replaceChildren();status.textContent='Читаю архив…';
        try{
          if(refresh){
            const name=input.value.trim();
            if(!/^[a-z0-9_-]{1,50}$/i.test(name))throw Error('Укажи ник без адреса сайта.');
            nick=name;
            try{localStorage.setItem('chesscom',nick)}catch{}
            const recent=chessSync.cached(nick);
            month='Недавние';months=[month];games=recent;draw();
            status.textContent='Проверяю партии…';
            const latest=await chessSync.update(name);
            if(!el.isConnected)return;
            games=latest;
            months=['Недавние',...new Set(games.map(g=>new Date(g.end_time*1000).toISOString().slice(0,7).replace('-','/')))];
            draw();
            let data;
            try{data=await request(name.toLowerCase()+'/games/archives')}catch{return}
            if(!el.isConnected)return;
            months=data.archives.map(s=>s.slice(-7)).filter(s=>/^\d{4}\/\d{2}$/.test(s)).reverse();
            months=[...new Set(['Недавние',...months,...Array.from(select.options,o=>o.value)])];draw();return;
          }
          status.textContent='Загружаю партии…';
          games=await chessSync.monthly(nick,month);draw();
        }catch(e){status.textContent=(e instanceof TypeError?'Браузер не получил архив Chess.com.':e.message)+' Можно вставить PGN ниже.'}
        finally{input.disabled=select.disabled=load.disabled=false}
      }
      select.onchange=()=>{month=select.value;games=[];if(month==='Недавние'){games=chessSync.cached(nick);draw()}else fetchGames(false)};
      draw();
      if(nick&&(!month||month==='Недавние'))fetchGames(true);
      const watched=nick;
      if(watched)chessSync.watch(list,watched,(latest,message)=>{
        if(watched!==nick||month!=='Недавние'||input.disabled||nick.toLowerCase()!==input.value.trim().toLowerCase())return;
        if(latest.length&&latest[0].end_time> (games[0]?.end_time||0)){games=latest;draw()}
        status.textContent='Партий · '+games.length+' · '+message;
      });
    }
    function review(){
      const el=screen('Разбор партии',library),current=moves[index];
      const path=moves.slice(0,index).map(m=>m.san);
      function branch(s){
        if(s===current?.san)return go(index+1);
        stop();
        explore([...path,s],side,null,()=>review(),[],current?()=>go(index+1):null);
      }
      const nav=node('div','','switches');
      function go(i){index=Math.max(0,Math.min(moves.length,i));review()}
      const jump=node('select');jump.setAttribute('aria-label','Перейти к позиции');
      moves.forEach((m,i)=>jump.add(new Option((1+(i>>1))+(i%2?'… ':'. ')+m.san,i)));
      jump.add(new Option('Финал',moves.length));jump.value=index;jump.onchange=()=>go(+jump.value);
      const prev=btn('‹ Назад',()=>go(index-1)),next=btn('Следующий ›',()=>go(index+1));
      prev.disabled=!index;next.disabled=!current;
      nav.append(prev,jump,next);
      const dock=node('div','','review-dock');
      el.append(node('strong',(tag(pgn,'White')||'Белые')+' — '+(tag(pgn,'Black')||'Чёрные')+'  '+tag(pgn,'Result')),dock);
      const board=position(el,path,side,branch);
      const meter=evalBar(dock,board.game);
      dock.append(nav);
      const box=node('section','','card-block analysis');
      el.append(box);
      if(current)box.append(node('strong',(current.color==='w'?'Белые':'Чёрные')+' сыграли '+current.san+' — '+readMove(current)));
      if(current)box.append(btn(deep?'Скрыть варианты':'Сравнить этот ход со Stockfish',()=>{deep=!deep;review()}));
      const summary=node('section','','card-block analysis');
      const progress=node('small','Запускаю Stockfish…');
      let detailed=false;
      paint=()=>{
        if(!el.isConnected)return;
        if(!detailed){
          const row=(report||partial)[index];
          if(row)meter(row.score,row.mate);
          else if(report&&!current)meter(-report.at(-1).after,finalMate);
          else if(failed)meter(null);
        }
        if(!report&&!failed)progress.textContent='Stockfish · проверено '+partial.length+' из '+moves.length;
        if(report||failed)drawReport();
      };
      if(deep&&current)analysisPanel(el,board,branch,window.replyCards.get(path.join(' ')),btn,current.san,(v,m)=>{
        if(v!==null)detailed=true;
        meter(v,m);
      });
      el.append(summary);
      summary.append(progress);
      paint();
      if(!report&&!failed&&!stopScan){
        stopScan=scanGame(moves,(_,n,rows)=>{partial=rows;paint()},
          (rows,mate)=>{report=rows;finalMate=mate;stopScan=null;paint()},
          ()=>{failed=true;stopScan=null;paint()});
      }
      function drawReport(){
        summary.replaceChildren(btn('Я играю за '+(side==='white'?'белых':'чёрных')+' · сменить',()=>{side=side==='white'?'black':'white';review()}));
        if(failed){
          summary.append(btn('Повторить анализ',()=>{failed=false;review()}));
          return;
        }
        const fmt=v=>Math.abs(v)===10000?(v>0?'мат сопернику':'мат нам'):(v>0?'+':'')+(v/100).toFixed(2);
        const turns=report.filter(r=>moves[r.i].color===side[0]);
        const drops=turns.filter(r=>r.loss>=80).sort((a,b)=>b.loss-a.loss);
        summary.append(node('strong','Стоит проверить · '+drops.length+' из '+turns.length+' ходов'),
          node('small','Показаны падения оценки на 0,8 пешки и больше с точки зрения выбранного цвета. Это приблизительный расчёт. Открой момент и сравни варианты глубже.'));
        for(const r of drops){
          const m=moves[r.i];
          const label=(1+(r.i>>1))+(r.i%2?'… ':'. ')+m.san+' · '+fmt(r.score)+' → '+fmt(r.after)+' · проверить '+r.best;
          summary.append(btn(label,()=>go(r.i),index===r.i));
        }
      }
    }
    if(initial){
      try{setGame(initial);review();return}catch{}
    }
    library();
  };
})();

(function(){
  const base=new URL(document.querySelector('script[src*="js/analysis.js"]')?'engine/':'../engine/',location.href);
  const file='stockfish-17.1-lite-single-03e3232.js';
  const uci=m=>m.from+m.to+(m.promotion||'');
  const decode=s=>({from:s.slice(0,2),to:s.slice(2,4),promotion:s[4]});
  const names={p:'пешку',n:'коня',b:'слона',r:'ладью',q:'ферзя',k:'короля'};
  window.readMove=m=>{
    const piece={p:'пешка',n:'конь',b:'слон',r:'ладья',q:'ферзь',k:'король'}[m.piece];
    let text=piece+' с '+m.from+(m.captured?' берёт '+names[m.captured]+(m.flags.includes('e')?' на проходе, переходя на ':' на '):' идёт на ')+m.to;
    if(m.san.startsWith('O-O'))text=(m.to[0]==='g'?'короткая':'длинная')+' рокировка, король на '+m.to+', ладья на '+(m.to[0]==='g'?'f':'d')+m.to[1];
    if(m.promotion)text+=', превращается в '+names[m.promotion];
    return text+(m.san.endsWith('#')?' — мат':m.san.endsWith('+')?' — шах':'');
  };
  // Inputs are relative to the side to move. Keep the white segment on the left.
  window.positionBalance=(score,turn,mate)=>{
    if(!Number.isFinite(score))return {text:'Stockfish считает…',width:null};
    const white=turn==='w'?score:-score;
    const leader=white>0?'Белые':'Чёрные';
    if(Math.abs(white)===10000)return {text:leader+' · '+(mate===0?'мат':mate?'мат за '+Math.abs(mate):'форсированный мат'),width:white>0?100:0};
    const value=(Math.abs(white)/100).toFixed(2).replace('.',',');
    const text=white===0?'Равенство · 0,00':leader+' +'+value+(Math.abs(white)<30?' · почти равно':'');
    return {text,width:50+48*Math.tanh(white/450)};
  };
  window.evalBar=(el,game)=>{
    const bar=document.createElement('div');bar.className='eval-bar';el.append(bar);
    bar.innerHTML='<div class="eval-caption"><span>Белые</span><strong role="status"></strong><span>Чёрные</span></div><div class="eval-track"><div></div></div>';
    const label=bar.querySelector('strong'),fill=bar.querySelector('.eval-track div');
    const turn=game.turn(),terminal=!game.legal().length;
    function update(score,mate){
      const result=positionBalance(score,turn,mate);
      label.textContent=result.text;
      fill.parentNode.hidden=result.width===null;
      fill.style.width=result.width+'%';
    }
    if(terminal){
      if(game.inCheck())update(-10000,0);
      else{update(0);label.textContent='Пат · ничья'}
    }else update();
    return (score,mate)=>{
      if(terminal)return;
      if(score===null){if(fill.parentNode.hidden)label.textContent='Оценка недоступна';return}
      update(score,mate);
    };
  };
  let cancel=()=>{};
  window.stopAnalysis=()=>cancel();
  // Each score is relative to the player about to move.
  window.scanGame=(moves,progress,done,error)=>{
    let worker,timer,closed=false,row;
    const scores=[],game=new ChessGame(),path=[];
    const cancel=()=>{closed=true;clearTimeout(timer);worker?.terminate()};
    function fail(){if(!closed){cancel();error()}}
    try{worker=new Worker(new URL(file,base))}catch{return fail()}
    const send=s=>worker.postMessage(s);
    function search(){
      clearTimeout(timer);timer=setTimeout(fail,30000);
      progress(path.length,moves.length,scores);
      if(!game.legal().length)return finish(game.inCheck()?-10000:0);
      row=null;
      send('position startpos'+(path.length?' moves '+path.join(' '):''));
      send('go nodes 9000');
    }
    function finish(last){
      const changes=scores.map(({score,best,mate},i)=>{
        const after=-(scores[i+1]?.score??last);
        return {i,best,score,mate,after,loss:best===moves[i].san?0:score-after};
      });
      cancel();done(changes,row?.mate);
    }
    worker.onerror=fail;
    worker.onmessage=({data})=>{
      if(closed)return;
      if(data==='uciok'){send('isready');return}
      if(data==='readyok')return search();
      const m=data.match(/score (cp|mate) (-?\d+) .*?\bpv (\S+)/);
      if(m)row={mate:m[1]==='mate'?+m[2]:undefined,score:m[1]==='mate'?Math.sign(+m[2])*10000:Math.max(-9000,Math.min(9000,+m[2])),move:m[3]};
      if(!data.startsWith('bestmove'))return;
      if(!row)return fail();
      if(path.length===moves.length)return finish(row.score);
      const best=game.move(decode(row.move));
      if(!best)return fail();
      game.undo();
      scores.push({score:row.score,mate:row.mate,best:best.san});
      const played=moves[path.length];
      game.move(played.san);path.push(uci(played));search();
    };
    timer=setTimeout(fail,45000);send('uci');return cancel;
  };
  function explain(game,m,book,fallback){
    const facts=[];
    if(m.san.endsWith('#'))return 'Мат. Король под шахом, и легальной защиты нет.';
    if(book)facts.push(book);
    if(m.san.startsWith('O-O'))facts.push('Рокировка уводит короля из центра и вводит ладью в игру.');
    if(m.captured)facts.push('Забираем '+names[m.captured]+(m.flags.includes('e')?' на проходе.':' на '+m.to+'.'));
    if(m.san.endsWith('+'))facts.push('Шах вынуждает соперника защищать короля.');
    if(m.promotion)facts.push('Пешка превращается в '+names[m.promotion]+'.');
    const index=s=>'abcdefgh'.indexOf(s[0])+8*(8-Number(s[1]));
    const attacked=s=>game.attacked(index(s),m.color);
    const threats=()=>game.sq.flatMap((piece,i)=>piece&&piece.c!==m.color&&piece.t!=='k'&&game.attacked(i,m.color)?[i]:[]);
    const before=threats();
    const old=['d4','e4','d5','e5'].filter(attacked);
    const check=game.inCheck();
    if(check)facts.push('Ход устраняет шах.');
    const was=game.attacked(index(m.from),m.color==='w'?'b':'w');
    game.move(m.san);
    const center=['d4','e4','d5','e5'].filter(s=>!old.includes(s)&&attacked(s));
    if(center.length&&!book)facts.push('Под контроль дополнительно попадает '+center.join(', ')+'.');
    if(was&&!game.attacked(index(m.to),game.turn()))facts.push('Фигура уходит из-под удара на безопасное поле '+m.to+'.');
    const fresh=threats().filter(i=>!before.includes(i));
    if(fresh.length)facts.push('Появляется нападение на '+fresh.map(i=>names[game.sq[i].t]+' '+ 'abcdefgh'[i%8]+(8-(i>>3))).join(', ')+'.');
    if(!facts.length && ['n','b'].includes(m.piece) && m.from[1]===(m.color==='w'?'1':'8'))facts.push('Лёгкая фигура выходит с первой линии. Проверь, как она участвует в борьбе за центр.');
    game.undo();
    return facts.join(' ')||fallback||'Сравни продолжения ниже. Обрати внимание, что соперник может взять или атаковать в ответ.';
  }
  // Training presets are search budgets, not measured player ratings.
  // Only the opponent uses Stockfish's randomized skill handicap.
  window.hintNodes=Object.freeze({1200:4000,1500:25000,1700:120000,2000:500000});
  window.liveSearch=(game,level,meter,done,error,opponent=false)=>{
    cancel();
    const moves=game.history({verbose:true}).map(uci);
    const legal=game.moves({verbose:true});
    const depths={1200:3,1500:12,1700:14,2000:16};
    let closed=false,worker,timer,choosing=false,score,depth;
    cancel=()=>{closed=true;clearTimeout(timer);worker?.terminate()};
    function fail(){if(!closed){cancel();error()}}
    if(!Object.hasOwn(depths,level)||!legal.length)return fail();
    try{worker=new Worker(new URL(file,base))}catch{return fail()}
    worker.onerror=fail;
    const send=s=>worker.postMessage(s);
    function search(cmd){
      send('position startpos'+(moves.length?' moves '+moves.join(' '):''));
      send(cmd);
    }
    worker.onmessage=({data})=>{
      if(closed)return;
      if(data==='uciok'){send('setoption name Hash value 16');send('isready');return}
      if(data==='readyok'){
        send('setoption name UCI_LimitStrength value false');
        send('setoption name Skill Level value 20');
        return search('go nodes 18000');
      }
      if(choosing&&!opponent){
        const info=data.match(/^info depth (\d+).*? score (cp|mate) (-?\d+)/);
        if(info)depth=+info[1];
      }
      if(!choosing){
        const match=data.match(/ score (cp|mate) (-?\d+)/);
        if(match)score=match[1]==='mate'?[Math.sign(+match[2])*10000,+match[2]]:[+match[2]];
      }
      if(!data.startsWith('bestmove '))return;
      if(!choosing){
        if(!score)return fail();
        meter(...score);choosing=true;
        send('ucinewgame');
        if(!opponent)return search('go nodes '+hintNodes[level]);
        if(level===1200)send('setoption name Skill Level value 0');
        else{
          send('setoption name UCI_LimitStrength value true');
          send('setoption name UCI_Elo value '+level);
        }
        return search('go depth '+depths[level]+' movetime '+(level===1200?150:950));
      }
      const pick=legal.find(m=>uci(m)===data.split(' ')[1]);
      if(!pick)return fail();
      cancel();done(pick,explain(game,pick,null,'Перед ходом проверь, какие шахи и взятия будут у соперника в ответ.'),depth);
    };
    timer=setTimeout(fail,30000);send('uci');
  };
  window.analysisPanel=function(el,p,next,card,btn,compare,update,onBest){
    let played=compare;
    const history=p.game.history({verbose:true});
    const legal=p.game.moves({verbose:true});
    const box=document.createElement('section');box.className='card-block analysis';el.append(box);
    if(!legal.length){box.textContent=p.game.inCheck()?'Мат. Партия окончена.':'Пат. Ничья.';return}
    const body=document.createElement('div');
    const run=btn('Найти ответ · Stockfish',()=>start(),true);
    const footer=document.createElement('small');
    footer.innerHTML='Stockfish 17.1 Lite · 7,3 МБ при первой загрузке · <a target="_blank" rel="noopener" href="https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f">Исходники</a> · <a target="_blank" rel="noopener" href="'+new URL('Copying.txt',base).href+'">GPLv3</a>';
    box.append(run,body,footer);
    if(compare||update)start();
    function start(){
      cancel();compare=played;run.disabled=true;body.textContent='Загружаю движок…';
      let worker,timer,closed=false,rows=[],complete=[],best=[],special=null;
      cancel=()=>{closed=true;clearTimeout(timer);worker?.terminate();run.disabled=false};
      function fail(){if(closed)return;cancel();update?.(null);body.textContent='Не удалось запустить движок. Проверь соединение и повтори на сайте по HTTPS.'}
      try{worker=new Worker(new URL(file,base))}catch{return fail()}
      timer=setTimeout(fail,45000);worker.onerror=fail;
      const send=s=>worker.postMessage(s);
      const pos='position startpos'+(history.length?' moves '+history.map(uci).join(' '):'');
      function search(move){
        rows=[];complete=[];special=move;if(move)played=move.san;
        body.textContent=move?'Проверяю '+move.san+'…':'Сравниваю продолжения…';
        send('setoption name MultiPV value '+(move?1:3));send(pos);
        send('go movetime '+(move?1200:1800)+(move?' searchmoves '+uci(move):''));
      }
      worker.onmessage=({data})=>{
        if(closed||!box.isConnected)return cancel();
        if(data==='uciok'){send('setoption name Hash value 16');send('isready');return}
        if(data==='readyok')return search(null);
        const match=data.match(/depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+).*? pv (.+)/);
        if(match){
          const [,d,n,type,v,line]=match;
          const moves=line.trim().split(/\s+/).slice(0,6);
          const m=legal.find(x=>uci(x)===moves[0]);
          if(m&&!special&&+n===1&&+d>=6)update?.(type==='mate'?Math.sign(+v)*10000:+v,type==='mate'?+v:undefined);
          if(m)rows[n-1]={m,d,type,v:+v,moves};
          const count=special?1:Math.min(3,legal.length);
          if(+n===count && Array.from({length:count},(_,i)=>rows[i]?.d===d).every(Boolean)
            && new Set(rows.map(r=>r.m.san)).size===count)complete=rows.slice();
        }
        if(!data.startsWith('bestmove'))return;
        const first=data.split(' ')[1];
        if(!rows[0]||special&&first!==uci(special))return fail();
        if(complete.length)rows=complete;
        if(!special)best=rows.filter((r,i)=>r&&rows.findIndex(x=>x?.moves[0]===r.moves[0])===i).sort((a,b)=>value(b)-value(a));
        if(!special&&best.length){
          onBest?.(best[0].m.san);
          const {type,v}=best[0];
          update?.(type==='mate'?Math.sign(v)*10000:v,type==='mate'?v:undefined);
        }
        function value(r){return r.type==='cp'?r.v:Math.sign(r.v)*100000-r.v}
        if(!special&&compare){
          const pick=legal.find(x=>x.san===compare);
          compare=null;
          if(pick&&!best.some(r=>r.m.san===pick.san))return search(pick);
        }
        const extra=special?rows[0]:null;
        clearTimeout(timer);run.disabled=false;run.textContent='Пересчитать';
        body.replaceChildren();
        const note=document.createElement('p');
        note.textContent='Оценка за '+(p.game.turn()==='w'?'белых':'чёрных')+'. Плюс означает преимущество этой стороны, минус — соперника. 0.00 — примерно равная позиция. Единица примерно соответствует пешке, учитывается и активность фигур.';
        body.append(note);
        const checked=extra||best.find(r=>r.m.san===played);
        if(checked===best[0])body.append('Ход '+played+' совпал с выбором движка.');
        if(checked&&checked!==best[0]&&checked.type==='cp'&&best[0].type==='cp'){
          const gap=best[0].v-checked.v;
          const cmp=document.createElement('p');
          cmp.textContent=Math.abs(gap)<35?'Оценки близки. Сравни, в каком варианте тебе понятнее план.':gap>0?'После '+checked.m.san+' оценка ниже на '+(gap/100).toFixed(2)+'. Посмотри на первый ответ соперника в этом варианте.':'При отдельной проверке оценка оказалась выше. Глубина расчёта может отличаться.';
          body.append(cmp);
        }
        p.render({arrows:[{from:best[0].m.from,to:best[0].m.to,kind:'main'}]});
        for(const [i,r] of [...best,...(extra?[extra]:[])].entries()){
          const {m,v,type,moves}=r;
          const score=type==='mate'?(v>0?'мат за ':'получаем мат за ')+Math.abs(v):(v>0?'+':'')+(v/100).toFixed(2);
          const node=document.createElement('div');
          const h=document.createElement('strong');
          h.textContent=(i===0?'Выбор движка':m.san===played?'Для сравнения':'Вариант '+(i+1))+' · '+m.san+'  '+score;
          const desc=document.createElement('p');
          const book=card?.answers.find(a=>a.san===m.san)?.why;
          desc.textContent=readMove(m)+'. '+explain(p.game,m,book);
          const pv=[],details=document.createElement('details');
          details.innerHTML='<summary>Прочитать продолжение по-русски</summary>';
          for(const s of moves){const x=p.game.move(decode(s));if(!x)break;pv.push(x.san);
            const step=document.createElement('p');
            step.textContent=(x.color==='w'?'Белые':'Чёрные')+' · '+x.san+' — '+readMove(x);
            details.append(step)}
          pv.forEach(()=>p.game.undo());
          if(pv.length>1){
            p.game.move(m.san);
            const reply=p.game.move(pv[1]);
            p.game.undo();p.game.undo();
            const effect=reply.san.endsWith('#')?'ставит мат':reply.captured?'забирает '+names[reply.captured]+' на '+reply.to:reply.san.endsWith('+')?'даёт шах':null;
            if(effect)desc.textContent+=' Ответ соперника в расчёте — '+reply.san+' ('+readMove(reply)+').';
          }
          const line=document.createElement('p');line.className='sequence';line.textContent=pv.join('  ')+' · глубина '+r.d;
          node.append(h,desc,line,details,btn('Сыграть '+m.san,()=>next(m.san)));body.append(node);
        }
        const select=document.createElement('select');select.setAttribute('aria-label','Сравнить свой ход');
        select.add(new Option('Сравнить другой ход…',''));
        for(const x of legal)if(!best.some(r=>r.m.san===x.san))select.add(new Option(x.san+' — '+readMove(x),uci(x)));
        select.onchange=()=>{if(select.value){run.disabled=true;timer=setTimeout(fail,15000);search(legal.find(x=>uci(x)===select.value))}};
        if(select.length>1)body.append(select);
      };
      send('uci');
    }
  };
})();

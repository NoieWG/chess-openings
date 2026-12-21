(function(){
  const cards=window.replyCards;
  const list=[...cards.values()].filter(c=>c.path.length);
  const good=a=>['good','best'].includes(a.verdict);
  const notation=seq=>seq.map((s,i)=>i%2?s:(i/2+1)+'. '+s).join(' ');
  const btn=(title,fn,main=false)=>{
    const b=document.createElement('button');
    b.className='btn'+(main?' primary':''); b.textContent=title; b.onclick=fn; return b;
  };
  const day=()=>Math.floor(Date.now()/86400000);
  // Небольшая запись на позицию, отдельно от прогресса каталога.
  const key=c=>'reply:'+c.id;
  const stats=c=>{try{return JSON.parse(localStorage.getItem(key(c)))||[0,0,0]}catch{return [0,0,0]}};
  const due=c=>stats(c)[1]<=day() && stats(c)[2]>0;
  window.replyHome=function(panel,home,frame,catalog,basics){
    let filter='all',level='start';
    function menu(){
      const pool=list.filter(c=>(filter==='all'||c.side===filter)&&(level==='all'||c.goal));
      const review=pool.filter(due);
      const learned=pool.filter(c=>stats(c)[0]>=3).length;
      panel.innerHTML='<section class="coach"><div class="eyebrow">Дебютная тренировка</div><h2>Найди ответ сопернику</h2><p>Что изменил последний ход? Проверь шахи, взятия и угрозы, затем сделай ход на доске.</p><div class="switches"></div><div class="switches"></div><div class="metrics"></div><div class="launch"></div></section>';
      const switches=panel.querySelectorAll('.switches');
      function options(el,items,value,set){
        for(const [k,t] of items){
          const b=btn(t,()=>{set(k);menu()});
          b.setAttribute('aria-pressed',k===value);el.append(b);
        }
      }
      options(switches[0],[['start','Старт · 24'],['all','Все · '+list.length]],level,v=>level=v);
      options(switches[1],[['all','Оба цвета'],['white','Белые'],['black','Чёрные']],filter,v=>filter=v);
      panel.querySelector('.metrics').textContent='Закреплено '+learned+' из '+pool.length+'  ·  К повторению '+review.length;
      const launch=panel.querySelector('.launch');
      const mix=items=>items.map(c=>[Math.random(),c]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
      const fresh=pool.filter(c=>!stats(c)[2]);
      const queue=[...mix(review),...mix(fresh),...pool.filter(c=>!due(c)&&stats(c)[2]).sort((a,b)=>stats(a)[1]-stats(b)[1])];
      launch.append(btn('Начать серию · 5 позиций',()=>session(queue.slice(0,5)),true));
      if(review.length)launch.append(btn('Повторить трудные',()=>session(review.slice(0,10))));
      const gameUI={screen,btn,home,position,explore};
      panel.append(btn('Живая тренировка · 1200–2000  ›',()=>liveCoach(gameUI)));
      latestCard(panel,gameUI);
      panel.append(btn('Мои партии · Chess.com и PGN  ›',()=>myGames(gameUI)),btn('Репертуар за чёрных · 10 уроков  ›',repertoire),btn('Разбор на доске · Stockfish  ›',()=>explore([])),btn('С нуля · уроки и итальянская партия  ›',basics),btn('Каталог дебютов  ›',catalog));
      const guide=document.createElement('details');guide.className='card-block';
      guide.innerHTML='<summary>Как тренироваться с рейтинга 750</summary><p><b>1. Перестань отдавать фигуры.</b> Решай пять стартовых позиций в день. Перед ходом проверь, что соперник сможет взять после него.</p><p><b>2. Собери репертуар.</b> Белыми начни с e4 и итальянской партии против e5. Чёрными отвечай на e4 ходом c5, на d4 — d5. В разборе на доске проверь другие ответы.</p><p><b>3. Переноси знания в партии.</b> Играй с контролем 15+10. После партии восстанови первые ходы, найди момент, когда потерял план. Отдельно решай задачи на тактику и практикуй окончания.</p><p>После трёх успешных повторений в разные дни позиция закреплена. Интервалы — 1, 3, 7, 14 и 30 дней. После подсказки или промаха повтори сегодня. Прогресс ответов хранится на этом устройстве.</p>';
      const help=document.createElement('details');help.className='card-block';
      help.innerHTML='<summary>Как читать ходы · Bxe5, Nf3, O-O</summary><p>B — слон, R — ладья, N — конь, Q — ферзь, K — король. У пешки нет заглавной буквы.</p><p>В Bxe5 слон берёт фигуру на e5. Буква e обозначает вертикаль, цифра 5 — горизонталь. В bxa5 пешка с вертикали b берёт на a5. Nf3 — конь идёт на f3.</p><p>+ означает шах, # — мат, =Q — превращение в ферзя. O-O — короткая рокировка, O-O-O — длинная.</p>';
      panel.append(help,guide);
      const id=window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
      if(id){
        const reminder=document.createElement('details');reminder.className='card-block';
        reminder.innerHTML='<summary>Ежедневное напоминание</summary><p>Для настройки владельцем бота нажми /start в его личном чате. Твой номер для TELEGRAM_CHAT_ID</p>';
        reminder.append(String(id));panel.append(reminder);
      }
    }
    function screen(title,back){
      const el=frame(title);
      el.classList.add('reply');
      document.querySelector('.back-btn').onclick=back; window.TG.setBack(back);
      return el;
    }
    function position(el,path,side,handler){
      const game=new ChessGame(); path.forEach(s=>game.move(s));
      const note=document.createElement('div'); note.className='sequence';note.textContent=notation(path)||'Начальная позиция';
      const box=document.createElement('div'); el.append(note,box);
      const last=game.history({verbose:true}).at(-1);
      if(last)note.textContent=(last.color==='w'?'Белые':'Чёрные')+' · '+last.san+' — '+readMove(last);
      if(path.length>1){
        const log=document.createElement('details');
        log.innerHTML='<summary>История ходов</summary>';log.append(notation(path));el.append(log);
      }
      const board=new Board(box,{onSquare:click});board.setOrientation(side);
      let selected=null,targets=[],locked=false;
      function render(extra={}){
        board.render(game,{lastMove:game.history({verbose:true}).at(-1),selected,targets,...extra});
      }
      function click(sq){
        if(locked)return;
        if(selected && targets.includes(sq)){
          const from=selected;
          if(game.get(from).type==='p' && '18'.includes(sq[1])){
            const choices=document.createElement('div');choices.className='switches';
            locked=true;
            for(const [promotion,name] of Object.entries({q:'Ферзь',r:'Ладья',n:'Конь',b:'Слон'})){
              choices.append(btn(name,()=>{const m=game.move({from,to:sq,promotion});game.undo();choices.remove();locked=false;handler(m.san)}));
            }
            box.after(choices);return;
          }
          const m=game.move({from,to:sq});game.undo();
          selected=null;targets=[];render();handler(m.san);return;
        }
        selected=game.get(sq)?.color===game.turn() && selected!==sq?sq:null;
        targets=selected?game.moves({square:selected,verbose:true}).map(m=>m.to):[];render();
      }
      render();
      return {game,render,lock:()=>locked=true};
    }
    function repertoire(){
      const el=screen('Репертуар за чёрных',home);
      for(const [name,sub,plan,lines] of blackCourses){
        const card=document.createElement('section');card.className='card-block analysis';
        card.innerHTML='<div class="eyebrow">'+sub+'</div><h2>'+name+'</h2><p>'+plan+'</p>';
        for(const line of lines){
          let done='';
          try{done=localStorage.getItem('black:'+line[0])||''}catch{}
          card.append(btn((done==='solo'?'✓ ':done?'С подсказкой · ':'')+line[0],()=>lesson(name,line)));
        }
        card.append(btn('Случайный вариант',()=>lesson(name,lines[Math.floor(Math.random()*lines.length)],true),true));
        el.append(card);
      }
    }
    function lesson(name,[title,plan,rounds],blind=false){
      let i=0,assisted=false;
      const path=[];
      function round(){
        const [white,black,idea,why]=rounds[i];
        path.push(white);
        const el=screen(name,repertoire);
        const p=position(el,path,'black',attempt);
        const info=document.createElement('section');info.className='card-block';
        const controls=document.createElement('div');controls.className='switches';
        el.append(info,controls);
        info.innerHTML='<div class="eyebrow">'+(blind?'Практика':title)+' · '+(i+1)+' / '+rounds.length+'</div><p><b>'+white+'</b> · '+idea+'</p><p>Твой ход за чёрных</p>';
        const msg=info.lastElementChild;
        controls.append(btn('Подсказка',()=>{
          assisted=true;const m=p.game.move(black);p.game.undo();p.render({hint:m.from});
          msg.textContent='Посмотри на поле '+m.from+'. '+why;
        }),btn('Показать ход',()=>{assisted=true;attempt(black)}));
        function attempt(san){
          if(ChessGame.strip(san)!==ChessGame.strip(black)){
            assisted=true;msg.textContent=san+' — другой план. Найди ход из этого варианта или проверь свой ход в анализе.';
            if(!el.querySelector('.compare')){
              const b=btn('Сравнить со Stockfish',()=>explore(path.slice(),'black',san));b.classList.add('compare');el.append(b);
            }
            return;
          }
          el.querySelector('.compare')?.remove();p.lock();p.game.move(black);p.render();path.push(black);
          msg.textContent=black+' · '+why;i++;
          if(i<rounds.length)controls.replaceChildren(btn('Ответ белых ›',round,true));
          else{
            const key='black:'+title;
            try{if(localStorage.getItem(key)!=='solo')localStorage.setItem(key,assisted?'help':'solo')}catch{}
            const end=document.createElement('p');end.textContent=title+'. '+plan;info.append(end);
            controls.replaceChildren(btn('Повторить',()=>lesson(name,[title,plan,rounds])),btn('К урокам',repertoire,true));
            el.append(btn('Продолжить со Stockfish',()=>explore(path,'black')));
          }
        }
      }
      round();
    }
    function explore(path,orientation='white',compare,back=home,future=[],resume=null){
      const el=screen('Разбор на доске',back);
      const c=cards.get(path.join(' '));
      const navigate=(seq,rest,side=orientation,pick)=>explore(seq,side,pick,back,rest,resume);
      const next=s=>navigate([...path,s],s===future[0]?future.slice(1):[]);
      const dock=document.createElement('div');dock.className='review-dock';el.append(dock);
      const p=position(el,path,orientation,next);
      const meter=evalBar(dock,p.game);
      const controls=document.createElement('div');controls.className='switches';
      const prev=btn('‹ Назад',()=>navigate(path.slice(0,-1),[path.at(-1),...future]));
      prev.disabled=!path.length;
      let suggestion;
      const forward=btn('Следующий ›',()=>next(future[0]||suggestion));
      forward.disabled=!future.length;
      controls.append(prev,btn('Перевернуть',()=>navigate(path,future,orientation==='white'?'black':'white',compare)),forward);
      dock.append(controls);
      if(resume)dock.append(btn('Следующий ход партии ›',resume,true));
      el.append(btn('В начало',()=>navigate([],path.concat(future))));
      analysisPanel(el,p,next,c,btn,compare,meter,san=>{
        if(future.length)return;
        suggestion=san;forward.disabled=false;
        forward.textContent='Сыграть '+san+' ›';
      });
      if(!p.game.legal().length)return;
      const title=document.createElement('strong');
      title.textContent=(p.game.turn()==='w'?'Ход белых':'Ход чёрных')+' · '+(c?'Ответы из репертуара':'Продолжения в базе нет');
      el.append(title);
      const branches=list.filter(x=>x.path.length===path.length+1 && path.every((s,i)=>s===x.path[i]) &&
        !c?.answers.some(a=>a.san===x.path.at(-1)) && !c?.other.some(a=>good(a)&&a.san===x.path.at(-1)));
      for(const x of branches)el.append(btn('Разобрать ответ на '+x.path.at(-1),()=>next(x.path.at(-1))));
      if(!c){title.textContent+='. Вернись на ход назад или продолжи самостоятельно.';return}
      if(path.length) el.append(btn('Проверить себя в этой позиции',()=>session([c],()=>navigate(path,future)),true));
      for(const a of [...c.answers,...c.other.filter(good)]){
        const b=btn(a.san+'  ·  '+(a.why||a.comment),()=>next(a.san));b.classList.add('choice');el.append(b);
      }
    }
    function session(queue,back=home){
      let i=0,score=0;const missed=[];
      function task(){
        if(i===queue.length){
          const el=screen('Итоги серии',back);
          el.innerHTML='<div class="card-block"><div class="eyebrow">С первой попытки без подсказок</div><h2>'+score+' из '+queue.length+'</h2><p>Вспомни, что угрожал сделать соперник и как твой ход изменил позицию.</p></div>';
          if(missed.length)el.append(btn('Повторить трудные · '+missed.length,()=>session(missed,back),true));
          el.append(btn('Завершить',back));return;
        }
        const c=queue[i],el=screen((c.side==='white'?'За белых':'За чёрных')+' · '+(i+1)+' / '+queue.length,back);
        let helped=false;
        const p=position(el,c.path,c.side,play);
        const info=document.createElement('section');info.className='card-block';info.setAttribute('aria-live','polite');
        const actions=document.createElement('div');actions.className='switches';el.append(info,actions);
        function message(t,desc){info.replaceChildren();const h=document.createElement('strong');h.textContent=t;const d=document.createElement('p');d.textContent=desc;info.append(h,d)}
        message('Соперник сыграл '+c.path.at(-1),'Найди продолжение на доске. Подойдёт любой хороший ответ из базы.');
        function retry(){
          if(helped)return; helped=true; const st=stats(c);
          save([0,day(),st[2]+1]);
        }
        function save(st){try{localStorage.setItem(key(c),JSON.stringify(st))}catch{el.append('Не удалось сохранить результат на устройстве.')}}
        actions.append(btn('Подсказка',()=>{
          retry();const m=p.game.move(c.answers[0].san);p.game.undo();p.render({hint:m.from});
          message('Идея хода',c.goal||'Обрати внимание на фигуру на '+m.from+'. '+c.answers[0].why);
        }),btn('Показать ответ',()=>{retry();finish(c.answers[0],true)}));
        function play(san){
          const a=c.answers.find(x=>x.san===san),alt=c.other.find(x=>x.san===san);
          if(a)return finish(a);
          if(alt&&good(alt))return finish({san,why:alt.comment,line:alt.line});
          retry();
          message(san+' · попробуй ещё',san===c.trap?c.warning:alt?.comment||'Такой ход не оценён в базе. '+(c.goal||'Попробуй найти план из репертуара.'));
        }
        function finish(a,shown=false){
          p.lock();p.game.move(a.san);p.render();
          if(helped)missed.push(c);
          else {
            score++;
            const [n,d,r]=stats(c);
            if(d<=day())save([Math.min(n+1,5),day()+[1,3,7,14,30][Math.min(n,4)],r+1]);
          }
          message((shown?'Разбор':helped?'Нашёл ответ':'Верно')+' · '+a.san,readMove(p.game.history({verbose:true}).at(-1))+'. '+a.why);
          const extra=document.createElement('details');extra.className='card-block';
          extra.innerHTML='<summary>Сравнить ответы</summary>';
          for(const x of [...c.answers,...c.other.filter(good)]){
            const row=document.createElement('p');row.textContent=x.san+' — '+(x.why||x.comment);extra.append(row);
          }
          if(c.trap){const row=document.createElement('p');row.textContent='Ловушка · '+c.trap+'. '+c.warning;extra.append(row)}
          el.append(extra);
          actions.replaceChildren();
          let step=0;
          if(a.line.length){
            const example=btn('Продолжение ›',()=>{
              p.game.move(a.line[step++]);p.render();
              message('Пример · '+a.line.slice(0,step).join(' '),step%2?'Ответ соперника':'Твой следующий ход');
              if(step===a.line.length)example.disabled=true;
            });actions.append(example);
          }
          actions.append(btn(i+1===queue.length?'Итоги':'Дальше',()=>{i++;task()},true));
        }
      }
      task();
    }
    menu();
  };
})();

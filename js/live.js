(function(){
  const node=(tag,cls='',text='')=>{
    const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;
  };
  const levels=[1200,1500,1700,2000];
  window.liveCoach=ui=>{
    const {screen,btn,home,position,explore}=ui;
    let level=1200,mode='coach',side='white',path=[],future=[],delay;
    try{
      const saved=+localStorage.getItem('live-level');
      if(levels.includes(saved))level=saved;
    }catch{}
    function play(){
      clearTimeout(delay);
      const el=screen('Живая тренировка',()=>{clearTimeout(delay);home()});
      const dock=node('div','review-dock'),settings=node('section','live-settings');
      function options(items,value,action){
        const group=node('div','switches');
        for(const [id,title] of items){
          const b=btn(title,()=>{if(value!==id){action(id);play()}});
          b.setAttribute('aria-pressed',String(value===id));group.append(b);
        }
        return group;
      }
      settings.append(options([['coach','Подсказки'],['bot','Против бота']],mode,v=>mode=v),
        options(levels.map(x=>[x,String(x)]),level,v=>{
          level=v;try{localStorage.setItem('live-level',String(v))}catch{}
        }));
      el.append(settings,dock);
      function advance(san){
        path.push(san);
        if(future[0]===san)future.shift();else future=[];
        play();
      }
      const p=position(el,path,side,advance),game=p.game;
      const meter=evalBar(dock,game);
      const auto=mode==='bot'&&game.turn()!==side[0];
      const steps=mode==='bot'?(auto?1:2):1;
      const controls=node('div','switches');
      const undo=btn('‹ Назад',()=>{
        future.unshift(...path.splice(Math.max(0,path.length-steps)));play();
      });
      undo.disabled=path.length<steps;
      const redo=btn('Вперёд ›',()=>{
        path.push(...future.splice(0,mode==='bot'?2:1));play();
      });
      redo.disabled=!future.length||auto;
      const flip=btn(mode==='bot'?(side==='white'?'За чёрных':'За белых'):'Перевернуть',()=>{
        side=side==='white'?'black':'white';play();
      });
      controls.append(undo,flip,redo);dock.append(controls);
      const card=node('section','card-block analysis');
      const label=node('strong'),note=node('div');
      card.append(label,note);el.append(card);
      const color=game.turn()==='w'?'белых':'чёрных';
      const terminal=!game.legal().length;
      if(terminal){
        label.textContent=game.inCheck()?'Мат · победили '+(game.turn()==='w'?'чёрные':'белые'):'Пат · ничья';
        note.textContent='Партия завершена.';
      }else{
        if(auto)p.lock();
        label.textContent=auto?'Бот '+level+' думает…':mode==='bot'?'Твой ход · за '+color:'Подсказка за '+color+' · '+level;
        note.textContent=mode==='coach'?'Подбираю ход…':auto?'Ход '+color+'.':'Сделай ход на доске или попроси подсказку.';
        const hint=btn('Показать подсказку',()=>{});
        if(mode==='bot'&&!auto){hint.disabled=true;card.append(hint)}
        liveSearch(game,level,meter,(move,why)=>{
          if(!el.isConnected)return;
          if(auto){
            delay=setTimeout(()=>{if(el.isConnected)advance(move.san)},350);
            return;
          }
          function reveal(){
            hint.remove();
            p.render({arrows:[{from:move.from,to:move.to,kind:'main'}]});
            note.replaceChildren(node('strong','',move.san+' — '+readMove(move)),node('p','',why));
            card.append(btn('Сыграть '+move.san,()=>advance(move.san),true));
          }
          if(mode==='coach')reveal();
          else{hint.disabled=false;hint.onclick=reveal}
        },()=>{
          hint.remove();meter(null);
          label.textContent='Не удалось запустить Stockfish';
          note.textContent='Проверь соединение и попробуй ещё раз.';
          card.append(btn('Повторить',play));
        });
      }
      const actions=node('div','switches');
      if(path.length){
        actions.append(btn('С начала',()=>{future=[...path,...future];path=[];play()}));
        actions.append(btn('Полный разбор',()=>{
          clearTimeout(delay);
          explore(path.slice(),side,null,play);
        }));
      }
      el.append(actions);
      const help=node('details','card-block');
      help.innerHTML='<summary>Как работают уровни?</summary><p>В режиме подсказок ты ходишь за обе стороны. В партии против бота по умолчанию ты играешь белыми. Можно сменить цвет или уровень прямо в позиции.</p><p>Числа обозначают примерную силу, они не привязаны к рейтингу Chess.com. На 1200 используется минимальный навык и короткий расчёт. На остальных уровнях включено ограничение Elo в Stockfish.</p><p>Шкала показывает независимую оценку позиции. Тренировочная подсказка может быть неточной. Чтобы проверить её, открой полный разбор.</p>';
      el.append(help);
    }
    play();
  };
})();

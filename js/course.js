/* Маршрут использует общее хранилище, но отдельное пространство прогресса. */
(function () {
  'use strict';
  window.openCourse = function ({ app, progress, save, exit }) {
    const data = window.ChessCourse;
    const record = progress.course_v1 || { concepts: [], completed: {} };
    const persist = () => { progress.course_v1 = record; save(); };
    const button = (text, action, primary = false) => {
      const b = document.createElement('button');
      b.className = 'btn wide' + (primary ? ' primary' : ''); b.textContent = text;
      b.onclick = action; return b;
    };
    function frame(title) {
      window.stopAnalysis();
      app.innerHTML = '<div class="topbar"><button class="back-btn" aria-label="Назад">‹</button><h1 class="course-title"></h1></div><div class="panel" id="course-panel"></div>';
      app.querySelector('h1').textContent = title;
      app.querySelector('.back-btn').onclick = home;
      window.TG.setBack(home);
      window.scrollTo(0, 0);
      return app.querySelector('#course-panel');
    }
    const concepts = [
      { title: 'Развитие с целью', text: 'Правила ты уже знаешь. В начале партии борись за центр, выводи фигуры и обеспечивай безопасность короля. Перед каждым ходом проверяй шахи, взятия и угрозы соперника.', question: 'После 1.e4 e5 что делает ход 2.Nf3 полезным?', answers: ['Развивает коня и атакует e5', 'Гарантирует выигрыш пешки', 'Сразу создаёт матовую угрозу'], correct: 0, why: 'Конь выходит к центру с нападением. Но соперник может защитить пешку: нападение ещё не означает выигрыш.' },
      { title: 'Сначала — замысел соперника', text: 'После каждого ответа спроси себя: что изменилось? На что напали? Что осталось без защиты? Если угрозы нет или она уже отражена, продолжай свой план.', question: 'После 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 что атакует последний ход чёрных?', answers: ['Слона c4', 'Пешку e4', 'Ладью h1'], correct: 1, why: 'Конь f6 атакует e4. Спокойный ответ d3 защищает пешку и открывает дорогу слону c1. Это один из хороших планов, а не единственный допустимый ход.' }
    ];
    function home() {
      const panel = frame('Шахматный тренер');
      app.querySelector('.back-btn').hidden = true;
      window.TG.setBack(null);
      window.replyHome(panel,home,frame,exit,basics);
    }
    function basics() {
      const panel = frame('С нуля — к уверенному дебюту');
      app.querySelector('.back-btn').onclick = home; window.TG.setBack(home);
      const count = Object.keys(record.completed).length;
      panel.innerHTML = `<div class="card-block"><div class="eyebrow">Правила уже знакомы · играем за белых</div><p class="lead">Учимся понимать позицию. Два коротких шага и итальянская партия с разными ответами соперника.</p><p>Понятия: ${record.concepts.length}/2 · продолжения: ${count}/${data.lines.length}</p></div>`;
      concepts.forEach((c, i) => panel.append(button(`${record.concepts.includes(i) ? '✓' : i + 1 + '.'} ${c.title}`, () => concept(i))));
      panel.append(button('3. Итальянская партия · практика на доске', () => lesson(), true));
      const card = document.createElement('div'); card.className = 'card-block';
      card.innerHTML = '<h3>Что будет в уроке</h3><p>Соперник выбирает между …Bc5, …Nf6 и …d6. После …Bc5 можно сыграть d3 или сначала рокировать. Непройденные ответы появляются в первую очередь.</p><p class="muted">Это учебный репертуар: ход вне урока не считается автоматически плохим. Все четыре продолжения доступны без блокировок.</p>';
      panel.append(card);
      data.lines.forEach(line => panel.append(button(`${record.completed[line.id] ? '✓' : '○'} ${line.name}`, () => lesson(line.id))));
    }
    function concept(i) {
      const c = concepts[i], panel = frame(c.title);
      panel.innerHTML = `<div class="card-block"><p>${c.text}</p></div><div class="card-block"><h3>${c.question}</h3></div>`;
      const feedback = document.createElement('p'); feedback.setAttribute('role', 'status');
      c.answers.forEach((a, n) => panel.append(button(a, () => {
        feedback.textContent = n === c.correct ? 'Верно. ' + c.why : 'Попробуй ещё раз. ' + (i === 0 ? 'Проверь, на какое поле нападает конь f3.' : 'Проследи ходы коня с поля f6.');
        if (n === c.correct) {
          if (!record.concepts.includes(i)) { record.concepts.push(i); persist(); }
          if (!panel.querySelector('[data-continue]')) {
            const next = button(i === 0 ? 'Следующий шаг' : 'К доске', () => i === 0 ? concept(1) : lesson(), true);
            next.dataset.continue = 'true'; panel.append(next);
          }
        }
      })));
      panel.append(feedback);
    }
    function lesson(preferred) {
      const panel = frame('Итальянская партия');
      const game = new window.ChessGame(); let node = data.tree, selected = null, targets = [], pending = false, hint = null, assisted = false;
      const boardEl = document.createElement('div'); boardEl.className = 'course-board';
      const info = document.createElement('div'); info.className = 'card-block'; info.setAttribute('aria-live', 'polite');
      const actions = document.createElement('div');
      panel.append(boardEl, info, actions);
      const board = new window.Board(boardEl, { onSquare: click });
      function draw() {
        const history = game.history({ verbose: true });
        board.render(game, { selected, targets, hint, lastMove: history[history.length - 1] });
      }
      function advance(san) {
        const child = node.children[san];
        if (!child || !game.move(san)) return;
        node = child; selected = null; targets = []; hint = null; pending = true;
        draw();
        info.innerHTML = `<div class="eyebrow">${game.turn() === 'b' ? 'Твой ход' : 'Ответ соперника'} · ${Math.ceil(node.path.length / 2)}</div><div class="move-title"></div><p></p>`;
        info.querySelector('.move-title').textContent = san;
        info.querySelector('p').textContent = node.text;
        actions.replaceChildren(button(node.result ? 'Итоги и дальнейший план' : 'Дальше', turn, true));
      }
      function turn() {
        pending = false; actions.replaceChildren();
        if (node.result) {
          const r = node.result;
          record.completed[r.id] = { assisted, runs: ((record.completed[r.id] || {}).runs || 0) + 1 }; persist();
          info.innerHTML = '<h3>Продолжение пройдено</h3><p></p><p class="muted"></p>';
          info.querySelector('p').textContent = r.plan;
          info.querySelector('.muted').textContent = assisted ? 'Ты пользовался подсказками. Повтори вариант, чтобы попробовать самостоятельно.' : 'Ты нашёл все учебные ходы самостоятельно. Закрепи их против другого ответа.';
          actions.append(button('Другой ответ соперника', () => lesson(), true), button('Повторить этот вариант', () => lesson(r.id)), button('К маршруту', basics));
          return;
        }
        if (game.turn() === 'b') {
          const candidates = data.lines.filter(l => node.path.every((s, i) => l.moves[i][0] === s));
          const chosen = candidates.find(l => l.id === preferred) || candidates.find(l => !record.completed[l.id]) || candidates[Math.floor(Math.random() * candidates.length)];
          advance(chosen.moves[node.path.length][0]); return;
        }
        info.innerHTML = '<h3>Твой ход</h3><p>Проверь угрозы соперника, затем выбери ход. Нажми фигуру и поле назначения.</p>';
        if (preferred) {
          const line = data.lines.find(l => l.id === preferred);
          if (Object.keys(node.children).length > 1) info.querySelector('p').textContent += ' В выбранном варианте тренируем порядок: ' + line.moves[node.path.length][0] + '.';
        }
        actions.append(button('Подсказка: идея хода', () => {
          assisted = true;
          const child = target(); info.querySelector('p').textContent = child.hint;
          const move = game.moves({ verbose: true }).find(m => window.ChessGame.strip(m.san) === window.ChessGame.strip(child.san));
          hint = move.from; draw();
        }), button('Показать ход с объяснением', () => { assisted = true; advance(target().san); }));
      }
      function target() {
        const line = data.lines.find(l => l.id === preferred && node.path.every((s, i) => l.moves[i][0] === s));
        return line ? node.children[line.moves[node.path.length][0]] : Object.values(node.children)[0];
      }
      function click(sq) {
        if (pending || node.result || game.turn() !== 'w') return;
        if (selected && targets.includes(sq)) {
          const move = game.move({ from: selected, to: sq, promotion: 'q' }); game.undo();
          const san = Object.keys(node.children).find(s => window.ChessGame.strip(s) === window.ChessGame.strip(move.san));
          if (san) { advance(san); return; }
          selected = null; targets = []; draw();
          info.querySelector('p').textContent = 'Ход ' + move.san + ' легален, но не разобран в этом уроке. Это не оценка его силы. Попробуй учебный план или открой подсказку.';
          return;
        }
        const p = game.get(sq); selected = p && p.color === 'w' ? sq : null;
        targets = selected ? game.moves({ square: selected, verbose: true }).map(m => m.to) : []; draw();
      }
      draw(); turn();
    }
    home();
  };
})();

/* Главная логика приложения: список дебютов → изучение по шагам → тренировка. */
(function () {
  'use strict';

  const OPENINGS = window.OPENINGS;
  const strip = window.ChessGame.strip;
  const VERDICT = {
    best: { label: 'Лучший', order: 0 },
    good: { label: 'Хороший', order: 1 },
    ok: { label: 'Играбельный', order: 2 },
    dubious: { label: 'Сомнительный', order: 3 },
    bad: { label: 'Ошибка', order: 4 }
  };
  const app = document.getElementById('app');
  let progress = {};
  let board = null;
  let S = { screen: 'list', filter: 'all' };
  let timer = null;

  // ───────── helpers ─────────
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const moveNo = (ply) => Math.floor(ply / 2) + 1;
  const label = (ply, san) => (ply % 2 === 0 ? `${moveNo(ply)}. ${san}` : `${moveNo(ply)}… ${san}`);
  const who = (ply) => (ply % 2 === 0 ? 'Белые' : 'Чёрные');
  const sideName = (s) => (s === 'white' ? 'За белых' : 'За чёрных');
  const byId = (id) => OPENINGS.find((o) => o.id === id);

  function gameAt(op, ply) {
    const g = new window.ChessGame();
    for (let i = 0; i < ply; i++) g.move(op.moves[i].san);
    return g;
  }
  function lastMove(g) {
    const h = g.history({ verbose: true });
    return h.length ? { from: h[h.length - 1].from, to: h[h.length - 1].to } : null;
  }
  function checkSquare(g) {
    if (!g.inCheck()) return null;
    const b = g.board();
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const p = b[r][f];
      if (p && p.type === 'k' && p.color === g.turn()) return 'abcdefgh'[f] + (8 - r);
    }
    return null;
  }
  function squaresOf(g, san) {
    const m = g.move(san);
    if (!m) return null;
    g.undo();
    return { from: m.from, to: m.to };
  }
  function boardOpts(g, extra) {
    return Object.assign({ lastMove: lastMove(g), check: checkSquare(g) }, extra || {});
  }
  function saveProgress(id, patch) {
    progress[id] = Object.assign({}, progress[id] || {}, patch);
    window.ProgressStore.save(progress);
  }
  function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }

  function setBack(handler) {
    const native = window.TG.setBack(handler);
    const btn = document.querySelector('.back-btn');
    if (btn) btn.hidden = native || !handler;
  }

  // ───────── СПИСОК ─────────
  function showList() {
    clearTimer();
    S = { screen: 'list', filter: S.filter || 'all' };
    setBack(null);
    const list = OPENINGS.filter((o) => S.filter === 'all' || o.side === S.filter);
    const groups = {};
    list.forEach((o) => (groups[o.category] = groups[o.category] || []).push(o));
    const name = window.TG.userName();

    app.innerHTML = `
      <header class="hero">
        <div class="hero-icon">♞</div>
        <h1>${name ? esc(name) + ', выберите дебют' : 'Изучение дебютов'}</h1>
        <p>Я покажу каждый ход на доске, объясню его идею и разберу, чем хуже другие варианты.</p>
      </header>
      <button class="card course-entry" data-course><div class="card-main"><div class="eyebrow">Твой учебный маршрут</div><div class="card-title">С нуля — к уверенному дебюту</div><div class="card-sub">Правила уже знаешь? Учись выбирать ходы и отвечать сопернику.</div></div><span class="chev">›</span></button>
      <div class="chips" role="tablist">
        ${[['all', 'Все'], ['white', 'За белых'], ['black', 'За чёрных']].map(([k, t]) =>
          `<button class="chip ${S.filter === k ? 'on' : ''}" data-filter="${k}">${t}</button>`).join('')}
      </div>
      ${Object.entries(groups).map(([cat, ops]) => `
        <section class="group">
          <h2>${esc(cat)}</h2>
          ${ops.map(cardHTML).join('')}
        </section>`).join('')}
      <footer class="foot">Ходы проверены движком правил · ${OPENINGS.length} дебютов</footer>`;

    app.querySelector('[data-course]').onclick = showCourse;
    app.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      S.filter = b.dataset.filter; window.TG.haptic('select'); showList();
    }));
    app.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
      window.TG.haptic('light'); showStudy(b.dataset.open);
    }));
    window.scrollTo(0, 0);
  }

  function showCourse() {
    clearTimer();
    S = { screen: 'course', filter: S.filter };
    window.openCourse({ app, progress, save: () => window.ProgressStore.save(progress), exit: showList });
  }

  function cardHTML(o) {
    const p = progress[o.id] || {};
    const status = p.bestScore != null
      ? `<span class="badge score">${p.bestScore}%</span>`
      : p.studied ? '<span class="badge done">изучен</span>' : '';
    return `
      <button class="card" data-open="${o.id}">
        <div class="card-main">
          <div class="card-title">${esc(o.name)}</div>
          <div class="card-sub">${esc(o.variation)}</div>
          <div class="card-meta">
            <span class="tag side-${o.side}">${sideName(o.side)}</span>
            <span class="tag">${esc(o.level)}</span>
            <span class="tag mono">${esc(o.eco)}</span>
          </div>
        </div>
        <div class="card-right">${status}<span class="chev">›</span></div>
      </button>`;
  }

  // ───────── ОБЩИЙ КАРКАС ЭКРАНА ДЕБЮТА ─────────
  function shell(op, mode) {
    app.innerHTML = `
      <div class="topbar">
        <button class="back-btn" aria-label="Назад">‹</button>
        <div class="topbar-title">
          <div class="t1">${esc(op.name)}</div>
          <div class="t2">${esc(op.variation)}</div>
        </div>
      </div>
      <div class="seg">
        <button class="${mode === 'study' ? 'on' : ''}" data-mode="study">Изучение</button>
        <button class="${mode === 'train' ? 'on' : ''}" data-mode="train">Тренировка</button>
      </div>
      <div class="board-wrap"><div id="board"></div></div>
      <div id="controls"></div>
      <div id="moves" class="moves"></div>
      <div id="panel" class="panel"></div>`;
    app.querySelector('.back-btn').addEventListener('click', showList);
    app.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.mode === mode) return;
      window.TG.haptic('select');
      b.dataset.mode === 'study' ? showStudy(op.id) : showTrain(op.id);
    }));
    board = new window.Board(document.getElementById('board'), { onSquare: onSquare });
    setBack(showList);
    window.scrollTo(0, 0);
  }

  function onSquare(sq) {
    if (S.screen === 'train') trainClick(sq);
  }

  // ───────── ИЗУЧЕНИЕ ─────────
  function showStudy(id, ply) {
    clearTimer();
    const op = byId(id);
    S = { screen: 'study', filter: S.filter, op, ply: ply || 0, preview: null, orientation: op.side };
    shell(op, 'study');
    board.setOrientation(S.orientation);
    document.getElementById('controls').innerHTML = `
      <div class="controls">
        <button data-nav="first" aria-label="В начало">⏮</button>
        <button data-nav="prev" aria-label="Назад">◀</button>
        <button data-nav="next" class="primary" aria-label="Вперёд">▶</button>
        <button data-nav="last" aria-label="В конец">⏭</button>
        <button data-nav="flip" aria-label="Перевернуть доску">⇅</button>
      </div>`;
    document.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => nav(b.dataset.nav)));
    renderStudy();
  }

  function nav(action) {
    const n = S.op.moves.length;
    if (action === 'flip') {
      S.orientation = S.orientation === 'white' ? 'black' : 'white';
      board.setOrientation(S.orientation);
      return renderStudy();
    }
    if (S.preview) {
      const len = S.preview.alt.line.length;
      if (action === 'next' && S.preview.step < len) S.preview.step++;
      else if (action === 'prev' && S.preview.step > 0) S.preview.step--;
      else if (action === 'prev' || action === 'first') S.preview = null;
      else if (action === 'last') S.preview.step = len;
      else return;
      window.TG.haptic('light');
      return renderStudy();
    }
    const before = S.ply;
    if (action === 'first') S.ply = 0;
    if (action === 'prev') S.ply = Math.max(0, S.ply - 1);
    if (action === 'next') S.ply = Math.min(n, S.ply + 1);
    if (action === 'last') S.ply = n;
    if (S.ply !== before) window.TG.haptic('light');
    if (S.ply === n) saveProgress(S.op.id, { studied: true });
    renderStudy();
  }

  function renderStudy() {
    const { op, ply, preview } = S;
    let g, opts;
    if (preview) {
      g = gameAt(op, preview.ply);
      const sqs = squaresOf(g, preview.alt.san);
      g.move(preview.alt.san);
      for (let k = 0; k < preview.step; k++) g.move(preview.alt.line[k]);
      opts = boardOpts(g, { arrows: preview.step === 0 && sqs ? [{ ...sqs, kind: preview.alt.verdict }] : [] });
    } else {
      g = gameAt(op, ply);
      const arrows = [];
      opts = boardOpts(g, { arrows });
    }
    board.render(g, opts);
    renderMoveList();
    document.getElementById('panel').innerHTML = preview ? previewHTML() : studyPanelHTML();
    bindPanel();
  }

  function renderMoveList() {
    const { op, ply, preview } = S;
    const el = document.getElementById('moves');
    let html = '';
    op.moves.forEach((m, i) => {
      const cur = !preview && i === ply - 1;
      const hasAlt = m.alternatives.length ? ' has-alt' : '';
      html += `<button class="mv${cur ? ' cur' : ''}${i < ply ? ' past' : ''}${hasAlt}" data-ply="${i + 1}">${i % 2 === 0 ? `<b>${moveNo(i)}.</b>` : ''}${esc(m.san)}</button>`;
    });
    el.innerHTML = html;
    el.querySelectorAll('[data-ply]').forEach((b) => b.addEventListener('click', () => {
      S.preview = null; S.ply = +b.dataset.ply; window.TG.haptic('select');
      if (S.ply === op.moves.length) saveProgress(op.id, { studied: true });
      renderStudy();
    }));
    const cur = el.querySelector('.cur');
    if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }

  function altListHTML(alts, plyIdx) {
    const sorted = alts.map((a, i) => ({ a, i })).sort((x, y) => VERDICT[x.a.verdict].order - VERDICT[y.a.verdict].order);
    return `<div class="alts">${sorted.map(({ a, i }) => `
      <button class="alt" data-alt="${i}" data-altply="${plyIdx}">
        <span class="alt-head"><span class="alt-san">${esc(label(plyIdx, a.san))}</span><span class="verdict v-${a.verdict}">${VERDICT[a.verdict].label}</span></span>
        <span class="alt-text">${esc(a.comment)}</span>
        <span class="alt-cta">Показать на доске ›</span>
      </button>`).join('')}</div>`;
  }

  function studyPanelHTML() {
    const { op, ply } = S;
    const n = op.moves.length;
    if (ply === 0) {
      const first = op.moves[0];
      return `
        <div class="card-block">
          <div class="eyebrow">${sideName(op.side)} · ${esc(op.level)} · ${esc(op.eco)}</div>
          <p class="lead">${esc(op.summary)}</p>
          <h3>Ключевые идеи</h3>
          <ul class="ideas">${op.ideas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
          <button class="btn primary wide" data-go="next">Начать: ${esc(label(0, first.san))} ▶</button>
        </div>`;
    }
    const i = ply - 1, m = op.moves[i];
    const isLearner = (i % 2 === 0) === (op.side === 'white');
    let html = `
      <div class="card-block">
        <div class="eyebrow">Ход ${ply} из ${n} · ${who(i)}${isLearner ? ' · ваш ход в этом дебюте' : ''}</div>
        <div class="move-title">${esc(label(i, m.san))}</div>
        <p class="lead">${esc(m.comment)}</p>
      </div>`;
    if (m.alternatives.length) {
      html += `<div class="card-block"><h3>А если сыграть иначе?</h3>${altListHTML(m.alternatives, i)}</div>`;
    }
    if (ply === n) {
      html += `
        <div class="card-block done-block">
          <div class="move-title">Дебют пройден 🎉</div>
          <p>Теперь закрепите его: в режиме тренировки вы сами будете делать ходы за ${op.side === 'white' ? 'белых' : 'чёрных'}.</p>
          <button class="btn primary wide" data-go="train">Перейти к тренировке</button>
        </div>`;
    } else {
      html += `<button class="btn primary wide" data-go="next">Следующий ход: ${esc(label(ply, op.moves[ply].san))} ▶</button>`;
    }
    return html;
  }

  function previewHTML() {
    const { op, preview } = S;
    const a = preview.alt, i = preview.ply;
    const main = op.moves[i];
    let lineHTML = '';
    if (a.line.length) {
      const parts = a.line.map((s, k) => {
        const p = i + 1 + k;
        const txt = p % 2 === 0 ? `${moveNo(p)}. ${s}` : (k === 0 ? `${moveNo(p)}… ${s}` : s);
        return `<span class="ln${k < preview.step ? ' played' : ''}${k === preview.step - 1 ? ' cur' : ''}">${esc(txt)}</span>`;
      });
      lineHTML = `
        <h3>Возможное продолжение</h3>
        <div class="line">${parts.join(' ')}</div>
        <div class="row">
          <button class="btn" data-pv="prev" ${preview.step === 0 ? 'disabled' : ''}>◀</button>
          <button class="btn primary grow" data-pv="next" ${preview.step >= a.line.length ? 'disabled' : ''}>${preview.step >= a.line.length ? 'Конец варианта' : 'Показать следующий ход ▶'}</button>
        </div>`;
    }
    return `
      <div class="card-block preview">
        <div class="eyebrow">Вариант вместо ${esc(label(i, main.san))}</div>
        <div class="move-title">${esc(label(i, a.san))} <span class="verdict v-${a.verdict}">${VERDICT[a.verdict].label}</span></div>
        <p class="lead">${esc(a.comment)}</p>
        ${lineHTML}
        <button class="btn wide" data-pv="exit">‹ Вернуться к главной линии</button>
      </div>`;
  }

  function bindPanel() {
    const panel = document.getElementById('panel');
    panel.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.go === 'next') nav('next');
      if (b.dataset.go === 'train') showTrain(S.op.id);
    }));
    panel.querySelectorAll('[data-alt]').forEach((b) => b.addEventListener('click', () => {
      const pIdx = +b.dataset.altply;
      S.preview = { ply: pIdx, alt: S.op.moves[pIdx].alternatives[+b.dataset.alt], step: 0 };
      const v = S.preview.alt.verdict;
      window.TG.haptic(v === 'bad' ? 'warning' : 'light');
      renderStudy();
      document.querySelector('.board-wrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    panel.querySelectorAll('[data-pv]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.pv;
      if (a === 'exit') { S.preview = null; window.TG.haptic('light'); return renderStudy(); }
      nav(a);
    }));
  }

  // ───────── ТРЕНИРОВКА ─────────
  function showTrain(id) {
    clearTimer();
    const op = byId(id);
    S = {
      screen: 'train', filter: S.filter, op, ply: 0, learner: op.side === 'white' ? 0 : 1,
      selected: null, targets: [], attempts: 0, firstTry: 0, total: 0,
      msg: null, waitingNext: false, done: false, hint: null, flash: null
    };
    shell(op, 'train');
    board.setOrientation(op.side);
    document.getElementById('controls').innerHTML = '';
    document.getElementById('moves').innerHTML = '';
    S.msg = { kind: 'info', html: `<div class="move-title">Тренировка</div><p class="lead">Вы играете ${op.side === 'white' ? 'белыми' : 'чёрными'}. Делайте ходы по теории дебюта — касанием фигуры, затем поля. Ходы соперника я сделаю сам.</p>` };
    advance();
  }

  const isLearnerTurn = () => S.ply % 2 === S.learner;

  function advance() {
    const { op } = S;
    if (S.ply >= op.moves.length) return finishTrain();
    if (isLearnerTurn()) {
      S.attempts = 0; S.hint = null;
      renderTrain();
      return;
    }
    renderTrain();
    timer = setTimeout(() => {
      const i = S.ply, m = op.moves[i];
      S.ply++;
      S.flash = null;
      const youMsg = S.msg && S.msg.kind === 'ok' ? S.msg.html : '';
      S.msg = { kind: 'opp', html: `${youMsg ? youMsg + '<hr>' : ''}<div class="eyebrow">Соперник</div><div class="move-title">${esc(label(i, m.san))}</div><p>${esc(m.comment)}</p>` };
      window.TG.haptic('light');
      advance();
    }, 650);
  }

  function renderTrain() {
    const { op } = S;
    const g = gameAt(op, S.ply);
    board.render(g, boardOpts(g, { selected: S.selected, targets: S.targets, hint: S.hint, flash: S.flash }));
    const total = op.moves.filter((_, i) => i % 2 === S.learner).length;
    const doneCount = Math.ceil((S.ply - S.learner) / 2);
    const pct = Math.round((Math.max(0, Math.min(doneCount, total)) / total) * 100);
    let html = `<div class="progress"><div style="width:${pct}%"></div></div>`;
    if (S.msg) html += `<div class="card-block msg msg-${S.msg.kind}">${S.msg.html}</div>`;
    if (S.done) {
      // кнопки финала уже в msg
    } else if (S.waitingNext) {
      html += `<button class="btn primary wide" data-t="next">Дальше ▶</button>`;
    } else if (isLearnerTurn()) {
      html += `<div class="prompt">Ваш ход: найдите ${S.ply === 0 ? 'первый ход' : 'продолжение'} по теории</div>
        <div class="row"><button class="btn grow" data-t="hint">Подсказка</button><button class="btn grow" data-t="show">Показать ход</button></div>`;
    } else {
      html += `<div class="prompt muted">Соперник думает…</div>`;
    }
    const panel = document.getElementById('panel');
    panel.innerHTML = html;
    panel.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => trainAction(b.dataset.t)));
  }

  function trainAction(a) {
    const { op } = S;
    if (a === 'next') { S.waitingNext = false; return advance(); }
    if (a === 'again') return showTrain(op.id);
    if (a === 'study') return showStudy(op.id);
    if (a === 'list') return showList();
    const g = gameAt(op, S.ply);
    const sq = squaresOf(g, op.moves[S.ply].san);
    if (a === 'hint') {
      S.hint = sq.from; S.attempts = Math.max(S.attempts, 1);
      S.selected = null; S.targets = [];
      window.TG.haptic('light');
      return renderTrain();
    }
    if (a === 'show') {
      S.attempts = Math.max(S.attempts, 1);
      return acceptMove(true);
    }
  }

  function trainClick(sq) {
    if (S.done || S.waitingNext || !isLearnerTurn()) return;
    const g = gameAt(S.op, S.ply);
    if (S.selected && S.targets.includes(sq)) return tryMove(g, S.selected, sq);
    const p = g.get(sq);
    if (p && p.color === g.turn()) {
      S.selected = sq;
      S.targets = g.moves({ square: sq, verbose: true }).map((m) => m.to);
      window.TG.haptic('select');
    } else { S.selected = null; S.targets = []; }
    renderTrain();
  }

  function tryMove(g, from, to) {
    const { op } = S;
    const m = g.move({ from, to, promotion: 'q' });
    S.selected = null; S.targets = [];
    if (!m) return renderTrain();
    const main = op.moves[S.ply];
    if (strip(m.san) === strip(main.san)) return acceptMove(false);
    S.attempts++;
    const alt = main.alternatives.find((a) => strip(a.san) === strip(m.san));
    const lbl = esc(label(S.ply, m.san));
    S.flash = { sq: to, kind: 'bad' };
    if (alt) {
      const playable = alt.verdict === 'best' || alt.verdict === 'good';
      S.msg = {
        kind: playable ? 'warn' : 'err',
        html: `<div class="move-title">${lbl} <span class="verdict v-${alt.verdict}">${VERDICT[alt.verdict].label}</span></div>
               <p>${esc(alt.comment)}</p>
               <p class="muted">${playable ? 'Хороший ход, но в изучаемом варианте играют иначе. Найдите основной ход.' : 'Попробуйте найти ход сильнее.'}</p>`
      };
      window.TG.haptic(playable ? 'warning' : 'error');
    } else {
      S.msg = { kind: 'err', html: `<div class="move-title">${lbl}</div><p>Этот ход не входит в теорию изучаемого варианта. Подумайте о главных принципах: центр, развитие, безопасность короля.</p>` };
      window.TG.haptic('error');
    }
    if (S.attempts >= 2) S.hint = squaresOf(g, main.san).from;
    renderTrain();
    setTimeout(() => { if (S.flash) { S.flash = null; if (S.screen === 'train') renderTrain(); } }, 600);
  }

  function acceptMove(revealed) {
    const { op } = S;
    const i = S.ply, m = op.moves[i];
    S.total++;
    if (S.attempts === 0 && !revealed) S.firstTry++;
    S.ply++;
    S.hint = null; S.selected = null; S.targets = [];
    const g = gameAt(op, S.ply);
    const lm = lastMove(g);
    S.flash = lm ? { sq: lm.to, kind: revealed ? 'info' : 'ok' } : null;
    S.msg = {
      kind: 'ok',
      html: `<div class="eyebrow">${revealed ? 'Правильный ход' : (S.attempts === 0 ? 'Верно с первой попытки!' : 'Верно!')}</div>
             <div class="move-title">${esc(label(i, m.san))}</div><p>${esc(m.comment)}</p>`
    };
    window.TG.haptic(revealed ? 'light' : 'success');
    S.waitingNext = true;
    if (S.ply >= op.moves.length) { S.waitingNext = false; return finishTrain(); }
    renderTrain();
  }

  function finishTrain() {
    const { op } = S;
    clearTimer();
    S.done = true;
    const score = S.total ? Math.round((S.firstTry / S.total) * 100) : 0;
    const prev = progress[op.id] || {};
    const best = Math.max(prev.bestScore || 0, score);
    saveProgress(op.id, { bestScore: best, runs: (prev.runs || 0) + 1, studied: true });
    const verdict = score === 100 ? 'Безупречно! Дебют выучен.' : score >= 70 ? 'Хорошо! Ещё пара повторений — и будет автоматизм.' : 'Стоит ещё раз пройти изучение и повторить.';
    const last = S.msg && S.msg.html ? S.msg.html + '<hr>' : '';
    S.msg = {
      kind: 'done',
      html: `${last}<div class="move-title">Результат: ${score}%</div>
        <p>${S.firstTry} из ${S.total} ходов найдено с первой попытки. ${verdict}</p>
        ${best > score ? `<p class="muted">Лучший результат: ${best}%</p>` : ''}
        <div class="row"><button class="btn primary grow" data-t="again">Ещё раз</button><button class="btn grow" data-t="study">К изучению</button></div>
        <button class="btn wide" data-t="list">Другие дебюты</button>`
    };
    window.TG.haptic(score >= 70 ? 'success' : 'warning');
    renderTrain();
  }

  // ───────── клавиатура (десктоп / Telegram Desktop) ─────────
  document.addEventListener('keydown', (e) => {
    if (S.screen !== 'study') return;
    if (e.key === 'ArrowRight') nav('next');
    if (e.key === 'ArrowLeft') nav('prev');
    if (e.key === 'Home') nav('first');
    if (e.key === 'End') nav('last');
  });

  // ───────── запуск ─────────
  window.TG.init();
  window.ProgressStore.load().then((p) => { progress = p || {}; showCourse(); });
})();

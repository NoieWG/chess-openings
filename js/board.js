/* Шахматная доска: отрисовка, подсветка, стрелки, ввод ходов касанием. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const FILES = 'abcdefgh';
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const ARROW_COLORS = { best: '#2e9e44', good: '#3a8ee6', ok: '#8a8f98', dubious: '#e69a28', bad: '#e04848', main: '#2e9e44' };

  class Board {
    constructor(el, opts = {}) {
      this.el = el;
      this.onSquare = opts.onSquare || null;
      this.orientation = 'white';
      this.el.classList.add('board');
      this.grid = document.createElement('div');
      this.grid.className = 'board-grid';
      for (let i = 0; i < 64; i++) {
        const d = document.createElement('div');
        d.className = 'sq';
        this.grid.appendChild(d);
      }
      this.svg = document.createElementNS(NS, 'svg');
      this.svg.setAttribute('viewBox', '0 0 8 8');
      this.svg.setAttribute('class', 'arrows');
      let defs = '<defs>';
      for (const [k, c] of Object.entries(ARROW_COLORS)) {
        defs += `<marker id="ah-${k}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;
      }
      this.svg.innerHTML = defs + '</defs><g class="arrow-layer"></g>';
      this.el.append(this.grid, this.svg);
      this.grid.addEventListener('click', (e) => {
        const sq = e.target.closest('.sq');
        if (sq && this.onSquare) this.onSquare(sq.dataset.sq);
      });
    }

    setOrientation(o) { this.orientation = o; }

    xy(name) {
      const f = FILES.indexOf(name[0]), r = 8 - parseInt(name[1], 10);
      const flip = this.orientation === 'black';
      return [(flip ? 7 - f : f) + 0.5, (flip ? 7 - r : r) + 0.5];
    }

    /**
     * opts: lastMove {from,to}, selected, targets[], hint, check, arrows [{from,to,kind}], flash {sq, kind}
     */
    render(game, opts = {}) {
      const cells = this.grid.children;
      const flip = this.orientation === 'black';
      const b = game.board();
      const targets = new Set(opts.targets || []);
      for (let i = 0; i < 64; i++) {
        const row = i >> 3, col = i & 7;
        const r = flip ? 7 - row : row, f = flip ? 7 - col : col;
        const name = FILES[f] + (8 - r);
        const cell = cells[i];
        cell.dataset.sq = name;
        let cls = 'sq ' + ((r + f) % 2 === 0 ? 'light' : 'dark');
        if (opts.lastMove && (name === opts.lastMove.from || name === opts.lastMove.to)) cls += ' last';
        if (opts.selected === name) cls += ' sel';
        if (opts.hint === name) cls += ' hint';
        if (opts.check === name) cls += ' check';
        if (opts.flash && opts.flash.sq === name) cls += ' flash-' + opts.flash.kind;
        cell.className = cls;
        const p = b[r][f];
        let html = '';
        if (col === 0) html += `<span class="coord rank">${8 - r}</span>`;
        if (row === 7) html += `<span class="coord file">${FILES[f]}</span>`;
        if (p) html += `<span class="pc ${p.color}">${GLYPH[p.type]}︎</span>`;
        if (targets.has(name)) html += `<span class="${p ? 'cap' : 'dot'}"></span>`;
        cell.innerHTML = html;
      }
      this.drawArrows(opts.arrows || []);
    }

    drawArrows(arrows) {
      const layer = this.svg.querySelector('.arrow-layer');
      layer.innerHTML = '';
      for (const a of arrows) {
        const [x1, y1] = this.xy(a.from), [x2, y2] = this.xy(a.to);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
        const ex = x2 - (dx / len) * 0.32, ey = y2 - (dy / len) * 0.32;
        const kind = ARROW_COLORS[a.kind] ? a.kind : 'main';
        const line = document.createElementNS(NS, 'line');
        line.setAttribute('x1', x1); line.setAttribute('y1', y1);
        line.setAttribute('x2', ex); line.setAttribute('y2', ey);
        line.setAttribute('stroke', ARROW_COLORS[kind]);
        line.setAttribute('stroke-width', '0.17');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('opacity', '0.85');
        line.setAttribute('marker-end', `url(#ah-${kind})`);
        layer.appendChild(line);
      }
    }
  }

  Board.ARROW_COLORS = ARROW_COLORS;
  window.Board = Board;
})();

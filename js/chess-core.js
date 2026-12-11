/*
 * chess-core.js — компактный движок правил шахмат без зависимостей.
 * Генерация легальных ходов, SAN-нотация, шах/мат, рокировка, взятие на проходе, превращение.
 * Проверен perft-тестами (tools/validate.js). Работает и в браузере (window.ChessGame), и в Node.
 *
 * Индексация: 0 = a8, 7 = h8, 56 = a1, 63 = h1 (строки сверху вниз, как в board()).
 */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ROOK_D = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const BISHOP_D = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  const sqName = (i) => FILES[i & 7] + (8 - (i >> 3));
  const sqIndex = (n) => (8 - parseInt(n[1], 10)) * 8 + FILES.indexOf(n[0]);
  const onBoard = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;
  const strip = (s) => String(s).replace(/[+#!?]/g, '').replace(/0/g, 'O');

  class ChessGame {
    constructor() { this.reset(); }

    reset() {
      this.sq = new Array(64).fill(null);
      const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
      for (let f = 0; f < 8; f++) {
        this.sq[f] = { t: back[f], c: 'b' };
        this.sq[8 + f] = { t: 'p', c: 'b' };
        this.sq[48 + f] = { t: 'p', c: 'w' };
        this.sq[56 + f] = { t: back[f], c: 'w' };
      }
      this.side = 'w';
      this.castle = { wK: true, wQ: true, bK: true, bQ: true };
      this.ep = -1;
      this.stack = [];
    }

    /** Загрузка позиции из FEN (нужно для тестов и будущих задач-позиций). */
    load(fen) {
      let [pos, side, cas, ep] = fen.trim().split(/\s+/);
      this.sq = new Array(64).fill(null);
      let i = 0;
      for (const ch of pos) {
        if (ch === '/') continue;
        if (/\d/.test(ch)) { i += +ch; continue; }
        this.sq[i++] = { t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? 'w' : 'b' };
      }
      this.side = side || 'w';
      cas = cas || '-';
      this.castle = { wK: cas.includes('K'), wQ: cas.includes('Q'), bK: cas.includes('k'), bQ: cas.includes('q') };
      this.ep = ep && ep !== '-' ? sqIndex(ep) : -1;
      this.stack = [];
      return this;
    }

    turn() { return this.side; }

    board() {
      const rows = [];
      for (let r = 0; r < 8; r++) {
        const row = [];
        for (let f = 0; f < 8; f++) {
          const p = this.sq[r * 8 + f];
          row.push(p ? { type: p.t, color: p.c } : null);
        }
        rows.push(row);
      }
      return rows;
    }

    get(name) { const p = this.sq[sqIndex(name)]; return p ? { type: p.t, color: p.c } : null; }

    attacked(i, by) {
      const r = i >> 3, f = i & 7;
      // пешки
      const pr = by === 'w' ? r + 1 : r - 1;
      for (const df of [-1, 1]) {
        if (onBoard(pr, f + df)) {
          const p = this.sq[pr * 8 + f + df];
          if (p && p.c === by && p.t === 'p') return true;
        }
      }
      for (const [dr, df] of KNIGHT) {
        if (!onBoard(r + dr, f + df)) continue;
        const p = this.sq[(r + dr) * 8 + f + df];
        if (p && p.c === by && p.t === 'n') return true;
      }
      for (const [dr, df] of KING) {
        if (!onBoard(r + dr, f + df)) continue;
        const p = this.sq[(r + dr) * 8 + f + df];
        if (p && p.c === by && p.t === 'k') return true;
      }
      const ray = (dirs, types) => {
        for (const [dr, df] of dirs) {
          let rr = r + dr, ff = f + df;
          while (onBoard(rr, ff)) {
            const p = this.sq[rr * 8 + ff];
            if (p) { if (p.c === by && types.includes(p.t)) return true; break; }
            rr += dr; ff += df;
          }
        }
        return false;
      };
      return ray(ROOK_D, 'rq') || ray(BISHOP_D, 'bq');
    }

    kingIndex(c) { return this.sq.findIndex((p) => p && p.t === 'k' && p.c === c); }
    inCheck() { return this.attacked(this.kingIndex(this.side), this.side === 'w' ? 'b' : 'w'); }

    pseudo() {
      const out = [];
      const us = this.side, them = us === 'w' ? 'b' : 'w';
      const add = (from, to, flags, promo) => out.push({ from, to, flags: flags || '', promotion: promo || null });
      for (let i = 0; i < 64; i++) {
        const p = this.sq[i];
        if (!p || p.c !== us) continue;
        const r = i >> 3, f = i & 7;
        if (p.t === 'p') {
          const dir = us === 'w' ? -1 : 1, start = us === 'w' ? 6 : 1, last = us === 'w' ? 0 : 7;
          const r1 = r + dir;
          const push = (to, flags) => {
            if ((to >> 3) === last) for (const pr of ['q', 'r', 'b', 'n']) add(i, to, flags + 'p', pr);
            else add(i, to, flags);
          };
          if (onBoard(r1, f) && !this.sq[r1 * 8 + f]) {
            push(r1 * 8 + f, '');
            const r2 = r + 2 * dir;
            if (r === start && !this.sq[r2 * 8 + f]) add(i, r2 * 8 + f, 'b');
          }
          for (const df of [-1, 1]) {
            if (!onBoard(r1, f + df)) continue;
            const to = r1 * 8 + f + df, t = this.sq[to];
            if (t && t.c === them) push(to, 'c');
            else if (to === this.ep) add(i, to, 'e');
          }
        } else if (p.t === 'n' || p.t === 'k') {
          for (const [dr, df] of (p.t === 'n' ? KNIGHT : KING)) {
            if (!onBoard(r + dr, f + df)) continue;
            const to = (r + dr) * 8 + f + df, t = this.sq[to];
            if (!t) add(i, to); else if (t.c === them) add(i, to, 'c');
          }
          if (p.t === 'k') {
            const home = us === 'w' ? 60 : 4;
            if (i === home && !this.attacked(home, them)) {
              const K = this.castle[us + 'K'], Q = this.castle[us + 'Q'];
              const rk = this.sq[home + 3], rq = this.sq[home - 4];
              if (K && rk && rk.t === 'r' && rk.c === us && !this.sq[home + 1] && !this.sq[home + 2] &&
                  !this.attacked(home + 1, them) && !this.attacked(home + 2, them)) add(i, home + 2, 'k');
              if (Q && rq && rq.t === 'r' && rq.c === us && !this.sq[home - 1] && !this.sq[home - 2] && !this.sq[home - 3] &&
                  !this.attacked(home - 1, them) && !this.attacked(home - 2, them)) add(i, home - 2, 'q');
            }
          }
        } else {
          const dirs = p.t === 'r' ? ROOK_D : p.t === 'b' ? BISHOP_D : ROOK_D.concat(BISHOP_D);
          for (const [dr, df] of dirs) {
            let rr = r + dr, ff = f + df;
            while (onBoard(rr, ff)) {
              const to = rr * 8 + ff, t = this.sq[to];
              if (!t) add(i, to);
              else { if (t.c === them) add(i, to, 'c'); break; }
              rr += dr; ff += df;
            }
          }
        }
      }
      return out;
    }

    make(m) {
      const us = this.side, them = us === 'w' ? 'b' : 'w';
      const p = this.sq[m.from];
      const undo = { m, piece: p, captured: this.sq[m.to], castle: { ...this.castle }, ep: this.ep, epCaptured: null };
      this.sq[m.to] = m.promotion ? { t: m.promotion, c: us } : p;
      this.sq[m.from] = null;
      if (m.flags.includes('e')) {
        const capIdx = m.to + (us === 'w' ? 8 : -8);
        undo.epCaptured = { idx: capIdx, p: this.sq[capIdx] };
        this.sq[capIdx] = null;
      }
      if (m.flags.includes('k')) { this.sq[m.to - 1] = this.sq[m.to + 1]; this.sq[m.to + 1] = null; }
      if (m.flags.includes('q')) { this.sq[m.to + 1] = this.sq[m.to - 2]; this.sq[m.to - 2] = null; }
      if (p.t === 'k') { this.castle[us + 'K'] = false; this.castle[us + 'Q'] = false; }
      const corner = { 63: 'wK', 56: 'wQ', 7: 'bK', 0: 'bQ' };
      if (corner[m.from]) this.castle[corner[m.from]] = false;
      if (corner[m.to]) this.castle[corner[m.to]] = false;
      this.ep = m.flags.includes('b') ? (m.from + m.to) / 2 : -1;
      this.side = them;
      this.stack.push(undo);
    }

    unmake() {
      const u = this.stack.pop();
      if (!u) return null;
      const m = u.m;
      this.side = this.side === 'w' ? 'b' : 'w';
      this.sq[m.from] = u.piece;
      this.sq[m.to] = u.captured;
      if (u.epCaptured) this.sq[u.epCaptured.idx] = u.epCaptured.p;
      if (m.flags.includes('k')) { this.sq[m.to + 1] = this.sq[m.to - 1]; this.sq[m.to - 1] = null; }
      if (m.flags.includes('q')) { this.sq[m.to - 2] = this.sq[m.to + 1]; this.sq[m.to + 1] = null; }
      this.castle = u.castle;
      this.ep = u.ep;
      return u;
    }

    legal() {
      const us = this.side, them = us === 'w' ? 'b' : 'w';
      return this.pseudo().filter((m) => {
        this.make(m);
        const ok = !this.attacked(this.kingIndex(us), them);
        this.unmake();
        return ok;
      });
    }

    san(m, legalList) {
      const p = this.sq[m.from];
      let s;
      if (m.flags.includes('k')) s = 'O-O';
      else if (m.flags.includes('q')) s = 'O-O-O';
      else {
        const cap = m.flags.includes('c') || m.flags.includes('e');
        if (p.t === 'p') {
          s = (cap ? FILES[m.from & 7] + 'x' : '') + sqName(m.to) + (m.promotion ? '=' + m.promotion.toUpperCase() : '');
        } else {
          const rivals = legalList.filter((o) => o.to === m.to && o.from !== m.from && this.sq[o.from].t === p.t);
          let dis = '';
          if (rivals.length) {
            const sameFile = rivals.some((o) => (o.from & 7) === (m.from & 7));
            const sameRank = rivals.some((o) => (o.from >> 3) === (m.from >> 3));
            if (!sameFile) dis = FILES[m.from & 7];
            else if (!sameRank) dis = String(8 - (m.from >> 3));
            else dis = sqName(m.from);
          }
          s = p.t.toUpperCase() + dis + (cap ? 'x' : '') + sqName(m.to);
        }
      }
      this.make(m);
      if (this.inCheck()) s += this.legal().length ? '+' : '#';
      this.unmake();
      return s;
    }

    verbose(m, list) {
      const p = this.sq[m.from];
      const cap = m.flags.includes('e') ? 'p' : (this.sq[m.to] ? this.sq[m.to].t : null);
      return { from: sqName(m.from), to: sqName(m.to), piece: p.t, color: p.c, captured: cap, promotion: m.promotion, flags: m.flags, san: this.san(m, list), _m: m };
    }

    /** moves({square, verbose}) — список легальных ходов */
    moves(opts = {}) {
      const list = this.legal();
      const filtered = opts.square ? list.filter((m) => m.from === sqIndex(opts.square)) : list;
      const v = filtered.map((m) => this.verbose(m, list));
      return opts.verbose ? v : v.map((x) => x.san);
    }

    /** move('Nf3') или move({from:'g1', to:'f3', promotion:'q'}). Возвращает ход или null. */
    move(arg) {
      const list = this.legal();
      let found = null;
      if (typeof arg === 'string') {
        const want = strip(arg);
        for (const m of list) if (strip(this.san(m, list)) === want) { found = m; break; }
      } else if (arg && arg.from) {
        const from = sqIndex(arg.from), to = sqIndex(arg.to);
        const cands = list.filter((m) => m.from === from && m.to === to);
        found = cands.find((m) => !m.promotion || m.promotion === (arg.promotion || 'q')) || null;
      }
      if (!found) return null;
      const v = this.verbose(found, list);
      this.make(found);
      delete v._m;
      this.stack[this.stack.length - 1].verbose = v;
      return v;
    }

    undo() { const u = this.unmake(); return u ? u.verbose || null : null; }

    history(opts = {}) {
      const h = this.stack.map((u) => u.verbose).filter(Boolean);
      return opts.verbose ? h : h.map((v) => v.san);
    }

    isCheckmate() { return this.inCheck() && this.legal().length === 0; }

    perft(depth) {
      if (depth === 0) return 1;
      let n = 0;
      for (const m of this.legal()) { this.make(m); n += this.perft(depth - 1); this.unmake(); }
      return n;
    }
  }

  ChessGame.sqName = sqName;
  ChessGame.sqIndex = sqIndex;
  ChessGame.strip = strip;
  if (typeof module !== 'undefined' && module.exports) module.exports = ChessGame;
  root.ChessGame = ChessGame;
})(typeof window !== 'undefined' ? window : globalThis);

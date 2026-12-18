#!/usr/bin/env node
// Проверка движка (perft) и всей базы дебютов: каждый ход, альтернатива и продолжение должны быть легальны.
// Запуск: node tools/validate.js
const path = require('path');
const ChessGame = require(path.join(__dirname, '../js/chess-core.js'));
const OPENINGS = require(path.join(__dirname, '../data/openings.js'));
require(path.join(__dirname, '../data/openings-extra.js')); // добавляет дебюты в OPENINGS

let errors = 0;
const fail = (msg) => { errors++; console.error('✗ ' + msg); };

const perft = [
  [null, 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', 4, 43238],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467]
];
for (const [fen, d, exp] of perft) {
  const g = new ChessGame(); if (fen) g.load(fen);
  const n = g.perft(d);
  if (n !== exp) fail(`perft ${fen || 'start'} d${d}: ${n} != ${exp}`);
}

const VERDICTS = ['best', 'good', 'ok', 'dubious', 'bad'];
const ids = new Set();
for (const op of OPENINGS) {
  if (ids.has(op.id)) fail(`duplicate id ${op.id}`);
  ids.add(op.id);
  const g = new ChessGame();
  op.moves.forEach((mv, i) => {
    const label = `${op.id} ply ${i + 1} (${mv.san})`;
    for (const alt of mv.alternatives) {
      if (!VERDICTS.includes(alt.verdict)) fail(`${label}: bad verdict ${alt.verdict}`);
      if (ChessGame.strip(alt.san) === ChessGame.strip(mv.san)) fail(`${label}: alt equals main`);
      const r = alt.san && g.move(alt.san);
      if (!r) { fail(`${label}: illegal alternative ${alt.san}`); continue; }
      let k = 0;
      for (const s of alt.line) { if (!g.move(s)) { fail(`${label}: alt ${alt.san} line illegal at ${s}`); break; } k++; }
      for (let j = 0; j <= k; j++) g.undo();
    }
    if (!g.move(mv.san)) fail(`${label}: illegal main move`);
  });
  console.log(`✓ ${op.name}: ${op.moves.length} полуходов, ${op.moves.reduce((s, m) => s + m.alternatives.length, 0)} альтернатив`);
}
// Проверяем все ветви нового маршрута и соответствие дерева исходным линиям.
const course = require('../data/course.js');
const courseIds = new Set();
const endings = {};
for (const line of course.lines) {
  const game = new ChessGame();
  let node = course.tree;
  if (courseIds.has(line.id)) fail(`course: duplicate ${line.id}`);
  courseIds.add(line.id);
  line.moves.forEach(([san, comment, hint], ply) => {
    if (!comment || (ply % 2 === 0 && !hint)) fail(`course ${line.id}: missing explanation/hint at ${ply}`);
    if (!game.move(san)) fail(`course ${line.id}: illegal ${san} at ${ply}`);
    node = node && node.children[san];
    if (!node) fail(`course ${line.id}: missing tree node at ${ply}`);
  });
  if (!node || !node.result || node.result.id !== line.id || Object.keys(node.children).length) fail(`course ${line.id}: invalid ending`);
  endings[line.id] = JSON.stringify(game.board());
  console.log(`✓ Учебный маршрут: ${line.name}`);
}
if (endings.classical !== endings['castle-first']) fail('course: move orders must reach the same position');
const replies = require('../data/replies')(OPENINGS, course);
for (const card of replies.values()) {
  for (const answer of [...card.answers, ...card.other]) {
    const game = new ChessGame();
    card.path.forEach(s => { if (!game.move(s)) fail('Invalid position: ' + card.id); });
    if (game.move(answer.san)?.san !== answer.san) fail('Unreachable answer: ' + card.id + ' ' + answer.san);
    for (const s of answer.line) if (!game.move(s)) fail('Invalid continuation: ' + card.id + ' ' + s);
  }
  if (card.trap && card.answers.some(a => a.san === card.trap)) fail('Conflicting trap: ' + card.id);
}
console.log('✓ Ответы сопернику: ' + (replies.size - 1));
for(const [name,,,lines] of require('../data/black')){
  for(const [title,plan,rounds] of lines){
    const game = new ChessGame();
    for(const [white,black,idea,why] of rounds){
      if(!plan || !idea || !why || game.move(white)?.san!==white || game.move(black)?.san!==black) fail(name+' '+title+' '+white+' '+black);
    }
  }
  console.log('✓ '+name+': '+lines.length+' уроков');
}
if (errors) { console.error(`\n${errors} ошибок`); process.exit(1); }
console.log('\nВсё легально.');

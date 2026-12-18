#!/usr/bin/env node
// Собирает всё приложение в один файл dist/index.html (удобно для хостинга и для WKWebView в iOS).
// Запуск: node tools/build-single.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${fs.readFileSync(path.join(root, f.split('?')[0]), 'utf8')}\n</style>`);
html = html.replace(/<script src="((?!https?:)[^"]+)"><\/script>/g, (_, f) => `<script>\n${fs.readFileSync(path.join(root, f.split('?')[0]), 'utf8').replace(/<\/script/g, '<\\/script')}\n</script>`);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log('dist/index.html', (html.length / 1024).toFixed(1) + ' KB');

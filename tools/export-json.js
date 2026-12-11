#!/usr/bin/env node
// Экспорт базы дебютов в data/openings.json — для iOS (Swift Codable) или бэкенда.
const fs = require('fs'), path = require('path');
const OPENINGS = require(path.join(__dirname, '../data/openings.js'));
require(path.join(__dirname, '../data/openings-extra.js')); // добавляет дебюты в OPENINGS
fs.writeFileSync(path.join(__dirname, '../data/openings.json'), JSON.stringify({ version: 1, openings: OPENINGS }, null, 2));
console.log('data/openings.json:', OPENINGS.length, 'openings');

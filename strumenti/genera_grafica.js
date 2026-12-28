// Crea assets/tabellone.svg (stampabile in A3) e assets/qr-sito.svg (per il README).
// Uso: node strumenti/genera_grafica.js https://utente.github.io/Allusia/
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const radice = path.join(__dirname, '..');
const Tabellone = require(path.join(radice, 'js', 'tabellone.js'));
const qrcode = require(path.join(radice, 'vendor', 'qrcode-generator', 'qrcode.js'));
global.self = global;
require(path.join(radice, 'js', 'comune.js'));

// Nel file da stampare la pittura è incorporata: basta quello.
const pittura = fs.readFileSync(path.join(radice, 'assets', 'tabellone-maiolica.jpg')).toString('base64');
fs.writeFileSync(path.join(radice, 'assets', 'tabellone.svg'),
  Tabellone.svg({ stampa: true, traguardo: 50, immagine: 'data:image/jpeg;base64,' + pittura }) + '\n');
console.log('assets/tabellone.svg');

const sito = process.argv[2];
if (sito) {
  const svg = global.Comune.svgQR(sito, qrcode).replace('<svg ', '<svg width="300" height="300" ');
  fs.writeFileSync(path.join(radice, 'assets', 'qr-sito.svg'), svg + '\n');
  console.log('assets/qr-sito.svg -> ' + sito);
}

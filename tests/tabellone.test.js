/* Geometria del percorso 0-30, pedine, e file grafici generati. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Nodo, Documento } = require('./aiuti/dom.js');

const RADICE = path.join(__dirname, '..');
const Tabellone = require(path.join(RADICE, 'js', 'tabellone.js'));
const leggi = (p) => fs.readFileSync(path.join(RADICE, p), 'utf8').replace(/\r\n/g, '\n');
const attributo = (tag, nome) => Number(new RegExp(`\\s${nome}="([-\\d.]+)"`).exec(tag)[1]);
const casellePiene = (svg) => [...svg.matchAll(/<g class="casella" data-n="(\d+)"/g)].map((m) => Number(m[1]));

test('51 caselle: passo regolare, nessuna sovrapposta, serpentina dal basso in alto', () => {
  const centri = Tabellone.CENTRI;
  assert.equal(centri.length, 51);
  const d = (a, b) => Math.hypot(centri[a][0] - centri[b][0], centri[a][1] - centri[b][1]);
  for (let k = 0; k < 50; k++) assert.ok(d(k, k + 1) > 28 && d(k, k + 1) < 45, `da ${k} a ${k + 1}`);
  for (let a = 0; a <= 50; a++) {
    for (let b = a + 1; b <= 50; b++) assert.ok(d(a, b) > Tabellone.raggio(a) + Tabellone.raggio(b), `${a} e ${b} si sovrappongono`);
  }
  // Serpentina: cinque tratti a versi alternati.
  const versi = [];
  for (let k = 0; k < 50; k++) {
    const dx = centri[k + 1][0] - centri[k][0];
    if (Math.abs(dx) > 30 && versi.at(-1) !== Math.sign(dx)) versi.push(Math.sign(dx));
  }
  assert.deepEqual(versi, [1, -1, 1, -1, 1]);
});

test('i centri stanno nel tabellone; si parte in basso e si arriva in alto', () => {
  for (let k = 0; k <= 50; k++) {
    const c = Tabellone.centro(k);
    const r = Tabellone.raggio(k);
    assert.ok(c.x >= r && c.x <= Tabellone.LARGHEZZA - r && c.y >= r && c.y <= Tabellone.ALTEZZA - r, `casella ${k}`);
  }
  assert.ok(Tabellone.centro(0).y > Tabellone.centro(50).y);
  assert.deepEqual(Tabellone.centro(65), Tabellone.centro(50));
  assert.deepEqual(Tabellone.centro(-3), Tabellone.centro(0));
});

test('nel disegno: la pittura, 51 numeri da 0 a 50 e lo strato delle pedine', () => {
  const svg = Tabellone.svg({ traguardo: 50 });
  assert.ok(svg.includes(`<image href="${Tabellone.IMMAGINE}"`));
  assert.deepEqual(casellePiene(svg), Array.from({ length: 51 }, (_, i) => i));
  assert.ok(svg.includes('<g class="pedine"></g>'));
  assert.ok(!svg.includes('class="arrivo"') && !svg.includes('class="spenta"'));
  xmlBenFormato(svg, 'tabellone sullo schermo');
});

test('due soli tabelloni, leggeri, per tutti i traguardi', () => {
  assert.deepEqual(fs.readdirSync(path.join(RADICE, 'assets', 'tabelloni')).sort(), ['gouache.webp', 'maiolica.webp']);
  for (const mazzo of ['gouache', 'maiolica']) {
    const immagine = Tabellone.immagineDi(mazzo);
    assert.ok(fs.statSync(path.join(RADICE, immagine)).size < 400_000, immagine + ' troppo pesante');
    for (const traguardo of [30, 40, 50]) {
      const svg = Tabellone.svg({ mazzo, traguardo, caselle: { 5: 'doppio', 9: 'indietro' } });
      assert.ok(svg.includes(`<image href="${immagine}"`));
      assert.equal([...svg.matchAll(/class="arrivo"/g)].length, traguardo < 50 ? 1 : 0, 'arrivo ' + traguardo);
      assert.equal([...svg.matchAll(/class="spenta"/g)].length, 50 - traguardo, 'caselle spente ' + traguardo);
      assert.equal([...svg.matchAll(/class="speciale"/g)].length, 2);
      assert.ok(svg.includes('>×2</text>') && svg.includes('>−5</text>'));
      xmlBenFormato(svg, mazzo + ' ' + traguardo);
    }
  }
});

function xmlBenFormato(testo, nome) {
  const pila = [];
  const resto = testo.replace(/<(\/?)([\w:-]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g, (tutto, chiude, tag, attr, vuoto) => {
    if (chiude) assert.equal(pila.pop(), tag, `${nome}: chiusura fuori posto di ${tag}`);
    else if (!vuoto) pila.push(tag);
    return '';
  });
  assert.ok(!resto.includes('<'), `${nome}: marcatura non valida vicino a ${resto.slice(resto.indexOf('<'), resto.indexOf('<') + 60)}`);
  assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(testo), `${nome}: & non protetta`);
  assert.deepEqual(pila, [], `${nome}: elementi non chiusi`);
}

test('assets/tabellone.svg è quello del generatore, stampabile in A3 con le regole', () => {
  const file = leggi('assets/tabellone.svg');
  const pittura = fs.readFileSync(path.join(RADICE, 'assets', 'tabellone-maiolica.jpg')).toString('base64');
  const atteso = Tabellone.svg({ stampa: true, traguardo: 50, immagine: 'data:image/jpeg;base64,' + pittura }) + '\n';
  assert.ok(file === atteso, 'rigenerare con: node strumenti/genera_grafica.js');
  assert.match(file, /viewBox="0 0 420 297" width="420mm" height="297mm"/);
  assert.match(file, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  const senzaPittura = file.replace(pittura, '').trim();
  xmlBenFormato(senzaPittura, 'tabellone.svg');
  for (const pezzo of ['Allusia', 'Narratore', 'due a testa', 'Narratore 0, altri 2', 'massimo 3', 'si arriva a 30, 40 o 50']) {
    assert.ok(senzaPittura.includes(pezzo), 'manca: ' + pezzo);
  }
  assert.equal(casellePiene(file).length, 51);
  assert.ok(!/href="(?!data:)|<script|url\((?!#)/.test(senzaPittura), 'il file da stampare non deve dipendere da risorse esterne');
});

test('assets/qr-sito.svg è il QR dell\'indirizzo pubblicato nel README', () => {
  const sito = /https:\/\/[\w.-]+\.github\.io\/Allusia\//.exec(leggi('README.md'));
  assert.ok(sito, 'il README deve indicare l\'indirizzo del gioco');
  const contesto = vm.createContext({});
  vm.runInContext('var self = this;', contesto);
  vm.runInContext(leggi('js/comune.js'), contesto);
  const qrcode = require(path.join(RADICE, 'vendor', 'qrcode-generator', 'qrcode.js'));
  const atteso = contesto.Comune.svgQR(sito[0], qrcode).replace('<svg ', '<svg width="300" height="300" ') + '\n';
  assert.equal(leggi('assets/qr-sito.svg'), atteso);
  xmlBenFormato(atteso.trim(), 'qr-sito.svg');
});

test('assets/icona.svg è un SVG ben formato', () => {
  xmlBenFormato(leggi('assets/icona.svg').trim(), 'icona.svg');
});

// --- Pedine ---------------------------------------------------------------

function plancia(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const prima = globalThis.document;
  globalThis.document = new Documento();
  t.after(() => { globalThis.document = prima; });
  const contenitore = new Nodo('section');
  const tabellone = Tabellone.crea(contenitore);
  const strato = contenitore.querySelector('.pedine');
  const pedine = () => strato.figli.map((nodo) => {
    const [cerchio, iniziale] = nodo.figli;
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(nodo.style.transform);
    return { colore: cerchio.getAttribute('fill'), iniziale: iniziale.textContent, x: Number(m[1]), y: Number(m[2]) };
  });
  const attendi = (giri = 60) => { for (let i = 0; i < giri; i++) t.mock.timers.tick(500); };
  return { tabellone, pedine, attendi };
}

const sullaCasella = (p, k) => {
  const c = Tabellone.centro(k);
  return Math.abs(p.x - c.x) <= 25 && Math.abs(p.y - c.y) <= 15;
};

const COLORI = ['#e4572e', '#f3a712', '#76b041', '#17bebb', '#4f7cff', '#a066d3', '#f06fa4', '#f4f1de'];
const otto = (punti) => ['anna', 'bruno', 'Carla', 'Dario', 'Elena', 'èva', 'Greta', 'Ivo']
  .map((nome, i) => ({ n: i + 1, nome, colore: COLORI[i], punti }));

test('pedine: colore, iniziale maiuscola, otto sulla stessa casella restano distinguibili', (t) => {
  const { tabellone, pedine, attendi } = plancia(t);
  tabellone.aggiorna(otto(0));
  attendi();
  const p = pedine();
  assert.equal(p.length, 8);
  assert.deepEqual(p.map((x) => x.colore), COLORI);
  assert.deepEqual(p.map((x) => x.iniziale), ['A', 'B', 'C', 'D', 'E', 'È', 'G', 'I']);
  for (const [i, a] of p.entries()) {
    assert.ok(sullaCasella(a, 0), 'fuori casella');
    for (const b of p.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 10, 'pedine sovrapposte');
  }
});

test('pedine: avanzano fino al punteggio, si fermano a 30, tornano a 0, spariscono', (t) => {
  const { tabellone, pedine, attendi } = plancia(t);
  const uno = (punti) => [{ n: 1, nome: 'Anna', colore: COLORI[0], punti }];
  tabellone.aggiorna(uno(0));
  attendi();
  tabellone.aggiorna(uno(5));
  t.mock.timers.tick(500);
  assert.ok(sullaCasella(pedine()[0], 1), 'un passo alla volta');
  attendi();
  assert.ok(sullaCasella(pedine()[0], 5));
  tabellone.aggiorna(uno(34));
  attendi();
  assert.ok(sullaCasella(pedine()[0], 30));
  tabellone.aggiorna(uno(0));
  assert.ok(sullaCasella(pedine()[0], 0));
  tabellone.aggiorna([]);
  assert.equal(pedine().length, 0);
});

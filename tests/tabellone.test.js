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
const casellePiene = (svg) => svg.match(/<rect [^>]*rx="7"[^>]*>/g) || [];
const distanza = (a, b) => Math.abs(a.colonna - b.colonna) + Math.abs(a.riga - b.riga);

test('31 caselle distinte, ognuna accanto alla successiva, senza scorciatoie', () => {
  const celle = Tabellone.CELLE;
  assert.equal(celle.length, 31);
  assert.equal(new Set(celle.map((c) => c.colonna + ',' + c.riga)).size, 31);
  for (let k = 0; k < 30; k++) assert.equal(distanza(celle[k], celle[k + 1]), 1, `da ${k} a ${k + 1}`);
  for (let a = 0; a < 31; a++) {
    for (let b = a + 2; b < 31; b++) assert.ok(distanza(celle[a], celle[b]) > 1, `percorso ambiguo tra ${a} e ${b}`);
  }
  // Serpentina: le righe piene si percorrono a versi alternati.
  const versi = [];
  for (let k = 0; k < 30; k++) {
    const d = Math.sign(celle[k + 1].colonna - celle[k].colonna);
    if (d && versi.at(-1) !== d) versi.push(d);
  }
  assert.deepEqual(versi, [1, -1, 1, -1]);
});

test('i centri stanno nel tabellone; si parte in basso e si arriva in alto', () => {
  for (let k = 0; k <= 30; k++) {
    const c = Tabellone.centro(k);
    assert.ok(c.x > 0 && c.x < Tabellone.LARGHEZZA && c.y > 0 && c.y < Tabellone.ALTEZZA, `casella ${k}`);
  }
  assert.ok(Tabellone.centro(0).y > Tabellone.centro(30).y);
  assert.deepEqual(Tabellone.centro(45), Tabellone.centro(30));
  assert.deepEqual(Tabellone.centro(-3), Tabellone.centro(0));
});

test('nel disegno: 31 riquadri numerati 0..30, al posto giusto e senza sovrapporsi', () => {
  const svg = Tabellone.svg();
  const riquadri = casellePiene(svg).map((t) => ({
    x: attributo(t, 'x'), y: attributo(t, 'y'), l: attributo(t, 'width'), a: attributo(t, 'height')
  }));
  assert.equal(riquadri.length, 31);
  riquadri.forEach((r, k) => {
    const c = Tabellone.centro(k);
    assert.ok(Math.abs(r.x + r.l / 2 - c.x) < 0.1 && Math.abs(r.y + r.a / 2 - c.y) < 0.1, `riquadro ${k}`);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.l <= Tabellone.LARGHEZZA && r.y + r.a <= Tabellone.ALTEZZA);
    for (let j = k + 1; j < 31; j++) {
      const q = riquadri[j];
      const sovrapposti = r.x < q.x + q.l && q.x < r.x + r.l && r.y < q.y + q.a && q.y < r.y + r.a;
      assert.ok(!sovrapposti, `le caselle ${k} e ${j} si sovrappongono`);
    }
  });
  const numeri = [...svg.matchAll(/<text [^>]*>(\d+)<\/text>/g)].map((m) => Number(m[1]));
  assert.deepEqual(numeri, Array.from({ length: 31 }, (_, i) => i));
  assert.ok(svg.includes('<g class="pedine"></g>'));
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
  assert.equal(file, Tabellone.svg({ stampa: true }) + '\n', 'rigenerare con: node strumenti/genera_grafica.js');
  assert.match(file, /viewBox="0 0 420 297" width="420mm" height="297mm"/);
  assert.match(file, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  xmlBenFormato(file.trim(), 'tabellone.svg');
  for (const pezzo of ['Allusia', 'Narratore', 'due a testa', 'Narratore 0, altri 2', 'massimo 3', 'si arriva a 30']) {
    assert.ok(file.includes(pezzo), 'manca: ' + pezzo);
  }
  assert.equal(casellePiene(file).length, 31);
  assert.ok(!/href=|<image|<script|url\((?!#)/.test(file), 'il file da stampare non deve dipendere da risorse esterne');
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

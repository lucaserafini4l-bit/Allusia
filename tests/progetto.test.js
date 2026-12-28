/* Il progetto pubblicato: codici stanza e indirizzi, pagine senza build,
 * librerie con licenza, nessuna chiave nel repository. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const RADICE = path.join(__dirname, '..');
const Rete = require(path.join(RADICE, 'js', 'rete.js'));
const leggi = (p) => fs.readFileSync(path.join(RADICE, p), 'utf8');

// GitHub Pages distingue maiuscole e minuscole: si confronta nome per nome.
function esisteEsatto(relativo) {
  let dove = RADICE;
  for (const pezzo of relativo.split('/').filter((x) => x && x !== '.')) {
    if (!fs.existsSync(dove) || !fs.readdirSync(dove).includes(pezzo)) return false;
    dove = path.join(dove, pezzo);
  }
  return true;
}

// --- Stanze e indirizzi ---------------------------------------------------

test('codice stanza: 4 lettere, senza I e O', () => {
  for (const caso of [() => 0, () => 0.999999999, Math.random]) {
    for (let i = 0; i < 200; i++) assert.match(Rete.codiceCasuale(caso), /^[A-HJ-NP-Z]{4}$/);
  }
  assert.ok(new Set(Array.from({ length: 500 }, () => Rete.codiceCasuale())).size > 480);
});

test('codice scritto a mano: maiuscole e spazi tollerati, il resto rifiutato', () => {
  assert.equal(Rete.normalizzaCodice(' abcd '), 'ABCD');
  assert.equal(Rete.normalizzaCodice('WxYz'), 'WXYZ');
  for (const no of ['', 'abc', 'abcde', 'ab1d', 'a cd', 'àbcd', null, undefined, 1234]) {
    assert.equal(Rete.normalizzaCodice(no), '', String(no));
  }
  assert.ok(Rete.idStanza('ABCD').endsWith('ABCD'));
  assert.notEqual(Rete.idStanza('ABCD'), Rete.idStanza('ABCE'));
});

test('il QR porta a gioca.html?stanza=XXXX anche sotto una sottocartella', () => {
  for (const pagina of ['https://x.github.io/Allusia/', 'https://x.github.io/Allusia/index.html?stanza=WXYZ#a']) {
    assert.equal(Rete.indirizzoGiocatore(pagina, 'WXYZ'), 'https://x.github.io/Allusia/gioca.html?stanza=WXYZ');
  }
});

test('identità del telefono: 32 cifre esadecimali, sempre diversa', () => {
  // Nel browser "self" ha crypto: si riproduce lo stesso ambiente.
  const contesto = vm.createContext({ crypto: { getRandomValues: (a) => { a.set(crypto.randomBytes(a.length)); return a; } } });
  vm.runInContext('var self = this;', contesto);
  vm.runInContext(leggi('js/rete.js'), contesto);
  const segreti = Array.from({ length: 100 }, () => contesto.Rete.nuovoSegreto());
  assert.ok(segreti.every((s) => /^[0-9a-f]{32}$/.test(s)));
  assert.equal(new Set(segreti).size, 100);
});

test('il messaggio di invito contiene link, codice e le regole in breve', () => {
  const testo = Rete.invito('https://x.github.io/Allusia/gioca.html?stanza=WXYZ', 'WXYZ');
  for (const pezzo of ['https://x.github.io/Allusia/gioca.html?stanza=WXYZ', 'WXYZ', 'Narratore', '2 carte', '30', 'massimo 3', '3 a 8']) {
    assert.ok(testo.includes(pezzo), 'nell\'invito manca: ' + pezzo);
  }
});

// --- File pubblicati ------------------------------------------------------

test('ogni file richiamato dalle pagine esiste, è locale e ha un percorso relativo', () => {
  for (const pagina of ['index.html', 'gioca.html']) {
    const html = leggi(pagina);
    const riferimenti = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(riferimenti.length >= 5);
    for (const r of riferimenti) {
      assert.ok(!/^([a-z]+:)?\/\//i.test(r), `${pagina} carica risorse esterne: ${r}`);
      assert.ok(!r.startsWith('/'), `${pagina}: percorso assoluto, si rompe su GitHub Pages: ${r}`);
      assert.ok(esisteEsatto(r.split(/[?#]/)[0]), `${pagina}: manca ${r}`);
    }
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      assert.match(m[1], /src="(js|vendor)\//);
      assert.ok(!/type="module"/.test(m[1]));
    }
  }
  assert.ok(!/@import|url\(\s*['"]?(https?:)?\/\//.test(leggi('css/stile.css')));
});

test('tutti gli script si analizzano senza errori di sintassi', () => {
  for (const cartella of ['js', 'strumenti']) {
    for (const f of fs.readdirSync(path.join(RADICE, cartella)).filter((x) => x.endsWith('.js'))) {
      assert.doesNotThrow(() => new vm.Script(leggi(`${cartella}/${f}`), { filename: f }), f);
    }
  }
});

test('gli script caricati da ogni pagina bastano: nessun nome globale mancante all\'avvio', () => {
  // L'avvio vero è provato in interfaccia.test.js; qui l'ordine dichiarato nelle pagine.
  const ordine = (pagina) => [...leggi(pagina).matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  const prima = (lista, a, b) => assert.ok(lista.indexOf(a) >= 0 && lista.indexOf(a) < lista.indexOf(b), `${a} prima di ${b}`);
  const host = ordine('index.html');
  for (const f of ['vendor/peerjs/peerjs.min.js', 'vendor/qrcode-generator/qrcode.js', 'js/regole.js', 'js/rete.js', 'js/sala.js', 'js/comune.js', 'js/tabellone.js']) {
    prima(host, f, 'js/host.js');
  }
  prima(host, 'js/regole.js', 'js/sala.js');
  const telefono = ordine('gioca.html');
  for (const f of ['vendor/peerjs/peerjs.min.js', 'js/regole.js', 'js/rete.js', 'js/comune.js']) prima(telefono, f, 'js/gioca.js');
  // Il telefono può ospitare la partita («senza PC»), ma non è mai il tabellone comune.
  for (const f of ['js/sala.js', 'js/tabellone.js', 'js/mappa.js', 'js/ospite.js', 'vendor/qrcode-generator/qrcode.js']) prima(telefono, f, 'js/gioca.js');
  prima(telefono, 'js/regole.js', 'js/sala.js');
  assert.ok(!telefono.includes('js/host.js'));
});

test('librerie di terzi con la loro licenza, e licenza del progetto', () => {
  for (const libreria of fs.readdirSync(path.join(RADICE, 'vendor'))) {
    assert.match(leggi(`vendor/${libreria}/LICENSE`), /Permission is hereby granted|MIT/i, libreria);
  }
  assert.match(leggi('LICENSE'), /Permission is hereby granted/);
});

test('.gitignore protegge le chiavi e i file di lavoro', () => {
  const righe = leggi('.gitignore').split(/\r?\n/).map((r) => r.trim());
  for (const attesa of ['.env', '.env.*', '!.env.example', 'strumenti/originali/']) assert.ok(righe.includes(attesa), attesa);
});

/* Non apre mai i file .env (a parte il modello .env.example) né i file esclusi da Git. */
function filePubblicati(cartella = '') {
  const trovati = [];
  for (const voce of fs.readdirSync(path.join(RADICE, cartella), { withFileTypes: true })) {
    const relativo = cartella ? `${cartella}/${voce.name}` : voce.name;
    if (voce.name.startsWith('.env') && voce.name !== '.env.example') continue;
    if (['.git', '__pycache__', 'node_modules'].includes(voce.name)) continue;
    if (relativo === 'strumenti/originali' || relativo === 'strumenti/.stato.json') continue;
    if (voce.name.endsWith('.log') || voce.name === 'messaggio-whatsapp.txt') continue;
    if (voce.isDirectory()) trovati.push(...filePubblicati(relativo));
    else if (!/\.(webp|png|jpe?g|img)$/i.test(voce.name)) trovati.push(relativo);
  }
  return trovati;
}

test('nessuna chiave API nei file da pubblicare', () => {
  const MODELLI = [
    // Valore sulla stessa riga: con \s una riga vuota «ID=» seguita da «HF_API_KEY_SECRET=» sembrava una chiave.
    /HF_API_KEY_(ID|SECRET)["']?[ \t]*[=:][ \t]*["']?[A-Za-z0-9_-]{8,}/,
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{32,}/i,
    /\b(Key|Bearer) [A-Za-z0-9_-]{16,}:[A-Za-z0-9_-]{16,}/,
    /\b(sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35})/
  ];
  const sospetti = [];
  for (const file of filePubblicati()) {
    const testo = leggi(file);
    MODELLI.forEach((m, i) => { if (m.test(testo)) sospetti.push(`${file} (modello ${i})`); });
  }
  assert.deepEqual(sospetti, []);
});

test('il modello .env.example non contiene valori veri', () => {
  const sospette = leggi('.env.example').split(/\r?\n/)
    .filter((r) => r && !r.startsWith('#') && r.includes('='))
    .filter((r) => /[0-9a-f]{16,}|[0-9a-f]{8}-[0-9a-f]{4}-/i.test(r.slice(r.indexOf('=') + 1)))
    .map((r) => r.slice(0, r.indexOf('=')));
  assert.deepEqual(sospette, []);
});

test('il README dice dove giocare e come provare', () => {
  const readme = leggi('README.md');
  assert.match(readme, /https:\/\/[\w.-]+\.github\.io\/Allusia\//);
  assert.match(readme, /https:\/\/[\w.-]+\.github\.io\/Allusia\/gioca\.html/);
  assert.ok(readme.includes('node --test "tests/*.test.js"'));
  for (const [, collegamento, immagine] of readme.matchAll(/\]\(([^)#]+)\)|<img src="([^"]+)"/g)) {
    const destinazione = collegamento || immagine;
    if (!/^https?:/.test(destinazione)) assert.ok(esisteEsatto(destinazione), 'manca ' + destinazione);
  }
});

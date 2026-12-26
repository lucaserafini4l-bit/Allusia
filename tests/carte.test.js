/* Le 100 carte: tutte presenti, 600x900, sotto i 150 KB e visivamente diverse.
 * Richiede Python 3 con Pillow (variabile PYTHON per indicare un altro interprete). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const RADICE = path.join(__dirname, '..');
const CARTE = path.join(RADICE, 'assets', 'cards');

let memoria = null;
function esame() {
  if (memoria) return memoria;
  const script = path.join(__dirname, 'aiuti', 'carte_controlla.py');
  // Niente -I: escluderebbe i pacchetti utente, dove Pillow è spesso installato.
  const r = spawnSync(process.env.PYTHON || 'python', ['-B', script, CARTE], {
    encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 300000
  });
  assert.equal(r.status, 0, 'controllo immagini non eseguito: ' + (r.error || r.stderr));
  memoria = JSON.parse(r.stdout);
  return memoria;
}

test('ci sono tutte le carte da 001 a 100, e nient\'altro', () => {
  const e = esame();
  assert.deepEqual(e.mancanti, [], `mancano ${e.mancanti.length} carte`);
  assert.deepEqual(e.estranei, []);
  assert.deepEqual(e.rotte, []);
  assert.equal(e.carte.length, 100);
});

test('ogni carta presente è un WEBP 600x900', () => {
  const e = esame();
  assert.ok(e.carte.length > 0);
  assert.deepEqual(e.carte.filter((c) => c.formato !== 'WEBP' || c.larghezza !== 600 || c.altezza !== 900), []);
});

test('ogni carta pesa meno di 150 KB', () => {
  assert.deepEqual(esame().carte.filter((c) => c.byte > 150000).map((c) => [c.nome, c.byte]), []);
});

test('nessuna carta è vuota o a tinta unita', () => {
  assert.deepEqual(esame().carte.filter((c) => c.contrasto < 12).map((c) => [c.nome, c.contrasto]), []);
});

test('il confronto riconosce davvero una copia ritoccata (prova del rilevatore)', () => {
  const prove = esame().autoprova;
  assert.ok(prove.length > 0);
  assert.deepEqual(prove.filter((p) => !p.riconosciuta), []);
});

test('le carte sono tutte visivamente diverse', () => {
  assert.deepEqual(esame().simili, [], 'coppie di carte troppo simili');
});

test('il gioco cerca le carte con gli stessi nomi dei file', () => {
  const contesto = vm.createContext({});
  vm.runInContext('var self = this;', contesto);
  vm.runInContext(fs.readFileSync(path.join(RADICE, 'js', 'comune.js'), 'utf8'), contesto);
  for (let id = 1; id <= 100; id++) {
    const atteso = `assets/cards/${String(id).padStart(3, '0')}.webp`;
    assert.equal(contesto.Comune.percorsoCarta(id), atteso);
    assert.ok(fs.existsSync(path.join(RADICE, atteso)), 'manca ' + atteso);
  }
});

test('100 scene diverse in strumenti/prompts.json, con identificativi 1..100', () => {
  const scene = JSON.parse(fs.readFileSync(path.join(RADICE, 'strumenti', 'prompts.json'), 'utf8'));
  assert.deepEqual(scene.map((s) => s.id).sort((a, b) => a - b), Array.from({ length: 100 }, (_, i) => i + 1));
  for (const campo of ['scena', 'prompt']) {
    assert.equal(new Set(scene.map((s) => s[campo].trim().toLowerCase())).size, 100, campo + ' ripetuto');
  }
});

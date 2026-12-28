/* I due mazzi da 99 carte: tutte presenti, 600x900, sotto i 150 KB e visivamente diverse.
 * Richiede Python 3 con Pillow (variabile PYTHON per indicare un altro interprete). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const RADICE = path.join(__dirname, '..');
const CARTELLE = { gouache: 'cards', maiolica: 'maiolica' };

const memoria = {};
function esame(mazzo) {
  if (memoria[mazzo]) return memoria[mazzo];
  const CARTE = path.join(RADICE, 'assets', CARTELLE[mazzo]);
  const script = path.join(__dirname, 'aiuti', 'carte_controlla.py');
  // Niente -I: escluderebbe i pacchetti utente, dove Pillow è spesso installato.
  const r = spawnSync(process.env.PYTHON || 'python', ['-B', script, CARTE], {
    encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 300000
  });
  assert.equal(r.status, 0, 'controllo immagini non eseguito: ' + (r.error || r.stderr));
  memoria[mazzo] = JSON.parse(r.stdout);
  return memoria[mazzo];
}

for (const mazzo of Object.keys(CARTELLE)) {

test(mazzo + ': tutte le carte da 001 a 099, e nient\'altro', () => {
  const e = esame(mazzo);
  assert.deepEqual(e.mancanti, [], `mancano ${e.mancanti.length} carte`);
  assert.deepEqual(e.estranei, []);
  assert.deepEqual(e.rotte, []);
  assert.equal(e.carte.length, 99);
});

test(mazzo + ': ogni carta è un WEBP 600x900', () => {
  const e = esame(mazzo);
  assert.ok(e.carte.length > 0);
  assert.deepEqual(e.carte.filter((c) => c.formato !== 'WEBP' || c.larghezza !== 600 || c.altezza !== 900), []);
});

test(mazzo + ': ogni carta pesa meno di ' + (mazzo === 'gouache' ? 150 : 160) + ' KB', () => {
  assert.deepEqual(esame(mazzo).carte.filter((c) => c.byte > (mazzo === 'gouache' ? 150000 : 160000)).map((c) => [c.nome, c.byte]), []);
});

test(mazzo + ': nessuna carta è vuota o a tinta unita', () => {
  assert.deepEqual(esame(mazzo).carte.filter((c) => c.contrasto < 12).map((c) => [c.nome, c.contrasto]), []);
});

test(mazzo + ': il confronto riconosce davvero una copia ritoccata (prova del rilevatore)', () => {
  const prove = esame(mazzo).autoprova;
  assert.ok(prove.length > 0);
  assert.deepEqual(prove.filter((p) => !p.riconosciuta), []);
});

test(mazzo + ': carte tutte visivamente diverse', () => {
  assert.deepEqual(esame(mazzo).simili, [], 'coppie di carte troppo simili');
});

}

test('il gioco cerca le carte con gli stessi nomi dei file', () => {
  const contesto = vm.createContext({});
  vm.runInContext('var self = this;', contesto);
  vm.runInContext(fs.readFileSync(path.join(RADICE, 'js', 'comune.js'), 'utf8'), contesto);
  for (const [mazzo, cartella] of Object.entries(CARTELLE)) {
    contesto.Comune.usaMazzo(mazzo);
    for (let id = 1; id <= 99; id++) {
      const atteso = `assets/${cartella}/${String(id).padStart(3, '0')}.webp`;
      assert.equal(contesto.Comune.percorsoCarta(id), atteso);
      assert.ok(fs.existsSync(path.join(RADICE, atteso)), 'manca ' + atteso);
    }
  }
});

test('99 scene diverse in strumenti/prompts.json, con identificativi 1..99', () => {
  const scene = JSON.parse(fs.readFileSync(path.join(RADICE, 'strumenti', 'prompts.json'), 'utf8'));
  assert.deepEqual(scene.map((s) => s.id).sort((a, b) => a - b), Array.from({ length: 99 }, (_, i) => i + 1));
  for (const campo of ['scena', 'prompt']) {
    assert.equal(new Set(scene.map((s) => s[campo].trim().toLowerCase())).size, 99, campo + ' ripetuto');
  }
});

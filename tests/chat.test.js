/* Chat di stanza: invio, limiti, persistenza, pagine vere. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Mondo, SITO } = require('./aiuti/mondo.js');
const Sala = require(path.join(__dirname, '..', 'js', 'sala.js'));

function sala() {
  let ora = 1000;
  const s = new Sala({ stanza: 'PROV', ora: () => ora });
  const posta = [];
  const telefono = { send: (m) => posta.push(JSON.parse(JSON.stringify(m))), close() {} };
  s.ricevi(telefono, { t: 'entra', segreto: 'a'.repeat(32), nome: 'Anna' });
  return { s, telefono, posta, passa: () => { ora += 1000; } };
}

test('chat: pulisce, limita lunghezza e raffiche, conserva gli ultimi 50', () => {
  const { s, telefono, posta, passa } = sala();
  s.ricevi(telefono, { t: 'chat', testo: '  ciao  ' });
  s.ricevi(telefono, { t: 'chat', testo: 'troppo presto' });
  passa();
  s.ricevi(telefono, { t: 'chat', testo: '   ' });
  s.ricevi(telefono, { t: 'chat', testo: { a: 1 } });
  assert.deepEqual(s.chat.map((m) => m.testo), ['ciao']);
  assert.equal(posta.at(-1).vista.chat[0].nome, 'Anna');
  for (let i = 0; i < 60; i++) { passa(); s.ricevi(telefono, { t: 'chat', testo: 'x'.repeat(500) }); }
  assert.equal(s.chat.length, 50);
  assert.equal(s.chat.at(-1).id, 61);
  assert.ok(s.chat.at(-1).testo.length <= 200);
  assert.deepEqual(new Sala({ stanza: 'PROV', salvata: JSON.parse(JSON.stringify(s.serializza())) }).chat, s.chat);
});

test('chat: chi non è entrato non può scrivere', () => {
  const { s } = sala();
  s.ricevi({ send() {}, close() {} }, { t: 'chat', testo: 'intruso' });
  assert.deepEqual(s.chat, []);
});

test('chat nelle pagine: il messaggio di un telefono arriva a tabellone e altri, come testo', () => {
  const mondo = new Mondo();
  const schermo = mondo.apri('index.html', SITO + '?stanza=CHAT');
  mondo.avanza(100);
  const [anna, bruno] = ['Anna', 'Bruno'].map((nome) => {
    const t = mondo.apri('gioca.html', SITO + 'gioca.html?stanza=CHAT');
    mondo.avanza(200);
    t.scrivi(t.perId('nome'), nome);
    t.azione('entra').click();
    mondo.avanza(200);
    return t;
  });
  anna.perId('btnChat').click();
  anna.scrivi(anna.perId('chatTesto'), '<b>ciao</b>');
  anna.azione('chat-invia').click();
  mondo.avanza(200);
  assert.equal(anna.perId('chatTesto').value, '');
  assert.match(anna.testo(), /<b>ciao<\/b>/);
  assert.equal(bruno.perId('btnChat').textContent, '💬 1');
  assert.equal(schermo.perId('btnChat').textContent, '💬 1');
  bruno.perId('btnChat').click();
  assert.match(bruno.testo(), /<b>ciao<\/b>/);
  assert.equal(bruno.perId('btnChat').textContent, '💬 Chat');
  schermo.perId('btnChat').click();
  assert.match(schermo.testo(), /<b>ciao<\/b>/);
  assert.equal(schermo.perId('chatTesto'), null);
  assert.deepEqual(mondo.errori, []);
});

test('timer: 30 secondi a fase, riparte al cambio, assente in attesa e risultati', () => {
  let ora = 5000;
  const s = new Sala({ stanza: 'TMPO', ora: () => ora });
  assert.equal(s.vista().timer, null);
  for (const [i, c] of ['a', 'b', 'c'].entries()) {
    s.ricevi({ send() {}, close() {} }, { t: 'entra', segreto: c.repeat(32), nome: 'G' + i });
  }
  s.inizia();
  assert.equal(s.vista().timer.resta, 30000);
  ora += 12000;
  assert.equal(s.vista().timer.resta, 18000);
  ora += 60000;
  assert.equal(s.vista().timer.resta, 0);
  assert.equal(s.vista().fase, 'indizio', 'allo scadere non si muove nulla');
  s.stato.fase = 'scelta';
  assert.equal(s.vista().timer.resta, 30000);
  s.stato.fase = 'risultati';
  assert.equal(s.vista().timer, null);
});

test('timer nelle pagine: scorre su tabellone e telefono fino a «Tempo!»', () => {
  const mondo = new Mondo();
  const schermo = mondo.apri('index.html', SITO + '?stanza=TMPO');
  mondo.avanza(100);
  const telefoni = ['Anna', 'Bruno', 'Carla'].map((nome) => {
    const t = mondo.apri('gioca.html', SITO + 'gioca.html?stanza=TMPO');
    mondo.avanza(200);
    t.scrivi(t.perId('nome'), nome);
    t.azione('entra').click();
    mondo.avanza(200);
    return t;
  });
  schermo.azione('inizia').click();
  mondo.avanza(1100);
  assert.match(schermo.perId('timer').textContent, /⏱ (28|29)/);
  mondo.avanza(10000);
  assert.match(telefoni[1].perId('timer').textContent, /⏱ (18|19)/);
  mondo.avanza(25000);
  assert.equal(schermo.perId('timer').textContent, '⏱ Tempo!');
  assert.equal(telefoni[1].perId('timer').textContent, '⏱ Tempo!');
  assert.deepEqual(mondo.errori, []);
});

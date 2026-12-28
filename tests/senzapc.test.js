/* «Senza PC»: un telefono ospita la partita e ci gioca, gli altri entrano come sempre. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Mondo, SITO } = require('./aiuti/mondo.js');
const { casoSeminato, scegli } = require('./aiuti/gioco.js');

const PAGINA = SITO + 'gioca.html';

function telefono(mondo, nome, url, archivio = new Map()) {
  const pagina = mondo.apri('gioca.html', url, archivio);
  mondo.avanza(100);
  return { pagina, nome, archivio };
}

const codiceDi = (tel) => tel.archivio.get('allusia.ospite');
const salvata = (ospite) => JSON.parse(ospite.archivio.get('allusia.sala.' + codiceDi(ospite)));
const stato = (ospite) => salvata(ospite).stato;
const numero = (ospite, tel) => salvata(ospite).segreti[tel.archivio.get('allusia.segreto')];

function entra(mondo, tel) {
  tel.pagina.scrivi(tel.pagina.perId('nome'), tel.nome);
  tel.pagina.azione('entra').click();
  mondo.avanza(100);
}

function tavolata(quanti = 3) {
  const mondo = new Mondo();
  const ospite = telefono(mondo, 'Anna', PAGINA + '?crea=1');
  entra(mondo, ospite);
  const codice = codiceDi(ospite);
  const altri = ['Bruno', 'Carla', 'Dario'].slice(0, quanti - 1).map((nome) => {
    const tel = telefono(mondo, nome, `${PAGINA}?stanza=${codice}`);
    entra(mondo, tel);
    return tel;
  });
  return { mondo, ospite, altri, codice, telefoni: [ospite, ...altri] };
}

function premi(nodo) {
  if (!nodo || nodo.disabled) return false;
  nodo.click();
  return true;
}

function muovi(tel, caso) {
  const p = tel.pagina;
  const zoom = p.perId('zoom');
  if (zoom) return premi(p.azione('scegli', zoom)) || premi(p.azione('chiudi', zoom));
  const indizio = p.perId('indizio');
  if (indizio) {
    p.scrivi(indizio, 'Indizio di ' + tel.nome);
    return premi(p.azione('conferma'));
  }
  if (premi(p.azione('conferma')) || premi(p.azione('avanti'))) return true;
  const corpo = p.perId('corpo');
  if (!/Tocca la carta|Scegli la carta|Scegli due carte|Qual è la carta/.test(corpo.textContent)) return false;
  const libere = corpo.tutti((n) => n.hasAttribute('data-carta') && !n.classi.includes('scelta') && !n.trova((x) => x.classi.includes('segno')));
  return libere.length ? premi(scegli(libere, caso)) : false;
}

test('il telefono senza stanza offre di creare la partita; il tabellone su schermo stretto pure', () => {
  const mondo = new Mondo();
  const tel = telefono(mondo, 'Anna', PAGINA);
  assert.equal(tel.pagina.azione('crea').getAttribute('href'), 'gioca.html?crea=1');
  assert.equal(tel.pagina.azione('riprendi'), null);
  const schermo = mondo.apri('index.html', SITO + 'index.html');
  mondo.avanza(100);
  assert.equal(schermo.azione('senza-pc').getAttribute('href'), 'gioca.html?crea=1');
  assert.deepEqual(mondo.errori, []);
});

test('chi crea la partita gioca dal proprio telefono e mostra il QR agli altri', () => {
  const mondo = new Mondo();
  const ospite = telefono(mondo, 'Anna', PAGINA + '?crea=1');
  const codice = codiceDi(ospite);
  assert.match(codice, /^[A-Z]{4}$/);
  assert.ok(ospite.pagina.perId('nome'), 'deve chiedere il nome');
  entra(mondo, ospite);
  assert.ok(ospite.pagina.testo().includes(codice));
  assert.ok(ospite.pagina.tutti((n) => n.classi.includes('qr')).length, 'serve il QR in sala d’attesa');
  ospite.pagina.azione('copia').click();
  assert.ok(ospite.pagina.copiati[0].includes(`${SITO}gioca.html?stanza=${codice}`));
  assert.ok(!ospite.pagina.copiati[0].includes('crea='));

  const amico = telefono(mondo, 'Bruno', `${PAGINA}?stanza=${codice}`);
  entra(mondo, amico);
  assert.equal(stato(ospite).giocatori.length, 2);
  assert.ok(ospite.pagina.testo().includes('Bruno'));
  assert.ok(!amico.pagina.tutti((n) => n.classi.includes('qr')).length);
  assert.deepEqual(mondo.errori, []);
});

test('partita completa con tre telefoni e nessun PC: ognuno riceve solo le sue carte', () => {
  const { mondo, ospite, altri, telefoni } = tavolata(3);
  const caso = casoSeminato(7);
  assert.ok(premi(ospite.pagina.azione('inizia')), 'chi ospita è il capo e può iniziare');
  mondo.avanza(200);
  let turni = 0;
  for (let giro = 0; giro < 4000 && stato(ospite).fase !== 'fine'; giro++) {
    for (const tel of telefoni) {
      muovi(tel, caso);
      mondo.avanza(60);
    }
    const s = stato(ospite);
    turni = s.turno;
    if (s.fase === 'indizio' || s.fase === 'scelta') {
      for (const tel of telefoni) {
        const mie = s.giocatori.find((g) => g.n === numero(ospite, tel)).mano;
        for (const id of tel.pagina.carteVisibili()) {
          const giocate = (s.giocate[numero(ospite, tel)] || []).concat(numero(ospite, tel) === s.narratore ? [s.cartaNarratore] : []);
          assert.ok(mie.includes(id) || giocate.includes(id), `${tel.nome} vede una carta non sua (turno ${s.turno}, ${s.fase})`);
        }
      }
    }
  }
  assert.equal(stato(ospite).fase, 'fine');
  assert.ok(turni > 3);
  for (const tel of altri) {
    for (const messaggio of tel.pagina.ricevuti) assert.ok(!JSON.stringify(messaggio).includes('"mano":[[') && !('segreti' in messaggio));
  }
  assert.deepEqual(mondo.errori, []);
});

test('il telefono che ospita si ricarica: partita, mano e giocatori restano', () => {
  const { mondo, ospite, altri, codice } = tavolata(3);
  ospite.pagina.azione('inizia').click();
  mondo.avanza(200);
  const prima = stato(ospite);
  ospite.pagina.chiudi();
  mondo.avanza(20000);
  const dopo = telefono(mondo, 'Anna', `${PAGINA}?stanza=${codice}`, ospite.archivio);
  mondo.avanza(20000);
  assert.deepEqual(stato(dopo).giocatori.map((g) => g.mano), prima.giocatori.map((g) => g.mano));
  assert.equal(stato(dopo).turno, prima.turno);
  assert.ok(dopo.pagina.carteVisibili().length >= 6);
  for (const tel of altri) assert.ok(tel.pagina.carteVisibili().length >= 6, tel.nome + ' non è rientrato');
  assert.deepEqual(mondo.errori, []);
});

test('schermo di chi ospita bloccato e sbloccato: tutti si ricollegano e l’ospite resta capo', () => {
  const { mondo, ospite, altri } = tavolata(3);
  ospite.pagina.blocca();
  mondo.avanza(60000);
  ospite.pagina.sblocca();
  mondo.avanza(30000);
  assert.ok(premi(ospite.pagina.azione('inizia')), 'il pulsante di inizio deve tornare all’ospite');
  mondo.avanza(500);
  assert.equal(stato(ospite).fase, 'indizio');
  for (const tel of altri) assert.ok(tel.pagina.carteVisibili().length >= 6);
  assert.deepEqual(mondo.errori, []);
});

test('una seconda scheda non ruba né sovrascrive la partita', () => {
  const { mondo, ospite, codice } = tavolata(3);
  const prima = ospite.archivio.get('allusia.sala.' + codice);
  const doppione = telefono(mondo, 'Anna', `${PAGINA}?stanza=${codice}`, ospite.archivio);
  mondo.avanza(15000);
  assert.ok(doppione.pagina.perId('rete').textContent.includes('altra scheda'));
  assert.equal(doppione.pagina.carteVisibili().length, 0);
  assert.equal(ospite.archivio.get('allusia.sala.' + codice), prima);
});

test('tabellone sul telefono: per tutti; i comandi solo a chi ospita', () => {
  const { mondo, ospite, altri } = tavolata(3);
  ospite.pagina.azione('inizia').click();
  mondo.avanza(200);
  const amico = altri[0].pagina;
  for (const p of [ospite.pagina, amico]) {
    assert.equal(p.perId('btnTabellone').hidden, false);
    p.perId('btnTabellone').click();
    assert.ok(p.tutti((n) => n.classi.includes('mappa')).length);
    assert.ok(p.tutti((n) => n.classi.includes('pedine')).length);
  }
  assert.equal(amico.azione('chiudi-partita'), null);
  assert.equal(amico.azione('togli-1'), null);
  assert.equal(ospite.pagina.azione('togli-' + numero(ospite, ospite)), null, 'non ci si toglie da soli');
  amico.azione('mappa-chiudi').click();
  assert.ok(!amico.tutti((n) => n.classi.includes('mappa')).length);
  assert.deepEqual(mondo.errori, []);
});

test('chi ospita toglie un giocatore con due tocchi', () => {
  const { mondo, ospite, altri } = tavolata(3);
  const n = numero(ospite, altri[1]);
  ospite.pagina.perId('btnTabellone').click();
  ospite.pagina.azione('togli-' + n).click();
  assert.equal(stato(ospite).giocatori.length, 3, 'il primo tocco chiede conferma');
  ospite.pagina.azione('togli-' + n).click();
  mondo.avanza(200);
  assert.equal(stato(ospite).giocatori.length, 2);
  assert.ok(altri[1].pagina.perId('nome'), 'chi è stato tolto torna alla richiesta del nome');
  assert.deepEqual(mondo.errori, []);
});

test('«Chiudi la partita» cancella tutto e libera il codice', () => {
  const { mondo, ospite, altri, codice } = tavolata(3);
  ospite.pagina.perId('btnTabellone').click();
  ospite.pagina.azione('chiudi-partita').click();
  ospite.pagina.azione('chiudi-partita').click();
  mondo.avanza(20000);
  assert.equal(ospite.archivio.has('allusia.ospite'), false);
  assert.equal(ospite.archivio.has('allusia.sala.' + codice), false);
  assert.equal(ospite.pagina.navigazioni.at(-1), PAGINA);
  assert.ok(altri[0].pagina.perId('rete').textContent.includes('non è aperta'));
});

test('la partita ospitata si può riprendere dalla prima schermata', () => {
  const { mondo, ospite, codice } = tavolata(3);
  ospite.pagina.chiudi();
  const casa = telefono(mondo, 'Anna', PAGINA, ospite.archivio);
  assert.equal(casa.pagina.azione('riprendi').getAttribute('href'), 'gioca.html?stanza=' + codice);
});

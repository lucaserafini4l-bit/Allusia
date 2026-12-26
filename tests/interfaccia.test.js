/* Prova dall'inizio alla fine senza browser: index.html e gioca.html con i loro script
 * veri, un DOM minimo, PeerJS in memoria e un orologio controllato. Si gioca solo
 * premendo i pulsanti. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Mondo, SITO } = require('./aiuti/mondo.js');
const { NOMI, casoSeminato, scegli, ordinati } = require('./aiuti/gioco.js');

// --- Aiuti ----------------------------------------------------------------

function apriSchermo(mondo, archivio = new Map(), url = SITO + 'index.html') {
  const pagina = mondo.apri('index.html', url, archivio);
  mondo.avanza(100);
  return pagina;
}

const codiceDi = (schermo) => schermo.perId('codice').textContent;

function apriTelefono(mondo, codice, nome, archivio = new Map()) {
  const pagina = mondo.apri('gioca.html', `${SITO}gioca.html?stanza=${codice}`, archivio);
  mondo.avanza(100);
  return { pagina, nome, archivio };
}

function entra(mondo, tel) {
  const campo = tel.pagina.perId('nome');
  assert.ok(campo, 'il telefono deve chiedere il nome');
  tel.pagina.scrivi(campo, tel.nome);
  tel.pagina.azione('entra').click();
  mondo.avanza(100);
}

function stanza(quanti) {
  const mondo = new Mondo();
  const schermo = apriSchermo(mondo);
  const codice = codiceDi(schermo);
  const telefoni = NOMI.slice(0, quanti).map((nome) => {
    const tel = apriTelefono(mondo, codice, nome);
    entra(mondo, tel);
    return tel;
  });
  return { mondo, schermo, codice, telefoni };
}

const salvata = (schermo) => JSON.parse(schermo.archivio.get('allusia.sala.' + codiceDi(schermo)));
const statoDi = (schermo) => salvata(schermo).stato;
const fase = (schermo) => schermo.document.body.dataset.fase;
const numeroDi = (schermo, tel) => salvata(schermo).segreti[tel.archivio.get('allusia.segreto')];
const manoVista = (tel) => tel.pagina.tutti((n) => n.hasAttribute('data-carta')).map((n) => Number(n.getAttribute('data-carta')));

function premi(nodo) {
  if (!nodo || nodo.disabled) return false;
  nodo.click();
  return true;
}

/* Un solo tocco, come farebbe una persona guardando lo schermo del telefono. */
function muovi(tel, caso) {
  const p = tel.pagina;
  const zoom = p.perId('zoom');
  if (zoom) return premi(p.azione('scegli', zoom)) || premi(p.azione('chiudi', zoom));
  const nome = p.perId('nome');
  if (nome) {
    p.scrivi(nome, tel.nome);
    return premi(p.azione('entra'));
  }
  const indizio = p.perId('indizio');
  if (indizio) {
    p.scrivi(indizio, 'Indizio di ' + tel.nome);
    return premi(p.azione('conferma'));
  }
  if (premi(p.azione('conferma')) || premi(p.azione('avanti'))) return true;
  const corpo = p.perId('corpo');
  if (!/Tocca la carta|Scegli la carta|Scegli due carte|Qual è la carta/.test(corpo.textContent)) return false;
  const libere = corpo.tutti((n) => n.hasAttribute('data-carta') &&
    !n.classi.includes('scelta') && !n.trova((x) => x.classi.includes('segno')));
  return libere.length ? premi(scegli(libere, caso)) : false;
}

/* Il tabellone mostra solo il tavolo; ogni telefono solo le proprie carte e il tavolo. */
function controllaSegreti(schermo, telefoni) {
  const { stato: s, segreti } = salvata(schermo);
  const tavolo = ['voto', 'risultati', 'fine'].includes(s.fase) ? s.tavolo : [];
  for (const carta of schermo.carteVisibili()) {
    assert.ok(tavolo.includes(carta), `il tabellone mostra la carta ${carta} in fase ${s.fase}`);
  }
  for (const tel of telefoni) {
    const n = segreti[tel.archivio.get('allusia.segreto')];
    if (n === undefined || tel.pagina.chiusa || tel.pagina.bloccata) continue;
    const mie = [...s.giocatori.find((g) => g.n === n).mano, ...(s.giocate[n] || [])];
    if (n === s.narratore && s.cartaNarratore !== null) mie.push(s.cartaNarratore);
    for (const carta of tel.pagina.carteVisibili()) {
      assert.ok(mie.includes(carta) || tavolo.includes(carta), `${tel.nome} vede la carta altrui ${carta} in fase ${s.fase}`);
    }
  }
}

function giocaFino(mondo, schermo, telefoni, obiettivo, caso = casoSeminato(7)) {
  for (let giro = 0; giro < 3000; giro++) {
    if (fase(schermo) === obiettivo) return;
    telefoni.forEach((tel) => muovi(tel, caso));
    mondo.avanza(100);
    controllaSegreti(schermo, telefoni);
  }
  assert.fail(`partita ferma in fase ${fase(schermo)} invece di arrivare a ${obiettivo}`);
}

function inizia(mondo, schermo) {
  assert.ok(premi(schermo.azione('inizia')), 'il pulsante «Inizia» deve essere attivo');
  mondo.avanza(100);
  assert.equal(fase(schermo), 'indizio');
}

function togliDalTabellone(mondo, schermo, nome) {
  const bottone = () => {
    const riga = schermo.tutti((n) => n.tagName === 'LI' && n.trova((x) => x.classi.includes('nome') && x.textContent === nome))[0];
    assert.ok(riga, 'manca la riga di ' + nome);
    return riga.trova((n) => n.classi.includes('togli'));
  };
  bottone().click();
  assert.equal(bottone().textContent, 'Togliere?', 'serve un secondo tocco di conferma');
  bottone().click();
  mondo.avanza(100);
}

const senzaErrori = (mondo) => assert.deepEqual(mondo.errori, []);

// --- Stanza e invito ------------------------------------------------------

test('il tabellone apre una stanza con codice di 4 lettere, QR e invito', () => {
  const mondo = new Mondo();
  const schermo = apriSchermo(mondo);
  const codice = codiceDi(schermo);
  assert.match(codice, /^[A-HJ-NP-Z]{4}$/);
  assert.equal(new URL(schermo.location.href).searchParams.get('stanza'), codice);
  assert.equal(schermo.perId('rete').textContent, 'Stanza aperta');
  assert.equal(mondo.peer.size, 1);

  const perTelefoni = `${SITO}gioca.html?stanza=${codice}`;
  const qr = schermo.tutti((n) => n.classi.includes('qr'))[0];
  assert.equal(qr.innerHTML, schermo.contesto.Comune.svgQR(perTelefoni, schermo.contesto.qrcode), 'il QR deve aprire gioca.html?stanza=XXXX');

  const whatsapp = schermo.tutti((n) => n.tagName === 'A' && String(n.getAttribute('href')).startsWith('https://wa.me/'))[0];
  const testo = new URL(whatsapp.getAttribute('href')).searchParams.get('text');
  assert.ok(testo.includes(perTelefoni) && testo.includes(codice));
  schermo.bottone('Copia invito').click();
  assert.deepEqual(schermo.copiati, [testo]);

  assert.ok(schermo.perId('plancia').innerHTML.includes('<svg'), 'il tabellone deve essere disegnato');
  assert.equal(schermo.azione('inizia').disabled, true);
  senzaErrori(mondo);
});

test('un codice chiesto nell\'indirizzo viene usato', () => {
  const mondo = new Mondo();
  const schermo = apriSchermo(mondo, new Map(), SITO + 'index.html?stanza=wxyz');
  assert.equal(codiceDi(schermo), 'WXYZ');
});

test('pagina del telefono senza codice: lo si scrive a mano', () => {
  const mondo = new Mondo();
  const tel = mondo.apri('gioca.html', SITO + 'gioca.html');
  const campo = tel.perId('codiceStanza');
  assert.ok(campo);
  tel.scrivi(campo, 'ab1');
  tel.bottone('Avanti').click();
  assert.deepEqual(tel.navigazioni, []);
  tel.scrivi(campo, ' abcd ');
  tel.bottone('Avanti').click();
  assert.deepEqual(tel.navigazioni, [SITO + 'gioca.html?stanza=ABCD']);
});

test('telefono aperto prima del tabellone: avvisa, riprova e poi entra', () => {
  const mondo = new Mondo();
  const tel = apriTelefono(mondo, 'QQQQ', 'Anna');
  mondo.avanza(5000);
  assert.match(tel.pagina.perId('rete').textContent, /non è aperta/);
  apriSchermo(mondo, new Map(), SITO + 'index.html?stanza=QQQQ');
  mondo.avanza(20000);
  assert.equal(tel.pagina.perId('rete').hidden, true);
  entra(mondo, tel);
  assert.match(tel.pagina.testo(), /Sei dentro/);
  senzaErrori(mondo);
});

test('le regole si aprono su tabellone e telefono', () => {
  const { mondo, schermo, telefoni } = stanza(1);
  for (const pagina of [schermo, telefoni[0].pagina]) {
    pagina.perId('btnRegole').click();
    const foglio = pagina.tutti((n) => n.classi.includes('regole'))[0];
    assert.ok(foglio);
    for (const parola of ['Narratore', '30', 'massimo 3', 'due carte', '7 se si è in 3']) {
      assert.ok(foglio.textContent.includes(parola), 'nelle regole manca: ' + parola);
    }
    pagina.bottone('Chiudi').click();
    assert.equal(pagina.tutti((n) => n.classi.includes('regole')).length, 0);
  }
  senzaErrori(mondo);
});

// --- Partite intere -------------------------------------------------------

for (const quanti of [3, 8]) {
  test(`partita completa a pulsanti con ${quanti} giocatori, poi nuova partita`, () => {
    const { mondo, schermo, telefoni } = stanza(quanti);
    assert.equal(schermo.tutti((n) => n.tagName === 'LI').length, quanti);
    for (const tel of telefoni) assert.match(tel.pagina.testo(), /Sei dentro/);
    inizia(mondo, schermo);
    for (const tel of telefoni) assert.equal(manoVista(tel).length, quanti === 3 ? 7 : 6, tel.nome);
    giocaFino(mondo, schermo, telefoni, 'fine', casoSeminato(quanti));

    const s = statoDi(schermo);
    const massimo = Math.max(...s.giocatori.map((g) => g.punti));
    assert.ok(massimo >= 30);
    const vincitori = s.giocatori.filter((g) => g.punti === massimo);
    const titolo = schermo.tutti((n) => n.classi.includes('vittoria'))[0].textContent;
    for (const g of vincitori) assert.ok(titolo.includes(g.nome), titolo);
    assert.equal(schermo.carteVisibili().length, s.tavolo.length, 'sul tabellone ci sono le carte del tavolo');
    for (const tel of telefoni) {
      const vinto = vincitori.some((g) => g.n === numeroDi(schermo, tel));
      assert.equal(tel.pagina.testo().includes('Hai vinto'), vinto, tel.nome);
    }

    assert.ok(premi(schermo.azione('ricomincia')));
    mondo.avanza(100);
    assert.equal(fase(schermo), 'attesa');
    assert.ok(statoDi(schermo).giocatori.every((g) => g.punti === 0));
    inizia(mondo, schermo);
    senzaErrori(mondo);
  });
}

test('si può iniziare anche dal primo telefono e i punti compaiono ovunque', () => {
  const { mondo, schermo, telefoni } = stanza(4);
  assert.equal(telefoni[1].pagina.azione('inizia'), null);
  telefoni[0].pagina.azione('inizia').click();
  mondo.avanza(100);
  assert.equal(fase(schermo), 'indizio');
  giocaFino(mondo, schermo, telefoni, 'risultati');
  for (const g of statoDi(schermo).giocatori) {
    const riga = schermo.tutti((n) => n.tagName === 'LI' && n.textContent.includes(g.nome))[0];
    assert.equal(riga.trova((n) => n.classi.includes('punti')).textContent, String(g.punti));
    const tel = telefoni.find((t) => numeroDi(schermo, t) === g.n);
    assert.ok(tel.pagina.perId('chi').textContent.includes(g.punti + ' pt'));
  }
  senzaErrori(mondo);
});

// --- Ricollegamenti -------------------------------------------------------

test('telefono bloccato un minuto: risulta scollegato, poi rientra con la stessa mano', () => {
  const { mondo, schermo, telefoni } = stanza(4);
  inizia(mondo, schermo);
  const tel = telefoni[2];
  const mano = manoVista(tel);
  tel.pagina.blocca();
  mondo.avanza(60000);
  assert.ok(schermo.testo().includes('scollegato'));
  tel.pagina.sblocca();
  mondo.avanza(15000);
  assert.ok(!schermo.testo().includes('scollegato'));
  assert.equal(tel.pagina.perId('rete').hidden, true);
  assert.deepEqual(manoVista(tel), mano);
  assert.equal(statoDi(schermo).giocatori.length, 4);
  giocaFino(mondo, schermo, telefoni, 'risultati');
  senzaErrori(mondo);
});

test('rete caduta: il telefono si ricollega da solo', () => {
  const { mondo, schermo, telefoni } = stanza(3);
  inizia(mondo, schermo);
  const tel = telefoni[1];
  const mano = manoVista(tel);
  tel.pagina.peer.at(-1).connessioni[0].close();
  mondo.avanza(100);
  assert.ok(schermo.testo().includes('scollegato'));
  mondo.avanza(10000);
  assert.ok(!schermo.testo().includes('scollegato'));
  assert.deepEqual(manoVista(tel), mano);
  senzaErrori(mondo);
});

test('pagina del telefono chiusa e riaperta: stessa mano senza riscrivere il nome', () => {
  const { mondo, schermo, codice, telefoni } = stanza(4);
  inizia(mondo, schermo);
  const tel = telefoni[3];
  const mano = manoVista(tel);
  assert.equal(mano.length, 6);
  tel.pagina.chiudi();
  mondo.avanza(1000);
  assert.ok(schermo.testo().includes('scollegato'));
  telefoni[3] = apriTelefono(mondo, codice, tel.nome, tel.archivio);
  assert.equal(telefoni[3].pagina.perId('nome'), null);
  assert.deepEqual(manoVista(telefoni[3]), mano);
  assert.equal(statoDi(schermo).giocatori.length, 4);
  senzaErrori(mondo);
});

test('stesso telefono in due finestre: vale l\'ultima, e si può tornare alla prima', () => {
  const { mondo, schermo, codice, telefoni } = stanza(3);
  inizia(mondo, schermo);
  const prima = telefoni[1];
  const mano = manoVista(prima);
  const seconda = apriTelefono(mondo, codice, prima.nome, prima.archivio);
  assert.match(prima.pagina.testo(), /Aperto altrove/);
  assert.deepEqual(prima.pagina.carteVisibili(), []);
  assert.deepEqual(manoVista(seconda), mano);
  mondo.avanza(60000);
  assert.match(prima.pagina.testo(), /Aperto altrove/, 'la finestra sostituita non deve riprendersi il posto da sola');
  prima.pagina.bottone('Gioca da qui').click();
  mondo.avanza(200);
  assert.deepEqual(manoVista(prima), mano);
  assert.match(seconda.pagina.testo(), /Aperto altrove/);
  assert.equal(statoDi(schermo).giocatori.length, 3);
  senzaErrori(mondo);
});

for (const momento of ['indizio', 'voto', 'risultati']) {
  test(`tabellone ricaricato in fase ${momento}: la partita riprende da dove era`, () => {
    const { mondo, schermo, codice, telefoni } = stanza(4);
    inizia(mondo, schermo);
    giocaFino(mondo, schermo, telefoni, momento);
    const prima = statoDi(schermo);
    schermo.chiudi();
    mondo.avanza(3000);
    // Senza ?stanza nell'indirizzo: riapre l'ultima stanza.
    const nuovo = apriSchermo(mondo, schermo.archivio);
    assert.equal(codiceDi(nuovo), codice);
    mondo.avanza(20000);
    assert.deepEqual(statoDi(nuovo), prima);
    assert.ok(!nuovo.testo().includes('scollegato'), 'i telefoni devono ricollegarsi da soli');
    giocaFino(mondo, nuovo, telefoni, 'fine');
    senzaErrori(mondo);
  });
}

// --- Arrivi e partenze ----------------------------------------------------

test('chi entra a turno iniziato aspetta e poi riceve 6 carte', () => {
  const { mondo, schermo, codice, telefoni } = stanza(4);
  inizia(mondo, schermo);
  giocaFino(mondo, schermo, telefoni, 'scelta');
  const tardi = apriTelefono(mondo, codice, 'Tardi');
  entra(mondo, tardi);
  assert.match(tardi.pagina.testo(), /prossimo turno/);
  assert.deepEqual(tardi.pagina.carteVisibili(), []);
  giocaFino(mondo, schermo, telefoni, 'risultati');
  assert.ok(premi(schermo.azione('avanti')));
  mondo.avanza(100);
  assert.equal(manoVista(tardi).length, 6);
  giocaFino(mondo, schermo, [...telefoni, tardi], 'fine');
  senzaErrori(mondo);
});

test('tolto dal tabellone: il telefono lo sa e può rientrare', () => {
  const { mondo, schermo, telefoni } = stanza(4);
  inizia(mondo, schermo);
  const tel = telefoni[3];
  togliDalTabellone(mondo, schermo, tel.nome);
  assert.match(tel.pagina.testo(), /ti ha tolto/);
  assert.deepEqual(tel.pagina.carteVisibili(), []);
  assert.equal(statoDi(schermo).giocatori.length, 3);
  entra(mondo, tel);
  assert.equal(statoDi(schermo).giocatori.length, 4);
  assert.match(tel.pagina.testo(), /prossimo turno/);
  senzaErrori(mondo);
});

test('«Esci dalla partita» chiede due tocchi', () => {
  const { mondo, schermo, telefoni } = stanza(4);
  const tel = telefoni[2];
  tel.pagina.perId('uscita').click();
  mondo.avanza(100);
  assert.equal(statoDi(schermo).giocatori.length, 4);
  tel.pagina.perId('uscita').click();
  mondo.avanza(100);
  assert.equal(statoDi(schermo).giocatori.length, 3);
  assert.equal(tel.pagina.perId('uscita').hidden, true);
  senzaErrori(mondo);
});

test('«Azzera punti» e «Nuova stanza» chiedono conferma', () => {
  const { mondo, schermo, codice, telefoni } = stanza(3);
  inizia(mondo, schermo);
  giocaFino(mondo, schermo, telefoni, 'risultati');
  const azzera = schermo.perId('btnAzzera');
  azzera.click();
  assert.equal(azzera.textContent, 'Confermi?');
  assert.equal(fase(schermo), 'risultati');
  mondo.avanza(5000);
  assert.equal(azzera.textContent, 'Azzera punti', 'la conferma scade');
  azzera.click();
  azzera.click();
  mondo.avanza(100);
  assert.equal(fase(schermo), 'attesa');
  assert.ok(statoDi(schermo).giocatori.every((g) => g.punti === 0));

  const nuova = schermo.perId('btnStanza');
  nuova.click();
  assert.deepEqual(schermo.navigazioni, []);
  nuova.click();
  const altro = new URL(schermo.navigazioni[0]).searchParams.get('stanza');
  assert.match(altro, /^[A-Z]{4}$/);
  assert.notEqual(altro, codice);
  assert.equal(schermo.archivio.has('allusia.sala.' + codice), false);
  senzaErrori(mondo);
});

test('partita finita e vincitore tolto dal tabellone: niente «undefined»', () => {
  const { mondo, schermo, telefoni } = stanza(4);
  inizia(mondo, schermo);
  giocaFino(mondo, schermo, telefoni, 'fine');
  const s = statoDi(schermo);
  for (const n of s.vincitori) togliDalTabellone(mondo, schermo, s.giocatori.find((g) => g.n === n).nome);
  assert.ok(!schermo.testo().includes('undefined'), schermo.perId('pannello').textContent.slice(0, 80));
  for (const tel of telefoni) {
    assert.ok(!tel.pagina.testo().includes('undefined'));
    // Sul telefono il nome mancante non diventa «undefined» ma un «Vince» senza nessuno.
    for (const titolo of tel.pagina.tutti((n) => n.classi.includes('vittoria'))) {
      assert.doesNotMatch(titolo.textContent, /^(Vince|Vincono)\s*$/);
    }
  }
  senzaErrori(mondo);
});

/* Il telefono vero, ricollegandosi, rimanda il nome salvato (js/gioca.js): se non ha
 * ricevuto «rimosso» perché era scollegato, non deve rientrare senza che nessuno tocchi nulla. */
test('tolto dal tabellone mentre è scollegato: al risveglio non rientra da solo', () => {
  const { mondo, schermo, telefoni } = stanza(4);
  inizia(mondo, schermo);
  const tel = telefoni[3];
  tel.pagina.blocca();
  tel.pagina.peer.at(-1).connessioni[0].close();
  mondo.avanza(60000);
  togliDalTabellone(mondo, schermo, tel.nome);
  assert.equal(statoDi(schermo).giocatori.length, 3);
  tel.pagina.sblocca();
  mondo.avanza(20000);
  assert.equal(statoDi(schermo).giocatori.length, 3, 'il giocatore tolto è rientrato da solo');
  senzaErrori(mondo);
});

test('nomi e indizi con codice HTML restano semplice testo', () => {
  const mondo = new Mondo();
  const schermo = apriSchermo(mondo);
  const telefoni = ['<img src=x>', '<b>B</b>', 'Carla'].map((nome) => {
    const tel = apriTelefono(mondo, codiceDi(schermo), nome);
    entra(mondo, tel);
    return tel;
  });
  inizia(mondo, schermo);
  const narratore = telefoni[0];
  premi(narratore.pagina.tutti((n) => n.hasAttribute('data-carta'))[0]);
  premi(narratore.pagina.azione('scegli'));
  narratore.pagina.scrivi(narratore.pagina.perId('indizio'), '<script>alert(1)</script>');
  narratore.pagina.azione('conferma').click();
  mondo.avanza(100);
  assert.ok(schermo.testo().includes('<script>alert(1)</script>'));
  assert.ok(schermo.testo().includes('<img src=x>'));
  for (const pagina of [schermo, ...telefoni.map((t) => t.pagina)]) {
    assert.equal(pagina.tutti((n) => n.tagName === 'SCRIPT' && !n.hasAttribute('src')).length, 0);
    assert.equal(pagina.tutti((n) => n.tagName === 'IMG' && n.getAttribute('src') === 'x').length, 0);
  }
  senzaErrori(mondo);
});

test('la mano sul telefono coincide con quella dello stato', () => {
  const { mondo, schermo, telefoni } = stanza(5);
  inizia(mondo, schermo);
  for (const tel of telefoni) {
    const g = statoDi(schermo).giocatori.find((x) => x.n === numeroDi(schermo, tel));
    assert.deepEqual(ordinati(manoVista(tel)), ordinati(g.mano));
  }
});

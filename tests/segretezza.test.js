/* Segretezza: si controlla OGNI messaggio che la sala manda, a ogni telefono, in ogni fase.
 * Le carte vengono "marchiate" con numeri grandi: così ovunque compaia una carta
 * in un messaggio (valore, chiave o dentro un testo) la si riconosce. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Regole, casoSeminato, scegli, segretoDi,
  connessioneFinta, nuovaSala, telefono, salaCon, mossaDaTelefono, avanzaFino
} = require('./aiuti/gioco.js');

const MARCHIO = 700000;
const marchia = (c) => (c >= MARCHIO ? c : MARCHIO + c);

function marchiaStato(s) {
  s.mazzo = s.mazzo.map(marchia);
  s.scarti = s.scarti.map(marchia);
  s.giocatori.forEach((g) => { g.mano = g.mano.map(marchia); });
}

// Ogni carta citata in un messaggio, con il percorso in cui compare.
function carteCitate(valore, percorso = '', trovate = []) {
  if (typeof valore === 'number' && valore >= MARCHIO) trovate.push({ carta: valore, percorso });
  else if (typeof valore === 'string') {
    for (const m of valore.matchAll(/7000\d\d|700100/g)) trovate.push({ carta: Number(m[0]), percorso });
  } else if (Array.isArray(valore)) valore.forEach((v) => carteCitate(v, percorso + '[]', trovate));
  else if (valore && typeof valore === 'object') {
    for (const [k, v] of Object.entries(valore)) {
      if (/^700\d{3}$/.test(k)) trovate.push({ carta: Number(k), percorso: percorso + '.{chiave}' });
      carteCitate(v, percorso + '.' + (/^\d+$/.test(k) ? '{}' : k), trovate);
    }
  }
  return trovate;
}

const CAMPI_VISTA = ['fase', 'inPausa', 'turno', 'narratore', 'daGiocare', 'indizio', 'giocatori',
  'carteCoperte', 'tavolo', 'esito', 'vincitori', 'stanza', 'capo', 'tu', 'chat', 'timer',
  'traguardo', 'mazzoScelto', 'varianti', 'caselle', 'sondaggio'];
const CAMPI_CHAT = ['id', 'n', 'nome', 'colore', 'testo'];
const CAMPI_GIOCATORE = ['n', 'nome', 'colore', 'punti', 'inGioco', 'fatto', 'connesso', 'doppio', 'fermo'];
const CAMPI_TU = ['n', 'nome', 'mano', 'giocate', 'voto', 'inGioco', 'preferenza', 'cambi', 'puoCambiare'];

const sottoinsieme = (chiavi, ammesse, dove) => {
  for (const k of chiavi) assert.ok(ammesse.includes(k), `campo inatteso «${k}» in ${dove}`);
};

function controllaVista(vista, s, dove) {
  sottoinsieme(Object.keys(vista), CAMPI_VISTA, dove);
  vista.giocatori.forEach((g) => sottoinsieme(Object.keys(g), CAMPI_GIOCATORE, dove + ' giocatori'));
  vista.chat.forEach((m) => sottoinsieme(Object.keys(m), CAMPI_CHAT, dove + ' chat'));
  const conEsito = ['risultati', 'fine'].includes(s.fase);
  // Al voto il tavolo arriva solo ai telefoni, non allo schermo comune.
  const scoperto = conEsito || (s.fase === 'voto' && Boolean(vista.tu));
  const tavolo = scoperto ? s.tavolo : [];
  if (!conEsito) assert.equal(vista.esito, null, 'esito prima dei risultati, ' + dove);
  if (!scoperto) assert.deepEqual(vista.tavolo, [], 'tavolo scoperto troppo presto, ' + dove);

  let proprie = [];
  if (vista.tu) {
    sottoinsieme(Object.keys(vista.tu), CAMPI_TU, dove + ' tu');
    const n = vista.tu.n;
    const g = s.giocatori.find((x) => x.n === n);
    proprie = [...g.mano, ...(s.giocate[n] || [])];
    if (n === s.narratore && s.cartaNarratore !== null) proprie.push(s.cartaNarratore);
    assert.deepEqual(vista.tu.mano, g.mano, 'mano non sua, ' + dove);
    assert.equal(vista.tu.voto, s.voti[n] === undefined ? null : s.voti[n], 'voto non suo, ' + dove);
  }
  for (const { carta, percorso } of carteCitate(vista)) {
    if (percorso.startsWith('.tu.')) {
      assert.ok(proprie.includes(carta) || tavolo.includes(carta), `carta altrui in ${percorso}, ${dove}, fase ${s.fase}`);
    } else {
      assert.ok(tavolo.includes(carta), `carta non pubblica in ${percorso}, ${dove}, fase ${s.fase}`);
    }
  }
}

/* Spia: controlla il messaggio nell'istante in cui parte, con lo stato di quel momento.
 * La sala ignora le eccezioni di send(), quindi le violazioni si annotano e si
 * verificano dopo ogni mossa. */
function spiaSegreti(diario) {
  const controlla = (messaggio, tel) => {
    const s = tel.sala.stato;
    const testo = JSON.stringify(messaggio);
    assert.ok(['stato', 'pong', 'chiediNome', 'errore', 'rimosso', 'sostituito'].includes(messaggio.t), messaggio.t);
    assert.ok(!/[0-9a-f]{32}/.test(testo), 'un segreto viaggia in un messaggio');
    for (const vietato of ['"mazzo"', '"scarti"', '"segreti"', '"giocate":{']) {
      assert.ok(!testo.includes(vietato), 'il messaggio contiene ' + vietato);
    }
    if (messaggio.t !== 'stato') {
      assert.deepEqual(carteCitate(messaggio), [], 'carte in un messaggio ' + messaggio.t);
      return;
    }
    assert.equal(messaggio.vista.tu.n, tel.sala.segreti[tel.segreto], 'vista di un altro giocatore');
    controllaVista(messaggio.vista, s, 'telefono di ' + tel.nome);
  };
  return (messaggio, c, tel) => {
    diario[messaggio.t] = (diario[messaggio.t] || 0) + 1;
    try {
      controlla(messaggio, tel);
    } catch (e) {
      diario.violazioni.push(e.message);
    }
  };
}

const nuovoDiario = () => ({ violazioni: [] });
const nessunaViolazione = (diario) => assert.deepEqual(diario.violazioni.slice(0, 5), []);

/* Inizia con le carte marchiate, prima che la sala mandi le mani. */
function iniziaMarchiata(sala, caso) {
  // Si passa dalle regole perché le mani siano marchiate prima del primo invio.
  Regole.inizia(sala.stato, caso);
  marchiaStato(sala.stato);
  sala.aggiorna();
}

function controllaSchermo(sala) {
  controllaVista(sala.vista(), sala.stato, 'schermo');
  assert.ok(!('tu' in sala.vista()));
}

for (const quanti of [3, 4, 6, 8]) {
  test(`nessuna carta altrui in nessun messaggio, partite intere con ${quanti} giocatori`, () => {
    for (let seme = 1; seme <= 8; seme++) {
      const diario = nuovoDiario();
      const { sala, telefoni } = salaCon(quanti, { seme, spia: spiaSegreti(diario) });
      const caso = casoSeminato(seme + 100);
      iniziaMarchiata(sala, caso);
      const fasi = new Set();
      for (let i = 0; sala.stato.fase !== 'fine'; i++) {
        assert.ok(i < 3000);
        fasi.add(sala.stato.fase);
        controllaSchermo(sala);
        assert.ok(mossaDaTelefono(telefoni, caso), 'bloccata in ' + sala.stato.fase);
        nessunaViolazione(diario);
      }
      controllaSchermo(sala);
      assert.deepEqual([...fasi].sort(), ['indizio', 'risultati', 'scelta', 'voto']);
      assert.ok(diario.stato > quanti * 10, 'la spia ha visto i messaggi');
    }
  });
}

test('nessuna fuga nemmeno con mosse vietate, rientri, nuovi arrivati e uscite', () => {
  for (let seme = 1; seme <= 20; seme++) {
    const diario = nuovoDiario();
    const spia = spiaSegreti(diario);
    const { sala, telefoni } = salaCon(4 + (seme % 3), { seme, spia });
    const caso = casoSeminato(seme * 13);
    iniziaMarchiata(sala, caso);
    let extra = 0;
    const arriva = () => telefoni.push(telefono(sala, 'Extra' + (++extra), spia).collega());
    for (let i = 0; i < 400 && sala.stato.fase !== 'fine'; i++) {
      const presenti = telefoni.filter((t) => sala.segreti[t.segreto] !== undefined);
      if (!presenti.length || (sala.stato.fase === 'attesa' && sala.stato.giocatori.length < 3)) {
        arriva();
        continue;
      }
      const tel = scegli(presenti, caso);
      const dado = caso();
      if (dado < 0.08) tel.collega();
      else if (dado < 0.1) sala.scollega(tel.c);
      else if (dado < 0.13 && sala.stato.giocatori.length < 8) arriva();
      else if (dado < 0.15) tel.invia({ t: 'esci' });
      else if (dado < 0.3) {
        // Mosse vietate o strane: la risposta non deve rivelare nulla.
        const s = sala.stato;
        const altrui = s.giocatori.flatMap((g) => (g.n === tel.n ? [] : g.mano));
        const carta = altrui.length ? scegli(altrui, caso) : marchia(1);
        tel.invia({ t: 'indizio', carta, testo: 'x' });
        tel.invia({ t: 'gioca', carte: [carta, carta] });
        tel.invia({ t: 'voto', carta: s.mazzo[0] });
        tel.invia({ t: 'inizia' });
        tel.invia({ t: 'ping' });
      } else {
        const collegati = presenti.filter((t) => sala.connessioni.has(t.c));
        if (!mossaDaTelefono(collegati, caso)) presenti.forEach((t) => t.collega());
      }
      controllaSchermo(sala);
      nessunaViolazione(diario);
    }
    assert.ok(diario.stato > 50);
  }
});

test('durante il voto nessuno riceve i voti degli altri né i proprietari delle carte', () => {
  const diario = nuovoDiario();
  const { sala, telefoni } = salaCon(6, { spia: spiaSegreti(diario) });
  const caso = casoSeminato(3);
  iniziaMarchiata(sala, caso);
  avanzaFino(sala, telefoni, 'voto', caso);
  assert.equal(mossaDaTelefono(telefoni, caso), 'voto');
  for (const tel of telefoni) {
    const v = tel.vista();
    assert.equal(v.esito, null);
    assert.ok(!('voti' in v) && !('proprietari' in v) && !('cartaNarratore' in v));
    // Si vede solo chi ha già votato, non cosa.
    assert.equal(v.giocatori.filter((g) => g.fatto).length, 1);
  }
  nessunaViolazione(diario);
});

test('la posizione delle carte sul tavolo non rivela di chi sono', () => {
  const posizioniNarratore = [0, 0, 0, 0];
  const posizioniSecondo = [0, 0, 0, 0];
  const PROVE = 2000;
  const caso = casoSeminato(12345);
  for (let i = 0; i < PROVE; i++) {
    const s = Regole.nuovaPartita();
    ['Anna', 'Bruno', 'Carla', 'Dario'].forEach((n) => Regole.aggiungiGiocatore(s, n));
    Regole.inizia(s, caso);
    Regole.daiIndizio(s, 1, s.giocatori[0].mano[0], 'x');
    for (const n of [2, 3, 4]) Regole.giocaCarte(s, n, [s.giocatori[n - 1].mano[0]], caso);
    posizioniNarratore[s.tavolo.indexOf(s.cartaNarratore)]++;
    posizioniSecondo[s.tavolo.indexOf(s.giocate[2][0])]++;
  }
  for (const conteggio of [...posizioniNarratore, ...posizioniSecondo]) {
    assert.ok(conteggio > PROVE / 4 - 100 && conteggio < PROVE / 4 + 100,
      `distribuzione non uniforme: ${posizioniNarratore} / ${posizioniSecondo}`);
  }
});

test('un estraneo con un segreto inventato non ottiene la mano di nessuno', () => {
  const { sala, telefoni } = salaCon(8);
  avanzaFino(sala, telefoni, 'indizio');
  const c = connessioneFinta();
  for (let i = 0; i < 50; i++) sala.ricevi(c, { t: 'entra', segreto: segretoDi('estraneo' + i), nome: 'Anna' });
  sala.ricevi(c, { t: 'gioca', carte: [1], n: 1 });
  sala.ricevi(c, { t: 'stato', n: 1 });
  assert.ok(c.ricevuti.every((m) => m.t === 'chiediNome'), 'solo richieste di nome');
  sala.aggiorna();
  assert.ok(c.ricevuti.every((m) => m.t === 'chiediNome'));
});

test('a schermo nuovo (sala vuota) la vista pubblica è vuota', () => {
  const { sala } = nuovaSala();
  const v = sala.vista();
  assert.deepEqual([v.giocatori, v.tavolo, v.esito], [[], [], null]);
});

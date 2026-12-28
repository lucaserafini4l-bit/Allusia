'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Regole, NOMI, copia, ordinati, casoSeminato, giocatore, mano, altri, tavoloDi, partita,
  controllaMazzo, finoAlVoto, votaCome, punteggioAtteso, mossaCasuale
} = require('./aiuti/gioco.js');

// Una mossa rifiutata deve lanciare un errore di gioco e non cambiare nulla.
function rifiutata(s, mossa, messaggio) {
  const prima = JSON.stringify(s);
  assert.throws(mossa, (e) => e.gioco === true, messaggio);
  assert.equal(JSON.stringify(s), prima, 'lo stato è cambiato dopo una mossa rifiutata: ' + messaggio);
}

test('costanti del regolamento', () => {
  assert.equal(Regole.TOTALE_CARTE, 99);
  assert.equal(Regole.MIN_GIOCATORI, 3);
  assert.equal(Regole.MAX_GIOCATORI, 8);
  assert.equal(Regole.TRAGUARDO, 30);
  assert.equal(Regole.MAX_BONUS, 3);
  assert.equal(Regole.dimensioneMano(3), 7);
  assert.equal(Regole.carteDaGiocare(3), 2);
  for (let q = 4; q <= 8; q++) {
    assert.equal(Regole.dimensioneMano(q), 6, q + ' giocatori');
    assert.equal(Regole.carteDaGiocare(q), 1, q + ' giocatori');
  }
});

test('mescola: permutazione senza modificare l\'originale', () => {
  const lista = Array.from({ length: 99 }, (_, i) => i + 1);
  const originale = [...lista];
  const mescolata = Regole.mescola(lista, casoSeminato(5));
  assert.deepEqual(lista, originale);
  assert.notDeepEqual(mescolata, originale);
  assert.deepEqual(ordinati(mescolata), originale);
});

test('nomi: vuoti, doppi, lunghi, con caratteri di controllo', () => {
  const s = Regole.nuovaPartita();
  for (const vuoto of ['', '   ', '\n\t', null, undefined]) {
    rifiutata(s, () => Regole.aggiungiGiocatore(s, vuoto), 'nome vuoto ' + JSON.stringify(vuoto));
  }
  Regole.aggiungiGiocatore(s, 'Anna');
  rifiutata(s, () => Regole.aggiungiGiocatore(s, 'ANNA'), 'nome doppio maiuscolo');
  rifiutata(s, () => Regole.aggiungiGiocatore(s, '  anna '), 'nome doppio con spazi');
  assert.equal(Regole.aggiungiGiocatore(s, 'Un nome decisamente troppo lungo').nome.length <= Regole.MAX_NOME, true);
  assert.equal(Regole.aggiungiGiocatore(s, 'Bru\u0000\nno').nome, 'Bru no');
  const emoji = Regole.aggiungiGiocatore(s, '🎴'.repeat(30)).nome;
  assert.equal(Array.from(emoji).length, Regole.MAX_NOME, 'le emoji non vanno spezzate a metà');
});

test('massimo 8 giocatori, numeri e colori tutti diversi', () => {
  const { s } = tavoloDi(8);
  rifiutata(s, () => Regole.aggiungiGiocatore(s, 'Nona'), 'il nono giocatore');
  assert.equal(new Set(s.giocatori.map((g) => g.n)).size, 8);
  assert.equal(new Set(s.giocatori.map((g) => g.colore)).size, 8);
  assert.ok(s.giocatori.every((g) => /^#[0-9a-f]{6}$/i.test(g.colore)));
});

test('non si inizia con meno di 3, né due volte', () => {
  for (const q of [0, 1, 2]) {
    const { s, caso } = tavoloDi(q);
    rifiutata(s, () => Regole.inizia(s, caso), 'inizio con ' + q);
  }
  const { s, caso } = partita(3);
  rifiutata(s, () => Regole.inizia(s, caso), 'doppio inizio');
});

for (let quanti = 3; quanti <= 8; quanti++) {
  test(`distribuzione iniziale con ${quanti} giocatori`, () => {
    const { s } = partita(quanti, quanti);
    const attesa = quanti === 3 ? 7 : 6;
    assert.equal(s.fase, 'indizio');
    assert.equal(s.turno, 1);
    assert.equal(s.narratore, 1);
    for (const g of s.giocatori) assert.equal(g.mano.length, attesa);
    assert.equal(s.mazzo.length, 99 - quanti * attesa);
    controllaMazzo(s);
  });

  test(`partite complete con ${quanti} giocatori, punteggio verificato turno per turno`, () => {
    const turniGiocati = [];
    for (let seme = 1; seme <= 25; seme++) {
      const { s, caso } = partita(quanti, seme * 31 + quanti);
      let atteso = Object.fromEntries(s.giocatori.map((g) => [g.n, 0]));
      let passi = 0;
      let ultimoTurnoContato = 0;
      while (s.fase !== 'fine') {
        assert.ok(++passi < 3000, 'la partita non finisce');
        if (s.fase === 'indizio') {
          assert.equal(s.narratore, ((s.turno - 1) % quanti) + 1, 'il Narratore deve ruotare in ordine');
          for (const g of s.giocatori) {
            assert.equal(g.mano.length, Regole.dimensioneMano(quanti), `mano al turno ${s.turno}`);
          }
        }
        assert.ok(mossaCasuale(s, caso), 'partita bloccata in ' + s.fase);
        controllaMazzo(s, `(seme ${seme}, turno ${s.turno})`);
        if (s.fase === 'voto') {
          assert.equal(s.tavolo.length, quanti === 3 ? 5 : quanti);
          assert.ok(s.tavolo.includes(s.cartaNarratore));
        }
        if ((s.fase === 'risultati' || s.fase === 'fine') && s.turno !== ultimoTurnoContato) {
          ultimoTurnoContato = s.turno;
          const punti = punteggioAtteso(s.narratore, s.cartaNarratore, s.giocate, s.voti);
          assert.deepEqual(copia(s.esito.punti), copia(punti), `punti del turno ${s.turno}, seme ${seme}`);
          for (const [n, p] of Object.entries(punti)) atteso[n] += p;
          assert.deepEqual(Object.fromEntries(s.giocatori.map((g) => [g.n, g.punti])), atteso);
          const massimo = Math.max(...Object.values(atteso));
          assert.equal(s.fase, massimo >= 30 ? 'fine' : 'risultati');
        }
      }
      const massimo = Math.max(...s.giocatori.map((g) => g.punti));
      assert.ok(massimo >= 30);
      assert.deepEqual(s.vincitori, s.giocatori.filter((g) => g.punti === massimo).map((g) => g.n));
      turniGiocati.push(s.turno);
    }
    assert.ok(Math.max(...turniGiocati) > 3);
  });
}

test('gli scarti vengono rimescolati: partite lunghe non esauriscono mai il mazzo', () => {
  for (const quanti of [3, 8]) {
    const { s, caso } = partita(quanti, 77);
    let rimescolate = 0;
    let scartiPrima = 0;
    while (s.turno <= 200) {
      assert.ok(mossaCasuale(s, caso));
      if (scartiPrima > 0 && s.scarti.length === 0) rimescolate++;
      scartiPrima = s.scarti.length;
      if (s.fase === 'indizio') {
        for (const g of s.giocatori) assert.equal(g.mano.length, Regole.dimensioneMano(quanti));
      }
      controllaMazzo(s, `(turno ${s.turno})`);
      if (s.fase === 'risultati') s.giocatori.forEach((g) => { g.punti = 0; });
      if (s.fase === 'fine') { s.fase = 'risultati'; s.giocatori.forEach((g) => { g.punti = 0; }); }
    }
    assert.ok(rimescolate >= 5, `${quanti} giocatori: rimescolate ${rimescolate}`);
  }
});

test('indizio: solo il Narratore, solo una carta propria, testo non vuoto e limitato', () => {
  const { s } = partita(4);
  const carta = mano(s, 1)[0];
  rifiutata(s, () => Regole.daiIndizio(s, 2, mano(s, 2)[0], 'x'), 'non Narratore');
  rifiutata(s, () => Regole.daiIndizio(s, 99, carta, 'x'), 'giocatore inesistente');
  rifiutata(s, () => Regole.daiIndizio(s, 1, mano(s, 2)[0], 'x'), 'carta di un altro');
  rifiutata(s, () => Regole.daiIndizio(s, 1, s.mazzo[0], 'x'), 'carta del mazzo');
  rifiutata(s, () => Regole.daiIndizio(s, 1, String(carta), 'x'), 'carta come testo');
  rifiutata(s, () => Regole.daiIndizio(s, 1, undefined, 'x'), 'senza carta');
  for (const vuoto of ['', '    ', '\n\r\t', null, undefined]) {
    rifiutata(s, () => Regole.daiIndizio(s, 1, carta, vuoto), 'indizio ' + JSON.stringify(vuoto));
  }
  Regole.daiIndizio(s, 1, carta, '  una   parola\n' + 'z'.repeat(500));
  assert.equal(s.fase, 'scelta');
  assert.ok(s.indizio.startsWith('una parola z'));
  assert.ok(Array.from(s.indizio).length <= Regole.MAX_INDIZIO);
  assert.ok(!mano(s, 1).includes(carta));
  rifiutata(s, () => Regole.daiIndizio(s, 1, mano(s, 1)[0], 'x'), 'secondo indizio');
  rifiutata(s, () => Regole.vota(s, 2, carta), 'voto durante la scelta');
  rifiutata(s, () => Regole.prossimoTurno(s), 'turno non finito');
});

test('scelta con 4 giocatori: una carta propria a testa, una sola volta', () => {
  const { s, caso } = partita(4);
  Regole.daiIndizio(s, 1, mano(s, 1)[0], 'x');
  const m = mano(s, 2);
  rifiutata(s, () => Regole.giocaCarte(s, 1, [mano(s, 1)[0]], caso), 'il Narratore gioca di nuovo');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [], caso), 'nessuna carta');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [m[0], m[1]], caso), 'due carte in 4');
  rifiutata(s, () => Regole.giocaCarte(s, 2, m[0], caso), 'non è una lista');
  rifiutata(s, () => Regole.giocaCarte(s, 2, { 0: m[0], length: 1 }, caso), 'finta lista');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [mano(s, 3)[0]], caso), 'carta di un altro');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [s.cartaNarratore], caso), 'carta del Narratore');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [String(m[0])], caso), 'carta come testo');
  Regole.giocaCarte(s, 2, [m[0]], caso);
  rifiutata(s, () => Regole.giocaCarte(s, 2, [mano(s, 2)[0]], caso), 'seconda giocata');
  assert.equal(s.fase, 'scelta');
});

test('scelta con 3 giocatori: esattamente due carte diverse, entrambe proprie', () => {
  const { s, caso } = partita(3);
  Regole.daiIndizio(s, 1, mano(s, 1)[0], 'x');
  const m = mano(s, 2);
  rifiutata(s, () => Regole.giocaCarte(s, 2, [m[0]], caso), 'una sola carta');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [m[0], m[0]], caso), 'la stessa carta due volte');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [m[0], m[1], m[2]], caso), 'tre carte');
  rifiutata(s, () => Regole.giocaCarte(s, 2, [m[0], mano(s, 3)[0]], caso), 'una carta non sua');
  Regole.giocaCarte(s, 2, [m[0], m[1]], caso);
  assert.equal(mano(s, 2).length, 5);
});

test('voto: segreto, mai il Narratore, mai la propria carta, una volta sola', () => {
  for (const quanti of [3, 5]) {
    const { s, caso } = partita(quanti, 3);
    const t = finoAlVoto(s, caso);
    const [a, b] = t.altri;
    rifiutata(s, () => Regole.vota(s, t.narratore, t.carte[a][0]), 'il Narratore vota');
    for (const propria of t.carte[a]) rifiutata(s, () => Regole.vota(s, a, propria), 'vota la propria carta');
    rifiutata(s, () => Regole.vota(s, a, mano(s, a)[0]), 'carta in mano, non sul tavolo');
    rifiutata(s, () => Regole.vota(s, a, s.mazzo[0]), 'carta del mazzo');
    rifiutata(s, () => Regole.vota(s, a, String(t.carta)), 'carta come testo');
    rifiutata(s, () => Regole.vota(s, a, [t.carta]), 'lista');
    rifiutata(s, () => Regole.vota(s, a, undefined), 'niente');
    rifiutata(s, () => Regole.giocaCarte(s, a, [mano(s, a)[0]], caso), 'si gioca durante il voto');
    Regole.vota(s, a, t.carta);
    rifiutata(s, () => Regole.vota(s, a, t.carte[b][0]), 'secondo voto');
    assert.equal(s.fase, 'voto', 'si aspetta il voto di tutti');
  }
});

test('prossimo turno: si ripesca, ruota il Narratore e gli scarti si accumulano', () => {
  const { s, caso } = partita(4);
  const t = finoAlVoto(s, caso);
  votaCome(s, t, { 2: 'N', 3: 2, 4: 2 });
  assert.equal(s.fase, 'risultati');
  Regole.prossimoTurno(s, caso);
  assert.equal(s.turno, 2);
  assert.equal(s.narratore, 2);
  assert.equal(s.scarti.length, 4);
  assert.equal(s.indizio, '');
  assert.equal(s.esito, null);
  assert.deepEqual(s.voti, {});
  for (const g of s.giocatori) assert.equal(g.mano.length, 6);
  controllaMazzo(s);
});

test('vista pubblica: niente mani, niente mazzo, tavolo e proprietari solo quando si può', () => {
  const { s, caso } = partita(4);
  const chiavi = ['fase', 'inPausa', 'turno', 'narratore', 'daGiocare', 'indizio', 'giocatori', 'carteCoperte', 'tavolo', 'esito', 'vincitori',
    'traguardo', 'mazzoScelto', 'varianti', 'caselle', 'sondaggio'];
  const controlla = () => {
    const v = Regole.vistaPubblica(s);
    assert.deepEqual(Object.keys(v).sort(), [...chiavi].sort());
    for (const g of v.giocatori) assert.deepEqual(Object.keys(g).sort(), ['colore', 'doppio', 'fatto', 'fermo', 'inGioco', 'n', 'nome', 'punti']);
    return v;
  };
  assert.equal(controlla().esito, null);
  Regole.daiIndizio(s, 1, mano(s, 1)[0], 'segreto');
  let v = controlla();
  assert.deepEqual(v.tavolo, []);
  assert.equal(v.carteCoperte, 1);
  assert.equal(v.indizio, 'segreto');
  for (const n of altri(s)) Regole.giocaCarte(s, n, [mano(s, n)[0]], caso);
  v = controlla();
  assert.deepEqual(v.tavolo, [], 'al voto lo schermo comune non mostra le carte');
  assert.equal(v.carteCoperte, 4);
  assert.equal(Regole.vistaGiocatore(s, 2).tavolo.length, 4);
  assert.equal(v.esito, null);
  for (const n of altri(s)) Regole.vota(s, n, s.tavolo.find((c) => !s.giocate[n].includes(c)));
  v = controlla();
  assert.equal(Object.keys(v.esito.proprietari).length, 4);
  v.tavolo.length = 0;
  v.esito.proprietari = {};
  assert.equal(s.tavolo.length, 4, 'la vista deve essere una copia');
  assert.equal(Object.keys(s.esito.proprietari).length, 4);
});

test('vista del giocatore: solo le proprie carte e il proprio voto', () => {
  const { s, caso } = partita(3);
  const t = finoAlVoto(s, caso);
  Regole.vota(s, 2, t.carta);
  const due = Regole.vistaGiocatore(s, 2);
  const tre = Regole.vistaGiocatore(s, 3);
  assert.deepEqual(due.tu.mano, mano(s, 2));
  assert.deepEqual(ordinati(due.tu.giocate), ordinati(t.carte[2]));
  assert.equal(due.tu.voto, t.carta);
  assert.equal(tre.tu.voto, null);
  assert.ok(!('voti' in due) && !('voti' in tre));
  assert.deepEqual(Regole.vistaGiocatore(s, 1).tu.giocate, [t.carta]);
  due.tu.mano.length = 0;
  assert.equal(mano(s, 2).length, 5, 'la vista deve essere una copia');
});

test('chi entra a partita avviata gioca dal turno successivo', () => {
  const { s, caso } = partita(4);
  Regole.daiIndizio(s, 1, mano(s, 1)[0], 'x');
  const tardi = Regole.aggiungiGiocatore(s, 'Tardi');
  assert.equal(tardi.inGioco, false);
  assert.equal(tardi.mano.length, 0);
  rifiutata(s, () => Regole.giocaCarte(s, tardi.n, [s.mazzo[0]], caso), 'gioca prima del suo turno');
  for (const n of [2, 3, 4]) Regole.giocaCarte(s, n, [mano(s, n)[0]], caso);
  assert.equal(s.fase, 'voto', 'non si aspetta il nuovo arrivato');
  rifiutata(s, () => Regole.vota(s, tardi.n, s.cartaNarratore), 'vota prima del suo turno');
  for (const n of [2, 3, 4]) Regole.vota(s, n, s.tavolo.find((c) => !s.giocate[n].includes(c)));
  assert.equal(giocatore(s, tardi.n).punti, 0);
  assert.equal(s.esito.punti[tardi.n], undefined);
  Regole.prossimoTurno(s, caso);
  assert.equal(giocatore(s, tardi.n).inGioco, true);
  assert.equal(mano(s, tardi.n).length, 6);
  controllaMazzo(s);
});

// --- Giocatori che se ne vanno --------------------------------------------

test('se manca solo la carta di chi esce, si passa al voto', () => {
  const { s, caso } = partita(5);
  Regole.daiIndizio(s, 1, mano(s, 1)[0], 'x');
  for (const n of [2, 3, 4]) Regole.giocaCarte(s, n, [mano(s, n)[0]], caso);
  Regole.rimuoviGiocatore(s, 5, caso);
  assert.equal(s.fase, 'voto');
  assert.equal(s.tavolo.length, 4);
  controllaMazzo(s);
});

test('se manca solo il voto di chi esce, si va ai risultati', () => {
  const { s, caso } = partita(5);
  const t = finoAlVoto(s, caso);
  votaCome(s, t, { 2: 'N', 3: 2, 4: 2 });
  Regole.rimuoviGiocatore(s, 5, caso);
  assert.equal(s.fase, 'risultati');
  assert.equal(s.tavolo.length, 4);
  controllaMazzo(s);
});

test('chi aveva votato la carta di chi esce vota di nuovo', () => {
  const { s, caso } = partita(5);
  const t = finoAlVoto(s, caso);
  votaCome(s, t, { 2: 5, 3: 'N' });
  Regole.rimuoviGiocatore(s, 5, caso);
  assert.equal(s.fase, 'voto');
  assert.equal(s.voti[2], undefined);
  assert.equal(s.voti[3], t.carta);
  assert.ok(!s.tavolo.includes(t.carte[5][0]));
  controllaMazzo(s);
});

for (const fase of ['indizio', 'scelta', 'voto']) {
  test(`se esce il Narratore in fase ${fase}, il turno riparte con il successivo`, () => {
    const { s, caso } = partita(5);
    if (fase === 'scelta') {
      Regole.daiIndizio(s, 1, mano(s, 1)[0], 'x');
      Regole.giocaCarte(s, 2, [mano(s, 2)[0]], caso);
    }
    if (fase === 'voto') finoAlVoto(s, caso);
    Regole.rimuoviGiocatore(s, 1, caso);
    assert.equal(s.fase, 'indizio');
    assert.equal(s.narratore, 2);
    assert.equal(s.indizio, '');
    assert.deepEqual(s.giocate, {});
    assert.deepEqual(s.tavolo, []);
    for (const g of s.giocatori) {
      assert.equal(g.mano.length, 6);
      assert.equal(g.punti, 0);
    }
    controllaMazzo(s);
  });
}

for (const fase of ['indizio', 'scelta', 'voto', 'risultati']) {
  for (const chiEsce of [1, 2, 3]) {
    test(`sotto i 3 giocatori (fase ${fase}, esce il numero ${chiEsce}): pausa, poi si riprende`, () => {
      const { s, caso } = partita(3, 8);
      // Un primo turno completo, così ci sono punti da conservare.
      let t = finoAlVoto(s, caso);
      votaCome(s, t, { 2: 'N', 3: 2 });
      Regole.prossimoTurno(s, caso);
      assert.equal(s.narratore, 2);
      if (fase === 'scelta') Regole.daiIndizio(s, 2, mano(s, 2)[0], 'x');
      if (fase === 'voto' || fase === 'risultati') t = finoAlVoto(s, caso);
      if (fase === 'risultati') votaCome(s, t, { 1: 'N', 3: 'N' });
      const punti = Object.fromEntries(s.giocatori.map((g) => [g.n, g.punti]));

      Regole.rimuoviGiocatore(s, chiEsce, caso);
      assert.equal(s.fase, 'attesa');
      assert.equal(s.inPausa, true);
      controllaMazzo(s);
      rifiutata(s, () => Regole.inizia(s, caso), 'ripresa in 2');

      const nuovo = Regole.aggiungiGiocatore(s, 'Nuovo');
      Regole.inizia(s, caso);
      assert.equal(s.fase, 'indizio');
      assert.equal(s.inPausa, false);
      for (const g of s.giocatori) assert.equal(g.punti, g.n === nuovo.n ? 0 : punti[g.n], 'punti conservati');
      // Turno interrotto: stesso Narratore (2) se c'è ancora. Turno finito: il successivo.
      const presenti = s.giocatori.map((g) => g.n).sort((a, b) => a - b);
      const successivo = presenti.find((n) => n > 2) || presenti[0];
      const atteso = fase === 'risultati' || chiEsce === 2 ? successivo : 2;
      assert.equal(s.narratore, atteso);
      controllaMazzo(s);
    });
  }
}

/* Regola: in 3 si tengono 7 carte e gli altri ne giocano 2. */
test('da 4 a 3 giocatori prima dell\'indizio: il turno segue le regole dei 3', () => {
  const { s, caso } = partita(4);
  Regole.rimuoviGiocatore(s, 4, caso);
  assert.equal(s.daGiocare, 2, 'in 3 si giocano due carte a testa');
  for (const g of s.giocatori) assert.equal(g.mano.length, 7, 'in 3 si hanno 7 carte');
});

test('da 4 a 3 giocatori ai risultati: il turno successivo segue le regole dei 3', () => {
  const { s, caso } = partita(4);
  const t = finoAlVoto(s, caso);
  votaCome(s, t, { 2: 'N', 3: 2, 4: 2 });
  Regole.rimuoviGiocatore(s, 4, caso);
  Regole.prossimoTurno(s, caso);
  assert.equal(s.daGiocare, 2);
  for (const g of s.giocatori) assert.equal(g.mano.length, 7);
  controllaMazzo(s);
});

/* Regola: da 4 giocatori in su la mano è di 6 carte. */
test('ripresa in 4 dopo una pausa nata in 3: tutti hanno 6 carte', () => {
  const { s, caso } = partita(3);
  Regole.rimuoviGiocatore(s, 3, caso);
  Regole.aggiungiGiocatore(s, NOMI[3]);
  Regole.aggiungiGiocatore(s, NOMI[4]);
  Regole.inizia(s, caso);
  assert.deepEqual(s.giocatori.map((g) => g.mano.length), [6, 6, 6, 6]);
});

test('rimozione in attesa e a partita finita', () => {
  const lobby = tavoloDi(3);
  Regole.rimuoviGiocatore(lobby.s, 2, lobby.caso);
  assert.deepEqual(lobby.s.giocatori.map((g) => g.n), [1, 3]);
  assert.equal(Regole.aggiungiGiocatore(lobby.s, 'Nuovo').n, 4, 'i numeri non si riusano');

  const { s, caso } = partita(4);
  while (s.fase !== 'fine') mossaCasuale(s, caso);
  const perdente = s.giocatori.find((g) => !s.vincitori.includes(g.n));
  if (perdente) {
    Regole.rimuoviGiocatore(s, perdente.n, caso);
    assert.equal(s.fase, 'fine');
    controllaMazzo(s);
  }
  rifiutata(s, () => Regole.rimuoviGiocatore(s, 42, caso), 'giocatore sconosciuto');
});

test('ricomincia: stessi giocatori, punti a zero, nuovo mazzo', () => {
  const { s, caso } = partita(4);
  while (s.fase !== 'fine') mossaCasuale(s, caso);
  Regole.ricomincia(s);
  assert.equal(s.fase, 'attesa');
  assert.equal(s.turno, 0);
  assert.equal(s.esito, null);
  assert.deepEqual(s.vincitori, []);
  assert.deepEqual(s.giocatori.map((g) => [g.punti, g.mano.length, g.inGioco]), Array(4).fill([0, 0, true]));
  controllaMazzo(s);
  Regole.inizia(s, caso);
  assert.equal(s.narratore, 1);
  controllaMazzo(s);
});

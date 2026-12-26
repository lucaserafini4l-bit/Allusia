/* Protocollo dello schermo con connessioni finte: ingresso, partite intere,
 * ricollegamento, ricarica dello schermo, silenzi, uscite. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Sala, casoSeminato, copia, mano, controllaMazzo,
  segretoDi, connessioneFinta, nuovaSala, telefono, salaCon, mossaDaTelefono, avanzaFino
} = require('./aiuti/gioco.js');

test('ingresso: prima chiede il nome, poi manda la vista personale', () => {
  const { sala } = nuovaSala();
  const c = connessioneFinta();
  sala.ricevi(c, { t: 'entra', segreto: segretoDi('x'), nome: '' });
  assert.equal(c.ultimo().t, 'chiediNome');
  assert.equal(sala.stato.giocatori.length, 0);
  sala.ricevi(c, { t: 'entra', segreto: segretoDi('x'), nome: 'Anna' });
  const vista = c.ultimo('stato').vista;
  assert.equal(vista.stanza, 'ABCD');
  assert.equal(vista.tu.nome, 'Anna');
  assert.equal(vista.capo, vista.tu.n);
  assert.equal(vista.giocatori[0].connesso, true);
});

test('nome già usato e stanza piena: errore chiaro, nessun giocatore in più', () => {
  const { sala, telefoni } = salaCon(8);
  assert.equal(telefoni.length, 8);
  for (const nome of ['Zeno', 'anna']) {
    const c = connessioneFinta();
    sala.ricevi(c, { t: 'entra', segreto: segretoDi('extra' + nome), nome });
    assert.equal(c.ultimo().t, 'chiediNome');
    assert.ok(c.ultimo().errore);
  }
  assert.equal(sala.stato.giocatori.length, 8);
  assert.equal(Object.keys(sala.segreti).length, 8);
});

test('identità non valida: nessun posto', () => {
  const { sala } = nuovaSala();
  const c = connessioneFinta();
  for (const segreto of [undefined, null, '', 'abc', '__proto__', 'constructor', 'G'.repeat(32), 'a'.repeat(33), 5, {}, ['a'.repeat(32)]]) {
    sala.ricevi(c, { t: 'entra', segreto, nome: 'Anna' });
    assert.equal(c.ultimo().t, 'errore', String(JSON.stringify(segreto)));
  }
  assert.equal(sala.stato.giocatori.length, 0);
});

test('ping: risponde pong anche a chi non è ancora entrato', () => {
  const { sala } = nuovaSala();
  const c = connessioneFinta();
  sala.ricevi(c, { t: 'ping' });
  assert.deepEqual(c.ricevuti, [{ t: 'pong' }]);
});

for (const quanti of [3, 4, 8]) {
  test(`partita intera dai telefoni con ${quanti} giocatori`, () => {
    for (let seme = 1; seme <= 10; seme++) {
      const { sala, telefoni } = salaCon(quanti, { seme });
      const caso = casoSeminato(seme);
      let mosse = 0;
      while (sala.stato.fase !== 'fine') {
        assert.ok(++mosse < 3000);
        assert.ok(mossaDaTelefono(telefoni, caso), 'bloccata in ' + sala.stato.fase);
        controllaMazzo(sala.stato);
      }
      const vista = telefoni[0].vista();
      assert.ok(vista.vincitori.length >= 1);
      assert.ok(Math.max(...vista.giocatori.map((g) => g.punti)) >= 30);
      for (const tel of telefoni) {
        assert.equal(tel.c.ricevuti.filter((m) => m.t === 'errore').length, 0, 'errori a ' + tel.nome);
      }
      // Nuova partita decisa dal primo giocatore.
      telefoni[0].invia({ t: 'ricomincia' });
      assert.equal(sala.stato.fase, 'attesa');
      assert.ok(sala.stato.giocatori.every((g) => g.punti === 0 && g.mano.length === 0));
      avanzaFino(sala, telefoni, 'risultati', caso);
    }
  });
}

test('il telefono che si ricollega ritrova la stessa mano, anche senza ridare il nome', () => {
  const { sala, telefoni } = salaCon(4);
  for (const fase of ['indizio', 'scelta', 'voto', 'risultati']) {
    avanzaFino(sala, telefoni, fase);
    for (const tel of telefoni) {
      const prima = copia(tel.vista().tu);
      sala.scollega(tel.c);
      const altri = telefoni.filter((t) => t !== tel)[0];
      assert.equal(altri.vista().giocatori.find((g) => g.n === prima.n).connesso, false);
      tel.collega({ conNome: false });
      assert.deepEqual(tel.vista().tu, prima, `${tel.nome} in fase ${fase}`);
      assert.equal(altri.vista().giocatori.find((g) => g.n === prima.n).connesso, true);
    }
  }
  assert.equal(sala.stato.giocatori.length, 4);
});

test('seconda connessione con la stessa identità: la vecchia viene sostituita', () => {
  const { sala, telefoni } = salaCon(3);
  avanzaFino(sala, telefoni, 'indizio');
  const vecchia = telefoni[1].c;
  telefoni[1].collega();
  assert.equal(vecchia.ultimo().t, 'sostituito');
  const quanti = vecchia.ricevuti.length;
  avanzaFino(sala, telefoni, 'voto');
  assert.equal(vecchia.ricevuti.length, quanti, 'la vecchia finestra non deve ricevere più la mano');
  assert.equal(sala.stato.giocatori.length, 3);

  // La vecchia finestra non può più muovere per quel giocatore.
  const prima = JSON.stringify(sala.stato);
  const v = telefoni[1].vista();
  sala.ricevi(vecchia, { t: 'voto', carta: v.tavolo.find((c) => !v.tu.giocate.includes(c)) });
  assert.equal(JSON.stringify(sala.stato), prima);
  assert.equal(vecchia.ultimo().t, 'chiediNome');
});

for (const quanti of [3, 6]) {
  for (const fase of ['indizio', 'scelta', 'voto', 'risultati', 'fine']) {
    test(`lo schermo ricaricato in fase ${fase} riprende la partita (${quanti} giocatori)`, () => {
      const prima = salaCon(quanti, { seme: 4 });
      avanzaFino(prima.sala, prima.telefoni, fase);
      const viste = prima.telefoni.map((t) => copia(t.vista().tu));
      const salvata = JSON.parse(prima.salvataggi.at(-1));
      assert.equal(salvata.versione, 1);
      assert.equal(salvata.stanza, 'ABCD');
      assert.deepEqual(salvata, copia(prima.sala.serializza()), 'l\'ultimo salvataggio deve essere aggiornato');

      const { sala } = nuovaSala({ salvata, seme: 5 });
      assert.ok(sala.vista().giocatori.every((g) => g.connesso === false));
      prima.telefoni.forEach((t) => t.collega({ su: sala, conNome: false }));
      assert.deepEqual(prima.telefoni.map((t) => t.vista().tu), viste);
      assert.ok(sala.vista().giocatori.every((g) => g.connesso));
      if (fase === 'fine') prima.telefoni[0].invia({ t: 'ricomincia' });
      avanzaFino(sala, prima.telefoni, 'fine');
      controllaMazzo(sala.stato);
    });
  }
}

test('partita con scollegamenti casuali: arriva comunque in fondo', () => {
  for (let seme = 1; seme <= 15; seme++) {
    const caso = casoSeminato(seme * 7);
    let { sala, telefoni, salvataggi } = salaCon(3 + (seme % 6), { seme });
    for (let passo = 0; sala.stato.fase !== 'fine'; passo++) {
      assert.ok(passo < 5000);
      const tel = telefoni[Math.floor(caso() * telefoni.length)];
      const dado = caso();
      if (dado < 0.05) sala.scollega(tel.c);
      else if (dado < 0.1) tel.collega();
      else if (dado < 0.12) {
        const nuova = nuovaSala({ salvata: JSON.parse(salvataggi.at(-1)), seme: seme + passo });
        sala = nuova.sala;
        salvataggi = nuova.salvataggi; // si riempie con gli ingressi qui sotto
        telefoni.forEach((t) => t.collega({ su: sala }));
      } else if (!mossaDaTelefono(telefoni.filter((t) => sala.connessioni.has(t.c)), caso)) {
        telefoni.forEach((t) => { if (!sala.connessioni.has(t.c)) t.collega(); });
      }
      controllaMazzo(sala.stato);
    }
  }
});

test('telefono muto oltre 16 secondi: segnato scollegato, poi di nuovo collegato', () => {
  const { sala, tempo, telefoni } = salaCon(3);
  const [a, b, c] = telefoni;
  const stato = (di, n) => di.vista().giocatori.find((g) => g.n === n).connesso;
  tempo.ora += Sala.SILENZIO_MASSIMO - 1000;
  b.invia({ t: 'ping' });
  c.invia({ t: 'ping' });
  sala.controlla();
  assert.equal(sala.vista().giocatori[0].connesso, true, 'ancora nei limiti');
  tempo.ora += 2000;
  sala.controlla();
  assert.equal(sala.vista().giocatori[0].connesso, false);
  assert.equal(stato(b, a.n), false);
  assert.equal(sala.vista().capo, b.n, 'i comandi passano al primo collegato');
  b.invia({ t: 'inizia' });
  assert.equal(sala.stato.fase, 'indizio');
  a.invia({ t: 'ping' });
  assert.equal(stato(b, a.n), true);
  assert.equal(sala.vista().capo, a.n);
  assert.equal(a.vista().tu.mano.length, 7);
});

test('solo il primo giocatore collegato può iniziare o ricominciare', () => {
  const { sala, telefoni } = salaCon(4);
  telefoni[1].invia({ t: 'inizia' });
  assert.equal(sala.stato.fase, 'attesa');
  assert.equal(telefoni[1].c.ricevuti.at(-2).t, 'errore');
  telefoni[0].invia({ t: 'inizia' });
  assert.equal(sala.stato.fase, 'indizio');
  sala.stato.giocatori[0].punti = 30;
  avanzaFino(sala, telefoni, 'fine');
  telefoni[2].invia({ t: 'ricomincia' });
  assert.equal(sala.stato.fase, 'fine');
});

test('«Prossimo turno»: tocco doppio o in ritardo ignorato senza errori (errore 001)', () => {
  const { sala, telefoni } = salaCon(3);
  avanzaFino(sala, telefoni, 'indizio');
  avanzaFino(sala, telefoni, 'risultati');
  const turno = sala.stato.turno;
  telefoni[0].invia({ t: 'avanti', turno });
  const errori = telefoni[1].c.ricevuti.filter((m) => m.t === 'errore').length;
  for (const tel of telefoni) tel.invia({ t: 'avanti', turno });
  assert.equal(sala.stato.turno, turno + 1);
  assert.equal(telefoni[1].c.ricevuti.filter((m) => m.t === 'errore').length, errori);
  // Anche se arriva quando il turno dopo è già ai risultati.
  avanzaFino(sala, telefoni, 'risultati');
  telefoni[0].invia({ t: 'avanti', turno });
  assert.equal(sala.stato.turno, turno + 1);
  assert.equal(sala.stato.fase, 'risultati');
});

test('«Prossimo turno»: lo può chiedere il Narratore, non un giocatore qualsiasi', () => {
  const { sala, telefoni } = salaCon(4);
  avanzaFino(sala, telefoni, 'risultati');
  sala.prossimoTurno();
  avanzaFino(sala, telefoni, 'risultati');
  assert.equal(sala.stato.narratore, 2);
  const turno = sala.stato.turno;
  telefoni[2].invia({ t: 'avanti', turno });
  assert.equal(sala.stato.turno, turno);
  telefoni[1].invia({ t: 'avanti', turno });
  assert.equal(sala.stato.turno, turno + 1);
});

test('«Esci»: il telefono viene salutato e rientrando è un giocatore nuovo', () => {
  const { sala, telefoni } = salaCon(5);
  avanzaFino(sala, telefoni, 'risultati');
  const esce = telefoni[4];
  const vecchioNumero = esce.n;
  const vecchiaMano = copia(mano(sala.stato, vecchioNumero));
  const connessione = esce.c;
  esce.invia({ t: 'esci' });
  assert.equal(connessione.ultimo().t, 'rimosso');
  assert.equal(sala.segreti[esce.segreto], undefined);
  assert.equal(sala.stato.giocatori.length, 4);
  const quanti = connessione.ricevuti.length;
  sala.prossimoTurno();
  assert.equal(connessione.ricevuti.length, quanti, 'chi è uscito non riceve altro');
  esce.collega();
  assert.notEqual(esce.n, vecchioNumero);
  assert.equal(esce.vista().tu.inGioco, false);
  assert.deepEqual(esce.vista().tu.mano, []);
  assert.ok(vecchiaMano.length > 0);
  assert.equal(esce.vista().giocatori.find((g) => g.n === esce.n).punti, 0);
  controllaMazzo(sala.stato);
});

test('tolto dallo schermo mentre è scollegato: la vecchia mano non torna', () => {
  const { sala, telefoni } = salaCon(4);
  avanzaFino(sala, telefoni, 'scelta');
  const tolto = telefoni[3];
  const numero = tolto.n;
  sala.scollega(tolto.c);
  sala.rimuovi(numero);
  tolto.collega({ conNome: false });
  assert.equal(tolto.c.ultimo().t, 'chiediNome');
  assert.equal(sala.stato.giocatori.length, 3);
  controllaMazzo(sala.stato);
});

test('chi entra a partita avviata aspetta il turno successivo', () => {
  const { sala, telefoni } = salaCon(4);
  avanzaFino(sala, telefoni, 'scelta');
  const tardi = telefono(sala, 'Tardi').collega();
  assert.equal(tardi.vista().tu.inGioco, false);
  assert.deepEqual(tardi.vista().tu.mano, []);
  tardi.invia({ t: 'gioca', carte: [sala.stato.mazzo[0]] });
  assert.equal(tardi.c.ricevuti.at(-2).t, 'errore');
  avanzaFino(sala, telefoni, 'risultati');
  sala.prossimoTurno();
  assert.equal(tardi.vista().tu.inGioco, true);
  assert.equal(tardi.vista().tu.mano.length, 6);
  avanzaFino(sala, [...telefoni, tardi], 'fine');
});

test('sotto i 3 giocatori la partita va in pausa e riprende quando si torna in 3', () => {
  const { sala, telefoni } = salaCon(3);
  avanzaFino(sala, telefoni, 'voto');
  sala.rimuovi(telefoni[2].n);
  assert.equal(telefoni[0].vista().fase, 'attesa');
  assert.equal(telefoni[0].vista().inPausa, true);
  telefoni[0].invia({ t: 'inizia' });
  assert.equal(sala.stato.fase, 'attesa');
  const nuovo = telefono(sala, 'Nuovo').collega();
  telefoni[0].invia({ t: 'inizia' });
  assert.equal(sala.stato.fase, 'indizio');
  assert.equal(nuovo.vista().tu.mano.length, 7);
  avanzaFino(sala, [telefoni[0], telefoni[1], nuovo], 'fine');
  controllaMazzo(sala.stato);
});

test('lo schermo viene avvisato e lo stato salvato a ogni cambiamento', () => {
  let cambi = 0;
  const salvati = [];
  const sala = new Sala({ stanza: 'ABCD', salva: (d) => salvati.push(JSON.stringify(d)), cambia: () => cambi++ });
  const telefoni = ['Anna', 'Bruno', 'Carla'].map((n) => telefono(sala, n).collega());
  assert.equal(cambi, 3);
  assert.equal(salvati.length, 3);
  sala.inizia();
  assert.equal(cambi, 4);
  assert.equal(JSON.parse(salvati.at(-1)).stato.fase, 'indizio');
  sala.scollega(telefoni[0].c);
  assert.equal(cambi, 5);
  sala.ricomincia();
  assert.equal(JSON.parse(salvati.at(-1)).stato.fase, 'attesa');
});

test('una connessione che dà errore in invio non blocca le altre', () => {
  const { sala, telefoni } = salaCon(3);
  telefoni[0].c.send = () => { throw new Error('chiusa'); };
  assert.doesNotThrow(() => sala.inizia());
  assert.equal(telefoni[2].vista().fase, 'indizio');
});

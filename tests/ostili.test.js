/* Messaggi ostili o malformati: fase sbagliata, tipi sbagliati, carte non in mano,
 * voto alla propria carta, mosse per conto di un altro. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Regole, casoSeminato, scegli, copia, mano, controllaMazzo,
  segretoDi, connessioneFinta, salaCon, mossaDaTelefono, avanzaFino
} = require('./aiuti/gioco.js');

function immutato(sala, connessione, messaggio, perche) {
  const prima = JSON.stringify(sala.serializza());
  assert.doesNotThrow(() => sala.ricevi(connessione, messaggio), perche);
  assert.equal(JSON.stringify(sala.serializza()), prima, `${perche}: ${JSON.stringify(messaggio)} ha cambiato la partita`);
}

function scena(quanti, fase) {
  const s = salaCon(quanti, { seme: 21 });
  if (fase !== 'attesa') avanzaFino(s.sala, s.telefoni, fase);
  const stato = s.sala.stato;
  const narratore = s.telefoni.find((t) => t.n === stato.narratore);
  const altri = s.telefoni.filter((t) => t !== narratore);
  return Object.assign(s, { stato, narratore, altri });
}

// Mosse che nella fase indicata non hanno senso, da chiunque arrivino.
const FUORI_FASE = {
  attesa: ['indizio', 'gioca', 'voto', 'avanti'],
  indizio: ['gioca', 'voto', 'avanti', 'inizia'],
  scelta: ['indizio', 'voto', 'avanti', 'inizia'],
  voto: ['indizio', 'gioca', 'avanti', 'inizia'],
  risultati: ['indizio', 'gioca', 'voto', 'inizia'],
  fine: ['indizio', 'gioca', 'voto', 'avanti', 'inizia']
};

for (const [fase, mosse] of Object.entries(FUORI_FASE)) {
  test(`fase ${fase}: le mosse di altre fasi non cambiano nulla`, () => {
    for (const quanti of [3, 4]) {
      const { sala, stato, telefoni } = scena(quanti, fase);
      for (const tel of telefoni) {
        const carte = stato.giocatori.find((g) => g.n === tel.n).mano;
        for (const t of mosse) {
          immutato(sala, tel.c, {
            t, carta: carte[0] || 1, carte: carte.slice(0, stato.daGiocare), testo: 'x', turno: stato.turno
          }, `fase ${fase}, ${tel.nome}`);
        }
      }
    }
  });
}

test('in attesa: non si parte in due, e solo il primo giocatore fa partire', () => {
  const due = salaCon(2);
  immutato(due.sala, due.telefoni[0].c, { t: 'inizia' }, 'in due');
  const quattro = salaCon(4);
  for (const tel of quattro.telefoni.slice(1)) immutato(quattro.sala, tel.c, { t: 'inizia' }, 'non capo');
});

test('indizio: tipi sbagliati, carte altrui, testo vuoto', () => {
  const { sala, stato, narratore, altri } = scena(4, 'indizio');
  const mia = mano(stato, narratore.n)[0];
  const sua = mano(stato, altri[0].n)[0];
  for (const carta of [sua, stato.mazzo[0], String(mia), [mia], { id: mia }, null, undefined, -1, 0, 101, NaN, 1.5, true]) {
    immutato(sala, narratore.c, { t: 'indizio', carta, testo: 'x' }, 'carta non valida');
  }
  for (const testo of ['', '    ', '\u0000\u0001\n', null, undefined]) {
    immutato(sala, narratore.c, { t: 'indizio', carta: mia, testo }, 'testo vuoto');
  }
  immutato(sala, altri[0].c, { t: 'indizio', carta: sua, testo: 'x' }, 'non Narratore, carta sua');
  immutato(sala, altri[0].c, { t: 'indizio', carta: mia, testo: 'x' }, 'non Narratore, carta del Narratore');
  assert.equal(altri[0].c.ricevuti.at(-2).t, 'errore');
});

test('indizio enorme o di tipo strano: mai un crash, sempre una stringa di al massimo 100 caratteri', (t) => {
  t.mock.method(console, 'error', () => {});
  for (const testo of ['a'.repeat(1000000), 12345, {}, ['a', 'b'], true, { toString: 1 }, { toString: null, valueOf: null }]) {
    const { sala, stato, narratore } = scena(4, 'indizio');
    const carta = mano(stato, narratore.n)[0];
    assert.doesNotThrow(() => sala.ricevi(narratore.c, { t: 'indizio', carta, testo }));
    assert.equal(typeof stato.indizio, 'string');
    assert.ok(Array.from(stato.indizio).length <= Regole.MAX_INDIZIO);
    controllaMazzo(stato);
  }
});

test('scelta con 4: solo una carta propria, non per il Narratore, non due volte', () => {
  const { sala, stato, narratore, altri } = scena(4, 'scelta');
  const [a, b] = altri;
  const m = mano(stato, a.n);
  const cattive = [
    [], [m[0], m[1]], [m[0], m[0]], [mano(stato, b.n)[0]], [stato.cartaNarratore], [stato.mazzo[0]],
    [String(m[0])], [[m[0]]], [null], [undefined], m[0], String(m[0]), null, undefined, { 0: m[0], length: 1 }, {}
  ];
  for (const carte of cattive) immutato(sala, a.c, { t: 'gioca', carte }, 'giocata non valida');
  immutato(sala, narratore.c, { t: 'gioca', carte: [mano(stato, narratore.n)[0]] }, 'il Narratore gioca');
  immutato(sala, narratore.c, { t: 'indizio', carta: mano(stato, narratore.n)[0], testo: 'y' }, 'secondo indizio');
  a.invia({ t: 'gioca', carte: [m[0]] });
  immutato(sala, a.c, { t: 'gioca', carte: [mano(stato, a.n)[0]] }, 'seconda giocata');
});

test('scelta con 3: servono due carte proprie e diverse', () => {
  const { sala, stato, altri } = scena(3, 'scelta');
  const [a, b] = altri;
  const m = mano(stato, a.n);
  for (const carte of [[m[0]], [m[0], m[0]], [m[0], m[1], m[2]], [m[0], mano(stato, b.n)[0]], [m[0], stato.cartaNarratore], [m[0], null]]) {
    immutato(sala, a.c, { t: 'gioca', carte }, 'giocata non valida');
  }
});

for (const quanti of [3, 5]) {
  test(`voto con ${quanti}: mai la propria carta, mai fuori dal tavolo, mai due volte`, () => {
    const { sala, stato, narratore, altri } = scena(quanti, 'voto');
    const [a, b] = altri;
    for (const carta of stato.tavolo) immutato(sala, narratore.c, { t: 'voto', carta }, 'il Narratore vota');
    for (const carta of stato.giocate[a.n]) {
      immutato(sala, a.c, { t: 'voto', carta }, 'voto alla propria carta');
      assert.equal(a.c.ricevuti.at(-2).t, 'errore');
    }
    const lecita = stato.giocate[b.n][0];
    for (const carta of [mano(stato, a.n)[0], mano(stato, b.n)[0], stato.mazzo[0], String(lecita), [lecita], null, undefined, -1, 101]) {
      immutato(sala, a.c, { t: 'voto', carta }, 'carta non sul tavolo');
    }
    a.invia({ t: 'voto', carta: lecita });
    assert.equal(stato.voti[a.n], lecita);
    immutato(sala, a.c, { t: 'voto', carta: stato.cartaNarratore }, 'cambio di voto');
  });
}

test('risultati: «avanti» con turno sbagliato o da un giocatore qualsiasi non fa nulla', () => {
  const { sala, stato, narratore, altri } = scena(4, 'risultati');
  const capo = sala.capo();
  for (const turno of [stato.turno - 1, stato.turno + 1, String(stato.turno), null, undefined, [stato.turno]]) {
    immutato(sala, narratore.c, { t: 'avanti', turno }, 'turno sbagliato');
  }
  for (const tel of altri.filter((x) => x.n !== capo)) immutato(sala, tel.c, { t: 'avanti', turno: stato.turno }, 'non autorizzato');
});

/* «Nuova partita» compare sui telefoni solo a partita finita: a metà partita
 * (o in pausa, con punti già fatti) non deve azzerare nulla. */
for (const fase of ['indizio', 'scelta', 'voto', 'risultati', 'pausa']) {
  test(`fase ${fase}: un «ricomincia» dal primo telefono non azzera la partita`, () => {
    const s = salaCon(4);
    avanzaFino(s.sala, s.telefoni, 'risultati');
    if (fase === 'pausa') {
      s.sala.rimuovi(s.telefoni[3].n);
      s.sala.rimuovi(s.telefoni[2].n);
      assert.equal(s.sala.stato.inPausa, true);
    } else if (fase !== 'risultati') {
      s.sala.prossimoTurno();
      avanzaFino(s.sala, s.telefoni, fase);
    }
    assert.equal(s.sala.capo(), s.telefoni[0].n);
    immutato(s.sala, s.telefoni[0].c, { t: 'ricomincia' }, 'ricomincia fuori posto');
  });
}

test('fine partita: solo il primo giocatore può ricominciare', () => {
  const { sala, telefoni } = scena(4, 'fine');
  for (const tel of telefoni.slice(1)) immutato(sala, tel.c, { t: 'ricomincia' }, 'non capo');
});

test('non si può muovere per conto di un altro', () => {
  const { sala, stato, altri } = scena(5, 'voto');
  const [a, b, c] = altri;
  const carta = stato.cartaNarratore;
  a.invia({ t: 'voto', carta, n: b.n, giocatore: b.n, tu: { n: b.n }, segreto: b.segreto });
  assert.deepEqual(Object.keys(stato.voti), [String(a.n)]);
  a.invia({ t: 'esci', n: c.n, giocatore: c.n });
  assert.ok(stato.giocatori.some((g) => g.n === c.n));
  assert.ok(!stato.giocatori.some((g) => g.n === a.n), 'esce solo chi lo chiede');
});

test('chi non è entrato non può muovere', () => {
  const { sala } = scena(4, 'voto');
  const estraneo = connessioneFinta();
  for (const t of ['indizio', 'gioca', 'voto', 'inizia', 'avanti', 'ricomincia', 'esci']) {
    immutato(sala, estraneo, { t, n: 1, carta: sala.stato.tavolo[0], carte: [1], turno: sala.stato.turno }, 'estraneo');
    assert.equal(estraneo.ultimo().t, 'chiediNome');
  }
});

test('spazzatura al posto dei messaggi: nessun crash, nessun effetto', () => {
  const { sala, telefoni } = scena(4, 'scelta');
  const spazzatura = [null, undefined, 0, 1, '', 'ciao', true, false, NaN, [], [1, 2], {}, { t: null }, { t: 5 },
    { t: {} }, { t: 'sconosciuto' }, { t: '__proto__' }, { t: 'constructor' }, { t: 'toString' }, { T: 'gioca' }];
  for (const m of spazzatura) {
    immutato(sala, telefoni[1].c, m, 'spazzatura');
    immutato(sala, connessioneFinta(), m, 'spazzatura da sconosciuto');
  }
});

test('«entra» ostile: nomi strani non rompono la stanza', (t) => {
  t.mock.method(console, 'error', () => {});
  const nomi = ['x'.repeat(1000000), 7, ['a'], { toString: null }, { toString: 1, valueOf: 1 }, true, '__proto__', '<script>'];
  nomi.forEach((nome, i) => {
    const { sala } = salaCon(3);
    const c = connessioneFinta();
    assert.doesNotThrow(() => sala.ricevi(c, { t: 'entra', segreto: segretoDi('ostile' + i), nome }));
    for (const g of sala.stato.giocatori) {
      assert.equal(typeof g.nome, 'string');
      assert.ok(Array.from(g.nome).length >= 1 && Array.from(g.nome).length <= Regole.MAX_NOME);
    }
  });
});

test('valanga di messaggi casuali in tutte le fasi: la partita resta coerente', (t) => {
  t.mock.method(console, 'error', () => {});
  const FASI = ['attesa', 'indizio', 'scelta', 'voto', 'risultati', 'fine'];
  const viste = new Set();
  for (let seme = 1; seme <= 30; seme++) {
    const caso = casoSeminato(seme * 101);
    const { sala, telefoni } = salaCon(3 + (seme % 6), { seme });
    const stato = sala.stato;
    for (let i = 0; i < 1500 && stato.fase !== 'fine'; i++) {
      viste.add(stato.fase);
      if (caso() < 0.25) {
        mossaDaTelefono(telefoni, caso);
      } else {
        const carteVere = [...stato.tavolo, ...stato.giocatori.flatMap((g) => g.mano), ...stato.mazzo.slice(0, 3)];
        const valore = () => scegli([
          scegli(carteVere.length ? carteVere : [1], caso), scegli(carteVere.length ? carteVere : [1], caso),
          0, -1, 101, 1.5, NaN, null, undefined, true, '', 'x', '5', [], [1], {}, stato.turno, stato.turno - 1
        ], caso);
        const messaggio = {
          // «ricomincia» ed «esci» hanno prove a parte.
          t: scegli(['indizio', 'gioca', 'voto', 'avanti', 'inizia', 'entra', 'ping', 'boh'], caso),
          carta: valore(),
          carte: caso() < 0.5 ? [valore(), valore()].slice(0, 1 + Math.floor(caso() * 2)) : valore(),
          testo: valore(),
          turno: valore(),
          nome: valore(),
          segreto: valore()
        };
        const punti = stato.giocatori.map((g) => g.punti);
        const turno = stato.turno;
        const da = caso() < 0.9 ? scegli(telefoni, caso).c : connessioneFinta();
        assert.doesNotThrow(() => sala.ricevi(da, messaggio), JSON.stringify(messaggio));
        assert.ok(stato.turno === turno || stato.turno === turno + 1);
        stato.giocatori.forEach((g, k) => assert.ok(g.punti >= punti[k], 'punti diminuiti'));
      }
      controllaMazzo(stato, `(seme ${seme}, passo ${i})`);
      assert.ok(FASI.includes(stato.fase));
      assert.ok(stato.giocatori.length <= 8);
      assert.equal(typeof stato.indizio, 'string');
    }
  }
  assert.deepEqual([...viste].sort(), ['attesa', 'indizio', 'risultati', 'scelta', 'voto']);
});

test('un errore di gioco torna al mittente insieme alla sua vista aggiornata', () => {
  const { sala, altri } = scena(4, 'indizio');
  const a = altri[0];
  const prima = copia(a.vista());
  a.invia({ t: 'voto', carta: 1 });
  const [errore, stato] = a.c.ricevuti.slice(-2);
  assert.equal(errore.t, 'errore');
  assert.ok(errore.testo.length > 0);
  assert.equal(stato.t, 'stato');
  assert.deepEqual(stato.vista, prima);
  assert.equal(sala.stato.fase, 'indizio');
});

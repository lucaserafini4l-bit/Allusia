/* Voto iniziale, traguardo, caselle speciali, cambio carte e ordine del tavolo. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Regole, casoSeminato, salaCon, avanzaFino, mossaDaTelefono } = require('./aiuti/gioco.js');

function stanza(quanti) {
  const s = Regole.nuovaPartita();
  ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio', 'Greta', 'Ivo'].slice(0, quanti)
    .forEach((n) => Regole.aggiungiGiocatore(s, n));
  return s;
}

/* Gioca un turno intero: tutti votano la carta del Narratore tranne l'ultimo (3 punti a testa). */
function turno(s, caso) {
  const narratore = s.narratore;
  const chi = (n) => s.giocatori.find((g) => g.n === n);
  const altri = s.giocatori.map((g) => g.n).filter((n) => n !== narratore);
  Regole.daiIndizio(s, narratore, chi(narratore).mano[0], 'x');
  for (const n of altri) Regole.giocaCarte(s, n, chi(n).mano.slice(0, s.daGiocare), caso);
  const ultimo = altri.at(-1);
  for (const n of altri) {
    Regole.vota(s, n, n === ultimo ? s.giocate[altri.at(-2)][0] : s.cartaNarratore);
  }
  return { narratore, altri, ultimo };
}

test('il voto in sala d\'attesa decide traguardo, mazzo e caselle speciali', () => {
  const s = stanza(4);
  assert.deepEqual(Regole.scelte(s), { traguardo: 30, stile: 'gouache', varianti: false });
  for (const n of [1, 2, 3]) Regole.preferisci(s, n, { traguardo: 50, stile: 'maiolica', varianti: true });
  Regole.preferisci(s, 4, { traguardo: 40, stile: 'gouache', varianti: false });
  assert.deepEqual(Regole.vistaPubblica(s).sondaggio.traguardo, { 30: 0, 40: 1, 50: 3 });
  Regole.inizia(s, casoSeminato(1));
  assert.equal(s.traguardo, 50);
  assert.equal(s.mazzoScelto, 'maiolica');
  assert.equal(s.varianti, true);
  assert.equal(Object.keys(s.caselle).length, 10);
  assert.throws(() => Regole.preferisci(s, 1, { traguardo: 30 }), /prima di iniziare/);
});

test('voti strani ignorati; a parità si sorteggia tra le sole voci pari', () => {
  const s = stanza(4);
  Regole.preferisci(s, 1, { traguardo: 99, stile: '__proto__', varianti: 'si' });
  assert.deepEqual(s.preferenze[1], {});
  Regole.preferisci(s, 1, { traguardo: 40 });
  Regole.preferisci(s, 2, { traguardo: 50 });
  const usciti = new Set();
  for (let seme = 1; seme <= 40; seme++) usciti.add(Regole.scelte(s, casoSeminato(seme)).traguardo);
  assert.deepEqual([...usciti].sort(), [40, 50]);
});

test('caselle speciali: 6, 8 o 10, mai vicine, mai alla partenza o all\'arrivo, tutti i tipi', () => {
  for (const traguardo of Regole.TRAGUARDI) {
    for (let seme = 1; seme <= 50; seme++) {
      const caselle = Regole.spargiCaselle(traguardo, casoSeminato(seme));
      const posti = Object.keys(caselle).map(Number).sort((a, b) => a - b);
      assert.equal(posti.length, { 30: 6, 40: 8, 50: 10 }[traguardo]);
      assert.ok(posti[0] >= 3 && posti.at(-1) < traguardo - 1);
      assert.ok(posti.every((p, i) => i === 0 || p - posti[i - 1] > 1), 'caselle vicine');
      assert.equal(new Set(Object.values(caselle)).size, 6);
    }
  }
});

test('effetti delle caselle: chi finisce sulla casella ne subisce la regola', () => {
  const casi = {
    doppio: (g) => assert.equal(g.doppio, true),
    fermo: (g) => assert.equal(g.fermo, true),
    avanti: (g) => assert.equal(g.punti, 8 + 3),
    indietro: (g) => assert.equal(g.punti, 8 - 5),
    cambio: (g) => assert.equal(g.cambiExtra, 1)
  };
  for (const [tipo, verifica] of Object.entries(casi)) {
    const s = stanza(4);
    Regole.inizia(s, casoSeminato(2));
    const g = s.giocatori[1];
    g.punti = 5; // con 3 punti finisce sulla 8
    s.caselle = { 8: tipo };
    turno(s, casoSeminato(3));
    verifica(g);
    assert.deepEqual(s.esito.effetti, [{ n: g.n, tipo, casella: 8 }], tipo);
  }
});

test('scambio di posto, punti doppi e turno saltato', () => {
  const s = stanza(4);
  Regole.inizia(s, casoSeminato(2));
  const [, due, tre] = s.giocatori;
  due.punti = 5;
  tre.punti = 17;
  tre.fermo = true;
  s.giocatori[0].punti = 1;
  s.giocatori[0].doppio = true;
  s.caselle = { 8: 'scambio' };
  turno(s, casoSeminato(3));
  assert.equal(tre.punti, 8, 'saltava il turno (17) ed è scambiato con chi lo seguiva');
  assert.equal(due.punti, 17);
  assert.equal(tre.fermo, false);
  assert.equal(s.giocatori[0].punti, 1 + 6, 'punti doppi per il Narratore');
  assert.equal(s.giocatori[0].doppio, false);
  assert.equal(s.esito.punti[tre.n], 0);
});

test('la partita finisce al traguardo scelto', () => {
  for (const traguardo of Regole.TRAGUARDI) {
    const s = stanza(4);
    Regole.preferisci(s, 1, { traguardo });
    const caso = casoSeminato(traguardo);
    Regole.inizia(s, caso);
    while (s.fase !== 'fine') {
      turno(s, caso);
      if (s.fase === 'risultati') Regole.prossimoTurno(s, caso);
    }
    const massimo = Math.max(...s.giocatori.map((g) => g.punti));
    assert.ok(massimo >= traguardo && massimo < traguardo + 7, `${massimo} per ${traguardo}`);
  }
});

test('cambio carte: 2 nuove, 1 casella indietro, 2 volte (3 se si arriva a 50)', () => {
  for (const [traguardo, volte] of [[30, 2], [40, 2], [50, 3]]) {
    const s = stanza(4);
    Regole.preferisci(s, 1, { traguardo });
    const caso = casoSeminato(9);
    Regole.inizia(s, caso);
    const g = s.giocatori[1];
    assert.throws(() => Regole.cambiaCarte(s, g.n, g.mano.slice(0, 2), caso), /partenza/);
    g.punti = 10;
    for (let i = 0; i < volte; i++) {
      const via = g.mano.slice(0, 2);
      Regole.cambiaCarte(s, g.n, via, caso);
      assert.equal(g.mano.length, 6);
      assert.ok(via.every((c) => !g.mano.includes(c)), 'le carte scartate non tornano subito');
    }
    assert.equal(g.punti, 10 - volte);
    assert.throws(() => Regole.cambiaCarte(s, g.n, g.mano.slice(0, 2), caso), /non puoi/);
    assert.equal(new Set([...s.mazzo, ...s.scarti, ...s.giocatori.flatMap((x) => x.mano)]).size, 99);
  }
});

test('cambio carte: non dopo aver giocato, né al voto, né con carte altrui', () => {
  const s = stanza(4);
  const caso = casoSeminato(4);
  Regole.inizia(s, caso);
  s.giocatori.forEach((g) => { g.punti = 5; });
  const mano = (n) => s.giocatori[n - 1].mano;
  assert.throws(() => Regole.cambiaCarte(s, 2, [mano(3)[0], mano(3)[1]], caso), /tua mano/);
  assert.throws(() => Regole.cambiaCarte(s, 2, [mano(2)[0]], caso), /due carte/);
  Regole.daiIndizio(s, 1, mano(1)[0], 'x');
  assert.throws(() => Regole.cambiaCarte(s, 1, mano(1).slice(0, 2), caso), /non puoi/);
  Regole.giocaCarte(s, 2, [mano(2)[0]], caso);
  assert.throws(() => Regole.cambiaCarte(s, 2, mano(2).slice(0, 2), caso), /non puoi/);
  Regole.cambiaCarte(s, 3, mano(3).slice(0, 2), caso);
  assert.equal(s.giocatori[2].punti, 4);
});

test('al voto ogni giocatore ha in ogni posizione una carta diversa dagli altri', () => {
  for (let quanti = 3; quanti <= 8; quanti++) {
    for (let seme = 1; seme <= 100; seme++) {
      const s = stanza(quanti);
      const caso = casoSeminato(seme);
      Regole.inizia(s, caso);
      Regole.daiIndizio(s, 1, s.giocatori[0].mano[0], 'x');
      for (const g of s.giocatori.slice(1)) Regole.giocaCarte(s, g.n, g.mano.slice(0, s.daGiocare), caso);
      const viste = s.giocatori.map((g) => Regole.vistaGiocatore(s, g.n).tavolo);
      for (const v of viste) assert.deepEqual([...v].sort((a, b) => a - b), [...s.tavolo].sort((a, b) => a - b));
      for (let posto = 0; posto < s.tavolo.length; posto++) {
        assert.equal(new Set(viste.map((v) => v[posto])).size, quanti, `posto ${posto}, ${quanti} giocatori`);
      }
      assert.deepEqual(Regole.vistaGiocatore(s, 2).tavolo, viste[1], 'l\'ordine non cambia tra un messaggio e l\'altro');
    }
  }
});

test('dai telefoni: voto iniziale e cambio carte passano dalla sala', () => {
  const { sala, telefoni } = salaCon(4, { seme: 5 });
  telefoni.forEach((t) => t.invia({ t: 'preferenza', preferenza: { traguardo: 40, stile: 'maiolica', varianti: true } }));
  assert.equal(sala.vista().traguardo, 40);
  telefoni[0].invia({ t: 'inizia' });
  assert.equal(sala.stato.fase, 'indizio');
  assert.equal(sala.vista().mazzoScelto, 'maiolica');
  assert.equal(Object.keys(sala.vista().caselle).length, 8);
  sala.stato.giocatori[1].punti = 3;
  const prima = telefoni[1].vista().tu.mano;
  telefoni[1].invia({ t: 'cambia', carte: prima.slice(0, 2) });
  assert.equal(telefoni[1].vista().tu.cambi, 1);
  assert.equal(sala.stato.giocatori[1].punti, 2);
  const caso = casoSeminato(6);
  avanzaFino(sala, telefoni, 'voto', caso);
  assert.equal(mossaDaTelefono(telefoni, caso), 'voto');
});

test('una partita salvata con il mazzo da 100 riparte in sala d\'attesa con gli stessi giocatori', () => {
  const vecchia = { versione: 1, fase: 'voto', prossimoNumero: 3, giocatori: [{ n: 1, nome: 'Anna', colore: '#e4572e', punti: 12, mano: [100], inGioco: true }] };
  const nuova = Regole.aggiornaSalvata(vecchia);
  assert.equal(nuova.fase, 'attesa');
  assert.deepEqual(nuova.giocatori.map((g) => [g.n, g.nome, g.punti, g.mano.length]), [[1, 'Anna', 0, 0]]);
  assert.equal(nuova.prossimoNumero, 3);
});

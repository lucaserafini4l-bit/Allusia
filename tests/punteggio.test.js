/* Tutti i casi di punteggio, con valori scritti a mano dalle regole. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Regole, copia, partita, controllaMazzo, finoAlVoto, votaCome, punteggioAtteso } = require('./aiuti/gioco.js');

/* Il Narratore è sempre il numero 1 (primo turno). */
const CASI = [
  // 4 giocatori
  { nome: 'tutti la trovano', quanti: 4, voti: { 2: 'N', 3: 'N', 4: 'N' }, punti: [0, 2, 2, 2] },
  { nome: 'nessuno la trova, voti incrociati', quanti: 4, voti: { 2: 3, 3: 4, 4: 3 }, punti: [0, 2, 4, 3] },
  { nome: 'nessuno la trova, due voti sulla stessa carta', quanti: 4, voti: { 2: 4, 3: 4, 4: 2 }, punti: [0, 3, 2, 4] },
  { nome: 'uno solo la trova', quanti: 4, voti: { 2: 'N', 3: 2, 4: 2 }, punti: [3, 5, 0, 0] },
  { nome: 'due la trovano', quanti: 4, voti: { 2: 'N', 3: 'N', 4: 2 }, punti: [3, 4, 3, 0] },
  { nome: 'chi non indovina prende il bonus', quanti: 4, voti: { 2: 'N', 3: 4, 4: 2 }, punti: [3, 4, 0, 1] },
  // 3 giocatori, due carte a testa
  { nome: 'in 3, la trovano entrambi', quanti: 3, voti: { 2: 'N', 3: 'N' }, punti: [0, 2, 2] },
  { nome: 'in 3, nessuno la trova (voto alla prima carta altrui)', quanti: 3, voti: { 2: [3, 0], 3: [2, 0] }, punti: [0, 3, 3] },
  { nome: 'in 3, nessuno la trova (voto alla seconda carta altrui)', quanti: 3, voti: { 2: [3, 1], 3: [2, 1] }, punti: [0, 3, 3] },
  { nome: 'in 3, la trova uno, voto alla prima carta di chi indovina', quanti: 3, voti: { 2: 'N', 3: [2, 0] }, punti: [3, 4, 0] },
  { nome: 'in 3, la trova uno, voto alla seconda carta di chi indovina', quanti: 3, voti: { 2: 'N', 3: [2, 1] }, punti: [3, 4, 0] },
  // 8 giocatori: limite del bonus
  { nome: 'in 8, nessuno la trova, 6 voti sulla stessa: bonus fermo a 3', quanti: 8,
    voti: { 2: 3, 3: 2, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2 }, punti: [0, 5, 3, 2, 2, 2, 2, 2] },
  { nome: 'in 8, esattamente 3 voti: +3', quanti: 8,
    voti: { 2: 3, 3: 2, 4: 2, 5: 2, 6: 3, 7: 3, 8: 4 }, punti: [0, 5, 5, 3, 2, 2, 2, 2] },
  { nome: 'in 8, 4 voti: +3 e non +4', quanti: 8,
    voti: { 2: 3, 3: 2, 4: 2, 5: 2, 6: 2, 7: 3, 8: 4 }, punti: [0, 5, 4, 3, 2, 2, 2, 2] },
  { nome: 'in 8, la trova uno che riceve 6 voti: massimo 6 punti in un turno', quanti: 8,
    voti: { 2: 'N', 3: 2, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2 }, punti: [3, 6, 0, 0, 0, 0, 0, 0] },
  { nome: 'in 8, la trovano tutti: niente bonus', quanti: 8,
    voti: { 2: 'N', 3: 'N', 4: 'N', 5: 'N', 6: 'N', 7: 'N', 8: 'N' }, punti: [0, 2, 2, 2, 2, 2, 2, 2] },
  { nome: 'in 8, la trovano tutti tranne uno', quanti: 8,
    voti: { 2: 'N', 3: 'N', 4: 'N', 5: 'N', 6: 'N', 7: 'N', 8: 2 }, punti: [3, 4, 3, 3, 3, 3, 3, 0] }
];

for (const caso of CASI) {
  test(`punteggio: ${caso.nome}`, () => {
    const p = partita(caso.quanti, 11);
    const t = finoAlVoto(p.s, p.caso);
    votaCome(p.s, t, caso.voti);
    assert.equal(p.s.fase, 'risultati');
    const attesi = Object.fromEntries(caso.punti.map((v, i) => [i + 1, v]));
    assert.deepEqual(copia(p.s.esito.punti), attesi);
    assert.deepEqual(p.s.giocatori.map((g) => g.punti), caso.punti);
    assert.equal(p.s.esito.cartaNarratore, t.carta);
    assert.equal(p.s.esito.proprietari[t.carta], 1);
    for (const [n, carte] of Object.entries(t.carte)) {
      for (const c of carte) assert.equal(p.s.esito.proprietari[c], Number(n));
    }
    const nonNarratori = caso.quanti - 1;
    const quantiIndovinano = Object.values(caso.voti).filter((v) => v === 'N').length;
    assert.equal(p.s.esito.tuttiONessuno, quantiIndovinano === 0 || quantiIndovinano === nonNarratori);
    assert.equal(p.s.esito.trovata.length, quantiIndovinano);
    controllaMazzo(p.s);
  });
}

test('calcolaPunti coincide con le regole su voti casuali (3-8 giocatori)', () => {
  const { casoSeminato, scegli } = require('./aiuti/gioco.js');
  const caso = casoSeminato(2024);
  for (let giro = 0; giro < 5000; giro++) {
    const quanti = 3 + Math.floor(caso() * 6);
    const narratore = 1 + Math.floor(caso() * quanti);
    const giocate = {};
    let carta = 1;
    for (let n = 1; n <= quanti; n++) {
      if (n === narratore) continue;
      giocate[n] = quanti === 3 ? [carta++, carta++] : [carta++];
    }
    const cartaNarratore = carta;
    const tavolo = [cartaNarratore].concat(...Object.values(giocate));
    const voti = {};
    // Ogni tanto si forza "tutti trovano", che a caso sarebbe rarissimo.
    const tutti = caso() < 0.1;
    for (const n of Object.keys(giocate)) {
      voti[n] = tutti ? cartaNarratore : scegli(tavolo.filter((c) => !giocate[n].includes(c)), caso);
    }
    const ottenuto = Regole.calcolaPunti(narratore, cartaNarratore, giocate, voti).punti;
    assert.deepEqual(copia(ottenuto), copia(punteggioAtteso(narratore, cartaNarratore, giocate, voti)),
      JSON.stringify({ narratore, cartaNarratore, giocate, voti }));
  }
});

// --- Fine partita ---------------------------------------------------------

function turnoConPunti(partenza, voti) {
  const p = partita(partenza.length, 5);
  p.s.giocatori.forEach((g, i) => { g.punti = partenza[i]; });
  const t = finoAlVoto(p.s, p.caso);
  votaCome(p.s, t, voti);
  return p;
}

test('a 29 punti la partita continua', () => {
  const { s, caso } = turnoConPunti([26, 26, 10, 10], { 2: 'N', 3: 4, 4: 3 });
  assert.deepEqual(s.giocatori.map((g) => g.punti), [29, 29, 11, 11]);
  assert.equal(s.fase, 'risultati');
  assert.deepEqual(s.vincitori, []);
  Regole.prossimoTurno(s, caso);
  assert.equal(s.fase, 'indizio');
});

test('a 30 esatti la partita finisce', () => {
  const { s } = turnoConPunti([27, 10, 0, 0], { 2: 'N', 3: 2, 4: 2 });
  assert.equal(s.fase, 'fine');
  assert.deepEqual(s.vincitori, [1]);
});

test('parità a 30: due vincitori', () => {
  const { s, caso } = turnoConPunti([27, 27, 5, 5], { 2: 'N', 3: 4, 4: 3 });
  assert.deepEqual(s.giocatori.map((g) => g.punti), [30, 30, 6, 6]);
  assert.equal(s.fase, 'fine');
  assert.deepEqual(s.vincitori, [1, 2]);
  assert.deepEqual(Regole.vistaPubblica(s).vincitori, [1, 2]);
  assert.throws(() => Regole.prossimoTurno(s, caso), (e) => e.gioco);
});

test('tre vincitori a pari merito', () => {
  const { s } = turnoConPunti([28, 28, 28, 28], { 2: 'N', 3: 'N', 4: 'N' });
  assert.equal(s.fase, 'fine');
  assert.deepEqual(s.vincitori, [2, 3, 4]);
});

test('più giocatori oltre 30: vince solo il punteggio più alto', () => {
  const { s } = turnoConPunti([29, 28, 0, 0], { 2: 'N', 3: 4, 4: 3 });
  assert.deepEqual(s.giocatori.map((g) => g.punti).slice(0, 2), [32, 31]);
  assert.deepEqual(s.vincitori, [1]);
});

test('si vince anche senza aver superato 30 per primi in ordine di elenco', () => {
  const { s } = turnoConPunti([0, 10, 29, 10], { 2: 'N', 3: 'N', 4: 'N' });
  assert.equal(s.fase, 'fine');
  assert.deepEqual(s.vincitori, [3]);
});

test('parità a 30 in 3 giocatori', () => {
  const { s } = turnoConPunti([0, 26, 29], { 2: 'N', 3: [2, 0] });
  // Narratore 3, numero 2 3+1, numero 3 zero.
  assert.deepEqual(s.giocatori.map((g) => g.punti), [3, 30, 29]);
  assert.deepEqual(s.vincitori, [2]);
  const pari = turnoConPunti([0, 27, 27], { 2: [3, 0], 3: [2, 0] });
  assert.deepEqual(pari.s.giocatori.map((g) => g.punti), [0, 30, 30]);
  assert.deepEqual(pari.s.vincitori, [2, 3]);
});

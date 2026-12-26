/* Aiuti condivisi dai test: caso seminato, mazzo, punteggio atteso, telefoni finti.
 * Il punteggio atteso è riscritto qui a partire dalle regole, non dal codice. */
'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const RADICE = path.join(__dirname, '..', '..');
const Regole = require(path.join(RADICE, 'js', 'regole.js'));
const Sala = require(path.join(RADICE, 'js', 'sala.js'));

const NOMI = ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio', 'Greta', 'Ivo'];
const copia = (x) => JSON.parse(JSON.stringify(x));
const ordinati = (a) => [...a].sort((x, y) => x - y);

function casoSeminato(seme) {
  let a = seme >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const scegli = (lista, caso) => lista[Math.floor(caso() * lista.length)];

// --- Stato del gioco ------------------------------------------------------

const giocatore = (s, n) => s.giocatori.find((g) => g.n === n);
const mano = (s, n) => giocatore(s, n).mano;
const attivi = (s) => s.giocatori.filter((g) => g.inGioco);
const altri = (s) => attivi(s).filter((g) => g.n !== s.narratore).map((g) => g.n);

function tavoloDi(quanti, seme = 1) {
  const s = Regole.nuovaPartita();
  for (let i = 0; i < quanti; i++) Regole.aggiungiGiocatore(s, NOMI[i]);
  const caso = casoSeminato(seme);
  return { s, caso };
}

function partita(quanti, seme = 1) {
  const t = tavoloDi(quanti, seme);
  Regole.inizia(t.s, t.caso);
  return t;
}

function carteInCircolo(s) {
  const tutte = [...s.mazzo, ...s.scarti];
  for (const g of s.giocatori) tutte.push(...g.mano);
  if (s.cartaNarratore !== null) tutte.push(s.cartaNarratore);
  for (const carte of Object.values(s.giocate)) tutte.push(...carte);
  return tutte;
}

/* Nessuna carta duplicata o persa. Prima dell'inizio (e dopo "ricomincia") il mazzo non c'è. */
function controllaMazzo(s, contesto = '') {
  const tutte = carteInCircolo(s);
  if (s.turno === 0) {
    assert.equal(tutte.length, 0, 'carte in giro a partita non iniziata ' + contesto);
    return;
  }
  assert.equal(tutte.length, 100, `carte in circolo ${tutte.length} invece di 100 ${contesto}`);
  assert.equal(new Set(tutte).size, 100, 'carte duplicate ' + contesto);
  assert.ok(tutte.every((c) => Number.isInteger(c) && c >= 1 && c <= 100), 'carta fuori intervallo ' + contesto);
  if (s.fase === 'voto') {
    const giocate = [s.cartaNarratore].concat(...Object.values(s.giocate));
    assert.deepEqual(ordinati(s.tavolo), ordinati(giocate), 'il tavolo non coincide con le carte giocate ' + contesto);
  }
}

// --- Turni guidati --------------------------------------------------------

/* Indizio e carte di tutti, fino alla fase di voto. */
function finoAlVoto(s, caso) {
  const narratore = s.narratore;
  const carta = mano(s, narratore)[0];
  Regole.daiIndizio(s, narratore, carta, 'un indizio');
  const carte = {};
  for (const n of altri(s)) {
    carte[n] = mano(s, n).slice(0, s.daGiocare);
    Regole.giocaCarte(s, n, carte[n], caso);
  }
  assert.equal(s.fase, 'voto');
  return { narratore, carta, carte, altri: Object.keys(carte).map(Number) };
}

/* scelte: { votante: 'N' (la carta del Narratore) | numero | [numero, indiceCarta] } */
function votaCome(s, turno, scelte) {
  for (const [chi, scelta] of Object.entries(scelte)) {
    let carta = turno.carta;
    if (scelta !== 'N') {
      const [di, quale] = Array.isArray(scelta) ? scelta : [scelta, 0];
      carta = turno.carte[di][quale];
    }
    Regole.vota(s, Number(chi), carta);
  }
}

/* Punteggio secondo le regole. */
function punteggioAtteso(narratore, cartaNarratore, giocate, voti) {
  const nonNarratori = Object.keys(giocate).map(Number);
  const indovinano = nonNarratori.filter((n) => voti[n] === cartaNarratore);
  const tuttiONessuno = indovinano.length === 0 || indovinano.length === nonNarratori.length;
  const punti = { [narratore]: tuttiONessuno ? 0 : 3 };
  for (const n of nonNarratori) {
    let ricevuti = 0;
    for (const [chi, carta] of Object.entries(voti)) {
      if (Number(chi) !== n && giocate[n].includes(carta)) ricevuti++;
    }
    let base = 2;
    if (!tuttiONessuno) base = indovinano.includes(n) ? 3 : 0;
    punti[n] = base + Math.min(3, ricevuti);
  }
  return punti;
}

/* Una mossa legale qualsiasi direttamente sulle regole. false = non c'è niente da fare. */
function mossaCasuale(s, caso) {
  switch (s.fase) {
    case 'attesa':
      if (s.giocatori.length < 3) return false;
      Regole.inizia(s, caso);
      return 'inizia';
    case 'indizio':
      Regole.daiIndizio(s, s.narratore, scegli(mano(s, s.narratore), caso), 'indizio ' + s.turno);
      return 'indizio';
    case 'scelta': {
      const mancano = altri(s).filter((n) => !s.giocate[n]);
      if (!mancano.length) return false;
      const n = scegli(mancano, caso);
      Regole.giocaCarte(s, n, Regole.mescola(mano(s, n), caso).slice(0, s.daGiocare), caso);
      return 'gioca';
    }
    case 'voto': {
      const mancano = altri(s).filter((n) => s.voti[n] === undefined);
      if (!mancano.length) return false;
      const n = scegli(mancano, caso);
      Regole.vota(s, n, scegli(s.tavolo.filter((c) => !s.giocate[n].includes(c)), caso));
      return 'voto';
    }
    case 'risultati':
      Regole.prossimoTurno(s, caso);
      return 'avanti';
    default:
      return false;
  }
}

// --- Sala e telefoni finti ------------------------------------------------

const segretoDi = (etichetta) => crypto.createHash('md5').update('telefono-' + etichetta).digest('hex');

function connessioneFinta(spia) {
  const c = {
    ricevuti: [],
    chiusa: false,
    send(messaggio) {
      const arrivato = copia(messaggio);
      c.ricevuti.push(arrivato);
      if (spia) spia(arrivato, c);
    },
    close() { c.chiusa = true; },
    ultimo(tipo) {
      for (let i = c.ricevuti.length - 1; i >= 0; i--) if (!tipo || c.ricevuti[i].t === tipo) return c.ricevuti[i];
      return null;
    }
  };
  return c;
}

function nuovaSala({ seme = 1, salvata = null } = {}) {
  const tempo = { ora: 1000000 };
  const salvataggi = [];
  const sala = new Sala({
    stanza: 'ABCD',
    salvata,
    caso: casoSeminato(seme),
    ora: () => tempo.ora,
    salva: (dati) => salvataggi.push(JSON.stringify(dati))
  });
  return { sala, tempo, salvataggi };
}

function telefono(sala, nome, spia) {
  const tel = {
    nome,
    segreto: segretoDi(nome),
    c: null,
    sala,
    collega({ conNome = true, su = null } = {}) {
      if (su) tel.sala = su;
      tel.c = connessioneFinta(spia ? (m, c) => spia(m, c, tel) : null);
      tel.invia({ t: 'entra', segreto: tel.segreto, nome: conNome ? nome : '' });
      return tel;
    },
    invia(messaggio) { tel.sala.ricevi(tel.c, messaggio); },
    vista() { const m = tel.c.ultimo('stato'); return m ? m.vista : null; },
    get n() { return tel.sala.segreti[tel.segreto]; }
  };
  return tel;
}

function salaCon(quanti, opzioni = {}) {
  const base = nuovaSala(opzioni);
  const telefoni = NOMI.slice(0, quanti).map((nome) => telefono(base.sala, nome, opzioni.spia).collega());
  return Object.assign(base, { telefoni });
}

/* Un telefono fa una mossa usando SOLO ciò che ha ricevuto, come un giocatore vero. */
function mossaDaTelefono(telefoni, caso) {
  for (const tel of Regole.mescola(telefoni, caso)) {
    const v = tel.vista();
    if (!v || !v.tu) continue;
    const tu = v.tu;
    if (v.fase === 'attesa') {
      if (v.capo === tu.n && v.giocatori.length >= 3) { tel.invia({ t: 'inizia' }); return 'inizia'; }
      continue;
    }
    if (v.fase === 'risultati') {
      if (v.narratore === tu.n || v.capo === tu.n) { tel.invia({ t: 'avanti', turno: v.turno }); return 'avanti'; }
      continue;
    }
    if (!tu.inGioco) continue;
    if (v.fase === 'indizio' && v.narratore === tu.n) {
      tel.invia({ t: 'indizio', carta: scegli(tu.mano, caso), testo: 'Indizio ' + v.turno });
      return 'indizio';
    }
    if (v.fase === 'scelta' && v.narratore !== tu.n && !tu.giocate.length) {
      tel.invia({ t: 'gioca', carte: Regole.mescola(tu.mano, caso).slice(0, v.daGiocare) });
      return 'gioca';
    }
    if (v.fase === 'voto' && v.narratore !== tu.n && tu.voto === null) {
      tel.invia({ t: 'voto', carta: scegli(v.tavolo.filter((c) => !tu.giocate.includes(c)), caso) });
      return 'voto';
    }
  }
  return false;
}

/* Gioca con i telefoni finché la sala arriva alla fase voluta. */
function avanzaFino(sala, telefoni, fase, caso = casoSeminato(99)) {
  for (let i = 0; i < 2000; i++) {
    if (sala.stato.fase === fase) return;
    assert.ok(mossaDaTelefono(telefoni, caso), 'partita bloccata in fase ' + sala.stato.fase);
  }
  assert.fail('fase mai raggiunta: ' + fase);
}

module.exports = {
  RADICE, Regole, Sala, NOMI, copia, ordinati, casoSeminato, scegli,
  giocatore, mano, attivi, altri, tavoloDi, partita, carteInCircolo, controllaMazzo,
  finoAlVoto, votaCome, punteggioAtteso, mossaCasuale,
  segretoDi, connessioneFinta, nuovaSala, telefono, salaCon, mossaDaTelefono, avanzaFino
};

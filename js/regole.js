/* Allusia - regole del gioco.
 * Logica pura: nessun DOM, nessuna rete. Funziona nel browser e in Node.
 */
(function (radice) {
  'use strict';

  const TOTALE_CARTE = 100;
  const MIN_GIOCATORI = 3;
  const MAX_GIOCATORI = 8;
  const TRAGUARDO = 30;
  const MAX_BONUS = 3;
  const MAX_NOME = 14;
  const MAX_INDIZIO = 100;
  const COLORI = ['#e4572e', '#f3a712', '#76b041', '#17bebb', '#4f7cff', '#a066d3', '#f06fa4', '#f4f1de'];

  const dimensioneMano = (quanti) => (quanti === 3 ? 7 : 6);
  const carteDaGiocare = (quanti) => (quanti === 3 ? 2 : 1);

  function errore(testo) {
    const e = new Error(testo);
    e.gioco = true;
    throw e;
  }

  function mescola(lista, caso = Math.random) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(caso() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function pulisci(testo, massimo) {
    return Array.from(String(testo == null ? '' : testo).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim())
      .slice(0, massimo).join('').trim();
  }

  function nuovaPartita() {
    return {
      versione: 1,
      fase: 'attesa', // attesa | indizio | scelta | voto | risultati | fine
      inPausa: false,
      giocatori: [],
      prossimoNumero: 1,
      mazzo: [],
      scarti: [],
      turno: 0,
      narratore: null,
      daGiocare: 1,
      indizio: '',
      cartaNarratore: null,
      giocate: {},
      tavolo: [],
      voti: {},
      esito: null,
      vincitori: []
    };
  }

  const trova = (s, n) => s.giocatori.find((g) => g.n === n) || errore('Giocatore sconosciuto');
  const inGioco = (s) => s.giocatori.filter((g) => g.inGioco);
  const nonNarratori = (s) => inGioco(s).filter((g) => g.n !== s.narratore);

  function aggiungiGiocatore(s, nome) {
    const pulito = pulisci(nome, MAX_NOME);
    if (!pulito) errore('Scrivi il tuo nome');
    if (s.giocatori.length >= MAX_GIOCATORI) errore('La stanza è piena (massimo 8 giocatori)');
    if (s.giocatori.some((g) => g.nome.toLocaleLowerCase('it') === pulito.toLocaleLowerCase('it'))) {
      errore('Nome già usato: scegline un altro');
    }
    const usati = new Set(s.giocatori.map((g) => g.colore));
    const giocatore = {
      n: s.prossimoNumero++,
      nome: pulito,
      colore: COLORI.find((c) => !usati.has(c)),
      punti: 0,
      mano: [],
      // Chi entra a partita avviata gioca dal turno successivo.
      inGioco: s.fase === 'attesa' && !s.inPausa
    };
    s.giocatori.push(giocatore);
    return giocatore;
  }

  function pesca(s, caso) {
    if (!s.mazzo.length) {
      s.mazzo = mescola(s.scarti, caso);
      s.scarti = [];
    }
    return s.mazzo.pop();
  }

  function riempiMani(s, caso) {
    const quante = dimensioneMano(inGioco(s).length);
    for (const g of inGioco(s)) {
      const sulTavolo = g.n === s.narratore && s.cartaNarratore !== null ? 1 : 0;
      // Dopo una pausa nata in 3 qualcuno può avere una carta di troppo.
      while (g.mano.length + sulTavolo > quante) s.scarti.push(g.mano.pop());
      while (g.mano.length + sulTavolo < quante) {
        const carta = pesca(s, caso);
        if (carta === undefined) return;
        g.mano.push(carta);
      }
    }
  }

  function prossimoNarratore(s, dopo) {
    const numeri = inGioco(s).map((g) => g.n).sort((a, b) => a - b);
    const successivo = numeri.find((n) => n > (dopo || 0));
    return successivo === undefined ? numeri[0] : successivo;
  }

  function apriTurno(s, caso, dopo) {
    s.giocatori.forEach((g) => { g.inGioco = true; });
    s.fase = 'indizio';
    s.inPausa = false;
    s.turno += 1;
    s.narratore = prossimoNarratore(s, dopo);
    s.daGiocare = carteDaGiocare(inGioco(s).length);
    s.indizio = '';
    s.cartaNarratore = null;
    s.giocate = {};
    s.tavolo = [];
    s.voti = {};
    s.esito = null;
    s.vincitori = [];
    riempiMani(s, caso);
  }

  function inizia(s, caso = Math.random) {
    if (s.fase !== 'attesa') errore('La partita è già iniziata');
    if (s.giocatori.length < MIN_GIOCATORI) errore('Servono almeno 3 giocatori');
    if (!s.inPausa) {
      s.giocatori.forEach((g) => { g.punti = 0; g.mano = []; });
      s.mazzo = mescola(Array.from({ length: TOTALE_CARTE }, (_, i) => i + 1), caso);
      s.scarti = [];
      s.turno = 0;
      s.narratore = null;
    }
    apriTurno(s, caso, s.narratore);
  }

  function togliDallaMano(g, carte) {
    for (const carta of carte) {
      if (!g.mano.includes(carta)) errore('Quella carta non è nella tua mano');
    }
    g.mano = g.mano.filter((c) => !carte.includes(c));
  }

  function daiIndizio(s, n, carta, testo) {
    if (s.fase !== 'indizio') errore('Non è il momento dell\'indizio');
    if (n !== s.narratore) errore('Solo il Narratore scrive l\'indizio');
    const indizio = pulisci(testo, MAX_INDIZIO);
    if (!indizio) errore('Scrivi un indizio');
    togliDallaMano(trova(s, n), [carta]);
    s.indizio = indizio;
    s.cartaNarratore = carta;
    s.fase = 'scelta';
  }

  function chiudiScelta(s, caso) {
    if (s.fase !== 'scelta') return;
    if (!nonNarratori(s).every((g) => s.giocate[g.n])) return;
    const carte = [s.cartaNarratore].concat(...Object.values(s.giocate));
    s.tavolo = mescola(carte, caso);
    s.fase = 'voto';
  }

  function giocaCarte(s, n, carte, caso = Math.random) {
    if (s.fase !== 'scelta') errore('Non è il momento di giocare una carta');
    const g = trova(s, n);
    if (!g.inGioco) errore('Entri dal prossimo turno');
    if (n === s.narratore) errore('Il Narratore ha già scelto');
    if (s.giocate[n]) errore('Hai già giocato');
    if (!Array.isArray(carte) || carte.length !== s.daGiocare || new Set(carte).size !== carte.length) {
      errore(s.daGiocare === 1 ? 'Scegli una carta' : 'Scegli due carte diverse');
    }
    togliDallaMano(g, carte);
    s.giocate[n] = carte.slice();
    chiudiScelta(s, caso);
  }

  /* Punteggio di un turno.
   * giocate: { numero: [carte] } dei soli non Narratori; voti: { numero: carta }. */
  function calcolaPunti(narratore, cartaNarratore, giocate, voti) {
    const votanti = Object.keys(giocate).map(Number);
    const trovata = votanti.filter((n) => voti[n] === cartaNarratore);
    const tuttiONessuno = trovata.length === 0 || trovata.length === votanti.length;
    const punti = {};
    punti[narratore] = tuttiONessuno ? 0 : 3;
    for (const n of votanti) {
      const base = tuttiONessuno ? 2 : (trovata.includes(n) ? 3 : 0);
      const ricevuti = Object.values(voti).filter((carta) => giocate[n].includes(carta)).length;
      punti[n] = base + Math.min(ricevuti, MAX_BONUS);
    }
    return { punti, trovata, tuttiONessuno };
  }

  function chiudiVoto(s) {
    if (s.fase !== 'voto') return;
    if (!nonNarratori(s).every((g) => s.voti[g.n] !== undefined)) return;
    const calcolo = calcolaPunti(s.narratore, s.cartaNarratore, s.giocate, s.voti);
    for (const g of inGioco(s)) g.punti += calcolo.punti[g.n] || 0;

    const proprietari = { [s.cartaNarratore]: s.narratore };
    for (const [n, carte] of Object.entries(s.giocate)) carte.forEach((c) => { proprietari[c] = Number(n); });
    s.esito = {
      punti: calcolo.punti,
      trovata: calcolo.trovata,
      tuttiONessuno: calcolo.tuttiONessuno,
      proprietari,
      voti: Object.assign({}, s.voti),
      cartaNarratore: s.cartaNarratore
    };
    s.fase = 'risultati';

    const massimo = Math.max(...s.giocatori.map((g) => g.punti));
    if (massimo >= TRAGUARDO) {
      s.fase = 'fine';
      s.vincitori = s.giocatori.filter((g) => g.punti === massimo).map((g) => g.n);
    }
  }

  function vota(s, n, carta) {
    if (s.fase !== 'voto') errore('Non è il momento di votare');
    const g = trova(s, n);
    if (!g.inGioco) errore('Entri dal prossimo turno');
    if (n === s.narratore) errore('Il Narratore non vota');
    if (s.voti[n] !== undefined) errore('Hai già votato');
    if (!s.tavolo.includes(carta)) errore('Quella carta non è sul tavolo');
    if ((s.giocate[n] || []).includes(carta)) errore('Non puoi votare la tua carta');
    s.voti[n] = carta;
    chiudiVoto(s);
  }

  function carteSulTurno(s) {
    return [].concat(s.cartaNarratore === null ? [] : [s.cartaNarratore], ...Object.values(s.giocate));
  }

  function prossimoTurno(s, caso = Math.random) {
    if (s.fase !== 'risultati') errore('Il turno non è ancora finito');
    s.scarti.push(...carteSulTurno(s));
    s.cartaNarratore = null;
    s.giocate = {};
    apriTurno(s, caso, s.narratore);
  }

  // Rimette in mano le carte giocate in un turno che viene annullato.
  function restituisci(s) {
    if (s.cartaNarratore !== null) {
      const narratore = s.giocatori.find((g) => g.n === s.narratore);
      if (narratore) narratore.mano.push(s.cartaNarratore);
      else s.scarti.push(s.cartaNarratore);
    }
    for (const [n, carte] of Object.entries(s.giocate)) {
      const g = s.giocatori.find((x) => x.n === Number(n));
      if (g) g.mano.push(...carte);
      else s.scarti.push(...carte);
    }
    s.cartaNarratore = null;
    s.giocate = {};
    s.tavolo = [];
    s.voti = {};
    s.indizio = '';
  }

  function rimuoviGiocatore(s, n, caso = Math.random) {
    const g = trova(s, n);
    s.giocatori = s.giocatori.filter((x) => x.n !== n);
    s.scarti.push(...g.mano);
    s.vincitori = s.vincitori.filter((x) => x !== n);
    if (s.fase === 'attesa' || s.fase === 'fine') return;

    if (s.fase === 'risultati') {
      if (s.giocatori.length < MIN_GIOCATORI) {
        s.scarti.push(...carteSulTurno(s));
        s.cartaNarratore = null;
        s.giocate = {};
        s.tavolo = [];
        s.voti = {};
        s.fase = 'attesa';
        s.inPausa = true;
      }
      return;
    }

    if (!g.inGioco) return;

    if (inGioco(s).length < MIN_GIOCATORI) {
      restituisci(s);
      s.fase = 'attesa';
      s.inPausa = true;
      // Alla ripresa il turno si rigioca: stesso Narratore, o il successivo se è uscito lui.
      s.narratore = s.narratore === n ? n : s.narratore - 1;
      return;
    }

    if (n === s.narratore) {
      if (s.cartaNarratore !== null) s.scarti.push(s.cartaNarratore);
      s.cartaNarratore = null;
      restituisci(s);
      apriTurno(s, caso, n);
      return;
    }

    const carte = s.giocate[n] || [];
    delete s.giocate[n];
    delete s.voti[n];
    s.scarti.push(...carte);
    s.tavolo = s.tavolo.filter((c) => !carte.includes(c));
    // Chi aveva votato una carta sparita vota di nuovo.
    for (const [chi, carta] of Object.entries(s.voti)) {
      if (carte.includes(carta)) delete s.voti[chi];
    }
    const daGiocare = carteDaGiocare(inGioco(s).length);
    if ((s.fase === 'indizio' || s.fase === 'scelta') && s.daGiocare !== daGiocare) {
      for (const [chi, giocate] of Object.entries(s.giocate)) trova(s, Number(chi)).mano.push(...giocate);
      s.giocate = {};
      s.daGiocare = daGiocare;
      riempiMani(s, caso);
    }
    chiudiScelta(s, caso);
    chiudiVoto(s);
  }

  // Stessi giocatori, punteggi azzerati.
  function ricomincia(s) {
    s.fase = 'attesa';
    s.inPausa = false;
    s.turno = 0;
    s.narratore = null;
    s.mazzo = [];
    s.scarti = [];
    s.indizio = '';
    s.cartaNarratore = null;
    s.giocate = {};
    s.tavolo = [];
    s.voti = {};
    s.esito = null;
    s.vincitori = [];
    s.giocatori.forEach((g) => { g.punti = 0; g.mano = []; g.inGioco = true; });
  }

  /* Ciò che tutti possono vedere. Non contiene mani né proprietari delle carte
   * prima dei risultati. */
  function vistaPubblica(s) {
    const scoperta = s.fase === 'voto' || s.fase === 'risultati' || s.fase === 'fine';
    const conEsito = s.fase === 'risultati' || s.fase === 'fine';
    return {
      fase: s.fase,
      inPausa: s.inPausa,
      turno: s.turno,
      narratore: s.narratore,
      daGiocare: s.daGiocare,
      indizio: s.fase === 'indizio' ? '' : s.indizio,
      giocatori: s.giocatori.map((g) => ({
        n: g.n,
        nome: g.nome,
        colore: g.colore,
        punti: g.punti,
        inGioco: g.inGioco,
        fatto: (s.fase === 'scelta' && (g.n === s.narratore || Boolean(s.giocate[g.n]))) ||
          (s.fase === 'voto' && s.voti[g.n] !== undefined)
      })),
      carteCoperte: s.fase === 'scelta' ? carteSulTurno(s).length : 0,
      tavolo: scoperta ? s.tavolo.slice() : [],
      esito: conEsito && s.esito ? JSON.parse(JSON.stringify(s.esito)) : null,
      vincitori: s.vincitori.slice()
    };
  }

  /* Vista di un singolo telefono: la parte pubblica più le sole carte proprie. */
  function vistaGiocatore(s, n) {
    const g = trova(s, n);
    const vista = vistaPubblica(s);
    const mie = (s.giocate[n] || []).slice();
    if (n === s.narratore && s.cartaNarratore !== null) mie.push(s.cartaNarratore);
    vista.tu = {
      n: g.n,
      nome: g.nome,
      mano: g.mano.slice(),
      giocate: mie,
      voto: s.voti[n] === undefined ? null : s.voti[n],
      inGioco: g.inGioco
    };
    return vista;
  }

  const Regole = {
    TOTALE_CARTE, MIN_GIOCATORI, MAX_GIOCATORI, TRAGUARDO, MAX_BONUS, MAX_NOME, MAX_INDIZIO, COLORI,
    dimensioneMano, carteDaGiocare, mescola, pulisci, nuovaPartita, aggiungiGiocatore, rimuoviGiocatore,
    inizia, daiIndizio, giocaCarte, calcolaPunti, vota, prossimoTurno, ricomincia, vistaPubblica, vistaGiocatore
  };

  if (typeof module === 'object' && module.exports) module.exports = Regole;
  else radice.Regole = Regole;
})(typeof self !== 'undefined' ? self : this);

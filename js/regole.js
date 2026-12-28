/* Allusia - regole del gioco.
 * Logica pura: nessun DOM, nessuna rete. Funziona nel browser e in Node.
 */
(function (radice) {
  'use strict';

  const TOTALE_CARTE = 99;
  const MIN_GIOCATORI = 3;
  const MAX_GIOCATORI = 8;
  const TRAGUARDO = 30;
  const TRAGUARDI = [30, 40, 50];
  const MAZZI = { gouache: 'Collage', maiolica: 'Maioliche' };
  const CASELLE_SPECIALI = { 30: 6, 40: 8, 50: 10 };
  const COSTO_CAMBIO = 1; // caselle
  const CARTE_PER_CAMBIO = 2;
  /* Effetto di chi termina il turno su una casella speciale. */
  const VARIANTI = {
    doppio: { sigla: '×2', colore: '#2e7d4f', nome: 'Punti doppi', testo: 'i punti del prossimo turno valgono doppio' },
    indietro: { sigla: '−5', colore: '#b3402e', nome: 'Passo del gambero', testo: 'torna indietro di 5 caselle' },
    fermo: { sigla: '‖', colore: '#5b4a87', nome: 'Salta un turno', testo: 'al prossimo turno la pedina non avanza' },
    avanti: { sigla: '+3', colore: '#1c7c8c', nome: 'Vento in poppa', testo: 'avanza di 3 caselle' },
    scambio: { sigla: '⇄', colore: '#a8641a', nome: 'Scambio', testo: 'scambia posto con chi ti precede' },
    cambio: { sigla: '↻', colore: '#8c3d6e', nome: 'Cambio in regalo', testo: 'guadagna un cambio carte' }
  };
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
      versione: 2,
      traguardo: TRAGUARDO,
      mazzoScelto: 'gouache',
      varianti: false,
      caselle: {}, // casella -> tipo di variante
      preferenze: {}, // numero giocatore -> { traguardo, stile, varianti }
      ordini: {}, // numero giocatore -> ordine delle carte nel suo schermo al voto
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
      cambiUsati: 0,
      cambiExtra: 0,
      doppio: false,
      fermo: false,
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

  // Conteggio dei voti dati in sala d'attesa.
  function conteggio(s) {
    const c = { traguardo: { 30: 0, 40: 0, 50: 0 }, stile: { gouache: 0, maiolica: 0 }, varianti: { si: 0, no: 0 } };
    for (const g of s.giocatori) {
      const p = s.preferenze[g.n] || {};
      if (p.traguardo) c.traguardo[p.traguardo] += 1;
      if (p.stile) c.stile[p.stile] += 1;
      if (p.varianti !== undefined) c.varianti[p.varianti ? 'si' : 'no'] += 1;
    }
    return c;
  }

  /* Vince la voce più votata; a parità si sorteggia (con caso = null resta la prima),
   * senza voti resta quella di partenza. */
  function scelte(s, caso = null) {
    const c = conteggio(s);
    const vince = (voti, partenza) => {
      const massimo = Math.max(...Object.values(voti));
      if (!massimo) return partenza;
      const pari = Object.keys(voti).filter((k) => voti[k] === massimo);
      return pari[caso ? Math.floor(caso() * pari.length) : 0];
    };
    return {
      traguardo: Number(vince(c.traguardo, s.traguardo)),
      stile: vince(c.stile, s.mazzoScelto),
      varianti: vince(c.varianti, s.varianti ? 'si' : 'no') === 'si'
    };
  }

  function preferisci(s, n, preferenza) {
    if (s.fase !== 'attesa' || s.inPausa) errore('Si vota prima di iniziare la partita');
    trova(s, n);
    const mia = { ...(s.preferenze[n] || {}) };
    const p = preferenza || {};
    if (TRAGUARDI.includes(p.traguardo)) mia.traguardo = p.traguardo;
    if (Object.prototype.hasOwnProperty.call(MAZZI, p.stile)) mia.stile = p.stile;
    if (typeof p.varianti === 'boolean') mia.varianti = p.varianti;
    s.preferenze[n] = mia;
  }

  // Caselle speciali sparse sul percorso, mai vicine tra loro, né alla partenza o all'arrivo.
  function spargiCaselle(traguardo, caso) {
    const libere = mescola(Array.from({ length: traguardo - 4 }, (_, i) => i + 3), caso);
    const scelteCaselle = [];
    for (const casella of libere) {
      if (scelteCaselle.length === CASELLE_SPECIALI[traguardo]) break;
      if (scelteCaselle.every((altra) => Math.abs(altra - casella) > 1)) scelteCaselle.push(casella);
    }
    const tipi = mescola(Object.keys(VARIANTI), caso);
    return Object.fromEntries(scelteCaselle.map((casella, i) => [casella, tipi[i % tipi.length]]));
  }

  const cambiRimasti = (s, g) => Math.max(0, (s.traguardo === 50 ? 3 : 2) + g.cambiExtra - g.cambiUsati);

  // Può ancora cambiare carte: non ha già giocato in questo turno.
  function puoCambiare(s, g) {
    if (!g.inGioco || (s.fase !== 'indizio' && s.fase !== 'scelta')) return false;
    if (s.fase === 'scelta' && (g.n === s.narratore || s.giocate[g.n])) return false;
    return cambiRimasti(s, g) > 0 && g.punti >= COSTO_CAMBIO;
  }

  /* Scarta due carte, torna indietro di una casella e ne pesca due nuove. */
  function cambiaCarte(s, n, carte, caso = Math.random) {
    const g = trova(s, n);
    if (!puoCambiare(s, g)) errore(g.punti < COSTO_CAMBIO ? 'Sei alla partenza: non puoi tornare indietro' : 'Adesso non puoi cambiare carte');
    if (!Array.isArray(carte) || carte.length !== CARTE_PER_CAMBIO || new Set(carte).size !== carte.length) errore('Scegli due carte diverse');
    togliDallaMano(g, carte);
    const nuove = [pesca(s, caso), pesca(s, caso)].filter((c) => c !== undefined);
    g.mano.push(...nuove);
    s.scarti.push(...carte); // dopo la pesca: non possono tornare subito
    g.punti -= COSTO_CAMBIO;
    g.cambiUsati += 1;
  }

  /* Ogni giocatore vede il tavolo in un ordine suo: in ogni posizione dello schermo
   * due giocatori hanno sempre carte diverse (un quadrato latino mescolato). */
  function assegnaOrdini(s, caso) {
    const k = s.tavolo.length;
    const posti = Array.from({ length: k }, (_, i) => i);
    const base = mescola(s.tavolo, caso);
    const posizioni = mescola(posti, caso);
    const passi = mescola(posti, caso);
    s.ordini = {};
    inGioco(s).forEach((g, i) => {
      s.ordini[g.n] = posizioni.map((p) => base[(p + passi[i % k]) % k]);
    });
  }

  function inizia(s, caso = Math.random) {
    if (s.fase !== 'attesa') errore('La partita è già iniziata');
    if (s.giocatori.length < MIN_GIOCATORI) errore('Servono almeno 3 giocatori');
    if (!s.inPausa) {
      const scelta = scelte(s, caso);
      s.traguardo = scelta.traguardo;
      s.mazzoScelto = scelta.stile;
      s.varianti = scelta.varianti;
      s.caselle = scelta.varianti ? spargiCaselle(scelta.traguardo, caso) : {};
      s.giocatori.forEach((g) => { g.punti = 0; g.mano = []; g.cambiUsati = 0; g.cambiExtra = 0; g.doppio = false; g.fermo = false; });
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
    assegnaOrdini(s, caso);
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

  // Effetto della casella speciale su cui si è fermato g. Gli spostamenti non ne attivano altre.
  function applicaCasella(s, g, casella) {
    const tipo = s.caselle[casella];
    const effetto = { n: g.n, tipo, casella };
    if (tipo === 'doppio') g.doppio = true;
    else if (tipo === 'fermo') g.fermo = true;
    else if (tipo === 'indietro') g.punti = Math.max(0, g.punti - 5);
    else if (tipo === 'avanti') g.punti += 3;
    else if (tipo === 'cambio') g.cambiExtra += 1;
    else if (tipo === 'scambio') {
      const davanti = s.giocatori.filter((x) => x.punti > g.punti).sort((a, b) => a.punti - b.punti || a.n - b.n)[0];
      if (davanti) {
        [g.punti, davanti.punti] = [davanti.punti, g.punti];
        effetto.altro = davanti.n;
      }
    }
    return effetto;
  }

  function chiudiVoto(s) {
    if (s.fase !== 'voto') return;
    if (!nonNarratori(s).every((g) => s.voti[g.n] !== undefined)) return;
    const calcolo = calcolaPunti(s.narratore, s.cartaNarratore, s.giocate, s.voti);
    const arrivi = [];
    for (const g of inGioco(s)) {
      let punti = calcolo.punti[g.n] || 0;
      if (g.fermo) {
        punti = 0;
        g.fermo = false;
      } else if (g.doppio) {
        punti *= 2;
        g.doppio = false;
      }
      calcolo.punti[g.n] = punti;
      g.punti += punti;
      if (punti > 0 && g.punti < s.traguardo && s.caselle[g.punti]) arrivi.push([g, g.punti]);
    }
    const effetti = arrivi.map(([g, casella]) => applicaCasella(s, g, casella));

    const proprietari = { [s.cartaNarratore]: s.narratore };
    for (const [n, carte] of Object.entries(s.giocate)) carte.forEach((c) => { proprietari[c] = Number(n); });
    s.esito = {
      punti: calcolo.punti,
      trovata: calcolo.trovata,
      tuttiONessuno: calcolo.tuttiONessuno,
      proprietari,
      voti: Object.assign({}, s.voti),
      cartaNarratore: s.cartaNarratore,
      effetti
    };
    s.fase = 'risultati';

    const massimo = Math.max(...s.giocatori.map((g) => g.punti));
    if (massimo >= s.traguardo) {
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
    if (s.fase === 'voto') assegnaOrdini(s, caso);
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
    s.ordini = {};
    s.giocatori.forEach((g) => { g.punti = 0; g.mano = []; g.inGioco = true; g.cambiUsati = 0; g.cambiExtra = 0; g.doppio = false; g.fermo = false; });
  }

  // Partite salvate da una versione precedente (mazzo da 100): stessi giocatori, si riparte.
  function aggiornaSalvata(s) {
    if (s.versione === 2) return s;
    const nuova = nuovaPartita();
    nuova.prossimoNumero = s.prossimoNumero;
    nuova.giocatori = s.giocatori.map((g) => ({ ...g, punti: 0, mano: [], inGioco: true, cambiUsati: 0, cambiExtra: 0, doppio: false, fermo: false }));
    return nuova;
  }

  /* Ciò che tutti possono vedere. Non contiene mani né proprietari delle carte
   * prima dei risultati. */
  function vistaPubblica(s) {
    // Durante il voto lo schermo comune non mostra il tavolo: ognuno lo vede nel proprio ordine.
    const scoperta = s.fase === 'risultati' || s.fase === 'fine';
    const libera = s.fase === 'attesa' && !s.inPausa;
    const conf = libera ? scelte(s) : { traguardo: s.traguardo, stile: s.mazzoScelto, varianti: s.varianti };
    const conEsito = s.fase === 'risultati' || s.fase === 'fine';
    return {
      fase: s.fase,
      inPausa: s.inPausa,
      turno: s.turno,
      narratore: s.narratore,
      daGiocare: s.daGiocare,
      traguardo: conf.traguardo,
      mazzoScelto: conf.stile,
      varianti: conf.varianti,
      caselle: libera ? {} : Object.assign({}, s.caselle),
      sondaggio: libera ? conteggio(s) : null,
      indizio: s.fase === 'indizio' ? '' : s.indizio,
      giocatori: s.giocatori.map((g) => ({
        n: g.n,
        nome: g.nome,
        colore: g.colore,
        punti: g.punti,
        inGioco: g.inGioco,
        doppio: g.doppio,
        fermo: g.fermo,
        fatto: (s.fase === 'scelta' && (g.n === s.narratore || Boolean(s.giocate[g.n]))) ||
          (s.fase === 'voto' && s.voti[g.n] !== undefined)
      })),
      carteCoperte: s.fase === 'scelta' || s.fase === 'voto' ? carteSulTurno(s).length : 0,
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
    if (s.fase === 'voto') {
      const ordine = (s.ordini[n] || []).filter((c) => s.tavolo.includes(c));
      vista.tavolo = ordine.length === s.tavolo.length ? ordine : s.tavolo.slice();
    }
    vista.tu = {
      preferenza: Object.assign({}, s.preferenze[n]),
      cambi: cambiRimasti(s, g),
      puoCambiare: puoCambiare(s, g),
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
    TRAGUARDI, MAZZI, VARIANTI, CASELLE_SPECIALI, COSTO_CAMBIO, CARTE_PER_CAMBIO,
    conteggio, scelte, preferisci, spargiCaselle, cambiaCarte, cambiRimasti, aggiornaSalvata,
    TOTALE_CARTE, MIN_GIOCATORI, MAX_GIOCATORI, TRAGUARDO, MAX_BONUS, MAX_NOME, MAX_INDIZIO, COLORI,
    dimensioneMano, carteDaGiocare, mescola, pulisci, nuovaPartita, aggiungiGiocatore, rimuoviGiocatore,
    inizia, daiIndizio, giocaCarte, calcolaPunti, vota, prossimoTurno, ricomincia, vistaPubblica, vistaGiocatore
  };

  if (typeof module === 'object' && module.exports) module.exports = Regole;
  else radice.Regole = Regole;
})(typeof self !== 'undefined' ? self : this);

/* Allusia - la pagina del telefono: nome, mano, indizio, scelta e voto. */
(function () {
  'use strict';
  const { el, immagine, mostraRegole, schermoAcceso } = Comune;
  const $ = (id) => document.getElementById(id);

  const parametri = new URLSearchParams(location.search);
  // ?posto=2 separa le identità quando si prova con più giocatori nello stesso browser.
  const posto = (parametri.get('posto') || '').replace(/\W/g, '').slice(0, 8);
  const suffisso = posto ? '.' + posto : '';
  let codice = Rete.normalizzaCodice(parametri.get('stanza'));

  const memoria = {};
  function leggi(chiave) {
    try { return localStorage.getItem(chiave); } catch (e) { return memoria[chiave] || null; }
  }
  function scrivi(chiave, valore) {
    try { localStorage.setItem(chiave, valore); } catch (e) { memoria[chiave] = valore; }
  }

  let segreto = leggi('allusia.segreto' + suffisso);
  if (!/^[0-9a-f]{32}$/.test(segreto || '')) {
    segreto = Rete.nuovoSegreto();
    scrivi('allusia.segreto' + suffisso, segreto);
  }
  let nome = leggi('allusia.nome' + suffisso) || '';

  // «Senza PC»: chi crea la partita la ospita nel proprio telefono.
  const CHIAVE_OSPITE = 'allusia.ospite' + suffisso;
  const puoOspitare = typeof Ospite !== 'undefined' && typeof Sala !== 'undefined';
  if (puoOspitare && parametri.has('crea')) {
    codice = Rete.codiceCasuale();
    scrivi(CHIAVE_OSPITE, codice);
    const url = new URL(location.href);
    url.searchParams.delete('crea');
    url.searchParams.set('stanza', codice);
    history.replaceState(null, '', url);
  }
  const ospito = puoOspitare && Boolean(codice) && leggi(CHIAVE_OSPITE) === codice;
  const indirizzoInvito = ospito ? Rete.indirizzoGiocatore(location.href, codice) : '';
  const paginaTelefono = (extra) => 'gioca.html' + [posto ? 'posto=' + posto : '', extra].filter(Boolean).map((p, i) => (i ? '&' : '?') + p).join('');
  let ospitata = null;
  let mappa = null;
  let daConfermare = null; // comando di chi ospita in attesa del secondo tocco

  let schermata = codice ? 'collego' : 'codice'; // codice | collego | nome | gioco | sostituito
  let vista = null;
  let selezione = [];
  let cambio = null; // carte scelte per il cambio, oppure null se non si sta cambiando
  let bozza = '';
  let errore = '';
  let inviato = false;
  let chiaveTurno = '';
  let ultimaFirma = '';
  let confermaUscita = false;
  let staUscendo = false;

  // La pagina vecchia rimasta in cache può non avere ancora la chat.
  const chat = typeof Chat !== 'undefined' && $('btnChat')
    ? Chat.crea($('btnChat'), (testo) => invia({ t: 'chat', testo })) : null;

  const cronometro = typeof Cronometro !== 'undefined' && $('timer') ? Cronometro.crea($('timer')) : null;

  // --- Rete ---------------------------------------------------------------
  let peer = null;
  let connessione = null;
  let giro = 0; // distingue gli eventi della connessione attuale da quelli vecchi
  let attesa = null;
  let tentativi = 0;
  let ultimoSegnale = 0;

  function statoRete(testo) {
    $('rete').textContent = testo;
    $('rete').hidden = !testo;
  }

  function chiudi() {
    giro += 1;
    if (peer) peer.destroy();
    peer = null;
    connessione = null;
  }

  function invia(messaggio) {
    if (connessione && connessione.open) {
      connessione.send(messaggio);
      return true;
    }
    return false;
  }

  function collega() {
    clearTimeout(attesa);
    attesa = null;
    chiudi();
    const mio = giro;
    const attuale = () => mio === giro;
    peer = new Peer();
    const scadenza = setTimeout(() => {
      if (attuale() && !(connessione && connessione.open)) riprova();
    }, 12000);
    peer.on('open', () => {
      if (!attuale()) return;
      connessione = peer.connect(Rete.idStanza(codice), { reliable: true, serialization: 'json' });
      connessione.on('open', () => {
        if (!attuale()) return;
        clearTimeout(scadenza);
        tentativi = 0;
        ultimoSegnale = Date.now();
        statoRete('');
        // Solo il segreto: chi è stato tolto dal tabellone non rientra senza volerlo.
        invia({ t: 'entra', segreto, nome: '' });
      });
      connessione.on('data', (dati) => { if (attuale()) ricevi(dati); });
      connessione.on('close', () => { if (attuale()) riprova(); });
      connessione.on('error', () => { if (attuale()) riprova(); });
    });
    peer.on('error', (e) => {
      if (!attuale()) return;
      if (e.type === 'peer-unavailable') statoRete(`La stanza ${codice} non è aperta: controlla che il tabellone (o il telefono di chi ha creato la partita) sia acceso, con la pagina aperta. Riprovo…`);
      riprova();
    });
  }

  function riprova() {
    if (ospito || attesa || schermata === 'sostituito') return;
    if ($('rete').hidden) statoRete('Collegamento perso. Riprovo…');
    tentativi += 1;
    attesa = setTimeout(collega, Math.min(1000 * tentativi, 5000));
  }

  function ricevi(dati) {
    if (!dati || typeof dati !== 'object') return;
    ultimoSegnale = Date.now();
    if (dati.t === 'pong') {
      statoRete('');
      return;
    }
    if (dati.t === 'stato') {
      // La chat si aggiorna a parte: un messaggio non deve ridisegnare la mano.
      const { chat: messaggi, timer, ...resto } = dati.vista;
      if (cronometro) cronometro.aggiorna(timer);
      vista = resto;
      Comune.usaMazzo(vista.mazzoScelto);
      if (chat) chat.aggiorna(messaggi, vista.tu.n);
      schermata = 'gioco';
      errore = '';
      inviato = false;
      const chiave = vista.turno + ':' + vista.fase;
      if (chiave !== chiaveTurno) {
        chiaveTurno = chiave;
        selezione = [];
        cambio = null;
        chiudiZoom();
        if (vista.fase === 'indizio') bozza = '';
      }
    } else if (dati.t === 'chiediNome') {
      if (cronometro) cronometro.aggiorna(null);
      if (chat) chat.nascondi();
      vista = null;
      schermata = 'nome';
      errore = dati.errore || '';
      inviato = false;
    } else if (dati.t === 'errore') {
      inviato = false;
      avviso(dati.testo);
    } else if (dati.t === 'rimosso') {
      if (cronometro) cronometro.aggiorna(null);
      if (chat) chat.nascondi();
      vista = null;
      schermata = 'nome';
      errore = staUscendo ? 'Sei uscito dalla partita. Puoi rientrare quando vuoi.' : 'Il tabellone ti ha tolto dalla partita. Puoi rientrare.';
      staUscendo = false;
      chiudiZoom();
    } else if (dati.t === 'sostituito') {
      if (cronometro) cronometro.aggiorna(null);
      if (chat) chat.nascondi();
      schermata = 'sostituito';
      chiudiZoom();
      chiudi();
      statoRete('');
    }
    disegna();
    if (mappa) mappa.aggiorna();
  }

  // --- Azioni -------------------------------------------------------------
  function mossa(messaggio) {
    if (!invia(messaggio)) {
      avviso('Non sei collegato: aspetta un attimo e riprova.');
      riprova();
      return;
    }
    inviato = true;
    disegna();
    // Se la risposta non arriva, i pulsanti tornano disponibili.
    setTimeout(() => { if (inviato) { inviato = false; disegna(); } }, 5000);
  }

  function avviso(testo) {
    const nota = el('div', { class: 'avviso', role: 'alert' }, testo);
    document.body.append(nota);
    setTimeout(() => nota.remove(), 3500);
  }

  // --- Carta ingrandita ---------------------------------------------------
  function chiudiZoom() {
    const velo = $('zoom');
    if (velo) velo.remove();
  }

  function zoom(id, azione) {
    chiudiZoom();
    const velo = el('div', { id: 'zoom', class: 'velo', onclick: (e) => { if (e.target === velo) chiudiZoom(); } },
      el('div', { class: 'zoom' },
        immagine(id),
        el('div', { class: 'riga' },
          el('button', { class: 'bottone secondario', type: 'button', 'data-azione': 'chiudi', onclick: chiudiZoom }, 'Indietro'),
          azione ? el('button', {
            class: 'bottone', type: 'button', 'data-azione': 'scegli',
            onclick: () => { chiudiZoom(); azione.fai(); }
          }, azione.testo) : null)));
    document.body.append(velo);
  }

  function griglia(carte, opzioni = {}) {
    const { azione, scelte = [], segni = () => null, classe = '' } = opzioni;
    return el('div', { class: ('griglia ' + classe).trim() }, carte.map((id, i) => el('button', {
      type: 'button',
      class: 'carta' + (scelte.includes(id) ? ' scelta' : ''),
      'data-carta': id,
      onclick: () => zoom(id, azione ? azione(id) : null)
    }, immagine(id, 'Carta ' + (i + 1)), segni(id))));
  }

  // --- Schermate ----------------------------------------------------------
  const giocatore = (n) => vista.giocatori.find((g) => g.n === n) || { nome: '—', colore: '#888' };
  const etichetta = (n) => el('span', { class: 'etichetta', stile: `--colore:${giocatore(n).colore}` }, giocatore(n).nome);
  const citazione = () => el('blockquote', { class: 'indizio' }, vista.indizio);

  function classifica() {
    const ordinati = [...vista.giocatori].sort((a, b) => b.punti - a.punti || a.n - b.n);
    return el('ul', { class: 'classifica' }, ordinati.map((g) => el('li', { class: g.n === vista.tu.n ? 'io' : '' },
      el('span', { class: 'pallino', stile: `background:${g.colore}` }, Array.from(g.nome)[0].toLocaleUpperCase('it')),
      el('span', { class: 'nome' }, g.nome),
      el('span', { class: 'stato' }, [g.doppio ? '×2 ' : '', g.fermo ? '‖ ' : '', g.fatto ? '✓' : (g.connesso ? '' : 'scollegato')].join('')),
      el('strong', null, g.punti))));
  }

  function schermataCodice() {
    const campo = el('input', {
      id: 'codiceStanza', maxlength: 4, autocomplete: 'off', autocapitalize: 'characters',
      spellcheck: 'false', placeholder: 'ABCD', 'aria-label': 'Codice stanza'
    });
    return [
      el('h2', null, 'Codice stanza'),
      el('p', null, 'Sono le 4 lettere scritte sul tabellone, o sul telefono di chi ha creato la partita.'),
      el('form', {
        onsubmit: (e) => {
          e.preventDefault();
          const scelto = Rete.normalizzaCodice(campo.value);
          if (!scelto) { avviso('Servono 4 lettere'); return; }
          const url = new URL(location.href);
          url.searchParams.set('stanza', scelto);
          location.href = url.href;
        }
      }, campo, el('button', { class: 'bottone grande', type: 'submit' }, 'Avanti')),
      puoOspitare ? senzaPC() : null
    ];
  }

  function senzaPC() {
    const mia = Rete.normalizzaCodice(leggi(CHIAVE_OSPITE));
    return el('div', { class: 'senza-pc' },
      el('h2', null, 'Senza PC'),
      el('p', null, 'Non avete un PC o una TV? Crea la partita da questo telefono: gli altri entrano con il tuo QR.'),
      mia ? el('a', { class: 'bottone grande', 'data-azione': 'riprendi', href: paginaTelefono('stanza=' + mia) }, 'Riprendi la tua partita ' + mia) : null,
      el('a', { class: 'bottone secondario grande', 'data-azione': 'crea', href: paginaTelefono('crea=1') }, mia ? 'Crea una nuova partita' : 'Crea partita da questo telefono'));
  }

  function schermataNome() {
    const campo = el('input', { id: 'nome', maxlength: Regole.MAX_NOME, autocomplete: 'nickname', placeholder: 'Il tuo nome', 'aria-label': 'Il tuo nome' });
    campo.value = nome;
    campo.addEventListener('input', () => { nome = campo.value; });
    return [
      el('h2', null, ospito ? 'La partita è pronta' : 'Entra in partita'),
      ospito ? el('p', null, 'Scrivi il tuo nome: poi compare il QR per far entrare gli altri.') : null,
      errore ? el('p', { class: 'errore' }, errore) : null,
      el('form', {
        onsubmit: (e) => {
          e.preventDefault();
          nome = Regole.pulisci(campo.value, Regole.MAX_NOME);
          if (!nome) { avviso('Scrivi il tuo nome'); return; }
          scrivi('allusia.nome' + suffisso, nome);
          mossa({ t: 'entra', segreto, nome });
        }
      }, campo, el('button', { class: 'bottone grande', type: 'submit', 'data-azione': 'entra', disabled: inviato }, 'Entra'))
    ];
  }

  // I tre voti che si danno prima di cominciare.
  function votazione() {
    const mia = vista.tu.preferenza;
    const gruppo = (titolo, chiave, voci) => el('div', { class: 'scelta-voto' },
      el('p', null, titolo),
      el('div', { class: 'riga' }, voci.map(([valore, testo, voti]) => el('button', {
        type: 'button', class: 'voce' + (mia[chiave] === valore ? ' scelta' : ''),
        'data-voto': chiave + '-' + valore, 'aria-pressed': mia[chiave] === valore ? 'true' : 'false',
        onclick: () => mossa({ t: 'preferenza', preferenza: { [chiave]: valore } })
      }, `${testo} · ${voti}`))));
    const c = vista.sondaggio;
    return el('div', { class: 'votazione' },
      gruppo('Fino a che punteggio?', 'traguardo', Regole.TRAGUARDI.map((v) => [v, String(v), c.traguardo[v]])),
      gruppo('Con quale mazzo?', 'stile', Object.entries(Regole.MAZZI).map(([v, nome]) => [v, nome, c.stile[v]])),
      gruppo('Caselle speciali?', 'varianti', [[true, 'Sì', c.varianti.si], [false, 'No', c.varianti.no]]));
  }

  const carteDaCambiare = () => [
    el('h2', null, 'Cambia 2 carte'),
    el('p', null, `Tocca le 2 carte da scartare. Se confermi torni indietro di 1 casella e ne peschi 2 nuove.`),
    griglia(vista.tu.mano, {
      scelte: cambio,
      azione: (id) => ({
        testo: cambio.includes(id) ? 'Tieni' : 'Scarto questa',
        fai: () => {
          cambio = cambio.includes(id) ? cambio.filter((c) => c !== id) : [...cambio, id].slice(-Regole.CARTE_PER_CAMBIO);
          disegna();
        }
      })
    }),
    el('div', { class: 'barra' },
      el('button', {
        class: 'bottone grande', type: 'button', 'data-azione': 'conferma-cambio',
        disabled: inviato || cambio.length !== Regole.CARTE_PER_CAMBIO,
        onclick: () => { const carte = cambio; cambio = null; mossa({ t: 'cambia', carte }); }
      }, `Cambia e torna indietro (${cambio.length}/${Regole.CARTE_PER_CAMBIO})`),
      el('button', { class: 'bottone secondario', type: 'button', 'data-azione': 'annulla-cambio', onclick: () => { cambio = null; disegna(); } }, 'Tengo le mie carte'))
  ];

  function pulsanteCambio() {
    const tu = vista.tu;
    if (!tu.cambi) return el('p', { class: 'sommesso' }, 'Hai usato tutti i cambi carte.');
    return el('button', {
      class: 'bottone secondario grande', type: 'button', 'data-azione': 'cambia', disabled: !tu.puoCambiare,
      onclick: () => { selezione = []; cambio = []; disegna(); }
    }, tu.puoCambiare ? `↻ Cambia 2 carte (−1 casella) · ne hai ${tu.cambi}` : `↻ Cambi disponibili: ${tu.cambi} (serve essere oltre la partenza)`);
  }

  const effetti = () => (vista.esito && vista.esito.effetti.length ? el('ul', { class: 'effetti' },
    vista.esito.effetti.map((e) => el('li', null, Comune.fraseEffetto(e, (n) => giocatore(n).nome, Regole)))) : null);

  function faseAttesa() {
    const capo = vista.capo === vista.tu.n;
    const abbastanza = vista.giocatori.length >= Regole.MIN_GIOCATORI;
    return [
      el('h2', null, vista.inPausa ? 'Partita in pausa' : 'Sei dentro!'),
      el('p', null, abbastanza ? 'Quando ci siete tutti si parte.' : 'Aspettiamo almeno 3 giocatori…'),
      ospito ? Mappa.invito(indirizzoInvito, codice, avviso) : null,
      classifica(),
      vista.inPausa ? null : votazione(),
      capo && abbastanza ? el('button', { class: 'bottone grande', type: 'button', 'data-azione': 'inizia', disabled: inviato, onclick: () => mossa({ t: 'inizia' }) },
        vista.inPausa ? 'Riprendi la partita' : 'Inizia la partita') : null
    ];
  }

  function faseIndizio() {
    const tu = vista.tu;
    if (cambio) return carteDaCambiare();
    if (vista.narratore !== tu.n) {
      return [
        el('h2', null, etichetta(vista.narratore), ' sta pensando all’indizio…'),
        el('p', { class: 'sommesso' }, 'Intanto guarda le tue carte.'),
        pulsanteCambio(),
        griglia(tu.mano)
      ];
    }
    if (!selezione.length) {
      return [
        el('h2', null, 'Sei il Narratore!'),
        el('p', null, 'Tocca la carta su cui vuoi dare l’indizio.'),
        pulsanteCambio(),
        griglia(tu.mano, { azione: (id) => ({ testo: 'Scelgo questa', fai: () => { selezione = [id]; disegna(); } }) })
      ];
    }
    const campo = el('input', { id: 'indizio', maxlength: Regole.MAX_INDIZIO, autocomplete: 'off', placeholder: 'Il tuo indizio', 'aria-label': 'Indizio' });
    campo.value = bozza;
    campo.addEventListener('input', () => { bozza = campo.value; });
    return [
      el('h2', null, 'Scrivi l’indizio'),
      el('div', { class: 'anteprima' }, immagine(selezione[0])),
      el('form', {
        onsubmit: (e) => {
          e.preventDefault();
          if (!campo.value.trim()) { avviso('Scrivi un indizio'); return; }
          mossa({ t: 'indizio', carta: selezione[0], testo: campo.value });
        }
      }, campo,
        el('button', { class: 'bottone grande', type: 'submit', 'data-azione': 'conferma', disabled: inviato }, 'Dai l’indizio'),
        el('button', { class: 'bottone secondario', type: 'button', onclick: () => { selezione = []; disegna(); } }, 'Cambia carta'))
    ];
  }

  function faseScelta() {
    const tu = vista.tu;
    if (vista.narratore === tu.n) {
      return [el('h2', null, 'Il tuo indizio'), citazione(), el('p', null, 'Gli altri stanno scegliendo…'), griglia(tu.giocate), classifica()];
    }
    if (tu.giocate.length) {
      return [el('h2', null, 'Carta giocata ✓'), citazione(), griglia(tu.giocate), el('p', null, 'Aspettiamo gli altri…'), classifica()];
    }
    if (cambio) return carteDaCambiare();
    const quante = vista.daGiocare;
    const commuta = (id) => () => {
      if (selezione.includes(id)) selezione = selezione.filter((c) => c !== id);
      else if (quante === 1) selezione = [id];
      else if (selezione.length < quante) selezione = [...selezione, id];
      else selezione = [selezione[1], id];
      disegna();
    };
    return [
      el('p', { class: 'turno' }, 'Indizio di ', etichetta(vista.narratore)),
      citazione(),
      el('p', null, quante === 2 ? 'Scegli due carte che gli somigliano.' : 'Scegli la carta che gli somiglia di più.'),
      pulsanteCambio(),
      griglia(tu.mano, {
        scelte: selezione,
        azione: (id) => ({ testo: selezione.includes(id) ? 'Togli' : 'Scelgo questa', fai: commuta(id) })
      }),
      el('div', { class: 'barra' },
        el('button', {
          class: 'bottone grande', type: 'button', 'data-azione': 'conferma',
          disabled: inviato || selezione.length !== quante,
          onclick: () => mossa({ t: 'gioca', carte: selezione })
        }, quante === 2 ? `Gioca le carte (${selezione.length}/2)` : 'Gioca la carta'))
    ];
  }

  function faseVoto() {
    const tu = vista.tu;
    const segni = (id) => (tu.giocate.includes(id) ? el('span', { class: 'segno' }, 'tua') : (tu.voto === id ? el('span', { class: 'segno voto' }, 'votata') : null));
    if (vista.narratore === tu.n) {
      return [el('h2', null, 'Stanno votando…'), citazione(), griglia(vista.tavolo, { segni, classe: 'al-voto' }), classifica()];
    }
    if (tu.voto !== null) {
      return [el('h2', null, 'Voto registrato ✓'), citazione(), griglia(vista.tavolo, { segni, scelte: [tu.voto], classe: 'al-voto' }), classifica()];
    }
    return [
      el('p', { class: 'turno' }, 'Qual è la carta di ', etichetta(vista.narratore), '?'),
      citazione(),
      griglia(vista.tavolo, {
        segni,
        classe: 'al-voto',
        azione: (id) => (tu.giocate.includes(id) ? null : { testo: 'Voto questa', fai: () => mossa({ t: 'voto', carta: id }) })
      })
    ];
  }

  function faseRisultati() {
    const tu = vista.tu;
    const esito = vista.esito;
    const finale = vista.fase === 'fine';
    const presente = (n) => vista.giocatori.some((g) => g.n === n);
    const guadagno = esito && esito.punti[tu.n] !== undefined ? esito.punti[tu.n] : 0;
    const vincitori = vista.vincitori.map((n) => giocatore(n).nome);
    const puoAvanzare = vista.narratore === tu.n || vista.capo === tu.n;
    return [
      finale
        ? el('h2', { class: 'vittoria' }, vista.vincitori.includes(tu.n) ? 'Hai vinto! 🎉' : !vincitori.length ? 'Partita finita!' : (vincitori.length > 1 ? 'Vincono ' : 'Vince ') + vincitori.join(' e '))
        : el('h2', null, `+${guadagno} ${guadagno === 1 ? 'punto' : 'punti'}`),
      citazione(),
      effetti(),
      !finale && puoAvanzare ? el('button', {
        class: 'bottone grande', type: 'button', 'data-azione': 'avanti', disabled: inviato,
        onclick: () => mossa({ t: 'avanti', turno: vista.turno })
      }, 'Prossimo turno') : null,
      finale && vista.capo === tu.n ? el('button', {
        class: 'bottone grande', type: 'button', 'data-azione': 'ricomincia', disabled: inviato,
        onclick: () => mossa({ t: 'ricomincia' })
      }, 'Nuova partita') : null,
      classifica(),
      esito ? el('div', { class: 'griglia risultati' }, vista.tavolo.map((id) => {
        const vera = esito.cartaNarratore === id;
        const votanti = Object.keys(esito.voti).map(Number).filter((n) => esito.voti[n] === id && presente(n));
        const proprietario = esito.proprietari[id];
        return el('figure', { class: vera ? 'vera' : '' },
          el('button', { type: 'button', class: 'carta', onclick: () => zoom(id) }, immagine(id)),
          el('figcaption', null,
            proprietario !== undefined && presente(proprietario) ? el('div', null, vera ? '★ ' : '', etichetta(proprietario)) : null,
            el('div', { class: 'voti' }, votanti.map(etichetta))));
      })) : null
    ];
  }

  function contenuto() {
    if (schermata === 'codice') return schermataCodice();
    if (schermata === 'sostituito') {
      return [
        el('h2', null, 'Aperto altrove'),
        el('p', null, 'Stai giocando da un’altra finestra con la stessa mano.'),
        el('button', { class: 'bottone grande', type: 'button', onclick: () => { schermata = 'collego'; disegna(); collega(); } }, 'Gioca da qui')
      ];
    }
    if (schermata === 'nome') return schermataNome();
    if (schermata === 'collego' || !vista) {
      return [
        el('h2', null, ospito ? 'Apro la partita…' : 'Mi collego…'),
        el('p', { class: 'sommesso' }, 'Stanza ' + codice),
        el('p', null, el('a', { class: 'bottone secondario', href: paginaTelefono() }, 'Cambia codice'))
      ];
    }
    if (!vista.tu.inGioco && vista.fase !== 'attesa' && vista.fase !== 'fine') {
      return [el('h2', null, 'Ci sei!'), el('p', null, 'Entri in gioco dal prossimo turno.'), classifica()];
    }
    if (vista.fase === 'attesa') return faseAttesa();
    if (vista.fase === 'indizio') return faseIndizio();
    if (vista.fase === 'scelta') return faseScelta();
    if (vista.fase === 'voto') return faseVoto();
    return faseRisultati();
  }

  function intestazione() {
    const io = schermata === 'gioco' && vista ? vista.giocatori.find((g) => g.n === vista.tu.n) : null;
    $('chi').replaceChildren(...(io ? [
      el('span', { class: 'pallino', stile: `background:${io.colore}` }, Array.from(io.nome)[0].toLocaleUpperCase('it')),
      el('strong', null, io.nome),
      el('span', { class: 'punti' }, io.punti + ' pt')
    ] : [el('strong', { class: 'logo' }, 'Allusia')]));
    $('codice').textContent = codice ? 'Stanza ' + codice : '';
    $('uscita').hidden = !io;
    $('uscita').textContent = confermaUscita ? 'Tocca ancora per uscire' : 'Esci dalla partita';
  }

  function disegna() {
    intestazione();
    // Si ridisegna solo se cambia qualcosa di visibile, così il campo di testo non perde il cursore.
    const scrivendo = schermata === 'gioco' && vista && vista.fase === 'indizio' && vista.narratore === vista.tu.n && !cambio && selezione.length;
    const firma = JSON.stringify(scrivendo
      ? [schermata, vista.turno, vista.tu.mano, selezione, inviato]
      : [schermata, errore, inviato, selezione, cambio, vista]);
    if (firma === ultimaFirma) return;
    ultimaFirma = firma;
    $('corpo').replaceChildren(...contenuto().filter(Boolean));
  }

  // --- Tabellone sul telefono ---------------------------------------------
  function conferma(chiave, azione) {
    if (daConfermare === chiave) {
      daConfermare = null;
      azione();
    } else {
      daConfermare = chiave;
      setTimeout(() => { if (daConfermare === chiave) { daConfermare = null; mappa.aggiorna(); } }, 4000);
    }
    mappa.aggiorna();
  }

  const comando = (chiave, testo, azione, classe = 'secondario') => el('button', {
    class: 'bottone grande ' + (daConfermare === chiave ? '' : classe), type: 'button', 'data-azione': chiave,
    onclick: () => conferma(chiave, azione)
  }, daConfermare === chiave ? 'Tocca ancora per confermare' : testo);

  function sottoIlTabellone(v) {
    const io = vista && schermata === 'gioco' ? vista.tu.n : null;
    const righe = [...v.giocatori].sort((a, b) => b.punti - a.punti || a.n - b.n).map((g) => el('li', { class: g.n === io ? 'io' : '' },
      el('span', { class: 'pallino', stile: `background:${g.colore}` }, Array.from(g.nome)[0].toLocaleUpperCase('it')),
      el('span', { class: 'nome' }, g.nome),
      el('span', { class: 'stato' }, g.connesso ? '' : 'scollegato'),
      el('strong', { class: 'punti' }, g.punti),
      ospito && g.n !== io ? el('button', {
        class: 'togli' + (daConfermare === 'togli-' + g.n ? ' attivo' : ''), type: 'button', title: 'Togli dalla partita',
        'data-azione': 'togli-' + g.n, onclick: () => conferma('togli-' + g.n, () => ospitata.rimuovi(g.n))
      }, daConfermare === 'togli-' + g.n ? 'Togliere?' : '×') : null));
    const speciali = Object.keys(v.caselle).length ? el('ul', { class: 'legenda' }, Object.values(Regole.VARIANTI).map((x) =>
      el('li', null, el('span', { class: 'sigla', stile: `background:${x.colore}` }, x.sigla), ' ', x.testo))) : null;
    return [
      el('ul', { class: 'classifica' }, righe),
      speciali,
      ...(ospito ? [
        Mappa.invito(indirizzoInvito, codice, avviso),
        comando('azzera', 'Azzera i punti e ricomincia', () => ospitata.ricomincia()),
        comando('chiudi-partita', 'Chiudi la partita', () => {
          ospitata.chiudi();
          try { localStorage.removeItem(CHIAVE_OSPITE); } catch (e) { delete memoria[CHIAVE_OSPITE]; }
          location.href = paginaTelefono();
        })
      ] : [])
    ];
  }

  if (typeof Mappa !== 'undefined' && typeof Tabellone !== 'undefined' && $('btnTabellone')) {
    mappa = Mappa.crea($('btnTabellone'), {
      vista: () => (ospito ? ospitata && ospitata.vista() : (schermata === 'gioco' ? vista : null)),
      extra: sottoIlTabellone
    });
  }

  $('btnRegole').addEventListener('click', mostraRegole);
  $('uscita').addEventListener('click', () => {
    if (!confermaUscita) {
      confermaUscita = true;
      intestazione();
      setTimeout(() => { confermaUscita = false; intestazione(); }, 3000);
      return;
    }
    confermaUscita = false;
    staUscendo = true;
    mossa({ t: 'esci' });
  });

  disegna();
  if (ospito) {
    ospitata = Ospite.avvia({
      codice,
      leggi,
      scrivi,
      collegato: (interna) => {
        connessione = interna;
        invia({ t: 'entra', segreto, nome: '' });
      },
      scollegato: () => {
        connessione = null;
        vista = null;
        schermata = 'collego';
        if (chat) chat.nascondi();
        if (cronometro) cronometro.aggiorna(null);
        disegna();
      },
      ricevi,
      cambia: () => { if (mappa) mappa.aggiorna(); },
      rete: statoRete
    });
  } else if (codice) {
    collega();
    setInterval(() => {
      if (schermata === 'sostituito' || !connessione || !connessione.open) return;
      if (Date.now() - ultimoSegnale > 15000) riprova();
      else invia({ t: 'ping' });
    }, 4000);
    // Telefono sbloccato o rete tornata: si verifica subito il collegamento.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || schermata === 'sostituito') return;
      if (!connessione || !connessione.open) { tentativi = 0; collega(); return; }
      const prima = Date.now();
      invia({ t: 'ping' });
      setTimeout(() => { if (ultimoSegnale < prima && schermata !== 'sostituito') collega(); }, 3000);
    });
    window.addEventListener('online', () => { if (schermata !== 'sostituito') collega(); });
  }
  schermoAcceso();
})();

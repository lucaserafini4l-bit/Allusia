/* Allusia - schermo principale: apre la stanza, mostra QR, tabellone, tavolo e risultati.
 * Non mostra mai le mani dei giocatori. */
(function () {
  'use strict';
  const { el, immagine, svgQR, mostraRegole, schermoAcceso } = Comune;
  const $ = (id) => document.getElementById(id);

  const parametri = new URLSearchParams(location.search);

  function leggi(chiave) {
    try { return localStorage.getItem(chiave); } catch (e) { return null; }
  }
  function scrivi(chiave, valore) {
    try { localStorage.setItem(chiave, valore); } catch (e) { /* memoria non disponibile */ }
  }

  // Codice chiesto nell'indirizzo, altrimenti l'ultima stanza aperta, altrimenti uno nuovo.
  const codice = Rete.normalizzaCodice(parametri.get('stanza')) ||
    Rete.normalizzaCodice(leggi('allusia.ultima')) || Rete.codiceCasuale();
  const CHIAVE = 'allusia.sala.' + codice;

  function partitaSalvata() {
    try {
      const dati = JSON.parse(leggi(CHIAVE));
      return dati && dati.versione === 1 && dati.stanza === codice ? dati : null;
    } catch (e) {
      return null;
    }
  }

  const sala = new Sala({
    stanza: codice,
    salvata: partitaSalvata(),
    salva: (dati) => scrivi(CHIAVE, JSON.stringify(dati)),
    cambia: () => disegna()
  });
  scrivi('allusia.ultima', codice);

  const indirizzoPagina = new URL(location.href);
  indirizzoPagina.searchParams.set('stanza', codice);
  history.replaceState(null, '', indirizzoPagina);
  const indirizzo = Rete.indirizzoGiocatore(location.href, codice);

  $('codice').textContent = codice;
  const tabellone = Tabellone.crea($('plancia'));
  const chat = typeof Chat !== 'undefined' && $('btnChat') ? Chat.crea($('btnChat')) : null;
  const cronometro = typeof Cronometro !== 'undefined' && $('timer') ? Cronometro.crea($('timer')) : null;
  let daConfermare = null; // azione distruttiva in attesa del secondo tocco
  let timerConferma = null;

  function conferma(chiave, azione) {
    if (daConfermare === chiave) {
      daConfermare = null;
      clearTimeout(timerConferma);
      azione();
      return;
    }
    daConfermare = chiave;
    clearTimeout(timerConferma);
    timerConferma = setTimeout(() => { daConfermare = null; disegna(); }, 4000);
    disegna();
  }

  function prova(azione) {
    try {
      azione();
    } catch (e) {
      console.error(e);
      avviso(e.message);
    }
  }

  function avviso(testo) {
    const nota = el('div', { class: 'avviso', role: 'status' }, testo);
    document.body.append(nota);
    setTimeout(() => nota.remove(), 3500);
  }

  const nomeDi = (v, n) => (v.giocatori.find((g) => g.n === n) || { nome: '—' }).nome;
  const colore = (v, n) => (v.giocatori.find((g) => g.n === n) || { colore: '#888' }).colore;
  const etichetta = (v, n) => el('span', { class: 'etichetta', stile: `--colore:${colore(v, n)}` }, nomeDi(v, n));

  function ingrandisci(id) {
    const velo = el('div', { class: 'velo ingrandita', onclick: () => velo.remove() }, immagine(id));
    document.body.append(velo);
  }

  function elencoGiocatori(v) {
    if (!v.giocatori.length) return el('p', { class: 'sommesso' }, 'Ancora nessuno: inquadrate il QR.');
    const ordinati = v.fase === 'attesa' ? v.giocatori : [...v.giocatori].sort((a, b) => b.punti - a.punti || a.n - b.n);
    return el('ul', { class: 'giocatori' }, ordinati.map((g) => {
      const chiave = 'togli-' + g.n;
      let stato = '';
      if (!g.connesso) stato = 'scollegato';
      else if (!g.inGioco) stato = 'entra al prossimo turno';
      else if (g.n === v.narratore && v.fase !== 'attesa' && v.fase !== 'fine') stato = 'Narratore';
      else if (g.fatto) stato = v.fase === 'voto' ? 'ha votato ✓' : 'ha giocato ✓';
      else if (v.fase === 'scelta' || v.fase === 'voto') stato = '…';
      return el('li', { class: g.connesso ? '' : 'assente' },
        el('span', { class: 'pallino', stile: `background:${g.colore}` }, Array.from(g.nome)[0].toLocaleUpperCase('it')),
        el('span', { class: 'nome' }, g.nome),
        el('span', { class: 'stato' }, stato),
        el('strong', { class: 'punti' }, g.punti),
        el('button', {
          class: 'togli' + (daConfermare === chiave ? ' attivo' : ''),
          type: 'button',
          title: 'Togli dalla partita',
          onclick: () => conferma(chiave, () => prova(() => sala.rimuovi(g.n)))
        }, daConfermare === chiave ? 'Togliere?' : '×'));
    }));
  }

  function riquadroQR(piccolo) {
    const qr = el('div', { class: 'qr' });
    qr.innerHTML = svgQR(indirizzo, qrcode);
    return el('div', { class: 'invito' + (piccolo ? ' piccolo' : '') },
      qr,
      el('div', null,
        el('p', null, piccolo ? 'Per entrare o rientrare' : 'Inquadrate il QR col telefono'),
        el('p', { class: 'codice' }, codice),
        piccolo ? null : el('p', { class: 'indirizzo' }, indirizzo),
        piccolo ? null : el('div', { class: 'riga' },
          el('a', {
            class: 'bottone secondario', target: '_blank', rel: 'noopener',
            href: 'https://wa.me/?text=' + encodeURIComponent(Rete.invito(indirizzo, codice))
          }, 'Invita su WhatsApp'),
          el('button', {
            class: 'bottone secondario', type: 'button',
            onclick: () => navigator.clipboard.writeText(Rete.invito(indirizzo, codice))
              .then(() => avviso('Invito copiato'), () => avviso('Copia non riuscita'))
          }, 'Copia invito'))));
  }

  function tavolo(v) {
    const esito = v.esito;
    return el('div', { class: 'tavolo quante-' + v.tavolo.length }, v.tavolo.map((id, i) => {
      const lettera = String.fromCharCode(65 + i);
      const vera = esito && esito.cartaNarratore === id;
      const presente = (n) => v.giocatori.some((g) => g.n === n);
      const votanti = esito ? Object.keys(esito.voti).map(Number).filter((n) => esito.voti[n] === id && presente(n)) : [];
      return el('figure', { class: vera ? 'vera' : '' },
        el('button', { type: 'button', class: 'carta', onclick: () => ingrandisci(id) },
          immagine(id, 'Carta ' + lettera),
          el('span', { class: 'lettera' }, lettera)),
        esito && esito.proprietari[id] !== undefined ? el('figcaption', null,
          el('div', null, vera ? '★ ' : '', presente(esito.proprietari[id]) ? etichetta(v, esito.proprietari[id]) : null),
          el('div', { class: 'voti' }, votanti.length ? votanti.map((n) => etichetta(v, n)) : el('span', { class: 'sommesso' }, 'nessun voto'))) : null);
    }));
  }

  function riepilogo(v) {
    const e = v.esito;
    if (!e) return null;
    let frase = 'Qualcuno l’ha trovata: punti al Narratore!';
    if (e.tuttiONessuno) frase = e.trovata.length ? 'L’hanno trovata tutti: indizio troppo facile.' : 'Non l’ha trovata nessuno: indizio troppo difficile.';
    return el('div', { class: 'riepilogo' },
      el('p', null, frase),
      el('p', { class: 'guadagni' }, Object.entries(e.punti)
        .filter(([n]) => v.giocatori.some((g) => g.n === Number(n)))
        .map(([n, p]) => el('span', { class: 'etichetta', stile: `--colore:${colore(v, Number(n))}` }, `${nomeDi(v, Number(n))} +${p}`))));
  }

  function riepilogoVoti(v) {
    if (!v.sondaggio) return null;
    const riga = (titolo, voci) => el('p', null, el('strong', null, titolo + ': '), voci.join(' · '));
    return el('div', { class: 'votazione' },
      el('p', { class: 'sommesso' }, 'Si vota dal telefono. A parità si sorteggia.'),
      riga('Traguardo', Regole.TRAGUARDI.map((t) => `${t} (${v.sondaggio.traguardo[t]})`)),
      riga('Mazzo', Object.entries(Regole.MAZZI).map(([k, nome]) => `${nome} (${v.sondaggio.stile[k]})`)),
      riga('Caselle speciali', [`Sì (${v.sondaggio.varianti.si})`, `No (${v.sondaggio.varianti.no})`]));
  }

  const legenda = (v) => (Object.keys(v.caselle).length ? el('ul', { class: 'legenda' },
    Object.values(Regole.VARIANTI).map((x) => el('li', null, el('span', { class: 'sigla', stile: `background:${x.colore}` }, x.sigla), ' ', x.testo))) : null);

  const indizio = (v) => el('blockquote', { class: 'indizio' }, v.indizio);

  function contenuto(v) {
    const narratore = nomeDi(v, v.narratore);
    if (v.fase === 'attesa') {
      const pochi = v.giocatori.length < Regole.MIN_GIOCATORI;
      return [
        el('h2', null, v.inPausa ? 'Partita in pausa' : 'Entrate in partita'),
        v.giocatori.length ? null : el('p', null, el('a', { class: 'bottone secondario', 'data-azione': 'senza-pc', href: 'gioca.html?crea=1' }, '📱 Senza PC? Crea la partita da un telefono')),
        riquadroQR(false),
        elencoGiocatori(v),
        riepilogoVoti(v),
        el('button', { class: 'bottone grande', type: 'button', 'data-azione': 'inizia', disabled: pochi, onclick: () => prova(() => sala.inizia()) },
          v.inPausa ? 'Riprendi la partita' : 'Inizia la partita'),
        pochi ? el('p', { class: 'sommesso' }, 'Servono almeno 3 giocatori.') : null
      ];
    }
    if (v.fase === 'indizio') {
      return [
        el('p', { class: 'turno' }, 'Turno ' + v.turno),
        el('h2', null, etichetta(v, v.narratore), ' è il Narratore'),
        el('p', null, 'Sceglie una carta e scrive l’indizio…'),
        elencoGiocatori(v),
        riquadroQR(true)
      ];
    }
    if (v.fase === 'scelta') {
      return [
        el('p', { class: 'turno' }, `Turno ${v.turno} · indizio di ${narratore}`),
        indizio(v),
        el('p', null, v.daGiocare === 2 ? 'Giocate due carte a testa.' : 'Giocate la carta più adatta.'),
        el('div', { class: 'coperte' }, Array.from({ length: v.carteCoperte }, () => el('span', { class: 'dorso' }))),
        elencoGiocatori(v)
      ];
    }
    if (v.fase === 'voto') {
      return [
        el('p', { class: 'turno' }, `Turno ${v.turno} · qual è la carta di ${narratore}?`),
        indizio(v),
        el('div', { class: 'coperte' }, Array.from({ length: v.carteCoperte }, () => el('span', { class: 'dorso' }))),
        el('p', { class: 'sommesso' }, 'Guardate le carte sul telefono (ognuno le ha in ordine diverso) e votate in segreto.'),
        elencoGiocatori(v)
      ];
    }
    const finale = v.fase === 'fine';
    const vincitori = v.vincitori.map((n) => nomeDi(v, n));
    return [
      finale ? el('h2', { class: 'vittoria' }, !vincitori.length ? 'Partita finita!' : vincitori.length > 1 ? 'Vincono ' + vincitori.join(' e ') + '!' : 'Vince ' + vincitori[0] + '!')
        : el('p', { class: 'turno' }, `Turno ${v.turno} · risultati`),
      indizio(v),
      riepilogo(v),
      v.esito && v.esito.effetti.length ? el('ul', { class: 'effetti' }, v.esito.effetti.map((x) => el('li', null, Comune.fraseEffetto(x, (n) => nomeDi(v, n), Regole)))) : null,
      finale
        ? el('button', { class: 'bottone grande', type: 'button', 'data-azione': 'ricomincia', onclick: () => prova(() => sala.ricomincia()) }, 'Nuova partita')
        : el('button', { class: 'bottone grande', type: 'button', 'data-azione': 'avanti', onclick: () => prova(() => sala.prossimoTurno()) }, 'Prossimo turno'),
      tavolo(v),
      elencoGiocatori(v)
    ];
  }

  function disegna() {
    const v = sala.vista();
    document.body.dataset.fase = v.fase;
    Comune.usaMazzo(v.mazzoScelto);
    tabellone.aggiorna(v.giocatori, { mazzo: v.mazzoScelto, traguardo: v.traguardo, caselle: v.caselle });
    if (chat) chat.aggiorna(v.chat);
    if (cronometro) cronometro.aggiorna(v.timer);
    $('pannello').replaceChildren(...[...contenuto(v), legenda(v)].filter(Boolean));
    $('btnAzzera').textContent = daConfermare === 'azzera' ? 'Confermi?' : 'Azzera punti';
    $('btnStanza').textContent = daConfermare === 'stanza' ? 'Confermi?' : 'Nuova stanza';
  }

  $('btnRegole').addEventListener('click', mostraRegole);
  $('btnIntero').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  });
  $('btnAzzera').addEventListener('click', () => conferma('azzera', () => prova(() => sala.ricomincia())));
  $('btnStanza').addEventListener('click', () => conferma('stanza', () => {
    let nuovo = Rete.codiceCasuale();
    while (nuovo === codice) nuovo = Rete.codiceCasuale();
    scrivi('allusia.ultima', nuovo);
    try { localStorage.removeItem(CHIAVE); } catch (e) { /* niente da rimuovere */ }
    const url = new URL(location.href);
    url.searchParams.set('stanza', nuovo);
    location.href = url.href;
  }));

  // --- Rete ---------------------------------------------------------------
  let peer = null;
  let attesaRete = null;

  function statoRete(testo, ok) {
    $('rete').textContent = testo;
    $('rete').classList.toggle('ok', Boolean(ok));
  }

  function riprova(ms) {
    if (attesaRete) return;
    attesaRete = setTimeout(() => {
      attesaRete = null;
      if (!peer || peer.destroyed) apriRete();
      else if (peer.disconnected) peer.reconnect();
    }, ms);
  }

  function apriRete() {
    peer = new Peer(Rete.idStanza(codice));
    peer.on('open', () => statoRete('Stanza aperta', true));
    peer.on('connection', (connessione) => {
      connessione.on('data', (dati) => sala.ricevi(connessione, dati));
      connessione.on('close', () => sala.scollega(connessione));
      connessione.on('error', () => sala.scollega(connessione));
    });
    peer.on('disconnected', () => {
      statoRete('Ricollego…');
      riprova(2000);
    });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') {
        statoRete('Codice ancora occupato: chiudi le altre finestre di questa stanza. Riprovo…');
        peer.destroy();
        riprova(3000);
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        statoRete('Rete assente. Riprovo…');
        riprova(3000);
      } else {
        console.warn(e.type, e);
      }
    });
  }

  window.addEventListener('pagehide', () => { if (peer) peer.destroy(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) riprova(300); });
  setInterval(() => sala.controlla(), 3000);

  disegna();
  apriRete();
  schermoAcceso();
})();

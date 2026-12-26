/* Allusia - piccoli aiuti per le pagine: elementi, QR, carte, regole. */
(function (radice) {
  'use strict';

  /* el('button', { class: 'x', onclick: fn }, 'testo', altroElemento)
   * I testi diventano sempre nodi di testo: nomi e indizi non sono mai interpretati come HTML. */
  function el(tag, attributi, ...figli) {
    const nodo = document.createElement(tag);
    for (const [chiave, valore] of Object.entries(attributi || {})) {
      if (valore === null || valore === undefined || valore === false) continue;
      if (chiave.startsWith('on')) nodo.addEventListener(chiave.slice(2), valore);
      else if (chiave === 'class') nodo.className = valore;
      else if (chiave === 'stile') nodo.style.cssText = valore;
      else nodo.setAttribute(chiave, valore === true ? '' : valore);
    }
    for (const figlio of figli.flat()) {
      if (figlio === null || figlio === undefined || figlio === false) continue;
      nodo.append(figlio instanceof Node ? figlio : document.createTextNode(String(figlio)));
    }
    return nodo;
  }

  const percorsoCarta = (id) => `assets/cards/${String(id).padStart(3, '0')}.webp`;

  function immagine(id, etichetta) {
    return el('img', { src: percorsoCarta(id), alt: etichetta || 'Carta', width: 600, height: 900, decoding: 'async' });
  }

  // QR generato nel browser con la libreria in vendor/, senza servizi esterni.
  function svgQR(testo, qrcode) {
    const qr = qrcode(0, 'M');
    qr.addData(testo);
    qr.make();
    const lato = qr.getModuleCount();
    let tracciato = '';
    for (let riga = 0; riga < lato; riga++) {
      for (let colonna = 0; colonna < lato; colonna++) {
        if (qr.isDark(riga, colonna)) tracciato += `M${colonna + 4} ${riga + 4}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lato + 8} ${lato + 8}" shape-rendering="crispEdges">` +
      `<rect width="100%" height="100%" fill="#ffffff"/><path d="${tracciato}" fill="#101a3a"/></svg>`;
  }

  const REGOLE = [
    ['Occorrente', ['Uno schermo (PC, tablet o TV) con il tabellone e un telefono per ogni giocatore. Da 3 a 8 giocatori, 6 carte a testa (7 se si è in 3).']],
    ['Il turno', [
      'Il Narratore sceglie una carta dalla sua mano e scrive un indizio: una parola, una frase, un ricordo, un verso di canzone.',
      'Gli altri giocano la carta che somiglia di più all’indizio (in 3 giocatori, due carte a testa).',
      'Le carte vengono mescolate e scoperte. Tutti tranne il Narratore votano in segreto quella che pensano sia la sua. La propria non si può votare.'
    ]],
    ['I punti', [
      'Se la trovano tutti, o non la trova nessuno: Narratore 0 punti, tutti gli altri 2.',
      'Altrimenti: 3 punti al Narratore e 3 a chi ha indovinato.',
      'In più, chi non è Narratore prende 1 punto per ogni voto alle proprie carte (massimo 3).'
    ]],
    ['La fine', ['Si ripesca e il ruolo di Narratore passa al giocatore successivo. Vince chi arriva a 30 punti; a parità di punteggio vincono insieme.']],
    ['Consiglio', ['L’indizio migliore non è né troppo facile né impossibile: punta a farti capire da qualcuno, ma non da tutti.']]
  ];

  function corpoRegole() {
    return REGOLE.map(([titolo, righe]) => el('section', null,
      el('h3', null, titolo),
      righe.length > 1 ? el('ul', null, righe.map((r) => el('li', null, r))) : el('p', null, righe[0])));
  }

  function mostraRegole() {
    const chiudi = () => velo.remove();
    const velo = el('div', { class: 'velo', onclick: (e) => { if (e.target === velo) chiudi(); } },
      el('div', { class: 'foglio regole', role: 'dialog', 'aria-label': 'Regole' },
        el('h2', null, 'Come si gioca'),
        corpoRegole(),
        el('button', { class: 'bottone', type: 'button', onclick: chiudi }, 'Chiudi')));
    document.body.append(velo);
  }

  // Tiene acceso lo schermo finché la pagina è visibile (dove il browser lo permette).
  function schermoAcceso() {
    let blocco = null;
    async function chiedi() {
      try {
        if (navigator.wakeLock && document.visibilityState === 'visible') blocco = await navigator.wakeLock.request('screen');
      } catch (e) {
        blocco = null;
      }
    }
    document.addEventListener('visibilitychange', chiedi);
    document.addEventListener('click', () => { if (!blocco || blocco.released) chiedi(); });
    chiedi();
  }

  radice.Comune = { el, percorsoCarta, immagine, svgQR, REGOLE, corpoRegole, mostraRegole, schermoAcceso };
})(typeof self !== 'undefined' ? self : this);

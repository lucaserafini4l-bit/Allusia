/* Allusia - i due tabelloni (Collage e Maioliche): 50 caselle a serpentina, arrivo a 30, 40 o 50.
 * La pittura è un'immagine; numeri, arrivo, caselle speciali e pedine sono disegnati qui sopra. */
(function (radice) {
  'use strict';

  const LARGHEZZA = 420;
  const ALTEZZA = 280;
  const ALTEZZA_STAMPA = 297; // sotto il dipinto, la fascia con le regole
  const immagineDi = (mazzo) => `assets/tabelloni/${mazzo}.webp`;
  const IMMAGINE = immagineDi('maiolica');
  const Regole = typeof module === 'object' && module.exports ? require('./regole.js') : radice.Regole;

  // Centri delle caselle dipinte: si parte in basso a sinistra, si arriva in alto a destra.
  const CENTRI = [
    [30, 254], [72.1, 251.1], [109, 250], [145.9, 250.8], [182.8, 253], [219.7, 255.7], [256.6, 257.6], [293.5, 257.8],
    [330.4, 256.2], [367.3, 253.4], [383.1, 224.6], [352.7, 210.3], [315.8, 212.8], [278.9, 213.5], [242, 212], [205.1, 209.1],
    [168.3, 206.5], [131.3, 205.5], [94.4, 206.8], [57.6, 209.5], [35.9, 184.8], [62.4, 164.6], [99.3, 162], [136.2, 161],
    [173.2, 162.2], [210, 165], [246.8, 167.8], [283.8, 169], [320.7, 168], [357.6, 165.4], [384.1, 145.2], [362.4, 120.5],
    [325.6, 123.2], [288.7, 124.5], [251.7, 123.5], [214.9, 120.9], [178, 118], [141.1, 116.5], [104.2, 117.2], [67.3, 119.7],
    [36.9, 105.4], [52.7, 76.6], [89.6, 73.8], [126.5, 72.2], [163.4, 72.4], [200.3, 74.3], [237.2, 77], [274.1, 79.2],
    [311, 80], [347.9, 78.9], [390, 76]
  ];
  const ULTIMA = CENTRI.length - 1;
  const MISURE = { casella: 12, estremo: 17, cifra: 7, grande: 10, pedina: 5 };
  const raggio = (casella, traguardo = ULTIMA) =>
    MISURE[casella === 0 || casella === traguardo || casella === ULTIMA ? 'estremo' : 'casella'];

  function centro(casella) {
    const [x, y] = CENTRI[Math.max(0, Math.min(ULTIMA, casella))];
    return { x, y };
  }

  const f = (v) => Math.round(v * 100) / 100;

  // Cifre "a pennello", in un riquadro 6 x 10: niente caratteri di sistema.
  const CIFRE = [
    'M3 0C1 0 .3 2.2 .3 5S1 10 3 10 5.7 7.8 5.7 5 5 0 3 0Z',
    'M1.2 2.3C2.3 1.8 3.1 1 3.7 0L3.5 10',
    'M.7 2.6C.9 .9 2 0 3.1 0C4.6 0 5.5 1 5.5 2.6C5.5 4.2 4.3 5.4 2.9 6.8L.6 10L5.8 9.8',
    'M.8 1.4C1.5 .4 2.3 0 3.1 0C4.5 0 5.3 .9 5.3 2.3C5.3 3.9 4.1 4.7 2.4 4.8C4.4 4.8 5.6 5.8 5.6 7.3C5.6 8.9 4.4 10 2.9 10C1.9 10 1 9.6 .4 8.7',
    'M4.4 10L4.5 0L.3 7L6 6.9',
    'M5.2 0L1.4 .1L1 4.6C1.7 4.1 2.4 3.9 3.1 3.9C4.6 3.9 5.6 5.1 5.6 6.8C5.6 8.7 4.4 10 2.8 10C1.8 10 1 9.6 .5 8.9',
    'M4.8 .4C2.4 1.4 .6 3.9 .6 6.7C.6 8.7 1.7 10 3.1 10C4.6 10 5.6 8.8 5.6 7.1C5.6 5.5 4.6 4.5 3.3 4.5C2 4.5 1.1 5.2 .8 6.2',
    'M.5 .2L5.6 0C3.9 2.8 2.7 6 2.4 10',
    'M3 4.7C1.6 4.5 .8 3.6 .8 2.4S1.8 0 3 0 5.2 1 5.2 2.4 4.4 4.5 3 4.7C1.4 4.9 .4 6 .4 7.4S1.5 10 3 10 5.6 8.9 5.6 7.4 4.6 4.9 3 4.7Z',
    'M5.2 3.8C4.9 4.8 4 5.5 2.7 5.5C1.4 5.5 .4 4.5 .4 2.9S1.4 0 2.9 0 5.4 1.3 5.4 3.3C5.4 6.1 3.6 8.6 1.2 9.6'
  ];

  const COBALTO = '#1c2f6b';
  const SMALTO = '#f7f0dd';

  function numero(casella, traguardo, mazzo) {
    const grande = casella === 0 || casella === traguardo;
    const alto = grande ? MISURE.grande : MISURE.cifra;
    const scala = alto / 10;
    const cifre = String(casella);
    const largo = (cifre.length * 7.6 - 1.6) * scala;
    const c = centro(casella);
    const x = c.x - largo / 2;
    const y = c.y - raggio(casella, traguardo) * (grande ? 0.25 : 0.2) - alto / 2;
    const colore = casella === 0 || (mazzo === 'gouache' && grande) ? SMALTO : COBALTO;
    const tratti = [...cifre].map((cifra, i) =>
      `<path transform="translate(${f(x + i * 7.6 * scala)} ${f(y)}) scale(${scala})" d="${CIFRE[Number(cifra)]}" stroke-width="${f(1.55 / scala)}"/>`
    ).join('');
    return `<g class="casella" data-n="${casella}" fill="none" stroke="${colore}" stroke-linecap="round" stroke-linejoin="round">${tratti}</g>`;
  }

  // Con un traguardo più corto l'arrivo si dipinge sulla sua casella...
  function arrivo(traguardo, mazzo) {
    const c = centro(traguardo);
    return `<circle class="arrivo" cx="${c.x}" cy="${c.y}" r="${MISURE.estremo}" fill="${mazzo === 'gouache' ? '#d98a2b' : '#e3a82f'}" stroke="${COBALTO}" stroke-width="1.6"/>`;
  }

  // ...e le caselle che restano oltre si spengono.
  function spenta(casella) {
    const c = centro(casella);
    return `<circle class="spenta" cx="${c.x}" cy="${c.y}" r="${f(raggio(casella, -1) + 0.6)}" fill="#3d4257" fill-opacity="0.62"/>`;
  }

  // Casella speciale: un anello colorato e la sua sigla in un bollino.
  function speciale(casella, tipo) {
    const v = Regole.VARIANTI[tipo];
    const c = centro(casella);
    const r = raggio(casella);
    const x = f(c.x + r * 0.72);
    const y = f(c.y - r * 0.72);
    const b = f(r * 0.46);
    return `<g class="speciale" data-casella="${casella}"><circle cx="${c.x}" cy="${c.y}" r="${f(r - 1)}" fill="none" stroke="${v.colore}" stroke-width="2.4"/>` +
      `<circle cx="${x}" cy="${y}" r="${b}" fill="${v.colore}" stroke="#fff" stroke-width="0.8"/>` +
      `<text x="${x}" y="${f(y + b * 0.38)}" font-family="system-ui, sans-serif" font-size="${f(b * 1.1)}" font-weight="bold" fill="#fff" text-anchor="middle">${v.sigla}</text></g>`;
  }

  const REGOLE_STAMPA = [
    'Il Narratore sceglie una carta e scrive un indizio; gli altri giocano la più adatta (in 3: due a testa). Si vota in segreto, mai la propria.',
    'Tutti o nessuno trovano la carta del Narratore: Narratore 0, altri 2. Altrimenti 3 al Narratore e 3 a chi indovina.',
    'In più +1 per ogni voto alle tue carte (massimo 3). Da 3 a 8 giocatori, si arriva a 30, 40 o 50.'
  ];

  /* immagine: indirizzo (o data URI) della pittura; per la stampa va incorporata nel file. */
  function svg({ stampa = false, mazzo = 'maiolica', traguardo = 30, caselle = {}, immagine = immagineDi(mazzo) } = {}) {
    const alto = stampa ? ALTEZZA_STAMPA : ALTEZZA;
    const pezzi = [];
    pezzi.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGHEZZA} ${alto}"${stampa ? ' width="420mm" height="297mm"' : ''} role="img" aria-label="Tabellone di Allusia, caselle da 0 a ${traguardo}">`);
    if (stampa) pezzi.push(`<rect width="${LARGHEZZA}" height="${alto}" fill="${SMALTO}"/>`);
    pezzi.push(`<image href="${immagine}" width="${LARGHEZZA}" height="${ALTEZZA}" preserveAspectRatio="none"/>`);
    if (traguardo < ULTIMA) pezzi.push(arrivo(traguardo, mazzo));
    CENTRI.forEach((_, k) => pezzi.push(numero(k, traguardo, mazzo)));
    for (let k = traguardo + 1; k <= ULTIMA; k++) pezzi.push(spenta(k));
    for (const [casella, tipo] of Object.entries(caselle)) pezzi.push(speciale(Number(casella), tipo));
    if (stampa) {
      REGOLE_STAMPA.forEach((riga, i) => pezzi.push(
        `<text x="${LARGHEZZA / 2}" y="${f(ALTEZZA + 5 + i * 5.2)}" font-family="Georgia, 'Times New Roman', serif" font-size="4.3" fill="${COBALTO}" text-anchor="middle">${riga}</text>`));
    }
    pezzi.push('<g class="pedine"></g></svg>');
    return pezzi.join('');
  }

  // Posto di una pedina: nella parte bassa della casella, sotto il numero.
  function scostamento(indice, quanti) {
    const basso = 6.6;
    if (quanti <= 1) return { x: 0, y: basso };
    const perRiga = Math.min(4, quanti);
    const righeInTutto = Math.ceil(quanti / 4);
    const riga = Math.floor(indice / 4);
    const inRiga = riga === righeInTutto - 1 ? quanti - 4 * riga : perRiga;
    return {
      x: (indice % 4 - (inRiga - 1) / 2) * 10.6,
      y: basso + (riga - (righeInTutto - 1) / 2) * 11
    };
  }

  const NS = 'http://www.w3.org/2000/svg';

  /* Inserisce il tabellone nel contenitore e restituisce un oggetto che muove le pedine.
   * conf: { mazzo, traguardo, caselle }; quando cambia si ridisegna la pittura. */
  function crea(contenitore) {
    let traguardo = 30;
    let firma = '';
    let strato = null;
    const pedine = new Map(); // numero -> { nodo, iniziale, cerchio, casella, meta }
    let timer = null;

    function prepara(conf) {
      const nuova = JSON.stringify([conf.mazzo, conf.traguardo, conf.caselle]);
      if (nuova === firma) return;
      firma = nuova;
      traguardo = conf.traguardo;
      contenitore.innerHTML = svg(conf);
      strato = contenitore.querySelector('.pedine');
      pedine.clear();
    }
    prepara({ mazzo: 'gouache', traguardo: 30, caselle: {} });

    function disponi() {
      const perCasella = new Map();
      [...pedine.entries()].sort((a, b) => a[0] - b[0]).forEach(([, p]) => {
        if (!perCasella.has(p.casella)) perCasella.set(p.casella, []);
        perCasella.get(p.casella).push(p);
      });
      for (const [casella, gruppo] of perCasella) {
        const c = centro(casella);
        gruppo.forEach((p, i) => {
          const s = scostamento(i, gruppo.length);
          p.nodo.style.transform = `translate(${f(c.x + s.x)}px, ${f(c.y + s.y)}px)`;
        });
      }
    }

    // Una casella alla volta, avanti o indietro.
    function passo() {
      let mosso = false;
      for (const p of pedine.values()) {
        if (p.casella !== p.meta) { p.casella += p.casella < p.meta ? 1 : -1; mosso = true; }
      }
      disponi();
      timer = mosso ? setTimeout(passo, 260) : null;
    }

    function aggiorna(giocatori, conf = { mazzo: 'gouache', traguardo: 30, caselle: {} }) {
      prepara(conf);
      const presenti = new Set(giocatori.map((g) => g.n));
      for (const [n, p] of pedine) {
        if (!presenti.has(n)) { p.nodo.remove(); pedine.delete(n); }
      }
      for (const g of giocatori) {
        const meta = Math.max(0, Math.min(traguardo, g.punti));
        let p = pedine.get(g.n);
        if (!p) {
          const nodo = document.createElementNS(NS, 'g');
          nodo.setAttribute('class', 'pedina');
          const cerchio = document.createElementNS(NS, 'circle');
          cerchio.setAttribute('r', String(MISURE.pedina));
          cerchio.setAttribute('stroke', '#101a3a');
          cerchio.setAttribute('stroke-width', '1.3');
          const iniziale = document.createElementNS(NS, 'text');
          iniziale.setAttribute('text-anchor', 'middle');
          iniziale.setAttribute('y', String(f(MISURE.pedina * 0.47)));
          iniziale.setAttribute('font-size', String(f(MISURE.pedina * 1.33)));
          iniziale.setAttribute('font-weight', 'bold');
          iniziale.setAttribute('fill', '#101a3a');
          nodo.append(cerchio, iniziale);
          strato.append(nodo);
          p = { nodo, cerchio, iniziale, casella: meta, meta };
          pedine.set(g.n, p);
        }
        p.cerchio.setAttribute('fill', g.colore);
        p.iniziale.textContent = (Array.from(g.nome)[0] || '?').toLocaleUpperCase('it');
        p.meta = meta;
        if (meta === 0 && !giocatori.some((x) => x.punti > 0)) p.casella = 0; // nuova partita: subito al via
      }
      disponi();
      if (!timer) timer = setTimeout(passo, 500);
    }

    return { aggiorna };
  }

  const Tabellone = { LARGHEZZA, ALTEZZA, ALTEZZA_STAMPA, IMMAGINE, immagineDi, CENTRI, MISURE, raggio, centro, svg, crea };

  if (typeof module === 'object' && module.exports) module.exports = Tabellone;
  else radice.Tabellone = Tabellone;
})(typeof self !== 'undefined' ? self : this);

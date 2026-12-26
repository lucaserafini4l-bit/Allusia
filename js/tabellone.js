/* Allusia - il tabellone: un pannello di maiolica dipinta con un percorso a serpentina da 0 a 30.
 * La pittura è un'immagine; numeri e pedine sono disegnati qui sopra, nelle stesse posizioni
 * sullo schermo e in assets/tabellone.svg (A3). */
(function (radice) {
  'use strict';

  const LARGHEZZA = 420;
  const ALTEZZA = 280;
  const ALTEZZA_STAMPA = 297; // sotto il dipinto, la fascia con le regole
  const IMMAGINE = 'assets/tabellone-maiolica.webp';

  // Centri delle 31 caselle dipinte: si parte in basso a sinistra, si arriva in alto a destra.
  const CENTRI = [
    [34, 240], [80.7, 234.5], [119.1, 233], [157.5, 235.4], [195.7, 240.2], [233.9, 244.9], [272.3, 247], [310.7, 245.3],
    [348.9, 240.7], [383.2, 226.3], [390.1, 190.1], [363, 165.1], [324.9, 168.2], [286.5, 171], [248.1, 169.2], [210, 164],
    [171.9, 158.8], [133.5, 157], [95.1, 159.9], [57, 162.9], [29.9, 137.9], [36.8, 101.7], [71.1, 87.3], [109.3, 82.7],
    [147.7, 81], [186.1, 83.1], [224.3, 87.8], [262.5, 92.6], [300.9, 95], [339.3, 93.6], [386, 88]
  ];
  const raggio = (casella) => (casella === 0 || casella === 30 ? 24 : 15.5);

  function centro(casella) {
    const [x, y] = CENTRI[Math.max(0, Math.min(CENTRI.length - 1, casella))];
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

  function numero(casella) {
    const grande = raggio(casella) > 20;
    const alto = grande ? 13 : 9;
    const scala = alto / 10;
    const cifre = String(casella);
    const largo = (cifre.length * 7.6 - 1.6) * scala;
    const c = centro(casella);
    const x = c.x - largo / 2;
    const y = c.y - (grande ? 6 : 3) - alto / 2;
    const colore = casella === 0 ? SMALTO : COBALTO;
    const tratti = [...cifre].map((cifra, i) =>
      `<path transform="translate(${f(x + i * 7.6 * scala)} ${f(y)}) scale(${scala})" d="${CIFRE[Number(cifra)]}" stroke-width="${f(1.55 / scala)}"/>`
    ).join('');
    return `<g class="casella" data-n="${casella}" fill="none" stroke="${colore}" stroke-linecap="round" stroke-linejoin="round">${tratti}</g>`;
  }

  const REGOLE_STAMPA = [
    'Il Narratore sceglie una carta e scrive un indizio; gli altri giocano la più adatta (in 3: due a testa). Si vota in segreto, mai la propria.',
    'Tutti o nessuno trovano la carta del Narratore: Narratore 0, altri 2. Altrimenti 3 al Narratore e 3 a chi indovina.',
    'In più +1 per ogni voto alle tue carte (massimo 3). Da 3 a 8 giocatori, si arriva a 30.'
  ];

  /* immagine: indirizzo (o data URI) della pittura; per la stampa va incorporata nel file. */
  function svg({ stampa = false, immagine = IMMAGINE } = {}) {
    const alto = stampa ? ALTEZZA_STAMPA : ALTEZZA;
    const pezzi = [];
    pezzi.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGHEZZA} ${alto}"${stampa ? ' width="420mm" height="297mm"' : ''} role="img" aria-label="Tabellone di Allusia, caselle da 0 a 30">`);
    if (stampa) pezzi.push(`<rect width="${LARGHEZZA}" height="${alto}" fill="${SMALTO}"/>`);
    pezzi.push(`<image href="${immagine}" width="${LARGHEZZA}" height="${ALTEZZA}" preserveAspectRatio="none"/>`);
    CENTRI.forEach((_, k) => pezzi.push(numero(k)));
    if (stampa) {
      REGOLE_STAMPA.forEach((riga, i) => pezzi.push(
        `<text x="${LARGHEZZA / 2}" y="${f(ALTEZZA + 5 + i * 5.2)}" font-family="Georgia, 'Times New Roman', serif" font-size="4.3" fill="${COBALTO}" text-anchor="middle">${riga}</text>`));
    }
    pezzi.push('<g class="pedine"></g></svg>');
    return pezzi.join('');
  }

  // Posto di una pedina: nella parte bassa della casella, sotto il numero.
  function scostamento(indice, quanti) {
    if (quanti <= 1) return { x: 0, y: 8.5 };
    const perRiga = Math.min(4, quanti);
    const righe = Math.ceil(quanti / 4);
    const riga = Math.floor(indice / 4);
    const inRiga = riga === righe - 1 ? quanti - 4 * riga : perRiga;
    return {
      x: (indice % 4 - (inRiga - 1) / 2) * 12,
      y: 8.5 + (riga - (righe - 1) / 2) * 12.5
    };
  }

  const NS = 'http://www.w3.org/2000/svg';

  /* Inserisce il tabellone nel contenitore e restituisce un oggetto che muove le pedine. */
  function crea(contenitore) {
    contenitore.innerHTML = svg();
    const strato = contenitore.querySelector('.pedine');
    const pedine = new Map(); // numero -> { nodo, iniziale, cerchio, casella, meta }
    let timer = null;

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

    function passo() {
      let mosso = false;
      for (const p of pedine.values()) {
        if (p.casella < p.meta) { p.casella += 1; mosso = true; }
      }
      disponi();
      timer = mosso ? setTimeout(passo, 260) : null;
    }

    function aggiorna(giocatori) {
      const presenti = new Set(giocatori.map((g) => g.n));
      for (const [n, p] of pedine) {
        if (!presenti.has(n)) { p.nodo.remove(); pedine.delete(n); }
      }
      for (const g of giocatori) {
        const meta = Math.min(30, g.punti);
        let p = pedine.get(g.n);
        if (!p) {
          const nodo = document.createElementNS(NS, 'g');
          nodo.setAttribute('class', 'pedina');
          const cerchio = document.createElementNS(NS, 'circle');
          cerchio.setAttribute('r', '6.4');
          cerchio.setAttribute('stroke', '#101a3a');
          cerchio.setAttribute('stroke-width', '1.3');
          const iniziale = document.createElementNS(NS, 'text');
          iniziale.setAttribute('text-anchor', 'middle');
          iniziale.setAttribute('y', '3');
          iniziale.setAttribute('font-size', '8.5');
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
        if (p.casella > meta) p.casella = meta; // nuova partita: si torna indietro di colpo
      }
      disponi();
      if (!timer) timer = setTimeout(passo, 500);
    }

    return { aggiorna };
  }

  const Tabellone = { LARGHEZZA, ALTEZZA, ALTEZZA_STAMPA, IMMAGINE, CENTRI, raggio, centro, svg, crea };

  if (typeof module === 'object' && module.exports) module.exports = Tabellone;
  else radice.Tabellone = Tabellone;
})(typeof self !== 'undefined' ? self : this);

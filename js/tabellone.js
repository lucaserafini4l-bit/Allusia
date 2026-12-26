/* Allusia - il tabellone: percorso a serpentina da 0 a 30.
 * La stessa grafica è usata sullo schermo e in assets/tabellone.svg (A3). */
(function (radice) {
  'use strict';

  const LARGHEZZA = 420;
  const ALTEZZA = 297;
  const COLONNE = 7;
  const SINISTRA = 15;
  const ALTO = 48;
  const PASSO_X = 390 / COLONNE;
  const PASSO_Y = 240 / 7;

  // Quattro righe piene collegate da tre caselle di raccordo: 7+1+7+1+7+1+7 = 31.
  const CELLE = (() => {
    const celle = [];
    for (let riga = 0; riga < 7; riga++) {
      if (riga % 2 === 0) {
        const versoDestra = riga % 4 === 0;
        for (let i = 0; i < COLONNE; i++) celle.push({ colonna: versoDestra ? i : COLONNE - 1 - i, riga });
      } else {
        celle.push({ colonna: riga % 4 === 1 ? COLONNE - 1 : 0, riga });
      }
    }
    return celle;
  })();

  function centro(casella) {
    const k = Math.max(0, Math.min(CELLE.length - 1, casella));
    const { colonna, riga } = CELLE[k];
    return { x: SINISTRA + PASSO_X * (colonna + 0.5), y: ALTO + PASSO_Y * (6 - riga + 0.5) };
  }

  const f = (v) => Math.round(v * 100) / 100;

  function stella(x, y, r, colore, opacita = 1) {
    const punti = [];
    for (let i = 0; i < 10; i++) {
      const raggio = i % 2 === 0 ? r : r * 0.45;
      const angolo = -Math.PI / 2 + (i * Math.PI) / 5;
      punti.push(f(x + raggio * Math.cos(angolo)) + ',' + f(y + raggio * Math.sin(angolo)));
    }
    return `<polygon points="${punti.join(' ')}" fill="${colore}" opacity="${opacita}"/>`;
  }

  function testo(x, y, contenuto, dimensione, colore, extra = '') {
    return `<text x="${f(x)}" y="${f(y)}" font-family="Georgia, 'Times New Roman', serif" font-size="${dimensione}" fill="${colore}" text-anchor="middle" ${extra}>${contenuto}</text>`;
  }

  function svg({ stampa = false } = {}) {
    const pezzi = [];
    pezzi.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGHEZZA} ${ALTEZZA}"${stampa ? ' width="420mm" height="297mm"' : ''} role="img" aria-label="Tabellone di Allusia, caselle da 0 a 30">`);
    pezzi.push('<defs><linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e1533"/><stop offset="1" stop-color="#22356b"/></linearGradient></defs>');
    pezzi.push(`<rect width="${LARGHEZZA}" height="${ALTEZZA}" rx="8" fill="url(#cielo)"/>`);

    // Cielo: stelle sparse (posizioni fisse) e luna.
    const stelle = [[22, 16, 2.2], [48, 30, 1.3], [95, 12, 1.6], [130, 34, 1.1], [290, 14, 1.4], [318, 33, 2], [352, 12, 1.2], [398, 36, 1.7], [272, 30, 0.9], [150, 14, 0.9]];
    stelle.forEach(([x, y, r]) => pezzi.push(stella(x, y, r, '#f6d58a', 0.9)));
    pezzi.push('<circle cx="380" cy="21" r="13" fill="#f6e7c8"/><circle cx="386" cy="17" r="11" fill="#121b3d"/>');

    pezzi.push(testo(LARGHEZZA / 2, 28, 'Allusia', 27, '#f6e7c8', 'font-style="italic" letter-spacing="1.5"'));
    pezzi.push(testo(LARGHEZZA / 2, 40, 'da 3 a 8 giocatori · si arriva a 30', 7.5, '#c9d2f0'));

    // Sentiero che unisce le caselle.
    const sentiero = CELLE.map((_, k) => { const c = centro(k); return `${k ? 'L' : 'M'}${f(c.x)} ${f(c.y)}`; }).join(' ');
    pezzi.push(`<path d="${sentiero}" fill="none" stroke="#d9a05b" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>`);
    pezzi.push(`<path d="${sentiero}" fill="none" stroke="#f6e7c8" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.7"/>`);

    const tinte = ['#f6e7c8', '#eec27c', '#f1d3a6', '#e59a76'];
    CELLE.forEach((_, k) => {
      const c = centro(k);
      const l = PASSO_X - 6;
      const a = PASSO_Y - 5;
      const traguardo = k === 30;
      const via = k === 0;
      const riempimento = traguardo ? '#f2b134' : via ? '#7fc0a8' : tinte[k % tinte.length];
      pezzi.push(`<rect x="${f(c.x - l / 2)}" y="${f(c.y - a / 2)}" width="${f(l)}" height="${f(a)}" rx="7" fill="${riempimento}" stroke="#101a3a" stroke-width="1.2"/>`);
      pezzi.push(testo(c.x - l / 2 + 8, c.y - a / 2 + 9, String(k), 8, '#101a3a', 'font-weight="bold"'));
      if (via) pezzi.push(testo(c.x + 7, c.y - a / 2 + 9, 'VIA', 8.5, '#101a3a', 'font-weight="bold"'));
      if (traguardo) pezzi.push(stella(c.x + 4, c.y + 2, 10, '#fff6dd'));
      if (k % 5 === 0 && !via && !traguardo) pezzi.push(stella(c.x + l / 2 - 7, c.y - a / 2 + 7, 3.4, '#22356b', 0.8));
    });

    // Spazi liberi accanto ai raccordi: regole nella versione da stampa, decorazioni sullo schermo.
    const fasce = [
      { riga: 5, x: SINISTRA + PASSO_X * 3, righe: ['1. Il Narratore sceglie una carta e scrive un indizio.', '2. Gli altri giocano la carta più adatta (in 3: due a testa).'] },
      { riga: 3, x: SINISTRA + PASSO_X * 4, righe: ['3. Carte mescolate e scoperte: si vota in segreto.', 'Il Narratore non vota; la propria carta non si vota.'] },
      { riga: 1, x: SINISTRA + PASSO_X * 3, righe: ['Tutti o nessuno trovano: Narratore 0, altri 2. Se no: 3 al Narratore e a chi indovina.', 'In più +1 per ogni voto alle tue carte (massimo 3).'] }
    ];
    fasce.forEach(({ riga, x, righe }, i) => {
      const y = ALTO + PASSO_Y * (6 - riga + 0.5);
      if (stampa) {
        righe.forEach((r, j) => pezzi.push(testo(x, y - 2 + j * 9, r, 6.6, '#f6e7c8')));
      } else {
        const onda = (dy, colore) => `<path d="M${f(x - 90)} ${f(y + dy)} q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0" fill="none" stroke="${colore}" stroke-width="1.6" opacity="0.45"/>`;
        pezzi.push(onda(-3, '#7fa0e8'), onda(5, '#e59a76'));
        pezzi.push(stella(x - 110, y - 6 + i * 3, 3, '#f6d58a', 0.8), stella(x + 108, y + 4 - i * 2, 2.2, '#f6d58a', 0.7));
      }
    });

    pezzi.push('<g class="pedine"></g></svg>');
    return pezzi.join('');
  }

  // Posto di una pedina quando più giocatori stanno sulla stessa casella.
  function scostamento(indice, quanti) {
    if (quanti <= 1) return { x: 0, y: 2 };
    const perRiga = Math.min(4, quanti);
    const righe = Math.ceil(quanti / 4);
    const riga = Math.floor(indice / 4);
    const inRiga = riga === righe - 1 ? quanti - 4 * riga : perRiga;
    return {
      x: (indice % 4 - (inRiga - 1) / 2) * 12,
      y: 2 + (riga - (righe - 1) / 2) * 12.5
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

  const Tabellone = { LARGHEZZA, ALTEZZA, CELLE, centro, svg, crea };

  if (typeof module === 'object' && module.exports) module.exports = Tabellone;
  else radice.Tabellone = Tabellone;
})(typeof self !== 'undefined' ? self : this);

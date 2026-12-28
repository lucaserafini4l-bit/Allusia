/* Allusia - il tabellone sul telefono, in un pannello sopra la pagina,
 * e il riquadro d'invito per chi ospita la partita. */
(function (radice) {
  'use strict';

  /* bottone: il pulsante in testata. vista() -> ciò che si vede (o null);
   * extra(vista) -> nodi da aggiungere sotto il tabellone. */
  function crea(bottone, { vista, extra }) {
    const { el } = radice.Comune;
    let velo = null;
    let sotto = null;
    let tabellone = null;

    function chiudi() {
      if (velo) velo.remove();
      velo = null;
      sotto = null;
      tabellone = null;
    }

    function apri() {
      const plancia = el('div', { class: 'mappa-plancia', onclick: () => plancia.classList.toggle('grande') });
      sotto = el('div', null);
      velo = el('div', { class: 'mappa', role: 'dialog', 'aria-label': 'Tabellone' },
        el('div', { class: 'mappa-testa' }, el('strong', null, 'Tabellone'),
          el('button', { class: 'voce', type: 'button', 'data-azione': 'mappa-chiudi', onclick: chiudi }, 'Chiudi')),
        plancia,
        el('p', { class: 'sommesso' }, 'Tocca il tabellone per ingrandirlo.'),
        sotto);
      document.body.append(velo);
      tabellone = radice.Tabellone.crea(plancia);
      aggiorna();
    }

    function aggiorna() {
      const v = vista();
      bottone.hidden = !v;
      if (!velo) return;
      if (!v) { chiudi(); return; }
      tabellone.aggiorna(v.giocatori, { mazzo: v.mazzoScelto, traguardo: v.traguardo, caselle: v.caselle });
      sotto.replaceChildren(...extra(v).filter(Boolean));
    }

    bottone.addEventListener('click', () => (velo ? chiudi() : apri()));
    return { aggiorna, chiudi };
  }

  // QR, codice e tasti per invitare gli altri dal telefono di chi ospita.
  function invito(indirizzo, codice, avviso) {
    const { el, svgQR } = radice.Comune;
    const qr = el('div', { class: 'qr' });
    qr.innerHTML = svgQR(indirizzo, radice.qrcode);
    const testo = radice.Rete.invito(indirizzo, codice);
    return el('div', { class: 'invito-telefono' },
      el('p', null, 'Gli altri inquadrano questo QR'),
      qr,
      el('p', { class: 'codice-grande' }, codice),
      el('div', { class: 'riga' },
        el('a', { class: 'bottone secondario', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(testo) }, 'Invita su WhatsApp'),
        el('button', {
          class: 'bottone secondario', type: 'button', 'data-azione': 'copia',
          onclick: () => navigator.clipboard.writeText(testo).then(() => avviso('Invito copiato'), () => avviso('Copia non riuscita'))
        }, 'Copia invito')),
      el('p', { class: 'sommesso' }, 'La partita vive su questo telefono: tieni aperta questa pagina e, dopo aver mandato l’invito, torna subito qui.'));
  }

  radice.Mappa = { crea, invito };
})(typeof self !== 'undefined' ? self : this);

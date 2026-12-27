/* Allusia - la chat di stanza, uguale su telefoni e tabellone.
 * Vive fuori dal corpo della pagina: ridisegnare il gioco non cancella ciò che si sta scrivendo. */
(function (radice) {
  'use strict';

  const MAX_TESTO = 200;

  /* bottone: il pulsante in testata. invia(testo) -> true se spedito; assente sul tabellone (sola lettura). */
  function crea(bottone, invia) {
    const { el } = radice.Comune;
    let messaggi = [];
    let io = null;
    let visto = null; // ultimo messaggio letto; null finché non arriva la prima lista
    let pannello = null;
    let elenco = null;

    const ultimo = () => (messaggi.length ? messaggi[messaggi.length - 1].id : 0);

    function etichettaBottone() {
      const nuovi = pannello ? 0 : messaggi.filter((m) => m.id > visto && m.n !== io).length;
      bottone.textContent = nuovi ? `💬 ${nuovi}` : '💬 Chat';
      bottone.classList.toggle('nuovi', nuovi > 0);
    }

    function riga(m) {
      return el('li', { class: m.n === io ? 'mio' : '' },
        el('strong', { stile: `color:${m.colore}` }, m.nome), ' ', el('span', null, m.testo));
    }

    function riempi() {
      elenco.replaceChildren(...(messaggi.length ? messaggi.map(riga) : [el('li', { class: 'vuota' }, 'Ancora nessun messaggio.')]));
      elenco.scrollTop = elenco.scrollHeight;
      visto = ultimo();
    }

    function chiudi() {
      if (pannello) pannello.remove();
      pannello = null;
      elenco = null;
      etichettaBottone();
    }

    function apri() {
      elenco = el('ul', { class: 'chat-elenco', 'aria-live': 'polite' });
      let modulo = null;
      if (invia) {
        const campo = el('input', { id: 'chatTesto', maxlength: MAX_TESTO, autocomplete: 'off', enterkeyhint: 'send', placeholder: 'Scrivi un messaggio', 'aria-label': 'Messaggio' });
        modulo = el('form', {
          onsubmit: (e) => {
            e.preventDefault();
            const testo = campo.value.trim();
            if (testo && invia(testo)) campo.value = '';
          }
        }, campo, el('button', { class: 'bottone', type: 'submit', 'data-azione': 'chat-invia' }, 'Invia'));
      }
      pannello = el('aside', { class: 'chat', role: 'dialog', 'aria-label': 'Chat' },
        el('div', { class: 'chat-testa' }, el('strong', null, 'Chat'),
          el('button', { class: 'voce', type: 'button', 'data-azione': 'chat-chiudi', onclick: chiudi }, 'Chiudi')),
        elenco, modulo);
      document.body.append(pannello);
      riempi();
      etichettaBottone();
    }

    // Anteprima di pochi secondi quando arriva un messaggio e la chat è chiusa.
    function anteprima(m) {
      const nota = el('div', { class: 'chat-anteprima', role: 'status' }, riga(m));
      document.body.append(nota);
      setTimeout(() => nota.remove(), 4000);
    }

    function nascondi() {
      chiudi();
      bottone.hidden = true;
    }

    function aggiorna(lista, mioNumero = null) {
      if (!Array.isArray(lista)) { nascondi(); return; }
      const prima = ultimo();
      const primaVolta = visto === null;
      io = mioNumero;
      messaggi = lista;
      bottone.hidden = false;
      // Al collegamento la cronologia è già "letta": niente raffica di avvisi.
      if (primaVolta || ultimo() < visto) visto = ultimo();
      if (ultimo() !== prima) {
        if (pannello) riempi();
        else if (!primaVolta && ultimo() > prima && messaggi[messaggi.length - 1].n !== io) anteprima(messaggi[messaggi.length - 1]);
      }
      etichettaBottone();
    }

    bottone.addEventListener('click', () => (pannello ? chiudi() : apri()));
    return { aggiorna, nascondi };
  }

  radice.Chat = { MAX_TESTO, crea };
})(typeof self !== 'undefined' ? self : this);

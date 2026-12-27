/* Allusia - conto alla rovescia di fase. È solo un promemoria: allo scadere non muove nulla. */
(function (radice) {
  'use strict';

  function crea(nodo) {
    let chiave = '';
    let fine = 0;
    let giro = null;

    function mostra() {
      const secondi = Math.max(0, Math.ceil((fine - Date.now()) / 1000));
      nodo.textContent = secondi ? `⏱ ${secondi}` : '⏱ Tempo!';
      nodo.classList.toggle('scaduto', secondi === 0);
      nodo.classList.toggle('quasi', secondi > 0 && secondi <= 10);
      if (!secondi) ferma();
    }

    function ferma() {
      clearInterval(giro);
      giro = null;
    }

    /* dati: { chiave, resta } dallo schermo, oppure niente per nasconderlo.
     * Si usa il tempo che resta, non un orario: gli orologi dei telefoni non coincidono. */
    function aggiorna(dati) {
      if (!dati) {
        ferma();
        chiave = '';
        nodo.hidden = true;
        return;
      }
      nodo.hidden = false;
      // Messaggi successivi della stessa fase non fanno saltare i secondi.
      if (dati.chiave !== chiave) {
        chiave = dati.chiave;
        fine = Date.now() + dati.resta;
        ferma();
        giro = setInterval(mostra, 250);
      }
      mostra();
    }

    return { aggiorna };
  }

  radice.Cronometro = { crea };
})(typeof self !== 'undefined' ? self : this);

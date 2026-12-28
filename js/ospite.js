/* Allusia - «senza PC»: la sala gira nel telefono di chi crea la partita.
 * Gli altri telefoni si collegano come sempre; il giocatore di questo telefono parla
 * con la sala attraverso una connessione interna e, come tutti, riceve solo le sue carte. */
(function (radice) {
  'use strict';

  const copia = (messaggio) => JSON.parse(JSON.stringify(messaggio));

  /* leggi/scrivi: la memoria del telefono.
   * collegato(connessione): la sala è aperta; scollegato(): non lo è più.
   * ricevi(dati): messaggi per questo giocatore; cambia(): è cambiato qualcosa;
   * rete(testo): avviso sul collegamento, '' se va tutto bene. */
  function avvia({ codice, leggi, scrivi, collegato, scollegato, ricevi, cambia, rete }) {
    const CHIAVE = 'allusia.sala.' + codice;
    let sala = null;
    let interna = null;
    let peer = null;
    let attesa = null;
    let chiusa = false;

    function salvata() {
      try {
        const dati = JSON.parse(leggi(CHIAVE));
        return dati && dati.versione === 1 && dati.stanza === codice ? dati : null;
      } catch (e) {
        return null;
      }
    }

    // I messaggi passano copiati e in differita, come in rete.
    function connessioneInterna(mia) {
      let viva = true;
      const versoTelefono = {
        send(messaggio) {
          const dati = copia(messaggio);
          setTimeout(() => { if (viva) ricevi(dati); }, 0);
        },
        close() {}
      };
      const versoSala = {
        get open() { return viva; },
        send(messaggio) {
          const dati = copia(messaggio);
          setTimeout(() => { if (viva) mia.ricevi(versoTelefono, dati); }, 0);
        }
      };
      return { versoTelefono, versoSala, chiudi: () => { viva = false; } };
    }

    // La sala si apre solo quando il codice è nostro: due schede non si sovrascrivono.
    function apriSala() {
      if (sala) return;
      sala = new radice.Sala({
        stanza: codice,
        salvata: salvata(),
        salva: (dati) => scrivi(CHIAVE, JSON.stringify(dati)),
        cambia: () => cambia()
      });
      interna = connessioneInterna(sala);
      collegato(interna.versoSala);
      cambia();
    }

    // Un'altra scheda ha la stanza: si molla tutto e si rileggerà ciò che ha salvato lei.
    function chiudiSala() {
      if (!sala) return;
      interna.chiudi();
      sala = null;
      interna = null;
      scollegato();
      cambia();
    }

    function riprova(ms) {
      if (attesa || chiusa) return;
      attesa = setTimeout(() => {
        attesa = null;
        if (!peer || peer.destroyed) apri();
        else if (peer.disconnected) peer.reconnect();
      }, ms);
    }

    function apri() {
      if (chiusa) return;
      const mio = new Peer(radice.Rete.idStanza(codice));
      peer = mio;
      mio.on('open', () => {
        if (mio !== peer) return;
        rete('');
        apriSala();
      });
      mio.on('connection', (connessione) => {
        connessione.on('data', (dati) => { if (sala) sala.ricevi(connessione, dati); });
        connessione.on('close', () => { if (sala) sala.scollega(connessione); });
        connessione.on('error', () => { if (sala) sala.scollega(connessione); });
      });
      mio.on('disconnected', () => {
        if (mio !== peer || chiusa) return;
        rete('Ricollego… intanto gli altri non possono entrare.');
        riprova(2000);
      });
      mio.on('error', (e) => {
        if (mio !== peer) return;
        if (e.type === 'unavailable-id') {
          rete('Questa partita è già aperta in un’altra scheda: chiudila. Riprovo…');
          chiudiSala();
          mio.destroy();
          riprova(3000);
        } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
          rete('Rete assente. Riprovo…');
          riprova(3000);
        } else {
          console.warn(e.type, e);
        }
      });
    }

    function sveglia() {
      if (chiusa) return;
      if (!peer || peer.destroyed) apri();
      else if (peer.disconnected) peer.reconnect();
    }

    const battito = setInterval(() => {
      if (!sala) return;
      // Il giocatore di questo telefono non usa la rete: è presente finché la pagina gira.
      const voce = sala.connessioni.get(interna.versoTelefono);
      if (voce) voce.visto = sala.ora();
      sala.controlla();
    }, 3000);

    window.addEventListener('pagehide', () => { if (peer) peer.destroy(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) riprova(300); });
    window.addEventListener('online', sveglia);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sveglia(); });
    apri();

    return {
      vista: () => (sala ? sala.vista() : null),
      rimuovi: (n) => { if (sala) sala.rimuovi(n); },
      ricomincia: () => { if (sala) sala.ricomincia(); },
      // Fine dell'ospitalità: la partita salvata si cancella.
      chiudi() {
        chiusa = true;
        clearTimeout(attesa);
        clearInterval(battito);
        if (interna) interna.chiudi();
        sala = null;
        if (peer) peer.destroy();
        try { localStorage.removeItem(CHIAVE); } catch (e) { /* niente da rimuovere */ }
      }
    };
  }

  radice.Ospite = { avvia };
})(typeof self !== 'undefined' ? self : this);

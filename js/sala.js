/* Allusia - la sala gestita dallo schermo (host).
 * Tiene lo stato, riceve le mosse dai telefoni e manda a ciascuno solo la sua vista.
 * Non conosce PeerJS: una "connessione" è un oggetto con send() e close(). */
(function (radice) {
  'use strict';

  const Regole = typeof module === 'object' && module.exports ? require('./regole.js') : radice.Regole;

  const SILENZIO_MASSIMO = 16000;

  const TEMPO_FASE = 30000; // ms per indizio, scelta e voto
  const FASI_A_TEMPO = ['indizio', 'scelta', 'voto'];
  const CHAT_MASSIMI = 50; // messaggi conservati
  const CHAT_TESTO = 200;
  const CHAT_PAUSA = 700; // ms tra due messaggi dello stesso giocatore

  function manda(connessione, messaggio) {
    try {
      connessione.send(messaggio);
    } catch (e) {
      /* connessione già chiusa: ci penserà il ricollegamento */
    }
  }

  class Sala {
    constructor({ stanza, salvata = null, caso = Math.random, ora = Date.now, salva = () => {}, cambia = () => {} }) {
      this.stanza = stanza;
      this.caso = caso;
      this.ora = ora;
      this.salva = salva;
      this.cambia = cambia;
      this.stato = salvata ? Regole.aggiornaSalvata(salvata.stato) : Regole.nuovaPartita();
      this.segreti = salvata ? salvata.segreti : {}; // segreto del telefono -> numero giocatore
      this.connessioni = new Map(); // connessione -> { n, visto, muta }
      this.chat = salvata && Array.isArray(salvata.chat) ? salvata.chat : [];
      this.ultimoScritto = new Map(); // numero giocatore -> istante
      this.scadenza = { chiave: '', fine: 0 };
    }

    serializza() {
      return { versione: 1, stanza: this.stanza, stato: this.stato, segreti: this.segreti, chat: this.chat };
    }

    connessi() {
      const numeri = new Set();
      for (const voce of this.connessioni.values()) {
        if (voce.n !== null && !voce.muta) numeri.add(voce.n);
      }
      return numeri;
    }

    capo() {
      const numeri = this.stato.giocatori.map((g) => g.n);
      const collegati = this.connessi();
      const presenti = numeri.filter((n) => collegati.has(n));
      const scelta = presenti.length ? presenti : numeri;
      return scelta.length ? Math.min(...scelta) : null;
    }

    completa(vista) {
      const collegati = this.connessi();
      vista.stanza = this.stanza;
      vista.capo = this.capo();
      vista.chat = this.chat;
      vista.timer = this.timer();
      vista.giocatori.forEach((g) => { g.connesso = collegati.has(g.n); });
      return vista;
    }

    // Il tempo riparte a ogni cambio di fase (e se si ricarica il tabellone).
    timer() {
      const { fase, turno } = this.stato;
      if (!FASI_A_TEMPO.includes(fase)) {
        this.scadenza = { chiave: '', fine: 0 };
        return null;
      }
      const chiave = turno + ':' + fase;
      if (this.scadenza.chiave !== chiave) this.scadenza = { chiave, fine: this.ora() + TEMPO_FASE };
      return { chiave, resta: Math.max(0, this.scadenza.fine - this.ora()) };
    }

    vista() {
      return this.completa(Regole.vistaPubblica(this.stato));
    }

    vistaPer(n) {
      return this.completa(Regole.vistaGiocatore(this.stato, n));
    }

    diffondi() {
      for (const [connessione, voce] of this.connessioni) {
        if (voce.n === null) continue;
        if (!this.stato.giocatori.some((g) => g.n === voce.n)) continue;
        manda(connessione, { t: 'stato', vista: this.vistaPer(voce.n) });
      }
    }

    aggiorna() {
      this.salva(this.serializza());
      this.diffondi();
      this.cambia();
    }

    voce(connessione) {
      let voce = this.connessioni.get(connessione);
      if (!voce) {
        voce = { n: null, visto: this.ora(), muta: false };
        this.connessioni.set(connessione, voce);
      }
      return voce;
    }

    ricevi(connessione, messaggio) {
      if (!messaggio || typeof messaggio !== 'object') return;
      const voce = this.voce(connessione);
      voce.visto = this.ora();
      if (voce.muta) {
        voce.muta = false;
        this.diffondi();
        this.cambia();
      }
      if (messaggio.t === 'ping') {
        manda(connessione, { t: 'pong' });
        return;
      }
      if (messaggio.t === 'entra') {
        this.entra(connessione, voce, messaggio);
        return;
      }
      const n = voce.n;
      if (n === null || !this.stato.giocatori.some((g) => g.n === n)) {
        manda(connessione, { t: 'chiediNome' });
        return;
      }
      try {
        this.mossa(n, messaggio);
      } catch (e) {
        if (!e.gioco) console.error(e);
        manda(connessione, { t: 'errore', testo: e.gioco ? e.message : 'Mossa non valida' });
        manda(connessione, { t: 'stato', vista: this.vistaPer(n) });
      }
    }

    mossa(n, messaggio) {
      const s = this.stato;
      const soloCapo = () => {
        if (n !== this.capo()) throw Object.assign(new Error('Lo può fare solo il primo giocatore'), { gioco: true });
      };
      switch (messaggio.t) {
        case 'indizio':
          Regole.daiIndizio(s, n, messaggio.carta, messaggio.testo);
          break;
        case 'gioca':
          Regole.giocaCarte(s, n, messaggio.carte, this.caso);
          break;
        case 'preferenza':
          Regole.preferisci(s, n, messaggio.preferenza);
          break;
        case 'cambia':
          Regole.cambiaCarte(s, n, messaggio.carte, this.caso);
          break;
        case 'voto':
          Regole.vota(s, n, messaggio.carta);
          break;
        case 'inizia':
          soloCapo();
          Regole.inizia(s, this.caso);
          break;
        case 'avanti':
          // Un tocco arrivato in ritardo, quando il turno è già cambiato, si ignora:
          // due pressioni quasi contemporanee non devono saltare un turno né dare errori.
          if (messaggio.turno !== s.turno || s.fase !== 'risultati') return;
          if (n !== s.narratore) soloCapo();
          Regole.prossimoTurno(s, this.caso);
          break;
        case 'ricomincia':
          // Dal telefono si ricomincia solo a partita finita.
          if (s.fase !== 'fine') return;
          soloCapo();
          Regole.ricomincia(s);
          break;
        case 'chat':
          if (!this.scrivi(n, messaggio.testo)) return;
          break;
        case 'esci':
          this.rimuovi(n);
          return;
        default:
          return;
      }
      this.aggiorna();
    }

    // Nome e colore restano nel messaggio anche se poi il giocatore se ne va.
    scrivi(n, grezzo) {
      const testo = typeof grezzo === 'string' ? Regole.pulisci(grezzo, CHAT_TESTO) : '';
      const adesso = this.ora();
      if (!testo || adesso - (this.ultimoScritto.get(n) || 0) < CHAT_PAUSA) return false;
      this.ultimoScritto.set(n, adesso);
      const g = this.stato.giocatori.find((x) => x.n === n);
      const id = this.chat.length ? this.chat[this.chat.length - 1].id + 1 : 1;
      this.chat = [...this.chat, { id, n, nome: g.nome, colore: g.colore, testo }].slice(-CHAT_MASSIMI);
      return true;
    }

    entra(connessione, voce, messaggio) {
      const segreto = typeof messaggio.segreto === 'string' && /^[0-9a-f]{32}$/.test(messaggio.segreto)
        ? messaggio.segreto : null;
      if (!segreto) {
        manda(connessione, { t: 'errore', testo: 'Identità del telefono non valida' });
        return;
      }
      let n = Object.prototype.hasOwnProperty.call(this.segreti, segreto) ? this.segreti[segreto] : undefined;
      if (n !== undefined && !this.stato.giocatori.some((g) => g.n === n)) {
        delete this.segreti[segreto];
        n = undefined;
      }
      if (n === undefined) {
        if (!messaggio.nome) {
          manda(connessione, { t: 'chiediNome' });
          return;
        }
        try {
          n = Regole.aggiungiGiocatore(this.stato, messaggio.nome).n;
        } catch (e) {
          manda(connessione, { t: 'chiediNome', errore: e.gioco ? e.message : 'Nome non valido' });
          return;
        }
        this.segreti[segreto] = n;
      }
      // Un solo telefono (o finestra) per giocatore: vale l'ultimo arrivato.
      for (const [altra, altraVoce] of this.connessioni) {
        if (altra !== connessione && altraVoce.n === n) {
          this.connessioni.delete(altra);
          manda(altra, { t: 'sostituito' });
        }
      }
      voce.n = n;
      this.aggiorna();
    }

    scollega(connessione) {
      if (this.connessioni.delete(connessione)) {
        this.diffondi();
        this.cambia();
      }
    }

    // Segna come scollegati i telefoni che tacciono (per esempio con lo schermo bloccato).
    controlla() {
      const adesso = this.ora();
      let cambiato = false;
      for (const voce of this.connessioni.values()) {
        if (!voce.muta && adesso - voce.visto > SILENZIO_MASSIMO) {
          voce.muta = true;
          cambiato = true;
        }
      }
      if (cambiato) {
        this.diffondi();
        this.cambia();
      }
    }

    inizia() {
      Regole.inizia(this.stato, this.caso);
      this.aggiorna();
    }

    prossimoTurno() {
      Regole.prossimoTurno(this.stato, this.caso);
      this.aggiorna();
    }

    ricomincia() {
      Regole.ricomincia(this.stato);
      this.aggiorna();
    }

    rimuovi(n) {
      Regole.rimuoviGiocatore(this.stato, n, this.caso);
      for (const [segreto, numero] of Object.entries(this.segreti)) {
        if (numero === n) delete this.segreti[segreto];
      }
      for (const [connessione, voce] of this.connessioni) {
        if (voce.n === n) {
          voce.n = null;
          manda(connessione, { t: 'rimosso' });
        }
      }
      this.aggiorna();
    }
  }

  Sala.SILENZIO_MASSIMO = SILENZIO_MASSIMO;

  if (typeof module === 'object' && module.exports) module.exports = Sala;
  else radice.Sala = Sala;
})(typeof self !== 'undefined' ? self : this);

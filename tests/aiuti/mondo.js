/* Mondo finto: orologio controllato, PeerJS in memoria e pagine vere (index.html,
 * gioca.html con i loro script) eseguite in contesti separati. Nessuna rete. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { Nodo, documentoDa } = require('./dom.js');

const RADICE = path.join(__dirname, '..', '..');
const SITO = 'https://esempio.test/Allusia/';

class Mondo {
  constructor() {
    this.ora = 1700000000000;
    this.lavori = new Map();
    this.prossimo = 1;
    this.peer = new Map(); // id -> FintoPeer registrato
    this.errori = [];
    this.pagine = [];
  }

  programma(fn, ms, pagina, ogni = 0) {
    const id = this.prossimo++;
    this.lavori.set(id, { id, fn, quando: this.ora + Math.max(1, ms || 0), pagina, ogni });
    return id;
  }

  avanza(ms) {
    const fine = this.ora + ms;
    for (let passi = 0; ; passi++) {
      if (passi > 200000) throw new Error('troppi eventi: possibile ciclo infinito');
      let primo = null;
      for (const l of this.lavori.values()) {
        if (l.pagina.chiusa) { this.lavori.delete(l.id); continue; }
        if (l.pagina.bloccata || l.quando > fine) continue;
        if (!primo || l.quando < primo.quando || (l.quando === primo.quando && l.id < primo.id)) primo = l;
      }
      if (!primo) break;
      this.ora = Math.max(this.ora, primo.quando);
      if (primo.ogni) primo.quando = this.ora + primo.ogni;
      else this.lavori.delete(primo.id);
      try {
        primo.fn();
      } catch (e) {
        this.errori.push(`${primo.pagina.nome}: ${e && e.stack ? e.stack : e}`);
      }
    }
    this.ora = fine;
  }

  apri(file, url, archivio = new Map()) {
    const pagina = new Pagina(this, file, url, archivio);
    this.pagine.push(pagina);
    return pagina;
  }
}

function classePeer(mondo, pagina) {
  const emettitore = () => {
    const ascoltatori = {};
    return {
      on(tipo, fn) { (ascoltatori[tipo] = ascoltatori[tipo] || []).push(fn); },
      emetti(tipo, dato) { for (const fn of ascoltatori[tipo] || []) fn(dato); }
    };
  };

  function connessione(proprietario) {
    const c = Object.assign(emettitore(), {
      open: false,
      chiusa: false,
      altra: null,
      pagina: proprietario,
      send(dati) {
        if (!c.open) return;
        const testo = JSON.stringify(dati);
        const altra = c.altra;
        mondo.programma(() => {
          if (altra.chiusa) return;
          const arrivato = JSON.parse(testo);
          altra.pagina.ricevuti.push(arrivato);
          altra.emetti('data', arrivato);
        }, 1, altra.pagina);
      },
      close() {
        if (c.chiusa) return;
        for (const lato of [c, c.altra]) {
          if (!lato) continue;
          lato.chiusa = true;
          lato.open = false;
          mondo.programma(() => lato.emetti('close'), 1, lato.pagina);
        }
      }
    });
    return c;
  }

  return class FintoPeer {
    constructor(id) {
      Object.assign(this, emettitore());
      this.id = id || 'telefono-' + crypto.randomBytes(6).toString('hex');
      this.destroyed = false;
      this.disconnected = false;
      this.connessioni = [];
      pagina.peer.push(this);
      mondo.programma(() => {
        if (this.destroyed) return;
        const altro = mondo.peer.get(this.id);
        if (altro && altro !== this) { this.emetti('error', { type: 'unavailable-id' }); return; }
        mondo.peer.set(this.id, this);
        this.emetti('open', this.id);
      }, 1, pagina);
    }

    connect(destinazione) {
      const mia = connessione(pagina);
      this.connessioni.push(mia);
      mondo.programma(() => {
        if (this.destroyed || mia.chiusa) return;
        const ospite = mondo.peer.get(destinazione);
        if (!ospite) { this.emetti('error', { type: 'peer-unavailable' }); return; }
        const sua = connessione(ospite.pagina);
        mia.altra = sua;
        sua.altra = mia;
        ospite.connessioni.push(sua);
        ospite.emetti('connection', sua);
        mondo.programma(() => { if (!sua.chiusa) { sua.open = true; sua.emetti('open'); } }, 1, ospite.pagina);
        mondo.programma(() => { if (!mia.chiusa) { mia.open = true; mia.emetti('open'); } }, 2, pagina);
      }, 1, pagina);
      return mia;
    }

    reconnect() { this.disconnected = false; }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      if (mondo.peer.get(this.id) === this) mondo.peer.delete(this.id);
      for (const c of this.connessioni) c.close();
    }

    get pagina() { return pagina; }
  };
}

class Pagina {
  constructor(mondo, file, url, archivio) {
    this.mondo = mondo;
    this.nome = file;
    this.archivio = archivio;
    this.chiusa = false;
    this.bloccata = false;
    this.peer = [];
    this.ricevuti = [];
    this.navigazioni = [];
    this.copiati = [];
    this.finestra = {};
    const html = fs.readFileSync(path.join(RADICE, file), 'utf8');
    this.document = documentoDa(html);

    let indirizzo = new URL(url);
    const pagina = this;
    this.location = {
      get href() { return indirizzo.href; },
      set href(v) { pagina.navigazioni.push(new URL(v, indirizzo).href); },
      get search() { return indirizzo.search; }
    };

    const contesto = vm.createContext({
      document: this.document,
      location: this.location,
      history: { replaceState: (stato, titolo, nuovo) => { indirizzo = new URL(String(nuovo), indirizzo); } },
      localStorage: {
        getItem: (k) => (archivio.has(k) ? archivio.get(k) : null),
        setItem: (k, v) => { archivio.set(k, String(v)); },
        removeItem: (k) => { archivio.delete(k); }
      },
      navigator: { clipboard: { writeText: (t) => { this.copiati.push(t); return Promise.resolve(); } } },
      crypto: {
        getRandomValues: (a) => {
          const b = crypto.randomBytes(a.length);
          for (let i = 0; i < a.length; i++) a[i] = b[i];
          return a;
        }
      },
      console: {
        log: () => {},
        warn: (...a) => mondo.errori.push(file + ' warn: ' + a.join(' ')),
        error: (...a) => mondo.errori.push(file + ' error: ' + a.map((x) => (x && x.stack) || x).join(' '))
      },
      URL,
      URLSearchParams,
      Node: Nodo,
      Peer: classePeer(mondo, this),
      setTimeout: (fn, ms) => mondo.programma(fn, ms, this),
      setInterval: (fn, ms) => mondo.programma(fn, ms, this, ms),
      clearTimeout: (id) => mondo.lavori.delete(id),
      clearInterval: (id) => mondo.lavori.delete(id),
      addEventListener: (tipo, fn) => { (this.finestra[tipo] = this.finestra[tipo] || []).push(fn); },
      oraDelMondo: () => mondo.ora
    });
    vm.runInContext('var self = this; var window = this; Date.now = () => oraDelMondo();', contesto);
    this.contesto = contesto;

    for (const m of html.matchAll(/<script\s+src="([^"]+)"/g)) {
      if (m[1].includes('peerjs')) continue;
      vm.runInContext(fs.readFileSync(path.join(RADICE, m[1]), 'utf8'), contesto, { filename: m[1] });
    }
  }

  emettiFinestra(tipo, evento = {}) {
    for (const fn of this.finestra[tipo] || []) fn(evento);
  }

  // Scheda chiusa o ricaricata.
  chiudi() {
    this.emettiFinestra('pagehide');
    for (const p of this.peer) p.destroy();
    this.chiusa = true;
  }

  // Schermo del telefono spento: niente timer e niente messaggi finché non si sblocca.
  blocca() { this.bloccata = true; this.document.visibilityState = 'hidden'; }
  sblocca() {
    this.bloccata = false;
    this.document.visibilityState = 'visible';
    this.document.emetti('visibilitychange');
  }

  perId(id) { return this.document.getElementById(id); }
  tutti(condizione) { return this.document.body.tutti(condizione); }
  azione(nome, dentro = this.document.body) { return dentro.trova((n) => n.getAttribute('data-azione') === nome); }
  bottone(testo) { return this.document.body.trova((n) => n.tagName === 'BUTTON' && n.textContent === testo); }
  testo() { return this.document.body.textContent; }

  // Numeri delle carte la cui immagine è in pagina in questo momento.
  carteVisibili() {
    return this.tutti((n) => n.tagName === 'IMG')
      .map((n) => /assets\/cards\/(\d{3})\.webp/.exec(n.getAttribute('src') || ''))
      .filter(Boolean)
      .map((m) => Number(m[1]));
  }

  scrivi(campo, valore) {
    campo.value = valore;
    campo.emetti('input');
  }
}

module.exports = { Mondo, Pagina, SITO };

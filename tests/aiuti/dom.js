/* DOM minimo: solo ciò che le pagine di Allusia usano. Non è un browser. */
'use strict';

const VUOTI = new Set(['meta', 'link', 'br', 'img', 'input', 'hr']);

class Nodo {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.attributi = new Map();
    this.figli = [];
    this.genitore = null;
    this.ascoltatori = {};
    this.style = { cssText: '' };
    this.dataset = {};
    this.valore = '';
    this.html = '';
    this.documento = null;
  }

  append(...nodi) {
    for (let nodo of nodi) {
      if (!(nodo instanceof Nodo)) nodo = new Testo(nodo);
      nodo.remove();
      nodo.genitore = this;
      this.figli.push(nodo);
    }
  }

  appendChild(nodo) { this.append(nodo); return nodo; }

  replaceChildren(...nodi) {
    for (const f of this.figli) f.genitore = null;
    this.figli = [];
    this.html = '';
    this.append(...nodi);
  }

  remove() {
    if (!this.genitore) return;
    const i = this.genitore.figli.indexOf(this);
    if (i >= 0) this.genitore.figli.splice(i, 1);
    this.genitore = null;
  }

  setAttribute(chiave, valore) { this.attributi.set(chiave, String(valore)); }
  getAttribute(chiave) { return this.attributi.has(chiave) ? this.attributi.get(chiave) : null; }
  hasAttribute(chiave) { return this.attributi.has(chiave); }
  removeAttribute(chiave) { this.attributi.delete(chiave); }

  get id() { return this.getAttribute('id') || ''; }
  get className() { return this.getAttribute('class') || ''; }
  set className(v) { this.setAttribute('class', v); }
  get classi() { return this.className.split(/\s+/).filter(Boolean); }
  get classList() {
    const nodo = this;
    return {
      contains: (c) => nodo.classi.includes(c),
      add: (c) => { if (!nodo.classi.includes(c)) nodo.className = [...nodo.classi, c].join(' '); },
      remove: (c) => { nodo.className = nodo.classi.filter((x) => x !== c).join(' '); },
      toggle(c, forza) {
        const metti = forza === undefined ? !nodo.classi.includes(c) : forza;
        if (metti) this.add(c); else this.remove(c);
        return metti;
      }
    };
  }

  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(v) { if (v) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get value() { return this.valore; }
  set value(v) { this.valore = String(v); }

  get textContent() { return this.figli.map((f) => f.textContent).join(''); }
  set textContent(v) { this.replaceChildren(new Testo(v)); }

  get innerHTML() { return this.html; }
  set innerHTML(v) {
    this.replaceChildren();
    this.html = String(v);
    if (this.html.includes('<g class="pedine">')) {
      const strato = new Nodo('g');
      strato.className = 'pedine';
      this.append(strato);
    }
  }

  // Tutti i discendenti (compreso il nodo stesso) che soddisfano la condizione.
  tutti(condizione) {
    const trovati = [];
    const visita = (n) => {
      if (!(n instanceof Testo) && condizione(n)) trovati.push(n);
      n.figli.forEach(visita);
    };
    visita(this);
    return trovati;
  }

  trova(condizione) { return this.tutti(condizione)[0] || null; }

  querySelector(selettore) {
    if (!/^\.[\w-]+$/.test(selettore)) throw new Error('selettore non supportato dal DOM finto: ' + selettore);
    return this.trova((n) => n !== this && n.classi.includes(selettore.slice(1)));
  }

  addEventListener(tipo, fn) { (this.ascoltatori[tipo] = this.ascoltatori[tipo] || []).push(fn); }

  emetti(tipo) {
    const evento = { type: tipo, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    const percorso = [];
    for (let n = this; n; n = n.genitore) percorso.push(n);
    const documento = percorso[percorso.length - 1].documento;
    if (documento) percorso.push(documento);
    for (const n of percorso) for (const fn of (n.ascoltatori[tipo] || []).slice()) fn(evento);
    return evento;
  }

  click() {
    if (this.disabled) return;
    let modulo = this.genitore;
    while (modulo && modulo.tagName !== 'FORM') modulo = modulo.genitore;
    const evento = this.emetti('click');
    if (!evento.defaultPrevented && this.tagName === 'BUTTON' && this.getAttribute('type') === 'submit' && modulo) {
      modulo.emetti('submit');
    }
  }
}

class Testo extends Nodo {
  constructor(testo) { super('#testo'); this.testo = String(testo); }
  get textContent() { return this.testo; }
  set textContent(v) { this.testo = String(v); }
}

class Documento {
  constructor() {
    this.ascoltatori = {};
    this.visibilityState = 'visible';
    this.documentElement = new Nodo('html');
    this.documentElement.documento = this;
    this.body = new Nodo('body');
    this.documentElement.append(this.body);
    this.fullscreenElement = null;
  }
  createElement(tag) { return new Nodo(tag); }
  createElementNS(spazio, tag) { return new Nodo(tag); }
  createTextNode(testo) { return new Testo(testo); }
  getElementById(id) { return this.documentElement.trova((n) => n.id === id); }
  addEventListener(tipo, fn) { (this.ascoltatori[tipo] = this.ascoltatori[tipo] || []).push(fn); }
  emetti(tipo) { for (const fn of (this.ascoltatori[tipo] || []).slice()) fn({ type: tipo, target: this }); }
}

/* Costruisce il documento a partire dall'HTML statico della pagina. */
function documentoDa(html) {
  const documento = new Documento();
  const pila = [documento.body];
  const corpo = /<body([^>]*)>([\s\S]*)<\/body>/i.exec(html);
  const attributi = (nodo, testo) => {
    for (const m of testo.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) nodo.setAttribute(m[1], m[2] === undefined ? '' : m[2]);
  };
  attributi(documento.body, corpo[1]);
  const pezzi = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g;
  for (const m of corpo[2].matchAll(pezzi)) {
    if (m[1]) {
      if (pila.length > 1) pila.pop();
    } else if (m[2]) {
      const nodo = new Nodo(m[2]);
      attributi(nodo, m[3]);
      pila[pila.length - 1].append(nodo);
      if (!VUOTI.has(m[2].toLowerCase())) pila.push(nodo);
    } else if (m[4] && m[4].trim()) {
      pila[pila.length - 1].append(new Testo(m[4]));
    }
  }
  return documento;
}

module.exports = { Nodo, Testo, Documento, documentoDa };

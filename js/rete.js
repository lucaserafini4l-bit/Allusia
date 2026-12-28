/* Allusia - utilità condivise per il collegamento tra schermo e telefoni. */
(function (radice) {
  'use strict';

  // Prefisso che distingue le stanze di Allusia sul server di segnalazione PeerJS.
  const PREFISSO = 'allusia-carte-v1-';
  // Senza I e O, per non confonderle con 1 e 0 quando il codice si detta a voce.
  const LETTERE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

  function codiceCasuale(caso = Math.random) {
    let codice = '';
    for (let i = 0; i < 4; i++) codice += LETTERE[Math.floor(caso() * LETTERE.length)];
    return codice;
  }

  // Restituisce le 4 lettere del codice oppure '' se il testo non è un codice.
  function normalizzaCodice(testo) {
    const codice = String(testo || '').trim().toUpperCase();
    return /^[A-Z]{4}$/.test(codice) ? codice : '';
  }

  const idStanza = (codice) => PREFISSO + codice;

  function nuovoSegreto() {
    const byte = new Uint8Array(16);
    radice.crypto.getRandomValues(byte);
    return Array.from(byte, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function indirizzoGiocatore(paginaHost, codice) {
    const url = new URL('gioca.html', paginaHost);
    url.searchParams.set('stanza', codice);
    return url.href;
  }

  function invito(indirizzo, codice) {
    return [
      '🎴 *Allusia* - giochiamo!',
      '',
      '👉 Apri dal telefono: ' + indirizzo,
      '🔑 Codice stanza: *' + codice + '*',
      'Scrivi il tuo nome e sei dentro. Si gioca da 3 a 8.',
      '',
      '*Le regole in breve*',
      '1. Il Narratore sceglie una carta dalla sua mano e scrive un indizio.',
      '2. Gli altri giocano la carta che gli somiglia di più (in 3 si giocano 2 carte a testa).',
      '3. Le carte si scoprono mescolate: tutti tranne il Narratore votano in segreto la sua. La propria non si può votare.',
      '4. Punti: se la trovano tutti o nessuno, Narratore 0 e gli altri 2. Altrimenti 3 al Narratore e 3 a chi ha indovinato. In più, +1 per ogni voto preso dalla tua carta (massimo 3).',
      '5. Vince chi arriva al traguardo: 30, 40 o 50, si vota prima di iniziare (con il mazzo e le caselle speciali).',
      '',
      '💡 L\'indizio migliore non è né troppo facile né impossibile!'
    ].join('\n');
  }

  const Rete = { PREFISSO, LETTERE, codiceCasuale, normalizzaCodice, idStanza, nuovoSegreto, indirizzoGiocatore, invito };

  if (typeof module === 'object' && module.exports) module.exports = Rete;
  else radice.Rete = Rete;
})(typeof self !== 'undefined' ? self : this);

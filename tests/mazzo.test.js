/* Integrità del mazzo: in tante partite casuali, con arrivi, uscite a metà turno,
 * pause, ricariche e nuove partite, nessuna carta si duplica o si perde. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Regole, casoSeminato, scegli, attivi, tavoloDi, controllaMazzo, mossaCasuale
} = require('./aiuti/gioco.js');

test('600 partite movimentate: 100 carte sempre, nessun blocco', () => {
  const visti = { pause: 0, riprese: 0, uscite: {}, arrivi: 0, fini: 0 };
  let nomi = 0;
  for (let seme = 1; seme <= 600; seme++) {
    const caso = casoSeminato(seme * 2654435761);
    let { s } = tavoloDi(3 + (seme % 6), seme);
    Regole.inizia(s, caso);
    for (let passo = 0; passo < 400; passo++) {
      const dado = caso();
      const dove = () => `(seme ${seme}, passo ${passo}, fase ${s.fase})`;
      if (dado < 0.03 && s.giocatori.length) {
        visti.uscite[s.fase] = (visti.uscite[s.fase] || 0) + 1;
        const eraInPausa = s.inPausa;
        Regole.rimuoviGiocatore(s, scegli(s.giocatori, caso).n, caso);
        if (s.inPausa && !eraInPausa) visti.pause++;
      } else if (dado < 0.06 && s.giocatori.length < 8) {
        Regole.aggiungiGiocatore(s, 'G' + (++nomi));
        visti.arrivi++;
      } else if (dado < 0.07) {
        s = JSON.parse(JSON.stringify(s));
      } else if (dado < 0.072) {
        Regole.ricomincia(s);
      } else if (s.fase === 'fine') {
        visti.fini++;
        Regole.ricomincia(s);
      } else if (s.fase === 'attesa' && s.giocatori.length < 3) {
        Regole.aggiungiGiocatore(s, 'G' + (++nomi));
      } else {
        const inPausa = s.inPausa;
        const turno = s.turno;
        assert.ok(mossaCasuale(s, caso), 'partita bloccata ' + dove());
        if (inPausa) visti.riprese++;
        if (s.fase === 'indizio' && s.turno !== turno) {
          const minimo = Regole.dimensioneMano(attivi(s).length);
          for (const g of attivi(s)) {
            assert.ok(g.mano.length >= minimo && g.mano.length <= 7, `mano di ${g.mano.length} carte ${dove()}`);
          }
        }
      }
      controllaMazzo(s, dove());
      assert.ok(s.giocatori.length <= 8);
      if (s.fase !== 'attesa' && s.fase !== 'fine') {
        assert.ok(s.fase === 'risultati' || attivi(s).length >= 3, 'turno in corso con meno di 3 ' + dove());
        assert.ok(s.fase === 'risultati' || attivi(s).some((g) => g.n === s.narratore), 'turno senza Narratore ' + dove());
      }
    }
  }
  // La prova vale solo se ha davvero attraversato i casi difficili.
  assert.ok(visti.pause > 20 && visti.riprese > 20 && visti.arrivi > 200 && visti.fini > 20, JSON.stringify(visti));
  for (const fase of ['attesa', 'indizio', 'scelta', 'voto', 'risultati']) {
    assert.ok(visti.uscite[fase] > 10, `poche uscite in fase ${fase}: ${JSON.stringify(visti.uscite)}`);
  }
});

test('il mazzo iniziale ha le carte da 1 a 100, mescolate in modo diverso ogni volta', () => {
  const sequenze = new Set();
  for (let seme = 1; seme <= 50; seme++) {
    const { s, caso } = tavoloDi(8, seme);
    Regole.inizia(s, caso);
    controllaMazzo(s);
    sequenze.add(JSON.stringify([s.giocatori.map((g) => g.mano), s.mazzo]));
  }
  assert.equal(sequenze.size, 50);
});

test('senza generatore esplicito si usa il caso vero: due partite diverse', () => {
  const mani = () => {
    const { s } = tavoloDi(8);
    Regole.inizia(s);
    return JSON.stringify(s.giocatori.map((g) => g.mano));
  };
  assert.notEqual(mani(), mani());
});

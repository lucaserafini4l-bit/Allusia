# 004 - Lo schermo accetta «ricomincia» a partita in corso

**Gravità:** bassa. Con l'interfaccia normale il telefono mostra «Nuova partita» solo a partita finita: serve un messaggio costruito a mano (o una coincidenza di tempi molto stretta).

**Come è stato trovato:** test `tests/ostili.test.js`, «un "ricomincia" dal primo telefono non azzera la partita» (fasi indizio, scelta, voto, risultati, pausa).

**Descrizione:** `js/sala.js:147-150` controlla solo che il mittente sia il primo giocatore, non la fase; `Regole.ricomincia` (`js/regole.js:318-333`) azzera punti, mani e mazzo in qualunque momento. Tutte le altre mosse controllano la fase.

**Soluzione proposta:** in `js/sala.js`, nel caso `ricomincia`, ignorare il messaggio se `s.fase !== 'fine'` (come già si fa per `avanti`). Il pulsante «Azzera punti» del tabellone chiama `sala.ricomincia()` direttamente e non cambia.

**Risolto:** In `js/sala.js` il «ricomincia» dal telefono è ignorato se la partita non è finita. Tutta la suite passa (194 test).

# 001 - Errore dopo un doppio «Prossimo turno»

**Come è stato trovato:** partita simulata a 3 giocatori (`tests/simulazione.html`).

**Descrizione:** se il Narratore e il primo giocatore toccavano «Prossimo turno» quasi insieme, il secondo telefono riceveva «Lo può fare solo il primo giocatore», perché nel frattempo il Narratore era già cambiato.

**Soluzione:** in `js/sala.js` una richiesta riferita a un turno già chiuso viene ignorata prima di controllare i permessi.

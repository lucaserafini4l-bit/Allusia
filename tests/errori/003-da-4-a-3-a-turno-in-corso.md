# 003 - Scendendo da 4 a 3 il turno in corso tiene le regole dei 4

**Gravità:** medio-bassa (dura un turno).

**Come è stato trovato:** test `tests/regole.test.js`, «da 4 a 3 giocatori prima dell'indizio».

**Descrizione:** `daGiocare` e la grandezza della mano si fissano solo all'apertura del turno (`js/regole.js:117` e `:125`). Se un giocatore che non è il Narratore esce durante l'indizio o la scelta (`js/regole.js:304-314`) e restano in 3, il turno continua con 6 carte in mano e una sola carta a testa, invece di 7 e due. Sul tavolo restano 3 carte e chi vota sceglie tra due sole.

**Soluzione proposta:** in `rimuoviGiocatore`, prima di `chiudiScelta`, se la fase è `indizio` o `scelta` e `daGiocare` non corrisponde più al numero di giocatori: ridare in mano le carte già giocate dai non Narratori, azzerare `giocate`, ricalcolare `daGiocare` e richiamare `riempiMani`. In `riempiMani` contare la carta del Narratore già sul tavolo, altrimenti il Narratore ne avrebbe una in più. Durante il voto si può lasciare il turno com'è: le carte sono già scoperte.

**Risolto:** `Regole.rimuoviGiocatore` ridà le carte giocate, passa a due a testa e completa le mani a 7 (`js/regole.js`). Tutta la suite passa (194 test).

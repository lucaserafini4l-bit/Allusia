# 002 - Chi viene tolto mentre è scollegato rientra da solo

**Gravità:** media.

**Come è stato trovato:** il test di `tests/sala.test.js` «tolto dallo schermo mentre è scollegato» simula un telefono che si ricollega senza mandare il nome, ma il telefono vero lo manda. Riprodotto con PeerJS finto (telefono bloccato e rete caduta, poi sbloccato: nessun tocco) e nel browser con PeerJS vero (4 giocatori: pagina chiusa, giocatore tolto, pagina riaperta: torna subito come giocatore 5). Test: `tests/interfaccia.test.js`, «tolto dal tabellone mentre è scollegato».

**Descrizione:**
- `js/gioca.js:90`: a ogni ricollegamento automatico il telefono manda il nome salvato se era già entrato (`js/gioca.js:122`).
- Il segno viene cancellato solo se arriva il messaggio `rimosso` (`js/gioca.js:139`), che un telefono scollegato non riceve.
- `js/sala.js:234-238` dimentica il segreto del giocatore tolto, e `js/sala.js:172-183` lo tratta quindi come un giocatore nuovo e lo aggiunge.

La rimozione fatta dal tabellone viene annullata proprio nel caso per cui serve (telefono sparito). Dal turno successivo il rientrato è in gioco: se il telefono torna a tacere, la partita lo aspetta e va tolto di nuovo.

**Soluzione proposta:** in `js/gioca.js:90` mandare `nome: ''` nel ricollegamento automatico. Chi è conosciuto viene riconosciuto dal segreto; chi è stato tolto riceve `chiediNome` e rientra solo toccando «Entra» (il nome è già scritto nel campo). Se si vuole mostrare anche «Il tabellone ti ha tolto», lo schermo può ricordare i segreti rimossi e rispondere `rimosso`.

**Risolto:** Il ricollegamento automatico in `js/gioca.js` manda solo il segreto, senza nome. Tutta la suite passa (194 test).

# 006 - Dopo una pausa nata in 3, ripresa in 4 con mani da 7

**Gravità:** bassa (caso raro, dura un turno).

**Come è stato trovato:** test `tests/regole.test.js`, «ripresa in 4 dopo una pausa nata in 3».

**Descrizione:** in 3 si hanno 7 carte. Se uno esce (pausa, `js/regole.js:287-294`) e alla ripresa si è in 4 o più, `riempiMani` (`js/regole.js:94-103`) aggiunge carte a chi ne ha poche ma non ne toglie a chi ne ha troppe: le mani sono 7, 7, 6, 6.

**Soluzione proposta:** in `riempiMani`, prima di pescare, spostare negli scarti le carte oltre la misura: `while (g.mano.length > quante) s.scarti.push(g.mano.pop());`.

**Risolto:** `riempiMani` scarta le carte oltre la misura prima di pescare (`js/regole.js`). Tutta la suite passa (194 test).

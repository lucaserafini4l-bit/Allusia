# 005 - «Vince undefined!» se il vincitore esce a partita finita

**Gravità:** bassa (solo la scritta), ma si raggiunge con i pulsanti normali.

**Come è stato trovato:** test `tests/interfaccia.test.js`, «partita finita e vincitore tolto dal tabellone». Confermato nel browser: a partita finita il vincitore tocca due volte «Esci dalla partita»; il tabellone scrive «Vince undefined!» e i telefoni «Vince » senza nome.

**Descrizione:** `js/regole.js:269` toglie dall'elenco `vincitori` chi esce. Con un solo vincitore l'elenco resta vuoto, e `js/host.js:203-205` legge `vincitori[0]`; `js/gioca.js:361-365` unisce un elenco vuoto.

**Soluzione proposta:** in `js/host.js` e `js/gioca.js`, se l'elenco è vuoto scrivere «Partita finita!». In alternativa conservare nello stato i nomi dei vincitori al momento della vittoria.

**Risolto:** Senza vincitori rimasti, tabellone e telefoni scrivono «Partita finita!». Tutta la suite passa (194 test).

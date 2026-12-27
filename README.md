# Allusia

Gioco di carte narrativo a indizi ambigui, da 3 a 8 giocatori: il tabellone su PC o TV, le carte nel telefono di ciascuno. 100 carte illustrate, niente da installare.

## Gioca

| | |
|---|---|
| **Tabellone** (PC, tablet o TV) | <https://lucaserafini4l-bit.github.io/Allusia/> |
| **Telefono** (con il codice stanza) | <https://lucaserafini4l-bit.github.io/Allusia/gioca.html> |

<img src="assets/qr-sito.svg" alt="QR per aprire il tabellone di Allusia" width="200">

Questo QR apre il sito pubblicato. Il QR per **entrare in una partita** compare sul tabellone e contiene già il codice della stanza.

1. Apri il tabellone su uno schermo che resti acceso.
2. Ogni giocatore inquadra il QR (o apre il link ricevuto), scrive il nome ed entra.
3. Con almeno 3 giocatori premi **Inizia la partita**.

Per usare un codice scelto da te, apri `…/Allusia/?stanza=ABCD` (4 lettere).

## Regole

- **Carte:** 6 in mano a testa, 7 se si è in 3.
- **Indizio:** il Narratore sceglie una carta e scrive un indizio.
- **Scelta:** gli altri giocano la carta più adatta (in 3 giocatori, due a testa).
- **Voto:** le carte vengono mescolate e mostrate; tutti tranne il Narratore votano in segreto la sua, mai la propria.
- **Punti:**
  - se la trovano tutti o nessuno: Narratore 0, gli altri 2;
  - altrimenti: 3 al Narratore e 3 a chi indovina;
  - in più, chi non è Narratore prende 1 punto per ogni voto alle proprie carte (massimo 3).
- **Fine:** si ripesca, il ruolo ruota, gli scarti si rimescolano. A 30 punti la partita finisce; in caso di parità ci sono più vincitori.

## Timer

Indizio, scelta e voto hanno un conto alla rovescia di 30 secondi. Allo scadere compare «Tempo!», ma nessuna carta viene giocata al posto vostro.

## Chat

Il pulsante **💬 Chat** in alto è disponibile in ogni momento: si scrive dal telefono, il tabellone mostra i messaggi. Tutti vedono tutto; restano gli ultimi 50.

## Tabellone da stampare

[`assets/tabellone.svg`](assets/tabellone.svg): formato A3 orizzontale, pannello di maiolica con il percorso da 0 a 30 (il dipinto è generato con Higgsfield, numeri e pedine sono disegnati dal codice).

## Se qualcosa non va

- **Telefono bloccato o pagina chiusa:** riapri il link; rientri con la stessa mano (stesso telefono e stesso browser).
- **Tabellone ricaricato:** la partita riprende da dove era, sullo stesso computer e browser.
- **Un giocatore se ne va:** sul tabellone tocca **×** accanto al nome.
- **Il telefono non si collega:** controlla che il tabellone sia aperto. Alcune reti aziendali o pubbliche bloccano il collegamento diretto: prova con un'altra rete.

## Come funziona

Solo HTML, CSS e JavaScript, senza build e senza server proprio. Il tabellone tiene lo stato della partita; i telefoni si collegano con WebRTC tramite [PeerJS](https://peerjs.com/) (il servizio pubblico di PeerJS serve solo a farli incontrare). Ogni telefono riceve soltanto le proprie carte. Il QR è generato nel browser.

```text
index.html    tabellone (schermo principale)
gioca.html    pagina del telefono
js/           regole, stanza, tabellone, pagine
css/          stile
assets/       carte, tabellone stampabile, QR
vendor/       librerie di terzi con le loro licenze
strumenti/    scene delle carte e script di generazione
tests/        test ed errori trovati
```

### In locale

```bash
python -m http.server 8000
```

poi apri <http://localhost:8000/>. Aprire i file con un doppio clic non funziona.

### Test

```bash
node --test "tests/*.test.js"
```

`tests/simulazione.html` (aperta dal server locale) gioca una partita intera con telefoni simulati.

### Rigenerare le carte

Le illustrazioni sono generate con intelligenza artificiale (Higgsfield, modello Muse Image 2.0) a partire dalle scene in [`strumenti/prompts.json`](strumenti/prompts.json). Servono Python con Pillow e un file `.env` (vedi `.env.example`):

```bash
python strumenti/genera_carte.py --stima
python strumenti/genera_carte.py
```

## Licenze

Codice e illustrazioni: [MIT](LICENSE). Librerie in `vendor/`: [PeerJS](vendor/peerjs/LICENSE) (MIT) e [qrcode-generator](vendor/qrcode-generator/LICENSE) (MIT).

"QR Code" è un marchio registrato di DENSO WAVE INCORPORATED.

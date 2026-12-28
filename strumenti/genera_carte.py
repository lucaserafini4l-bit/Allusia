# -*- coding: utf-8 -*-
"""Genera le carte con Higgsfield (meta/muse-image-2.0/text-to-image).

Uso, dalla cartella del progetto:
  python strumenti/genera_carte.py --stima           # solo prezzo, non genera
  python strumenti/genera_carte.py --solo 1,2,3,16   # solo alcune carte
  python strumenti/genera_carte.py                   # tutte le carte mancanti
  python strumenti/genera_carte.py --rifai 5,12      # nuova versione di carte gia' fatte
  python strumenti/genera_carte.py --mazzo maiolica  # il secondo mazzo, stesse scene

Chiavi: HF_API_KEY_ID e HF_API_KEY_SECRET nel file .env (o come variabili d'ambiente).
Salta le carte gia' fatte, riprende quelle in sospeso senza ripagarle e non supera
il tetto di spesa stimata (somma di tutte le esecuzioni, in strumenti/.stato.json).
"""
import argparse, io, json, os, sys, threading, time, uuid, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

RADICE = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
API = "https://api.higgsfield.ai"
MODELLO = "meta/muse-image-2.0/text-to-image"
TETTO_USD = 3.0
CARTE = os.path.join(RADICE, "assets", "cards")
ORIGINALI = os.path.join(RADICE, "strumenti", "originali")
STATO = os.path.join(RADICE, "strumenti", ".stato.json")
PESO_MAX = 150_000
IN_SOSPESO = ("in_invio", "inviata")
blocco = threading.Lock()
ferma = threading.Event()


class TettoRaggiunto(Exception):
    pass


def leggi_chiavi():
    valori = {}
    percorso = os.path.join(RADICE, ".env")
    if os.path.exists(percorso):
        with open(percorso, encoding="utf-8-sig") as f:
            for riga in f:
                riga = riga.strip()
                if riga and not riga.startswith("#") and "=" in riga:
                    k, v = riga.split("=", 1)
                    valori[k.strip()] = v.strip().strip('"').strip("'")
    kid = valori.get("HF_API_KEY_ID") or os.environ.get("HF_API_KEY_ID", "")
    segreto = valori.get("HF_API_KEY_SECRET") or os.environ.get("HF_API_KEY_SECRET", "")
    if not kid or not segreto:
        sys.exit("Mancano HF_API_KEY_ID e HF_API_KEY_SECRET: crea il file .env (vedi .env.example).")
    return "Key %s:%s" % (kid, segreto)


AUTH = None


def richiesta(metodo, url, corpo=None, intestazioni=None, auth=True, grezzo=False):
    """Chiamata HTTP con tentativi ripetuti su errori temporanei."""
    h = {"User-Agent": "client/1.0"}
    if corpo is not None:
        h["Content-Type"] = "application/json"
    if auth:
        h["Authorization"] = AUTH
    h.update(intestazioni or {})
    dati = None if corpo is None else json.dumps(corpo).encode()
    for tentativo in range(6):
        try:
            r = urllib.request.Request(url, data=dati, method=metodo, headers=h)
            with urllib.request.urlopen(r, timeout=120) as risposta:
                b = risposta.read()
                return b if grezzo else json.loads(b or b"{}")
        except urllib.error.HTTPError as e:
            testo = e.read().decode("utf-8", "replace")[:300]
            if e.code in (429, 500, 502, 503, 504) and tentativo < 5:
                attesa = e.headers.get("Retry-After")
                time.sleep(int(attesa) if attesa and attesa.isdigit() else 3 + 4 * tentativo)
                continue
            errore = RuntimeError("HTTP %s: %s" % (e.code, testo))
            errore.codice = e.code
            raise errore
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if tentativo < 5:
                time.sleep(2 + 3 * tentativo)
                continue
            raise RuntimeError("rete: %s" % e)


class Stato:
    def __init__(self, percorso=None):
        percorso = percorso or STATO
        self.percorso = percorso
        self.dati = {"spesa": 0.0, "carte": {}}
        if os.path.exists(percorso):
            with open(percorso, encoding="utf-8") as f:
                self.dati = json.load(f)

    def salva(self):
        with open(self.percorso + ".tmp", "w", encoding="utf-8") as f:
            json.dump(self.dati, f, indent=1)
        os.replace(self.percorso + ".tmp", self.percorso)

    def voce(self, n):
        return self.dati["carte"].get(str(n), {})

    def aggiorna(self, n, **campi):
        with blocco:
            self.dati["carte"].setdefault(str(n), {}).update(campi)
            self.salva()

    def prenota(self, n, costo, tetto=None):
        """Riserva la spesa e crea una nuova Idempotency-Key, prima di inviare."""
        tetto = TETTO_USD if tetto is None else tetto
        with blocco:
            if self.dati["spesa"] + costo > tetto + 1e-9:
                raise TettoRaggiunto("tetto di %.2f USD raggiunto (spesa stimata %.2f)" % (tetto, self.dati["spesa"]))
            self.dati["spesa"] = round(self.dati["spesa"] + costo, 4)
            voce = self.dati["carte"].setdefault(str(n), {})
            voce.update(stato="in_invio", chiave=str(uuid.uuid4()), costo=costo,
                        versione=voce.get("versione", 0) + 1, status_url=None)
            self.salva()
            return voce["chiave"]

    def rimborsa(self, n, stato):
        with blocco:
            voce = self.dati["carte"][str(n)]
            self.dati["spesa"] = round(max(0.0, self.dati["spesa"] - voce.get("costo", 0)), 4)
            voce.update(stato=stato, costo=0)
            self.salva()


def file_carta(n):
    return os.path.join(CARTE, "%03d.webp" % n)


def salva_webp(dati, percorso):
    from PIL import Image, ImageOps
    im = ImageOps.fit(Image.open(io.BytesIO(dati)).convert("RGB"), (600, 900), Image.LANCZOS)
    for qualita in range(84, 29, -6):
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=qualita, method=6)
        if buf.tell() <= PESO_MAX:
            break
    with open(percorso + ".tmp", "wb") as f:
        f.write(buf.getvalue())
    os.replace(percorso + ".tmp", percorso)
    return buf.tell()


# Il secondo mazzo dipinge le stesse scene come maiolica, in tinta col tabellone.
STILE_MAIOLICA = (", dipinta a mano su un pannello di piastrelle di maiolica italiana: smalto bianco caldo, "
                  "pennellate blu cobalto, verde ramina, giallo antimonio e bruno manganese, fughe sottili tra le "
                  "piastrelle, craquelé, piccole volute blu agli angoli, visto di fronte a tutto campo, "
                  "nessun testo, nessun numero, nessun logo, nessun personaggio noto, nessuna imitazione di artisti")
MAZZO = "gouache"


def usa_mazzo(nome):
    """Cartella, originali e stato separati; il tetto di spesa resta uno per tutti i mazzi."""
    global MAZZO, CARTE, ORIGINALI, STATO, TETTO_USD
    if nome == "gouache":
        return
    MAZZO = nome
    altro = Stato().dati["spesa"]
    CARTE = os.path.join(RADICE, "assets", nome)
    ORIGINALI = os.path.join(RADICE, "strumenti", "originali", nome)
    STATO = os.path.join(RADICE, "strumenti", ".stato-%s.json" % nome)
    TETTO_USD = TETTO_USD - altro


def corpo_richiesta(carta):
    prompt = carta["prompt"] if MAZZO == "gouache" else carta["scena"] + STILE_MAIOLICA
    return {"prompt": prompt, "aspect_ratio": "2:3", "resolution": "1k"}


def genera(carta, stato, costo, rifare):
    n = carta["id"]
    voce = stato.voce(n)
    if voce.get("stato") not in IN_SOSPESO:
        if os.path.exists(file_carta(n)) and not rifare:
            return None
        if ferma.is_set():
            raise TettoRaggiunto("interrotto")
        stato.prenota(n, costo)
        voce = stato.voce(n)
    url = voce.get("status_url")
    if not url:  # invio (o nuovo invio con la STESSA chiave: non si paga due volte)
        try:
            r = richiesta("POST", "%s/%s" % (API, MODELLO), corpo_richiesta(carta),
                          {"Idempotency-Key": voce["chiave"]})
        except RuntimeError as e:
            codice = getattr(e, "codice", None)
            if codice and 400 <= codice < 500 and codice != 429:
                stato.rimborsa(n, "rifiutata")
                if codice in (401, 403):
                    ferma.set()
            raise
        url = r.get("status_url") or "%s/requests/%s/status" % (API, r["request_id"])
        stato.aggiorna(n, stato="inviata", status_url=url, request_id=r.get("request_id"))
    pausa, inizio = 2.0, time.time()
    while True:
        r = richiesta("GET", url)
        s = r.get("status")
        if s == "completed":
            dati = richiesta("GET", r["images"][0]["url"], auth=False, grezzo=True)
            os.makedirs(ORIGINALI, exist_ok=True)
            with open(os.path.join(ORIGINALI, "%03d.img" % n), "wb") as f:
                f.write(dati)
            peso = salva_webp(dati, file_carta(n))
            stato.aggiorna(n, stato="fatta")
            return peso
        if s in ("failed", "nsfw", "canceled"):
            stato.rimborsa(n, s)  # non addebitate; la prossima volta nuova chiave
            raise RuntimeError("stato %s %s" % (s, r.get("error", "")))
        if time.time() - inizio > 600:
            raise RuntimeError("tempo scaduto: rilancia lo script per riprendere")
        time.sleep(pausa)
        pausa = min(10.0, pausa * 1.4)


def numeri(testo):
    scelti = set()
    for parte in (testo or "").split(","):
        if "-" in parte:
            a, b = parte.split("-")
            scelti.update(range(int(a), int(b) + 1))
        elif parte.strip():
            scelti.add(int(parte))
    return scelti


def main():
    global AUTH
    ap = argparse.ArgumentParser(description="Genera le carte illustrate")
    ap.add_argument("--solo", help="es. 1,2,10-15")
    ap.add_argument("--rifai", help="carte da rigenerare, es. 5,12")
    ap.add_argument("--stima", action="store_true", help="mostra il prezzo e termina")
    ap.add_argument("--paralleli", type=int, default=4)
    ap.add_argument("--mazzo", choices=["gouache", "maiolica"], default="gouache")
    a = ap.parse_args()
    usa_mazzo(a.mazzo)
    with open(os.path.join(RADICE, "strumenti", "prompts.json"), encoding="utf-8") as f:
        carte = json.load(f)
    rifare = numeri(a.rifai)
    scelti = numeri(a.solo) | rifare
    if scelti:
        carte = [c for c in carte if c["id"] in scelti]
    os.makedirs(CARTE, exist_ok=True)
    stato = Stato()
    da_fare = [c for c in carte if c["id"] in rifare or not os.path.exists(file_carta(c["id"]))
               or stato.voce(c["id"]).get("stato") in IN_SOSPESO]
    if not da_fare:
        print("Niente da fare: le carte richieste esistono gia'.")
        return
    AUTH = leggi_chiavi()
    stima = richiesta("POST", "%s/estimate/%s" % (API, MODELLO), corpo_richiesta(da_fare[0]))
    costo = float(stima["usd"])
    print("Carte da fare: %d | %.3f USD l'una | ~%.2f USD | gia' speso ~%.2f di %.2f"
          % (len(da_fare), costo, costo * len(da_fare), stato.dati["spesa"], TETTO_USD), flush=True)
    if a.stima:
        return
    errori = []
    with ThreadPoolExecutor(max_workers=a.paralleli) as gruppo:
        lavori = {gruppo.submit(genera, c, stato, costo, c["id"] in rifare): c for c in da_fare}
        for lavoro in as_completed(lavori):
            n = lavori[lavoro]["id"]
            try:
                peso = lavoro.result()
                if peso:
                    print("  ok  %03d  %d KB" % (n, peso // 1000), flush=True)
            except TettoRaggiunto as e:
                ferma.set()
                errori.append(n)
                print("  STOP %03d: %s" % (n, e), flush=True)
            except Exception as e:
                errori.append(n)
                print("  ERR %03d: %s" % (n, str(e)[:200]), flush=True)
    print("Spesa stimata totale: %.2f USD. Errori: %s" % (stato.dati["spesa"], sorted(errori) or "nessuno"))
    if errori:
        sys.exit(1)


if __name__ == "__main__":
    main()

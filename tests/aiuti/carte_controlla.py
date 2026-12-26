# -*- coding: utf-8 -*-
"""Esamina assets/cards e stampa un JSON; il giudizio lo dà carte.test.js.

Uso: python tests/aiuti/carte_controlla.py <cartella delle carte>

Due carte sono "visivamente uguali" se l'impronta percettiva (DCT, 63 bit) differisce
in al massimo SOGLIA_BIT bit, oppure se le miniature a colori differiscono in media
di meno di SOGLIA_COLORE livelli su 255.
"""
import io
import json
import math
import os
import sys

from PIL import Image, ImageEnhance, ImageStat

SOGLIA_BIT = 10
SOGLIA_COLORE = 10.0
LATO, FREQ = 32, 8
COSENI = [[math.cos((2 * x + 1) * u * math.pi / (2 * LATO)) for x in range(LATO)] for u in range(FREQ)]


def impronta(im):
    """Impronta percettiva: segni delle basse frequenze rispetto alla mediana."""
    punti = list(im.convert("L").resize((LATO, LATO), Image.LANCZOS).tobytes())
    righe = [[sum(punti[y * LATO + x] * COSENI[u][x] for x in range(LATO)) for u in range(FREQ)]
             for y in range(LATO)]
    coeff = [sum(righe[y][u] * COSENI[v][y] for y in range(LATO))
             for v in range(FREQ) for u in range(FREQ)][1:]  # senza la luminosità media
    mediana = sorted(coeff)[len(coeff) // 2]
    return [c > mediana for c in coeff]


def miniatura(im):
    return im.convert("RGB").resize((LATO, LATO), Image.LANCZOS).tobytes()


def confronta(a, b):
    bit = sum(x != y for x, y in zip(a[0], b[0]))
    colore = sum(abs(x - y) for x, y in zip(a[1], b[1])) / len(a[1])
    return bit, round(colore, 2)


def uguali(bit, colore):
    return bit <= SOGLIA_BIT or colore < SOGLIA_COLORE


def main(cartella):
    attesi = ["%03d.webp" % n for n in range(1, 101)]
    presenti = sorted(os.listdir(cartella))
    esito = {
        "mancanti": [f for f in attesi if f not in presenti],
        "estranei": [f for f in presenti if f not in attesi],
        "carte": [], "rotte": [], "simili": [], "autoprova": [],
    }
    firme = {}
    for nome in attesi:
        if nome not in presenti:
            continue
        percorso = os.path.join(cartella, nome)
        try:
            with Image.open(percorso) as im:
                formato = im.format
                im.load()
                firme[nome] = (impronta(im), miniatura(im))
                esito["carte"].append({
                    "nome": nome, "formato": formato, "larghezza": im.width, "altezza": im.height,
                    "byte": os.path.getsize(percorso),
                    "contrasto": round(ImageStat.Stat(im.convert("L")).stddev[0], 2),
                })
                # Autoprova del rilevatore: la stessa carta ricompressa e ritoccata.
                if len(esito["autoprova"]) < 10:
                    ritocco = ImageEnhance.Brightness(im.convert("RGB").resize((540, 810))).enhance(1.04)
                    buf = io.BytesIO()
                    ritocco.save(buf, "WEBP", quality=40)
                    copia = Image.open(buf)
                    bit, colore = confronta(firme[nome], (impronta(copia), miniatura(copia)))
                    esito["autoprova"].append({"nome": nome, "bit": bit, "colore": colore,
                                               "riconosciuta": uguali(bit, colore)})
        except Exception as e:  # file incompleto o non leggibile
            esito["rotte"].append("%s: %s" % (nome, e))
    nomi = sorted(firme)
    for i, a in enumerate(nomi):
        for b in nomi[i + 1:]:
            bit, colore = confronta(firme[a], firme[b])
            if uguali(bit, colore):
                esito["simili"].append({"a": a, "b": b, "bit": bit, "colore": colore})
    print(json.dumps(esito))


if __name__ == "__main__":
    main(sys.argv[1])

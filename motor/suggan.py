"""Suggan, storprintern i Gruvan. Alla som är inne ser samma utskrift och samma strul, för läget finns här på servern.

  las()             läget just nu, med hur gammalt det är i sekunder
  gor("print")      en slumpad bild ur arkivet, eller strul
  gor("ring")       teknikern kommer, lagar och går igen

Bilder som har märkts "random print på gruv" i bildregistret går först. Sedan tas de som står i ../privat/bildregister/suggan-start.json,
en lista som är genomgången så att inget privat hamnar framför en gäst. Resten av arkivet används aldrig. Texterna, vem som ringer och vem som
lagar står i ../privat/suggan.json.
"""

import random
import threading
import time

import bilder

UTMATNING, LAGAD, GATT = 6, 15, 24   # sekunder: pappret är ute, teknikern är klar, teknikern har gått
STRUL = 0.2
LAS = threading.Lock()
_l = {"nr": 0, "fil": None, "nar": 0.0, "trasig": False, "larm": None, "ord": "", "sedan": 0, "fel": "", "samtal": [], "tack": ""}
_skrivna = []


def _bild():
    start = set(bilder._json(bilder.PRIVAT / "bildregister" / "suggan-start.json").get("filer", []))
    alla = [b for b in bilder.alla() if b["utskrift"] or b["fil"] in start]
    if alla and all(b["fil"] in _skrivna for b in alla):   # alla har varit ute, börja om
        _skrivna.clear()
    nya = [b for b in alla if b["fil"] not in _skrivna]
    val = [b for b in nya if b["utskrift"]] or nya or alla
    if not val:
        raise ValueError("Det finns inga bilder att skriva ut än")
    fil = random.choice(val)["fil"]
    _skrivna.append(fil)
    return fil


def las():
    with LAS:
        return _las()


def _las():
    nu, t = time.monotonic(), bilder._json(bilder.PRIVAT / "suggan.json")
    tekniker = None
    if _l["larm"] is not None:
        alder = nu - _l["larm"]
        if alder >= LAGAD and _l["trasig"]:
            _l.update(trasig=False, sedan=0)
        if alder < GATT:
            tekniker = {"alder": round(alder, 2), "ord": _l["ord"]}
        else:
            _l["larm"] = None
    return {"nr": _l["nr"], "fil": _l["fil"], "alder": round(nu - _l["nar"], 2), "trasig": _l["trasig"], "tekniker": tekniker,
            "fel": _l["fel"], "samtal": _l["samtal"], "tack": _l["tack"],
            "vem": {"hjalp": t.get("hjalp"), "tekniker": t.get("tekniker") or {"namn": "Teknikern", "modell": ""}}, "tider": [UTMATNING, LAGAD, GATT]}


def gor(vad):
    with LAS:
        lage, nu = _las(), time.monotonic()
        if vad == "print":
            if _l["trasig"] or (_l["fil"] and lage["alder"] < UTMATNING):
                return lage   # någon annan hann före
            _l.update(nr=_l["nr"] + 1, nar=nu)
            if _l["sedan"] >= 2 and random.random() < STRUL:   # aldrig direkt efter en lagning
                t = bilder._json(bilder.PRIVAT / "suggan.json")
                _l.update(trasig=True, fil=None, fel=random.choice(t.get("fel") or ["Pappret har fastnat."]),
                          samtal=random.choice(t.get("samtal") or [["Jag ringer teknikern."]]), tack=t.get("tack", ""))
            else:
                _l.update(fil=_bild(), sedan=_l["sedan"] + 1)
        elif vad == "ring":
            if _l["trasig"] and _l["larm"] is None:
                _l.update(larm=nu, ord=random.choice(["Färdigt", "Lagat"]))
        else:
            raise ValueError("Okänt")
        return _las()

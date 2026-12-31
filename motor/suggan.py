"""Suggan, storprintern i Gruvan. Alla som är inne ser samma utskrift och samma strul, för läget finns här på servern.

  las()             läget just nu, med hur gammalt det är i sekunder
  gor("print")      en slumpad bild ur arkivet, eller strul
  gor("ring")       figuren ringer, och sedan kommer teknikern, lagar och går igen

Bilder som har märkts "random print på gruv" i bildregistret går först. Sedan tas de som står i ../privat/bildregister/suggan-start.json,
en lista som är genomgången så att inget privat hamnar framför en gäst. Resten av arkivet används aldrig. Texterna, vem som ringer och vem som
lagar står i ../privat/suggan.json. Finns replikerna inspelade, se "ljud" i den filen, väntar teknikern tills samtalet är slut.
"""

import random
import threading
import time
import wave

import bilder

UTMATNING, LAGAD, GATT = 6, 15, 24   # sekunder: pappret är ute, teknikern är klar, teknikern har gått
STRUL = 0.2
LAS = threading.Lock()
_l = {"nr": 0, "fil": None, "nar": 0.0, "trasig": False, "larm": None, "ord": "", "sedan": 0, "fel": "", "samtal": [], "tack": "", "vantan": 0}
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


def _rad(text, t):
    """{text, ljud, tid}: repliken, var den finns inspelad och hur länge den syns. Bara den ordagranna repliken får ljudet."""
    j = t.get("ljud") or {}
    if text in j.get("rader", []):
        fil = (bilder.LJUD or bilder.PRIVAT / "ljud") / j["mapp"] / f"{j['rader'].index(text) + 1:02}.wav"
        try:
            with wave.open(str(fil)) as w:
                return {"text": text, "ljud": [j["mapp"], fil.name], "tid": round(w.getnframes() / w.getframerate() + 0.6, 2)}
        except (OSError, EOFError, wave.Error):   # inte inspelad än
            pass
    return {"text": text, "ljud": None, "tid": 3.5}


def las():
    with LAS:
        return _las()


def _las():
    nu, t = time.monotonic(), bilder._json(bilder.PRIVAT / "suggan.json")
    tekniker = None
    if _l["larm"] is not None:
        alder = nu - _l["larm"]
        if alder >= LAGAD + _l["vantan"] and _l["trasig"]:
            _l.update(trasig=False, sedan=0)
        if alder < GATT + _l["vantan"]:
            tekniker = {"alder": round(alder, 2), "ord": _l["ord"]}
        else:
            _l["larm"] = None
    return {"nr": _l["nr"], "fil": _l["fil"], "alder": round(nu - _l["nar"], 2), "trasig": _l["trasig"], "tekniker": tekniker,
            "fel": _l["fel"], "samtal": _l["samtal"], "tack": _l["tack"],
            "vem": {"hjalp": t.get("hjalp"), "tekniker": t.get("tekniker") or {"namn": "Teknikern", "modell": ""}}, "tider": [UTMATNING, LAGAD, GATT, _l["vantan"]]}


def gor(vad):
    with LAS:
        lage, nu = _las(), time.monotonic()
        if vad == "print":
            if _l["trasig"] or (_l["fil"] and lage["alder"] < UTMATNING):
                return lage   # någon annan hann före
            if _l["sedan"] >= 2 and random.random() < STRUL:   # aldrig direkt efter en lagning
                t = bilder._json(bilder.PRIVAT / "suggan.json")
                _l.update(nr=_l["nr"] + 1, nar=nu, trasig=True, fil=None, fel=random.choice(t.get("fel") or ["Pappret har fastnat."]),
                          samtal=random.choice(t.get("samtal") or [["Jag ringer teknikern."]]), tack=t.get("tack", ""))
                _l["samtal"], _l["tack"] = [_rad(x, t) for x in _l["samtal"]], _rad(_l["tack"], t)
                _l["vantan"] = max(0, round(sum(x["tid"] for x in _l["samtal"]) - 7, 2))
            else:
                _l.update(fil=_bild(), nr=_l["nr"] + 1, nar=nu, sedan=_l["sedan"] + 1)   # finns ingen bild ändras inget
        elif vad == "ring":
            if _l["trasig"] and _l["larm"] is None:
                _l.update(larm=nu, ord=random.choice(["Färdigt", "Lagat"]))
        else:
            raise ValueError("Okänt")
        return _las()

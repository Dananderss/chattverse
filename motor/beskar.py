"""Beskärningen på /croppa/ och bildspelen på skärmarna i världen.

Vilka bilder som hör till vilket bildspel står i ../privat/beskuret/album.json: {id: {"namn", "bilder": [{"nr", "beskaras"}]}}.
Vad som är gjort står i lage.json i samma mapp: {nr: {"klart", "ram"}}. De beskurna bilderna är kopior i ../privat/beskuret/bilder,
med samma filnamn som originalet. Originalen i ../privat/chatt ändras aldrig.
"""

import base64
import json
import os
import re
import threading
from pathlib import Path

import bilder

LAS = threading.Lock()
STORST = 40_000_000


def mapp():
    return bilder.PRIVAT / "beskuret"


def _json(namn):
    return bilder._json(mapp() / namn)


def _spara(namn, data):
    mapp().mkdir(parents=True, exist_ok=True)
    ny = mapp() / f"{namn}.ny"
    ny.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(ny, mapp() / namn)


def fil(namn):
    return mapp() / "bilder" / Path(namn).name


def _version(f):
    return f"?v={f.stat().st_mtime_ns // 1_000_000}"


def album():
    finns, lage, ut = {b["nr"]: b for b in bilder.alla()}, _json("lage.json"), []
    for id_, a in _json("album.json").items():
        rader = []
        for b in a["bilder"]:
            if not (bild := finns.get(b["nr"])):
                continue   # märkt DELETE, eller finns inte
            l, f = lage.get(str(b["nr"]), {}), fil(bild["fil"])
            rader.append({"nr": b["nr"], "fil": bild["fil"], "beskaras": bool(b.get("beskaras", True)), "klart": bool(l.get("klart")), "ram": l.get("ram"),
                          "beskuren": f"/media/beskuret/{bild['fil']}{_version(f)}" if l.get("ram") and f.is_file() else None})
        ut.append({"id": id_, "namn": a["namn"], "bilder": rader})
    return ut


def bildspel():
    """{id: {"namn", "bilder": [adresser]}} med det som är färdigt, eller inte behöver beskäras."""
    return {a["id"]: {"namn": a["namn"], "bilder": [b["beskuren"] or f"/media/chatt/{b['fil']}" for b in a["bilder"] if b["klart"] or not b["beskaras"]]}
            for a in album()}


def spara(nr, klart, ram=None, bild=None):
    """Med ram och bild sparas en beskuren kopia. Utan dem gäller originalet."""
    post = next((b for b in bilder.alla() if b["nr"] == nr), None)
    if not post:
        raise ValueError("Bilden finns inte")
    if ram is not None:
        ram = [int(x) for x in ram]
        if len(ram) != 4 or min(ram) < 0 or min(ram[2:]) < 1:
            raise ValueError("Ramen är fel")
        data = base64.b64decode(bild, validate=True)
        if len(data) > STORST or not (data.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")) or data[8:12] == b"WEBP"):
            raise ValueError("Inte en bild")
    with LAS:
        if ram is not None:
            f = fil(post["fil"])
            f.parent.mkdir(parents=True, exist_ok=True)
            ny = f.with_name(f.name + ".ny")
            ny.write_bytes(data)
            os.replace(ny, f)
        lage = _json("lage.json")
        lage[str(nr)] = {"klart": bool(klart), "ram": ram}
        _spara("lage.json", lage)
    return album()


def oppna_igen(nr):
    with LAS:
        lage = _json("lage.json")
        if str(nr) in lage:
            lage[str(nr)]["klart"] = False
            _spara("lage.json", lage)
    return album()


def lagg(id_, text):
    """Lägger till bilder i ett album, till exempel "145, 147 till 150"."""
    nya = []
    for a, b in re.findall(r"(\d+)(?:\s*(?:till|-)\s*(\d+))?", str(text)[:2000]):
        nya += range(int(a), min(int(b or a), int(a) + 50) + 1)
    finns = {b["nr"] for b in bilder.alla()}
    saknas = [n for n in nya if n not in finns]
    if saknas or not nya:
        raise ValueError(f"Hittar inte bild {', '.join(map(str, saknas))}" if saknas else "Skriv ett eller flera bildnummer")
    with LAS:
        alla = _json("album.json")
        har = {b["nr"] for b in alla[id_]["bilder"]}
        alla[id_]["bilder"] += [{"nr": n, "beskaras": True} for n in dict.fromkeys(nya) if n not in har]
        _spara("album.json", alla)
    return album()


def ta_bort(id_, nr):
    with LAS:
        alla = _json("album.json")
        alla[id_]["bilder"] = [b for b in alla[id_]["bilder"] if b["nr"] != nr]
        _spara("album.json", alla)
    return album()


def andra(d):
    gor = d["gor"]
    if gor == "spara":
        return spara(int(d["nr"]), True, d.get("ram"), d.get("bild"))
    if gor == "igen":
        return oppna_igen(int(d["nr"]))
    if gor == "lagg":
        return lagg(d["album"], d["text"])
    if gor == "bort":
        return ta_bort(d["album"], int(d["nr"]))
    raise ValueError("Okänt")

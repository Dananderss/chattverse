"""Bilderna i chatten, för "Placera poster" och för karaktärernas förlagor.

Beskrivningarna kommer från bildregistret i ../privat/bildregister. Namn, anteckningar och chattrader som hör till en bild
lämnas aldrig ut härifrån, bara kategori och beskrivning. Bilder märkta DELETE är helt borta ur listan.
"""

import csv
import hashlib
import json
import re
import threading
from pathlib import Path

PRIVAT = Path(__file__).resolve().parent.parent / "privat"
SORTER = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
LJUD = None   # en annan mapp för ljuden, till exempel när man provar
LAS = threading.Lock()
_minne = {}


def _json(fil):
    return json.loads(fil.read_text(encoding="utf-8-sig")) if fil.is_file() else {}


def _svar(fil):
    ut = {}
    for rad in fil.read_text(encoding="utf-8-sig").splitlines() if fil.is_file() else []:
        try:
            d = json.loads(rad)
            ut[d["chattnamn"]] = d
        except (ValueError, KeyError):   # sista raden kan vara halvskriven medan bilderna sorteras
            continue
    return ut


def _register(fil):
    if not fil.is_file():
        return {}
    with fil.open(encoding="utf-8-sig", newline="") as f:
        return {r.get("gammalt namn", ""): r for r in csv.DictReader(f, delimiter=";")}


def _delete(rader, rattelser, tillagg):
    """Filnamnen som är märkta DELETE, var märket än står."""
    ut = {n for n, v in rattelser.items() if "DELETE" in str(v)}
    ut |= {n for n, v in tillagg.items() if "DELETE" in json.dumps(v, ensure_ascii=False)}
    return ut | {n for n, r in rader.items() if any("DELETE" in str(v) for v in r.values())}


def _summa(fil):
    return hashlib.sha1(fil.read_bytes()).hexdigest()


def alla():
    """[{fil, nr, tid, kategori, text, utskrift}], nyast först."""
    reg, mapp = PRIVAT / "bildregister", PRIVAT / "chatt"
    kallor = [reg / n for n in ("register.csv", "rattelser.json", "tillagg.json", "svar.jsonl")]
    nyckel = (str(PRIVAT), *(f.stat().st_mtime_ns if f.is_file() else 0 for f in (*kallor, mapp)))
    with LAS:
        if _minne.get("nyckel") == nyckel:
            return _minne["lista"]
        rader, rattelser, tillagg, svar = _register(kallor[0]), _json(kallor[1]), _json(kallor[2]), _svar(kallor[3])
        filer = {f.name: f for f in mapp.iterdir() if f.suffix.lower() in SORTER} if mapp.is_dir() else {}
        gruv = {n for n, r in rader.items() if "random print" in (r.get("print") or "").lower()}   # går först i Suggan
        gruv |= {n for d in (rattelser, tillagg) for n, v in d.items() if "random print" in json.dumps(v, ensure_ascii=False).lower()}
        bort = _delete(rader, rattelser, tillagg)
        # Samma bild kan ha skickats flera gånger. Då är alla kopior borttagna.
        borta = [filer[n] for n in bort if n in filer]
        storlekar, summor = {f.stat().st_size for f in borta}, {_summa(f) for f in borta}
        ut = []
        for namn, f in filer.items():
            if namn in bort or (f.stat().st_size in storlekar and _summa(f) in summor):
                continue
            nr, m = re.match(r"0*(\d+)-", namn), re.search(r"(\d{4}-\d\d-\d\d)(?:-| at | kl\. )(\d\d)[-.](\d\d)", namn)
            r, s = rader.get(namn, {}), svar.get(namn, {})
            ut.append({"fil": namn, "nr": int(nr[1]) if nr else 0, "tid": f"{m[1]} {m[2]}:{m[3]}" if m else "",
                       "utskrift": namn in gruv, "kategori": r.get("kategori") or s.get("kategori") or "",
                       "text": (r.get("beskrivning") or s.get("beskrivning") or "").strip()})
        ut.sort(key=lambda b: (b["tid"], b["nr"]), reverse=True)
        _minne.update(nyckel=nyckel, lista=ut)
        return ut


def mini(namn):
    """Den lilla bilden, eller originalet om det inte finns någon."""
    namn = Path(namn).name
    liten = PRIVAT / "bildregister" / "mini" / f"{namn}.jpg"
    return liten if liten.is_file() else PRIVAT / "chatt" / namn


def ljud():
    """{mapp: [filer]} för lätena i ../privat/ljud, en mapp för varje figur eller läte."""
    rot = LJUD or PRIVAT / "ljud"
    ut = {}
    for mapp in sorted(rot.iterdir()) if rot.is_dir() else []:
        if mapp.is_dir() and re.fullmatch(r"[\wåäö-]+", mapp.name):
            if filer := [f.name for f in sorted(mapp.iterdir()) if re.fullmatch(r"[\wåäö -]+\.(?:wav|ogg|opus|mp3|m4a)", f.name, re.I)]:
                ut[mapp.name] = filer
    return ut

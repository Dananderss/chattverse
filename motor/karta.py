"""Kartan där Dan ritar hur staden ska se ut. Den ändrar inget i världen.

  ../privat/karta/karta.json     {"klar": tid eller null, "bakgrund": {...}, "lista": [platser att ställa ut], "former": [...]}
  ../privat/karta/flygbild.png   bilden under kartan
  ../privat/karta/aldre/         äldre versioner, högst en var tionde minut

En form har id, typ, namn, notis, niva (mark, under eller luft) och punkter [[x, z], ...] i meter, samma som i världen:
x växer åt öster och z åt söder.
"""

import json
import os
import shutil
import threading
import time
from pathlib import Path

MAPP = Path(__file__).resolve().parent.parent / "privat" / "karta"
FIL = MAPP / "karta.json"
BILD = MAPP / "flygbild.png"
TOM = {"klar": None, "bakgrund": {"x": -182, "z": -254, "bredd": 365, "syns": True, "styrka": 0.6}, "lista": [], "former": []}
LAS = threading.Lock()


def _rev():
    return str(FIL.stat().st_mtime_ns) if FIL.is_file() else "0"


def las():
    with LAS:
        return {"rev": _rev(), "bild": BILD.is_file(), "karta": json.loads(FIL.read_text(encoding="utf-8")) if FIL.is_file() else TOM}


def spara(karta, rev):
    """rev är versionen som ändringen utgår från. Har någon annan sparat sedan dess sparas inget."""
    if not isinstance(karta, dict) or not all(isinstance(karta.get(k), list) for k in ("former", "lista")):
        raise ValueError("Kartan går inte att spara")
    data = json.dumps(karta, ensure_ascii=False, indent=1).encode("utf-8")
    if len(data) > 5_000_000:
        raise ValueError("Kartan är för stor")
    with LAS:
        if _rev() != rev:
            return {"konflikt": True}
        aldre = MAPP / "aldre"
        aldre.mkdir(parents=True, exist_ok=True)
        senast = max((f.stat().st_ctime for f in aldre.glob("karta-*.json")), default=0)
        if FIL.is_file() and time.time() - senast > 600:
            shutil.copyfile(FIL, aldre / f"karta-{time.strftime('%Y%m%d-%H%M%S')}.json")
        tmp = FIL.with_name("karta.json.tmp")
        tmp.write_bytes(data)
        os.replace(tmp, FIL)
        return {"rev": _rev()}

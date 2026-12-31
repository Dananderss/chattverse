"""Todo-listan på /todo/, bara från den egna datorn.

Punkterna står i ../privat/planering/todo.json. Det som bockas av och svaras sparas för sig, i todo-svar.json i samma mapp,
så att den som fyller på listan aldrig kan råka skriva över ett svar.

oppna(vad) öppnar en fil eller mapp på datorn. Bara de som står i OPPNA går att öppna. Inga sökvägar tas emot utifrån.
"""

import json
import os
import re
import socket
import threading
import time
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
MAPP = ROT / "privat" / "planering"
STADEN = 8791   # förhandsvisningens port, se nya-staden.bat
OPPNA = {
    "nya-staden": ("Starta nya staden", ROT / "privat" / "nystad" / "nya-staden.bat"),
    "starta": ("Starta den vanliga världen", ROT / "motor" / "starta.bat"),
    "alias": ("Öppna alias.md", ROT / "privat" / "lore" / "alias.md"),
    "planering": ("Öppna mappen med planeringen", MAPP),
    "lore": ("Öppna mappen med loren", ROT / "privat" / "lore"),
    "ljud-prov": ("Öppna mappen med ljudproven", ROT / "privat" / "ljud-prov"),
}
STATUS = ("vantar", "vanta-med", "klart")
LAS = threading.Lock()
_senast = {}


def _json(namn):
    fil = MAPP / namn
    return json.loads(fil.read_text(encoding="utf-8-sig")) if fil.is_file() else {}


def _lank(till):
    """Bara sidor på den här servern och vanliga webbadresser."""
    return till if isinstance(till, str) and re.match(r"/(?![/\\])|https://", till) else None


def igang(port=STADEN):
    with socket.socket() as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def las():
    svar, ut = _json("todo-svar.json"), []
    for p in _json("todo.json").get("punkter", []):
        mitt = svar.get(p["id"], {})
        ut.append({"id": p["id"], "rubrik": p["rubrik"], "text": p.get("text", ""), "stad": p.get("stad", ""),
                   "status": p["status"] if p.get("status") in STATUS else "vantar", "klart": bool(mitt.get("klart")), "svar": mitt.get("svar", []),
                   "lankar": [{"text": str(x.get("text") or x["till"]), "till": x["till"]} for x in p.get("lankar", []) if _lank(x.get("till"))],
                   "oppna": [{"vad": o, "text": OPPNA[o][0]} for o in p.get("oppna", []) if o in OPPNA]})
    return {"punkter": ut, "staden": igang(), "port": STADEN}


def spara(id_, klart=None, text=""):
    if not any(p["id"] == id_ for p in _json("todo.json").get("punkter", [])):
        raise ValueError("Punkten finns inte längre. Ladda om sidan.")
    with LAS:
        alla = _json("todo-svar.json")
        mitt = alla.setdefault(id_, {"klart": False, "svar": []})
        if klart is not None:
            mitt["klart"] = bool(klart)
        if text := str(text).strip()[:4000]:
            mitt["svar"].append({"tid": time.strftime("%Y-%m-%d %H:%M"), "text": text})
        ny = MAPP / "todo-svar.json.ny"
        ny.write_text(json.dumps(alla, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(ny, MAPP / "todo-svar.json")
    return las()


def oppna(vad, tyst=False):
    """Startar inte samma sak två gånger i rad om någon dubbelklickar."""
    if vad not in OPPNA:
        raise ValueError("Det går inte att öppna härifrån")
    fil = OPPNA[vad][1]
    if not fil.exists():
        raise ValueError("Filen finns inte")
    with LAS:
        if time.monotonic() - _senast.get(vad, -99) < 5:
            return {"ok": True}
        _senast[vad] = time.monotonic()
    if tyst and vad == "nya-staden":
        if not igang():
            os.startfile(fil, "open", "--tyst")
    else:
        os.startfile(fil)
    return {"ok": True}

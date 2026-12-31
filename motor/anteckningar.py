"""Dans anteckningar från spelet: en skärmbild att rita på, en text och var i världen det var.

Alla städer skriver till samma mapp, ../privat/anteckningar/, även när de körs samtidigt:
  A001.json   en anteckning: text, tid, stad, plats, vad Dan siktade på, status och svar från Claude
  A001.jpg    skärmbilden med det som är ritat
  LOGG.md     allt i läsbar form. Skrivs om vid varje ändring.
  borttagna/  det som tagits bort på sidan
Sidan finns på /anteckningar/, bara från den egna datorn.

  python anteckningar.py                       det som inte är åtgärdat
  python anteckningar.py klar A001 "Lagat så"   markerar som åtgärdad, med ett svar till Dan
  python anteckningar.py svara A001 "En fråga"  svarar utan att markera
"""

import base64
import json
import os
import re
import sys
import threading
import time
from pathlib import Path

MAPP = Path(os.environ.get("VERSE_ANTECKNINGAR") or Path(__file__).resolve().parent.parent / "privat" / "anteckningar")
STAD = "Den vanliga världen"   # nya staden sätter sitt eget namn
LAS = threading.Lock()


def _fil(id_):
    if not re.fullmatch(r"A\d{3,6}", str(id_)):
        raise ValueError("Anteckningen finns inte")
    return MAPP / f"{id_}.json"


def bild(id_):
    return _fil(id_).with_suffix(".jpg")


def _las(fil):
    for forsok in range(10):   # filen kan just då bytas ut av en annan stad
        try:
            return json.loads(fil.read_text(encoding="utf-8"))
        except (PermissionError, json.JSONDecodeError):
            if forsok == 9:
                raise
            time.sleep(0.05)


def _skriv(fil, text):
    ny = fil.with_name(f"{fil.name}.{os.getpid()}.ny")
    ny.write_text(text, encoding="utf-8")
    for forsok in range(10):
        try:
            return os.replace(ny, fil)
        except PermissionError:
            if forsok == 9:
                raise
            time.sleep(0.05)


def alla():
    """Nyast först. En trasig fil hindrar inte de andra från att visas."""
    ut = []
    for f in MAPP.glob("A*.json"):
        try:
            ut.append(_las(f))
        except (OSError, ValueError):
            print(f"{f.name} går inte att läsa", flush=True)
    return sorted(ut, key=lambda a: int(a["id"][1:]), reverse=True)


def _plats(a):
    s, l = a.get("sikte") or {}, a.get("lage") or {}
    return [x for x in (a["stad"], l.get("plats"), "kreativt läge" if a.get("bygger") else "går", s.get("namn") and f"siktar på {s['namn']} ({s['id']})",
                        l.get("markerat") and f"markerat: {l['markerat']}") if x]


def _logg():
    rader = ["# Anteckningar från spelet", "", "Skrivs om av motorn. Ändra på sidan /anteckningar/ i stället.", ""]
    for a in alla():
        rader += [f"## {a['id']}, {'åtgärdad' if a['status'] == 'atgardad' else 'inte åtgärdad'}, {a['tid']}", "", a["text"] or "(bara bild)", "",
                  f"- Var: {', '.join(_plats(a))}", f"- Bild: {a['id']}.jpg", *(f"- {s['fran']}, {s['tid']}: {s['text']}" for s in a["svar"]), ""]
    _skriv(MAPP / "LOGG.md", "\n".join(rader))


def _nasta():
    """Tar nästa lediga nummer. Filen skapas direkt, så att två städer aldrig får samma."""
    MAPP.mkdir(parents=True, exist_ok=True)
    nr = max((int(f.stem[1:]) for m in (MAPP, MAPP / "borttagna") for f in m.glob("A*.json") if f.stem[1:].isdigit()), default=0)
    while True:
        nr += 1
        try:
            os.close(os.open(MAPP / f"A{nr:03}.json", os.O_CREAT | os.O_EXCL))
            return f"A{nr:03}"
        except FileExistsError:
            pass


def ny(data):
    jpg = base64.b64decode(data["bild"], validate=True)
    if not jpg.startswith(b"\xff\xd8\xff"):
        raise ValueError("Inte en JPEG-bild")
    ordbok = lambda x: x if isinstance(x, dict) else {}
    with LAS:
        id_ = _nasta()
        a = {"id": id_, "tid": time.strftime("%Y-%m-%d %H:%M:%S"), "stad": STAD, "text": str(data.get("text", "")).strip()[:20000], "status": "ny",
             "bygger": bool(data.get("bygger")), "sikte": ordbok(data.get("sikte")), "lage": ordbok(data.get("lage")), "svar": []}
        try:
            bild(id_).write_bytes(jpg)
            _skriv(_fil(id_), json.dumps(a, ensure_ascii=False, indent=1))
        except BaseException:
            _fil(id_).unlink(missing_ok=True)
            raise
        _logg()
    return a


def andra(id_, text=None, status=None, svar=None, fran="Claude", fore=None):
    """fore är texten som sidan utgick från. Har den ändrats sedan dess sparas inget."""
    fil = _fil(id_)
    with LAS:
        if not fil.is_file():
            raise ValueError("Anteckningen finns inte längre. Ladda om sidan.")
        a = _las(fil)
        if text is not None:
            if fore is not None and a["text"] != fore:
                raise ValueError("Texten har ändrats på annat håll. Ladda om sidan.")
            a["text"] = str(text).strip()[:20000]
        if status is not None:
            if status not in ("ny", "atgardad"):
                raise ValueError("Okänd status")
            a["status"] = status
        if svar and str(svar).strip():
            a["svar"].append({"fran": fran, "tid": time.strftime("%Y-%m-%d %H:%M"), "text": str(svar).strip()[:20000]})
        _skriv(fil, json.dumps(a, ensure_ascii=False, indent=1))
        _logg()
    return a


def ta_bort(id_):
    """Flyttas till borttagna/, så att inget försvinner av misstag."""
    fil = _fil(id_)
    with LAS:
        if fil.is_file():
            (MAPP / "borttagna").mkdir(exist_ok=True)
            for f in (fil, bild(id_)):
                if f.is_file():
                    os.replace(f, MAPP / "borttagna" / f.name)
            _logg()
    return {"ok": True}


def fran_sidan(data):
    """Det webbläsaren skickar. En ny anteckning har ingen id."""
    if "id" not in data:
        return ny(data)
    if data.get("bort"):
        return ta_bort(data["id"])
    return andra(data["id"], data.get("text"), data.get("status"), data.get("svar"), "Dan", data.get("fore"))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    vad = sys.argv[1:]
    if not vad:
        for a in alla():
            if a["status"] != "atgardad":
                print(f"{a['id']} {a['tid']} | {', '.join(_plats(a))}\n  {a['text'] or '(bara bild)'}\n  {bild(a['id'])}", *(f"  {s['fran']}: {s['text']}" for s in a["svar"]), sep="\n")
    elif vad[0] in ("klar", "svara") and len(vad) >= 2:
        print(andra(vad[1], status="atgardad" if vad[0] == "klar" else None, svar=" ".join(vad[2:]))["id"], "sparad")
    else:
        sys.exit(__doc__)

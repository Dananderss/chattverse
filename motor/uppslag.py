"""Encyklopedin: karaktärer, platser, föremål och händelser i Chattverse.

Varje uppslag är en egen textfil i ../privat/encyklopedi och hamnar aldrig i Git. Filerna går att ändra för hand:

  # Namnet
  typ: Karaktär
  alias: ett annat namn, ett till
  kopplat: Namnet på ett annat uppslag
  plats: Var uppslaget hör hemma, en eller flera
  tema: Lore, Reklam
  objekt: id-i-världen
  modell: modellen-i-katalogen
  status: Utkast

  Fritext om uppslaget.

  ## Källor
  - 2024-05-01 12:30 | Anna: vad som skrevs

  ## Frågor och anteckningar
  - [ ] Claude 2026-12-31 | En öppen fråga?
    - Dan 2026-12-31 | Ett svar.
  - [x] Dan 2026-12-31 | En besvarad fråga.
  - Dan 2026-12-31 | En anteckning.
"""

import hashlib
import os
import re
import shutil
import threading
import time
from pathlib import Path

MAPP = Path(__file__).resolve().parent.parent / "privat" / "encyklopedi"
TYPER = ["Karaktär", "Plats", "Föremål", "Händelse", "Uttryck"]
STATUS = ["Utkast", "Klart"]
FALT = ("typ", "alias", "kopplat", "plats", "tema", "objekt", "modell", "status")
LISTOR = ("alias", "kopplat", "plats", "tema")
LAS = threading.Lock()


def _rad(text, tak=2000):
    return " ".join(str(text).split())[:tak]


def _hel(text, tak=4000):
    """Som _rad, men säger ifrån i stället för att kapa det någon har skrivit."""
    ut = _rad(text, None)
    if len(ut) > tak:
        raise ValueError(f"Texten är {len(ut)} tecken, men högst {tak} får plats: {ut[:40]}…")
    return ut


def _lista(text):
    return [x for x in (_rad(d, 60) for d in str(text).split(",")) if x]


def tolka(id_, text):
    p = {"id": id_, "namn": id_, "typ": TYPER[0], **{k: [] for k in LISTOR}, "objekt": "", "modell": "", "status": STATUS[0],
         "text": "", "kallor": [], "anteckningar": []}
    del_, fri, huvud = "text", [], True
    for rad in text.replace("\r\n", "\n").split("\n"):
        if m := re.match(r"# (.+)", rad):
            p["namn"] = m[1].strip()
        elif m := re.match(r"## (.+)", rad):
            namn = m[1].strip().lower()
            del_ = "kallor" if namn.startswith("käll") else "anteckningar" if namn.startswith("fråg") else "text"
            huvud = False
            if del_ == "text":
                fri.append(rad)
        elif huvud and (m := re.match(r"(\w+):\s*(.*)$", rad)) and m[1].lower() in FALT:
            k = m[1].lower()
            p[k] = _lista(m[2]) if k in LISTOR else m[2].strip()
        elif del_ == "kallor" and (m := re.match(r"\s*- (?:(\d{4}-\d\d-\d\d(?: \d\d:\d\d)?) \| )?(.+)", rad)):
            p["kallor"].append({"tid": m[1] or "", "text": m[2].strip()})
        elif del_ == "anteckningar" and (m := re.match(r"(\s*)- (?:\[([ xX])\] )?(?:(\S[^|]*?) (\d{4}-\d\d-\d\d) \| )?(.+)", rad)):
            a = {"vem": m[3] or "", "tid": m[4] or "", "text": m[5].strip()}
            if m[1] and p["anteckningar"]:
                p["anteckningar"][-1]["svar"].append(a)
            else:
                p["anteckningar"].append({**a, "fraga": m[2] is not None, "klar": (m[2] or "").lower() == "x", "svar": []})
        elif del_ == "text":
            if rad.strip():
                huvud = False
            fri.append(rad)
    p["text"] = "\n".join(fri).strip()
    return p


def skriv(p):
    ut = [f"# {p['namn']}", ""]
    ut += [f"{k}: {', '.join(p[k]) if isinstance(p[k], list) else p[k]}".rstrip() for k in FALT]
    ut += ["", p["text"].strip(), "", "## Källor", ""]
    ut += [f"- {k['tid'] + ' | ' if k['tid'] else ''}{k['text']}" for k in p["kallor"]]
    ut += ["", "## Frågor och anteckningar", ""]
    vem = lambda a: f"{a['vem']} {a['tid']} | " if a["vem"] and a["tid"] else ""
    for a in p["anteckningar"]:
        ut.append("- " + (f"[{'x' if a['klar'] else ' '}] " if a["fraga"] else "") + vem(a) + a["text"])
        ut += [f"  - {vem(s)}{s['text']}" for s in a["svar"]]
    return "\n".join(ut).rstrip() + "\n"


def _las(fil):
    text = fil.read_text(encoding="utf-8-sig")
    return {**tolka(fil.stem, text), "rev": hashlib.sha1(text.encode()).hexdigest()[:12]}


def alla():
    ut = [_las(f) for f in sorted(MAPP.glob("*.md"))]
    return sorted(ut, key=lambda p: p["namn"].lower())


def _id(namn):
    grund = namn.lower().translate(str.maketrans("åäöéü", "aaoeu"))
    grund = re.sub(r"[^a-z0-9]+", "-", grund).strip("-")[:40] or "uppslag"
    if grund in ("con", "nul", "aux", "prn"):   # reserverade filnamn i Windows
        grund += "-1"
    nr, id_ = 1, grund
    while (MAPP / f"{id_}.md").exists():
        nr += 1
        id_ = f"{grund}-{nr}"
    return id_


def _stada(p):
    def ant(a):
        return {"vem": _rad(a.get("vem", ""), 30), "tid": str(a.get("tid", ""))[:10], "text": _hel(a["text"])}
    namn = _hel(p["namn"], 60)
    if not namn:
        raise ValueError("Uppslaget behöver ett namn")
    if len(str(p["text"])) > 20000:
        raise ValueError("Beskrivningen är för lång, högst 20 000 tecken får plats")
    return {"namn": namn, "typ": p["typ"] if p["typ"] in TYPER else TYPER[0],
            "status": p["status"] if p["status"] in STATUS else STATUS[0],
            **{k: [ord_ for x in p[k] if (ord_ := _hel(x, 60).replace(",", " "))] for k in LISTOR}, "objekt": _hel(p["objekt"], 60), "modell": _hel(p["modell"], 60),
            # Rubriker och fältnamn i fritexten skulle annars läsas som något annat nästa gång.
            "text": re.sub(r"^(#+) ", r" \1 ", re.sub(rf"\A({'|'.join(FALT)}):", r"\1 :", str(p["text"]).strip(), flags=re.I), flags=re.M),
            "kallor": [{"tid": str(k.get("tid", ""))[:16], "text": _hel(k["text"])} for k in p["kallor"] if _rad(k["text"])],
            "anteckningar": [{**ant(a), "fraga": bool(a.get("fraga")), "klar": bool(a.get("klar")),
                              "svar": [ant(s) for s in a.get("svar", []) if _rad(s["text"])]}
                             for a in p["anteckningar"] if _rad(a["text"])]}


def spara(p, rev=None):
    """rev är versionen som webbläsaren utgick från. Har filen ändrats sedan dess sparas inget."""
    with LAS:
        MAPP.mkdir(parents=True, exist_ok=True)
        id_ = p.get("id")
        if id_:
            fil = MAPP / f"{id_}.md"
            if not re.fullmatch(r"[a-z0-9-]{1,48}", id_) or not fil.is_file():
                raise ValueError("Uppslaget finns inte längre")
            if (nu := _las(fil))["rev"] != rev:
                return {"konflikt": nu}
            ny = _stada({**nu, **p})   # ett fält som inte skickas med behåller sitt värde
            _undan(fil)
        else:
            ny = _stada({**tolka("", ""), **p})
            fil = MAPP / f"{_id(ny['namn'])}.md"
        tmp = fil.with_suffix(".tmp")
        tmp.write_text(skriv(ny), encoding="utf-8", newline="\n")
        os.replace(tmp, fil)
        return _las(fil)


def _undan(fil):
    aldre = MAPP / "aldre"
    aldre.mkdir(exist_ok=True)
    shutil.copy2(fil, aldre / f"{fil.stem}-{time.strftime('%Y%m%d-%H%M%S')}.md")


def ta_bort(id_, rev):
    """Filen flyttas till mappen aldre, så att den går att hämta tillbaka."""
    with LAS:
        fil = MAPP / f"{id_}.md"
        if not re.fullmatch(r"[a-z0-9-]{1,48}", str(id_)) or not fil.is_file():
            raise ValueError("Uppslaget finns inte längre")
        if (nu := _las(fil))["rev"] != rev:
            return {"konflikt": nu}
        _undan(fil)
        fil.unlink()
    return {"ok": True}


def namngrupper():
    """Namn som betyder samma sak, till sökningen: [["Gruvan", "Jobbet"], ...]"""
    return [[p["namn"], *p["alias"]] for p in alla() if p["alias"]]


def om(text, antal=3):
    """Uppslagen som nämns i texten, för Mäklarens räkning."""
    t = f" {re.sub(r'[^a-zåäöé0-9]+', ' ', text.lower())} "
    return [p for p in alla() if any(f" {n.lower()} " in t or f" {n.lower()}s " in t for n in [p["namn"], *p["alias"]] if len(n) > 2)][:antal]

"""Små sidor för länkar till enskilda saker, så att de går att öppna utan att ladda hela staden. Från den egna datorn.
Gästen når bara /bild och /uppslag, se FAR_LASA i gast.py.

  /lankar            alla uppslag, och ett fält för bildnummer
  /bild/3088         en bild i chatten
  /uppslag/<id>      ett uppslag i encyklopedin, med bilder och källor
  /lyssna/           provrösterna i ../privat/ljud-prov
  /oversikt/         översikten över bilderna i ../privat/bildregister
"""

import re
from html import escape

import bilder
import uppslag

STIL = """body{font:16px/1.5 system-ui;max-width:760px;margin:2rem auto;padding:0 1rem;background:#f5f4ee;color:#1d1d1b}a{color:#1f55c4}
h1{font-size:1.5rem;margin:.6rem 0}h2{font-size:1.05rem;margin:1.6rem 0 .3rem}small{color:#5f5d57}p{white-space:pre-line}
img{max-width:100%;border-radius:6px}.bilder{display:flex;flex-wrap:wrap;gap:8px}.bilder img{height:180px}input,button{font:inherit;padding:.4rem .6rem}
@media(prefers-color-scheme:dark){body{background:#1e2022;color:#eee}a{color:#8fb4ff}small{color:#aaa}}"""


def _sida(rubrik, kropp):
    return (f'<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>{escape(rubrik)}</title>'
            f'<style>{STIL}</style><h1>{escape(rubrik)}</h1>{kropp}</html>')


def bild(nr):
    """Filnamnet för en bild i chatten. Bilder märkta DELETE finns inte."""
    return next((b["fil"] for b in bilder.alla() if b["nr"] == nr), None)


def lankade():
    """[{nr, fil}] för bilderna som uppslagen hänvisar till. Det är de bilderna som en gäst kan slå upp på nummer."""
    nr = {n for p in uppslag.alla() for n in _nummer(_bildstycke(p).partition(":")[2])}
    return [{"nr": b["nr"], "fil": b["fil"]} for b in bilder.alla() if b["nr"] in nr]


def _bildstycke(p):
    return next((s for s in re.split(r"\n{2,}", p["text"]) if re.match(r"Bild(?:er)?\b[^:]*:", s)), "")


def _nummer(text):   # "8005 till 8007, 17394 (affisch)", samma som i karaktarer.js
    ut = []
    for a, b in re.findall(r"(\d+)(?:\s*(?:till|-)\s*(\d+))?", re.sub(r"\([^)]*\)", "", text)):
        ut += range(int(a), min(int(b or a), int(a) + 30) + 1)
    return ut


def lista():
    grupper = {}
    for p in uppslag.alla():
        grupper.setdefault(p["typ"], []).append(p)
    kropp = '<form onsubmit="location=\'/bild/\'+this.nr.value.trim();return false"><label>Bild nummer <input name="nr" inputmode="numeric" required></label> <button>Öppna</button></form>'
    kropp += '<p><a href="/todo/">Todo-listan</a>\n<a href="/croppa/">Croppa bilder</a>\n<a href="/lyssna/">Provrösterna</a>\n<a href="/oversikt/">Alla bilder</a>\n<a href="/karta.html">Kartan</a></p>'
    for typ, alla in sorted(grupper.items()):
        kropp += f"<h2>{escape(typ)}</h2><p>" + "\n".join(f'<a href="/uppslag/{escape(p["id"])}">{escape(p["namn"])}</a>' for p in sorted(alla, key=lambda p: p["namn"].lower())) + "</p>"
    return _sida("Länkar", kropp)


def ett_uppslag(id_, gast=False):
    alla = uppslag.alla()
    p = next((p for p in alla if p["id"] == id_), None)
    if not p:
        return None
    namn = {n.lower(): q["id"] for q in alla for n in (q["namn"], *q["alias"])}
    stycke = _bildstycke(p)
    finns = {b["nr"]: b["fil"] for b in bilder.alla()}
    kropp = f'<small>{escape(", ".join([p["typ"], *p["plats"], *p["tema"]]))}</small><p>{escape(p["text"])}</p>'
    if nr := [n for n in _nummer(stycke.partition(":")[2]) if n in finns]:
        kropp += '<div class="bilder">' + "".join(f'<a href="/bild/{n}" title="Bild {n}"><img src="/bild/{n}" alt="Bild {n}" loading="lazy"></a>' for n in nr) + "</div>"
    kropp += f'<h2>Omnämnd i chatten ({len(p["kallor"])})</h2>' + "".join(f'<p><small>{escape(k["tid"])}</small> {escape(k["text"])}</p>' for k in p["kallor"])
    if p["kopplat"]:
        kropp += "<h2>Hör ihop med</h2><p>" + ", ".join(f'<a href="/uppslag/{escape(namn[n.lower()])}">{escape(n)}</a>' if n.lower() in namn else escape(n) for n in p["kopplat"]) + "</p>"
    if p["anteckningar"]:
        kropp += "<h2>Frågor och anteckningar</h2>" + "".join(
            f'<p><small>{escape(a["vem"])} {escape(a["tid"])}{", öppen fråga" if a["fraga"] and not a["klar"] else ""}</small> {escape(a["text"])}'
            + "".join(f'\n<small>{escape(s["vem"])} svarade</small> {escape(s["text"])}' for s in a["svar"]) + "</p>" for a in p["anteckningar"])
    return _sida(p["namn"], kropp + f'<p><a href="/?uppslag={escape(p["id"])}">{"Läs" if gast else "Ändra eller svara"} i spelet</a>' + ("" if gast else '\n<a href="/lankar">Alla uppslag</a>') + "</p>")

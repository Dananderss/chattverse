"""Mäter hur ofta Mäklaren svarar rätt. Kör: python prova_maklaren.py [antal varv] [del]

Frågorna ligger i ../privat/medhjalpare/prov/prov.json, och resultaten sparas i samma mapp. Inget skrivs i
loggen, minnet eller samtalen. En fråga ser ut så här:
  {"fraga": "...", "typ": "svar", "fakta": ["regex som måste finnas i svaret"], "tid": ["2024-05-01"]}
Typen saknas eller falsk betyder att svaret inte finns i chatten, så Mäklaren ska säga det och inte ange någon källa.
"""

import json
import re
import shutil
import sys
import tempfile
import time
from pathlib import Path

import medhjalpare as m

PROV = m.PRIVAT / "medhjalpare" / "prov"
VET_INTE = (r"hittar (?:tyvärr |dessvärre |dock |faktiskt )*(?:inte|inget|ingen|inga)|finns (?:tyvärr |dessvärre |dock )*(?:inte|inget|ingen|inga)|"
            r"(?:står|nämns|framgår|syns|framkommer) (?:tyvärr |dessvärre |dock )*(?:inte|inget|ingenting)|inget i chatten|"
            r"ingen (?:information|uppgift|notering|anteckning)|inga (?:uppgifter|spår|noteringar|detaljer)|kan (?:tyvärr |dessvärre )*inte (?:hitta|se|finna|bekräfta)|"
            r"(?:inte|aldrig) (?:nämnt|nämns|nämnts|omnämnd|omnämnt)|saknas|har (?:tyvärr |tyvärt |nog |dessvärre )*(?:inte (?:\w+ ){0,2}hittat|ingen aning|ingen information|inte fått|ingen notering)|"
            r"står (?:det )?inte i (?:chatten|de utdrag|utdragen)|(?:hittar|har) jag (?:tyvärr )?(?:inte|ingen|inga|inget)\b|saknar (?:dokumentation|uppgifter|information)|inte (?:kommit upp|dykt upp|registrerats)")


def kor_bygge(p):
    """Önskemål ska sparas när de är tydliga och annars inte. Förslag läses för hand."""
    start = time.time()
    r = m.fraga({"text": p.get("fraga", ""), "forslag": p["typ"] == "forslag", "lage": p["lage"], "historik": p.get("historik", [])})
    ut = {"fraga": p.get("fraga", f"Föreslå något, {p['lage']['plats']}"), "typ": p["typ"], "svar": r["svar"], "sekunder": round(time.time() - start, 1)}
    if p["typ"] == "forslag":
        post = r["post"]
        return {**ut, "sparat": post and {k: post.get(k) for k in ("rubrik", "text", "varfor", "kallor")}, "ratt": bool(post), "kalla": bool(post and post["kallor"])}
    sparat = r["onskemal"] and r["onskemal"]["rubrik"]
    return {**ut, "sparat": sparat, "ratt": bool(sparat) == p["sparas"] and all(re.search(f, sparat, re.I) for f in p.get("fakta", []))}


def kor(p):
    start = time.time()
    r = m.fraga({"text": p["fraga"], "lage": {"plats": p.get("plats", "Torget")}, "historik": p.get("historik", [])})
    svar, dagar = r["svar"], {x["tid"][:10] for k in r["kallor"] for x in k}
    ut = {"fraga": p["fraga"], "typ": p["typ"], "del": p.get("del"), "svar": svar, "kallor": sorted(dagar), "sekunder": round(time.time() - start, 1)}
    if p["typ"] == "svar":
        ut["ratt"] = all(re.search(f, svar, re.I) for f in p["fakta"])
        ut["kalla"] = bool(dagar & set(p["tid"])) if p.get("tid") else None
    else:
        ut["ratt"] = bool(re.search(VET_INTE, svar, re.I))
        ut["kalla"] = not dagar
    return ut


def main():
    varv = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    fragor = json.loads((PROV / "prov.json").read_text(encoding="utf-8"))
    if len(sys.argv) > 2:
        fragor = [p for p in fragor if p.get("del") == sys.argv[2]]
    start = time.time()
    m.starta()
    if m.status["lage"] != "redo":
        sys.exit(m.status["text"])
    if hasattr(m, "_forbered_likhet"):
        while not m._likhet and time.time() - start < 600:   # första gången räknas hela chatten om
            time.sleep(1)
        print(f"Sökning efter innebörd: {bool(m._likhet)}, {time.time() - start:.0f} s")
    with tempfile.TemporaryDirectory() as mapp:   # allt som Mäklaren sparar under provet hamnar här
        if m._egen("MINNE.md", "Dan").is_file():
            shutil.copy2(m._egen("MINNE.md", "Dan"), mapp)
        if (m.MAPP / "ATERKOPPLING.md").is_file():
            shutil.copy2(m.MAPP / "ATERKOPPLING.md", mapp)
        m.MAPP = Path(mapp)
        if hasattr(m, "uppslag"):   # encyklopedin innehåller en del av svaren, så provet körs utan den
            m.uppslag.MAPP = m.MAPP / "encyklopedi"
        m.FORSLAG, m.LOGG = m.MAPP / "forslag.json", m.MAPP / "LOGG.md"
        alla = []
        for p in fragor * varv:
            try:
                alla.append((kor_bygge if p["typ"] in ("onskemal", "forslag") else kor)(p))
            except ValueError as fel:
                sys.exit(f"{p['fraga']}: {fel}")
    m.stang()
    bygge, alla = [r for r in alla if r["typ"] in ("onskemal", "forslag")], [r for r in alla if r["typ"] not in ("onskemal", "forslag")]
    finns, borta = [r for r in alla if r["typ"] == "svar"], [r for r in alla if r["typ"] != "svar"]
    del_ = lambda lista, k: f"{sum(bool(r[k]) for r in lista if r[k] is not None)} av {sum(r[k] is not None for r in lista)}"
    summa = {"tid": time.strftime("%Y-%m-%d %H:%M"), "modell": m.MODELL, "varv": varv, "rätt svar": del_(finns, "ratt"),
             "rätt källa": del_(finns, "kalla"), "erkänner att det saknas": del_(borta, "ratt"),
             **{f"rätt svar, {d}": del_([r for r in finns if r["del"] == d], "ratt") for d in dict.fromkeys(r["del"] for r in finns) if d},
             "ingen påhittad källa": del_(borta, "kalla"), **{namn: del_([r for r in bygge if r["typ"] == typ], "ratt") for typ, namn in (("onskemal", "rätt om önskemål"), ("forslag", "gav ett förslag"))},
             "förslag ur chatten": del_([r for r in bygge if r["typ"] == "forslag"], "kalla"),
             "sekunder i snitt": round(sum(r["sekunder"] for r in alla + bygge) / len(alla + bygge), 1)}
    (PROV / f"resultat-{time.strftime('%Y%m%d-%H%M%S')}.json").write_text(
        json.dumps({**summa, "svar": alla + bygge}, ensure_ascii=False, indent=1), encoding="utf-8")
    for r in alla:
        print("  " if r["ratt"] and r["kalla"] is not False else "FEL" if not r["ratt"] else "källa", "|", r["fraga"], "->", r["svar"], r["kallor"])
    for r in bygge:
        print("  " if r["ratt"] else "FEL", "|", r["fraga"], "->", r["sparat"], "|", r["svar"])
    print(json.dumps(summa, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()

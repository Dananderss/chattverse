"""Världen i två filer: varld.json, som är publik, och ../privat/varld.json, som bara finns på datorn.

Webbläsaren ser en enda värld. Ett objekt sparas i den privata filen när något av det här stämmer:
  - det har "privat": true
  - dess id har någon gång legat i den privata filen
  - dess ledtråd på kartan pekar på ett privat objekt
  - någon av dess texter innehåller ett ord ur listan "ord" i den privata filen, till exempel ett personnamn
Ett privat objekt blir aldrig publikt genom motorn, oavsett om det flyttas, kopieras, ångras eller återställs.

  v = Varldsfiler(varld_json, privat_json, kopior, privata_kopior)
  v.las()              hela världen, för /api/varld
  v.rev()              ändras när någon av filerna ändras, för /api/rev
  v.andra(andringar)   {"konflikter": [...], "privata": [...]}, för /api/andra
  v.versioner(id)      för /api/versioner/
  v.kopiera()          säkerhetskopia av båda filerna, vid start och innan en gäst får bygga

  python privatvarld.py            kontrollerar att inget privat ligger i den publika filen, inför en commit
"""
import json
import os
import re
import sys
import threading
import time
from pathlib import Path


def _las(fil):
    return json.loads(fil.read_text(encoding="utf-8-sig"))


def _skriv(fil, varld):
    """En rad per objekt. Hela filen byts på en gång, så att den aldrig blir halvskriven."""
    rad = lambda x: json.dumps(x, ensure_ascii=False)
    huvud = "".join(f"  {rad(k)}: {rad(v)},\n" for k, v in varld.items() if k != "objekt")
    objekt = ",\n".join(f"    {rad(k)}: {rad(v)}" for k, v in varld["objekt"].items())
    fil.parent.mkdir(parents=True, exist_ok=True)
    tmp = fil.with_name(fil.name + ".tmp")
    tmp.write_bytes(f'{{\n{huvud}  "objekt": {{\n{objekt}\n  }}\n}}\n'.encode())
    for forsok in range(10):
        try:
            return os.replace(tmp, fil)
        except PermissionError:   # filen är öppen i ett annat program
            if forsok == 9:
                raise
            time.sleep(0.1)


def _texter(x):
    if isinstance(x, str):
        yield x
    elif isinstance(x, dict):
        for v in x.values():
            yield from _texter(v)
    elif isinstance(x, list):
        for v in x:
            yield from _texter(v)


class Varldsfiler:
    def __init__(self, publik, privat, kopior, privata_kopior):
        self.publik, self.privat, self.kopior, self.privata_kopior = map(Path, (publik, privat, kopior, privata_kopior))
        self.las_ = threading.RLock()

    def _hemlig(self):
        d = _las(self.privat) if self.privat.is_file() else {}
        return {"ord": d.get("ord", []), "id": d.get("id", []), "objekt": d.get("objekt", {})}

    @staticmethod
    def _ar_privat(id_, o, p):
        if o.get("privat") or o.get("typ") == "poster" or id_ in p["id"] or id_ in p["objekt"]:
            return True
        ledtrad = o.get("ledtrad")   # en skylt som tipsar om något privat får inte röja det
        if isinstance(ledtrad, dict) and (ledtrad.get("till") in p["id"] or ledtrad.get("till") in p["objekt"]):
            return True
        ord_ = [re.escape(x.lower()) for x in p["ord"] if x.strip()]   # "namn" hittar även "namns" och "scen-namn"
        return bool(ord_) and bool(re.search(rf"(?<!\w)(?:{'|'.join(ord_)})s?(?!\w)", "\n".join([id_, *_texter(o)]).lower().replace("_", " ")))

    def las(self):
        with self.las_:
            varld, p = _las(self.publik), self._hemlig()
        varld["objekt"] = {**varld["objekt"], **{k: {**o, "privat": True} for k, o in p["objekt"].items()}}
        return varld

    def rev(self):
        return "-".join(str(f.stat().st_mtime_ns) if f.is_file() else "0" for f in (self.publik, self.privat))

    def andra(self, andringar):
        """Ändrar bara objekten som skickas med. Har ett objekt hunnit ändras av någon annan lämnas det orört och
        blir en konflikt. "privata" är objekt som motorn själv har märkt som privata, som webbläsaren behöver veta om."""
        konflikter, privata = [], {}
        with self.las_:
            varld, p = _las(self.publik), self._hemlig()
            oppna, dolda = varld["objekt"], p["objekt"]
            fore = json.dumps([oppna, p], sort_keys=True)
            for a in andringar:
                id_, efter = a["id"], a["efter"]
                nu = {**dolda[id_], "privat": True} if id_ in dolda else oppna.get(id_)
                utan = lambda o: o and {k: v for k, v in o.items() if k != "privat"}   # flaggan bestämmer servern
                if utan(nu) != utan(a["fore"]) and utan(nu) != utan(efter):
                    konflikter.append({"id": id_, "nu": nu})
                elif efter is None:
                    oppna.pop(id_, None), dolda.pop(id_, None)
                    privata.pop(id_, None)
                elif self._ar_privat(id_, efter, p):
                    oppna.pop(id_, None)
                    dolda[id_] = {**efter, "privat": True}
                    if id_ not in p["id"]:
                        p["id"].append(id_)
                    if not efter.get("privat"):
                        privata[id_] = dolda[id_]
                else:
                    oppna[id_] = utan(efter)
            if json.dumps([oppna, p], sort_keys=True) != fore:
                self._spara(varld, p)
        return {"konflikter": konflikter, "privata": [{"id": k, "nu": o} for k, o in privata.items()]}

    def _spara(self, varld, p):
        # Den privata filen först, så att inget försvinner om datorn stängs av mitt emellan.
        if p["objekt"] or p["id"] or self.privat.is_file():
            if not self.privat.is_file() or self._hemlig() != p:
                _skriv(self.privat, p)
        if _las(self.publik) != varld:
            _skriv(self.publik, varld)

    def lacker(self):
        """Id på objekt i den publika filen som borde vara privata."""
        p = self._hemlig()
        return [k for k, o in _las(self.publik)["objekt"].items() if self._ar_privat(k, o, p)]

    def stada(self):
        """Flyttar sådant som har hamnat i den publika filen för hand."""
        with self.las_:
            varld, p = _las(self.publik), self._hemlig()
            for k in (flytta := self.lacker()):
                o = varld["objekt"].pop(k)
                p["objekt"].setdefault(k, {**o, "privat": True})
                if k not in p["id"]:
                    p["id"].append(k)
            if flytta:
                self._spara(varld, p)
        return flytta

    def kopiera(self):
        with self.las_:
            namn = f"varld-{time.strftime('%Y%m%d-%H%M%S')}.json"
            for fil, mapp in ((self.publik, self.kopior), (self.privat, self.privata_kopior)):
                if fil.is_file():
                    mapp.mkdir(parents=True, exist_ok=True)
                    (mapp / namn).write_bytes(fil.read_bytes())

    def versioner(self, id_):
        """Hur objektet såg ut vid tidigare starter av motorn, nyast först. Lika versioner visas en gång."""
        ut, sedda = [], set()
        filer = [*self.kopior.glob("varld-*.json"), *self.privata_kopior.glob("varld-*.json")]
        for fil in sorted(filer, key=lambda f: f.name, reverse=True)[:120]:
            try:
                objekt = _las(fil)["objekt"].get(id_)
                tid = time.strftime("%Y-%m-%d %H.%M", time.strptime(fil.stem[6:], "%Y%m%d-%H%M%S"))
            except (ValueError, KeyError):
                continue
            nyckel = json.dumps(objekt, sort_keys=True)
            if objekt and nyckel not in sedda:
                sedda.add(nyckel)
                ut.append({"tid": tid, "objekt": objekt})
        return ut


HAR = Path(__file__).resolve().parent
PRIVAT = HAR.parent / "privat"


def oppna():
    return Varldsfiler(HAR / "varld.json", PRIVAT / "varld.json", HAR / "sakerhetskopior", PRIVAT / "sakerhetskopior")


if __name__ == "__main__":
    fel = oppna().lacker()
    print("Privata objekt i den publika filen: " + ", ".join(fel) if fel else "Inget privat i varld.json")
    sys.exit(bool(fel))

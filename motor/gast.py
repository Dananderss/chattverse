"""Gästlänken: en vän på samma hemnät, eller via Tailscale, kan komma in i världen med en hemlig länk.

Gästen får en egen server på en egen port. Den är avstängd tills Dan slår på den i motorn, och stängs
när motorn stängs. Allt som inte står i FAR_LASA och FAR_SKICKA nekas.
"""

import hmac
import ipaddress
import json
import math
import os
import re
import secrets
import shutil
import socket
import subprocess
import threading
import time
from http.cookies import CookieError, SimpleCookie

FAR_LASA = re.compile(r"/|/(?:index\.html|stil\.css)|/(?:js|lib|texturer|objekt)/.+|/media/(?!bilder/).+|/privatobjekt/.+"
                      r"|/ljud/.+|/uppslag/[^/]+|/bild/\d+|/api/bilder/mini/.+|/api/(?:uppslag|bilder|suggan|bildspel|varld|rev|ljud|exempel|jag|medhjalpare|avsnitt/\d+)")
FAR_SKICKA = {"/api/fraga", "/api/sok", "/api/figur", "/api/narvaro", "/api/suggan", "/api/minne", "/api/glom",
              "/api/till-claude", "/api/svar", "/api/byggsvar"}
FAR_BYGGA = re.compile(r"/api/andra|/api/versioner/.+")
STORST = 200_000   # tecken i en förfrågan från gästen
TEXTTAK = 20_000   # tecken i en text som gästen sparar

LAS = threading.Lock()
server = None
bygg = False
adress = ""
narvarande = {}   # namn: (tid, läge)
figurerna = (0, {})   # när Dans dator senast sa var figurerna är, och {id: [x, y, z, vridning, är på väg]}


def hemadress():
    """Datorns adress på hemnätet. Ett UDP-anrop väljer nätverkskort utan att skicka något."""
    if egen := os.environ.get("VERSE_GASTADRESS"):
        return egen
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
            ip = s.getsockname()[0]
        except OSError:
            ip = "127.0.0.1"
    if not ipaddress.ip_address(ip).is_private or ip.startswith(("127.", "169.254.")):
        raise ValueError("Hittar ingen adress på hemnätet. Är datorn ansluten till routern?")
    return ip


_tailscale = (0, None)   # när det senast kontrollerades, och svaret


def tailscale():
    """Datorns adress i Tailscale: {"adress": "100.x.y.z"}, eller {"fel": varför det inte går}."""
    global _tailscale
    if time.time() - _tailscale[0] < 8:
        return _tailscale[1]
    program = shutil.which("tailscale") or os.path.join(os.environ.get("ProgramFiles", ""), "Tailscale", "tailscale.exe")
    if not os.path.isfile(program):
        ut = {"fel": "Tailscale är inte installerat på den här datorn."}
    else:
        try:
            r = subprocess.run([program, "status", "--json"], capture_output=True, timeout=5, encoding="utf-8",
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            ut = tolka_status(json.loads(r.stdout))
        except (OSError, ValueError, subprocess.TimeoutExpired):
            ut = {"fel": "Tailscale svarar inte. Öppna programmet och försök igen."}
    _tailscale = (time.time(), ut)
    return ut


def tolka_status(d):
    if d.get("BackendState") == "NeedsLogin":
        return {"fel": "Tailscale är installerat men inte inloggat. Logga in i programmet."}
    if d.get("BackendState") != "Running":
        return {"fel": "Tailscale är inte anslutet. Klicka på Connect i programmet."}
    ip = next((x for x in (d.get("Self") or {}).get("TailscaleIPs") or [] if "." in x), None)
    if not ip or ipaddress.ip_address(ip) not in ipaddress.ip_network("100.64.0.0/10"):
        return {"fel": "Tailscale har inte gett datorn någon adress än."}
    return {"adress": ip}


def valj_adress(via):
    if via != "tailscale":
        return hemadress()
    t = tailscale()
    if "fel" in t:
        raise ValueError(t["fel"])
    return t["adress"]


class Gastbok:
    """Namnet och nyckeln i länken. Ligger i privat och hamnar aldrig i Git."""

    def __init__(self, fil, namn):
        self.fil, self.standard = fil, namn

    def las(self):
        d = json.loads(self.fil.read_text(encoding="utf-8")) if self.fil.is_file() else {}
        if not d.get("nyckel"):
            d = self.skriv({**d, "nyckel": secrets.token_urlsafe(24)})
        return {"namn": self.standard(), **d}

    def skriv(self, d):
        tmp = self.fil.with_suffix(".tmp")
        tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, self.fil)
        return d

    def andra(self, **nytt):
        """Ett värde som är None tas bort."""
        d = json.loads(self.fil.read_text(encoding="utf-8")) if self.fil.is_file() else {}
        self.skriv({k: v for k, v in {**d, **nytt}.items() if v is not None})


def tydligt_ja(text):
    """Bara ett svar utan förbehåll räknas som ja. Resten avgör Dan."""
    t = " ".join(re.findall(r"[a-zåäö]+", text.lower()))
    return "?" not in text and bool(re.match(r"(?:ja|jaa+|japp|jajamän|jadå|jo|gärna|absolut|självklart|yes|såklart)\b", t)) \
        and not re.search(r"\b(?:inte|men|kanske|nej|om|först|senare|vet|ej|fast|eller)\b", t)


def anteckna(fil, vem, andringar):
    if not andringar:
        return
    with LAS, fil.open("a", encoding="utf-8") as f:
        for a in andringar:
            f.write(json.dumps({"vem": vem, "tid": time.strftime("%Y-%m-%d %H:%M"), "id": a["id"], "fore": a["fore"],
                                "efter": a["efter"]}, ensure_ascii=False) + "\n")


def _rader(fil):
    return [json.loads(r) for r in fil.read_text(encoding="utf-8").splitlines() if r.strip()] if fil.is_file() else []


def byggt(fil, hela=False):
    """Ett objekt per rad, nyast sist: hur det var före gästens första ändring och hur det blev efter den sista."""
    ut = {}
    for a in _rader(fil):
        b = ut.pop(a["id"], None)
        ut[a["id"]] = {**a, "fore": b["fore"] if b else a["fore"]}
    ut = [{**b, "namn": (b["efter"] or b["fore"] or {}).get("namn", b["id"]),
           "gjort": "tog bort" if b["efter"] is None else "ändrade" if b["fore"] else "byggde"}
          for b in ut.values() if b["fore"] != b["efter"]]
    return ut if hela else [{k: b[k] for k in ("id", "namn", "gjort", "vem", "tid")} for b in ut]


def togs_bort(fil, id_):
    """Objektet som det var när gästen senast tog bort det, annars None."""
    a = next((r for r in reversed(_rader(fil)) if r["id"] == id_), None)
    return a["fore"] if a and a["efter"] is None else None


def _ord(x):
    """Alla texter i ett objekt, även fältens namn, utom färger."""
    if isinstance(x, str):
        return set() if re.fullmatch(r"#[0-9a-fA-F]{6}", x) else {x}
    if isinstance(x, dict):
        return set(x).union(*map(_ord, x.values()))
    return set().union(*map(_ord, x)) if isinstance(x, list) else set()


def ska_bli_privat(nu, efter, varld, borttaget):
    """Flytta, färga och byta till en textur som redan används går bra i det publika. All annan text gör objektet privat."""
    if efter is None or nu and nu.get("privat"):
        return False
    if nu is None:
        return efter != borttaget
    return not _ord(efter) <= _ord([o for o in varld.values() if not o.get("privat")])


def stryk(fil, id_):
    """Glömmer ändringarna av objekten som har ångrats."""
    with LAS:
        kvar = [r for r in _rader(fil) if r["id"] not in id_]
        tmp = fil.with_suffix(".tmp")
        tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in kvar), encoding="utf-8")
        os.replace(tmp, fil)


def satt_pa(klass, svar, port, via="hem"):
    global server, adress
    with LAS:
        if server:
            return
        ip = valj_adress(via)
        try:
            ny = klass((ip, port), svar)
        except OSError as fel:
            raise ValueError(f"Port {port} går inte att öppna ({fel.strerror or fel})") from None
        adress = f"{ip}:{port}"
        server = ny
        threading.Thread(target=ny.serve_forever, daemon=True).start()


def stang_av():
    global server, bygg
    with LAS:
        gammal, server, bygg = server, None, False   # öppna anslutningar nekas från och med nu
    if gammal:
        gammal.shutdown()
        gammal.server_close()
    for namn in [n for n in narvarande if n != "Dan"]:
        narvarande.pop(namn, None)


def ratt_nyckel(fick, nyckel):
    return hmac.compare_digest(str(fick).encode("utf-8", "replace"), nyckel.encode())


def kakan(huvud):
    try:
        k = SimpleCookie(huvud or "").get("verse_gast")
    except CookieError:
        return ""
    return k.value if k else ""


def far(metod, vag):
    if ".." in re.split(r"[/\\]", vag):   # /js/../karta.html är inte en fil i js
        return False
    if FAR_BYGGA.fullmatch(vag):
        return bygg
    return bool(FAR_LASA.fullmatch(vag)) if metod == "GET" else vag in FAR_SKICKA


def _tal(x, tak):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) and abs(x) <= tak


def kontrollera_bygge(andringar):
    """Ett objekt som webbläsaren inte kan rita skulle hindra hela världen från att starta."""
    for a in andringar:
        o, id_ = a["efter"], a["id"]
        if not isinstance(id_, str) or not 0 < len(id_) <= 120 or id_ == "__proto__":
            raise ValueError("Ogiltigt id")
        if o is None:
            continue
        if not isinstance(o, dict) or not isinstance(o.get("typ"), str) or not isinstance(o.get("namn", ""), str):
            raise ValueError("Objektet har fel typ eller namn")
        for k, tak in (("pos", 1e5), ("storlek", 2000)):
            v = o.get(k)
            if k == "storlek" and v is None and o["typ"] == "modell":   # tar storleken ur katalogen
                continue
            if not isinstance(v, list) or len(v) != 3 or not all(_tal(x, tak) for x in v):
                raise ValueError(f"Objektet har fel {k}")
        if not _tal(o.get("rot", 0), 1e5):
            raise ValueError("Objektet har fel rot")
        if o["typ"] in ("vag", "flak"):
            p = o.get("punkter")
            if not isinstance(p, list) or not 2 <= len(p) <= 500 or not all(isinstance(q, list) and len(q) == 2 and all(_tal(x, 10) for x in q) for q in p):
                raise ValueError("Objektet har fel punkter")


def ren_figur(f):
    """Gästens figur ritas hos Dan, så bara det som går att välja i redigeraren följer med."""
    if not isinstance(f, dict):
        raise ValueError("Figuren går inte att spara")
    ut = {k: v for k, v in f.items() if k in ("farg", "hud", "harfarg", "byxfarg", "flygfarg", "textur", "frisyr", "flyg")
          and isinstance(v, str) and len(v) <= 60}
    ut |= {k: min(tak, max(golv, f[k])) for k, golv, tak in (("bredd", 0.7, 1.5), ("huvudstorlek", 0.5, 2.5)) if _tal(f.get(k), math.inf)}
    if isinstance(f.get("tillbehor"), dict):
        ut["tillbehor"] = {k: v for k, v in list(f["tillbehor"].items())[:20] if isinstance(v, str) and len(k) <= 20 and len(v) <= 20}
    return ut


def _figurlagen(d):
    if not isinstance(d, dict) or len(d) > 500:
        raise ValueError("Ogiltiga figurer")
    ut = {str(k): [float(x) for x in v[:5]] for k, v in d.items()}
    if not all(len(v) == 5 and all(math.isfinite(x) and abs(x) < 1e5 for x in v) for v in ut.values()):
        raise ValueError("Ogiltiga figurer")
    return ut


def narvaro(namn, lage, figurer, gasten=True):
    """Tar emot var spelaren är och ger tillbaka de andra. Dans dator bestämmer var figurerna går."""
    global figurerna
    tal = [float(x) for x in (*lage["pos"][:3], lage["vrid"], lage["lut"])]
    if len(tal) != 5 or not all(math.isfinite(x) and abs(x) < 1e5 for x in tal):
        raise ValueError("Ogiltig plats")
    nu = time.monotonic()
    narvarande[namn] = (nu, {"pos": tal[:3], "vrid": tal[3], "lut": tal[4], "flyger": bool(lage.get("flyger"))})
    if not gasten and "levande" in lage:
        figurerna = (nu, _figurlagen(lage["levande"]))
    return {**({"levande": figurerna[1]} if gasten and nu - figurerna[0] < 3 else {}),
            "andra": {n: {**l, "figur": figurer.get(n, {})} for n, (t, l) in list(narvarande.items())
                      if n != namn and nu - t < 6}, "bygg": bygg}


def inne(namn):
    return namn in narvarande and time.monotonic() - narvarande[namn][0] < 6

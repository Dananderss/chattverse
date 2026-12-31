"""Gästlänken: en vän på samma hemnät kan komma in i världen med en hemlig länk.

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
import socket
import threading
import time
from http.cookies import CookieError, SimpleCookie

FAR_LASA = re.compile(r"/|/(?:index\.html|stil\.css)|/(?:js|lib|texturer|objekt)/.+|/media/(?!bilder/).+"
                      r"|/api/(?:varld|rev|exempel|jag|medhjalpare|avsnitt/\d+)")
FAR_SKICKA = {"/api/fraga", "/api/sok", "/api/figur", "/api/narvaro", "/api/minne", "/api/glom",
              "/api/till-claude", "/api/svar"}
FAR_BYGGA = re.compile(r"/api/andra|/api/versioner/.+")
STORST = 200_000   # tecken i en förfrågan från gästen

LAS = threading.Lock()
server = None
bygg = False
adress = ""
narvarande = {}   # namn: (tid, läge)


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
        d = json.loads(self.fil.read_text(encoding="utf-8")) if self.fil.is_file() else {}
        self.skriv({**d, **nytt})


def satt_pa(klass, svar, port):
    global server, adress
    with LAS:
        if server:
            return
        ip = hemadress()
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
    if FAR_BYGGA.fullmatch(vag):
        return bygg
    return bool(FAR_LASA.fullmatch(vag)) if metod == "GET" else vag in FAR_SKICKA


def narvaro(namn, lage, figurer):
    """Tar emot var spelaren är och ger tillbaka de andra."""
    tal = [float(x) for x in (*lage["pos"][:3], lage["vrid"], lage["lut"])]
    if len(tal) != 5 or not all(math.isfinite(x) and abs(x) < 1e5 for x in tal):
        raise ValueError("Ogiltig plats")
    nu = time.monotonic()
    narvarande[namn] = (nu, {"pos": tal[:3], "vrid": tal[3], "lut": tal[4], "flyger": bool(lage.get("flyger"))})
    return {"andra": {n: {**l, "figur": figurer.get(n, {})} for n, (t, l) in list(narvarande.items())
                      if n != namn and nu - t < 6}, "bygg": bygg}


def inne(namn):
    return namn in narvarande and time.monotonic() - narvarande[namn][0] < 6

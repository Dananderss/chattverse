"""Verse-motorns lokala server. Starta med starta.bat eller: python server.py

Servern nås bara från den här datorn. Slår man på gästlänken startar en egen server för gästen, se gast.py. Bara Pythons standardbibliotek används.
  varld.json   världen, en rad per objekt. Går att ändra för hand medan motorn är igång.
  texturer/    bilder som ritas i motorn
  ../privat/dialoger/*.txt         en textfil per dialog. Finns bara lokalt, aldrig i Git.
  ../privat/exempel/exempel.json   vilka mediefiler skärmarna kan visa. Också bara lokalt.
"""

import base64
import json
import math
import os
import re
import shutil
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

import anteckningar
import beskar
import bilder
import comfy
import gast
import karta
import lankar
import medhjalpare
import privatvarld
import suggan
import todo
import uppslag
import vader

HAR = Path(__file__).resolve().parent
PRIVAT = HAR.parent / "privat"
EXEMPEL = PRIVAT / "exempel" / "exempel.json"
DIALOGER = PRIVAT / "dialoger"
VARLDEN = privatvarld.oppna()
GASTBYGGE = PRIVAT / "gastbygge.jsonl"   # vad gästen har byggt
TEXTURER = HAR / "texturer"
KOPIOR = HAR / "sakerhetskopior"
SPELARE = PRIVAT / "spelare.json"   # hur spelarnas figurer ser ut
PORT = int(os.environ.get("VERSE_PORT", 8765))
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
        ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
        ".webp": "image/webp", ".mp4": "video/mp4", ".opus": "audio/ogg", ".ogg": "audio/ogg",
        ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".glb": "model/gltf-binary"}
OPPNA = {"index.html", "karta.html", "stil.css", "js", "lib", "texturer", "objekt"}
LAS = threading.Lock()
GASTBOK = gast.Gastbok(PRIVAT / "gast.json", lambda: medhjalpare.vannen())


def las_json(fil):
    return json.loads(fil.read_text(encoding="utf-8-sig"))


def ersatt(fil, data):
    """Skriver hela filen på en gång, så att den aldrig blir halvskriven."""
    tmp = fil.with_name(fil.name + ".tmp")
    tmp.write_bytes(data)
    for forsok in range(10):
        try:
            return os.replace(tmp, fil)
        except PermissionError:  # filen är öppen i ett annat program
            if forsok == 9:
                raise
            time.sleep(0.1)


def andra(andringar, gasten=None):
    """Bygger gästen antecknas det, så att Dan kan ångra just det."""
    if not gasten:
        return VARLDEN.andra(andringar)
    gast.kontrollera_bygge(andringar)
    utan = lambda o: o and {k: v for k, v in o.items() if k != "privat"}
    gjort, konflikter, privata = [], [], []
    with VARLDEN.las_:   # en i taget, så att det som antecknas är hur det verkligen var
        for a in andringar:
            varld = VARLDEN.las()["objekt"]
            nu = varld.get(a["id"])
            # Nya objekt och ny text från gästen blir privata, så att inget ur chatten hamnar på GitHub. Ångrar gästen
            # en egen borttagning av något publikt är det inte nytt.
            if gast.ska_bli_privat(nu, a["efter"], varld, gast.togs_bort(GASTBYGGE, a["id"])):
                a = {**a, "efter": {**a["efter"], "privat": True}}
                privata.append({"id": a["id"], "nu": a["efter"]})   # webbläsaren behöver veta om det
            svar = VARLDEN.andra([a])
            konflikter += svar["konflikter"]
            privata += svar["privata"]
            if not svar["konflikter"] and utan(nu) != utan(a["efter"]):
                gjort.append({**a, "fore": nu})
        gast.anteckna(GASTBYGGE, gasten, gjort)
    nej = {k["id"] for k in konflikter}
    return {"konflikter": konflikter, "privata": [p for p in privata if p["id"] not in nej]}


def tolka(kropp):
    """JSON från webbläsaren. NaN och oändliga tal nekas, för en fil med sådana går inte att läsa i webbläsaren sedan."""
    def tal(text):
        if not math.isfinite(x := float(text)):
            raise ValueError("Ogiltigt tal")
        return x
    return json.loads(kropp, parse_float=tal, parse_constant=tal)


def kontrollera_namn(namn):
    if not re.fullmatch(r"[a-zåäö0-9_-]{1,40}", namn):
        raise ValueError("Namnet får bara ha små bokstäver, siffror, - och _")


def las_dialoger():
    return {f.stem: f.read_text(encoding="utf-8-sig") for f in sorted(DIALOGER.glob("*.txt"))}


def spara_dialog(namn, text, fore):
    """fore är texten som webbläsaren utgick från. Har filen ändrats sedan dess sparas inget."""
    kontrollera_namn(namn)
    fil = DIALOGER / f"{namn}.txt"
    with LAS:
        nu = fil.read_text(encoding="utf-8-sig") if fil.exists() else ""
        if nu != fore:
            return {"konflikt": nu}
        if nu and nu != text:
            aldre = DIALOGER / "aldre"
            aldre.mkdir(parents=True, exist_ok=True)
            shutil.copy2(fil, aldre / f"{namn}-{time.strftime('%Y%m%d-%H%M%S')}.txt")
        DIALOGER.mkdir(parents=True, exist_ok=True)
        ersatt(fil, text.encode("utf-8"))
    return {"ok": True}


def spara_textur(namn, png):
    kontrollera_namn(namn)
    data = base64.b64decode(png, validate=True)
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Inte en PNG-bild")
    fil = TEXTURER / f"{namn}.png"
    with LAS:
        if fil.exists():
            KOPIOR.mkdir(exist_ok=True)
            shutil.copy2(fil, KOPIOR / f"{namn}-{time.strftime('%Y%m%d-%H%M%S')}.png")
        ersatt(fil, data)
    return {"ok": True}


def las_spelare():
    return las_json(SPELARE) if SPELARE.is_file() else {}


def spara_figur(namn, figur):
    if not isinstance(figur, dict) or len(json.dumps(figur)) > 4000:
        raise ValueError("Figuren går inte att spara")
    with LAS:
        alla = las_spelare()
        alla[namn] = figur
        ersatt(SPELARE, json.dumps(alla, ensure_ascii=False, indent=1).encode("utf-8"))
    return {"ok": True}


def exempel():
    return las_json(EXEMPEL) if EXEMPEL.is_file() else {"media": {}}


class Svar(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    vem = "Dan"
    gast = False

    def log_message(self, *_):
        pass

    def tillaten(self):
        # Hindrar andra webbsidor i samma webbläsare från att läsa chatten eller ändra världen.
        egna = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
        ursprung = self.headers.get("Origin")
        ok = self.headers.get("Host") in egna and (
            ursprung is None or ursprung in {f"http://{v}" for v in egna})
        if not ok:
            self.skicka(403, {"fel": "Otillåten adress"})
        return ok

    def far(self, vag):
        return True

    def kort(self, text):
        if self.gast and len(str(text)) > gast.TEXTTAK:
            raise ValueError(f"Texten är för lång, högst {gast.TEXTTAK} tecken får plats")

    def skicka(self, kod, data):
        kropp = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(kod)
        self.send_header("Content-Type", MIME[".json"])
        self.send_header("Content-Length", str(len(kropp)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(kropp)

    def skicka_sida(self, html):
        if html is None:
            return self.skicka(404, {"fel": "Finns inte"})
        kropp = html.encode("utf-8")
        self.send_response(200)
        for namn, varde in {"Content-Type": MIME[".html"], "Content-Length": len(kropp), "Cache-Control": "no-store"}.items():
            self.send_header(namn, str(varde))
        self.end_headers()
        self.wfile.write(kropp)

    def skicka_fil(self, fil):
        if not fil.is_file():
            return self.skicka(404, {"fel": "Filen finns inte"})
        storlek = fil.stat().st_size
        start, slut = 0, storlek - 1
        m = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        if m and int(m[1]) < storlek:
            start, slut = int(m[1]), min(int(m[2] or slut), slut)
        self.send_response(206 if m else 200)
        self.send_header("Content-Type", MIME.get(fil.suffix.lower(), "application/octet-stream"))
        self.send_header("Content-Length", str(slut - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        if m:
            self.send_header("Content-Range", f"bytes {start}-{slut}/{storlek}")
        self.end_headers()
        with fil.open("rb") as f:
            f.seek(start)
            kvar = slut - start + 1
            while kvar > 0 and (bit := f.read(min(65536, kvar))):
                self.wfile.write(bit)
                kvar -= len(bit)

    def do_GET(self):
        if not self.tillaten():
            return
        vag = unquote(urlsplit(self.path).path)
        if not self.far(vag):
            return
        try:
            if vag == "/api/varld":
                self.skicka(200, VARLDEN.las())
            elif vag == "/api/rev":
                self.skicka(200, {"karta": not self.gast, "gast": gast.server is not None, "vader": vader.las(), "varld": VARLDEN.rev(), "dialoger": str(
                    [(f.name, f.stat().st_mtime_ns) for f in sorted(DIALOGER.glob("*.txt"))]), "texturer": {
                    f.stem: str(f.stat().st_mtime_ns) for f in sorted(TEXTURER.glob("*.png"))}})
            elif vag == "/api/exempel":
                e = exempel()
                self.skicka(200, {"dialoger": las_dialoger(), "media": {
                    k: MIME.get(Path(v).suffix.lower(), "").split("/")[0]
                    for k, v in e["media"].items()}})
            elif vag == "/api/jag":
                self.skicka(200, {"namn": self.vem, "gast": self.gast, "bygg": not self.gast or gast.bygg, "figur": las_spelare().get(self.vem, {}),
                                  "fraga": self.gast and "byggsvar" not in GASTBOK.las()})
            elif vag.startswith("/api/versioner/"):
                self.skicka(200, VARLDEN.versioner(vag[15:]))
            elif vag == "/api/medhjalpare":
                self.skicka(200, {"status": medhjalpare.laget(), "poster": [
                    p for p in medhjalpare.med_lage(medhjalpare.las_poster()) if not self.gast or p["fran"] == self.vem],
                    "minne": medhjalpare.las_minne(self.vem), "samtal": medhjalpare.las_samtal(vem=self.vem)})
            elif vag.startswith("/api/avsnitt/"):
                self.skicka(200, medhjalpare.avsnitt(int(vag[13:])))
            elif vag == "/api/uppslag":
                self.skicka(200, uppslag.alla())
            elif vag == "/api/bilder":
                self.skicka(200, lankar.lankade() if self.gast else bilder.alla())
            elif vag.startswith("/api/bilder/mini/"):
                if self.gast and vag[17:] not in {b["fil"] for b in lankar.lankade()}:
                    return self.skicka(403, {"fel": "Bilden visas inte för gäster"})
                self.skicka_fil(bilder.mini(vag[17:]))
            elif m := re.fullmatch(r"/bild/0*(\d{1,8})", vag):   # en kort länk till en bild i chatten
                nr = int(m[1])
                fil = lankar.bild(nr) if not self.gast else next((b["fil"] for b in lankar.lankade() if b["nr"] == nr), None)
                self.skicka_fil(PRIVAT / "chatt" / fil) if fil else self.skicka(404, {"fel": "Bilden finns inte"})
            elif vag == "/todo/":
                self.skicka_fil(HAR / "todo.html")
            elif vag == "/anteckningar/":
                self.skicka_fil(HAR / "anteckningar.html")
            elif vag == "/api/anteckningar":
                self.skicka(200, {"anteckningar": anteckningar.alla()})
            elif m := re.fullmatch(r"/api/anteckningar/(A\d{3,6})\.jpg", vag):
                self.skicka_fil(anteckningar.bild(m[1]))
            elif vag == "/croppa/":
                self.skicka_fil(HAR / "croppa.html")
            elif vag == "/api/croppa":
                self.skicka(200, beskar.album())
            elif vag == "/api/bildspel":
                self.skicka(200, beskar.bildspel())
            elif vag == "/api/todo":
                self.skicka(200, todo.las())
            elif vag == "/lankar":
                self.skicka_sida(lankar.lista())
            elif m := re.fullmatch(r"/uppslag/([\wåäö-]+)", vag):
                self.skicka_sida(lankar.ett_uppslag(m[1], self.gast))
            elif m := re.fullmatch(r"/lyssna/((?:[\wåäö-]+/)?[\wåäö -]+\.(?:wav|ogg|opus|mp3|m4a))?", vag):
                self.skicka_fil(PRIVAT / "ljud-prov" / (m[1] or "lyssna.html"))
            elif vag == "/oversikt/":   # sidan har relativa länkar till ../chatt/ och mini/
                self.skicka_fil(PRIVAT / "bildregister" / "oversikt.html")
            elif m := re.fullmatch(r"/oversikt/mini/([^/\\:]+\.jpg)", vag):
                self.skicka_fil(PRIVAT / "bildregister" / "mini" / m[1])
            elif vag == "/api/suggan":
                self.skicka(200, suggan.las())
            elif vag == "/api/ljud":
                self.skicka(200, bilder.ljud())
            elif m := re.fullmatch(r"/ljud/([\wåäö-]+)/([\wåäö -]+\.(?:wav|ogg|opus|mp3|m4a))", vag, re.I):
                self.skicka_fil((bilder.LJUD or PRIVAT / "ljud") / m[1] / m[2])
            elif vag == "/api/karta":
                self.skicka(200, karta.las())
            elif vag == "/api/karta/bild":
                self.skicka_fil(karta.BILD)
            elif vag == "/api/gast":
                self.skicka(200, gastlage())
            elif vag == "/api/skapat":
                self.skicka(200, {"status": comfy.status, "poster": comfy.lista()[:60]})
            elif m := re.fullmatch(r"/api/skapat/(S\d{3,6})\.png", vag):
                self.skicka_fil(comfy.MAPP / f"{m[1]}.png")
            elif vag.startswith(("/media/chatt/", "/media/bilder/", "/media/beskuret/", "/chatt/")):
                mapp, namn = vag.removeprefix("/media").split("/", 2)[1:]
                fil = {"chatt": PRIVAT / "chatt", "bilder": medhjalpare.BILDER, "beskuret": beskar.mapp() / "bilder"}[mapp] / Path(namn).name
                # Bara bild, ljud och video. Delade html-filer ska aldrig köras på motorns adress.
                if MIME.get(fil.suffix.lower(), "").split("/")[0] not in ("image", "audio", "video"):
                    return self.skicka(403, {"fel": "Filtypen visas inte"})
                self.skicka_fil(fil)
            elif vag.startswith("/privatobjekt/"):   # figurer och föremål som inte får ligga i det publika repot
                if not (m := re.fullmatch(r"/privatobjekt/(objekt\.json|[\wåäö-]+\.glb|bilder/[\wåäö-]+\.png)", vag)):
                    return self.skicka(404, {"fel": "Finns inte"})
                fil = PRIVAT / "objekt" / m[1]
                if m[1] == "objekt.json" and not fil.is_file():
                    return self.skicka(200, {})
                self.skicka_fil(fil)
            elif vag.startswith("/media/"):
                rel = exempel()["media"].get(vag[7:])
                fil = (PRIVAT / rel).resolve() if rel else PRIVAT / "saknas"
                if not fil.is_relative_to(PRIVAT):
                    return self.skicka(403, {"fel": "Utanför privat"})
                self.skicka_fil(fil)
            else:
                fil = (HAR / (vag.lstrip("/") or "index.html")).resolve()
                if not fil.is_relative_to(HAR) or fil.relative_to(HAR).parts[:1] == () \
                        or fil.relative_to(HAR).parts[0] not in OPPNA:
                    return self.skicka(404, {"fel": "Finns inte"})
                self.skicka_fil(fil)
        except ConnectionError:
            pass  # webbläsaren bröt, till exempel när en video pausas
        except json.JSONDecodeError as fel:
            self.skicka(500, {"fel": f"JSON-fel på rad {fel.lineno}: {fel.msg}"})
        except (ValueError, LookupError, TypeError) as fel:
            self.skicka(400, {"fel": str(fel)})

    def do_POST(self):
        # Nekas frågan är kroppen oläst, och på en öppen anslutning skulle den läsas som nästa fråga.
        if not self.tillaten():
            self.close_connection = True
            return
        langd = self.headers.get("Content-Length", "0")
        if not re.fullmatch(r"[0-9]{1,12}", langd) or "Transfer-Encoding" in self.headers:
            self.close_connection = True
            return self.skicka(400, {"fel": "Ogiltig längd"})
        langd = int(langd)
        if self.gast and langd > gast.STORST:
            self.close_connection = True
            return self.skicka(413, {"fel": "För stort"})
        kropp = self.rfile.read(langd)
        if not self.far(self.path):
            return
        try:
            data = tolka(kropp)
            if self.path == "/api/andra":
                self.skicka(200, andra(data["andringar"], self.vem if self.gast else None))
            elif self.path == "/api/textur":
                self.skicka(200, spara_textur(data["namn"], data["png"]))
            elif self.path == "/api/dialog":
                self.skicka(200, spara_dialog(data["namn"], data["text"], data["fore"]))
            elif self.path == "/api/figur":
                self.skicka(200, spara_figur(self.vem, gast.ren_figur(data["figur"]) if self.gast else data["figur"]))
            elif self.path == "/api/fraga":
                self.skicka(200, medhjalpare.fraga(data, self.vem))
            elif self.path == "/api/sok":
                self.skicka(200, medhjalpare.arkiv(str(data.get("text", "")), data.get("typ"), int(data.get("fran", 0))))
            elif self.path == "/api/croppa":
                self.skicka(200, beskar.andra(data))
            elif self.path in ("/api/todo", "/api/oppna", "/api/anteckningar"):
                # Startar program på datorn, så här räcker det inte att avsändaren saknas: anropet måste komma från motorns egen sida.
                if self.gast or not self.headers.get("Origin") or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin":
                    return self.skicka(403, {"fel": "Bara från motorns egen sida"})
                if self.path == "/api/anteckningar":
                    return self.skicka(200, anteckningar.fran_sidan(data))
                self.skicka(200, todo.spara(str(data["id"]), data.get("klart"), data.get("text", "")) if self.path == "/api/todo" else todo.oppna(data["vad"], bool(data.get("tyst"))))
            elif self.path == "/api/suggan":
                self.skicka(200, suggan.gor(data["gor"]))
            elif self.path == "/api/narvaro":
                self.skicka(200, gast.narvaro(self.vem, data, las_spelare(), self.gast))
            elif self.path == "/api/uppslag":
                self.skicka(200, uppslag.ta_bort(data["bort"], data.get("rev")) if "bort" in data
                            else uppslag.spara(data["post"], data.get("rev")))
            elif self.path == "/api/byggsvar" and self.gast:
                self.skicka(200, byggsvar(str(data.get("val", "")), str(data.get("text", ""))))
            elif self.path == "/api/karta":
                self.skicka(200, karta.spara(data["karta"], data["rev"]))
            elif self.path == "/api/vader":   # bara Dan, se FAR_SKICKA i gast.py
                self.skicka(200, vader.spara(data["val"]))
            elif self.path == "/api/klocka":
                self.skicka(200, vader.stall(data["tid"], data.get("stopp")))
            elif self.path == "/api/gast":
                self.skicka(200, andra_gast(data))
            elif self.path == "/api/svar":
                self.kort(data.get("kommentar", ""))
                self.skicka(200, medhjalpare.svara(
                    data["id"], data["val"], data.get("kommentar", ""), self.vem if self.gast else None))
            elif self.path == "/api/minne":
                self.kort(data["text"])
                self.skicka(200, medhjalpare.spara_minne(str(data["text"]), data["fore"], self.vem))
            elif self.path == "/api/glom":
                medhjalpare.glom(lambda rad: rad == data["rad"], self.vem)
                self.skicka(200, {"ok": True})
            elif self.path == "/api/skapa":
                self.skicka(200, comfy.bestall(data["text"], data.get("sort", "textur"), data.get("objekt")))
            elif self.path == "/api/skapat":
                self.skicka(200, comfy.svara(data["id"], data["val"], str(data.get("text", ""))))
            elif self.path == "/api/till-claude":
                self.kort(data["text"])
                self.skicka(200, medhjalpare.till_claude(
                    str(data["text"]), None if self.gast else data.get("bild"), data.get("lage"), self.vem))
            else:
                self.skicka(404, {"fel": "Finns inte"})
        except json.JSONDecodeError as fel:
            self.skicka(500, {"fel": f"JSON-fel på rad {fel.lineno}: {fel.msg}"})
        except (ValueError, LookupError, TypeError, AttributeError, RecursionError) as fel:
            self.skicka(400, {"fel": str(fel)})


class Gastsvar(Svar):
    """Gästens server. Kräver nyckeln ur länken och släpper bara fram det som gast.py räknar upp."""
    gast = True
    timeout = 120   # sekunder. En tyst anslutning får inte ligga kvar för alltid

    @property
    def vem(self):
        return GASTBOK.las()["namn"]

    def sida(self, kod, text, huvud=()):
        kropp = f"<!doctype html><html lang=sv><meta charset=utf-8><title>Chattverse</title><p>{text}</p></html>".encode()
        self.send_response(kod)
        for k, v in (("Content-Type", MIME[".html"]), ("Content-Length", str(len(kropp))), ("Cache-Control", "no-store"),
                     ("Referrer-Policy", "no-referrer"), *huvud):
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(kropp)

    def tillaten(self):
        if gast.server is None:
            self.close_connection = True
            self.skicka(403, {"fel": "Dan har stängt gästlänken"})
            return False
        if self.headers.get("Host") != gast.adress or self.headers.get("Origin") not in (None, f"http://{gast.adress}"):
            self.skicka(403, {"fel": "Otillåten adress"})
            return False
        nyckel = GASTBOK.las()["nyckel"]
        if self.command == "GET" and self.path.startswith("/g/"):
            if gast.ratt_nyckel(self.path[3:], nyckel):
                self.sida(302, "Välkommen", [("Location", "/"), ("Set-Cookie", f"verse_gast={nyckel}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000")])
            else:
                self.sida(403, "Länken gäller inte längre. Be Dan om en ny.")
            return False
        if not gast.ratt_nyckel(gast.kakan(self.headers.get("Cookie")), nyckel):
            self.close_connection = True
            if self.path.startswith("/api/"):
                self.skicka(403, {"fel": "Länken gäller inte längre. Be Dan om en ny."})
            else:
                self.sida(403, "Du behöver länken från Dan för att komma in.")
            return False
        return True

    def far(self, vag):
        if gast.far(self.command, vag):
            return True
        self.skicka(403, {"fel": "Det här får bara Dan göra"})
        return False


def gastlage():
    d = GASTBOK.las()
    pa = gast.server is not None
    via = d.get("via", "hem")
    return {"pa": pa, "via": via, "hinder": gast.tailscale().get("fel") if via == "tailscale" else None, "bygg": gast.bygg, "namn": d["namn"], "inne": gast.inne(d["namn"]),
            "lank": f"http://{gast.adress}/g/{d['nyckel']}" if pa else None,
            "samtal": medhjalpare.las_samtal(30, d["namn"]), "byggsvar": d.get("byggsvar"),
            "byggt": gast.byggt(GASTBYGGE)}


def byggsvar(val, text):
    """Gästens svar på om han vill bygga. Ett tydligt ja slår på bygget, allt annat visas bara för Dan."""
    if "byggsvar" in GASTBOK.las():
        raise ValueError("Du har redan svarat. Be Dan fråga igen om du har ändrat dig.")
    ja = val == "ja" or val == "egen" and gast.tydligt_ja(text)
    if ja:
        VARLDEN.kopiera()
    gast.bygg = ja
    GASTBOK.andra(bygg=ja, byggsvar={"ja": ja, "text": " ".join(text.split())[:500], "tid": time.strftime("%Y-%m-%d %H:%M")})
    return {"bygg": ja}


def angra_gast(id_):
    """Tar tillbaka det gästen gjort med ett objekt, eller med alla. Det Dan har ändrat sedan dess får vara kvar."""
    alla = gast.byggt(GASTBYGGE, hela=True)
    valda = [b for b in alla if id_ is True or b["id"] == id_]
    svar = VARLDEN.andra([{"id": b["id"], "fore": b["efter"], "efter": b["fore"]} for b in valda])
    kvar = {k["id"] for k in svar["konflikter"]}
    gast.stryk(GASTBYGGE, {b["id"] for b in valda} - kvar)
    return {"kvar": [b["namn"] for b in valda if b["id"] in kvar]}


def andra_gast(data):
    if "namn" in data:
        namn = " ".join(str(data["namn"]).split())[:30]
        if not namn or namn.lower() in ("dan", "claude", "gemma", "mäklaren"):
            raise ValueError("Välj ett annat namn")
        GASTBOK.andra(namn=namn)
    if data.get("via") in ("hem", "tailscale") and data["via"] != GASTBOK.las().get("via", "hem"):
        gast.stang_av()   # den gamla adressen ska inte vara öppen när Dan har valt en annan
        GASTBOK.andra(via=data["via"])
    if data.get("nylank"):
        GASTBOK.andra(nyckel=gast.secrets.token_urlsafe(24))
    if data.get("pa") is True:
        gast.satt_pa(Server, Gastsvar, int(os.environ.get("VERSE_GASTPORT", PORT + 1)), GASTBOK.las().get("via"))
        if GASTBOK.las().get("bygg") and not gast.bygg:   # som det var när länken stängdes
            VARLDEN.kopiera()
            gast.bygg = True
    elif data.get("pa") is False:
        gast.stang_av()
    if "bygg" in data and gast.server:
        if data["bygg"] and not gast.bygg:   # så att allt går att ta tillbaka
            VARLDEN.kopiera()
        gast.bygg = bool(data["bygg"])
        GASTBOK.andra(bygg=gast.bygg)
    if data.get("fraga_igen"):
        GASTBOK.andra(byggsvar=None)
    if "angra" in data:
        namn = angra_gast(data["angra"])
        return {**gastlage(), **namn}
    return gastlage()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False  # annars kan två servrar dela port på Windows


if __name__ == "__main__":
    adress = f"http://localhost:{PORT}"
    try:
        server = Server(("127.0.0.1", PORT), Svar)
    except OSError:
        print(f"Motorn verkar redan vara igång. Öppna {adress}")
        webbrowser.open(adress)
        sys.exit()
    VARLDEN.stada()
    VARLDEN.kopiera()
    print(f"Verse-motorn är igång på {adress}\nStäng det här fönstret för att stänga av den.")
    if "--utan-gemma" in sys.argv:
        medhjalpare.status.update(lage="av", text="motorn startades utan Gemma.")
    else:
        threading.Thread(target=medhjalpare.starta, daemon=True).start()
    if "--tyst" not in sys.argv:
        webbrowser.open(adress)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        gast.stang_av()
        comfy.stang()
        medhjalpare.stang()

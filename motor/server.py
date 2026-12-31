"""Verse-motorns lokala server. Starta med starta.bat eller: python server.py

Servern nås bara från den här datorn. Slår man på gästlänken startar en egen server för gästen, se gast.py. Bara Pythons standardbibliotek används.
  varld.json   världen, en rad per objekt. Går att ändra för hand medan motorn är igång.
  texturer/    bilder som ritas i motorn
  ../privat/dialoger/*.txt         en textfil per dialog. Finns bara lokalt, aldrig i Git.
  ../privat/exempel/exempel.json   vilka mediefiler skärmarna kan visa. Också bara lokalt.
"""

import base64
import json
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

import comfy
import gast
import medhjalpare

HAR = Path(__file__).resolve().parent
PRIVAT = HAR.parent / "privat"
EXEMPEL = PRIVAT / "exempel" / "exempel.json"
DIALOGER = PRIVAT / "dialoger"
VARLD = HAR / "varld.json"
TEXTURER = HAR / "texturer"
KOPIOR = HAR / "sakerhetskopior"
SPELARE = PRIVAT / "spelare.json"   # hur spelarnas figurer ser ut
PORT = int(os.environ.get("VERSE_PORT", 8765))
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
        ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
        ".webp": "image/webp", ".mp4": "video/mp4", ".opus": "audio/ogg", ".ogg": "audio/ogg",
        ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".glb": "model/gltf-binary"}
OPPNA = {"index.html", "stil.css", "js", "lib", "texturer", "objekt"}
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


def skriv_varld(varld):
    rad = lambda x: json.dumps(x, ensure_ascii=False)
    huvud = "".join(f"  {rad(k)}: {rad(v)},\n" for k, v in varld.items() if k != "objekt")
    objekt = ",\n".join(f"    {rad(k)}: {rad(v)}" for k, v in varld["objekt"].items())
    ersatt(VARLD, f'{{\n{huvud}  "objekt": {{\n{objekt}\n  }}\n}}\n'.encode("utf-8"))


def andra(andringar):
    """Ändrar bara de objekt som skickas med. Har ett objekt hunnit ändras av någon annan
    sedan webbläsaren läste det lämnas det orört och räknas som en konflikt."""
    konflikter = []
    with LAS:
        varld = las_json(VARLD)
        objekt = varld["objekt"]
        for a in andringar:
            nu = objekt.get(a["id"])
            if nu == a["efter"]:
                continue
            if nu != a["fore"]:
                konflikter.append({"id": a["id"], "nu": nu})
            elif a["efter"] is None:
                del objekt[a["id"]]
            else:
                objekt[a["id"]] = a["efter"]
        skriv_varld(varld)
    return {"konflikter": konflikter}


def versioner(id_):
    """Hur objektet såg ut vid tidigare starter av motorn, nyast först. Lika versioner visas en gång."""
    ut, sedda = [], set()
    for fil in sorted(KOPIOR.glob("varld-*.json"), reverse=True)[:60]:
        try:
            objekt = las_json(fil)["objekt"].get(id_)
        except (ValueError, KeyError):
            continue
        nyckel = json.dumps(objekt, sort_keys=True)
        if objekt and nyckel not in sedda:
            sedda.add(nyckel)
            t = time.strptime(fil.stem[6:], "%Y%m%d-%H%M%S")
            ut.append({"tid": time.strftime("%Y-%m-%d %H.%M", t), "objekt": objekt})
    return ut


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

    def skicka(self, kod, data):
        kropp = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(kod)
        self.send_header("Content-Type", MIME[".json"])
        self.send_header("Content-Length", str(len(kropp)))
        self.send_header("Cache-Control", "no-store")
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
                self.skicka(200, las_json(VARLD))
            elif vag == "/api/rev":
                self.skicka(200, {"gast": gast.server is not None, "varld": str(VARLD.stat().st_mtime_ns), "dialoger": str(
                    [(f.name, f.stat().st_mtime_ns) for f in sorted(DIALOGER.glob("*.txt"))]), "texturer": {
                    f.stem: str(f.stat().st_mtime_ns) for f in sorted(TEXTURER.glob("*.png"))}})
            elif vag == "/api/exempel":
                e = exempel()
                self.skicka(200, {"dialoger": las_dialoger(), "media": {
                    k: MIME.get(Path(v).suffix.lower(), "").split("/")[0]
                    for k, v in e["media"].items()}})
            elif vag == "/api/jag":
                self.skicka(200, {"namn": self.vem, "gast": self.gast, "bygg": not self.gast or gast.bygg, "figur": las_spelare().get(self.vem, {})})
            elif vag.startswith("/api/versioner/"):
                self.skicka(200, versioner(vag[15:]))
            elif vag == "/api/medhjalpare":
                self.skicka(200, {"status": medhjalpare.status, "poster": [
                    p for p in medhjalpare.las_poster() if not self.gast or p["fran"] == self.vem],
                    "minne": medhjalpare.las_minne(self.vem), "samtal": medhjalpare.las_samtal(vem=self.vem)})
            elif vag.startswith("/api/avsnitt/"):
                self.skicka(200, medhjalpare.avsnitt(int(vag[13:])))
            elif vag == "/api/gast":
                self.skicka(200, gastlage())
            elif vag == "/api/skapat":
                self.skicka(200, {"status": comfy.status, "poster": comfy.lista()[:60]})
            elif m := re.fullmatch(r"/api/skapat/(S\d{3,6})\.png", vag):
                self.skicka_fil(comfy.MAPP / f"{m[1]}.png")
            elif vag.startswith(("/media/chatt/", "/media/bilder/")):
                mapp, namn = vag.split("/", 3)[2:]
                fil = {"chatt": PRIVAT / "chatt", "bilder": medhjalpare.BILDER}[mapp] / Path(namn).name
                # Bara bild, ljud och video. Delade html-filer ska aldrig köras på motorns adress.
                if MIME.get(fil.suffix.lower(), "").split("/")[0] not in ("image", "audio", "video"):
                    return self.skicka(403, {"fel": "Filtypen visas inte"})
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

    def do_POST(self):
        if not self.tillaten():
            return
        langd = int(self.headers.get("Content-Length", 0))
        if self.gast and langd > gast.STORST:
            self.close_connection = True
            return self.skicka(413, {"fel": "För stort"})
        kropp = self.rfile.read(langd)
        if not self.far(self.path):
            return
        try:
            data = json.loads(kropp)
            if self.path == "/api/andra":
                self.skicka(200, andra(data["andringar"]))
            elif self.path == "/api/textur":
                self.skicka(200, spara_textur(data["namn"], data["png"]))
            elif self.path == "/api/dialog":
                self.skicka(200, spara_dialog(data["namn"], data["text"], data["fore"]))
            elif self.path == "/api/figur":
                self.skicka(200, spara_figur(self.vem, data["figur"]))
            elif self.path == "/api/fraga":
                self.skicka(200, medhjalpare.fraga(data, self.vem))
            elif self.path == "/api/sok":
                self.skicka(200, medhjalpare.arkiv(str(data.get("text", "")), data.get("typ"), int(data.get("fran", 0))))
            elif self.path == "/api/narvaro":
                self.skicka(200, gast.narvaro(self.vem, data, las_spelare()))
            elif self.path == "/api/gast":
                self.skicka(200, andra_gast(data))
            elif self.path == "/api/svar":
                self.skicka(200, medhjalpare.svara(
                    data["id"], data["val"], data.get("kommentar", ""), self.vem if self.gast else None))
            elif self.path == "/api/minne":
                self.skicka(200, medhjalpare.spara_minne(str(data["text"]), data["fore"], self.vem))
            elif self.path == "/api/glom":
                medhjalpare.glom(lambda rad: rad == data["rad"], self.vem)
                self.skicka(200, {"ok": True})
            elif self.path == "/api/skapa":
                self.skicka(200, comfy.bestall(data["text"], data.get("sort", "textur"), data.get("objekt")))
            elif self.path == "/api/skapat":
                self.skicka(200, comfy.svara(data["id"], data["val"], str(data.get("text", ""))))
            elif self.path == "/api/till-claude":
                self.skicka(200, medhjalpare.till_claude(
                    str(data["text"]), None if self.gast else data.get("bild"), data.get("lage"), self.vem))
            else:
                self.skicka(404, {"fel": "Finns inte"})
        except json.JSONDecodeError as fel:
            self.skicka(500, {"fel": f"JSON-fel på rad {fel.lineno}: {fel.msg}"})
        except (ValueError, KeyError, TypeError) as fel:
            self.skicka(400, {"fel": str(fel)})


class Gastsvar(Svar):
    """Gästens server. Kräver nyckeln ur länken och släpper bara fram det som gast.py räknar upp."""
    gast = True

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
    return {"pa": pa, "bygg": gast.bygg, "namn": d["namn"], "inne": gast.inne(d["namn"]),
            "lank": f"http://{gast.adress}/g/{d['nyckel']}" if pa else None,
            "samtal": medhjalpare.las_samtal(30, d["namn"])}


def andra_gast(data):
    if "namn" in data:
        namn = " ".join(str(data["namn"]).split())[:30]
        if not namn or namn.lower() in ("dan", "claude", "gemma", "mäklaren"):
            raise ValueError("Välj ett annat namn")
        GASTBOK.andra(namn=namn)
    if data.get("nylank"):
        GASTBOK.andra(nyckel=gast.secrets.token_urlsafe(24))
    if data.get("pa") is True:
        gast.satt_pa(Server, Gastsvar, int(os.environ.get("VERSE_GASTPORT", PORT + 1)))
    elif data.get("pa") is False:
        gast.stang_av()
    if "bygg" in data and gast.server:
        if data["bygg"] and not gast.bygg:   # så att allt går att ta tillbaka
            shutil.copy2(VARLD, KOPIOR / f"varld-{time.strftime('%Y%m%d-%H%M%S')}.json")
        gast.bygg = bool(data["bygg"])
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
    KOPIOR.mkdir(exist_ok=True)
    shutil.copy2(VARLD, KOPIOR / f"varld-{time.strftime('%Y%m%d-%H%M%S')}.json")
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

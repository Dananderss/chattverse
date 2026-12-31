"""Texturer och bilder från ComfyUI, som körs lokalt på den här datorn.

Dan beställer under Skapa i motorn. Beställningen sparas och väntar tills Dan ber Claude att rita. Claude
skriver då instruktionerna till ComfyUI och ritar från kommandoraden:

  python comfy.py lista             beställningar som väntar
  python comfy.py rita jobb.json    ritar allt i filen, en lista med {"id": "S004", "titel": ..., "prompt": ...}.
                                    Utan "id" blir det en ny post, som då även behöver "onskan" och kan ha "sort".

Gemma och ComfyUI får inte plats på grafikkortet samtidigt. Medan det ritas ligger ritar.json i mappen. Motorn
ser den, låter Mäklaren vara tyst och visar varför. Efteråt laddas Gemma in igen.

Allt hamnar först i ../privat/skapat, som aldrig följer med i Git. En godkänd textur kopieras till
texturer/ai-*.png, som också är undantagen (se texturer/.gitignore). Dans egna förlagor ligger i ../privat/referenser.

  bestall(text)       sparar en beställning och ger posten
  lista()             alla poster, nyast först
  godkann(id)         kopierar till texturer/ och ger texturens namn
  gor_om(id, text)    en ny beställning från samma önskemål, med en rättelse om man vill
  rata(id)            markerar posten som ratad, bilden ligger kvar
  svara(id, val)      godkann, gor_om eller rata, för servern
  stang()             stänger ComfyUI om det här programmet startade det
"""

import json
import os
import random
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import medhjalpare
from medhjalpare import sortera

HAR = Path(__file__).resolve().parent
MAPP = HAR.parent / "privat" / "skapat"
ARBETE = HAR.parent / "privat" / "comfyui"
TEXTURER = HAR / "texturer"
PAGAR = MAPP / "ritar.json"   # finns medan det ritas, och skrivs om var femte sekund
PORT = int(os.environ.get("VERSE_COMFY_PORT", 8189))
MODELL = os.environ.get("VERSE_BILDMODELL", "juggernautXL_ragnarokBy.safetensors")
UNDVIK = "text, letters, watermark, logo, signature, nsfw, nude, blurry"
SORTER = {
    "textur": ("seamless tileable texture, flat straight-on view, even diffuse lighting, ",
               ", border, frame, vignette, perspective, horizon, person, strong shadow, single object"),
    "bild": ("", ", frame"),
}
LAS = threading.RLock()
status = {"lage": "vilar", "text": "", "id": None}
_process = None


# ------------------------------------------------------------------- posterna

def _fil(id_):
    if not re.fullmatch(r"S\d{3,6}", str(id_)):
        raise ValueError("Okänt id")
    return MAPP / f"{id_}.json"


def _las(id_):
    fil = _fil(id_)
    if not fil.is_file():
        raise ValueError("Bilden finns inte")
    return json.loads(fil.read_text(encoding="utf-8"))


def _spara(post):
    fil = _fil(post["id"])
    tmp = fil.with_suffix(".tmp")
    tmp.write_text(json.dumps(post, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, fil)
    return post


def _andra(id_, **nytt):
    with LAS:
        return _spara({**_las(id_), **nytt})


def lista():
    if not MAPP.is_dir():
        return []
    with LAS:
        poster = [json.loads(f.read_text(encoding="utf-8")) for f in sorted(MAPP.glob("S*.json"), reverse=True)]
    # Avbröts ritandet blir det aldrig klart.
    return [{**p, "lage": "bestalld"} if p["lage"] == "ritar" and not _pagar() else p for p in poster]


def _ny(text, sort, objekt=None, **mer):
    text = " ".join(str(text).split())[:500]
    if not text or sort not in SORTER:
        raise ValueError("Skriv vad som ska skapas")
    with LAS:
        MAPP.mkdir(parents=True, exist_ok=True)
        nr = max((int(f.stem[1:]) for f in MAPP.glob("S*.json") if f.stem[1:].isdigit()), default=0) + 1
        return _spara({"id": f"S{nr:03d}", "tid": time.strftime("%Y-%m-%d %H:%M"), "onskan": text, "sort": sort,
                       "objekt": objekt, "titel": text[:60], "prompt": None, "fro": random.randrange(1, 2**31),
                       "lage": "bestalld", **mer})


def bestall(text, sort="textur", objekt=None, **mer):
    post = _ny(text, sort, objekt, **mer)
    logg = medhjalpare.lagg_till("meddelande", "Dan", f"Beställning {post['id']}: {post['titel']}",
                                 f"{post['onskan']}\n\nSort: {sort}. Ritas när Dan ber om det i projektet.",
                                 bild=None, objekt=objekt, lage={})
    return _andra(post["id"], logg=logg["id"])


def godkann(id_):
    post = _las(id_)
    bild = MAPP / f"{id_}.png"
    if post["lage"] not in ("klar", "godkand") or not bild.is_file():
        raise ValueError("Bilden är inte klar")
    namn = post.get("textur")
    if not namn:
        ren = re.sub(r"[^a-zåäö0-9]+", "-", post["titel"].lower()).strip("-")[:26].strip("-")
        namn = f"ai-{ren or 'bild'}-{id_[1:]}"
    tmp = TEXTURER / f"{namn}.tmp"
    shutil.copy2(bild, tmp)
    os.replace(tmp, TEXTURER / f"{namn}.png")
    return _andra(id_, lage="godkand", textur=namn)


def rata(id_):
    p = _las(id_)
    if p["lage"] == "ritar" and _pagar():
        raise ValueError("Bilden ritas fortfarande")
    _hantera(p, "Dan tog bort beställningen.")
    return _andra(id_, lage="ratad")


def gor_om(id_, rattelse=""):
    p = _las(id_)
    text = f"{p['onskan']}. Ändring: {rattelse}" if rattelse.strip() else p["onskan"]
    return bestall(text, p["sort"], p["objekt"], efter=id_)


def _hantera(post, text):
    """Beställningen i Mäklarens logg är klar, så att den inte ligger kvar som ogjord."""
    if not post.get("logg"):
        return
    with medhjalpare.LAS:
        poster = medhjalpare.las_poster()
        for p in poster:
            if p["id"] == post["logg"]:
                p["hanterat"] = text
        medhjalpare._skriv(poster)


def svara(id_, val, text=""):
    if val == "gor_om":
        return gor_om(id_, text)
    if val not in ("godkann", "rata"):
        raise ValueError("Okänt svar")
    return godkann(id_) if val == "godkann" else rata(id_)


# --------------------------------------------------------------------- jobbet

def _pagar():
    """Vad som ritas just nu, eller None. En fil som ingen har rört på 20 sekunder är kvar efter ett avbrott."""
    try:
        return json.loads(PAGAR.read_text(encoding="utf-8")) if time.time() - PAGAR.stat().st_mtime < 20 else None
    except (OSError, ValueError):
        return None


def _vakta():
    """I motorn: låter Mäklaren vara tyst medan det ritas i ett annat program, och säger varför."""
    fore = None
    while True:
        time.sleep(0.5)
        nu = _pagar()
        status.update(nu or {"text": "", "id": None}, lage="ritar" if nu else "vilar")
        if nu and fore is None and medhjalpare.status["lage"] == "redo" and medhjalpare.UPPTAGEN.acquire(timeout=1):
            fore = dict(medhjalpare.status)
        if nu and fore:
            medhjalpare.status.update(lage="ritar", text=f"{nu['text']}. Mäklaren är tillbaka när det är klart.")
        elif fore:
            medhjalpare.status.update(fore)
            medhjalpare.UPPTAGEN.release()
            fore = None


def _sag(text, id_=None):
    print(text, flush=True)
    tmp = PAGAR.with_suffix(".tmp")
    tmp.write_text(json.dumps({"text": text, "id": id_}, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, PAGAR)


def _maklaren_tystnar():
    """Väntar in en fråga som Mäklaren håller på att svara på, om motorn är igång."""
    adress = f"http://127.0.0.1:{os.environ.get('VERSE_PORT', 8765)}/api/medhjalpare"
    slut = time.time() + 60
    while time.time() < slut:
        try:
            with urllib.request.urlopen(adress, timeout=3) as svar:
                if json.load(svar)["status"]["lage"] != "redo":
                    return
        except (OSError, ValueError, KeyError):
            return
        time.sleep(0.5)


def rita(jobb):
    """Ritar en lista med beställningar. Ger posterna."""
    MAPP.mkdir(parents=True, exist_ok=True)
    if _pagar():
        raise ValueError("Det ritas redan")
    for j in jobb:
        if not j.get("prompt") or not j.get("titel"):
            raise ValueError("Varje jobb behöver titel och prompt")
    poster = [_andra(j["id"], titel=j["titel"], prompt=j["prompt"]) if j.get("id")
              else _ny(j["onskan"], j.get("sort", "textur"), titel=j["titel"], prompt=j["prompt"]) for j in jobb]
    klar, ut, gemma = threading.Event(), [], False

    def rora():
        while not klar.wait(5):
            try:
                os.utime(PAGAR)
            except OSError:
                pass
    try:
        _sag("Gör plats på grafikkortet")
        threading.Thread(target=rora, daemon=True).start()
        _maklaren_tystnar()
        gemma = _slapp_gemma()
        _starta()
        for post in poster:
            _sag(f"Ritar {post['titel'][:1].lower()}{post['titel'][1:]}", post["id"])
            _andra(post["id"], lage="ritar")
            t = time.time()
            try:
                (MAPP / f"{post['id']}.png").write_bytes(_rita(post))
                ut.append(_andra(post["id"], lage="klar", sekunder=round(time.time() - t)))
                _hantera(post, f"Ritad som {post['id']}. Ligger under Skapa.")
            except (ValueError, OSError) as fel:
                ut.append(_andra(post["id"], lage="fel", fel=str(fel)))
    finally:
        stang()
        if gemma:
            _sag("Laddar in Gemma igen")
            try:   # ett tomt anrop laddar modellen, så att nästa fråga inte behöver vänta
                sortera.ollama("/api/generate", {"model": medhjalpare.MODELL, "keep_alive": "10m",
                                                 "options": {"num_ctx": 12288}}, timeout=90)
            except OSError:
                pass
        klar.set()
        PAGAR.unlink(missing_ok=True)
    return ut


def _slapp_gemma():
    """Ger sant om Gemma låg i minnet och ska in igen efteråt."""
    inne = lambda: any(m["name"] == medhjalpare.MODELL for m in sortera.ollama("/api/ps", timeout=5)["models"])
    try:
        if not inne():
            return False
        sortera.ollama("/api/generate", {"model": medhjalpare.MODELL, "keep_alive": 0}, timeout=30)
        for _ in range(40):
            if not inne():
                break
            time.sleep(0.25)
        return True
    except OSError:   # Ollama är inte igång
        return False


# -------------------------------------------------------------------- ComfyUI

def _hamta(vag, data=None, timeout=20):
    r = urllib.request.Request(f"http://127.0.0.1:{PORT}{vag}", None if data is None else json.dumps(data).encode(),
                               {"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=timeout) as svar:
        return svar.read()


def _svarar():
    try:
        return "ChattverseSomlos" in json.loads(_hamta("/object_info/ChattverseSomlos", timeout=3))
    except (OSError, ValueError):
        return False


def _installation():
    """Var ComfyUI Desktop har lagt programmet, dess Python och modellerna."""
    rot = Path(os.environ.get("APPDATA", "")) / "Comfy Desktop"
    try:
        alla = json.loads((rot / "installations.json").read_text(encoding="utf-8"))
        modeller = json.loads((rot / "settings.json").read_text(encoding="utf-8"))["modelsDirs"]
    except (OSError, ValueError, KeyError):
        raise ValueError("ComfyUI Desktop hittades inte på datorn") from None
    for i in alla:
        program, py = Path(i.get("installPath", "")) / "ComfyUI" / "main.py", Path(i.get("adoptedPythonPath", ""))
        if i.get("status") == "installed" and program.is_file() and py.is_file():
            return program, py, modeller
    raise ValueError("ComfyUI Desktop har ingen installation som motorn kan starta")


def _starta():
    global _process
    if _svarar():
        return
    _sag("Startar ComfyUI")
    program, py, modeller = _installation()
    (ARBETE / "custom_nodes").mkdir(parents=True, exist_ok=True)   # ComfyUI kräver att mappen finns
    delar = [f"modeller{i}:\n  base_path: '{m}'\n" + "".join(f"  {k}: {k}/\n" for k in ("checkpoints", "loras", "vae"))
             for i, m in enumerate(modeller)]
    delar.append(f"noder:\n  custom_nodes: '{HAR / 'comfynoder'}'\n")
    (ARBETE / "modeller.yaml").write_text("".join(delar), encoding="utf-8")
    with (ARBETE / "comfyui.log").open("w", encoding="utf-8") as logg:
        _process = subprocess.Popen(
            [str(py), "-s", str(program), "--listen", "127.0.0.1", "--port", str(PORT), "--base-directory", str(ARBETE),
             "--extra-model-paths-config", str(ARBETE / "modeller.yaml"), "--disable-api-nodes", "--disable-auto-launch"],
            cwd=program.parent, stdin=subprocess.DEVNULL, stdout=logg, stderr=subprocess.STDOUT,
            env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1", "PYTHONIOENCODING": "utf-8"})
    slut = time.time() + 120
    while not _svarar():
        if _process.poll() is not None or time.time() > slut:
            stang()
            raise ValueError("ComfyUI startade inte. Se privat/comfyui/comfyui.log")
        time.sleep(0.5)


def stang():
    global _process
    p, _process = _process, None
    if p and p.poll() is None:
        if os.name == "nt":   # venv-programmet startar en egen underprocess, så hela trädet måste med
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
        else:
            p.terminate()


def _flode(post):
    fore, undvik = SORTER[post["sort"]]
    return {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": MODELL}},
        "2": {"class_type": "ChattverseSomlos", "inputs": {"model": ["1", 0], "vae": ["1", 2], "somlos": post["sort"] == "textur"}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["1", 1], "text": fore + post["prompt"]}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["1", 1], "text": UNDVIK + undvik}},
        "5": {"class_type": "EmptyLatentImage", "inputs": {"width": 1024, "height": 1024, "batch_size": 1}},
        "6": {"class_type": "KSampler", "inputs": {
            "model": ["2", 0], "positive": ["3", 0], "negative": ["4", 0], "latent_image": ["5", 0], "seed": post["fro"],
            "steps": 24, "cfg": 5.0, "sampler_name": "dpmpp_2m", "scheduler": "karras", "denoise": 1.0}},
        "7": {"class_type": "VAEDecode", "inputs": {"samples": ["6", 0], "vae": ["2", 1]}},
        "8": {"class_type": "SaveImage", "inputs": {"images": ["7", 0], "filename_prefix": post["id"]}},
    }


def _rita(post):
    try:
        nr = json.loads(_hamta("/prompt", {"prompt": _flode(post)}))["prompt_id"]
    except urllib.error.HTTPError as fel:
        raise ValueError(f"ComfyUI tog inte emot beställningen. Finns modellen {MODELL}?") from fel
    slut = time.time() + 300
    while time.time() < slut:
        h = json.loads(_hamta(f"/history/{nr}")).get(nr)
        if h:
            if h["status"]["status_str"] != "success":
                raise ValueError("ComfyUI kunde inte rita bilden. Se privat/comfyui/comfyui.log")
            return _hamta("/view?" + urllib.parse.urlencode(h["outputs"]["8"]["images"][0]))
        if _process and _process.poll() is not None:
            raise ValueError("ComfyUI stängdes medan bilden ritades")
        time.sleep(0.5)
    raise ValueError("Bilden tog för lång tid")


if __name__ == "__main__":
    if sys.argv[1:] == ["lista"]:
        for p in lista():
            if p["lage"] == "bestalld":
                print(f"{p['id']} {p['tid']} {p['sort']}: {p['onskan']}" + (f" (till {p['objekt']['namn']}, {p['objekt']['id']})" if p["objekt"] else "")
                      + (f" (ny version av {p['efter']})" if p.get("efter") else ""))
    elif len(sys.argv) == 3 and sys.argv[1] == "rita":
        for p in rita(json.loads(Path(sys.argv[2]).read_text(encoding="utf-8-sig"))):
            print(p["id"], p["lage"], p["titel"], p.get("fel", ""), f"{p.get('sekunder', 0)} s")
    else:
        sys.exit(__doc__)
else:   # i motorn
    threading.Thread(target=_vakta, daemon=True).start()

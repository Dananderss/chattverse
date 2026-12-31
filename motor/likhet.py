"""Söker efter innebörd i chatten, så att "hamburgare" hittar "whopper". Modellen bge-m3 körs lokalt i Ollama.

Vektorerna räknas ut en gång per bit om några meddelanden och sparas i ../privat/medhjalpare/vektorer.bin. Växer chatten räknas
bara de nya bitarna. Saknas modellen fungerar den vanliga sökningen ändå.
"""

import hashlib
import json
import math
import os
from array import array

MODELL = "bge-m3"
MATT = 1024
SKUREN = 1200   # tecken per bit


class Likhet:
    def __init__(self, mapp, ollama):
        self.fil, self.nycklar = mapp / "vektorer.bin", mapp / "vektorer.json"
        self.ollama, self.rader, self.redo = ollama, [], False

    def _bygg_in(self, texter, **val):
        svar = self.ollama("/api/embed", {"model": MODELL, "input": texter, "truncate": True, **val}, timeout=120)
        ut = []
        for v in svar["embeddings"]:
            langd = math.sqrt(math.sumprod(v, v)) or 1
            ut.append(array("f", [x / langd for x in v]))
        return ut

    def forbered(self, texter, hor_till, vid_steg=lambda klart, alla: None):
        """hor_till är numret på avsnittet som varje text kommer ur."""
        self.hor_till = hor_till
        nycklar = [hashlib.sha1(t[:SKUREN].encode()).hexdigest() for t in texter]
        kanda = {}
        if self.fil.is_file() and self.nycklar.is_file():
            gamla, data = json.loads(self.nycklar.read_text()), array("f")
            data.frombytes(self.fil.read_bytes())
            if len(data) == len(gamla) * MATT:
                kanda = {k: data[i * MATT:(i + 1) * MATT] for i, k in enumerate(gamla)}
        nya = [i for i, k in enumerate(nycklar) if k not in kanda]
        for a in range(0, len(nya), 64):
            bit = nya[a:a + 64]
            for i, v in zip(bit, self._bygg_in([texter[i][:SKUREN] or " " for i in bit], options={"num_gpu": 99})):
                kanda[nycklar[i]] = v
            vid_steg(a + len(bit), len(nya))
        self.rader = [kanda[k] for k in nycklar]
        if nya:
            for fil, data in ((self.fil, b"".join(v.tobytes() for v in self.rader)), (self.nycklar, json.dumps(nycklar).encode())):
                tmp = fil.with_suffix(fil.suffix + ".tmp")
                tmp.write_bytes(data)
                os.replace(tmp, fil)
        self.redo = True

    def sok(self, text, antal=60):
        """Avsnittens nummer, det mest lika först. Frågan räknas på processorn, så att Gemma får behålla grafikkortet."""
        if not self.redo:
            return []
        v = self._bygg_in([text], options={"num_gpu": 0}, keep_alive="30m")[0].tolist()
        bast = {}
        for nr, r in zip(self.hor_till, self.rader):
            bast[nr] = max(math.sumprod(v, r), bast.get(nr, -1))
        return sorted(bast, key=bast.__getitem__, reverse=True)[:antal]

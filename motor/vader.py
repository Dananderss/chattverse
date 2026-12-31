"""Vädret som Dan har valt, och klockan i världen. Alla som är inne i världen får samma val, och samma klocka att räkna det växlande vädret efter.

  vader.las()         {"val": "auto", "nu": serverns tid i sekunder, "klocka": {...}}, följer med i /api/rev
  vader.spara(val)    sparar valet i ../privat/vader.json, så att det finns kvar nästa gång
  vader.stall(tid, stopp)   ställer klockan för alla, från 0 till 24. Gäller tills motorn stängs.

klocka är {"tid", "vid", "stopp"}: vad klockan var, vid vilken tid på servern, och om den står still. Webbläsaren räknar
fram resten. Tid är null tills Dan har ställt den, och då gäller "klockan" i varld.json från det att motorn startade.

Hur de olika väderlekarna ser ut och låter bestäms i js/vader.js och js/stadsljud.js.
"""
import json
import time
from pathlib import Path

FIL = Path(__file__).resolve().parent.parent / "privat" / "vader.json"
VAL = ("auto", "klart", "mulet", "regn", "dimma", "blast")
_val = None
_klocka = {"tid": None, "vid": time.time(), "stopp": False}


def las():
    global _val
    if _val is None:
        try:
            _val = json.loads(FIL.read_text(encoding="utf-8"))["val"]
        except (OSError, ValueError, KeyError, TypeError):
            _val = "auto"
        if _val not in VAL:
            _val = "auto"
    return {"val": _val, "nu": time.time(), "klocka": _klocka}


def spara(val):
    global _val
    if val not in VAL:
        raise ValueError("Det vädret finns inte")
    FIL.parent.mkdir(parents=True, exist_ok=True)
    FIL.write_text(json.dumps({"val": val}), encoding="utf-8")
    _val = val
    return las()


def stall(tid, stopp):
    global _klocka
    if isinstance(tid, bool) or not isinstance(tid, (int, float)) or not 0 <= tid <= 24:
        raise ValueError("Klockan ska vara mellan 0 och 24")
    _klocka = {"tid": tid % 24, "vid": time.time(), "stopp": bool(stopp)}
    return las()

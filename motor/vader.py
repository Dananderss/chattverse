"""Vädret som Dan har valt. Alla som är inne i världen får samma val, och samma klocka att räkna det växlande vädret efter.

  vader.las()         {"val": "auto", "nu": serverns tid i sekunder}, följer med i /api/rev
  vader.spara(val)    sparar valet i ../privat/vader.json, så att det finns kvar nästa gång

Hur de olika väderlekarna ser ut och låter bestäms i js/vader.js och js/stadsljud.js.
"""
import json
import time
from pathlib import Path

FIL = Path(__file__).resolve().parent.parent / "privat" / "vader.json"
VAL = ("auto", "klart", "mulet", "regn", "dimma", "blast")
_val = None


def las():
    global _val
    if _val is None:
        try:
            _val = json.loads(FIL.read_text(encoding="utf-8"))["val"]
        except (OSError, ValueError, KeyError, TypeError):
            _val = "auto"
        if _val not in VAL:
            _val = "auto"
    return {"val": _val, "nu": time.time()}


def spara(val):
    global _val
    if val not in VAL:
        raise ValueError("Det vädret finns inte")
    FIL.parent.mkdir(parents=True, exist_ok=True)
    FIL.write_text(json.dumps({"val": val}), encoding="utf-8")
    _val = val
    return las()

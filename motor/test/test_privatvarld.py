import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from privatvarld import Varldsfiler  # noqa: E402

FIGUR = {"typ": "figur", "namn": "Robin", "pos": [0, 0, 0], "privat": True}
OPPEN = {k: v for k, v in FIGUR.items() if k != "privat"}
BORD = {"typ": "block", "namn": "Bord", "pos": [1, 0, 1]}


class Prov(unittest.TestCase):
    def setUp(self):
        self.mapp = tempfile.TemporaryDirectory()
        self.addCleanup(self.mapp.cleanup)
        r = self.r = Path(self.mapp.name)
        (r / "varld.json").write_text(json.dumps({"namn": "Prov", "objekt": {"bord": BORD}}), encoding="utf-8")
        self.v = Varldsfiler(r / "varld.json", r / "privat/varld.json", r / "kopior", r / "privat/kopior")

    def gor(self, id_, fore, efter):
        return self.v.andra([{"id": id_, "fore": fore, "efter": efter}])

    def publik(self):
        return (self.r / "varld.json").read_text(encoding="utf-8")

    def tearDown(self):
        self.assertNotIn("Robin", self.publik())
        self.assertNotIn("privat", self.publik())

    def test_flytta_ta_bort_och_angra(self):
        self.assertEqual(self.gor("f", None, FIGUR), {"konflikter": [], "privata": []})
        flyttad = {**FIGUR, "pos": [5, 0, 0]}
        self.gor("f", FIGUR, flyttad)
        self.assertEqual(self.v.las()["objekt"], {"bord": BORD, "f": flyttad})
        self.gor("f", flyttad, None)
        self.assertNotIn("f", self.v.las()["objekt"])
        svar = self.gor("f", None, OPPEN)   # ångrat till en version från innan märkningen
        self.assertEqual(svar["privata"], [{"id": "f", "nu": FIGUR}])

    def test_flaggan_gar_inte_att_ta_bort(self):
        self.gor("f", None, FIGUR)
        self.assertEqual(self.gor("f", FIGUR, {**OPPEN, "privat": False})["privata"][0]["nu"], FIGUR)
        self.assertEqual(self.gor("f", OPPEN, {**OPPEN, "pos": [2, 0, 0]})["konflikter"], [])

    def test_ledtrad_till_nagot_privat_blir_privat(self):
        self.gor("f", None, FIGUR)
        tips = {**BORD, "ledtrad": {"till": "f"}}
        self.assertEqual(self.gor("bord", BORD, tips)["privata"], [{"id": "bord", "nu": {**tips, "privat": True}}])
        self.assertNotIn("bord", self.publik())

    def test_kopia_foljer_med(self):
        self.gor("f", None, FIGUR)
        self.gor("figur-2", None, {**FIGUR, "pos": [1, 0, 0]})

    def test_ord_fangar_namn(self):
        (self.r / "privat").mkdir()
        (self.r / "privat/varld.json").write_text(json.dumps({"ord": ["robin"], "objekt": {}}), encoding="utf-8")
        for i, o in enumerate(({**BORD, "namn": "Robins bord"}, {**BORD, "media": "bild_robin"}, OPPEN)):
            self.assertEqual(len(self.gor(f"x{i}", None, o)["privata"]), 1)
        self.gor("rot", None, {**BORD, "namn": "Robinson"})
        self.assertIn("rot", json.loads(self.publik())["objekt"])
        d = json.loads(self.publik())
        d["objekt"].pop("rot")
        (self.r / "varld.json").write_text(json.dumps(d), encoding="utf-8")

    def test_oppet_objekt_blir_privat(self):
        self.gor("bord", BORD, {**BORD, "privat": True})
        self.assertNotIn("bord", json.loads(self.publik())["objekt"])

    def test_konflikt_rev_och_versioner(self):
        a = self.v.rev()
        self.assertEqual(self.gor("bord", {**BORD, "pos": [9, 9, 9]}, None)["konflikter"], [{"id": "bord", "nu": BORD}])
        self.assertEqual(a, self.v.rev())
        self.gor("f", None, FIGUR)
        self.assertNotEqual(a, self.v.rev())
        self.v.kopiera()
        self.assertEqual(self.v.versioner("f")[0]["objekt"], FIGUR)
        self.assertNotIn("Robin", "".join(f.read_text(encoding="utf-8") for f in (self.r / "kopior").iterdir()))

    def test_stada(self):
        d = json.loads(self.publik())
        d["objekt"]["f"] = FIGUR
        (self.r / "varld.json").write_text(json.dumps(d), encoding="utf-8")
        self.assertEqual(self.v.lacker(), ["f"])
        self.assertEqual(self.v.stada(), ["f"])
        self.assertIn("f", self.v.las()["objekt"])


if __name__ == "__main__":
    unittest.main()

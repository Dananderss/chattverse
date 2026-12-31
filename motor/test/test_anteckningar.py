"""Prov för anteckningarna från spelet. Kör: python test/test_anteckningar.py"""
import base64
import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import anteckningar as a

BILD = base64.b64encode(b"\xff\xd8\xffbild").decode()


class Prov(unittest.TestCase):
    def setUp(self):
        m = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(m.cleanup)
        a.MAPP = Path(m.name) / "anteckningar"

    def test_sparas_och_rattas(self):
        p = a.fran_sidan({"text": " Bänken svävar ", "bild": BILD, "bygger": True, "sikte": {"id": "b1", "namn": "Bänk"}, "lage": {"plats": "Torget"}})
        self.assertEqual((p["id"], p["text"], p["status"]), ("A001", "Bänken svävar", "ny"))
        a.fran_sidan({"id": "A001", "text": "Bordet svävar", "fore": "Bänken svävar"})
        with self.assertRaises(ValueError):
            a.fran_sidan({"id": "A001", "text": "x", "fore": "Bänken svävar"})
        a.andra("A001", status="atgardad", svar="Lagat")
        p = a.alla()[0]
        self.assertEqual((p["text"], p["status"], p["svar"][0]["fran"]), ("Bordet svävar", "atgardad", "Claude"))
        self.assertIn("Bordet svävar", (a.MAPP / "LOGG.md").read_text(encoding="utf-8"))

    def test_nummer_ateranvands_inte(self):
        a.ny({"bild": BILD})
        a.ta_bort("A001")
        self.assertEqual(a.alla(), [])
        self.assertTrue((a.MAPP / "borttagna/A001.jpg").is_file())
        self.assertEqual(a.ny({"bild": BILD})["id"], "A002")

    def test_samtidigt(self):
        a.MAPP.mkdir(parents=True)
        ut = []
        t = [threading.Thread(target=lambda: ut.append(a._nasta())) for _ in range(20)]
        [x.start() for x in t]
        [x.join() for x in t]
        self.assertEqual(len(set(ut)), 20)

    def test_nekar(self):
        for d in ({"bild": base64.b64encode(b"<svg>").decode()}, {"id": "../x", "text": "a"}, {"id": "A999", "text": "a"}):
            with self.assertRaises(ValueError):
                a.fran_sidan(d)
        self.assertEqual(a.alla(), [])


if __name__ == "__main__":
    unittest.main()

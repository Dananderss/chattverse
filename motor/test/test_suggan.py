"""Prov av storprintern, med påhittade bilder.

  python -m unittest test.test_suggan       från mappen motor
"""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import suggan

BILDER = [{"fil": "a.jpg", "utskrift": True}, {"fil": "b.jpg", "utskrift": False}]


class Prov(unittest.TestCase):
    def setUp(self):
        suggan._skrivna.clear()
        for p in (mock.patch.dict(suggan._l), mock.patch.object(suggan.bilder, "_json", return_value={})):
            p.start()
            self.addCleanup(p.stop)
        suggan._l.update(nr=0, fil=None, nar=0.0, trasig=False, larm=None, sedan=0)

    def test_utan_bilder_andras_inget(self):
        with mock.patch.object(suggan.bilder, "alla", return_value=[]):
            self.assertRaises(ValueError, suggan.gor, "print")
        self.assertEqual(suggan.las()["nr"], 0)

    def test_bara_utvalda_bilder_skrivs_ut(self):
        with mock.patch.object(suggan.bilder, "alla", return_value=BILDER):
            for nr in (1, 2):
                lage = suggan.gor("print")
                self.assertEqual((lage["nr"], lage["fil"]), (nr, "a.jpg"))
                suggan._l["nar"] -= suggan.UTMATNING

    def test_strul_och_lagning(self):
        suggan._l["sedan"] = 2
        with mock.patch.object(suggan.bilder, "alla", return_value=BILDER), mock.patch.object(suggan.random, "random", return_value=0):
            self.assertTrue(suggan.gor("print")["trasig"])
        self.assertIsNotNone(suggan.gor("ring")["tekniker"])
        suggan._l["larm"] -= suggan.GATT + suggan._l["vantan"]
        lage = suggan.las()
        self.assertEqual((lage["trasig"], lage["tekniker"]), (False, None))


if __name__ == "__main__":
    unittest.main()

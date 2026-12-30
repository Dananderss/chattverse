"""Snabba tester utan modell: python test/test_kanslighet.py"""
import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
import kanslighet as k


def hitta(text):
    return [f["kategori"] for f in k.sok_uppgifter([{"text": text}])]


class Test(unittest.TestCase):
    def test_hittar(self):
        for text, vantat in {
            "811218-9876": "Personnummer", "det är 198112189876 ok": "Personnummer",
            "4111 1111 1111 1111": "Kortnummer", "Portkoden är 4711": "Lösenord eller kod",
            "lösenord: hemligt": "Lösenord eller kod", "070-1740605": "Telefonnummer",
            "+46 70 174 06 05": "Telefonnummer", "a.b@exempel.se": "E-postadress",
            "Påhittsgatan 12": "Gatuadress", "https://maps.app.goo.gl/x": "Kartposition",
        }.items():
            self.assertEqual(hitta(text), [vantat], text)

    def test_larmar_inte(self):
        for text in ("811218-9875", "4111 1111 1111 1112", "vi ses 12:30 den 14 mars",
                     "jag glömde lösenordet igen", "kostar 38 000", "0701740605123",
                     "vägen 12 km bort", "2021-03-02 07:14"):
            self.assertEqual(hitta(text), [], text)

    def test_niva(self):
        f = lambda a, skamt=False: {"allvar": a, "skamt": skamt}
        self.assertEqual(k.niva([]), "LÅG")
        self.assertEqual(k.niva([f(1), f(3, True)]), "LÅG")
        self.assertEqual(k.niva([f(2), f(1)]), "MEDEL")
        self.assertEqual(k.niva([f(2), f(3)]), "HÖG")


unittest.main()

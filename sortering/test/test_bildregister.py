import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import bildregister as b  # noqa: E402


def m(tid, text="", media=None):
    return {"tid": tid, "vem": "Kim", "text": text, "media": media, "typ": "bild" if media else None}


class Prov(unittest.TestCase):
    def test_kopplar_trasigt_namn_pa_numret(self):
        p = b.koppla([m("2024-01-02 10:00", media="00000007-Skärm.png"), m("2024-01-02 10:01", media="a.mp4")], ["00000007-SkaÌˆrm.png"])
        self.assertEqual([x["fil"] for x in p], ["00000007-SkaÌˆrm.png"])

    def test_krockande_namn(self):
        post = lambda nr, tid: {"nr": nr, "fil": f"{nr}.JPG", "kategori": "meme", "detalj": "", "tid": tid}
        n = b.namnge([post(1, "2024-01-02 10:00"), post(2, "2024-01-02 10:00"), post(3, "2024-01-02 11:30"), post(4, "2024-01-03 09:00")])
        self.assertEqual([x["nytt"] for x in n], ["meme_20240102_1000_1.jpg", "meme_20240102_1000_2.jpg", "meme_20240102_1130.jpg", "meme_20240103.jpg"])

    def test_namn_maste_sta_i_chatten(self):
        s = {"kategori": "karaktär", "detalj": "man", "namn": "Robin", "beskrivning": "", "saker": "ja"}
        self.assertEqual(b.bedom(s, ["Kolla på Robin!"])["detalj"], "robin")
        self.assertEqual(b.bedom(s, ["Kolla här"])["detalj"], "okänd")

    def test_namn_far_sta_i_bilden(self):
        s = {"kategori": "karaktär", "detalj": "", "namn": "Robin", "text": "ROBIN AB", "beskrivning": "", "saker": "ja"}
        self.assertEqual(b.bedom(s, ["Kolla här"])["detalj"], "robin")

    def test_rattelse(self):
        syften = {"MVP": {"vad": "", "gissa": False}, "hemma-hos-Kim": {"vad": "", "gissa": False}, "Reklam": {"vad": "", "gissa": True}}
        r = b.ratta("Rättelser:\na.jpg = karaktär_Robin_MVP\nb.jpg = konst_hemma_hos_kim\n", {"a.jpg", "b.jpg"})
        self.assertEqual(b.tolka(r["a.jpg"], syften), {"kategori": "karaktär", "detalj": "Robin", "syfte": "MVP"})
        self.assertEqual(b.tolka(r["b.jpg"], syften), {"kategori": "konst", "detalj": "", "syfte": "hemma-hos-Kim"})
        self.assertEqual(b.tolka("djur_MVP_hund_snö", syften), {"kategori": "djur", "detalj": "hund-snö", "syfte": "MVP"})
        n = b.namnge([{"nr": 1, "fil": "a.JPG", **b.tolka("konst_hemma_hos_kim", syften), "tid": "2024-01-02 10:00"}])
        self.assertEqual(n[0]["nytt"], "konst_hemma-hos-Kim_20240102.jpg")
        nu = {f"0000000{i}-A.jpg": f"mat_{i}" for i in (1, 2, 3, 5)}
        r = b.ratta("00000002-A.jpg = djur_hund\nGodkända: 1-3, 5", set(nu), nu)
        self.assertEqual(r, {**nu, "00000002-A.jpg": "djur_hund"})
        self.assertEqual(b.ratta("a.jpg = djur_okapi_eklam", {"a.jpg"}, syften=["Reklam", "MVP"]), {"a.jpg": "djur_okapi_Reklam"})
        text = "a.jpg = djur_okapi\na.jpg | placering = vid sjön = norra\na.jpg | roll = NPC"
        self.assertEqual(b.ratta(text, {"a.jpg"}), {"a.jpg": "djur_okapi"})
        self.assertEqual(b.las_tillagg(text, {"a.jpg"}), {"a.jpg": {"placering": "vid sjön = norra", "roll": "NPC"}})
        for fel in ("Godkända: 4", "c.jpg = meme", "a.jpg = ../x"):
            with self.assertRaises(ValueError):
                b.ratta(fel, {"a.jpg"})


if __name__ == "__main__":
    unittest.main()

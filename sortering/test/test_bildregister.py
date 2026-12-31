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


if __name__ == "__main__":
    unittest.main()

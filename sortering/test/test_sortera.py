"""Snabba tester utan modell: python -m unittest discover test"""
import sys, tempfile, unittest
from collections import Counter
from pathlib import Path
HAR = Path(__file__).parent
sys.path.insert(0, str(HAR.parent))
import sortera as s


def las(text):
    with tempfile.TemporaryDirectory() as d:
        f = Path(d) / "c.txt"
        f.write_text(text, encoding="utf-8")
        return s.las_chatt(f)


def post(namn, rader):
    return {"namn": Counter({namn: 1}), "texter": ["x"], "rader": set(rader),
            "pahittad": Counter()}


class Test(unittest.TestCase):
    def test_android_och_iphone_ger_samma(self):
        a, b = (s.las_chatt(HAR / f"pahittad_{x}.txt") for x in ("android", "iphone"))
        self.assertEqual(a, b)
        self.assertEqual(len(a), 41)
        self.assertIn("släcka med mjölk", a[4]["text"])
        self.assertEqual(a[4]["media"], "IMG-20210302-WA0001.jpg")

    def test_datumordning(self):
        self.assertEqual(las("3/4/21, 9:05 PM - A: x\n3/25/21, 9:05 AM - A: y\n")[0]["tid"],
                         "2021-03-04 21:05")
        self.assertEqual(las("03/04/2021 21:05 - A: x\n")[0]["tid"], "2021-04-03 21:05")

    def test_uppdelning_tacker_allt_en_gang(self):
        m = s.las_chatt(HAR / "pahittad_android.txt")
        for tak in (50, 700, 1200, 99999):
            self.assertEqual([i for a, b in s.dela_upp(m, tak) for i in range(a, b)],
                             list(range(len(m))))

    def test_stada(self):
        self.assertEqual(s.stada("Korv med Silvia. [9, 10, 13]'}, 10."), "Korv med Silvia.")
        self.assertEqual(s.stada("sina handlingar [1, 2]."), "sina handlingar.")
        self.assertEqual(s.stada("Helt vanlig text (ja)."), "Helt vanlig text (ja).")

    def test_liknar(self):
        self.assertTrue(s.liknar("Sågen", "sågen i skogen"))
        self.assertTrue(s.liknar("Greta", "mormor Greta"))
        self.assertFalse(s.liknar("Lotta", "mormor Greta"))
        self.assertFalse(s.liknar("Kim", "Kungen"))

    def slå_ihop(self, poster, grupper, avsandare, svar="samma"):
        medd = [{"vem": "A", "text": "x"}] * 9
        gammal = s.fraga_modell
        s.fraga_modell = lambda *a: {"grupper": grupper} if a[3] is s.GRUPPSCHEMA else {"svar": svar}
        try:
            return s.sla_ihop("m", poster, None, avsandare, medd)
        finally:
            s.fraga_modell = gammal

    def test_sla_ihop(self):
        poster = lambda: [post("Lotta", [1]), post("Greta", [2]), post("Lotta B", [3]),
                          post("Kim A", [4]), post("Kim B", [5])]
        rader = lambda ut: sorted(tuple(sorted(p["rader"])) for p in ut)
        ut = self.slå_ihop(poster(), [[1, 2, 3]], {"Kim A", "Kim B"})
        self.assertEqual(rader(ut), [(1, 3), (2,), (4,), (5,)])
        # Olika namn slås inte ihop men får en ledtråd åt båda hållen.
        kanske = {s.huvudnamn(p): p.get("kanske") for p in ut}
        self.assertEqual(kanske["Greta"], {"Lotta"})
        self.assertEqual(kanske["Lotta"], {"Greta"})
        ut = self.slå_ihop(poster(), [[1, 2, 3]], set(), "olika")
        self.assertEqual(len(ut), 5)

    def test_avsandare_slas_inte_ihop_via_omvag(self):
        ut = self.slå_ihop([post("Kim A", [1]), post("Kim", [2]), post("Kim B", [3])],
                           [], {"Kim A", "Kim B"})
        self.assertEqual(len(ut), 2)

    def test_stam(self):
        self.assertEqual(len({s.stam(n) for n in ("Stuga", "stugan", "Stugans")}), 1)
        self.assertEqual(s.stam("den Stugan"), s.stam("stuga"))
        self.assertNotEqual(s.stam("Stugan"), s.stam("Stugan i Umeå"))

    def test_hitta_fler(self):
        m = [{"text": t} for t in ("sandens kant", "sandlåda", "Sand!", "min mamma")]
        ut = s.hitta_fler([post("Sand", [2]), post("Mamma", [])], m)
        self.assertEqual([sorted(p["rader"]) for p in ut], [[0, 2], []])

    def test_samtal_over_midnatt_och_paus(self):
        m = s.las_chatt(HAR / "kontext" / "pahittad_kontext.txt")
        self.assertEqual(s.hitta_samtal(m), [(0, 2), (2, 8), (8, 13), (13, 17), (17, 23), (23, 27)])
        self.assertEqual([(u["fran"], u["till"]) for u in s.hitta_utlagg(m)], [(13, 14)])

    def test_samtal_klyvs_bara_nar_de_ar_for_stora(self):
        m = s.las_chatt(HAR / "kontext" / "pahittad_kontext.txt")
        starter = {a for a, _ in s.hitta_samtal(m)}
        self.assertTrue(all(a in starter for a, _ in s.dela_upp(m, 1200)))

    def test_sparrar(self):
        for f in (lambda: s.kontrollera_modell("kimi:cloud"),
                  lambda: s.hitta_chatt(HAR.parent / "sortera.py")):
            with self.assertRaises(SystemExit):
                f()

    def test_hittar_iphonefilen_bland_andra(self):
        with tempfile.TemporaryDirectory() as d:
            for n in ("_chat.txt", "delad.txt"):
                (Path(d) / n).write_text("x", encoding="utf-8")
            self.assertEqual(s.hitta_chatt(d).name, "_chat.txt")

    def test_utan_traff(self):
        varld = {"platser": [{"namn": "Sågen", "rader": [1]}], "jargong": [],
                 "personer": [{"namn": "Kim", "rader": [3, 5]}],
                 "hojdpunkter": [{"fran": 6, "till": 8}]}
        samtal = [(0, 2), (2, 4), (4, 7), (7, 10), (10, 12)]
        # Det sista samtalet har inte lästs. Kim är avsändare och räknas inte som träff.
        self.assertEqual(s.utan_traff(varld, samtal, [(0, 10)], {"Kim"}), ([0, 1, 2, 3], [1]))

    def test_raknar_bortvalda_rader(self):
        bort = Counter()
        s.las_chatt(HAR / "pahittad_android.txt", bort)
        self.assertEqual(sum(bort.values()), 4)

    def test_rena_namn(self):
        ut = las("[2021-03-02, 07:12:01] Kim          🎈 🎺: hej\n[2021-03-02, 07:12:02] 🎈: hej\n"
                 "[2021-03-02, 07:12:03] Bo 🎈: a\n[2021-03-02, 07:12:04] Bo 🎺: b\n")
        self.assertEqual([m["vem"] for m in ut], ["Kim", "🎈", "Bo 🎈", "Bo 🎺"])

    def test_skratt(self):
        for t in ("Hahaha", "hehehhe", "Hejehehe", "Hehehwhw", "nej 😂", "lol", "hihi ja"):
            self.assertTrue(s.ar_skratt(t), t)
        for t in ("hej", "Haha" [:2], "hejhej hallå"[:3], "ja jo ha", "hoj hoj", "lolita", "oja"):
            self.assertFalse(s.ar_skratt(t), t)

    def test_scen_kraver_citattecken(self):
        m = s.las_chatt(HAR / "scen" / "_chat.txt")
        self.assertTrue(s.ar_scen(m, 3, 15))
        self.assertFalse(s.ar_scen(m, 0, 2))

    def test_for_langt_svar_delas_vid_paus(self):
        m = s.las_chatt(HAR / "kontext" / "pahittad_kontext.txt")
        starter, anrop = {a for a, _ in s.hitta_samtal(m)}, []
        tomt = {"platser": [], "personer": [], "jargong": [], "hojdpunkter": []}

        def svara(modell, system, text, schema, cache):
            anrop.append(text)
            if len(anrop) == 1:
                raise s.ForLangt
            return {k: list(v) for k, v in tomt.items()}
        gammal, s.fraga_modell = s.fraga_modell, svara
        try:
            r, hoppade = s.analysera_del("m", m, 0, len(m), 12000, None)
        finally:
            s.fraga_modell = gammal
        self.assertEqual((len(r), hoppade), (2, 0))
        forsta = anrop[2].splitlines()[1].split("] ", 1)[1]
        self.assertIn(forsta, {f"{m[i]['vem']}: {m[i]['text']}" for i in starter})

    def test_hela_scenen(self):
        m = s.las_chatt(HAR / "scen" / "_chat.txt")
        self.assertEqual(s.hela_scenen(m, 6, 8, 3, 16), (3, 15))
        self.assertEqual(s.hela_scenen(m, 3, 15, 3, 16), (3, 15))

    def test_maskering(self):
        self.assertEqual(s.maskera("Åsa: hej 12"), "Xxx: xxx 99")


unittest.main()

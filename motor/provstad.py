"""En påhittad provstad för att mäta hur snabbt motorn ritar. Den rör inte den riktiga världen.

  python provstad.py            100 hus, öppnas i webbläsaren med mätaren på
  python provstad.py 200        antal hus
  python provstad.py --varld    mäter en kopia av den riktiga världen i stället
  python provstad.py --tyst     öppnar inte webbläsaren

Staden slumpas fram men blir likadan varje gång. Den finns bara i minnet och försvinner när fönstret stängs, så det går
bra att bygga om i den. Körs på en egen port, så den vanliga motorn kan vara igång samtidigt. Stäng ändå den
fliken innan du mäter, för de delar på grafikkortet.
"""
import json
import math
import os
import random
import sys
import webbrowser
from pathlib import Path

HAR = Path(__file__).resolve().parent
PORT = int(os.environ.setdefault("VERSE_PORT", "8790"))

HUSEN = ["gathus-tva", "gavelhus", "korsvirkeshus", "hornhus", "gathus-lagt", "gardshus", "portgang"]
PUTS = ["#d9b98a", "#c97f5b", "#e3d7bd", "#a9b7a0", "#b9a7c0", "#d8c25f", "#9fb3bf", "#c9998f"]


def stad(antal=100):
    s, katalog, ut = random.Random(7), json.loads((HAR / "objekt/objekt.json").read_text(encoding="utf-8")), {}

    def lagg(typ, namn, pos, storlek, farg, rot=0, **mer):
        id_ = f"prov-{len(ut) + 1}"
        ut[id_] = {"typ": typ, "namn": namn, "pos": [round(x, 2) for x in pos], "rot": round(rot, 1), "storlek": storlek, "farg": farg, **mer}

    def modell(m, x, z, rot=0, y=0.0, skala=1.0, farg=None):
        k = katalog[m]
        lagg("modell", k["namn"], [x, y, z], [round(v * skala, 3) for v in k["storlek"]], farg or k["farg"], rot, modell=m, kategori=k["kategori"])

    sida = 30 * math.ceil(math.sqrt(antal / 3.2)) + 20
    lagg("yta", "Gräset", [0, -0.1, 0], [560, 0.1, 500], "#7d9468", textur="gras", last=True)
    rutor = math.ceil(math.sqrt(antal / 3.2))
    halva = rutor * 30 / 2
    for i in range(rutor + 1):   # svagt böjda gator åt båda hållen
        v = -halva + i * 30
        kurva = [[-0.5, s.uniform(-0.2, 0.2)], [-0.2, s.uniform(-0.3, 0.3)], [0.2, s.uniform(-0.3, 0.3)], [0.5, s.uniform(-0.2, 0.2)]]
        lagg("vag", f"Provgata {i + 1}", [0, 0, v], [sida, 0.08, 4], "#5f6166", textur="asfalt", bredd=5, trottoar=1.6, punkter=kurva)
        lagg("vag", f"Provgränd {i + 1}", [v, 0, 0], [4, 0.06, sida], "#7a7468", textur="gatsten", bredd=4, trottoar=0, punkter=[[z, x] for x, z in kurva])
    hus = 0
    for i in range(rutor):
        for j in range(rutor):
            cx, cz = -halva + 15 + i * 30, -halva + 15 + j * 30
            for sidan in s.sample(range(4), 4):
                if hus >= antal:
                    break
                v = sidan * 90
                a = math.radians(v)
                m = s.choice(HUSEN)
                ut_ = 10.5 - katalog[m]["storlek"][2] / 2
                modell(m, cx + math.sin(a) * ut_, cz + math.cos(a) * ut_, v + s.uniform(-4, 4), skala=s.choice([1, 1, 1.08, 0.94]), farg=s.choice(PUTS))
                hus += 1
                fx, fz = cx + math.sin(a) * 11.6, cz + math.cos(a) * 11.6   # trottoaren utanför
                for f in s.sample(["parkbank", "krukor", "cykel", "krukor", "brevlada", "cykel"], 2):
                    d = s.uniform(-6, 6)
                    modell(f, fx + math.cos(a) * d, fz - math.sin(a) * d, v)
            modell(s.choice(["lind", "frukttrad"]), cx, cz, s.uniform(0, 360), skala=s.uniform(0.8, 1.2))
            modell("vedstapel" if s.random() < 0.4 else "tvattlina", cx + 2.5, cz + 2, s.uniform(0, 360))
            if s.random() < 0.3:
                modell("uteservering", cx - 12.5, cz + 12.5, 45)
            modell("gatlykta", cx - 12, cz - 12, 45)
            lagg("lykta", "Provlykta", [cx + 12, 0, cz + 12], [0.3, 4.8, 0.3], "#33363b", 225)
            lagg("trad", "Provträd", [cx + 12, 0, cz - 12], [3, s.choice([5, 6]), 3], s.choice(["#5f7d4a", "#6d8a4f"]))
    for n in range(8):   # motorns egna hus, med saker i
        x, z = -halva - 14, -halva + 10 + n * 14
        lagg("hus", f"Provbutik {n + 1}", [x, 0, z], [11, 4.2, 10], s.choice(PUTS), 90, textur=s.choice(["tegel", "vit-puts", "plank"]), skylt=True, insida={"farg": "#efe8da", "textur": "vit-puts", "list": "#efece4"})
        for m, dx, dz in [("bokhylla", 0, -4), ("skrivbord", 1, 1), ("kontorsstol", 0, 1), ("lp-bank", -2.5, 0), ("dator", 1, 1)]:
            modell(m, x + dx, z + dz, 90, 0.85 if m == "dator" else 0.1)
        lagg("armatur", "Provlysrör", [x, 3.2, z], [3, 0.8, 0.35], "#2b2d31")
        lagg("block", "Provlåda", [x + 9, 0, z], [1, 1, 1], s.choice(PUTS), roughness=0.3, form=s.choice(["Låda", "Cylinder", "Bord"]))
        lagg("block", "Provglas", [x + 9, 0, z + 3], [1.5, 2, 0.1], "#9fd0e0", roughness=0.05, alpha=0.3)
    return {"namn": "Provstaden", "granser": {"x0": -245, "x1": 245, "z0": -245, "z1": 245}, "start": {"pos": [0, 0.2, 12], "vrid": 0},
            "klockan": 15, "dygn_minuter": 24, "objekt": ut}


class Minne:
    """Samma metoder som privatvarld.Varldsfiler, men inget skrivs till disken."""
    def __init__(self, varld):
        self.varld, self.nr = varld, 0

    def las(self):
        return self.varld

    def rev(self):
        return str(self.nr)

    def andra(self, andringar):
        for a in andringar:
            if a["efter"] is None:
                self.varld["objekt"].pop(a["id"], None)
            else:
                self.varld["objekt"][a["id"]] = a["efter"]
        return {"konflikter": [], "privata": []}

    def versioner(self, _):
        return []


def main():
    sys.stdout.reconfigure(errors="replace")
    import server
    tal = [int(a) for a in sys.argv[1:] if a.isdigit()]
    server.VARLDEN = Minne(server.VARLDEN.las() if "--varld" in sys.argv else stad(*tal[:1]))

    class Svar(server.Svar):
        def far(self, vag):   # här går det bara att bygga, så att inget annat än provstaden ändras
            if self.command == "GET" or vag in ("/api/andra", "/api/narvaro"):
                return True
            self.skicka(403, {"fel": "Provstaden sparar bara det du bygger"})
            return False

    adress = f"http://localhost:{PORT}/?mat"
    try:
        s = server.Server(("127.0.0.1", PORT), Svar)
    except OSError:
        sys.exit(f"Porten {PORT} är upptagen. Är provstaden redan igång? Öppna {adress}")
    print(f"Provstaden är igång på {adress}, med {len(server.VARLDEN.las()['objekt'])} objekt.\nStäng det här fönstret för att stänga av den.", flush=True)
    if "--tyst" not in sys.argv:
        webbrowser.open(adress)
    try:
        s.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

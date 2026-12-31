"""Möbler till ett för rent och för tyst höghus: reception, långbord, stol och ett chefsskrivbord.

  blender --background --factory-startup --python motor/blender/kontor.py -- [--bilder MAPP] [namn ...]
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bygg_objekt as bo  # noqa: E402
from bygg_objekt import farg, lada, mat, ringar, rund, svep  # noqa: E402
from skulpturer import kula  # noqa: E402
from stad import balk, rutnat  # noqa: E402

svartek = lambda: farg("#1f1b19", 0.35)
marmor = lambda: mat("Marmor", "#e9e8e4", 0.2)
massing = lambda: mat("Borstad massing", "#b08d4a", 0.35, 1)
morkbla = lambda: mat("Morkbla", "#142238", 0.45)
laderkladsel = lambda: mat("Svart lader", "#17181a", 0.45)


def bage(r, z0, z1, m, v0=205, v1=335, n=30, tjock=0.05, my=1.6):
    """En böjd skiva: från radien r och utåt, mellan två höjder."""
    P = lambda v, q, z: (q * math.cos(math.radians(v)), my + q * math.sin(math.radians(v)), z)
    vs = [v0 + (v1 - v0) * i / n for i in range(n + 1)]
    ringar([[P(v, r, z0), P(v, r + tjock, z0), P(v, r + tjock, z1), P(v, r, z1)] for v in vs], m)
    for p in bo.delar[-1].data.polygons:
        p.use_smooth = False


def reception():
    """En båge i marmor och mörkblått, med ljus under kanten och ett tomt besökskort."""
    bage(1.75, 0.0, 0.1, laderkladsel(), tjock=0.06)
    bage(1.8, 0.1, 1.02, farg("#142238", 0.4), tjock=0.08)
    for i in range(13):
        v = math.radians(208 + i * 124 / 12)
        lada(0.02, 0.03, 0.9, (1.885 * math.cos(v), 1.6 + 1.885 * math.sin(v), 0.11), massing(), (0, 0, math.degrees(v) + 90), 0)
    bage(1.86, 1.0, 1.02, mat("Bla ljuslist", "#7fb4ff", 0.4, glod=3), tjock=0.045)
    bage(1.62, 1.03, 1.08, marmor(), v0=203, v1=337, tjock=0.36)
    bage(1.2, 0.72, 0.755, bo.vit(), tjock=0.6)
    bage(1.2, 0.0, 0.72, laderkladsel(), v0=205, v1=207, n=1, tjock=0.58)
    bage(1.2, 0.0, 0.72, laderkladsel(), v0=333, v1=335, n=1, tjock=0.58)
    lada(0.5, 0.03, 0.31, (0.25, 0.12, 0.86), laderkladsel(), (-8, 0, 0))
    rund(0.02, 0.12, (0.25, 0.14, 0.75), bo.stal(), n=10)
    rund(0.11, 0.012, (0.25, 0.14, 0.755), bo.stal(), n=20)
    lada(0.42, 0.13, 0.018, (0.25, 0.36, 0.755), bo.vit())
    rund(0.045, 0.02, (-0.55, -0.12, 1.08), massing(), n=20, fas=0.004)                     # ringklockan
    kula(-0.55, -0.12, 1.10, 0.04, 0.04, 0.032, massing())
    rund(0.006, 0.015, (-0.55, -0.12, 1.13), massing(), n=8)
    lada(0.11, 0.075, 0.003, (-0.25, -0.17, 1.08), bo.vit(), (0, 0, 8), 0)
    lada(0.11, 0.012, 0.001, (-0.245, -0.2, 1.083), morkbla(), (0, 0, 8), 0)
    rund(0.05, 0.3, (0.95, 0.05, 1.08), mat("Vas", "#0f1012", 0.15), n=20, r2=0.035)        # en ensam vit blomma
    svep([[0.95, 0.05, 1.35, 0.004], [0.96, 0.04, 1.6, 0.004], [0.93, 0.0, 1.72, 0.004]], mat("Stjalk", "#4b6b3c", 0.8), 6, 3)
    for i in range(6):
        v = math.pi * i / 3
        kula(0.93 + 0.03 * math.cos(v), 0.0 + 0.03 * math.sin(v), 1.735, 0.026, 0.026, 0.014, bo.vit(), 8)
    ut = []
    for g in range(212, 335, 19):
        v = math.radians(g)
        ut.append([0.75, 1.08, 0.5, round(1.72 * math.cos(v), 3), 0, round(-(1.6 + 1.72 * math.sin(v)), 3)])
    return ut


def ekbord():
    """Ett sex meter långt bord i svart ek, med en ensam kapris på ett fat."""
    m = svartek()
    n = 24
    kant = lambda x: 0.62 - 0.1 * (x / 3) ** 2
    for i in range(4):                                                                      # fyra plank med levande kant
        a, c = -1 + i * 0.5, -0.5 + i * 0.5
        xs = [-3 + 6 * k / n for k in range(n + 1)]
        f = lambda x, t: kant(x) * t + (0.012 * math.sin(x * 2.3 + i) if abs(t) == 1 else 0)
        ringar([[(x, f(x, a) + 0.003, 0.70), (x, f(x, c) - 0.003, 0.70), (x, f(x, c) - 0.003, 0.765), (x, f(x, a) + 0.003, 0.765)] for x in xs], m)
        for p in bo.delar[-1].data.polygons:
            p.use_smooth = False
    for x in (-2.1, 2.1):
        for t in (-1, 1):
            balk((x - 0.25 * t, -0.42, 0.0), (x + 0.12 * t, 0.42 * 0.2, 0.70), 0.12, 0.12, m)
            balk((x - 0.25 * t, 0.42, 0.0), (x + 0.12 * t, -0.42 * 0.2, 0.70), 0.12, 0.12, m)
    balk((-2.1, 0, 0.35), (2.1, 0, 0.35), 0.09, 0.14, m)
    prof = [(0.06, 0.765), (0.07, 0.775), (0.13, 0.785), (0.165, 0.80), (0.16, 0.804), (0.12, 0.79), (0.0005, 0.785)]
    ringar([[(r * math.cos(v), r * math.sin(v), z) for v in (2 * math.pi * i / 32 for i in range(32))] for r, z in prof], mat("Porslin", "#f4f3ef", 0.15))
    kula(0.012, -0.008, 0.793, 0.0085, 0.0075, 0.0075, mat("Vit kapris", "#e7ead2", 0.5), 12)
    svep([[0.02, -0.008, 0.794, 0.0018], [0.03, -0.01, 0.797, 0.0012]], mat("Stjalk", "#4b6b3c", 0.8), 5, 1)
    return [[6, 0.77, 1.15, 0, 0, 0]]


def konferensstol():
    m, s = laderkladsel(), bo.stal()
    rund(0.03, 0.4, (0, 0, 0.05), s, n=12)
    for i in range(4):
        v = math.pi / 4 + math.pi / 2 * i
        svep([[0, 0, 0.09, 0.022], [0.32 * math.cos(v), 0.32 * math.sin(v), 0.015, 0.014]], s, 8, 1)
    prof = [(-0.25, 0.47), (-0.05, 0.445), (0.14, 0.455), (0.21, 0.52), (0.235, 0.7), (0.26, 0.95), (0.28, 1.12)]
    for lyft, mot in ((0.0, -1), (0.05, 1)):
        o = rutnat([[(x * (0.92 if y < 0 else 1), y - (lyft if z > 0.5 else 0) + 0.05 * (x / 0.25) ** 2 * (-1 if z > 0.5 else 0), z + (lyft if z <= 0.5 else 0) + 0.03 * (x / 0.25) ** 2 * (1 if z <= 0.5 else 0)) for x in (-0.25, -0.17, -0.08, 0, 0.08, 0.17, 0.25)] for y, z in prof], farg("#17181a", 0.45), (0, -mot, mot * 0.6))
        for p in o.data.polygons:
            p.use_smooth = True
    for t in (-1, 1):
        svep([[t * 0.25, -0.2, 0.5, 0.013], [t * 0.29, -0.2, 0.66, 0.013], [t * 0.29, 0.12, 0.67, 0.013], [t * 0.26, 0.2, 0.62, 0.013]], s, 8, 5)
        svep([[t * 0.25, -0.26, 0.49, 0.016], [t * 0.25, 0.16, 0.48, 0.016], [t * 0.25, 0.2, 0.7, 0.016], [t * 0.25, 0.25, 1.13, 0.014]], m, 8, 5)
    return [[0.5, 0.5, 0.5, 0, 0, 0]]


def chefsskrivbord():
    m = farg("#2a1c16", 0.3)
    lada(2.4, 1.1, 0.06, (0, 0, 0.72), m, fas=0.015)
    lada(1.5, 0.62, 0.004, (0, -0.05, 0.78), mat("Skrivunderlagg", "#1d3a34", 0.7), fas=0)
    for t in (-1, 1):
        lada(0.62, 0.95, 0.66, (t * 0.8, 0, 0.06), m, fas=0.012)
        lada(0.66, 0.99, 0.06, (t * 0.8, 0, 0), laderkladsel())
        for i in range(3):                                                                  # lådorna vetter mot stolen
            lada(0.54, 0.03, 0.19, (t * 0.8, 0.475, 0.1 + i * 0.205), m, fas=0.01)
            svep([[t * 0.8 - 0.07, 0.5, 0.2 + i * 0.205, 0.006], [t * 0.8 - 0.06, 0.525, 0.2 + i * 0.205, 0.006], [t * 0.8 + 0.06, 0.525, 0.2 + i * 0.205, 0.006], [t * 0.8 + 0.07, 0.5, 0.2 + i * 0.205, 0.006]], massing(), 6, 2)
    lada(1.0, 0.03, 0.6, (0, -0.4, 0.1), m)
    for x0, x1 in ((-1.12, -0.42), (-0.35, 0.35), (0.42, 1.12)):                            # fyllningar mot besökaren
        y = -0.425 if x0 == -0.35 else -0.485
        for a, b, c, d in ((x0, x1, 0.14, 0.17), (x0, x1, 0.62, 0.65), (x0, x0 + 0.03, 0.14, 0.65), (x1 - 0.03, x1, 0.14, 0.65)):
            lada(b - a, 0.02, d - c, ((a + b) / 2, y, c), massing(), fas=0)
    rund(0.09, 0.02, (0.9, 0.2, 0.78), massing(), n=24, fas=0.004)                           # lampan
    svep([[0.9, 0.2, 0.8, 0.009], [0.9, 0.2, 1.1, 0.009], [0.85, 0.14, 1.18, 0.009], [0.78, 0.08, 1.17, 0.009]], massing(), 8, 5)
    svep([[0.62, 0.08, 1.12, 0.05], [0.78, 0.08, 1.15, 0.062], [0.94, 0.08, 1.12, 0.05]], mat("Gront glas", "#1f6b4c", 0.2, glod=0.6), 12, 3)
    return None


KONTOR = {
    "reception": (reception, "Reception med ljuslist", "Kontor", None),
    "ekbord": (ekbord, "Långbord i svart ek med en kapris", "Kontor", None),
    "konferensstol": (konferensstol, "Konferensstol", "Kontor", None),
    "chefsskrivbord": (chefsskrivbord, "Chefsskrivbord", "Kontor", None),
}

if __name__ == "__main__":
    bo.ALLA = KONTOR
    bo.huvud()

"""Stora hus: en tegelfabrik och Riskdagen, ett tungt stenhus med två torn som är löst format efter en romansk domkyrka.

  blender --background --factory-startup --python motor/blender/storhus.py -- [--bilder MAPP] [namn ...]

Riskdagen går att gå in i. Framsidan är -Y.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bygg_objekt as bo  # noqa: E402
from bygg_objekt import farg, lada, mat, nat, ringar, rund, svep  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from skulpturer import kula  # noqa: E402
from stad import delat, glas, jarn, morkglas, rutnat, smuts, sockel_, tant  # noqa: E402

hinder = []
bly = lambda: mat("Blytak", "#6b7274", 0.7, 0.2)


def block(x0, x1, y0, y1, z0, z1, m, steg=0.8, krock=True, sidor="fbvhu"):
    """En låda med tät yta, så att smutsen får form. sidor: fram, bak, vänster, höger, upp, ner."""
    X, Y, Z = delat(x0, x1, steg), delat(y0, y1, steg), delat(z0, z1, steg)
    for s, P, mot in (("f", [[(x, y0, z) for x in X] for z in Z], (0, -1, 0)), ("b", [[(x, y1, z) for x in X] for z in Z], (0, 1, 0)),
                      ("v", [[(x0, y, z) for y in Y] for z in Z], (-1, 0, 0)), ("h", [[(x1, y, z) for y in Y] for z in Z], (1, 0, 0)),
                      ("u", [[(x, y, z1) for x in (x0, x1)] for y in (y0, y1)], (0, 0, 1)), ("n", [[(x, y, z0) for x in (x0, x1)] for y in (y0, y1)], (0, 0, -1))):
        if s in sidor:
            rutnat(P, m, mot)
    if krock:
        hinder.append([x1 - x0, z1 - z0, y1 - y0, (x0 + x1) / 2, z0, -(y0 + y1) / 2])


def bage(x, y, z, b, h, vrid, m, ram=None, r=0.09, ut=0.03, djup=0.0):
    """Ett rundbågat fönster. x, y, z är mitten nertill, h höjden till bågens början. vrid 0 ser mot -Y."""
    n0, v = len(bo.delar), [math.pi * i / 10 for i in range(11)]
    kant = [(b / 2, 0.0), *((b / 2 * math.cos(a), h + b / 2 * math.sin(a)) for a in v), (-b / 2, 0.0)]
    if m:
        nat([(u, -ut + djup, w) for u, w in kant], [tuple(range(len(kant)))[::-1]], m)
        bo.delar[-1].data.flip_normals()
    if ram:
        svep([[u, -ut, w, r] for u, w in kant], ram, 6, 1)
        lada(b + 3 * r, 0.16, 0.1, (0, -ut - 0.02, -0.1), ram)
    f = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(vrid), 4, "Z")
    for o in bo.delar[n0:]:
        o.matrix_world = f @ o.matrix_world


def list_(x0, x1, y0, y1, z, m, ut=0.14, h=0.22):
    block(x0 - ut, x1 + ut, y0 - ut, y1 + ut, z, z + h, m, 1.2, False, "fbvhun")


def bagfris(P, vrid, m):
    """Små bågar under en list."""
    for p in P:
        bage(*p, 0.42, 0.05, vrid, None, m, 0.05, 0.05)


def klar(h=99):
    bo.smutsa(bo.delar, lambda p: smuts(p, h))
    ut = list(hinder)
    hinder.clear()
    return ut


def taket(P, m, mot):
    """En takyta som också syns underifrån."""
    rutnat(P, m, mot)
    rutnat([[(x, y, z - 0.05) for x, y, z in r] for r in P], mat("Takets undersida", "#5a4c40", 0.9), tuple(-q for q in mot))


def riskdagen():
    sten, list_m, tak = farg("#b0aca2", 0.95), mat("Listverk", "#9a9384", 0.95), bly()
    inne, golv, tra = mat("Kalksten", "#b9b2a2", 0.95), mat("Stengolv", "#6f6b64", 0.8), bo.morktra()
    sl = random.Random(6)
    ruta = lambda: tant() if sl.random() < 0.25 else morkglas()
    Y0, Y1, Y2 = -10.0, 6.0, 11.5                                                                     # fronten, korsarmen, koret
    # Tornen
    for t in (-1, 1):
        cx, cy, w = t * 4.9, Y0 + 2.1, 2.2
        a = (cx - w, cx + w, cy - w, cy + w)
        block(*a, 0, 16.5, sten)
        for z in (0, 7.0, 10.2, 13.3, 16.3):
            list_(*a, z, list_m, 0.16 if z else 0.22, 0.24 if z else 0.6)
        for vrid, dx, dy in ((0, 0, -1), (90, 1, 0), (180, 0, 1), (270, -1, 0)):
            for z in (7.75, 10.95, 14.0):
                for i in (-1, 0, 1):
                    q = i * 1.05
                    bage(cx + dx * w + (q if not dx else 0), cy + dy * w + (q if dx else 0), z, 0.62, 0.95, vrid, morkglas(), list_m, 0.07)
            for q in (-1.5, -0.9, -0.3, 0.3, 0.9, 1.5):
                for z in (6.75, 9.95, 13.05, 16.05):
                    bagfris([(cx + dx * w + (q if not dx else 0), cy + dy * w + (q if dx else 0), z)], vrid, list_m)
        bage(cx, cy - w, 3.6, 0.8, 1.3, 0, ruta(), list_m)
        rund(0.42, 0.1, (cx, cy - w - 0.06, 2.0), list_m, (90, 0, 0), 24)
        rund(0.3, 0.12, (cx, cy - w - 0.07, 2.0), morkglas(), (90, 0, 0), 24)
        bage(cx + t * w, cy, 3.6, 0.8, 1.3, 90 * t, ruta(), list_m)
        k = w + 0.32                                                                                  # spiran
        rutor = [(cx - k, cy - k), (cx + k, cy - k), (cx + k, cy + k), (cx - k, cy + k)]
        for i in range(4):
            p, q = rutor[i], rutor[(i + 1) % 4]
            taket([[(cx + ((p[0] + (q[0] - p[0]) * u) - cx) * (1 - v), cy + ((p[1] + (q[1] - p[1]) * u) - cy) * (1 - v), 16.5 + 6.2 * v) for u in (0, 0.25, 0.5, 0.75, 1)] for v in (0, 0.2, 0.4, 0.6, 0.8, 0.99)], tak, (p[0] + q[0] - 2 * cx, p[1] + q[1] - 2 * cy, 1))
        kula(cx, cy, 22.8, 0.17, m=mat("Matt guld", "#a58a4a", 0.5, 0.8))
        svep([[cx, cy, 22.8, 0.03], [cx, cy, 23.7, 0.015]], jarn(), 6, 1)
    # Fronten mellan tornen, med porten
    b = 2.7
    for x0, x1, z0, z1 in ((-b, -1.15, 0, 9.0), (1.15, b, 0, 9.0), (-1.15, 1.15, 3.6, 9.0)):
        block(x0, x1, Y0 + 0.5, Y0 + 1.1, z0, z1, sten, 0.6)
    rutnat([[(-b + 2 * b * i / 8, Y0 + 0.5, 9 + (3.4 - 3.4 * abs(i / 4 - 1)) * v) for i in range(9)] for v in (0, 0.5, 1)], sten, (0, -1, 0))
    v = [math.pi * i / 12 for i in range(13)]
    for s, y, mot in ((sten, Y0 + 0.49, (0, -1, 0)), (inne, Y0 + 1.11, (0, 1, 0))):                       # det runda i portens överkant
        rutnat([[(-1.15 * math.cos(a), y, 2.45 + 1.15 * math.sin(a)) for a in v], [(-1.15 * math.cos(a), y, 3.6) for a in v]], s, mot)
    rutnat([[(-1.15 * math.cos(a), y, 2.45 + 1.15 * math.sin(a)) for a in v] for y in (Y0 + 0.49, Y0 + 1.11)], list_m, (0, 0, -1))
    for i in range(3):                                                                                # portalen i tre steg
        bage(0, Y0 + 0.48 - i * 0.13, 0, 2.45 + i * 0.36, 2.45, 0, None, list_m, 0.12, 0.0)
    for t in (-1, 1):                                                                                 # portbladen står öppna
        lada(1.1, 0.09, 2.6, (t * 1.12, Y0 + 1.65, 0.02), tra, (0, 0, 90))
        for z in (0.6, 1.9):
            lada(1.0, 0.11, 0.06, (t * 1.12, Y0 + 1.65, z), jarn(), (0, 0, 90))
    for x in (-1.0, 0, 1.0):
        bage(x, Y0 + 0.5, 5.0, 0.6, 1.5, 0, ruta(), list_m, 0.07)
    for i in range(9):
        bage(-2.2 + i * 0.55, Y0 + 0.5, 7.7, 0.36, 0.7, 0, morkglas(), list_m, 0.045)
    list_(-b, b, Y0 + 0.5, Y0 + 1.0, 7.25, list_m, 0.1)
    list_(-b, b, Y0 + 0.5, Y0 + 1.0, 8.85, list_m, 0.12)
    bage(0, Y0 + 0.5, 10.0, 0.6, 0.8, 0, morkglas(), list_m, 0.07)
    for t in (-1, 1):
        svep([[t * b, Y0 + 0.45, 9.05, 0.12], [0, Y0 + 0.45, 12.45, 0.12]], list_m, 6, 3)
    for i, d in enumerate((1.5, 1.05, 0.6)):                                                            # trappan
        lada(4.4 - i * 0.3, d, 0.1, (0, Y0 + 0.5 - d / 2, i * 0.06), sockel_())
    # Sidoskeppen och långhuset
    A, N, y0 = 6.5, 3.7, Y0 + 4.3
    for t in (-1, 1):
        x0, x1 = sorted((t * (A - 0.5), t * A))
        block(x0, x1, y0, Y1, 0, 4.6, sten, sidor="vh")
        rutnat([[(t * (A - 0.51), y, z) for y in delat(y0, Y1, 2)] for z in (0, 4.6)], inne, (-t, 0, 0))
        list_(x0, x1, y0, Y1, 4.4, list_m, 0.1)
        list_(x0, x1, y0, Y1, 0, sockel_(), 0.1, 0.5)
        for i in range(5):
            y = y0 + 1.1 + i * 2.05
            m = ruta()
            bage(t * A, y, 1.7, 0.62, 1.2, 90 * t, m, list_m, 0.07)
            bage(t * (A - 0.53), y, 1.7, 0.62, 1.2, -90 * t, mat("Ljust glas", "#c4d2cf", 0.3, glod=0.5), None)
            block(*sorted((t * A, t * (A + 0.16))), y + 0.85, y + 1.2, 0, 4.4, list_m, 1.2, False)           # lisener
        D = [(A + 0.35, 4.6), (N, 7.0)]
        taket([[(t * (D[0][0] + (D[1][0] - D[0][0]) * u), y, D[0][1] + (D[1][1] - D[0][1]) * u) for y in delat(y0, Y1)] for u in (0, 0.25, 0.5, 0.75, 1)], tak, (t, 0, 2))
        rutnat([[(t * (D[0][0] + (D[1][0] - D[0][0]) * u), y, D[0][1] - 0.08 + (D[1][1] - D[0][1]) * u) for y in (y0, Y1)] for u in (0, 1)], tra, (-t, 0, -2))
        x0, x1 = sorted((t * (N - 0.45), t * N))
        block(x0, x1, Y0 + 1.1, Y1, 5.0, 9.4, sten, krock=False, sidor="vhn")
        rutnat([[(t * (N - 0.46), y, z) for y in delat(Y0 + 1.1, Y1, 2)] for z in (5.0, 9.4)], inne, (-t, 0, 0))
        list_(x0, x1, Y0 + 4.3, Y1, 9.2, list_m, 0.1)
        for i in range(5):
            y = y0 + 1.1 + i * 2.05
            bage(t * N, y, 7.55, 0.5, 0.9, 90 * t, ruta(), list_m, 0.06)
            bage(t * (N - 0.48), y, 7.55, 0.5, 0.9, -90 * t, mat("Ljust glas", "#c4d2cf", 0.3, glod=0.5), None)
        block(*sorted((t * 2.7, t * A)), y0 - 0.1, y0 + 0.02, 0, 9.4, inne, 2)                            # bakom tornen
        for i in range(6):                                                                            # pelarna inne
            y = y0 + 0.2 + i * 2.2
            rund(0.3, 4.4, (t * (N - 0.22), y, 0.3), inne, n=16)
            lada(0.85, 0.85, 0.3, (t * (N - 0.22), y, 0), list_m)
            lada(0.8, 0.8, 0.32, (t * (N - 0.22), y, 4.7), list_m)
            hinder.append([0.7, 5, 0.7, t * (N - 0.22), 0, -y])
            if i < 5:
                q = [math.pi * k / 10 for k in range(11)]
                for dx, mot in ((-0.23, -1), (0.23, 1)):
                    rutnat([[(t * (N - 0.22) + dx, y + 1.1 - 0.8 * math.cos(a), 5.02 - 0.34 * (1 - math.sin(a))) for a in q], [(t * (N - 0.22) + dx, y + 1.1 - 0.8 * math.cos(a), 5.02) for a in q]], inne, (mot, 0, 0))
    nock = 12.6
    for t in (-1, 1):
        taket([[(t * (N + 0.3) * u, y, nock - (nock - 9.4) * u) for y in delat(Y0 + 1.1, Y1 + 2.7)] for u in (0, 0.25, 0.5, 0.75, 1)], tak, (t, 0, 2))
    rutnat([[(x, y, 9.35) for x in (-N, N)] for y in (Y0 + 1.1, Y1)], tra, (0, 0, -1))
    for y in delat(Y0 + 1.8, Y1 - 0.4, 1.5):
        lada(2 * N, 0.25, 0.3, (0, y, 9.05), tra)
    # Korsarmen
    T = 8.6
    for t in (-1, 1):
        block(*sorted((t * (T - 0.5), t * T)), Y1, Y2, 0, 9.4, sten)
        block(*sorted((t * A, t * (T - 0.5))), Y1, Y1 + 0.5, 0, 9.4, sten)
        block(*sorted((t * 3.3, t * (T - 0.5))), Y2 - 0.5, Y2, 0, 9.4, sten)
        rutnat([[(t * (T - 0.51), y, z) for y in (Y1, Y2)] for z in (0, 9.4)], inne, (-t, 0, 0))
        rutnat([[(x, Y1 + 0.51, z) for x in (t * A, t * T)] for z in (0, 9.4)], inne, (0, 1, 0))
        rutnat([[(x, Y1 - 0.01, z) for x in (t * N, t * A)] for z in (4.6, 9.4)], sten, (0, -1, 0))
        rutnat([[(x, Y1 + 0.02, z) for x in (t * N, t * A)] for z in (4.6, 9.4)], inne, (0, 1, 0))
        rutnat([[(x, Y2 - 0.51, z) for x in (t * 3.3, t * T)] for z in (0, 9.4)], inne, (0, -1, 0))
        ym = (Y1 + Y2) / 2
        rutnat([[(t * T, ym + (Y2 - Y1) / 2 * s, 9.4 + 3.2 * (1 - abs(s)) * v) for s in (-1, -0.5, 0, 0.5, 1)] for v in (0, 0.5, 1)], sten, (t, 0, 0))
        list_(*sorted((t * (T - 0.5), t * T)), Y1, Y2, 9.2, list_m, 0.12)
        list_(*sorted((t * A, t * T)), Y1, Y2, 0, sockel_(), 0.1, 0.5)
        for q in (-1.5, 0, 1.5):
            bage(t * T, ym + q, 2.6, 0.7, 1.7, 90 * t, ruta(), list_m, 0.08)
        for i in range(8):
            bage(t * T, ym - 1.93 + i * 0.55, 7.0, 0.36, 0.8, 90 * t, morkglas(), list_m, 0.045)
        bage(t * T, ym, 10.1, 0.6, 0.7, 90 * t, morkglas(), list_m, 0.07)
        svep([[t * (T + 0.25), ym, 12.7, 0.03], [t * (T + 0.25), ym, 13.5, 0.015]], jarn(), 6, 1)
    for s in (-1, 1):
        taket([[(x, (Y1 + Y2) / 2 + s * 3.05 * u, nock - 3.2 * u) for x in delat(-T - 0.3, T + 0.3)] for u in (0, 0.25, 0.5, 0.75, 1)], tak, (0, s, 2))
    rutnat([[(x, y, 9.35) for x in (-T, T)] for y in (Y1, Y2)], tra, (0, 0, -1))
    # Koret, en halvrund utbyggnad
    R, n = 3.6, 20
    v = [math.pi * i / n for i in range(n + 1)]
    for r, m, k in ((R, sten, 1), (R - 0.45, inne, -1)):
        for i in range(n):
            a0, a1 = v[i], v[i + 1]
            rutnat([[(r * math.cos(a), Y2 - 0.1 + r * math.sin(a), z) for a in (a0, a1)] for z in delat(0, 8.0, 0.8)], m, (k * math.cos((a0 + a1) / 2), k * math.sin((a0 + a1) / 2), 0))
    for z, h, r in ((0, 0.5, 0.12), (3.9, 0.22, 0.1), (6.2, 0.22, 0.1), (7.8, 0.25, 0.18)):
        P = [[((R + d) * math.cos(a), Y2 - 0.1 + (R + d) * math.sin(a), zz) for a in v] for d, zz in ((0, z + h), (r, z + h), (r, z), (0, z))]
        for i in range(3):
            for k in range(n):
                a = (v[k] + v[k + 1]) / 2
                rutnat([P[i][k:k + 2], P[i + 1][k:k + 2]], list_m, (math.cos(a) * (i == 1), math.sin(a) * (i == 1), (1, 0, -1)[i]))
    for k in range(9):
        a = math.pi * (k + 0.5) / 9
        bage(R * math.cos(a), Y2 - 0.1 + R * math.sin(a), 6.5, 0.6, 0.7, math.degrees(a) + 90, morkglas(), list_m, 0.055)
    for g in (30, 90, 150):
        a = math.radians(g)
        bage(R * math.cos(a), Y2 - 0.1 + R * math.sin(a), 4.35, 0.6, 1.0, g + 90, ruta(), list_m, 0.07)
        bage((R - 0.47) * math.cos(a), Y2 - 0.1 + (R - 0.47) * math.sin(a), 3.2, 0.7, 1.8, g - 90, mat("Ljust glas", "#c4d2cf", 0.3, glod=0.5), None)
    taket([[((R + 0.3) * u * math.cos(a), Y2 - 0.1 + (R + 0.3) * u * math.sin(a), 8.05 + 2.4 * (1 - u)) for a in v] for u in (1, 0.75, 0.5, 0.25, 0.02)], tak, (0, 0, 1))
    rutnat([[(R * u * math.cos(a), Y2 - 0.6 + R * u * math.sin(a), 8.0) for a in v] for u in (1, 0.02)], inne, (0, 0, -1))
    rutnat([[(-3.3 + 6.6 * i / 4, Y2 - 0.51, z) for i in range(5)] for z in (8.0, 9.4)], inne, (0, -1, 0))
    rutnat([[(-3.3 + 6.6 * i / 4, Y2, z) for i in range(5)] for z in (8.0, 9.4)], sten, (0, 1, 0))
    for t in (-1, 1):
        rutnat([[(x, Y2 - 0.12, z) for x in (t * (R - 0.46), t * R)] for z in (0, 8.0)], inne, (0, -1, 0))
    for k in range(6):
        a = math.pi * (k + 0.5) / 6
        hinder.append([1.6, 8, 1.6, (R + 0.4) * math.cos(a), 0, -(Y2 - 0.1 + (R + 0.4) * math.sin(a))])
    rutnat([[(x, y, 0.05) for x in (-T + 0.3, T - 0.3)] for y in (Y1, Y2 + R - 0.3)], golv, (0, 0, 1))
    rutnat([[(x, y, 0.05) for x in delat(-A + 0.2, A - 0.2, 2)] for y in delat(Y0 + 0.5, Y1, 2)], golv, (0, 0, 1))
    # Kammaren: talarstol, talmannens plats och bänkar i bågar
    rod, dyna = mat("Matta", "#6b2f2c", 0.95), mat("Bankklade", "#3f5a63", 0.9)
    lada(1.6, 17, 0.02, (0, -1.2, 0.05), rod, fas=0)
    lada(6.4, 3.6, 0.35, (0, Y2 + 0.6, 0.05), tra, fas=0.03)
    hinder.append([6.4, 0.4, 3.6, 0, 0, -(Y2 + 0.6)])
    lada(3.2, 0.7, 1.05, (0, Y2 + 0.8, 0.4), tra, fas=0.03)                                              # talmannens bord
    hinder.append([3.2, 1.45, 0.7, 0, 0, -(Y2 + 0.8)])
    lada(0.9, 0.12, 1.9, (0, Y2 + 2.0, 0.4), tra, fas=0.04)
    lada(0.75, 0.7, 0.5, (0, Y2 + 1.65, 0.4), dyna, fas=0.05)
    lada(1.15, 0.6, 1.1, (0, Y2 - 1.7, 0.05), tra, fas=0.03)                                             # talarstolen
    lada(1.3, 0.75, 0.05, (0, Y2 - 1.72, 1.15), tra, (14, 0, 0), 0.01)
    hinder.append([1.2, 1.2, 0.65, 0, 0, -(Y2 - 1.7)])
    for t in (-0.12, 0.12):
        svep([[t, Y2 - 1.9, 1.2, 0.01], [t, Y2 - 1.75, 1.45, 0.009], [t * 1.3, Y2 - 1.6, 1.52, 0.012]], jarn(), 6, 3)
    for rad in range(5):
        y = 3.6 - rad * 1.55
        for t in (-1, 1):
            for i in range(2):
                x, vr = t * (1.35 + i * 0.95), t * (5 + i * 9)
                yy = y + 0.12 * i ** 2 + 0.1 * i
                lada(0.93, 0.42, 0.42, (x, yy - 0.5, 0.05), dyna, (0, 0, vr), 0.03)
                lada(0.93, 0.08, 0.95, (x, yy - 0.75, 0.05), tra, (0, 0, vr), 0.02)
                lada(0.93, 0.36, 0.72, (x, yy, 0.05), tra, (0, 0, vr), 0.02)
            hinder.append([1.95, 0.9, 1.15, t * 1.83, 0, -(y - 0.3)])
    for y in (-4.5, 0.5, 5.0):                                                                          # ljuskronor
        svep([[0, y, 9.2, 0.015], [0, y, 6.1, 0.015]], jarn(), 6, 1)
        svep([[0.8 * math.cos(math.pi * i / 10), y + 0.8 * math.sin(math.pi * i / 10), 5.8, 0.03] for i in range(21)], jarn(), 6, 1)
        for i in range(8):
            a = math.pi * i / 4
            svep([[0, y, 6.1, 0.008], [0.8 * math.cos(a), y + 0.8 * math.sin(a), 5.8, 0.008]], jarn(), 5, 1)
            rund(0.045, 0.16, (0.8 * math.cos(a), y + 0.8 * math.sin(a), 5.82), mat("Lampglas", "#ffd999", 0.4, glod=2), n=8)
    return klar()


def fabrik():
    """En sliten tegelfabrik med sågtandstak och hög skorsten. Den går inte att gå in i."""
    tegel, ram, betong = farg("#97705f", 0.95), mat("Stalbage", "#4a504f", 0.7, 0.4), mat("Betong", "#8b8982", 0.95)
    sl = random.Random(9)
    B, D, H, n = 18.0, 11.0, 5.4, 4
    x0, y0, w = -B / 2, -D / 2, B / n
    block(x0, -x0, y0, -y0, 0, H, tegel, 0.45)
    list_(x0, -x0, y0, -y0, 0, betong, 0.08, 0.55)
    for i in range(n + 1):                                                                             # pelare i muren
        x = x0 + i * w
        for y in (y0, -y0):
            block(x - 0.28, x + 0.28, y - 0.14, y + 0.14, 0, H + 0.15, tegel, 0.6, False)
    rutor = [mat("Fabriksglas", "#59686a", 0.35), mat("Fabriksglas 2", "#7b8886", 0.5), mat("Trasig ruta", "#1c2022", 0.8), tant()]
    def fonster(x, y, z, b, h, s, nx, nz):
        lada(b + 0.2, 0.16, 0.14, (x, y + s * 0.04, z - 0.14), betong)
        for i in range(nx):
            for k in range(nz):
                q = sl.random()
                lada(b / nx - 0.05, 0.05, h / nz - 0.05, (x - b / 2 + (i + 0.5) * b / nx, y + s * 0.02, z + k * h / nz), rutor[0 if q < 0.6 else 1 if q < 0.88 else 2 if q < 0.96 else 3], fas=0)
        lada(b + 0.08, 0.04, h + 0.06, (x, y + s * 0.012, z - 0.03), ram, fas=0)
    for i in range(n):
        x = x0 + (i + 0.5) * w
        if i == 2:                                                                                    # porten
            lada(3.0, 0.14, 3.3, (x, y0 - 0.03, 0), mat("Platport", "#4f605f", 0.75, 0.2))
            for k in range(1, 9):
                lada(3.0, 0.18, 0.03, (x, y0 - 0.03, k * 0.36), ram, fas=0)
            block(x - 1.9, x + 1.9, y0 - 1.5, y0, 3.6, 3.75, ram, 0.6, False, "fbvhun")
            block(x - 1.7, x + 1.7, y0 - 1.3, y0, 0, 0.16, betong, 0.6, False)
        else:
            fonster(x, y0, 1.35, 3.1, 2.8, -1, 6, 5)
        fonster(x, -y0, 1.35, 3.1, 2.8, 1, 6, 5)
        X0, X1, T = x0 + i * w, x0 + (i + 1) * w, 2.3                                                     # sågtanden
        rutnat([[(X0 + (X1 - X0) * u, y, H + T * (1 - u)) for y in delat(y0 - 0.15, -y0 + 0.15)] for u in delat(0, 1, 0.12)], mat("Korrugerad plat", "#6d6963", 0.8, 0.2), (0.3, 0, 1))
        for k in range(12):
            y = y0 + 0.2 + k * (D - 0.4) / 11
            svep([[X0 + 0.05, y, H + T, 0.035], [X1, y, H + 0.03, 0.035]], ram, 5, 1)
        rutnat([[(X0, y, z) for y in delat(y0, -y0)] for z in (H, H + T)], ram, (-1, 0, 0))
        for k in range(10):
            lada(0.04, D / 10 - 0.12, T - 0.35, (X0 - 0.02, y0 + (k + 0.5) * D / 10, H + 0.17), rutor[sl.choice((0, 0, 1))], fas=0)
        for y, s in ((y0, -1), (-y0, 1)):
            rutnat([[(X0 + (X1 - X0) * u, y, H + T * (1 - u) * v) for u in delat(0, 1, 0.12)] for v in (0, 0.5, 1)], tegel, (0, s, 0))
    for y in (y0 + 2, 1.5):                                                                             # rör på gaveln
        svep([[-x0 + 0.05, y, 1.0, 0.16], [-x0 + 0.5, y, 1.0, 0.16], [-x0 + 0.5, y, 5.2, 0.16], [-x0 - 0.4, y, 6.6, 0.16]], mat("Rostig plat", "#6e4a38", 0.9, 0.3), 12, 5)
    cx, cy = -x0 + 2.2, 2.9                                                                             # skorstenen
    ring = lambda r, z: [(cx + r * math.cos(2 * math.pi * i / 20), cy + r * math.sin(2 * math.pi * i / 20), z) for i in range(20)]
    lada(3.0, 3.0, 1.4, (cx, cy, 0), betong)
    ringar([ring(1.15 - 0.5 * z / 21, z) for z in [1.3 + i * 0.7 for i in range(29)]] + [ring(0.85, 21.2), ring(0.85, 21.8), ring(0.6, 21.85), ring(0.55, 21.0)], tegel)
    for z in (6, 10, 14, 18):
        r = 1.17 - 0.5 * z / 21
        ringar([ring(r, z), ring(r, z + 0.12)], jarn())
    for k in range(38):
        z = 2 + k * 0.5
        r = 1.15 - 0.5 * z / 21 + 0.12
        svep([[cx - 0.2, cy - r, z, 0.015], [cx + 0.2, cy - r, z, 0.015]], jarn(), 5, 1)
    hinder.append([3.0, 22, 3.0, cx, 0, -cy])
    hinder.append([B, 2, D, 0, H, 0])
    return klar(H + 0.1)


bo.ALLA = {
    "riskdagen": (riskdagen, "Riskdagen", "Hus", None),
    "fabrik": (fabrik, "Tegelfabrik med skorsten", "Hus", None),
}
bo.TEXTUR = {"riskdagen": "sten", "fabrik": "tegel"}
if __name__ == "__main__":
    bo.huvud()

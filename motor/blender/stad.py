"""Hus och gatuliv till en organisk småstad: sneda fasader, svankande tegeltak, murar, träd och cyklar.

  blender --background --factory-startup --python motor/blender/stad.py -- [--bilder MAPP] [namn ...]

Varje hus byggs rakt och böjs sedan av form(), så att väggar, fönster och tak lutar tillsammans. Det går att gå in i
bottenvåningen. Fasaden är materialet Farg, så färg och textur väljs i byggläget. Fasadens fram är -Y.
Inget här avbildar ett riktigt hus.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy  # noqa: E402
import bygg_objekt as bo  # noqa: E402
from bygg_objekt import farg, lada, mat, nat, ringar, rund, svep  # noqa: E402
from mathutils import Vector, noise  # noqa: E402
from skulpturer import kula, lem, smalt  # noqa: E402

VAGG, BOTTEN = 0.28, 2.65   # väggarnas tjocklek och bottenvåningens höjd
snickeri = lambda: mat("Snickeri", "#bdb8aa", 0.8)
puts_in = lambda: mat("Insida", "#e9e1cf", 0.95)
golv = lambda: mat("Golvtra", "#8a6646", 0.7)
sockel_ = lambda: mat("Sockel", "#77736b", 0.95)
glas = lambda: mat("Glasruta", "#b9d3da", 0.25, alpha=0.3)
morkglas = lambda: mat("Morkt glas", "#34434c", 0.2)
tant = lambda: mat("Tant fonster", "#d9a860", 0.4, glod=0.55)   # någon är hemma
jarn = lambda: mat("Jarn", "#26282a", 0.5, 0.6)
tegel_ = lambda: [mat("Taktegel 1", "#6d4a40", 0.95), mat("Taktegel 2", "#5c443d", 0.95), mat("Taktegel 3", "#765850", 0.95)]
skiffer_ = lambda: [mat("Skiffer 1", "#4b5058", 0.7), mat("Skiffer 2", "#41464d", 0.7), mat("Skiffer 3", "#565b62", 0.7)]
arg_ = lambda: mat("Arg koppar", "#7a9a90", 0.7)


def smuts(p, h=99.0, takfot=0.0):
    """Sot och regnvatten: mörkt vid marken och under takfoten, fläckigt däremellan. h är takfotens höjd."""
    n = noise.noise(p * 0.55) * 0.5 + noise.noise(p * 1.7) * 0.35
    rinn = max(0, noise.noise(Vector((p.x * 2.6, p.y * 2.6, p.z * 0.22))))              # ränder som rinner nedåt
    s = 0.2 + 0.26 * n + 0.5 * math.exp(-max(0, p.z) / 0.55) + 0.5 * rinn + takfot
    if p.z < h:
        s += 0.3 * math.exp(-(h - p.z) / 0.6)
    s = min(0.72, max(0, s))
    return (1 - s, 1 - s * 1.02, 1 - s * 1.08)


blad_ = lambda: [mat("Blad 1", "#4e7a35", 0.9), mat("Blad 2", "#638f3f", 0.9), mat("Blad 3", "#3f6a30", 0.9)]
blom_ = lambda: [mat("Blomma 1", "#c8324f", 0.8), mat("Blomma 2", "#e9a6bd", 0.8), mat("Blomma 3", "#f0d25a", 0.8)]


# ------------------------------------------------------------------- Byggstenar
def rutnat(P, m, mot, slump=None):
    """En yta genom punkterna P[rad][kolumn], vänd åt samma håll som mot. m kan vara flera material som blandas."""
    n, rader = len(P[0]), len(P)
    horn = [tuple(p) for r in P for p in r]
    ytor = [(r * n + k, r * n + k + 1, (r + 1) * n + k + 1, (r + 1) * n + k) for r in range(rader - 1) for k in range(n - 1)]
    v = [Vector(p) for p in horn]
    if sum(((v[c] - v[a]).cross(v[d] - v[b]).dot(Vector(mot)) for a, b, c, d in ytor), 0.0) < 0:
        ytor = [tuple(reversed(y)) for y in ytor]
    ms = m if isinstance(m, list) else [m]
    o = nat(horn, ytor, ms[0])
    for x in ms[1:]:
        o.data.materials.append(x)
    if slump:
        for i, p in enumerate(o.data.polygons):
            p.material_index = slump(i // (n - 1), i % (n - 1))
    return o


def delat(a, b, steg=0.6):
    n = max(1, math.ceil((b - a) / steg - 1e-6))
    return [a + (b - a) * i / n for i in range(n + 1)]


def balk(p, q, b, t, m, upp=(0, 0, 1)):
    """En fyrkantig bjälke från p till q, delad så att den kan böjas."""
    p, q = Vector(p), Vector(q)
    d = (q - p).normalized()
    s = d.cross(Vector(upp))
    s = (s if s.length > 0.05 else d.cross(Vector((0, 1, 0)))).normalized()
    u = s.cross(d)
    n = max(1, math.ceil((q - p).length / 0.6))
    snitt = [[tuple(p.lerp(q, i / n) + s * x * b / 2 + u * y * t / 2) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for i in range(n + 1)]
    o = ringar(snitt, m)
    for f in o.data.polygons:
        f.use_smooth = False
    return o


def lov(punkter, storlek, slump, ms):
    """Små blad runt punkterna. Varje blad syns från båda hållen."""
    horn, ytor = [], []
    for p in punkter:
        a = Vector((slump.uniform(-1, 1), slump.uniform(-1, 1), slump.uniform(-0.6, 1))).normalized()
        b = a.cross(Vector((slump.uniform(-1, 1), slump.uniform(-1, 1), slump.uniform(-1, 1)))).normalized()
        s, i, p = storlek * slump.uniform(0.7, 1.3), len(horn), Vector(p)
        horn += [tuple(p - a * s), tuple(p + b * s * 0.5), tuple(p + a * s), tuple(p - b * s * 0.5)]
        ytor += [(i, i + 1, i + 2, i + 3), (i + 3, i + 2, i + 1, i)]
    o = nat(horn, ytor, ms[0])
    for x in ms[1:]:
        o.data.materials.append(x)
    for i, y in enumerate(o.data.polygons):
        y.material_index = (i // 2) * 7 % len(ms)


def sadeltak(cx, cy, L, D, H, T, langs, ms, ut=0.32, gavel=0.22, slump=None):
    """Ett tak med lertegel. langs är nockens riktning, x eller y. D är husets djup tvärs nocken."""
    slump = slump or random.Random(1)
    A = (lambda a, c, z: (cx + a, cy + c, z)) if langs == "x" else (lambda a, c, z: (cx + c, cy + a, z))
    la, rad, panna = L / 2 + gavel, 0.42, 0.3
    ned = D / 2 + ut
    fall = T / (D / 2)
    lut = math.hypot(1, fall)
    n_rad, n_pan = max(2, round(ned * lut / rad)), round(2 * la / panna)
    aa = [(-la + 2 * la * (k + f) / n_pan, u) for k in range(n_pan) for f, u in ((0, 0.0), (0.35, 0.05), (0.7, 0.045))] + [(la, 0.0)]
    ton = {}
    for s in (-1, 1):
        P = []
        for r in range(n_rad):
            for t, lyft in ((r / n_rad, 0.0), ((r + 1) / n_rad, 0.045)):
                c = ned * t
                P.append([A(a, s * (c + (u + lyft) * fall / lut), H + T - c * fall + (u + lyft) / lut) for a, u in aa])
        rutnat(P, ms, (0, 0, 1), lambda r, k, s=s: ton.setdefault((s, r // 2, k // 3), slump.choice((0, 0, 1, 2)) % len(ms)))
        rutnat([[A(a, s * c, H + T - c * fall - 0.07) for a in delat(-la, la)] for c in delat(0, ned)], snickeri(), (0, 0, -1))
        rutnat([[A(a, s * ned, H + T - ned * fall + dz) for a in delat(-la, la)] for dz in (-0.07, 0.03)], bo.morktra(), A(0, s, 0) if langs == "x" else (s, 0, 0))
        for g in (-1, 1):                                                               # vindskivor
            balk(A(g * la, 0, H + T - 0.02), A(g * la, s * ned, H + T - ned * fall - 0.02), 0.05, 0.2, snickeri())
        svep([[*A(a, s * (ned + 0.06), H + T - ned * fall - 0.02), 0.06] for a in delat(-la, la, 1.2)], jarn(), 8, 1)     # hängrännan
    svep([[*A(a, 0, H + T + 0.03), 0.1] for a in delat(-la, la, 0.5)], ms[-1], 8, 1)          # nockpannorna


class Hus:
    """Ett hus som byggs rakt. fardig() böjer det och ger väggarna man krockar med."""

    def __init__(self, b, d, h, tak, langs="x", kulor=None, puts="#d9b36a", lut=(0, 0), buk=0.05, svank=0.12, krok=0.0, fro=1):
        self.b, self.d, self.h, self.tak, self.langs = b, d, h, tak, langs
        self.lut, self.buk, self.svank, self.krok, self.slump = lut, buk, svank, krok, random.Random(fro)
        self.fas, self.start, self.hinder = self.slump.uniform(0, 6), len(bo.delar), []
        self.rinner = []
        self.puts, self.takm = farg(puts, 0.95), kulor or tegel_()
        x, y, t = b / 2, d / 2, VAGG
        # Sett utifrån går u åt höger, z uppåt och inn in i huset.
        self.sidor = {"fram": (b, lambda u, z, inn=0: (u, -y + inn, z)), "bak": (b, lambda u, z, inn=0: (-u, y - inn, z)),
                      "vanster": (d, lambda u, z, inn=0: (-x + inn, -u, z)), "hoger": (d, lambda u, z, inn=0: (x - inn, u, z))}
        self.hal = {s: [] for s in self.sidor}

    def form(self, p):
        x, y, z = p
        k = min(1, max(0, z / (self.h + self.tak)))
        w = 0.035 * math.sin(z * 1.1 + self.fas) + 0.025 * math.sin(x * 0.9 + z * 0.6 + self.fas * 2)
        return Vector((x + self.lut[0] * z + w, y + self.lut[1] * z + self.krok * ((x / (self.b / 2)) ** 2 - 0.5) - self.buk * math.sin(math.pi * k) * (1 if y < 0 else -1) * math.cos(x / self.b * 2.4) + w * 0.5,
                       z - self.svank * k * k * math.cos(max(-1, min(1, (x if self.langs == "x" else y) / ((self.b if self.langs == "x" else self.d) / 2))) * math.pi / 2)
                       + 0.02 * k * math.sin(x * 1.7 + self.fas)))

    def ruta(self, sida, u0, u1, z0, z1, i0, i1, m, fas=0):
        f = self.sidor[sida][1]
        horn = [f(u, z, i) for z in (z0, z1) for u, i in ((u0, i0), (u1, i0), (u1, i1), (u0, i1))]
        return nat(horn, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, fas=fas)

    def fonster(self, sida, u, z, b=0.85, h=1.2, oppet=None, luckor=None, lada_=False, sprojs=(1, 2)):
        """Fönstrets mitt u och underkant z. I bottenvåningen är det ett riktigt hål som man ser in genom."""
        oppet = z + h < BOTTEN if oppet is None else oppet
        r, s, sn = self.ruta, sida, snickeri()
        l, hog = u - b / 2, u + b / 2
        self.rinner.append((sida, l - 0.1, hog + 0.1, z))
        if oppet:
            self.hal[s].append((l, hog, z, z + h))
        inn = VAGG if oppet else 0.05
        for a, c, z0, z1 in ((l - 0.07, l + 0.03, z, z + h), (hog - 0.03, hog + 0.07, z, z + h), (l - 0.07, hog + 0.07, z + h - 0.03, z + h + 0.08)):
            r(s, a, c, z0, z1, -0.08, inn, sn)
        r(s, l - 0.12, hog + 0.12, z - 0.07, z + 0.02, -0.1, inn, sn)
        g = 0.12 if oppet else -0.035
        r(s, l, hog, z, z + h, g, g + 0.01, glas() if oppet else tant() if self.slump.random() < 0.3 else morkglas())
        for i in range(1, sprojs[0] + 1):
            c = l + b * i / (sprojs[0] + 1)
            r(s, c - 0.022, c + 0.022, z, z + h, g - 0.02, g + 0.025, sn)
        for i in range(1, sprojs[1] + 1):
            c = z + h * i / (sprojs[1] + 1)
            r(s, l, hog, c - 0.018, c + 0.018, g - 0.018, g + 0.025, sn)
        if luckor:
            lm = mat("Luckor", luckor, 0.7)
            for t in (-1, 1):
                a = u + t * (b / 2 + 0.09 + b * 0.25)
                r(s, a - b * 0.24, a + b * 0.24, z - 0.02, z + h + 0.03, -0.055, -0.01, lm, 0.008)
                for zz in (z + 0.15, z + h - 0.2):
                    r(s, a - b * 0.24, a + b * 0.24, zz, zz + 0.07, -0.075, -0.05, lm)
        if lada_:
            r(s, l, hog, z - 0.26, z - 0.06, -0.3, -0.08, mat("Blomlada", "#6d4a33", 0.8), 0.01)
            f = self.sidor[s][1]
            pl = [f(self.slump.uniform(l, hog), z - 0.04 + self.slump.uniform(-0.05, 0.13), -0.19 + self.slump.uniform(-0.13, 0.11)) for _ in range(46)]
            lov(pl[:28], 0.06, self.slump, blad_())
            lov(pl[28:], 0.045, self.slump, [self.slump.choice(blom_())])

    def dorr(self, sida, u, b=0.98, h=2.08, kulor="#3f6b57", oppen=100, trappa=True, ljus=True):
        """En dörr som står öppen. Överljuset sitter ovanför."""
        r, sn, topp = self.ruta, snickeri(), h + (0.32 if ljus else 0)
        l, hog = u - b / 2, u + b / 2
        self.hal[sida].append((l, hog, 0, topp))
        self.dorren = (sida, u, b, topp)
        for a, c, z0, z1 in ((l - 0.1, l + 0.02, 0, topp), (hog - 0.02, hog + 0.1, 0, topp), (l - 0.1, hog + 0.1, topp - 0.02, topp + 0.12)):
            r(sida, a, c, z0, z1, -0.05, VAGG, sn)
        if ljus:
            r(sida, l, hog, h, h + 0.06, 0, 0.14, sn)
            r(sida, l, hog, h + 0.06, topp, 0.08, 0.09, glas())
        r(sida, l - 0.2, hog + 0.2, topp + 0.12, topp + 0.18, -0.2, 0, sn)
        f, v, dm = self.sidor[sida][1], math.radians(oppen), mat("Dorrblad", kulor, 0.55)
        gang = (l + 0.03, VAGG - 0.04)                                                      # gångjärnen sitter till vänster, mot insidan
        P = lambda a, z, t: f(gang[0] + a * math.cos(v) - t * math.sin(v), z, gang[1] + a * math.sin(v) + t * math.cos(v))
        for a0, a1, z0, z1, t0, t1, m in ((0, b - 0.06, 0.05, h - 0.01, 0, 0.05, dm), (0.12, b - 0.18, 0.2, 0.85, -0.012, 0.062, dm), (0.12, b - 0.18, 1.0, h - 0.18, -0.012, 0.062, dm), (b - 0.15, b - 0.1, 0.98, 1.03, -0.07, 0.12, jarn())):
            nat([P(a, z, t) for z in (z0, z1) for a, t in ((a0, t0), (a1, t0), (a1, t1), (a0, t1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, fas=0.006)
        if trappa:
            r(sida, l - 0.18, hog + 0.18, 0, 0.09, -0.42, 0.02, sockel_(), 0.02)

    def vaggar(self, inne=True, sockel=0.35):
        tat = 0.3                                                                       # tätt mellan hörnen, så att smutsen får form
        for s, (langd, f) in self.sidor.items():
            hal, ut = self.hal[s], Vector(f(0, 0, 0)) - Vector(f(0, 0, 1))
            for inn, topp, m, mot in ((0, self.h, self.puts, ut), *(((VAGG, BOTTEN, puts_in(), -ut),) if inne else ())):
                l = langd / 2 - (VAGG if inn else 0)
                us = sorted({round(x, 4) for a, b in zip(*(lambda k: (k, k[1:]))(sorted({-l, l, *(x for h in hal for x in h[:2])}))) for x in delat(a, b, 0.6 if inn else tat)})
                zs = sorted({round(x, 4) for a, b in zip(*(lambda k: (k, k[1:]))(sorted({0, topp, *(min(x, topp) for h in hal for x in h[2:])}))) for x in delat(a, b, 0.6 if inn else tat)})
                horn, ytor, nr = [], [], {}
                def h(u, z):
                    if (u, z) not in nr:
                        nr[u, z] = len(horn)
                        horn.append(f(u, z, inn))
                    return nr[u, z]
                for u0, u1 in zip(us, us[1:]):
                    for z0, z1 in zip(zs, zs[1:]):
                        if not any(a < (u0 + u1) / 2 < b and c < (z0 + z1) / 2 < d for a, b, c, d in hal):
                            y = (h(u0, z0), h(u1, z0), h(u1, z1), h(u0, z1))
                            ytor.append(y if not inn else y[::-1])
                nat(horn, ytor, m)
            gavel = (s in ("vanster", "hoger")) == (self.langs == "x")
            if gavel:
                us, hj = delat(-langd / 2, langd / 2, 0.5), lambda u: self.h + self.tak * (1 - abs(u) / (langd / 2)) - 0.05
                if len(us) % 2 == 0:
                    us = [-langd / 2 + langd * i / len(us) for i in range(len(us) + 1)]
                rutnat([[f(u, self.h + (hj(u) - self.h) * t, 0) for u in us] for t in (0, 0.5, 1)], self.puts, ut)
            else:                                                                            # listen under takfoten
                for a, b in zip(delat(-langd / 2, langd / 2), delat(-langd / 2, langd / 2)[1:]):
                    self.ruta(s, a, b, self.h - 0.16, self.h - 0.02, -0.09, 0, snickeri())
            fria = [(-langd / 2 - 0.05, langd / 2 + 0.05)]
            for a, b, c, d in hal:
                if c < sockel:
                    fria = [q for x, y in fria for q in ((x, min(y, a - 0.1)), (max(x, b + 0.1), y)) if q[1] - q[0] > 0.05]
            for a, b in fria:
                for x, y in zip(delat(a, b), delat(a, b)[1:]):
                    self.ruta(s, x, y, 0, sockel, -0.05, 0.02, sockel_())
        b, d = self.b / 2 - 0.02, self.d / 2 - 0.02
        if inne:
            rutnat([[(x, y, 0.06) for x in delat(-b, b)] for y in delat(-d, d)], golv(), (0, 0, 1))
            rutnat([[(x, y, BOTTEN) for x in delat(-b, b)] for y in delat(-d, d)], puts_in(), (0, 0, -1))
            for x in delat(-b + 0.6, b - 0.6, 1.1):
                balk((x, -d + 0.25, BOTTEN - 0.07), (x, d - 0.25, BOTTEN - 0.07), 0.14, 0.14, bo.morktra())
            self.vagghinder()

    def vagghinder(self):
        h, t = self.h + self.tak * 0.5, 0.34
        for s, (langd, f) in self.sidor.items():
            bitar = [(-langd / 2, langd / 2, 0, h)]
            if getattr(self, "dorren", ("",))[0] == s:
                _, u, b, topp = self.dorren
                bitar = [(-langd / 2, u - b / 2, 0, h), (u + b / 2, langd / 2, 0, h), (u - b / 2, u + b / 2, topp, h)]
            for a, c, z0, z1 in bitar:
                x, y, _ = f((a + c) / 2, 0, t / 2)
                self.hinder.append([*((c - a, z1 - z0, t) if s in ("fram", "bak") else (t, z1 - z0, c - a)), x, z0, -y])
        self.hinder += [[self.b - 0.1, 0.06, self.d - 0.1, 0, 0, 0], [self.b, 0.2, self.d, 0, BOTTEN, 0]]

    def lagg_tak(self, **k):
        L, D = (self.b, self.d) if self.langs == "x" else (self.d, self.b)
        sadeltak(0, 0, L, D, self.h, self.tak, self.langs, self.takm, slump=self.slump, **k)

    def skorsten(self, x, y, hojd=0.9, b=0.55):
        c = abs(y) / (self.d / 2) if self.langs == "x" else abs(x) / (self.b / 2)
        z = self.h + self.tak * (1 - c)
        m = mat("Murtegel", "#8f4a35", 0.9)
        lada(b, b * 0.8, hojd + 0.7, (x, y, z - 0.6), m)
        lada(b + 0.12, b * 0.8 + 0.12, 0.1, (x, y, z + hojd), m)
        rund(0.1, 0.22, (x, y, z + hojd + 0.1), tegel_()[1], n=12, r2=0.085)

    def kupa(self, x, b=1.25, h=1.0, fram=True, luckor=None):
        """En takkupa på framsidan."""
        s = -1 if fram else 1
        y0, z0 = s * (self.d / 2 - 0.55), self.h + self.tak * 0.55 / (self.d / 2) - 0.1
        djup = min(self.d / 2 - 0.6, (h + 0.5) * self.d / 2 / self.tak)
        lada(b, djup, h, (x, y0 - s * djup / 2, z0), self.puts, fas=0)
        nat([(x - b / 2, y0, z0 + h), (x + b / 2, y0, z0 + h), (x, y0, z0 + h + 0.5)], [(0, 1, 2) if s < 0 else (2, 1, 0)], self.puts)
        sadeltak(x, y0 - s * djup / 2, djup, b, z0 + h, 0.5, "y", self.takm, ut=0.14, gavel=0.14, slump=self.slump)
        lada(b * 0.62, 0.05, h * 0.76, (x, y0 + s * 0.02, z0 + 0.14), snickeri(), fas=0)
        lada(b * 0.52, 0.05, h * 0.66, (x, y0 + s * 0.03, z0 + 0.19), morkglas(), fas=0)
        lada(0.04, 0.05, h * 0.7, (x, y0 + s * 0.04, z0 + 0.17), snickeri(), fas=0)
        lada(b * 0.56, 0.05, 0.04, (x, y0 + s * 0.04, z0 + h * 0.5), snickeri(), fas=0)

    def murgrona(self, sida, u, bred, hojd, antal=420):
        f, p, sl = self.sidor[sida][1], [], self.slump
        for _ in range(antal):
            z = hojd * sl.random() ** 0.8
            p.append(f(u + sl.gauss(0, 1) * bred * (0.35 + 0.65 * z / hojd) * 0.5, z, -0.03 - abs(sl.gauss(0, 0.05))))
        lov(p, 0.11, sl, blad_())
        for k in (-0.3, 0, 0.35):
            svep([[*f(u + k * bred * t + 0.08 * math.sin(5 * t + k), hojd * 0.85 * t, -0.03), 0.03 * (1.1 - t)] for t in (0, 0.25, 0.5, 0.75, 1)], bo.morktra(), 6, 2)

    def putsskada(self, sida, u, z, b=1.0, h=0.7):
        """Där putsen har fallit av syns teglet."""
        m = [mat("Murtegel", "#8f4a35", 0.9), mat("Murtegel 2", "#a35c42", 0.9)]
        for r in range(round(h / 0.085)):
            v = (r * 0.085 - h / 2) / (h / 2)
            bred = b / 2 * math.sqrt(max(0, 1 - v * v)) * self.slump.uniform(0.75, 1.1)
            for k in range(-9, 10):
                c = k * 0.25 + 0.125 * (r % 2)
                if abs(c) < bred:
                    self.ruta(sida, u + c - 0.118, u + c + 0.118, z + r * 0.085, z + r * 0.085 + 0.073, -0.012, 0.03, m[self.slump.randrange(2)])

    def lykta(self, u, z=2.3):
        f = self.sidor["fram"][1]
        svep([[*f(u, z + 0.25, 0), 0.018], [*f(u, z + 0.36, -0.2), 0.016], [*f(u, z + 0.3, -0.36), 0.014], [*f(u, z + 0.2, -0.36), 0.012]], jarn(), 6, 4)
        x, y, _ = f(u, 0, -0.36)
        rund(0.07, 0.2, (x, y, z), mat("Lampglas", "#ffd999", 0.4, glod=2), n=6, r2=0.1)
        rund(0.13, 0.09, (x, y, z + 0.19), jarn(), n=6, r2=0.03)

    def skylt(self, u, z=2.75, kulor="#7c2f2b"):
        """En tom hängskylt. Namnet sätts med en egen skylt i byggläget."""
        f = self.sidor["fram"][1]
        balk(f(u, z + 0.62, 0), f(u, z + 0.62, -0.95), 0.03, 0.03, jarn())
        svep([[*f(u, z + 0.2, 0), 0.012], [*f(u, z + 0.35, -0.3), 0.012], [*f(u, z + 0.6, -0.42), 0.012]], jarn(), 6, 3)
        x, y, _ = f(u, 0, -0.55)
        rund(0.27, 0.05, (x - 0.025, y, z + 0.28), mat("Hangskylt", kulor, 0.6), rot=(0, 90, 0), n=28, fas=0.01)
        for t in (-0.12, 0.12):
            lada(0.012, 0.012, 0.12, (x, y + t, z + 0.51), jarn())

    def smuts(self, p):
        r = 0.0
        for s, a, b, z in self.rinner:                                                  # under fönsterblecken
            if 0 < z - p.z < 1.3:
                u, ut = {"fram": (p.x, -self.d / 2 - p.y), "bak": (-p.x, p.y - self.d / 2), "vanster": (-p.y, -self.b / 2 - p.x), "hoger": (p.y, p.x - self.b / 2)}[s]
                if abs(ut) < 0.12 and a < u < b:
                    r = 0.34 * (1 - (z - p.z) / 1.3)
        inne = abs(p.x) < self.b / 2 - 0.1 and abs(p.y) < self.d / 2 - 0.1 and p.z < BOTTEN + 0.05
        return (1, 1, 1) if inne else smuts(p, self.h, r)

    def fardig(self):
        bo.smutsa(bo.delar[self.start:], self.smuts)
        for o in bo.delar[self.start:]:
            bpy.context.view_layer.objects.active = o
            m, inv = o.matrix_world.copy(), o.matrix_world.inverted()
            for v in o.data.vertices:
                v.co = inv @ self.form(m @ v.co)
        return self.hinder


# ------------------------------------------------------------------- Husen
def gathus_lagt():
    h = Hus(8.4, 6.2, 2.95, 2.5, puts="#c9bda4", lut=(0.012, 0.0), svank=0.2, buk=0.07, krok=0.16, fro=3)
    h.dorr("fram", 0.5, kulor="#35614f")
    for u in (-3.1, -1.45, 2.3, 3.5):
        h.fonster("fram", u, 0.85, 0.8, 1.2, luckor=None if u > 2 else "#4d7a66", lada_=u in (-1.45, 2.3))
    for u in (-1.6, 1.4):
        h.fonster("bak", u * 1.5, 0.9)
        h.fonster("hoger", u, 0.9)
    h.fonster("vanster", 0, 3.2, 0.7, 0.9, oppet=False)
    h.fonster("hoger", 0, 3.2, 0.7, 0.9, oppet=False)
    h.vaggar()
    h.lagg_tak()
    h.kupa(-2.1)
    h.putsskada("vanster", 1.7, 0.5, 1.7, 0.9)
    h.kupa(1.9)
    h.skorsten(3.0, 0.5)
    h.murgrona("fram", 4.0, 0.55, 3.0)
    h.lykta(1.3)
    return h.fardig()


def gathus_tva():
    h = Hus(7.6, 7.0, 5.5, 2.7, puts="#b8a9a2", lut=(-0.02, 0.012), svank=0.16, buk=0.14, krok=-0.3, fro=8)
    h.dorr("fram", -2.6, kulor="#2f4f6d")
    for u in (-0.75, 1.15, 2.85):
        h.fonster("fram", u, 0.8, 0.95, 1.4, lada_=u > 1)
    for u in (-2.75, -0.9, 1.0, 2.8):
        h.fonster("fram", u, 3.45, 0.85, 1.35, luckor="#5b3d35")
    for u in (-2.2, 0, 2.2):
        h.fonster("bak", u, 0.9)
        h.fonster("bak", u, 3.5)
    h.fonster("vanster", 0, 3.5)
    h.fonster("hoger", 0.4, 3.5)
    h.vaggar()
    h.lagg_tak()
    h.kupa(0.1, 1.5, 1.05)
    h.skorsten(-2.6, -0.4)
    h.skorsten(2.9, 0.7, 0.7)
    h.skylt(-1.7)
    h.putsskada("fram", 0.2, 2.45, 1.0, 0.55)
    h.putsskada("vanster", 2.3, 0.5, 1.5, 1.1)
    h.lykta(-3.35)
    return h.fardig()


def gavelhus():
    h = Hus(5.4, 8.0, 7.6, 3.3, langs="y", kulor=skiffer_(), puts="#acb6b8", lut=(0.022, 0.018), svank=0.14, buk=0.1, krok=0.12, fro=5)
    h.dorr("fram", 1.45, kulor="#8a3b32")
    h.fonster("fram", -0.9, 0.7, 1.9, 1.5, sprojs=(3, 1))
    for z in (3.35, 5.75):
        for u in (-1.6, 0, 1.6):
            h.fonster("fram", u, z, 0.8, 1.3, lada_=z < 4 and not u)
    h.fonster("fram", 0, 8.35, 0.7, 1.0, oppet=False)
    for z in (3.4, 5.8):
        for u in (-2.4, 0.2, 2.5):
            h.fonster("hoger", u, z)
            h.fonster("vanster", u, z)
        h.fonster("bak", 0, z)
    h.fonster("bak", 0.6, 0.9)
    h.vaggar()
    h.lagg_tak()
    f = h.sidor["fram"][1]
    balk(f(0, 10.05, 0.4), f(0, 10.05, -1.05), 0.16, 0.18, bo.morktra())              # bjälken man hissade varor med
    svep([[*f(0, 9.95, -0.9), 0.012], [*f(0, 9.4, -0.9), 0.012]], mat("Rep", "#b59a6a", 0.95), 6, 2)
    svep([[*f(0, 9.4, -0.9), 0.02], [*f(0.09, 9.3, -0.9), 0.02], [*f(0.02, 9.2, -0.9), 0.02], [*f(-0.08, 9.27, -0.9), 0.01]], jarn(), 6, 3)
    h.skorsten(0.9, 1.8, 0.8)
    h.lykta(0.55)
    return h.fardig()


def korsvirke():
    h = Hus(6.8, 5.8, 5.0, 2.9, puts="#f3eddd", lut=(0.028, -0.012), svank=0.24, buk=0.06, krok=0.05, fro=12)
    h.dorr("fram", 0.0, kulor="#6b4a2f")
    for u in (-2.35, 2.35):
        h.fonster("fram", u, 0.9, 1.0, 1.1, lada_=True, sprojs=(2, 1))
    for u in (-2.35, 0, 2.35):
        h.fonster("fram", u, 3.3, 0.85, 1.05)
        h.fonster("bak", u, 3.3, 0.85, 1.05)
    h.fonster("hoger", 0, 3.3, 0.85, 1.05)
    h.fonster("vanster", 0, 3.3, 0.85, 1.05)
    h.vaggar()
    v = mat("Virke", "#4a3527", 0.85)
    for s, (l, f) in h.sidor.items():
        p = lambda u, z: f(u, z, -0.02)
        l = l / 2 - 0.08
        stolpar = [-l, -l / 2 + 0.15 if l > 3 else -1.0, -0.72, 0.72, l / 2 - 0.15 if l > 3 else 1.0, l]
        for u in (stolpar if s in ("fram", "bak") else (-l, -0.7, 0.7, l)):
            balk(p(u, 0.35 if abs(u) > 0.8 or s != "fram" else 2.52), p(u, 4.95), 0.17, 0.07, v)
        for z in (2.62, 2.92, 4.75):
            for a, b in ((-l, l),):
                balk(p(a, z), p(b, z), 0.07, 0.18, v)
        for t in (-1, 1):
            balk(p(t * l, 2.95), p(t * (l - 0.85), 4.7), 0.06, 0.13, v)
            balk(p(t * l, 2.55), p(t * (l - 0.5), 1.4), 0.06, 0.13, v)
    h.lagg_tak(ut=0.42)
    h.kupa(1.4, 1.1, 0.85)
    h.skorsten(-1.6, 0.2, 1.0)
    h.skylt(-1.2, 2.75, "#c79a3a")
    h.murgrona("vanster", 1.6, 0.8, 4.0, 520)
    return h.fardig()


def hornhus():
    h = Hus(9.0, 7.4, 8.2, 2.9, puts="#986f62", lut=(0.006, 0.006), svank=0.1, buk=0.08, krok=0.1, fro=21)
    h.dorr("fram", 1.2, 1.25, 2.2, kulor="#2e4a41")
    for u in (-0.75, 3.1):
        h.fonster("fram", u, 0.65, 1.5, 1.6, sprojs=(2, 1))
    for z in (3.6, 6.1):
        for u in (-1.0, 1.0, 3.1):
            h.fonster("fram", u, z, 0.95, 1.45)
        for u in (-1.9, 0.3, 2.4):
            h.fonster("hoger", u, z, 0.95, 1.45)
            h.fonster("bak", u, z, 0.95, 1.45)
        h.fonster("vanster", -1.6, z, 0.95, 1.45)
    h.vaggar(sockel=0.5)
    for z in (3.15, 5.65):                                                               # band mellan våningarna
        for s, (l, f) in h.sidor.items():
            for a, b in zip(delat(-l / 2, l / 2), delat(-l / 2, l / 2)[1:]):
                h.ruta(s, a, b, z, z + 0.16, -0.07, 0, snickeri())
    h.lagg_tak()
    h.kupa(1.2, 1.7, 1.15)
    h.skorsten(2.9, 0.6)
    x, y, n = -3.75, -2.95, 24                                                            # hörntornet
    ring = lambda r, z: [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    ringar([ring(1.5, z) for z in (0, 0.5, 1.2, 1.9, 2.6, 3.3, 4.0, 4.7, 5.4, 6.1, 6.8, 7.5, 8.2, 8.9, 9.5)], h.puts)
    for z, r in ((0, 1.57), (3.15, 1.58), (5.65, 1.58), (8.45, 1.6), (9.4, 1.68)):
        ringar([ring(r, z), ring(r, z + (0.5 if not z else 0.16))], sockel_() if not z else snickeri())
    kr = [(1.85, 9.56), (1.8, 9.66), (1.55, 9.9), (1.45, 10.3), (1.42, 10.7), (1.2, 11.2), (0.75, 11.75), (0.36, 12.2), (0.26, 12.6), (0.34, 12.8), (0.2, 13.05), (0.05, 13.7)]
    ringar([ring(r, z) for r, z in kr], arg_())
    kula(x, y, 13.75, 0.11, m=mat("Forgyllt", "#d6a93e", 0.3, 1))
    for z in (0.9, 3.75, 6.25):
        for g in (190, 235, 280):
            v = math.radians(g)
            for b, hj, u, m in ((0.86, 1.56, 0, snickeri()), (0.7, 1.4, 0.03, morkglas()), (0.05, 1.44, 0.05, snickeri())):
                lada(b, 0.12, hj, (x + math.cos(v) * (1.45 + u), y + math.sin(v) * (1.45 + u), z + (1.56 - hj) / 2), m, (0, 0, g + 90), 0)
            lada(0.74, 0.12, 0.04, (x + math.cos(v) * 1.5, y + math.sin(v) * 1.5, z + 0.95), snickeri(), (0, 0, g + 90), 0)
    h.hinder.append([2.6, 9, 2.6, x, 0, -y])
    h.lykta(0.35)
    return h.fardig()


def portgang():
    h = Hus(6.6, 6.0, 5.3, 2.5, puts="#cdc8b9", lut=(-0.012, 0.01), svank=0.2, buk=0.06, krok=0.1, fro=30)
    B, S, R = 2.7, 1.75, 1.35                                                               # portens bredd, höjd till valvet och valvets radie
    for s in ("fram", "bak"):
        h.hal[s].append((-R, R, 0, S + R))
        for u in (-2.2, 0, 2.2):
            h.fonster(s, u, 3.7, 0.8, 1.2, luckor="#7d3f38" if s == "fram" else None, oppet=False)
        for u in (-2.3, 2.3):
            h.fonster(s, u, 1.0, 0.7, 1.1, oppet=False)
    for s in ("vanster", "hoger"):
        h.fonster(s, 0.5, 3.6, oppet=False)
    h.vaggar(inne=False)
    v = [math.pi * i / 14 for i in range(15)]
    bage = [(-R * math.cos(a), S + R * math.sin(a)) for a in v]
    y = h.d / 2
    for s, mot in ((-1, (0, -1, 0)), (1, (0, 1, 0))):
        rutnat([[(u, s * y, z) for u, z in bage], [(u, s * y, S + R) for u, z in bage]], h.puts, mot)
        for a in range(14):                                                                 # stenar runt valvet
            w = math.pi * (a + 0.5) / 14
            lada(0.27, 0.12, 0.3, (-math.cos(w) * (R + 0.02), s * (y + 0.02), S + math.sin(w) * (R + 0.02)), sockel_(), (0, 90 - math.degrees(math.pi - w), 0), 0.015)
        for t in (-1, 1):
            for i in range(5):
                lada(0.3 + 0.06 * (i % 2), 0.12, 0.34, (t * (R + 0.14), s * (y + 0.02), i * 0.35), sockel_(), fas=0.015)
    ys = delat(-y, y)
    rutnat([[(u, q, z) for u, z in bage] for q in ys], puts_in(), (0, 0, -1))
    for t in (-1, 1):
        rutnat([[(t * R, q, z) for q in ys] for z in (0, S / 2, S)], puts_in(), (-t, 0, 0))
        h.hinder.append([(h.b - 2 * R) / 2, 6.3, h.d, t * (h.b + 2 * R) / 4, 0, 0])
    h.hinder.append([h.b, 3.2, h.d, 0, S + R, 0])
    rutnat([[(u, q, 0.02) for u in (-R, 0, R)] for q in ys], mat("Gatsten", "#7f7b74", 0.95), (0, 0, 1))
    svep([[0, 0, S + R, 0.012], [0, 0, 2.55, 0.012]], jarn(), 6, 1)
    rund(0.1, 0.24, (0, 0, 2.3), mat("Lampglas", "#ffd999", 0.4, glod=2), n=6, r2=0.14)
    rund(0.18, 0.1, (0, 0, 2.53), jarn(), n=6, r2=0.03)
    h.lagg_tak()
    h.kupa(1.4, 1.1, 0.9)
    h.skorsten(-1.9, 0.5)
    h.putsskada("fram", -2.6, 2.55, 0.9, 0.6)
    h.putsskada("vanster", -1.6, 0.4, 1.6, 1.2)
    h.murgrona("fram", 2.95, 0.5, 4.6)
    return h.fardig()


def gardshus():
    h = Hus(4.8, 3.8, 2.7, 1.5, puts="#81574d", lut=(0.03, 0.0), svank=0.17, buk=0.04, krok=0.06, fro=44)
    h.dorr("fram", -1.2, 1.05, 2.0, kulor="#2f5b6b", ljus=False)
    h.fonster("fram", 0.95, 0.85, 1.5, 1.1, sprojs=(2, 1))
    h.fonster("hoger", 0, 0.95, 0.9, 1.0)
    h.fonster("bak", 0, 0.95, 0.9, 1.0)
    h.vaggar(sockel=0.25)
    for s, (l, f) in h.sidor.items():                                                       # locklister
        for u in delat(-l / 2 + 0.05, l / 2 - 0.05, 0.32):
            z0 = max([0.25, *(d + 0.1 for a, b, c, d in h.hal[s] if a - 0.12 < u < b + 0.12)])
            balk(f(u, z0, -0.015), f(u, 2.55, -0.015), 0.045, 0.035, h.puts)
    h.lagg_tak(ut=0.38)
    svep([[1.5, 0.9, 3.1, 0.08], [1.5, 0.9, 4.6, 0.08]], jarn(), 10, 2)
    rund(0.16, 0.1, (1.5, 0.9, 4.66), jarn(), n=12, r2=0.03)
    return h.fardig()


# ------------------------------------------------------------------- Gatulivet
def mur():
    """En böjd trädgårdsmur med tegel på krönet. Två kan ställas i varandras förlängning."""
    sl, n = random.Random(4), 14
    p = lambda t: (-2 + 4 * t, 0.28 * math.sin(math.pi * t), 1.45 + 0.05 * math.sin(7 * t))
    for s in (-1, 1):
        o = rutnat([[(x, y + s * (0.16 + 0.02 * math.sin(9 * x + z * 4)), z * hj) for x, y, hj in (p(i / n) for i in range(n + 1))] for z in (0, 0.25, 0.5, 0.75, 1)], farg("#cfc4ab", 0.95), (0, s, 0))
        for q in o.data.polygons:
            q.use_smooth = True
    for i, s in ((0, -1), (n, 1)):
        x, y, hj = p(i / n)
        rutnat([[(x, y - 0.17, 0), (x, y + 0.17, 0)], [(x, y - 0.17, hj), (x, y + 0.17, hj)]], farg("#cfc4ab"), (s, 0, 0))
    t = tegel_()
    for i in range(17):
        x, y, hj = p((i + 0.5) / 17)
        for s in (-1, 1):
            lada(0.23, 0.29, 0.045, (x, y + s * 0.115, hj + 0.05), t[sl.randrange(3)], (s * -26 + sl.uniform(-3, 3), 0, math.degrees(math.atan(0.22 * math.cos(math.pi * (i + 0.5) / 17)))), 0.012)
        rund(0.06, 0.24, (x - 0.12, y, hj + 0.13), t[i % 3], (0, 90, 0), 8)
    q = [(min(1, max(0.3, sl.gauss(0.77, 0.1))), sl.random()) for _ in range(330)]
    lov([(p(t)[0], p(t)[1] - 0.2 - abs(sl.gauss(0, 0.03)), 1.62 - 1.35 * v ** 1.5 * (1 - abs(t - 0.77) * 2)) for t, v in q], 0.08, sl, blad_())
    return [[4, 1.5, 0.45, 0, 0, -0.17]]


def stol(x, y, vrid, m):
    n = len(bo.delar)
    svep([[-0.19, 0.2, 0.0, 0.013], [-0.19, 0.17, 0.45, 0.013], [-0.18, 0.21, 0.8, 0.013], [0, 0.24, 0.9, 0.013], [0.18, 0.21, 0.8, 0.013], [0.19, 0.17, 0.45, 0.013], [0.19, 0.2, 0, 0.013]], jarn(), 6, 5)
    for t in (-1, 1):
        svep([[t * 0.19, -0.21, 0, 0.013], [t * 0.18, -0.17, 0.44, 0.013]], jarn(), 6, 2)
        svep([[t * 0.08, 0.18, 0.47, 0.009], [t * 0.06, 0.22, 0.87, 0.009]], jarn(), 6, 2)
    rund(0.21, 0.03, (0, 0, 0.44), m, n=20, fas=0.008)
    vrid_dit(n, x, y, vrid)


def vrid_dit(n, x, y, vrid):
    from mathutils import Matrix
    f = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(vrid), 4, "Z")
    for o in bo.delar[n:]:
        o.matrix_world = f @ o.matrix_world


def uteservering():
    sl, tr = random.Random(9), farg("#a8483c", 0.8)
    hinder = []
    for bx, by in ((-1.25, 0.1), (1.35, -0.25)):
        rund(0.42, 0.035, (bx, by, 0.72), bo.tra(), n=28, fas=0.01)
        svep([[bx, by, 0.03, 0.03], [bx, by, 0.72, 0.025]], jarn(), 10, 2)
        for k in range(3):
            v = 2 * math.pi * k / 3 + bx
            svep([[bx, by, 0.12, 0.018], [bx + 0.18 * math.cos(v), by + 0.18 * math.sin(v), 0.09, 0.018], [bx + 0.33 * math.cos(v), by + 0.33 * math.sin(v), 0.015, 0.014]], jarn(), 6, 3)
        for v in (200, 330, 85):
            a = math.radians(v + sl.uniform(-15, 15))
            stol(bx + 0.72 * math.cos(a), by + 0.72 * math.sin(a), math.degrees(a) - 90 + sl.uniform(-18, 18), bo.tra())
        rund(0.045, 0.09, (bx + 0.15, by - 0.1, 0.755), snickeri(), n=14, r2=0.05)
        rund(0.07, 0.012, (bx + 0.15, by - 0.1, 0.752), snickeri(), n=16)
        rund(0.035, 0.1, (bx - 0.05, by + 0.12, 0.755), mat("Ljusglas", "#ffcf87", 0.4, glod=1.5), n=12, r2=0.045)
        hinder.append([0.75, 0.76, 0.75, bx, 0, -by])
    x, y = 0.05, 0.75                                                                       # parasollet
    svep([[x, y, 0, 0.03], [x + 0.03, y, 2.55, 0.025]], bo.tra(), 10, 2)
    rund(0.28, 0.1, (x, y, 0), sockel_(), n=20, fas=0.02)
    n, vitt = 8, mat("Parasoll ljust", "#eadfc6", 0.9)
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        P = [[(x + 0.03 + r * math.cos(v) * (1 - 0.05 * (k == 1)), y + r * math.sin(v) * (1 - 0.05 * (k == 1)), z - (0.03 if k == 1 else 0) * r) for k, v in enumerate((a, (a + b) / 2, b))] for r, z in ((0.02, 2.62), (0.6, 2.47), (1.2, 2.24), (1.65, 1.98))]
        P.append([(px, py, pz - 0.16) for px, py, pz in P[-1]])
        rutnat(P, tr if i % 2 else vitt, (0.01 * math.cos(a), 0.01 * math.sin(a), 1))
        rutnat([[(px, py, pz - 0.01) for px, py, pz in r] for r in P], tr if i % 2 else vitt, (0, 0, -1))
    return hinder


def cykel():
    """En gammal cykel med korg, lutad på stödet."""
    n, ram, gummi = len(bo.delar), farg("#3d6f73", 0.4), mat("Gummi", "#1c1c1d", 0.9)
    R, kr = 0.34, mat("Krom", "#b9bcc0", 0.25, 1)
    for x in (-0.53, 0.53):
        for r, t, m in ((R, 0.02, gummi), (R - 0.03, 0.01, kr)):
            svep([[x + r * math.cos(v), 0, R + 0.02 + r * math.sin(v), t] for v in (2 * math.pi * i / 28 for i in range(29))], m, 8, 1)
        for i in range(14):
            v = 2 * math.pi * i / 14
            svep([[x, 0.02 * (-1) ** i, R + 0.02, 0.002], [x + (R - 0.03) * math.cos(v), 0, R + 0.02 + (R - 0.03) * math.sin(v), 0.002]], kr, 4, 1)
        rund(0.025, 0.09, (x, 0.045, R + 0.02), kr, (90, 0, 0), 10)
        svep([[x + (R + 0.045) * math.cos(v), 0, R + 0.02 + (R + 0.045) * math.sin(v), 0.018] for v in (math.radians(g) for g in (20, 50, 80, 110, 140, 170))], ram, 6, 2)
    nav, vev, styr, sadel = (-0.53, 0, 0.36), (-0.1, 0, 0.3), (0.36, 0, 0.8), (-0.26, 0, 0.82)
    for p, q, r in ((nav, vev, 0.013), (nav, sadel, 0.012), (vev, sadel, 0.018), (sadel, (-0.29, 0, 0.92), 0.013), (styr, (0.53, 0, 0.36), 0.015), (styr, (0.31, 0, 0.98), 0.015)):
        svep([[*p, r], [*q, r]], ram, 8, 1)
    svep([[-0.1, 0, 0.3, 0.018], [0.1, 0, 0.42, 0.018], [0.27, 0, 0.62, 0.018], [0.37, 0, 0.77, 0.018]], ram, 8, 4)
    svep([[0.14, -0.29, 1.0, 0.012], [0.27, -0.26, 1.04, 0.012], [0.31, 0, 1.0, 0.012], [0.27, 0.26, 1.04, 0.012], [0.14, 0.29, 1.0, 0.012]], kr, 8, 5)
    for t in (-1, 1):
        svep([[0.18, t * 0.285, 1.015, 0.018], [0.08, t * 0.3, 0.985, 0.017]], bo.morktra(), 8, 1)
        lada(0.09, 0.08, 0.02, (-0.1 + t * 0.12, t * 0.12, 0.3 - t * 0.11), gummi)
        svep([[-0.1, t * 0.05, 0.3, 0.01], [-0.1 + t * 0.12, t * 0.07, 0.31 - t * 0.11, 0.01]], kr, 6, 1)
    rund(0.085, 0.015, (-0.1, 0.045, 0.3), kr, (90, 0, 0), 20)
    kula(-0.31, 0, 0.94, 0.13, 0.085, 0.035, mat("Lader", "#6b4630", 0.6))
    korg = mat("Korg", "#b08a54", 0.9)
    for z, b in ((0.8, 0.13), (0.87, 0.143), (0.94, 0.155), (1.01, 0.17)):
        svep([[0.53 + b * math.cos(v), b * 1.1 * math.sin(v), z, 0.011] for v in (2 * math.pi * i / 16 for i in range(17))], korg, 6, 1)
    for i in range(16):
        v = 2 * math.pi * i / 16
        svep([[0.53 + 0.13 * math.cos(v), 0.143 * math.sin(v), 0.8, 0.006], [0.53 + 0.17 * math.cos(v), 0.187 * math.sin(v), 1.01, 0.006]], korg, 5, 1)
    rund(0.13, 0.012, (0.53, 0, 0.795), korg, n=16)
    sl = random.Random(2)
    lov([(0.53 + sl.gauss(0, 0.07), sl.gauss(0, 0.07), 1.0 + abs(sl.gauss(0, 0.08))) for _ in range(40)], 0.05, sl, blad_())
    lov([(0.53 + sl.gauss(0, 0.07), sl.gauss(0, 0.07), 1.06 + abs(sl.gauss(0, 0.05))) for _ in range(24)], 0.035, sl, blom_())
    svep([[-0.2, -0.03, 0.28, 0.01], [-0.23, -0.17, 0.01, 0.01]], kr, 6, 1)
    from mathutils import Matrix
    for o in bo.delar[n:]:
        o.matrix_world = Matrix.Rotation(math.radians(6), 4, "X") @ o.matrix_world


def brevlada():
    """En brevlåda på stolpe, lite sned av åren."""
    svep([[0, 0.02, 0, 0.045], [0.01, 0, 0.6, 0.042], [0.03, 0, 1.12, 0.04]], bo.morktra(), 8, 3)
    m, h = farg("#c9a227", 0.5), []
    for i in range(9):
        v = math.pi * i / 8
        h.append((-0.13 * math.cos(v) + 0.03, 1.28 + 0.13 * math.sin(v)))
    prof = [(-0.1, 1.1), *h, (0.16, 1.1)]
    ringar([[(x, y, z) for x, z in prof] for y in (0.2, -0.2)], m)
    ringar([[(x * 1.06, y, 1.1 + (z - 1.1) * 1.05) for x, z in prof] for y in (-0.19, -0.215)], m)
    lada(0.16, 0.012, 0.018, (0.03, -0.22, 1.27), mat("Springa", "#2a2520", 0.9))
    svep([[0.175, 0.02, 1.2, 0.007], [0.18, 0.02, 1.46, 0.007]], jarn(), 6, 1)
    lada(0.008, 0.1, 0.07, (0.18, -0.03, 1.39), mat("Flagga", "#b03a2e", 0.6))


def gatlykta():
    j = farg("#2c3a35", 0.45)
    rund(0.17, 0.12, (0, 0, 0), j, n=8, r2=0.14, fas=0.01)
    svep([[0, 0, 0.1, 0.085], [0, 0, 0.55, 0.06], [0, 0, 0.62, 0.075], [0, 0, 0.7, 0.05], [0.015, 0, 2.0, 0.042], [0.03, 0, 3.0, 0.036]], j, 12, 6)
    svep([[0.03, 0, 2.95, 0.024], [0.06, 0, 3.3, 0.022], [0.25, 0, 3.5, 0.02], [0.45, 0, 3.42, 0.018], [0.5, 0, 3.25, 0.016]], j, 8, 6)
    svep([[0.03, 0, 2.8, 0.012], [0.2, 0, 2.95, 0.012], [0.22, 0, 3.15, 0.012], [0.12, 0, 3.17, 0.012], [0.13, 0, 3.05, 0.006]], j, 6, 5)
    rund(0.09, 0.28, (0.5, 0, 2.86), mat("Lampglas", "#ffd999", 0.4, glod=2.5), n=6, r2=0.14)
    rund(0.2, 0.13, (0.5, 0, 3.13), j, n=6, r2=0.03)
    rund(0.1, 0.03, (0.5, 0, 2.83), j, n=6)
    return [[0.26, 3, 0.26, 0, 0, 0]]


def parkbank():
    j, t = jarn(), farg("#7a5236", 0.8)
    for x in (-0.75, 0.75):
        svep([[x, -0.27, 0, 0.022], [x, -0.24, 0.2, 0.02], [x, -0.25, 0.42, 0.02], [x, 0.0, 0.41, 0.02], [x, 0.2, 0.43, 0.02], [x, 0.3, 0.9, 0.018]], j, 8, 5)
        svep([[x, 0.3, 0, 0.022], [x, 0.17, 0.25, 0.02], [x, 0.17, 0.42, 0.02]], j, 8, 4)
        svep([[x, -0.25, 0.42, 0.016], [x, -0.29, 0.58, 0.016], [x, -0.1, 0.66, 0.016], [x, 0.24, 0.63, 0.016]], j, 8, 5)
    for i in range(5):
        lada(1.8, 0.085, 0.03, (0, -0.22 + i * 0.1, 0.44 + 0.004 * i - 0.01 * math.sin(i)), t, (0, 0.4 * (-1) ** i, 0), 0.008)
    for i in range(4):
        lada(1.8, 0.085, 0.03, (0, 0.215 + i * 0.026, 0.53 + i * 0.105), t, (76, 0, 0), 0.008)
    return [[1.8, 0.47, 0.5, 0, 0, 0.02]]


def krukor():
    sl, tr = random.Random(6), farg("#b8653f", 0.9)
    for x, y, r, h, typ in ((-0.3, 0.05, 0.2, 0.36, 0), (0.12, -0.12, 0.14, 0.24, 1), (0.38, 0.1, 0.17, 0.3, 2)):
        prof = [(0.68, 0), (0.85, 0.5), (0.98, 0.82), (1.1, 0.84), (1.1, 1.0), (0.95, 1.0), (0.92, 0.88)]
        ringar([[(x + r * a * math.cos(v), y + r * a * math.sin(v), h * z) for v in (2 * math.pi * i / 20 for i in range(20))] for a, z in prof], tr)
        g = 0.85 if typ == 0 else 0.3
        lov([(x + sl.gauss(0, r * 0.75), y + sl.gauss(0, r * 0.75), h + min(g * 1.05, abs(sl.gauss(g * 0.45, g * 0.3)))) for _ in range(190 if typ == 0 else 80)], 0.075, sl, blad_())
        if typ:
            lov([(x + sl.gauss(0, r * 0.7), y + sl.gauss(0, r * 0.7), h + abs(sl.gauss(g * 0.7, g * 0.25))) for _ in range(46)], 0.05, sl, [blom_()[typ - 1]])


def tvattlina():
    """Tvätt på tork mellan två stolpar på en bakgård."""
    lina = lambda t: (-2 + 4 * t, 0, 2.05 - 0.2 * math.sin(math.pi * t))
    for t in (-1, 1):
        svep([[t * 2.08, 0, 0, 0.05], [t * 2.03, 0, 1.2, 0.045], [t * 2.0, 0, 2.15, 0.04]], bo.morktra(), 8, 3)
        svep([[t * 2.0, -0.3, 2.05, 0.03], [t * 2.0, 0.3, 2.05, 0.03]], bo.morktra(), 8, 1)
    svep([[*lina(i / 16), 0.006] for i in range(17)], mat("Rep", "#b59a6a", 0.95), 5, 1)
    sl = random.Random(3)
    for a, b, l, m in ((0.08, 0.3, 1.25, snickeri()), (0.34, 0.44, 0.6, farg("#5d86a0", 0.9)), (0.48, 0.58, 0.62, mat("Tyg rott", "#b5493f", 0.9)), (0.63, 0.9, 1.05, mat("Tyg rand", "#d9c07a", 0.9))):
        f = sl.uniform(0, 6)
        P = [[(lina(a + (b - a) * u)[0], 0.09 * v * math.sin(u * 9 + f) + 0.1 * v * v, lina(a + (b - a) * u)[2] - l * v) for u in (i / 10 for i in range(11))] for v in (0, 0.15, 0.4, 0.7, 1)]
        for s in (-1, 1):
            o = rutnat([[(x, y + s * 0.004, z) for x, y, z in r] for r in P], m, (0, s, 0))
            for p in o.data.polygons:
                p.use_smooth = True
        for u in (a + 0.01, b - 0.01):
            lada(0.015, 0.03, 0.08, tuple(Vector(lina(u)) - Vector((0, 0, 0.04))), bo.tra())
    return [[0.12, 2.1, 0.12, -2.03, 0, 0], [0.12, 2.1, 0.12, 2.03, 0, 0]]


def vedstapel():
    sl, bark, snitt = random.Random(5), bo.morktra(), farg("#c79c63", 0.9)
    for r in range(7):
        for k in range(11 - r % 2):
            ra, x, z = sl.uniform(0.066, 0.085), -0.85 + 0.165 * k + 0.083 * (r % 2) + sl.uniform(-0.01, 0.01), 0.085 + r * 0.142
            y = sl.uniform(-0.05, 0.03)
            rund(ra, 0.42, (x, y + 0.21, z), bark, (90, 0, 0), 9)
            rund(ra * 0.88, 0.43, (x, y + 0.215, z), snitt, (90, 0, 0), 9)
    for x in (-0.97, 0.97):
        svep([[x, 0, 0, 0.035], [x * 1.02, 0, 1.12, 0.03]], bark, 8, 1)
    for i in range(7):
        lada(0.31, 0.62, 0.03, (-0.93 + i * 0.31, 0, 1.12 + 0.02 * (i % 2)), tegel_()[i % 3], (7, sl.uniform(-2, 2), 0), 0.01)
    return [[2.1, 1.15, 0.5, 0, 0, 0]]


def trad(hojd, bredd, fro, stam="#5f4c3b", blad=2300):
    """Ett lövträd med grenar och en ojämn krona av klungor och lösa blad."""
    sl, bark = random.Random(fro), mat("Bark", stam, 0.95)
    s = hojd * 0.38
    topp = (sl.uniform(-0.25, 0.25), sl.uniform(-0.2, 0.2), s)
    svep([[0, 0, -0.02, 0.05 * hojd], [0.03, 0.02, 0.35, 0.032 * hojd], [topp[0] * 0.4, topp[1] * 0.5, s * 0.55, 0.025 * hojd], [*topp, 0.021 * hojd]], bark, 10, 5)
    klot = []
    for i in range(9):
        v, u = 2 * math.pi * i / 6 + sl.uniform(-0.4, 0.4), (0.62 if i < 6 else 0.25)
        c = (topp[0] + bredd / 2 * u * math.cos(v), topp[1] + bredd / 2 * u * math.sin(v), hojd * (sl.uniform(0.48, 0.66) if i < 6 else sl.uniform(0.74, 0.84)))
        klot.append((*c, bredd * sl.uniform(0.19, 0.26)))
        svep([[*topp, 0.013 * hojd], [*((a + b) / 2 + sl.uniform(-0.1, 0.1) for a, b in zip(topp, c)), 0.009 * hojd], [*c, 0.003 * hojd]], bark, 6, 4)
    ms = blad_()

    def krona():
        for x, y, z, r in klot:
            kula(x, y, z, r * 0.8, r * 0.8, r * 0.68)
    o = smalt(krona, farg("#4e7a35", 0.95), bredd * 0.045, 2, 1500)
    for v in o.data.vertices:
        v.co += Vector((sl.uniform(-1, 1), sl.uniform(-1, 1), sl.uniform(-1, 1))) * bredd * 0.012
    p = []
    while len(p) < blad:
        x, y, z, r = sl.choice(klot)
        d = Vector((sl.gauss(0, 1), sl.gauss(0, 1), sl.gauss(0, 1))).normalized() * r * sl.uniform(0.8, 1.12)
        q = Vector((x + d.x, y + d.y, z + d.z * 0.88))
        if not any((q - Vector(k[:3])).length < k[3] * 0.72 for k in klot):
            p.append(q)
    lov(p, bredd * 0.034, sl, ms)
    return [[0.09 * hojd, s, 0.09 * hojd, 0, 0, 0]]


def lind():
    return trad(6.6, 4.6, 7)


def frukttrad():
    return trad(3.4, 3.0, 19, "#6a5a48", 1500)


HUS, GATA = "Hus", "Gatuliv"
STAD = {
    "gathus-lagt": (gathus_lagt, "Lågt gathus", HUS, None),
    "gathus-tva": (gathus_tva, "Gathus i två våningar", HUS, None),
    "gavelhus": (gavelhus, "Smalt gavelhus", HUS, None),
    "korsvirkeshus": (korsvirke, "Korsvirkeshus", HUS, None),
    "hornhus": (hornhus, "Hörnhus med torn", HUS, None),
    "portgang": (portgang, "Hus med portgång", HUS, None),
    "gardshus": (gardshus, "Gårdshus", HUS, None),
    "mur": (mur, "Trädgårdsmur", GATA, None),
    "uteservering": (uteservering, "Uteservering", GATA, None),
    "cykel": (cykel, "Cykel med korg", GATA, None),
    "brevlada": (brevlada, "Brevlåda", GATA, None),
    "gatlykta": (gatlykta, "Gatlykta", GATA, None),
    "parkbank": (parkbank, "Parkbänk", GATA, None),
    "krukor": (krukor, "Krukor med blommor", GATA, None),
    "tvattlina": (tvattlina, "Tvättlina", GATA, None),
    "vedstapel": (vedstapel, "Vedstapel", GATA, None),
    "lind": (lind, "Lind", GATA, None),
    "frukttrad": (frukttrad, "Fruktträd", GATA, None),
}

if __name__ == "__main__":
    bo.ALLA = STAD
    bo.TEXTUR = {**{n: "vit-puts" for n in ("gathus-lagt", "gathus-tva", "gavelhus", "korsvirkeshus", "portgang")}, "hornhus": "tegel"}
    bo.huvud()

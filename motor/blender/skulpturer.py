"""Gargoyler, byster och masker i sten till stadens offentliga konst.

  blender --background --factory-startup --python motor/blender/skulpturer.py -- [--bilder MAPP] [namn ...]

Använder verktygen i bygg_objekt.py. Kropparna byggs av klot och rör som smälts ihop till en mjuk form.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy  # noqa: E402
import bygg_objekt as bo  # noqa: E402
from bygg_objekt import farg, lada, mat, nat, ringar, rund, svep  # noqa: E402
from mathutils import Vector  # noqa: E402


def kula(x, y, z, rx, ry=None, rz=None, m=None, n=14):
    ry, rz = ry or rx, rz or rx
    snitt = [[(x + rx * math.sin(a) * math.cos(v), y + ry * math.sin(a) * math.sin(v), z - rz * math.cos(a)) for v in (2 * math.pi * k / n for k in range(n))]
             for a in (math.pi * (0.04 + 0.92 * i / (n // 2)) for i in range(n // 2 + 1))]
    return ringar(snitt, m or mat("Tillfallig", "#888888"))


def lem(punkter, m=None):
    """En arm eller ett ben: ett rör med runda ändar."""
    m = m or mat("Tillfallig", "#888888")
    svep(punkter, m, 12, 5)
    for x, y, z, r in (punkter[0], punkter[-1]):
        kula(x, y, z, r, m=m)


def smalt(gor, m, voxel=0.025, jamn=6, trianglar=6000):
    """Bygger delarna i gor() och smälter ihop dem till en mjuk kropp."""
    n = len(bo.delar)
    gor()
    nya = bo.delar[n:]
    del bo.delar[n:]
    bpy.ops.object.select_all(action="DESELECT")
    for o in nya:
        o.select_set(True)
    bpy.context.view_layer.objects.active = nya[0]
    bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    r = o.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size = "VOXEL", voxel
    s = o.modifiers.new("s", "SMOOTH")
    s.iterations, s.factor = jamn, 0.5
    bpy.ops.object.convert(target="MESH")
    antal = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if antal > trianglar:
        o.modifiers.new("d", "DECIMATE").ratio = trianglar / antal
        bpy.ops.object.convert(target="MESH")
    o.data.materials.clear()
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
        p.material_index = 0
    bo.delar.append(o)
    return o


def klo(p, riktning, bojning, langd, r, m):
    """En böjd klo från p åt riktning, som kröker mot bojning."""
    p, d, b = Vector(p), Vector(riktning).normalized(), Vector(bojning)
    svep([[*(p + d * langd * t + b * langd * t * t * 0.5), r * (1 - t) + 0.002] for t in (0, 0.35, 0.7, 1)], m, 8, 3)


def sten():
    return farg("#8d8a82", 0.95)


def gapa(o, plats, r, m):
    """Gröper ur en mun eller ett öga ur en färdig kropp."""
    kula(*plats, *r, m, 24)
    k = bo.delar.pop()
    bpy.context.view_layer.objects.active = o
    b = o.modifiers.new("b", "BOOLEAN")
    b.operation, b.solver, b.object = "DIFFERENCE", "EXACT", k
    b.material_mode = "TRANSFER"
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    bpy.data.objects.remove(k)


def rynka(mitt, r, bredd, z, tjock=0.018):
    """En rynka tvärs över pannan på ett klot."""
    y = lambda x, z: mitt[1] - r[1] * math.sqrt(max(0, 1 - (x / r[0]) ** 2 - ((z - mitt[2]) / r[2]) ** 2))
    lem([(x, y(x, z), z, tjock * (1 if abs(x) < bredd else 0.6)) for x in (-bredd, -bredd / 2, 0, bredd / 2, bredd)])


def taggar(punkter, mitt, langd, r, m):
    """Taggar som pekar bort från mitten."""
    for p in punkter:
        d = (Vector(p) - Vector(mitt)).normalized()
        klo(Vector(p) - d * 0.03, d, (0, 0.3, 0), langd, r, m)


def vinge(t, m):
    """En fladdermusvinge med tre spröt och bågar mellan spetsarna."""
    rot, knog = Vector((t * 0.14, 0.2, 0.95)), Vector((t * 0.5, 0.34, 1.62))
    spets = [Vector(p) for p in ((t * 1.02, 0.42, 1.3), (t * 0.92, 0.46, 0.82), (t * 0.62, 0.42, 0.5))]
    lem([(*rot, 0.06), (*knog, 0.045)], m)
    klo(knog, (t * 0.2, 0, 1), (0, -0.2, 0), 0.14, 0.035, m)
    for s in spets:
        svep([[*knog, 0.036], [*(knog.lerp(s, 0.5) + Vector((t * 0.05, 0.04, 0.05))), 0.028], [*s, 0.006]], m, 8, 5)
    kant = [spets[0]]
    for a, b in zip(spets, [*spets[1:], rot + Vector((0, 0.02, -0.25))]):
        kant += [a.lerp(b, u) + (knog - a.lerp(b, u)) * 0.22 * math.sin(math.pi * u) for u in (0.25, 0.5, 0.75)] + [b]
    kant.append(rot)
    n = len(kant)
    bak = Vector((0, 0.022, 0))
    horn = [tuple(knog), *map(tuple, kant), tuple(knog + bak), *(tuple(p + bak) for p in kant)]
    sidor = [s for i in range(1, n) for s in ((0, i, i + 1), (n + 1, n + 2 + i, n + 1 + i), (i, n + 1 + i, n + 2 + i), (i, n + 2 + i, i + 1))]
    nat(horn, sidor, m)


def gargoyle():
    """Vattenkastaren på taknocken: hopkrupen, med horn, vingar och händerna om kanten."""
    m, morkt = sten(), mat("Gap", "#2b2523", 0.95)
    lada(0.95, 0.95, 0.14, (0, 0.05, 0.33), m, fas=0.02)
    lada(0.8, 0.8, 0.26, (0, 0.05, 0.13), m, fas=0.03)

    def kropp():
        lem([(0, 0.28, 0.6, 0.24), (0, 0.2, 0.9, 0.23), (0, -0.02, 1.12, 0.2), (0, -0.16, 1.22, 0.13)])
        kula(0, -0.27, 1.32, 0.17, 0.2, 0.17)
        lem([(0, -0.36, 1.27, 0.13), (0, -0.52, 1.22, 0.095)])
        lem([(0, -0.38, 1.36, 0.05), (0, -0.56, 1.32, 0.045), (0, -0.62, 1.27, 0.03)])
        for t in (-1, 1):
            lem([(t * 0.16, 0.3, 0.6, 0.17), (t * 0.36, -0.08, 0.84, 0.125), (t * 0.33, 0.06, 0.5, 0.085), (t * 0.32, -0.16, 0.45, 0.07)])
            lem([(t * 0.2, 0.02, 1.14, 0.12), (t * 0.33, -0.06, 0.88, 0.085), (t * 0.17, -0.3, 0.62, 0.065), (t * 0.15, -0.38, 0.46, 0.065)])
            for a in (-0.055, 0, 0.055):
                lem([(t * 0.32 + a, -0.18, 0.44, 0.036), (t * 0.32 + a * 1.7, -0.31, 0.425, 0.03)])
                lem([(t * 0.15 + a, -0.38, 0.45, 0.034), (t * 0.15 + a * 1.4, -0.45, 0.41, 0.028), (t * 0.15 + a * 1.4, -0.455, 0.33, 0.022)])
            lem([(t * 0.03, -0.45, 1.40, 0.026), (t * 0.12, -0.42, 1.44, 0.036), (t * 0.18, -0.3, 1.42, 0.02)])
            lem([(t * 0.14, -0.22, 1.36, 0.05), (t * 0.29, -0.16, 1.42, 0.035), (t * 0.38, -0.12, 1.5, 0.01)])
            kula(t * 0.085, -0.425, 1.375, 0.036)
        for i in range(4):
            lem([(-0.13, -0.05 + i * 0.05, 1.02 - i * 0.08, 0.016), (0, -0.09 + i * 0.05, 1.0 - i * 0.08, 0.02), (0.13, -0.05 + i * 0.05, 1.02 - i * 0.08, 0.016)])
    o = smalt(kropp, m, 0.018, 3, 10000)
    gapa(o, (0, -0.58, 1.215), (0.075, 0.2, 0.045), morkt)
    for t in (-1, 1):
        kula(t * 0.088, -0.452, 1.375, 0.016, m=morkt)
        svep([[t * 0.09, -0.26, 1.44, 0.05], [t * 0.17, -0.18, 1.62, 0.04], [t * 0.2, -0.02, 1.74, 0.025], [t * 0.17, 0.12, 1.74, 0.004]], m, 10, 6)
        klo((t * 0.055, -0.60, 1.255), (0, 0, -1), (0, 0, 0), 0.07, 0.014, m)
        klo((t * 0.05, -0.56, 1.17), (0, 0, 1), (0, 0, 0), 0.06, 0.012, m)
        vinge(t, m)
    taggar([(0, 0.3, 1.08), (0, 0.4, 0.94), (0, 0.48, 0.78), (0, 0.5, 0.62)], (0, 0, 0.75), 0.11, 0.035, m)
    svep([[0, 0.45, 0.5, 0.09], [0.25, 0.52, 0.44, 0.07], [0.46, 0.3, 0.43, 0.05], [0.48, 0.05, 0.42, 0.012]], m, 10, 6)


def grimas():
    """En mask till en vägg eller ovanför en port. Baksidan är plan."""
    m, morkt = sten(), mat("Gap", "#2b2523", 0.95)
    rund(0.56, 0.09, (0, -0.045, 0.56), m, rot=(90, 0, 0), n=40, fas=0.02)

    def ansikte():
        kula(0, -0.08, 0.60, 0.38, 0.2, 0.42)
        kula(0, -0.14, 0.27, 0.24, 0.16, 0.14)
        lem([(0, -0.26, 0.74, 0.05), (0, -0.36, 0.62, 0.07), (0, -0.37, 0.55, 0.085)])
        for t in (-1, 1):
            kula(t * 0.085, -0.31, 0.545, 0.055)
            kula(t * 0.26, -0.2, 0.53, 0.12, 0.1, 0.1)
            kula(t * 0.16, -0.235, 0.71, 0.075, 0.06, 0.065)
            lem([(t * 0.05, -0.29, 0.765, 0.035), (t * 0.18, -0.29, 0.83, 0.05), (t * 0.33, -0.16, 0.80, 0.03)])
            lem([(t * 0.1, -0.29, 0.5, 0.02), (t * 0.27, -0.24, 0.4, 0.028), (t * 0.24, -0.2, 0.24, 0.02)])
            lem([(t * 0.33, -0.06, 0.62, 0.07), (t * 0.5, -0.1, 0.72, 0.045), (t * 0.6, -0.12, 0.84, 0.012)])
            for i in range(5):                                                          # skägget
                x = t * (0.03 + i * 0.065)
                lem([(x, -0.18 + i * 0.015, 0.24 + i * 0.03, 0.045), (x * 1.25, -0.2 + i * 0.02, 0.10 + i * 0.03, 0.035), (x * 1.5 + t * 0.03, -0.14, -0.02 + i * 0.05, 0.008)])
        for i in range(3):
            rynka((0, -0.08, 0.60), (0.38, 0.2, 0.42), 0.17 - i * 0.03, 0.85 + i * 0.05)
    o = smalt(ansikte, m, 0.016, 3, 10000)
    gapa(o, (0, -0.31, 0.36), (0.165, 0.17, 0.085), morkt)
    kula(0, -0.27, 0.315, 0.09, 0.13, 0.03, m)
    for t in (-1, 1):
        kula(t * 0.155, -0.29, 0.705, 0.022, 0.012, 0.022, morkt)
        for a in (0.035, 0.1):
            klo((t * a, -0.28, 0.435 - a * 0.15), (0, 0, -1), (0, 0, 0), 0.055, 0.02, m)
        svep([[t * 0.22, -0.12, 0.93, 0.055], [t * 0.36, -0.16, 1.03, 0.045], [t * 0.42, -0.2, 1.17, 0.028], [t * 0.36, -0.24, 1.28, 0.004]], m, 10, 6)


def byst():
    """En påhittad ädling med för stor näsa och för nöjt leende, på en pelare."""
    m, morkt = sten(), mat("Gap", "#2b2523", 0.95)
    lada(0.56, 0.56, 0.12, (0, 0, 0.06), m, fas=0.02)
    rund(0.21, 0.78, (0, 0, 0.10), m, n=28, r2=0.18)
    for i in range(12):
        v = math.pi * i / 6
        svep([[math.cos(v) * 0.212, math.sin(v) * 0.212, 0.16, 0.022], [math.cos(v) * 0.186, math.sin(v) * 0.186, 0.82, 0.019]], m, 6, 2)
    lada(0.52, 0.46, 0.09, (0, 0, 0.905), m, fas=0.02)
    rund(0.13, 0.12, (0, 0, 0.94), m, n=24)

    def kropp():
        kula(0, 0.02, 1.2, 0.33, 0.18, 0.18)
        lem([(0, 0.02, 1.28, 0.12), (0, -0.01, 1.48, 0.1)])
        kula(0, -0.02, 1.68, 0.165, 0.19, 0.21)
        kula(0, -0.09, 1.55, 0.125, 0.12, 0.11)
        lem([(0, -0.18, 1.73, 0.032), (0, -0.29, 1.68, 0.046), (0, -0.37, 1.64, 0.05), (0, -0.40, 1.60, 0.03)])
        lem([(0, -0.17, 1.475, 0.045), (0, -0.24, 1.445, 0.035)])
        for t in (-1, 1):
            kula(t * 0.085, -0.155, 1.615, 0.06, 0.05, 0.05)
            kula(t * 0.068, -0.17, 1.715, 0.036)
            lem([(t * 0.025, -0.2, 1.755, 0.016), (t * 0.08, -0.195, 1.79, 0.02), (t * 0.14, -0.14, 1.765, 0.012)])
            lem([(t * 0.16, 0.01, 1.62, 0.035), (t * 0.225, 0.03, 1.69, 0.03), (t * 0.27, 0.05, 1.8, 0.008)])
            for i in range(4):                                                          # peruklockarna
                kula(t * (0.17 + 0.012 * i), 0.07, 1.74 - i * 0.095, 0.062, 0.1, 0.052)
        for i in range(5):
            v = math.radians(-60 + i * 30)
            kula(math.sin(v) * 0.13, 0.03, 1.80 + math.cos(v) * 0.07, 0.075, 0.13, 0.06)
        for i, r in enumerate((0.15, 0.17, 0.15)):                                      # kragen
            kula(0, -0.13 - i * 0.015, 1.36 - i * 0.065, r * 0.6, 0.06, 0.045)
    o = smalt(kropp, m, 0.014, 3, 11000)
    gapa(o, (0, -0.215, 1.545), (0.09, 0.075, 0.022), morkt)
    for t in (-1, 1):
        kula(t * 0.068, -0.203, 1.712, 0.012, 0.007, 0.012, morkt)
        lem([(t * 0.075, -0.195, 1.54, 0.01), (t * 0.115, -0.165, 1.575, 0.008)], m)


SKULPTURER = {
    "gargoyle": (gargoyle, "Gargoyle med vingar", "Skulpturer", None),
    "grimas": (grimas, "Grimas till en vägg", "Skulpturer", None),
    "byst": (byst, "Byst av en påhittad ädling", "Skulpturer", None),
}

if __name__ == "__main__":
    bo.ALLA = SKULPTURER
    bo.huvud()

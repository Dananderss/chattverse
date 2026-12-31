"""Bygger objekten i motor/objekt. Körs utan att Blenders fönster öppnas:

  blender --background --factory-startup --python bygg_objekt.py -- [--bilder MAPP] [--blend MAPP] [namn ...]

Utan namn byggs alla. Varje objekt blir en glb och en liten bild till "Lägg till", och objekt.json får
namn, kategori, storlek och hinder. --bilder sparar större bilder någon annanstans i stället.
Måtten är i meter. Framsidan pekar mot -Y i Blender, vilket blir +Z i motorn. Botten ligger på noll.
Material som börjar på "Bild" kan få en egen bild i motorn. "Farg" följer objektets färg.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

HAR = Path(__file__).resolve().parent
UT = HAR.parent / "objekt"
delar = []


def mat(namn, farg, rough=0.8, metall=0, glod=0, alpha=1):
    m = bpy.data.materials.get(namn)
    if m:
        return m
    m = bpy.data.materials.new(namn)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgb = [int(farg[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    rgb = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metall
    b.inputs["Alpha"].default_value = alpha
    if glod:
        b.inputs["Emission Color"].default_value = (*rgb, 1)
        b.inputs["Emission Strength"].default_value = glod
    m.diffuse_color = (*rgb, 1)
    return m


def nat(horn, ytor, m, plats=(0, 0, 0), rot=(0, 0, 0), fas=0, slat=False, uv=None):
    me = bpy.data.meshes.new("del")
    me.from_pydata(horn, [], ytor)
    me.materials.append(m)
    if uv:
        lager = me.uv_layers.new(name="UVMap")
        for l, v in zip(lager.data, uv):
            l.uv = v
    me.update()
    o = bpy.data.objects.new("del", me)
    bpy.context.scene.collection.objects.link(o)
    o.matrix_world = Matrix.LocRotScale(Vector(plats), Euler([math.radians(r) for r in rot]), None)
    if slat:
        for p in me.polygons:
            p.use_smooth = True
    if fas:
        f = o.modifiers.new("Fas", "BEVEL")
        f.width, f.segments, f.limit_method = fas, 1, "ANGLE"
    delar.append(o)
    return o


def lada(b, d, h, plats, m, rot=(0, 0, 0), fas=0.006):
    """Bredd, djup, höjd. plats är mitten av botten."""
    x, y = b / 2, d / 2
    horn = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)]
    ytor = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return nat(horn, ytor, m, plats, rot, min(fas, b / 5, d / 5, h / 5))


def rund(r, h, plats, m, rot=(0, 0, 0), n=20, r2=None, fas=0):
    r2 = r if r2 is None else r2
    v = [2 * math.pi * i / n for i in range(n)]
    horn = [(r * math.cos(a), r * math.sin(a), 0) for a in v] + [(r2 * math.cos(a), r2 * math.sin(a), h) for a in v]
    ytor = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = nat(horn, ytor, m, plats, rot, fas)
    for p in o.data.polygons[2:]:
        p.use_smooth = True
    return o


def bild(b, h, plats, m, rot=(0, 0, 0)):
    """En platt ruta vänd mot -Y, med uv så att den kan visa en bild. plats är mitten."""
    x, z = b / 2, h / 2
    return nat([(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z)], [(0, 1, 2, 3)], m, plats, rot, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])


def ringar(snitt, m, plats=(0, 0, 0), rot=(0, 0, 0), lock=True):
    """Drar en yta mellan flera slutna snitt med lika många punkter."""
    n = len(snitt[0])
    horn = [p for s in snitt for p in s]
    ytor = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
            for k in range(len(snitt) - 1) for i in range(n)]
    if lock:
        ytor += [tuple(reversed(range(n))), tuple(range(len(horn) - n, len(horn)))]
    return nat(horn, ytor, m, plats, rot, slat=True)


TRA, MORKTRA = ("#9a7350", 0.6), ("#5d4330", 0.6)
tra = lambda: mat("Tra", *TRA)
morktra = lambda: mat("Morkt tra", *MORKTRA)
svart = lambda: mat("Svart plast", "#1d1e21", 0.5)
stal = lambda: mat("Stal", "#a9adb2", 0.35, 1)
beige = lambda: mat("Beige plast", "#cfc6ad", 0.6)
vit = lambda: mat("Vit", "#e9e6de", 0.7)
farg = lambda f, r=0.7: mat("Farg", f, r)


# ------------------------------------------------------------------- Gruvan

def skrivbord():
    f = farg("#8a6446", 0.55)
    lada(1.8, 0.8, 0.04, (0, 0, 0.71), f)
    lada(0.42, 0.7, 0.71, (0.66, 0, 0), f)
    lada(0.04, 0.7, 0.71, (-0.86, 0, 0), f)
    lada(1.3, 0.025, 0.4, (-0.2, 0.3, 0.31), morktra())
    for z, h in ((0.04, 0.3), (0.36, 0.15), (0.53, 0.15)):   # lådor mot den som sitter
        lada(0.38, 0.02, h, (0.66, -0.355, z), morktra())
        lada(0.12, 0.02, 0.015, (0.66, -0.373, z + h - 0.05), stal(), fas=0)


def kontorsstol():
    f = farg("#2f8f57", 0.9)
    for i in range(5):
        a = i * 72 + 18
        x, y = math.cos(math.radians(a)), math.sin(math.radians(a))
        lada(0.3, 0.045, 0.03, (x * 0.15, y * 0.15, 0.075), svart(), (0, 0, a))
        rund(0.03, 0.04, (x * 0.28 - y * 0.02, y * 0.28 + x * 0.02, 0.03), svart(), (90, 0, a), 12)
    rund(0.045, 0.1, (0, 0, 0.08), svart())
    rund(0.022, 0.25, (0, 0, 0.16), stal())
    lada(0.26, 0.26, 0.03, (0, 0, 0.39), svart())
    lada(0.5, 0.48, 0.09, (0, 0, 0.42), f, fas=0.03)
    lada(0.05, 0.03, 0.35, (0, 0.25, 0.4), svart(), (-8, 0, 0))
    lada(0.46, 0.08, 0.52, (0, 0.24, 0.6), f, (-8, 0, 0), 0.03)
    for s in (-1, 1):
        lada(0.03, 0.05, 0.2, (s * 0.27, 0.02, 0.46), svart())
        lada(0.06, 0.28, 0.03, (s * 0.27, 0, 0.66), svart(), fas=0.01)
        lada(0.12, 0.05, 0.02, (s * 0.21, 0.02, 0.445), svart())


def dator():
    b = beige()
    lada(0.42, 0.4, 0.13, (0, 0.05, 0), b, fas=0.01)
    lada(0.15, 0.01, 0.025, (0.1, -0.152, 0.08), svart(), fas=0)      # diskettstation
    lada(0.15, 0.01, 0.035, (0.1, -0.152, 0.03), mat("Ljusgra", "#b3ab95", 0.6), fas=0)
    lada(0.02, 0.01, 0.02, (-0.16, -0.152, 0.03), mat("Lampa", "#58d66b", 0.5, glod=2), fas=0)
    rund(0.1, 0.03, (0, 0.05, 0.13), b)
    lada(0.4, 0.13, 0.34, (0, -0.06, 0.16), b, fas=0.012)
    lada(0.3, 0.22, 0.25, (0, 0.1, 0.2), b, fas=0.03)
    lada(0.33, 0.006, 0.26, (0, -0.126, 0.205), svart(), fas=0)
    bild(0.31, 0.24, (0, -0.131, 0.335), mat("Bild", "#2f5f8f", 0.3, glod=0.8))
    lada(0.44, 0.16, 0.025, (0, -0.32, 0), b, (4, 0, 0))
    for rad in range(4):
        lada(0.4, 0.026, 0.012, (0, -0.375 + rad * 0.034, 0.022 + rad * 0.0024), mat("Tangenter", "#e4ddc8", 0.6), (4, 0, 0), 0.003)
    lada(0.06, 0.1, 0.03, (0.3, -0.32, 0), b, fas=0.012)


def kassaapparat():
    f = farg("#7d8b8f", 0.5)
    lada(0.42, 0.44, 0.12, (0, 0, 0), svart(), fas=0.01)
    lada(0.38, 0.01, 0.08, (0, -0.222, 0.02), f)
    lada(0.1, 0.012, 0.015, (0, -0.232, 0.06), stal(), fas=0)
    s = [(-0.2, 0.12), (0.2, 0.12), (0.2, 0.36), (0.04, 0.36), (-0.2, 0.2)]   # sidan: y, z
    horn = [(-0.2, y, z) for y, z in s] + [(0.2, y, z) for y, z in s]
    nat(horn, [(0, 4, 3, 2, 1), (5, 6, 7, 8, 9)] + [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)], f, fas=0.008)
    lut = math.degrees(math.atan2(0.16, 0.24))
    for r in range(4):
        for k in range(6):
            m = mat("Rod tangent", "#b8402f", 0.5) if k == 5 else mat("Tangenter", "#e4ddc8", 0.6)
            y = -0.165 + r * 0.048
            lada(0.04, 0.038, 0.016, (-0.14 + k * 0.054, y, 0.2 + (y + 0.2) * 2 / 3), m, (lut, 0, 0), 0.004)
    lada(0.26, 0.05, 0.09, (0.04, 0.1, 0.36), f)
    bild(0.23, 0.055, (0.04, 0.073, 0.405), mat("Siffror", "#7dffb0", 0.4, glod=1.5))
    rund(0.035, 0.07, (-0.17, 0.12, 0.38), vit(), (0, 90, 0))
    lada(0.06, 0.004, 0.1, (-0.135, 0.09, 0.38), vit(), (-12, 0, 0), 0)


def miniraknare():
    lada(0.2, 0.26, 0.04, (0, 0, 0), farg("#d8d2c0", 0.6), (3, 0, 0), 0.008)
    lada(0.16, 0.05, 0.03, (0, 0.06, 0.045), svart(), (25, 0, 0), 0.004)
    bild(0.13, 0.028, (0, 0.036, 0.067), mat("Siffror", "#7dffb0", 0.4, glod=1.5), (25, 0, 0))
    for r in range(4):
        for k in range(5):
            m = mat("Rod tangent", "#b8402f", 0.5) if k == 4 and r == 0 else mat("Morka tangenter", "#4a4d52", 0.6) if k > 2 else mat("Tangenter", "#e4ddc8", 0.6)
            lada(0.026, 0.022, 0.012, (-0.068 + k * 0.034, -0.1 + r * 0.032, 0.036 + r * 0.0017), m, (3, 0, 0), 0.003)
    rund(0.028, 0.07, (-0.035, 0.115, 0.08), vit(), (0, 90, 0))
    lada(0.065, 0.003, 0.11, (0, 0.09, 0.07), vit(), (-15, 0, 0), 0)


def snurra():
    """Ett kortställ att snurra på, som en Rolodex."""
    f = farg("#26282c", 0.45)
    lada(0.17, 0.15, 0.015, (0, 0, 0), f)
    for s in (-1, 1):
        lada(0.008, 0.03, 0.115, (s * 0.07, 0, 0.01), stal(), fas=0.002)
        rund(0.02, 0.018, (s * 0.079 - 0.009, 0, 0.115), svart(), (0, 90, 0), 16)
    rund(0.02, 0.13, (-0.065, 0, 0.115), svart(), (0, 90, 0), 16)
    flik = ["#c94f3d", "#e0a83a", "#4f8a5b", "#3f6fa3"]
    for i in range(34):                                   # korten sitter tätt, med en öppning där man läser
        a = 28 + i * 304 / 33
        v = math.radians(a)
        y, z = -math.sin(v), math.cos(v)
        lada(0.105, 0.0012, 0.07, (0, y * 0.022, 0.115 + z * 0.022), mat("Kort", "#f1ead8", 0.8), (a, 0, 0), 0)
        if i % 4 == 1:
            c = flik[i // 4 % 4]
            lada(0.022, 0.0016, 0.012, (-0.036 + (i // 4 % 4) * 0.024, y * 0.092, 0.115 + z * 0.092), mat("Flik " + c, c, 0.7), (a, 0, 0), 0)


def bokhylla():
    f, slump = farg("#8a6446", 0.6), random.Random(4)
    B, H, D = 2.0, 2.2, 0.36
    for s in (-1, 0, 1):
        lada(0.03, D, H, (s * (B - 0.03) / 2, 0, 0), f)
    lada(B, 0.015, H, (0, D / 2 - 0.008, 0), morktra(), fas=0)
    plan = [0.06 + i * 0.42 for i in range(5)]
    for z in plan + [H - 0.03]:
        lada(B - 0.03, D - 0.02, 0.03, (0, 0, z), f, fas=0.003)
    farger = ["#20242b", "#20242b", "#2f4a73", "#7b2d2a", "#3d5a42", "#8b8478", "#b98a2f"]
    for z in plan:
        for sida in (-1, 1):
            x, slut = sida * 0.5 - 0.46, sida * 0.5 + 0.46
            while x < slut - 0.08:
                b = slump.choice([0.05, 0.075, 0.075])
                if slump.random() < 0.09:
                    x += slump.uniform(0.06, 0.16)
                    continue
                if x + b > slut:
                    break
                c, h, y = slump.choice(farger), slump.uniform(0.3, 0.32), slump.uniform(-0.03, 0)
                lada(b - 0.004, 0.27, h, (x + b / 2, y, z + 0.03), mat("Parm " + c, c, 0.75), fas=0)
                lada(b * 0.7, 0.002, 0.1, (x + b / 2, y - 0.136, z + 0.18), vit(), fas=0)
                rund(0.011, 0.002, (x + b / 2, y - 0.135, z + 0.08), stal(), (90, 0, 0), 8)
                x += b


def omslag(x, y, z, rot, nr):
    """Påhittade skivomslag av enkla former, inga riktiga."""
    par = [("#d9792b", "#f3e3b8"), ("#27556b", "#e8b13a"), ("#7a2f4a", "#efc9c0"), ("#3f6b3b", "#f0e6c8"), ("#26262b", "#d2452f"), ("#e6d8b0", "#2c6e73")]
    a, b = par[nr % 6]
    m = Matrix.LocRotScale(Vector((x, y, z)), Euler([math.radians(r) for r in rot]), None)
    p = lambda v: tuple(m @ Vector(v))
    lada(0.31, 0.006, 0.31, p((0, 0, 0)), mat("Omslag " + a, a, 0.6), rot, 0)
    k = mat("Omslag " + b, b, 0.6)
    if nr % 3 == 0:
        for i, r in enumerate((0.11, 0.075, 0.04)):
            rund(r, 0.002 + i * 0.001, p((0, -0.003, 0.155)), k if i % 2 == 0 else mat("Omslag " + a, a, 0.6), (rot[0] + 90, rot[1], rot[2]), 24)
    elif nr % 3 == 1:
        for i in range(4):
            lada(0.31, 0.002, 0.025, p((0, -0.004, 0.05 + i * 0.05)), k, rot, 0)
    else:
        rund(0.07, 0.002, p((0.05, -0.003, 0.2)), k, (rot[0] + 90, rot[1], rot[2]), 24)
        lada(0.31, 0.002, 0.07, p((0, -0.004, 0.03)), k, rot, 0)


def lp_bank():
    f, slump = farg("#8a6446", 0.6), random.Random(7)
    B, D = 2.4, 0.5
    lada(B, D, 0.04, (0, 0, 0.76), f)
    lada(B, D, 0.05, (0, 0, 0.3), f)
    for i in range(4):
        lada(0.04, D - 0.02, 0.76, (-1.18 + i * 2.36 / 3, 0, 0), f)
    lada(B, 0.015, 0.7, (0, D / 2 - 0.01, 0.04), morktra(), fas=0)
    farger = ["#d9792b", "#27556b", "#7a2f4a", "#3f6b3b", "#26262b", "#e6d8b0", "#b9b2a2", "#8c3b2a"]
    for i in range(3):
        x0 = -1.15 + i * 2.36 / 3
        x = x0
        while x < x0 + 0.66:
            t = slump.uniform(0.006, 0.02)
            c = slump.choice(farger)
            lada(t, 0.31, 0.31, (x + t / 2, -0.06 + slump.uniform(-0.01, 0.01), 0.36), mat("Rygg " + c, c, 0.7), fas=0)
            x += t + 0.002
    for i, x in enumerate((-0.95, -0.6)):          # omslag på bänken
        omslag(x, 0.1, 0.8, (-14, 0, 0), i)
    for i in range(5):                              # en trave som ligger ner
        omslag(-0.15 + slump.uniform(-0.02, 0.02), 0.12, 0.806 + i * 0.007, (-90, 0, slump.uniform(-9, 9)), i + 2)
    rund(0.15, 0.004, (0.3, -0.02, 0.8), mat("Vinyl", "#101012", 0.2), n=32)
    rund(0.05, 0.006, (0.3, -0.02, 0.8), mat("Etikett", "#d2452f", 0.6), n=20)


def lp_rengorare():
    lada(0.42, 0.36, 0.13, (0, 0, 0.012), farg("#2b2d31", 0.5), fas=0.01)
    for x in (-0.17, 0.17):
        for y in (-0.14, 0.14):
            rund(0.018, 0.014, (x, y, 0), svart(), n=10)
    rund(0.145, 0.015, (-0.04, 0, 0.142), stal(), n=32)
    rund(0.15, 0.004, (-0.04, 0, 0.157), mat("Vinyl", "#101012", 0.2), n=32)
    rund(0.05, 0.005, (-0.04, 0, 0.157), mat("Etikett", "#d2452f", 0.6), n=20)
    rund(0.004, 0.02, (-0.04, 0, 0.157), stal(), n=8)
    rund(0.02, 0.08, (0.17, 0.12, 0.142), stal())                              # arm med sammetsborste
    lada(0.02, 0.24, 0.018, (0.06, 0.055, 0.205), stal(), (0, 0, -62), 0.003)
    lada(0.12, 0.03, 0.042, (-0.04, 0.0, 0.163), mat("Sammet", "#8c1f2b", 1), (0, 0, 28), 0.004)
    for i, c in enumerate(("#c0392b", "#d8d4c8")):
        rund(0.014, 0.012, (0.13 + i * 0.045, -0.13, 0.142), mat("Knapp " + c, c, 0.5), n=12)
    rund(0.03, 0.13, (0.27, -0.05, 0), mat("Flaska", "#6fa8c9", 0.2), n=14)
    rund(0.012, 0.035, (0.27, -0.05, 0.13), vit(), n=10)


def ram(b, h, m, t=0.05):
    for s in (-1, 1):
        lada(t, 0.035, h, (s * (b - t) / 2, 0, 0), m)
        lada(b - 2 * t, 0.035, t, (0, 0, 0 if s < 0 else h - t), m)
    lada(b - t, 0.01, h - t, (0, 0.01, t / 2), morktra(), fas=0)


def tavla():
    ram(1.0, 0.75, farg("#6b4a2e", 0.45))
    lada(0.9, 0.004, 0.65, (0, 0.002, 0.05), vit(), fas=0)
    bild(0.76, 0.51, (0, -0.002, 0.375), mat("Bild", "#7f95a3", 0.7))


def fotokollage():
    ram(1.4, 1.0, farg("#22242a", 0.4), 0.04)
    lada(1.32, 0.004, 0.92, (0, 0.002, 0.04), vit(), fas=0)
    slump = random.Random(2)
    c = ["#8fa7b3", "#b98f6a", "#6f8a63", "#a96d5c", "#c9b27a", "#6c7393", "#9b9b94", "#b7838f"]
    for i in range(12):
        x, z, v = -0.48 + i % 4 * 0.32, 0.22 + i // 4 * 0.28, slump.uniform(-5, 5)
        lada(0.29, 0.003, 0.235, (x, -0.002 - i * 0.0004, z - 0.1175), mat("Fotokant", "#f7f5ef", 0.5), (0, v, 0), 0)
        bild(0.25, 0.19, (x, -0.0065 - i * 0.0004, z), mat(f"Bild {i + 1}", c[i % 8], 0.6), (0, v, 0))


def sko_med_kaffe():
    lader, sula = farg("#6b4327", 0.45), mat("Sula", "#2a2320", 0.8)

    def snitt(z, bredd, langd, fram, n=20):
        """Skoform uppifrån: smal häl och bredare tå. fram flyttar tån bakåt."""
        ut = []
        for i in range(n):
            a = 2 * math.pi * i / n
            y = math.sin(a)
            w = bredd * (1.0 + 0.18 * -y) * (0.82 if y > 0.3 else 1)
            ut.append((math.cos(a) * w, y * langd / 2 + (fram if y < 0 else 0) * -y, z))
        return ut
    ringar([snitt(0, 0.045, 0.3, 0), snitt(0.022, 0.048, 0.305, 0)], sula)
    lada(0.07, 0.07, 0.012, (0, 0.105, 0), sula)
    ringar([snitt(0.022, 0.045, 0.298, 0), snitt(0.055, 0.046, 0.295, 0.01), snitt(0.075, 0.041, 0.28, 0.07),
            snitt(0.092, 0.036, 0.262, 0.125), snitt(0.115, 0.034, 0.255, 0.15)], lader, lock=False)
    ringar([snitt(0.1, 0.0345, 0.25, 0.145), snitt(0.101, 0.001, 0.01, 0)], mat("Kaffe", "#2b1509", 0.08), lock=False)
    for i in range(3):
        lada(0.055, 0.007, 0.004, (0, -0.012 - i * 0.02, 0.1 - i * 0.008), vit(), (24, 0, 0), 0)
    k = mat("Kaffe", "#2b1509", 0.08)
    rund(0.085, 0.002, (0.13, -0.07, 0), k, n=18)
    rund(0.045, 0.0024, (0.2, -0.0, 0), k, n=14)
    rund(0.016, 0.002, (0.07, -0.19, 0), k, n=10)
    kopp = mat("Kopp", "#e9e6de", 0.3)                                        # muggen ligger ner
    ringar([[(math.cos(a) * r, math.sin(a) * r, z) for a in [2 * math.pi * i / 18 for i in range(18)]]
            for r, z in ((0.001, 0), (0.036, 0), (0.04, 0.09), (0.035, 0.09), (0.032, 0.008), (0.001, 0.008))],
           kopp, (0.25, 0.06, 0.04), (90, 0, 40), lock=False)
    lada(0.012, 0.05, 0.012, (0.272, 0.033, 0.083), kopp, (0, 0, 40), 0.003)


def kokvra():
    f, skiva = farg("#d9d5c7", 0.6), mat("Bankskiva", "#6f6257", 0.4)
    B, D = 1.8, 0.62
    lada(B, D - 0.06, 0.1, (0, 0.03, 0), svart())
    lada(B, D - 0.02, 0.76, (0, 0.01, 0.1), f)
    lada(B + 0.02, D, 0.04, (0, 0, 0.86), skiva)
    for i in range(3):
        lada(0.58, 0.015, 0.7, (-0.6 + i * 0.6, -0.305, 0.13), mat("Lucka", "#c9c4b3", 0.6))
        lada(0.12, 0.015, 0.012, (-0.6 + i * 0.6, -0.32, 0.76), stal(), fas=0)
    lada(B, 0.015, 0.5, (0, 0.3, 0.9), mat("Kakel", "#cfdcd8", 0.2), fas=0)
    lada(B, 0.33, 0.6, (0, 0.145, 1.5), f)
    for i in range(3):
        lada(0.58, 0.015, 0.56, (-0.6 + i * 0.6, -0.025, 1.52), mat("Lucka", "#c9c4b3", 0.6))
    lada(0.5, 0.4, 0.006, (-0.55, -0.01, 0.9), stal(), fas=0)                   # diskho
    lada(0.4, 0.3, 0.004, (-0.55, -0.03, 0.905), mat("Ho", "#55585c", 0.4, 1), fas=0)
    rund(0.014, 0.22, (-0.55, 0.2, 0.9), stal())
    lada(0.022, 0.18, 0.02, (-0.55, 0.12, 1.11), stal())
    lada(0.2, 0.2, 0.04, (0.7, 0.12, 0.9), svart())                             # kaffebryggare
    lada(0.2, 0.08, 0.3, (0.7, 0.2, 0.9), svart())
    lada(0.2, 0.2, 0.07, (0.7, 0.12, 1.17), svart())
    rund(0.06, 0.11, (0.7, 0.09, 0.94), mat("Kaffe", "#2b1509", 0.08), r2=0.05)
    lada(0.4, 0.26, 0.018, (0.1, -0.1, 0.9), tra())                              # bröd och messmör
    lada(0.12, 0.24, 0.1, (0.0, -0.1, 0.918), mat("Brod", "#b5793c", 0.9), fas=0.03)
    for i in range(2):
        lada(0.11, 0.1, 0.014, (0.13, -0.16 + i * 0.12, 0.918), mat("Brodskiva", "#e3c48f", 0.9))
        lada(0.095, 0.085, 0.005, (0.13, -0.16 + i * 0.12, 0.932), mat("Messmor", "#a8683a", 0.5), fas=0)
    rund(0.05, 0.05, (0.36, -0.05, 0.9), mat("Burk", "#e0a83a", 0.5), r2=0.055)
    rund(0.047, 0.002, (0.36, -0.05, 0.95), mat("Messmor", "#a8683a", 0.5))
    lada(0.02, 0.2, 0.004, (0.25, -0.1, 0.918), stal(), (0, 0, 12), 0)


def kontorsvagg():
    f = farg("#e4e0d6", 0.9)
    B, H, T = 3.0, 2.7, 0.12
    lada(B, T, 1.0, (0, 0, 0), f, fas=0)
    lada(B, T, 0.6, (0, 0, 2.1), f, fas=0)
    for s in (-1, 1):
        lada(0.2, T, 1.1, (s * 1.4, 0, 1.0), f, fas=0)
        lada(0.05, T + 0.03, 1.1, (s * 1.275, 0, 1.0), tra())
        lada(B, 0.02, 0.1, (0, s * 0.07, 0), vit())
    for z in (1.0, 2.05):
        lada(2.5, T + 0.03, 0.05, (0, 0, z), tra())
    lada(0.04, T, 1.0, (0, 0, 1.05), tra())
    lada(2.5, 0.01, 1.0, (0, 0, 1.05), mat("Glas", "#bcd0d6", 0.05, alpha=0.25), fas=0)


def kontorsdorr():
    f = farg("#e4e0d6", 0.9)
    B, H, T = 1.4, 2.7, 0.12
    lada(B, T, 0.6, (0, 0, 2.1), f, fas=0)
    for s in (-1, 1):
        lada(0.2, T, 2.1, (s * 0.6, 0, 0), f, fas=0)
        lada(0.05, T + 0.03, 2.1, (s * 0.5, 0, 0), tra())
        lada(0.2, 0.02, 0.1, (s * 0.6, 0.07, 0), vit())
        lada(0.2, 0.02, 0.1, (s * 0.6, -0.07, 0), vit())
    lada(0.95, T + 0.03, 0.05, (0, 0, 2.05), tra())
    lada(0.04, 0.92, 2.06, (0.45, 0.5, 0.01), morktra())                          # dörren står öppen
    lada(0.05, 0.5, 0.6, (0.45, 0.5, 1.25), mat("Glas", "#bcd0d6", 0.05, alpha=0.25), fas=0)
    for s in (-1, 1):
        rund(0.01, 0.1, (0.45 + s * 0.05, 0.86, 1.02), stal(), (90, 0, 0), 10)


def golvlist():
    f = farg("#efece4", 0.6)
    lada(3.0, 0.02, 0.12, (0, 0, 0), f, fas=0)
    lada(3.0, 0.03, 0.02, (0, 0, 0.0), f, fas=0)
    lada(3.0, 0.028, 0.012, (0, 0, 0.1), f, fas=0.003)


# ------------------------------------------- staden, efter Dans layout i Blender

def fonster(b, h, x0, y, z0, kol, rad, m, rot=0):
    """Rader av fönster på en fasad. y är fasadens avstånd från mitten."""
    for r in range(rad):
        for k in range(kol):
            v = Matrix.Rotation(math.radians(rot), 3, "Z") @ Vector((x0 + k * b * 2, -y, 0))
            lada(b, 0.12, h, (v.x, v.y, z0 + r * h * 2), m, (0, 0, rot), 0)


def kulle_med_hoghus():
    gras, f = mat("Gras", "#5f7a45", 1), farg("#b9ab98", 0.85)
    n, lager = 36, 8
    slump = random.Random(3)
    knol = [slump.uniform(0.96, 1.04) for _ in range(n)]
    snitt = []
    for i in range(lager + 1):
        v = i / lager * math.pi / 2 * 0.86
        r, z = 20 * math.cos(v), 7.6 * math.sin(v)
        snitt.append([(r * knol[k] * math.cos(2 * math.pi * k / n), r * knol[k] * math.sin(2 * math.pi * k / n), z) for k in range(n)])
    ringar(snitt, gras)
    lada(14, 11, 26, (0, 0, 6.6), f, fas=0.1)
    lada(14.6, 11.6, 0.8, (0, 0, 32.6), mat("Betong", "#8a857d", 0.9), fas=0.05)
    lada(4, 4, 3, (-2.5, 1, 33.4), mat("Betong", "#8a857d", 0.9), fas=0.05)
    rund(0.08, 6, (3, 1, 33.4), svart(), n=8)
    glas = mat("Fonster", "#3d5566", 0.15)
    for rot, y, kol, x0 in ((0, 5.5, 5, -5.2), (180, 5.5, 5, -5.2), (90, 7, 4, -3.9), (270, 7, 4, -3.9)):
        fonster(1.3, 1.4, x0, y, 9.6, kol, 8, glas, rot)


def torn():
    f, band = farg("#a7a39b", 0.8), mat("Betong", "#8a857d", 0.9)
    lada(9, 9, 1.2, (0, 0, 0), band, fas=0.08)
    lada(7, 7, 34, (0, 0, 1.2), f, fas=0.15)
    glas = mat("Fonster", "#3d5566", 0.15)
    for rot in (0, 90, 180, 270):
        for x in (-2, 0, 2):
            v = Matrix.Rotation(math.radians(rot), 3, "Z") @ Vector((x, -3.5, 0))
            lada(0.9, 0.12, 28, (v.x, v.y, 4.5), glas, (0, 0, rot), 0)
        for z in range(6):
            v = Matrix.Rotation(math.radians(rot), 3, "Z") @ Vector((0, -3.55, 0))
            lada(7, 0.18, 0.35, (v.x, v.y, 8 + z * 4.4), band, (0, 0, rot), 0)
    lada(8.2, 8.2, 1, (0, 0, 35.2), band, fas=0.08)
    rund(2.6, 3, (0, 0, 36.2), glas, n=20)
    rund(3, 0.5, (0, 0, 39.2), band, n=20)
    rund(0.12, 6, (0, 0, 39.7), svart(), n=8)
    rund(0.25, 0.4, (0, 0, 45.7), mat("Varningsljus", "#ff3b2f", 0.4, glod=3), n=10)


def portal():
    f, band = farg("#b5a48c", 0.9), mat("Sockel", "#8a7c69", 0.9)
    for s in (-1, 1):
        lada(1.9, 1.7, 0.7, (s * 4.1, 0, 0), band, fas=0.05)
        lada(1.5, 1.3, 5.4, (s * 4.1, 0, 0.7), f, fas=0.05)
        lada(1.8, 1.6, 0.35, (s * 4.1, 0, 5.75), band, fas=0.05)
        rund(0.22, 0.5, (s * 4.1, -0.75, 4.3), mat("Lampglas", "#ffe2a8", 0.5, glod=2), n=12)
    lada(10.4, 1.5, 1.3, (0, 0, 6.1), f, fas=0.05)
    lada(10.9, 1.8, 0.35, (0, 0, 7.4), band, fas=0.05)
    bild(6, 0.9, (0, -0.77, 6.75), mat("Bild", "#4b4238", 0.8))


def svep(punkter, m, n=14, steg=6):
    """En kropp längs en kurva. punkter är [x, y, z, radie], kurvan går mjukt genom dem. Ger mittpunkterna."""
    p = [Vector(q[:3]) for q in punkter]
    r = [q[3] for q in punkter]
    mitt, radier = [], []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for k in range(steg):
            t = k / steg
            mitt.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            radier.append(r[i] + (r[i + 1] - r[i]) * t)
    mitt.append(p[-1])
    radier.append(r[-1])
    rakt_upp = abs((mitt[1] - mitt[0]).normalized().z) > 0.9
    upp, snitt = Vector((0, 1, 0) if rakt_upp else (0, 0, 1)), []
    for i, (q, rad) in enumerate(zip(mitt, radier)):
        fram = (mitt[min(i + 1, len(mitt) - 1)] - mitt[max(i - 1, 0)]).normalized()
        upp = (upp - fram * upp.dot(fram)).normalized()   # följer med kurvan utan att vrida sig
        sida = upp.cross(fram)   # så att ytan vänds utåt
        snitt.append([tuple(q + rad * (math.cos(v) * sida + math.sin(v) * upp)) for v in (2 * math.pi * k / n for k in range(n))])
    ringar(snitt, m)
    return mitt


def sjoormen():
    """En fontän efter Axel Ebbes Sjöormen i Trelleborg: kroppen är bassängens kant och huvudet sprutar vatten."""
    f = farg("#6d705a", 0.5)
    f.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.35
    vatten = mat("Vatten", "#4f8a94", 0.06, alpha=0.72)
    strale = mat("Vattenstrale", "#dff3f7", 0.2, alpha=0.5)
    P = []
    for g in range(0, 401, 10):                              # bassängens kant, ett varv och lite till
        v, t = math.radians(g), min(1, g / 40)
        r = 5.25 - 0.65 * t * t * (3 - 2 * t)
        tjock = 0.06 + 0.38 * min(1, g / 60)
        P.append((r * math.cos(v), r * math.sin(v), 0.2 + 0.13 * math.sin(math.radians(g * 4.5)) ** 2, tjock))
    for g, r, z in ((425, 3.9, 0.5), (450, 2.9, 0.62), (480, 2.05, 0.4), (510, 1.6, 0.35), (540, 1.5, 0.4), (580, 1.45, 0.42), (620, 1.4, 0.5), (660, 1.3, 0.62),
                    (700, 1.15, 0.85), (740, 1.0, 1.12), (780, 0.88, 1.3), (820, 0.78, 1.42), (860, 0.66, 1.55), (900, 0.5, 1.75)):
        v = math.radians(g)
        P.append((r * math.cos(v), r * math.sin(v), z, 0.46 - 0.1 * max(0, g - 560) / 340))
    P += [(-0.28, -0.12, 2.1, 0.33), (0.0, -0.02, 2.5, 0.3), (0.12, 0.05, 2.9, 0.27), (0.06, 0.0, 3.2, 0.25), (0.0, -0.06, 3.38, 0.26)]
    mitt = svep(P, f)
    # ryggens taggar, bara där ryggen vetter uppåt
    for i in range(60, len(mitt) - 40, 5):
        d = (mitt[i + 1] - mitt[i - 1]).normalized()
        nat([(-0.2, -0.03, 0), (0.2, -0.03, 0), (0.2, 0.03, 0), (-0.2, 0.03, 0), (-0.17, 0, 0.17)],
            [(3, 2, 1, 0), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], f, tuple(mitt[i] + Vector((0, 0, 0.37))), (0, 0, math.degrees(math.atan2(d.y, d.x))))
    # huvudet: två käkar som gapar uppåt
    bas = Vector((0, -0.06, 3.32))
    for tecken, langd in ((1, 1.0), (-1, 0.82)):
        lut = Matrix.Rotation(math.radians(tecken * 19), 3, "Y") @ Matrix.Rotation(math.radians(12), 3, "X")
        snitt = []
        for t, b_, h in ((0, 0.25, 0.15), (0.18, 0.3, 0.17), (0.4, 0.25, 0.13), (0.7, 0.17, 0.09), (0.92, 0.12, 0.07), (1, 0.05, 0.03)):
            mitten = lut @ Vector((tecken * 0.08, 0, t * langd)) + bas
            snitt.append([tuple(mitten + lut @ Vector((h * math.cos(v), b_ * math.sin(v), 0))) for v in (2 * math.pi * k / 12 for k in range(12))])
        ringar(snitt, f)
        for k in range(5):                                   # tänder längs käkarnas kanter
            for sida in (-1, 1):
                q = lut @ Vector((tecken * 0.035, sida * (0.17 - k * 0.02), 0.34 + k * 0.1) if langd == 1 else (tecken * 0.035, sida * (0.17 - k * 0.02), 0.28 + k * 0.085)) + bas
                rund(0.022, 0.09, tuple(q), mat("Tander", "#c9c4a8", 0.5), (0, -tecken * 70, 0), 6, 0.003)
    for sida in (-1, 1):
        rund(0.05, 0.04, (0.2, sida * 0.24 - 0.09, 3.52), mat("Ogon", "#d9b24a", 0.3), (sida * 90, 0, 0), 12, 0.03)
    # fenor som hänger som ett skynke från halsen ner mot kroppen
    for sida in (-1, 1):
        horn, ytor, rader, kol = [], [], 10, 12
        for r in range(rader + 1):
            t = r / rader
            for k in range(kol + 1):
                u = k / kol
                bredd = 0.12 + 1.15 * t ** 1.3
                veck = 0.13 * t * math.sin(u * 15)
                horn.append((0.05 - 0.25 * t + veck, sida * (0.1 + u * bredd) - 0.05, 3.25 - 2.05 * t + 0.42 * u * u * t))
        for r in range(rader):
            for k in range(kol):
                a = r * (kol + 1) + k
                ytor.append((a, a + 1, a + kol + 2, a + kol + 1))
        n = len(horn)
        nat(horn + [(x - 0.03, y, z) for x, y, z in horn], ytor + [tuple(n + i for i in reversed(y)) for y in ytor], f, slat=True)
    rund(4.65, 0.06, (0, 0, 0), mat("Bassangbotten", "#5c7274", 0.9), n=48)
    rund(4.6, 0.02, (0, 0, 0.34), vatten, n=48)
    slump = random.Random(9)
    for i in range(9):                                       # strålarna går upp ur gapet och faller i bassängen
        v = 2 * math.pi * i / 9 + slump.uniform(-0.2, 0.2)
        ut, topp = slump.uniform(1.3, 3.1), slump.uniform(0.7, 1.2)
        q = []
        for k in range(9):
            t = k / 8
            # från gapet (z 3.9) upp till toppen och ner till ytan
            s1 = t / 0.3 - 1
            z = 3.9 + topp * (1 - s1 * s1) if t < 0.3 else 3.9 + topp - (3.55 + topp) * ((t - 0.3) / 0.7) ** 2
            q.append((ut * t * math.cos(v), ut * t * math.sin(v) - 0.1, z, 0.012 + 0.014 * t))
        svep(q, strale, 6, 2)
        rund(0.11, 0.012, (q[-1][0], q[-1][1], 0.358), strale, n=12, r2=0.1)


# hinder: None = hela lådan, [] = går att gå igenom, annars [bredd, höjd, djup, x, y, z] i motorns axlar
def text(t, h, plats, m, rot=(90, 0, 0), tjock=0.004):
    """Upphöjd text, centrerad. Står upp mot -Y från början."""
    c = bpy.data.curves.new("t", "FONT")
    c.body, c.size, c.extrude, c.align_x, c.align_y, c.resolution_u = t, h, tjock, "CENTER", "CENTER", 2
    c.materials.append(m)
    o = bpy.data.objects.new("t", c)
    bpy.context.scene.collection.objects.link(o)
    o.matrix_world = Matrix.LocRotScale(Vector(plats), Euler([math.radians(r) for r in rot]), None)
    delar.append(o)


def kartong(b, d, h, plats, rot=0):
    x, y, z = plats
    lada(b, d, h, plats, mat("Kartong", "#b58d5e", 0.9), (0, 0, rot), 0.004)
    lada(b + 0.003, 0.05, 0.004, (x, y, z + h), mat("Tejp", "#d9c08c", 0.4), (0, 0, rot), 0)


def pall(x, y, z):
    t = mat("Pallvirke", "#c19a66", 0.85)
    for i in range(5):
        lada(1.2, 0.12, 0.022, (x, y - 0.34 + i * 0.17, z + 0.122), t)
    for i in (-1, 0, 1):
        lada(0.1, 0.8, 0.022, (x + i * 0.54, y, z + 0.1), t)
        lada(0.1, 0.8, 0.022, (x + i * 0.54, y, z), t)
        for j in (-1, 0, 1):
            lada(0.1, 0.12, 0.078, (x + i * 0.54, y + j * 0.34, z + 0.022), t)


def lagerhylla():
    bla, orange = mat("Stolpe", "#2d5f9a", 0.5, 0.3), farg("#e0701f", 0.5)
    for x in (-1.45, 1.45):
        for y in (-0.45, 0.45):
            lada(0.09, 0.07, 3.6, (x, y, 0), bla)
        for k in range(5):
            lada(0.03, 1.08, 0.03, (x, 0, 0.35 + k * 0.66), bla, (32 * (-1) ** k, 0, 0))
    slump = random.Random(4)
    for z in (1.25, 2.5):
        for y in (-0.45, 0.45):
            lada(2.82, 0.05, 0.12, (0, y, z - 0.12), orange)
        for i in range(9):
            lada(0.27, 0.98, 0.015, (-1.2 + i * 0.3, 0, z), mat("Hyllplan", "#a9a59b", 0.8), fas=0)
    for hyll, z in enumerate((0, 1.265, 2.515)):
        for x in (-0.7, 0.7):
            pall(x, 0, z)
            if slump.random() < 0.8:
                kartong(0.52, 0.6, 0.45, (x - 0.28, 0, z + 0.144), slump.uniform(-4, 4))
                kartong(0.45, 0.5, 0.32 if hyll else 0.5, (x + 0.28, 0.04, z + 0.144), slump.uniform(-6, 6))
                if hyll != 1:
                    kartong(0.36, 0.4, 0.24, (x - 0.24, 0, z + 0.6), slump.uniform(-15, 15))


def lastpall():
    pall(0, 0, 0)
    for x, y, h in ((-0.3, 0, 0.5), (0.3, 0.02, 0.44)):
        kartong(0.56, 0.72, h, (x, y, 0.144), 2 if x > 0 else -1)
    kartong(0.5, 0.5, 0.36, (-0.22, 0.05, 0.65), 8)


def roswell_monter():
    """En museimonter om Roswell 1947: ett litet tefat som har störtat i öknen och en utomjording bredvid."""
    tra_ = farg("#3a2c26", 0.45)
    lada(1.3, 0.8, 0.1, (0, 0, 0), tra_, fas=0.01)
    lada(1.2, 0.7, 0.75, (0, 0, 0.1), tra_, fas=0.01)
    lada(1.3, 0.8, 0.05, (0, 0, 0.85), tra_, fas=0.01)
    ram_ = mat("Massing", "#b08d3e", 0.3, 1)
    for x in (-0.61, 0.61):
        for y in (-0.36, 0.36):
            lada(0.025, 0.025, 0.75, (x, y, 0.9), ram_, fas=0)
    for y in (-0.36, 0.36):
        lada(1.245, 0.025, 0.025, (0, y, 1.65), ram_, fas=0)
    for x in (-0.61, 0.61):
        lada(0.025, 0.72, 0.025, (x, 0, 1.65), ram_, fas=0)
    glas = mat("Glas", "#9fc0c8", 1, alpha=0.08)   # bara på sidorna, annars blänker lamporna bort innehållet
    for x in (-0.61, 0.61):
        lada(0.006, 0.7, 0.75, (x, 0, 0.9), glas, fas=0)
    # öknen
    slump, n, sand = random.Random(47), 14, mat("Oken", "#c98f5a", 0.95)
    hojd = lambda x, y: 0.05 + 0.025 * math.sin(x * 7 + 1) + 0.02 * math.cos(y * 9) - 0.05 * math.exp(-((x - 0.12) ** 2 + y * y) * 30)
    horn = [(x, y, hojd(x, y)) for y in (-0.35 + 0.7 * j / n for j in range(n + 1)) for x in (-0.6 + 1.2 * i / n for i in range(n + 1))]
    nat(horn, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], sand, (0, 0, 0.9), slat=True)
    for _ in range(9):
        x, y = slump.uniform(-0.55, 0.55), slump.uniform(0.05, 0.3)
        rund(slump.uniform(0.015, 0.04), slump.uniform(0.02, 0.05), (x, y, 0.89 + hojd(x, y)), mat("Klippa", "#96603c", 0.95), n=6, r2=0.012)
    for x, y, h in ((-0.48, 0.18, 0.22), (0.5, 0.22, 0.17)):   # kaktusar
        k = mat("Kaktus", "#4f7a45", 0.8)
        svep([[x, y, 0.93, 0.022], [x, y, 0.93 + h * 0.6, 0.024], [x, y, 0.93 + h, 0.012]], k, 8, 2)
        for s in (-1, 1):
            svep([[x, y, 0.96 + h * 0.3, 0.013], [x + s * 0.05, y, 0.96 + h * 0.32, 0.014], [x + s * 0.055, y, 0.96 + h * 0.65, 0.008]], k, 8, 2)
    # tefatet, på sned i kratern
    sk, lut = mat("Tefat", "#b9bfc4", 0.25, 0.9), (0, 24, 12)
    m_ = Matrix.LocRotScale(Vector((0.14, 0.02, 1.03)), Euler([math.radians(v) for v in lut]), None)
    ringar([[tuple(m_ @ Vector((r * math.cos(v), r * math.sin(v), z))) for v in (2 * math.pi * k / 28 for k in range(28))]
            for r, z in ((0.05, -0.05), (0.14, -0.035), (0.25, 0), (0.245, 0.012), (0.13, 0.04), (0.1, 0.05))], sk)
    ringar([[tuple(m_ @ Vector((r * math.cos(v), r * math.sin(v), z))) for v in (2 * math.pi * k / 20 for k in range(20))]
            for r, z in ((0.095, 0.045), (0.088, 0.08), (0.06, 0.11), (0.015, 0.125))], mat("Kupol", "#58b892", 0.15, glod=0.4))
    for k in range(10):
        v = 2 * math.pi * k / 10
        rund(0.012, 0.01, tuple(m_ @ Vector((0.19 * math.cos(v), 0.19 * math.sin(v), 0.02))), mat("Tefatslampa", "#ffd860", 0.4, glod=3), lut, 8)
    # utomjordingen
    gra = mat("Utomjording", "#9fb39a", 0.6)
    x, y, z = -0.24, -0.12, 0.925
    svep([[x, y, z + 0.12, 0.022], [x, y, z + 0.17, 0.034], [x, y, z + 0.235, 0.028], [x, y, z + 0.26, 0.012]], gra, 10, 3)
    for s in (-1, 1):
        svep([[x + s * 0.016, y, z + 0.13, 0.014], [x + s * 0.02, y - 0.004, z + 0.06, 0.011], [x + s * 0.022, y - 0.012, z, 0.012]], gra, 8, 2)
        svep([[x + s * 0.03, y, z + 0.225, 0.011], [x + s * 0.06, y - 0.01, z + 0.17, 0.008], [x + s * (0.075 if s < 0 else 0.1), y - 0.03, z + (0.1 if s < 0 else 0.24), 0.008]], gra, 8, 2)
    ringar([[(x + b * math.cos(v), y + 0.85 * b * math.sin(v), z + h) for v in (2 * math.pi * k / 14 for k in range(14))]
            for b, h in ((0.012, 0.25), (0.035, 0.28), (0.056, 0.33), (0.058, 0.36), (0.042, 0.39), (0.015, 0.405))], gra)
    for s in (-1, 1):
        nat([(0, 0, -0.022), (0.013, -0.004, 0), (0, 0, 0.022), (-0.013, -0.004, 0), (0, -0.01, 0)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], mat("Oga", "#0c0d10", 0.1), (x + s * 0.024, y - 0.047, z + 0.325), (0, s * 28, 0))
    # skylten på framsidan
    lada(0.8, 0.012, 0.3, (0, -0.356, 0.36), ram_, fas=0.003)
    text("ROSWELL", 0.13, (0, -0.366, 0.54), mat("Skylttext", "#241a14", 0.7))
    text("NEW MEXICO  1947", 0.052, (0, -0.366, 0.43), mat("Skylttext", "#241a14", 0.7))


def talarstol():
    t, mork = farg("#7a4f2e", 0.45), mat("Morkt tra", *MORKTRA)
    lada(0.72, 0.56, 0.08, (0, 0, 0), mork, fas=0.012)
    ringar([[(-b, -0.2, z), (b, -0.2, z), (b, 0.2, z), (-b, 0.2, z)] for b, z in ((0.26, 0.08), (0.22, 0.3), (0.24, 0.8), (0.3, 1.02))], t)
    delar[-1].data.polygons.foreach_set("use_smooth", [False] * len(delar[-1].data.polygons))
    lada(0.7, 0.52, 0.035, (0, 0, 1.07), t, (-17, 0, 0), 0.008)
    lada(0.7, 0.025, 0.05, (0, 0.255, 1.01), mork, (-17, 0, 0), 0.005)
    nat([(-0.2, -0.14, 0), (0, -0.14, 0.012), (0.2, -0.14, 0), (0.2, 0.14, 0), (0, 0.14, 0.012), (-0.2, 0.14, 0)], [(0, 1, 4, 5), (1, 2, 3, 4)], mat("Papper", "#f1ecdd", 0.9), (0, 0.01, 1.109), (-17, 0, 0))
    # mikrofon på svanhals och en liten högtalare i fronten
    svep([[0.24, -0.16, 1.13, 0.008], [0.24, -0.2, 1.3, 0.007], [0.18, -0.12, 1.42, 0.007], [0.1, 0.0, 1.43, 0.008]], stal(), 8, 5)
    svep([[0.115, -0.02, 1.43, 0.016], [0.09, 0.02, 1.428, 0.026], [0.05, 0.08, 1.42, 0.026], [0.03, 0.11, 1.415, 0.01]], svart(), 12, 3)
    lada(0.3, 0.03, 0.3, (0, -0.225, 0.42), svart(), fas=0.01)
    for r, y, m in ((0.115, -0.242, stal()), (0.1, -0.246, mat("Kon", "#33353a", 0.9)), (0.035, -0.252, stal())):
        rund(r, 0.01, (0, y + 0.01, 0.57), m, (90, 0, 0), 24)


ALLA = {
    "lagerhylla": (lagerhylla, "Lagerhylla", "Lager", None),
    "lastpall": (lastpall, "Lastpall med kartonger", "Lager", None),
    "roswell-monter": (roswell_monter, "Roswell-monter", "Museum", None),
    "talarstol": (talarstol, "Talarstol", "Museum", None),
    "skrivbord": (skrivbord, "Skrivbord", "Möbler och inredning", None),
    "kontorsstol": (kontorsstol, "Kontorsstol", "Möbler och inredning", None),
    "dator": (dator, "Dator med skärm", "Föremål", None),
    "kassaapparat": (kassaapparat, "Kassaapparat", "Föremål", None),
    "miniraknare": (miniraknare, "Miniräknare", "Föremål", []),
    "snurra": (snurra, "Snurra med kort", "Föremål", []),
    "bokhylla": (bokhylla, "Bokhylla med pärmar", "Möbler och inredning", None),
    "lp-bank": (lp_bank, "Bänk med LP-skivor", "Möbler och inredning", None),
    "lp-rengorare": (lp_rengorare, "LP-rengörare", "Föremål", []),
    "tavla": (tavla, "Tavla", "Möbler och inredning", []),
    "fotokollage": (fotokollage, "Fotokollage", "Möbler och inredning", []),
    "sko-med-kaffe": (sko_med_kaffe, "Sko med kaffe i", "Föremål", []),
    "kokvra": (kokvra, "Kokvrå", "Möbler och inredning", None),
    "kontorsvagg": (kontorsvagg, "Kontorsvägg med fönster", "Hus", None),
    "kontorsdorr": (kontorsdorr, "Kontorsvägg med dörr", "Hus",
                    [[0.22, 2.7, 0.15, -0.6, 0, 0], [0.22, 2.7, 0.15, 0.6, 0, 0], [0.06, 2.06, 0.92, 0.45, 0, -0.5]]),
    "golvlist": (golvlist, "Golvlist, 3 m", "Möbler och inredning", []),
    "kulle-med-hoghus": (kulle_med_hoghus, "Kulle med höghus", "Hus",
                         [[36, 2, 26, 0, 0, 0], [26, 2, 36, 0, 0, 0], [28, 5, 28, 0, 0, 0], [14, 26, 11, 0, 6.6, 0]]),
    "torn": (torn, "Torn", "Hus", [[9, 36, 9, 0, 0, 0]]),
    "sjoormen": (sjoormen, "Sjöormen, fontän", "Torget",
                 [[1.85, 0.72, 1.85, round(4.55 * math.cos(v), 2), 0, round(4.55 * math.sin(v), 2)] for v in (math.pi * i / 8 for i in range(16))]
                 + [[3.6, 1.1, 3.6, 0, 0, 0], [1.6, 4.2, 1.6, 0, 0, 0]]),
    "portal": (portal, "Portal", "Hus", [[1.9, 7.7, 1.7, -4.1, 0, 0], [1.9, 7.7, 1.7, 4.1, 0, 0]]),
}


TEXTUR = {}


def rensa():
    delar.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smutsa(objekt, smuts):
    """Smuts som hörnfärger. smuts(p) ger en färg (r, g, b) som ytans färg gångras med, 1 är rent."""
    for o in objekt:
        if o.type != "MESH":
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.convert(target="MESH")
        a, f = o.data.color_attributes.new("Smuts", "FLOAT_COLOR", "POINT"), o.matrix_world.copy()
        for v, c in zip(o.data.vertices, a.data):
            c.color = (*smuts(f @ v.co), 1)


def visa_smuts(objekt):
    for m in {m for o in objekt if "Smuts" in o.data.color_attributes for m in o.data.materials}:
        t, b = m.node_tree, next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        a, x = t.nodes.new("ShaderNodeVertexColor"), t.nodes.new("ShaderNodeMixRGB")
        a.layer_name, x.blend_type = "Smuts", "MULTIPLY"
        x.inputs[0].default_value, x.inputs[1].default_value = 1, b.inputs["Base Color"].default_value
        t.links.new(a.outputs[0], x.inputs[2])
        t.links.new(x.outputs[0], b.inputs["Base Color"])


def fota(objekt, fil, bredd):
    s = bpy.context.scene
    visa_smuts(objekt)
    lada_ = [v.co for o in objekt for v in o.data.vertices]
    lo, hi = [min(c[i] for c in lada_) for i in range(3)], [max(c[i] for c in lada_) for i in range(3)]
    mitt, r = (Vector(lo) + Vector(hi)) / 2, (Vector(hi) - Vector(lo)).length / 2
    me = bpy.data.meshes.new("golv")
    g = r * 40
    me.from_pydata([(-g, -g, -r * 0.002), (g, -g, -r * 0.002), (g, g, -r * 0.002), (-g, g, -r * 0.002)], [], [(0, 1, 2, 3)])
    me.materials.append(mat("Fotogolv", "#c9c5bd", 0.95))
    s.collection.objects.link(bpy.data.objects.new("golv", me))
    kam = bpy.data.objects.new("k", bpy.data.cameras.new("k"))
    s.collection.objects.link(kam)
    kam.data.lens, kam.data.clip_end, kam.data.clip_start = 60, r * 100, r * 0.01
    kam.location = mitt + Vector((-0.55, -1, 0.5)).normalized() * r * 3.9
    kam.rotation_euler = (mitt - kam.location).to_track_quat("-Z", "Y").to_euler()
    s.camera = kam
    sol = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sol.data.energy, sol.data.angle = 3.2, 0.15
    sol.rotation_euler = (math.radians(48), 0, math.radians(-50))
    s.collection.objects.link(sol)
    s.world = bpy.data.worlds.new("w")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.86, 0.95, 1)
    s.world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    s.render.engine = "CYCLES"
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = "CPU", 20, True
    s.view_settings.view_transform = "Standard"
    s.render.resolution_x, s.render.resolution_y = bredd, bredd * 5 // 6
    s.render.filepath = str(fil)
    bpy.ops.render.render(write_still=True)


ORIGO = {}   # namn: (x, y) i Blender, för objekt som inte ska ha sin origo i mitten


def bygg(namn, bilder, blend):
    funk, titel, kategori, hinder = ALLA[namn]
    rensa()
    hinder = funk() or hinder   # ett hus räknar ut sina egna väggar
    ihop, leder = [], {}                      # delar med "led" blir egna objekt i filen, så att de kan röra sig
    grupper = {}
    for o in delar:
        grupper.setdefault(o.get("led", ""), []).append(o)
    for led, grupp in grupper.items():
        bpy.ops.object.select_all(action="DESELECT")
        if led:
            leder[led] = list(grupp[0]["punkt"])
        for o in grupp:
            o.select_set(True)
        # Det aktiva objektet bestämmer om uv-kartan följer med.
        bpy.context.view_layer.objects.active = next((o for o in grupp if o.type == "MESH" and o.data.uv_layers), grupp[0])
        bpy.ops.object.convert(target="MESH")
        bpy.ops.object.join()
        o = bpy.context.object
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.name = o.data.name = led or namn
        kant = {n for q in o.data.polygons if len(q.vertices) > 4 for n in q.edge_keys}   # ett rörs ändlock ska inte skugga röret
        for e in o.data.edges:
            if e.key in kant:
                e.use_edge_sharp = True
        ihop.append(o)
    p = [v.co for o in ihop for v in o.data.vertices]
    lo, hi = [min(v[i] for v in p) for i in range(3)], [max(v[i] for v in p) for i in range(3)]
    flytt = Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))   # mitt på golvet
    if namn in ORIGO:                         # objekt som hör ihop delar punkt, eller en figur som ska vridas kring sin egen kropp
        flytt.x, flytt.y = -ORIGO[namn][0], -ORIGO[namn][1]
    for o in ihop:
        o.data.transform(Matrix.Translation(flytt))
    storlek = [round(hi[0] - lo[0], 3), round(hi[2] - lo[2], 3), round(hi[1] - lo[1], 3)]
    bpy.ops.export_scene.gltf(filepath=str(UT / f"{namn}.glb"), export_format="GLB", export_yup=True, export_apply=True, export_vertex_color="ACTIVE")
    if hinder:
        hinder = [[b, h, d, round(x + flytt.x, 3), y, round(z - flytt.y, 3)] for b, h, d, x, y, z in hinder]
    material = {m.name: m for o in ihop for m in o.data.materials}
    f = material.get("Farg")
    rgb = f.diffuse_color[:3] if f else (0.7, 0.7, 0.7)
    srgb = [round(255 * (c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)) for c in rgb]
    info = {"namn": titel, "kategori": kategori, "storlek": storlek, "farg": "#%02x%02x%02x" % tuple(srgb),
            "bilder": sorted((n for n in material if n.startswith("Bild")), key=lambda n: int(n[5:] or 0)), "hinder": hinder}
    if namn in TEXTUR:                        # texturen som väljs när objektet ställs ut
        info["textur"] = TEXTUR[namn]
    if leder:                                 # punkten som delen vrids kring, i motorns riktningar
        info["leder"] = {k: [round(x + flytt.x, 3), round(z + flytt.z, 3), round(-y - flytt.y, 3)] for k, (x, y, z) in leder.items()}
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(blend) / f"{namn}.blend"), copy=True)
    fota(ihop, Path(bilder or UT / "bilder") / f"{namn}.png", 560 if bilder else 240)
    print("BYGGT", namn, storlek, sum(len(p.vertices) - 2 for o in ihop for p in o.data.polygons), "trianglar", flush=True)
    return info


def huvud():
    arg = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    val = {}
    for v in ("--bilder", "--blend"):
        if v in arg:
            i = arg.index(v)
            val[v] = arg[i + 1]
            Path(arg[i + 1]).mkdir(parents=True, exist_ok=True)
            del arg[i:i + 2]
    (UT / "bilder").mkdir(parents=True, exist_ok=True)
    fil = UT / "objekt.json"
    katalog = json.loads(fil.read_text(encoding="utf-8")) if fil.is_file() else {}
    for namn in arg or ALLA:
        katalog[namn] = bygg(namn, val.get("--bilder"), val.get("--blend"))
    rader = ",\n".join(f"  {json.dumps(k)}: {json.dumps(katalog[k], ensure_ascii=False)}" for k in katalog)
    fil.write_text("{\n" + rader + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    huvud()

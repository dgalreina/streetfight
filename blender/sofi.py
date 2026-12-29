"""Sofi, la westy: el cuerpo que se mueve con las articulaciones de src/perro.ts.

    blender -b --python blender/sofi.py -- --glb public/modelos/sofi.glb [--fotos carpeta] [--basto]

Se esculpe sumando volúmenes (una distancia por volumen, fundidas entre sí), en centímetros y con los ejes del juego: x a su izquierda, y
arriba, z hacia delante. Cada volumen es de un hueso, y de lo cerca que queda cada uno salen los pesos. `sofi/reposo.json` es la postura
quieta de perro.ts: si cambian allí las medidas, hay que volver a sacarla.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
REPOSO = {k: np.array(m).reshape(4, 4).T for k, m in json.load(open(os.path.join(AQUI, "sofi", "reposo.json"))).items()}
SITIO = {k: m[:3, 3] * 100 for k, m in REPOSO.items()}
CABEZA = SITIO["cabeza"]
COLORES = dict(blanco=(0.93, 0.91, 0.86), tostado=(0.56, 0.345, 0.215), rosa=(0.97, 0.53, 0.45), negro=(0.018, 0.016, 0.016), labio=(0.05, 0.035, 0.035), boca=(0.55, 0.20, 0.21), lengua=(0.80, 0.36, 0.38), diente=(0.90, 0.86, 0.76), collar=(0.36, 0.66, 0.90), una=(0.10, 0.085, 0.08), iris=(0.05, 0.022, 0.012), pelo=(0.98, 0.925, 0.835), piel=(0.82, 0.76, 0.66), crema=(0.86, 0.77, 0.62))


# --- Volúmenes -------------------------------------------------------------------

def bola(c, r):
    c, r = np.array(c, float), np.array(r, float) * np.ones(3)

    def d(P):
        q = (P - c) / r
        k = np.linalg.norm(q, axis=-1)
        return k * (k - 1) / np.maximum(np.linalg.norm(q / r, axis=-1), 1e-6)
    return d


def cono(a, b, ra, rb, plano=(1, 1, 1)):
    """Un tramo que va de un grosor a otro. `plano` lo aplasta."""
    a, b, plano = (np.array(v, float) for v in (a, b, plano))
    ab = (b - a) / plano

    def d(P):
        q = (P - a) / plano
        t = np.clip(q @ ab / (ab @ ab), 0, 1)
        return (np.linalg.norm(q - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)) * plano.min()
    return d


def fundir(ds, k):
    """El mínimo de varias distancias, con la unión redondeada."""
    s = ds[0]
    for d in ds[1:]:
        h = np.clip(0.5 + 0.5 * (d - s) / k, 0, 1)
        s = d + (s - d) * h - k * h * (1 - h)
    return s


def quitar(d, hueco, k=0.12):
    return -fundir([-d, hueco], k)


def en_cabeza(*p):
    return CABEZA + np.array(p, float)


def cuerpo():
    """Los volúmenes del cuerpo, de cada hueso."""
    v = [
        ("lomo", bola((0, 20.6, -14.0), (6.6, 6.8, 7.4))),
        ("lomo", bola((0, 20.4, -5), (6.5, 7.0, 11))),
        ("pecho", bola((0, 19.4, 5.5), (7.0, 8.4, 11.5))),
        ("pecho", bola((0, 23.6, 9.5), (4.6, 4.6, 7.5))),
        ("pecho", bola((0, 18.6, 14.0), (5.6, 6.8, 5.0))),
        ("cuello", cono((0, 23.2, 12.6), CABEZA + (0, -1.6, -1.8), 6.6, 5.4)),
    ]
    for i in range(4):
        n = f"pata{i}_"
        a, b, c, d = (SITIO[n + k] for k in ("raiz", "medio", "bajo", "pie"))
        l = 1 if a[0] > 0 else -1
        if i < 2:
            v += [(n + "raiz", cono(a + (-l * 0.6, 0, 0), b, 4.2, 3.2)), (n + "raiz", bola(a * 0.55 + b * 0.45 + (-l * 0.3, 0, -1.6), (3.2, 5.6, 5.4))),
                  (n + "medio", cono(b, c, 3.2, 2.0)), (n + "bajo", cono(c, d + (0, 0.6, 0), 2.0, 1.75))]
        else:
            v += [(n + "raiz", cono(a + (-l * 1.2, 1, -0.5), b, 3.7, 2.7)), (n + "medio", cono(b, c, 2.6, 1.85)), (n + "bajo", cono(c, d + (0, 0.4, 0), 1.85, 1.75))]
        x, _, z = d
        v.append((n + "pie", bola((x, 1.75, z + 0.7), (2.1, 1.7, 2.5))))
        for dx, dz in ((-1.25, 2.1), (-0.45, 2.75), (0.45, 2.75), (1.25, 2.1)):
            v.append((n + "pie", bola((x + dx, 0.95, z + dz), (0.62, 0.92, 1.05))))
    puntas = [SITIO[f"cola{i}"] for i in range(4)]
    fin = puntas[3] - REPOSO["cola3"][:3, 2] * 2.6
    for i, (a, b) in enumerate(zip(puntas, puntas[1:] + [fin])):
        r = (1.8, 1.55, 1.3, 1.0, 0.6)
        v.append((f"cola{i}", cono(a, b, r[i], r[i + 1])))
    return v


OJO, OJO_R = np.array((2.72, 3.4, 4.45)), 0.80
MIRA_OJO = np.array((0.30, 0.02, 0.95))


def cabeza():
    v = [
        ("cabeza", bola(en_cabeza(0, 2.0, -0.6), (5.9, 5.6, 5.5))),
        ("cabeza", bola(en_cabeza(0, -2.4, 0.8), (4.0, 2.6, 3.8))),
        ("cabeza", cono(en_cabeza(0, 0.1, 3.4), en_cabeza(0, -0.5, 8.4), 3.5, 2.35, (1, 0.92, 1))),
        ("cabeza", cono(en_cabeza(0, 2.2, 4.4), en_cabeza(0, 0.75, 9.3), 1.5, 1.05)),
    ]
    for l in (1, -1):
        v += [
            ("cabeza", bola(en_cabeza(l * 3.3, -0.9, 1.2), (2.9, 3.3, 3.7))),
            ("cabeza", bola(en_cabeza(l * 2.3, 4.6, 3.4), (2.0, 1.1, 1.7))),
            ("cabeza", bola(en_cabeza(*(OJO * (l, 1, 1))), OJO_R + 0.3)),
            ("cabeza", bola(en_cabeza(l * 1.3, -1.6, 6.9), (1.35, 1.4, 2.7))),
        ]
    return v


MANDIBULA = cono(en_cabeza(0, -2.95, 2.4), en_cabeza(0, -2.6, 7.7), 2.0, 1.35, (1, 0.72, 1))
HUECO = bola(en_cabeza(0, -1.95, 5.4), (1.6, 0.72, 3.5))
TRUFA = bola(en_cabeza(0, 0.5, 9.95), (1.28, 1.08, 1.05))


def d_trufa(P):
    d = TRUFA(P)
    for l in (1, -1):
        d = quitar(d, bola(en_cabeza(l * 0.70, 0.37, 10.9), (0.42, 0.35, 0.6))(P), 0.12)
        d = quitar(d, bola(en_cabeza(l * 1.24, 0.07, 10.6), (0.42, 0.12, 0.5))(P), 0.1)
    return quitar(d, bola(en_cabeza(0, -0.05, 11.05), (0.05, 0.75, 0.35))(P), 0.08)


def d_cabeza(P):
    d = fundir([f(P) for _, f in cabeza()], 1.1)
    for l in (1, -1):
        s = np.array((l, 1, 1))
        d = quitar(d, bola(en_cabeza(*((OJO + MIRA_OJO * 0.95) * s)), (0.69, 0.60, 0.85))(P), 0.06)
        d = quitar(d, bola(en_cabeza(*(OJO * s)), OJO_R - 0.04)(P), 0.03)
    d = quitar(d, bola(en_cabeza(0, -1.1, 10.75), (0.05, 0.7, 0.3))(P), 0.1)  # El surco de debajo de la trufa.
    d = quitar(d, MANDIBULA(P) - 0.10, 0.10)
    d = quitar(d, HUECO(P), 0.15)
    return fundir([d, d_trufa(P)], 0.12)


def d_mandibula(P):
    return quitar(MANDIBULA(P), HUECO(P), 0.12)


NUCA = (SITIO["cuello"] + REPOSO["cuello"][:3, 2] * 5.3, REPOSO["cuello"][:3, 2])  # Por dónde va el collar: ahí se juntan cabeza y cuerpo.


def d_cuerpo(P):
    vs = [(k, f(P)) for k, f in cuerpo()]
    dedos = [d for k, d in vs if k.endswith("pie")]
    resto = [d for k, d in vs if not k.endswith("pie")]
    d = fundir([fundir(resto, 2.0), fundir(dedos, 0.28)], 0.9)
    d = fundir([d, d_cabeza_gruesa(P)], 1.6)
    return np.maximum(d, 0.0 - P[..., 1])


def d_cabeza_gruesa(P):
    """Lo de detrás de la cabeza: para que el cuello del cuerpo y el de la cabeza sean el mismo."""
    return fundir([f(P) for _, f in cabeza()[:2]], 1.1)


# --- Mallas ----------------------------------------------------------------------

a_blender = lambda P: np.stack((P[:, 0], -P[:, 2], P[:, 1]), 1) / 100


def por_trozos(f, P, n=400_000):
    return np.concatenate([f(P[i:i + n]) for i in range(0, len(P), n)])


def malla(nombre, f, bajo, alto, paso, caras):
    if "--basto" in sys.argv:
        paso *= 1.6
    ejes = [np.arange(a, b, paso, dtype=np.float32) for a, b in zip(bajo, alto)]
    G = np.stack(np.meshgrid(*ejes, indexing="ij"), -1)
    D = por_trozos(f, G.reshape(-1, 3)).reshape(G.shape[:3]).astype(np.float32)
    rejilla = openvdb.FloatGrid(paso * 4)
    rejilla.copyFromArray(np.clip(D / paso, -4, 4))
    V, T, Q = rejilla.convertToPolygons(0.0, 0.0)
    V = V * paso + np.array(bajo)
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(a_blender(V).tolist(), [], [t.tolist() for t in T] + [q.tolist() for q in Q])
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    total = sum(len(p.vertices) - 2 for p in me.polygons)
    m = o.modifiers.new("menos", "DECIMATE")
    m.ratio = min(1, caras / total)
    bpy.ops.object.modifier_apply(modifier="menos")
    P = sitios(o)
    # La luz, de los volúmenes: con pocos triángulos no se ven facetas.
    e = 0.03
    N = np.stack([por_trozos(f, P + e * v) - por_trozos(f, P - e * v) for v in np.eye(3)], 1)
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None]
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(np.stack((N[:, 0], -N[:, 2], N[:, 1]), 1).tolist())
    print("MALLA", nombre, total, "->", len(me.polygons))
    return o


def sitios(o):
    P = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get("co", P)
    P = P.reshape(-1, 3) * 100
    return np.stack((P[:, 0], P[:, 2], -P[:, 1]), 1)


def suelta(nombre, V, F, hueso):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(a_blender(np.array(V, float)).tolist(), [], F)
    me.shade_smooth()
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    pesar(o, {hueso: np.ones(len(V))})
    return o


def pesar(o, pesos):
    for k, w in pesos.items():
        g = o.vertex_groups.new(name=k)
        for i in np.nonzero(w > 0.004)[0]:
            g.add([int(i)], float(w[i]), "REPLACE")


def pesos_de(P, volumenes, blando=1.1):
    huesos = sorted({k for k, _ in volumenes})
    D = np.stack([np.min([f(P) for k, f in volumenes if k == h], 0) for h in huesos], 1)
    W = np.exp(-(D - D.min(1, keepdims=True)) / blando)
    if len(huesos) > 4:
        W[W < np.sort(W, 1)[:, -4][:, None]] = 0
    W /= W.sum(1, keepdims=True)
    return {h: W[:, i] for i, h in enumerate(huesos)}


def pintar(o, C):
    c = o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    c.data.foreach_set("color", np.concatenate((C, np.ones((len(C), 1))), 1).astype(np.float32).ravel())


rampa = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mezclar = lambda C, color, cuanto: C + (np.array(COLORES[color]) - C) * np.clip(cuanto, 0, 1)[:, None]


def hacer_cabeza():
    corte = lambda P: np.maximum(fundir([d_cabeza(P), cuerpo()[5][1](P)], 1.6), -((P - NUCA[0]) @ NUCA[1]) - 0.4)
    o = malla("cabeza", corte, (-8, 25, 8), (8, 43, 35), 0.085, 15000)
    P = sitios(o)
    pesar(o, pesos_de(P, cabeza() + [("cuello", cuerpo()[5][1])], 1.4))
    q = P - CABEZA
    C = np.tile(np.array(COLORES["piel"]), (len(P), 1))  # Oscura: es lo que se ve al fondo, entre mechón y mechón.
    C = mezclar(C, "tostado", 0.35 * rampa(-0.4, -2.2, q[:, 1]) * rampa(4.0, 7.2, q[:, 2]))
    C = mezclar(C, "labio", rampa(0.2, 0.06, MANDIBULA(P)) * rampa(4.0, 5.5, q[:, 2]))
    C = mezclar(C, "boca", rampa(0.25, 0.05, HUECO(P)))
    C = mezclar(C, "labio", rampa(0.32, 0.14, HUECO(P)) * rampa(6.9, 7.5, q[:, 2]))
    for l in (1, -1):
        C = mezclar(C, "negro", rampa(1.30, 1.10, np.linalg.norm(q - OJO * (l, 1, 1), axis=1)) * rampa(-0.1, 0.4, (q - OJO * (l, 1, 1)) @ (MIRA_OJO * (l, 1, 1))))
    C = mezclar(C, "labio", 0.95 * rampa(0.2, 0.05, np.abs(q[:, 0])) * rampa(-1.7, -1.2, q[:, 1]) * rampa(0.3, -0.3, q[:, 1]) * rampa(8.2, 9.0, q[:, 2]))  # Entre la trufa y la boca.
    C = mezclar(C, "pelo", rampa(1.2, 0.6, TRUFA(P)) * rampa(0.15, 0.3, np.abs(q[:, 0])) * rampa(-1.7, -1.2, q[:, 1]))  # Pegado a la trufa, claro: ahí el pelo ralea.
    C = mezclar(C, "negro", rampa(0.22, 0.02, TRUFA(P)))
    for l in (1, -1):  # Los orificios, negros del todo.
        C = C * (1 - 0.9 * rampa(1.25, 0.8, np.linalg.norm((q - (l * 0.7, 0.37, 10.9)) / (0.42, 0.35, 0.6), axis=1)))[:, None]
    pintar(o, C)
    return o


def hacer_mandibula():
    o = malla("mandibula", d_mandibula, (-3, 30, 20), (3, 36, 33), 0.085, 2200)
    P = sitios(o)
    q = P - CABEZA
    pesar(o, {"mandibula": np.ones(len(P))})
    C = mezclar(np.tile(np.array(COLORES["piel"]), (len(P), 1)), "tostado", 0.6 * rampa(4.0, 8.0, q[:, 2]))
    C = mezclar(C, "labio", rampa(-2.95, -2.5, q[:, 1]) * rampa(4.0, 5.5, q[:, 2]))
    C = mezclar(C, "boca", rampa(0.2, 0.05, HUECO(P)))
    C = mezclar(C, "labio", rampa(0.35, 0.15, HUECO(P)) * rampa(6.6, 7.2, q[:, 2]))
    pintar(o, C)
    return o


def hacer_cuerpo():
    corte = lambda P: np.maximum(d_cuerpo(P), ((P - NUCA[0]) @ NUCA[1]) - 0.4)
    o = malla("cuerpo", corte, (-11, -0.4, -29), (11, 44, 24), 0.17, 13000)
    P = sitios(o)
    pesar(o, pesos_de(P, cuerpo() + [("cabeza", f) for _, f in cabeza()[:2]]))
    pintar(o, np.tile(np.array(COLORES["piel"]), (len(P), 1)))
    return o


def esfera(c, r, n=20, m=14):
    V = [(math.sin(math.pi * j / m) * math.cos(2 * math.pi * i / n), math.cos(math.pi * j / m), math.sin(math.pi * j / m) * math.sin(2 * math.pi * i / n)) for j in range(m + 1) for i in range(n)]
    F = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(m) for i in range(n)]
    return np.array(V), F


def hacer_ojos():
    """Casi todo iris: a un perro solo se le ve el blanco cuando mira de lado."""
    ojos = []
    for l, s in ((1, "i"), (-1, "d")):
        V, F = esfera((0, 0, 0), 1, 24, 16)
        c = en_cabeza(*(OJO * (l, 1, 1)))
        mira = MIRA_OJO * (l, 1, 1)
        mira /= np.linalg.norm(mira)
        o = suelta("ojo_" + s, c + mira * 0.14 + V * (OJO_R - 0.03), F, "cabeza")
        a = np.degrees(np.arccos(np.clip(V @ mira, -1, 1)))
        C = np.tile(np.array(COLORES["iris"]), (len(V), 1))
        C = mezclar(C, "negro", np.maximum(rampa(30, 20, a), rampa(34, 50, a)))
        pintar(o, C)
        ojos.append(o)
    return ojos


def hacer_boca():
    V, F = esfera((0, 0, 0), 1, 16, 10)
    L = V * (1.15, 0.24, 2.7)
    L[:, 1] += 0.14 * (np.abs(V[:, 0]) ** 2) - 0.06 * np.exp(-((V[:, 0] / 0.12) ** 2))
    lengua = suelta("lengua", en_cabeza(0, -2.28, 5.6) + L, F, "lengua")
    pintar(lengua, np.tile(np.array(COLORES["lengua"]), (len(V), 1)))
    piezas = [lengua]
    V, F = esfera((0, 0, 0), 1, 8, 6)
    for hueso, y, l_z, signo in (("cabeza", -1.55, 7.7, -1), ("mandibula", -2.35, 7.5, 1)):
        VV, FF = [], []
        for x, z, r, alto in ((1.0, 0, 0.17, 0.62), (0.62, 0.55, 0.11, 0.26), (0.22, 0.72, 0.11, 0.24), (1.12, -1.5, 0.17, 0.3), (1.2, -2.5, 0.2, 0.36), (1.24, -3.5, 0.22, 0.34)):
            for l in (1, -1):
                D = V * (r, alto, r) * np.stack((1 - 0.6 * np.maximum(V[:, 1] * signo, 0), np.ones(len(V)), 1 - 0.6 * np.maximum(V[:, 1] * signo, 0)), 1)
                FF += [tuple(i + len(VV) * len(V) for i in f) for f in F]
                VV.append(en_cabeza(l * x * 0.92, y, l_z + z) + D)
        VV = np.concatenate(VV)
        o = suelta("dientes_" + hueso, VV, FF, hueso)
        pintar(o, np.tile(np.array(COLORES["diente"]), (len(VV), 1)))
        piezas.append(o)
    return piezas


OREJA = dict(alto=7.7, ancho=3.2, hondo=1.3, grueso=0.17, cae=0.9)


# Lo que se vence la luz de las orejas: echadas atrás, su dorso mira al suelo y saldría gris.
HACIA_EL_SOL = (0, 1.2, 1.5)


def hacer_orejas():
    """De punta, separadas y abiertas hacia delante, con el borde blanco y rosas por dentro."""
    piezas = []
    n, m = 16, 14
    for l, s in ((1, "i"), (-1, "d")):
        base = SITIO["oreja_" + s] + (l * 0.15, -0.1, 0.5)
        V, C, F = [], [], []
        for cara in (1, -1):
            for j in range(m + 1):
                v = j / m
                ancho = OREJA["ancho"] * (1 - v ** 1.55) ** 0.85 * (0.72 + 0.28 * float(rampa(0, 0.35, v))) + 0.03
                for i in range(n + 1):
                    u = 2 * i / n - 1
                    borde = (1 - u ** 8) ** 0.5 * (1 - v ** 10)
                    x = u * ancho + OREJA["cae"] * v
                    z = OREJA["hondo"] * (u * u - 1) * (1 - v) ** 0.8 + cara * OREJA["grueso"] * borde - 0.5 * v
                    gira = math.radians(15)  # Miran un poco hacia fuera.
                    V.append(base + (l * (x * math.cos(gira) + z * math.sin(gira)), v * OREJA["alto"], z * math.cos(gira) - x * math.sin(gira)))
                    dentro = float(rampa(0.86, 0.6, abs(u)) * rampa(0.93, 0.78, v)) if cara == 1 else 0
                    C.append(np.array(COLORES["blanco"]) * (1 - dentro) + np.array(COLORES["rosa"]) * dentro)
        uno = (m + 1) * (n + 1)
        for k in (0, 1):
            for j in range(m):
                for i in range(n):
                    a = k * uno + j * (n + 1) + i
                    q = (a, a + 1, a + n + 2, a + n + 1)
                    F.append(q if (k == 0) == (l == 1) else q[::-1])
        o = suelta("oreja_" + s, V, F, "oreja_" + s)
        pintar(o, np.array(C))
        P = sitios(o)
        N = np.array([(v.normal.x, v.normal.z, -v.normal.y) for v in o.data.vertices])
        N[len(P) // 2:] = unir(N[len(P) // 2:] + HACIA_EL_SOL)  # Solo el dorso.
        o.data.normals_split_custom_set_from_vertices(np.stack((N[:, 0], -N[:, 2], N[:, 1]), 1).tolist())
        piezas.append(o)
    return piezas


def hacer_unas():
    """Cuatro por pie, asomando entre el pelo."""
    B, F = esfera((0, 0, 0), 1, 8, 6)
    piezas = []
    for i in range(4):
        x, _, z = SITIO[f"pata{i}_pie"]
        VV, FF = [], []
        for dx, dz in ((-1.3, 3.1), (-0.47, 3.85), (0.47, 3.85), (1.3, 3.1)):
            FF += [tuple(j + len(VV) * len(B) for j in f) for f in F]
            VV.append(B * (0.17, 0.2, 0.55) * np.stack((1 - 0.5 * np.maximum(B[:, 2], 0), 1 - 0.5 * np.maximum(B[:, 2], 0), np.ones(len(B))), 1) + (x + dx, 0.62 , z + dz) + np.stack((0 * B[:, 0], -0.25 * np.maximum(B[:, 2], 0), 0 * B[:, 0]), 1))
        o = suelta(f"unas{i}", np.concatenate(VV), FF, f"pata{i}_pie")
        pintar(o, np.tile(np.array(COLORES["una"]), (len(VV) * len(B), 1)))
        piezas.append(o)
    return piezas


def hacer_collar():
    """Azul claro, ceñido al cuello."""
    c, eje = NUCA
    lado = np.array((1.0, 0, 0))
    otro = np.cross(eje, lado)
    f = lambda P: fundir([d_cabeza(P), cuerpo()[5][1](P)], 1.6)
    n = 48
    V, F = [], []
    perfil = [(-0.6, 0.0), (-0.6, 0.58), (-0.5, 0.70), (0.5, 0.70), (0.6, 0.58), (0.6, 0.0)]
    for i in range(n):
        a = 2 * math.pi * i / n
        d = math.cos(a) * lado + math.sin(a) * otro
        t = np.linspace(2, 9, 200)
        r = [float(t[np.argmax(f(c + h * eje + t[:, None] * d) > 0)]) for h in (-0.6, 0, 0.6)]
        for h, g in perfil:
            V.append(c + h * eje + d * (max(r) + 0.05 + g))
    m = len(perfil)
    for i in range(n):
        for j in range(m - 1):
            a, b = i * m + j, ((i + 1) % n) * m + j
            F.append((a, b, b + 1, a + 1))
    o = suelta("collar", V, F, "cuello")
    o.vertex_groups.clear()
    # Se dobla con la piel de debajo: si no, al agachar la cabeza se despega de la nuca.
    pesar(o, pesos_de(np.array(V), cuerpo() + [("cabeza", g) for _, g in cabeza()[:2]]))
    pintar(o, np.tile(np.array(COLORES["collar"]), (len(V), 1)))
    return o


# --- El pelo ---------------------------------------------------------------------

AZAR = np.random.default_rng(11)
_ondas = [(AZAR.normal(0, 1, 3), AZAR.uniform(0, 6.28)) for _ in range(24)]


def ruido(P, escala, semilla=0):
    """De -1 a 1, seguido: los mechones de al lado hacen casi lo mismo. `escala`, en centímetros."""
    s = 0
    for v, f in _ondas[semilla * 6:semilla * 6 + 6]:
        s = s + np.sin(P @ v * 2.2 / escala + f)
    return s / 3.2


unir = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
v3 = lambda x, y, z: np.stack(np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float), np.asarray(z, float)), -1)
mez = lambda a, b, t: a + (b - a) * (t[:, None] if np.ndim(a) == 2 or np.ndim(b) == 2 else t)


def sembrar(o, junto):
    """Raíces repartidas por la malla. `junto(P, N)` dice cuántas por centímetro cuadrado."""
    me = o.data
    me.calc_loop_triangles()
    T = np.array([t.vertices[:] for t in me.loop_triangles])
    P = sitios(o)
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    cruz = np.cross(B - A, C - A)
    area = np.linalg.norm(cruz, axis=1) / 2
    N = unir(cruz)
    cuantas = area * junto((A + B + C) / 3, N)
    tri = np.repeat(np.arange(len(T)), AZAR.poisson(cuantas))
    u, v = AZAR.random(len(tri)), AZAR.random(len(tri))
    dobla = u + v > 1
    u[dobla], v[dobla] = 1 - u[dobla], 1 - v[dobla]
    peso = np.stack((1 - u - v, u, v), 1)
    raiz = (P[T[tri]] * peso[..., None]).sum(1)
    nombres = [g.name for g in o.vertex_groups]
    W = np.zeros((len(P), len(nombres)))
    for i, vert in enumerate(me.vertices):
        for g in vert.groups:
            W[i, g.group] = g.weight
    return raiz, N[tri], nombres, (W[T[tri]] * peso[..., None]).sum(1)


def grad(f, P, e=0.05):
    return unir(np.stack([por_trozos(f, P + e * v) - por_trozos(f, P - e * v) for v in np.eye(3)], 1))


def juntar_puntas(X, raiz, L, tono):
    """Los pelos de verdad acaban en mechones: cada tira se va arrimando, hacia la punta, a la guía que tiene más cerca."""
    n = len(raiz)
    guias = np.nonzero(AZAR.random(n) < 1 / 9)[0]
    if len(guias) < 4:
        return X, tono
    cual, lejos = np.empty(n, int), np.empty(n)
    for a in range(0, n, 4000):
        d = np.linalg.norm(raiz[a:a + 4000, None] - raiz[guias][None], axis=2)
        cual[a:a + 4000] = d.argmin(1)
        lejos[a:a + 4000] = d.min(1)
    g = guias[cual]
    t = np.linspace(0, 1, X.shape[1])
    cerca = np.clip(L / 4, 0.3, 1) * rampa(2.6, 1.2, lejos) * AZAR.uniform(0.55, 0.95, n)
    X = X + (X[g] - X) * (cerca[:, None] * t ** 1.4)[..., None]
    # Cada mechón con su tono, y más oscuro por los lados: es lo que los separa a la vista.
    suyo = 1 + 0.05 * np.clip(AZAR.normal(0, 1, n)[g], -1.6, 1.2) - 0.13 * rampa(0.35, 1.3, lejos)
    return X, tono * suyo[:, None]


def mechones(raiz, N, D, L, alza, cae, ancho, onda, tono, f, fino=0.12, suelo=0.25, filas=5, vuelta=None):
    """Las tiras: nacen en la piel hacia `D`, se levantan `alza` y caen por su peso sin meterse en el cuerpo (`f`). Con `vuelta` (hacia dónde y cuánto), se curvan a medio camino."""
    n = len(raiz)
    D = unir(D - (D * N).sum(1, keepdims=True) * N)
    gira = np.radians(14) * ruido(raiz, 9.0, 0) + np.radians(6) * AZAR.normal(0, 1, n)
    lado = np.cross(N, D)
    D = D * np.cos(gira)[:, None] + lado * np.sin(gira)[:, None]
    lado = unir(np.cross(N, D))
    va = unir(D * np.cos(alza)[:, None] + N * np.sin(alza)[:, None])
    fase = 3.1 * ruido(raiz, 8.0, 1) + AZAR.normal(0, 0.22, n)
    pasos = 14
    X = [raiz - N * 0.05]
    p = raiz.copy()
    for k in range(pasos):
        t = (k + 1) / pasos
        va = unir(va + v3(0, -1, 0) * (cae * (0.1 + 0.32 * t))[:, None])
        if vuelta is not None:
            va = unir(va + vuelta[0] * (vuelta[1] * rampa(0.2, 0.6, t))[:, None])
        p = p + va * (L / pasos)[:, None]
        d = por_trozos(f, p)
        hondo = np.maximum(fino + 0.35 * np.sin(alza) * L * min(t, 1 - 0.6 * t) * 0.5 - d, 0)
        if hondo.any():
            p = p + grad(f, p) * hondo[:, None]
        p[:, 1] = np.maximum(p[:, 1], suelo)
        ondula = onda * np.sin(fase + t * (1.4 + L * 0.72)) * t
        X.append(p + lado * ondula[:, None])
    X = np.stack(X, 1)
    X, tono = juntar_puntas(X, raiz, L, tono)
    donde = np.linspace(0, 1, filas) ** 0.9 * pasos
    a = np.minimum(donde.astype(int), pasos - 1)
    X = X[:, a] + (X[:, a + 1] - X[:, a]) * (donde - a)[None, :, None]
    sigue = unir(np.gradient(X, axis=1))
    vuelca = np.radians(AZAR.normal(0, 26, n))
    cruza = unir(np.cross(sigue, N[:, None]))
    fuera = np.cross(cruza, sigue)
    cruza = cruza * np.cos(vuelca)[:, None, None] + fuera * np.sin(vuelca)[:, None, None]
    t = np.linspace(0, 1, filas) ** 0.9
    medio = (ancho[:, None] * ((0.72 + 0.42 * np.sin(np.pi * np.minimum(t * 0.8 + 0.1, 1))) * (1 - 0.6 * t ** 2.5))[None])[..., None] / 2
    V = np.stack((X - cruza * medio, X + cruza * medio), 2).reshape(-1, 3)
    col = AZAR.integers(0, 8, n)
    u0 = (col[:, None] + 0.03) / 8
    u1 = (col[:, None] + 0.97) / 8
    cambia = AZAR.random(n) < 0.5
    u0, u1 = np.where(cambia[:, None], u1, u0), np.where(cambia[:, None], u0, u1)
    UV = np.stack((np.broadcast_to(np.stack((u0, u1), -1), (n, filas, 2)), np.broadcast_to((1 - t * 0.985)[None, :, None], (n, filas, 2))), -1).reshape(-1, 2)
    # La luz, la de la forma de debajo: así el pelo se ve como un volumen y no como tiras sueltas.
    Ns = unir(0.72 * N[:, None] + 0.28 * grad(f, X.reshape(-1, 3)).reshape(n, filas, 3) + (0, 0.22, 0) + 0.05 * cruza * AZAR.normal(0, 1, n)[:, None, None])
    Ns[..., 1] = np.maximum(Ns[..., 1], -0.12)  # Lo blanco de abajo recibe la luz que rebota en el suelo.
    # Cada mechón, redondo: un borde mira a un lado y el otro, al otro.
    Ns = np.stack((unir(Ns - 0.30 * cruza), unir(Ns + 0.30 * cruza)), 2)
    sombra = 0.76 + 0.24 * rampa(0.0, 0.6, t)
    C = tono[:, None, :] * sombra[None, :, None] * AZAR.normal(1.0, 0.04, n)[:, None, None]
    C = np.repeat(np.clip(C, 0, 1), 2, 1).reshape(-1, 3)
    base = (np.arange(n)[:, None, None] * filas * 2 + np.arange(filas - 1)[None, :, None] * 2 + np.array((0, 1, 3, 2))).reshape(-1, 4)
    return dict(V=V, F=base, UV=UV, N=Ns.reshape(-1, 3), C=C, por=filas * 2, t=np.repeat(t, 2), largo=np.repeat(L, filas * 2))


def pelaje_cuerpo(o):
    """Corto y peinado hacia atrás por el lomo; largo y con ondas por los costados, casi hasta el suelo; y con volumen en las patas."""
    f = d_cuerpo
    raiz, N, nombres, W = sembrar(o, lambda P, N: np.where(P[:, 1] < 0.35, 0, 6.0 - 1.6 * rampa(0.5, 0.0, N[:, 1]) * (P[:, 1] > 10) + 3.0 * (np.abs((P - NUCA[0]) @ NUCA[1] + 2.5) < 2) * (P[:, 2] > 5) + 2.2 * rampa(8, 4, P[:, 1]) + 2.5 * rampa(27, 31, P[:, 1]) * (P[:, 2] < -14)))
    N = grad(f, raiz)
    de = lambda *ks: sum((W[:, i] for i, n in enumerate(nombres) if any(n.endswith(k) or n.startswith(k) for k in ks)), np.zeros(len(raiz)))
    pie, cana, muslo, cola, cuello = de("_pie"), de("_medio", "_bajo"), de("_raiz"), de("cola"), de("cuello", "cabeza")
    y, z = raiz[:, 1], raiz[:, 2]
    costado = rampa(0.62, 0.05, N[:, 1])
    panza = rampa(-0.35, -0.8, N[:, 1])
    pechera = rampa(0.35, 0.8, N[:, 2]) * rampa(8, 12, z)
    culo = rampa(-0.35, -0.8, N[:, 2]) * rampa(-14, -18, z)
    # Hacia dónde: por el lomo, atrás; por los costados, abajo.
    D = mez(v3(0.10 * raiz[:, 0], -0.25, -1.0 * np.ones(len(raiz))), v3(0.0, -1.0, -0.38 * np.ones(len(raiz))), costado)
    D = mez(D, v3(0.12 * raiz[:, 0], -1, 0.1), np.maximum(pechera, culo))
    D = mez(D, v3(0.05 * np.sign(raiz[:, 0]), -1, -0.12), np.clip(cana + 0.7 * muslo * costado, 0, 1))
    delante = np.where(z > 0, 14.0, -15.0)
    D = mez(D, v3(np.sign(raiz[:, 0]) * 0.2, -0.75, 0.55), pie)
    eje = -REPOSO["cola1"][:3, 2]
    D = mez(D, np.broadcast_to(eje, raiz.shape).copy(), cola)
    L = 2.6 + 9.6 * costado * rampa(25, 17, y)
    L = L + (4.6 - L) * np.maximum(pechera, 0.9 * culo)
    L = L + (6.0 - L) * panza
    L = L + (4.6 - L) * muslo * costado
    L = L + (3.9 - L) * cana
    L = L + (1.0 - L) * pie
    largo_cola = np.clip((raiz - SITIO["cola0"]) @ eje / 13, 0, 1)
    L = L + ((3.1 - 1.7 * largo_cola) * (0.65 + 0.35 * rampa(0.0, 0.2, largo_cola)) - L) * cola
    L = L + (4.8 - L) * cuello * (1 - 0.6 * pechera)
    L *= np.clip(AZAR.normal(1, 0.13, len(L)), 0.6, 1.4)
    L = np.minimum(L, np.maximum(y - 1.2, 1.1) * 1.05)
    alza = np.radians(14 + 10 * costado + 12 * cana + 16 * cola + 8 * cuello + 6 * pie)
    alza = alza + (np.radians(17) - alza) * cola
    alza = alza + (np.radians(45) - alza) * panza  # Debajo, «hacia abajo» es hacia fuera.
    cae = 0.12 + 0.55 * costado * (1 - cola) + 0.2 * cana
    cae = cae * (1 - 0.8 * cola)
    ancho = 0.46 + 0.42 * costado * (1 - cana) - 0.08 * pie
    onda = 0.06 + 0.19 * L * costado * (1 - 0.15 * rampa(17, 13, y)) * (1 - 0.5 * cana)
    tono = np.tile(np.array(COLORES["pelo"]), (len(raiz), 1))
    tono = tono * (1 - 0.16 * panza - 0.10 * rampa(9, 2, y))[:, None]
    tono = mezclar(tono, "crema", 0.35 * pie + 0.55 * np.clip(ruido(raiz, 3.2, 2), 0, 1) * (0.3 + 0.7 * costado))
    # En el cuello, lo que tapa el collar se queda corto para que asome.
    collar = np.abs((raiz - NUCA[0]) @ NUCA[1])
    cruza = AZAR.random(len(L)) < 0.03  # Unos pocos lo cruzan por encima.
    vale = ~((collar < 0.75) & (cuello > 0.3)) | cruza
    L = np.where(~cruza & (cuello > 0.3) & ((raiz - NUCA[0]) @ NUCA[1] > 0), np.minimum(L, np.maximum((raiz - NUCA[0]) @ NUCA[1] - 0.75, 0.4)), L)
    # Los largos llevan más tramos: si no, no caben las ondas.
    partes = []
    for cuales, filas in ((vale & (L < 4.2), 4), (vale & (L >= 4.2), 8)):
        i = np.nonzero(cuales)[0]
        r = mechones(raiz[i], N[i], D[i], L[i], alza[i], cae[i], ancho[i], onda[i], tono[i], f, filas=filas)
        r["cuelga"] = np.repeat(np.clip((1 - cana - pie - cola - 0.6 * muslo) * costado * rampa(0.35, 0.0, np.abs(N[:, 2])), 0, 1)[i], r["por"])
        r["libre"] = (muslo * rampa(9, 15, y))[i]
        partes.append((r, nombres, W[i]))
    return partes


def pelaje_cabeza(o):
    """La cara redonda: el pelo sale en corro alrededor de la trufa, las cejas caen sobre los ojos y la barba va tostada."""
    f = lambda P: np.minimum(d_cabeza_gorda(P), cuerpo()[5][1](P))
    raiz, N, nombres, W = sembrar(o, lambda P, N: np.full(len(P), 10.5) + 4.0 * rampa(3, 6, P[:, 2] - CABEZA[2]) + 26 * (TRUFA(P) < 1.1) + 34 * (np.abs(P[:, 0]) < 1.5) * (P[:, 1] - CABEZA[1] < -0.3) * (P[:, 2] - CABEZA[2] > 6.6) + 8 * (P[:, 2] - CABEZA[2] > 6.5) + 7 * (P[:, 1] - CABEZA[1] > 3.2) * (P[:, 2] - CABEZA[2] > 0.5))
    N = grad(f, raiz)
    q = raiz - CABEZA
    x, y, z = q.T
    lado = np.sign(x) * rampa(0.0, 0.5, np.abs(x))
    morro = rampa(3.6, 5.6, z)
    nuca = rampa(0.5, -3.2, z)
    ceja = rampa(3.6, 4.3, y) * rampa(0.8, 2.6, z) * rampa(4.6, 3.6, np.abs(x)) * (1 - morro)
    copete = rampa(4.2, 5.4, y) * rampa(-2.5, 0.5, z) * rampa(3.6, 2.4, np.abs(x)) * (1 - ceja)
    mejilla = rampa(2.2, 4.2, np.abs(x)) * rampa(6.0, 4.6, y) * (1 - morro) * (1 - nuca)
    puente = morro * rampa(0.2, 1.3, y)
    barba = rampa(-0.9, -2.0, y) * rampa(2.5, 4.5, z)
    corro = v3(x, y + 0.6, -0.30 * np.ones(len(x)))
    corro[:, :2] = unir(corro[:, :2])
    D = corro.copy()
    # El del hocico sube hacia los lados, da la vuelta y cae largo por fuera de la boca.
    D = mez(D, v3(1.2 * lado, 0.5, -0.30), morro * (1 - puente))
    D = mez(D, v3(np.where(x > 0, 1.0, -1.0) * np.maximum(np.abs(lado), 0.45), 1.0 - 0.7 * rampa(1.6, 2.8, y), -0.55), puente)
    vuelta = unir(v3(-0.10 * lado, -1.0, 0.0)), 0.44 * morro * (1 - barba)
    D = mez(D, v3(0.75 * lado, -0.75, -0.2), 0.8 * mejilla)
    D = mez(D, v3(0.35 * np.clip(x / 1.5, -1, 1), -0.9, 0.12), barba)
    # La raya, en medio: sale de entre los ojos, sube y se abre a los lados en arco.
    D = mez(D, v3(1.0 * lado, 0.35, 0.35), ceja)
    D = mez(D, v3(0.8 * lado, 0.45, 0.2), copete)
    D = mez(D, v3(0.35 * lado, -0.75, -0.75), nuca)
    L = np.full(len(x), 3.9)
    L = L + (5.4 - L) * mejilla
    L = L + (7.0 - L) * morro
    L = L + (7.4 - 4.0 * rampa(1.5, 2.9, y) - L) * puente
    L = L + (3.4 - L) * barba
    L = L + (3.9 - L) * ceja
    L = L + (5.0 - L) * copete
    L = L + (3.8 + 1.0 * rampa(2.5, 4.2, np.abs(x)) - L) * nuca
    alza = np.radians(30 + 12 * mejilla + 8 * morro + 2 * puente + 8 * ceja + 6 * copete - 8 * nuca)
    cae = 0.36 + 0.16 * mejilla - 0.16 * morro + 0.30 * barba + 0.20 * ceja + 0.10 * copete + 0.05 * nuca
    # El bigote de encima de la boca, hacia los lados: si cayera, la taparía al abrirla.
    bigote = rampa(2.1, 1.2, np.abs(x)) * rampa(0.0, -0.5, y) * rampa(5.8, 6.8, z)
    D = mez(D, v3(np.where(x > 0, 1.0, -1.0), -0.55, 0.1), bigote)
    alza = alza * (1 - 0.3 * bigote)
    cae = cae * (1 - 0.5 * bigote)
    # Delante de las orejas, hacia arriba: tapa la mitad de abajo, como en la lámina.
    ante = rampa(4.6, 5.8, y) * rampa(1.9, 2.8, np.abs(x)) * rampa(-1.8, -0.4, z) * (1 - ceja)
    D = mez(D, v3(0.35 * lado, 0.9, 0.1), ante)
    L = L + (4.2 - L) * ante
    alza = alza + (np.radians(52) - alza) * ante
    cae = cae * (1 - 0.75 * ante)
    L *= np.clip(AZAR.normal(1, 0.15, len(L)), 0.6, 1.4)
    # Alrededor de los ojos, corto; y nada en los ojos, la trufa ni la boca.
    ojo = np.min([np.linalg.norm(q - OJO * (l, 1, 1), axis=1) for l in (1, -1)], 0)
    cerca = rampa(1.9, 1.15, ojo) * (1 - ceja)
    L = L * (1 - 0.45 * cerca)
    alza = alza * (1 - 0.6 * cerca)
    # Junto al ojo se peina apartándose de él: así llega hasta el borde sin taparlo.
    huye = q - OJO * np.stack((np.sign(x), np.ones(len(x)), np.ones(len(x))), 1)
    D = mez(D, unir(huye), 0.85 * cerca * rampa(0.9, 0.2, huye[:, 1]))
    trufa = TRUFA(raiz)
    L = L * (0.55 + 0.45 * rampa(0.0, 1.2, trufa + 1.0 * rampa(-0.3, -1.0, y)))
    # Debajo de la trufa cada pelo llega justo al borde del labio: la boca queda en una raya.
    labio = (np.abs(x) < 1.7) & (y < -0.4) & (z > 6.3)
    D = np.where((labio & (np.abs(x) < 1.3))[:, None], v3(1.5 * np.clip(x / 0.35, -1, 1), -1, 0.05), D)
    alza = np.where(labio, np.radians(16), alza)
    L = np.where(labio, np.minimum(L, np.clip((y + 2.3) * 1.35, 0.7, 1.7) * AZAR.uniform(0.7, 1.1, len(x))), L)
    vale = (ojo > 0.86) & (trufa > -0.12) & (HUECO(raiz) > 0.06) & ~((MANDIBULA(raiz) < 0.08) & (z > 4.0)) & (((raiz - NUCA[0]) @ NUCA[1]) > 0.75)
    ancho = (0.50 + 0.10 * mejilla - 0.10 * morro - 0.14 * cerca) * np.where(labio, 0.6, 1)
    onda = (0.08 + 0.12 * L) * (1 - 0.5 * np.maximum(ceja, copete)) * (1 - 0.35 * morro)
    tono = np.tile(np.array(COLORES["pelo"]), (len(x), 1))
    mancha = rampa(-0.3, -1.9, y) * rampa(3.2, 6.0, z) * (0.72 + 0.28 * ruido(raiz, 1.6, 2))
    tono = mezclar(tono, "tostado", np.maximum(0.5 * mancha, 0.6 * labio * rampa(-0.7, -1.7, y)))
    tono = mezclar(tono, "crema", 0.32 + 0.45 * np.clip(ruido(raiz, 2.2, 3), 0, 1))
    tono = tono * (1 + 0.07 * morro * np.clip(AZAR.normal(0, 1, len(x)), -2, 0.8))[:, None]
    # Por debajo de la barbilla, corto: si no, taparía el collar.
    hasta = np.maximum((raiz - NUCA[0]) @ NUCA[1] - 0.65, 0.4)
    L = np.where((y < -1.6) & (z < 4.5) & (np.abs(x) < 4.6), np.minimum(L, hasta * 1.15), L)
    i = np.nonzero(vale)[0]
    r = mechones(raiz[i], N[i], D[i], L[i], alza[i], cae[i], ancho[i], onda[i], tono[i], f, fino=0.08, filas=8, vuelta=(vuelta[0][i], (vuelta[1] * ~labio)[i]))
    tenir_barba(r)
    # Los que pasan por delante de un ojo sobran, menos unos pocos de las cejas.
    V = r["V"].reshape(len(i), -1, 3) - CABEZA
    V = np.concatenate((V, (V[:, 2:] + V[:, :-2]) / 2), 1)  # También entre tramo y tramo: los largos cruzarían sin que se notara.
    tapa, alta = np.zeros(len(i), bool), np.zeros(len(i), bool)
    for l in (1, -1):
        c = OJO * (l, 1, 1)
        m = unir(MIRA_OJO * (l, 1, 1))
        d = V - c
        largo = d @ m
        delante = (np.linalg.norm(d - largo[..., None] * m - np.array((0.22 * l, 0, 0)), axis=2) < 0.62) & (largo > 0.2)  # El rincón de dentro sí se tapa.
        abajo = (np.linalg.norm(d - largo[..., None] * m, axis=2) < 0.80) & (largo > 0.1) & (d[..., 1] < -0.1)
        tapa |= (delante & (d[..., 1] < 0.2)).any(1) | abajo.any(1)
        alta |= delante.any(1)
    # Y la trufa, siempre a la vista.
    d = V - (0, 0.5, 9.95)
    chata = (((d[..., 0] / 1.14) ** 2 + (d[..., 1] / np.where(d[..., 1] < 0, 0.86, 1.0)) ** 2 < 1) & (d[..., 2] > -0.2)).any(1)
    chata |= ((np.abs(V[..., 0]) > 0.9) & (np.abs(V[..., 1] - 0.65) < 0.65) & (V[..., 2] > 10.1)).any(1) & (AZAR.random(len(i)) > 0.2)  # Ni de perfil se la tapan.
    V = V[:, :r["por"]]
    boca = ((np.abs(V[..., 0]) < 1.0) & (np.abs(V[..., 1] + 2.2) < 0.07) & (V[..., 2] > 6.8)).any(1) & ~(labio[i] & (AZAR.random(len(i)) < 0.45))
    queda = ~((tapa & (AZAR.random(len(i)) > 0.01)) | (alta & (AZAR.random(len(i)) > 0.25)) | chata | boca)
    return quedarse(r, queda), nombres, W[i][queda]


def tenir_barba(r):
    """La barba va tostada por donde acaba cada pelo, no por donde nace: los que caen de más arriba también se manchan."""
    x, y, z = (r["V"] - CABEZA).T
    suyo = np.repeat(AZAR.uniform(-0.55, 0.55, len(x) // r["por"]), r["por"])  # Cada pelo empieza a su altura: sin raya.
    r["C"] = mezclar(r["C"], "tostado", 0.78 * rampa(-0.5, -3.3, y + suyo + 0.10 * np.abs(x)) * rampa(1.8, 6.5, z) * rampa(5.2, 2.6, np.abs(x)))


def quedarse(r, cuales):
    """Solo algunas tiras."""
    n, por = len(cuales), r["por"]
    k = int(cuales.sum())
    toma = lambda a: a.reshape(n, por, -1)[cuales].reshape(k * por, -1)
    filas = por // 2
    base = (np.arange(k)[:, None, None] * por + np.arange(filas - 1)[None, :, None] * 2 + np.array((0, 1, 3, 2))).reshape(-1, 4)
    return dict(t=r["t"], largo=toma(r["largo"])[:, 0], V=toma(r["V"]), UV=toma(r["UV"]), N=toma(r["N"]), C=toma(r["C"]), F=base, por=por)


def d_cabeza_gorda(P):
    """La cabeza sin huecos, con la mandíbula: sobre esto se peina."""
    return fundir([f(P) for _, f in cabeza()] + [MANDIBULA(P)], 1.0)


def pelaje_barbilla(o):
    f = d_cabeza_gorda
    raiz, N, nombres, W = sembrar(o, lambda P, N: np.where(HUECO(P) > 0.12, 9.0 + 16 * (P[:, 2] - CABEZA[2] > 6), 0))
    N = grad(MANDIBULA, raiz)
    n = len(raiz)
    q = raiz - CABEZA
    L = (2.6 - 1.1 * rampa(6.5, 4.5, q[:, 2])) * np.clip(AZAR.normal(1, 0.15, n), 0.6, 1.4)
    tono = mezclar(np.tile(np.array(COLORES["pelo"]), (n, 1)), "tostado", 0.7 * rampa(3, 6, q[:, 2]))
    r = mechones(raiz, N, v3(0.3 * np.clip(q[:, 0] / 1.5, -1, 1), -0.5, -0.5), L, np.full(n, math.radians(38)), np.full(n, 0.35), np.full(n, 0.5), np.full(n, 0.06), tono, MANDIBULA, fino=0.05)
    tenir_barba(r)
    return r, nombres, W


def pelaje_oreja(o, l):
    """Pelusa por detrás y flecos en la base; la punta, limpia."""
    P0 = SITIO["oreja_" + ("i" if l > 0 else "d")]
    c = np.empty(len(o.data.vertices) * 4, np.float32)
    o.data.color_attributes["Color"].data.foreach_get("color", c)
    raiz, N, nombres, W = sembrar(o, lambda P, N: np.where((P - CABEZA)[:, 1] > 3.6, 19.0, 0))
    alto = (raiz - P0)[:, 1]
    fuera = l * (raiz - P0)[:, 0]
    delante = N[:, 2] > 0.25
    v = np.clip((alto + 0.1) / OREJA["alto"], 0, 1)
    u = (fuera - 0.15 - OREJA["cae"] * v) / (OREJA["ancho"] * (1 - v ** 1.55) ** 0.85 + 0.05)
    filo = np.abs(u) > 0.72 - 0.25 * (alto < 2.5)
    vale = np.where(delante & ~filo, False, True) & (alto < 7.7)
    i = np.nonzero(vale)[0]
    raiz, N, W, alto, delante, filo = raiz[i], N[i], W[i], alto[i], delante[i], filo[i]
    n = len(i)
    base = rampa(5.2, 0.8, alto)
    L = np.where(delante & ~filo, 0.7, 0.85 + 2.0 * base) * np.clip(AZAR.normal(1, 0.18, n), 0.5, 1.5)
    D = v3(l * np.where(delante, 0.35, 0.16), 0.8 - 0.25 * base, np.where(delante, 0.3, -0.35))
    alza = np.radians(9 + 14 * base)
    tono = np.tile(np.array(COLORES["pelo"]), (n, 1))
    f = lambda P: np.full(P.shape[:-1], 9.0)
    r = mechones_sueltos(raiz, N, D, L, alza, tono)
    return r, nombres, W


def mechones_sueltos(raiz, N, D, L, alza, tono):
    lejos = lambda P: np.full(len(P), 9.0) + 1e-3 * P[:, 1]
    n = len(raiz)
    r = mechones(raiz, N, D, L, alza, np.full(n, 0.06), np.full(n, 0.28), np.full(n, 0.05), tono, lejos, filas=4)
    # Hacia arriba: echadas atrás, el sol les da por detrás y siguen blancas.
    r["N"] = np.repeat(unir(N + HACIA_EL_SOL), 8, 0)
    return r


def hacer_pelo(piezas):
    """Todas las tiras en una sola malla: un solo dibujo para la gráfica."""
    partes = [*pelaje_cuerpo(piezas["cuerpo"]), pelaje_cabeza(piezas["cabeza"]), pelaje_barbilla(piezas["mandibula"]), pelaje_oreja(piezas["oreja_i"], 1), pelaje_oreja(piezas["oreja_d"], -1)]
    junto = {k: [] for k in ("V", "UV", "N", "C", "F")}
    pesos, medida = {}, []
    n = 0
    total = sum(len(r["V"]) for r, _, _ in partes)
    for r, nombres, W in partes:
        for k in ("V", "UV", "N", "C"):
            junto[k].append(r[k])
        junto["F"].append(r["F"] + n)
        W = W.copy()
        if W.shape[1] > 4:
            W[W < np.sort(W, 1)[:, -4][:, None]] = 0
        W /= W.sum(1, keepdims=True)
        W = np.repeat(W, r["por"], 0)
        if "libre" in r:
            # El faldón cuelga del tronco: si siguiera entero al muslo, se abriría un hueco en la ingle a cada paso.
            pasa = np.repeat(r["libre"], r["por"]) * (0.75 * np.tile(r["t"], len(r["libre"])))
            for j, k in enumerate(nombres):
                if k.endswith("_raiz"):
                    va = nombres.index("pecho" if k[4] in "01" else "lomo")
                    W[:, va] += W[:, j] * pasa
                    W[:, j] *= 1 - pasa
        for j, k in enumerate(nombres):
            pesos.setdefault(k, np.zeros(total))[n:n + len(r["V"])] = W[:, j]
        medida.append(np.stack((r["largo"] * r.get("cuelga", 0), r["largo"]), 1) / 10)
        n += len(r["V"])
    V, UV, NN, C, F = (np.concatenate(junto[k]) for k in ("V", "UV", "N", "C", "F"))
    me = bpy.data.meshes.new("pelo")
    me.from_pydata(a_blender(V).tolist(), [], F.tolist())
    o = bpy.data.objects.new("pelo", me)
    bpy.context.scene.collection.objects.link(o)
    capa = me.uv_layers.new(name="UVMap")
    vs = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", vs)
    capa.data.foreach_set("uv", UV[vs].astype(np.float32).ravel())
    # Cuánto mide cada mechón (en decímetros): el primero, solo si cuelga del tronco. Lo usa src/pelaje.ts.
    largos = np.concatenate(medida)
    largos[:, 1] = 1 - largos[:, 1]  # Al exportar se le da la vuelta a la segunda.
    me.uv_layers.new(name="largo").data.foreach_set("uv", largos[vs].astype(np.float32).ravel())
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(np.stack((NN[:, 0], -NN[:, 2], NN[:, 1]), 1).tolist())
    pesar(o, pesos)
    pintar(o, C)
    print("PELO", len(V), "vertices", len(F) * 2, "triangulos")
    return o


def material(nombre, aspero, brillo=0.5):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = aspero
    p.inputs["Specular IOR Level"].default_value = brillo
    c = m.node_tree.nodes.new("ShaderNodeVertexColor")
    c.layer_name = "Color"
    m.node_tree.links.new(c.outputs["Color"], p.inputs["Base Color"])
    return m


def juntar(objetos, nombre):
    """Las piezas de un mismo material, en una sola: menos dibujos para la gráfica."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objetos:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objetos[0]
    bpy.ops.object.join()
    objetos[0].name = nombre
    return objetos[0]


def esqueleto(objetos):
    datos = bpy.data.armatures.new("esqueleto")
    rig = bpy.data.objects.new("esqueleto", datos)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for k, m in REPOSO.items():
        b = datos.edit_bones.new(k)
        x, y, z = m[:3, 3]
        b.head = (x, -z, y)
        b.tail = (x, -z, y + 0.03)
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objetos:
        o.parent = rig
        o.modifiers.new("Armature", "ARMATURE").object = rig
    rig["reposo"] = json.dumps({k: [round(float(c), 6) for c in m.T.ravel()] for k, m in REPOSO.items()})
    return rig


def fotos(carpeta):
    """Los cuatro lados y la cara, rectos y a la misma escala que la lámina."""
    e = bpy.context.scene
    e.render.engine = "BLENDER_EEVEE"
    e.world = bpy.data.worlds.new("fondo")
    e.world.use_nodes = True
    e.world.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.42, 0.42, 1)
    for giro, fuerza in (((50, 0, 35), 2.2), ((60, 0, -60), 1.0), ((60, 0, 170), 0.8)):
        s = bpy.data.objects.new("sol", bpy.data.lights.new("sol", "SUN"))
        s.data.energy, s.data.angle = fuerza, 0.3
        s.rotation_euler = [math.radians(v) for v in giro]
        e.collection.objects.link(s)
    e.view_settings.view_transform = "Standard"
    camara = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    e.collection.objects.link(camara)
    e.camera = camara
    camara.data.type = "ORTHO"
    for nombre, desde, centro, ancho, tam in (
        ("frente", (0, 0, 1), (0, 22, 0), 26, (420, 760)), ("lado", (-1, 0, 0), (0, 22, 5), 66, (1066, 760)), ("detras", (0, 0, -1), (0, 22, 0), 26, (420, 760)), ("arriba", (0, 1, 0), (0, 22, 5), 26, (420, 1066)),
        ("cara_frente", (0, 0, 1), (0, 36, 20), 20, (760, 760)), ("cara_lado", (-1, 0, 0), (0, 36, 22), 24, (900, 760)), ("cara_medio", (0.6, 0.25, 0.75), (0, 36, 22), 22, (820, 760))):
        d, c = np.array(desde, float), np.array(centro, float) / 100
        d /= np.linalg.norm(d)
        p = c + d * 2
        camara.location = (p[0], -p[2], p[1])
        camara.rotation_euler = Vector((d[0], -d[2], d[1])).to_track_quat("Z", "Y").to_euler() if desde != (0, 1, 0) else (0, 0, math.pi)
        camara.data.ortho_scale = max(ancho, ancho * tam[1] / tam[0]) / 100
        e.render.resolution_x, e.render.resolution_y = tam
        e.render.filepath = os.path.join(carpeta, nombre + ".png")
        bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    vale = lambda k: args[args.index(k) + 1] if k in args else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pelo, humedo = material("sofi", 0.62), material("sofi-humedo", 0.2)
    piezas = []
    for m, os_ in ((pelo, [hacer_cuerpo(), hacer_cabeza(), hacer_mandibula(), *hacer_orejas(), hacer_collar(), *hacer_unas()]), (humedo, [*hacer_ojos(), *hacer_boca()])):
        for o in os_:
            o.data.materials.append(m)
            piezas.append(o)
    if "--pelado" not in sys.argv:
        mechon = material("pelo", 0.62, 0.3)
        nodos, p = mechon.node_tree, mechon.node_tree.nodes["Principled BSDF"]
        img = nodos.nodes.new("ShaderNodeTexImage")
        img.image = bpy.data.images.load(os.path.join(AQUI, "sofi", "mechones.png"))
        por = nodos.nodes.new("ShaderNodeMix")
        por.data_type, por.blend_type = "RGBA", "MULTIPLY"
        por.inputs["Factor"].default_value = 1
        nodos.links.new(img.outputs["Color"], por.inputs["A"])
        nodos.links.new(next(x for x in nodos.nodes if x.type == "VERTEX_COLOR").outputs["Color"], por.inputs["B"])
        nodos.links.new(por.outputs["Result"], p.inputs["Base Color"])
        nodos.links.new(img.outputs["Alpha"], p.inputs["Alpha"])
        mechon.surface_render_method = "DITHERED"
        o = hacer_pelo({o.name: o for o in piezas})
        o.data.materials.append(mechon)
        piezas.append(o)
    secas, humedas, tiras = ([o for o in piezas if o.data.materials[0].name == m] for m in ("sofi", "sofi-humedo", "pelo"))
    piezas = [juntar(secas, "piel"), juntar(humedas, "humedo"), *tiras]
    esqueleto(piezas)
    if vale("--glb"):
        bpy.ops.export_scene.gltf(filepath=vale("--glb"), export_format="GLB", export_extras=True, export_animations=False, export_yup=True, export_normals=True, export_vertex_color="ACTIVE", export_influence_nb=4, export_image_format="WEBP", export_image_quality=88,
                                  export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=13, export_draco_generic_quantization=12)
        print("GLB", os.path.getsize(vale("--glb")) // 1000, "KB")
    if vale("--fotos"):
        fotos(vale("--fotos"))


main()

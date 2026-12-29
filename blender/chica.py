"""Genera a la chica del látigo, la primera enemiga con cuerpo de verdad. Usa el esqueleto y las herramientas de luchador.py, con sus propias medidas.

Uso (Blender 5.3 con el complemento MPFB):
  blender --background --python blender/chica.py -- [--glb SALIDA] [--capturas CARPETA] [--blend SALIDA]
"""
import argparse
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import luchador as L
import protagonista as base

# --- Aspecto ----------------------------------------------------------------
# Adulta de unos treinta, alta, atlética y de piernas largas.
FENOTIPO = {
    "gender": 0.0, "age": 0.55, "muscle": 0.62, "weight": 0.44, "proportions": 0.95, "height": 0.7, "cupsize": 0.68, "firmness": 0.95,
    "race": {"asian": 0.0, "caucasian": 0.5, "african": 0.5},
}
RASGOS = {
    "measure-waist-circ-decr": 0.5,
    "measure-hips-circ-incr": 0.2,
    "buttocks-volume-incr": 0.25,
    "stomach-tone-incr": 0.5,
    "measure-neck-circ-decr": 0.2,
    "breast-trans-up": 0.5,
}
LADOS = {"upperarm-shoulder-muscle-decr": 0.2, "hand-scale-incr": 0.45, "upperarm-fat-decr": 0.5, "upperarm-muscle-decr": 0.6}
PIEL, CEJAS = "young_african_female", "eyebrow010"

# --- Medidas ----------------------------------------------------------------
# Las del muñeco (src/muneco.ts), menos los hombros y el tobillo; en el juego va a escala TALLA.
TALLA = 0.92
L.HOMBRO, L.CLAVICULA = 0.172, 0.04
L.ESCALA = 1.0
L.BRAZO, L.ANTEBRAZO = L.BRAZO * 0.93, L.ANTEBRAZO * 0.99  # Los de la lámina.
TACON = 0.105  # Lo que levanta el talón, en metros del muñeco.
EMPEINE = math.radians(38)  # Lo que se inclina el pie dentro de la bota.


def poner_de_puntillas(rig, mallas):
    """El pie de la bota de tacón: el empeine baja y los dedos siguen planos. Queda como postura de reposo."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    for lado in ("Left", "Right"):
        for hueso, cuanto in (("Foot", EMPEINE), ("ToeBase", -EMPEINE)):
            b = rig.pose.bones[L.H + lado + hueso]
            sitio = rig.matrix_world @ b.matrix
            giro = Matrix.Rotation(cuanto, 4, "X")
            quieto = Matrix.Translation(sitio.translation)
            b.matrix = rig.matrix_world.inverted() @ quieto @ giro @ quieto.inverted() @ sitio
            bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in mallas:
        vista = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        co = np.zeros(len(o.data.vertices) * 3, np.float32)
        vista.data.vertices.foreach_get("co", co)
        o.data.vertices.foreach_set("co", co)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply()
    bpy.ops.object.mode_set(mode="OBJECT")


# --- Vestida ------------------------------------------------------------------
# Es un solo bloque: la ropa es la propia malla, tensada, partida por sus bordes y levantada. Debajo no hay cuerpo.
PUNTO = 1.955 / 970  # Metros del muñeco por punto de la lámina.
SUELA = 979


def alto_de(y):
    return (SUELA - y) * PUNTO


# Alturas de la lámina: el escote, la chaquetilla por detrás, la liga y las botas.
ESCOTE, FALDON, LIGA, MEDIA, CANA, TOBILLO = (alto_de(y) for y in (226, 268, 474, 500, 582, 868))
ENTREPIERNA = alto_de(468)


class Tela:
    """La malla en números, para darle forma por zonas."""

    def __init__(self, cuerpo):
        self.malla = m = cuerpo.data
        self.n = n = len(m.vertices)
        self.X = np.zeros(n * 3, np.float32)
        m.vertices.foreach_get("co", self.X)
        self.X = self.X.reshape(-1, 3).astype(float)
        nombres = {g.index: g.name for g in cuerpo.vertex_groups}
        self.pesos = {k: np.zeros(n) for k in nombres.values()}
        for w in m.vertices:
            for g in w.groups:
                self.pesos[nombres[g.group]][w.index] = g.weight
        de = lambda *k: sum((v for q, v in self.pesos.items() if q.startswith(k)), np.zeros(n))
        self.brazo = de("brazo", "antebrazo", "mano", "dedo")
        self.pierna = de("muslo", "pierna", "pie", "punta")
        self.cabeza = de("nuca", "cuello")
        self.mano = de("mano", "dedo")
        self.aristas = np.array([e.vertices[:] for e in m.edges])
        self.cuenta = np.maximum(np.bincount(self.aristas.ravel(), minlength=n), 1)[:, None]

    def alisar(self, cuanto, veces):
        A, Y = self.aristas, self.X
        for paso in range(veces):
            media = np.zeros_like(Y)
            np.add.at(media, A[:, 0], Y[A[:, 1]])
            np.add.at(media, A[:, 1], Y[A[:, 0]])
            Y = Y + (0.55 if paso % 2 == 0 else -0.5) * cuanto[:, None] * (media / self.cuenta - Y)
        self.X = Y

    def tensar(self, cuales, desde, hasta, cuanto, centro=None):
        """La tela va de saliente a saliente: a cada altura, el contorno pasa a ser el que lo envuelve todo, sin entrantes."""
        X, paso = self.X, 0.012
        alturas = np.arange(desde, hasta + paso, paso)
        R = []
        rumbos = np.linspace(-np.pi, np.pi, 73)[:-1]
        c = np.array([X[cuales, 0].mean() if centro is None else centro, 0])
        medios = []
        for z in alturas:
            q = X[cuales & (np.abs(X[:, 2] - z) < 0.016)][:, :2]
            if len(q) < 8:
                R.append(np.full(72, np.nan))
                medios.append(np.nan)
                continue
            y0 = (q[:, 1].min() + q[:, 1].max()) / 2
            q = q - (c[0], y0)
            # Hasta dónde llega el envoltorio en cada rumbo.
            d = np.stack((np.cos(rumbos), np.sin(rumbos)), 1)
            apoyo = (q @ d.T).max(0)
            R.append(np.min(np.where(np.cos(rumbos[:, None] - rumbos) > 0.08, apoyo[None] / np.maximum(np.cos(rumbos[:, None] - rumbos), 0.08), np.inf), 1))
            medios.append(y0)
        R, medios = np.array(R), np.array(medios)
        vale = ~np.isnan(medios)
        for i in np.nonzero(cuales & (X[:, 2] > desde) & (X[:, 2] < hasta))[0]:
            y0 = np.interp(X[i, 2], alturas[vale], medios[vale])
            v = X[i, :2] - (c[0], y0)
            r, a = np.hypot(*v), math.atan2(v[1], v[0])
            k = np.interp(X[i, 2], alturas[vale], np.arange(len(alturas))[vale])
            f0 = R[int(k)]
            f1 = R[min(int(k) + 1, len(R) - 1)]
            j = (a + np.pi) / (2 * np.pi) * 72
            ja, jb = int(j) % 72, (int(j) + 1) % 72
            en = lambda f: f[ja] * (1 - j % 1) + f[jb] * (j % 1)
            meta = np.nan_to_num(en(f0) * (1 - k % 1) + en(f1) * (k % 1), nan=r)
            if r > 0.02 and meta > r:
                X[i, :2] += v / r * (meta - r) * cuanto(X[i, 2], a)

    def ensanchar(self, tabla, cuales, centro):
        """Ajusta el ancho a la lámina: (alto, veces de ancho, veces de fondo)."""
        T = np.array(sorted(tabla))
        X = self.X
        z = X[:, 2]
        for eje, col in ((0, 1), (1, 2)):
            c = centro[eje] if np.ndim(centro[eje]) == 0 else centro[eje][cuales]
            X[cuales, eje] = c + (X[cuales, eje] - c) * np.interp(z[cuales], T[:, 0], T[:, col])


# El perfil de la lámina: a cada altura, hasta dónde llega el cuerpo por detrás y por delante.
POR_DETRAS = ((140, 728), (150, 727), (165, 714), (180, 704), (200, 699), (215, 700), (230, 705), (260, 721), (280, 734), (300, 745), (320, 751), (340, 750), (356, 741), (366, 727.5), (376, 715.5), (386, 707), (396, 701.6), (404, 699), (412, 697), (420, 695.7), (428, 694.6), (436, 694.4), (444, 693.6), (452, 695),
              (460, 698.6), (468, 703.8), (476, 710.5), (484, 716), (500, 720), (540, 723), (580, 727), (620, 731), (660, 730), (700, 725), (740, 724), (780, 730), (800, 735), (840, 739), (868, 736))
POR_DELANTE = ((140, 786), (150, 786), (165, 785), (180, 788), (200, 806), (215, 829), (230, 845), (245, 850), (258, 849), (268, 844), (280, 842), (300, 841), (320, 838), (340, 839), (360, 839), (380, 838), (400, 833),
               (420, 828), (440, 829), (460, 831), (480, 832), (500, 830), (540, 826), (580, 820), (620, 813), (660, 804), (700, 796), (760, 794), (800, 793), (840, 794), (868, 795))
PLOMADA = 762  # Lo que en la lámina, de perfil, cae sobre el eje del muñeco.


def perfilar(t):
    """Lleva el contorno de perfil al de la lámina."""
    X = t.X
    quieto = np.clip(1 - t.brazo / 0.7, 0, 1)
    ys = np.arange(140, 869, 4.0)
    hay = []
    for y in ys:
        q = X[(np.abs(X[:, 2] - alto_de(y)) < 0.013) & (t.brazo < 0.3), 1]
        hay.append((q.max(), q.min()) if len(q) else (np.nan, np.nan))
    hay = np.array(hay)
    vale = ~np.isnan(hay[:, 0])
    hay = np.stack([np.interp(ys, ys[vale], hay[vale, k]) for k in (0, 1)], 1)
    hay = np.stack([np.convolve(np.pad(hay[:, k], 1, "edge"), (0.25, 0.5, 0.25), "valid") for k in (0, 1)], 1)
    quiere = np.stack([-(np.interp(ys, *np.array(T).T) - PLOMADA) * PUNTO for T in (POR_DETRAS, POR_DELANTE)], 1)
    y = SUELA - X[:, 2] / PUNTO
    a, b, c, d = (np.interp(y, ys, q) for q in (hay[:, 0], hay[:, 1], quiere[:, 0], quiere[:, 1]))
    nuevo = c + (X[:, 1] - a) / (b - a) * (d - c)
    X[:, 1] += (nuevo - X[:, 1]) * quieto


def afinar(cuerpo):
    """Más malla donde va la ropa; manos y cabeza se quedan como están."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    capa = bm.verts.layers.deform.active
    no = {g.index for g in cuerpo.vertex_groups if g.name.startswith(("mano", "dedo", "punta", "pie", "cuello"))}
    libre = {v for v in bm.verts if sum(p for g, p in v[capa].items() if g in no) < 0.3}
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.verts[0] in libre and e.verts[1] in libre], cuts=1, use_grid_fill=True, smooth=0.7)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(cuerpo.data)
    bm.free()


def dar_forma(cuerpo, huesos):
    t = Tela(cuerpo)
    X = t.X
    tronco = (t.brazo < 0.35) & (t.cabeza < 0.5)
    sube = L.rampa(0.2, 0.0, np.abs(X[:, 0]) * 1.6 + np.abs(X[:, 2] - ENTREPIERNA) * 0.8)
    X[:, 2] += 0.045 * sube * (t.pierna + t.pesos["pelvis"] > 0.5)
    # Todo lo que va vestido se alisa antes de tensarlo.
    t.alisar(np.where(t.mano > 0.3, 0, 1.0), 40)
    X = t.X
    t.tensar(tronco, ENTREPIERNA + 0.035, ESCOTE + 0.02, lambda z, a: float(L.rampa(ENTREPIERNA + 0.035, ENTREPIERNA + 0.09, z)) * (0.55 if z > alto_de(300) and a < 0 else 1))
    cabeza = t.cabeza > 0.5
    t.tensar(cabeza, X[cabeza, 2].min(), X[cabeza, 2].max(), lambda z, a: 1)
    for s, signo in (("i", 1), ("d", -1)):
        pierna = (t.pierna > 0.5) & (X[:, 0] * signo > 0)
        ingle, rodilla, tobillo = (np.array(huesos[k + s]["va"]) for k in ("muslo_", "pierna_", "pie_"))
        a = [tobillo, rodilla, ingle]
        eje = [np.interp(X[:, 2], [q[1] for q in a], v) for v in ([q[0] for q in a], [-q[2] for q in a])]
        t.ensanchar([(0, 1.2, 1.24), (alto_de(860), 1.2, 1.24), (alto_de(780), 1.12, 1.1), (alto_de(640), 1.12, 1.08), (alto_de(560), 1.13, 1.06), (alto_de(500), 1.06, 1.02), (alto_de(440), 1, 1)], pierna, eje)
    t.alisar(np.where((t.mano > 0.3), 0, 1.0), 6)
    # Las caderas de la lámina, de frente.
    y = SUELA - t.X[:, 2] / PUNTO
    t.X[:, 0] *= 1 + (np.interp(y, (195, 235, 290, 310, 325, 340, 355, 368, 385, 425), (0, -0.06, -0.11, -0.13, -0.11, -0.05, 0.05, 0.10, 0.07, 0))) * np.clip(1 - t.brazo * 2, 0, 1)
    perfilar(t)
    t.alisar(np.where((t.mano > 0.3), 0, 1.0), 4)
    t.malla.vertices.foreach_set("co", t.X.astype(np.float32).ravel())
    t.malla.update()


def quitar_pies(cuerpo):
    """Fuera los pies: los pone `botas`."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    caras = [f for f in bm.faces if f.calc_center_median().z < TOBILLO + 0.1]
    geom = set(caras) | {e for f in caras for e in f.edges} | {v for f in caras for v in f.verts}
    bmesh.ops.bisect_plane(bm, geom=list(geom), dist=1e-5, plane_co=(0, 0, TOBILLO), plane_no=(0, 0, 1))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < TOBILLO - 1e-4], context="VERTS")
    bm.to_mesh(cuerpo.data)
    bm.free()


def comprobar(cuerpo):
    """Va vestida siempre: sin sus prendas, no se fotografía ni se exporta."""
    nombres = [m.name for m in cuerpo.data.materials]
    caras = [nombres[f.material_index] for f in cuerpo.data.polygons]
    faltan = [k for k in ("cuero", "chaqueta", "bota", "banda", "media") if caras.count(k) < 40]
    pecho = [f for f, k in zip(cuerpo.data.polygons, caras) if k == "piel" and ENTREPIERNA + 0.2 < f.center.z < ESCOTE - 0.05 and f.center.y < 0]
    if faltan or pecho:
        raise SystemExit(f"SIN VESTIR: {faltan} {len(pecho)}")
    print("VESTIDA", {k: caras.count(k) for k in nombres})


# La bota de perfil, en puntos de la lámina: arriba o delante, abajo o detrás, y la mitad de su ancho.
BOTA = (((793, 866), (741, 864), 19), ((802, 884), (731, 881), 20.5), ((807, 893), (727.5, 890), 21), ((810.5, 904), (729, 902), 21), ((813, 915), (748, 914), 20.5), ((815, 929), (760, 927), 20.5), ((820, 940), (767, 941), 21.5),
        ((828, 949), (775, 960), 23.5), ((836, 954), (786, 973), 25), ((845, 959.5), (802, 979), 24.5), ((853, 965), (824, 979), 17), ((860, 969.5), (846, 979), 9), ((866, 976), (864, 979), 2.2))
CUNA = (0, 0, 0, 0, 0, 0.1, 0.3, 0.6, 0.85, 1, 1, 1, 1)  # Cuánto tiene cada aro de puntera: tejadillo por arriba y suela plana.
MEDIO_ARO = ((0, 0), (0.04, 0.28), (0.15, 0.56), (0.32, 0.79), (0.52, 0.94), (0.72, 1.0), (0.88, 0.99), (0.905, 1.06), (0.995, 1.06), (1, 0.55), (1, 0))
TACO = ((889, 733, 756, 13, 0.80), (895, 727.3, 759, 18.6, 0.80), (897, 727.2, 759, 18.8, 0.80), (912, 728.8, 758, 16.6, 0.6), (930, 730, 756, 15, 0.25), (976, 730.5, 754, 14, 0), (979, 731.5, 753, 13.2, 0))
CANILLA = 762


def lleva_pierna(v, capa, indice, s):
    return any(indice[k + s] in v[capa] for k in ("pierna_", "pie_"))


def botas(cuerpo, huesos):
    from casco import remuestra
    """El pie de cada bota, de una pieza con el cuerpo: punta afilada y tacón un poco ancho."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    capa = bm.verts.layers.deform.active
    indice = {g.name: g.index for g in cuerpo.vertex_groups}
    material = list(COLORES).index("bota")
    for s, signo in (("i", 1), ("d", -1)):
        borde = [v.co for v in bm.verts if TOBILLO - 1e-3 < v.co.z < TOBILLO + 0.012 and v.co.x * signo > 0 and any(e.is_boundary for e in v.link_edges)]
        medio = sum(borde, Vector()) / len(borde)
        medio.y = 0.0
        for v in bm.verts:
            if v.co.x * signo > 0 and v.co.z < alto_de(790) and lleva_pierna(v, capa, indice, s):
                v[capa].clear()
                v[capa][indice["pierna_" + s]] = 1
        abre = math.radians(7) * signo

        def en(x, lado, y):
            adelante = (x - CANILLA) * PUNTO
            return Vector((medio.x + lado * math.cos(abre) + adelante * math.sin(abre), medio.y - adelante * math.cos(abre) + lado * math.sin(abre), alto_de(y)))

        aros = []
        # Los aros de la tabla, con otros en medio para que el contorno salga curvo.
        tabla = np.array([(*a, *b, c, k) for (a, b, c), k in zip(BOTA, CUNA)], float)
        for x0, y0, x1, y1, ancho, cuna in remuestra(tabla, 27):
            aro = []
            for k in range(20):
                a = 2 * math.pi * k / 20
                u, w = math.cos(a), math.sin(a)
                # Por la suela, plana.
                plano = 0.72 if y1 > 940 and u < 0 else 1.0
                c, l = math.copysign(abs(u) ** plano, u), math.copysign(abs(w) ** (0.8 if u < 0 and y1 > 940 else 1), w)
                baja, fuera = MEDIO_ARO[min(k, 20 - k)]
                c, l = c * (1 - cuna) + (1 - 2 * baja) * cuna, l * (1 - cuna) + (fuera if k <= 10 else -fuera) * cuna
                aro.append(bm.verts.new(en((x0 + x1) / 2 + (x0 - x1) / 2 * c, ancho * PUNTO * l, (y0 + y1) / 2 + (y0 - y1) / 2 * c)))
            if not aros:  # El primero va cosido al borde de la caña.
                for v in aro:
                    va = Vector((v.co.x - medio.x, v.co.y - medio.y))
                    d = va.normalized()
                    v.co = max(borde, key=lambda q: (Vector((q.x - medio.x, q.y - medio.y)).normalized()).dot(d)).copy()
            aros.append(aro)
        # El tacón nace en cuesta, siguiendo el talón, y se afina hacia abajo.
        tacon = []
        for y, a, b, h, cuesta in TACO:
            aro = []
            for q in range(16):
                g = 2 * math.pi * (q + 0.5) / 16
                x = (a + b) / 2 + (b - a) / 2 * math.copysign(abs(math.cos(g)) ** 0.55, math.cos(g))
                aro.append(bm.verts.new(en(x, h * math.copysign(abs(math.sin(g)) ** 0.6, math.sin(g)) * PUNTO, y + cuesta * (x - a))))
            tacon.append(aro)
        caras = []
        for tira in (aros, tacon):
            for p, q in zip(tira, tira[1:]):
                for k in range(len(p)):
                    j = (k + 1) % len(p)
                    caras.append(bm.faces.new((p[k], p[j], q[j], q[k])))
        caras += [bm.faces.new(aros[-1]), bm.faces.new(tacon[-1])]
        for f in caras:
            f.material_index, f.smooth = material, True
        punta = alto_de(945)
        tacos = {v for a in tacon for v in a}
        for v in [v for a in aros + tacon for v in a]:
            delante = (medio.y - v.co.y) / PUNTO + CANILLA
            k = float(L.rampa(800, 818, delante)) * (v.co.z < punta)
            # Arriba sigue a la caña, y al bajar se lo va quedando el pie: así no se abre por la costura.
            cana = float(L.rampa(alto_de(912), alto_de(872), v.co.z)) if v not in tacos else 0
            v[capa][indice["pierna_" + s]] = cana
            v[capa][indice["pie_" + s]] = 1 - k - cana
            if k > 0:
                v[capa][indice["punta_" + s]] = k
        bmesh.ops.recalc_face_normals(bm, faces=caras)
    bm.to_mesh(cuerpo.data)
    bm.free()


COLORES = {"piel": ((0.36, 0.21, 0.15), 0.5, 0), "cuero": ((0.014, 0.014, 0.016), 0.28, 0), "chaqueta": ((0.018, 0.018, 0.02), 0.36, 0), "puno": ((0.016, 0.016, 0.018), 0.36, 0), "media": ((0.16, 0.10, 0.08), 0.6, 0),
           "banda": ((0.016, 0.016, 0.018), 0.36, 0), "bota": ((0.016, 0.016, 0.018), 0.34, 0), "piel_cara": ((0.33, 0.19, 0.14), 0.5, 0), "capucha": ((0.012, 0.012, 0.013), 0.9, 0), "casco": ((0.012, 0.012, 0.013), 0.22, 0),
           "mascara": ((0.014, 0.014, 0.015), 0.33, 0), "cristal": ((0.01, 0.01, 0.012), 0.1, 0), "metal": ((0.6, 0.6, 0.6), 0.35, 0.9), "cremallera": ((0.45, 0.43, 0.4), 0.4, 0.9), "hueco": ((0.004, 0.004, 0.004), 0.8, 0)}


def pesar_cabeza(o, huesos):
    """La cabeza entera va con su hueso; el cuello alto se reparte hasta el pecho."""
    grupos = {k: o.vertex_groups.new(name=k) for k in ("cuello", "nuca", "pecho")}
    for v in o.data.vertices:
        a, b = float(L.rampa(1.72, 1.765, v.co.z)), float(L.rampa(1.64, 1.70, v.co.z))
        if v.co.y < -0.055:
            a = 1.0
        for k, p in (("cuello", a), ("nuca", (1 - a) * b), ("pecho", (1 - a) * (1 - b))):
            if p > 0.004:
                grupos[k].add([v.index], p, "REPLACE")


def vestir(cuerpo, huesos, rig):
    import casco
    import retratar
    import traje
    X = np.array([v.co[:] for v in cuerpo.data.vertices])
    F = np.array([list(f.vertices) + [-1] * (4 - len(f.vertices)) for f in cuerpo.data.polygons if min(cuerpo.data.vertices[i].co.z for i in f.vertices) > 1.66])
    # Antes que las caras: al vaciar los materiales se borra cuál lleva cada una.
    cuerpo.data.materials.clear()
    for k, (color, rugoso, metal) in COLORES.items():
        m = bpy.data.materials.new(k)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*color, 1)
        b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rugoso, metal
        cuerpo.data.materials.append(m)
    pieles = list(COLORES)
    assert tuple(pieles[:len(traje.ZONAS)]) == traje.ZONAS
    afinar(cuerpo)
    dar_forma(cuerpo, huesos)
    quitar_pies(cuerpo)
    botas(cuerpo, huesos)
    retratar.postura(rig, "traje", retratar.POSTURAS)
    traje.posar(cuerpo, rig)
    traje.cortar(cuerpo, rig)
    piezas = traje.poner(cuerpo, rig, pieles, POR_DETRAS, POR_DELANTE)
    traje.heredar(piezas, cuerpo)
    traje.quitar_canas(cuerpo)
    traje.quitar_mangas(cuerpo, rig)
    for o in (cuerpo, piezas):
        traje.posar(o, rig, True)
    cabeza = casco.hacer(X, F, pieles)
    pesar_cabeza(cabeza, huesos)
    bpy.ops.object.select_all(action="DESELECT")
    for o in (piezas, cabeza, cuerpo):
        o.select_set(True)
    bpy.context.view_layer.objects.active = cuerpo
    bpy.ops.object.join()
    comprobar(cuerpo)


def argumentos():
    propios = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    for a in ("--glb", "--blend", "--capturas"):
        p.add_argument(a)
    return p.parse_args(propios)


def main():
    args = argumentos()
    for objeto in list(bpy.data.objects):
        bpy.data.objects.remove(objeto, do_unlink=True)
    cuerpo = base.crear_humana(PIEL, CEJAS, "chica", FENOTIPO, RASGOS, LADOS)
    base.fijar_forma(cuerpo)
    viejo = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    base.arreglar_materiales()
    for o in [o for o in bpy.data.objects if o.type == "MESH" and o is not cuerpo]:
        bpy.data.objects.remove(o)
    poner_de_puntillas(viejo, [cuerpo])
    alto = max(w.co.z for w in cuerpo.data.vertices)
    print("MPFB", round(alto, 3), {n: [round(float(c), 3) for c in L.al_juego(viejo.matrix_world @ viejo.data.bones[L.H + n].head_local)] for n in ("LeftUpLeg", "LeftLeg", "LeftFoot", "LeftArm", "LeftForeArm", "LeftHand", "Neck", "Head")})
    huesos = L.esqueleto(viejo)
    L.encajar(cuerpo, huesos)
    bpy.data.objects.remove(viejo, do_unlink=True)
    L.SUBE = -min(w.co.z for w in cuerpo.data.vertices)
    print("SUELO", round(L.SUBE, 3))
    rig = L.montar(huesos, [cuerpo])
    L.ablandar_nudillos(cuerpo)
    vestir(cuerpo, huesos, rig)
    print("ALTURA", round(max(w.co.z for w in cuerpo.data.vertices), 3), "caras", len(cuerpo.data.polygons))
    if args.capturas:
        import retratar
        retratar.laminas(args.capturas, rig)
    if args.blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend))


if __name__ == "__main__":
    main()

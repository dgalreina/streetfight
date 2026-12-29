"""El traje de la chica del látigo: chaquetilla, corsé, correas, ligas, rejilla, botas y hombrera.

Se modela con el cuerpo en la postura de la lámina y en sus puntos (`u` a lo ancho desde el centro, `w` hacia delante, `h` hacia abajo), y al acabar vuelve a la de reposo."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import casco
from casco import curva, partir_por, redondo, remuestra, tornillo

PUNTO, SUELA, PLOMADA = 1.955 / 970, 979, 762
ZONAS = ("piel", "cuero", "chaqueta", "puno", "media", "banda", "bota")


def uwh(p):
    return p[0] / PUNTO, PLOMADA - p[1] / PUNTO, SUELA - p[2] / PUNTO


def punto(u, w, h):
    return np.array((u * PUNTO, -(w - PLOMADA) * PUNTO, (SUELA - h) * PUNTO))


# --- La postura ----------------------------------------------------------------

def matrices(rig, nombres):
    return np.array([np.array(rig.pose.bones[k].matrix @ rig.data.bones[k].matrix_local.inverted()) if k in rig.pose.bones else np.eye(4) for k in nombres])


def pesos_de(o):
    nombres = [g.name for g in o.vertex_groups]
    T = np.zeros((len(o.data.vertices), len(nombres)))
    for v in o.data.vertices:
        for g in v.groups:
            T[v.index, g.group] = g.weight
    T /= np.maximum(T.sum(1, keepdims=True), 1e-9)
    return nombres, T


def posar(o, rig, vuelve=False):
    """Pasa la malla a la postura del esqueleto, o de ella a la de reposo."""
    nombres, T = pesos_de(o)
    M = np.einsum("vb,bij->vij", T, matrices(rig, nombres))
    if vuelve:
        M = np.linalg.inv(M)
    X = np.ones((len(T), 4))
    co = np.zeros(len(T) * 3, np.float32)
    o.data.vertices.foreach_get("co", co)
    X[:, :3] = co.reshape(-1, 3)
    Y = np.einsum("vij,vj->vi", M, X)[:, :3]
    o.data.vertices.foreach_set("co", Y.astype(np.float32).ravel())
    o.data.update()


# --- Las prendas sobre el propio cuerpo ------------------------------------------
ESCOTE = curva([(0, 245), (6, 243), (12, 239), (22, 229), (35, 221), (47, 218), (60, 222), (72, 232), (90, 240)])
INGLE_DELANTE = curva([(0, 466), (6, 465), (12, 461), (18, 445), (31, 422), (46, 399), (66, 378), (88, 365), (110, 360)], 5)
INGLE_DETRAS = curva([(0, 470), (12, 468), (26, 460), (36, 436), (48, 412), (64, 392), (86, 376), (110, 366)], 8)
ABRE = curva([(120, 28), (150, 33), (178, 35), (200, 50), (215, 60), (230, 67), (245, 72), (262, 75), (275, 74), (286, 70), (294, 64)], 6)
CANTO = curva([(200, 803), (220, 802), (240, 800), (260, 795), (272, 785), (284, 767), (294, 744)], 5)
FALDON = curva([(0, 247), (30, 250), (50, 258), (62, 269), (72, 280), (90, 284)])


def liga(du):
    return 487 - (du - 68) * 0.18


def media(du):
    return 510 - (du - 68) * 0.17


def cana(du):
    return 584 - (du - 75) * 0.12


def mezcla(a, b, x):
    k = min(max((x - a) / (b - a), 0.0), 1.0)
    return k * k * (3 - 2 * k)


def es_chaqueta(p):
    u, w, h = uwh(p)
    d = abs(u)
    # Por delante acaba donde empieza el corsé: lo demás lo tapa el delantero, y asomaba por debajo.
    k = mezcla(740, 785, w)
    tope = ESCOTE(d) * k + 276 * (1 - k) + 4
    delante = min(d - min(float(ABRE(h)) + 4, 66), CANTO(h) - 8 - w, tope - h)
    detras = FALDON(d) - h
    return delante if w > 758 else detras if w < 722 else detras + (delante - detras) * mezcla(722, 758, w)


def es_cuero(p):
    u, w, h = uwh(p)
    d = abs(u)
    k = mezcla(740, 785, w)
    arriba = h - (ESCOTE(d) * k + 276 * (1 - k))
    abajo = INGLE_DELANTE(d) * k + INGLE_DETRAS(d) * (1 - k) - h
    return min(arriba, abajo)


def arruga(fase, filo=1.5):
    return 1 - abs((fase % 1) * 2 - 1) ** filo - 0.45


def cortar(cuerpo, rig):
    """Parte la piel por el borde de cada prenda y levanta cada una lo suyo, con su canto."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    clave = bm.verts.layers.int.new("de")
    capa = bm.verts.layers.deform.active
    de = {g.index: g.name for g in cuerpo.vertex_groups}
    BRAZOS, PIERNAS = ("brazo", "antebrazo", "mano", "dedo"), ("muslo", "pierna", "pie", "punta")
    lleva = lambda v, k: sum(p for g, p in v[capa].items() if de[g].startswith(k))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if uwh(v.co)[2] < 138 and lleva(v, BRAZOS) < 0.4], context="VERTS")
    brazo = lambda f: sum(lleva(v, BRAZOS) for v in f.verts) / len(f.verts)
    pierna = lambda f: sum(lleva(v, PIERNAS) for v in f.verts) / len(f.verts)

    for campo, vale in (
        (es_chaqueta, lambda f: brazo(f) < 0.5), (es_cuero, lambda f: brazo(f) < 0.5),
        (lambda p: liga(abs(uwh(p)[0])) - uwh(p)[2], lambda f: pierna(f) > 0.5), (lambda p: media(abs(uwh(p)[0])) - uwh(p)[2], lambda f: pierna(f) > 0.5),
        (lambda p: cana(abs(uwh(p)[0])) - uwh(p)[2], lambda f: pierna(f) > 0.5), ):
        partir_por(bm, campo, vale)
    nombres = list(ZONAS)
    zona = {}
    for f in bm.faces:
        c = f.calc_center_median()
        u, w, h = uwh(c)
        d = abs(u)
        if brazo(f) >= 0.5:
            k = "chaqueta"
        elif h < 300 and es_chaqueta(c) > 0:
            k = "chaqueta"
        elif es_cuero(c) > 0 and h < 475:
            k = "cuero"
        elif h > cana(d) and pierna(f) > 0.4:
            k = "bota"
        elif h > media(d) and pierna(f) > 0.4:
            k = "media"
        elif h > liga(d) and pierna(f) > 0.4:
            k = "banda"
        elif 160 < h < 245 and d > float(ABRE(h)) + 2 and w > 715:
            k = "chaqueta"  # La sisa, detrás de los delanteros.
        else:
            k = "piel"
        zona[f] = k
        f.material_index = nombres.index(k)
        f.smooth = True
    bm.normal_update()
    normal = {v: v.normal.copy() for v in bm.verts}
    alza = {"chaqueta": 0.0055, "cuero": 0.0022, "banda": 0.0032, "bota": 0.0065, "puno": 0.0095}
    # Donde se juntan dos prendas, cada una tiene su borde.
    corte = [e for e in bm.edges if len(e.link_faces) == 2 and zona[e.link_faces[0]] != zona[e.link_faces[1]]]
    bm.verts.index_update()
    lista = list(bm.verts)
    for v in lista:
        v[clave] = v.index
    N = [normal[v] for v in lista]
    P0 = [v.co.copy() for v in lista]
    ks = {f.index: k for f, k in zona.items()}
    bmesh.ops.split_edges(bm, edges=corte)
    de_zona = {v: nombres[v.link_faces[0].material_index] for v in bm.verts if v.link_faces}
    for v, k in de_zona.items():
        if k not in alza:
            continue
        n, p = N[v[clave]], v.co
        u, w, h = uwh(p)
        d = abs(u)
        sale = alza[k]
        a = math.atan2(u - math.copysign(75, u), w - 750)
        if k == "bota" and h < 868:
            fuerte = 0.0078 * mezcla(618, 650, h) * mezcla(712, 702, h) + 0.0088 * mezcla(765, 800, h) * mezcla(870, 855, h) + 0.0008
            sale += fuerte * arruga(h / 23 + 0.35 * math.sin(a + 0.8 + (u > 0)) + 0.22 * math.sin(2 * a + h / 19))
            sale -= 0.0030 * mezcla(840, 868, h)
        elif k == "bota":
            sale = 0.0035 * mezcla(905, 869, h)
        elif k in ("chaqueta", "puno") and lleva(v, BRAZOS) > 0.5:
            mano = lleva(v, ("mano", "dedo"))
            sale = 0.0032 * (1 - mano) + 0.0016 * mano
        elif k == "chaqueta":
            # Los delanteros y el faldón, separados del cuerpo.
            if w > 758:
                sale = 0.0006  # Debajo de los delanteros.
            sale += 0.005 * mezcla(752, 735, w) * mezcla(235, 280, h) * mezcla(30, 70, d)
        v.co = p + n * sale
    # La hombrera de la propia chaquetilla: el hombro, cuadrado y con pico.
    for v, k in de_zona.items():
        if k != "chaqueta":
            continue
        u, w, h = uwh(v.co)
        d = abs(u)
        if d < 45 or h > 262:
            continue
        fondo = max(0.0, 1 - abs((w - 746) / 47) ** 2.6) ** 0.4
        fuera = 74 + (float(HOMBRERA(h)) - 74) * fondo
        k = mezcla(262, 215, h) * mezcla(700, 712, w) * (1.0 if u > 0 else 0.25)
        n = N[v[clave]]
        if d > 74 and n.x * u > 0:
            d2 = d + max(0.0, fuera - d) * k
            v.co.x = math.copysign(d2 * PUNTO, u)
            d = d2
        if n.z > 0.05:
            arriba = float(ALTO_HOMBRERA(min(d, 111)))
            base = 205
            tope = base + (arriba - base) * fondo
            if h > tope:
                v.co.z += (h - tope) * PUNTO * mezcla(45, 66, d) * mezcla(0.05, 0.4, n.z) * mezcla(798, 784, w)
    # Lo cuadrado del hombro, sin escalones por la espalda.
    suaves = [v for v, k in de_zona.items() if k == "chaqueta" and not v.is_boundary and uwh(v.co)[2] < 256 and abs(uwh(v.co)[0]) > 28 and lleva(v, ("antebrazo", "mano", "dedo")) < 0.1]
    for _ in range(7):
        nuevo = {v: v.co.lerp(sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges), 0.45) for v in suaves}
        for v, p in nuevo.items():
            v.co = p
    # Los pliegues de la espalda: salen de la sisa y mueren hacia la costura del medio.
    for v in suaves:
        u, w, h = uwh(v.co)
        d = abs(u)
        x = 0.0
        for h0, cuesta, f in ((182, 0.16, 0.0034), (200, 0.34, 0.0062), (219, 0.06, 0.0052), (238, -0.34, 0.0064), (250, -0.16, 0.0036)) if u > 0 else ((188, 0.26, 0.0050), (209, 0.14, 0.0056), (226, -0.16, 0.0060), (246, -0.30, 0.0044)):
            q = (h - h0 - cuesta * (d - 20) - 3 * math.sin(d / 13 + h0)) / 4.4
            x += f * (math.exp(-q * q) - 0.6 * math.exp(-((q - 1.8) / 1.1) ** 2))
        v.co.y += x * mezcla(745, 730, w) * mezcla(10, 38, d) * mezcla(104, 84, d)
    # Los cantos.
    orillas = [e for e in bm.edges if e.is_boundary and e.link_faces and nombres[e.link_faces[0].material_index] in alza]
    r = bmesh.ops.extrude_edge_only(bm, edges=orillas)
    for v in [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]:
        i = v[clave]
        v.co = P0[i] - N[i] * 0.004
    for f in bm.faces:
        f.smooth = True
    bm.normal_update()
    bm.to_mesh(cuerpo.data)
    bm.free()


HOMBRERA = curva([(148, 60), (160, 104), (165, 110), (180, 112), (200, 114), (240, 117), (262, 118)])
ALTO_HOMBRERA = curva([(40, 146), (55, 151), (80, 158), (100, 163), (111, 166)])


# --- Las piezas sueltas ----------------------------------------------------------

class Rayos:
    def __init__(self, cuerpo, brazos=True):
        m = cuerpo.data
        nombres, T = pesos_de(cuerpo)
        de_brazo = T[:, [i for i, k in enumerate(nombres) if k.startswith(("brazo", "antebrazo", "mano", "dedo"))]].sum(1)
        self.arbol = BVHTree.FromPolygons([v.co[:] for v in m.vertices], [p.vertices[:] for p in m.polygons if brazos or max(de_brazo[i] for i in p.vertices) < 0.5])

    def _tira(self, desde, hacia):
        p, n, _, _ = self.arbol.ray_cast(Vector(desde), Vector(hacia))
        if p is None:
            print('CINTO: el rayo no da en nada', [round(float(x)) for x in uwh(desde)], hacia)
            p, n, _, _ = self.arbol.find_nearest(Vector(desde) + Vector(hacia) * 2)
        n = np.array(n)
        return np.array(p), n if n @ np.array(hacia) < 0 else -n

    def frente(self, u, h):
        return self._tira(punto(u, PLOMADA + 990, h), (0, 1, 0))

    def hondo(self, u, h):
        """La `w` de lo primero que hay de frente, o nada."""
        p = self.arbol.ray_cast(Vector(punto(u, PLOMADA + 990, h)), Vector((0, 1, 0)))[0]
        return None if p is None else uwh(p)[1]

    def espalda(self, u, h):
        return self._tira(punto(u, PLOMADA - 990, h), (0, -1, 0))

    def lado(self, signo, w, h, desde=200):
        """De fuera a dentro; `desde`, para no chocar con el brazo."""
        return self._tira(punto(signo * desde, w, h), (-signo, 0, 0))


def tira(m, puntos, ancho, grueso, k, sube=0.0008):
    """Una correa que pasa por esos puntos (con su hacia fuera), en metros."""
    P = remuestra(np.array([p + n * sube for p, n in puntos]), max(4, 3 * len(puntos)))
    N = remuestra(np.array([n for _, n in puntos]), len(P))
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    a, g = ancho / 2, grueso
    m.tubo(P, [(-a, 0), (a, 0), (a, g * 0.75), (a * 0.9, g), (-a * 0.9, g), (-a, g * 0.75)], k, arriba=N)
    return P, N


def anilla(m, p, n, ancho, alto, gordo, giro=0.0, cuadrada=False):
    n = n / np.linalg.norm(n)
    a = np.cross((0, 0, 1.0), n)
    a /= np.linalg.norm(a)
    b = np.cross(n, a)
    a, b = a * math.cos(giro) + b * math.sin(giro), b * math.cos(giro) - a * math.sin(giro)
    g = np.linspace(0, 2 * np.pi, 16, endpoint=False) + np.pi / 16
    e = 0.45 if cuadrada else 1.0
    c, s = np.sign(np.cos(g)) * np.abs(np.cos(g)) ** e, np.sign(np.sin(g)) * np.abs(np.sin(g)) ** e
    camino = p + n * gordo * 0.9 + c[:, None] * a * ancho + s[:, None] * b * alto
    m.tubo(camino, redondo(gordo, gordo * 0.8, 6), "metal", True, n)


def pegada(m, r, puntos, ancho, grueso, sube=0.0003, lado="frente", k="cuero"):
    """Una costura que sigue la superficie de cerca, con su línea ya suavizada."""
    Q = remuestra(np.array(puntos, float), max(14, 5 * len(puntos)))
    hacia = getattr(r, lado)
    pn = [hacia(u, h) for u, h in Q]
    A = alisa(np.array([p for p, _ in pn])[:, None].repeat(3, 1), 2)[:, 1]
    N = alisa(np.array([n for _, n in pn])[:, None].repeat(3, 1), 6)[:, 1]
    m.tubo(A + N * sube, redondo(ancho / 2, grueso, 6), k, arriba=N)


def corse(m, r):
    centro = (0, 0, 0)
    for s in (1, -1):
        P = np.zeros((9, 4, 3))
        for i, t in enumerate(np.linspace(0, 1, 9)):
            h = 275 + 55.5 * t
            dentro, fuera = 33.5 - 8.5 * t ** 1.2, 54 - 13.5 * t ** 0.8
            for j, q in enumerate(np.linspace(0, 1, 4)):
                p, n = r.frente(s * (fuera + (dentro - fuera) * q), h + 1.5 * (1 - q) * (1 - t))
                P[i, j] = p + n * 0.0016
        # Plana a lo ancho y suave a lo largo.
        P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        sitio = casco.chapa(m, P, 0.002, [(0.22, 0.5, 0.0060), (0.46, 0.5, 0.0076), (0.73, 0.52, 0.0076)], centro=(0, 0, 1.38))
        for i, j in ((0.07, 0.12), (0.07, 0.88), (0.93, 0.14), (0.93, 0.86)):
            tornillo(m, *sitio(i, j), 0.0022)
        # La correa que baja de la chapa a la anilla.
        tira(m, [r.frente(s * u, h) for u, h in ((34, 329), (33.5, 340), (33, 350), (34, 362))], 0.021, 0.0028, "cuero")
        for h in (337, 353):
            tornillo(m, *(lambda p, n: (p + n * 0.0036, n))(*r.frente(s * 33, h)), 0.0028)
        p, n = r.frente(s * 35, 370)
        anilla(m, p + n * 0.004, n, 0.0165, 0.0150, 0.0024, s * 0.35, True)
        # El cinturón: de la hebilla de atrás a la anilla de delante.
        camino = [r.espalda(s * u, 331) for u in (0, 18, 36, 50)] + [r.lado(s, w, h, 150) for w, h in ((768, 335), (784, 339), (800, 343))] + [r.frente(s * u, h) for u, h in ((56, 354), (43, 364))]
        tira(m, camino, 0.030, 0.0046, "cuero")
        # Y la de abajo, por la cadera.
        camino = [r.espalda(s * u, h) for u, h in ((46, 338), (56, 349), (66, 362))] + [r.lado(s, w, h, 150) for w, h in ((760, 362), (775, 356), (792, 353), (808, 355))] + [r.frente(s * u, h) for u, h in ((62, 364), (45, 370))]
        tira(m, camino, 0.020, 0.0042, "cuero")
        p, n = r.frente(s * 60, 351)
        anilla(m, p + n * 0.005, n, 0.0155, 0.0125, 0.0021, -s * 0.12, True)
        p, n = r.espalda(s * 57, 355)
        anilla(m, p + n * 0.005, n, 0.0085, 0.022, 0.0020, s * 0.45, True)
        for u in (18, 30, 41):
            p, n = r.espalda(s * u, 331)
            tornillo(m, p + n * 0.0036, n, 0.0024)
        # El borde de abajo de las copas.
        pegada(m, r, [(s * u, h) for u, h in ((3, 247), (9, 256), (20, 266), (36, 273), (54, 274), (68, 267))], 0.0036, 0.0016)
        pegada(m, r, [(s * u, h) for u, h in ((31, 223), (32, 236), (34, 248), (38, 260), (42, 272))], 0.0024, 0.0011)
    p, n = r.espalda(0, 331)
    # El cierre de atrás: una H de metal.
    ancho = np.cross((0, 0, 1.0), n)
    for x in (-0.0165, 0.0165):
        tira(m, [(p + n * 0.0050 + ancho * x + np.array((0, 0, z)), n) for z in (-0.0185, 0, 0.0185)], 0.0110, 0.0034, "metal")
    tira(m, [(p + n * 0.0056 + ancho * x, n) for x in (-0.013, 0, 0.013)], 0.0130, 0.0034, "metal")
    pegada(m, r, [(0.7, h) for h in np.linspace(256, 440, 12)], 0.0060, 0.0014)
    pegada(m, r, [(0.7, h) for h in np.linspace(279, 322, 4)], 0.0060, 0.0014, lado="espalda")
    pegada(m, r, [(0.7, h) for h in np.linspace(342, 448, 7)], 0.0055, 0.0012, lado="espalda")


def ligas(m, r):
    for s in (1, -1):
        for u in (91,):
            tira(m, [r.frente(s * u, h) for h in (481, 487, 493, 499)], 0.017, 0.0022, "cuero")
            for du in (-2.6, 2.6):
                for h in (484, 498):
                    p, n = r.frente(s * (u + du), h)
                    tornillo(m, p + n * 0.003, n, 0.0024)


def cuello_chaqueta(m):
    """El cuello levantado, abierto por delante, con el arranque de la cremallera."""
    X, Y, Z = 0.0, casco.Y, casco.Z
    a = np.linspace(0.70, 2 * np.pi - 0.70, 35)
    k = np.cos(a)
    alto = curva([(-1, 548), (-0.4, 550), (0.2, 552), (0.6, 558), (1, 572)])(k)
    bajo = curva([(-1, 640), (-0.4, 655), (0.2, 676), (0.6, 706), (1, 728)])(k)
    filas = []
    for t, saca in ((1.0, 0.0), (0.72, 0.0008), (0.4, 0.0005), (0.1, 0.0012), (0.0, 0.0), (0.0, -0.0036), (0.12, -0.0046), (0.5, -0.0045), (1.0, -0.004)):
        v = alto + (bajo - alto) * t
        medio = 1078
        w = medio + np.where(k > 0, 140 + 24 * t, 140 + 24 * t) * k
        ancho = 0.0700 + 0.027 * t + saca
        filas.append(np.stack((X + ancho * np.sin(a) * (1 + 0.05 * np.abs(np.sin(2 * a))), Y(w) - saca * k, Z(v)), 1))
    F = np.array(filas)
    m.rejilla(F, "chaqueta")
    for j in (0, -1):
        m.rejilla(np.array([F[:5, j], F[[8, 7, 6, 5, 5], j]]), "chaqueta")
    return F


def SISA(h):
    """Hasta dónde llega la chaquetilla en el hombro: la costura de la que cuelga la manga."""
    return 108 - (h - 167) * 0.30


def alisa(F, veces):
    for _ in range(veces):
        F[1:-1] = (F[:-2] + 2 * F[1:-1] + F[2:]) / 4
        F[:, 1:-1] = (F[:, :-2] + 2 * F[:, 1:-1] + F[:, 2:]) / 4
    return F


def delanteros(m, r, con_brazos):
    """Los delanteros de la chaquetilla: cuelgan del hombro, separados del corsé. Devuelve el borde de cada uno."""
    bordes = {}
    hs = np.linspace(149, 293.5, 26)
    n = 13
    for s in (1, -1):
        P = np.zeros((len(hs), n, 3))
        for i, h in enumerate(hs):
            ue, we = float(ABRE(h)), float(CANTO(h))
            baja = mezcla(192, 236, h)
            tope = max(SISA(h), 84.0)
            for j, q in enumerate(np.linspace(0, 1, n)):
                # Arriba, pegado al pecho y al hombro; abajo, en curva hacia la espalda.
                u = min(ue, tope) + (tope - min(ue, tope)) * q
                # Por arriba sigue la caída del hombro.
                alto = float(ALTO_HOMBRERA(u)) + 1.5 + 0.6 * max(0.0, 60 - u)
                h2 = alto + (h - 149) * (288 - 5 * q - alto) / 144.5
                # Una sola curva del borde a la espalda: arriba acaba en el hombro; abajo, detrás del brazo.
                lejos = np.array((max(ue, 84.0) + 3 - 22 * mezcla(244, 280, h), 744.0))
                fin = np.array((tope, 762.0)) * (1 - baja) + lejos * baja
                borde = we if h > 200 else float(np.interp(h, (149, 165, 180, 200), (789, 791, 795, float(CANTO(200)))))
                medio = np.array(((ue + tope) / 2, (borde + 768) / 2 + 5)) * (1 - baja) + np.array((max(ue + 3, 89) - 13 * mezcla(250, 292, h), we + 1)) * baja
                c = (1 - q) ** 2 * np.array((ue, borde)) + 2 * q * (1 - q) * medio + q * q * fin
                # Dos pliegues que caen del hombro.
                c[1] += 1.6 * math.sin(6.5 * q + h / 26) * q * (1 - q) * 4
                toca = (con_brazos if c[0] > 62 and h < 236 else r).hondo(s * c[0], h2)
                if toca is not None and toca > 735 and (h < 236 or toca - c[1] < 12):  # Lo que ya va por el costado no se trae delante.
                    c[1] = max(c[1], toca + 2.0)
                P[i, j] = s * c[0], c[1], h2
        # Por encima de lo que toca, pero sin escalones: donde un punto sale, salen también los de al lado.
        F = P[:, :, 1]
        G = np.pad(F, 1, "edge")
        ancho = np.max([G[1 + x:G.shape[0] - 1 + x, 1 + y:G.shape[1] - 1 + y] for x in (-1, 0, 1) for y in (-1, 0, 1)], axis=0)
        F[:] = np.maximum(alisa(F.copy(), 4), alisa(ancho, 4) - 1.0)
        F[:2] -= np.array((7, 2))[:, None]  # El arranque, metido en el hombro y bajo el cuello.
        P = np.array([[punto(*c) for c in fila] for fila in P])
        P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        # Abajo da la vuelta al costado: siempre por fuera del corsé, que si no se mete en él.
        for _ in range(3):
            for i, h in enumerate(hs):
                for j in range(n):
                    if h > 232:
                        p, nn, _, _ = r.arbol.find_nearest(Vector(P[i, j]))
                        nn = np.array(nn)
                        nn *= np.sign(nn @ (np.array(p) - punto(0, 750, h))) or 1
                        falta = 0.0050 - (P[i, j] - np.array(p)) @ nn
                        if falta > 0:
                            P[i, j] += nn * falta
            P[14:-1] = (P[13:-2] + 2 * P[14:-1] + P[15:]) / 4
        du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1)
        N = np.cross(du, dv)
        N /= np.linalg.norm(N, axis=2, keepdims=True)
        N *= np.sign((N * (P - punto(0, 750, 230))).sum())
        # Con su grueso y un ribete en el canto.
        m.rejilla(P + N * 0.0012, "chaqueta")
        m.rejilla(P - N * 0.0022, "chaqueta")
        orilla = np.concatenate((P[:, 0], P[-1, 1:]))
        NO = np.concatenate((N[:, 0], N[-1, 1:]))
        m.tubo(orilla, redondo(0.0030, 0.0026, 6), "chaqueta", arriba=NO)
        bordes[s] = (P[:, 0], N[:, 0])
    return bordes


# La caña de la bota: la mitad de su ancho, de frente, a cada altura.
MEDIA_CANA = curva([(580, 40.5), (592, 39.5), (620, 34.5), (640, 33), (660, 32), (675, 30.5), (690, 32), (720, 33.5), (740, 32), (760, 29.5), (780, 27.5), (800, 25), (815, 23.5), (830, 22.5), (868, 21.5), (880, 21)], 6)


def canas(m, r, por_detras, por_delante):
    """Las cañas, con las arrugas del cuero en la rodilla y en el tobillo."""
    azar = np.random.default_rng(11)
    detras, delante = curva(por_detras + ((880, 733),)), curva(por_delante + ((880, 803),))
    filas, col = 74, 36
    for s in (1, -1):
        hs = np.linspace(0, 1, filas)
        a = np.linspace(0, 2 * np.pi, col, endpoint=False)
        pliegues = []
        for desde, hasta, cuantos, fuerza in ((604, 640, 3, 2.0), (640, 694, 8, 3.7), (700, 760, 3, 1.2), (762, 800, 5, 2.4), (800, 862, 11, 3.8)):
            for k in range(cuantos):
                pliegues.append((desde + (hasta - desde) * (k + azar.uniform(0.1, 0.9)) / cuantos, azar.uniform(-np.pi, np.pi), azar.uniform(0.7, 1.7), azar.uniform(-9, 9), fuerza * azar.uniform(0.6, 1.1), azar.uniform(3.6, 5.6)))
        P = np.zeros((filas + 3, col, 3))
        for i, t in enumerate(hs):
            base = 584 + (881 - 584) * t
            # El centro de la pierna a esa altura, en la postura de la lámina.
            izq, der = EJES[s](base)
            for j, g in enumerate(a):
                su, sw = math.sin(g), math.cos(g)
                u0 = izq + su * float(MEDIA_CANA(base))
                h = base + (0.12 * (75 - abs(u0)) - 0) * (1 - t) ** 6
                c = (detras(base) + delante(base)) / 2
                hondo = (delante(base) - detras(base)) / 2 + 1.5
                e = 0.0
                for ph, pg, ancho, cuesta, f, gordo in pliegues:
                    d = (g - pg + np.pi) % (2 * np.pi) - np.pi
                    if abs(d) < 2 * ancho:
                        x = (h - ph - cuesta * d) / gordo
                        # Lomo redondo por arriba y hondo por debajo, como cae la piel.
                        e += f * math.exp(-(d / ancho) ** 2) * (math.exp(-x * x) - 0.75 * math.exp(-((x - 1.7) / 0.9) ** 2))
                e = max(-3.4, min(5.5, e)) * (1 - mezcla(862, 874, base)) + 1.6 * mezcla(846, 860, base) - 5.0 * mezcla(862, 881, base)
                if sw > 0:
                    e += 3.6 * sw * mezcla(840, 860, base)
                h += 7.0 * sw * mezcla(846, 881, base)
                P[i, j] = punto(u0 + su * e, c + sw * (hondo + e), h)
        # Abajo se posa en el pie de la bota y se mete en él poco a poco, sin que se vea dónde acaba.
        for i, t in enumerate(hs):
            base = 584 + (881 - 584) * t
            if base > 852:
                for j in range(col):
                    p, n, _, _ = r.arbol.find_nearest(Vector(P[i, j]))
                    n = np.array(n)
                    n *= np.sign(n @ np.array((math.sin(a[j]), -math.cos(a[j]), 0))) or 1
                    k = mezcla(852, 868, base)
                    P[i, j] = P[i, j] * (1 - k) + (np.array(p) + n * (0.0030 - 0.0040 * mezcla(862, 880, base))) * k
        centro = P.mean(1, keepdims=True)
        # La vuelta de arriba, con su grueso.
        Q = np.zeros_like(P)
        Q[3:] = P[:filas]
        hacia = P[:1] - centro[:1]
        hacia = hacia / np.linalg.norm(hacia, axis=2, keepdims=True)
        Q[2] = P[0] + np.array((0, 0, 0.0012)) - hacia[0] * 0.0007
        Q[1] = P[0] + np.array((0, 0, 0.0008)) - hacia[0] * 0.0030
        Q[0] = P[0] - np.array((0, 0, 0.018)) - hacia[0] * 0.0052
        m.rejilla(Q, "bota", True)
        # Las costuras de delante y de fuera.
        for g in (0, col // 4 if s > 0 else 3 * col // 4):
            linea = P[1:filas - 2, g]
            m.tubo(linea, redondo(0.0016, 0.0011, 5), "bota", arriba=linea - centro[1:filas - 2, 0])
        # Y el ribete de arriba.
        m.tubo(P[2], redondo(0.0016, 0.0012, 5), "bota", True, arriba=P[2] - centro[2])


EJES = {}


def cremalleras(m, r, F, bordes):
    for s, j in ((1, 0), (-1, -1)):
        camino = [(q, np.array((s * -0.5, -0.8, 0.1))) for q in F[[3, 2, 1, 0], j]]
        s2 = np.sign(F[0, j, 0])
        borde, fuera = bordes[s2]
        for i in range(5, 26, 3):
            camino.append((borde[i] + fuera[i] * 0.0024, fuera[i]))
        P, N = tira(m, camino, 0.0032, 0.0016, "cremallera", 0.0004)
        p, n = P[len(P) // 3], N[len(P) // 3]
        m.tubo([p + n * 0.004 - np.array((0, 0, z)) for z in (0, 0.004, 0.026, 0.030)], [(-0.0025, -0.0006), (0.0025, -0.0006), (0.0025, 0.0006), (-0.0025, 0.0006)], "metal", arriba=n)


def hombrera(m, r):
    """La placa de cuero del hombro derecho, de caras planas, y su chapa con agujeros."""
    # De delante, de detrás y el filo de fuera: (u, w, h).
    A = {"a": (-80, 784, 154), "o": (-80, 744, 149), "i": (-80, 712, 156), "x": (-124, 748, 152.5), "b": (-155, 749, 167.5), "c": (-124, 790, 191), "h": (-78, 795, 176), "g": (-84, 795, 197),
         "r": (-139, 746, 205), "s": (-141, 772, 204), "t": (-134, 717, 206), "j": (-111, 703, 189), "n": (-80, 700, 198), "m": (-104, 699, 213),
         "f": (-97, 794, 205), "d": (-148, 772, 228), "p": (-152, 745, 232), "k": (-141, 718, 230), "e": (-135, 771, 245), "q": (-134, 745, 254), "l": (-124, 718, 249)}
    q = {k: punto(*v) for k, v in A.items()}
    tapa = ["oxa", "axb", "oix", "ibx", "abc", "ach", "hcg", "bsc", "brs", "btr", "bjt", "ijb", "inj"]
    baja = ["gcf", "csd", "cde", "cef", "srpd", "rtkp", "tjl", "tlk", "jml", "nmj", "dpqe", "pklq"]

    def pieza(caras, sube, bisel, grueso=0.0):
        """Cuero gordo: cantos redondeados y caras algo abombadas."""
        bm = bmesh.new()
        v = {k: bm.verts.new(p) for k, p in q.items() if any(k in c for c in caras)}
        for c in caras:
            bm.faces.new([v[k] for k in c])
        centro = sum((x.co for x in v.values()), Vector()) / len(v) - Vector((0, 0, 0.02))
        bm.normal_update()
        for f in bm.faces:
            if f.normal.dot(f.calc_center_median() - centro) < 0:
                f.normal_flip()
        bm.normal_update()
        for x, n in [(x, x.normal.copy()) for x in bm.verts]:
            x.co += n * sube
        if grueso:
            tapa = list(bm.faces)
            orilla = [e for e in bm.edges if e.is_boundary]
            nuevos = bmesh.ops.extrude_edge_only(bm, edges=orilla)["geom"]
            normal = {x: x.normal.copy() for f in tapa for x in f.verts}
            for x in [g for g in nuevos if isinstance(g, bmesh.types.BMVert)]:
                x.co -= min(normal.items(), key=lambda k: (k[0].co - x.co).length)[1] * grueso
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=bisel, segments=2, profile=0.5, affect="EDGES", clamp_overlap=True)
        bm.verts.index_update()
        m.poner([x.co[:] for x in bm.verts], [[x.index for x in f.verts] for f in bm.faces], "chaqueta", True)
        bm.free()

    # Dos capas: la de abajo, que cae en punta, y encima la tapa, que la pisa.
    pieza(baja, 0.0, 0.0028, 0.0045)
    pieza(tapa, 0.0040, 0.0028, 0.0045)
    # La chapa: de la axila por delante, por encima, a la de detrás.
    eje = np.array([(-79, 797, 206), (-78, 797.5, 194), (-80, 796.5, 176), (-82, 786.5, 159), (-82, 766, 151.5), (-82, 744, 148.5), (-82, 726, 151.5), (-83, 714, 159), (-88, 704.5, 176), (-91, 700, 194), (-93, 698.5, 214)], float)
    E = remuestra(np.array([punto(*e) for e in eje]), 41)
    d = np.gradient(E, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    x = np.array((1.0, 0, 0)) - d * d[:, :1]
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    t = np.abs(np.linspace(-1, 1, 41))
    ancho = 0.0180 + 0.0055 * t
    P = E[:, None] + x[:, None] * (np.linspace(-1, 1, 4)[None, :, None] * ancho[:, None, None])
    # Por encima de la tapa de la hombrera, sin que asome por los agujeros.
    fuera = np.cross(d, x)
    fuera *= np.sign((fuera * (E - punto(-80, 750, 200))).sum(1, keepdims=True))
    P += (fuera * (0.0022 + 0.0034 * np.clip(1.6 - 2 * t, 0, 1))[:, None])[:, None]
    # Las puntas, cortadas en diagonal.
    for i, signo in ((0, -1), (-1, 1)):
        P[i] += signo * d[i] * np.linspace(0.017, 0, 4)[:, None]
    sitio = casco.chapa(m, P, 0.0030, [(i, 0.5, g) for i, g in ((0.10, 0.0072), (0.21, 0.0072), (0.33, 0.0030), (0.42, 0.0026), (0.5, 0.0024), (0.58, 0.0026), (0.67, 0.0030), (0.79, 0.0072), (0.90, 0.0072))], centro=punto(-80, 744, 200))
    for i, j in ((0.03, 0.15), (0.03, 0.85), (0.97, 0.15), (0.97, 0.85)):
        tornillo(m, *sitio(i, j), 0.0028)
    for p, n in (((-100, 797, 206), (0, -1, 0.1)), ((-115, 792, 218), (0, -1, 0.1)), ((-116, 703, 225), (0, 1, 0.1))):
        tornillo(m, punto(*p), n, 0.0032)


def arrugar(pliegues, h, g):
    """Cuánto sale el cuero ahí, con esos pliegues: lomo redondo por arriba y hondo por debajo."""
    e = 0.0
    for ph, pg, ancho, cuesta, f, gordo in pliegues:
        d = (g - pg + np.pi) % (2 * np.pi) - np.pi
        if abs(d) < 2 * ancho:
            x = (h - ph - cuesta * d) / gordo
            e += f * math.exp(-(d / ancho) ** 2) * (math.exp(-x * x) - 0.75 * math.exp(-((x - 1.7) / 0.9) ** 2))
    return e


def mangas(m, rig, con_brazos):
    """La manga entera, de la costura del hombro al puño, y el puño con sus dos correas."""
    azar = np.random.default_rng(31)
    col = 32
    delante = np.array((0, -1.0, 0))
    for s, signo in (("i", 1), ("d", -1)):
        hombro, codo, muneca = (np.array(rig.pose.bones[k + s].head) for k in ("brazo_", "antebrazo_", "mano_"))
        baja = (muneca - codo) / np.linalg.norm(muneca - codo)
        a = np.linspace(0, 2 * np.pi, col, endpoint=False)  # 0, por delante; un cuarto de vuelta, por fuera.
        # La sisa: el borde de la chaquetilla en el plano de la costura.
        C = punto(signo * SISA(209), 747, 209)
        arriba = punto(signo * SISA(167), 747, 167) - C
        arriba /= np.linalg.norm(arriba)
        sale = np.cross(delante, arriba)
        sale *= np.sign(sale[0] * signo)
        R = []
        for g in a:
            va = math.cos(g) * delante + math.sin(g) * arriba
            if math.sin(g) < -0.45:
                R.append(np.nan)
                continue
            p = con_brazos.arbol.ray_cast(Vector(C + va * 0.3), Vector(-va))[0]
            R.append(np.nan if p is None else min(np.linalg.norm(np.array(p) - C) / PUNTO, 46))
        R = np.array(R)
        vale = ~np.isnan(R)
        R[~vale] = 39
        for _ in range(3):
            R = (np.roll(R, 1) + 2 * R + np.roll(R, -1)) / 4
        A = C + (R * PUNTO)[:, None] * (np.cos(a)[:, None] * delante + np.sin(a)[:, None] * arriba)
        # El eje del brazo, de debajo de la axila al puño.
        eje = remuestra(np.array([hombro + (codo - hombro) * 0.40, hombro + (codo - hombro) * 0.72, codo, codo + (muneca - codo) * 0.35, muneca - baja * 34 * PUNTO]), 56)
        largo = np.r_[0, np.cumsum(np.linalg.norm(np.diff(eje, axis=0), axis=1))] / PUNTO
        en_codo = largo[np.argmin(np.linalg.norm(eje - codo, axis=1))]
        fin = largo[-1]
        T = np.gradient(eje, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        e1 = delante - T * (T @ delante)[:, None]
        e1 /= np.linalg.norm(e1, axis=1, keepdims=True)
        e2 = np.cross(T, e1)
        e2 *= np.sign(e2[:, :1] * signo)
        x = (0, en_codo * 0.6, en_codo, en_codo + 22, en_codo + 60, fin)
        ancho, hondo = np.interp(largo, x, (23.5, 22.5, 22.5, 21.5, 18.5, 16.5)), np.interp(largo, x, (27.5, 24.5, 22.5, 20.5, 18, 16))
        pliegues = []
        for desde, hasta, cuantos, f, cuesta in ((2, en_codo - 32, 4, 2.2, (12, 20)), (en_codo - 36, en_codo + 6, 9, 4.3, (4, 11)), (en_codo + 10, en_codo + 34, 4, 2.6, (6, 12)), (fin - 24, fin - 4, 4, 1.6, (2, 6))):
            for k in range(cuantos):
                pliegues.append((desde + (hasta - desde) * (k + azar.uniform(0.2, 0.8)) / cuantos, azar.uniform(-np.pi, np.pi), azar.uniform(0.6, 1.3), (1 if k % 2 else -1) * azar.uniform(*cuesta), f * azar.uniform(0.7, 1.1), azar.uniform(3.6, 5.2)))
        P = np.zeros((len(eje), col, 3))
        for i in range(len(eje)):
            for j, g in enumerate(a):
                e = max(-3.0, min(4.2, arrugar(pliegues, largo[i], g))) * mezcla(fin, fin - 5, largo[i])
                P[i, j] = eje[i] + ((ancho[i] + e) * math.sin(g) * e2[i] + (hondo[i] + e) * math.cos(g) * e1[i]) * PUNTO
        # El hombro de la manga: de cada punto de la costura al suyo del brazo, en curva.
        n = 14
        lejos = np.linalg.norm(P[0] - A, axis=1)[:, None]
        sigue = P[1] - P[0]
        sigue /= np.linalg.norm(sigue, axis=1, keepdims=True)
        dentro = (C - A) / np.linalg.norm(C - A, axis=1, keepdims=True)
        cima = np.zeros((n, col, 3))
        for i, t in enumerate(np.linspace(0, 1, n, endpoint=False)):
            h00, h10, h01, h11 = 2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, 3 * t * t - 2 * t ** 3, t ** 3 - t * t
            cima[i] = h00 * (A + dentro * 0.002) + h10 * sale * lejos * 0.42 + h01 * P[0] + h11 * sigue * lejos * 1.1
        entera = np.concatenate((A[None] - sale * 0.012 + dentro[None] * 0.004, cima, P))
        m.rejilla(entera, "chaqueta", True)
        # El ribete de la sisa y las dos costuras a lo largo.
        m.tubo(A + sale * 0.0005, redondo(0.0036, 0.0036, 6), "chaqueta", True, arriba=-dentro)
        for j in (col // 8, col * 5 // 8 if signo > 0 else col * 5 // 8):
            linea = entera[3:-1, j]
            medio = np.concatenate((np.repeat(eje[:1], n - 2, 0), eje))[: len(linea)]
            m.tubo(linea, redondo(0.0016, 0.0012, 5), "chaqueta", arriba=linea - medio)
        # El puño y sus correas, alrededor de la muñeca.
        ultimo, t = eje[-1], T[-1]

        def aro(x, r):
            return ultimo + t * x * PUNTO + ((16.5 + r) * np.sin(a)[:, None] * e2[-1] + (16.0 + r) * np.cos(a)[:, None] * e1[-1]) * PUNTO

        m.rejilla(np.array([aro(x, r) for x, r in ((-5, -1.5), (-5, 1.6), (-4, 2.4), (2, 2.2), (19, 1.2), (30, 0.4), (37, 0.8), (38, 1.6), (39.5, 1.4), (39.5, -2.5))]), "puno", True)
        for x0, x1, gordo in ((0, 14, 3.4), (20, 35, 2.5)):
            m.rejilla(np.array([aro(x, r) for x, r in ((x0, 0.5), (x0, gordo - 0.7), (x0 + 1, gordo), (x1 - 1, gordo), (x1, gordo - 0.7), (x1, 0.2))]), "puno", True)
            # La punta de la correa, montada encima, y sus remaches.
            tramo = np.linspace(0.55, 1.75, 9)
            lengua = np.array([[ultimo + t * x * PUNTO + ((16.5 + r) * math.sin(g) * e2[-1] + (16.0 + r) * math.cos(g) * e1[-1]) * PUNTO for g in tramo]
                               for x, r in ((x0 + 1.5, gordo - 0.5), (x0 + 1.5, gordo + 1.1), (x1 - 1.5, gordo + 1.1), (x1 - 1.5, gordo - 0.5))])
            m.rejilla(lengua, "puno")
            for j in (0, -1):
                m.poner(lengua[:, j], [(0, 1, 2, 3)], "puno")
            for g in (0.72, 1.05):
                fuera = math.sin(g) * e2[-1] + math.cos(g) * e1[-1]
                tornillo(m, ultimo + t * (x0 + x1) / 2 * PUNTO + ((16.5 + gordo + 1.1) * math.sin(g) * e2[-1] + (16.0 + gordo + 1.1) * math.cos(g) * e1[-1]) * PUNTO, fuera, 0.0032)


def quitar_mangas(cuerpo, rig):
    """El brazo de debajo de la manga, que ya no se ve: queda el guante, y la chaquetilla se corta por la sisa."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    capa = bm.verts.layers.deform.active
    suyos = {g.index for g in cuerpo.vertex_groups if g.name.startswith(("brazo", "antebrazo", "mano", "dedo"))}
    brazo = {v: sum(p for g, p in v[capa].items() if g in suyos) for v in bm.verts}
    de_brazo = lambda f: sum(brazo.get(v, 0) for v in f.verts) / len(f.verts)
    k = ZONAS.index("chaqueta")
    campo = lambda p: SISA(uwh(p)[2]) - abs(uwh(p)[0])
    partir_por(bm, campo, lambda f: f.material_index == k and uwh(f.calc_center_median())[2] < 262 and abs(uwh(f.calc_center_median())[0]) > 60)
    brazo.update({v: sum(p for g, p in v[capa].items() if g in suyos) for v in bm.verts})
    huesos = {s: [np.array(rig.pose.bones[k + s].head) for k in ("antebrazo_", "mano_")] for s in "id"}
    fuera = []
    for f in bm.faces:
        if f.material_index != k:
            continue
        c = f.calc_center_median()
        codo, muneca = huesos["i" if c.x > 0 else "d"]
        d = (muneca - codo) / np.linalg.norm(muneca - codo)
        en_guante = de_brazo(f) > 0.5 and (np.array(c) - muneca) @ d > -0.030
        h = uwh(c)[2]
        if not en_guante and ((h < 262 and campo(c) < 0) or (h >= 246 and de_brazo(f) > 0.5)):
            fuera.append(f)
    bmesh.ops.delete(bm, geom=fuera, context="FACES")
    bm.to_mesh(cuerpo.data)
    bm.free()


def poner(cuerpo, rig, pieles, POR_DETRAS, POR_DELANTE):
    """Todo lo que va encima del cuerpo, ya cortado; devuelve una malla con los pesos de lo que tiene debajo."""
    r = Rayos(cuerpo, False)
    X = np.array([uwh(v.co) for v in cuerpo.data.vertices])
    for s in (1, -1):
        hs, c = [], []
        for h in np.arange(584, 876, 6.0):
            q = X[(X[:, 0] * s > 0) & (np.abs(X[:, 0]) < 185) & (np.abs(X[:, 2] - h) < 9), 0]
            if len(q) > 8:
                hs.append(h)
                c.append((q.min() + q.max()) / 2)
        ajuste = np.polyfit(hs, c, 3)
        EJES[s] = lambda h, q=ajuste: (float(np.polyval(q, h)), 0)
    m = casco.Monton()
    corse(m, r)
    ligas(m, r)
    pegada(m, r, [(0.7, h) for h in np.linspace(162, 245, 6)], 0.0060, 0.0016, lado="espalda", k="chaqueta")
    for x in (4, 7):
        pegada(m, r, [(u, float(FALDON(abs(u))) - x) for u in np.linspace(-58, 58, 11)], 0.0022, 0.0010, lado="espalda", k="chaqueta")
    F = cuello_chaqueta(m)
    con_brazos = Rayos(cuerpo)
    bordes = delanteros(m, r, con_brazos)
    cremalleras(m, r, F, bordes)
    canas(m, r, POR_DETRAS, POR_DELANTE)
    mangas(m, rig, con_brazos)
    hombrera(m, r)
    o = m.malla("piezas", pieles)
    return o


def quitar_canas(cuerpo):
    """La pierna de debajo de la caña, que ya no se ve."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    k = ZONAS.index("bota")
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == k and 570 < uwh(f.calc_center_median())[2] < 860], context="FACES")
    bm.to_mesh(cuerpo.data)
    bm.free()


def heredar(o, cuerpo, veces=5):
    """Los pesos de cada punto, los de lo que tiene más cerca del cuerpo."""
    from mathutils.kdtree import KDTree
    nombres, T = pesos_de(cuerpo)
    arbol = KDTree(len(cuerpo.data.vertices))
    for v in cuerpo.data.vertices:
        arbol.insert(v.co, v.index)
    arbol.balance()
    grupos = [o.vertex_groups.new(name=k) for k in nombres]
    for v in o.data.vertices:
        cerca = arbol.find_n(v.co, veces)
        k = np.array([1 / (d + 0.002) for _, _, d in cerca])
        p = (T[[i for _, i, _ in cerca]] * k[:, None]).sum(0) / k.sum()
        for g in np.nonzero(p > 0.01)[0]:
            grupos[g].add([v.index], float(p[g]), "REPLACE")

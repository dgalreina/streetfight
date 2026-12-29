"""La cabeza de la chica del látigo: casco, capucha, máscara, gafas, orejeras, chapas y pendiente, medidos sobre su lámina de la cabeza.

Las medidas van en puntos de esa lámina: `v` hacia abajo y `w` hacia delante en la vista de perfil, `u` a lo ancho en la de frente."""
import math

import bmesh
import numpy as np
from mathutils import Vector

DE_LADO, DE_FRENTE = 0.000465, 0.00048  # Metros del muñeco por punto, en cada vista.
MEDIO = 416  # El centro de la cara en la vista de frente.


def Y(w):
    return -0.135 + (1393 - np.asarray(w, float)) * DE_LADO


def Z(v):
    return 1.955 - (np.asarray(v, float) - 17) * DE_LADO


def W(y):
    return 1393 - (np.asarray(y, float) + 0.135) / DE_LADO


def V(z):
    return 17 + (1.955 - np.asarray(z, float)) / DE_LADO


def a_lado(vf):
    """De la altura en la vista de frente a la de perfil."""
    return 17 + (np.asarray(vf, float) - 8) * DE_FRENTE / DE_LADO


def curva(tabla, suave=0):
    """La tabla, hecha línea; con `suave`, redondeada en esos puntos a cada lado, menos en las puntas."""
    T = np.array(sorted(tabla), float)
    if not suave:
        return lambda q: np.interp(q, T[:, 0], T[:, 1])
    x = np.arange(T[0, 0], T[-1, 0] + 0.5, 0.5)
    y = np.interp(x, T[:, 0], T[:, 1])
    for _ in range(4):
        medio = np.minimum(np.minimum(np.arange(len(x)), np.arange(len(x))[::-1]) // 2, int(suave)).astype(int) if suave else 0
        c = np.r_[0, np.cumsum(y)]
        i = np.arange(len(x))
        y = (c[i + medio + 1] - c[i - medio]) / (2 * medio + 1)
    return lambda q: np.interp(q, x, y)


# Contornos de la capucha y el casco: a cada altura, hasta dónde llegan por delante, por detrás y a lo ancho, y dónde acaba la capucha.
DELANTE = curva([(17, 1172), (20, 1192), (28, 1222), (43, 1260), (60, 1290), (83, 1320), (112, 1349), (130, 1363), (160, 1377), (190, 1387), (220, 1392), (250, 1393), (290, 1391),
                 (380, 1340), (440, 1262), (463, 1232), (497, 1226), (505, 1224)], 7)
DETRAS = curva([(17, 1160), (22, 1120), (38, 1060), (60, 1010), (75, 980), (100, 948), (130, 919), (160, 896), (190, 879), (220, 869), (250, 866), (275, 872), (300, 881), (330, 895),
                (355, 911), (380, 926), (402, 944), (420, 958), (445, 957), (505, 957)], 9)
ANCHO = curva([(17, 6), (19, 34), (30, 52), (50, 94), (71, 121), (92, 137), (112, 149), (133, 158), (153, 164.5), (174, 170), (195, 174), (256, 178), (287, 176), (318, 169), (349, 162),
               (380, 151), (401, 142), (421, 133), (443, 130), (463, 127), (505, 122)], 4)
MITAD = curva([(17, 1167), (60, 1150), (150, 1128), (300, 1112), (505, 1092)])
BORDE = curva([(17, 1166), (27, 1160), (40, 1148), (60, 1130), (80, 1115), (100, 1105), (130, 1092), (160, 1083), (180, 1081), (215, 1090), (250, 1106), (300, 1112), (340, 1120), (380, 1132),
               (420, 1145), (450, 1161), (470, 1181), (485, 1201), (497, 1218)], 12)


def rumbo_de(v, w):
    """El rumbo (0 delante, pi detrás) en el que el contorno de esa altura pasa por esa `w`."""
    c = MITAD(v)
    w = np.asarray(w, float)
    k = np.where(w > c, (w - c) / (DELANTE(v) - c), (w - c) / (c - DETRAS(v)))
    return np.arccos(np.clip(k, -1, 1))


def contorno(v, a, engorda=0.0):
    """Punto del casco o la capucha a esa altura y rumbo; engorda, en metros."""
    c = MITAD(v)
    s, k = np.sin(a), np.cos(a)
    w = c + np.where(k > 0, DELANTE(v) - c, c - DETRAS(v)) * k
    x = ANCHO(v) * DE_FRENTE * np.sign(s) * np.abs(s) ** 0.94
    p = np.stack(np.broadcast_arrays(x, Y(w), Z(v)), -1)
    if engorda:
        q = np.stack(np.broadcast_arrays(np.sin(a), -np.cos(a), 0.0 * a), -1)
        arriba = np.clip((70 - np.asarray(v, float)) / 55, 0, 1)[..., None] if np.ndim(v) else max(0.0, min(1.0, (70 - v) / 55))
        q = q * (1 - arriba) + np.array((0, 0, 1.0)) * arriba
        p = p + engorda * q
    return p


class Monton:
    """Piezas sueltas que acaban en una sola malla."""

    def __init__(self):
        self.puntos, self.caras, self.pieles, self.cuantos, self.derechas = [], [], [], 0, []

    def poner(self, P, C, k, derecha=False):
        """`derecha`: sus caras ya miran hacia fuera y no hay que volverlas."""
        P = np.asarray(P, float).reshape(-1, 3)
        self.derechas += [derecha] * len(C)
        self.puntos.append(P)
        self.caras += [[int(i) + self.cuantos for i in c] for c in C]
        self.pieles += [k] * len(C)
        self.cuantos += len(P)

    def rejilla(self, P, k, cierra=False, tapa=(False, False), reves=False):
        """Una superficie de filas y columnas de puntos."""
        P = np.asarray(P, float)
        n, m = P.shape[:2]
        C = []
        for i in range(n - 1):
            for j in range(m if cierra else m - 1):
                q = (i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j)
                C.append(q[::-1] if reves else q)
        for si, i in zip(tapa, (0, n - 1)):
            if si:
                q = [i * m + j for j in range(m)]
                C.append(q if (i > 0) != reves else q[::-1])
        self.poner(P, C, k)

    def tubo(self, camino, perfil, k, cierra=False, arriba=None, tapas=True):
        """Lleva un perfil (de lado, hacia fuera) por un camino; `arriba` es el fuera de cada punto."""
        Q = np.asarray(camino, float)
        n = len(Q)
        d = np.roll(Q, -1, 0) - np.roll(Q, 1, 0) if cierra else np.gradient(Q, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        f = np.broadcast_to(np.asarray(arriba, float), Q.shape).copy()
        f -= d * (f * d).sum(1, keepdims=True)
        f /= np.linalg.norm(f, axis=1, keepdims=True)
        lado = np.cross(d, f)
        perfil = np.asarray(perfil, float)
        if perfil.ndim == 2:
            perfil = np.broadcast_to(perfil, (n, *perfil.shape))
        P = Q[:, None] + lado[:, None] * perfil[..., :1] + f[:, None] * perfil[..., 1:]
        if cierra:
            P = np.concatenate((P, P[:1]))
        self.rejilla(P, k, True, (tapas and not cierra,) * 2)

    def bola(self, centro, ejes, k, aros=5, lados=12, media=True):
        """Media bola (o casi): `ejes` son sus tres semiejes; el tercero, hacia fuera."""
        a, b, c = (np.asarray(e, float) for e in ejes)
        filas = []
        for i in range(aros + 1):
            t = (math.pi / 2) * i / aros
            g = np.linspace(0, 2 * math.pi, lados, endpoint=False)
            filas.append(np.asarray(centro) + math.cos(t) * (np.cos(g)[:, None] * a + np.sin(g)[:, None] * b) + math.sin(t) * c)
        filas[-1] = filas[-1] * 0 + np.asarray(centro) + c
        self.rejilla(np.array(filas), k, True)

    def malla(self, nombre, pieles):
        import bpy
        m = bpy.data.meshes.new(nombre)
        m.from_pydata(np.concatenate(self.puntos).tolist(), [], self.caras)
        for k in pieles:
            m.materials.append(bpy.data.materials.get(k))
        m.polygons.foreach_set("material_index", [list(pieles).index(k) for k in self.pieles])
        m.polygons.foreach_set("use_smooth", [True] * len(m.polygons))
        bm = bmesh.new()
        bm.from_mesh(m)
        marca = bm.faces.layers.int.new("derecha")
        for f, si in zip(bm.faces, self.derechas):
            f[marca] = si
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
        bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if not f[marca]])
        bm.to_mesh(m)
        bm.free()
        o = bpy.data.objects.new(nombre, m)
        bpy.context.scene.collection.objects.link(o)
        return o


def redondo(ancho, alto, n=8, plano=0.0):
    """Perfil ovalado de n lados, para `tubo`."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack((ancho * np.cos(a), alto * np.sin(a) + plano), 1)


def capucha(m):
    vs = np.concatenate((17 + 43 * np.linspace(0, 1, 9) ** 1.8, np.linspace(75, 497, 24)))
    col = 19
    filas = []
    for v in vs:
        e = float(rumbo_de(v, BORDE(v)))
        a = np.linspace(e, 2 * np.pi - e, 2 * col - 1)
        # Por abajo acaba en cuesta, de la nuca a la garganta.
        alto = np.full_like(a, v)
        if v > 420:
            alto = 420 + (v - 420) * np.clip((contorno(alto, a)[:, 1] - float(Y(945))) / float(Y(1200) - Y(945)), 0, 1) ** 0.8
        p = contorno(alto, a, 0.0028)
        filas.append(p)
    P = np.array(filas)
    m.rejilla(P, "capucha")
    # El ribete doble del borde, de lado a lado pasando por arriba.
    vb = np.concatenate((np.linspace(497, 75, 24), 17 + 43 * np.linspace(1, 0, 13) ** 1.8))
    for cual, atras, gordo in ((0, 0, 0.0021), (1, 15, 0.0014)):
        e = np.array([float(rumbo_de(v, BORDE(v) - atras)) for v in vb])
        izq = contorno(vb, e, 0.0032)
        camino = np.concatenate((izq, (izq * (-1, 1, 1))[::-1][1:]))
        fuera = camino - (0, Y(1115), Z(230))
        m.tubo(camino, redondo(0.0034, gordo, 6), "capucha", arriba=fuera)


def costuras(m):
    """Las de la capucha: una por la mitad de atrás y otra a cada lado."""
    v = np.linspace(20, 420, 34)
    P = contorno(v, np.full_like(v, np.pi), 0.0030)
    m.tubo(P, redondo(0.0030, 0.0022, 6), "capucha", arriba=P - (0, Y(1100), Z(250)))
    lado = remuestra(np.array([(1098, 56), (1050, 75), (1008, 110), (975, 155), (960, 210), (956, 260), (963, 310), (980, 365), (992, 405)], float), 28)
    for s in (1, -1):
        P = np.array([sobre(w, h, s, 0.0030) for w, h in lado])
        m.tubo(P, redondo(0.0027, 0.0020, 6), "capucha", arriba=P - (0, Y(1100), Z(250)))


# Por dónde acaba el casco por abajo.
CEJA = curva([(1081, 180), (1185, 216), (1240, 240), (1290, 256), (1340, 270), (1393, 279)])


def casco(m):
    n, col = 22, 41
    P = np.zeros((n + 2, col, 3))
    ext = np.linspace(-1, 1, col)
    for j, f in enumerate(ext):
        for i in range(n):
            t = i / (n - 1)
            fin = 230.0
            for _ in range(8):
                e = float(rumbo_de(fin, BORDE(fin)))
                w = W(contorno(fin, abs(f) * e)[1])
                fin = 0.5 * fin + 0.5 * float(CEJA(w))
            v = 19 + (fin - 19) * t ** 1.25
            e = float(rumbo_de(v, BORDE(v) - 4))
            P[i, j] = contorno(v, f * e)
        # El canto de abajo, vuelto hacia dentro.
        dentro = np.array((0, Y(1130), P[n - 1, j, 2])) - P[n - 1, j]
        dentro /= np.linalg.norm(dentro)
        P[n, j] = P[n - 1, j] + dentro * 0.0022 - (0, 0, 0.0014)
        P[n + 1, j] = P[n - 1, j] + dentro * 0.007
    m.rejilla(P, "casco")


def sobre(w, v, lado=1, engorda=0.0):
    """El punto del casco (alargado hacia abajo) que en la vista de perfil cae en (w, v)."""
    return contorno(np.asarray(v, float), rumbo_de(v, w) * lado, engorda)


def tornillo(m, p, fuera, r=0.0034):
    fuera = np.asarray(fuera, float) / np.linalg.norm(fuera)
    a = np.cross(fuera, (0, 0, 1.0))
    a /= np.linalg.norm(a)
    b = np.cross(fuera, a)
    m.bola(p, (a * r, b * r, fuera * r * 0.62), "metal", 2, 8)
    m.poner([p + fuera * r * 0.66 + r * 0.42 * (math.cos(g) * a + math.sin(g) * b) for g in np.arange(6) * math.pi / 3], [range(6)], "hueco")


def chapa(m, P, grueso, agujeros=(), k="metal", centro=(0, 0.024, 1.856)):
    """Una chapa curva, con canto, a partir de su rejilla de puntos y hacia fuera; los agujeros, (i, j, radio) en partes de la rejilla."""
    P = np.asarray(P, float)
    n, l = P.shape[:2]
    du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1)
    N = np.cross(du, dv)
    N /= np.linalg.norm(N, axis=2, keepdims=True)
    if (N * (P - np.asarray(centro, float))).sum() < 0:
        N = -N
    A = P + N * grueso
    m.rejilla(A, k)
    orilla = [(0, j) for j in range(l)] + [(i, l - 1) for i in range(1, n)] + [(n - 1, j) for j in range(l - 2, -1, -1)] + [(i, 0) for i in range(n - 2, 0, -1)]
    m.rejilla(np.array([[A[q] for q in orilla], [P[q] for q in orilla]]), k, True)

    def en(M, i, j):
        i, j = min(max(i, 0), 1) * (n - 1), min(max(j, 0), 1) * (l - 1)
        a, b = min(int(i), n - 2), min(int(j), l - 2)
        x, y = i - a, j - b
        return (M[a, b] * (1 - x) + M[a + 1, b] * x) * (1 - y) + (M[a, b + 1] * (1 - x) + M[a + 1, b + 1] * x) * y

    largo = np.linalg.norm(np.diff(P[:, l // 2], axis=0), axis=1).sum()
    ancho = np.linalg.norm(np.diff(P[n // 2], axis=0), axis=1).sum()
    for i, j, r in agujeros:
        g = np.arange(12) * math.pi / 6
        aro = np.array([en(A, i + r * math.cos(q) / largo, j + r * math.sin(q) / ancho) + en(N, i, j) * 0.0012 for q in g])
        m.poner(np.concatenate((aro, [en(A, i, j) + en(N, i, j) * 0.0016])), [(q, (q + 1) % 12, 12) for q in range(12)], "hueco")
    return lambda i, j: (en(A, i, j), en(N, i, j))


def chapas(m):
    # La de arriba, de delante atrás por la mitad.
    vs = np.interp(np.linspace(0, 1, 12), (0, 0.35, 0.65, 1), (19, 38, 70, 118))
    ancho = np.linspace(-1, 1, 5)
    P = np.zeros((12, 5, 3))
    for i, v in enumerate(vs):
        medio = contorno(v, 0.0)
        for j, x in enumerate(ancho * 0.0142):
            P[i, j] = medio + (x, x * x * 3.0, -x * x * 6.0)
    sitio = chapa(m, P + (0, 0, 0.0012), 0.0022, [(0.08, 0.5, 0.0045), (0.30, 0.5, 0.0045), (0.52, 0.5, 0.0045), (0.74, 0.5, 0.0045)])
    tornillo(m, *sitio(0.92, 0.5), 0.0032)
    for lado in (1, -1):
        # Las de los lados, sobre la bisagra de las gafas.
        P = np.zeros((7, 4, 3))
        for i, s in enumerate(np.linspace(0, 1, 7)):
            for j, t in enumerate(np.linspace(0, 1, 4)):
                w = 1076 + s * 110 - t * (10 + s * 5)
                v = 180 + s * 18 + t * (59 + s * 2)
                P[i, j] = sobre(w, v, lado, 0.0066 - 0.0044 * s)
        sitio = chapa(m, P, 0.0022, [(0.12, 0.52, 0.0044), (0.36, 0.52, 0.0025), (0.60, 0.52, 0.0045)])
        for i, j in ((0.08, 0.14), (0.93, 0.14), (0.08, 0.86), (0.93, 0.86)):
            tornillo(m, *sitio(i, j), 0.0024)


# Media montura de las gafas, en la vista de frente: el cristal y, por fuera, la montura.
CRISTAL = [(434, 289), (441, 281), (460, 276), (490, 269), (520, 262), (533, 261), (537, 268), (529, 282), (512, 295), (490, 305), (468, 311), (452, 309), (442, 300)]
MONTURA = [(416, 263), (445, 262), (475, 256), (505, 249), (535, 240), (551, 239), (556, 252), (546, 275), (527, 295), (502, 311), (474, 322), (450, 321), (436, 309), (427, 299), (416, 296)]


def patilla(w, v, lado, saca):
    """El punto de la curva de las gafas, vista desde arriba, a esa `w`."""
    x = float(np.interp(w, GAFAS_W[::-1], GAFAS_X[::-1])) * DE_FRENTE
    return np.array((lado * (x + saca * 0.88), Y(w) - saca * 0.47, float(Z(v))))


def gafas(m):
    """Todo de una pieza: montura abombada, dos cristales hundidos y patillas hasta las chapas."""
    def frente(u, vf, saca=0.0):
        x = abs(u - MEDIO) * DE_FRENTE
        # De perfil, la montura cae hacia atrás al alejarse del centro.
        w = float(np.interp(x / DE_FRENTE, GAFAS_X, GAFAS_W))
        return np.array((math.copysign(x, u - MEDIO), Y(w) - saca, 1.955 - (vf - 8) * DE_FRENTE))


    n = 36
    cerrado = np.array(CRISTAL + CRISTAL[:1], float)
    dentro = remuestra(cerrado, n)[:-1]
    centro = dentro.mean(0)
    media = np.array(MONTURA, float)
    fuera_cerrado = np.concatenate((media, media[:1]))
    # A cada punto del cristal le toca el de la montura en su mismo rumbo.
    denso = remuestra(fuera_cerrado, 400)
    rumbo = np.arctan2(*(denso - centro).T[::-1])
    fuera = []
    for p in dentro:
        a = math.atan2(p[1] - centro[1], p[0] - centro[0])
        fuera.append(denso[np.argmin(np.abs(np.angle(np.exp(1j * (rumbo - a)))))])
    fuera = np.array(fuera)
    # El cristal, más alto; y en el puente, lisa: es una sola pieza.
    dentro = centro + (dentro - centro) * (1.02, 1.13)

    def puente(p, saca, t):
        k = min(max(1 - (abs(p[0] - MEDIO) - 6) / 26, 0.0), 1.0) * (0.2 < t < 0.98)
        return saca * (1 - k) + 0.0026 * k

    # El borde de arriba, de sien a sien, de una sola curva.
    ceja = np.array([(535, 242), (505, 250), (475, 256), (445, 260), (416, 261)], float)
    ceja = remuestra(np.concatenate((ceja, (ceja * (-1, 1) + (2 * MEDIO, 0))[::-1][1:])), 33)
    P = np.array([frente(u, v, 0.0022) for u, v in ceja])
    m.tubo(P, redondo(0.0030, 0.0026, 7), "mascara", arriba=P - (0, float(Y(1150)), 0) * np.array((1, 1, 1)) - np.stack((0 * P[:, 0], 0 * P[:, 0], P[:, 2]), 1))
    for lado in (1, -1):
        gira = lambda q: (MEDIO + lado * (q[0] - MEDIO), q[1])
        filas = []
        for t, saca in ((0.0, -0.0030), (0.0, 0.0002), (0.14, 0.0026), (0.32, 0.0024), (0.46, 0.0012), (0.60, 0.0014), (0.80, 0.0030), (0.93, 0.0022), (1.0, -0.0004), (1.0, -0.0075)):
            q = dentro + (fuera - dentro) * t
            filas.append([frente(*gira(p), max(saca, 0.0026) if t > 0.7 and abs(f[0] - MEDIO) < 1.5 else puente(p, saca, t)) for p, f in zip(q, fuera)])
        m.rejilla(np.array(filas), "mascara", True)
        c = np.array([frente(*gira(p), -0.0022) for p in dentro])
        medio = frente(*gira(centro), -0.0008)
        m.poner(np.concatenate((c, medio[None])), [(i, (i + 1) % len(c), len(c)) for i in range(len(c))], "cristal")
        # La patilla: del rabillo a la chapa.
        s = np.linspace(0, 1, 9)
        arriba = [(1160, 216), (1180, 214), (1212, 222), (1245, 236), (1275, 249)]
        abajo = [(1158, 236), (1175, 246), (1200, 262), (1232, 283), (1262, 303)]
        A, B = remuestra(np.array(arriba, float), 9), remuestra(np.array(abajo, float), 9)
        P = np.zeros((9, 6, 3))
        for i in range(9):
            for j, (t, saca) in enumerate(((0, -0.004), (0.05, 0.0026), (0.25, 0.0044), (0.75, 0.0044), (0.95, 0.0024), (1, -0.004))):
                w, v = A[i] + (B[i] - A[i]) * t
                P[i, j] = patilla(w, v, lado, saca - 0.0016 * max(0.0, (i - 5) / 3))
        m.rejilla(P, "mascara", tapa=(True, True))
        for w, v in ((1166, 226), (1225, 240)):
            p = patilla(w, v, lado, 0.0044)
            tornillo(m, p, p - (0, Y(1115), p[2]), 0.0024)


# Por dónde pasa la montura vista desde arriba: puntos a lo ancho y su `w`.
GAFAS_X = (0, 20, 45, 75, 100, 120, 137, 156, 170, 176)
GAFAS_W = (1391, 1387, 1373, 1347, 1317, 1287, 1260, 1220, 1180, 1150)


def remuestra(C, n):
    """Pasa una curva suave por los puntos y la reparte en n iguales."""
    C = np.asarray(C, float)
    cerrada = np.allclose(C[0], C[-1])
    Q = np.concatenate((C[-2:-1], C, C[1:2])) if cerrada else np.concatenate((2 * C[:1] - C[1:2], C, 2 * C[-1:] - C[-2:-1]))
    fina = []
    for a, b, c, d in zip(Q, Q[1:], Q[2:], Q[3:]):
        for t in np.linspace(0, 1, 12, endpoint=False):
            fina.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    fina = np.array(fina + [C[-1]])
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(fina, axis=0), axis=1))]
    t = np.linspace(0, d[-1], n)
    return np.stack([np.interp(t, d, fina[:, k]) for k in range(fina.shape[1])], 1)


def orejeras(m):
    for lado in (1, -1):
        centro = np.array((lado * 0.0615, float(Y(1209)), float(Z(349))))
        largo = np.array((-lado * 0.0125, float(Y(1270) - Y(1209)), float(Z(371) - Z(349))))
        fuera = np.array((lado * 0.93, -0.33, 0.10))
        largo -= fuera * (largo @ fuera) / (fuera @ fuera)
        alto = np.cross(fuera, largo)
        alto *= 0.0205 / np.linalg.norm(alto)
        fuera = fuera / np.linalg.norm(fuera)
        # El canto y la cúpula.
        g = np.linspace(0, 2 * math.pi, 28, endpoint=False)
        elipse = np.cos(g)[:, None] * largo + np.sin(g)[:, None] * alto
        filas = [centro + elipse * r + fuera * s for r, s in ((0.90, -0.008), (0.99, -0.003), (1.0, 0.0), (0.97, 0.0028), (0.87, 0.0062), (0.70, 0.0095), (0.45, 0.0121), (0.2, 0.0133), (0.0, 0.0136))]
        m.rejilla(np.array(filas), "casco", True)
        for s, t in ((-0.86, 0.0), (0.76, 0.0)):
            p = centro + largo * s + fuera * (0.0063 if s < 0 else 0.0083)
            tornillo(m, p, fuera, 0.0036)


def pendiente(m):
    """Una cadenita fina con su barra; solo en la oreja derecha."""
    x, y = -0.0632, float(Y(1147))
    v = 378.0
    i = 0
    while v < 488:
        alto = 11 if v < 420 else 6.4
        g = np.linspace(0, 2 * np.pi, 6, endpoint=False)
        ancho = 0.0017 if v < 420 else 0.0012
        lado = np.array((0, 1.0, 0)) if i % 2 == 0 else np.array((0.8, 0.6, 0))
        camino = np.array((x, y, float(Z(v + alto / 2)))) + np.cos(g)[:, None] * lado * ancho + np.sin(g)[:, None] * np.array((0, 0, alto * DE_LADO * 0.6))
        m.tubo(camino, redondo(0.00042, 0.00042, 3), "metal", True, camino - camino.mean(0))
        v += alto * 0.92
        i += 1
    m.tubo([(x, y, float(Z(k))) for k in (493, 494, 522, 523)], redondo(0.0014, 0.0014, 8), "metal", arriba=(1.0, 0, 0))


def cuello(m):
    """El cuello alto de tela, arrugado; por abajo entra en la chaquetilla."""
    vs = np.linspace(425, 660, 40)
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    delante = curva([(425, 1150), (470, 1190), (490, 1212), (500, 1218), (520, 1209), (560, 1207), (660, 1214)])
    detras = curva([(425, 968), (450, 955), (470, 962), (500, 946), (600, 938), (660, 926)])
    ancho = curva([(425, 120), (450, 128), (480, 126), (520, 125), (600, 128), (660, 138)])
    P = []
    for v in vs:
        c = 1085
        k, s = np.cos(a), np.sin(a)
        w = c + np.where(k > 0, delante(v) - c, c - detras(v)) * k
        # Los pliegues bajan de la nuca a la garganta.
        fase = (v - 0.24 * (w - 1085) + 11 * np.sin(a + 0.6 + v / 70) + 5 * np.sin(3 * a - v / 33)) / 33
        cual = np.floor(fase)
        arruga = (1 - np.abs(np.mod(fase, 1) * 2 - 1) ** 1.7) * (0.0034 + 0.0018 * np.sin(cual * 2.4 + a * 1.5 + 0.5)) * np.clip((v - 425) / 30, 0, 1)
        x = ancho(v) * DE_FRENTE * s
        P.append(np.stack((x + arruga * s, Y(w) - arruga * k, Z(v + 26 * np.clip((v - 560) / 100, 0, 1) * np.clip(k, 0, 1) ** 2)), 1))
    m.rejilla(np.array(P), "capucha", True)


# --- La cara ------------------------------------------------------------------
# De la línea del medio de la malla de partida: qué punto va a qué sitio de la lámina, de perfil.
PERFIL = {169: (1368, 244), 132: (1366, 272), 131: (1370, 309), 164: (1376, 329), 291: (1381, 345), 5134: (1384, 353), 297: (1387, 374), 302: (1384, 382), 312: (1371, 391), 343: (1359, 396), 5342: (1357, 408),
          362: (1361, 414), 455: (1365, 420), 467: (1363, 430), 474: (1348, 438), 494: (1348, 441), 513: (1352, 447), 495: (1354, 455), 496: (1352, 462), 492: (1344, 468), 491: (1335, 473), 724: (1331, 479), 733: (1329, 488),
          5162: (1328, 497), 5211: (1325, 505), 5171: (1319, 512), 5296: (1309, 517), 747: (1293, 520), 780: (1276, 518), 991: (1255, 513), 783: (1230, 504), 791: (1205, 520)}
COMISURA = 7162
# Medio ancho de la cara a cada altura, de frente.
MANDIBULA = curva([(330, 118), (360, 119), (380, 116), (400, 110), (420, 101), (440, 83), (460, 59), (475, 38), (488, 20), (495, 11)])


def tps(D, S):
    """Lleva unos puntos a otros doblando suave lo de en medio."""
    n = len(S)
    r = np.linalg.norm(S[:, None] - S[None], axis=2)
    A = np.zeros((n + 4, n + 4))
    A[:n, :n] = r + 1e-5 * np.eye(n)
    A[:n, n] = 1
    A[:n, n + 1:] = S
    A[n:, :n] = A[:n, n:].T
    s = np.linalg.solve(A, np.concatenate((D - S, np.zeros((4, 3)))))
    return lambda X: X + np.linalg.norm(X[:, None] - S[None], axis=2) @ s[:n] + s[n] + X @ s[n + 1:]


def modelar_cara(X):
    """La cara de partida, llevada al perfil y al ancho de la lámina."""
    S = [X[i] for i in PERFIL]
    D = [(0, float(Y(w)), float(Z(v))) for w, v in PERFIL.values()]
    for signo in (1, -1):
        c = X[COMISURA] * (signo * np.sign(X[COMISURA, 0]), 1, 1)
        S.append(c)
        D.append((signo * 0.0235, float(Y(1309)), float(Z(438))))
        # Las sienes, los pómulos y la mandíbula van con lo demás, solo echados atrás.
        for x, y, z in ((0.075, -0.03, 1.84), (0.07, -0.05, 1.79), (0.055, -0.06, 1.745), (0.05, -0.11, 1.80)):
            S.append((signo * x, y, z))
            D.append((signo * x * 0.97, y + 0.040, z - 0.002))
    lleva = tps(np.array(D), np.array(S))
    Q = lleva(X)
    zona = Q[:, 1] < float(Y(1140))
    vf = 8 + (1.955 - Q[:, 2]) / DE_FRENTE
    alturas = np.arange(335, 494, 6.0)
    hay = np.array([np.abs(Q[zona & (np.abs(vf - h) < 6), 0]).max() / DE_FRENTE for h in alturas])
    f = np.convolve(np.pad(np.clip(MANDIBULA(alturas) / hay, 0.75, 1.3), 1, "edge"), (0.25, 0.5, 0.25), "valid")
    lejos = np.clip((np.abs(Q[:, 0]) - 0.022) / 0.02, 0, 1)
    Q[:, 0] *= 1 + (np.interp(vf, alturas, f, 1, 1) - 1) * lejos * zona
    print("CARA ancho", np.round(f[::4], 2))
    return Q


def partir_por(bm, campo, vale=None):
    """Parte las caras por donde `campo` vale cero, para que el borde quede limpio."""
    suyas = list(bm.faces) if vale is None else [f for f in bm.faces if vale(f)]
    valor = {v: campo(v.co) for f in suyas for v in f.verts}
    nuevos = set()
    for e in {e for f in suyas for e in f.edges}:
        a, b = e.verts
        x, y = valor[a], valor[b]
        if x * y < 0 and min(abs(x), abs(y)) > 1e-7:
            t = x / (x - y)
            _, v = bmesh.utils.edge_split(e, a, t)
            valor[v] = 0.0
            nuevos.add(v)
    for f in list(bm.faces):
        q = [v for v in f.verts if v in nuevos or abs(valor.get(v, 9)) < 1e-7]
        if len(q) == 2 and not any(set(e.verts) == set(q) for e in f.edges):
            bmesh.utils.face_split(f, q[0], q[1])
    return valor


# Por dónde acaba la máscara: de perfil, de la patilla de la capucha a la punta de la nariz.
FILO = curva([(1100, 250), (1118, 258), (1130, 288), (1150, 318), (1200, 362), (1230, 385), (1262, 390), (1300, 389), (1325, 384), (1345, 390), (1362, 397), (1372, 395), (1392, 391)])


def hacer(X, F, pieles):
    """X, F: la cabeza de partida entera, con la numeración del cuerpo."""
    m = Monton()
    Q = modelar_cara(X)
    capucha(m)
    costuras(m)
    casco(m)
    chapas(m)
    gafas(m)
    orejeras(m)
    pendiente(m)
    cuello(m)

    def filo(p):
        w, v = float(W(p[1])), float(V(p[2]))
        return float(FILO(w)) - v

    def trozo(vale):
        bm = bmesh.new()
        usados = {}
        for f in F:
            f = [int(i) for i in f if i >= 0]
            c = Q[f].mean(0)
            w, v = W(c[1]), V(c[2])
            # Sin orejas: van bajo la capucha y las orejeras.
            if not (w > (1192 if v < 395 else 1165 if v < 440 else BORDE(np.clip(v, 17, 497)) - 14) and v > 225 and vale(c, w, v)):
                continue
            for i in f:
                if i not in usados:
                    usados[i] = bm.verts.new(Q[i])
            try:
                bm.faces.new([usados[i] for i in f])
            except ValueError:
                pass
        # Fuera el interior de la boca, la nariz y los ojos: lo que mira hacia dentro.
        bm.normal_update()
        return bm, usados

    def sienes(bm):
        """Entre la capucha y la orejera, lisa."""
        for lado in (1, -1):
            P = []
            for v in np.linspace(232, 440, 14):
                fila = []
                for s in np.linspace(0, 1, 9):
                    w = BORDE(v) - 10 + s * (1206 - BORDE(v) + 10)
                    x = min(abs(float(sobre(w, v)[0])) - 0.0035, 0.0755 - 0.00011 * (v - 238) + 0.00001 * (1150 - w))
                    fila.append(bm.verts.new((lado * (x - 0.011 * s * s - 0.0004 * max(0, v - 385)), float(Y(w)), float(Z(v)))))
                P.append(fila)
            for p, q in zip(P, P[1:]):
                for i in range(8):
                    bm.faces.new((p[i], p[i + 1], q[i + 1], q[i])[::-lado])
        bm.normal_update()

    piel, _ = trozo(lambda c, w, v: v > 240)
    sienes(piel)
    valor = partir_por(piel, lambda p: 5.0 - filo(p))
    bmesh.ops.delete(piel, geom=[f for f in piel.faces if sum(valor.get(v, 0) for v in f.verts) < -1e-4], context="FACES")
    masc, _ = trozo(lambda c, w, v: v < 410)
    sienes(masc)
    # La máscara va lisa: solo se le marca la nariz.
    for vuelta in range(26):
        nuevo = {}
        for v in masc.verts:
            w, h = float(W(v.co.y)), float(V(v.co.z))
            nariz = np.clip((0.030 - abs(v.co.x)) / 0.010, 0, 1) * np.clip((h - 318) / 14, 0, 1)
            k = 0.5 * (1 - 0.45 * nariz)
            vecinos = [e.other_vert(v).co for e in v.link_edges]
            if v.is_boundary or not vecinos:
                continue
            nuevo[v] = v.co.lerp(sum(vecinos, Vector()) / len(vecinos), k)
        for v, p in nuevo.items():
            v.co = p
    masc.normal_update()
    for v in masc.verts:
        v.co += v.normal * 0.0026
        # La nariz, fina y con su arista.
        h = float(V(v.co.z))
        k = float(np.clip((h - 285) / 30, 0, 1) * np.clip((0.034 - abs(v.co.x)) / 0.014, 0, 1))
        v.co.x *= 1 - 0.24 * k
        v.co.y += -0.0032 * k * float(np.clip((h - 318) / 40, 0, 1)) * math.exp(-(v.co.x / 0.0055) ** 2)
    valor = partir_por(masc, filo)
    bmesh.ops.delete(masc, geom=[f for f in masc.faces if sum(valor.get(v, 0) for v in f.verts) < 1e-4], context="FACES")
    masc.normal_update()
    # El canto de la máscara.
    orilla = [e for e in masc.edges if e.is_boundary and all(abs(valor.get(v, 9)) < 1e-6 for v in e.verts)]
    r = bmesh.ops.extrude_edge_only(masc, edges=orilla)
    for v in [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]:
        v.co += Vector((-0.03 * v.co.x, 0.0040, 0.0005))
    for bm, k in ((piel, "piel_cara"), (masc, "mascara")):
        bm.verts.index_update()
        m.poner([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], k, True)
        bm.free()
    return m.malla("cabeza", pieles)

"""El soldado robot, copiado de referencias/enemigos/robot_b_maquina.png: 1,85 m, todo en piezas rígidas que se pueden romper.
    blender -b --python blender/robot.py -- --fotos CARPETA             (rápido, sin texturas: para comparar formas con la lámina)
    blender -b --python blender/robot.py -- --texturas CARPETA --glb public/modelos/robot.glb [--ligero] [--fotos CARPETA]
Cada pieza cuelga entera de un hueso. Los nombres y cómo se rompe, en PERSONAJES.md; quien lo mueve, src/robot.ts.
Los sitios se dan en puntos de la lámina, ampliada a trozos (`TROZO`): f, de frente; p, de perfil; e, de espaldas."""
import json
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robot_formas import *  # noqa: E402,F403
import robot_formas as rf  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opcion = lambda n: ARGS[ARGS.index(n) + 1] if n in ARGS else None
LIGERO = "--ligero" in ARGS
SUB = 1 if LIGERO else 2
vueltas = lambda n: max(5, round(n * (0.5 if LIGERO else 1)))

K = 1.947e-3  # Metros por punto de la lámina.
SUELO = 968
TROZO = {"f1": (100, 0, .29333), "f2": (100, 290, .29333), "f3": (60, 630, .29333), "p1": (560, 0, .26667), "p2": (560, 290, .26667), "p3": (560, 600, .26667), "e1": (990, 0, .29333), "e2": (980, 290, .30667), "e3": (990, 600, .29333)}
fondo = lambda w: (w * .26667 - 155) * K  # De perfil, todos los trozos empiezan en la misma columna.


def alto(trozo, v):
    _, y, s = TROZO[trozo]
    return (SUELO - y - v * s) * K


def de(trozo, u, v, w, medio=308):
    """Punto visto de frente (u, v) con el fondo que dice el perfil (w)."""
    x, _, s = TROZO[trozo]
    return np.array(((x + u * s - medio) * K, alto(trozo, v), fondo(w)))


def perfil(trozo, *puntos):
    """Contorno de perfil: (z, y)."""
    return [(fondo(u), alto(trozo, v)) for u, v in puntos]


# --- El esqueleto, en la postura de la lámina. Cada hueso baja por su -Y, como en src/muneco.ts ------------------------

J = {
    "pelvis": (0, 1.185, 0), "cintura": (0, 1.262, 0.02), "pecho": (0, 1.42, 0.035), "cuello": (0, 1.735, 0.05), "cabeza": (0, 1.776, 0.111),
    "hombro_i": (0.125, 1.628, 0.039), "brazo_i": (0.2147, 1.628, 0.039), "antebrazo_i": (0.306, 1.358, -0.0136), "mano_i": (0.380, 1.055, 0.121),
    "muslo_i": (0.150, 1.156, -0.025), "pierna_i": (0.215, 0.757, 0.0876), "cana_i": (0.222, 0.374, -0.1657), "pie_i": (0.268, 0.0975, -0.0594), "punta_i": (0.285, 0.056, 0.0565),
}
PADRE = {
    "pelvis": None, "cintura": "pelvis", "pecho": "cintura", "cuello": "pecho", "cabeza": "cuello", "hombro_i": "pecho", "brazo_i": "hombro_i", "antebrazo_i": "brazo_i", "mano_i": "antebrazo_i",
    "dedos_i": "mano_i", "yemas_i": "dedos_i", "muslo_i": "pelvis", "pierna_i": "muslo_i", "cana_i": "pierna_i", "pie_i": "cana_i", "punta_i": "pie_i",
}
BAJA = {"brazo_i": "antebrazo_i", "antebrazo_i": "mano_i", "muslo_i": "pierna_i", "pierna_i": "cana_i", "cana_i": "pie_i"}


def marco(baja, x=(1, 0, 0)):
    """Giro de un hueso que cuelga hacia `baja` (su -Y), con su X lo más cerca posible de `x`."""
    y = -unir(baja)
    x = unir(np.asarray(x, float) - y * np.dot(x, y))
    return np.stack((x, y, np.cross(x, y)), 1)


HUESOS = {}  # nombre: (padre, giro 3x3, sitio)
for n, p in J.items():
    HUESOS[n] = (PADRE[n], marco(np.subtract(J[BAJA[n]], p)) if n in BAJA else np.eye(3), np.array(p, float))
# La mano cae casi a plomo; los dedos y las yemas cuelgan de ella.
G_MANO = marco((0.03, -1, 0.16))
NUDILLO, YEMA = 0.098, 0.042


def doblar(a):
    """Giro sobre Z: cierra los dedos hacia la palma (la izquierda, hacia -X)."""
    c, s = math.cos(a), math.sin(a)
    return np.array(((c, -s, 0), (s, c, 0), (0, 0, 1)))


def colgar_mano(lado, dedos, yemas):
    """Los huesos de la mano en reposo; cada una con los dedos a su manera."""
    m = np.diag((lado, 1, 1))
    sitio = J["mano_i"] * np.array((lado, 1, 1))
    g = m @ G_MANO @ m
    d = g @ m @ doblar(-dedos) @ m
    y = d @ m @ doblar(-yemas) @ m
    a = sitio + g @ np.array((0, -NUDILLO, 0))
    s = "_i" if lado > 0 else "_d"
    HUESOS["mano" + s] = ("antebrazo" + s, g, sitio)
    HUESOS["dedos" + s] = ("mano" + s, d, a)
    HUESOS["yemas" + s] = ("dedos" + s, y, a + d @ np.array((0, -YEMA, 0)))


def en_hueso(n, p):
    _, g, s = HUESOS[n]
    return np.asarray(p, float) @ g.T + s


# --- Las piezas ---------------------------------------------------------------------------------------------------------

PIEZAS = []  # Cada una: hueso, puntos, caras, material por cara, si se refleja al otro lado y cuánta textura merece.
PLACAS = {}  # Placa: hueso del que salta.
_ = None  # En las rejillas, donde no hay punto.


def poner(hueso, mat, malla, espejo=None, uv=1.0, mats=None):
    V, F = malla
    espejo = hueso.endswith("_i") if espejo is None else espejo
    uv = max(uv, 3.0) if mat == LUZ else uv  # Son tan pequeñas que, con menos hoja, se les mezcla lo de al lado y salen pálidas.
    PIEZAS.append(dict(hueso=hueso, V=np.asarray(V, float), F=list(F), m=mats or [mat] * len(F), espejo=espejo, uv=uv))


def placa(nombre, hueso, filas, centro, grosor=0.007, pliegues=(), esquinas=True, sim=False, mat=BLANCO, uv=1.7, nivel=None, sin=()):
    """Una carcasa: rejilla de puntos, alisada y con grosor. `pliegues`: (fila o None, columna o None, cuánto). `sim`: se dibuja media y se refleja."""
    filas = [[None if p is None else np.asarray(p, float) for p in f] for f in filas]
    ancho = max(len(f) for f in filas)
    filas = [f + [None] * (ancho - len(f)) for f in filas]
    salto = 0
    if sim:
        for f in filas:
            if f[0] is not None:
                f[0][0] = 0
        filas = [[None if p is None else p * (-1, 1, 1) for p in f[:0:-1]] + f for f in filas]
        salto = ancho - 1
    V, F, indice = rejilla(filas, sin)
    marcas = {}
    for fila, col, cuanto in pliegues:
        for c in ({col} if not sim or col is None else {salto + col, salto - col}):
            pares = [((fila, j), (fila, j + 1)) for j in range(len(filas[0]) - 1)] if fila is not None else [((i, c), (i + 1, c)) for i in range(len(filas) - 1)]
            for a, b in pares:
                if a in indice and b in indice:
                    marcas[tuple(sorted((indice[a], indice[b])))] = cuanto
    V, F = subdividir(V, F, (SUB if nivel is None else nivel), marcas, esquinas)
    N = normales(V, F)
    if np.sum(N * (V - np.asarray(centro))) < 0:
        F = [tuple(reversed(f)) for f in F]
    V, F, tipo = espesar(V, F, grosor, 2 if LIGERO else 4)
    nunca = nombre == "marco_funda"  # Su cara de dentro no se ve nunca.
    if nombre.startswith("marco"):  # Es armazón: no salta.
        nombre = hueso
    elif nombre not in HUESOS:
        HUESOS[nombre] = (hueso, HUESOS[hueso][1], V.mean(0))
        PLACAS[nombre] = hueso
    # Lo de dentro, aparte: no se ve hasta que salta y casi no gasta textura.
    for dentro in (0,) if nunca else (0, 1):
        suyas = [f for f, t in zip(F, tipo) if t == dentro]
        usa = sorted({i for f in suyas for i in f})
        pasa = {v: i for i, v in enumerate(usa)}
        poner(nombre, GOMA if dentro else mat, (V[usa], [tuple(pasa[i] for i in f) for f in suyas]), uv=.45 if dentro else uv)


def eje_x(hueso, centro, perfiles, n, mira=(0, 1, 0)):
    """Discos de una articulación, a lo largo de X: [(material, [(x, radio)…])]."""
    for mat, p in perfiles:
        poner(hueso, mat, torno(p, centro, (1, 0, 0), vueltas(n), mira))


def disco(r, x0, x1, cara=1, hondo=0.006):
    """Perfil de una rueda con el centro rehundido por el lado de fuera."""
    b = min(0.004, (x1 - x0) * 0.3)
    return [(x0, 0), (x0, r - b), (x0 + b, r), (x1 - b, r), (x1, r - b), (x1, r * 0.72), (x1 - hondo, r * 0.66), (x1 - hondo, 0)] if cara > 0 else [(x0 + hondo, 0), (x0 + hondo, r * 0.66), (x0, r * 0.72), (x0, r - b), (x0 + b, r), (x1 - b, r), (x1, r - b), (x1, 0)]


def remache(hueso, p, eje, r=0.006, mat=ACERO, alto_=0.003):
    poner(hueso, mat, torno([(-0.003, 0), (-0.003, r), (alto_ * 0.5, r), (alto_, r * 0.75), (alto_, r * 0.35), (alto_ * 0.3, r * 0.3), (alto_ * 0.3, 0)], p, eje, 8 if LIGERO else 12))


def piston(hueso, a, b, r, parte=0.55, mat=NEGRO, extremos=True):
    """Camisa negra y vástago de acero, de `a` a `b`."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    n = vueltas(14)
    poner(hueso, mat, torno([(0, 0), (0, r * 0.8), (r * 0.25, r), (L * parte - r * 0.3, r), (L * parte, r * 0.85), (L * parte, 0)], a, b - a, n))
    poner(hueso, ACERO, torno([(L * parte * 0.8, 0), (L * parte * 0.8, r * 0.58), (L, r * 0.58), (L, 0)], a, b - a, n))
    poner(hueso, ACERO, torno([(L * parte - r * 0.1, r * 0.5), (L * parte, r * 0.9), (L * parte + r * 0.45, r * 0.9), (L * parte + r * 0.55, r * 0.55)], a, b - a, n))
    if extremos:
        for p in (a, b):
            poner(hueso, GRIS, esfera(p, r * 1.05, vueltas(12)))


def lado(y, puntos):
    """A qué distancia del centro queda la pierna a esa altura."""
    ys, xs = zip(*sorted(puntos))
    return float(np.interp(y, ys, xs))


def funda(hueso, seccion, y0, y1, a0, a1, grosor=.006, mat=NEGRO, filas=6, cols=5, punta=.12):
    """Una carcasa que abraza un miembro, de la altura `y0` a la `y1` y del ángulo `a0` al `a1` (0, hacia fuera; 90, delante). `seccion(y)`: centro y medios
    lados, en los ejes del hueso. En las puntas se estrecha y se mete: entre una y otra queda la ranura."""
    malla = []
    for i in range(filas):
        k = i / (filas - 1)
        y = y0 + (y1 - y0) * k
        cx, cz, rx, rz = seccion(y)
        extremo = i in (0, filas - 1)
        fila = []
        for j in range(cols):
            q = j / (cols - 1)
            a = math.radians(a0 + (a1 - a0) * (punta + (1 - 2 * punta) * q if extremo else q))
            co, si = math.cos(a), math.sin(a)
            m = .93 if extremo else 1
            fila.append(en_hueso(hueso, (cx + rx * m * math.copysign(abs(co) ** .8, co), y, cz + rz * m * math.copysign(abs(si) ** .8, si))))
        malla.append(fila)
    cx, cz, *_r = seccion((y0 + y1) / 2)
    placa("marco_funda", hueso, malla, en_hueso(hueso, (cx, (y0 + y1) / 2, cz)), grosor, [(None, cols // 2, .55)], mat=mat, uv=1.15, nivel=1)


def anilla(hueso, y, seccion, alto_=.007, sale=.003, mat=ACERO):
    """Un aro de metal que ciñe el miembro a esa altura."""
    cx, cz, rx, rz = seccion(y)
    g = HUESOS[hueso][1]
    e = lambda q, m: (en_hueso(hueso, (cx, y + q, cz)), rx + m, rz + m, 2.5)
    poner(hueso, mat, loft([e(alto_, -.002), e(alto_ * .6, sale), e(-alto_ * .6, sale), e(-alto_, -.002)], vueltas(24), g[:, 0], g[:, 2], .02), uv=.9)


def tramos(puntos):
    """Sección que cambia con la altura: [(y, centro x, centro z, medio ancho, medio fondo)…]."""
    q = np.array(sorted(puntos))
    return lambda y: tuple(float(np.interp(y, q[:, 0], q[:, k])) for k in range(1, 5))


centro_pierna = lambda y: lado(y, [(0.0, 0.292), (0.0975, 0.268), (0.374, 0.222), (0.757, 0.215), (1.156, 0.150)])


def torso():
    C = np.array((0, 1.60, 0.04))
    # El armazón: un tonel oscuro con costillas, por dentro de las placas.
    def seccion(y, x, w0, w1, e=2.6, crece=0.0):
        return ((0, (SUELO - y) * K, (fondo(w0) + fondo(w1)) / 2), x + crece, (fondo(w1) - fondo(w0)) / 2 + crece, e)
    tonel = [(66, .070, 540, 700), (88, .108, 420, 800), (112, .118, 345, 800), (150, .124, 318, 865), (185, .124, 328, 920), (212, .112, 372, 880), (236, .085, 440, 840)]
    poner("pecho", GOMA, loft([seccion(*t) for t in tonel], vueltas(36)), uv=0.5)
    en = lambda y, k: float(np.interp(y, [t[0] for t in tonel], [t[k] for t in tonel]))
    for y in (104, 126, 148, 170, 192, 212):
        s = lambda q, c: seccion(q, en(q, 1), en(q, 2), en(q, 3), crece=c)
        poner("pecho", NEGRO, loft([s(y - 3.4, 0.004), s(y - 2.6, 0.007), s(y + 2.6, 0.007), s(y + 3.4, 0.004)], vueltas(36), redondo=0.02), uv=0.7)
    # El corazón, detrás de la placa: se ve al saltar.
    o = np.array((0, 1.585, fondo(915)))
    eje = (0, 0.25, 1)
    poner("pecho", GRIS, torno([(-0.03, 0), (-0.03, 0.046), (0.006, 0.046), (0.010, 0.042), (0.010, 0.034), (0.002, 0.031), (0.002, 0)], o, eje, vueltas(28)))
    poner("pecho", LUZ, torno([(0.0015, 0.018), (0.0045, 0.019), (0.0045, 0.025), (0.0015, 0.026)], o, eje, vueltas(28)))
    poner("pecho", ACERO, torno([(0, 0.0), (0, 0.014), (0.007, 0.013), (0.009, 0.008), (0.009, 0)], o, eje, vueltas(20)))
    for s in (1, -1):
        poner("pecho", NEGRO, tubo([(s * 0.036, 1.61, fondo(900)), (s * 0.075, 1.645, fondo(855)), (s * 0.10, 1.665, fondo(780)), (s * 0.110, 1.67, fondo(730))], 0.0075, vueltas(9)), uv=0.6)
        poner("pecho", NEGRO, tubo([(s * 0.036, 1.56, fondo(915)), (s * 0.080, 1.545, fondo(900)), (s * 0.100, 1.52, fondo(850)), (s * 0.08, 1.49, fondo(800))], 0.006, vueltas(9)), uv=0.6)
        piston("pecho", (s * 0.045, 1.72, fondo(440)), (s * 0.060, 1.50, fondo(385)), 0.009)

    # La placa del pecho.
    a = lambda u, v, w: de("f1", u, v, w)
    placa("placa_pecho", "pecho", [
        [_, _, _, a(925, 184, 615), a(992, 224, 615)],
        [_, _, _, a(925, 262, 745), a(1008, 285, 725)],
        [a(709, 468, 958), a(790, 420, 925), a(872, 366, 868), a(945, 372, 850), a(1014, 378, 858)],
        [a(709, 545, 1002), a(795, 538, 994), a(888, 515, 968), a(970, 475, 928), a(1035, 455, 874)],
        [a(709, 622, 1042), a(788, 622, 1040), a(895, 592, 1012), a(985, 556, 958), a(1047, 528, 874)],
        [_, a(786, 712, 1000), a(880, 700, 982), a(970, 655, 930), a(1042, 628, 845)],
        [_, a(838, 826, 915), a(880, 852, 886), a(926, 786, 898), a(978, 712, 876)],
    ], C, 0.009, [(4, _, 0.95), (_, 2, 0.5), (_, 3, 0.6)], sim=True, uv=1.9)
    # El cuello de la camisa: la pieza oscura de delante y el hueco de la botonera.
    placa("marco_gola", "pecho", [[a(709, 398, 915), a(790, 398, 897)], [a(709, 436, 952), a(788, 434, 940)], [a(709, 476, 984), a(772, 476, 977)]], C, 0.016, sim=True, mat=NEGRO, uv=1.2, nivel=1)
    placa("marco_boton", "pecho", [[a(709, 630, 1026), a(797, 630, 1018)], [a(709, 705, 985), a(793, 705, 978)], [a(709, 740, 930), a(752, 740, 925)]], C, 0.014, sim=True, mat=NEGRO, uv=1.2, nivel=1)

    # La espalda: dos placas, con la tira negra en medio.
    b = lambda u, v, w: de("e1", u, v, w, 1208) * (-1, 1, 1)
    placa("placa_espalda_i", "pecho", [
        [_, _, b(534, 184, 606), b(467, 224, 608)],
        [_, _, b(538, 170, 510), b(466, 206, 555)],
        [b(663, 290, 352), b(598, 288, 375), b(520, 268, 440), b(450, 262, 535)],
        [b(663, 400, 290), b(590, 400, 300), b(500, 385, 345), b(430, 380, 430)],
        [b(663, 545, 264), b(580, 545, 274), b(487, 540, 318), b(421, 535, 418)],
        [b(664, 690, 304), b(590, 690, 314), b(512, 682, 352), b(452, 650, 430)],
        [b(700, 790, 380), b(655, 790, 386), b(610, 785, 394), b(572, 768, 402)],
        [b(738, 850, 428), b(700, 852, 428), b(660, 853, 428), b(630, 842, 430)],
    ], C, 0.009, [(4, _, 0.85), (_, 2, 0.6)], uv=1.9)
    tira = [(300, 1.0), (400, 1.0), (545, 1.0), (690, 1.0), (770, 0.62), (800, 0.5)]
    w_tira = [358, 297, 272, 311, 368, 392]
    placa("marco_espinazo", "pecho", [[(0, alto("e1", v), fondo(w)), (0.030 * k, alto("e1", v), fondo(w)), (0.0425 * k, alto("e1", v), fondo(w + 6))] for (v, k), w in zip(tira, w_tira)], C, 0.016, sim=True, mat=NEGRO, uv=1.3, nivel=1)
    largo = lambda v0, v1, w0, w1, r, mat, n=8: poner("pecho", mat, tubo([(0, alto("e1", v0), fondo(w0)), (0, alto("e1", (v0 + v1) / 2), fondo(min(w0, w1) - 1.5)), (0, alto("e1", v1), fondo(w1))], r, n))
    largo(415, 745, 306, 362, [0.008, 0.0125, 0.0125, 0.008], GRIS, 10)
    largo(500, 640, 283, 293, 0.0032, LUZ)
    # El hueco de la luz, con su reborde.
    ws = lambda v: float(np.interp(v, [q[0] for q in tira], w_tira)) + 7
    for s in (1, -1):
        poner("pecho", GRIS, tubo([(0, alto("e1", 392), fondo(ws(392))), (s * .013, alto("e1", 396), fondo(ws(396))), (s * .0185, alto("e1", 420), fondo(ws(420))), (s * .0195, alto("e1", 560), fondo(ws(560) - 3)), (s * .0175, alto("e1", 690), fondo(ws(690) - 1)), (s * .010, alto("e1", 752), fondo(ws(752))), (0, alto("e1", 758), fondo(ws(758)))], .0042, 8, 3))
    placa("marco_cogote", "pecho", [[(0, alto("e1", 232), fondo(470)), (0.045, alto("e1", 235), fondo(478))], [(0, alto("e1", 262), fondo(400)), (0.060, alto("e1", 262), fondo(408))], [(0, alto("e1", 300), fondo(352)), (0.045, alto("e1", 300), fondo(356))]], C, 0.02, sim=True, mat=NEGRO, nivel=1)

    # El costado, bajo el hombro.
    placa("placa_costado_i", "pecho", [
        [a(968, 640, 838), a(1036, 638, 868), a(1050, 655, 790), a(1058, 668, 680), a(1054, 655, 570), a(1037, 562, 452)],
        [a(940, 742, 842), a(1000, 742, 868), a(1054, 715, 800), a(1068, 720, 680), a(1062, 706, 556), a(1042, 665, 428)],
        [a(896, 818, 838), a(948, 826, 856), a(1012, 780, 802), a(1038, 776, 680), a(1034, 748, 540), a(1012, 722, 425)],
    ], C, 0.014, [(1, _, 0.4), (_, 1, .6)], uv=1.6)
    # La luz azul entre el pecho y el costado.
    p0, p1 = a(926, 796, 890), a(980, 720, 874)
    V, F = caja((p0 + p1) / 2, (0.0035, np.linalg.norm(p1 - p0) * 0.46, 0.005), 0.001, base_xyz(p1 - p0))
    poner("pecho", LUZ, (V, F), espejo=True)
    poner("pecho", NEGRO, loft([(a(905, 796, 838), .007, .012, 3), (a(985, 690, 830), .009, .016, 3)], 8), espejo=True)
    for v, x in ((745, .088), (700, .102)):
        poner("pecho", GRIS, tubo([a(942, v, 842), (x, alto("f1", v), fondo(790))], .0065, 8, 1), espejo=True)

    # El aro del hombro.
    h = np.array((0, 1.632, 0.039))
    poner("pecho", NEGRO, torno([(0.100, 0.060), (0.120, 0.094), (0.152, 0.098), (0.156, 0.1135), (0.172, 0.1145), (0.184, 0.111), (0.190, 0.103), (0.188, 0.095), (0.178, 0.091), (0.160, 0.088), (0.150, 0.084), (0.128, 0.080), (0.126, 0.0)], h, (1, 0, 0), vueltas(44)), espejo=True, uv=0.9)
    poner("pecho", GRIS, torno([(0.151, 0.0885), (0.163, 0.0915), (0.166, 0.089), (0.160, 0.085)], h, (1, 0, 0), vueltas(44)), espejo=True, uv=0.6)
    for k in range(6):
        t = math.pi / 3 * k + 0.3
        poner("pecho", GRIS, caja(h + (0.136, 0.066 * math.cos(t), 0.066 * math.sin(t)), (0.008, 0.009, 0.013), 0.002, np.stack(((1, 0, 0), (0, math.cos(t), math.sin(t)), (0, -math.sin(t), math.cos(t))))), espejo=True, uv=0.6)


def base_xyz(y):
    """Ejes de una pieza alargada hacia `y`, con la X lo más horizontal posible."""
    return marco(-np.asarray(y, float)).T


def cintura():
    a = lambda u, v, w: de("f1", u, v, w)
    C = (0, 1.36, 0.05)
    poner("cintura", GOMA, loft([((0, 1.235, .03), .050, .062, 2.8), ((0, 1.32, .048), .056, .078, 2.8), ((0, 1.40, .055), .066, .092, 2.8), ((0, 1.47, .05), .085, .105, 2.8)], vueltas(24)), uv=0.5)
    # Las vértebras de delante y de detrás.
    for v0, v1, r0, r1, w0, w1 in ((742, 795, 50, 48, 905, 912), (806, 935, 52, 45, 914, 900), (946, 1055, 42, 38, 898, 872)):
        placa(f"marco_abd{v0}", "cintura", [[a(709, v, w), a(709 + r * .72, v, w - 3), a(709 + r, v, w - 24)] for v, r, w in ((v0, r0, w0), ((v0 + v1) / 2, (r0 + r1) / 2, (w0 + w1) / 2 + 4), (v1, r1, w1))], C, 0.018, sim=True, mat=NEGRO, nivel=1)
    for v0, v1, r, w0, w1 in ((835, 950, 74, 470, 486), (962, 1105, 62, 500, 540)):
        placa(f"marco_lum{v0}", "cintura", [[(0, alto("e1", v), fondo(w)), (r * .7 * .2933 * K, alto("e1", v), fondo(w)), (r * .2933 * K, alto("e1", v), fondo(w + 26))] for v, w in ((v0, w0), ((v0 + v1) / 2, (w0 + w1) / 2 - 4), (v1, w1))], C, 0.018, sim=True, mat=NEGRO, nivel=1)
    # Los filos blancos a los lados.
    placa("placa_vientre_i", "cintura", [
        [a(764, 830, 905), a(790, 792, 888), a(806, 800, 850)],
        [a(762, 905, 905), a(786, 895, 892), a(800, 890, 850)],
        [a(752, 975, 892), a(772, 965, 880), a(783, 950, 845)],
        [a(745, 1008, 882), a(756, 1012, 872), a(764, 1005, 848)],
    ], C, 0.006, uv=1.4)
    # Émbolos: dos a cada lado.
    piston("cintura", a(862, 868, 800), a(786, 1095, 815), 0.0165, 0.45)
    piston("cintura", a(850, 850, 560), a(775, 1085, 590), 0.0145, 0.5)
    for x, z in ((.045, 720), (.052, 660)):
        poner("cintura", NEGRO, tubo([(x + .02, 1.47, fondo(z)), (x + .012, 1.40, fondo(z + 10)), (x - .002, 1.32, fondo(z - 5)), (x + .004, 1.235, fondo(z))], 0.008, vueltas(8)), espejo=True, uv=0.6)
    for n in range(len(PIEZAS)):  # Lo de la cintura va a los dos lados.
        if PIEZAS[n]["hueso"] == "cintura" and PIEZAS[n]["V"][:, 0].min() > 0.005:
            PIEZAS[n]["espejo"] = True


def pelvis():
    d = lambda u, v, w: de("f2", u, v, w, 313)
    t = lambda u, v, w: de("e2", u, v, w, 1208)
    C = np.array((0, 1.15, -0.01))
    placa("placa_pelvis", "pelvis", [
        [d(726, 178, 868), d(795, 178, 855), d(838, 112, 805), d(880, 58, 730), d(908, 32, 640), d(927, 22, 545)],
        [d(726, 296, 874), d(786, 296, 860), d(838, 182, 800), d(896, 106, 722), d(932, 76, 640), d(954, 62, 545)],
        [d(726, 440, 800), d(776, 440, 788), d(815, 400, 765)],
        [d(726, 490, 738), d(765, 490, 730), d(790, 468, 725)],
    ], C, 0.008, [(1, _, 0.55), (_, 1, 0.6)], sim=True, uv=1.7)
    placa("placa_sacro", "pelvis", [
        [t(743, 115, 352), t(828, 115, 358), t(868, 78, 385), t(912, 40, 450), t(935, 22, 528)],
        [t(743, 250, 302), t(812, 250, 308), t(866, 150, 345), t(926, 86, 425), t(961, 62, 528)],
        [t(743, 400, 372), t(800, 400, 380), t(838, 365, 392)],
        [t(743, 466, 455), t(788, 466, 455), t(812, 440, 455)],
    ], C, 0.008, [(1, _, 0.55), (_, 1, 0.6)], sim=True, uv=1.7)
    poner("pelvis", GOMA, loft([((0, 1.062, -.012), .026, .050, 3), ((0, 1.10, -.005), .045, .080, 3), ((0, 1.16, 0), .058, .100, 3), ((0, 1.235, .01), .062, .085, 3)], vueltas(24)), uv=0.5)
    # El bloque de acero donde apoya la cintura.
    placa("marco_hebilla", "pelvis", [[de("f1", 709, v, w), de("f1", 709 + r, v, w - 4)] for v, r, w in ((1068, 50, 872), (1115, 54, 880), (1160, 48, 872))], C, 0.03, sim=True, mat=GRIS, nivel=1)
    # El aro negro de la cadera: la pierna gira dentro.
    h = np.array((0, 1.156, -0.025))
    poner("pelvis", NEGRO, torno([(0.040, 0.0), (0.040, 0.086), (0.048, 0.094), (0.066, 0.096), (0.068, 0.090), (0.073, 0.090), (0.075, 0.103), (0.082, 0.1065), (0.096, 0.1065), (0.103, 0.103), (0.106, 0.095), (0.103, 0.088), (0.096, 0.084), (0.094, 0.0)], h, (1, 0, 0), vueltas(44)), espejo=True, uv=0.9)
    poner("pelvis", GRIS, torno([(0.094, 0.074), (0.101, 0.076), (0.104, 0.070), (0.100, 0.062), (0.094, 0.060)], h, (1, 0, 0), vueltas(36)), espejo=True, uv=0.6)
    poner("pelvis", NEGRO, loft([((.066, 1.262, .050), .012, .016, 3), ((.085, 1.235, .030), .014, .020, 3)], 10), espejo=True)


def cabeza():
    h = np.array(J["cuello"])
    # El cuello: émbolos y cables entre el pecho y la nuca.
    poner("cuello", NEGRO, torno([(-0.045, 0), (-0.045, 0.040), (-0.015, 0.040), (-0.010, 0.033), (0.006, 0.033), (0.010, 0.038), (0.024, 0.038), (0.028, 0.030), (0.045, 0.030), (0.045, 0)], h, (0, 0.55, 0.8), vueltas(26)))
    poner("cuello", ACERO, torno([(-0.009, 0.0335), (-0.009, 0.0365), (0.005, 0.0365), (0.005, 0.0335)], h, (0, 0.55, 0.8), vueltas(26)))
    for s in (1, -1):
        piston("cuello", (s * .046, 1.700, .045), (s * .050, 1.772, .125), 0.0085, 0.5)
        poner("cuello", NEGRO, tubo([(s * .030, 1.68, .075), (s * .040, 1.685, .125), (s * .030, 1.715, .150), (s * .022, 1.735, .165)], 0.0065, vueltas(8)), uv=0.6)
        poner("cuello", NEGRO, tubo([(s * .014, 1.675, .085), (s * .016, 1.675, .135), (s * .012, 1.71, .165)], 0.006, vueltas(8)), uv=0.6)
        poner("cuello", GOMA, tubo([(s * .062, 1.70, .02), (s * .066, 1.735, .05), (s * .058, 1.762, .09)], 0.006, vueltas(8)), uv=0.6)

    plano = lambda x, z, y: np.array((x, y, z))
    poner("cabeza", NEGRO, prisma(redondear(perfil("p1", (610, 118), (700, 92), (800, 112), (890, 170), (945, 240), (990, 330), (965, 385), (905, 350), (850, 290), (765, 262), (680, 235), (640, 170))), -.040, .040, .010, plano))
    poner("cabeza", GOMA, prisma(redondear(perfil("p1", (690, 110), (800, 130), (880, 190), (925, 260), (945, 335), (880, 300), (820, 240), (720, 215))), -.053, .053, .006, plano), uv=0.7)
    poner("cabeza", GRIS, prisma(redondear(perfil("p1", (870, 290), (930, 340), (992, 372), (985, 398), (955, 402), (900, 372), (860, 330))), -.024, .024, .005, plano))
    for s in (1, -1):
        o = np.array((0, J["cabeza"][1], J["cabeza"][2]))
        e = (s, 0, 0)
        n = vueltas(24)
        poner("cabeza", NEGRO, torno([(.040, 0), (.040, .026), (.060, .026), (.064, .022), (.064, 0)], o, e, n))
        poner("cabeza", ACERO, torno([(.062, .012), (.062, .0235), (.066, .0255), (.074, .0255), (.079, .021), (.079, .015), (.075, .013), (.075, 0)], o, e, n))
        p = np.array((0, alto("p1", 262), fondo(886)))
        poner("cabeza", GRIS, torno([(.040, 0), (.040, .016), (.058, .016), (.061, .013), (.061, .007), (.057, .006), (.057, 0)], p, e, n))
        poner("cabeza", NEGRO, tubo([(s * .050, 1.800, .045), (s * .058, 1.798, .09), (s * .056, 1.775, .150), (s * .046, 1.745, .185)], .0058, vueltas(8)), uv=0.6)
        poner("cabeza", NEGRO, tubo([(s * .036, 1.752, .115), (s * .044, 1.738, .150), (s * .034, 1.722, .185)], .0055, vueltas(8)), uv=0.6)
        poner("cabeza", GRIS, caja((s * .052, alto("p1", 320), fondo(910)), (.008, .012, .010), .002))

    # La nuca, que es lo que se le ve al acercarse por detrás.
    poner("cabeza", GRIS, caja((0, alto("p1", 172), fondo(596)), (.030, .010, .008), .003))
    poner("cabeza", NEGRO, caja((0, alto("p1", 205), fondo(612)), (.022, .010, .012), .003))
    for s in (1, -1):
        poner("cabeza", NEGRO, tubo([(s * .036, 1.795, .005), (s * .040, 1.768, -.005), (s * .030, 1.735, .010), (s * .022, 1.715, .030)], .0062, vueltas(8)), uv=.6)
    k = .2933 * K
    c = lambda u, v, w: np.array((u * k, alto("p1", v), fondo(w)))
    placa("placa_casco", "cabeza", [
        [c(0, 138, 556), c(44, 140, 560), c(80, 164, 576), c(94, 172, 604)],
        [c(0, 100, 578), c(48, 102, 582), c(86, 116, 596), c(99, 136, 616)],
        [c(0, 72, 680), c(52, 76, 682), c(96, 98, 692), c(106, 120, 705)],
        [c(0, 82, 830), c(54, 92, 828), c(101, 128, 820), c(108, 172, 838)],
        [c(0, 128, 945), c(53, 140, 938), c(98, 186, 905), c(103, 262, 915)],
        [c(0, 186, 1028), c(50, 202, 1020), c(86, 262, 985), c(92, 345, 958)],
        [c(0, 232, 1066), c(44, 244, 1061), c(72, 290, 1036), c(76, 372, 998)],
    ], (0, 1.74, 0.13), .007, [(_, 1, 0.7), (_, 2, 0.5), (5, _, 0.4)], sim=True, uv=2.2)

    # El ojo: la lente sobresale del aro, para que de lado se vea hacia dónde mira.
    o, e = OJO, MIRA
    n = 24 if LIGERO else 36
    poner("cabeza", NEGRO, torno([(-.055, 0), (-.055, .030), (-.03, .0375), (-.004, .0385), (.003, .0375), (.005, .0355), (.001, .0345)], o, e, n), uv=1.6)
    poner("cabeza", ACERO, torno([(.001, .0345), (.0065, .0335), (.0085, .0315), (.0075, .0285), (.0, .0265)], o, e, n), uv=1.6)
    poner("cabeza", GOMA, torno([(.0, .0266), (-.003, .0225), (-.004, .0)], o, e, n), uv=1.4)
    poner("cabeza", NEGRO, torno([(-.0035, .0225), (.004, .0215), (.0055, .0195), (.0035, .0175)], o, e, n), uv=1.6)
    # La cúpula: negra y brillante por el borde, encendida en el centro.
    R = .0185
    arco = [(.003 + R * .88 * math.cos(a), R * math.sin(a)) for a in np.linspace(math.pi / 2, 0, 5 if LIGERO else 8)]
    arco[-1] = (arco[-1][0], 0)
    poner("cabeza", LUZ, torno(arco, o, e, n), uv=2.2)


OJO = np.array((0, alto("p1", 308), fondo(1034)))
MIRA = unir((0, -0.24, 1))


def brazo():
    a = lambda u, v, w: de("f1", u, v, w)
    h, c, m = (np.array(J[k]) for k in ("brazo_i", "antebrazo_i", "mano_i"))
    n = vueltas(26)
    # Del pecho al hombro.
    eje_x("hombro_i", np.array((0, 1.628, .039)), [(NEGRO, [(.118, 0), (.118, .058), (.135, .058), (.142, .050), (.160, .048), (.165, .040), (.180, .038), (.180, 0)]), (ACERO, [(.1425, .049), (.1425, .053), (.155, .053), (.155, .047)])], 26)
    # La bola y su horquilla.
    poner("brazo_i", NEGRO, torno([(-.034, 0), (-.034, .026), (-.026, .034), (.016, .037), (.028, .030), (.034, .018), (.034, 0)], h, (1, 0, 0), n))
    poner("brazo_i", GRIS, torno([(-.040, 0), (-.040, .020), (-.036, .025), (.044, .025), (.050, .021), (.050, .012), (.045, .010), (.045, 0)], h + (0, .004, 0), (0, 0, 1), vueltas(20)))
    g = HUESOS["brazo_i"][1]
    en = lambda x, y, z: en_hueso("brazo_i", (x, y, z))
    L = float(np.linalg.norm(c - h))
    poner("brazo_i", NEGRO, loft([(en(0, -.02, 0), .024, .026, 2.5), (en(0, -.06, 0), .021, .024, 2.5), (en(0, -.10, 0), .026, .030, 2.5)], vueltas(16), g[:, 0], g[:, 2]))
    piston("brazo_i", en(-.028, -.015, .030), en(-.020, -.105, .034), .0085, .5)
    piston("brazo_i", en(.022, -.02, -.030), en(.024, -.11, -.034), .0085, .5)
    # Cuatro carcasas con sus ranuras; en la de fuera y en la de dentro, una varilla de acero. Arriba y abajo, una anilla.
    sec = tramos([(-.078, 0, .002, .030, .038), (-.105, .001, .003, .040, .054), (-.145, .002, .003, .0435, .060), (-.190, .001, .002, .039, .053), (-.236, 0, 0, .028, .036)])
    dentro = lambda y: tuple(v * k for v, k in zip(sec(y), (1, 1, .74, .78)))
    poner("brazo_i", GOMA, loft([(en(*(lambda s: (s[0], y, s[1]))(dentro(y))), *dentro(y)[2:], 2.4) for y in (-.072, -.105, -.145, -.190, -.242)], vueltas(18), g[:, 0], g[:, 2]), uv=.6)
    for a0, a1, y0, y1 in ((34, 93, -.090, -.150), (34, 93, -.158, -.226), (107, 166, -.096, -.220), (194, 260, -.086, -.176), (194, 260, -.184, -.228), (274, 370, -.084, -.222)):
        funda("brazo_i", sec, y0, y1, a0, a1)
    for grados, r in ((22, .0062), (180, .0055)):
        co, si = math.cos(math.radians(grados)), math.sin(math.radians(grados))
        poner("brazo_i", ACERO, tubo([en(s[0] + s[2] * .86 * co, y, s[1] + s[3] * .86 * si) for y, s in ((y, sec(y)) for y in (-.080, -.110, -.150, -.195, -.240))], r, vueltas(10), 3), uv=.9)
        for y in (-.118, -.204):
            s = sec(y)
            poner("brazo_i", GRIS, torno([(-.006, 0), (-.006, r * 1.5), (.006, r * 1.5), (.006, 0)], en(s[0] + s[2] * .86 * co, y, s[1] + s[3] * .86 * si), g[:, 1], vueltas(10)))
    for y in (-.0805, -.2335):
        anilla("brazo_i", y, sec)
    poner("brazo_i", GRIS, loft([(en(0, -.215, 0), .020, .030, 3), (en(0, -L + .012, 0), .018, .026, 3)], vueltas(14), g[:, 0], g[:, 2]))

    # La hombrera: una cápsula que abraza el hombro; por delante, por detrás y por arriba vuelve hacia dentro.
    baja = np.array((-.030, -.014, 0))
    filas = [[q + baja for q in f] for f in (
        [a(1108, 318, 585), a(1126, 280, 635), a(1130, 276, 705), a(1112, 306, 760)],
        [a(1132, 385, 538), a(1202, 338, 600), a(1216, 334, 712), a(1136, 372, 794)],
        [a(1150, 445, 530), a(1268, 430, 592), a(1282, 428, 712), a(1154, 448, 808)],
        [a(1168, 502, 536), a(1290, 515, 606), a(1302, 522, 706), a(1174, 528, 788)])]
    mete = lambda p, x, z: np.array((p[0] - x, p[1] - .004, h[2] + (p[2] - h[2]) * z))
    filas = [[mete(f[0], .034, .86), *f, mete(f[3], .034, .86)] for f in filas]
    filas.insert(0, [None, *[np.array((p[0] - .030, p[1] - .010, h[2] + (p[2] - h[2]) * .82)) for p in filas[0][1:5]], None])
    filas[0][0], filas[0][5] = (p + (-.020, -.014, 0) for p in (filas[0][1], filas[0][4]))
    filas += [[None, None, *[q + baja for q in f], ] for f in ([a(1284, 575, 616), a(1296, 598, 700), a(1200, 572, 766)], [a(1262, 642, 642), a(1268, 650, 688), a(1236, 612, 738)])]
    placa("placa_hombro_i", "brazo_i", filas, h + (-.05, 0, 0), .017, [(None, 2, .45), (None, 3, .5), (4, None, .3)], uv=1.8)

    # El codo, con sus discos, y el antebrazo.
    ex = HUESOS["antebrazo_i"][1][:, 0]
    for s in (1, -1):
        e = ex * s
        poner("brazo_i", NEGRO, torno([(.016, 0), (.016, .030), (.020, .034), (.028, .034), (.030, .030), (.030, 0)], c, e, n))
        poner("brazo_i", ACERO, torno([(.029, .022), (.029, .0335), (.033, .0345), (.040, .0335), (.045, .029), (.045, .020), (.041, .018), (.041, .010), (.044, .009), (.044, 0)], c, e, n))
    poner("brazo_i", ACERO, torno([(-.020, 0), (-.020, .012), (.020, .012), (.020, 0)], c, ex, vueltas(14)))
    en = lambda x, y, z: en_hueso("antebrazo_i", (x, y, z))
    g = HUESOS["antebrazo_i"][1]
    poner("antebrazo_i", GRIS, torno([(-.0155, 0), (-.0155, .027), (.0155, .027), (.0155, 0)], c, ex, n))
    sec = tramos([(-.030, -.002, .001, .019, .027), (-.060, -.004, .003, .026, .033), (-.090, -.006, .004, .030, .038), (-.130, -.008, .006, .031, .041), (-.185, -.006, .006, .026, .036), (-.245, -.002, .002, .019, .027), (-.302, 0, 0, .0165, .021)])
    poner("antebrazo_i", GOMA, loft([(en(sec(y)[0], y, sec(y)[1]), sec(y)[2] * .74, sec(y)[3] * .76, 2.5) for y in (-.012, -.045, -.090, -.140, -.195, -.250, -.302)], vueltas(18), g[:, 0], g[:, 2]), uv=.6)
    for a0, a1, y0, y1 in ((38, 112, -.056, -.224), (122, 196, -.058, -.226), (212, 322, -.056, -.226)):
        funda("antebrazo_i", sec, y0, y1, a0, a1, .005)
    funda("antebrazo_i", sec, -.256, -.296, 40, 320, .005, cols=7, filas=4, punta=.02)
    for y in (-.047, -.240):
        anilla("antebrazo_i", y, sec)
    for grados in (117, 204):
        co, si = math.cos(math.radians(grados)), math.sin(math.radians(grados))
        poner("antebrazo_i", ACERO, tubo([en(s[0] + s[2] * .84 * co, y, s[1] + s[3] * .84 * si) for y, s in ((y, sec(y)) for y in (-.045, -.09, -.14, -.19, -.243))], .0036, 8, 3), uv=.8)
    # El larguero de dentro, separado, con su anilla.
    poner("antebrazo_i", NEGRO, loft([(en(-.026, -.036, .004), .008, .015, 3), (en(-.041, -.070, .006), .010, .021, 3), (en(-.044, -.112, .006), .010, .022, 3)], vueltas(14), g[:, 0], g[:, 2]))
    poner("antebrazo_i", NEGRO, loft([(en(-.043, -.126, .006), .010, .021, 3), (en(-.037, -.170, .006), .009, .019, 3), (en(-.022, -.226, .002), .006, .012, 3)], vueltas(14), g[:, 0], g[:, 2]))
    poner("antebrazo_i", ACERO, loft([(en(-.0445, -.110, .006), .0085, .019, 3), (en(-.0435, -.128, .006), .0085, .019, 3)], vueltas(14), g[:, 0], g[:, 2]))
    piston("antebrazo_i", en(-.004, -.075, -.036), en(0, -.285, -.018), .0078, .5)
    poner("antebrazo_i", ACERO, tubo([en(-.014, -.235, .022), en(-.012, -.300, .018)], .0055, vueltas(10)))
    poner("antebrazo_i", LUZ, esfera(en(-.0165, -.232, .0215), .0042, 8))
    poner("antebrazo_i", NEGRO, torno([(-.024, 0), (-.024, .019), (-.018, .023), (-.006, .023), (-.002, .019), (-.002, 0)], m, -g[:, 1], n))
    b = lambda u, v, w: de("f2", u, v, w)
    placa("placa_antebrazo_i", "antebrazo_i", [
        [b(1332, -6, 712), b(1350, -24, 680), b(1354, -26, 618), b(1338, 8, 566)],
        [b(1316, 60, 776), b(1364, 55, 742), b(1388, 60, 642), b(1346, 76, 546)],
        [b(1320, 150, 796), b(1372, 150, 768), b(1402, 150, 672), b(1350, 156, 564)],
        [b(1336, 270, 802), b(1386, 270, 786), b(1410, 275, 716), b(1364, 276, 640)],
        [b(1364, 380, 832), b(1400, 380, 820), b(1416, 385, 766), b(1380, 386, 698)],
        [b(1384, 444, 860), b(1424, 448, 848), b(1434, 462, 800), b(1396, 470, 742)],
    ], (c + m) / 2 - (.03, 0, 0), .007, [(_, 1, .4), (_, 2, .5)], uv=1.7)


def mano():
    """Hecha en los ejes de su hueso: los dedos, hacia -Y; el dorso, hacia +X; el pulgar, delante."""
    n = vueltas(12)
    en = lambda x, y, z: en_hueso("mano_i", (x, y, z))
    g = HUESOS["mano_i"][1]
    ej = g.T
    c = lambda hueso, p, medio, b, mat, afila=1.0: poner(hueso, mat, caja(en_hueso(hueso, p), medio, b, HUESOS[hueso][1].T, afila))
    poner("mano_i", GRIS, esfera(en(0, 0, 0), .0165, n))
    poner("mano_i", NEGRO, loft([(en(0, -.014, 0), .013, .020, 3), (en(0, -.035, 0), .016, .033, 3.4), (en(-.001, -.075, 0), .016, .037, 3.4), (en(-.001, -.094, 0), .012, .037, 3.4)], vueltas(16), g[:, 0], g[:, 2]))
    c("mano_i", (-.016, -.062, -.004), (.006, .026, .026), .003, GOMA)
    placa("placa_mano_i", "mano_i", [[en(.0165 + q, y, z * k) for z, q in ((-.037, -.002), (-.020, .005), (.020, .005), (.037, -.002))] for y, k in ((-.022, .80), (-.045, .97), (-.075, 1.02), (-.094, .98))], en(-.05, -.06, 0), .005, uv=1.4, nivel=1)
    for k, z in enumerate((.0285, .0100, -.0085, -.0265)):
        l = (1, 1.06, 1, .86)[k]
        r = .0084 if k < 3 else .0076
        poner("mano_i", GRIS, esfera(en(.003, -NUDILLO, z), r * 1.15, n))
        q = lambda y: en_hueso("dedos_i", (.003, y, z))
        d = HUESOS["dedos_i"][1]
        poner("dedos_i", NEGRO, loft([(q(-.008), r * .8, r * .8, 3), (q(-.014), r, r, 3), (q(-.034), r * .95, r * .95, 3)], 8, d[:, 0], d[:, 2], .3))
        poner("dedos_i", ACERO, tubo([q(-.030), q(-YEMA)], r * .5, 8, 1))
        poner("yemas_i", GRIS, esfera(en_hueso("yemas_i", (.003, 0, z)), r * .95, n))
        y = HUESOS["yemas_i"][1]
        w = lambda x, v: en_hueso("yemas_i", (.003 + x, v * l, z))
        poner("yemas_i", NEGRO, loft([(w(0, -.005), r * .8, r * .8, 3), (w(0, -.010), r * .94, r * .94, 3), (w(0, -.026), r * .88, r * .88, 3)], 8, y[:, 0], y[:, 2], .3))
        poner("yemas_i", NEGRO, loft([(w(-.0012, -.030), r * .78, r * .8, 3), (w(-.004, -.036), r * .88, r * .88, 3), (w(-.0095, -.052), r * .62, r * .7, 2.4)], 8, y[:, 0], y[:, 2], .35))
    # El pulgar: dos tramos, desde el borde de delante de la palma.
    p = [en(-.006, -.030, .034), en(-.020, -.052, .050), en(-.030, -.084, .052), en(-.034, -.112, .044)]
    for i, r in enumerate((.0125, .0098, .0088)):
        t = marco(p[i + 1] - p[i])
        s = lambda k: p[i] * (1 - k) + p[i + 1] * k
        poner("mano_i", NEGRO, loft([(s(.12), r * .8, r * .8, 3), (s(.3), r, r, 3), (s(.72), r * .95, r * .95, 3), (s(.94), r * .7, r * .7, 3)], 8, t[:, 0], t[:, 2], .3))
        poner("mano_i", GRIS, esfera(p[i], r * .86, n))


def pierna():
    f = lambda u, v, w: de("f2", u, v, w, 313)
    cad, rod, cor, tob = (np.array(J[k]) for k in ("muslo_i", "pierna_i", "cana_i", "pie_i"))
    n = vueltas(36)
    # La cadera: discos apilados, con la llanta de acero por fuera.
    eje_x("muslo_i", cad * (0, 1, 1), [
        (NEGRO, [(.102, 0), (.102, .050), (.128, .050), (.131, .058), (.152, .058), (.156, .052), (.160, .052), (.163, .0655), (.168, .0675), (.186, .0675), (.190, .064), (.190, 0)]),
        (ACERO, [(.1885, .050), (.1885, .0655), (.192, .0685), (.200, .0685), (.212, .0610), (.217, .0540), (.217, .0470), (.209, .0430)]),
        (NEGRO, [(.2095, .0435), (.206, .038), (.206, .0300), (.211, .0290)]),
        (ACERO, [(.205, .0290), (.214, .0285), (.216, .0260), (.216, .0110), (.213, .0095), (.213, 0)]),
    ], 40)
    # El armazón del muslo.
    g = HUESOS["muslo_i"][1]
    en = lambda x, y, z: en_hueso("muslo_i", (x, y, z))
    poner("muslo_i", NEGRO, loft([(en(0, -.030, .010), .040, .050, 2.8), (en(-.002, -.090, .012), .044, .056, 2.8), (en(-.002, -.160, .010), .042, .054, 2.8), (en(0, -.240, .004), .034, .044, 2.8), (en(0, -.330, 0), .026, .036, 3), (en(0, -.395, 0), .024, .032, 3)], vueltas(24), g[:, 0], g[:, 2]), uv=.8)
    # Por dentro, la cáscara oscura que se ve entre la placa y la ingle: dos tramos, anilla y varilla.
    ing = tramos([(-.055, -.038, .030, .014, .030), (-.130, -.060, .030, .018, .046), (-.190, -.060, .020, .017, .044), (-.275, -.044, .010, .011, .028)])
    for ys in ((-.058, -.095, -.140), (-.158, -.200, -.240, -.272)):
        poner("muslo_i", NEGRO, loft([(en(ing(y)[0], y, ing(y)[1]), *ing(y)[2:], 2.6) for y in ys], vueltas(18), g[:, 0], g[:, 2], .25))
    anilla("muslo_i", -.149, lambda y: ing(y)[:2] + tuple(v * .93 for v in ing(y)[2:]), .010, .001)
    poner("muslo_i", ACERO, tubo([en(ing(y)[0] - ing(y)[2] * .6, y, ing(y)[1] - ing(y)[3] * .95) for y in (-.065, -.11, -.15, -.2, -.262)], .0055, vueltas(10), 3), uv=.9)
    # El relleno de la placa: el cuádriceps, en dos bloques con costillas de acero, y sus émbolos. Se ve desde arriba al agacharse y al saltar la placa.
    q = lambda x, y, z: np.array((x, y, z))
    poner("muslo_i", GOMA, loft([(q(.160, .850, .068), .026, .032, 3), (q(.166, .90, .070), .041, .045, 2.8), (q(.166, 1.00, .056), .043, .051, 2.8), (q(.160, 1.075, .044), .037, .043, 2.8)], vueltas(24)), uv=.6)
    for y0, y1 in ((.856, .905), (.921, .992), (1.008, 1.066)):
        s = lambda y: (float(np.interp(y, (.815, .90, 1.0, 1.08), (.158, .166, .166, .158))), float(np.interp(y, (.815, .90, 1.0, 1.08), (.066, .070, .056, .044))), float(np.interp(y, (.815, .90, 1.0, 1.08), (.030, .046, .048, .042))), float(np.interp(y, (.815, .90, 1.0, 1.08), (.032, .050, .056, .048))))
        poner("muslo_i", NEGRO, loft([(q(s(y)[0], y, s(y)[1]), s(y)[2], s(y)[3], 3) for y in (y0, (y0 + y1) / 2, y1)], vueltas(24), redondo=.12), uv=.8)
    for y in (.913, 1.000):
        poner("muslo_i", ACERO, loft([(q(.166, y - .006, .064), .045, .049, 2.9), (q(.166, y + .006, .062), .045, .049, 2.9)], vueltas(24), redondo=.05), uv=.7)
    # El hueco entre el armazón y la placa, por fuera: otra pieza con su émbolo, para que por detrás no se vea hueca.
    poner("muslo_i", NEGRO, loft([(q(.214, 1.045, -.004), .010, .022, 3), (q(.224, .985, .006), .014, .040, 3), (q(.226, .915, .022), .014, .042, 3), (q(.222, .855, .038), .010, .026, 3)], vueltas(18)), uv=.8)
    piston("muslo_i", q(.226, 1.02, -.040), q(.229, .875, -.010), .008, .5)
    for x, z in ((.138, .030), (.184, .052), (.150, .088)):
        piston("muslo_i", q(x, 1.045, z), q(.150 + (x - .15) * .5, 1.150, z * .55), .0105, .5)
    # Por detrás, una viga con su émbolo.
    poner("muslo_i", NEGRO, loft([(en(0, -.060, -.052), .030, .016, 3.5), (en(0, -.110, -.060), .033, .020, 3.5), (en(0, -.185, -.056), .027, .018, 3.5)], vueltas(14), g[:, 0], g[:, 2]))
    poner("muslo_i", GRIS, caja(en(0, -.205, -.050), (.020, .014, .016), .003, g.T))
    poner("muslo_i", NEGRO, loft([(en(0, -.222, -.046), .017, .014, 3.5), (en(0, -.285, -.040), .019, .016, 3.5), (en(0, -.372, -.034), .016, .014, 3.5)], vueltas(14), g[:, 0], g[:, 2]))
    for s in (1, -1):
        piston("muslo_i", en(s * .038, -.10, -.040), en(s * .030, -.34, -.026), .0095, .5)
        poner("muslo_i", NEGRO, tubo([en(s * .020, -.06, .062), en(s * .030, -.15, .070), en(s * .020, -.25, .056), en(s * .014, -.33, .038)], .0065, vueltas(8)), uv=.6)
        remache("muslo_i", en(s * .020, -.10, -.080), -g[:, 2], .0055)
    eje = cad * .5 + rod * .5
    # De perfil, más plano y con la arista marcada, como en la lámina.
    f, f_ = (lambda u, v, w: f_(u, v, w if w < 600 else 600 + (w - 600) * .9)), f
    placa("placa_muslo_i", "muslo_i", [
        [_, _, f(976, 135, 842), f(1008, 128, 846), f(1048, 140, 805), f(1072, 168, 738), _],
        [_, _, f(972, 250, 905), f(1012, 246, 918), f(1072, 245, 876), f(1104, 250, 710), _],
        [_, _, f(975, 370, 928), f(1022, 368, 950), f(1098, 368, 898), f(1136, 370, 770), f(1122, 384, 668)],
        [_, _, f(924, 525, 918), f(1012, 500, 966), f(1112, 500, 926), f(1168, 492, 765), f(1156, 476, 548)],
        [f(862, 662, 610), f(858, 670, 770), f(905, 656, 905), f(1006, 648, 964), f(1116, 638, 930), f(1186, 628, 765), f(1172, 606, 516)],
        [f(898, 790, 640), f(894, 800, 775), f(936, 800, 895), f(1040, 790, 944), f(1128, 795, 918), f(1181, 788, 772), f(1164, 765, 588)],
        [f(944, 872, 712), f(962, 898, 785), f(1016, 936, 868), f(1056, 830, 926), f(1130, 830, 904), f(1160, 918, 826), f(1160, 848, 692)],
    ], eje, .016, [(_, 3, .6), (_, 4, .85), (_, 5, .55)], uv=1.8)
    f = f_
    # Detrás, por dentro, la otra mitad: también salta.
    t = lambda u, v, w: de("e2", u, v, w, 1208) * (-1, 1, 1)
    placa("placa_corva_i", "muslo_i", [
        [t(588, 418, 520), t(632, 402, 545), t(644, 420, 610)],
        [t(580, 520, 470), t(634, 500, 480), t(645, 510, 580)],
        [t(552, 640, 496), t(606, 640, 498), t(624, 640, 600)],
        [t(542, 740, 560), t(578, 752, 560), t(594, 760, 640)],
        [t(520, 850, 636), t(534, 868, 640), t(552, 862, 690)],
    ], eje, .015, uv=1.4)

    # La rodilla.
    k = .2933 * K
    lleva = lambda x: lambda s, z, y: np.array((x(y) + s, y, z))
    eje_x("muslo_i", rod, [
        (NEGRO, [(-.050, 0), (-.050, .047), (-.046, .050), (-.036, .050), (-.034, .046), (-.034, 0)]),
        (ACERO, [(-.064, 0), (-.064, .005), (-.067, .006), (-.067, .014), (-.063, .018), (-.057, .019), (-.057, .026), (-.064, .028), (-.063, .034), (-.050, .037)]),
        (NEGRO, [(.030, 0), (.030, .052), (.034, .058), (.046, .0595), (.052, .056), (.053, .040), (.048, .038), (.048, 0)]),
        (ACERO, [(.047, .0225), (.047, .0345), (.055, .0365), (.059, .0345), (.059, .027), (.055, .0240)]),
        (ACERO, [(.047, 0), (.047, .0175), (.060, .0165), (.064, .012), (.064, .005), (.061, .004), (.061, 0)]),
    ], 36)
    # La horquilla y el eje, que se quedan con el muslo cuando la espinilla se corta.
    eje_x("muslo_i", rod, [(ACERO, [(-.040, 0), (-.040, .016), (.040, .016), (.040, 0)])], 16)
    for q in (.0405, -.0405):
        poner("muslo_i", NEGRO, caja(en(q * .86, -.372, 0) , (.0065, .048, .020), .003, g.T))
    eje_x("pierna_i", rod, [(NEGRO, [(-.032, 0), (-.032, .044), (-.028, .048), (.024, .048), (.028, .044), (.028, 0)])], 32)
    hw = ((905, 42, 886), (955, 57, 918), (1030, 60, 938), (1098, 52, 915), (1138, 33, 866))
    placa("placa_rodilla_i", "pierna_i", [[f(1110 + q * m, v + (abs(q) > .9) * (1030 - v) * .12, w - r) for q, r in ((-1, 62), (-.62, 12), (0, 0), (.62, 12), (1, 62))] for v, m, w in hw], rod, .008, [(_, 1, .3), (_, 3, .3)], uv=1.6)
    poner("pierna_i", GRIS, caja(rod + (0, -.005, .058), (.018, .030, .012), .003))

    # La espinilla: la placa, abierta por delante, y su tapa negra.
    def s(q, v, w):
        y = alto("p3", v)
        return np.array((centro_pierna(y) + q * k, y, fondo(w)))
    placa("placa_espinilla_i", "pierna_i", [
        [s(-122, 130, 388), s(-172, 42, 515), s(-128, 32, 632), s(-46, 92, 700), s(46, 92, 700), s(86, 36, 640), s(106, 12, 560), s(92, 112, 428)],
        [s(-150, 210, 352), s(-205, 190, 500), s(-152, 185, 638), s(-43, 185, 714), s(43, 185, 714), s(96, 185, 652), s(124, 190, 532), s(106, 205, 404)],
        [s(-112, 300, 334), s(-152, 290, 500), s(-108, 285, 618), s(-34, 285, 684), s(32, 285, 684), s(68, 285, 620), s(90, 290, 530), s(82, 300, 430)],
        [s(-74, 388, 350), s(-88, 395, 490), s(-62, 392, 558), s(-25, 390, 592), s(25, 390, 592), s(48, 392, 556), s(62, 395, 490), s(58, 400, 438)],
        [s(-56, 500, 396), s(-62, 500, 430), s(-47, 500, 486), s(-18, 500, 514), s(18, 500, 514), s(47, 500, 486), s(60, 500, 430), s(56, 500, 396)],
        [s(-54, 560, 370), s(-64, 572, 410), s(-50, 578, 464), s(-18, 580, 492), s(18, 580, 492), s(50, 578, 464), s(64, 572, 410), s(54, 560, 370)],
        [s(-52, 594, 374), s(-62, 648, 412), s(-48, 634, 450), s(-20, 610, 476), s(20, 610, 476), s(48, 634, 450), s(62, 648, 412), s(52, 594, 374)],
    ], (rod + cor) / 2 + (0, 0, .03), .008, [(_, 2, .5), (_, 5, .5)], uv=1.8, sin={(0, 3), (1, 3), (2, 3)})
    placa("marco_tapa_i", "pierna_i", [[s(-36, 128, 688), s(0, 126, 700), s(36, 128, 688)], [s(-32, 250, 676), s(0, 250, 688), s(32, 250, 676)], [s(-18, 374, 598), s(0, 376, 604), s(18, 374, 598)]], (rod + cor) / 2, .016, mat=NEGRO, nivel=1)

    # El armazón de la espinilla.
    xc = lleva(centro_pierna)
    poner("pierna_i", NEGRO, prisma(redondear(perfil("p3", (600, -20), (665, 60), (650, 180), (560, 330), (492, 480), (440, 620), (350, 600), (340, 530), (395, 420), (432, 260), (440, 120), (520, 10))), -.024, .024, .006, xc))
    poner("pierna_i", GOMA, prisma(redondear(perfil("p3", (610, 30), (655, 110), (620, 220), (540, 330), (480, 450), (430, 470), (440, 250), (470, 110), (540, 40))), -.0285, .0285, .008, xc), uv=.7)
    poner("pierna_i", NEGRO, prisma(perfil("p3", (430, 14), (560, -22), (600, 60), (560, 190), (415, 200), (380, 120)), -.032, .032, .006, xc))
    poner("pierna_i", GRIS, caja(s(0, 105, 392), (.018, .024, .005), .002, base_xyz((0, 1, .25))))
    piston("pierna_i", s(0, 190, 412), s(0, 560, 262), .0165, .5)
    piston("pierna_i", s(0, -95, 668), s(0, 40, 452), .0095, .5)
    for q in (1, -1):
        poner("pierna_i", NEGRO, tubo([s(q * 56, 120, 560), s(q * 58, 240, 520), s(q * 36, 380, 470), s(q * 30, 520, 410)], .006, vueltas(8)), uv=.6)

    # El corvejón.
    eje_x("pierna_i", cor, [
        (NEGRO, [(.030, 0), (.030, .046), (.034, .0505), (.046, .0505), (.050, .046), (.050, .032), (.046, .030), (.046, 0)]),
        (ACERO, [(.046, .0250), (.046, .0420), (.054, .0450), (.060, .0420), (.062, .034), (.060, .0300), (.054, .0270)]),
        (ACERO, [(.046, 0), (.046, .0205), (.060, .0195), (.064, .0150), (.064, .005), (.061, .004), (.061, 0)]),
        (NEGRO, [(-.050, 0), (-.050, .030), (-.050, .046), (-.046, .0505), (-.034, .0505), (-.030, .046), (-.030, 0)]),
        (ACERO, [(-.061, 0), (-.061, .010), (-.064, .012), (-.064, .018), (-.060, .0200), (-.056, .030), (-.062, .034), (-.060, .0420), (-.054, .0450), (-.046, .0420)]),
    ], 36)
    eje_x("cana_i", cor, [(NEGRO, [(-.0295, 0), (-.0295, .036), (-.026, .039), (.026, .039), (.0295, .036), (.0295, 0)])], 30)

    # La caña.
    placa("placa_cana_i", "cana_i", [
        [s(-52, 745, 424), s(-56, 705, 440), s(-30, 712, 482), _, s(30, 712, 482), s(56, 705, 440), s(52, 745, 424)],
        [s(-54, 812, 408), s(-58, 808, 452), s(-32, 800, 536), _, s(32, 800, 536), s(58, 808, 452), s(54, 812, 408)],
        [s(-52, 888, 474), s(-54, 880, 512), s(-26, 866, 572), s(0, 864, 578), s(26, 866, 572), s(54, 880, 512), s(52, 888, 474)],
        [s(-53, 1000, 540), s(-57, 992, 586), s(-28, 982, 644), s(0, 980, 650), s(28, 982, 644), s(57, 992, 586), s(53, 1000, 540)],
        [s(-56, 1098, 590), s(-62, 1094, 640), s(-32, 1078, 694), s(0, 1072, 701), s(32, 1078, 694), s(62, 1094, 640), s(56, 1098, 590)],
        [s(-54, 1132, 604), s(-60, 1182, 642), s(-36, 1112, 696), _, s(36, 1112, 696), s(60, 1182, 642), s(54, 1132, 604)],
    ], (cor + tob) / 2 - (0, 0, .03), .007, [(_, 2, .6), (_, 4, .6)], uv=1.7)
    poner("cana_i", NEGRO, prisma(redondear(perfil("p3", (300, 720), (420, 690), (452, 720), (430, 800), (520, 900), (600, 1040), (640, 1120), (590, 1190), (470, 1180), (500, 1060), (440, 925), (350, 850), (285, 815))), -.022, .022, .006, xc))
    poner("cana_i", GRIS, caja(s(0, 790, 455), (.014, .030, .008), .002, base_xyz((0, 1, -.35))))
    poner("cana_i", NEGRO, caja(s(0, 735, 400), (.033, .018, .016), .004))
    piston("cana_i", s(0, 905, 362), s(0, 1075, 462), .0085, .35)
    for c in (((325, 838), (410, 850), (395, 905), (375, 925), (348, 922), (338, 895)), ((447, 1062), (475, 1050), (515, 1040), (520, 1110), (470, 1100), (448, 1088))):
        poner("cana_i", NEGRO, prisma(perfil("p3", *c), -.0065, .0065, .002, xc))
    eje_x("cana_i", tob, [
        (NEGRO, [(.022, 0), (.022, .040), (.026, .0437), (.036, .0437), (.040, .040), (.040, .026), (.036, .025), (.036, 0)]),
        (ACERO, [(.036, .0190), (.036, .0335), (.043, .0355), (.047, .0330), (.047, .0270), (.043, .0225)]),
        (ACERO, [(.036, 0), (.036, .0155), (.047, .0145), (.050, .0110), (.050, .004), (.047, .003), (.047, 0)]),
        (NEGRO, [(-.036, 0), (-.036, .025), (-.040, .026), (-.040, .040), (-.036, .0437), (-.026, .0437), (-.022, .040), (-.022, 0)]),
        (ACERO, [(-.046, 0), (-.046, .004), (-.048, .005), (-.048, .012), (-.045, .0150), (-.043, .0225), (-.047, .0270), (-.047, .0330), (-.043, .0355), (-.036, .0335)]),
    ], 32)

    # El pie: se abre hacia fuera.
    abre = lambda z: .268 + (z + .0594) * .17
    xp = lambda desvio=0: lambda q, z, y: np.array((abre(z) + desvio + q, y, z))
    pf = lambda q, v, w: np.array((abre(fondo(w)) + q * k, alto("p3", v), fondo(w)))
    eje_x("pie_i", tob, [(GRIS, [(-.0215, 0), (-.0215, .031), (-.018, .034), (.018, .034), (.0215, .031), (.0215, 0)])], 28)
    poner("pie_i", NEGRO, prisma(redondear(perfil("p3", (480, 1180), (560, 1165), (650, 1185), (715, 1235), (745, 1300), (690, 1330), (600, 1290), (520, 1265), (455, 1262))), -.021, .021, .005, xp()))
    poner("pie_i", NEGRO, prisma(redondear(perfil("p3", (392, 1210), (470, 1215), (472, 1300), (400, 1310), (350, 1290))), -.018, .018, .005, xp()))
    poner("pie_i", ACERO, torno([(0, 0), (0, .017), (.004, .020), (.052, .020), (.056, .016), (.064, .016), (.064, 0)], pf(0, 1160, 398), (0, -1, -.12), vueltas(22)))
    poner("pie_i", LUZ, caja(pf(0, 1148, 366), (.005, .004, .003), .001))
    poner("pie_i", NEGRO, prisma(redondear(perfil("p3", (276, 1368), (318, 1288), (345, 1276), (455, 1292), (484, 1330), (484, 1378), (470, 1392), (290, 1392)), 1, .12), -.046, .046, .007, xp()))
    poner("pie_i", BLANCO, prisma(perfil("p3", (272, 1366), (314, 1284), (338, 1272), (350, 1290), (300, 1376)), -.015, .015, .002, xp()), uv=1.3)
    for q in (1, -1):
        poner("pie_i", GRIS, torno([(0, 0), (0, .0165), (.010, .0165), (.013, .013), (.013, 0)], pf(q * 70, 1336, 645) - (q * .006, 0, 0), (q, 0, 0), vueltas(18)))
    # La puntera: suela de goma, empeine blanco y el dedo del medio.
    sitio = np.array((abre(.0565), .056, .0565))
    for q in (1, -1):
        poner("pie_i", NEGRO, torno([(.020, 0), (.020, .026), (.036, .026), (.040, .022), (.040, .012), (.037, .010), (.037, 0)], sitio, (q, 0, 0), vueltas(24)))
        suela = redondear(perfil("p3", (704, 1400), (716, 1338), (745, 1312), (845, 1312), (925, 1345), (985, 1384), (985, 1402)), 1, .12)
        poner("punta_i", NEGRO, prisma(suela, q * .046 - .018, q * .046 + .018, .005, xp()))
        poner("punta_i", BLANCO, prisma(perfil("p3", (868, 1290), (925, 1302), (982, 1372), (972, 1392), (932, 1345), (868, 1318)), q * .0385 - .007, q * .0385 + .007, .003, xp()), uv=1.3)
        placa("placa_empeine_i", "punta_i", [
            [pf(q * 20, 1188, 712), pf(q * 42, 1202, 722), pf(q * 46, 1250, 728)],
            [pf(q * 22, 1205, 770), pf(q * 54, 1232, 775), pf(q * 64, 1305, 770)],
            [pf(q * 24, 1240, 830), pf(q * 56, 1268, 832), pf(q * 68, 1320, 826)],
            [pf(q * 24, 1272, 880), pf(q * 50, 1292, 882), pf(q * 62, 1322, 880)],
        ], (sitio[0], 0, sitio[2]), .006, uv=1.5, nivel=1)
    poner("punta_i", NEGRO, prisma(redondear(perfil("p3", (700, 1196), (745, 1190), (872, 1258), (932, 1292), (988, 1375), (988, 1398), (880, 1400), (720, 1330)), 1, .14), -.0195, .0195, .004, xp()))
    poner("punta_i", GRIS, caja(pf(0, 1215, 775), (.008, .003, .022), .001, np.array(((1, 0, 0), (0, .87, .5), (0, -.5, .87)))))


def roturas():
    """Los muñones: eje partido, cables arrancados y collar, en los dos lados de cada corte. Solo se ven al romper."""
    azar = np.random.default_rng(7)
    def munon(nombre, hueso, centro, sale, r, fondo_=.0):
        """`sale`: hacia dónde asoma."""
        e, u, w = base_de(sale)
        HUESOS[nombre] = (hueso, HUESOS[hueso][1], np.asarray(centro, float))
        n = vueltas(18)
        centro = np.asarray(centro, float) - e * fondo_
        espejo = hueso.endswith("_i")
        poner(nombre, GRIS, torno([(-.014, 0), (-.014, r * .8), (-.006, r), (.004, r), (.007, r * .92), (.007, r * .74), (-.002, r * .68), (-.002, 0)], centro, e, n), espejo=espejo, uv=.7)
        # El eje, partido: un tubo de acero con el borde a picos.
        m = n
        alturas = .020 + .026 * azar.random(m) * (np.arange(m) % 2)
        V = [centro + (u * math.cos(t) + w * math.sin(t)) * q + e * h for q, hs in ((r * .36, [-.002] * m), (r * .36, alturas), (r * .25, alturas - .003), (r * .25, [-.002] * m)) for t, h in zip(2 * math.pi * np.arange(m) / m, hs)]
        F = [(k * m + i, k * m + (i + 1) % m, (k + 1) * m + (i + 1) % m, (k + 1) * m + i) for k in range(3) for i in range(m)]
        poner(nombre, ACERO, (np.array(V), F), espejo=espejo, uv=.7)
        # Cables, con el cobre pelado.
        for k in range(5 if LIGERO else 7):
            t = 2 * math.pi * (k + .5 * azar.random()) / (5 if LIGERO else 7)
            d = u * math.cos(t) + w * math.sin(t)
            l, q = r * (.8 + .9 * azar.random()), r * .54
            tuerce = (azar.random(3) - .5) * r * .7
            a = [centro + d * q - e * .004, centro + d * q * 1.05 + e * l * .5, centro + d * q * (1.15 + .5 * azar.random()) + e * l * .85 + tuerce]
            poner(nombre, GOMA, tubo(a, r * .105, 6, 3), espejo=espejo, uv=.5)
            fin = unir(a[2] - a[1])
            poner(nombre, COBRE, tubo([a[2] - fin * .002, a[2] + fin * r * .34], [r * .068, r * .035], 5, 1), espejo=espejo, uv=.5)
    dir_ = lambda n: -HUESOS[n][1][:, 1]
    for m, r, a, b in (("brazo", .044, .006, .0), ("antebrazo", .031, .0, .004), ("muslo", .055, .0, .0), ("pierna", .040, .0, .0)):
        h = m + "_i"
        padre, _, sitio = HUESOS[h]
        if m == "brazo":
            x = np.array((1.0, 0, 0))
            munon(f"roto_{m}_dentro_i", padre, sitio - x * .040, x, r)
            munon(f"roto_{m}_fuera_i", h, sitio - x * .030, -x, r * .85)
        elif m == "muslo":
            x = np.array((1.0, 0, 0))
            munon(f"roto_{m}_dentro_i", padre, sitio - x * .046, x, r)
            munon(f"roto_{m}_fuera_i", h, sitio - x * .046, -x, r * .85)
        else:
            d = dir_(padre)
            munon(f"roto_{m}_dentro_i", padre, sitio + d * (.018 if m == "antebrazo" else .022), d, r)
            munon(f"roto_{m}_fuera_i", h, sitio - dir_(h) * (.018 if m == "antebrazo" else .040), -dir_(h), r)
    e = unir((0, .55, .8))
    munon("roto_cabeza_dentro", "cuello", np.array(J["cuello"]) + e * .050, e, .044)
    munon("roto_cabeza_fuera", "cabeza", np.array((0, 1.752, .085)), (0, -.75, -.6), .040)


# --- La metralleta: se hace en sus ejes (Z, hacia la boca; Y, arriba) y cuelga de la mano derecha --------------------------

CAÑON = unir((0, -.955, .295))
G_ARMA = np.stack((np.array((1.0, 0, 0)), np.cross(CAÑON, (1, 0, 0)), CAÑON), 1)
S_ARMA = np.array((-.356, alto("p2", 700), fondo(850)))


def metralleta():
    """Medida sobre la lámina: `s`, a lo largo, y `h`, a lo alto, en puntos del trozo p2 desde (1000, 700)."""
    q = .26667 * K
    origen = np.array((0, alto("p2", 700), fondo(1000)))
    HUESOS["metralleta"] = ("mano_d", G_ARMA, S_ARMA)
    o = np.array((S_ARMA[0], *origen[1:]))
    lleva = lambda x, s, h: o + G_ARMA @ np.array((x, h * q, s * q))
    def pr(mat, cont, medio, bisel=.002, x=0, uv=1.0, redondo=0):
        c = redondear(cont, redondo, .14) if redondo else cont
        poner("metralleta", mat, prisma(c, x - medio, x + medio, bisel, lleva), uv=uv)
    rect = lambda s0, s1, h0, h1: [(s0, h0), (s1, h0), (s1, h1), (s0, h1)]
    # La culata, hueca.
    pr(NEGRO, [(-452, -42), (-418, -48), (-405, 92), (-440, 100), (-455, 88)], .016, .003, redondo=1)
    pr(NEGRO, [(-420, 48), (-405, 92), (-140, 100), (-120, 40), (-170, 44)], .011, .003)
    pr(NEGRO, [(-430, -44), (-400, -40), (-150, 8), (-130, 44), (-170, 40), (-405, -12)], .009, .002)
    # El cajón de mecanismos y su carcasa blanca.
    pr(NEGRO, [(-185, 10), (-150, -22), (150, -26), (360, -18), (700, 10), (700, 112), (-120, 118), (-185, 100)], .020, .003)
    for x in (.0205, -.0205):
        pr(BLANCO, [(-172, 42), (-150, 30), (30, 26), (120, -6), (190, -8), (330, 22), (420, 52), (668, 52), (684, 62), (684, 96), (400, 100), (330, 112), (60, 112), (-150, 108), (-172, 90)], .0045, .002, x, uv=1.5)
        pr(NEGRO, [(-95, 78), (-88, 70), (90, 70), (97, 78), (90, 86), (-88, 86)], .0052, .001, x)
        pr(NEGRO, [(196, 46), (210, 36), (312, 36), (326, 46), (312, 66), (210, 66)], .0052, .001, x)
        pr(LUZ, rect(222, 300, 47, 54), .0060, .0008, x)
        pr(LUZ, rect(418, 512, 30, 37), .0062, .0008, x * 1.02)
        pr(LUZ, rect(566, 578, 22, 32), .0062, .0008, x * 1.02)
        for s, h in ((-120, 98), (-20, 50), (150, 98), (350, 88), (600, 84)):
            poner("metralleta", GRIS, torno([(0, 0), (0, .0028), (.0008, .0026), (.0008, 0)], lleva(x + math.copysign(.0045, x), s, h), (math.copysign(1, x), 0, 0), 8))
    # Raíl, mira y guardamanos.
    pr(NEGRO, rect(-110, 690, 112, 128), .0115, .002)
    for s in np.arange(120, 680, 24 if not LIGERO else 48):
        pr(NEGRO, rect(s, s + (13 if not LIGERO else 26), 124, 140), .0125, .0012, uv=.7)
    pr(NEGRO, [(-105, 126), (-95, 158), (-40, 160), (-30, 128)], .014, .003)
    pr(NEGRO, [(-15, 126), (-8, 172), (10, 180), (88, 180), (100, 168), (104, 126)], .017, .004)
    pr(GRIS, rect(104, 110, 138, 168), .011, .002)
    pr(NEGRO, [(372, -24), (392, -34), (600, -30), (616, -18), (616, 50), (372, 50)], .0235, .004, redondo=1)
    for s in np.arange(400, 590, 32 if not LIGERO else 64):
        pr(GOMA, rect(s, s + 15, -40, -26), .018, .0015, uv=.7)
    # Cargador.
    pr(NEGRO, [(168, 4), (330, 4), (344, -128), (334, -138), (176, -136), (162, -124)], .0155, .003)
    for x in (.0155, -.0155):
        pr(GOMA, [(188, -14), (312, -14), (322, -112), (184, -112)], .0016, .001, x)
        pr(NEGRO, rect(246, 256, -116, -12), .0024, .0008, x)
    # Empuñadura, gatillo y guardamonte.
    pr(GOMA, [(-62, -10), (14, -10), (-4, -90), (-20, -176), (-84, -178), (-88, -160), (-70, -90)], .0135, .004, redondo=1)
    pr(NEGRO, [(10, -24), (150, -24), (140, -78), (118, -90), (20, -90), (4, -80), (8, -70), (112, -74), (126, -62), (132, -34), (12, -34)], .006, .0015)
    pr(ACERO, [(62, -24), (78, -24), (76, -50), (66, -68), (58, -66), (66, -46)], .0035, .001)
    # Cañón.
    e = CAÑON
    c = lambda s: lleva(0, s, 82)
    largo = lambda a, b: (b - a) * q
    poner("metralleta", NEGRO, torno([(0, 0), (0, .0125), (largo(690, 704), .0125), (largo(690, 706), .0085), (largo(690, 722), .0085), (largo(690, 724), .0145), (largo(690, 796), .0145), (largo(690, 800), .0130), (largo(690, 800), .0080), (largo(690, 772), .0070), (largo(690, 772), 0)], c(690), e, vueltas(22)))
    poner("metralleta", ACERO, torno([(0, .0085), (0, .0108), (largo(0, 9), .0108), (largo(0, 9), .0085)], c(708), e, vueltas(22)))
    PUNTOS["boca_arma"] = ("metralleta", G_ARMA, c(800))
    PUNTOS["guardamanos"] = ("metralleta", G_ARMA, lleva(0, 480, -40))


PUNTOS = {}  # Sitios sin nada que dibujar, para el código: padre, giro y posición.


# --- Montarlo -------------------------------------------------------------------------------------------------------------

colgar_mano(1, .42, .55)
colgar_mano(-1, 1.05, 1.75)
for hacer in (torso, cintura, pelvis, cabeza, brazo, mano, pierna, roturas, metralleta):
    hacer()
M = np.diag((-1.0, 1, 1))
for n in [n for n in HUESOS if n.endswith("_i")]:
    d = n[:-2] + "_d"
    if d not in HUESOS:
        p, g, s = HUESOS[n]
        HUESOS[d] = (p[:-2] + "_d" if p.endswith("_i") else p, M @ g @ M, s * (-1, 1, 1))
        if n in PLACAS:
            PLACAS[d] = HUESOS[d][0]
PUNTOS["ojo"] = ("cabeza", np.stack(((1, 0, 0), np.cross(MIRA, (1, 0, 0)), MIRA), 1), OJO + MIRA * .02)


def reflejada(p):
    """La misma pieza, al otro lado: se pasa a los ejes de su hueso, se refleja y se pone en el hueso de enfrente."""
    n = p["hueso"]
    if n.endswith("_i"):
        d = n[:-2] + "_d"
        V = (((p["V"] - HUESOS[n][2]) @ HUESOS[n][1]) * (-1, 1, 1)) @ HUESOS[d][1].T + HUESOS[d][2]
    else:
        d, V = n, p["V"] * (-1, 1, 1)
    return dict(p, hueso=d, V=V, F=[tuple(reversed(f)) for f in p["F"]])


def juntar(piezas, nombre):
    """Una malla de Blender con todas: el material, por cara, y el hueso, por punto."""
    V, F, m, cual, n = [], [], [], [], 0
    for p in piezas:
        V.append(p["V"])
        F += [tuple(i + n for i in f) for f in p["F"]]
        m += p["m"]
        cual += [NOMBRES.index(p["hueso"])] * len(p["V"])
        n += len(p["V"])
    V = np.concatenate(V)
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(np.stack((V[:, 0], -V[:, 2], V[:, 1]), 1).tolist(), [], F)
    me.polygons.foreach_set("material_index", m)
    me.attributes.new("hueso", "INT", "POINT").data.foreach_set("value", cual)
    me.polygons.foreach_set("use_smooth", [True] * len(F))
    me.update()
    me.set_sharp_from_angle(angle=math.radians(36))
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


BAJO = min(p["V"][:, 1].min() for p in PIEZAS)
for p in PIEZAS:
    p["V"] = p["V"] - (0, BAJO, 0)
for lista in (HUESOS, PUNTOS):
    for n, (p, g, s) in lista.items():
        lista[n] = (p, g, s - (0, BAJO, 0))
NOMBRES = list(HUESOS)


def aligerar(p, queda):
    """Para el móvil: la misma pieza con menos triángulos."""
    me = bpy.data.meshes.new("p")
    me.from_pydata(p["V"].tolist(), [], p["F"])
    ob = bpy.data.objects.new("p", me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = queda
    hecha = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    V, F = np.array([tuple(v.co) for v in hecha.vertices]), [tuple(f.vertices) for f in hecha.polygons]
    bpy.data.objects.remove(ob)
    p.update(V=V, F=F, m=[p["m"][0]] * len(F))


if LIGERO:
    for p in PIEZAS:
        n = sum(len(f) - 2 for f in p["F"])
        if n > 40 and p["m"][0] != LUZ and not (p["hueso"] in PLACAS and p["m"][0] != GOMA) and not (p["hueso"] == "cabeza" and p["uv"] > 1.3):
            aligerar(p, .38 if p["hueso"].startswith("roto") else .42 if p["hueso"] in PLACAS else .56)
DOBLES = [reflejada(p) for p in PIEZAS if p["espejo"]]
if __name__ == "__main__":
    import robot_taller
    robot_taller.hacer(sys.modules["__main__"])

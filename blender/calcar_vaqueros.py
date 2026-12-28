"""
Los vaqueros, calcados de las láminas: el contorno de cada pierna, el relieve de las arrugas y el dibujo de la tela, con las dos piernas distintas.

    python blender/calcar_vaqueros.py frente.png espalda.png lado.png     (necesita numpy, scipy y opencv; no es de Blender)

Parte de la rejilla de `patron_vaqueros` (sastre.py), que guarda luchador.py con `--telas vaqueros`, y deja en blender/cuerpo la forma (vaqueros.npz), el
color (vaqueros.jpg) y el relieve fino (vaqueros-relieve.jpg). La tela simulada solo pone cómo cambia en cada postura.
"""
import os
import sys

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt, map_coordinates

AQUI = os.path.dirname(os.path.abspath(__file__))
q = np.load(os.path.join(AQUI, "caidas", "vaqueros-patron.npz"))
P0, PANEL, n, arriba, abajo, (TIRO, TALLE, BAJO), EJE = q["P"].astype(float), q["panel"], int(q["n"]), int(q["arriba"]), int(q["abajo"]), q["medidas"], q["eje"]
FILAS = arriba + abajo
METRO = 0.00131  # Lo que mide un punto de la lámina.
FONDO, ANCHO, ALTO = np.array((2.3, 2.5, 2.75), np.float32), 640, 2048  # Lo que se aclara, para la luz del juego; y lo que mide cada uno de los cuatro paños en el dibujo.
SUELO = -0.08
suave = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lineal = lambda i: np.where(i <= 0.04045, i / 12.92, ((i + 0.055) / 1.055) ** 2.4).astype(np.float32)
a_srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
borroso = lambda a, sy, sx=None: cv2.GaussianBlur(a, (0, 0), sigmaX=sx or sy, sigmaY=sy)


def tabla(filas):
    f = np.array(filas, float)
    return lambda y: np.stack([np.interp(y, f[:, 0], f[:, k]) for k in range(1, f.shape[1])])


# Medido en las láminas, en puntos: fila, borde de fuera y de dentro de la pierna que se ve a la izquierda, y de dentro y de fuera de la otra.
FRENTE = tabla(((605, 374, 507, 507, 636), (640, 371, 507, 507, 640), (680, 358, 507, 507, 652), (720, 350, 507, 507, 663), (760, 341, 507, 507, 672), (800, 333, 507, 507, 680), (833, 328, 505, 508, 687),
                (860, 322, 500, 512, 692), (890, 315, 493, 516, 699), (920, 311, 486, 521, 705), (950, 306, 481, 526, 708), (980, 301, 475, 531, 711), (1010, 296, 469, 537, 710), (1040, 295, 464, 543, 710), (1070, 293, 460, 551, 716),
                (1100, 286, 455, 554, 720), (1130, 278, 451, 556, 723), (1160, 270, 446, 558, 730), (1190, 262, 440, 560, 739), (1220, 256, 436, 562, 746), (1250, 252, 441, 564, 754), (1280, 249, 442, 566, 760), (1300, 242, 434, 568, 748),
                (1320, 238, 416, 569, 740), (1340, 243, 410, 575, 745), (1370, 251, 408, 592, 740), (1400, 256, 386, 602, 740), (1430, 256, 380, 604, 738)))
ESPALDA = tabla(((590, 384, 516, 516, 644), (640, 378, 516, 516, 652), (680, 367, 516, 516, 662), (720, 358, 516, 516, 672), (760, 346, 516, 516, 683), (800, 336, 516, 516, 692), (836, 322, 514, 518, 702), (860, 318, 508, 522, 705),
                 (890, 317, 502, 527, 708), (920, 316, 496, 534, 711), (950, 313, 491, 541, 715), (980, 311, 484, 548, 716), (1010, 316, 478, 554, 711), (1040, 318, 472, 560, 709), (1070, 311, 468, 567, 720), (1100, 304, 463, 573, 727),
                 (1130, 303, 460, 574, 734), (1160, 296, 458, 576, 738), (1190, 282, 454, 577, 744), (1220, 267, 451, 575, 750), (1250, 257, 448, 571, 759), (1280, 262, 446, 578, 763), (1310, 276, 428, 594, 750), (1340, 266, 422, 604, 762),
                 (1370, 270, 421, 604, 764), (1400, 273, 406, 622, 755), (1430, 278, 396, 634, 750)))
LADO = tabla(((640, 378, 606), (720, 374, 628), (770, 384, 620), (840, 394, 578), (890, 389, 574), (920, 382, 570), (980, 369, 560), (1036, 362, 541), (1070, 354, 526), (1121, 348, 508), (1160, 346, 508), (1193, 340, 511), (1230, 337, 500),
              (1271, 338, 484), (1307, 340, 503), (1350, 333, 491), (1382, 343, 507), (1430, 345, 507)))
# El borde del bajo, en cada lámina: columna y fila.
BAJOS = {("f", -1): ((252, 1406), (285, 1385), (327, 1380), (352, 1395), (374, 1420)), ("f", 1): ((604, 1417), (648, 1402), (684, 1381), (720, 1377), (738, 1395)),
         ("e", 1): ((278, 1406), (339, 1424), (392, 1431)), ("e", -1): ((635, 1427), (696, 1431), (753, 1410)), "l": ((344, 1424), (404, 1417), (469, 1399), (508, 1381))}
# La costura de dentro de su pierna izquierda se ve de frente, algo metida: es el borde del paño. A qué parte del ancho está, según la fila del dibujo (0 a 1).
COSTURA = ((0.265, 1.0), (0.285, 0.93), (0.36, 0.885), (0.49, 0.87), (0.56, 0.895), (0.615, 0.855), (0.68, 0.815), (0.74, 0.805), (0.79, 0.875), (0.825, 0.885), (0.855, 0.82), (0.88, 0.72), (0.90, 0.75), (0.93, 0.84), (0.96, 0.87), (1.0, 0.87))
laminas = [lineal(cv2.imread(f)[:, :, ::-1].astype(np.float32) / 255) for f in sys.argv[1:4]]


def tapar(im, zona, desde):
    """Quita de la lámina lo que no es pantalón (cinturón, vaina), con tela de otro sitio de la misma."""
    x0, y0, x1, y1 = zona
    m = np.zeros(im.shape[:2], np.float32)
    m[y0:y1, x0:x1] = 1
    m = borroso(m, 2.0)[..., None]
    otro = desde(im)
    im[:] = im * (1 - m) + otro * m


def rellenar(im, bajos, bordes, desde=560):
    """Fuera del pantalón (fondo, manos, botas), tela: la de dentro, como en un espejo puesto en el borde."""
    a = (a_srgb(im) * 255).astype(np.float32)
    fondo = np.median(np.concatenate((a[:, :50], a[:, -50:]), 1), 1)[:, None]
    lisa = borroso(a, 1.2)
    m = (np.abs(lisa - fondo).max(2) > 26) & (lisa[..., 0] < 1.45 * lisa[..., 2] + 8)
    y, x = np.mgrid[0:im.shape[0], 0:im.shape[1]]
    for b in bajos:
        b = np.array(b, float)
        m &= ~((x > b[0, 0] - 45) & (x < b[-1, 0] + 45) & (y > np.interp(x, b[:, 0], b[:, 1]) - 1))
    m[:desde] = False
    b = np.stack([k[:, None] for k in bordes(np.arange(im.shape[0], dtype=float))])
    # Donde las dos piernas se tocan (la bragueta) no hay borde.
    junto = b[2] - b[1] < 3 if len(b) > 2 else np.zeros_like(b[0], bool)
    m &= np.any([(x > b[k] + (4 if k == 0 else np.where(junto, -1, 4))) & (x < b[k + 1] - (4 if k + 2 == len(b) else np.where(junto, -1, 4))) for k in range(0, len(b), 2)], 0)
    m = cv2.morphologyEx(cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9))), cv2.MORPH_OPEN, np.ones((9, 9)))
    m = cv2.erode(m, np.ones((9, 9)))
    fy, fx = distance_transform_edt(m == 0, return_distances=False, return_indices=True)
    ey, ex = np.clip(2 * fy - y, 0, im.shape[0] - 1), np.clip(2 * fx - x, 0, im.shape[1] - 1)
    im[:] = np.where((m[ey, ex] > 0)[..., None], im[ey, ex], im[fy, fx])


# La vaina tapa medio bolsillo de detrás: el del otro lado, dado la vuelta.
tapar(laminas[1], (375, 560, 480, 690), lambda im: cv2.warpAffine(im, np.float32([[-1, 0, 1032], [0, 1, 0]]), (im.shape[1], im.shape[0])))
# Y el cinturón, la pretina: la tela lisa de más abajo.
for im, y in ((laminas[0], 652), (laminas[1], 634)):
    tapar(im, (330, 540, 700, y), lambda i, y=y: cv2.warpAffine(i, np.float32([[1, 0, 0], [0, 1, -95 if y > 640 else -12]]), (i.shape[1], i.shape[0])))

# Los cabos de las trabillas de delante, que ahora son piezas aparte (cuero.py).
tapar(laminas[0], (439, 640, 454, 661), lambda i: cv2.warpAffine(i, np.float32([[1, 0, 0], [0, 1, -30]]), (i.shape[1], i.shape[0])))
tapar(laminas[0], (571, 640, 586, 663), lambda i: cv2.warpAffine(i, np.float32([[1, 0, 0], [0, 1, -30]]), (i.shape[1], i.shape[0])))

rellenar(laminas[0], [BAJOS["f", -1], BAJOS["f", 1]], FRENTE)
rellenar(laminas[1], [BAJOS["e", 1], BAJOS["e", -1]], ESPALDA)
rellenar(laminas[2], [BAJOS["l"]], LADO, 880)

if os.environ.get("MIRAR"):
    for i, im in enumerate(laminas):
        cv2.imwrite(os.path.join(os.environ["MIRAR"], f"rellena{i}.jpg"), np.clip(a_srgb(im) * 400, 0, 255)[:, :, ::-1])

# --- La forma ---------------------------------------------------------------------

clave = {}
for cara_i, cara in enumerate(PANEL):
    for e, esquina in enumerate(cara):
        clave[tuple(int(k) for k in esquina)] = int(q["caras"][cara_i][e])
J, I = np.mgrid[0:FILAS + 1, 0:n + 1]
G = {}  # De cada paño (lado, cara): el sitio de cada punto, y dónde cae en cada lámina.
ejes = lambda z: (np.interp(z, EJE[::-1, 1], EJE[::-1, 0]), np.interp(z, EJE[::-1, 1], -EJE[::-1, 2]))
v = np.clip((J - arriba) / abajo, 0, 1)
ang = np.pi * I / n
baja = v[:, 0]
yb = 833 + baja * (1408 - 833)  # La fila de la lámina a cada altura de la pierna.
liso = lambda t: cv2.GaussianBlur(t.T.astype(np.float32), (0, 0), sigmaX=0.01, sigmaY=1.3, borderType=cv2.BORDER_REPLICATE).T.astype(float)
delante, detras, lado_ = liso(FRENTE(yb)), liso(ESPALDA(yb + 3)), liso(LADO(yb))
recta = lambda t: t - (t[arriba] + (t[-1] - t[arriba]) * baja)
for lado in (1, -1):
    # Su izquierda se ve a la derecha en la lámina de frente y a la izquierda en la de espaldas.
    f0, f1 = (delante[3], delante[2]) if lado > 0 else (delante[0], delante[1])
    e0, e1 = (detras[0], detras[1]) if lado > 0 else (detras[3], detras[2])
    medio = 0.5 * METRO * (recta((f0 + f1) / 2) * lado - recta((e0 + e1) / 2) * lado)
    rx = METRO * (0.6 * np.abs(f0 - f1) + 0.4 * np.abs(e0 - e1)) / 2
    ry = METRO * (lado_[1] - lado_[0]) / 2
    hondo = -METRO * recta((lado_[0] + lado_[1]) / 2)
    for cara in (1, -1):
        base = np.array([[P0[clave[(lado, cara, j, i)]] if (lado, cara, j, i) in clave else (np.nan,) * 3 for i in range(n + 1)] for j in range(FILAS + 1)])
        bajo = SUELO + 0.062 + np.sin(ang) * (0.036 if cara > 0 else -0.020)
        z = TIRO + (bajo - TIRO) * v
        ex, ey = ejes(z)
        cx = ex + (rx[arriba] + 0.002 - ex[arriba, 0]) * (1 - v) ** 1.5 + medio[:, None]
        anchura = np.minimum(rx[:, None], cx - 0.004)
        X = np.stack((lado * (cx + np.where(np.cos(ang) > 0, rx[:, None], anchura) * np.cos(ang)), ey + hondo[:, None] - cara * ry[:, None] * np.sin(ang), z), -1)
        k = suave(arriba - 1.0, arriba + 9.0, J.astype(float))[..., None]
        base = np.where(np.isnan(base), X, base)
        forma = np.where(J[..., None] <= arriba, base, base * (1 - k) + X * k)
        # Dónde mirar.
        mira, borde = (FRENTE, "f") if cara > 0 else (ESPALDA, "e")
        tiro, cinto = (833, 605) if cara > 0 else (836, 612)
        en_pierna = J > arriba
        yy = np.where(en_pierna, tiro + v * (1408 - tiro), tiro - (base[..., 2] - TIRO) / (TALLE - TIRO) * (tiro - cinto))
        yy = np.where(en_pierna, yy, yy - np.maximum(yy - tiro + 6, 0) * suave(0.80, 0.95, I / n))  # Por el medio no llega al hueco de entre las piernas.
        t = mira(yy)
        fuera, dentro = (t[3], t[2]) if (lado > 0) == (cara > 0) else (t[0], t[1])
        ceja = 0.05 * np.pi
        parte = I / n
        if (lado, cara) == (1, 1):
            c = np.array(COSTURA)
            parte = parte - (1 - np.interp(J / FILAS, c[:, 0], c[:, 1])) * suave(0.35, 1.0, parte)
        a = ceja + (np.pi - 2 * ceja) * parte
        x_pierna = (fuera + dentro) / 2 + (fuera - dentro) / 2 * np.cos(a) * 0.99
        costado = np.interp(base[..., 2], np.sort(base[:arriba + 1, 0, 2]), np.abs(base[:arriba + 1, 0, 0])[np.argsort(base[:arriba + 1, 0, 2])])
        centro = 507.0 if cara > 0 else 516.0
        x_cadera = centro + (fuera - centro) * (0.5 * np.clip(np.abs(base[..., 0]) / np.maximum(costado, 1e-3), 0, 1) + 0.5 * (1 - I / n)) * 0.985
        k = suave(arriba - 2.0, arriba + 3.0, J.astype(float))
        xx = x_cadera * (1 - k) + x_pierna * k
        b = np.array(BAJOS[(borde, lado)], float)
        yy = yy + v * (np.interp(xx, b[:, 0], b[:, 1]) - 1408 - 1.0)
        # De lado, para lo que de frente se ve de canto.
        ys = 833 + v * (1408 - 833)
        s = LADO(ys)
        xs = (s[0] + s[1]) / 2 + (s[1] - s[0]) / 2 * np.sin(ang) * cara * 0.97
        b = np.array(BAJOS["l"], float)
        ys = ys + v * (np.interp(xs, b[:, 0], b[:, 1]) - 1408 - 1.0)
        peso = suave(np.pi * 0.30, np.pi * 0.13, ang) * suave(885, 935, ys)
        G[lado, cara] = dict(forma=forma, x=xx, y=yy, xs=xs, ys=ys, peso=peso)

# --- El dibujo ----------------------------------------------------------------------

vv, uu = np.mgrid[0:ALTO, 0:ANCHO].astype(np.float32)
fila, columna = vv / (ALTO - 1) * FILAS, uu / (ANCHO - 1) * n
muestra = lambda c, orden=1: map_coordinates(c, [fila, columna], order=orden, mode="nearest").astype(np.float32)
coger = lambda im, x, y: np.maximum(cv2.remap(im, muestra(x, 3), muestra(y, 3), cv2.INTER_LANCZOS4), 0.0015)
azar = np.random.default_rng(5)
CM = ALTO / 1.17 / 100  # Puntos del dibujo por centímetro, a lo largo; a lo ancho, parecido.
CX = ANCHO / 0.40 / 100
colores, finos, hondos = {}, {}, {}
for (lado, cara), g in G.items():
    c = coger(laminas[0 if cara > 0 else 1], g["x"], g["y"])
    if (lado, cara) == (-1, 1):  # Un brillo suelto en la costura de fuera: tela de al lado.
        h, a = vv / ALTO, uu / ANCHO
        m = (suave(0.255, 0.275, h) * suave(0.385, 0.365, h) * suave(0.20, 0.15, a))[..., None]
        c = c * (1 - m) + np.roll(c, -int(0.22 * ANCHO), 1) * m
    de_lado = coger(laminas[2], g["xs"], g["ys"])
    w = muestra(g["peso"])[..., None]
    # El mismo tono que lo de al lado.
    m = ((w > 0.05) & (w < 0.95)).astype(np.float32)
    razon = borroso(c * m, 9 * CM, 3 * CX) / np.maximum(borroso(de_lado * m, 9 * CM, 3 * CX), 1e-5)
    llega = (borroso(m[..., 0], 9 * CM, 3 * CX) > 0.02)[..., None]
    c = c * (1 - w) + de_lado * np.clip(np.where(llega, razon, 1), 0.6, 1.7) * w
    L = np.log(c.mean(2))
    # Hacia los bordes la lámina se oscurece sola, por la luz: eso lo pone el juego.
    columnas = borroso(np.repeat(np.median(L[int(0.1 * ALTO):int(0.95 * ALTO)], 0)[None], 8, 0), 1, 2.5 * CX)[0]
    c *= np.exp(-0.85 * (columnas - columnas.max()))[None, :, None]
    L = np.log(c.mean(2))
    hondos[lado, cara] = borroso(L, 1.3 * CM, 1.5 * CX) - borroso(L, 5.5 * CM, 5.5 * CX)
    # Parte de la sombra de las arrugas se la queda la luz del juego.
    c *= np.exp(-0.30 * hondos[lado, cara] - 0.35 * (borroso(L, 5 * CM, 5 * CX) - np.median(L)))[..., None]
    # La lámina no llega al hilo: sarga y mota, muy leves.
    x, y = uu / CX, vv / CM
    grano = borroso(azar.normal(0, 1, (ALTO, ANCHO)).astype(np.float32), 0.8, 0.6) * 1.8
    veta = borroso(azar.normal(0, 1, (ALTO, ANCHO)).astype(np.float32), 9, 0.6) * 4.5
    sarga = np.sin((x * 1.0 + y) * 2 * np.pi / 0.21)
    c *= (1 + 0.09 * grano + 0.07 * veta + 0.05 * sarga)[..., None]
    colores[lado, cara] = c
    L = np.log(np.maximum(c.mean(2), 1e-4))
    finos[lado, cara] = 0.00035 * (borroso(L, 0.05 * CM, 0.05 * CX) - borroso(L, 0.9 * CM, 0.9 * CX)) + 0.00003 * sarga + 0.0011 * (borroso(L, 0.25 * CM, 0.25 * CX) - borroso(L, 1.0 * CM, 1.0 * CX))

orden = [(1, 1), (1, -1), (-1, 1), (-1, -1)]
color = np.concatenate([colores[k] for k in orden], 1) * FONDO
print("COLOR medio", color.reshape(-1, 3).mean(0).round(4))
alto = np.concatenate([finos[k] for k in orden], 1)
gy, gx = np.gradient(alto)
nm = np.dstack((-gx * CX * 100, gy * CM * 100, np.ones_like(gx)))
nm /= np.linalg.norm(nm, axis=2, keepdims=True)
salida = os.path.join(AQUI, "cuerpo")
cv2.imwrite(os.path.join(salida, "vaqueros.jpg"), (np.clip(a_srgb(np.clip(color, 0, 1)), 0, 1) * 255).round().astype(np.uint8)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 93])
cv2.imwrite(os.path.join(salida, "vaqueros-relieve.jpg"), ((nm * 0.5 + 0.5) * 255).round().astype(np.uint8)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 93])

# --- El relieve de las arrugas, en la malla --------------------------------------------

suma, cuenta = np.zeros_like(P0), np.zeros(len(P0))
relieve = np.zeros(len(P0))
for (lado, cara), g in G.items():
    F = g["forma"]
    d = hondos[lado, cara]
    h = d[(J / FILAS * (ALTO - 1)).round().astype(int), (I / n * (ANCHO - 1)).round().astype(int)]
    # Más hondas cuanto más abajo, donde se amontona; en la pretina, nada. La luz de los pespuntes y los bolsillos no es relieve.
    fuerza = np.interp(J, (0, 4, arriba * 0.6, arriba, arriba + abajo * 0.45, arriba + abajo * 0.8, FILAS - 3, FILAS), (0, 0, 0.007, 0.012, 0.018, 0.026, 0.012, 0.004))
    # En las costuras ya va en el contorno, que es donde se verían los dientes.
    h = fuerza * np.tanh(h * 2.0) * (0.25 + 0.75 * np.sin(np.pi * I / n))
    for (l, c, j, i), k in clave.items():
        if (l, c) == (lado, cara):
            suma[k] += F[j, i]
            relieve[k] += h[j, i]
            cuenta[k] += 1
forma = suma / cuenta[:, None]
relieve /= cuenta
caras = q["caras"]
N = np.zeros_like(forma)
cr = np.cross(forma[caras[:, 2]] - forma[caras[:, 0]], forma[caras[:, 3]] - forma[caras[:, 1]])
for k in range(4):
    np.add.at(N, caras[:, k], cr)
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
fuera = np.sign((N * (forma - np.stack((np.sign(forma[:, 0]) * 0.1, np.zeros(len(forma)), forma[:, 2]), 1))).sum(1).mean())
forma += N * fuera * relieve[:, None]
uv = np.array([[((orden.index((int(l), int(c))) + (0.004 + 0.992 * i / n)) / 4, 1 - j / FILAS) for l, c, j, i in cara] for cara in PANEL], np.float32)
np.savez_compressed(os.path.join(salida, "vaqueros.npz"), forma=forma.astype(np.float32), uv=uv)
print("FORMA", len(forma), "relieve", (relieve.min() * 1000).round(1), (relieve.max() * 1000).round(1), "mm; dentro", np.abs(forma[:, 0]).min().round(4), "ancho", np.abs(forma[:, 0]).max().round(3))

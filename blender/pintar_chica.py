"""Pinta a la chica calcando su lámina: cada punto de la textura coge el color de la vista que mejor lo ve.

  python blender/pintar_chica.py PLANO.npz SALIDA_COLOR.png SALIDA_RELIEVE.png SALIDA_BRILLO.png

PLANO.npz lo hace desplegar_chica.py. Las láminas son privadas: no se suben, solo la textura."""
import os
import sys

import cv2
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(AQUI, "..", "referencias", "enemigos")
LADO = 2048
PUNTO, SUELA = 1.955 / 970, 979
CENTRO = {"frente": 316, "lado": 762, "espalda": 1247}

d = np.load(sys.argv[1])
UV, T, MAT, nombres = d["uv"], d["tri"], d["mat"], [str(k) for k in d["nombres"]]
lineal = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)


def leer(nombre):
    return cv2.imread(os.path.join(REF, nombre))[..., ::-1].astype(np.float32) / 255


# --- Cada punto de la textura, a qué triángulo pertenece -----------------------------
def rellenar(P, cuales, n, z=None):
    """Dibuja triángulos y devuelve, por píxel, cuál es y su sitio dentro de él; con z, gana el más cercano."""
    alto, ancho = n
    quien = np.full((alto, ancho), -1, np.int32)
    dentro = np.zeros((alto, ancho, 3), np.float32)
    fondo = np.full((alto, ancho), -1e9, np.float32)
    for t in cuales:
        p = P[t]
        x0, y0 = np.floor(p.min(0) - 0.5).astype(int)
        x1, y1 = np.ceil(p.max(0) + 0.5).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, ancho - 1), min(y1, alto - 1)
        if x1 < x0 or y1 < y0:
            continue
        (ax, ay), (bx, by), (cx, cy) = p
        det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(det) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) - ax, np.arange(y0, y1 + 1) - ay)
        b = (gx * (cy - ay) - (cx - ax) * gy) / det
        c = ((bx - ax) * gy - gx * (by - ay)) / det
        a = 1 - b - c
        m = min(0.0, -0.5 / max(np.hypot(bx - ax, by - ay), np.hypot(cx - ax, cy - ay), 1.0)) if z is None else -1e-4
        si = (a >= m) & (b >= m) & (c >= m)
        if not si.any():
            continue
        s = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        if z is not None:
            zz = a * z[t, 0] + b * z[t, 1] + c * z[t, 2]
            si &= zz > fondo[s]
            fondo[s][si] = zz[si]
        quien[s][si] = t
        if z is None:
            dentro[s][si] = np.stack((a, b, c), -1)[si]
    return quien, dentro, fondo


P = np.stack((UV[..., 0] * LADO - 0.5, (1 - UV[..., 1]) * LADO - 0.5), -1)
quien, bari, _ = rellenar(P, range(len(T)), (LADO, LADO))
hay = quien >= 0
q, b = quien[hay], bari[hay]
b = np.clip(b, 0, 1)
b /= b.sum(1, keepdims=True)
en = lambda A: (A[T[q]] * b[..., None]).sum(1)
mat = MAT[q]
de = lambda *k: np.isin(mat, [nombres.index(i) for i in k])
piel, cara = de("piel"), de("piel_cara")
cuero = de("cuero", "chaqueta", "puno", "banda", "bota")
print("TEXELES", hay.mean().round(3))

# --- Las láminas, limpias ------------------------------------------------------------


def de_que(L):
    """Qué es cada píxel de la lámina: piel, cuero o ninguna de las dos."""
    suave = cv2.GaussianBlur(L, (0, 0), 0.8)
    r, g, a = suave[..., 0], suave[..., 1], suave[..., 2]
    luz = suave.max(-1)
    es_piel = (r > a * 1.12) & (r > g * 1.05) & (luz > 0.22) & (luz < 0.93)
    es_piel = cv2.erode(cv2.morphologyEx(es_piel.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))), np.ones((3, 3)))
    gris = luz - suave.min(-1) < 0.10
    fondo = gris & (luz > 0.60)
    fondo = cv2.dilate(cv2.morphologyEx(fondo.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))), np.ones((5, 5)))
    # Las chapas y las hebillas tampoco: su sitio en el modelo es otro.
    chapa = gris & (luz > 0.50)
    fondo = np.maximum(fondo, cv2.dilate(cv2.morphologyEx(chapa.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2))), np.ones((5, 5))))
    return es_piel.astype(np.float32), (1 - fondo).astype(np.float32) * (1 - cv2.dilate(es_piel, np.ones((3, 3)))).astype(np.float32)


CUERPO, CABEZA = leer("chica1_cuerpo.png"), leer("chica1_cabeza.png")
# Los labios van pintados de gris: también son cara.
for x0, x1, y0, y1 in ((356, 474, 384, 450), (1298, 1368, 402, 476)):
    LABIOS = np.zeros(CABEZA.shape[:2], np.float32)
    LABIOS[y0:y1, x0:x1] = 1
    CARA = LABIOS if x0 < 400 else np.maximum(CARA, LABIOS * (CABEZA.max(-1) < 0.62))


def igualar(L, es_piel, radio, cuanto):
    """La piel, sin las sombras grandes de la lámina: así las tres vistas casan."""
    m = cv2.erode(es_piel, np.ones((3, 3)))
    luz = L @ np.array((0.3, 0.55, 0.15), np.float32)
    medio = np.median(luz[m > 0])
    ancha = cv2.GaussianBlur(luz * m, (0, 0), radio) / np.maximum(cv2.GaussianBlur(m, (0, 0), radio), 1e-3)
    k = (medio / np.clip(ancha, 0.08, 1)) ** cuanto
    return np.where((es_piel > 0)[..., None], L * np.clip(k, 0.6, 1.8)[..., None], L).astype(np.float32)


capas = {"cuerpo": (CUERPO, *de_que(CUERPO)), "cabeza": (CABEZA, *de_que(CABEZA))}
L_, p_, c_ = capas["cuerpo"]
capas["cuerpo"] = (igualar(L_, p_, 18, 0.75), cv2.erode(p_, np.ones((5, 5))), c_)


def muestra(im, x, y):
    n = -len(x) % 4096
    a, b = (np.pad(k.astype(np.float32), (0, n), "edge").reshape(-1, 4096) for k in (x, y))
    r = cv2.remap(im, a, b, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return r.reshape(-1, *im.shape[2:])[:len(x)]


CONTORNO = {}


def vista(cual, lamina, fuerza, espejo=False):
    """Color, cuánto se fía de él y si es piel, para todos los puntos desde una vista."""
    X, N = d[cual], d[cual + "_n"]
    s = -1.0 if espejo else 1.0
    if cual == "lado":
        lejos, fuera = lambda A: A[:, 1] * -1, lambda A: A[:, 0] * -s
    else:
        k = 1 if cual == "frente" else -1
        lejos, fuera = lambda A: A[:, 0] * k, lambda A: A[:, 1] * -k
    # Lo que tapa a cada punto, en la propia vista.
    e = 1.0 / 0.0014
    x, y, z = lejos(X), X[:, 2], fuera(X)
    ox, oy = x.min() - 0.02, y.max() + 0.02
    A = np.stack(((x - ox) * e, (oy - y) * e), -1)
    n = (int((oy - y.min() + 0.02) * e), int((x.max() + 0.02 - ox) * e))
    if (cual, espejo) not in CONTORNO:
        CONTORNO[cual, espejo] = rellenar(A[T], range(len(T)), n, z[T])[2]
    fondo = CONTORNO[cual, espejo]
    p, nn = en(X), en(N)
    px, py, pz, frente = lejos(p), p[:, 2], fuera(p), fuera(nn) / np.maximum(np.linalg.norm(nn, axis=1), 1e-6)
    if s > 0 and cual == "lado":
        print("DEL REVÉS", {k: round(float((frente[de(k)] < 0).mean()), 2) for k in nombres})
    tapa = cv2.dilate(fondo, np.ones((3, 3)))
    hondo = muestra(tapa, (px - ox) * e, (oy - py) * e)
    ve = np.clip((frente - 0.12) / 0.5, 0, 1) ** 1.5 * (pz > hondo - 0.007)
    L, es_piel, es_cuero = capas[lamina]
    if lamina == "cuerpo":
        u, v = CENTRO[cual] + px / PUNTO, SUELA - py / PUNTO
        dentro = np.ones(len(u))
    elif cual == "frente":
        u, v = 416 + px / 0.00048, 8 + (1.955 - py) / 0.00048
        dentro = np.clip((620 - v) / 60, 0, 1)
    else:
        u, v = 1393 - (-px + 0.135) / 0.000465, 17 + (1.955 - py) / 0.000465
        dentro = np.clip((600 - v) / 60, 0, 1)
    c = muestra(L, u, v)
    if lamina == "cuerpo":
        fuerza = np.where(cara, 0.02, 1.0) * fuerza
    if lamina == "cabeza":
        es_piel = np.maximum(es_piel, CARA)
    sirve = np.where(piel | cara, muestra(es_piel, u, v), muestra(es_cuero, u, v))
    return c, ve * dentro * fuerza * np.clip(sirve * 1.4 - 0.4, 0, 1)


vistas = [vista("frente", "cuerpo", 1.0), vista("lado", "cuerpo", 0.8), vista("lado", "cuerpo", 0.8, True), vista("espalda", "cuerpo", 1.0),
          vista("frente", "cabeza", 6.0), vista("lado", "cabeza", 6.0), vista("lado", "cabeza", 6.0, True)]
pesos = np.stack([w for _, w in vistas]) ** np.where(cara, 3.0, 1.8)
total = pesos.sum(0)
C = sum(c * w[:, None] for (c, _), w in zip(vistas, pesos)) / np.maximum(total, 1e-6)[:, None]
fe = np.clip(total / 0.05, 0, 1)
for k in ("piel", "piel_cara", "cuero", "chaqueta", "bota", "capucha", "casco"):
    print("CALCADO", k, round(float(fe[de(k)].mean()), 2))

# --- Del dibujo al color de verdad -----------------------------------------------------
azar = np.random.default_rng(5)
reposo = en(d["reposo"])


def extender(v, vale):
    """Rellena lo que ninguna vista enseña con lo de alrededor, en la malla de la textura."""
    im = np.zeros((LADO, LADO, v.shape[1]), np.float32)
    pe = np.zeros((LADO, LADO), np.float32)
    im[hay], pe[hay] = v * vale[:, None], vale
    r, w = im.copy(), pe.copy()
    for s in (2, 5, 12, 30, 80):
        g, h = cv2.GaussianBlur(im, (0, 0), s), cv2.GaussianBlur(pe, (0, 0), s)
        falta = np.clip(1 - w, 0, 1)
        m = np.clip(h * 60, 0, 1) * falta
        r += g / np.maximum(h, 1e-5)[..., None] * m[..., None]
        w += m
    return (r / np.maximum(w, 1e-5)[..., None])[hay], w[hay]


color = np.zeros((len(q), 3))
rugoso, metal = np.full(len(q), 0.5), np.zeros(len(q))
altura = np.zeros(len(q))

# La piel: el color de la lámina, sin los reflejos azules y con la mitad de su luz.
for zona, tono in ((piel, (0.62, 0.45, 0.38)), (cara, (0.56, 0.39, 0.32))):
    medio = np.median(C[zona & (fe > 0.9)], 0) if (zona & (fe > 0.9)).any() else np.array(tono)
    azul = np.clip((C[:, 2] - C[:, 0] * 0.90) / 0.1, 0, 1)
    vale = np.where(zona, fe * (1 - azul), 0)
    v, w = extender(np.where(zona[:, None], C, 0).astype(np.float32), vale.astype(np.float32))
    v = v * np.clip(w, 0, 1)[:, None] + medio * (1 - np.clip(w, 0, 1))[:, None]
    color[zona] = lineal(np.clip(v, 0, 1))[zona] * (0.80 if zona is piel else 0.92)
    print("PIEL", np.round(medio, 2))
rugoso[piel] = 0.56
rugoso[cara] = 0.52
labio = cara & (C.max(1) - C.min(1) < 0.10) & (C.max(1) < 0.5) & (fe > 0.5)
rugoso[labio] = 0.36

# El cuero: negro, con el dibujo de sus pliegues; el brillo de verdad lo pone la luz del juego.
luz = C @ (0.3, 0.55, 0.15)
base = {"cuero": 0.004, "chaqueta": 0.006, "puno": 0.005, "banda": 0.004, "bota": 0.005, "casco": 0.004, "mascara": 0.004, "capucha": 0.0050}
brillo = {"cuero": 0.22, "chaqueta": 0.34, "puno": 0.33, "banda": 0.30, "bota": 0.27, "casco": 0.17, "mascara": 0.30, "capucha": 0.86}
calca = {"cuero": 0.15, "chaqueta": 0.25, "puno": 0.45, "banda": 0.30, "bota": 0.60, "casco": 0.0, "mascara": 0.0, "capucha": 0.45}
negras = de(*base)
v, w = extender(np.where(negras, np.clip(C, 0, 1).T, 0).T.astype(np.float32), np.where(negras, fe, 0).astype(np.float32))
gris = (v @ (0.3, 0.55, 0.15))[:, None]
tibio = np.clip(gris * 0.72 + v * 0.28, 0, 1)
fuerte = lineal(tibio)
fuerte = 0.34 * (1 - np.exp(-(fuerte ** 1.22) * 1.25 / 0.34))  # Los reflejos, aplastados; lo negro, negro.
for k, c0 in base.items():
    s = de(k)
    kk = calca[k] * np.clip(w[s], 0, 1)[:, None]
    color[s] = c0 * (1 - kk) + (fuerte[s] * 0.62 + c0 * 0.12) * kk
    rugoso[s] = brillo[k]
    if k in ("chaqueta", "puno", "bota"):
        color[s] *= (1.07, 1.0, 0.94)  # Reflejo pardo.
altura[negras] = (gris[:, 0] * np.clip(w, 0, 1))[negras]

# La rejilla: rombos de hilo oscuro sobre la piel del muslo.
m = de("media")
p = reposo[m]
lado = np.sign(p[:, 0])
eje = np.array([np.median(np.abs(p[:, 0])), np.median(p[:, 1])])
a = np.arctan2(np.abs(p[:, 0]) - eje[0], -(p[:, 1] - eje[1]))
vueltas = 22
f, g = a / (2 * np.pi) * vueltas, p[:, 2] / 0.0192
hilo = lambda x: np.abs((x + 0.5) % 1 - 0.5)
h = np.minimum(hilo(f + g), hilo(f - g))
raya = np.clip((0.088 - h) / 0.035, 0, 1)
nudo = np.clip((0.13 - np.maximum(hilo(f + g), hilo(f - g))) / 0.05, 0, 1)
raya = np.maximum(raya, nudo)
muslo = np.median(color[piel & (reposo[:, 2] < 1.15)], 0)
sombra = np.clip((0.20 - h) / 0.14, 0, 1)
# El hilo brilla a trozos, como en la lámina.
plata = (0.60 + 0.40 * np.sin(2 * a + p[:, 2] * 19) * np.sin(3 * a - p[:, 2] * 31)) * raya
hebra = np.array((0.02, 0.018, 0.018)) + np.array((0.62, 0.57, 0.54)) * plata[:, None]
color[m] = muslo * (0.80, 0.72, 0.68) * (1 - 0.50 * sombra)[:, None] * (1 - raya)[:, None] + hebra * raya[:, None]
rugoso[m], metal[m] = 0.5 - 0.15 * raya, 0.45 * plata
red = np.zeros(len(q))
red[m] = raya

# Lo de metal y lo demás.
m = de("metal")
cepillo = azar.normal(0, 1, (LADO, LADO)).astype(np.float32)
cepillo = cv2.GaussianBlur(cepillo, (0, 0), sigmaX=7, sigmaY=0.5) * 3
manchas = cv2.GaussianBlur(azar.normal(0, 1, (LADO, LADO)).astype(np.float32), (0, 0), 9) * 18
color[m] = np.array((0.68, 0.68, 0.69)) * (1 + 0.05 * cepillo[hay][m] + 0.05 * manchas[hay][m])[:, None]
rugoso[m], metal[m] = np.clip(0.34 + 0.05 * manchas[hay][m], 0.2, 0.6), 0.62
m = de("cremallera")
dientes = (reposo[m][:, 2] / 0.0026) % 1 < 0.55
color[m] = np.where(dientes[:, None], (0.55, 0.53, 0.50), (0.03, 0.03, 0.03))
rugoso[m], metal[m] = 0.35, np.where(dientes, 0.9, 0.0)
m = de("cristal")
color[m], rugoso[m] = (0.003, 0.003, 0.004), 0.10
m = de("hueco")
color[m], rugoso[m] = (0.004, 0.004, 0.004), 0.9

# Cuánto refleja cada cosa: la tela, casi nada.
reflejo = np.ones(len(q))
reflejo[de("capucha")], reflejo[de("hueco")], reflejo[de("cristal")] = 0.15, 0.1, 0.6

# --- Relieve -----------------------------------------------------------------------------


def lienzo(v, fondo=0.0):
    im = np.full((LADO, LADO, *v.shape[1:]), fondo, np.float32)
    im[hay] = v
    return im


A = lienzo(altura)
mascara = lienzo(negras.astype(np.float32))
borra = lambda im, s: cv2.GaussianBlur(im, (0, 0), s) / np.maximum(cv2.GaussianBlur(mascara, (0, 0), s), 1e-3) * mascara
pliegue = np.clip(borra(A * mascara, 3.0) - borra(A * mascara, 14), -0.12, 0.12)
pliegue *= 1 - lienzo(de("mascara", "capucha").astype(np.float32))
grano = cv2.GaussianBlur(azar.normal(0, 1, (LADO, LADO)).astype(np.float32), (0, 0), 1.1)
grano /= grano.std()
trama = np.sin(np.arange(LADO) * 2 * np.pi / 3.2)[None] * np.sin(np.arange(LADO) * 2 * np.pi / 3.2)[:, None]
tejido = lienzo(de("capucha").astype(np.float32))
poro = lienzo((piel | cara).astype(np.float32))
graba = lienzo((cuero | de("mascara")).astype(np.float32))
liso = lienzo(de("casco").astype(np.float32))
suave = 1 - 0.88 * lienzo(de("cuero").astype(np.float32))
H = (lienzo(red) * 0.10 + pliegue * suave * (1 + 0.0 * lienzo(de("chaqueta", "puno").astype(np.float32))) * (1 - liso) * 1.1 + grano * (graba * 0.030 + poro * 0.02 + liso * 0.004) + trama * tejido * 0.12).astype(np.float32)
gx, gy = cv2.Sobel(H, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(H, cv2.CV_32F, 0, 1, ksize=3) / 8
N = np.stack((-gx, gy, np.ones_like(gx)), -1)
N /= np.linalg.norm(N, axis=-1, keepdims=True)
N[~hay] = (0, 0, 1)


def sangrar(im):
    """Alarga el color fuera de cada isla, para que no asomen las costuras."""
    m = hay.astype(np.float32)
    r = im.copy()
    for _ in range(9):
        g, w = cv2.blur(r * m[..., None], (3, 3)), cv2.blur(m, (3, 3))
        nuevo = (m == 0) & (w > 0)
        r[nuevo] = (g / np.maximum(w, 1e-6)[..., None])[nuevo]
        m[nuevo] = 1
    return r


mira = lambda im: (np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)[..., ::-1]
cv2.imwrite(sys.argv[2], mira(srgb(sangrar(lienzo(color)))))
cv2.imwrite(sys.argv[3], mira(sangrar(N.astype(np.float32)) * 0.5 + 0.5))
cv2.imwrite(sys.argv[4], mira(sangrar(np.stack((lienzo(reflejo), lienzo(rugoso), lienzo(metal)), -1))))

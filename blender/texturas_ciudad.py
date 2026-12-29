"""Saca de las láminas del escenario (referencias/escenario, que no se suben) las texturas de la calle, en public/ciudad.
   python blender/texturas_ciudad.py
Los sitios de cada cosa dentro de vistas.webp y plantas.webp están en VISTAS y PLANTAS, y van igual en src/ciudad/materiales.ts."""
import cv2
import numpy as np
from PIL import Image

DE, A = 'referencias/escenario/', 'public/ciudad/'
abrir = lambda f: np.asarray(Image.open(DE + f).convert('RGB')).astype(np.float32)
izquierda, derecha, vidriera, suelo, muebles = [abrir(f) for f in ('d1-fachadas-izquierda.png', 'd2-fachadas-derecha.png', 'd4-vidriera.png', 'd5-suelo.png', 'd6-mobiliario.png')]


def guardar(a, nombre, calidad=88):
    Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(A + nombre, quality=calidad, method=6)
    print(nombre, a.shape)


def lisa(c, tam):
    """Quita las manchas grandes de luz: queda el grano, que se repite en espejo sin que se note."""
    suave = cv2.GaussianBlur(c, (0, 0), 50)
    return cv2.resize(c - suave + suave.mean((0, 1)), tam, interpolation=cv2.INTER_CUBIC)


def cabe(c, w, h):
    return cv2.resize(c, (w, h), interpolation=cv2.INTER_AREA if w < c.shape[1] else cv2.INTER_CUBIC)


guardar(lisa(suelo[688:858, 550:920], (1024, 512)), 'losa.webp')
guardar(lisa(vidriera[1200:1470, 20:92], (256, 1024)), 'piedra.webp')

# Lo que da luz: vidriera, pantalla y las dos flores de cristal (sobre negro: se suman).
vistas = np.zeros((1024, 1024, 3), np.float32)
vistas[8:1016, 8:472] = cabe(vidriera[150:1442, 217:808], 464, 1008)
vistas[8:728, 488:968] = cabe(derecha[92:544, 352:654], 480, 720)


def petalo(lienzo, x, y, angulo, largo, ancho):
    """Un pétalo de cristal: borde encendido, nervios finos y violeta que acaba en azul."""
    v, u = np.mgrid[0:lienzo.shape[0], 0:lienzo.shape[1]].astype(np.float32)
    dx, dy = u - x, v - y
    a = (dx * np.cos(angulo) + dy * np.sin(angulo)) / largo  # 0 en la base, 1 en la punta.
    b = (-dx * np.sin(angulo) + dy * np.cos(angulo)) / ancho
    medio = np.where((a > 0) & (a < 1), np.sin(np.pi * np.clip(a, 0, 1) ** 0.8) ** 0.8, 0)
    r = np.abs(b) / np.maximum(medio, 1e-3)
    dentro = np.clip((1 - r) * ancho * medio / 1.5, 0, 1)
    borde = np.exp(-(((1 - r) * ancho * medio) / 2.2) ** 2) * dentro
    nervio = np.exp(-((b * ancho) / 1.3) ** 2) * dentro
    fase = (a * 9 - np.abs(b) / np.maximum(medio, 1e-3) * 1.6) % 1
    nervios = np.exp(-((fase - 0.5) / 0.07) ** 2) * dentro
    luz = 0.2 * dentro + 0.9 * borde + 0.7 * nervio + 0.35 * nervios + 0.5 * np.exp(-a * 5) * dentro
    color = np.array([150, 95, 255]) * (1 - a[..., None]) + np.array([70, 215, 255]) * a[..., None]
    lienzo += luz[..., None] * np.clip(color, 0, 255)


hoja, flor = np.zeros((272, 200, 3), np.float32), np.zeros((272, 200, 3), np.float32)
for angulo, largo, ancho in ((-1.57, 250, 52), (-2.5, 110, 24), (-0.65, 110, 24)):
    petalo(hoja, 100, 264, angulo, largo, ancho)
for angulo, largo, ancho in ((-1.75, 150, 34), (-0.75, 118, 28), (-2.7, 104, 28), (0.35, 100, 26), (2.6, 100, 26), (1.5, 110, 30)):
    petalo(flor, 100, 156, angulo, largo, ancho)
vistas[744:1016, 488:688], vistas[744:1016, 712:912] = hoja, flor
guardar(vistas, 'vistas.webp', 90)


def recorte(x0, y0, x1, y1):
    c = muebles[y0:y1, x0:x1]
    fondo = np.median(np.concatenate([c[:, :4].reshape(-1, 3), c[:, -4:].reshape(-1, 3)]), 0)
    alfa = np.clip((np.abs(c - fondo).max(2) - 10) / 22, 0, 1)
    dentro = (alfa > 0.95).astype(np.float32)
    # El borde lleva gris del fondo: se le da el color de lo de dentro.
    peso = cv2.GaussianBlur(dentro, (0, 0), 2)
    color = cv2.GaussianBlur(c * dentro[..., None], (0, 0), 2) / np.maximum(peso, 1e-3)[..., None]
    return np.dstack([np.where((dentro > 0)[..., None], c, color), alfa * 255])


def racimo(c, semilla):
    """Un puñado de hojas de borde irregular."""
    r = np.random.default_rng(semilla)
    y, x = np.mgrid[-1:1:c.shape[0] * 1j, -1:1:c.shape[1] * 1j]
    a = np.arctan2(y, x)
    borde = 0.78 + sum(r.uniform(-0.12, 0.12) * np.cos(k * a + r.uniform(0, 6)) for k in range(2, 7))
    c = c.copy()
    c[..., 3] *= np.clip((borde - np.hypot(x, y)) * 14, 0, 1)
    return cabe(c, 240, 240)


plantas = np.zeros((1024, 1024, 4), np.float32)
arbol, rosa = recorte(572, 8, 835, 250), recorte(1025, 8, 1468, 255)
for i, (x, y) in enumerate(((60, 20), (130, 50), (20, 100), (150, 95))):
    plantas[8:248, 8 + i * 256:248 + i * 256] = racimo(arbol[y:y + 90, x:x + 90], i)
for i, (x, y) in enumerate(((120, 30), (190, 20), (250, 70), (90, 90))):
    plantas[264:504, 8 + i * 256:248 + i * 256] = racimo(rosa[y:y + 100, x:x + 100], 9 + i)
flores = recorte(30, 168, 345, 425)
flores[162:, :, 3] *= (cv2.cvtColor(flores[162:, :, :3].astype(np.uint8), cv2.COLOR_RGB2HSV)[..., 1] > 95) | (flores[162:, :, :3].min(2) > 185)
for de, a in ((0, 24), (118, 174), (292, 315)):
    flores[158:, de:a, 3] = 0  # Los bordes y la raya de luz del macetero.
flores[158:166, :, 3] *= flores[158:166, :, :3].min(2) < 150
plantas[520:936, 8:504] = cabe(flores, 496, 416)
plantas[520:776, 520:904] = cabe(recorte(385, 240, 565, 360), 384, 256)
hojas = recorte(35, 170, 305, 262)
plantas[792:944, 520:968] = cabe(hojas, 448, 152)
guardar(plantas, 'plantas.webp', 90)

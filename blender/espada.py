"""La espada del protagonista, la de la lámina (referencias/diseno/c_detalle.png, v_con.png y c_espalda.png), alargada: 120 cm, como la del juego.
    blender -b --python blender/espada.py -- --glb public/modelos/espada.glb
Ejes, los del juego (src/muneco.ts): la mano, en el origen; la hoja, hacia +Z; el ancho, en Y; el grueso, en X. Metros."""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cuero  # noqa: E402
import sastre  # noqa: E402
from cara import borroso  # noqa: E402

suave = sastre.suave
cuero.LADO = 1024
HOJA, PUÑO, POMO, BRAZO, CASQUILLO, BLOQUE, LISO = (0, 0, 112, 1024), (116, 0, 520, 400), (116, 404, 340, 340), (116, 748, 220, 276), (340, 748, 150, 276), (494, 748, 100, 276), (640, 0, 380, 380)

# Medidas de la lámina, con la hoja de 5,5 cm de ancho.
PUNTA, NACE, AFILA = 1.010, 0.100, 0.885  # La hoja: hasta dónde llega, dónde nace y dónde empieza la punta.
ANCHA, FINA = 0.0275, 0.0225  # Medio ancho, abajo y arriba.
AGARRE = (0.050, -0.107)  # El puño de cuero: de la guarda al pomo.
VUELTAS = 8.5
LAMINA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "referencias", "diseno", "c_detalle.png")
MEDIO, CRUZ = 185.7, 274.0  # En la lámina, donde un punto es un milímetro: por dónde va el eje de la espada y a qué altura está la guarda.
BRONCE, ROZADO = np.array((0.090, 0.060, 0.046)), np.array((0.50, 0.375, 0.285))


PERFIL = np.array(((-0.1165, 0.0170), (-0.1190, 0.0196), (-0.1240, 0.0210), (-0.1310, 0.0222), (-0.1390, 0.0246), (-0.1470, 0.0286), (-0.1540, 0.0332), (-0.1590, 0.0366), (-0.1620, 0.0380), (-0.1645, 0.0382), (-0.1668, 0.0368)))


def brazo(t):
    """Los bordes de un brazo de la guarda, de dentro (0) a la punta (1)."""
    return 0.0705 - 0.0070 * t ** 2.4, 0.0835 + 0.0155 * t ** 1.7


def en_v(p):
    """De 0 a 1, por dónde va del largo del puño."""
    return (AGARRE[0] - p) / (AGARRE[0] - AGARRE[1])


def leer(ruta):
    im = bpy.data.images.load(os.path.abspath(ruta))
    px = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(px)
    c = px.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def calcar(tela, y, x):
    """La lámina en esos puntos, con una curva suave entre uno y otro para que al ampliarla no se vean cuadros."""
    a, b = np.floor(y).astype(int), np.floor(x).astype(int)
    pesos = lambda t: ((1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6)
    p, q = pesos(y - a), pesos(x - b)
    return sum(p[i][..., None] * q[j][..., None] * tela[a + i - 1, b + j - 1] for i in range(4) for j in range(4))


# --- El dibujo -----------------------------------------------------------------------------------------------------


def bronce(azar, alto, ancho, mm, relieve, realza=1.0):
    """Bronce viejo: negro en lo hondo y pulido por el roce en lo que sobresale. `relieve`, en metros."""
    base = cuero.calcar(azar, "bronce", alto, ancho, mm, 60).mean(-1)
    base = base / base.mean()
    sale = relieve - borroso(relieve, 0.9 * mm)
    alza = np.clip(sale / 0.00022, -1, 1)
    roce = np.clip(suave(0.05, 0.8, alza) + 0.28 * suave(1.1, 2.2, base), 0, 1)[..., None]
    color = BRONCE * np.clip(0.45 + 0.55 * base, 0.3, 2.0)[..., None] * (1 + 0.75 * np.minimum(alza, 0))[..., None] * realza
    return color * (1 - roce) + ROZADO * np.clip(0.75 + 0.25 * base, 0.5, 1.3)[..., None] * roce, relieve + 0.00002 * (base - 1), np.clip(0.50 - 0.16 * roce[..., 0] + 0.06 * (1 - base), 0.25, 0.8)


def de_la_lamina(azar, tela, y, x, mm, material, lado, hondo, mate, gana=1.0, realza=1.1):
    """El color de la lámina, con el detalle fino de la muestra; el relieve, de sus claros y oscuros. `y`, `x`, en puntos de la lámina."""
    color = calcar(tela, y, x)
    fino = cuero.calcar(azar, material, *y.shape, mm, lado, girar=material != "acero").mean(-1)
    fino = np.clip(fino / np.maximum(borroso(fino, 2.0 * mm), 0.01), 0.4, 2.0)
    luz = color.mean(-1)
    # La lámina, ampliada, queda blanda: se realza.
    color = color * np.clip(luz / np.maximum(borroso(luz, 1.1 * mm), 0.004), 0.55, 1.8)[..., None] ** realza * (fino ** 0.55)[..., None] * gana
    alza = np.clip((borroso(luz, 0.45 * mm) - borroso(luz, 3.2 * mm)) / np.maximum(borroso(luz, 5 * mm), 0.02), -1, 1)
    return color, hondo * alza + 0.00002 * (fino - 1), np.clip(mate - 0.14 * np.maximum(alza, 0) + 0.12 * np.maximum(-alza, 0) - 0.08 * (fino - 1), 0.22, 0.85)


def linea(d, gordo):
    """Un cordoncillo de ese grueso donde `d` (metros) vale cero."""
    return np.exp(-((d / gordo) ** 2))


def dibujar(azar):
    lienzo, tela = cuero.Lienzo(), leer(LAMINA)
    # La hoja: acero gastado, el filo claro y la acanaladura oscura.
    _, _, alto, ancho = HOJA
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    mm = ancho / ((PUNTA - NACE) / 2 * 1000)
    color, relieve, brillo = de_la_lamina(azar, tela, 306 + x / ancho * (PUNTA - NACE) / 2 * 1000, MEDIO + (y / (alto - 1) - 0.5) * 2 * 26.0, mm, "acero", 120, 0.00012, 0.40, 1.25)
    # A media hoja el dibujo da la vuelta: allí se corre a lo largo, para que no se vea el espejo.
    w = suave(0.12, 0.02, x / ancho)
    lejos = np.exp(-0.5 * ((np.arange(ancho) - ancho * 0.16) / (ancho * 0.05)) ** 2)
    media = (color * (lejos / lejos.sum())[None, :, None]).sum(1, keepdims=True)
    grano = np.roll(color, int(ancho * 0.37), 1) / np.maximum(np.roll(np.stack([borroso(color[..., k], 9) for k in range(3)], -1), int(ancho * 0.37), 1), 0.02)
    color = color * (1 - w)[..., None] + media * (1 + 0.6 * (np.clip(grano, 0.5, 1.6) - 1)) * w[..., None]
    lienzo.poner(HOJA, color, relieve * (1 - w), brillo, 0.001 / mm, 0.5)

    # El puño: tiras de cuero en espiral, cada una montada sobre la siguiente, y un cordón cruzado.
    _, _, alto, ancho = PUÑO
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    largo, vuelta = AGARRE[0] - AGARRE[1], 2 * math.pi * 0.0178
    mm = alto / largo / 1000
    color, relieve, brillo = cuero.cuero(azar, alto, ancho, mm)
    k = (y / alto * VUELTAS + x / ancho) % 1
    monta = suave(0.20, 0.03, k)
    canto = suave(0.86, 0.985, k) * suave(1.0, 0.985, k)
    color = color * (1.08 - 0.95 * monta + 0.10 * canto)[..., None] + cuero.CLARO * (0.05 * canto * suave(-0.2, 1, cuero.nube(azar, alto, ancho, 2 * mm)))[..., None]
    lienzo.poner(PUÑO, color, relieve + 0.0016 * k * suave(1.0, 0.96, k) - 0.0004 * monta, brillo + 0.06 + 0.2 * monta, (vuelta / ancho, largo / alto))

    # El pomo: cada una de las cuatro caras, con un óvalo dentro, un tallo que se abre en hojas y dos volutas. `v`, de arriba abajo.
    _, _, alto, ancho = POMO
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    u, v = (x / (ancho - 1) - 0.5) * 2, y / (alto - 1)
    metros = 0.050 / ancho
    radio = np.interp(v * 0.0503 - 0.1668, PERFIL[::-1, 0], PERFIL[::-1, 1])
    lienzo.poner(POMO, *de_la_lamina(azar, tela, 37 + v * 48, MEDIO + u * radio * 1000 * 0.90, 0.001 / metros, "bronce", 60, 0.0007, 0.46, 1.55, 0.35), metros, 0.5)

    # Los brazos de la guarda: un marco pulido alrededor y, dentro, hojas grabadas. `u`, hacia la punta del brazo.
    _, _, alto, ancho = BRAZO
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    u, v = x / (ancho - 1), (y / (alto - 1) - 0.5) * 2
    metros = 0.057 / ancho
    arriba, abajo = brazo(u)
    z = (arriba + abajo) / 2 + (abajo - arriba) / 2 * v * 0.96
    lienzo.poner(BRAZO, *de_la_lamina(azar, tela, CRUZ + (z - 0.07625) * 1000, MEDIO + 34 + u * 57.5, 0.001 / metros, "bronce", 60, 0.0006, 0.46, 1.35, 0.6), metros, 0.5)

    for sitio, w, h, desde, hasta in ((CASQUILLO, 0.063, 0.028, 282.5, 300), (BLOQUE, 0.071, 0.016, 266, 281.5)):
        _, _, alto, ancho = sitio
        y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
        lienzo.poner(sitio, *de_la_lamina(azar, tela, desde + y / alto * (hasta - desde), MEDIO + (x / ancho - 0.5) * w * 980, ancho / w / 1000, "bronce", 60, 0.0005, 0.46, 1.35, 0.6), (w / ancho, h / alto), 0.5)
    _, _, alto, ancho = LISO
    lienzo.poner(LISO, *bronce(azar, alto, ancho, ancho / 60, 0.0001 * cuero.nube(azar, alto, ancho, 7), 1.25), 0.06 / ancho, 0.5)
    return lienzo


# --- La malla ------------------------------------------------------------------------------------------------------


def torno(pieza, perfil, lados, trozo, u, v, ovalado=1.0, abulta=None):
    """Una pieza redonda: `perfil`, (z, radio)."""
    g = np.arange(lados) / lados * 2 * np.pi
    z, r = np.array(perfil, float).T
    R = r[:, None] * np.ones(lados)
    if abulta is not None:
        R = R + abulta(g, z)
    pieza.rejilla(np.stack((R * np.cos(g) * ovalado, R * np.sin(g), np.repeat(z[:, None], lados, 1)), 2), trozo, u, v, True)


def hoja(pieza):
    medio = (NACE + PUNTA) / 2
    altos = np.concatenate((np.linspace(NACE, medio, 7), np.linspace(medio, AFILA, 6)[1:], AFILA + (PUNTA - AFILA) * np.array((0.2, 0.4, 0.6, 0.76, 0.88, 0.96, 1.0))))
    s = np.clip((altos - AFILA) / (PUNTA - AFILA), 0, 1)
    ancho = (ANCHA + (FINA - ANCHA) * np.clip((altos - NACE) / (AFILA - NACE), 0, 1)) * np.sqrt(np.clip(1 - s ** 1.7, 0, 1)) ** 1.15
    ancho[-1] = 0.0004
    grueso = np.interp(altos, (NACE, AFILA, PUNTA), (0.0046, 0.0034, 0.0006))
    canal = suave(0.86, 0.72, altos)  # La acanaladura muere antes de la punta.
    y = np.array((-1.0, -0.86, -0.30, -0.22, 0.0, 0.22, 0.30, 0.86, 1.0))
    x = np.array((0.05, 0.30, 1.0, 0.74, 0.62, 0.74, 1.0, 0.30, 0.05))
    lisa = np.array((0.05, 0.30, 0.86, 0.92, 1.0, 0.92, 0.86, 0.30, 0.05))
    corte = canal[:, None] * x + (1 - canal[:, None]) * lisa
    u = np.abs((altos - NACE) / (PUNTA - NACE) * 2 - 1)[:, None]
    for lado in (-1, 1):
        q = np.stack((lado * corte * grueso[:, None], y * ancho[:, None], np.repeat(altos[:, None], len(y), 1)), 2)
        pieza.rejilla(q, HOJA, u, (y * lado * 0.5 + 0.5)[None], mira=(lado, 0, 0))


def guarda(pieza):
    # Los brazos: se abren hacia la punta y caen un poco hacia la hoja; la punta, hundida.
    for lado in (-1, 1):
        t = np.linspace(0, 1, 9)
        y = 0.033 + (0.0925 - 0.033) * t
        arriba, abajo = brazo(t)
        gordo = 0.0072 + 0.0030 * t ** 2
        # Alrededor: el canto redondeado, el marco y el fondo, algo hundido.
        s = np.array((-1, -0.90, -0.70, 0, 0.70, 0.90, 1))
        x = np.array((0.45, 1.0, 0.80, 0.70, 0.80, 1.0, 0.45))
        medio, alto = (arriba + abajo) / 2, (abajo - arriba) / 2
        for cara in (-1, 1):
            hunde = np.where(t[:, None] > 0.99, 0.0035 * (1 - s[None] ** 2), 0)  # El remate, cóncavo.
            q = np.stack((cara * gordo[:, None] * x, lado * (y[:, None] - hunde), medio[:, None] + alto[:, None] * s), 2)
            pieza.rejilla(q, BRAZO, t[:, None], (s * 0.5 + 0.5)[None], mira=(cara, 0, 0))
        for k in (0, -1):  # Los cantos de arriba y de abajo.
            z = (arriba, abajo)[k]
            q = np.stack([np.stack((c * 0.45 * gordo, lado * y, z), 1) for c in (-1, 1)], 1)
            pieza.rejilla(q, LISO, np.array((0.1, 0.25))[None], t[:, None], mira=(0, 0, -1 if k == 0 else 1))
        fin = np.stack([np.stack((c * gordo[-1] * x, lado * (y[-1] - 0.0035 * (1 - s ** 2)), medio[-1] + alto[-1] * s), 1) for c in (-1, 1)], 1)
        pieza.rejilla(fin, LISO, np.array((0.3, 0.55))[None], (s * 0.3 + 0.5)[:, None], mira=(0, lado, 0))

    def caja(a, b, w, x, trozo, pico=0.0, bisel=0.0011):
        """Un bloque con los cantos matados; con `pico`, por abajo acaba en punta."""
        s = np.array((-1, -0.94, -0.5, 0, 0.5, 0.94, 1))
        for cara in (-1, 1):
            filas = []
            for z, m in ((a, bisel), (a + bisel, 0), (b - bisel, 0), (b, bisel)):
                baja = pico * (1 - np.abs(s)) ** 1.3 * (z > (a + b) / 2)
                filas.append(np.stack((np.full(7, cara * (x - m)) * np.where(np.abs(s) == 1, 0.86, 1), s * w, z + baja), 1))
            q = np.array(filas)
            pieza.rejilla(q, trozo, (s * 0.5 + 0.5)[None], ((q[:, 3, 2] - a) / (b + pico - a))[:, None], mira=(cara, 0, 0))
        for lado in (-1, 1):
            q = np.array([[(-x * 0.86, lado * w, z), (x * 0.86, lado * w, z)] for z in (a, b)])
            pieza.rejilla(q, LISO, np.array((0.6, 0.8))[None], np.array((0.1, 0.2))[:, None], mira=(0, lado, 0))
        for z, m in ((a, -1), (b, 1)):
            baja = pico * (1 - np.abs(s)) ** 1.3 * (m > 0)
            q = np.stack([np.stack((np.full(7, c * (x - bisel)), s * w, z + baja), 1) for c in (-1, 1)], 1)
            pieza.rejilla(q, LISO, np.array((0.6, 0.85))[None], (s * 0.3 + 0.5)[:, None], mira=(0, 0, m))

    caja(0.0685, 0.0840, 0.0350, 0.0118, BLOQUE)
    caja(0.0830, 0.1030, 0.0310, 0.0082, CASQUILLO, 0.0055)
    # La presilla y su remache, por las dos caras.
    for cara in (-1, 1):
        s = np.array((-1.0, -0.8, 0.8, 1.0))
        q = np.array([np.stack((np.full(4, cara * x) - cara * 0.0012 * (np.abs(s) == 1), s * 0.0042, np.full(4, z)), 1) for z, x in ((0.0675, 0.0110), (0.0680, 0.0136), (0.0850, 0.0136), (0.0870, 0.0100), (0.0925, 0.0098))])
        pieza.rejilla(q, LISO, (s * 0.05 + 0.2)[None], np.linspace(0.6, 0.85, 5)[:, None], mira=(cara, 0, 0))
        g = np.arange(12) / 12 * 2 * np.pi
        q = np.array([np.stack((np.full(12, cara * x), r * np.cos(g), 0.0965 + r * np.sin(g)), 1) for x, r in ((0.0080, 0.0054), (0.0098, 0.0052), (0.0112, 0.0038), (0.0117, 0.0001))])
        pieza.rejilla(q, LISO, 0.5 + 0.06 * np.cos(np.append(g, 0))[None] * np.array((1, 0.9, 0.6, 0))[:, None], 0.3 + 0.06 * np.sin(np.append(g, 0))[None] * np.array((1, 0.9, 0.6, 0))[:, None], True, mira=(cara, 0, 0))


def empuñadura(pieza):
    vuelta = lambda lados: np.arange(lados + 1) / lados
    # Los aros entre el puño y la guarda.
    torno(pieza, ((0.0700, 0.0205), (0.0660, 0.0240), (0.0630, 0.0245), (0.0605, 0.0225), (0.0595, 0.0212), (0.0580, 0.0228), (0.0555, 0.0232), (0.0530, 0.0220), (0.0515, 0.0195), (0.0480, 0.0180)), 24, LISO, vuelta(24)[None], np.linspace(0.05, 0.4, 10)[:, None], 0.80)
    # El puño, con el escalón de cada vuelta de cuero.
    z = np.linspace(AGARRE[0], AGARRE[1], 58)
    radio = np.interp(z, (AGARRE[1], -0.03, AGARRE[0]), (0.0158, 0.0174, 0.0184))
    torno(pieza, np.stack((z, radio), 1), 18, PUÑO, vuelta(18)[None], en_v(z)[:, None], 0.90, lambda g, z: 0.0010 * ((en_v(z)[:, None] * VUELTAS + g[None] / 2 / np.pi) % 1) - 0.0004)
    # El pomo.
    torno(pieza, ((-0.1030, 0.0160), (-0.1040, 0.0192), (-0.1065, 0.0200), (-0.1090, 0.0190), (-0.1100, 0.0180), (-0.1112, 0.0196), (-0.1140, 0.0202), (-0.1165, 0.0192), (-0.1175, 0.0178)), 24, LISO, vuelta(24)[None], np.linspace(0.05, 0.35, 9)[:, None], 0.86)
    lados = 32
    # Cuatro caras algo planas, con una arista entre cada dos.
    caras = lambda g, z: -0.0016 * np.cos(4 * g)[None] * np.interp(z, (-0.165, -0.135, -0.118), (1.6, 0.9, 0.0))[:, None]
    u = (np.arange(lados + 1) / lados * 4 + 0.5) % 1
    g = np.arange(lados) / lados * 2 * np.pi
    z, r = PERFIL.T
    R = r[:, None] + caras(g, z)
    P = np.stack((R * np.cos(g) * 0.84, R * np.sin(g), np.repeat(z[:, None], lados, 1)), 2)
    v = (z + 0.1668) / (0.1668 - 0.1165)
    por = lados // 4
    for k in range(4):  # Cada cara lleva su dibujo entero.
        i = (np.arange(por + 1) + k * por - por // 2) % lados
        pieza.rejilla(P[:, i], POMO, np.linspace(0, 1, por + 1)[None], v[:, None], mira=(math.cos(k * math.pi / 2), math.sin(k * math.pi / 2), 0))
    # La tapa, abombada, con un botón.
    tapa = lambda g, z: caras(g, np.full_like(z, -0.165)) * np.interp(z, (-0.1715, -0.1668), (0.0, 1.0))[:, None]
    torno(pieza, ((-0.1668, 0.0368), (-0.1692, 0.0345), (-0.1712, 0.0290), (-0.1722, 0.0215), (-0.1724, 0.0165), (-0.1745, 0.0160), (-0.1770, 0.0150), (-0.1800, 0.0122), (-0.1835, 0.0070), (-0.1850, 0.0001)), lados, LISO, vuelta(lados)[None], np.linspace(0.05, 0.9, 10)[:, None], 0.84, tapa)


def hacer():
    pieza = cuero.Pieza()
    hoja(pieza)
    guarda(pieza)
    empuñadura(pieza)
    # De los ejes del juego a los de Blender.
    pieza.P = [np.stack((p[:, 0], -p[:, 2], p[:, 1]), 1) for p in pieza.P]
    o = pieza.objeto("espada")
    mat = dibujar(np.random.default_rng(7)).material()
    mat.name = "espada"
    o.data.materials.append(mat)
    # Los cantos vivos, vivos.
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    print("ESPADA", len(o.data.polygons), "caras")
    return o


if __name__ == "__main__":
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    o = hacer()
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    ruta = os.path.abspath(sys.argv[sys.argv.index("--glb") + 1])
    bpy.ops.export_scene.gltf(filepath=ruta, export_format="GLB", export_image_format="WEBP", export_image_quality=88, export_lights=False, export_cameras=False, export_animations=False, use_selection=True)
    print("GLB", os.path.getsize(ruta) // 1024, "KB")

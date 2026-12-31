"""El cuero del protagonista: el cinturón (con su hebilla y las trabillas del pantalón) y las botas de suela gruesa. Las medidas salen de las láminas
(referencias/diseno/c_frente.png, c_lado.png, c_espalda.png y v_con.png). Todo comparte un solo dibujo, para que el juego lo pinte de una vez.
Ejes de Blender: metros, mira hacia -Y; el suelo, en SUELO."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import sastre
from cara import borroso

MUESTRAS = {}
SUELO = -sastre.SUBE - 0.001
suave = sastre.suave

# --- El dibujo: qué trozo ocupa cada cosa, en puntos (fila, columna, alto, ancho) -------------------------------

LADO = 2048
CAÑA, CANTO, CORREA, TRABILLA, METAL, LATON, CORDON, FORRO = (0, 0, 1180, 2048), (1190, 0, 230, 2048), (1430, 0, 300, 2048), (1740, 0, 300, 210), (1740, 230, 140, 140), (1740, 390, 140, 140), (1740, 550, 140, 140), (1740, 710, 300, 300)
MUÑEQUERA, TIRILLA, HIERRO = (1740, 1020, 190, 1020), (1936, 1020, 104, 1020), (1890, 230, 140, 140)  # Las dibuja correas.py.
MARRON, CLARO, PESPUNTE = np.array((0.058, 0.039, 0.037)), np.array((0.36, 0.20, 0.115)), np.array((0.165, 0.090, 0.056))


def uv_de(trozo, u, v):
    """`u` y `v`, de 0 a 1 dentro del trozo, con la `v` hacia abajo."""
    f, c, alto, ancho = trozo
    return (c + 1 + u * (ancho - 2)) / LADO, 1 - (f + 1 + v * (alto - 2)) / LADO


class Lienzo:
    def __init__(self):
        self.color = np.tile(MARRON, (LADO, LADO, 1)).astype(np.float32)
        self.alto = np.zeros((LADO, LADO), np.float32)  # Metros.
        self.mate = np.full((LADO, LADO), 0.5, np.float32)
        self.metal = np.zeros((LADO, LADO), np.float32)
        self.paso = np.full((LADO, LADO, 2), 0.0005, np.float32)  # Lo que mide un punto, a lo ancho y a lo alto.

    def poner(self, trozo, color, alto, mate, paso, metal=0.0):
        f, c, h, w = trozo
        z = (slice(f, f + h), slice(c, c + w))
        self.color[z], self.alto[z], self.mate[z], self.metal[z] = color, alto, mate, metal
        self.paso[z] = np.stack(np.broadcast_arrays(*paso), -1) if not np.isscalar(paso) else paso

    def material(self):
        a = self.alto
        gx, gy = (np.roll(a, -1, 1) - np.roll(a, 1, 1)) / 2 / self.paso[..., 0], (np.roll(a, -1, 0) - np.roll(a, 1, 0)) / 2 / self.paso[..., 1]
        n = np.dstack((-gx, gy, np.ones_like(a)))
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        mat = sastre.tejido("cuero", sastre.imagen("cuero", np.clip(self.color, 0, 1)), sastre.imagen("cuero-relieve", n * 0.5 + 0.5, False), 0.5)
        nudos, une = mat.node_tree.nodes, mat.node_tree.links
        t, parte = nudos.new("ShaderNodeTexImage"), nudos.new("ShaderNodeSeparateColor")
        t.image = sastre.imagen("cuero-brillo", np.dstack((np.ones_like(a), self.mate, self.metal)), False)
        une.new(t.outputs["Color"], parte.inputs["Color"])
        une.new(parte.outputs["Green"], nudos["Principled BSDF"].inputs["Roughness"])
        une.new(parte.outputs["Blue"], nudos["Principled BSDF"].inputs["Metallic"])
        return mat


def nube(azar, alto, ancho, radio):
    n = borroso(azar.normal(0, 1, (alto, ancho)).astype(np.float32), radio)
    return n / n.std()


def muestra(nombre):
    """Una muestra de material (blender/muestras, hechas a partir de la lámina): se repite sin junta. Lineal, con la primera fila arriba."""
    if nombre not in MUESTRAS:
        im = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "muestras", nombre + ".jpg"))
        px = np.empty(im.size[0] * im.size[1] * 4, np.float32)
        im.pixels.foreach_get(px)
        c = px.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]
        MUESTRAS[nombre] = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
        bpy.data.images.remove(im)
    return MUESTRAS[nombre]


def calcar(azar, nombre, alto, ancho, mm, lado, girar=True):
    """Un trozo de esa muestra, que mide `lado` milímetros: dos sitios distintos, mezclados a rodales para que no se note que se repite."""
    tela = muestra(nombre)
    n = len(tela)
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32) * (n / lado / mm)

    def coger(y, x):
        a, b = np.floor(y).astype(int), np.floor(x).astype(int)
        p, q = (y - a)[..., None], (x - b)[..., None]
        t = lambda i, j: tela[(a + i) % n, (b + j) % n]
        return (t(0, 0) * (1 - q) + t(0, 1) * q) * (1 - p) + (t(1, 0) * (1 - q) + t(1, 1) * q) * p

    una = coger(y + azar.uniform(0, n), x + azar.uniform(0, n))
    otra = coger(x + azar.uniform(0, n), n - y) if girar else coger(y + azar.uniform(0, n), n - x)
    w = suave(-0.25, 0.25, nube(azar, alto, ancho, 13 * mm))[..., None]
    return una * w + otra * (1 - w)


def cuero(azar, alto, ancho, mm, gasta=0.0):
    """Cuero marrón muy oscuro, calcado de la muestra: color, relieve y brillo. `mm`, puntos por milímetro; `gasta`, dónde se pela más."""
    color = calcar(azar, "cuero", alto, ancho, mm, 120)
    luz = color.mean(-1)
    # Lo pelado es lo que tira a rojizo; donde más se gasta, además, motas sueltas.
    pela = suave(0.028, 0.075, color[..., 0] - color[..., 2])
    motas = suave(1.95, 2.6, nube(azar, alto, ancho, 0.9 * mm) + 0.45 * nube(azar, alto, ancho, 4 * mm) + 1.5 * gasta) * np.clip(gasta, 0, 1) * 0.7
    color = color * (1.12 * MARRON / muestra("cuero").mean((0, 1)))  # Al tono de la lámina.
    color = color * (1 - motas)[..., None] + CLARO * motas[..., None]
    pela = np.maximum(pela, motas)
    # Las arrugas del cuero, más oscuras, se hunden.
    grano = np.clip((luz - borroso(luz, 1.1 * mm)) / np.maximum(borroso(luz, 6 * mm), 0.01), -0.8, 0.8) * (1 - pela)
    grano = borroso(grano, 0.10 * mm)
    relieve = 0.00013 * grano - 0.00008 * pela
    brillo = np.clip(0.44 - 0.10 * grano + 0.24 * pela + 0.03 * nube(azar, alto, ancho, 8 * mm), 0.25, 0.9)
    return color, relieve, brillo


def forrar(azar, p, normal, gasta, tamaño=0.20, lado=1024):
    """Cuero sobre una forma: se proyecta por sus tres lados y se mezcla, para que ni manchas ni arañazos se estiren."""
    mm = lado / tamaño / 1000
    planos = cuero(azar, lado, lado, mm), cuero(azar, lado, lado, mm, 1.0)
    pesos = np.abs(normal) ** 5
    pesos /= np.maximum(pesos.sum(-1, keepdims=True), 1e-9)
    sale = [0, 0, 0]
    for eje, (a, b) in enumerate(((1, 2), (0, 2), (0, 1))):
        i, j = (np.rint(p[..., k] / tamaño * lado).astype(int) % lado for k in (b, a))
        w = pesos[..., eje]
        for q in range(3):
            c = planos[0][q][i, j]
            g = gasta if c.ndim == 2 else gasta[..., None]
            c = c * (1 - g) + planos[1][q][i, j] * g
            sale[q] = sale[q] + c * (w if c.ndim == 2 else w[..., None])
    return sale


def coser(color, alto, lejos, largo, cada=0.0036, gordo=1.0):
    """Un pespunte donde `lejos` (metros con signo hasta la línea) vale cero; `largo`, lo que se lleva andado por ella."""
    d, lejos = (largo / cada) % 1 - 0.5, lejos / gordo
    hilo = suave(0.00075, 0.0004, np.abs(lejos)) * suave(0.40, 0.30, np.abs(d))
    surco = suave(0.0015, 0.0004, np.abs(lejos))
    color[:] = color * (1 - 0.5 * surco[..., None]) * (1 - hilo[..., None]) + PESPUNTE * hilo[..., None]
    alto += -0.00022 * surco + 0.0003 * hilo


# --- La malla ------------------------------------------------------------------------------------------------------


class Pieza:
    def __init__(self):
        self.P, self.caras, self.uv, self.planas = [], [], [], []

    def rejilla(self, puntos, trozo, u, v, cierra=False, mira=None, plana=False):
        """`puntos`, filas por columnas; `u` y `v`, de cada uno en su trozo del dibujo. Las caras miran hacia fuera de la pieza o, si es plana, hacia `mira`."""
        f, c = puntos.shape[:2]
        q = np.concatenate((puntos, puntos[:, :1]), 1) if cierra else puntos
        cruz = np.cross(q[1:, 1:] - q[:-1, :-1], q[:-1, 1:] - q[1:, :-1])
        medio = (q[1:, 1:] + q[:-1, :-1] + q[:-1, 1:] + q[1:, :-1]) / 4
        vuelta = (cruz * (medio - puntos.reshape(-1, 3).mean(0) if mira is None else np.asarray(mira))).sum() < 0
        base = sum(len(p) for p in self.P)
        self.planas += [plana] * ((f - 1) * (c - 1 + cierra))
        self.P.append(puntos.reshape(-1, 3))
        U, V = np.broadcast_to(u, (f, c + cierra)), np.broadcast_to(v, (f, c + cierra))
        for i in range(f - 1):
            for j in range(c - 1 + cierra):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                q = q[::-1] if vuelta else q
                self.caras.append([base + a * c + b % c for a, b in q])
                self.uv += [uv_de(trozo, U[a, b], V[a, b]) for a, b in q]

    def tubo(self, linea, radio, trozo, lados=6, cierra=False, chato=1.0, arriba=None):
        """Un cordón o un alambre por esa línea."""
        L = np.asarray(linea, float)
        T = np.roll(L, -1, 0) - np.roll(L, 1, 0) if cierra else np.gradient(L, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        A = np.broadcast_to(np.array((0, 0, 1.0)) if arriba is None else arriba, L.shape)
        B = np.cross(T, A)
        B /= np.maximum(np.linalg.norm(B, axis=1, keepdims=True), 1e-9)
        A = np.cross(B, T)
        a = np.linspace(0, 2 * np.pi, lados, endpoint=False) + np.pi / lados
        aros = L[:, None] + radio * (np.cos(a)[None, :, None] * B[:, None] + chato * np.sin(a)[None, :, None] * A[:, None])
        if cierra:
            aros = np.concatenate((aros, aros[:1]))
        self.rejilla(aros, trozo, np.linspace(0, 1, lados + 1)[None], np.linspace(0, 1, len(aros))[:, None], True)

    def objeto(self, nombre):
        o = sastre.malla_de(nombre, np.concatenate(self.P), self.caras)
        o.data.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(self.uv, np.float32).ravel())
        o.data.polygons.foreach_set("use_smooth", ~np.array(self.planas))
        return o


# --- Las botas -----------------------------------------------------------------------------------------------------
# En metros, del talón (0) a la punta (LARGO) y desde el suelo.

LARGO, TALON_Y, EJE_X = 0.314, 0.060, 0.181
ESTRECHA = 0.95
# La planta: a esa distancia del talón, cuánto sale por fuera y por dentro.
PLANTA = np.array(((0.0, 0.0, 0.0), (0.002, 0.016, 0.016), (0.010, 0.031, 0.030), (0.030, 0.042, 0.040), (0.060, 0.045, 0.042), (0.100, 0.045, 0.039), (0.140, 0.048, 0.039), (0.180, 0.055, 0.046), (0.215, 0.060, 0.053), (0.245, 0.058, 0.055),
                   (0.270, 0.050, 0.051), (0.290, 0.037, 0.041), (0.303, 0.023, 0.028), (0.311, 0.009, 0.014), (0.314, 0.0, 0.0)))
CERCO = np.array(((0.0, 0.050), (0.07, 0.049), (0.12, 0.043), (0.17, 0.037), (0.23, 0.035), (0.28, 0.038), (LARGO, 0.043)))  # La altura a la que nace el cuero.
# El borde de arriba, de la punta a la caña; por qué punto de la planta (o, pasado el talón, a qué altura por detrás) pasa cada aro; y lo que abulta por fuera y por dentro.
AROS = np.array((
    # f arriba, z arriba, f abajo, z abajo, fuera, dentro
    (0.3068, 0.0465, 0.3068, 0.0425, 0.0015, 0.0015), (0.3040, 0.065, 0.3040, 0.0420, 0.017, 0.021), (0.2960, 0.0765, 0.2960, 0.0405, 0.030, 0.034), (0.2800, 0.0860, 0.2800, 0.0385, 0.042, 0.044), (0.2600, 0.0905, 0.2600, 0.037, 0.0505, 0.0505),
    (0.2350, 0.0935, 0.2350, 0.0355, 0.0555, 0.0515), (0.2100, 0.1005, 0.2050, 0.0355, 0.0555, 0.0485), (0.1900, 0.110, 0.1720, 0.037, 0.0520, 0.0445), (0.1730, 0.125, 0.1360, 0.041, 0.0475, 0.0415), (0.1600, 0.142, 0.0980, 0.0455, 0.0450, 0.0405),
(0.1500, 0.157, 0.0580, 0.049, 0.0440, 0.0405), (0.1430, 0.169, 0.0240, 0.050, 0.0425, 0.0400), (0.1375, 0.181, 0.0080, 0.056, 0.0415, 0.0400), (0.1330, 0.188, 0.0065, 0.080, 0.0415, 0.0400), (0.1300, 0.196, 0.0120, 0.115, 0.0415, 0.0400), (0.1280, 0.204, 0.0170, 0.150, 0.0415, 0.0400), (0.1270, 0.212, 0.0180, 0.196, 0.0415, 0.0400)))
TACOS, HUECO, HONDO = 32, 0.27, 0.0080  # Las muescas que dan la vuelta a la suela, la parte que ocupa cada una y lo que se mete.
ANCHO_CERCO = 0.0065  # Lo que asoma la suela.
A_LO_ANCHO, A_LO_ALTO = 40, 52


PLANTA[:, 1:] *= ESTRECHA
AROS[:, 4:] *= ESTRECHA


def contorno(cuantos):
    """La planta: del talón, por fuera, a la punta y vuelta por dentro. `cuantos`, puntos iguales, o los sitios de 0 a 1. Devuelve (de lado, a lo largo) y lo que mide."""
    p = np.vstack((np.stack((PLANTA[:, 1], PLANTA[:, 0]), 1), np.stack((-PLANTA[:, 2], PLANTA[:, 0]), 1)[-2:0:-1]))
    for _ in range(3):
        a, b = p, np.roll(p, -1, 0)
        p = np.stack((0.75 * a + 0.25 * b, 0.25 * a + 0.75 * b), 1).reshape(-1, 2)
    q = np.vstack((p, p[:1]))
    s = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))))
    t = np.linspace(0, s[-1], cuantos, endpoint=False) if np.isscalar(cuantos) else np.asarray(cuantos) * s[-1]
    return np.stack([np.interp(t, s, q[:, k]) for k in (0, 1)], 1), s[-1]


def hacia_fuera(p):
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    n = np.stack((t[:, 1], -t[:, 0]), 1)
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def ancho_en(f):
    """Lo que mide la planta ahí, sin el cerco, por fuera y por dentro."""
    p, _ = contorno(900)
    p = p - hacia_fuera(p) * ANCHO_CERCO
    fuera, dentro = p[p[:, 0] > 0], p[p[:, 0] <= 0]
    a, b = fuera[np.argsort(fuera[:, 1])], dentro[np.argsort(dentro[:, 1])]
    return np.interp(f, a[:, 1], a[:, 0], 0, 0), -np.interp(f, b[:, 1], b[:, 0], 0, 0)


def cuero_de_la_bota(n, m):
    """Los puntos de la bota: `n` aros, de la punta a la caña, y `m` por aro, de dentro a fuera pasando por encima. (de lado, a lo largo, alto)"""
    s = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(AROS[:, :2], axis=0), axis=1) + 0.5 * np.linalg.norm(np.diff(AROS[:, 2:4], axis=0), axis=1))))
    fino = np.linspace(0, s[-1], 600)
    curva = np.stack([np.interp(fino, s, AROS[:, k]) for k in range(6)], 1)
    nucleo = np.exp(-0.5 * (np.arange(-24, 25) / 9.0) ** 2)
    lisa = np.stack([np.convolve(np.pad(2 * curva[:1, k] - curva[24:0:-1, k], (0, 0)).tolist() + curva[:, k].tolist() + (2 * curva[-1, k] - curva[-2:-26:-1, k]).tolist(), nucleo / nucleo.sum(), "valid") for k in range(6)], 1)
    t = np.linspace(0, s[-1], n)
    fa, za, fb, zb, fuera, dentro = (np.interp(t, fino, lisa[:, k]) for k in range(6))
    w_f, w_d = ancho_en(fb)
    talon = suave(0.056, 0.049, zb)  # Por detrás ya no hay planta: el aro se cierra.
    w_f, w_d = w_f * talon * (zb < 0.056), w_d * talon * (zb < 0.056)
    a = np.linspace(-1, 1, m)[None]
    lado = a > 0
    W, w = np.where(lado, fuera[:, None], dentro[:, None]), np.where(lado, w_f[:, None], w_d[:, None])
    W = np.maximum(W, w + 0.0008)
    fin = np.pi - np.arcsin(np.clip((w / W) ** (1 / 0.86), 0, 1))
    ang = np.abs(a) * fin
    x = np.sign(a) * W * np.sin(ang) ** 0.86
    pie = suave(0.12, 0.17, za)[:, None]
    parte = 0.42 * (1 - pie) + 0.50 * pie  # A qué altura del aro está lo más ancho.
    co = np.cos(ang)
    q = np.where(co > 0, parte + (1 - parte) * np.abs(co) ** 0.92, parte * (1 - np.abs(co) / np.maximum(np.abs(np.cos(fin)), 1e-6)))
    p = np.stack((x, fb[:, None] + (fa - fb)[:, None] * q, zb[:, None] + (za - zb)[:, None] * q), -1)
    p[0] = p[0].mean(0)  # La punta, cerrada.
    return p


def en_rejilla(tabla, i, j):
    """El valor de la tabla (filas, columnas, k) en esa fila y columna, con decimales."""
    i, j = np.clip(i, 0, tabla.shape[0] - 1.001), np.clip(j, 0, tabla.shape[1] - 1.001)
    a, b = i.astype(int), j.astype(int)
    f, g = (i - a)[..., None], (j - b)[..., None]
    return (tabla[a, b] * (1 - g) + tabla[a, b + 1] * g) * (1 - f) + (tabla[a + 1, b] * (1 - g) + tabla[a + 1, b + 1] * g) * f


# La puntera acaba, y el cuarto (lo que lleva los ojales) empieza, a esa distancia del talón según la altura.
FIN_PUNTERA = np.array(((0.03, 0.206), (0.05, 0.209), (0.066, 0.220), (0.078, 0.232), (0.10, 0.240)))
CUARTO = np.array(((0.03, 0.104), (0.042, 0.109), (0.053, 0.122), (0.059, 0.145), (0.0625, 0.172), (0.068, 0.190), (0.080, 0.199), (0.3, 0.203)))
ABRE = 0.0160  # Lo que se separan los dos lados de los ojales, desde el medio.


def partes(p, medio):
    """De cada punto de la bota: lo que falta (metros con signo) para la puntera y para el cuarto. `medio`, lo que se aparta del medio por la piel."""
    puntera = p[..., 1] - np.interp(p[..., 2], FIN_PUNTERA[:, 0], FIN_PUNTERA[:, 1])
    cuarto = np.minimum(np.interp(p[..., 2], CUARTO[:, 0], CUARTO[:, 1]) - p[..., 1], np.abs(medio) - ABRE - 0.05 * suave(0.17, 0.26, p[..., 2]) * 0)
    return puntera, cuarto


def dibujar_bota(lienzo, P, medio, azar):
    f0, c0, alto, ancho = CAÑA
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    i, j = y / (alto - 1) * (P.shape[0] - 1), x / (ancho - 1) * (P.shape[1] - 1)
    Q = en_rejilla(np.concatenate((P, medio[..., None]), -1), i, j).astype(np.float32)
    p, m = Q[..., :3], Q[..., 3]
    puntera, cuarto = partes(p, m)
    dx = np.maximum(np.linalg.norm(np.gradient(p, axis=1), axis=-1), 5e-5)
    dy = np.maximum(np.linalg.norm(np.gradient(p, axis=0), axis=-1), 5e-5)
    # Se pela más en la punta, junto a la suela y en los cantos de las piezas.
    canto = np.maximum(suave(0.0035, 0.0, np.abs(cuarto)), 0.7 * suave(0.003, 0.0, np.abs(puntera)))
    gasta = 0.28 * suave(0.26, 0.30, p[..., 1]) + 0.35 * suave(0.065, 0.045, p[..., 2]) + 0.75 * canto
    gira = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1))
    gira /= np.maximum(np.linalg.norm(gira, axis=2, keepdims=True), 1e-12)
    color, relieve, brillo = forrar(azar, p, gira, np.clip(gasta, 0, 1))
    # En la punta, más pulido.
    pulido = suave(0.235, 0.275, p[..., 1])
    brillo = np.clip(brillo - 0.06 - 0.05 * pulido, 0.22, 0.9)
    # El brillo ancho de arriba, que en la lámina es el reflejo del estudio y en la calle no lo hay.
    gira *= np.sign(gira[alto // 3, ancho // 2, 2])
    cielo = suave(0.45, 0.98, gira[..., 2] + 0.12 * nube(azar, alto, ancho, 40)) * suave(0.16, 0.12, p[..., 2])
    color = color * (0.72 + 0.20 * pulido + 0.75 * cielo)[..., None] + np.array((0.010, 0.010, 0.011)) * cielo[..., None]
    largo = p[..., 2] * 0.8 + np.abs(m) * 0.9
    relieve = relieve + 0.0016 * suave(-0.0005, 0.0005, puntera) + 0.0013 * suave(-0.0005, 0.0005, cuarto)
    color = color * (1 - 0.72 * (suave(0.0030, 0.0, -cuarto) * (cuarto < 0) + suave(0.0018, 0.0, -puntera) * (puntera < 0)))[..., None]
    andado = np.abs(m)
    coser(color, relieve, puntera - 0.0030, andado, 0.0044, 1.5)
    coser(color, relieve, puntera - 0.0066, andado, 0.0044, 1.5)
    por = np.where(np.abs(m) < ABRE + 0.012, p[..., 2] - p[..., 1], p[..., 1] + 0.6 * p[..., 2])
    coser(color, relieve, cuarto - 0.0032, por, 0.0044, 1.5)
    coser(color, relieve, cuarto - 0.0068, por, 0.0044, 1.5)
    # Las arrugas de doblarse al andar, entre la puntera y los ojales.
    dobla = suave(0.200, 0.210, p[..., 1]) * suave(0.232, 0.218, p[..., 1]) * suave(0.055, 0.075, p[..., 2])
    onda = np.sin((p[..., 1] + 0.0012 * nube(azar, alto, ancho, 60)) * 2 * np.pi / 0.0105)
    relieve = relieve - 0.00035 * dobla * suave(0.2, 0.95, onda)
    # Al fondo, junto a la suela, se junta la mugre.
    cerco = np.interp(p[..., 1], CERCO[:, 0], CERCO[:, 1])
    color = color * (1 - 0.6 * suave(0.007, 0.0, p[..., 2] - cerco))[..., None]
    lienzo.poner(CAÑA, color, relieve, brillo, (dx, dy))


def dibujar_canto(lienzo, largo, azar):
    _, _, alto, ancho = CANTO
    color, relieve, brillo = cuero(azar, alto, ancho, 2.6, 0.25)
    gris = np.array((0.056, 0.044, 0.040))
    color = 0.35 * color + 0.65 * gris * (1 + 0.16 * nube(azar, alto, ancho, 9)[..., None])
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    v, metros = y / alto, x / ancho * largo
    # El cerco, arriba, con su pespunte y el canto gastado.
    lejos = (v - 0.10) * 0.05
    coser(color, relieve, lejos, metros, 0.0052)
    raya = suave(0.0011, 0.0004, np.abs(v - 0.30) * 0.05)
    relieve = relieve - 0.0006 * raya
    color = color * (1 - 0.6 * raya[..., None])
    filo = suave(0.05, 0.0, np.abs(v - 0.235)) * np.clip(0.45 + 0.4 * nube(azar, alto, ancho, 7), 0, 1)
    color = color * (1 - 0.6 * filo[..., None]) + CLARO * 0.8 * 0.6 * filo[..., None]
    # Los tacos: el fondo de las muescas, oscuro, y el canto, gastado.
    abajo, en_taco = suave(0.745, 0.765, v), (x / ancho * TACOS) % 1
    hueco = abajo * suave(HUECO + 0.03, HUECO - 0.01, en_taco)
    roce = abajo * suave(HUECO + 0.10, HUECO + 0.02, en_taco) * (en_taco > HUECO) * np.clip(0.4 + 0.4 * nube(azar, alto, ancho, 5), 0, 1)
    color = (color * (1 - 0.45 * roce[..., None]) + CLARO * 0.45 * 0.45 * roce[..., None]) * (1 - 0.72 * hueco[..., None])
    lienzo.poner(CANTO, color, relieve, np.clip(brillo + 0.17, 0, 0.9), (largo / ancho, 0.05 / alto))
    f, c, a, b = FORRO
    lienzo.poner(FORRO, np.ones((a, b, 1)) * gris * 0.7, nube(azar, a, b, 2) * 0.0001, 0.85, 0.0005)




def suela(pieza, lado):
    # Dos puntos casi juntos en cada canto de los tacos, para que salgan vivos.
    fino = 0.012
    por = np.concatenate([k + np.array((fino, HUECO / 2, HUECO - fino, HUECO + fino, (1 + HUECO) / 2, 1 - fino)) for k in range(TACOS)]) / TACOS
    N = len(por)
    p, largo = contorno(por)
    parejos, _ = contorno(900)
    n = hacia_fuera(parejos)
    n = np.stack([np.interp(por, np.arange(901) / 900, np.append(n[:, k], n[0, k])) for k in (0, 1)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    f = p[:, 1]
    arriba = np.interp(f, CERCO[:, 0], CERCO[:, 1])
    # Por debajo: el tacón, el puente y la punta, que se levanta un poco.
    baja = 0.021 * suave(0.066, 0.071, f) * suave(0.126, 0.108, f) + 0.010 * suave(0.255, LARGO, f)
    muesca = (por * TACOS % 1 < HUECO) * (1 - suave(0.066, 0.070, f) * suave(0.130, 0.120, f))
    pide = np.minimum(0.011, (arriba - baja) * 0.45)
    filas = [  # Lo que sale, a qué altura, y su sitio en el dibujo.
        (-ANCHO_CERCO - 0.002, arriba - 0.001, 0.0), (-0.0012, arriba, 0.16), (0.0, arriba - 0.0012, 0.20), (0.0, arriba - 0.0065, 0.29), (-0.0016, arriba - 0.0080, 0.31), (-0.0010, arriba - 0.0095, 0.33),
        (0.0004, baja + pide + 0.0008, 0.74), (0.0004 - HONDO * muesca, baja + pide - 0.0008, 0.76), (0.0002 - HONDO * muesca, baja + 0.0015, 0.97), (-0.0018 - HONDO * muesca, baja, 1.0)]
    aros = []
    for sale, z, _ in filas:
        q = p + n * np.broadcast_to(sale, N)[:, None]
        aros.append(np.stack((q[:, 0], q[:, 1], z), 1))
    v, u = np.array([k for _, _, k in filas])[:, None], np.append(por, 1 + por[0])[None].clip(0, 1)
    pieza.rejilla(colocar(np.stack(aros[:7]), lado), CANTO, u, v[:7], True)
    pieza.rejilla(colocar(np.stack(aros[6:]), lado), CANTO, u, v[6:], True, plana=True)
    # La planta, por debajo: dos tiras hasta la línea del medio.
    ultimo = aros[-1]
    centro = ultimo.copy()
    centro[:, 0] = 0.0
    planta = np.stack((ultimo, 0.5 * (ultimo + centro), centro))
    pieza.rejilla(colocar(planta, lado), FORRO, np.linspace(0, 1, N + 1)[None], np.array((0, 0.5, 1))[:, None], True, (0, 0, -1))


def colocar(p, lado):
    """De (de lado, a lo largo, alto) al sitio de su pie: 1, el izquierdo."""
    return np.stack((lado * (EJE_X + p[..., 0]), TALON_Y - p[..., 1], SUELO + p[..., 2]), -1)


OJALES = (0.1000, 0.1120, 0.126)  # A qué altura está cada par.


def bota(lado, lienzo=None):
    n, m = A_LO_ALTO, A_LO_ANCHO + 1
    fina = cuero_de_la_bota(4 * n - 3, 4 * m - 3)
    paso = np.linalg.norm(np.diff(fina, axis=1), axis=2)
    medio = np.concatenate((np.zeros((len(fina), 1)), np.cumsum(paso, 1)), 1)
    medio -= medio[:, medio.shape[1] // 2][:, None]
    if lienzo:
        dibujar_bota(lienzo, fina, medio, np.random.default_rng(11))
        dibujar_canto(lienzo, contorno(228)[1], np.random.default_rng(12))
    # El cuarto y la puntera van encima: salen de verdad.
    N = np.cross(np.gradient(fina, axis=0), np.gradient(fina, axis=1))
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    N *= np.sign((N[len(N) // 3, m * 2 - 2] * (0, 0, 1)).sum())
    puntera, cuarto = partes(fina, medio)
    P = fina + N * (0.0022 * suave(-0.0015, 0.0005, cuarto) + 0.0008 * suave(-0.002, 0.001, puntera))[..., None]
    pieza = Pieza()
    v, u = np.linspace(0, 1, n)[:, None], np.linspace(0, 1, m)[None]
    pieza.rejilla(colocar(P[::4, ::4], lado), CAÑA, u, v)
    suela(pieza, lado)
    # Ojales y cordones.
    centro = medio.shape[1] // 2
    sobre = lambda fila, d, sube: (lambda k: P[fila, k] + N[fila, k] * sube)(int(np.argmin(np.abs(medio[fila] - d))))
    pares = []
    for z in OJALES:
        fila = int(np.argmin(np.abs(P[:, centro, 2] - z)))
        pares.append([(sobre(fila, s * (ABRE + 0.0075), 0.0006), N[fila, int(np.argmin(np.abs(medio[fila] - s * (ABRE + 0.0075))))], fila) for s in (-1, 1)])
    a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    for par in pares:
        for sitio, normal, _ in par:
            e = np.cross(normal, (1.0, 0, 0))
            e /= np.linalg.norm(e)
            g = np.cross(normal, e)
            fondo = sitio + normal * 0.0003 + 0.0030 * (np.cos(a)[:, None] * e + np.sin(a)[:, None] * g)
            pieza.rejilla(colocar(np.stack((fondo, np.repeat((sitio + normal * 0.0003)[None], len(a), 0))), lado), CORDON, np.linspace(0, 1, len(a) + 1)[None], np.array((0.2, 0.8))[:, None], True, colocar(normal, lado) - colocar(np.zeros(3), lado))
            aro = sitio + 0.0036 * (np.cos(a)[:, None] * e + np.sin(a)[:, None] * g)
            pieza.tubo(colocar(aro, lado), 0.00135, LATON, 5, True, arriba=colocar(normal, lado) - colocar(np.zeros(3), lado))
    for k, par in enumerate(pares):
        cruces = [(par[0], par[1])] if k == 0 else []
        if k + 1 < len(pares):
            cruces += [(par[0], pares[k + 1][1]), (par[1], pares[k + 1][0])]
        for q, (uno, otro) in enumerate(cruces):
            t = np.linspace(0, 1, 9)
            filas = np.round(uno[2] + (otro[2] - uno[2]) * t).astype(int)
            d = (ABRE + 0.0075) * (2 * t - 1) * (1 if uno[0][0] < otro[0][0] else -1)
            alto = 0.0018 + 0.0022 * np.sin(np.pi * t) + 0.0016 * (q % 2) * np.sin(np.pi * t) - 0.0035 * (np.abs(2 * t - 1) > 0.99)
            linea = np.array([sobre(i, e, h) for i, e, h in zip(filas, d, alto)])
            for _ in range(2):
                linea[1:-1] = 0.5 * linea[1:-1] + 0.25 * (linea[:-2] + linea[2:])
            pieza.tubo(colocar(linea, lado), 0.0019, CORDON, 6, arriba=np.array((0, -0.6, 0.8)))
    o = pieza.objeto("bota")
    # El pie la mueve entera; la punta se dobla con los dedos y la caña sigue a la pierna.
    Q = np.array([w.co[:] for w in o.data.vertices])
    f, z = TALON_Y - Q[:, 1], Q[:, 2] - SUELO
    dedos = suave(0.196, 0.246, f) * suave(0.16, 0.12, z)
    pierna = suave(0.125, 0.215, z) * (1 - dedos)
    s = "_i" if lado > 0 else "_d"
    for nombre, w in (("punta" + s, dedos), ("pierna" + s, pierna), ("pie" + s, 1 - dedos - pierna)):
        g = o.vertex_groups.new(name=nombre)
        for i in np.nonzero(w > 0.002)[0]:
            g.add([int(i)], float(w[i]), "REPLACE")
    return o


# --- El cinturón ---------------------------------------------------------------------------------------------------

ALTO_CORREA, GRUESO = 0.041, 0.0038
CENTRO = sastre.TALLE - 0.028  # Por delante; por detrás va más alto.
SUBE_DETRAS = 0.024
MEDIO = np.array((0.0, -0.02))
HEBILLA = 0.057, 0.058  # Ancho y alto, por fuera.
PUNTA, PASADOR = 0.138, 0.057  # Desde el medio, hacia su izquierda: hasta dónde llega la punta de la correa, y el pasador.
TRABILLAS = -0.080, 0.090, -0.205, 0.215, None  # Ídem, por la correa; la última, en el medio de la espalda.


def dibujar_correa(lienzo, azar, repite):
    _, _, alto, ancho = CORREA
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    v, metros = (y / alto - 0.5) * ALTO_CORREA, x / ancho * repite
    borde = ALTO_CORREA / 2 - np.abs(v)
    color, relieve, brillo = cuero(azar, alto, ancho, alto / ALTO_CORREA / 1000, 0.55 * suave(0.003, 0.0, borde))
    coser(color, relieve, borde - 0.0036, metros, repite / round(repite / 0.0046))
    hundido = suave(0.0062, 0.0052, borde) * suave(0.0046, 0.0056, borde)
    relieve = relieve - 0.0002 * hundido - 0.0006 * suave(0.0014, 0.0, borde)
    color = color * (1.12 - 0.12 * suave(0.0, 0.012, borde))[..., None]
    lienzo.poner(CORREA, color, relieve, brillo, (repite / ancho, ALTO_CORREA / alto))


def dibujar_menudo(lienzo, azar, vaquero):
    """La trabilla, el metal de la hebilla, el latón de los ojales y el cordón."""
    _, _, alto, ancho = TRABILLA
    trozo = vaquero[900:900 + alto, 150:150 + ancho].copy()
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    relieve = np.zeros((alto, ancho), np.float32)
    metros = 0.013 / ancho
    borde = np.minimum(x, ancho - 1 - x) * metros
    trozo *= (1 + 0.75 * suave(0.0014, 0.0, borde))[..., None]
    coser(trozo, relieve, borde - 0.0030, y / alto * 0.062, 0.0031)
    for fila in (0.075, 0.925):
        coser(trozo, relieve, (y / alto - fila) * 0.062, x * metros, 0.0014)
    lienzo.poner(TRABILLA, trozo, relieve, 0.88, (metros, 0.062 / alto))
    for sitio, tono, mate, metal in ((METAL, (0.70, 0.65, 0.59), 0.33, 0.35), (HIERRO, (0.40, 0.335, 0.31), 0.36, 0.45), (LATON, (0.56, 0.36, 0.14), 0.36, 0.55), (CORDON, (0.013, 0.011, 0.010), 0.8, 0.0)):
        _, _, a, b = sitio
        ruido = nube(azar, a, b, 2.2)
        # El brillo del metal, pintado alrededor del alambre: claro por arriba y por fuera, oscuro por el canto.
        g = np.arange(b)[None] / b * 2 * np.pi
        reflejo = 1.0 if metal == 0 else 0.62 + 0.75 * np.exp(-(((g - 1.95) / 0.42) ** 2)) + 0.35 * np.exp(-(((g - 0.9) / 0.35) ** 2)) - 0.25 * np.exp(-(((g - 1.4) / 0.18) ** 2))
        lienzo.poner(sitio, np.array(tono) * ((1 + 0.10 * ruido) * reflejo)[..., None], 0.00003 * ruido, mate, 0.0004, metal)


def cinturon(vaqueros, lienzo, vaquero):
    P = np.array([w.co[:] for w in vaqueros.data.vertices])
    arbol = BVHTree.FromPolygons([Vector(p) for p in P], [f.vertices[:] for f in vaqueros.data.polygons])
    rumbos = np.linspace(-math.pi, math.pi, 361)[:-1]
    altos = np.linspace(-0.5, 0.5, 9) * ALTO_CORREA
    sube = CENTRO + SUBE_DETRAS * (1 - np.cos(rumbos)) / 2
    radio = np.full((len(altos), len(rumbos)), np.nan)
    for i, z in enumerate(altos):
        for j, a in enumerate(rumbos):
            d = Vector((math.sin(a), -math.cos(a), 0))
            toca = arbol.ray_cast(Vector((*MEDIO, z + sube[j])) + d * 0.4, -d, 0.4)
            if toca[0]:
                radio[i, j] = 0.4 - toca[3]
    # Tirante: pasa por lo que más sale y no se mete en los huecos.
    justo = np.nanmax(radio, 0)
    C = MEDIO + justo[:, None] * np.stack((np.sin(rumbos), -np.cos(rumbos)), 1)
    for _ in range(40):
        C = np.where((np.linalg.norm(lisa := 0.5 * C + 0.25 * (np.roll(C, 1, 0) + np.roll(C, -1, 0)), axis=1) * 0 + np.linalg.norm(lisa - MEDIO, axis=1) >= justo)[:, None], lisa, C)
    for _ in range(3):
        C = 0.5 * C + 0.25 * (np.roll(C, 1, 0) + np.roll(C, -1, 0))
    fuera = C - MEDIO
    C = MEDIO + fuera * (1 + 0.0012 / np.linalg.norm(fuera, axis=1, keepdims=True))
    s = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(np.vstack((C, C[:1])), axis=0), axis=1))))
    vuelta = s[-1]
    s0 = np.interp(0.0, rumbos, s[:-1])
    n = np.stack((np.roll(C, -1, 0) - np.roll(C, 1, 0))[:, ::-1] * (1, -1)).astype(float)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    # `t`, lo andado desde el medio hacia su izquierda, en metros.
    en = lambda tabla, t: np.stack([np.interp((np.asarray(t) + s0) % vuelta, s, np.append(tabla[:, k], tabla[0, k])) for k in range(2)], -1)
    sitio = lambda t, sale, z: np.concatenate((en(C, t) + en(n, t) * np.asarray(sale)[..., None], (np.broadcast_to(z, np.shape(t)) - CENTRO + np.interp((np.asarray(t) + s0) % vuelta, s, np.append(sube, sube[0])))[..., None]), -1)
    print("ARRUGAS cinturón, da la vuelta en", round(vuelta, 3))
    repite = vuelta / 3
    dibujar_correa(lienzo, np.random.default_rng(21), repite)
    dibujar_menudo(lienzo, np.random.default_rng(22), vaquero)
    pieza = Pieza()

    # La correa: nace bajo la hebilla, da la vuelta, sube por encima de ella y acaba en punta.
    t = np.concatenate((np.linspace(0.022, vuelta - 0.05, 170), np.linspace(vuelta - 0.045, vuelta + PUNTA, 54)))
    cola = t - vuelta
    sale = 0.0062 * suave(-0.034, -0.012, cola)
    # La punta, redondeada.
    recorta = np.sqrt(np.clip(1 - (np.clip(cola - (PUNTA - 0.017), 0, None) / 0.0172) ** 2, 0, 1)) ** 0.8
    perfil = ((-0.5, 0.0), (-0.5, 0.7), (-0.455, 1.0), (-0.2, 1.04), (0.0, 1.05), (0.2, 1.04), (0.455, 1.0), (0.5, 0.7), (0.5, 0.0))
    # Al estar floja, no va recta del todo.
    onda = 0.0012 * np.sin(t * 9) + 0.0008 * np.sin(t * 23 + 1)
    filas = [sitio(t, sale + GRUESO * h, CENTRO + onda - a * ALTO_CORREA * recorta) for a, h in perfil]
    v = np.stack([0.5 + a * 0.985 * recorta for a, _ in perfil])
    pares = np.array(filas)
    corte = [0]  # El dibujo se repite: se parte la tira donde da la vuelta.
    u = t / repite
    for k in range(1, len(t)):
        if int(u[k]) != int(u[k - 1]):
            corte.append(k)
    corte.append(len(t) - 1)
    for a, b in zip(corte[:-1], corte[1:]):
        base = int(u[a] + 1e-6)
        pieza.rejilla(pares[:, a:b + 1], CORREA, np.clip(u[a:b + 1] - base, 0, 1)[None], v[:, a:b + 1])

    # Los agujeros.
    ang = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    for c in (-0.150, -0.050, 0.0125, 0.0375, 0.0690, 0.1010, 0.1230):
        r = 0.0021 if abs(c) < 0.06 else 0.0014
        alza = GRUESO * 1.05 + float(np.interp(vuelta + c, t, sale))
        aros = [sitio(vuelta + c + k * r * np.cos(ang), np.full(10, alza + h), CENTRO + k * r * np.sin(ang)) for k, h in ((1.5, 0.0001), (1.1, 0.00035), (0.1, 0.0003))]
        pieza.rejilla(np.array(aros), CORDON, 0.5, 0.5, True, (*en(n, vuelta + c), 0))

    # El pasador, del mismo cuero.
    def tira(t0, ancho, alto, trozo, por, sale0, gordo, columnas=5):
        """Una tira de arriba abajo que abraza la correa, a lo ancho `ancho`."""
        x = np.linspace(-0.5, 0.5, columnas)
        filas = []
        for z, h in por:
            curva = h + gordo * (np.abs(x) < 0.49)
            filas.append(sitio(t0 + x * ancho, sale0 + curva, CENTRO + z * alto))
        pieza.rejilla(np.array(filas), trozo, np.linspace(0, 1, columnas)[None] if trozo is TRABILLA else 0.31 + 0.06 * np.linspace(0, 1, columnas)[None], np.linspace(0, 1, len(por))[:, None], mira=(*en(n, t0), 0))

    tira(PASADOR, 0.0145, ALTO_CORREA + 0.004, CORREA, ((0.5, -0.004), (0.53, 0.004), (0.50, 0.0092), (0.3, 0.0104), (0.0, 0.0106), (-0.3, 0.0104), (-0.50, 0.0092), (-0.53, 0.004), (-0.5, -0.004)), 0.0, 0.0022)
    # Las trabillas, de la misma tela que el pantalón.
    for k in TRABILLAS:
        t0 = vuelta / 2 if k is None else k
        monta = 0.0062 if k is not None and 0 < k < PUNTA else 0.0
        h = GRUESO + monta + 0.0018
        tira(t0, 0.0125, 0.062, TRABILLA, ((0.44, -0.001), (0.445, 0.0012), (0.40, h * 0.75), (0.33, h), (0.12, h + 0.0004), (-0.12, h + 0.0004), (-0.33, h), (-0.40, h * 0.7), (-0.47, 0.0015), (-0.52, 0.0008), (-0.525, -0.002)), 0.0, 0.0014)

    # La etiqueta de cuero, detrás, a su derecha: asoma por debajo del cinturón.
    t, z = np.meshgrid(vuelta / 2 + np.linspace(0.090, 0.150, 9), np.linspace(-0.010, -0.046, 5))
    alza = 0.0016 * (np.abs(z + 0.028) < 0.0175) * (np.abs(t - vuelta / 2 - 0.120) < 0.029) + 0.0002
    q = sitio(t, np.zeros_like(t), CENTRO + z)
    for i in np.ndindex(t.shape):
        d = Vector((*(q[i][:2] - MEDIO), 0)).normalized()
        toca = arbol.ray_cast(Vector((*MEDIO, q[i][2])) + d * 0.4, -d, 0.4)
        if toca[0]:
            q[i] = np.array(toca[0] + d * float(alza[i]))
    pieza.rejilla(q, CORREA, np.linspace(0.40, 0.57, 9)[None], np.linspace(0.42, 0.985, 5)[:, None], mira=(*en(n, vuelta / 2 + 0.12), 0))

    # La hebilla: un marco cuadrado, el clavillo y su cruz.
    w, h = HEBILLA
    grueso = 0.0044
    medio, alto = (w - grueso) / 2, (h - grueso) / 2
    esquina = 0.0055
    linea = []
    for cx, cz, a0 in ((medio - esquina, alto - esquina, 0), (-medio + esquina, alto - esquina, 90), (-medio + esquina, -alto + esquina, 180), (medio - esquina, -alto + esquina, 270)):
        linea += [(cx + esquina * math.cos(math.radians(a0 + g)), cz + esquina * math.sin(math.radians(a0 + g))) for g in (0, 22, 45, 68, 90)]
    linea = np.array(linea)
    # Por su derecha va encima de la correa; por el otro lado, debajo.
    encima = GRUESO + 0.0022 + 0.0030 * suave(-0.012, -0.024, linea[:, 0]) - 0.0012 * suave(0.0, 0.02, linea[:, 0])
    marco = sitio(linea[:, 0], encima, CENTRO + linea[:, 1])
    pieza.tubo(marco, grueso * 0.62, METAL, 8, True, 0.8, arriba=np.concatenate((en(n, linea[:, 0]), np.zeros((len(linea), 1))), 1))
    x = np.linspace(-medio - 0.001, 0.0125 - 0.024, 6)
    clavo = sitio(x, GRUESO + np.interp(x, (x[0], x[-1]), (0.0092, 0.0066)), np.full(6, CENTRO))
    pieza.tubo(clavo, 0.0019, METAL, 6, arriba=np.array((0, 0, 1.0)))

    o = pieza.objeto("cinturon")
    # Se mueve con la pretina.
    Q = np.array([k.co[:] for k in o.data.vertices])
    suyos = sastre.pesos_de(vaqueros)
    aro = np.nonzero(np.abs(P[:, 2] - CENTRO) < 0.012)[0]
    angulo = lambda p: np.arctan2(p[:, 0] - MEDIO[0], -(p[:, 1] - MEDIO[1]))
    A, B = angulo(P[aro]), angulo(Q)
    for nombre, peso in suyos.items():
        if peso[aro].max() < 0.01:
            continue
        orden = np.argsort(A)
        a, b = A[orden], peso[aro][orden]
        nucleo = np.ones(9) / 9
        b = np.convolve(np.concatenate((b[-4:], b, b[:4])), nucleo, "valid")
        w_ = np.interp(B, a, b, period=2 * np.pi)
        g = o.vertex_groups.new(name=nombre)
        for i in range(len(Q)):
            g.add([i], float(w_[i]), "REPLACE")
    return o


def apartar_bajos(vaqueros, botas, aire=0.0085):
    """El bajo del pantalón, por fuera de las botas: donde el empeine o los cordones lo tocarían, lo empujan."""
    P = np.array([w.co[:] for w in vaqueros.data.vertices])
    antes = P.copy()
    cuales = np.nonzero(P[:, 2] < SUELO + 0.26)[0]
    for vuelta in range(4):
        d = np.zeros_like(P)
        for b in botas:
            arbol = BVHTree.FromPolygons([w.co.copy() for w in b.data.vertices], [f.vertices[:] for f in b.data.polygons][: (A_LO_ALTO - 1) * A_LO_ANCHO])  # Solo el cuero.
            for i in cuales:
                p = Vector(P[i])
                pie, normal, _, lejos = arbol.find_nearest(p, 0.05)
                if pie is None:
                    continue
                falta = aire - (p - pie).dot(normal)
                if falta > 0 and (lejos < 0.004 or abs((p - pie).dot(normal)) > 0.6 * lejos):
                    d[i] = np.array(normal) * falta
        ancha = sastre.difuminar(vaqueros.data, d, 6)
        P += np.where(np.linalg.norm(ancha, axis=1, keepdims=True) > np.linalg.norm(d, axis=1, keepdims=True), ancha, d)
    print("ARRUGAS bajos, se apartan", np.linalg.norm(P - antes, axis=1).max().round(4))
    vaqueros.data.vertices.foreach_set("co", P.astype(np.float32).ravel())
    vaqueros.data.update()


def hacer(vaqueros, zapatos, cuerpo=None, camisa=None, pelos=(), huesos=None):
    """Las botas, en el sitio de los zapatos; el cinturón, sobre la pretina; y la correa del pecho y la muñequera (correas.py)."""
    lienzo = Lienzo()
    im = next(m.node_tree.nodes for m in vaqueros.data.materials)
    im = next(n.image for n in im if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name == "sRGB")
    px = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(px)
    c = px.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]
    vaquero = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    izquierda, derecha = bota(1, lienzo), bota(-1)
    apartar_bajos(vaqueros, (izquierda, derecha))
    correa = cinturon(vaqueros, lienzo, vaquero)
    otras = ()
    if cuerpo:
        import correas

        correas.dibujar(lienzo, np.random.default_rng(31))
        otras = correas.correa(cuerpo, camisa, huesos), correas.funda(huesos), correas.munequera(cuerpo, pelos, huesos), correas.correa(cuerpo, camisa, huesos, True)
    mat = lienzo.material()
    for o in (izquierda, derecha, correa, *otras):
        o.data.materials.append(mat)
        print("ARRUGAS cuero", o.name, len(o.data.polygons), "caras")
    bpy.ops.object.select_all(action="DESELECT")
    izquierda.select_set(True)
    derecha.select_set(True)
    bpy.context.view_layer.objects.active = izquierda
    bpy.ops.object.join()
    izquierda.name = izquierda.data.name = "botas"
    if zapatos:
        bpy.data.objects.remove(zapatos, do_unlink=True)
    return izquierda, correa

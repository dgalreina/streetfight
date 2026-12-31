"""La correa que le cruza el pecho, la media funda de la espada, que cuelga de ella, y la muñequera de la derecha. Las medidas salen de las láminas (c_frente.png, c_lado.png y
v_con.png, en referencias/diseno). Cada una se hace en plano —a lo largo, a lo ancho y lo que sale— y luego se dobla sobre la camiseta o el antebrazo."""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import camiseta
import cuero
import sastre
from cuero import CORDON, CORREA, GRUESO, HIERRO, MUÑEQUERA, TIRILLA

suave = sastre.suave

ANCHO = 0.045
# El plano por el que cruza: baja de su hombro derecho al costado izquierdo.
CRUZA, LEJOS = np.array((0.814, 0.0, 0.581)), 0.770
ALTOS = dict(una=1.424, otra=1.272, argolla=1.196)  # A qué altura, por delante, va cada hebilla y la argolla.
TRAS_LA_FUNDA = -0.027
SEPARA = 0.0032  # Entre la camiseta y la correa.
SOBRE_LA_PIEL = 0.0022  # Y entre la piel y la que lleva sin camiseta.
ABULTA = 1.4  # Lo que el juego exagera los músculos (src/expresion.ts).

BANDA, DESDE = 0.068, -0.004  # Lo que mide de ancho la muñequera, y a qué distancia de la muñeca empieza.
PERFIL = ((-0.5, -0.1), (-0.5, 0.7), (-0.46, 1.0), (-0.2, 1.04), (0.2, 1.04), (0.46, 1.0), (0.5, 0.7), (0.5, -0.1))


def a_blender(d):
    return np.stack((d[..., 0], -d[..., 2], d[..., 1]), -1)


def al_juego(d):
    return np.stack((d[..., 0], d[..., 2], -d[..., 1]), -1)


class Doblez:
    """La superficie sobre la que se dobla lo plano. `P`, los puntos (a lo largo, a lo ancho, 3), cerrada a lo largo; `anchos`, a qué distancia del medio está cada columna."""

    def __init__(self, P, anchos):
        medio = P[:, len(anchos) // 2]
        cerrada = np.vstack((medio, medio[:1]))
        s = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(cerrada, axis=0), axis=1))))
        self.largo, self.anchos, n = s[-1], np.asarray(anchos), len(P)
        t = np.arange(n) / n * self.largo
        Q = np.concatenate((P, P[:1]))
        self.P = np.stack([[np.interp(t, s, Q[:, j, k]) for k in range(3)] for j in range(P.shape[1])], 0).transpose(2, 0, 1)
        N = np.cross(np.roll(self.P, -1, 0) - np.roll(self.P, 1, 0), np.gradient(self.P, axis=1))
        self.N = N / np.linalg.norm(N, axis=2, keepdims=True)
        self.campos = {}

    def en(self, tabla, t, s, sigue=False):
        i = np.mod(t / self.largo, 1) * len(tabla)
        a, b = i.astype(int) % len(tabla), (i.astype(int) + 1) % len(tabla)
        f = (i % 1)[:, None]
        j = np.clip(np.searchsorted(self.anchos, s) - 1, 0, len(self.anchos) - 2)
        g = (s - self.anchos[j]) / (self.anchos[j + 1] - self.anchos[j])
        g = (g if sigue else np.clip(g, 0, 1))[:, None]
        return (tabla[a, j] * (1 - f) + tabla[b, j] * f) * (1 - g) + (tabla[a, j + 1] * (1 - f) + tabla[b, j + 1] * f) * g

    def poner(self, Q):
        n = self.en(self.N, Q[:, 0], Q[:, 1])
        return self.en(self.P, Q[:, 0], Q[:, 1], True) + n / np.linalg.norm(n, axis=1, keepdims=True) * Q[:, 2:]

    def suavizar(self, tabla, metros, igual=0.5):
        """A lo largo, y a lo ancho `igual` de parecido: el cuero no copia cada arruga ni se ensancha."""
        k = max(int(round(metros / self.largo * len(tabla))), 1)
        nucleo = np.exp(-0.5 * (np.arange(-3 * k, 3 * k + 1) / k) ** 2)
        lisa = sum(w * np.roll(tabla, d, 0) for w, d in zip(nucleo / nucleo.sum(), range(-3 * k, 3 * k + 1)))
        return (1 - igual) * lisa + igual * lisa.mean(1, keepdims=True)

    def objeto(self, pieza, nombre):
        plano = np.concatenate(pieza.P)
        pieza.P = [self.poner(plano)]
        o = pieza.objeto(nombre)
        for k, tabla in self.campos.items():
            valor = self.en(tabla, plano[:, 0], plano[:, 1])
            if k == "pesos":
                valor /= np.maximum(valor.sum(1, keepdims=True), 1e-9)
                for j, hueso in enumerate(self.huesos):
                    g = o.vertex_groups.new(name=hueso)
                    for i in np.nonzero(valor[:, j] > 0.004)[0]:
                        g.add([int(i)], float(valor[i, j]), "REPLACE")
            else:
                camiseta.poner_campo(o.data, k, valor)
        return o


# --- Las piezas, en plano ------------------------------------------------------------------------------------------


def tira(pieza, desde, hasta, medio, ancho, base, trozo, cada, gordo=GRUESO, paso=0.007, puntas=(False, False), sube=None):
    """Una tira de cuero. `cada`, lo que mide el dibujo antes de repetirse; `puntas`, si acaba redonda por cada lado; `sube`, lo que se levanta según lo andado."""
    n = max(int((hasta - desde) / paso), 6)
    t = np.linspace(desde, hasta, n)
    r = ancho * 0.42
    for lado, hay in zip((desde, hasta), puntas):
        if hay:
            t = np.union1d(t, lado + np.sign((desde + hasta) / 2 - lado) * r * np.array((0, 0.03, 0.12, 0.3, 0.55, 0.8)))
    # Donde se repite el dibujo, la tira se parte.
    cortes = np.arange(math.ceil(desde / cada + 1e-6), math.floor(hasta / cada - 1e-6) + 1) * cada
    t = np.union1d(t, cortes)
    mide = np.ones(len(t))
    for lado, hay in zip((desde, hasta), puntas):
        if hay:
            mide = np.minimum(mide, 0.32 + 0.68 * np.sqrt(np.clip(1 - np.clip(1 - np.abs(t - lado) / r, 0, 1) ** 2, 0, 1)))
    alza = base + (np.zeros(len(t)) if sube is None else sube(t))
    filas = np.array([np.stack((t, medio + a * ancho * mide, alza + h * gordo), 1) for a, h in PERFIL])
    v = np.array([0.5 + a * 0.985 * mide for a, _ in PERFIL])
    limites = [0, *(int(np.argmin(np.abs(t - c))) for c in cortes), len(t) - 1]
    for a, b in zip(limites[:-1], limites[1:]):
        if b > a:
            vuelta = math.floor((t[a] + t[b]) / 2 / cada)
            pieza.rejilla(filas[:, a:b + 1], trozo, np.clip(t[a:b + 1] / cada - vuelta, 0, 1)[None], v[:, a:b + 1], mira=(0, 0, 1))
    for i, hay in zip((0, -1), puntas):
        if hay:
            canto = filas[:, i]
            pieza.rejilla(np.stack((canto, canto * (1, 1, 0) + (0, 0, alza[i] - 0.0005))), trozo, v[:, i][None] * 0 + 0.3, np.array((0.02, 0.05))[:, None], mira=(-1 if i == 0 else 1, 0, 0))


def pasador(pieza, t, medio, ancho, largo, base, trozo, sale=0.0022):
    x = np.linspace(-0.5, 0.5, 5)
    por = ((-0.5, -0.004), (-0.53, 0.0), (-0.5, sale * 0.8), (-0.3, sale), (0.3, sale), (0.5, sale * 0.8), (0.53, 0.0), (0.5, -0.004))
    filas = np.array([np.stack((t + x * largo, np.full(5, medio + z * ancho), base + h + 0.0014 * (np.abs(x) < 0.49)), 1) for z, h in por])
    pieza.rejilla(filas, trozo, 0.31 + 0.05 * (x + 0.5)[None], np.linspace(0, 1, len(por))[:, None], mira=(0, 0, 1))


def remache(pieza, t, s, base, radio=0.0044, lados=9):
    a = np.linspace(0, 2 * np.pi, lados, endpoint=False)
    aros = [np.stack((t + k * radio * np.cos(a), s + k * radio * np.sin(a), np.full(lados, base + h * radio)), 1) for k, h in ((1.0, -0.1), (0.96, 0.22), (0.62, 0.42), (0.05, 0.5))]
    pieza.rejilla(np.array(aros), HIERRO, np.linspace(0, 1, lados + 1)[None], np.linspace(0.1, 0.9, 4)[:, None], True, (0, 0, 1))


def agujero(pieza, t, s, base, radio=0.0017):
    a = np.linspace(0, 2 * np.pi, 8, endpoint=False)
    aros = [np.stack((t + k * radio * np.cos(a), s + k * radio * np.sin(a), np.full(8, base + h)), 1) for k, h in ((1.0, 0.0003), (0.1, 0.0003))]
    pieza.rejilla(np.array(aros), CORDON, 0.5, 0.5, True, (0, 0, 1))


def hebilla(pieza, t, medio, largo, ancho, base, grueso, clavo):
    """El marco, de canto redondo, y su clavillo, que va hacia `clavo` (1 o -1)."""
    a, b, r = largo / 2, ancho / 2, grueso * 1.05
    linea = [(cx * (a - r) + r * math.cos(math.radians(g0 + g)), cy * (b - r) + r * math.sin(math.radians(g0 + g))) for cx, cy, g0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for g in (0, 30, 60, 90)]
    linea = np.array(linea)
    # Las barras pasan por encima del cuero; las esquinas, que se salen de él, caen un poco.
    marco = np.stack((t + linea[:, 0], medio + linea[:, 1], base + grueso * 0.55 - 0.0012 * suave(b * 0.6, b, np.abs(linea[:, 1]))), 1)
    pieza.tubo(marco, grueso / 2, HIERRO, 7, True, 0.85, arriba=np.array((0, 0, 1.0)))
    x = np.linspace(-a, a + grueso * 0.7, 5) * clavo
    pieza.tubo(np.stack((t + x, np.full(5, medio), base + grueso * np.array((1.1, 1.05, 0.75, 1.0, 1.2))), 1), grueso * 0.36, HIERRO, 6, arriba=np.array((0, 0, 1.0)))
    # La vuelta con que el clavillo abraza la barra.
    pieza.tubo(np.stack((np.full(3, t - a * clavo), medio + np.array((-1, 0, 1)) * grueso * 0.75, np.full(3, base + grueso * 0.6)), 1), grueso * 0.72, HIERRO, 7, arriba=np.array((0, 0, 1.0)))


# --- La correa -----------------------------------------------------------------------------------------------------


def tirante(puntos):
    """El contorno de esos puntos del plano como lo rodea algo tenso, sin meterse en los huecos: de cada lado, hacia dónde mira y lo lejos que pasa."""
    p = puntos[np.lexsort((puntos[:, 1], puntos[:, 0]))]

    def media(q):
        sale = []
        for x in q:
            while len(sale) > 1 and (sale[-1][0] - sale[-2][0]) * (x[1] - sale[-2][1]) <= (sale[-1][1] - sale[-2][1]) * (x[0] - sale[-2][0]):
                sale.pop()
            sale.append(x)
        return sale[:-1]

    c = np.array(media(p) + media(p[::-1]))
    d = np.roll(c, -1, 0) - c
    n = np.stack((d[:, 1], -d[:, 0]), 1) / np.linalg.norm(d, axis=1, keepdims=True)
    return n, (n * c).sum(1)


def suaviza(t, k):
    pasos = np.arange(-3 * k, 3 * k + 1)
    w = np.exp(-0.5 * (pasos / k) ** 2)
    return sum(a * np.roll(t, d, 0) for d, a in zip(pasos, w / w.sum()))


def tumbar(C, todo, separa, vuela):
    """Una tira de ancho fijo por ese camino cerrado, tumbada sobre lo que tiene debajo (`todo`): sus puntos, hacia dónde va el ancho y las columnas."""
    n = len(C)
    unidad = lambda a: a / np.linalg.norm(a, axis=1, keepdims=True)
    T = unidad(np.roll(C, -1, 0) - np.roll(C, 1, 0))
    # Tumbada sobre el cuerpo y siempre igual de ancha: cortada con dos planos, en el costado, que va de canto, salía casi el doble.
    N = unidad(suaviza(np.array([todo.find_nearest(Vector(c))[1][:] for c in C]), 9))
    a_lo_ancho = np.linspace(-0.5, 0.5, 7) * ANCHO
    for vuelta in range(9):
        N = unidad(N - T * (N * T).sum(1, keepdims=True))
        S = np.cross(N, T)
        alto = np.zeros((n, 7))
        for j, s in enumerate(a_lo_ancho):
            for i in range(n):
                toca = todo.ray_cast(Vector(C[i] + S[i] * s + N[i] * 0.05), Vector(-N[i]), 0.09)
                alto[i, j] = 0.05 - toca[3] if toca[0] else -0.04
        if vuelta < 8:  # Se ladea hasta apoyar los dos cantos. Solo cuenta donde hay algo debajo: junto al brazo, parte queda en el aire.
            hay = alto > -0.035
            cuantos = np.maximum(hay.sum(1, keepdims=True), 1)
            x = np.where(hay, a_lo_ancho - (hay * a_lo_ancho).sum(1, keepdims=True) / cuantos, 0)
            cae = suaviza((alto * x).sum(1, keepdims=True) / np.maximum((x ** 2).sum(1, keepdims=True), 1e-4), 5)
            N = unidad(N - S * np.clip(cae, -0.5, 0.5))
    # Tensa, pero sin quedarse en el aire más de lo que diga `vuela`.
    alto = alto.max(1, keepdims=True)
    sube = suaviza(np.maximum(alto, np.minimum(alto + vuela, 0)), 5)
    sube = np.maximum(sube, alto)
    for _ in range(30):
        sube = np.maximum(sube, 0.5 * sube + 0.25 * (np.roll(sube, 1, 0) + np.roll(sube, -1, 0)))
    anchos = np.array((-0.5, 0.0, 0.5)) * ANCHO
    P = np.stack([C + S * s + N * (sube + separa) for s in anchos], 1)
    return P, S, anchos


TENSA = 9  # Celebrando, cuánto se endereza el camino de la correa sobre la piel, en pasos de 3,7 mm.


def apoyar(dobla, malla, V, suyos, mios, posturas, nombres, gestos):
    """La correa sobre la piel: que no la atraviese al abultar cada músculo ni al levantar los brazos, y que celebrando vaya tensa y no haciendo eses."""
    forma, N = dobla.P.shape[:2], dobla.N.reshape(-1, 3)
    caras = [f.vertices[:] for f in malla.polygons]

    def arbol(P):
        return BVHTree.FromPolygons([Vector(p) for p in P], caras)

    def falta(carne, X, N):
        sube = np.zeros(len(X))
        for i, (x, n) in enumerate(zip(X, N)):
            toca = carne.ray_cast(Vector(x + n * 0.03), Vector(-n), 0.031)
            if toca[0]:
                sube[i] = 0.031 - toca[3]
        return sube.reshape(*forma, 1)

    def subir(nombre, sube, cuanto=1.0):
        sube = np.maximum(sube, 1.2 * dobla.suavizar(sube, 0.01, 0.8))
        print("ARRUGAS correa en la piel,", nombre, "sube", sube.max().round(4))
        dobla.campos[nombre] = dobla.campos[nombre] + al_juego(dobla.N * sube) / cuanto

    for nombre, g in zip(nombres[:10], gestos):
        cuanto = 1.7 if nombre == nombres[0] else ABULTA  # El primero, el aire, llega a más cuando jadea.
        subir(nombre, falta(arbol(V + a_blender(g) * cuanto), (dobla.P + a_blender(dobla.campos[nombre]) * cuanto).reshape(-1, 3), N), cuanto)

    def en(postura, *cuales):
        carne = camiseta.mover(V + sum(a_blender(gestos[k]) for k in cuales), suyos, posturas, postura)[0]
        X, R = camiseta.mover((dobla.P + a_blender(sum(dobla.campos[nombres[k]] for k in cuales))).reshape(-1, 3), mios, posturas, postura)
        return arbol(carne), X, R

    sube = 0
    for postura in ("alzado", "delante", "atras"):
        carne, X, R = en(postura, 12, 13)
        n = np.einsum("nji,nj->ni", np.linalg.inv(R), N)
        sube = np.maximum(sube, falta(carne, X, n / np.linalg.norm(n, axis=1, keepdims=True)))
    subir(nombres[13], sube)
    carne, X, R = en("gloria", 14, 15)
    tensa = tumbar(suaviza(X.reshape(*forma, 3)[:, 1], TENSA), carne, SOBRE_LA_PIEL, 0.001)[0].reshape(-1, 3)
    mueve = np.einsum("nij,nj->ni", np.linalg.inv(R), tensa - X)
    print("ARRUGAS correa en la piel, celebrando se mueve", np.linalg.norm(mueve, axis=1).max().round(4))
    dobla.campos[nombres[15]] = dobla.campos[nombres[15]] + al_juego(mueve.reshape(*forma, 3))


def correa(cuerpo, camisa, huesos, desnudo=False):
    """La correa, sobre la camiseta. `desnudo`: otra igual, apoyada en la piel y que se mueve con ella, para cuando va sin camiseta (`vestir`, en src/cuerpo.ts)."""
    if desnudo:
        camisa = cuerpo
    separa, vuela = (SOBRE_LA_PIEL, 0.001) if desnudo else (SEPARA, 0.002)
    brazos = sum(w for k, w in sastre.pesos_de(cuerpo).items() if k.startswith(("brazo", "antebrazo", "mano", "dedo")))
    V = [np.array([w.co[:] for w in o.data.vertices]) for o in (camisa, cuerpo)]
    caras = [] if desnudo else [f.vertices[:] for f in camisa.data.polygons]
    # Donde se sale del tirante, se apoya en la piel del hombro.
    caras += [[i + len(V[0]) for i in f.vertices] for f in cuerpo.data.polygons if (desnudo or V[1][f.vertices[0], 2] > 1.38) and brazos[list(f.vertices)].max() < 0.5]
    todo = BVHTree.FromPolygons([Vector(p) for p in np.vstack(V)], caras)
    baja, frente = np.array((CRUZA[2], 0, -CRUZA[0])), np.array((0, -1.0, 0))
    centro = np.array((0.0, 0.0, LEJOS / CRUZA[2]))
    n = 360
    rumbos = np.linspace(0, 2 * np.pi, n, endpoint=False)  # Del costado izquierdo, por delante, al hombro derecho y vuelta por la espalda.
    D = np.stack((np.cos(rumbos), np.sin(rumbos)), 1)
    hacia = D[:, :1] * baja + D[:, 1:] * frente
    # Por la espalda se aparta un poco, para pasar por debajo de la funda.
    va = centro + CRUZA * (TRAS_LA_FUNDA * np.exp(-0.5 * ((rumbos - math.radians(222)) / 0.42) ** 2))[:, None]
    radios = []
    for s in np.linspace(-0.35, 0.35, 3) * ANCHO:
        toca = [todo.ray_cast(Vector(c + CRUZA * s + d * 0.45), Vector(-d), 0.44) for c, d in zip(va, hacia)]
        r = np.array([0.45 - t[3] if t[0] else np.nan for t in toca])
        fuera, lejos = tirante((D * r[:, None])[~np.isnan(r)])
        da = D @ fuera.T
        radios.append(np.where(da > 1e-3, lejos / np.maximum(da, 1e-3), np.inf).min(1))
    C = va + hacia * np.max(radios, 0)[:, None]

    # A pasos iguales.
    q = np.vstack((C, C[:1]))
    largo = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))))
    C = suaviza(np.stack([np.interp(np.arange(n) / n * largo[-1], largo, q[:, k]) for k in range(3)], 1), 3)
    P, S, anchos = tumbar(C, todo, separa, vuela)
    dobla = Doblez(P, anchos)
    assert (dobla.N[90, 1] @ frente) > 0, "la correa mira hacia dentro"

    # Se mueve con la camiseta que tiene debajo.
    piel, sitios = camiseta.arbol_de(camisa.data), dobla.P.reshape(-1, 3)
    suyos = sastre.pesos_de(camisa)
    dobla.huesos = [k for k, w in suyos.items() if w.max() > 0.01]
    forma = dobla.P.shape[:2]
    # Sobre la piel se ladea con ella: si no, al levantar el brazo el hombro se come un canto.
    trae = lambda tabla, metros: dobla.suavizar(camiseta.coger(piel, camisa.data, tabla, sitios).reshape(*forma, -1), metros, 0.7 if desnudo else 1.0)
    dobla.campos["pesos"] = trae(np.stack([suyos[k] for k in dobla.huesos], 1), 0.03)
    for empieza in ("_gesto", "_caida"):
        for nombre, d in zip(*camiseta.campos_de(camisa.data, empieza)):
            dobla.campos[nombre] = trae(d, 0.02)
    posturas = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "cuerpo", "sisas.npz"))
    nombres, gestos = camiseta.campos_de(camisa.data, "_gesto")
    ultimo, mios = nombres[-1], {k: dobla.campos["pesos"][..., j].ravel() for j, k in enumerate(dobla.huesos)}
    total = sum(mios.values())
    mios = {k: w / total for k, w in mios.items()}
    if desnudo:
        apoyar(dobla, cuerpo.data, V[1], suyos, mios, posturas, nombres, gestos)
    else:
        # Celebrando, el cuello de la camiseta le pasaría por encima en el hombro: ahí la correa sube con él.
        tela = camiseta.arbol_de(camisa.data, camiseta.mover(V[0] + a_blender(gestos[-1] + gestos[-2]), suyos, posturas, "gloria")[0])
        N = dobla.N.reshape(-1, 3)
        X, R = camiseta.mover(sitios + a_blender(dobla.campos[ultimo] + dobla.campos[nombres[-2]]).reshape(-1, 3), mios, posturas, "gloria")
        falta = np.zeros(len(X))
        for i, (x, r) in enumerate(zip(X, R)):
            n = np.linalg.inv(r).T @ N[i]
            n /= np.linalg.norm(n)
            toca = tela.ray_cast(Vector(x + n * 0.03), Vector(-n), 0.032)
            if toca[0]:
                falta[i] = 0.034 - toca[3]
        print("ARRUGAS correa, celebrando sube", falta.max().round(4))
        falta = falta.reshape(*forma, 1)
        falta = np.repeat(falta.max(1, keepdims=True), forma[1], 1)
        falta = np.maximum(falta, 1.3 * dobla.suavizar(falta, 0.014))
        dobla.campos[ultimo] = dobla.campos[ultimo] + al_juego(dobla.N * falta)

    for k, d in (("alzado", gestos[12] + gestos[13]), ("delante", gestos[12] + gestos[13]), ("atras", gestos[12] + gestos[13]), ("gloria", None)):
        suyo = sum(dobla.campos[nombres[j]] for j in ((14, 15) if d is None else (12, 13)))
        x = camiseta.mover((dobla.P + a_blender(suyo)).reshape(-1, 3), mios, posturas, k)[0].reshape(*forma, 3)
        mide = np.linalg.norm(x[:, 2] - x[:, 0], axis=1)
        print("ARRUGAS correa, ancho", k, mide.min().round(4), mide.max().round(4))

    pieza, largo = cuero.Pieza(), dobla.largo
    cada = largo / round(largo / 0.345)
    tira(pieza, 0.0, largo, 0.0, ANCHO, 0.0, CORREA, cada)
    delante = np.nonzero(dobla.P[:, 1, 1] < -0.02)[0]
    en = {k: delante[np.argmin(np.abs(dobla.P[delante, 1, 2] - z))] / len(dobla.P) * largo for k, z in ALTOS.items()}
    print("ARRUGAS correa, mide", round(largo, 3), {k: round(t, 3) for k, t in en.items()})
    detras = a_blender(huesos["funda"]["giro"] @ np.array((0, 0, 0.15)) + huesos["funda"]["va"])
    i = np.argmin(np.linalg.norm(dobla.P[:, 1] - detras, axis=1))
    hueco = detras - dobla.P[i, 1]
    print("ARRUGAS funda, de la correa: hacia fuera", (hueco @ dobla.N[i, 1]).round(4), "de lado", (hueco @ S[i]).round(4), "rumbo", i)
    # `t` crece hacia el hombro. La de arriba, con un remache a cada lado.
    una, otra, argolla = en["una"], en["otra"], en["argolla"]
    G = GRUESO * 1.04
    tira(pieza, una - 0.034, una + 0.030, 0.0, ANCHO * 0.86, G - 0.0006, CORREA, cada, 0.0024)
    hebilla(pieza, una, 0.0, 0.050, 0.062, G + 0.0022, 0.0062, -1)
    for t in (una + 0.040, una - 0.044, otra + 0.043):
        remache(pieza, t, 0.004, G)
    tira(pieza, otra - 0.046, otra + 0.030, 0.0, ANCHO * 0.86, G - 0.0006, CORREA, cada, 0.0024)
    hebilla(pieza, otra, 0.0, 0.052, 0.062, G + 0.0022, 0.0062, 1)
    pasador(pieza, otra - 0.036, 0.0, ANCHO + 0.003, 0.013, G + 0.0014, CORREA)
    for t in np.arange(una - 0.060, otra + 0.052, -0.0135):
        agujero(pieza, t, 0.0, G, 0.0013)
    for t in (otra - 0.012, otra + 0.010, una + 0.062, una + 0.082, una + 0.102, argolla - 0.050, argolla - 0.066, argolla - 0.082):
        agujero(pieza, t, 0.0, G + (0.0020 if abs(t - otra) < 0.02 else 0.0), 0.0016)
    # La lengüeta de la argolla: redonda por arriba, y la argolla, colgando de ella.
    tira(pieza, argolla - 0.012, argolla + 0.036, 0.0, 0.026, G - 0.0004, TIRILLA, 0.23, 0.0030, 0.005, (False, True))
    remache(pieza, argolla + 0.021, 0.0, G + 0.0028, 0.0048)
    a = np.linspace(0, 2 * np.pi, 22, endpoint=False)
    r = 0.0195
    aro = np.stack((argolla - 0.018 + r * np.cos(a), r * np.sin(a), G + 0.0034 + 0.0016 * np.cos(a)), 1)
    pieza.tubo(aro, 0.0021, HIERRO, 7, True, arriba=np.array((0, 0, 1.0)))
    pasador(pieza, argolla - 0.002, 0.0, 0.026, 0.012, G + 0.0052, CORREA, 0.0016)
    return dobla.objeto(pieza, "correa-piel" if desnudo else "correa")


# --- La funda ------------------------------------------------------------------------------------------------------

# Media funda: solo la boca, y la hoja sale por debajo. En el sitio de la espada (el hueso `funda`): x, el grueso; y, el ancho; z, hacia la punta.
# Abierta por el canto que da a la columna (Y negativa): el brazo no llega a sacar la hoja entera por la boca, y sale de lado (`CARRIL`, en src/muneco.ts).
FUNDA = dict(desde=0.093, hasta=0.205, ancho=0.0415, grueso=0.0145, abre=0.90)


def funda(huesos):
    f, pieza = FUNDA, cuero.Pieza()
    a, b = f["desde"], f["hasta"]

    def aro(z, mas=0.0, lados=29):
        """El contorno a esa altura: plano por el medio, redondo por un canto y abierto por el otro."""
        g = np.linspace(np.pi + f["abre"], 3 * np.pi - f["abre"], lados)
        cierra = 1 - 0.07 * (z - a) / (b - a)
        x = np.sign(np.sin(g)) * np.abs(np.sin(g)) ** 0.7 * (f["grueso"] + mas)
        return np.stack((x, np.cos(g) * (f["ancho"] * cierra + mas), np.full(lados, z)), 1)

    altos = np.linspace(a, b, 8)
    todo = np.array([aro(z) for z in altos])
    # Dos caras cosidas por los cantos: el pespunte va por los lados.
    for mitad, mira in ((range(0, 15), (-1, 0, 0)), (range(14, 29), (1, 0, 0))):
        q = todo[:, list(mitad)]
        pieza.rejilla(q.transpose(1, 0, 2), CORREA, np.linspace(0.05, 0.05 + (b - a) / 0.345, 8)[None], (0.5 - q[0, :, 1] / f["ancho"] * 0.485)[:, None], mira=mira)
    # Por dentro, oscura; y el canto de abajo.
    dentro = np.array([aro(z, -0.0028) for z in altos])
    cuantas = len(pieza.caras)
    pieza.rejilla(dentro, CORDON, 0.5, 0.5)
    pieza.caras[cuantas:] = [c[::-1] for c in pieza.caras[cuantas:]]
    pieza.uv[cuantas * 4:] = [pieza.uv[k + 3 - m] for k in range(cuantas * 4, len(pieza.uv), 4) for m in range(4)]
    # Los dos labios de la abertura.
    for k in (0, -1):
        pieza.rejilla(np.stack((todo[:, k], dentro[:, k]), 1), CORREA, np.linspace(0.05, 0.05 + (b - a) / 0.345, 8)[:, None], 0.5, mira=(0, -1.0, 0))
    # La boca, de metal, con su reborde; y un aro abajo.
    for por in (((a - 0.002, -0.0028), (a - 0.003, 0.0012), (a - 0.0005, 0.0030), (a + 0.0025, 0.0018), (a + 0.0135, 0.0016), (a + 0.0155, 0.0026), (a + 0.0175, 0.0002)), ((b - 0.0045, 0.0001), (b - 0.003, 0.0018), (b + 0.0005, 0.0018), (b + 0.0015, -0.0028))):
        q = np.array([aro(z, m) for z, m in por])
        pieza.rejilla(q, HIERRO, np.linspace(0.05, 0.5, 29)[None], np.linspace(0.1, 0.9, len(por))[:, None])
        for k in (0, -1):
            pieza.rejilla(np.stack((q[:, k], np.broadcast_to(q[[0, -1], k].mean(0), q[:, k].shape)), 1), HIERRO, 0.3, 0.5, mira=(0, -1.0, 0))

    # Lo de fuera, en plano sobre la cara que se ve: una tira que la abraza, con su hebilla, y los remaches de la boca.
    plano = cuero.Pieza()
    medio = a + 0.058
    hebilla(plano, medio, 0.0, 0.034, 0.052, 0.0052, 0.0046, 1)
    for s in (-0.024, 0.0, 0.024):
        remache(plano, a + 0.008, s, 0.0016, 0.0032)
    remache(plano, medio + 0.032, 0.0, 0.0002, 0.0036)
    tira(plano, medio - 0.034, medio + 0.026, 0.0, 0.030, 0.0, TIRILLA, 0.23, 0.0034, 0.006, (True, True))
    base = sum(len(p) for p in pieza.P)
    for p in plano.P:
        curva = f["grueso"] * (1 - 0.35 * np.clip(np.abs(p[:, 1]) / f["ancho"], 0, 1) ** 4)
        pieza.P.append(np.stack((-(curva + p[:, 2]), p[:, 1], p[:, 0]), 1))
    pieza.caras += [[i + base for i in c] for c in plano.caras]
    pieza.uv += plano.uv
    pieza.planas += plano.planas
    h = huesos["funda"]
    sitio = np.concatenate(pieza.P) @ h["giro"].T + h["va"]
    pieza.P = [np.stack((sitio[:, 0], -sitio[:, 2], sitio[:, 1]), 1)]
    o = pieza.objeto("funda")
    o.vertex_groups.new(name="funda").add(list(range(len(sitio))), 1.0, "REPLACE")
    return o


# --- La muñequera --------------------------------------------------------------------------------------------------


def munequera(cuerpo, pelos, huesos):
    muñeca, sube = a_blender(huesos["mano_d"]["va"]), a_blender(huesos["antebrazo_d"]["giro"][:, 1])
    indice = a_blender(huesos["mano_d"]["giro"][:, 2])
    indice -= sube * (indice @ sube)
    indice /= np.linalg.norm(indice)
    dorso = np.cross(sube, indice)
    dorso *= np.sign(-dorso[0] + 0.3 * dorso[2])  # Hacia fuera del cuerpo.
    V = np.array([w.co[:] for w in cuerpo.data.vertices])
    pesos = sastre.pesos_de(cuerpo)
    ante = [k for k, w in pesos.items() if k.startswith("antebrazo") and k.endswith("_d") and w.max() > 0.01]
    suyo = sum(w for k, w in pesos.items() if k.endswith("_d") and k.startswith(("antebrazo", "mano")))
    arbol = BVHTree.FromPolygons([Vector(p) for p in V], [f.vertices[:] for f in cuerpo.data.polygons if suyo[f.vertices[0]] > 0.6])
    # Las hebillas, por fuera y hacia el meñique; de ahí se da la vuelta. El sentido, para que lo de fuera quede fuera.
    x = -0.75 * indice + 0.66 * dorso
    x /= np.linalg.norm(x)
    y = np.cross(sube, x)
    rumbos = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    D = np.cos(rumbos)[:, None] * x + np.sin(rumbos)[:, None] * y
    altos = DESDE + BANDA * np.linspace(-0.03, 1.03, 9)
    radio = np.full((72, 9), np.nan)
    centros = []
    for j, h in enumerate(altos):
        c = muñeca + sube * h
        for _ in range(3):  # El hueso no va por el medio de la carne.
            toca = [arbol.ray_cast(Vector(c + d * 0.09), Vector(-d), 0.09) for d in D]
            P = np.array([t[0][:] for t in toca if t[0]])
            c = P.mean(0) - sube * ((P.mean(0) - muñeca) @ sube - h)
        centros.append(c)
        for i, d in enumerate(D):
            t = arbol.ray_cast(Vector(c + d * 0.09), Vector(-d), 0.09)
            if t[0]:
                radio[i, j] = 0.09 - t[3]
    for r in radio.T:  # Donde nace el pulgar no hay antebrazo: se sigue de un lado al otro.
        mal = np.isnan(r)
        r[mal] = np.interp(rumbos[mal], rumbos[~mal], r[~mal], period=2 * np.pi)
    # Tieso: recto de un canto al otro, por fuera de todo.
    u = np.linspace(0, 1, 9)
    recto = np.stack([np.polyval(np.polyfit(u, r, 1), u) for r in radio])
    recto += np.maximum((radio - recto).max(1), 0)[:, None]
    for _ in range(4):
        recto = np.maximum(recto, 0.5 * recto + 0.25 * (np.roll(recto, 1, 0) + np.roll(recto, -1, 0)))
    recto += 0.0014
    print("ARRUGAS muñequera, radio", recto.min().round(4), recto.max().round(4), "piel", radio.min().round(4), radio.max().round(4))
    P = np.stack([centros[j] + D * recto[:, j:j + 1] for j in range(9)], 1)
    anchos = (np.linspace(-0.03, 1.03, 9) - 0.5) * BANDA
    dobla = Doblez(P, anchos)
    assert (dobla.N[0, 4] @ x) > 0, "la muñequera mira hacia dentro"

    # Va con el antebrazo, girando toda a la vez, y no con la mano; lo que esculpió la celebración, igual pero suavizado.
    l = (V - muñeca) @ sube
    cerca = (suyo > 0.6) & (l > -0.02) & (l < 0.12)
    tabla = np.zeros((72, 9, len(ante)))
    for j, h in enumerate(altos):
        aqui = cerca & (np.abs(l - h) < 0.009)
        w = np.array([pesos[k][aqui].mean() for k in ante])
        tabla[:, j] = w / w.sum()
    dobla.huesos, dobla.campos["pesos"] = ante, tabla
    piel = BVHTree.FromPolygons([Vector(p) for p in V], [f.vertices[:] for f in cuerpo.data.polygons])
    for nombre, d in zip(*camiseta.campos_de(cuerpo.data, "_gesto")):
        dobla.campos[nombre] = dobla.suavizar(camiseta.coger(piel, cuerpo.data, d, dobla.P.reshape(-1, 3)).reshape(72, 9, 3), 0.012)

    pieza, L = cuero.Pieza(), dobla.largo
    tira(pieza, 0.0, L, 0.0, BANDA, -0.0008, MUÑEQUERA, L, 0.0034, 0.006)
    for medio in (-0.0155, 0.0155):
        # Da la vuelta, entra por la hebilla y la punta le asoma un trozo.
        tira(pieza, 0.004, L + 0.052, medio, 0.0235, 0.0024, TIRILLA, 0.23, 0.0026, 0.006, (False, True), lambda t: 0.0030 * suave(L - 0.022, L - 0.002, t))
        hebilla(pieza, L, medio, 0.019, 0.0275, 0.0078, 0.0032, 1)
        pasador(pieza, L + 0.021, medio, 0.025, 0.0075, 0.0070, TIRILLA, 0.0016)
        for t in (L - 0.030, L - 0.042, L + 0.031, L + 0.040):
            agujero(pieza, t, medio, 0.0052 + 0.0030 * float(suave(L - 0.022, L - 0.002, t)), 0.0011)
    o = dobla.objeto(pieza, "munequera")

    # El vello que queda debajo sobra: lo atravesaría.
    for pelo in pelos:
        if "brazos" not in pelo.name:
            continue
        bm = bmesh.new()
        bm.from_mesh(pelo.data)
        fuera = []
        for f in bm.faces:
            q = np.array(f.calc_center_median()) - muñeca
            h = q @ sube
            if DESDE < h < DESDE + BANDA and np.linalg.norm(q - sube * h) < 0.07:
                fuera.append(f)
        bmesh.ops.delete(bm, geom=fuera, context="FACES")
        bm.to_mesh(pelo.data)
        bm.free()
        print("ARRUGAS muñequera, vello que tapa", len(fuera))
    return o


def dibujar(lienzo, azar):
    """El cuero de la muñequera y el de las tiras estrechas: liso, sin pespunte, con el canto gastado."""
    for trozo, ancho_m, largo_m in ((MUÑEQUERA, BANDA, 0.21), (TIRILLA, 0.0245, 0.23)):
        _, _, alto, ancho = trozo
        y = np.mgrid[0:alto, 0:ancho][0].astype(np.float32)
        borde = ancho_m / 2 - np.abs(y / alto - 0.5) * ancho_m
        color, relieve, brillo = cuero.cuero(azar, alto, ancho, alto / ancho_m / 1000, 0.6 * suave(0.0022, 0.0, borde))
        raya = suave(0.0042, 0.0034, borde) * suave(0.0026, 0.0034, borde)
        color = color * (0.92 - 0.35 * raya)[..., None]
        lienzo.poner(trozo, color, relieve - 0.00022 * raya - 0.0005 * suave(0.0012, 0.0, borde), np.clip(brillo - 0.04, 0.25, 0.9), (largo_m / ancho, ancho_m / alto))

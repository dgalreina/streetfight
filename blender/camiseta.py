"""La camiseta del protagonista: de tirantes, de canalé y ajustada, metida por dentro del pantalón. Se corta sobre el cuerpo ya esculpido, se
deja caer con la tela de Blender (sastre.py) y hereda sus huesos y lo que abulta cada músculo, para moverse con la carne. Es una pieza aparte: el
cuerpo sigue entero debajo, y el juego no dibuja la piel que tapa (`_tapa`) mientras la lleva puesta. Ejes de Blender: metros, mira hacia -Y."""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import sastre

VERDE = (0.084, 0.110, 0.119)
BAJO = 0.950
BAJA_SISA = 0.04  # Lo que baja la sisa al celebrar.
RECORTA = 1.000  # Ya caída, se corta aquí, tapada por el cinturón: más larga, al levantar la pierna asomaba por la ingle.
CINTO = 0.997  # De ahí para abajo va por dentro del pantalón: baja recta.
TENSA, DE_LADO, APLASTA = 900, 0.16, 0.009  # Lo estirada que va por el pecho, lo que tira de lado y lo más que mete la carne (metros).
CANALES = 250  # Los que dan la vuelta al pecho.
RIBETE = 0.011
CAIDAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "caidas")

# El borde, de medio lado, medido en la lámina: del medio del escote al tirante y, por la sisa, al costado.
DELANTE = ((0, 1.417), (0.036, 1.418), (0.063, 1.428), (0.085, 1.452), (0.099, 1.486), (0.106, 1.60), (0.150, 1.60), (0.152, 1.50), (0.160, 1.45), (0.178, 1.39), (0.200, 1.335), (0.222, 1.300))
DETRAS = ((0, 1.476), (0.042, 1.479), (0.078, 1.490), (0.101, 1.507), (0.108, 1.60), (0.150, 1.60), (0.150, 1.48), (0.151, 1.42), (0.168, 1.36), (0.195, 1.31), (0.222, 1.290))
COSTADO = ((0.232, 1.285), (0.226, 1.23), (0.226, 1.15), (0.24, 1.05), (0.24, 0.80))


def redondear(p, veces=2):
    p = np.array(p, float)
    for _ in range(veces):
        medio = np.empty((2 * len(p) - 2, 2))
        medio[0::2], medio[1::2] = 0.75 * p[:-1] + 0.25 * p[1:], 0.25 * p[:-1] + 0.75 * p[1:]
        p = np.vstack((p[:1], medio, p[-1:]))
    return p


def contorno(borde):
    medio = redondear((*borde, *COSTADO))
    return np.vstack((medio, medio[::-1] * (-1, 1)))


CONTORNOS = contorno(DELANTE), contorno(DETRAS)


def distancia(borde, x, z):
    """Lo que falta hasta el borde: positivo, dentro."""
    a, b = borde, np.roll(borde, -1, 0)
    d, p = b - a, np.array((x, z))
    t = np.clip(((p - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-12), 0, 1)
    cerca = np.linalg.norm(p - a - d * t[:, None], axis=1).min()
    cruza = (a[:, 1] > z) != (b[:, 1] > z)
    dentro = np.count_nonzero(x < a[cruza, 0] + (z - a[cruza, 1]) * d[cruza, 0] / d[cruza, 1]) % 2
    return cerca if dentro else -cerca


def corte(p):
    """Lo que falta para el escote o la sisa. Por los hombros pasa de un dibujo al otro."""
    atras = float(sastre.suave(-0.03, 0.035, p[1]))
    return sum(k * distancia(c, p[0], p[2]) for k, c in ((1 - atras, CONTORNOS[0]), (atras, CONTORNOS[1])) if k)


def campo(p):
    return min(corte(p), p[2] - CINTO)


def recortar(bm, vale):
    """Deja solo donde `vale(p)` es positivo, con el borde justo en la línea en que vale cero."""
    valor = {w: vale(w.co) for w in bm.verts}
    nuevos = []
    for arista in list(bm.edges):
        p, q = arista.verts
        if (valor[p] > 0) != (valor[q] > 0) and valor[p] != valor[q]:
            _, w = bmesh.utils.edge_split(arista, p, min(max(valor[p] / (valor[p] - valor[q]), 0.02), 0.98))
            valor[w] = 0.0
            nuevos.append(w)
    bmesh.ops.connect_verts(bm, verts=nuevos)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if sum(vale(w.co) for w in f.verts if valor.get(w) != 0.0) < 0], context="FACES")


def mayor(bm):
    """Solo el trozo grande, sin caras rotas: si no, Blender no rehace la malla."""
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.dissolve_degenerate(bm, dist=0.0008, edges=bm.edges[:])
    for _ in range(4):
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(len(e.link_faces) > 2 for e in f.edges)], context="FACES")
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(sum(e.is_boundary for e in w.link_edges) > 2 for w in f.verts)], context="FACES")
    trozos, vistos = [], set()
    for f in bm.faces:
        if f in vistos:
            continue
        isla, cola = [], [f]
        vistos.add(f)
        while cola:
            g = cola.pop()
            isla.append(g)
            for h in (h for e in g.edges for h in e.link_faces if h not in vistos):
                vistos.add(h)
                cola.append(h)
        trozos.append(isla)
    trozos.sort(key=len)
    bmesh.ops.delete(bm, geom=[f for i in trozos[:-1] for f in i], context="FACES")
    bmesh.ops.delete(bm, geom=[w for w in bm.verts if not w.link_faces], context="VERTS")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


def arbol_de(malla, P=None):
    P = np.array([w.co[:] for w in malla.vertices]) if P is None else P
    return BVHTree.FromPolygons([Vector(p) for p in P], [f.vertices[:] for f in malla.polygons])


def cortar(cuerpo, caras):
    """El trozo de cuerpo, tirante por encima de los huecos, separado de la piel y con la malla rehecha en cuadros iguales."""
    piel = arbol_de(cuerpo.data)
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if campo(f.calc_center_median()) < -0.02], context="FACES")
    for _ in range(60):
        bmesh.ops.smooth_vert(bm, verts=[w for w in bm.verts if not w.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        # Salva los huecos en vez de meterse en ellos.
        bm.normal_update()
    for _ in range(3):
        for w in bm.verts:
            pie, normal, _, _ = piel.find_nearest(w.co)
            falta = 0.0035 - (w.co - pie).dot(normal)
            if falta > 0:
                w.co += normal * falta
    recortar(bm, campo)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0011)
    mayor(bm)
    borde = [e for e in bm.edges if e.is_boundary and max(w.co.z for w in e.verts) < CINTO + 0.03]
    for z in np.linspace(CINTO, BAJO, 7)[1:]:
        nuevo = bmesh.ops.extrude_edge_only(bm, edges=borde)["geom"]
        for w in (w for w in nuevo if isinstance(w, bmesh.types.BMVert)):
            w.co.z = z
        borde = [e for e in nuevo if isinstance(e, bmesh.types.BMEdge)]
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    malla = bpy.data.meshes.new("camiseta")
    bm.to_mesh(malla)
    bm.free()
    objeto = bpy.data.objects.new("camiseta", malla)
    bpy.context.scene.collection.objects.link(objeto)
    antes = len(malla.polygons)
    bpy.ops.object.select_all(action="DESELECT")
    objeto.select_set(True)
    bpy.context.view_layer.objects.active = objeto
    bpy.ops.object.quadriflow_remesh(use_mesh_symmetry=False, use_preserve_boundary=True, use_preserve_sharp=False, mode="FACES", target_faces=caras, seed=1)
    if len(objeto.data.polygons) == antes:
        raise RuntimeError("No se ha podido rehacer la malla de la camiseta")
    bm = bmesh.new()
    bm.from_mesh(objeto.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=16)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(objeto.data)
    bm.free()
    P = sastre.limar(objeto.data, np.array([w.co[:] for w in objeto.data.vertices]))
    F = np.array([(*f.vertices, -1)[:4] for f in objeto.data.polygons], np.int32)
    bpy.data.objects.remove(objeto, do_unlink=True)
    return P, F


def coger(arbol, malla, tabla, P):
    """De cada punto, lo que vale `tabla` en el sitio más cercano de esa malla."""
    V, sale = np.array([w.co[:] for w in malla.vertices]), np.zeros((len(P), tabla.shape[1]))
    caras = [f.vertices[:] for f in malla.polygons]
    for i, p in enumerate(P):
        q, _, f, _ = arbol.find_nearest(Vector(p))
        c = list(caras[f])
        w = 1 / (np.linalg.norm(V[c] - np.array(q), axis=1) + 1e-5)
        sale[i] = (tabla[c] * (w / w.sum())[:, None]).sum(0)
    return sale


def campos_de(malla, empieza):
    nombres = sorted((a.name for a in malla.attributes if a.name.startswith(empieza)), key=lambda n: int(n[len(empieza):]))
    sale = []
    for n in nombres:
        d = np.empty(len(malla.vertices) * 3)
        malla.attributes[n].data.foreach_get("vector", d)
        sale.append(d.reshape(-1, 3))
    return nombres, sale


def leer_campo(malla, nombre):
    d = np.empty(len(malla.vertices) * 3)
    malla.attributes[nombre].data.foreach_get("vector", d)
    return d.reshape(-1, 3)


def poner_campo(malla, nombre, d):
    malla.attributes.new(nombre, "FLOAT_VECTOR", "POINT").data.foreach_set("vector", d.astype(np.float32).ravel())


# Los pliegues de la lámina: hacia dónde (grados desde el frente, a su izquierda), altura, lo que sube al alejarse del medio, a cuánto llega y cuánto sale.
PLIEGUES = (
    (-62, 1.255, 0.10, 34, 2.6), (-70, 1.205, -0.16, 30, 2.4), (-58, 1.150, 0.12, 36, 2.8), (-66, 1.112, -0.05, 40, 3.4), (-52, 1.072, 0.07, 44, 3.6), (-74, 1.040, -0.04, 46, 4.0),
    (66, 1.245, 0.14, 32, 2.4), (60, 1.180, -0.10, 30, 2.4), (70, 1.128, 0.08, 38, 3.2), (56, 1.088, -0.06, 42, 3.4), (68, 1.050, 0.05, 48, 4.0),
    (4, 1.036, 0.02, 60, 2.6), (-12, 1.092, 0.05, 40, 1.6), (18, 1.062, -0.04, 38, 1.8),
    (-128, 1.170, -0.10, 34, 2.4), (-136, 1.118, 0.06, 40, 3.2), (-122, 1.074, -0.05, 46, 3.8), (-140, 1.038, 0.03, 50, 4.0),
    (126, 1.158, 0.10, 34, 2.4), (138, 1.104, -0.06, 42, 3.2), (124, 1.062, 0.05, 46, 3.8), (142, 1.030, 0.0, 46, 3.4), (180, 1.084, 0.0, 30, 1.8),
)


def plegar(paño, P):
    """Lo que sobresale cada punto por esos pliegues: el lomo redondo y, debajo, el valle más estrecho."""
    A = np.degrees(np.arctan2(P[:, 0], -(P[:, 1] - 0.02)))
    alto = np.zeros(len(P))
    for hacia, z, sube, largo, sale in PLIEGUES:
        d = (A - hacia + 180) % 360 - 180
        medio = 1.30 - (1.30 - z) * 0.87 + sube * np.radians(d) * 0.17 + 0.006 * np.cos(np.radians(d * 4 + hacia))
        q = (P[:, 2] - medio) / 0.0095
        alto += 0.00125 * sale * (np.exp(-(q ** 2)) - 0.75 * np.exp(-(((q + 1.75) / 0.8) ** 2))) * np.clip(np.cos(np.radians(np.clip(d / largo, -1, 1) * 90)), 0, 1) ** 1.3
    paño.data.vertices.foreach_set("co", P.astype(np.float32).ravel())
    paño.data.update()
    normal = np.array([n.vector[:] for n in paño.data.vertex_normals])
    return normal * (alto * sastre.suave(CINTO, CINTO + 0.02, P[:, 2]))[:, None]


def ribetes(paño, P):
    """Una tira de punto doblado por el escote y las sisas, un poco más gruesa que la tela."""
    malla = paño.data
    veces = {}
    for f in malla.polygons:
        for k in f.edge_keys:
            veces[k] = veces.get(k, 0) + 1
    sigue = {}
    for a, b in (k for k, n in veces.items() if n == 1):
        sigue.setdefault(a, []).append(b)
        sigue.setdefault(b, []).append(a)
    arbol, puntos, caras, uv = arbol_de(malla, P), [], [], []
    vistos = set()
    for sale in sigue:
        if sale in vistos:
            continue
        aro = [sale]
        vistos.add(sale)
        while True:
            otro = next((q for q in sigue[aro[-1]] if q not in vistos), None)
            if otro is None:
                break
            vistos.add(otro)
            aro.append(otro)
        L = P[aro]
        if len(aro) < 20 or L[:, 2].mean() < 1.1:
            continue
        # Puntos iguales a lo largo.
        cerrado = np.vstack((L, L[:1]))
        s = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(cerrado, axis=0), axis=1))))
        n = round(s[-1] / 0.007)
        t = np.linspace(0, s[-1], n, endpoint=False)
        L = np.stack([np.interp(t, s, cerrado[:, k]) for k in range(3)], 1)
        for _ in range(4):
            L = 0.5 * L + 0.25 * (np.roll(L, 1, 0) + np.roll(L, -1, 0))
        tira = np.roll(L, -1, 0) - np.roll(L, 1, 0)
        N = np.array([arbol.find_nearest(Vector(p))[1][:] for p in L])
        for _ in range(3):
            N = 0.5 * N + 0.25 * (np.roll(N, 1, 0) + np.roll(N, -1, 0))
        dentro = np.cross(N, tira)
        dentro /= np.linalg.norm(dentro, axis=1, keepdims=True)
        dentro *= np.sign(np.mean([corte(p) for p in L + dentro * 0.01]) - np.mean([corte(p) for p in L - dentro * 0.01]))
        base = len(puntos)
        filas = ((0.004, -0.0022), (-0.0006, -0.0012), (-0.0008, 0.0010), (0.0015, 0.0021), (RIBETE * 0.55, 0.0024), (RIBETE - 0.001, 0.0019), (RIBETE, -0.0006))
        for mete, sube in filas:
            for p, d, m in zip(L, dentro, N):
                q, normal, _, _ = arbol.find_nearest(Vector(p + d * max(mete, 0)))
                puntos.append(np.array(q) + d * min(mete, 0) + (0.5 * np.array(normal) + 0.5 * m) * sube)
        gira = np.dot(np.cross(tira[0], dentro[0]), N[0]) > 0
        for i in range(len(filas) - 1):
            for j in range(n):
                c = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                c = c if gira else c[::-1]
                caras.append([base + a * n + b % n for a, b in c])
                uv += [(0.05 + 0.19 * a / (len(filas) - 1), b * 0.007 / 0.08) for a, b in c]
    tira = sastre.malla_de("ribete", puntos, caras)
    tira.data.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uv, np.float32).ravel())
    return tira


def dibujo_canale(color):
    """Punto de canalé: diez canales de lado a lado y ocho centímetros de alto. Se repite."""
    azar = np.random.default_rng(3)
    n, m, pasadas = 1024, 10, 64
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    c = (x * m) % 1 - 0.5
    lomo = sastre.suave(0.46, 0.25, np.abs(c))
    # Las mallas de punto: uves, dos columnas en cada lomo.
    k = (c / 0.62 * 2) % 1 - 0.5
    malla = 0.5 + 0.5 * np.sin(((y * pasadas + np.abs(k) * 1.1) % 1) * 2 * math.pi)
    alto = lomo * (0.80 + 0.20 * malla * np.clip(np.cos(k * math.pi), 0, 1) ** 0.5)
    veta = np.repeat(np.repeat(azar.normal(0, 1, (pasadas, m * 4)), n // pasadas, 0), n // (m * 4) + 1, 1)[:, :n]
    tono = 0.64 + 0.42 * alto + 0.035 * veta + azar.normal(0, 0.05, (n, n))
    rgb = np.array(color)[None, None] * tono[..., None]
    # Pelillos claros, de algodón lavado.
    rgb += np.clip(azar.normal(-1.75, 1, (n, n)), 0, None)[..., None] * np.array((0.020, 0.027, 0.026))
    gy, gx = (np.roll(alto, -1, 0) - np.roll(alto, 1, 0)) / 2, (np.roll(alto, -1, 1) - np.roll(alto, 1, 1)) / 2
    normal = np.dstack((-gx * 9, gy * 6, np.ones_like(gx)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    return np.clip(rgb, 0, 1).astype(np.float32), (normal * 0.5 + 0.5).astype(np.float32)


def poner_uv(paño, P):
    """Los canales bajan derechos: los mismos a cualquier altura, más juntos en la cintura. De la axila para arriba, según lo que se apartan del medio."""
    malla, medio = paño.data, 0.02
    A = np.arctan2(P[:, 0], -(P[:, 1] - medio))
    marcas = np.linspace(-math.pi, math.pi, 181)

    def vuelta(z):
        """Cuánto se lleva recorrido del contorno, a esa altura, en cada ángulo."""
        m = np.abs(P[:, 2] - z) < 0.012
        o = np.argsort(A[m])
        a, q = A[m][o], P[m][o]
        r = np.interp(marcas, a, np.hypot(q[:, 0], q[:, 1] - medio), period=2 * math.pi)
        for _ in range(3):
            r[:-1] = (np.roll(r[:-1], 1) + 2 * r[:-1] + np.roll(r[:-1], -1)) / 4
        r[-1] = r[0]
        C = np.stack((r * np.sin(marcas), -r * np.cos(marcas)), 1)
        s = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))))
        s = s / s[-1]
        return C, 0.5 * (s + 1 - s[::-1])

    alturas = np.linspace(CINTO + 0.012, 1.265, 20)
    tabla = np.stack([vuelta(z)[1] for z in alturas])
    C, s = vuelta(1.265)
    delante, detras = np.abs(marcas) <= math.pi / 2, np.abs(marcas) >= math.pi / 2
    capa, suyo = malla.uv_layers.new(name="UVMap"), np.full(len(P), np.nan)
    for f in malla.polygons:
        centro = P[list(f.vertices)].mean(0)
        por_delante = centro[1] < (medio if centro[2] < 1.4 else 0.0)
        for i, l in zip(f.vertices, f.loop_indices):
            x, y, z = P[i]
            fila = np.clip((z - alturas[0]) / (alturas[1] - alturas[0]), 0, 18.999)
            k = int(fila)
            u = float(np.interp(A[i], marcas, tabla[k] * (1 - fila + k) + tabla[k + 1] * (fila - k)))
            cruza = not por_delante and x * centro[0] < 0
            if cruza:  # Por el medio de la espalda se da la vuelta: el dibujo se repite y sigue sin corte.
                u += math.copysign(1, centro[0])
            arriba = float(sastre.suave(1.265, 1.36, z))
            if arriba:
                if por_delante:
                    recto = np.interp(x, np.maximum.accumulate(C[delante, 0]), s[delante])
                else:
                    lado = (marcas >= math.pi / 2) if centro[0] > 0 else (marcas <= -math.pi / 2)
                    xs, ss = C[lado, 0], s[lado]
                    o = np.argsort(xs)
                    recto = np.interp(-x if cruza else x, xs[o], ss[o])
                    if cruza:
                        recto = (2 if centro[0] > 0 else 0) - recto
                u = u * (1 - arriba) + recto * arriba
            capa.data[l].uv = (u * CANALES / 10, z / 0.08)
            suyo[i] = u
    # Bajo la axila se juntan las dos maneras de contar y los canales se ondulan: allí se reparten por igual entre los de alrededor.
    zona = (np.abs(P[:, 0]) > 0.115) & (P[:, 2] > 1.19) & (P[:, 2] < 1.43)
    e = np.array([a.vertices[:] for a in malla.edges])
    e = e[(P[e, 2] < 1.45).all(1)]
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(P)), 1)
    suyo = np.nan_to_num(suyo)
    for _ in range(400):
        media = (np.bincount(e[:, 0], suyo[e[:, 1]], len(P)) + np.bincount(e[:, 1], suyo[e[:, 0]], len(P))) / cuantos
        suyo = np.where(zona, media, suyo)
    ancha = (np.abs(P[:, 0]) > 0.055) & (P[:, 2] > 1.17) & (P[:, 2] < 1.43)
    ancha &= (P[:, 1] < 0.02) | zona  # Por la espalda, el corte del medio no se toca.
    for _ in range(60):
        media = (np.bincount(e[:, 0], suyo[e[:, 1]], len(P)) + np.bincount(e[:, 1], suyo[e[:, 0]], len(P))) / cuantos
        suyo = np.where(ancha, media, suyo)
    zona |= ancha
    for f in malla.polygons:
        for i, l in zip(f.vertices, f.loop_indices):
            if zona[i]:
                capa.data[l].uv = (suyo[i] * CANALES / 10, P[i][2] / 0.08)


def soltar_del_brazo(pesos):
    """Los mismos pesos, pero lo que llevaba el brazo pasa al pecho."""
    de_brazo = lambda k: k.startswith(("brazo", "antebrazo", "mano", "dedo"))
    nuevos = {k: w for k, w in pesos.items() if not de_brazo(k)}
    brazo = sum((w for k, w in pesos.items() if de_brazo(k)), np.zeros(len(pesos["pecho"])))
    nuevos["pecho"] = nuevos["pecho"] + brazo
    return nuevos, brazo


def mover(P, pesos, sisas, postura):
    """Dónde pone el juego cada punto en esa postura, y la matriz con que lo hace."""
    fila = {str(k): i for i, k in enumerate(sisas["nombres"])}
    M = sum(w[:, None, None] * sisas[postura + "_huesos"][fila[k]].astype(float) for k, w in pesos.items())
    M = M / M[:, 3:, 3:]
    return np.einsum("nij,nj->ni", M[:, :3, :3], P) + M[:, :3, 3], M[:, :3, :3]


def sisa_quieta(paño, reposo, d, sitio, sisas, caras):
    """Celebrando, la sisa del brazo en alto se queda donde estaba, con su arco: es la piel la que sube y asoma. Cada punto del costado conserva su
    altura y su rumbo en las costillas, y solo sale lo que pida la carne que tiene ahora detrás."""
    _, X, R, vuelve = sitio
    salto, G = mover(np.zeros((1, 3)), {"pecho": np.ones(1)}, sisas, "gloria")
    G, medio = G[0], np.array((0.0, 0.02))
    al_pecho = lambda p: (p - salto[0]) @ np.linalg.inv(G).T
    carne = BVHTree.FromPolygons([Vector(p) for p in al_pecho(sisas["gloria"].astype(float))], caras)
    ahora = al_pecho(X + np.einsum("nij,nj->ni", R, d))
    parte = sastre.suave(-0.075, -0.135, reposo[:, 0]) * sastre.suave(1.10, 1.21, reposo[:, 2]) * sastre.suave(1.47, 1.38, reposo[:, 2])
    quiere = reposo.copy()
    quiere[:, 2] -= BAJA_SISA * parte
    u = reposo[:, :2] - medio
    radio = np.linalg.norm(u, axis=1)
    u = u / np.maximum(radio, 1e-6)[:, None]
    for i in np.nonzero(parte > 0)[0]:
        toca = carne.ray_cast(Vector((*(medio + u[i] * 0.42), quiere[i, 2])), Vector((*-u[i], 0)), 0.42)
        if toca[0]:
            radio[i] = 0.42 - toca[3] + 0.006
    radio = sastre.difuminar(paño.data, np.stack([radio] * 3, 1), 6)[:, 0]
    quiere[:, :2] = medio + u * radio[:, None]
    parte = sastre.difuminar(paño.data, np.stack([parte] * 3, 1), 6)
    nuevo = ahora * (1 - parte) + quiere * parte
    # El hombro, al subir, se comía el borde del tirante: la tela le pasa por delante.
    toda = BVHTree.FromPolygons([Vector(p) for p in al_pecho(sisas["gloria"].astype(float))], [tuple(int(i) for i in f) for f in sisas["caras"]])
    tirante = sastre.suave(-0.045, -0.07, reposo[:, 0]) * sastre.suave(1.31, 1.36, reposo[:, 2]) * sastre.suave(1.53, 1.49, reposo[:, 2]) * (reposo[:, 1] < 0.0)
    for _ in range(3):
        sale = np.zeros_like(nuevo)
        for i in np.nonzero(tirante > 0)[0]:
            toca = toda.ray_cast(Vector((nuevo[i, 0], nuevo[i, 1] - 0.05, nuevo[i, 2])), Vector((0, 1, 0)), 0.055)
            if toca[0]:
                sale[i, 1] = -(0.055 - toca[3]) * tirante[i]
        nuevo += np.minimum(sale, 1.2 * sastre.difuminar(paño.data, sale, 4))
    nuevo = nuevo @ G.T + salto[0]
    print("ARRUGAS sisa, baja", f"{(ahora[:, 2] - quiere[:, 2])[parte[:, 0] > 0.8].max() * 100:.1f} cm")
    return np.einsum("nij,nj->ni", vuelve, nuevo - X)


def apartarse(paño, reposo, pesos, sisas, posturas, baja=None):
    """Con el brazo levantado: en el pecho y los tirantes la tela sigue a la carne; en la sisa y el costado se queda con las costillas y, si la
    carne sale, la aparta. `posturas`: de cada una, lo que mueven a la carne los músculos. `baja`: lo que resbala la tela por la carne, pecho abajo. Devuelve lo que hay que sumar en reposo."""
    # Solo la carne que va debajo: si cuenta un brazo que pasa por delante, la tela se abomba para rodearlo.
    debajo = np.array([p[2] > 0.98 and corte(p) > -0.035 for p in sisas["reposo"]])
    caras = [tuple(int(i) for i in f) for f in sisas["caras"][debajo[sisas["caras"]].all(1)]]
    sueltos, brazo = soltar_del_brazo(pesos)
    suelta = np.stack([sastre.suave(0.02, 0.22, brazo) * sastre.suave(1.49, 1.43, reposo[:, 2])] * 3, 1)
    suelta = np.maximum(suelta, sastre.difuminar(paño.data, suelta, 4))
    A, b, sitios = 0, 0, []
    for k, musculos in posturas.items():
        X, R = mover(reposo, pesos, sisas, k)
        va = mover(reposo + musculos, pesos, sisas, k)[0] * (1 - suelta) + mover(reposo, sueltos, sisas, k)[0] * suelta
        if baja is not None:
            va = va + baja[:, None] * (mover(np.zeros((1, 3)), {"pecho": np.ones(1)}, sisas, k)[1][0] @ np.array((0, -1.0, 0)))
        T = np.swapaxes(R, 1, 2)
        A, b = A + T @ R, b + np.einsum("nij,nj->ni", T, va - X)
        sitios.append((BVHTree.FromPolygons([Vector(p) for p in sisas[k].astype(float)], caras), X, R, np.linalg.inv(R)))
    d = np.linalg.solve(A, b[..., None])[..., 0]
    cuales = np.nonzero(reposo[:, 2] > 1.12)[0]
    for vuelta in range(7):
        if vuelta in (2, 4):  # Sin picos en los tirantes.
            d = sastre.difuminar(paño.data, d, 6 if baja is None else 24)
        for arbol, X, R, vuelve in sitios:
            sale = np.zeros_like(d)
            for i in cuales:
                p = Vector(X[i] + R[i] @ d[i])
                pie, normal, _, lejos = arbol.find_nearest(p)
                falta = 0.004 - (p - pie).dot(normal)
                # Lo que cae fuera del borde de la carne no está dentro de ella, aunque el signo lo parezca.
                if falta < -0.008 and baja is not None and baja[i] > 0.002 and vuelta < 4 and lejos < 0.12:  # Al resbalar se queda en el aire: vuelve a la carne.
                    sale[i] = vuelve[i] @ np.array(pie - p) * (1 + 0.012 / falta)
                if falta > 0 and lejos < 0.09 and (lejos < 0.004 or abs((p - pie).dot(normal)) > 0.7 * lejos):
                    sale[i] = vuelve[i] @ np.array(normal) * (falta if vuelta < 6 else min(falta, 0.005))
            # Se aparta con lo de alrededor, sin picos; al final, justo lo que falte.
            d += sale if vuelta > 5 else np.where(np.abs(ancha := 1.2 * sastre.difuminar(paño.data, sale, 3)) > np.abs(sale), ancha, sale)
    # El borde, sin ondas: sigue a la carne solo a grandes rasgos.
    borde = np.array([float(sastre.suave(0.035, 0.008, corte(p))) for p in reposo])[:, None]
    borde = borde * sastre.suave(1.50, 1.44, reposo[:, 2])[:, None]
    d = d * (1 - borde) + sastre.difuminar(paño.data, d, 14) * borde
    if baja is None:
        return d
    # Al resbalar, el costado se abre en pico: se recoge hacia la carne, y lo de alrededor con él.
    costado = sastre.suave(0.10, 0.15, np.abs(reposo[:, 0])) * sastre.suave(1.12, 1.20, reposo[:, 2]) * sastre.suave(1.46, 1.40, reposo[:, 2])
    for _ in range(5):
        arbol, X, R, vuelve = sitios[0]
        sale = np.zeros_like(d)
        for i in np.nonzero(costado > 0)[0]:
            p = Vector(X[i] + R[i] @ d[i])
            pie, normal, _, lejos = arbol.find_nearest(p)
            sobra = lejos - 0.005 if (p - pie).dot(normal) > 0 else -lejos - 0.005
            if abs(sobra) < 0.08:
                sale[i] = vuelve[i] @ (np.array(pie - p) / max(lejos, 1e-6) * abs(sobra) if abs(lejos) > 0.006 else np.array(normal) * -sobra) * costado[i]
        d = d + sastre.difuminar(paño.data, sale, 5)
    return sisa_quieta(paño, reposo, d, sitios[0], sisas, caras)


def tensar(paño, P):
    """La tela va tensa por delante, de un pectoral al otro y de ahí a la barriga, como en la lámina: aplasta la carne en vez de meterse en cada hueco.
    Junto al escote y la sisa sigue a la piel, que ahí se ve. Devuelve lo que se mueve cada punto (solo de fondo)."""
    borde = np.array([float(sastre.suave(0.018, 0.075, corte(p))) for p in P])
    zona = borde * sastre.suave(1.04, 1.14, P[:, 2]) * sastre.suave(0.02, -0.03, P[:, 1])
    # Tira sobre todo de arriba abajo; de lado, poco, o se metería hacia dentro como una faja.
    e = np.array([a.vertices[:] for a in paño.data.edges])
    va = P[e[:, 1]] - P[e[:, 0]]
    tira = va[:, 2] ** 2 / (va ** 2).sum(1) + DE_LADO
    suma = np.bincount(e[:, 0], tira, len(P)) + np.bincount(e[:, 1], tira, len(P))
    fondo = P[:, 1].copy()
    for _ in range(TENSA):
        media = (np.bincount(e[:, 0], tira * fondo[e[:, 1]], len(P)) + np.bincount(e[:, 1], tira * fondo[e[:, 0]], len(P))) / suma
        fondo = np.minimum(fondo + 0.6 * zona * (media - fondo), P[:, 1] + APLASTA)
    mueve = np.zeros_like(P)
    mueve[:, 1] = fondo - P[:, 1]
    return sastre.difuminar(paño.data, mueve, 3)


def soltar_carne(cuerpo, pelos, gestos_de):
    """Los brazos tiran menos del pecho y del costado: al abrirlos, el tronco se ensanchaba hasta 13 cm y parecía un globo. La postura de victoria,
    esculpida con el reparto de antes, se corrige para que quede en el mismo sitio. Devuelve lo de sisas.npz con el reparto nuevo."""
    q = dict(np.load(os.path.join(os.path.dirname(CAIDAS), "cuerpo", "sisas.npz")))
    a_blender = lambda d: np.stack((d[:, 0], -d[:, 2], d[:, 1]), 1).astype(float)
    al_juego = lambda d: np.stack((d[:, 0], d[:, 2], -d[:, 1]), 1)
    antes, despues, arbol = None, None, None
    for o in (cuerpo, *pelos):
        malla = o.data
        P, viejos = np.array([w.co[:] for w in malla.vertices]), sastre.pesos_de(o)
        if o is cuerpo:
            cuanto = 0.9 * sastre.suave(1.45, 1.33, P[:, 2]) * sastre.suave(0.245, 0.165, np.abs(P[:, 0])) * (P[:, 2] > 1.0) * np.clip(viejos["pecho"] / 0.12, 0, 1)
            cuanto = sastre.difuminar(malla, np.stack([cuanto] * 3, 1), 16)
            piel, de_piel = arbol_de(malla), cuanto
        else:
            cuanto = coger(piel, cuerpo.data, de_piel, P)
        cuanto = cuanto[:, 0] * np.clip(viejos["pecho"] / 0.03, 0, 1)
        nuevos = {k: w * (1 - cuanto) if k.startswith(("brazo", "hombro")) else w.copy() for k, w in viejos.items()}
        nuevos["pecho"] += sum(viejos.values()) - sum(nuevos.values())
        for k, w in nuevos.items():
            for i in np.nonzero(np.abs(w - viejos[k]) > 1e-6)[0]:
                o.vertex_groups[k].add([int(i)], float(w[i]), "REPLACE")
        gestos = gestos_de(o)
        suyas = [k for k in ("victoria_i", "victoria") if k in gestos]
        campos = {k: malla.attributes[f"_gesto{gestos.index(k) + 1}"] for k in suyas}
        leer = lambda a: (a.data.foreach_get("vector", v := np.empty(len(P) * 3)), v.reshape(-1, 3))[1]
        D = sum(a_blender(leer(a)) for a in campos.values())
        (X, R), (Y, T) = mover(P + D, viejos, q, "gloria"), mover(P, nuevos, q, "gloria")
        falta = np.linalg.solve(T, (X - Y)[..., None])[..., 0] - D
        for k, a in campos.items():
            parte = 1 if len(campos) == 1 else sastre.suave(-0.03, 0.03, P[:, 0] * (1 if k == "victoria_i" else -1))[:, None]
            a.data.foreach_set("vector", (leer(a) + al_juego(falta * parte)).astype(np.float32).ravel())
        print("ARRUGAS suelta", o.name, f"{np.linalg.norm(falta, axis=1).max() * 1000:.0f} mm")
        if o is cuerpo:
            N, luz = np.array([n.vector[:] for n in malla.vertex_normals]), a_blender(leer(malla.attributes["_luz"]))
            con = (np.linalg.norm(luz, axis=1) > 0) & (cuanto > 0)
            gira = np.einsum("nji,njk,nk->ni", T, R, N + luz)
            gira /= np.maximum(np.linalg.norm(gira, axis=1, keepdims=True), 1e-9)
            malla.attributes["_luz"].data.foreach_set("vector", al_juego(np.where(con[:, None], gira - N, luz)).astype(np.float32).ravel())
            arbol = KDTree(len(P))
            for i, p in enumerate(P):
                arbol.insert(p, i)
            arbol.balance()
            antes, despues = viejos, nuevos
    cual = np.array([arbol.find(Vector(p.astype(float)))[1] for p in q["reposo"]])
    for k in ("alzado", "delante"):
        X, R = mover(np.zeros_like(q["reposo"], float), {n: w[cual] for n, w in antes.items()}, q, k)
        Y, T = mover(np.linalg.solve(R, (q[k] - X)[..., None])[..., 0], {n: w[cual] for n, w in despues.items()}, q, k)
        q[k] = Y.astype(np.float32)
    # Con el brazo echado atrás, que no está sacado del juego: solo se guardan los huesos. El derecho y, como en un espejo, el izquierdo.
    espejo = np.diag((-1.0, 1, 1, 1))
    del_otro = [list(q["nombres"]).index({"_i": n[:-2] + "_d", "_d": n[:-2] + "_i"}.get(n[-2:], n)) for n in map(str, q["nombres"])]
    q["atras_i_huesos"] = (espejo @ q["atras_huesos"].astype(float) @ espejo)[del_otro]
    axilas = sum(a_blender(leer_campo(cuerpo.data, f"_gesto{gestos_de(cuerpo).index(k) + 1}")) for k in ("axila_i", "axila_d"))
    for k in ("atras", "atras_i"):
        q[k] = mover(q["reposo"].astype(float) + axilas[cual], {n: w[cual] for n, w in despues.items()}, q, k)[0].astype(np.float32)
    return q


def hacer(cuerpo, pelos, huesos, trozo, repetir=(), gestos_de=None):
    os.makedirs(CAIDAS, exist_ok=True)
    sisas = soltar_carne(cuerpo, pelos, gestos_de)
    ruta = os.path.join(CAIDAS, "camiseta-cuadros.npz")
    if "camiseta" in repetir or not os.path.exists(ruta):
        P, F = cortar(cuerpo, 8200)
        np.savez_compressed(ruta, puntos=P.astype(np.float32), caras=F)
    guardado = np.load(ruta)
    P, F = guardado["puntos"].astype(float), guardado["caras"]
    paño = sastre.malla_de("camiseta", P, [[i for i in f if i >= 0] for f in F])
    print("CUADROS camiseta", len(F), flush=True)

    # La tela: justa de ancho y con algo de largo de sobra, que se amontona encima de la cintura.
    X = {k: a for k, a in sastre.POSTURAS_TORSO.items() if k != "brazos"}  # Con los brazos en alto, basta con seguir a la piel.
    tela = P.copy()
    tela[:, 2] = 1.30 + (P[:, 2] - 1.30) * np.where(P[:, 2] < 1.30, 1.05, 1)
    ancho = 1 + 0.0 * sastre.suave(1.24, 1.1, P[:, 2])
    tela[:, :2] *= ancho[:, None]
    fijo = np.maximum(sastre.suave(CINTO + 0.012, CINTO, P[:, 2]), 0.75 * np.array([float(sastre.suave(0.02, 0.0, corte(p))) for p in P]))
    mats = lambda *a: sastre.matrices_torso(huesos, *a)
    rodaje = [((0, 0, 0), 10, None), ((18, 25, 0), 2, None), ((-18, 0, 20), 2, None), ((0, 0, 0), 22, "pie"), (X["giro_i"], 12, "giro_i"), ((0, 0, 0), 2, None), (X["giro_d"], 12, "giro_d"), ((0, 0, 0), 2, None),
              (X["delante"], 12, "delante"), (X["detras"], 12, "detras")]

    def caer():
        tronco = trozo(cuerpo, lambda p: 0.88 < p.z < 1.56 and abs(p.x) < 0.36)
        ligero = tronco.modifiers.new("ligero", "DECIMATE")
        ligero.ratio = 0.22
        with bpy.context.temp_override(object=tronco, active_object=tronco):
            bpy.ops.object.modifier_apply(modifier="ligero")
        r = sastre.ensayar(paño, tela, fijo, (tronco,), rodaje, mats, sigue=sastre.heredar_pesos(paño, P, cuerpo, 4), bending_stiffness=0.25, mass=0.22, quality=6)
        bpy.data.objects.remove(tronco, do_unlink=True)
        return r

    ruta = os.path.join(CAIDAS, "camiseta.npz")
    if "camiseta" in repetir or not os.path.exists(ruta):
        np.savez_compressed(ruta, **{k: np.round(p * 20000).astype(np.int16) for k, p in caer().items()})
    caidas = {k: p.astype(float) / 20000 for k, p in np.load(ruta).items()}
    caidas = {k: sastre.limar(paño.data, sastre.alisar(paño.data, p, 3)) for k, p in caidas.items()}
    pliegues = plegar(paño, caidas["pie"])
    caidas = {k: p + pliegues for k, p in caidas.items()}
    # Los tirantes, apoyados en el hombro: la tela tiesa se queda en el aire y se le levantan las puntas.
    hombros, apoya = arbol_de(cuerpo.data), np.zeros_like(P)
    for i, p in enumerate(caidas["pie"]):
        if p[2] > 1.44:
            pie, normal, _, _ = hombros.find_nearest(Vector(p))
            sobra = (Vector(p) - pie).dot(normal) - 0.0025
            if sobra > 0:
                apoya[i] = -sobra * float(sastre.suave(1.44, 1.50, p[2])) * np.array(normal)
    apoya = sastre.difuminar(paño.data, apoya, 1)
    print("ARRUGAS tirantes, bajan", np.linalg.norm(apoya, axis=1).max().round(4))
    caidas = {k: p + apoya for k, p in caidas.items()}
    natural = caidas["pie"]
    tensa = tensar(paño, natural)
    print("ARRUGAS tensa", f"{tensa[:, 1].min() * 1000:.0f} {tensa[:, 1].max() * 1000:.0f} mm")
    caidas = {k: p + tensa for k, p in caidas.items()}
    reposo = caidas["pie"]
    paño.vertex_groups.clear()
    pesos = sastre.heredar_pesos(paño, reposo, cuerpo, 4)
    sastre.apuntar(paño, reposo, caidas, pesos, mats, X, 0.6 * sastre.suave(CINTO + 0.03, CINTO, reposo[:, 2]), sastre.suave(CINTO + 0.02, CINTO, reposo[:, 2]))
    piel = arbol_de(cuerpo.data)
    nombres, gestos = campos_de(cuerpo.data, "_gesto")
    # Lo que mueve cada músculo a la carne de debajo; con los brazos en alto, según la carne sacada del juego (sisas.npz).
    carne = {int(n[len("_gesto"):]): sastre.difuminar(paño.data, coger(piel, cuerpo.data, d, reposo), 2) for n, d in zip(nombres, gestos)}
    q = sisas
    de_blender = lambda p: np.stack((p[:, 0], -p[:, 2], p[:, 1]), 1).astype(float)
    alza = de_blender(carne[12] + carne[13])
    # En la celebración el escote y la sisa del brazo en alto quedan más bajos, como en la lámina.
    z = reposo[:, 2]
    baja = 0.062 * sastre.suave(1.02, 1.27, z) * sastre.suave(1.57, 1.42, z) * (0.6 + 0.4 * sastre.suave(0.10, -0.02, reposo[:, 0]))
    abre = {"alzado": apartarse(paño, natural, pesos, q, dict(alzado=alza, delante=alza, atras=alza, atras_i=alza)), "gloria": apartarse(paño, natural, pesos, q, dict(gloria=de_blender(carne[14] + carne[15])), baja)}
    al_juego = lambda d: np.stack((d[:, 0], d[:, 2], -d[:, 1]), 1)
    lado = sastre.suave(-0.03, 0.03, reposo[:, 0])[:, None]
    suyos = {12: al_juego(abre["alzado"]) * lado, 13: al_juego(abre["alzado"]) * (1 - lado), 15: al_juego(abre["gloria"])}
    print("ARRUGAS camiseta, se abre", {k: np.linalg.norm(d, axis=1).max().round(3) for k, d in abre.items()})
    for n in nombres:
        k = int(n[len("_gesto"):])
        poner_campo(paño.data, n, suyos.get(k, np.zeros_like(reposo) if k == 14 else carne[k]))
    # La luz de la celebración, con la tela ya en su sitio: contada en reposo, el pecho hace sombra donde no está.
    en_su_sitio, R = mover(reposo + abre["gloria"], pesos, q, "gloria")
    N = [np.array([n.vector[:] for n in sastre.malla_de("luz", p, [f.vertices[:] for f in paño.data.polygons]).data.vertex_normals]) for p in (reposo, en_su_sitio)]
    for o in [o for o in bpy.data.objects if o.name.startswith("luz")]:
        bpy.data.objects.remove(o, do_unlink=True)
    luz = np.einsum("nji,nj->ni", R, N[1])
    poner_campo(paño.data, "_luz", al_juego(luz / np.maximum(np.linalg.norm(luz, axis=1, keepdims=True), 1e-9) - N[0]))
    poner_uv(paño, reposo)
    sastre.sombrear(paño, reposo, 0.22)
    tira = ribetes(paño, reposo)
    Q = np.array([w.co[:] for w in tira.data.vertices])
    tela_arbol = arbol_de(paño.data)
    W = sastre.pesos_de(paño)
    for k, w in zip(W, coger(tela_arbol, paño.data, np.stack(list(W.values()), 1), Q).T):
        g = tira.vertex_groups.new(name=k)
        for i in np.nonzero(w > 0.002)[0]:
            g.add([int(i)], float(w[i]), "REPLACE")
    for empieza in ("_caida", "_gesto"):
        for n, d in zip(*campos_de(paño.data, empieza)):
            poner_campo(tira.data, n, coger(tela_arbol, paño.data, d, Q))
    tono = tira.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    tono.data.foreach_set("color", np.tile((0.86, 0.86, 0.86, 1), len(Q)).astype(np.float32))
    bpy.ops.object.select_all(action="DESELECT")
    for o in (tira, paño):
        o.select_set(True)
    bpy.context.view_layer.objects.active = paño
    bpy.ops.object.join()
    bm = bmesh.new()
    bm.from_mesh(paño.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(w.co.z for w in f.verts) < RECORTA], context="FACES")
    bm.to_mesh(paño.data)
    bm.free()
    paño.data.color_attributes.active_color = paño.data.color_attributes["Color"]
    color, relieve = dibujo_canale(VERDE)
    paño.data.materials.clear()
    paño.data.materials.append(sastre.tejido("canale", sastre.imagen("canale", color), sastre.imagen("canale-relieve", relieve, False), 0.92, 0.8))
    paño.data.shade_smooth()

    # La carne que sale de debajo al levantar el brazo no se puede quitar.
    asoma, donde = np.zeros(len(q["reposo"]), bool), KDTree(len(q["reposo"]))
    abierta = campos_de(paño.data, "_gesto")[1]  # Ya con los ribetes.
    todo = np.array([w.co[:] for w in paño.data.vertices])
    cerca = np.array([p[2] > 1.2 and 0 < corte(p) < 0.16 for p in q["reposo"]])
    aplastada = np.array([p[1] < 0 and corte(p) > 0.015 for p in q["reposo"]])  # Ahí la tela mete la carne: no es que asome.
    for k, d in (("alzado", abierta[12] + abierta[13]), ("delante", abierta[12] + abierta[13]), ("atras", abierta[12] + abierta[13]), ("atras_i", abierta[12] + abierta[13]), ("gloria", abierta[15])):
        tela = arbol_de(paño.data, mover(todo + de_blender(d), sastre.pesos_de(paño), q, k)[0])
        for i in np.nonzero(cerca & ~asoma)[0]:
            asoma[i] = tela.find_nearest(Vector(q[k][i].astype(float)))[3] > (0.022 if aplastada[i] else 0.006)
    for i, p in enumerate(q["reposo"].astype(float)):
        donde.insert(p, i)
    donde.balance()
    # Lo que tapa, a partir de un centímetro del borde.
    for o in (cuerpo, *(p for p in pelos if "pecho" in p.name)):
        brazos = sum(w for k, w in sastre.pesos_de(o).items() if k.startswith(("brazo", "antebrazo", "mano", "dedo")))
        R = np.array([w.co[:] for w in o.data.vertices])
        tapa = np.array([corte(p) > 0.010 if o is cuerpo else corte(p) > -0.004 for p in R]) & ((brazos < 0.5) | (R[:, 2] > 1.30))
        if o is cuerpo:
            tapa &= ~np.array([any(asoma[i] for _, i, _ in donde.find_range(Vector(p), 0.024)) for p in R])
        o.data.attributes.new("_tapa", "FLOAT", "POINT").data.foreach_set("value", tapa.astype(np.float32))
        print("TAPA", o.name, int(tapa.sum()), "de", len(R))
    return paño

"""La ropa del protagonista: se corta más grande que el cuerpo, se cose y se deja caer encima con la tela de Blender. Las arrugas salen de ahí.
Se deja caer en varias posturas y el juego pasa de unas arrugas a otras (`CAIDAS`). Todo en los ejes de Blender: metros, Z arriba, mira hacia -Y."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SUBE = 0.08  # Ver luchador.py.
TIRO, TALLE, BAJO = 0.764, 1.053, 0.045 - SUBE  # Alturas de la entrepierna, la cintura y el bajo.
PRETINA = 0.038


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def malla_de(nombre, puntos, caras):
    m = bpy.data.meshes.new(nombre)
    m.from_pydata([tuple(p) for p in puntos], [], [tuple(int(i) for i in c) for c in caras])
    m.update()
    m.shade_smooth()
    o = bpy.data.objects.new(nombre, m)
    bpy.context.scene.collection.objects.link(o)
    return o


# --- El patrón de los vaqueros ---------------------------------------------------


def rizo(lado, a, z):
    """La tela de sobra: lo que entra y sale el paño, en pliegues que rodean la pierna, para que tenga más largo del que ocupa. De ahí parte la caída, que
    los acomoda. Apretados sobre la bota y sueltos hacia la rodilla, como en la lámina; `a`, el ángulo desde la costura de fuera, por delante."""
    cuesta = float(np.interp(z, (BAJO + 0.075, BAJO + 0.105, 0.17, 0.30, 0.45, 0.72), (0.0, 1.3, 1.15, 0.62, 0.45, 0.0)))  # Lo empinado de cada pliegue.
    ancho = float(np.interp(z, (BAJO, 0.12, 0.35, 0.7), (0.086, 0.105, 0.150, 0.19)))
    tramo = np.linspace(BAJO, z, 12)
    vueltas = np.trapezoid(1 / np.interp(tramo, (BAJO, 0.12, 0.35, 0.7), (0.086, 0.105, 0.150, 0.19)), tramo)
    fase = 2 * math.pi * vueltas + 1.5 * math.sin(a + 0.7 * lado) + 0.9 * math.sin(2 * a + 1.1 - 0.8 * lado) + (0.8 if lado > 0 else 2.6)
    return cuesta * ancho / (2 * math.pi) * (math.sin(fase) + 0.45)


def patron_vaqueros(maniqui, huesos, celda=0.0112):
    """Cuatro paños (delante y detrás de cada pierna), cada uno una rejilla, cosidos entre sí. Devuelve los puntos, los mismos con la
    tela a su largo de verdad, las caras y, de cada esquina, su sitio en el paño: metros desde la costura de fuera y altura."""
    arbol = BVHTree.FromPolygons([w.co.copy() for w in maniqui.data.vertices], [p.vertices[:] for p in maniqui.data.polygons])
    hueso = [np.array(huesos[k + "_i"]["va"]) for k in ("muslo", "pierna", "pie")]
    alto = np.array([h[1] for h in hueso][::-1])
    eje = lambda z: (np.interp(z, alto, [h[0] for h in hueso][::-1]), np.interp(z, alto, [-h[2] for h in hueso][::-1]))
    n = round(0.37 / celda)
    arriba, abajo = round((TALLE - TIRO) / celda), round((TIRO - BAJO) * 1.05 / celda)
    rizados, panel = [], []
    puntos, telas, indice, caras, sitios = [], [], {}, [], []
    lista = {}

    def punto(lado, cara, j, i):
        """`j` cuenta desde la cintura; `i`, desde la costura de fuera."""
        if i == 0:
            cara = 1
        elif i == n:  # Tiro: con la otra pierna; entrepierna: delante con detrás.
            lado, cara = (1, cara) if j < arriba else (lado, 1)
            if j == arriba:
                lado = 1
        clave = (lado, cara, j, i)
        if clave in lista:
            return lista[clave]
        q = i / n
        if j <= arriba:
            tau = 1 - j / arriba
            t = tau * (1 - q * q) + tau * tau * q * q
            z = TIRO + t * (TALLE + (0.028 * float(suave(0, 0.8, q)) if cara < 0 else 0) - TIRO)
        else:
            t, z = 0.0, TIRO - (TIRO - BAJO) * (j - arriba) / abajo
        ex, ey = eje(min(z, TIRO))
        abre = float(suave(0, 1, t ** 0.7))
        cx, cy = ex * (1 - abre), ey * (1 - abre) + 0.0 * abre
        rx = 0.170 * abre + (1 - abre) * (ex - 0.002 if z > TIRO - 0.001 else np.interp(z, (BAJO, 0.04, 0.41, TIRO), (0.070, 0.092, 0.093, ex - 0.004)))
        ry = 0.128 * abre + (1 - abre) * np.interp(z, (BAJO, 0.04, 0.41, TIRO), (0.088, 0.112, 0.112, 0.124))
        fuera = 0.170 * abre + (1 - abre) * np.interp(z, (BAJO, 0.04, 0.41, TIRO), (0.076, 0.122, 0.126, 0.126))  # Por fuera, mucho más ancho que la pierna.
        fin = math.acos(max(-1.0, -cx / rx)) if j <= arriba else math.pi
        a = q * fin
        d = Vector(((fuera if math.cos(a) > 0 else rx) * math.cos(a), -ry * math.sin(a) * cara, 0))
        r = d.length
        toca = arbol.ray_cast(Vector((cx, cy, z)), d.normalized(), 0.4)
        piel = toca[3] if toca[0] else 0
        ceñido = float(suave(TALLE - 0.075, TALLE - PRETINA, z))
        r = max(r, piel + 0.007) * (1 - ceñido) + (piel + 0.0045) * ceñido if piel else r
        p = Vector((cx, cy, z)) + d.normalized() * r
        if i == n and j <= arriba:
            p.x = 0
        else:
            p.x = max(p.x, 0.002)
        p.x *= lado
        # El bajo se apoya en la bota: más alto por delante que por el talón.
        baja = float(suave(0.16, BAJO, z))
        p.z += baja * (0.028 + 0.030 * math.sin(a) * cara)
        riza = p + d.normalized() * rizo(lado, a * cara, p.z)
        riza.x = max(riza.x * lado, 0.002) * lado if i != n or j > arriba else 0
        rizados.append(riza)
        largo = p.copy()
        if z < 0.36:  # Tela de sobra, que se amontona sobre la bota.
            largo.z = 0.36 - (0.36 - z) * 1.32
        lista[clave] = len(puntos)
        puntos.append(p)
        telas.append(largo)
        return lista[clave]

    for lado in (1, -1):
        for cara in (1, -1):
            for j in range(arriba + abajo):
                for i in range(n):
                    c = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
                    if lado * cara < 0:
                        c = c[::-1]
                    caras.append([punto(lado, cara, *e) for e in c])
                    sitios.append([(cara, e[0], e[1]) for e in c])
                    panel.append([(lado, cara, *e) for e in c])
    # Metros sobre el paño: por la fila, lo que mide la tela; de alto, por la costura de fuera.
    P = np.array([tuple(p) for p in telas])
    metros = {}
    for cara in (1, -1):
        fila = np.array([[P[punto(1, cara, j, i)] for i in range(n + 1)] for j in range(arriba + abajo + 1)])
        s = np.concatenate([np.zeros((len(fila), 1)), np.cumsum(np.linalg.norm(np.diff(fila, axis=1), axis=2), 1)], 1)
        # La altura, desde el borde de la pretina: las costuras de través quedan rectas aunque la fila baje hacia el tiro.
        z = fila[:, :, 2]
        h = np.where(np.arange(len(fila))[:, None] <= arriba, (TALLE - TIRO) * (z[:1] - z) / (z[:1] - TIRO), TALLE - z)
        metros[cara] = (s, h)
    uv = [[(metros[c][0][j, i], metros[c][1][j, i], c) for c, j, i in cara] for cara in sitios]
    datos = dict(panel=np.array(panel), rizo=np.array([tuple(p) for p in rizados]), bajo=[k for (_, _, j, _), k in lista.items() if j >= arriba + abajo - 3], n=n, arriba=arriba, abajo=abajo, metros=metros, punto=dict(lista))
    return np.array([tuple(p) for p in puntos]), P, caras, uv, datos


# --- Las posturas --------------------------------------------------------------------

# Cuánto sube el muslo, cuánto se dobla la rodilla y cuánto se abren las piernas, en grados. Ver src/arrugas.ts.
POSTURAS = {"media": (45, 50, 6), "sentado": (85, 95, 8), "talon": (5, 100, 3), "atras": (-28, 20, 3), "patada": (80, 12, 6)}


def gira(eje, grados):
    a = math.radians(grados)
    c, s = math.cos(a), math.sin(a)
    return np.array(((1, 0, 0), (0, c, -s), (0, s, c)) if eje == "x" else ((c, 0, s), (0, 1, 0), (-s, 0, c)))


def matrices(huesos, sube, dobla, abre):
    """De cada hueso de las piernas, su giro y su salto con esa postura (el resto no se mueve): p' = giro · p + salto."""
    sale = {}
    a_blender = lambda k: np.array((huesos[k]["va"][0], -huesos[k]["va"][2], huesos[k]["va"][1]))
    for s, signo in (("i", 1), ("d", -1)):
        ingle, rodilla = a_blender("muslo_" + s), a_blender("pierna_" + s)
        M = gira("y", -signo * abre) @ gira("x", -sube)
        salto = ingle - M @ ingle
        sale["muslo_" + s] = sale["musloS_" + s] = (M, salto)
        medio = gira("y", -signo * abre / 2) @ gira("x", -sube / 2)
        sale["musloM_" + s] = (medio, ingle - medio @ ingle)
        N = M @ gira("x", dobla)
        sale["pierna_" + s] = sale["pie_" + s] = sale["punta_" + s] = (N, M @ rodilla + salto - N @ rodilla)
    return sale


def camino(posturas, paso=9.0, ritmo=3.2):
    """El maniquí va de una postura a otra en arco y sin correr, o se saldría de la tela. `posturas`: (ángulos, cuadros quieto, nombre).
    Devuelve los ángulos de cada paso, su cuadro y en qué cuadro queda quieta cada postura con nombre."""
    angulos, cuadros, salen = [posturas[0][0]], [1], {}
    for a, quieto, nombre in posturas:
        de = np.array(angulos[-1], float)
        salto = np.abs(np.array(a) - de).max()
        n = math.ceil(salto / paso)
        inicio = cuadros[-1]
        for k in range(1, n + 1):
            angulos.append(tuple(de + (np.array(a) - de) * k / n))
            cuadros.append(max(inicio + round(salto / ritmo * k / n), cuadros[-1] + 1))
        if quieto:
            angulos.append(a)
            cuadros.append(cuadros[-1] + quieto)
        if nombre:
            salen[cuadros[-1]] = nombre
    return angulos, cuadros, salen


def pesos_de(objeto):
    grupos = {g.index: g.name for g in objeto.vertex_groups}
    pesos = {n: np.zeros(len(objeto.data.vertices)) for n in grupos.values()}
    for w in objeto.data.vertices:
        for g in w.groups:
            pesos[grupos[g.group]][w.index] = g.weight
    return pesos


def posar(P, pesos, mats):
    """Lo mismo que hará el juego con los huesos."""
    M = np.zeros((len(P), 3, 4))
    for k, w in pesos.items():
        R, t = mats.get(k, (np.eye(3), np.zeros(3)))
        M += w[:, None, None] * np.column_stack((R, t))
    return np.einsum("nij,nj->ni", M[:, :, :3], P) + M[:, :, 3], M


# --- La caída ----------------------------------------------------------------------


def chocar(objeto, grueso=0.004, roce=5):
    objeto.modifiers.new("choque", "COLLISION")
    c = objeto.collision
    c.thickness_outer, c.thickness_inner, c.cloth_friction, c.damping = grueso, 0.02, roce, 0.4


def animar(objeto, posturas, cuadros):
    """Mueve un objeto por esas posturas (listas de puntos), cada una en su cuadro."""
    objeto.shape_key_add(name="base")
    for k, (P, f) in enumerate(zip(posturas, cuadros)):
        clave = objeto.shape_key_add(name=f"p{k}")
        clave.data.foreach_set("co", np.asarray(P, np.float32).ravel())
        for g, valor in ((cuadros[k - 1] if k else None, 0), (f, 1), (cuadros[k + 1] if k + 1 < len(cuadros) else None, 0)):
            if g is not None:
                clave.value = valor
                clave.keyframe_insert("value", frame=g)
    accion = objeto.data.shape_keys.animation_data.action
    curvas = [c for capa in accion.layers for tira in capa.strips for bolsa in tira.channelbags for c in bolsa.fcurves]
    for c in curvas:
        for p in c.keyframe_points:
            p.interpolation = "LINEAR"


CRECE = 14


def caer(paño, fijo, cuadros, tela=None, avisa=None, **ajustes):
    """Simula y devuelve dónde queda cada punto en cada uno de esos `cuadros`. `fijo`: de 0 a 1, cuánto se sujeta al cuerpo."""
    g = paño.vertex_groups.new(name="sujeta")
    for i, peso in enumerate(fijo):
        if peso > 0:
            g.add([i], float(peso), "REPLACE")
    if tela is not None:
        if not paño.data.shape_keys:
            paño.shape_key_add(name="base")
        clave = paño.shape_key_add(name="tela")
        clave.data.foreach_set("co", np.asarray(tela, np.float32).ravel())
        # Blender no hace caso de `rest_shape_key`: la tela crece hasta su largo de verdad en los primeros cuadros, mientras cae.
        for f, valor in ((1, 0.0), (CRECE, 1.0)):
            clave.value = valor
            clave.keyframe_insert("value", frame=f)
    mod = paño.modifiers.new("tela", "CLOTH")
    s = mod.settings
    s.quality, s.mass, s.air_damping = 8, 0.45, 1.0
    s.tension_stiffness = s.compression_stiffness = 25
    s.shear_stiffness, s.bending_stiffness = 14, 2.5
    s.tension_damping = s.compression_damping = 8
    s.vertex_group_mass, s.pin_stiffness = "sujeta", 30
    if tela is not None:
        s.use_dynamic_mesh = True
    for k, valor in ajustes.items():
        setattr(s, k, valor)
    c = mod.collision_settings
    c.collision_quality, c.distance_min = 3, 0.003
    c.use_self_collision, c.self_distance_min = True, 0.003
    fin = max(cuadros)
    mod.point_cache.frame_start, mod.point_cache.frame_end = 1, fin
    escena, salen = bpy.context.scene, {}
    for f in range(1, fin + 1):
        escena.frame_set(f)
        if f in cuadros:
            malla = paño.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            p = np.empty(len(malla.vertices) * 3)
            malla.vertices.foreach_get("co", p)
            salen[f] = p.reshape(-1, 3)
            if avisa:
                avisa(f)
    paño.modifiers.remove(mod)
    return salen


def afinar(paño, caidas):
    """Cuatro caras donde había una, con las arrugas en curva: la tela cae mejor con menos puntos y se afina después."""
    mod = paño.modifiers.new("afina", "SUBSURF")
    mod.levels = mod.render_levels = 1
    mod.boundary_smooth = "PRESERVE_CORNERS"
    mod.uv_smooth = "NONE"
    salen, malla = {}, None
    for k, P in caidas.items():
        paño.data.vertices.foreach_set("co", P.astype(np.float32).ravel())
        paño.data.update()
        bpy.context.view_layer.update()
        dep = bpy.context.evaluated_depsgraph_get()
        nueva = bpy.data.meshes.new_from_object(paño.evaluated_get(dep), preserve_all_data_layers=True, depsgraph=dep)
        p = np.empty(len(nueva.vertices) * 3)
        nueva.vertices.foreach_get("co", p)
        salen[k] = p.reshape(-1, 3)
        malla = malla or nueva
    paño.modifiers.clear()
    paño.data = malla
    return salen


def limar(malla, p, veces=40):
    """Bordes limpios: les quita los dientes, y lo que se mueven lo reparte por la tela de al lado."""
    caras = {}
    for f in malla.polygons:
        for k in f.edge_keys:
            caras[k] = caras.get(k, 0) + 1
    borde = np.array([k for k, n in caras.items() if n == 1])
    q = p.copy()
    suyos = np.zeros(len(p), bool)
    suyos[borde.ravel()] = True

    def media(e, x):
        cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(x)), 1)[:, None]
        return np.stack([np.bincount(e[:, 0], x[e[:, 1], k], len(x)) + np.bincount(e[:, 1], x[e[:, 0], k], len(x)) for k in range(3)], 1) / cuantos

    for _ in range(veces):
        for paso in (0.6, -0.62):
            q[suyos] += paso * (media(borde, q) - q)[suyos]
    todas = np.array(list(caras))
    mueve = q - p
    for _ in range(4):
        otra = media(todas, mueve) * 0.85
        otra[suyos] = (q - p)[suyos]
        mueve = otra
    return p + mueve


def difuminar(malla, p, veces):
    e = np.array([a.vertices[:] for a in malla.edges])
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(p)), 1)[:, None]
    for _ in range(veces):
        p = p * 0.4 + 0.6 * np.stack([np.bincount(e[:, 0], p[e[:, 1], k], len(p)) + np.bincount(e[:, 1], p[e[:, 0], k], len(p)) for k in range(3)], 1) / cuantos
    return p


def seguir(paño, P, base, reposo, separa):
    """Pega un paño (la correa) por encima de otro ya caído y le da sus mismas arrugas, sin las menudas."""
    e = np.array([a.vertices[:] for a in base.data.edges])
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(reposo)), 1)[:, None]
    nombres = [a.name for a in base.data.attributes if a.name.startswith("_caida")]
    campos = [reposo.copy()]
    for n in nombres:
        d = np.empty(len(reposo) * 3)
        base.data.attributes[n].data.foreach_get("vector", d)
        campos.append(d.reshape(-1, 3))
    for i, c in enumerate(campos):
        for _ in range(12):
            suma = np.stack([np.bincount(e[:, 0], c[e[:, 1], k], len(c)) + np.bincount(e[:, 1], c[e[:, 0], k], len(c)) for k in range(3)], 1)
            c = c * 0.5 + 0.5 * suma / cuantos
        campos[i] = c
    caras = [f.vertices[:] for f in base.data.polygons]
    arbol = BVHTree.FromPolygons([Vector(c) for c in campos[0]], caras)
    exacto = BVHTree.FromPolygons([Vector(c) for c in reposo], caras)
    sale, trae = P.copy(), [np.zeros_like(P) for _ in nombres]
    for i, p in enumerate(P):
        q, normal, f, _ = arbol.find_nearest(Vector(p))
        if normal.dot(Vector(p) - q) < 0 and (Vector(p) - q).length > 0.03:
            normal = -normal
        alto = exacto.ray_cast(q + normal * 0.03, -normal, 0.05)
        sale[i] = q + normal * (max(0.03 - alto[3], 0) + separa if alto[0] else separa)
        for c, t in zip(campos[1:], trae):
            t[i] = c[list(caras[f])].mean(0)
    for n, t in zip(nombres, trae):
        capa = paño.data.attributes.new(n, "FLOAT_VECTOR", "POINT")
        capa.data.foreach_set("vector", alisar(paño.data, t, 6).astype(np.float32).ravel())
    return limar(paño.data, alisar(paño.data, sale, 10))


def sin_pellizcos(malla, p, desde, tope=0.0035):
    """Por encima de `desde` nada sobresale más de `tope` de la tela alisada."""
    e = np.array([a.vertices[:] for a in malla.edges])
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(p)), 1)[:, None]
    borde = np.zeros(len(p), bool)
    veces = {}
    for f in malla.polygons:
        for k in f.edge_keys:
            veces[k] = veces.get(k, 0) + 1
    for k, n in veces.items():
        if n == 1:
            borde[list(k)] = True
    liso = p.copy()
    for _ in range(14):
        suma = np.stack([np.bincount(e[:, 0], liso[e[:, 1], k], len(p)) + np.bincount(e[:, 1], liso[e[:, 0], k], len(p)) for k in range(3)], 1)
        liso = np.where(borde[:, None], p, liso * 0.5 + 0.5 * suma / cuantos)
    d = p - liso
    largo = np.linalg.norm(d, axis=1, keepdims=True)
    k = np.minimum(1, tope / np.maximum(largo, 1e-9))
    return liso + d * (k + (1 - k) * suave(desde, desde - 0.05, p[:, 2:]))


def alisar(malla, p, veces, fuerza=0.5):
    """Quita el temblor que deja la simulación sin encoger las arrugas."""
    e = np.empty(len(malla.edges) * 2, int)
    malla.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(p)), 1)[:, None]
    for _ in range(veces):
        for paso in (fuerza, -fuerza * 1.04):
            suma = np.stack([np.bincount(e[:, 0], p[e[:, 1], k], len(p)) + np.bincount(e[:, 1], p[e[:, 0], k], len(p)) for k in range(3)], 1)
            p = p + paso * (suma / cuantos - p)
    return p


# --- El dibujo de la tela vaquera ---------------------------------------------------

ESCALA_DIBUJO, ANCHO_DIBUJO, ALTO_DIBUJO = 2400, 2048, 3072  # Puntos por metro. Las dos piernas comparten dibujo.
DETRAS = 0.432  # Dónde empieza el paño de detrás.


def ruido(alto, ancho, celdas_y, celdas_x, azar):
    """Manchas suaves de ese tamaño, de -1 a 1."""
    ny, nx = max(int(alto / celdas_y), 1) + 3, max(int(ancho / celdas_x), 1) + 3
    base = azar.uniform(-1, 1, (ny, nx))
    y, x = np.arange(alto) / celdas_y, np.arange(ancho) / celdas_x
    iy, ix = np.minimum(y.astype(int), ny - 2), np.minimum(x.astype(int), nx - 2)
    fy, fx = (y - iy)[:, None], (x - ix)[None]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a, b, c, d = base[np.ix_(iy, ix)], base[np.ix_(iy, ix + 1)], base[np.ix_(iy + 1, ix)], base[np.ix_(iy + 1, ix + 1)]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def dibujo_vaquero(datos, fondo):
    """Color y relieve de los vaqueros: sarga, desgaste, costuras, pespuntes y bolsillos."""
    azar = np.random.default_rng(7)
    A, W = ALTO_DIBUJO, ANCHO_DIBUJO
    y, x = np.mgrid[0:A, 0:W].astype(np.float32) / ESCALA_DIBUJO
    detras = x >= DETRAS - 0.008
    s = np.where(detras, x - DETRAS, x)
    fin, hondo = np.zeros((A, W), np.float32), np.zeros((A, W), np.float32)
    for cara in (1, -1):
        filas, h = datos["metros"][cara]
        m = detras if cara < 0 else ~detras
        fin[m] = np.interp(y[m], h[:, -1], filas[:, -1])
    h = datos["metros"][1][1][:, 0]
    tiro = TALLE - TIRO
    otra = fin - s  # Hasta la costura de dentro.
    medio = s / np.maximum(fin, 0.01)
    largo = h[-1]

    alto = np.zeros((A, W), np.float32)  # El relieve, en metros.
    hilo = np.zeros((A, W), np.float32)
    roce = np.zeros((A, W), np.float32)

    def pespunte(d, a_lo_largo, donde):
        """Hilo a esa distancia de la línea, a puntadas de 3,4 mm."""
        puntada = np.clip(1.25 - np.abs(((a_lo_largo / 0.0034) % 1) - 0.5) * 2.9, 0, 1)
        k = np.clip(1.4 - np.abs(d) / 0.0008, 0, 1) * puntada * donde
        hilo[:] = np.maximum(hilo, k)
        alto[:] += np.clip(1 - np.abs(d) / 0.0016, 0, 1) * -0.00030 * donde
        alto[:] += k * 0.00035

    def costura(d, a_lo_largo, donde=1.0, dos=True):
        """Costura cargada: el lomo de la tela doblada por un lado y dos pespuntes."""
        alto[:] += 0.0009 * suave(0.0, 0.0012, d) * suave(0.0115, 0.0095, d) * donde
        roce[:] += np.exp(-((d - 0.0105) / 0.0022) ** 2) * 0.55 * donde + np.exp(-(d / 0.0015) ** 2) * 0.5 * donde
        pespunte(d - 0.0022, a_lo_largo, donde)
        if dos:
            pespunte(d - 0.0085, a_lo_largo, donde)

    en = lambda c: np.asarray(c, np.float32)
    bajo_pretina = en(y > PRETINA)
    costura(otra, y, en(y > tiro) * detras)
    costura(otra, y, en(y <= tiro) * bajo_pretina)
    costura(s, y, detras * bajo_pretina)
    roce += np.exp(-(s / 0.002) ** 2) * 0.4
    # Pretina y bajo.
    alto += 0.0011 * en(y < PRETINA)
    roce += np.exp(-((y - PRETINA) / 0.0018) ** 2) * 0.45 + np.exp(-(y / 0.003) ** 2) * 0.8
    pespunte(y - 0.0030, s, 1.0)
    pespunte(y - PRETINA + 0.0030, s, 1.0)
    alto += 0.0009 * en(y > largo - 0.022)
    pespunte(y - largo + 0.0215, s, 1.0)
    roce += suave(largo - 0.012, largo, y) * (0.8 + 0.5 * ruido(A, W, 30, 40, azar))
    # Bolsillo de delante: la boca, en curva de la pretina a la costura de fuera.
    boca = np.hypot((s - 0.0) / 1.0, (y - PRETINA) / 0.86) - 0.098
    delante = ~detras * bajo_pretina
    fuera = en(boca > 0) * delante
    alto += 0.0010 * fuera * suave(0.05, 0.0, boca)
    roce += np.exp(-(boca / 0.002) ** 2) * delante * 0.8
    vuelta = np.arctan2(y - PRETINA, s) * 0.095
    pespunte(boca - 0.0025, vuelta, delante)
    pespunte(boca - 0.0085, vuelta, delante)
    # Canesú de detrás, más bajo hacia el centro.
    baja = 0.082 + 0.030 * np.clip(medio, 0, 1)
    costura(y - baja, s, detras * 1.0)
    # Bolsillo de detrás: cinco lados, algo caído hacia fuera.
    ca, sa = math.cos(0.07), math.sin(0.07)
    px, py = s - 0.108, y - 0.142
    bx, by = px * ca + py * sa, -px * sa + py * ca
    ancho = 0.078 - 0.055 * np.clip(by, 0, 0.2)
    pico = 0.150 - 0.36 * np.abs(bx)
    dentro = np.minimum(np.minimum(ancho - np.abs(bx), by), np.minimum(pico, 0.150) - by)
    en_bolsillo = detras * 1.0
    alto += 0.0013 * suave(-0.0004, 0.0010, dentro) * en_bolsillo
    roce += np.exp(-(dentro / 0.0022) ** 2) * en_bolsillo * 0.8 + suave(0, 0.03, dentro) * 0.10 * en_bolsillo
    recorre = np.where(np.abs(bx) > 0.06, by, bx)
    for q in (0.0025, 0.0085):
        pespunte(np.where(by < 0.02, 1.0, dentro - q), recorre, en_bolsillo)
    for q in (0.004, 0.016):
        pespunte(by - q, bx, en_bolsillo * (np.abs(bx) < ancho))

    # Desgaste: muslo y rodilla por delante, el asiento por detrás; más donde la tela roza.
    nube = ruido(A, W, 190, 150, azar) * 0.6 + ruido(A, W, 60, 50, azar) * 0.4
    muslo = np.exp(-((medio - 0.47) / 0.24) ** 2) * (np.exp(-((y - 0.36) / 0.20) ** 2) * 0.75 + np.exp(-((y - 0.64) / 0.10) ** 2) * 0.55)
    asiento = np.exp(-((medio - 0.55) / 0.26) ** 2) * np.exp(-((y - 0.26) / 0.09) ** 2) * 0.55 + np.exp(-((medio - 0.5) / 0.3) ** 2) * np.exp(-((y - 0.8) / 0.2) ** 2) * 0.22
    gasto = np.where(detras, asiento, muslo) * (0.85 + 0.4 * nube)
    # Bigotes: rayas claras que salen de la ingle.
    for k, (sube, abre) in enumerate(((0.165, -0.02), (0.195, 0.10), (0.232, 0.22), (0.275, 0.30))):
        linea = y - sube - abre * otra - 0.25 * otra ** 2
        gasto += ~detras * np.exp(-(linea / 0.0055) ** 2) * suave(0.24, 0.10, otra) * suave(0.0, 0.03, otra) * (0.13 - 0.015 * k)
    # Sarga: la trama clara asoma en diagonal; los hilos, desiguales a lo largo.
    sarga = np.sin((x + y) * 2 * math.pi * ESCALA_DIBUJO / 3.7 / math.sqrt(2) * math.sqrt(2))
    veta = ruido(A, W, 260, 2.2, azar) * 0.6 + ruido(A, W, 70, 1.3, azar) * 0.4
    grano = azar.normal(0, 1, (A, W)).astype(np.float32)
    # Lavado a la piedra: hebras claras, cortas y torcidas, sobre todo a lo largo.
    hebra = np.zeros((A, W), np.float32)
    for cy, cx, k in ((9, 3.2, 1.0), (4, 7, 0.7), (16, 4.5, 0.8)):
        hebra = np.maximum(hebra, k * suave(0.13, 0.0, np.abs(ruido(A, W, cy, cx, azar))) * suave(-0.25, 0.45, ruido(A, W, cy * 2.6, cx * 3.1, azar)))
    fondo = np.array(fondo, np.float32)
    claro = np.array((0.270, 0.268, 0.290), np.float32)
    k = np.clip(0.030 + 0.045 * sarga + 0.055 * veta + 0.020 * grano + 0.40 * hebra * (0.7 + 0.5 * nube) + 0.24 * gasto + 0.34 * np.clip(roce, 0, 1.4) * (0.75 + 0.5 * veta + 0.3 * nube), 0, 0.9)[..., None]
    rgb = fondo * (1 - k) + claro * k
    rgb *= (1 + 0.10 * nube + 0.10 * veta)[..., None]
    ocre = np.array((0.44, 0.23, 0.095), np.float32)
    rgb = rgb * (1 - hilo[..., None] * 0.9) + ocre * hilo[..., None] * 0.9 * (1 + 0.15 * grano[..., None])
    alto += 0.00007 * sarga + 0.00004 * veta
    alto += azar.normal(0, 0.00001, alto.shape)
    # Los bordes de las costuras fruncen un poco la tela.
    alto += 0.0005 * ruido(A, W, 14, 40, azar) * np.exp(-(np.minimum(s, otra) / 0.018) ** 2)
    gy, gx = np.gradient(alto * ESCALA_DIBUJO)
    normal = np.dstack((-gx, gy, np.ones_like(gx)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    return np.clip(rgb, 0, 1), normal * 0.5 + 0.5


def a_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)


def imagen(nombre, rgb, color=True):
    """`rgb`, con la primera fila arriba."""
    alto, ancho = rgb.shape[:2]
    im = bpy.data.images.new(nombre, ancho, alto, alpha=False)
    im.colorspace_settings.name = "sRGB" if color else "Non-Color"
    px = np.ones((alto, ancho, 4), np.float32)
    px[..., :3] = a_srgb(rgb) if color else rgb
    im.pixels.foreach_set(px[::-1].ravel())
    im.pack()
    return im


def tejido(nombre, color, normal, rugosidad, fuerza=1.0):
    mat = bpy.data.materials.new(nombre)
    mat.use_nodes = True
    mat.use_backface_culling = False
    n, e = mat.node_tree.nodes, mat.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rugosidad
    t = n.new("ShaderNodeTexImage")
    t.image = color
    e.new(t.outputs["Color"], b.inputs["Base Color"])
    r, m = n.new("ShaderNodeTexImage"), n.new("ShaderNodeNormalMap")
    r.image = normal
    m.inputs["Strength"].default_value = fuerza
    e.new(r.outputs["Color"], m.inputs["Color"])
    e.new(m.outputs["Normal"], b.inputs["Normal"])
    return mat


def poner_uv(objeto, uv):
    """`uv`: por cara y esquina, metros y delante (1) o detrás (-1)."""
    capa = objeto.data.uv_layers.new(name="UVMap")
    plano = np.array([((s + (DETRAS if c < 0 else 0)) * ESCALA_DIBUJO / ANCHO_DIBUJO, 1 - h * ESCALA_DIBUJO / ALTO_DIBUJO) for cara in uv for s, h, c in cara], np.float32)
    capa.data.foreach_set("uv", plano.ravel())


# --- La camiseta ----------------------------------------------------------------------

# Giro del pecho a su izquierda, cuánto se inclina hacia delante y cuánto suben los brazos, en grados.
POSTURAS_TORSO = {"giro_i": (38, 0, 0), "giro_d": (-38, 0, 0), "delante": (0, 45, 0), "detras": (0, -22, 0), "brazos": (0, 0, 85)}


def matrices_torso(huesos, vuelve, inclina, brazos):
    lugar = lambda k: np.array((huesos[k]["va"][0], -huesos[k]["va"][2], huesos[k]["va"][1]))
    a = math.radians(vuelve / 2)
    medio = np.array(((math.cos(a), -math.sin(a), 0), (math.sin(a), math.cos(a), 0), (0, 0, 1))) @ gira("x", inclina / 2)
    c, p = lugar("cintura"), lugar("pecho")
    M, t = medio, c - medio @ c
    N = M @ medio
    u = M @ p + t - N @ p
    sale = {"cintura": (M, t)}
    for k in huesos:
        if k in ("pecho", "nuca", "cuello") or k.startswith("hombro"):
            sale[k] = (N, u)
        elif k.startswith(("brazo", "antebrazo", "mano", "dedo")):
            s = k[-1]
            h = lugar("brazo_" + s)
            R = N @ gira("y", -brazos if s == "i" else brazos)
            sale[k] = (R, N @ h + u - R @ h)
    return sale


def dibujo_punto(color):
    """Punto de algodón: columnas de uves de un milímetro. Se repite cada 4 cm."""
    azar = np.random.default_rng(3)
    n, m = 512, 40
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    cx = (x * m) % 1 - 0.5
    fila = (y * m + np.abs(cx) * 1.3) % 1
    alto = np.cos(cx * math.pi) ** 0.6 * (0.55 + 0.45 * np.sin(fila * math.pi))
    hilos = np.repeat(azar.normal(0, 1, (1, m)), n // m + 1, 1)[:, :n]
    tono = 0.80 + 0.26 * alto + 0.025 * hilos + azar.normal(0, 0.03, (n, n))
    rgb = np.array(color)[None, None] * tono[..., None]
    gy, gx = (np.roll(alto, -1, 0) - np.roll(alto, 1, 0)) / 2, (np.roll(alto, -1, 1) - np.roll(alto, 1, 1)) / 2
    normal = np.dstack((-gx * 2.2, gy * 2.2, np.ones_like(gx)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    return np.clip(rgb, 0, 1), normal * 0.5 + 0.5


def uv_torso(objeto, repite=25.0):
    capa = objeto.data.uv_layers.get("UVMap") or objeto.data.uv_layers.new(name="UVMap")
    for f in objeto.data.polygons:
        a = [math.atan2(objeto.data.vertices[i].co.x, -objeto.data.vertices[i].co.y) for i in f.vertices]
        if max(a) - min(a) > math.pi:
            a = [q + 2 * math.pi if q < 0 else q for q in a]
        for q, i, l in zip(a, f.vertices, f.loop_indices):
            capa.data[l].uv = (q * 0.16 * repite, objeto.data.vertices[i].co.z * repite)


# --- Del maniquí al juego ----------------------------------------------------------------


def ensayar(paño, tela, fijo, choques, rodaje, mats, sigue=None, **ajustes):
    """Deja caer el paño mientras el maniquí hace el `rodaje` y devuelve cómo queda en cada postura con nombre."""
    angulos, cuadros, salen = camino(rodaje)
    copias = []
    for o in choques:
        copia = o.copy()
        copia.data = o.data.copy()
        copia.modifiers.clear()
        bpy.context.scene.collection.objects.link(copia)
        P = np.array([w.co[:] for w in copia.data.vertices])
        pesos = pesos_de(copia)
        animar(copia, [posar(P, pesos, mats(*a))[0] for a in angulos], cuadros)
        chocar(copia)
        copias.append(copia)
    if sigue:  # Lo que va sujeto acompaña al cuerpo.
        P = np.array([w.co[:] for w in paño.data.vertices])
        animar(paño, [posar(P, sigue, mats(*a))[0] for a in angulos], cuadros)
    r = caer(paño, fijo, list(salen), tela, avisa=lambda f: print("CAE", paño.name, salen[f], flush=True), **ajustes)
    for o in copias:
        bpy.data.objects.remove(o, do_unlink=True)
    paño.shape_key_clear()
    paño.vertex_groups.clear()
    return {n: r[f].astype(np.float32) for f, n in salen.items()}


def heredar_pesos(paño, P, cuerpo, vueltas, lados=None):
    """Los pesos de la piel más cercana, repartidos con suavidad."""
    suyos = pesos_de(cuerpo)
    nombres = [k for k in suyos if suyos[k].max() > 0]
    tabla = np.stack([suyos[k] for k in nombres], 1)
    caras = [p.vertices[:] for p in cuerpo.data.polygons]
    arbol = BVHTree.FromPolygons([w.co.copy() for w in cuerpo.data.vertices], caras)
    V = np.array([w.co[:] for w in cuerpo.data.vertices])
    sale = np.zeros((len(P), len(nombres)))
    for i, p in enumerate(P):
        q, _, f, _ = arbol.find_nearest(Vector(p))
        c = list(caras[f])
        w = 1 / (np.linalg.norm(V[c] - np.array(q), axis=1) + 1e-5)
        sale[i] = (tabla[c] * (w / w.sum())[:, None]).sum(0)
    e = np.array([a.vertices[:] for a in paño.data.edges])
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(P)), 1)[:, None]

    def separa():
        if lados is not None:
            for j, k in enumerate(nombres):
                if k.endswith(("_i", "_d")):
                    ajeno = P[:, 0] * (1 if k.endswith("_i") else -1) < 0
                    sale[ajeno & (P[:, 2] < lados), j] = 0
            sale[:] /= np.maximum(sale.sum(1, keepdims=True), 1e-6)

    separa()
    for _ in range(vueltas):
        suma = np.stack([np.bincount(e[:, 0], sale[e[:, 1], j], len(P)) + np.bincount(e[:, 1], sale[e[:, 0], j], len(P)) for j in range(len(nombres))], 1)
        sale = sale * 0.5 + 0.5 * suma / cuantos
        separa()
    corte = np.sort(sale, 1)[:, -4][:, None]
    sale = np.where(sale >= corte, sale, 0)
    sale /= sale.sum(1, keepdims=True)
    for j, k in enumerate(nombres):
        quienes = np.nonzero(sale[:, j] > 0.002)[0]
        if len(quienes):
            g = paño.vertex_groups.new(name=k)
            for i in quienes:
                g.add([int(i)], float(sale[i, j]), "REPLACE")
    return {k: sale[:, j] for j, k in enumerate(nombres)}


def apuntar(paño, reposo, caidas, pesos, mats, posturas, calma, quieto=None):
    """Guarda en cada vértice lo que cambia la tela en cada postura, ya sin el movimiento de los huesos. En los ejes del juego.
    `calma`, de 0 a 1: dónde se quedan solo los cambios amplios; `quieto`, dónde no cambia nada."""
    paño.data.vertices.foreach_set("co", reposo.astype(np.float32).ravel())
    paño.data.update()
    for k, (nombre, angulos) in enumerate(posturas.items()):
        P = caidas[nombre]
        _, M = posar(reposo, pesos, mats(*angulos))
        d = np.linalg.solve(M[:, :, :3], (P - M[:, :, 3])[..., None])[..., 0] - reposo
        d += (difuminar(paño.data, d, 60) - d) * calma[:, None]
        if quieto is not None:
            d *= 1 - quieto[:, None]
        largo = np.linalg.norm(d, axis=1, keepdims=True)
        print("ARRUGAS", paño.name, nombre, f"media {largo.mean():.4f} mayor {largo.max():.4f}")
        d *= np.minimum(1, 0.2 / np.maximum(largo, 1e-6))
        capa = paño.data.attributes.new(f"_caida{k}", "FLOAT_VECTOR", "POINT")
        capa.data.foreach_set("vector", np.stack((d[:, 0], d[:, 2], -d[:, 1]), 1).astype(np.float32).ravel())


def ceñir(paño, debajo, aire=0.0045):
    """La pretina, pegada por fuera de la camiseta; más abajo, solo se aparta lo que la tocaría. El grueso del dobladillo se mueve con ella."""
    P = np.array([w.co[:] for w in paño.data.vertices])
    arbol = BVHTree.FromPolygons([w.co.copy() for w in debajo.data.vertices], [f.vertices[:] for f in debajo.data.polygons])
    medio = np.array((0.0, 0.03))
    altos = np.linspace(TALLE - 0.25, TALLE + 0.035, 29)
    rumbos = np.linspace(-math.pi, math.pi, 97)

    def radios(arbol, z):
        sale = []
        for a in rumbos:
            d = Vector((math.sin(a), -math.cos(a), 0))
            toca = arbol.ray_cast(Vector((*medio, z)) + d * 0.4, -d, 0.4)
            sale.append(0.4 - toca[3] if toca[0] else np.nan)
        return np.array(sale)

    suyo = BVHTree.FromPolygons([Vector(p) for p in P], [f.vertices[:] for f in paño.data.polygons])
    dentro, fuera = (np.stack([radios(t, z) for z in altos]) for t in (arbol, suyo))
    for t in (dentro, fuera):
        for i in range(1, len(altos)):  # Por encima del borde no hay tela: lo de más abajo.
            t[i] = np.where(np.isnan(t[i]), t[i - 1], t[i])
        for i in range(len(altos) - 2, -1, -1):  # Y por debajo de donde acaba la camiseta, lo de más arriba.
            t[i] = np.where(np.isnan(t[i]), t[i + 1], t[i])
    # Un aro recto, el justo para lo que más abulta la camiseta ahí; por debajo, el pantalón no entra más que él.
    aro = np.nanmax(dentro[(altos > TALLE - PRETINA - 0.004) & (altos < TALLE + 0.03)], 0) + aire
    for _ in range(4):
        aro[:-1] = (np.roll(aro[:-1], 1) + 2 * aro[:-1] + np.roll(aro[:-1], -1)) / 4
    aro[-1] = aro[0]
    # Y de ahí a la cadera, en línea seguida: ni escalón en el vientre ni repisa detrás.
    baja = np.clip((altos - altos[0]) / (TALLE - PRETINA - altos[0]), 0, 1)[:, None]
    falta = np.maximum(fuera[0] * (1 - baja) + aro[None] * baja, np.where(altos[:, None] > TALLE - 0.12, dentro + aire, 0)) - fuera
    a = np.arctan2(P[:, 0], -(P[:, 1] - medio[1]))
    fila = np.clip((P[:, 2] - altos[0]) / (altos[1] - altos[0]), 0, len(altos) - 1.001)
    k = fila.astype(int)
    col = np.clip((a + math.pi) / (2 * math.pi) * (len(rumbos) - 1), 0, len(rumbos) - 1.001)
    c = col.astype(int)
    f, g = fila - k, col - c
    pide = (falta[k, c] * (1 - g) + falta[k, c + 1] * g) * (1 - f) + (falta[k + 1, c] * (1 - g) + falta[k + 1, c + 1] * g) * f
    mueve = pide * suave(TALLE - 0.25, TALLE - 0.15, P[:, 2])
    P[:, :2] += np.stack((np.sin(a), -np.cos(a)), 1) * mueve[:, None]
    paño.data.vertices.foreach_set("co", P.astype(np.float32).ravel())
    paño.data.update()
    print("ARRUGAS pretina, se mueve", mueve.min().round(4), mueve.max().round(4), "en", P[mueve.argmax()].round(3))


def sombrear(paño, P, fuerza=0.42):
    """Oscurece el fondo de las arrugas y aclara un poco el lomo, donde la tela se gasta."""
    liso = P.copy()
    e = np.array([a.vertices[:] for a in paño.data.edges])
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(P)), 1)[:, None]
    borde = np.zeros(len(P), bool)
    normal = np.array([n.vector[:] for n in paño.data.vertex_normals])
    hondo = np.zeros(len(P))
    for k in range(48):
        suma = np.stack([np.bincount(e[:, 0], liso[e[:, 1], j], len(P)) + np.bincount(e[:, 1], liso[e[:, 0], j], len(P)) for j in range(3)], 1)
        liso = suma / cuantos * 0.6 + liso * 0.4
        if k in (7, 47):
            hondo += ((liso - P) * normal).sum(1) / (0.0016 if k == 7 else 0.006)
    tono = 1 - fuerza * suave(0, 1.6, hondo) + 0.0 * borde
    capa = paño.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    capa.data.foreach_set("color", np.column_stack((tono, tono, tono, np.ones_like(tono))).astype(np.float32).ravel())
    paño.data.color_attributes.active_color = capa


def dobladillo(paño, grueso, hondo):
    """Da grueso a los bordes: la tela se dobla hacia dentro."""
    bm = bmesh.new()
    bm.from_mesh(paño.data)
    bm.normal_update()
    normales = {w: w.normal.copy() for w in bm.verts}
    borde = [e for e in bm.edges if e.is_boundary]
    dentro = {}
    for e in borde:
        for w in e.verts:
            for f in w.link_faces:
                dentro.setdefault(w, []).append(f.calc_center_median() - w.co)
    hacia = {w: (sum(ds, Vector()) / len(ds)).normalized() for w, ds in dentro.items()}
    vuelta = {w: (w.co.copy(), normales[w], hacia[w]) for w in dentro}
    for baja, mete in ((grueso, 0.0), (grueso, hondo)):
        r = bmesh.ops.extrude_edge_only(bm, edges=borde)["geom"]
        nuevos = [w for w in r if isinstance(w, bmesh.types.BMVert)]
        clave = {tuple(round(c, 6) for c in w.co): k for w, k in ((w, w) for w in vuelta)}
        sigue = {}
        for w in nuevos:
            viejo = clave.get(tuple(round(c, 6) for c in w.co))
            if viejo is None:
                continue
            base, n, h = vuelta[viejo]
            w.co = base - n * baja + h * mete
            sigue[w] = (base, n, h)
        vuelta = sigue
        borde = [e for e in r if isinstance(e, bmesh.types.BMEdge)]
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(paño.data)
    bm.free()

"""Las herramientas con las que blender/robot.py modela al soldado robot: placas, tornos, prismas, tubos y lofts, todo rígido.
Ejes, los del juego (X, su izquierda; Y, arriba; Z, al frente), en metros; se pasan a los de Blender al final."""
import math

import bpy
import numpy as np

BLANCO, NEGRO, ACERO, GOMA, LUZ, COBRE, GRIS = range(7)


def unir(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def subdividir(V, F, nivel, pliegues=None, esquinas=True):
    """Superficie suave a partir de una jaula. `pliegues`: {(a, b): 0 a 1}, las aristas que se marcan."""
    if not nivel:
        return np.asarray(V, float), [tuple(f) for f in F]
    me = bpy.data.meshes.new("jaula")
    me.from_pydata([tuple(p) for p in V], [], [tuple(f) for f in F])
    me.update()
    if pliegues:
        marca = me.attributes.new("crease_edge", "FLOAT", "EDGE")
        for e in me.edges:
            marca.data[e.index].value = pliegues.get(tuple(sorted(e.vertices)), 0)
    ob = bpy.data.objects.new("jaula", me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("s", "SUBSURF")
    m.levels = m.render_levels = nivel
    m.boundary_smooth = "PRESERVE_CORNERS" if esquinas else "ALL"
    hecha = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    sale = hecha.to_mesh()
    V = np.array([tuple(v.co) for v in sale.vertices])
    F = [tuple(p.vertices) for p in sale.polygons]
    hecha.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return V, F


def normales(V, F):
    N = np.zeros_like(V)
    for f in F:
        p = V[list(f)]
        n = sum(np.cross(p[i] - p[0], p[i + 1] - p[0]) for i in range(1, len(f) - 1))
        for i in f:
            N[i] += n
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def espesar(V, F, g, vueltas=3):
    """Le da grosor hacia dentro, con el canto redondo. Devuelve también de qué es cada cara: por fuera y el canto, 0; por dentro, 1."""
    N, n = normales(V, F), len(V)
    cuenta = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]):
            cuenta[(a, b)] = True
    borde = [(a, b) for a, b in cuenta if (b, a) not in cuenta]
    sigue = dict(borde)
    viene = {b: a for a, b in borde}
    fuera = {}
    for b in sigue:
        d1, d2 = unir(V[b] - V[viene[b]]), unir(V[sigue[b]] - V[b])
        o1, o2 = np.cross(d1, N[b]), np.cross(d2, N[b])
        o = unir(o1 + o2)
        fuera[b] = o / max(0.6, float(np.dot(o, unir(o1))))
    puntos, caras, tipo = [V, V - N * g], [tuple(f) for f in F] + [tuple(i + n for i in reversed(f)) for f in F], [0] * len(F) + [1] * len(F)
    total, capas = 2 * n, [{b: b for b in sigue}]
    for k in range(1, vueltas):
        a = math.pi * k / vueltas
        capa = {}
        for j, b in enumerate(sigue):
            capa[b] = total + j
        puntos.append(np.array([V[b] - N[b] * g / 2 + (N[b] * math.cos(a) + fuera[b] * math.sin(a)) * g / 2 for b in sigue]))
        total += len(sigue)
        capas.append(capa)
    capas.append({b: b + n for b in sigue})
    for c, d in zip(capas, capas[1:]):
        for a, b in borde:
            caras.append((c[b], c[a], d[a], d[b]))
            tipo.append(0)
    return np.concatenate(puntos), caras, tipo


def rejilla(filas, sin=()):
    """Caras de una rejilla de puntos; donde falta alguno (None), y en las casillas `sin`, hueco."""
    V, indice = [], {}
    for i, fila in enumerate(filas):
        for j, p in enumerate(fila):
            if p is not None:
                indice[i, j] = len(V)
                V.append(p)
    F = []
    for i in range(len(filas) - 1):
        for j in range(max(len(f) for f in filas) - 1):
            c = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if (i, j) not in sin and all(k in indice for k in c):
                F.append(tuple(indice[k] for k in c))
    return np.array(V, float), F, indice


def base_de(eje, mira=(0, 0, 1)):
    """Tres ejes con el primero por delante."""
    e = unir(eje)
    a = np.asarray(mira, float)
    if abs(np.dot(a, e)) > 0.9:
        a = np.array((0, 1.0, 0))
    u = unir(a - e * np.dot(a, e))
    return e, u, np.cross(e, u)


def torno(perfil, centro, eje, n, mira=(0, 0, 1)):
    """Gira un perfil [(a lo largo, radio)…] alrededor de un eje. Con radio 0 en las puntas, cerrado."""
    e, u, w = base_de(eje, mira)
    V, anillos = [], []
    for a, r in perfil:
        if r < 1e-6:
            anillos.append([len(V)])
            V.append(np.asarray(centro) + e * a)
        else:
            anillos.append(list(range(len(V), len(V) + n)))
            V += [np.asarray(centro) + e * a + (u * math.cos(t) + w * math.sin(t)) * r for t in 2 * math.pi * np.arange(n) / n]
    F = []
    for p, q in zip(anillos, anillos[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(p) == 1:
                F.append((p[0], q[j], q[i]))
            elif len(q) == 1:
                F.append((p[i], p[j], q[0]))
            else:
                F.append((p[i], p[j], q[j], q[i]))
    # El perfil va de atrás adelante: así las caras miran hacia fuera.
    return np.array(V), F


def encoger_contorno(c, d):
    """El mismo contorno, metido hacia dentro `d`."""
    c = np.asarray(c, float)
    giro = np.sign(np.sum(c[:, 0] * np.roll(c[:, 1], -1) - np.roll(c[:, 0], -1) * c[:, 1]))
    sale = []
    for a, b, e in zip(np.roll(c, 1, 0), c, np.roll(c, -1, 0)):
        t1, t2 = unir(b - a), unir(e - b)
        n1, n2 = giro * np.array((-t1[1], t1[0])), giro * np.array((-t2[1], t2[0]))
        m = unir(n1 + n2)
        sale.append(b + m * d / max(0.45, float(np.dot(m, n1))))
    return np.array(sale)


def redondear(c, veces=1, corte=0.2):
    for _ in range(veces):
        c = np.asarray(c, float)
        s = np.roll(c, -1, 0)
        c = np.stack((c * (1 - corte) + s * corte, c * corte + s * (1 - corte)), 1).reshape(-1, 2)
    return c


def prisma(contorno, x0, x1, bisel, lleva):
    """Un contorno plano (a, b) con grosor de x0 a x1 y los cantos matados; `lleva(x, a, b)` da el punto."""
    c = np.asarray(contorno, float)
    if np.sum(c[:, 0] * np.roll(c[:, 1], -1) - np.roll(c[:, 0], -1) * c[:, 1]) < 0:
        c = c[::-1]
    n, d = len(c), encoger_contorno(c, bisel)
    V = []
    for x, k in ((x0, d), (x0 + bisel, c), (x1 - bisel, c), (x1, d)):
        V += [lleva(x, a, b) for a, b in k]
    F = [tuple(range(n)), tuple(reversed(range(3 * n, 4 * n)))]
    for k in range(3):
        for i in range(n):
            j = (i + 1) % n
            F.append((k * n + j, k * n + i, (k + 1) * n + i, (k + 1) * n + j))
    return orientar(np.array(V), F)


def volumen(V, F):
    return sum(np.dot(V[f[0]], np.cross(V[f[i]], V[f[i + 1]])) for f in F for i in range(1, len(f) - 1)) / 6


def orientar(V, F):
    """Que las caras de un cuerpo cerrado miren hacia fuera."""
    V = np.asarray(V, float)
    return (V, F) if volumen(V - V.mean(0), F) > 0 else (V, [tuple(reversed(f)) for f in F])


def caja(centro, medio, bisel, ejes=np.eye(3), afila=1.0):
    """Una caja de medios lados `medio`, con los cantos matados; `afila`, lo que se estrecha hacia +Y."""
    X, Y, Z = (np.asarray(e, float) for e in ejes)
    a, b, c = medio
    k = min(bisel * 1.6, a * 0.6, c * 0.6)
    cont = [(-a, -c + k), (-a + k, -c), (a - k, -c), (a, -c + k), (a, c - k), (a - k, c), (-a + k, c), (-a, c - k)]
    lleva = lambda y, x, z: np.asarray(centro) + X * x * (afila if y > 0 else 1) + Y * y + Z * z * (afila if y > 0 else 1)
    return prisma(cont, -b, b, bisel, lleva)


def loft(estaciones, n, ex=(1, 0, 0), ez=(0, 0, 1), redondo=0.35):
    """Un cuerpo cerrado que pasa por secciones (centro, medio ancho, medio fondo, cuánto de cuadrado: 2 es un óvalo). Las puntas, redondeadas."""
    ex, ez = np.asarray(ex, float), np.asarray(ez, float)
    lista = [(np.asarray(c, float), a, b, p) for c, a, b, p in estaciones]
    sube = unir(lista[-1][0] - lista[0][0])
    (c, a, b, p), (c2, a2, b2, p2) = lista[0], lista[-1]
    r, r2 = min(a, b) * redondo, min(a2, b2) * redondo
    lista = [(c - sube * r, a - r, b - r, p), (c - sube * r * 0.3, a - r * 0.3, b - r * 0.3, p), *lista, (c2 + sube * r2 * 0.3, a2 - r2 * 0.3, b2 - r2 * 0.3, p2), (c2 + sube * r2, a2 - r2, b2 - r2, p2)]
    V = []
    for c, a, b, p in lista:
        for t in 2 * math.pi * (np.arange(n) + 0.5) / n:
            s, k = math.sin(t), math.cos(t)
            V.append(c + ex * a * math.copysign(abs(k) ** (2 / p), k) + ez * b * math.copysign(abs(s) ** (2 / p), s))
    F = [tuple(range(n)), tuple(reversed(range(len(V) - n, len(V))))]
    for q in range(len(lista) - 1):
        for i in range(n):
            j = (i + 1) % n
            F.append((q * n + i, (q + 1) * n + i, (q + 1) * n + j, q * n + j))
    return orientar(np.array(V), F)


def curva(puntos, n):
    """Pasa por los puntos sin picos (Catmull-Rom)."""
    p = np.asarray(puntos, float)
    p = np.concatenate((2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]))
    sale = []
    for i in range(1, len(p) - 2):
        for t in np.arange(n) / n:
            sale.append(0.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t ** 2 + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return np.array(sale + [p[-2]])


def tubo(puntos, r, n, tramos=4):
    """Un cable por esos puntos, cerrado en las puntas. `r`, un número o uno por punto de la curva."""
    c = curva(puntos, tramos) if tramos > 1 else np.asarray(puntos, float)
    r = np.broadcast_to(r, len(c)) if np.ndim(r) == 0 else np.interp(np.linspace(0, 1, len(c)), np.linspace(0, 1, len(r)), r)
    V, u = [], None
    for i, p in enumerate(c):
        t = unir(c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)])
        u = base_de(t)[1] if u is None else unir(u - t * np.dot(u, t))
        w = np.cross(t, u)
        V += [p + (u * math.cos(a) + w * math.sin(a)) * r[i] for a in 2 * math.pi * np.arange(n) / n]
    F = [tuple(range(n)), tuple(reversed(range(len(V) - n, len(V))))]
    for q in range(len(c) - 1):
        for i in range(n):
            j = (i + 1) % n
            F.append((q * n + i, (q + 1) * n + i, (q + 1) * n + j, q * n + j))
    return orientar(np.array(V), F)


def esfera(c, r, n):
    m = max(4, n // 2)
    return torno([(-r * math.cos(math.pi * k / m), r * math.sin(math.pi * k / m) if 0 < k < m else 0) for k in range(m + 1)], c, (0, 1, 0), n)

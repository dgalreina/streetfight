"""La boca de la chica: que se abra al hablar y al quejarse. Cuatro huesos (mandíbula, labio de arriba y comisuras), los dientes, y lo
de dentro, oscuro. Los mueve src/chica.ts (`cara`). Solo se le ve de la nariz para abajo: con eso basta."""
import json
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pesar_brazos import rampa

# Dónde está cada hueso (metros; x, hacia delante en negativo, y alto).
HUESOS = {"mandibula": (0, -0.018, 1.793), "labioS": (0, -0.115, 1.764), "comisura_i": (0.0225, -0.096, 1.760), "comisura_d": (-0.0225, -0.096, 1.760)}
LINEA = 1.7585
# Rincón libre de la textura (píxeles de 2048, desde abajo a la izquierda), y de qué color es cada mitad: lo de dentro y los dientes.
RINCON = (1608, 0, 32)
DENTRO, DIENTE = (0.075, 0.018, 0.020), (0.74, 0.70, 0.64)
# Filas de dientes: con qué hueso van, de qué alto a qué alto, y dónde están los de delante.
DIENTES = (("cuello", 1.7665, 1.7574, -0.1062), ("mandibula", 1.7462, 1.7545, -0.1035))
ANCHO, FONDO = 0.0193, 0.026


def pintar(imagen, dentro, diente):
    """Un trozo liso de textura para cada cosa."""
    n = imagen.size[0]
    p = np.empty(n * n * 4, np.float32)
    imagen.pixels.foreach_get(p)
    p = p.reshape(n, n, 4)
    x, y, l = (c * n // 2048 for c in RINCON)
    p[y:y + l, x:x + l // 2, :3] = dentro
    p[y:y + l, x + l // 2:x + l, :3] = diente
    imagen.pixels.foreach_set(p.ravel())
    imagen.update()


def rincon(dientes):
    x, y, l = RINCON
    return Vector(((x + l * (0.75 if dientes else 0.25)) / 2048, (y + l / 2) / 2048))


def poner_huesos(rig):
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    reposo = json.loads(rig["reposo"])
    for k, (x, y, z) in HUESOS.items():
        b = rig.data.edit_bones.new(k)
        b.head, b.tail = (x, y, z), (x, y, z - 0.05)
        b.parent = rig.data.edit_bones["cuello"]
        reposo[k] = [x, z, -y, 1, 0, 0, 0, 1, 0, 0, 0, 1]
    bpy.ops.object.mode_set(mode="OBJECT")
    rig["reposo"] = json.dumps(reposo)


def arreglar(o, rig, cara, capucha):
    """`cara` y `capucha`: qué puntos son de cada cosa."""
    poner_huesos(rig)
    m = o.data
    P = np.array([v.co[:] for v in m.vertices])
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    # Lo de dentro: lo que, mirado de frente, queda tapado por la propia cara.
    suyas = [f for f in m.polygons if all(cara[i] for i in f.vertices)]
    arbol = BVHTree.FromPolygons([v.co for v in m.vertices], [f.vertices[:] for f in suyas])
    dentro = []
    for f in suyas:
        c = f.center
        if abs(c.x) < 0.036 and 1.736 < c.z < 1.80 and c.y > -0.115 and arbol.ray_cast(c + Vector((0, -0.0005, 0)), Vector((0, -1, 0)))[0]:
            dentro.append(f)
    hondos = {i for f in dentro for i in f.vertices} - {i for f in suyas if f not in dentro for i in f.vertices}
    for f in dentro:
        for l in f.loop_indices:
            m.uv_layers[0].data[l].uv = rincon(False)
    # De qué labio cuelga cada punto de dentro: del que tenga más cerca siguiendo la piel.
    vecinos = {}
    for f in suyas:
        for a, b in f.edge_keys:
            d = (m.vertices[a].co - m.vertices[b].co).length
            vecinos.setdefault(a, []).append((b, d))
            vecinos.setdefault(b, []).append((a, d))
    import heapq
    linea = LINEA + 0.0015 * np.clip(x / 0.022, 0, 1) ** 2
    abajo = (z < linea).astype(float)
    cola = [(0.0, i, abajo[i]) for i in vecinos if i not in hondos and x[i] < 0.03 and abs(z[i] - 1.759) < 0.02]
    heapq.heapify(cola)
    visto = set()
    while cola:
        d, i, de = heapq.heappop(cola)
        if i in visto:
            continue
        visto.add(i)
        abajo[i] = de
        for j, largo in vecinos[i]:
            if j in hondos and j not in visto:
                heapq.heappush(cola, (d + largo, j, de))
    # Lo que une un labio con otro, por detrás de donde se tocan: se corta, o al abrir queda una telilla.
    telilla = [f.index for f in suyas if len({abajo[i] > 0.5 for i in f.vertices}) == 2 and all(x[i] < 0.0215 and y[i] < -0.088 and abs(z[i] - 1.759) < 0.012 for i in f.vertices)]
    # Lo de más adentro sobra: lo hace el cuenco oscuro de abajo.
    telilla = sorted({*telilla, *(f.index for f in dentro if f.center.y > -0.1085 and f.center.z < 1.778)})
    # Al fondo, sin escalón.
    for _ in range(4):
        abajo = np.array([abajo[i] if i not in hondos or y[i] < -0.1 else 0.5 * abajo[i] + 0.5 * np.mean([abajo[j] for j, _ in vecinos[i]]) for i in range(len(P))])
    # Cuánto lleva la mandíbula: entre los labios, todo o nada; en la mejilla, poco a poco desde la línea que va de la comisura a la oreja.
    (_, hy, hz), (_, cy, cz) = HUESOS["mandibula"], HUESOS["comisura_i"]
    largo = math.hypot(cy - hy, cz - hz)
    bajo = ((hz - cz) * (y - cy) - (hy - cy) * (z - cz)) / -largo
    bajo = np.where((y - hy) * 0 + (z - hz) < 0, np.abs(bajo) * np.sign(cz + (y - cy) * (hz - cz) / (hy - cy) - z), -np.abs(bajo))
    suave = rampa(-0.012, 0.016, bajo) * rampa(-0.012, -0.05, y)
    J = abajo + (suave - abajo) * rampa(0.016, 0.027, x)
    J = np.where(capucha, suave * rampa(1.680, 1.722, z) * rampa(-0.03, -0.07, y), J)
    en = cara | capucha
    J = np.where(en, J, 0)
    fondo = np.array([i in hondos for i in range(len(P))])
    A = np.where(cara, 0.95 * np.exp(-(x / 0.015) ** 2) * rampa(1.781, 1.766, z) * (1 - J) * np.where(fondo, rampa(-0.09, -0.103, y), 1), 0)
    C = {}
    for k in ("comisura_i", "comisura_d"):
        lejos = np.linalg.norm(P - np.array(HUESOS[k]), axis=1)
        C[k] = np.where(cara, 0.92 * np.exp(-(lejos / 0.0105) ** 2), 0)
    queda = 1 - C["comisura_i"] - C["comisura_d"]
    pesos = {"mandibula": J * queda, "labioS": A * queda, **C}
    grupos = {k: o.vertex_groups.new(name=k) for k in pesos}
    cuello = o.vertex_groups["cuello"]
    movidos = 0
    for i in np.nonzero(en)[0]:
        antes = {g.group: g.weight for g in m.vertices[i].groups}
        nuevos = {k: float(w[i]) for k, w in pesos.items() if w[i] > 0.004}
        # Solo le quita a la cabeza: donde el cuello de tela ya sigue al cuerpo, no se toca.
        tiene = antes.get(cuello.index, 0)
        if not nuevos or tiene < 0.02:
            continue
        for k, w in nuevos.items():
            grupos[k].add([int(i)], w * tiene, "REPLACE")
        cuello.add([int(i)], tiene * max(0, 1 - sum(nuevos.values())), "REPLACE")
        movidos += 1
    # Los dientes: dos arcos, con un canto marcado entre pieza y pieza.
    b = bmesh.new()
    b.from_mesh(m)
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[b.faces[i] for i in telilla], context="FACES_ONLY")
    peso, uv = b.verts.layers.deform.verify(), b.loops.layers.uv.active
    for hueso, raiz, filo, delante in DIENTES:
        cual = o.vertex_groups[hueso].index
        filas = []
        piezas = 10
        for j in range(piezas * 2 + 1):
            s = (j / piezas - 1) * 1.0
            # Entre diente y diente, una rendija que se mete.
            mete = 0.0011 if j % 2 == 0 else 0
            px = ANCHO * math.sin(s * math.pi / 2)
            py = delante + FONDO * (1 - math.cos(s * math.pi / 2)) + mete
            corto = 0.0012 * abs(s) + (0.0005 if j % 2 == 0 else 0)
            medio = (raiz + filo) / 2
            baja = 1 if filo < raiz else -1
            fila = []
            for h, atras in ((raiz, 0.002), (medio, 0), (filo + baja * corto, 0.0006), (filo + baja * corto, 0.0036)):
                v = b.verts.new((px, py + atras, h))
                v[peso][cual] = 1.0
                fila.append(v)
            filas.append(fila)
        for p, q in zip(filas, filas[1:]):
            for i in range(3):
                f = b.faces.new((p[i], q[i], q[i + 1], p[i + 1]) if filo > raiz else (p[i + 1], q[i + 1], q[i], p[i]))
                f.smooth = True
                for l in f.loops:
                    l[uv].uv = rincon(True)
    # El fondo, un cuenco oscuro: por arriba va con la cabeza y por abajo con la mandíbula.
    arriba, bajos = (o.vertex_groups[k].index for k in ("cuello", "mandibula"))
    aros = []
    for ancho, alto, hondo in ((0.0265, 0.0165, -0.098), (0.0265, 0.0180, -0.085), (0.0225, 0.0150, -0.066), (0.0120, 0.0080, -0.056)):
        aro = []
        for j in range(16):
            g = j * math.pi / 8
            v = b.verts.new((ancho * math.cos(g), hondo + 0.012 * math.cos(g) ** 2, 1.7570 + alto * math.sin(g)))
            v[peso][bajos] = 0.5 - 0.5 * math.sin(g)
            v[peso][arriba] = 0.5 + 0.5 * math.sin(g)
            aro.append(v)
        aros.append(aro)
    caras = [b.faces.new((p[j], p[(j + 1) % 16], q[(j + 1) % 16], q[j])) for p, q in zip(aros, aros[1:]) for j in range(16)] + [b.faces.new(aros[-1])]
    for f in caras:
        f.smooth = True
        for l in f.loops:
            l[uv].uv = rincon(False)
    b.to_mesh(m)
    b.free()
    m.update()
    print("BOCA", movidos, "puntos;", len(dentro), "caras de dentro;", len(hondos), "hondos;", len(telilla), "de telilla")

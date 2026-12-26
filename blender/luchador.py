"""Genera al protagonista del juego: el cuerpo, su ropa y el esqueleto, que en el juego sigue a las articulaciones del
muñeco (src/muneco.ts). Las medidas de los huesos son las suyas, para que valgan todos los movimientos.

Uso (Blender 5.3 con el complemento MPFB y sus paquetes de recursos):
  blender --background --python blender/luchador.py -- [--glb SALIDA] [--capturas CARPETA] [--blend SALIDA]
"""
import argparse
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cara
import protagonista as base
import sastre
import vestuario as v

# --- Aspecto ----------------------------------------------------------------

# Ancho y fuerte, con la cintura natural: músculo, pero sin marcar el abdomen.
FENOTIPO = {
    "gender": 1.0,
    "age": 0.6,
    "muscle": 0.93,
    "weight": 0.76,
    "proportions": 0.72,
    "height": 0.6,
    "cupsize": 0.5,
    "firmness": 0.5,
    "race": {"asian": 0.0, "caucasian": 1.0, "african": 0.0},
}
RASGOS = {
    "torso-muscle-pectoral-incr": 0.45,
    "torso-vshape-incr": 0.1,
    "stomach-tone-decr": 0.55,
    "measure-neck-circ-incr": 0.4,
}
LADOS = {
    "upperarm-shoulder-muscle-incr": 0.6,
    "upperarm-muscle-incr": 0.5,
    "upperarm-fat-incr": 0.2,
    "lowerarm-muscle-incr": 0.5,
}
PIEL = "young_caucasian_male"
CEJAS = "eyebrow012"


CALZADO = "shoes03"
VERDE = (0.030, 0.085, 0.072)
VAQUERO = (0.024, 0.038, 0.075)

# --- El esqueleto del juego ---------------------------------------------------
# Todo lo de aquí va en los ejes del juego: metros, Y arriba, mira hacia +Z y su izquierda es +X.

ESCALA = 0.945  # De la estatura de MPFB a la del muñeco.
H = "mixamorig:"
LADOS_JUEGO = (("i", "Left", 1), ("d", "Right", -1))
DEDOS = ("Index", "Middle", "Ring", "Pinky", "Thumb")
# Las articulaciones del muñeco, de pie: ver las medidas de src/muneco.ts.
CADERA, CINTURA, PECHO, CUELLO = 0.94, 1.06, 1.19, 1.51
HOMBRO, CLAVICULA, ALTO_HOMBRO = 0.215, 0.045, 1.41
BRAZO, ANTEBRAZO, INGLE, MUSLO, PANTORRILLA = 0.29, 0.26, 0.095, 0.44, 0.42


def al_juego(p):
    return np.array((p[0], p[2], -p[1]), float)


def unidad(a):
    return a / np.linalg.norm(a)


def marco(baja, eje, cual):
    """Giro de un hueso que cuelga hacia `baja` (su -Y), con `eje` como su X o su Z más o menos."""
    y = -unidad(baja)
    e = unidad(eje - y * eje.dot(y))
    return np.column_stack((e, y, np.cross(e, y)) if cual == "x" else (np.cross(y, e), y, e))


def torcer(giro, padre, cuanto):
    """El giro de un hueso con solo esa parte de lo que se tuerce sobre sí mismo respecto a su padre."""
    q = (Matrix((padre.T @ giro).tolist())).to_quaternion()
    vuelta = q.copy()
    vuelta.x = vuelta.z = 0
    vuelta.normalize()
    recto = q @ vuelta.inverted()
    vuelta = Matrix.Identity(3).to_quaternion().slerp(vuelta, cuanto)
    return padre @ np.array((recto @ vuelta).to_matrix())


def esqueleto(rig):
    """De cada hueso del juego: dónde está en el cuerpo de MPFB, dónde va, su giro (el mismo en los dos) y cuánto se estira a lo largo."""
    donde = lambda n: al_juego(rig.matrix_world @ rig.data.bones[H + n].head_local) * ESCALA
    acaba = lambda n: al_juego(rig.matrix_world @ rig.data.bones[H + n].tail_local) * ESCALA
    recto = np.eye(3)
    ingles = (donde("LeftUpLeg") + donde("RightUpLeg")) / 2
    hombros = (donde("LeftArm") + donde("RightArm")) / 2
    centro = lambda alto, de, a: (np.array((0, alto + de[1] - a, de[2])), np.array((0, alto, 0.0)))
    huesos = {}

    def poner(nombre, padre, sale, va, giro=recto, estira=1.0):
        huesos[nombre] = dict(padre=padre, sale=np.array(sale), va=np.array(va), giro=giro, estira=estira)

    poner("pelvis", None, *centro(CADERA, ingles, CADERA))
    poner("cintura", "pelvis", *centro(CINTURA, (ingles + hombros) / 2, (CADERA + ALTO_HOMBRO) / 2))
    poner("pecho", "cintura", *centro(PECHO, hombros, ALTO_HOMBRO))
    nuca = donde("Neck")
    for n in ("nuca", "cuello"):
        poner(n, "pecho", (0, nuca[1], nuca[2]), (0, CUELLO, 0))
    for s, lado, signo in LADOS_JUEGO:
        hombro, codo, muneca = donde(lado + "Arm"), donde(lado + "ForeArm"), donde(lado + "Hand")
        poner("hombro_" + s, "pecho", hombro + (signo * (CLAVICULA - HOMBRO), 0, 0), (signo * CLAVICULA, ALTO_HOMBRO - 0.005, 0))
        flexion = -np.cross(codo - hombro, muneca - codo)
        a = marco(codo - hombro, flexion, "x")
        b = marco(muneca - codo, flexion, "x")
        indice, medio, menique = (donde(f"{lado}Hand{d}1") for d in ("Index", "Middle", "Pinky"))
        c = marco(medio - muneca, indice - menique, "z")
        va = np.array((signo * HOMBRO, ALTO_HOMBRO, 0.0))
        largo = BRAZO / np.linalg.norm(codo - hombro)
        poner("brazoS_" + s, "hombro_" + s, hombro, va, torcer(a, recto, 0), largo)
        poner("brazo_" + s, "hombro_" + s, hombro, va, a, largo)
        va = va - a[:, 1] * BRAZO
        largo = ANTEBRAZO / np.linalg.norm(muneca - codo)
        poner("antebrazo_" + s, "brazo_" + s, codo, va, b, largo)
        poner("antebrazoG_" + s, "brazo_" + s, codo, va, b @ solo_vuelta(b.T @ c), largo)
        va = va - b[:, 1] * ANTEBRAZO
        poner("mano_" + s, "antebrazo_" + s, muneca, va, c)
        for k, dedo in enumerate(DEDOS):
            padre = "mano_" + s
            for j in range(3):
                n = f"{lado}Hand{dedo}{j + 1}"
                p = donde(n)
                fin = donde(f"{lado}Hand{dedo}{j + 2}") if j < 2 else acaba(n)
                poner(f"dedo{k}{j}_{s}", padre, p, va + p - muneca, marco(fin - p, c[:, 2], "z"))
                padre = f"dedo{k}{j}_{s}"
        ingle, rodilla, tobillo = donde(lado + "UpLeg"), donde(lado + "Leg"), donde(lado + "Foot")
        a = marco(rodilla - ingle, recto[0], "x")
        b = marco(tobillo - rodilla, recto[0], "x")
        va = np.array((signo * INGLE, CADERA, 0.0))
        largo = MUSLO / np.linalg.norm(rodilla - ingle)
        poner("musloS_" + s, "pelvis", ingle, va, torcer(a, recto, 0), largo)
        poner("muslo_" + s, "pelvis", ingle, va, a, largo)
        va = va - a[:, 1] * MUSLO
        poner("pierna_" + s, "muslo_" + s, rodilla, va, b, PANTORRILLA / np.linalg.norm(tobillo - rodilla))
        va = va - b[:, 1] * PANTORRILLA
        poner("pie_" + s, "pierna_" + s, tobillo, va)
        punta = donde(lado + "ToeBase")
        poner("punta_" + s, "pie_" + s, punta, va + punta - tobillo)
    return huesos


def solo_vuelta(giro):
    """La parte de ese giro que es torcerse sobre su propio eje."""
    q = Matrix(giro.tolist()).to_quaternion()
    q.x = q.z = 0
    q.normalize()
    return np.array(q.to_matrix())


def rampa(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def repartir(objeto, huesos):
    """Los pesos de cada vértice en los huesos del juego, a partir de los de MPFB."""
    malla = objeto.data
    n = len(malla.vertices)
    sitio = np.array([al_juego(objeto.matrix_world @ w.co) for w in malla.vertices]) * ESCALA
    viejos = {g.name[len(H):]: np.zeros(n) for g in objeto.vertex_groups if g.name.startswith(H)}
    por_indice = {g.index: viejos[g.name[len(H):]] for g in objeto.vertex_groups if g.name.startswith(H)}
    for w in malla.vertices:
        for g in w.groups:
            if g.group in por_indice:
                por_indice[g.group][w.index] = g.weight
    de = lambda k: viejos.get(k, np.zeros(n))
    pesos = {k: np.zeros(n) for k in huesos}
    tronco = de("Hips") + de("Spine") + de("Spine1") + de("Spine2")
    alto = sitio[:, 1]
    sobre_cintura, sobre_pecho = rampa(0.985, 1.12, alto), rampa(1.11, 1.29, alto)
    pesos["pelvis"] += tronco * (1 - sobre_cintura)
    pesos["cintura"] += tronco * sobre_cintura * (1 - sobre_pecho)
    pesos["pecho"] += tronco * sobre_pecho
    pesos["nuca"] += de("Neck")
    pesos["cuello"] += de("Head")

    def a_lo_largo(nombre):
        h = huesos[nombre]
        return -(sitio - h["sale"]) @ h["giro"][:, 1]

    for s, lado, _ in LADOS_JUEGO:
        pesos["hombro_" + s] += de(lado + "Shoulder")
        for viejo, tira, gira, desde, hasta in (("Arm", "brazoS_", "brazo_", 0.02, 0.2), ("ForeArm", "antebrazo_", "antebrazoG_", 0.04, 0.23), ("UpLeg", "musloS_", "muslo_", 0.06, 0.3)):
            k = rampa(desde, hasta, a_lo_largo(gira + s))
            pesos[tira + s] += de(lado + viejo) * (1 - k)
            pesos[gira + s] += de(lado + viejo) * k
        pesos["pierna_" + s] += de(lado + "Leg")
        pesos["pie_" + s] += de(lado + "Foot")
        pesos["punta_" + s] += de(lado + "ToeBase")
        pesos["mano_" + s] += de(lado + "Hand")
        for k, dedo in enumerate(DEDOS):
            for j in range(3):
                pesos[f"dedo{k}{j}_{s}"] += de(f"{lado}Hand{dedo}{j + 1}")
    nombres = list(huesos)
    tabla = np.stack([pesos[k] for k in nombres], 1)
    # Cuatro huesos por vértice, que son los que mira la gráfica.
    corte = np.sort(tabla, 1)[:, -4][:, None]
    tabla = np.where(tabla >= corte, tabla, 0)
    suma = tabla.sum(1, keepdims=True)
    tabla = np.where(suma > 1e-6, tabla / np.maximum(suma, 1e-6), 0)
    return nombres, sitio, tabla


def encajar(objeto, huesos):
    """Lleva la malla a las medidas del muñeco y le cambia los pesos a sus huesos."""
    nombres, sitio, tabla = repartir(objeto, huesos)
    nuevo = np.zeros_like(sitio)
    for i, k in enumerate(nombres):
        h = huesos[k]
        local = (sitio - h["sale"]) @ h["giro"]
        # El estirón, solo entre sus dos articulaciones.
        local[:, 1] *= h["estira"]
        nuevo += tabla[:, i:i + 1] * (local @ h["giro"].T + h["va"])
    objeto.parent = None
    objeto.matrix_world = Matrix.Identity(4)
    for m in list(objeto.modifiers):
        objeto.modifiers.remove(m)
    objeto.data.vertices.foreach_set("co", np.stack((nuevo[:, 0], -nuevo[:, 2], nuevo[:, 1]), 1).astype(np.float32).ravel())
    objeto.data.update()
    objeto.vertex_groups.clear()
    for i, k in enumerate(nombres):
        grupo = None
        for w in np.nonzero(tabla[:, i] > 0.002)[0]:
            grupo = grupo or objeto.vertex_groups.new(name=k)
            grupo.add([int(w)], float(tabla[w, i]), "REPLACE")


def montar(huesos, objetos):
    """El esqueleto que se exporta. Lleva apuntado, en `reposo`, el sitio y el giro de cada hueso con el cuerpo como está cosido."""
    datos = bpy.data.armatures.new("esqueleto")
    rig = bpy.data.objects.new("esqueleto", datos)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    a_blender = lambda p: Vector((p[0], -p[2], p[1]))
    for k, h in huesos.items():
        b = datos.edit_bones.new(k)
        b.head = a_blender(h["va"])
        b.tail = a_blender(h["va"] - h["giro"][:, 1] * 0.05)
        if h["padre"]:
            b.parent = datos.edit_bones[h["padre"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objetos:
        o.parent = rig
        o.modifiers.new("Armature", "ARMATURE").object = rig
    import json
    reposo = {k: [round(float(c), 6) for c in (*h["va"], *h["giro"].T.ravel())] for k, h in huesos.items()}
    rig["reposo"] = json.dumps(reposo)
    return rig


# --- El cuerpo esculpido --------------------------------------------------------

FIGURA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cuerpo")
TONO_CUERPO = (1.14, 1.19, 1.05)
CABEZA_BAJA = np.array((0, -0.004, -0.015))
CABEZA_GRANDE = 1.21  # Con los huesos del muñeco, la cabeza de MPFB queda pequeña para las láminas.


def agrandar_cabeza(objetos, huesos):
    """La cabeza con todo lo que lleva, desde donde nace el cuello."""
    c = huesos["cuello"]["va"]
    centro = np.array((c[0], -c[2], c[1]))
    for o in objetos:
        P = np.array([w.co[:] for w in o.data.vertices])
        o.data.vertices.foreach_set("co", (centro + (P - centro) * CABEZA_GRANDE + CABEZA_BAJA).astype(np.float32).ravel())
        o.data.update()


def esculpir(cuerpo):
    """Cambia la malla de MPFB por la esculpida, que ya está en las medidas del muñeco, con su piel."""
    q = np.load(os.path.join(FIGURA, "cuerpo.npz"))
    X, F, uv, W = q["X"], q["F"], q["UV"], q["W"].astype(np.float64)
    malla = bpy.data.meshes.new(cuerpo.data.name)
    malla.from_pydata(np.stack((X[:, 0], -X[:, 2], X[:, 1]), 1).tolist(), [], F.tolist())
    malla.uv_layers.new(name="UVMap").data.foreach_set("uv", uv.astype(np.float32).ravel())
    malla.shade_smooth()
    cuerpo.data = malla
    cuerpo.vertex_groups.clear()
    for i, k in enumerate(q["nombres"]):
        cuales = np.nonzero(W[:, i] > 0.002)[0]
        if len(cuales):
            grupo = cuerpo.vertex_groups.new(name=str(k))
            for w in cuales:
                grupo.add([int(w)], float(W[w, i]), "REPLACE")
    return cuerpo


def lisa_de(ruta, dato=False):
    im = bpy.data.images.load(ruta)
    if dato:
        im.colorspace_settings.name = "Non-Color"
    return im


def piel_del_cuerpo(tono=(1, 1, 1)):
    """`tono`: lo que hay que aclararla para que case con la del cuello de la cara."""
    im = lisa_de(os.path.join(FIGURA, "piel.jpg"))
    px = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, :3] = np.clip(px[:, :3] * np.array(tono, np.float32) ** (1 / 2.2), 0, 1)
    nueva = bpy.data.images.new("piel", *im.size)
    nueva.pixels.foreach_set(px.ravel())
    nueva.pack()
    mat = v.material("piel-cuerpo", nueva, 0.72)
    nodos, enlaces = mat.node_tree.nodes, mat.node_tree.links
    t = nodos.new("ShaderNodeTexImage")
    t.image = lisa_de(os.path.join(FIGURA, "relieve.jpg"), True)
    n = nodos.new("ShaderNodeNormalMap")
    n.inputs["Strength"].default_value = 0.7
    enlaces.new(t.outputs[0], n.inputs["Color"])
    enlaces.new(n.outputs[0], nodos["Principled BSDF"].inputs["Normal"])
    return mat


def raya_del_cuello(p):
    """Positivo en el cuello que pone la cabeza; negativo en el que pone el cuerpo. Por la nuca pasa más alta."""
    return p.z - 1.512 - 0.25 * p.y - 1.5 * max(0.0, abs(p.x) - 0.055)


def unir_cuello(cuerpo, cabeza, menton):
    """El cuello de la cabeza se posa en el del cuerpo, que por debajo se hunde; se quita lo que sobra de cada uno."""
    piel = v.arbol(cuerpo)
    bm = bmesh.new()
    bm.from_mesh(cabeza.data)
    for w in bm.verts:
        detras = v.suave(-0.09, 0.0, w.co.y)
        k = v.suave(menton - 0.015 + 0.034 * detras, menton - 0.075 + 0.022 * detras, w.co.z)
        if abs(w.co.x) < 0.12 and w.co.z > 1.4:  # En la raya, pegado del todo: si no, queda un escalón bajo la nuez.
            k = max(k, v.suave(0.045, 0.006, raya_del_cuello(w.co)))
        if k > 0:
            pie, normal, _, _ = piel.find_nearest(w.co)
            w.co = w.co.lerp(pie + normal * 0.0008 * v.suave(-0.002, 0.012, raya_del_cuello(w.co)), k)
    cortar(bm, raya_del_cuello)
    bm.to_mesh(cabeza.data)
    bm.free()
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    bm.normal_update()
    capa = bm.loops.layers.uv.active
    for w in bm.verts:
        p = w.co
        hunde = 0.006 * v.suave(0.0, 0.012, raya_del_cuello(p)) if p.z > 1.40 and abs(p.x) < 0.14 else 0
        if abs(p.x) < 0.33:  # Dentro del vaquero.
            hunde = max(hunde, 0.014 * v.suave(sastre.TALLE + 0.004 + 0.02 * v.suave(-0.05, 0.08, p.y), sastre.TALLE - 0.025, p.z))
        w.co -= w.normal * hunde
    sobra = lambda f, p: f.loops[0][capa].uv.x < 0 or raya_del_cuello(p) > 0.016 and abs(p.x) < 0.14 or p.z < 0.95 and abs(p.x) < 0.24
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if sobra(f, f.calc_center_median())], context="FACES")
    bm.to_mesh(cuerpo.data)
    bm.free()
    casar_tono(cuerpo, cabeza)


def casar_tono(cuerpo, cabeza):
    """A los dos lados de la raya, cada piel se acerca al tono de la otra: la más clara se oscurece hacia ella."""
    def puntos(o, desde, hasta):
        """Sitio y color de la piel de los vértices que están a esa distancia de la raya."""
        malla = o.data
        raya = np.array([raya_del_cuello(w.co) if abs(w.co.x) < 0.2 and w.co.z > 1.36 else -9 for w in malla.vertices])
        fotos = {}
        sitios, colores = [], []
        for f in malla.polygons:
            mat = malla.materials[f.material_index]
            if mat.name.split(".")[0] not in ("cara", "cara-nuca", "piel-cuerpo"):
                continue
            for i in f.loop_indices:
                k = malla.loops[i].vertex_index
                if not desde < raya[k] < hasta:
                    continue
                if mat.name not in fotos:
                    im = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].links[0].from_node.image
                    px = np.empty(len(im.pixels), np.float32)
                    im.pixels.foreach_get(px)
                    fotos[mat.name] = px.reshape(im.size[1], im.size[0], -1)[..., :3]
                px = fotos[mat.name]
                u, w = malla.uv_layers.active.data[i].uv
                fila, col = int(w * px.shape[0]) % px.shape[0], int(u % 1 * px.shape[1]) % px.shape[1]
                sitios.append(malla.vertices[k].co[:])
                colores.append((px[max(fila - 4, 0):fila + 5, max(col - 4, 0):col + 5] ** 2.2).mean((0, 1)))
        return raya, np.array(sitios), np.array(colores)

    raya_c, Pc, Cc = puntos(cabeza, -0.001, 0.022)
    raya_b, Pb, Cb = puntos(cuerpo, -0.022, 0.001)
    media = lambda q, P, C: (lambda w: (C * w[:, None]).sum(0) / w.sum())(np.exp(-((P - q) ** 2).sum(1) / (2 * 0.02 ** 2)) + 1e-9)
    print("TONO cuello: cabeza", np.median(Cc, 0).round(3), "cuerpo", np.median(Cb, 0).round(3))
    for o, raya, signo, hondo in ((cabeza, raya_c, 1, 0.055), (cuerpo, raya_b, -1, 0.10)):
        capa = o.data.color_attributes.new("tono", "FLOAT_COLOR", "POINT")
        valor = np.ones((len(o.data.vertices), 4), np.float32)
        for k in np.nonzero((raya * signo > -0.03) & (raya * signo < hondo))[0]:
            q = np.array(o.data.vertices[k].co)
            r = media(q, Pc, Cc) / media(q, Pb, Cb)
            r = np.minimum(1, 1 / r if signo > 0 else r)
            valor[k, :3] = 1 + (r - 1) * v.suave(hondo, 0.0, raya[k] * signo)
        capa.data.foreach_set("color", valor.ravel())
        o.data.color_attributes.active_color = capa


def vello(cuerpo, cuantos=(5200, 4200)):
    """Pelo suelto encima del que ya lleva pintada la piel, y donde lo lleva: es el que asoma en el contorno. Pecho y vientre, y brazos."""
    malla = cuerpo.data
    im = next(n for n in malla.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].links[0].from_node.image
    px = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(px)
    luz = px.reshape(im.size[1], im.size[0], -1)[..., :3].mean(-1)
    luz = luz[: luz.shape[0] // 4 * 4, : luz.shape[1] // 4 * 4]
    # Lo pintado es fino y oscuro: cuánto se aparta de su alrededor.
    fino = np.maximum(cara.borroso(luz, 14) - luz, 0) / np.maximum(cara.borroso(luz, 14), 0.05)
    mapa = cara.borroso(np.clip(fino * 5 - 0.35, 0, 1).astype(np.float32), 16)
    azar = np.random.default_rng(21)
    malla.calc_loop_triangles()
    P = np.array([w.co[:] for w in malla.vertices])
    N = np.array([n.vector[:] for n in malla.vertex_normals])
    T = np.array([t.vertices[:] for t in malla.loop_triangles])
    L = np.array([t.loops[:] for t in malla.loop_triangles])
    uv = np.zeros(len(malla.loops) * 2, np.float32)
    malla.uv_layers.active.data.foreach_get("uv", uv)
    U = uv.reshape(-1, 2)[L]
    area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    suyos = sastre.pesos_de(cuerpo)
    nombres = [k for k in suyos if suyos[k].max() > 0]
    W = np.stack([suyos[k] for k in nombres], 1)
    brazo = sum(W[:, j] for j, k in enumerate(nombres) if k.startswith(("brazo", "antebrazo")))
    mano = sum(W[:, j] for j, k in enumerate(nombres) if k.startswith(("mano", "dedo")))
    mat = bpy.data.materials["pelo"].copy()
    mat.name = "vello"
    salen = []
    for cual, n in enumerate(cuantos):
        i = azar.choice(len(T), n * 14, p=area / area.sum())
        r = np.sort(azar.uniform(0, 1, (len(i), 2)), 1)
        b = np.stack((r[:, 0], r[:, 1] - r[:, 0], 1 - r[:, 1]), 1)
        q = (U[i] * b[..., None]).sum(1)
        d = mapa[np.clip((q[:, 1] * mapa.shape[0]).astype(int), 0, mapa.shape[0] - 1), np.clip((q[:, 0] * mapa.shape[1]).astype(int), 0, mapa.shape[1] - 1)]
        deja = lambda v_: (v_[T[i]] * b).sum(1)
        sitio = (deja(brazo) > 0.5) if cual else (deja(brazo) < 0.35)
        d = np.clip((d - 0.05) / 0.30, 0, 1) * sitio * (deja(mano) < 0.3)
        if d.max() <= 0:
            continue
        k = azar.choice(len(i), min(n, int((d > 0).sum())), replace=False, p=d / d.sum())
        i, b, d = i[k], b[k], d[k]
        R, n_ = (P[T[i]] * b[..., None]).sum(1), (N[T[i]] * b[..., None]).sum(1)
        n_ /= np.linalg.norm(n_, axis=1, keepdims=True)
        x, z, lado = R[:, 0], R[:, 2], np.sign(R[:, 0])
        if cual:
            rumbo = np.column_stack((0.35 * lado, np.full(len(R), 0.25), np.full(len(R), -0.9)))
        else:  # Del esternón hacia fuera, arriba subiendo y abajo cayendo; en el vientre, hacia la línea del medio.
            vientre = np.array([v.suave(1.24, 1.18, c) for c in z])
            rumbo = np.column_stack((lado * (0.9 - 1.3 * vientre), np.zeros(len(R)), np.clip((z - 1.33) * 7, -0.9, 0.8) * (1 - vientre) - 0.8 * vientre))
        rumbo = rumbo + n_ * azar.uniform(0.1, 0.85, (len(R), 1)) + azar.normal(0, 0.38, (len(R), 3))
        largo = (azar.uniform(0.010, 0.018, len(R)) if cual else azar.uniform(0.013, 0.026, len(R))) * (0.65 + 0.35 * d)
        o = cara.peinar("vello-brazos" if cual else "vello-pecho", R, n_, rumbo, largo, 0.0013 if cual else 0.0015, 0.5, mat, azar, 3, riza=1.3 if not cual else 0.8, redondo=0.4)
        o.vertex_groups.clear()
        por = (W[T[i]] * b[..., None]).sum(1)
        corte = np.sort(por, 1)[:, -4][:, None]
        por = np.where(por >= corte, por, 0)
        por /= por.sum(1, keepdims=True)
        cada = len(o.data.vertices) // len(R)
        for j, nombre in enumerate(nombres):
            cuales = np.nonzero(por[:, j] > 0.004)[0]
            if len(cuales):
                g = o.vertex_groups.new(name=nombre)
                for c in cuales:
                    g.add(list(range(int(c) * cada, (int(c) + 1) * cada)), float(por[c, j]), "REPLACE")
        salen.append(o)
        print("VELLO", o.name, len(R))
    return salen


# --- Ropa -------------------------------------------------------------------


def cortar(bm, campo):
    """Deja solo donde `campo(p)` es positivo, con el borde justo en la línea en que vale cero."""
    valor = {w: campo(w.co) for w in bm.verts}
    nuevos = []
    for arista in list(bm.edges):
        p, q = arista.verts
        if (valor[p] > 0) != (valor[q] > 0) and valor[p] != valor[q]:
            _, w = bmesh.utils.edge_split(arista, p, min(max(valor[p] / (valor[p] - valor[q]), 0.02), 0.98))
            valor[w] = 0.0
            nuevos.append(w)
    bmesh.ops.connect_verts(bm, verts=nuevos)
    fuera = [f for f in bm.faces if sum(campo(w.co) for w in f.verts if valor.get(w) != 0.0) < 0]
    bmesh.ops.delete(bm, geom=fuera, context="FACES")


def prenda(cuerpo, nombre, campo, material, vueltas, holgura, cortes=1):
    """Copia el trozo de cuerpo donde `campo(p)` es positivo, lo alisa y lo separa de la piel."""
    objeto = cuerpo.copy()
    objeto.data = cuerpo.data.copy()
    objeto.name = objeto.data.name = nombre
    bpy.context.scene.collection.objects.link(objeto)
    piel = v.arbol(cuerpo)
    bm = bmesh.new()
    bm.from_mesh(objeto.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if campo(f.calc_center_median()) < -0.04], context="FACES")
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cortes, use_grid_fill=True, smooth=0.3)
    for _ in range(vueltas):
        bmesh.ops.smooth_vert(bm, verts=[w for w in bm.verts if not w.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    cortar(bm, campo)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0011)
    bm.normal_update()
    for w in bm.verts:
        w.co += w.normal * holgura(w.co)
    for _ in range(2):
        for w in bm.verts:
            pie, normal, _, _ = piel.find_nearest(w.co)
            falta = 0.004 - (w.co - pie).dot(normal)
            if falta > 0:
                w.co += normal * falta
    for f in bm.faces:
        f.smooth = True
        f.material_index = 0
    objeto.data.materials.clear()
    objeto.data.materials.append(material)
    bm.to_mesh(objeto.data)
    bm.free()
    return objeto


def cinta(cuerpo, nombre, material, ancho=0.042):
    """Una tira de cuero recta alrededor del tronco: del hombro derecho al costado izquierdo, por delante y por detrás."""
    piel = v.arbol(cuerpo)
    normal = Vector((0.794, 0, 0.607)).normalized()
    eje = Vector((0.607, 0, -0.794)).normalized()
    centro = normal * (0.819 / math.hypot(0.794, 0.607)) + eje * 0
    # El centro del aro, a la altura del pecho.
    centro += eje * (Vector((0, 0, 1.27)) - centro).dot(eje)
    vueltas, filas = 150, 7
    radios = np.zeros((filas, vueltas))
    rumbos = [eje * math.cos(a) + Vector((0, 1, 0)) * math.sin(a) for a in (2 * math.pi * j / vueltas for j in range(vueltas))]
    for i in range(filas):
        c = centro + normal * ancho * (i / (filas - 1) - 0.5)
        for j, r in enumerate(rumbos):
            choque = piel.ray_cast(c + r * 0.01, r, 0.5)
            radios[i, j] = choque[3] + 0.01 if choque[0] else np.nan
    for f in radios:
        mal = np.isnan(f)
        f[mal] = np.interp(np.nonzero(mal)[0], np.nonzero(~mal)[0], f[~mal])
    print("CINTA radio", radios.min().round(3), radios.max().round(3))
    # Tirante: salva los huecos en vez de meterse en ellos.
    lisos = np.stack([np.maximum(f, sum(np.roll(f, k) for k in range(-5, 6)) / 11) for f in radios])
    lisos = np.stack([sum(np.roll(f, k) for k in range(-3, 4)) / 7 for f in lisos]) + 0.012
    puntos = [centro + normal * ancho * (i / (filas - 1) - 0.5) + r * lisos[i, j] for i in range(filas) for j, r in enumerate(rumbos)]
    caras = [(i * vueltas + j, i * vueltas + (j + 1) % vueltas, (i + 1) * vueltas + (j + 1) % vueltas, (i + 1) * vueltas + j) for i in range(filas - 1) for j in range(vueltas)]
    malla = bpy.data.meshes.new(nombre)
    malla.from_pydata([tuple(p) for p in puntos], [], caras)
    c0 = malla.polygons[0]
    if c0.normal.dot(c0.center - centro) < 0:
        malla.flip_normals()
    malla.shade_smooth()
    malla.materials.append(material)
    objeto = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(objeto)
    return objeto


def engrosar(objeto, grueso):
    m = objeto.modifiers.new("grueso", "SOLIDIFY")
    m.thickness, m.offset = grueso, 1
    with bpy.context.temp_override(object=objeto, active_object=objeto):
        bpy.ops.object.modifier_apply(modifier="grueso")


BAJO_CAMISETA = 1.06
CAIDAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "caidas")


def guardadas(nombre, repetir, calcular):
    """La tela tarda minutos en caer: se guarda cómo quedó y solo se repite si se pide."""
    ruta = os.path.join(CAIDAS, nombre + ".npz")
    if nombre in repetir or not os.path.exists(ruta):
        os.makedirs(CAIDAS, exist_ok=True)
        np.savez_compressed(ruta, **{k: np.round(p * 20000).astype(np.int16) for k, p in calcular().items()})
    return {k: p.astype(np.float64) / 20000 for k, p in np.load(ruta).items()}


def trozo(objeto, vale):
    """Copia con solo las caras donde `vale(p)`: el maniquí, sin lo que engancharía la tela."""
    copia = objeto.copy()
    copia.data = objeto.data.copy()
    bpy.context.scene.collection.objects.link(copia)
    bm = bmesh.new()
    bm.from_mesh(copia.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not vale(f.calc_center_median())], context="FACES")
    bm.to_mesh(copia.data)
    bm.free()
    return copia


def vaqueros(cuerpo, zapatos, huesos, repetir):
    piernas = trozo(cuerpo, lambda p: p.z < 1.2 and abs(p.x) < 0.3)
    P, tela, caras, uv, datos = sastre.patron_vaqueros(piernas, huesos)
    paño = sastre.malla_de("vaqueros", P, caras)
    X = sastre.POSTURAS
    # De pie, se sienta y vuelve a levantarse (de ahí las marcas de rodillas e ingles); luego, cada postura.
    rodaje = [((0, 0, 0), 12, None), ((60, 75, 6), 3, None), ((0, 30, 0), 0, None), ((0, 0, 0), 22, "pie"), (X["media"], 14, "media"), (X["sentado"], 14, "sentado"), ((60, 60, 7), 0, None),
              (X["patada"], 14, "patada"), ((40, 30, 5), 0, None), ((0, 10, 3), 4, None), (X["talon"], 14, "talon"), ((0, 10, 3), 2, None), (X["atras"], 14, "atras")]
    fijo = sastre.suave(sastre.TALLE - sastre.PRETINA - 0.004, sastre.TALLE - sastre.PRETINA + 0.006, P[:, 2])
    mats = lambda *a: sastre.matrices(huesos, *a)
    bpy.ops.mesh.primitive_plane_add(size=3)
    suelo = bpy.context.object
    caidas = guardadas("vaqueros", repetir, lambda: sastre.ensayar(paño, tela, fijo, (piernas, zapatos, suelo), rodaje, mats))
    for o in (piernas, suelo):
        bpy.data.objects.remove(o, do_unlink=True)
    sastre.poner_uv(paño, uv)
    caidas = sastre.afinar(paño, {k: sastre.limar(paño.data, sastre.alisar(paño.data, p, 2), 12) for k, p in caidas.items()})
    reposo = caidas["pie"]
    pesos = sastre.heredar_pesos(paño, reposo, cuerpo, 24, lados=sastre.TIRO - 0.03)
    # Junto a la pretina, sin pliegues bruscos.
    sastre.apuntar(paño, reposo, caidas, pesos, mats, X, sastre.suave(sastre.TALLE - 0.12, sastre.TALLE - 0.05, reposo[:, 2]))
    color, relieve = sastre.dibujo_vaquero(datos, VAQUERO)
    paño.data.materials.append(sastre.tejido("vaquero", sastre.imagen("vaquero", color), sastre.imagen("vaquero-relieve", relieve, False), 0.86))
    sastre.sombrear(paño, reposo)
    sastre.dobladillo(paño, 0.0022, 0.012)
    return paño


def camiseta_caida(cuerpo, campo, borde, huesos, repetir):
    color, relieve = sastre.dibujo_punto(VERDE)
    mat = sastre.tejido("algodon", sastre.imagen("algodon", color), sastre.imagen("algodon-relieve", relieve, False), 0.9, 0.6)
    # Suelta por el vientre y ajustada en el pecho y los hombros.
    paño = prenda(cuerpo, "camiseta", campo, mat, 26, lambda p: 0.006 + 0.012 * v.suave(1.30, 1.16, p.z), cortes=2)
    bm = bmesh.new()
    bm.from_mesh(paño.data)
    # Solo el trozo grande, sin caras rotas: si no, no la rehace.
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.dissolve_degenerate(bm, dist=0.0008, edges=bm.edges[:])
    for _ in range(4):  # Ni aristas con más de dos caras, ni puntos en que solo se tocan dos picos.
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
            for e in g.edges:
                for h in e.link_faces:
                    if h not in vistos:
                        vistos.add(h)
                        cola.append(h)
        trozos.append(isla)
    trozos.sort(key=len)
    print("CUADROS trozos", [len(i) for i in trozos], flush=True)
    bmesh.ops.delete(bm, geom=[f for i in trozos[:-1] for f in i], context="FACES")
    bmesh.ops.delete(bm, geom=[w for w in bm.verts if not w.link_faces], context="VERTS")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(paño.data)
    bm.free()
    antes = len(paño.data.polygons)
    # La malla del cuerpo tiene remolinos en el pecho y la tela los copiaría: se rehace en cuadros iguales. Se guarda, porque
    # el menor cambio en el cuello da otros cuadros y las caídas guardadas ya no valdrían.
    ruta = os.path.join(CAIDAS, "camiseta-cuadros.npz")
    if "camiseta" in repetir or not os.path.exists(ruta):
        bpy.ops.object.select_all(action="DESELECT")
        paño.select_set(True)
        bpy.context.view_layer.objects.active = paño
        bpy.ops.object.quadriflow_remesh(use_mesh_symmetry=False, use_preserve_boundary=True, use_preserve_sharp=False, mode="FACES", target_faces=5200, seed=1)
        if len(paño.data.polygons) == antes:
            raise RuntimeError("No se ha podido rehacer la malla de la camiseta")
        limpio = sastre.limar(paño.data, np.array([w.co[:] for w in paño.data.vertices]))
        caras = np.array([(*f.vertices, -1)[:4] for f in paño.data.polygons], np.int32)
        np.savez_compressed(ruta, puntos=limpio.astype(np.float32), caras=caras)
    guardado = np.load(ruta)
    malla = bpy.data.meshes.new("camiseta")
    malla.from_pydata(guardado["puntos"].tolist(), [], [[int(i) for i in f if i >= 0] for f in guardado["caras"]])
    paño.data = malla
    paño.data.shade_smooth()
    paño.data.materials.clear()
    paño.data.materials.append(mat)
    print("CUADROS camiseta", len(paño.data.polygons), flush=True)
    P = np.array([w.co[:] for w in paño.data.vertices])
    paño.vertex_groups.clear()
    sobra = 1 + 0.055 * sastre.suave(1.36, 1.2, P[:, 2])
    tela = np.column_stack((P[:, 0] * sobra, P[:, 1] * sobra, 1.40 + (P[:, 2] - 1.40) * np.where(P[:, 2] < 1.40, 1.06, 1)))
    X = sastre.POSTURAS_TORSO
    rodaje = [((0, 0, 0), 10, None), ((18, 25, 0), 2, None), ((-18, 0, 20), 2, None), ((0, 0, 0), 20, "pie"), (X["giro_i"], 14, "giro_i"), ((0, 0, 0), 2, None), (X["giro_d"], 14, "giro_d"), ((0, 0, 0), 2, None),
              (X["delante"], 14, "delante"), (X["detras"], 14, "detras"), ((0, 0, 0), 2, None), (X["brazos"], 16, "brazos")]
    fijo = np.maximum(sastre.suave(1.41, 1.46, P[:, 2]), 0.7 * np.array([v.suave(0.02, 0.0, borde(Vector(p))) for p in P]))
    mats = lambda *a: sastre.matrices_torso(huesos, *a)
    tronco = trozo(cuerpo, lambda p: 0.9 < p.z < 1.56 and abs(p.x) < 0.42)
    # Lo sujeto se mueve con el cuerpo: por eso lleva ya sus pesos.
    caidas = guardadas("camiseta", repetir, lambda: sastre.ensayar(paño, tela, fijo, (tronco,), rodaje, mats, sigue=sastre.heredar_pesos(paño, P, cuerpo, 6), bending_stiffness=0.6, mass=0.2))
    paño.vertex_groups.clear()
    bpy.data.objects.remove(tronco, do_unlink=True)
    cose = sastre.afinar(paño, {"corte": P, **{k: sastre.limar(paño.data, sastre.sin_pellizcos(paño.data, sastre.alisar(paño.data, p, 2), 1.28)) for k, p in caidas.items()}})
    P, caidas = cose.pop("corte"), cose
    reposo = caidas["pie"]
    pesos = sastre.heredar_pesos(paño, reposo, cuerpo, 10)
    # Ribete en el cuello y las sisas.
    paño.data.vertices.foreach_set("co", reposo.astype(np.float32).ravel())
    paño.data.update()
    normal = np.array([n.vector[:] for n in paño.data.vertex_normals])
    realce = 0.0011 * np.array([v.suave(0.013, 0.010, borde(Vector(p))) for p in P])[:, None]
    reposo = reposo + normal * realce
    caidas = {k: p + normal * realce for k, p in caidas.items()}
    sastre.apuntar(paño, reposo, caidas, pesos, mats, X, 0.8 * sastre.suave(BAJO_CAMISETA + 0.04, BAJO_CAMISETA, reposo[:, 2]))
    sastre.uv_torso(paño)
    sastre.sombrear(paño, reposo)
    entera = paño.data.copy()
    sastre.dobladillo(paño, 0.0018, 0.008)
    lisa = bpy.data.objects.new("lisa", entera)
    return lisa, reposo


def vestir(cuerpo, zapatos, huesos, repetir=(), cabeza=None):
    """Camiseta corta sin mangas, vaqueros anchos y la correa de la espada, ya con las medidas del muñeco."""
    a_blender = lambda p: Vector((p[0], -p[2], p[1]))
    hombro = a_blender(huesos["brazo_i"]["va"])
    brazo = (a_blender(huesos["antebrazo_i"]["va"]) - hombro).normalized()

    def ribete(p):
        """Lo que falta para la sisa o el escote."""
        q = Vector((abs(p.x), p.y, p.z)) - hombro
        a_lo_largo = q.dot(brazo)
        manga = max(0.08 - a_lo_largo, (q - brazo * a_lo_largo).length - 0.10)
        sisa = float(np.interp(p.z, (1.24, 1.265, 1.29, 1.33, 1.38, 1.5), (0.32, 0.245, 0.2, 0.172, 0.157, 0.15))) - abs(p.x)
        # Escote redondo, más bajo por delante que por la nuca.
        escote = math.hypot(p.x, min(p.z - 1.515 - 0.2 * p.y, 0)) - 0.083
        # El tope, para no coger la barbilla; por los hombros pasa entera de delante a detrás.
        return min(1.5 + 0.6 * min(p.y, 0) + 0.09 * v.suave(0.066, 0.088, abs(p.x)) - p.z, manga, sisa, escote)

    def camiseta(p):
        return min(p.z - BAJO_CAMISETA, ribete(p))

    def correa(p):
        """La que sujeta la espada: del hombro derecho al costado izquierdo, por delante y por detrás."""
        return min(camiseta(p) + 0.01, 0.021 - abs(0.794 * p.x + 0.607 * p.z - 0.819))

    cuero = v.material("cuero", rugosidad=0.6, color=(0.045, 0.024, 0.014))
    lisa, reposo = camiseta_caida(cuerpo, camiseta, ribete, huesos, repetir)
    tira = cinta(cuerpo, "correa", cuero)
    P = sastre.seguir(tira, np.array([w.co[:] for w in tira.data.vertices]), lisa, reposo, 0.0055)
    tira.data.vertices.foreach_set("co", P.astype(np.float32).ravel())
    tira.data.update()
    sastre.heredar_pesos(tira, P, cuerpo, 8)
    engrosar(tira, 0.0035)
    bpy.data.objects.remove(lisa, do_unlink=True)
    vaqueros(cuerpo, zapatos, huesos, repetir)
    # La piel que tapa la ropa se borra, menos la que queda junto al borde; el cuerpo y la cabeza se solapan ahí debajo.
    cuello = lambda p: math.hypot(p.x, min(p.z - 1.515 - 0.2 * p.y, 0)) - 0.083
    tapada = lambda p: p.z < 0.95 and abs(p.x) < 0.33 or camiseta(p) > 0.03
    for piel, sobra in ((cuerpo, lambda p: tapada(p) or cuello(p) < 0.012 and p.z > 1.445), (cabeza, lambda p: cuello(p) > 0.026)):
        bm = bmesh.new()
        bm.from_mesh(piel.data)
        # Y la que queda bajo el borde se hunde un poco, para que no asome al doblarse.
        bm.normal_update()
        for w in bm.verts:
            p = w.co
            cintura = v.suave(sastre.TALLE + 0.004 + 0.02 * v.suave(-0.05, 0.08, p.y), sastre.TALLE - 0.025, p.z) if abs(p.x) < 0.33 else 0
            hunde = 0.014 * max(v.suave(0.0, 0.022, camiseta(p)), cintura)
            if piel is cuerpo and p.z > 1.36 and abs(p.x) < 0.13:  # Donde se monta el cuello de la cabeza, el cuerpo va por debajo.
                hunde = max(hunde, 0.006 * v.suave(0.027, 0.014, cuello(p)))
            w.co -= w.normal * hunde
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if sobra(f.calc_center_median())], context="FACES")
        bm.to_mesh(piel.data)
        bm.free()


# ---------------------------------------------------------------------------


def argumentos():
    propios = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--glb")
    p.add_argument("--blend")
    p.add_argument("--capturas")
    p.add_argument("--telas", default="", help="vaqueros,camiseta: las que se vuelven a dejar caer")
    return p.parse_args(propios)


def main():
    args = argumentos()
    for objeto in list(bpy.data.objects):
        bpy.data.objects.remove(objeto, do_unlink=True)
    cuerpo = base.crear_humana(PIEL, CEJAS, "luchador", FENOTIPO, RASGOS, LADOS)
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.assetservice import AssetService
    HumanService.add_mhclo_asset(AssetService.find_asset_absolute_path(CALZADO + ".mhclo", "clothes"), cuerpo, asset_type="Clothes", subdiv_levels=0, material_type="GAMEENGINE")
    base.fijar_forma(cuerpo)
    viejo = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    base.arreglar_materiales()
    huesos = esqueleto(viejo)
    antes = set(bpy.data.objects)
    cabeza, m = cara.hacer(cuerpo)
    de_cabeza = [o for o in bpy.data.objects if o not in antes and o.type == "MESH"]
    punta = min((w for w in cabeza.data.vertices if abs(w.co.z - m.barbilla) < 0.006 and abs(w.co.x) < 0.01), key=lambda w: w.co.y).index
    mallas = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in mallas:
        encajar(o, huesos)
    zapatos = next(o for o in mallas if "shoes" in o.name)
    agrandar_cabeza(de_cabeza, huesos)
    vaqueros(cuerpo, zapatos, huesos, args.telas.split(","))
    esculpir(cuerpo)
    cuerpo.data.materials.append(piel_del_cuerpo(TONO_CUERPO))
    unir_cuello(cuerpo, cabeza, cabeza.data.vertices[punta].co.z)
    vello(cuerpo)
    bpy.data.objects.remove(viejo, do_unlink=True)
    for o in list(bpy.data.objects):
        if o.type not in ("MESH",):
            bpy.data.objects.remove(o, do_unlink=True)
    mallas = [o for o in bpy.data.objects if o.type == "MESH"]
    montar(huesos, mallas)
    for o in mallas:
        print("MALLA", o.name, len(o.data.polygons), [m.name for m in o.data.materials])
    altura = max(w.co.z for w in cuerpo.data.vertices)
    print(f"ALTURA {altura:.3f} m")
    if args.capturas:
        base.estudio()
        fotos(args.capturas, altura)
    if args.blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend))
    if args.glb:
        exportar(args.glb)


def exportar(ruta):
    for o in [o for o in bpy.data.objects if "teeth" in o.name]:
        bpy.data.objects.remove(o)
    for imagen in bpy.data.images:
        tope = 4096 if imagen.name == "piel" else 2048
        if max(imagen.size) > tope:
            f = tope / max(imagen.size)
            imagen.scale(int(imagen.size[0] * f), int(imagen.size[1] * f))
    os.makedirs(os.path.dirname(os.path.abspath(ruta)), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(ruta), export_format="GLB", export_apply=False, export_image_format="WEBP", export_image_quality=85,
                              export_lights=False, export_cameras=False, export_animations=False, export_extras=True, export_attributes=True, export_vertex_color="ACTIVE",
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_generic_quantization=12, export_influence_nb=4)
    print("GLB", os.path.getsize(ruta) // 1024, "KB")


def fotos(carpeta, altura):
    escena = bpy.context.scene
    camara = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    escena.collection.objects.link(camara)
    escena.camera = camara
    escena.render.resolution_x, escena.render.resolution_y = 560, 1000
    for nombre, giro in (("frente", 0), ("tres-cuartos", 40), ("lado", 90), ("espalda", 180)):
        a = math.radians(giro)
        z = altura * 0.5
        camara.data.lens = 85
        camara.location = (math.sin(a) * 6.2, -math.cos(a) * 6.2, z)
        camara.rotation_euler = (Vector((0, 0, z)) - camara.location).to_track_quat("-Z", "Y").to_euler()
        escena.render.filepath = os.path.join(os.path.abspath(carpeta), f"luchador-{nombre}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()

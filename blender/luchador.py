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
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cara
import protagonista as base
import camiseta
import cuero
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
VAQUERO = (0.030, 0.030, 0.037)
TALLO = 1.005  # Hasta dónde baja el cuerpo por dentro del pantalón.

# --- El esqueleto del juego ---------------------------------------------------
# Todo lo de aquí va en los ejes del juego: metros, Y arriba, mira hacia +Z y su izquierda es +X.

ESCALA = 0.945  # De la estatura de MPFB a la del muñeco.
H = "mixamorig:"
LADOS_JUEGO = (("i", "Left", 1), ("d", "Right", -1))
DEDOS = ("Index", "Middle", "Ring", "Pinky", "Thumb")
# Las articulaciones del muñeco, de pie: ver las medidas de src/muneco.ts.
EN_ESPALDA = np.array((-0.16, 0.36, -0.144))
CADERA, CINTURA, PECHO, CUELLO = 0.94, 1.06, 1.19, 1.51
HOMBRO, CLAVICULA, ALTO_HOMBRO = 0.215, 0.045, 1.41
BRAZO, ANTEBRAZO, INGLE, MUSLO, PANTORRILLA = 0.29, 0.26, 0.095, 0.48, 0.46
# El cuerpo se esculpió con las piernas más cortas y todas las alturas de estos guiones cuentan desde aquel suelo: el de ahora está más abajo, y al
# acabar sube todo eso (`montar`). Lo que se vuelca del juego (esculpir_*.py, calcar_piel.py) trae ya la subida, y allí se resta.
SUBE = sastre.SUBE


# Los huesos en que se reparte lo que se tuercen brazo y antebrazo, y cuánto lleva cada uno; `brazo` y `antebrazo` aparte.
TRAMOS_BRAZO, REPARTE_BRAZO = ("brazoS", "brazoT", "brazoU"), (0.2, 0.47, 0.73)
TRAMOS_ANTEBRAZO, REPARTE_ANTEBRAZO = ("antebrazoT", "antebrazoU", "antebrazoG"), (0.33, 0.67, 1.0)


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
    # La funda, donde va la espada a la espalda (EN_ESPALDA y `vaina`, en src/muneco.ts): el eje Z, hacia la punta.
    hoja = unidad(np.array((0.42, -0.85, -0.035)))
    plano = unidad(np.array((0, 0, 1.0)) - hoja * hoja[2])
    poner("funda", "pecho", (0, 0, 0), np.array((0, PECHO, 0)) + EN_ESPALDA, np.column_stack((plano, np.cross(hoja, plano), hoja)))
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
        # Lo que se tuerce el brazo se reparte de arriba abajo (REPARTE, en src/cuerpo.ts): junto, la carne se retuerce como un caramelo.
        for hueso, parte in zip(TRAMOS_BRAZO, REPARTE_BRAZO):
            poner(f"{hueso}_{s}", "hombro_" + s, hombro, va, torcer(a, recto, parte), largo)
        poner("brazo_" + s, "hombro_" + s, hombro, va, a, largo)
        # Los de en medio giran la mitad: así, al levantar o doblar el brazo, la carne no se estrangula (ver `mediar`).
        poner("brazoM_" + s, "hombro_" + s, hombro, va, torcer(a, recto, REPARTE_BRAZO[0]), largo)
        va = va - a[:, 1] * BRAZO
        largo = ANTEBRAZO / np.linalg.norm(muneca - codo)
        poner("antebrazo_" + s, "brazo_" + s, codo, va, b, largo)
        poner("antebrazoM_" + s, "brazo_" + s, codo, va, b, largo)
        for hueso, parte in zip(TRAMOS_ANTEBRAZO, REPARTE_ANTEBRAZO):
            poner(f"{hueso}_{s}", "brazo_" + s, codo, va, b @ solo_vuelta(b.T @ c, parte), largo)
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
        poner("musloM_" + s, "pelvis", ingle, va, torcer(a, recto, 0), largo)  # Gira la mitad (ver `mediar_ingle`).
        poner("muslo_" + s, "pelvis", ingle, va, a, largo)
        va = va - a[:, 1] * MUSLO
        poner("pierna_" + s, "muslo_" + s, rodilla, va, b, PANTORRILLA / np.linalg.norm(tobillo - rodilla))
        va = va - b[:, 1] * PANTORRILLA
        poner("pie_" + s, "pierna_" + s, tobillo, va)
        punta = donde(lado + "ToeBase")
        poner("punta_" + s, "pie_" + s, punta, va + punta - tobillo)
    return huesos


def solo_vuelta(giro, parte=1.0):
    """La parte de ese giro que es torcerse sobre su propio eje, o solo un trozo de ella."""
    q = Matrix(giro.tolist()).to_quaternion()
    q.x = q.z = 0
    q.normalize()
    return np.array(Matrix.Identity(3).to_quaternion().slerp(q, parte).to_matrix())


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
    for o in objetos:
        o.data.transform(Matrix.Translation((0, 0, SUBE)))
    for h in huesos.values():
        h["va"] = h["va"] + (0, SUBE, 0)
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
CABEZA_SUBE = np.array((0, 0.002, -0.007))  # En el juego se le mira desde arriba: más baja, la barba le taparía el cuello.
CABEZA_BAJA = math.radians(3.4)  # Lo que mira hacia abajo, girando desde la punta de la nariz: sin esto, de perfil, cejas y orejas quedan caídas.
CABEZA_GRANDE = 1.21  # Con los huesos del muñeco, la cabeza de MPFB queda pequeña para las láminas.


def agrandar_cabeza(objetos, huesos):
    """La cabeza con todo lo que lleva, desde donde nace el cuello."""
    c = huesos["cuello"]["va"]
    centro = np.array((c[0], -c[2], c[1]))
    nariz = min((w.co for o in objetos if o.name == "cabeza" for w in o.data.vertices), key=lambda p: p.y)
    nariz = centro + (np.array(nariz) - centro) * CABEZA_GRANDE + CABEZA_SUBE
    s, k = math.sin(CABEZA_BAJA), math.cos(CABEZA_BAJA)
    gira = np.array(((1, 0, 0), (0, k, -s), (0, s, k)))
    for o in objetos:
        P = np.array([w.co[:] for w in o.data.vertices])
        P = centro + (P - centro) * CABEZA_GRANDE + CABEZA_SUBE
        o.data.vertices.foreach_set("co", (nariz + (P - nariz) @ gira.T).astype(np.float32).ravel())
        o.data.update()


# Las manos de MPFB se quedan pequeñas para las de las láminas: cuánto crecen, y lo gordos que son de más los dedos y el pulgar, que es más corto.
MUNECA_GORDA = 0.12  # Lo que crece de canto.
MANO_GRANDE, DEDO_GORDO, PULGAR_GORDO, PULGAR_CORTO = 1.17, 1.08, 1.14, 0.9
ANCHO_NUDILLO = 0.0009
NUDILLO = 0.0036  # Lo que abultan, por fuera, donde se dobla cada dedo.


def agrandar_manos(objetos, huesos):
    """La carne de las manos con lo que lleva encima, y sus huesos, desde la muñeca."""
    lleva = {}
    for s, _, _ in LADOS_JUEGO:
        for k in ["mano_" + s] + [f"dedo{d}{j}_{s}" for d in range(5) for j in range(3)]:
            h = huesos[k]
            pulgar, dedo = k.startswith("dedo4"), k.startswith("dedo")
            largo = MANO_GRANDE * (PULGAR_CORTO if pulgar else 1)
            grueso = MANO_GRANDE * (PULGAR_GORDO if pulgar else DEDO_GORDO if dedo else 1)
            M = h["giro"] @ np.diag((grueso, largo, grueso)) @ h["giro"].T
            va = h["va"]
            if dedo:
                antes, A, luego = lleva[h["padre"]]
                va = luego + A @ (h["va"] - antes)
            lleva[k] = (h["va"], M, va)
    for o in objetos:
        P = np.array([al_juego(w.co) for w in o.data.vertices])
        nuevo = P.copy()
        for k, w in sastre.pesos_de(o).items():
            if k in lleva:
                antes, M, va = lleva[k]
                nuevo += w[:, None] * ((P - antes) @ M.T + va - P)
        pesos = sastre.pesos_de(o)
        for s, _, signo in LADOS_JUEGO:
            suyo = [sum(pesos.get(f"dedo{d}{j}_{s}", np.zeros(len(P))) for j in range(3)) for d in range(4)]
            for d in range(4):
                for j, alto in ((0, 1.25), (1, 1.0), (2, 0.5)):
                    h = huesos[f"dedo{d}{j}_{s}"]
                    fuera = h["giro"][:, 0] * signo  # El dorso: la palma mira al cuerpo.
                    q = nuevo - lleva[f"dedo{d}{j}_{s}"][2]
                    cerca = np.exp(-((q @ h["giro"][:, 1] / 0.0065) ** 2) - (q @ h["giro"][:, 2] / 0.0075) ** 2) * (np.abs(q @ fuera - 0.008) < 0.02)
                    nuevo += (NUDILLO * alto * cerca * rampa(0.0, 0.007, q @ fuera))[:, None] * fuera
                    if j:  # El dedo, más ancho en cada nudillo que entre ellos.
                        eje = h["giro"][:, 1]
                        ronda = q - (q @ eje)[:, None] * eje
                        lejos = np.linalg.norm(ronda, axis=1)
                        hincha = ANCHO_NUDILLO * (np.exp(-((q @ eje / 0.005) ** 2)) - 0.8 * np.exp(-(((q @ eje + 0.012) / 0.006) ** 2)))
                        nuevo += (hincha * suyo[d] * (lejos < 0.016) / np.maximum(lejos, 1e-4))[:, None] * ronda
        o.data.vertices.foreach_set("co", np.stack((nuevo[:, 0], -nuevo[:, 2], nuevo[:, 1]), 1).astype(np.float32).ravel())
        o.data.update()
    for k, (_, _, va) in lleva.items():
        huesos[k]["va"] = va


def engordar_munecas(objetos, huesos):
    """De canto, la muñeca se quedaba en 47 mm: tan fina que parecía de otro."""
    for o in objetos:
        P = np.array([al_juego(w.co) for w in o.data.vertices])
        pesos = sastre.pesos_de(o)
        for s, _, _ in LADOS_JUEGO:
            suyo = np.clip(sum((w for k, w in pesos.items() if k.endswith("_" + s) and k.startswith(("antebrazo", "mano"))), np.zeros(len(P))), 0, 1)
            G, q = huesos["antebrazo_" + s]["giro"], P - huesos["mano_" + s]["va"]
            largo, canto = q @ G[:, 1], G[:, 0]
            P += (suyo * MUNECA_GORDA * np.exp(-((largo - 0.012) / np.where(largo > 0.012, 0.075, 0.045)) ** 2) * (q @ canto))[:, None] * canto
        o.data.vertices.foreach_set("co", np.stack((P[:, 0], -P[:, 2], P[:, 1]), 1).astype(np.float32).ravel())
        o.data.update()


def ablandar_nudillos(cuerpo, veces=8):
    """Los pesos de la mano, más repartidos: si no, al levantar el pulgar la piel de su base se arruga como un papel."""
    pesos = sastre.pesos_de(cuerpo)
    nombres = [k for k in pesos if k.startswith(("mano", "dedo"))]
    W = np.stack([pesos[k] for k in nombres], 1)
    n = len(W)
    lados = np.array([e.vertices[:] for e in cuerpo.data.edges])
    vecinos = np.maximum(np.bincount(lados.ravel(), minlength=n), 1)[:, None]
    toca = W.sum(1) > 0.999
    pulgar = sum(W[:, i] for i, k in enumerate(nombres) if k.startswith("dedo4")) > 0.02
    for v in range(veces * 3):
        media = np.stack([np.bincount(lados[:, 0], a[lados[:, 1]], n) + np.bincount(lados[:, 1], a[lados[:, 0]], n) for a in W.T], 1) / vecinos
        aqui = toca & (pulgar | (v < veces))
        W[aqui] = 0.4 * W[aqui] + 0.6 * media[aqui]
        pulgar = pulgar | (W[:, [i for i, k in enumerate(nombres) if k.startswith("dedo4")]].sum(1) > 0.02)
    corte = np.sort(W, 1)[:, -4][:, None]
    W = np.where(W >= corte, W, 0)
    W[toca] /= W[toca].sum(1, keepdims=True)
    for i, k in enumerate(nombres):
        g = cuerpo.vertex_groups[k]
        for v in np.nonzero(toca)[0]:
            if W[v, i] > 0.002:
                g.add([int(v)], float(W[v, i]), "REPLACE")
            elif pesos[k][v] > 0:
                g.remove([int(v)])


def escalonar(W, nombres, X, huesos):
    """El peso del brazo y el del antebrazo, repartidos a lo largo entre los huesos que se tuercen cada vez más."""
    col = {k: W[:, i] for i, k in enumerate(nombres)}
    for s in "id":
        for raiz, cadena, suyos, largo, desde, hasta in (("brazo_", TRAMOS_BRAZO + ("brazo",), ("brazoS", "brazo"), BRAZO, 0.02, 0.86), ("antebrazo_", ("antebrazo",) + TRAMOS_ANTEBRAZO, ("antebrazo", "antebrazoG"), ANTEBRAZO, 0.12, 0.93)):
            h = huesos[raiz + s]
            t = -((X - h["va"]) @ h["giro"][:, 1]) / largo
            u = np.clip((t - desde) / (hasta - desde), 0, 1) * (len(cadena) - 1)
            total = sum(col[f"{k}_{s}"] for k in suyos)
            for i, k in enumerate(cadena):
                col[f"{k}_{s}"] = total * np.clip(1 - np.abs(u - i), 0, 1)
    return np.stack(list(col.values()), 1), list(col)


SUAVE_INGLE = 60


def a_la_pelvis(pesos, cuanto):
    """La cintura se queda con la pelvis: si la arrastra el muslo, en las patadas la pretina se arruga y asoma la cadera."""
    for s in "id":
        for k in ("muslo_" + s, "musloS_" + s):
            if k in pesos:
                pesos["pelvis"] = pesos["pelvis"] + pesos[k] * cuanto
                pesos[k] = pesos[k] * (1 - cuanto)


def mediar_ingle(paño, pesos, P):
    """De la cadera al muslo se pasa poco a poco y por un hueso que gira la mitad: en las patadas, todo el estirón se lo llevaban unos centímetros de
    tela y la entrepierna quedaba como chicle."""
    zona = (rampa(sastre.TIRO - 0.10, sastre.TIRO, P[:, 2]) * rampa(sastre.TALLE - 0.03, sastre.TALLE - 0.10, P[:, 2]))[:, None]
    e = np.array([a.vertices[:] for a in paño.data.edges])
    cuantos = np.maximum(np.bincount(e.ravel(), minlength=len(P)), 1)[:, None]
    nombres = list(pesos)
    W = np.stack([pesos[k] for k in nombres], 1)
    for _ in range(SUAVE_INGLE):
        media = np.stack([np.bincount(e[:, 0], w[e[:, 1]], len(P)) + np.bincount(e[:, 1], w[e[:, 0]], len(P)) for w in W.T], 1) / cuantos
        W += 0.6 * zona * (media - W)
    pesos = {k: W[:, i] for i, k in enumerate(nombres)}
    for s in "id":
        suyos = [k for k in ("muslo_" + s, "musloS_" + s) if k in pesos]
        muslo = sum(pesos[k] for k in suyos)
        suma = muslo + pesos["pelvis"]
        t = muslo / np.maximum(suma, 1e-6)
        medio = np.minimum(1 - np.abs(2 * t - 1), np.minimum(t, 1 - t) * 2)
        pesos["musloM_" + s] = suma * medio
        for k in suyos:
            pesos[k] = pesos[k] * np.clip(2 * t - 1, 0, 1) / np.maximum(t, 1e-6)
        pesos["pelvis"] = pesos["pelvis"] * np.clip(1 - 2 * t, 0, 1) / np.maximum(1 - t, 1e-6)
    W = np.stack(list(pesos.values()), 1)
    W = np.where(W >= np.sort(W, 1)[:, -4][:, None], W, 0)
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return {k: W[:, i] for i, k in enumerate(pesos)}


def mediar(W, nombres):
    """Entre el tronco y el brazo, y entre el brazo y el antebrazo, lo que se repartían los dos pasa por el hueso de en medio."""
    nombres = list(nombres)
    col = {k: W[:, i] for i, k in enumerate(nombres)}
    for s in "id":
        brazo = [f"{k}_{s}" for k in TRAMOS_BRAZO + ("brazo",)]
        ante = [f"{k}_{s}" for k in ("antebrazo",) + TRAMOS_ANTEBRAZO + ("mano",)]
        for medio, hijos, otros in (("brazoM_" + s, brazo, [k for k in nombres if k not in brazo + ante]), ("antebrazoM_" + s, ante[:-1], brazo)):
            H_, T_ = sum(col[k] for k in hijos), sum(col[k] for k in otros)
            suma = H_ + T_
            t = np.where(suma > 1e-6, H_ / np.maximum(suma, 1e-6), 0)
            hijo, tronco = np.maximum(2 * t - 1, 0), np.maximum(1 - 2 * t, 0)
            for ks, antes, ahora in ((hijos, H_, hijo), (otros, T_, tronco)):
                f = np.where(antes > 1e-6, ahora * suma / np.maximum(antes, 1e-6), 0)
                for k in ks:
                    col[k] = col[k] * f
            col[medio] = suma * (1 - hijo - tronco)
    salen = list(col)
    W = np.stack([col[k] for k in salen], 1)
    corte = np.sort(W, 1)[:, -4][:, None]
    W = np.where(W >= corte, W, 0)
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9), salen


def ablandar_hombro(W, X, F, veces=70):
    """Del tronco al brazo se pasa más poco a poco: con el brazo en alto, el hombro hacía un pico y la axila una arruga dura."""
    lados = np.unique(np.sort(np.concatenate([F[:, [i, (i + 1) % F.shape[1]]] for i in range(F.shape[1])]), 1), axis=0)
    lados = lados[lados[:, 0] != lados[:, 1]]
    n = len(X)
    vecinos = np.maximum(np.bincount(lados.ravel(), minlength=n), 1)
    lejos = np.sqrt((np.abs(X[:, 0]) - 0.20) ** 2 + (X[:, 1] - 1.37) ** 2 + X[:, 2] ** 2)
    detras = 1 - rampa(-0.05, 0.01, X[:, 2])  # Por la espalda, más ancho: con el codo atrás se abría un hoyo junto al omóplato.
    cuanto = 0.6 * (1 - rampa(0.11, 0.18, lejos - 0.035 * detras))
    usados = np.nonzero(W[cuanto > 0].max(0) > 0)[0]
    for _ in range(veces):
        for k in usados:
            w = W[:, k]
            media = (np.bincount(lados[:, 0], w[lados[:, 1]], n) + np.bincount(lados[:, 1], w[lados[:, 0]], n)) / vecinos
            W[:, k] = w + cuanto * (media - w)
    return W


def esculpir(cuerpo, huesos):
    """Cambia la malla de MPFB por la esculpida, que ya está en las medidas del muñeco, con su piel."""
    q = np.load(os.path.join(FIGURA, "cuerpo.npz"))
    X, F, uv, W = q["X"], q["F"], q["UV"], q["W"].astype(np.float64)
    pesos = dict(zip([str(k) for k in q["nombres"]], W.T))
    a_la_pelvis(pesos, rampa(TALLO - 0.10, TALLO - 0.04, X[:, 1]))
    W = ablandar_hombro(np.stack(list(pesos.values()), 1), X, F)
    W, nombres = mediar(*escalonar(W, list(pesos), X, huesos))
    malla = bpy.data.meshes.new(cuerpo.data.name)
    malla.from_pydata(np.stack((X[:, 0], -X[:, 2], X[:, 1]), 1).tolist(), [], F.tolist())
    # Alguna cara del cuello se quedó sin dibujo: el color de la que tiene al lado.
    centros = X[F].mean(1)
    con = np.nonzero(uv[:, 0, 0] >= 0)[0]
    for i in np.nonzero((uv[:, 0, 0] < 0) & (centros[:, 1] > 1.40) & (centros[:, 1] < 1.60) & (abs(centros[:, 0]) < 0.14))[0]:
        uv[i] = uv[con[((centros[con] - centros[i]) ** 2).sum(1).argmin()]].mean(0)
    malla.uv_layers.new(name="UVMap").data.foreach_set("uv", uv.astype(np.float32).ravel())
    malla.shade_smooth()
    cuerpo.data = malla
    cuerpo.vertex_groups.clear()
    for i, k in enumerate(nombres):
        cuales = np.nonzero(W[:, i] > 0.002)[0]
        if len(cuales):
            grupo = cuerpo.vertex_groups.new(name=str(k))
            for w in cuales:
                grupo.add([int(w)], float(W[w, i]), "REPLACE")
    afinar(cuerpo, huesos["brazo_d"])
    return cuerpo


AFINA = 0.0065  # Los lados más cortos no se parten: en los pezones y las clavículas salían miles de triángulos de más.


def afinar(cuerpo, brazo):
    """Más malla en los hombros, los brazos y el costado: es donde se esculpe la postura de victoria."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    lado = np.sign(brazo["va"][0])

    def dentro(co):
        p = np.array(al_juego(co))
        p[0] = lado * abs(p[0])
        largo = -(p - brazo["va"]) @ brazo["giro"][:, 1]
        lejos = np.linalg.norm(p - brazo["va"])
        costillas = 0.04 < abs(p[0]) < 0.22 and 1.05 < p[1] < 1.35 and p[2] > -0.05
        return p[0] * brazo["va"][0] > 0.005 and (costillas or lejos < 0.19 or (0 < largo < BRAZO * 1.02 and np.linalg.norm(p - brazo["va"] + brazo["giro"][:, 1] * largo) < 0.11))

    cuales = {w for w in bm.verts if dentro(w.co)}
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.verts[0] in cuales and e.verts[1] in cuales and e.calc_length() > AFINA], cuts=1, use_grid_fill=True, smooth=0.6)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(cuerpo.data)
    bm.free()
    print("AFINA", len(cuales), "->", len(cuerpo.data.vertices))


def respirar(objetos):
    """Lo que se hinchan el pecho y el vientre al coger aire (src/expresion.ts), en los ejes del juego."""
    s = lambda a, b, x: rampa(0, 1, (x - a) / (b - a))
    for o in objetos:
        P = np.array([w.co[:] for w in o.data.vertices])
        x, y, z = P.T
        delante = s(0.06, -0.06, y)
        tronco = s(0.235, 0.18, abs(x)) * s(1.47, 1.41, z)
        pecho = np.exp(-(((z - 1.33) / 0.11) ** 2)) * tronco
        hincha = pecho * (0.0035 + 0.0075 * delante) + 0.005 * np.exp(-(((z - 1.12) / 0.06) ** 2)) * tronco * delante
        fuera = np.column_stack((x, y - 0.02))
        fuera /= np.maximum(np.linalg.norm(fuera, axis=1, keepdims=True), 1e-6)
        d = np.column_stack((fuera[:, 0] * hincha, 0.005 * pecho * delante, -fuera[:, 1] * hincha))
        o.data.attributes.new("_gesto0", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", d.astype(np.float32).ravel())


# Lo que lleva cada malla, detrás de la respiración y en el mismo orden que MUSCULOS, en src/expresion.ts.
MUSCULOS = {
    "cuerpo": ("dobla_i", "dobla_d", "estira_i", "estira_d", "hombro_i", "hombro_d", "pecho_i", "pecho_d", "vientre", "codo_i", "codo_d", "axila_i", "axila_d", "victoria_i", "victoria"),
    "vello-pecho": ("pecho_i", "pecho_d", "vientre", "codo_i", "codo_d", "axila_i", "axila_d", "victoria"),
    "vello-brazos": ("dobla_i", "dobla_d", "estira_i", "estira_d", "hombro_i", "hombro_d", "codo_i", "codo_d", "axila_i", "axila_d", "victoria_i", "victoria"),
}


def gestos_de(objeto):
    """Los músculos y posturas que lleva esa malla, en el orden de sus `_gesto1`, `_gesto2`…"""
    return MUSCULOS.get(objeto.name.split(".")[0], MUSCULOS["cuerpo"])


REBAJA = dict(hombro=0.014, triceps=0.009)  # Metros que se les quita: en reposo eran una bola.


def rebajar(cuerpo, huesos):
    """El hombro y el tríceps, menos hinchados y con el surco entre los dos más suave, igual en los dos lados."""
    malla = cuerpo.data
    n = len(malla.vertices)
    P = np.array([al_juego(w.co) for w in malla.vertices])
    N = np.array([al_juego(q.vector) for q in malla.vertex_normals])
    lados = np.array([e.vertices[:] for e in malla.edges])
    vecinos = np.maximum(np.bincount(lados.ravel(), minlength=n), 1)[:, None]

    def difundir(a, veces):
        for _ in range(veces):
            a = 0.4 * a + 0.6 * np.stack([np.bincount(lados[:, 0], a[lados[:, 1], k], n) + np.bincount(lados[:, 1], a[lados[:, 0], k], n) for k in range(a.shape[1])], 1) / vecinos
        return a

    lisa, quita, alisa = difundir(P, 30), np.zeros(n), np.zeros(n)
    for s, _, signo in LADOS_JUEGO:
        alto = huesos["brazo_" + s]
        q = (P - alto["va"]) @ alto["giro"]
        t, ang = -q[:, 1] / BRAZO, np.arctan2(q[:, 0] * signo, q[:, 2])
        fuera = rampa(0.12, 0.17, P[:, 0] * signo)
        d = np.linalg.norm(P - (alto["va"] + np.array((signo * 0.03, -0.035, 0.0))), axis=1)
        bola = np.exp(-((d / 0.08) ** 2)) * fuera
        atras = np.maximum(np.cos(np.abs(ang) - 2.3), 0) * np.exp(-(((t - 0.5) / 0.2) ** 2)) * fuera * (np.linalg.norm(q[:, [0, 2]], axis=1) < 0.12)
        quita += REBAJA["hombro"] * bola + REBAJA["triceps"] * atras
        alisa += 0.5 * np.clip(1.4 * bola + 0.7 * atras, 0, 1)
    mueve = difundir((lisa - P) * np.clip(alisa, 0, 0.5)[:, None] - N * quita[:, None], 4)
    P += mueve
    malla.vertices.foreach_set("co", np.column_stack((P[:, 0], -P[:, 2], P[:, 1])).astype(np.float32).ravel())
    malla.update()
    print("REBAJA", f"{np.linalg.norm(mueve, axis=1).max() * 1000:.1f} mm")


def tensar(cuerpo, pelos, huesos):
    """Lo que abulta cada músculo al hacer fuerza: el bulto, y más marcado el relieve que ya tiene. El vello sigue a la piel que tiene debajo."""
    malla = cuerpo.data
    n = len(malla.vertices)
    P = np.array([al_juego(w.co) for w in malla.vertices])
    N = np.array([al_juego(q.vector) for q in malla.vertex_normals])
    lados = np.array([e.vertices[:] for e in malla.edges])
    vecinos = np.maximum(np.bincount(lados.ravel(), minlength=n), 1)[:, None]

    def difundir(a, veces):
        for _ in range(veces):
            suma = np.stack([np.bincount(lados[:, 0], a[lados[:, 1], k], n) + np.bincount(lados[:, 1], a[lados[:, 0], k], n) for k in range(a.shape[1])], 1)
            a = 0.4 * a + 0.6 * suma / vecinos
        return a

    marca = np.clip(((difundir(P, 4) - difundir(P, 70)) * N).sum(1), -0.004, 0.004)
    pesos = sastre.pesos_de(cuerpo)
    de = lambda *cuales: sum(pesos.get(k, np.zeros(n)) for k in cuales)
    monte = lambda x, centro, ancho: np.exp(-(((x - centro) / ancho) ** 2))
    salto = lambda a, b, x: rampa(0, 1, (x - a) / (b - a))
    fuerza = {}
    for s, _, signo in LADOS_JUEGO:
        x = P[:, 0] * signo
        alto = huesos["brazo_" + s]
        q = (P - alto["va"]) @ alto["giro"]
        t, ang = -q[:, 1] / BRAZO, np.arctan2(q[:, 0] * signo, q[:, 2])  # 0, por delante; hacia fuera, positivo.
        suyo = np.clip(de("brazo_" + s, "brazoM_" + s, "antebrazoM_" + s, *(f"{k}_{s}" for k in TRAMOS_BRAZO)) * 1.3, 0, 1) * salto(1.12, 0.92, t)
        delante, detras = np.maximum(np.cos(ang), 0), np.maximum(-np.cos(ang), 0)
        biceps = delante ** 1.4 * suyo
        fuerza["dobla_" + s] = biceps * (0.0125 * monte(t, 0.55, 0.19) - 0.003 * monte(t, 0.9, 0.09)) + 0.9 * marca * biceps
        cabezas = monte(np.abs(np.abs(ang) - 2.45), 0, 0.42) + 0.35 * detras
        triceps = suyo * detras ** 0.6
        fuerza["estira_" + s] = triceps * (0.0055 * cabezas * monte(t, 0.45, 0.17) - 0.0025 * monte(t, 0.8, 0.09)) + 1.1 * marca * triceps
        bajo = huesos["antebrazo_" + s]
        q = (P - bajo["va"]) @ bajo["giro"]
        t = -q[:, 1] / ANTEBRAZO
        ante = np.clip(de("antebrazo_" + s, "antebrazoM_" + s, *(f"{k}_{s}" for k in TRAMOS_ANTEBRAZO)), 0, 1)
        fuerza["dobla_" + s] += ante * (0.0048 * monte(t, 0.27, 0.17) + 0.8 * marca * salto(1.0, 0.75, t))
        # El hombro: la bola, hacia donde mira la piel, y el surco que la separa del brazo.
        d = np.linalg.norm(P - (alto["va"] + np.array((signo * 0.03, -0.035, 0.0))), axis=1)
        bola = monte(d, 0.0, 0.085) * salto(0.12, 0.17, x)
        fuerza["hombro_" + s] = bola * 0.003 + 0.8 * marca * np.clip(bola * 1.6, 0, 1)
        # Y la axila, que al levantar el brazo se hunde entre el pectoral y el dorsal.
        d = P - np.array((signo * AXILA[0], AXILA[2], -AXILA[1]))
        fuerza["hombro_" + s] -= HUNDE_AXILA * np.exp(-((d / (0.03, 0.032, 0.03)) ** 2).sum(1))
        pecho = monte(x, 0.092, 0.075) * monte(P[:, 1], 1.325, 0.075) * salto(0.02, 0.07, P[:, 2]) * salto(-0.004, 0.02, x)
        fuerza["pecho_" + s] = pecho * 0.0085 + 1.1 * marca * np.clip(pecho * 1.7, 0, 1)
    vientre = monte(P[:, 1], 1.12, 0.10) * salto(0.17, 0.10, np.abs(P[:, 0])) * salto(0.0, 0.05, P[:, 2])
    fuerza["vientre"] = -0.004 * vientre + 1.6 * marca * vientre
    mueve = {k: difundir((N * f[:, None]), 2) for k, f in fuerza.items()}

    # El hombro y el brazo derechos esculpidos para la postura de victoria (ver esculpir_victoria.py): va en reposo, como lo demás.
    q = np.load(os.path.join(FIGURA, "victoria.npz"))
    suya = KDTree(len(q["X"]))
    for i, p in enumerate(q["X"]):
        suya.insert(p, i)
    suya.balance()
    cerca = [suya.find(p) for p in P]
    # El brazo del pulgar, aparte: sube a otro ritmo.
    suyo = q["IZ"][[c[1] for c in cerca]].astype(float)[:, None]
    esculpido = q["D"][[c[1] for c in cerca]].astype(float)
    mueve["victoria_i"], mueve["victoria"] = esculpido * suyo, esculpido * (1 - suyo)
    # Lo que hay que corregir en los pliegues del codo y de la axila (ver esculpir_dobleces.py).
    pliegues = np.load(os.path.join(FIGURA, "dobleces.npz"))
    suyos = KDTree(len(pliegues["X"]))
    for i, p in enumerate(pliegues["X"]):
        suyos.insert(p, i)
    suyos.balance()
    suyos = [suyos.find(p)[1] for p in P]
    for k in ("codo_i", "codo_d", "axila_i", "axila_d"):
        mueve[k] = pliegues[k][suyos].astype(float)
    # El hoyo entre el hombro y el pecho se rellena con el brazo bajado; al levantarlo, esas formas lo dejan como estaba.
    liso, relleno = difundir(P, 60), np.zeros_like(P)
    # Y el de detrás, donde el hombro se junta con la espalda y el tríceps, igual (ver esculpir_hombros.py).
    bola = np.load(os.path.join(FIGURA, "hombros.npz"))
    suyos = KDTree(len(bola["X"]))
    for i, p in enumerate(bola["X"]):
        suyos.insert(p, i)
    suyos.balance()
    suyos = [suyos.find(p)[1] for p in P]
    for s, _, signo in LADOS_JUEGO:
        cerca_ = np.exp(-(np.linalg.norm(P - HOYO * (signo, 1, 1), axis=1) / HOYO_ANCHO) ** 2)
        sube = difundir((np.maximum(((liso - P) * N).sum(1), 0) * cerca_ * HOYO_LLENA)[:, None] * N, 3)
        print("ARRUGAS hoyo del hombro", s, f"{np.linalg.norm(sube, axis=1).max() * 1000:.1f} mm")
        sube = sube + bola["hombro_" + s][suyos].astype(float)
        relleno += sube
        mueve["axila_" + s] = mueve["axila_" + s] - sube
        gloria = "victoria_i" if s == "i" else "victoria"
        mueve[gloria] = mueve[gloria] - sube
    # Hacia dónde mira ahí la piel: calculado en reposo, con lo que se tuerce el brazo, la luz sale mal.
    luz = q["L"][[c[1] for c in cerca]].astype(float)
    luz = np.where(np.linalg.norm(luz, axis=1, keepdims=True) > 0.5, luz - N, 0)
    malla.attributes.new("_luz", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", luz.astype(np.float32).ravel())
    print("VICTORIA", f"{np.linalg.norm(mueve['victoria'], axis=1).max() * 1000:.1f} mm; encaja a {max(c[2] for c in cerca) * 1000:.2f} mm")

    piel = KDTree(n)
    for i, w in enumerate(malla.vertices):
        piel.insert(w.co, i)
    piel.balance()
    for o in (cuerpo, *pelos):
        debajo = np.arange(n) if o is cuerpo else np.array([piel.find(w.co)[1] for w in o.data.vertices])
        for k, musculo in enumerate(MUSCULOS["cuerpo" if o is cuerpo else o.name.split(".")[0]]):
            d = mueve[musculo][debajo]
            o.data.attributes.new(f"_gesto{k + 1}", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", d.astype(np.float32).ravel())
            if o is cuerpo:
                print("MUSCULO", musculo, f"{np.linalg.norm(d, axis=1).max() * 1000:.1f} mm")
        for i, d in enumerate(relleno[debajo]):
            if d.any():
                o.data.vertices[i].co += Vector((d[0], -d[2], d[1]))
        o.data.update()


def lisa_de(ruta, dato=False):
    im = bpy.data.images.load(ruta)
    if dato:
        im.colorspace_settings.name = "Non-Color"
    return im


# Donde se juntan hombro, pecho y brazo: el hoyo en la malla (la izquierda) y la sombra que traía pintada la piel, en los dos lados del dibujo.
HOYO, HOYO_ANCHO, HOYO_LLENA = np.array((0.236, 1.336, 0.055)), 0.042, 3.5
SOMBRA_HOMBRO = ((0.8652, 0.6699), (0.4031, 0.6692))


def borroso(a, radio):
    for _ in range(3):
        for eje in (0, 1):
            b = np.cumsum(np.pad(a, [(radio + 1, radio) if k == eje else (0, 0) for k in range(a.ndim)], mode="edge"), eje)
            n = a.shape[eje]
            a = (np.take(b, np.arange(n) + 2 * radio + 1, eje) - np.take(b, np.arange(n), eje)) / (2 * radio + 1)
    return a


# Los tres mechones sueltos que traía pintados bajo la nuca: dónde están en el dibujo (desde arriba), lo que ocupan y a qué distancia hay piel lisa.
NUCA = dict(x=0.1714, y=0.6208, ancho=0.064, alto=0.046, lisa=0.085)


def limpiar_nuca(cuerpo):
    """Sin camiseta, esos pelos parecían suciedad. Queda el tono que tenía ahí la piel, sin ellos, con los poros de más abajo. Va detrás de `vello`,
    que reparte el suelto según el pintado: si se limpia antes, cambia el de todo el cuerpo."""
    im = next(n for n in cuerpo.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].links[0].from_node.image
    todo = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(todo)
    px = todo.reshape(im.size[1], im.size[0], 4)
    alto, ancho = px.shape[:2]
    x, y, r, baja = int(NUCA["x"] * ancho), int((1 - NUCA["y"]) * alto), int(ancho * 0.09), int(NUCA["lisa"] * alto)
    zona, otra = (px[f - r:f + r, x - r:x + r, :3].astype(float) for f in (y, y - baja))

    def tono(a):
        """El color a lo grande, sin contar lo que es mucho más oscuro que lo de alrededor (pelos y lunares)."""
        claro = a.mean(2, keepdims=True)
        vale = (claro > borroso(claro, int(ancho * 0.006)) - 0.012).astype(float)
        return borroso(a * vale, int(ancho * 0.005)) / np.maximum(borroso(vale, int(ancho * 0.005)), 1e-3)

    gy, gx = np.mgrid[-r:r, -r:r] / ancho
    peso = np.clip(1.35 - np.hypot(gx / NUCA["ancho"], gy / NUCA["alto"]), 0, 0.35)[..., None] / 0.35
    peso = peso * peso * (3 - 2 * peso)
    px[y - r:y + r, x - r:x + r, :3] = zona * (1 - peso) + (tono(zona) + otra - tono(otra)) * peso
    im.pixels.foreach_set(todo)
    im.pack()


def aclarar_hombros(px):
    """Quita la sombra pintada sin tocar poros ni vello: con el hundimiento de la carne, parecía un agujero."""
    alto, ancho = px.shape[:2]

    for u, v in SOMBRA_HOMBRO:
        x, y, r = int(u * ancho), int((1 - v) * alto), int(ancho * 0.075)
        zona = px[y - r:y + r, x - r:x + r, :3]
        gy, gx = np.mgrid[-r:r, -r:r] / ancho
        peso = np.exp(-(((gx / 0.024) ** 2 + (gy / 0.026) ** 2) ** 1.5))[..., None]
        gana = borroso(zona * (1 - peso), int(ancho * 0.014)) / np.maximum(borroso(1 - peso, int(ancho * 0.014)), 1e-3) / np.maximum(borroso(zona.astype(float), int(ancho * 0.0035)), 0.02)
        print("SOMBRA hombro, se aclara", gana[r, r].round(2))
        zona *= (1 + peso * (np.clip(gana, 0.95, 1.8) - 1)).astype(np.float32)


def piel_del_cuerpo(tono=(1, 1, 1)):
    """`tono`: lo que hay que aclararla para que case con la del cuello de la cara."""
    im = lisa_de(os.path.join(FIGURA, "piel.jpg"))
    px = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    aclarar_hombros(px.reshape(im.size[1], im.size[0], 4))
    px[:, :3] = np.clip(px[:, :3] * np.array(tono, np.float32) ** (1 / 2.2), 0, 1)
    # Los tatuajes, en su capa: cuánto cambia la tinta el color de la piel (gris medio, nada). Sin el archivo, sale sin ellos.
    if os.path.exists(os.path.join(FIGURA, "tatuajes.png")):
        tinta = lisa_de(os.path.join(FIGURA, "tatuajes.png"), True)
        t = np.empty(len(tinta.pixels), np.float32)
        tinta.pixels.foreach_get(t)
        t = t.reshape(-1, 4)[:, :3]
        px[:, :3] *= np.where(np.abs(t - 0.5).max(1, keepdims=True) < 0.004, 1, 4 * t * t)
        px[:, :3] = np.clip(px[:, :3], 0, 1)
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


FUNDE = 0.02  # Por debajo de la raya, lo que tarda la piel de la cabeza en fundirse con la del cuerpo.


def raya_del_cuello(p):
    """Positivo en el cuello que pone la cabeza; negativo en el que pone el cuerpo. Por la nuca pasa más alta, que la piel de la cabeza acaba antes."""
    return p.z - 1.512 - 0.25 * p.y - 1.5 * max(0.0, abs(p.x) - 0.055) - 0.021 * v.suave(-0.045, 0.0, p.y)


def tensar_piel(bm, dentro):
    """Los puntos de ahí y dónde quedarían en la superficie que menos se dobla, sin mover los de alrededor."""
    bm.verts.ensure_lookup_table()
    libres = [w for w in bm.verts if dentro(w.co)]
    fila = {w.index: i for i, w in enumerate(libres)}
    lap = {}

    def de(w):
        if w.index not in lap:
            otros = [e.other_vert(w) for e in w.link_edges]
            lap[w.index] = {w.index: -1.0, **{q.index: 1 / len(otros) for q in otros}}
        return lap[w.index]

    A, B = np.zeros((len(libres), len(libres))), np.zeros((len(libres), 3))
    for w in libres:
        for j, a in de(w).items():
            for k, b in de(bm.verts[j]).items():
                if k in fila:
                    A[fila[w.index], fila[k]] += a * b
                else:
                    B[fila[w.index]] -= a * b * np.array(bm.verts[k].co)
    X = np.linalg.solve(A, B)
    print(f"NUCA {len(libres)} puntos, se mueve hasta {np.linalg.norm(X - [w.co[:] for w in libres], axis=1).max() * 1000:.1f} mm")
    return libres, fila, X


def alisar_nuca(bm, pelos):
    """Entre el cráneo y la espalda, una sola curva. El pelo rapado va con la piel."""
    def dentro(p):
        h = raya_del_cuello(p)
        return p.z > 1.45 and abs(p.x) < 0.14 and 0.004 < h < 0.004 + 0.092 * v.suave(-0.03, 0.045, p.y)

    libres, fila, X = tensar_piel(bm, dentro)
    antes = np.array([w.co[:] for w in libres])
    arbol = KDTree(len(bm.verts))
    for w in bm.verts:
        arbol.insert(w.co, w.index)
    arbol.balance()
    for o in pelos:
        n = o["tira"]
        P = np.array([w.co[:] for w in o.data.vertices]).reshape(-1, n, 3)
        for j, raiz in enumerate(P[:, :2].mean(1)):
            if raiz[2] > 1.75 or raiz[1] < -0.06:
                continue
            cerca = arbol.find_n(raiz, 3)
            f = np.array([1 / (d + 1e-4) for _, _, d in cerca])
            P[j] += sum(a * (X[fila[i]] - antes[fila[i]]) if i in fila else 0 * raiz for a, (_, i, _) in zip(f, cerca)) / f.sum()
        o.data.vertices.foreach_set("co", P.astype(np.float32).ravel())
        o.data.update()
    for w, x in zip(libres, X):
        w.co = x


NUEZ = dict(alto=1.514, sale=0.002, ancho=0.011, sube=0.007, baja=0.006)  # Como en la lámina: un quiebro justo bajo la barba.
# Y desde ahí la garganta se mete en diagonal hasta las clavículas: altura y cuánto se mete, medido sobre la lámina.
GARGANTA = ((1.4195, 0.0), (1.4222, 0.0), (1.4248, -0.0001), (1.4275, -0.0001), (1.4302, -0.0003), (1.4328, 0.0013), (1.4355, 0.0021), (1.4382, 0.0034), (1.4408, 0.0042), (1.4435, 0.0047), (1.4462, 0.0042), (1.4488, 0.0018), (1.4515, 0.0005), (1.4542, -0.0013), (1.4568, 0.0019), (1.4595, 0.0057), (1.4622, 0.006), (1.4648, 0.0067), (1.4675, 0.0068), (1.4702, 0.0063), (1.4728, 0.0063), (1.4755, 0.0065), (1.4782, 0.0069), (1.4808, 0.0069), (1.4835, 0.0077), (1.4862, 0.0079), (1.4888, 0.0077), (1.4915, 0.0073), (1.4942, 0.007), (1.4968, 0.0076), (1.4995, 0.0076), (1.5022, 0.0078), (1.5048, 0.0077), (1.5075, 0.0075), (1.5102, 0.0064), (1.5128, 0.0044), (1.5155, 0.0028), (1.5182, 0.0), (1.5208, 0.0008), (1.5235, 0.0003))


def bajar_nuez(cuerpo):
    """Quita la que traía el cuerpo, a mitad del cuello, y deja la garganta lisa."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    libres, _, X = tensar_piel(bm, lambda p: p.y < 0 and abs(p.x) < 0.036 and 1.445 < p.z < 1.515)
    for w, x in zip(libres, X):
        w.co = x
    bm.to_mesh(cuerpo.data)
    bm.free()


def perfilar(cuerpo, cabeza):
    """La garganta de la lámina. Se encoge en fondo toda la mitad de delante del cuello, que así sigue redondo."""
    alturas, metidas = np.array(GARGANTA).T
    finas = np.linspace(alturas[0], alturas[-1], 60)
    curva = np.convolve(np.pad(np.interp(finas, alturas, metidas), 5, mode="edge"), np.hanning(13)[1:-1] / np.hanning(13).sum(), "valid")
    filo = [(w.co.z, w.co.y) for o, signo in ((cuerpo, -1), (cabeza, 1)) for w in o.data.vertices
            if abs(w.co.x) < 0.012 and w.co.y < -0.02 and 1.41 < w.co.z < 1.55 and raya_del_cuello(w.co) * signo >= 0]
    Z, Y = np.array(filo).T
    delante = [np.average(Y, weights=np.exp(-((Z - z) / 0.005) ** 2) + 1e-12) for z in finas]
    for o in (cuerpo, cabeza):
        for w in o.data.vertices:
            x, y, z = w.co
            if y > 0 or abs(x) > 0.1 or not 1.41 < z < 1.55:
                continue
            parte = min(1.1, y / np.interp(z, finas, delante))
            w.co.y += np.interp(z, finas, curva, 0, 0) * parte * v.suave(0.1, 0.06, abs(x))
            h = z - NUEZ["alto"]
            w.co.y -= NUEZ["sale"] * parte * math.exp(-((x / NUEZ["ancho"]) ** 2) - (h / NUEZ["sube" if h > 0 else "baja"]) ** 2)
        o.data.update()


def unir_cuello(cuerpo, cabeza, menton, pelos):
    """El cuello de la cabeza se posa en el del cuerpo, que por debajo se hunde; se quita lo que sobra de cada uno."""
    bajar_nuez(cuerpo)
    piel = v.arbol(cuerpo)
    bm = bmesh.new()
    bm.from_mesh(cabeza.data)
    for w in bm.verts:
        detras = v.suave(-0.09, 0.0, w.co.y)
        k = v.suave(menton - 0.015 + 0.034 * detras, menton - 0.075 + 0.022 * detras, w.co.z)
        if abs(w.co.x) < 0.12 and w.co.z > 1.4:  # En la raya, pegado del todo: si no, queda un escalón bajo la nuez.
            k = max(k, v.suave(0.045, 0.012, raya_del_cuello(w.co)))
        if k > 0:
            pie, normal, _, _ = piel.find_nearest(w.co)
            w.co = w.co.lerp(pie + normal * 0.0007, k)
    alisar_nuca(bm, pelos)
    camiseta.recortar(bm, lambda p: raya_del_cuello(p) + FUNDE)
    bm.to_mesh(cabeza.data)
    bm.free()
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    bm.normal_update()
    capa = bm.loops.layers.uv.active
    for w in bm.verts:
        p = w.co
        hunde = 0.006 * v.suave(0.001, 0.012, raya_del_cuello(p)) if p.z > 1.40 and abs(p.x) < 0.14 else 0
        if abs(p.x) < 0.33:  # Dentro del vaquero.
            hunde = max(hunde, 0.014 * v.suave(TALLO + 0.004 + 0.02 * v.suave(-0.05, 0.08, p.y), TALLO - 0.025, p.z))
        w.co -= w.normal * hunde
    # Lo que tapa el vaquero se quita: en las patadas, la cadera se saldría por la tela.
    sobra = lambda f, p: f.loops[0][capa].uv.x < 0 or raya_del_cuello(p) > 0.016 and abs(p.x) < 0.14 or p.z < TALLO - (0.03 if abs(p.x) < 0.09 else 0.004) and abs(p.x) < 0.24
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if sobra(f, f.calc_center_median())], context="FACES")
    bm.to_mesh(cuerpo.data)
    bm.free()
    perfilar(cuerpo, cabeza)
    casar_pesos(cuerpo, cabeza)
    casar_tono(cuerpo, cabeza)
    casar_luz(cuerpo, cabeza, pelos)


def casar_pesos(cuerpo, cabeza):
    """Junto a la raya, el cuello de la cabeza se mueve igual que el del cuerpo: si no, al girarla se abre."""
    suyos, propios = sastre.pesos_de(cuerpo), sastre.pesos_de(cabeza)
    P = np.array([w.co[:] for w in cuerpo.data.vertices])
    cerca = np.nonzero((P[:, 2] > 1.38) & (abs(P[:, 0]) < 0.2))[0]
    arbol = KDTree(len(cerca))
    for n, i in enumerate(cerca):
        arbol.insert(P[i], n)
    arbol.balance()
    nombres = sorted(set(suyos) | set(propios))
    nada = lambda o: np.zeros(len(o.data.vertices))
    A = np.stack([suyos.get(k, nada(cuerpo)) for k in nombres], 1)
    B = np.stack([propios.get(k, nada(cabeza)) for k in nombres], 1)
    for w in cabeza.data.vertices:
        k = v.suave(0.05, 0.012, raya_del_cuello(w.co)) if abs(w.co.x) < 0.2 and w.co.z > 1.36 else 0
        if k <= 0:
            continue
        cuales = arbol.find_n(w.co, 4)
        f = np.array([1 / (d + 0.0004) ** 2 for _, _, d in cuales])
        B[w.index] = B[w.index] * (1 - k) + k * (A[[cerca[n] for _, n, _ in cuales]] * f[:, None]).sum(0) / f.sum()
    corte = np.sort(B, 1)[:, -4][:, None]
    B = np.where(B >= corte, B, 0)
    B /= np.maximum(B.sum(1, keepdims=True), 1e-9)
    cabeza.vertex_groups.clear()
    for j, nombre in enumerate(nombres):
        cuales = np.nonzero(B[:, j] > 0.002)[0]
        if len(cuales):
            g = cabeza.vertex_groups.new(name=nombre)
            for i in cuales:
                g.add([int(i)], float(B[i, j]), "REPLACE")


def casar_luz(cuerpo, cabeza, pelos):
    """La nuca se dobla justo en la raya, y allí pasaba de golpe del sol a la sombra: las dos piezas toman la luz de una sola curva, más abierta."""
    def leer(o):
        malla = o.data
        P, N = np.empty(len(malla.vertices) * 3), np.zeros((len(malla.vertices), 3))
        malla.vertices.foreach_get("co", P)
        esquina, de = np.empty(len(malla.loops) * 3), np.empty(len(malla.loops), int)
        malla.corner_normals.foreach_get("vector", esquina)
        malla.loops.foreach_get("vertex_index", de)
        np.add.at(N, de, esquina.reshape(-1, 3))
        P = P.reshape(-1, 3)
        return P, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9), raya_de(P)

    def area(o):
        A = np.zeros(len(o.data.vertices))
        for f in o.data.polygons:
            for k in f.vertices:
                A[k] += f.area / len(f.vertices)
        return A

    leidos = {o: leer(o) for o in (cuerpo, cabeza, *pelos)}
    Q, M, A = [], [], []
    for o, signo in ((cuerpo, -1), (cabeza, 1)):
        P, N, raya = leidos[o]
        vale = (raya * signo >= 0) & (abs(raya) < 0.14) & (abs(P[:, 0]) < 0.2) & (P[:, 2] > 1.36)
        Q.append(P[vale]), M.append(N[vale]), A.append(area(o)[vale])
    Q, M, A = np.concatenate(Q), np.concatenate(M), np.concatenate(A)
    for o, (P, N, raya) in leidos.items():
        nuevas = N.copy()
        for k in np.nonzero((abs(raya) < 0.075) & (abs(P[:, 0]) < 0.17) & (P[:, 2] > 1.38))[0]:
            detras = v.suave(-0.06, 0.01, P[k, 1])
            hondo = 0.03 + 0.045 * detras
            peso = v.suave(hondo, hondo * 0.35, abs(raya[k]))
            if peso <= 0:
                continue
            w = A * np.exp(-((Q - P[k]) ** 2).sum(1) / (2 * (0.007 + 0.015 * detras) ** 2)) * np.maximum(M @ N[k], 0)
            n = (M * w[:, None]).sum(0)
            if np.linalg.norm(n) > 1e-12:
                n = N[k] * (1 - peso) + n / np.linalg.norm(n) * peso
                nuevas[k] = n / np.linalg.norm(n)
        o.data.normals_split_custom_set_from_vertices(nuevas.tolist())


CLAREA = 1.5  # Lo más que aclara el tono de cada vértice: el color viaja de 0 a 1 y el juego lo multiplica por esto.


def raya_de(P):
    return np.array([raya_del_cuello(Vector(p)) for p in P])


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

    raya_c, Pc, Cc = puntos(cabeza, -0.001, 0.085)
    raya_b, Pb, Cb = puntos(cuerpo, -0.022, 0.001)
    media = lambda q, P, C, ancho=0.02: (lambda w: (C * w[:, None]).sum(0) / w.sum())(np.exp(-((P - q) ** 2).sum(1) / (2 * ancho ** 2)) + 1e-9)
    junto = raya_de(Pc) < 0.022
    print("TONO cuello: cabeza", np.median(Cc, 0).round(3), "cuerpo", np.median(Cb, 0).round(3))
    for o, raya, signo, hondo in ((cabeza, raya_c, 1, 0.07), (cuerpo, raya_b, -1, 0.10)):
        capa = o.data.color_attributes.new("tono", "FLOAT_COLOR", "POINT")
        valor = np.ones((len(o.data.vertices), 4), np.float32)
        for k in np.nonzero((raya * signo > -0.03) & (raya * signo < hondo))[0]:
            q = np.array(o.data.vertices[k].co)
            r = media(q, Pc[junto], Cc[junto]) / media(q, Pb, Cb)
            r = np.minimum(1, 1 / r if signo > 0 else r)
            r = 1 + (r - 1) * v.suave(min(hondo, 0.1 if signo < 0 else 0.055), 0.0, raya[k] * signo)
            detras = v.suave(-0.01, 0.035, q[1])
            if detras > 0:  # En la nuca, el cuerpo se queda como está y es la piel de la cabeza la que se iguala con él.
                suyo = np.clip(media(q, Pb, Cb, 0.03) / media(q, Pc, Cc, 0.008), 0.6, CLAREA) if signo > 0 else 1
                luz = 1 + (np.mean(suyo) - 1) * v.suave(0.065, 0.02, raya[k] * signo)
                color = 1 + (suyo / np.mean(suyo) - 1) * 0.4 * v.suave(0.07, 0.01, raya[k] * signo)  # El color, casi nada: más, y se pone naranja.
                r = r + (luz * color - r) * detras
            valor[k, :3] = r
        if o is cabeza:  # Se va haciendo transparente sobre la del cuerpo.
            valor[:, 3] = [v.suave(-FUNDE + 0.002, 0.0, r) for r in raya]
            valor[raya < -1, 3] = 1
        valor[:, :3] /= CLAREA
        capa.data.foreach_set("color", valor.ravel())
        o.data.color_attributes.active_color = capa


# En la axila es más largo y espeso, y la piel no lo lleva pintado: dónde está la derecha (en los ejes de Blender), lo que ocupa y cuántos.
AXILA = (0.211, -0.021, 1.306)


HUNDE_AXILA = 0.004


def vello(cuerpo, cuantos=(6500, 5200)):
    """Pelo suelto encima del que ya lleva pintada la piel, y donde lo lleva: es el que asoma en el contorno. Pecho y vientre, y brazos."""
    malla = cuerpo.data
    im = next(n for n in malla.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].links[0].from_node.image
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
    px = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(px)
    luz = px.reshape(im.size[1], im.size[0], -1)[..., :3].mean(-1)
    luz = luz[: luz.shape[0] // 4 * 4, : luz.shape[1] // 4 * 4]
    # Lo pintado es fino y oscuro: cuánto se aparta de su alrededor.
    fino = np.maximum(cara.borroso(luz, 14) - luz, 0) / np.maximum(cara.borroso(luz, 14), 0.05)
    mapa = cara.borroso(np.clip(fino * 5 - 0.35, 0, 1).astype(np.float32), 16)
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
        # En la axila solo el pintado: al subir el brazo, los sueltos se estiran.
        Q = (P[T[i]] * b[..., None]).sum(1)
        d[np.linalg.norm(np.column_stack((abs(Q[:, 0]), Q[:, 1:])) - AXILA, axis=1) < 0.095] = 0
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
        rumbo = rumbo + n_ * azar.uniform(0.05, 0.6, (len(R), 1)) + azar.normal(0, 0.32, (len(R), 3))
        largo = (azar.uniform(0.010, 0.018, len(R)) if cual else azar.uniform(0.013, 0.026, len(R))) * (0.65 + 0.35 * d)
        o = cara.peinar(("vello-pecho", "vello-brazos")[cual], R, n_, rumbo, largo, (0.0019, 0.0017)[cual], 0.5, mat, azar, 4, riza=(0.75, 0.45)[cual], redondo=0.4, canas=1.0)  # De un solo pelo cada una, como las canas; el color se lo da el juego.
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
        # Los que salen de los mechones de la nuca, fuera, como los pintados (`limpiar_nuca`).
        q = (U[i] * b[..., None]).sum(1)
        nuca = np.hypot((q[:, 0] - NUCA["x"]) / NUCA["ancho"], (q[:, 1] - 1 + NUCA["y"]) / NUCA["alto"]) < 1.2
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[int(c) * cada + j] for c in np.nonzero(nuca)[0] for j in range(cada)], context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
        salen.append(o)
        print("VELLO", o.name, len(R), "y de la nuca, fuera,", int(nuca.sum()))
    return salen


# --- Ropa -------------------------------------------------------------------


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
    if "vaqueros" in repetir:  # Para calcar_vaqueros.py.
        np.savez_compressed(os.path.join(CAIDAS, "vaqueros-patron.npz"), P=P.astype(np.float32), caras=np.array(caras, np.int32), panel=datos["panel"].astype(np.int16), n=datos["n"], arriba=datos["arriba"], abajo=datos["abajo"], medidas=(sastre.TIRO, sastre.TALLE, sastre.BAJO),
                            eje=np.array([[huesos[k + "_i"]["va"][i] for i in (0, 1, 2)] for k in ("muslo", "pierna", "pie")]))
    X = sastre.POSTURAS
    # De pie, se sienta y vuelve a levantarse (de ahí las marcas de rodillas e ingles); luego, cada postura.
    rodaje = [((0, 0, 0), 12, None), ((60, 75, 6), 3, None), ((0, 30, 0), 0, None), ((0, 0, 0), 34, "pie"), (X["media"], 14, "media"), (X["sentado"], 14, "sentado"), ((60, 60, 7), 0, None),
              (X["patada"], 14, "patada"), ((40, 30, 5), 0, None), ((0, 10, 3), 4, None), (X["talon"], 14, "talon"), ((0, 10, 3), 2, None), (X["atras"], 14, "atras")]
    fijo = sastre.suave(sastre.TALLE - sastre.PRETINA - 0.004, sastre.TALLE - sastre.PRETINA + 0.006, P[:, 2])
    sujeto = fijo.copy()
    sujeto[datos["bajo"]] = 1  # El bajo, a la bota.
    mats = lambda *a: sastre.matrices(huesos, *a)
    bpy.ops.mesh.primitive_plane_add(size=3, location=(0, 0, -SUBE))
    suelo = bpy.context.object
    caidas = guardadas("vaqueros", repetir, lambda: sastre.ensayar(paño, datos["rizo"], sujeto, (piernas, zapatos, suelo), rodaje, mats, sigue=sastre.heredar_pesos(paño, P, cuerpo, 24, lados=sastre.TIRO - 0.03), tension_stiffness=40, compression_stiffness=40, shear_stiffness=18, bending_stiffness=1.8))
    for o in (piernas, suelo):
        bpy.data.objects.remove(o, do_unlink=True)
    caidas = {k: sastre.limar(paño.data, sastre.alisar(paño.data, p, 2), 12) for k, p in caidas.items()}
    reposo = caidas["pie"]
    pesos = sastre.heredar_pesos(paño, reposo, cuerpo, 24, lados=sastre.TIRO - 0.03)
    # Cada pernera, a su pierna: al caer, la tela cruza por el centro y el sitio engaña.
    de = {k: np.zeros(len(P)) for k in (1, -1)}
    for cara, puntos in zip(caras, datos["panel"]):
        for k, (l, _, j, _) in zip(cara, puntos):
            if j > datos["arriba"] + 1:
                de[int(l)][k] = 1
    for k in [k for k in pesos if k.endswith("_i")]:
        otro = k[:-2] + "_d"
        if otro in pesos:
            a, b = pesos[k], pesos[otro]
            pesos[k], pesos[otro] = np.where(de[1] > 0, a + b, np.where(de[-1] > 0, 0, a)), np.where(de[-1] > 0, a + b, np.where(de[1] > 0, 0, b))
    a_la_pelvis(pesos, rampa(sastre.TALLE - 0.17, sastre.TALLE - 0.045, reposo[:, 2]))
    pesos = mediar_ingle(paño, pesos, reposo)
    paño.vertex_groups.clear()
    for k, w in pesos.items():
        cuales = np.nonzero(w > 0.002)[0]
        if len(cuales):
            grupo = paño.vertex_groups.new(name=k)
            for i in cuales:
                grupo.add([int(i)], float(w[i]), "REPLACE")
    # Junto a la pretina, sin pliegues bruscos.
    # De pie no se queda como ha caído, sino con la forma y la tela calcadas de las láminas (calcar_vaqueros.py). En cada postura, el bulto es
    # el de la caída, contado desde esa forma: sumado a ella, el muslo se inflaba.
    calco = np.load(os.path.join(FIGURA, "vaqueros.npz"))
    reposo = calco["forma"].astype(float)
    sastre.apuntar(paño, reposo, caidas, pesos, mats, X, np.maximum(0.8, sastre.suave(sastre.TALLE - 0.12, sastre.TALLE - 0.05, reposo[:, 2])), sastre.suave(sastre.TALLE - 0.085, sastre.TALLE - 0.04, reposo[:, 2]))
    paño.data.vertices.foreach_set("co", reposo.astype(np.float32).ravel())
    paño.data.update()
    paño.data.uv_layers.new(name="UVMap").data.foreach_set("uv", calco["uv"].ravel())
    paño.data.materials.append(sastre.tejido("vaquero", lisa_de(os.path.join(FIGURA, "vaqueros.jpg")), lisa_de(os.path.join(FIGURA, "vaqueros-relieve.jpg"), True), 0.88))
    sastre.sombrear(paño, reposo, 0.25)
    sastre.dobladillo(paño, 0.0022, 0.012)
    return paño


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
    esculpir(cuerpo, huesos)
    rebajar(cuerpo, huesos)
    cuerpo.data.materials.append(piel_del_cuerpo(TONO_CUERPO))
    unir_cuello(cuerpo, cabeza, cabeza.data.vertices[punta].co.z, [o for o in de_cabeza if "tira" in o])
    pelos = vello(cuerpo)
    limpiar_nuca(cuerpo)
    for o in pelos:
        del o["tira"]
    ablandar_nudillos(cuerpo)
    agrandar_manos([cuerpo, *pelos], huesos)
    engordar_munecas([cuerpo, *pelos], huesos)
    respirar([cuerpo, *pelos])
    tensar(cuerpo, pelos, huesos)
    puesta = camiseta.hacer(cuerpo, pelos, huesos, trozo, args.telas.split(","), gestos_de)
    pantalon = next(o for o in bpy.data.objects if o.name == "vaqueros")
    sastre.ceñir(pantalon, puesta)
    cuero.hacer(pantalon, zapatos, cuerpo, puesta, pelos, huesos)  # Los zapatos solo sirven para que caiga el pantalón: aquí se cambian por las botas.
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

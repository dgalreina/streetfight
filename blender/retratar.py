"""Fotos de la chica en la misma postura, tamaño y sitio que en su lámina, para compararlas encima."""
import math
import os

import bpy
from mathutils import Matrix, Vector

# De la lámina de cuerpo entero: dónde pisa, cuánto mide y el centro de cada vista, en puntos.
SUELO, ALTO, ANCHO, FILAS = 979, 970, 440, 1024
CENTROS = {"frente": 314, "lado": 772, "espalda": 1246}
ESTATURA = 1.955  # Con casco y tacones, en metros del muñeco.


def girar(rig, hueso, eje, grados):
    """Gira un hueso alrededor de un eje del mundo, con lo que cuelga de él."""
    b = rig.pose.bones[hueso]
    sitio = b.matrix.copy()
    va = Matrix.Translation(sitio.translation)
    b.matrix = va @ Matrix.Rotation(math.radians(grados), 4, Vector(eje)) @ va.inverted() @ sitio
    bpy.context.view_layer.update()


BRAZO = ("brazo_", "brazoM_", "brazoS_", "brazoT_", "brazoU_")
ANTEBRAZO = ("antebrazo_", "antebrazoM_", "antebrazoT_", "antebrazoU_", "antebrazoG_")


def apuntar(rig, huesos, s, desde, hasta, meta):
    """Gira juntos esos huesos para que de una articulación a otra se vaya hacia `meta`."""
    va = rig.pose.bones[hasta + s].head - rig.pose.bones[desde + s].head
    q = va.rotation_difference(Vector(meta))
    for h in huesos:
        girar(rig, h + s, q.axis, math.degrees(q.angle))


def cerrar_mano(rig, s, m, cuanto):
    """La mano caída y suelta: la palma hacia el muslo y el pulgar por delante."""
    apuntar(rig, ("mano_",), s, "mano_", "dedo20_", (m * 0.10, -0.12, -1))
    muneca = rig.pose.bones["mano_" + s].head
    eje = (rig.pose.bones["dedo20_" + s].head - muneca).normalized()
    plano = lambda v: (v - eje * v.dot(eje)).normalized()
    va, quiere = plano(rig.pose.bones["dedo00_" + s].head - muneca), plano(Vector((-m * 0.45, -0.9, 0)))
    girar(rig, "mano_" + s, eje, math.degrees(math.atan2(eje.dot(va.cross(quiere)), va.dot(quiere))) * cuanto)
    # El pulgar, recogido junto a la mano.
    for a, b, meta in (("dedo40_", "dedo41_", (-m * 0.62, -0.62, -1)), ("dedo41_", "dedo42_", (-m * 0.12, -0.30, -1))):
        va = rig.pose.bones[b + s].head - rig.pose.bones[a + s].head
        q = va.rotation_difference(Vector(meta))
        girar(rig, a + s, q.axis, math.degrees(q.angle) * cuanto)
    for k in range(5):
        for j in range(3):
            b = rig.pose.bones[f"dedo{k}{j}_{s}"]
            girar(rig, b.name, tuple(b.matrix.to_3x3() @ Vector((1, 0, 0))), (11 if k < 4 else 3) * cuanto)


def reposar(rig):
    for b in rig.pose.bones:
        b.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def postura(rig, cual, P):
    reposar(rig)
    for s, m in (("i", 1), ("d", -1)):
        for h in ("musloS_", "musloM_", "muslo_"):
            girar(rig, h + s, (0, 1, 0), -m * P[cual]["abre"][s])
        girar(rig, "pie_" + s, (0, 1, 0), m * P[cual]["abre"][s])
        if P[cual].get("brazo"):
            # Hacia fuera, hacia atrás y hacia abajo, como caen en la lámina.
            fuera, atras = P[cual]["brazo"]
            apuntar(rig, BRAZO, s, "brazo_", "antebrazo_", (m * fuera, atras, -1))
            fuera, atras = P[cual]["ante"]
            apuntar(rig, ANTEBRAZO, s, "antebrazo_", "mano_", (m * fuera, atras, -1))
        if P[cual].get("mano", 1):
            cerrar_mano(rig, s, m, P[cual].get("mano", 1))


CAIDO = dict(brazo=(0.24, 0.17), ante=(0.30, -0.08))
POSTURAS = {"frente": dict(abre=dict(i=-1.4, d=10.7), **CAIDO), "lado": dict(abre=dict(i=0, d=0), **CAIDO), "espalda": dict(abre=dict(i=4.5, d=4.5), **CAIDO)}
POSTURAS["traje"] = dict(POSTURAS["espalda"], mano=0)


def laminas(carpeta, rig):
    e = bpy.context.scene
    e.render.engine = "BLENDER_EEVEE"
    e.render.film_transparent = True
    e.view_settings.view_transform = "Standard"
    e.render.resolution_x, e.render.resolution_y = ANCHO, FILAS
    e.render.resolution_percentage = int(os.environ.get("RETRATO", 100))
    mundo = bpy.data.worlds.new("gris")
    e.world = mundo
    mundo.use_nodes = True
    mundo.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.5, 0.52, 1)
    mundo.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sol = bpy.data.objects.new("sol", bpy.data.lights.new("sol", "SUN"))
    sol.data.energy = 2.6
    e.collection.objects.link(sol)
    camara = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    e.collection.objects.link(camara)
    e.camera = camara
    camara.data.type = "ORTHO"
    m = ESTATURA / ALTO
    camara.data.ortho_scale = FILAS * m
    z = (SUELO - FILAS / 2) * m
    os.makedirs(carpeta, exist_ok=True)
    for cual, giro in (("frente", 0), ("lado", -90), ("espalda", 180)):
        postura(rig, cual, POSTURAS)
        a = math.radians(giro)
        camara.location = (math.sin(a) * 8, -math.cos(a) * 8, z)
        camara.rotation_euler = (math.radians(90), 0, a)
        sol.rotation_euler = (math.radians(50), 0, a - 0.7)
        e.render.filepath = os.path.join(os.path.abspath(carpeta), cual + ".png")
        bpy.ops.render.render(write_still=True)

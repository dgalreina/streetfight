"""Le pone la textura a la chica, le hace las fotos de comparar y la exporta.

  blender --background PLANA.blend --python blender/texturar_chica.py -- CARPETA_TEXTURAS [--fotos CARPETA] [--glb SALIDA]"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import boca_chica
import pesar_brazos
import retratar


def material(carpeta):
    m = bpy.data.materials.new("chica")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]

    def foto(nombre, dato):
        t = n.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(os.path.abspath(os.path.join(carpeta, nombre + ".png")))
        if dato:
            t.image.colorspace_settings.name = "Non-Color"
        return t

    l.new(foto("chica_color", False).outputs["Color"], b.inputs["Base Color"])
    s = n.new("ShaderNodeSeparateColor")
    l.new(foto("chica_brillo", True).outputs["Color"], s.inputs["Color"])
    l.new(s.outputs["Green"], b.inputs["Roughness"])
    l.new(s.outputs["Blue"], b.inputs["Metallic"])
    k = n.new("ShaderNodeMath")
    k.operation, k.inputs[1].default_value = "MULTIPLY", 0.5
    l.new(s.outputs["Red"], k.inputs[0])
    l.new(k.outputs[0], b.inputs["Specular IOR Level"])
    r = n.new("ShaderNodeNormalMap")
    l.new(foto("chica_relieve", True).outputs["Color"], r.inputs["Color"])
    l.new(r.outputs["Normal"], b.inputs["Normal"])
    return m


LEJOS, ALTURA = 6.0, 1.32


def estudio(e):
    """La luz de la lámina: grande y blanca por delante, y dos azules por detrás."""
    w = bpy.data.worlds.new("estudio")
    e.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.49, 0.5, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.11
    luces = []
    for nombre, grados, alto, lejos, tam, fuerza, color in (("clave", -38, 3.0, 3.2, 1.0, 200, (1, 0.95, 0.9)), ("otra", 42, 2.4, 3.4, 0.6, 85, (1, 0.93, 0.85)), ("azul", 128, 1.8, 2.6, 1.0, 26, (0.12, 0.35, 1)), ("azul2", -128, 1.8, 2.6, 1.0, 22, (0.12, 0.35, 1))):
        o = bpy.data.objects.new(nombre, bpy.data.lights.new(nombre, "AREA"))
        o.data.energy, o.data.size, o.data.color = fuerza, tam, color
        e.collection.objects.link(o)
        luces.append((o, grados, alto, lejos))
    return luces


def main():
    p = argparse.ArgumentParser()
    p.add_argument("carpeta")
    p.add_argument("--fotos")
    p.add_argument("--glb")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    o = next(o for o in bpy.data.objects if o.type == "MESH")
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    m = material(a.carpeta)
    de = {k: np.zeros(len(o.data.vertices), bool) for k in ("piel_cara", "capucha")}
    for f in o.data.polygons:
        k = o.data.materials[f.material_index].name
        if k in de:
            de[k][list(f.vertices)] = True
    o.data.materials.clear()
    o.data.materials.append(m)
    for f in o.data.polygons:
        f.material_index = 0
    retratar.reposar(rig)
    # `pesar_brazos` quita retales: los puntos de la cara y la capucha se apuntan en la malla para no perder la cuenta.
    for k, v in de.items():
        o.data.attributes.new(k, "FLOAT", "POINT").data.foreach_set("value", v.astype(np.float32))
    pesar_brazos.arreglar(o, rig)
    for k in de:
        de[k] = np.array([d.value > 0.5 for d in o.data.attributes[k].data])
        o.data.attributes.remove(o.data.attributes[k])
    boca_chica.arreglar(o, rig, de["piel_cara"], de["capucha"])
    for t in (n for n in m.node_tree.nodes if n.type == "TEX_IMAGE"):
        nombre = t.image.name
        boca_chica.pintar(t.image, *((boca_chica.DENTRO, boca_chica.DIENTE) if "color" in nombre else ((0, 1, 0), (0.6, 0.28, 0)) if "brillo" in nombre else ((0.5, 0.5, 1), (0.5, 0.5, 1))))
    e = bpy.context.scene
    if a.fotos:
        for x in [x for x in bpy.data.objects if x.type in ("LIGHT", "CAMERA")]:
            bpy.data.objects.remove(x)
        luces = estudio(e)
        e.render.engine = "BLENDER_EEVEE"
        e.render.film_transparent = True
        e.view_settings.view_transform = "Standard"
        c = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
        e.collection.objects.link(c)
        e.camera = c
        c.data.type = "ORTHO"
        k = retratar.ESTATURA / retratar.ALTO
        cabeza = 0.00048
        for nombre, cual, giro, ancho, alto, metro, sitio in (("frente", "frente", 0, 440, 1024, k, (0, 0, (979 - 512) * k)), ("lado", "lado", -90, 440, 1024, k, (0, 0, (979 - 512) * k)), ("espalda", "espalda", 180, 440, 1024, k, (0, 0, (979 - 512) * k)),
                                                              ("tres", "frente", -35, 440, 1024, k, (0, 0, (979 - 512) * k)), ("tres2", "espalda", 140, 440, 1024, k, (0, 0, (979 - 512) * k)), ("c_frente", "frente", 0, 640, 700, cabeza, (0, 0, 1.955 - 342 * cabeza)), ("c_lado", "lado", -90, 640, 700, 0.000465, (0, -0.0294, 1.955 - 333 * 0.000465))):
            retratar.postura(rig, cual, retratar.POSTURAS)
            g = math.radians(giro)
            if os.environ.get("FOTOS") and nombre not in os.environ["FOTOS"].split(","):
                continue
            c.data.ortho_scale = max(ancho, alto) * metro
            v = Vector(sitio) + Vector((math.sin(g), -math.cos(g), 0)) * 8
            c.data.type = "ORTHO"
            if alto == 1024:
                # Como la lámina: una cámara de verdad a 6 m y a la altura de la cadera, con el encuadre corrido y no inclinada.
                c.data.type, c.data.sensor_width, c.data.sensor_fit = "PERSP", 36, "AUTO"
                c.data.lens = 36 * LEJOS / (max(ancho, alto) * metro)
                v = Vector((math.sin(g), -math.cos(g), 0)) * (LEJOS + (0.15 if nombre == "lado" else 0)) + Vector((0, 0, ALTURA))
                c.data.shift_y = (sitio[2] - ALTURA) / (max(ancho, alto) * metro)
            else:
                c.data.shift_y = 0
            c.location, c.rotation_euler = v, (math.pi / 2, 0, g)
            e.render.resolution_x, e.render.resolution_y = ancho, alto
            e.render.resolution_percentage = 200 if alto == 1024 else 100
            for luz, grados, h, lejos in luces:
                q = g + math.radians(grados)
                luz.location = (math.sin(q) * lejos, -math.cos(q) * lejos, h)
                luz.rotation_euler = (Vector((0, 0, 1.15)) - luz.location).to_track_quat("-Z", "Y").to_euler()
            e.render.filepath = os.path.join(os.path.abspath(a.fotos), nombre + ".png")
            bpy.ops.render.render(write_still=True)
    if a.glb:
        retratar.reposar(rig)
        # Lo que refleja cada tela no viaja al juego: allí manda lo mate que es.
        b = m.node_tree.nodes["Principled BSDF"]
        for l in list(b.inputs["Specular IOR Level"].links):
            m.node_tree.links.remove(l)
        b.inputs["Specular IOR Level"].default_value = 0.5
        m.use_backface_culling = False
        for x in [x for x in bpy.data.objects if x.type in ("LIGHT", "CAMERA")]:
            bpy.data.objects.remove(x)
        bpy.ops.export_scene.gltf(filepath=os.path.abspath(a.glb), export_format="GLB", export_apply=False, export_image_format="WEBP", export_image_quality=88, export_animations=False, export_extras=True, export_lights=False, export_cameras=False,
                                  export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_generic_quantization=12, export_influence_nb=4)
        print("GLB", os.path.getsize(a.glb) // 1024, "KB")


main()

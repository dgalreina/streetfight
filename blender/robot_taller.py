"""Lo que hace blender/robot.py con las piezas ya modeladas: fotos con la cámara de la lámina, texturas y el GLB."""
import json
import math
import os
import time

import bpy
import numpy as np

COLORES = [((.62, .62, .61), 0, .26), ((.030, .031, .034), .35, .34), ((.52, .51, .50), 1, .28), ((.014, .014, .015), 0, .62), ((.08, .35, 1.0), 0, .3), ((.72, .33, .16), 1, .35), ((.13, .13, .135), .85, .36)]


def lisos():
    """Un material por cada cosa, sin texturas."""
    sale = []
    for i, (c, metal, mate) in enumerate(COLORES):
        m = bpy.data.materials.new(f"liso{i}")
        m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = (*c, 1)
        b.inputs["Metallic"].default_value, b.inputs["Roughness"].default_value = metal, mate
        if i == 4:
            b.inputs["Emission Color"].default_value = (.10, .42, 1, 1)
            b.inputs["Emission Strength"].default_value = 6
        sale.append(m)
    return sale


def plato(r):
    """Estudio gris, como el de la lámina."""
    esc = bpy.context.scene
    esc.render.engine = "CYCLES"
    pref = bpy.context.preferences.addons["cycles"].preferences
    for tipo in ("OPTIX", "CUDA"):
        try:
            pref.compute_device_type = tipo
            break
        except TypeError:
            pass
    pref.get_devices()
    for d in pref.devices:
        d.use = d.type != "CPU"
    esc.cycles.device = "GPU"
    esc.cycles.samples = 48
    esc.cycles.use_denoising = True
    esc.view_settings.view_transform = "Standard"
    mundo = bpy.data.worlds.new("m")
    esc.world = mundo
    mundo.use_nodes = True
    fondo = next(n for n in mundo.node_tree.nodes if n.type == "BACKGROUND")
    fondo.inputs[0].default_value, fondo.inputs[1].default_value = (.50, .50, .50, 1), .85
    def luz(sitio, mira, talla, vatios):
        l = bpy.data.lights.new("l", "AREA")
        l.size, l.energy = talla, vatios
        o = bpy.data.objects.new("l", l)
        esc.collection.objects.link(o)
        o.location = sitio
        d = np.subtract(mira, sitio)
        o.rotation_euler = __import__("mathutils").Vector(d).to_track_quat("-Z", "Y").to_euler()
        return o
    return luz


def foto(ruta, grados, centro_px=308, lejos=10.0, ancho=512, alto=1024, talla=None, mira=None, sube=0.0, muestras=48):
    """`grados`: 0, de frente; 90, su derecha (como el perfil de la lámina)."""
    esc = bpy.context.scene
    K = 1.947e-3
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if cam.name not in esc.collection.objects:
        esc.collection.objects.link(cam)
    esc.camera = cam
    a = math.radians(grados)
    c = np.array(mira if mira is not None else (0, .888, 0), float)
    if centro_px != 308:
        c = c + np.array((0, 0, (centro_px - 715) * K)) if grados == 90 else c
    c[1] -= BAJO
    talla = talla or alto * K
    d = np.array((-math.sin(a) * math.cos(sube), math.sin(sube), math.cos(a) * math.cos(sube)))
    s = c + d * lejos
    cam.location = (s[0], -s[2], s[1])
    cam.rotation_euler = (math.pi / 2 - sube, 0, -a)
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = 2 * math.atan(talla / 2 / lejos)
    cam.data.clip_end = 100
    luces = [o for o in bpy.data.objects if o.name.startswith("l") and o.type == "LIGHT"]
    for o in luces:
        bpy.data.objects.remove(o)
    def area(x, y, z, t, w):
        """Luces que van con la cámara: a su derecha, arriba, hacia ella."""
        p = np.array((x * math.cos(a) - z * math.sin(a), y, x * math.sin(a) + z * math.cos(a)))
        LUZ((p[0], -p[2], p[1]), (0, 0, 1.0), t, w)
    area(-1.5, 4.2, 3.0, 2.2, 110)
    area(3.2, 2.4, 2.0, 1.4, 45)
    area(-3.4, 1.6, .6, 1.2, 30)
    esc.render.resolution_x, esc.render.resolution_y = ancho, alto
    esc.cycles.samples = muestras
    esc.render.filepath = ruta
    esc.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)


def quitar(ob, r, fuera):
    """Esconde las piezas de esos huesos: devuelve otra malla sin ellas."""
    me = ob.data.copy()
    h = np.empty(len(me.vertices), int)
    me.attributes["hueso"].data.foreach_get("value", h)
    fuera = {r.NOMBRES.index(n) for n in fuera}
    import bmesh
    b = bmesh.new()
    b.from_mesh(me)
    b.verts.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[v for v in b.verts if h[v.index] in fuera], context="VERTS")
    b.to_mesh(me)
    b.free()
    o = bpy.data.objects.new(ob.name + "_sin", me)
    bpy.context.scene.collection.objects.link(o)
    return o


def hacer(r):
    global LUZ, BAJO
    BAJO = r.BAJO
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    t0 = time.time()
    bpy.context.preferences.edit.use_global_undo = False
    tris = lambda ps: sum(len(f) - 2 for p in ps for f in p["F"])
    por = {}
    for p in r.PIEZAS + r.DOBLES:
        por[p["hueso"]] = por.get(p["hueso"], 0) + tris([p])
    print("TRIÁNGULOS", tris(r.PIEZAS + r.DOBLES), "huesos", len(r.HUESOS), "placas", len(r.PLACAS))
    print("  ", {k: sum(v for n, v in por.items() if n.startswith(k)) for k in ("placa", "roto", "metralleta")})
    print("  ", sorted(por.items(), key=lambda x: -x[1])[:24])
    LUZ = plato(r)
    rotos = [n for n in r.HUESOS if n.startswith("roto")]
    carpeta = r.opcion("--fotos")
    if r.opcion("--texturas"):
        import robot_pintar
        ob = robot_pintar.texturar(r, r.opcion("--texturas"))
        if r.opcion("--glb"):
            robot_pintar.exportar(r, ob, r.opcion("--glb"))
    else:
        ob = r.juntar(r.PIEZAS + r.DOBLES, "robot")
        for m in lisos():
            ob.data.materials.append(m)
    if not carpeta:
        return
    os.makedirs(carpeta, exist_ok=True)
    que = (r.opcion("--vistas") or "frente,perfil,espalda").split(",")
    V = quitar(ob, r, rotos)
    ob.hide_render = True
    if "frente" in que:
        foto(f"{carpeta}/v_frente.png", 0)
    if "perfil" in que:
        foto(f"{carpeta}/v_perfil.png", 90, 735)
    if "espalda" in que:
        foto(f"{carpeta}/v_espalda.png", 180)
    if "tres" in que:
        foto(f"{carpeta}/v_tres.png", 35, sube=.08, ancho=640)
        foto(f"{carpeta}/v_tres2.png", 215, sube=.08, ancho=640)
    for q in que:
        if ":" in q:  # nombre:grados:x:y:z:talla[:sube]
            n, g, x, y, z, s, *u = q.split(":")
            foto(f"{carpeta}/c_{n}.png", float(g), mira=(float(x), float(y), float(z)), talla=float(s), ancho=900, alto=900, sube=float(u[0]) if u else 0)
    if "marco" in que:
        V.hide_render = True
        quitar(ob, r, rotos + list(r.PLACAS))
        bpy.data.objects[-1]
        foto(f"{carpeta}/v_marco.png", 30, sube=.05, ancho=640)
        foto(f"{carpeta}/v_marco2.png", 210, sube=.05, ancho=640)
    print("LISTO", round(time.time() - t0, 1))

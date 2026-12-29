"""Prepara a la chica para pintarla: la despliega en plano y apunta dónde cae cada punto en cada vista de su lámina.

  blender --background CHICA.blend --python blender/desplegar_chica.py -- SALIDA.npz SALIDA.blend"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retratar

GRANDE = {"piel_cara": 2.6, "mascara": 1.7, "casco": 1.5, "capucha": 1.1, "media": 2.3, "piel": 1.1, "metal": 0.7, "cremallera": 0.8, "hueco": 0.1, "cristal": 0.3}  # Lo que ocupa cada cosa en la textura.


def main():
    salida, blend = sys.argv[sys.argv.index("--") + 1:]
    o = next(o for o in bpy.data.objects if o.type == "MESH")
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    m = o.data
    for b in rig.pose.bones:
        b.matrix_basis.identity()
    # Sobran triángulos en costuras y tornillos: se quitan los que no cambian la forma.
    d = o.modifiers.new("aligera", "DECIMATE")
    d.ratio = 0.62
    d.use_collapse_triangulate = True
    # El casco y la capucha se quedan como están: ahí se notaría en el contorno.
    grupo = o.vertex_groups.new(name="aligera")
    fijos = {i for f in m.polygons if m.materials[f.material_index].name in ("casco", "capucha", "piel_cara", "hueco", "metal") for i in f.vertices}
    grupo.add([i for i in range(len(m.vertices)) if i not in fijos], 1.0, "REPLACE")
    d.vertex_group, d.vertex_group_factor = "aligera", 10.0
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    while o.modifiers[0] != d:
        bpy.ops.object.modifier_move_up(modifier=d.name)
    bpy.ops.object.modifier_apply(modifier=d.name)
    o.vertex_groups.remove(o.vertex_groups["aligera"])
    m = o.data
    # Se agranda de mentira lo que tiene que llevar más detalle, se despliega y vuelve a su tamaño.
    while m.uv_layers:
        m.uv_layers.remove(m.uv_layers[0])
    capa = m.uv_layers.new(name="uv")
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.0, area_weight=0.3, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.zeros(len(m.loops) * 2, np.float32)
    capa.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    nombres = [k.name for k in m.materials]
    # Las islas de cara, casco y máscara, más grandes: se escala cada cara igual y se vuelve a repartir.
    escala = np.ones(len(m.loops))
    for f in m.polygons:
        escala[f.loop_start:f.loop_start + f.loop_total] = GRANDE.get(nombres[f.material_index], 1.0)
    uv *= escala[:, None]
    capa.data.foreach_set("uv", uv.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=0.0012, rotate=True, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    capa = m.uv_layers[0]
    capa.data.foreach_get("uv", uv.ravel())
    uv = np.zeros(len(m.loops) * 2, np.float32)
    capa.data.foreach_get("uv", uv)
    m.calc_loop_triangles()
    T = np.array([t.vertices[:] for t in m.loop_triangles])
    TL = np.array([t.loops[:] for t in m.loop_triangles])
    TM = np.array([t.material_index for t in m.loop_triangles])
    datos = dict(uv=uv.reshape(-1, 2)[TL], tri=T, mat=TM, nombres=np.array(nombres), reposo=np.array([v.co[:] for v in m.vertices]))
    for vista in ("frente", "lado", "espalda"):
        retratar.postura(rig, vista, retratar.POSTURAS)
        d = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        datos[vista] = np.array([v.co[:] for v in d.vertices])
        datos[vista + "_n"] = np.array([v.normal[:] for v in d.vertices])
    np.savez(salida, **datos)
    retratar.postura(rig, "frente", dict(frente=dict(abre=dict(i=0, d=0), brazo=0, mano=0)))
    print("DESPLEGADA", len(T), "ocupa", round(float(np.abs(np.cross(datos["uv"][:, 1] - datos["uv"][:, 0], datos["uv"][:, 2] - datos["uv"][:, 0])).sum() / 2), 2))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend))


main()

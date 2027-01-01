"""Las texturas del soldado robot y su GLB. Una sola hoja para todo, metralleta incluida: color, relieve, y mate y metal.
Los cantos redondos y las sombras de contacto se calculan con Cycles; juntas, ranuras, tornillos y desgaste se dibujan aquí, en los puntos
de la lámina (`DIBUJO`). Las luces no llevan textura propia: en el juego se enciende lo que es azul (src/robot.ts)."""
import json
import math
import os
import time

import bpy
import numpy as np

from robot_formas import ACERO, BLANCO, COBRE, GOMA, GRIS, LUZ, NEGRO, suave

LADO = 2048
#         color, metal, mate
TONOS = {BLANCO: ((.480, .502, .530), 0, .22), NEGRO: ((.028, .030, .034), .45, .32), ACERO: ((.58, .585, .60), 1, .25), GOMA: ((.012, .012, .013), 0, .60), LUZ: ((0, .09, 1.0), 0, .25), COBRE: ((.72, .33, .15), 1, .34), GRIS: ((.20, .203, .21), .95, .32)}
AMBAR = (1.0, .40, .02)
AZUL = (.01, .13, .95)  # Lo que las luces tiñen a su alrededor: es su halo, y no cuesta nada al dibujar.

# Lo dibujado en las placas: pieza, trozo de la lámina, qué es y por dónde pasa. Las ranuras: dos puntas y medio ancho.
DIBUJO = [
    ("placa_pecho", "f1", "junta", [(913, 448), (850, 520), (783, 606)]), ("placa_pecho", "f1", "junta", [(913, 448), (968, 512), (988, 560)]), ("placa_pecho", "f1", "junta", [(988, 560), (985, 640)]),
    ("placa_pecho", "f1", "junta", [(915, 346), (960, 366), (1020, 372)]), ("placa_pecho", "f1", "junta", [(833, 770), (846, 700), (888, 650), (985, 640)]), ("placa_pecho", "f1", "junta", [(709, 490), (709, 618)]),
    ("placa_pecho", "f1", "ranura", [(902, 430), (921, 400), 9]), ("placa_pecho", "f1", "ranura", [(700, 487), (726, 487), 2.5]),
    ("placa_pecho", "f1", "ambar", [(906, 424), (910, 417), 4.5]), ("placa_pecho", "f1", "ambar", [(914, 411), (918, 404), 4.5]),
    *[("placa_pecho", "f1", "tornillo", p) for p in ((848, 446), (776, 606), (826, 650), (880, 740), (884, 832), (962, 574), (944, 330), (1000, 600))],
    ("placa_espalda_i", "e1", "junta", [(520, 700), (565, 672), (620, 658), (664, 653)]), ("placa_espalda_i", "e1", "junta", [(424, 548), (468, 600), (522, 692)]), ("placa_espalda_i", "e1", "junta", [(452, 245), (520, 262), (580, 284)]),
    ("placa_espalda_i", "e1", "junta", [(440, 360), (520, 346), (600, 352), (662, 378)]), ("placa_espalda_i", "e1", "junta", [(650, 590), (650, 650)]), ("placa_espalda_i", "e1", "ranura", [(455, 442), (455, 470), 7.5]),
    *[("placa_espalda_i", "e1", "tornillo", p) for p in ((643, 580), (643, 667), (609, 326), (480, 270), (634, 830), (560, 760), (470, 620), (680, 835))],
    ("placa_espalda_i", "p1", "ranura", [(343, 378), (354, 352), 7]), ("placa_espalda_i", "p1", "ranura", [(378, 722), (386, 768), 13]), ("placa_espalda_i", "p1", "junta", [(355, 395), (350, 500), (362, 610), (352, 690)]),
    ("placa_costado_i", "p1", "junta", [(462, 660), (450, 730)]), ("placa_costado_i", "p1", "junta", [(742, 690), (768, 850)]), ("placa_costado_i", "p1", "junta", [(600, 690), (596, 830)]), ("placa_costado_i", "p1", "ranura", [(795, 745), (812, 790), 7]),
    *[("placa_costado_i", "p1", "tornillo", p) for p in ((475, 700), (560, 790), (640, 800), (720, 800), (845, 890))],
    ("placa_hombro_i", "p1", "ranura", [(600, 444), (600, 476), 9]), ("placa_hombro_i", "p1", "junta", [(672, 372), (715, 376), (748, 404)]), ("placa_hombro_i", "p1", "junta", [(545, 395), (620, 350), (700, 335), (785, 372)]), ("placa_hombro_i", "p1", "junta", [(640, 560), (720, 585), (775, 575)]),
    *[("placa_hombro_i", "p1", "tornillo", p) for p in ((660, 560), (782, 585), (670, 672), (560, 505), (790, 500))],
    ("placa_antebrazo_i", "p2", "ranura", [(597, 42), (606, 72), 8]), ("placa_antebrazo_i", "p2", "junta", [(655, 218), (690, 248), (725, 260), (758, 254)]), ("placa_antebrazo_i", "p2", "junta", [(735, 410), (790, 428), (838, 408)]),
    *[("placa_antebrazo_i", "p2", "tornillo", p) for p in ((727, 15), (628, 200), (755, 480), (840, 455), (700, 330))],
    ("placa_mano_i", "p2", "junta", [(806, 570), (812, 690)]), ("placa_mano_i", "p2", "junta", [(885, 560), (905, 690)]), *[("placa_mano_i", "p2", "tornillo", p) for p in ((792, 582), (796, 670), (906, 636), (874, 578))],
    ("placa_muslo_i", "f2", "junta", [(978, 376), (1030, 430), (1062, 520), (1072, 640), (1074, 815)]), ("placa_muslo_i", "f2", "junta", [(985, 232), (1040, 250), (1095, 245)]), ("placa_muslo_i", "f2", "junta", [(905, 700), (960, 790), (985, 880)]),
    ("placa_muslo_i", "p2", "junta", [(606, 500), (640, 600), (690, 720), (752, 815), (788, 900), (797, 975)]), ("placa_muslo_i", "p2", "ranura", [(772, 560), (772, 700), 13]),
    *[("placa_muslo_i", "p2", "tornillo", p) for p in ((612, 499), (765, 955), (853, 988), (533, 720), (700, 880))], ("placa_muslo_i", "f2", "ranura", [(1092, 797), (1112, 797), 2.5]),
    ("placa_corva_i", "e2", "junta", [(570, 600), (632, 590)]), ("placa_corva_i", "e2", "tornillo", (590, 700)),
    ("placa_rodilla_i", "f2", "tornillo", (1110, 926)), ("placa_rodilla_i", "f2", "tornillo", (1110, 1122)), ("placa_rodilla_i", "f2", "junta", [(1060, 1040), (1110, 1060), (1160, 1040)]),
    ("placa_espinilla_i", "p3", "junta", [(436, 268), (490, 250), (542, 238)]), ("placa_espinilla_i", "p3", "ranura", [(462, 253), (474, 246), 6]), ("placa_espinilla_i", "p3", "junta", [(412, 520), (450, 505), (486, 490)]), ("placa_espinilla_i", "p3", "junta", [(600, 30), (640, 90), (690, 130)]),
    *[("placa_espinilla_i", "p3", "tornillo", p) for p in ((396, 567), (487, 490), (413, 625), (560, 350), (470, 130))],
    ("placa_cana_i", "p3", "junta", [(455, 712), (520, 830), (585, 960), (648, 1085)]), ("placa_cana_i", "p3", "junta", [(600, 1078), (650, 1060)]), *[("placa_cana_i", "p3", "tornillo", p) for p in ((430, 818), (502, 903), (614, 1118), (640, 1160), (470, 760))],
    ("placa_empeine_i", "p3", "junta", [(770, 1205), (760, 1305)]), ("placa_empeine_i", "p3", "tornillo", (820, 1290)), ("placa_empeine_i", "p3", "tornillo", (742, 1222)),
    ("placa_casco", "p1", "junta", [(962, 262), (975, 215), (1000, 185), (1034, 172)]), ("placa_casco", "p1", "junta", [(712, 70), (706, 118)]), ("placa_casco", "p1", "ranura", [(968, 242), (976, 212), 4]),
    ("placa_casco", "f1", "junta", [(709, 142), (760, 142), (786, 168)]), ("placa_casco", "f1", "ranura", [(709, 70), (734, 70), 4]), ("placa_casco", "f1", "tornillo", (772, 92)), ("placa_casco", "f1", "tornillo", (796, 195)), ("placa_casco", "p1", "tornillo", (976, 342)), ("placa_casco", "p1", "tornillo", (860, 150)),
    ("placa_pelvis", "f2", "ranura", [(726, 282), (741, 282), 2.5]), ("placa_pelvis", "f2", "junta", [(846, 200), (880, 180)]), *[("placa_pelvis", "f2", "tornillo", p) for p in ((800, 290), (812, 345), (880, 105), (898, 50), (770, 210), (795, 420))],
    *[("placa_sacro", "e2", "tornillo", p) for p in ((788, 148), (743, 148), (822, 245), (870, 130), (926, 48), (800, 440))], ("placa_sacro", "e2", "junta", [(830, 118), (866, 148)]), ("placa_sacro", "e2", "ranura", [(743, 452), (775, 452), 2]),
    ("placa_vientre_i", "f1", "tornillo", (785, 840)),
]
MEDIO = {"f1": 308, "f2": 313, "f3": 313, "e1": 1208, "e2": 1208, "e3": 1208}


def elegir(*obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def desplegar(r, ob):
    """Reparte la hoja: cada pieza, según lo que merece (`uv`); lo de dentro, poco."""
    me = ob.data
    elegir(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    capa = me.uv_layers.active.data
    uv = np.empty(len(capa) * 2, np.float32)
    capa.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    i = 0
    for p in r.PIEZAS:
        n = sum(len(f) for f in p["F"])
        uv[i:i + n] *= p["uv"]
        i += n
    capa.foreach_set("uv", uv.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=.0011, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    capa = me.uv_layers.active.data
    uv = np.empty(len(capa) * 2, np.float32)
    capa.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2).copy()
    i, usado = 0, 0
    for p in r.PIEZAS:
        n = sum(len(f) for f in p["F"])
        p["UV"] = uv[i:i + n]
        i += n
        # Cuánto mide un punto de la hoja en esta pieza, en metros.
        a3 = a2 = 0
        k = 0
        for f in p["F"]:
            q, t = p["V"][list(f)], p["UV"][k:k + len(f)]
            for j in range(1, len(f) - 1):
                a3 += np.linalg.norm(np.cross(q[j] - q[0], q[j + 1] - q[0]))
                u, v = t[j] - t[0], t[j + 1] - t[0]
                a2 += abs(u[0] * v[1] - u[1] * v[0])
            k += len(f)
        usado += a2 / 2
        p["punto"] = math.sqrt(a3 / max(a2, 1e-12)) / LADO
    print("HOJA usada", round(usado, 2), "milímetros por punto en el pecho", [round(p["punto"] * 1000, 2) for p in r.PIEZAS if p["hueso"] == "placa_pecho"])


def hornear(r, ob, dobles):
    me = ob.data
    m = bpy.data.materials.new("horno")
    m.use_nodes = True
    t = m.node_tree
    sale = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    em, foto = t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeTexImage")
    geo, bisel, dato = t.nodes.new("ShaderNodeNewGeometry"), t.nodes.new("ShaderNodeBevel"), t.nodes.new("ShaderNodeVertexColor")
    bisel.samples, bisel.inputs["Radius"].default_value = 8, .0014
    dato.layer_name = "ids"
    t.links.new(bisel.outputs[0], b.inputs["Normal"])
    for o in (ob, dobles):
        o.data.materials.clear()
        o.data.materials.append(m)
        o.data.polygons.foreach_set("material_index", [0] * len(o.data.polygons))
    ids = me.attributes.new("ids", "FLOAT_COLOR", "CORNER")
    valores = []
    for i, p in enumerate(r.PIEZAS):
        for f, mt in zip(p["F"], p["m"]):
            valores += [mt / 16, i / 1024, 0, 1] * len(f)
    ids.data.foreach_set("color", valores)
    esc = bpy.context.scene
    esc.render.bake.margin = 7
    esc.render.bake.use_clear = False
    esc.world.light_settings.distance = .16
    def pasada(objeto, que, tipo, muestras, vacio=(0, 0, 0, 0), nodo=None):
        im = bpy.data.images.new(que, LADO, LADO, alpha=True, float_buffer=True, is_data=True)
        im.generated_color = vacio
        foto.image = im
        t.nodes.active = foto
        for l in list(sale.inputs[0].links):
            t.links.remove(l)
        if nodo is not None:
            for l in list(em.inputs[0].links):
                t.links.remove(l)
            t.links.new(nodo, em.inputs[0])
        t.links.new((em if nodo is not None else b).outputs[0], sale.inputs[0])
        esc.cycles.samples = muestras
        esc.cycles.use_denoising = False
        elegir(objeto)
        bpy.ops.object.bake(type=tipo)
        px = np.empty(LADO * LADO * 4, np.float32)
        im.pixels.foreach_get(px)
        bpy.data.images.remove(im)
        return px.reshape(LADO, LADO, 4)
    placas = set(r.PLACAS)
    rotos = {n for n in r.NOMBRES if n.startswith("roto")}
    resto = set(r.NOMBRES) - placas - rotos
    import robot_taller
    marco, carcasa, munon = (robot_taller.quitar(ob, r, r_) for r_ in (placas | rotos, resto | rotos, resto | placas))
    otro_marco, otra_carcasa = robot_taller.quitar(dobles, r, placas | rotos), robot_taller.quitar(dobles, r, resto | rotos)
    dobles.hide_render = True
    esconder = lambda *o: [setattr(x, "hide_render", x in o) for x in (ob, marco, carcasa, munon, otro_marco, otra_carcasa)]
    esconder(marco, carcasa, munon, otro_marco, otra_carcasa)
    d = {"sitio": pasada(ob, "sitio", "EMIT", 1, nodo=geo.outputs["Position"]), "normal": pasada(ob, "normal", "EMIT", 1, nodo=geo.outputs["True Normal"]), "ids": pasada(ob, "ids", "EMIT", 1, nodo=dato.outputs[0])}
    d["relieve"] = pasada(ob, "relieve", "NORMAL", 48, (.5, .5, 1, 1))
    esconder(ob, munon)
    tapado = pasada(marco, "ao", "AO", 64) + pasada(carcasa, "ao", "AO", 64)
    esconder(ob, munon, carcasa, otra_carcasa)
    abierto = pasada(marco, "ao", "AO", 64)
    esconder(ob, marco, carcasa, otro_marco, otra_carcasa)
    roto = pasada(munon, "ao", "AO", 32)
    # El armazón, a medias entre con placas y sin ellas: vale para los dos casos.
    hay = abierto[..., 3:] > .5
    d["ao"] = np.where(hay, .45 * tapado + .55 * abierto, tapado)[..., 0] + roto[..., 0]
    for o in (marco, carcasa, munon, otro_marco, otra_carcasa):
        bpy.data.objects.remove(o)
    return d


def ruido(p, celda, semilla):
    """Manchas suaves en el espacio, de 0 a 1."""
    azar = np.random.default_rng(semilla).random((64, 64, 64)).astype(np.float32)
    q = p / celda
    i = np.floor(q).astype(int)
    f = (q - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    v = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
                v = v + w * azar[(i[..., 0] + a) % 64, (i[..., 1] + b) % 64, (i[..., 2] + c) % 64]
    return v


def a_tramo(x, y, puntos):
    """Distancia a una línea quebrada."""
    d = np.full(x.shape, 9.0)
    for (ax, ay), (bx, by) in zip(puntos, puntos[1:]):
        ux, uy = bx - ax, by - ay
        t = np.clip(((x - ax) * ux + (y - ay) * uy) / max(ux * ux + uy * uy, 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - t * ux, y - ay - t * uy))
    return d


def pintar(r, d):
    """Devuelve color (lineal), mate y metal, y relieve."""
    P = np.stack((d["sitio"][..., 0], d["sitio"][..., 2], -d["sitio"][..., 1]), -1)
    N = np.stack((d["normal"][..., 0], d["normal"][..., 2], -d["normal"][..., 1]), -1)
    hay = d["ids"][..., 3] > .5
    mat, cual = np.rint(d["ids"][..., 0] * 16).astype(int), np.rint(d["ids"][..., 1] * 1024).astype(int)
    mat[~hay] = NEGRO
    color, metal, mate = (np.array([TONOS[k][j] for k in range(7)], np.float32)[mat] for j in range(3))
    punto = np.array([p["punto"] for p in r.PIEZAS], np.float32)[np.clip(cual, 0, len(r.PIEZAS) - 1)]
    duenos = np.array([p["hueso"] for p in r.PIEZAS])
    ao = np.clip(d["ao"], 0, 1)
    blanco = mat == BLANCO

    hondo = np.zeros((LADO, LADO), np.float32)
    tinta = np.zeros_like(hondo)  # Lo oscuro de las juntas.
    negro = np.zeros_like(hondo)  # Las ranuras: dejan ver el fondo.
    tuerca = np.zeros_like(hondo)
    ambar = np.zeros_like(hondo)
    BAJO = r.BAJO
    for hueso, trozo, que, lo in DIBUJO:
        s = np.isin(cual, np.nonzero(duenos == hueso)[0]) & blanco & hay
        p, n = P[s], N[s]
        x0, _, k = r.TROZO[trozo]
        Y = lambda v: r.alto(trozo, v) - BAJO
        if trozo[0] == "p":
            x, mira, X = p[:, 2], n[:, 0] * np.sign(p[:, 0]) if que == "ranura" else np.abs(n[:, 0]), lambda u: r.fondo(u)  # Las ranuras, solo por fuera.
        else:
            signo = 1 if trozo[0] == "f" else -1
            x, mira, X = np.abs(p[:, 0]), n[:, 2] * signo, lambda u: abs(x0 + u * k - MEDIO[trozo]) * r.K
        y, t = p[:, 1], np.maximum(punto[s], 1e-5)
        ve = suave(.12, .3, mira)
        if que == "junta":
            e = a_tramo(x, y, [(X(a), Y(b)) for a, b in lo])
            w = np.maximum(.0008, t * .75)
            z = np.exp(-(e / w) ** 2) * ve
            hondo[s] -= .0009 * z
            tinta[s] = np.maximum(tinta[s], z * .8)
        elif que == "ranura":
            e = a_tramo(x, y, [(X(a), Y(b)) for a, b in lo[:2]]) - lo[2] * k * r.K
            z = suave(.0006, -.0006, e) * ve
            hondo[s] -= .0035 * suave(.0012, -.0014, e) * ve
            negro[s] = np.maximum(negro[s], z)
        elif que == "ambar":
            e = a_tramo(x, y, [(X(a), Y(b)) for a, b in lo[:2]]) - lo[2] * k * r.K
            ambar[s] = np.maximum(ambar[s], suave(.0005, -.0005, e) * ve)
        else:
            e = np.hypot(x - X(lo[0]), y - Y(lo[1]))
            radio = np.maximum(.0021, t * 1.6)
            z = suave(radio * 1.15, radio * .85, e) * ve
            hondo[s] -= .0009 * z * suave(0, radio * .6, e)
            tuerca[s] = np.maximum(tuerca[s], z)
    # Desgaste: donde el canto se redondea, pelado.
    rel = d["relieve"][..., :3] * 2 - 1
    # Lo que apenas se inclina es ruido del cálculo: fuera, que el blanco quede liso como un espejo.
    fuerza = np.hypot(rel[..., 0], rel[..., 1])
    rel[..., :2] *= suave(.08, .22, fuerza)[..., None]
    canto = suave(.10, .55, np.hypot(rel[..., 0], rel[..., 1]))
    n1, n2, n3 = ruido(P, .045, 1), ruido(P, .012, 2), ruido(P * (1, .18, 1), .006, 3)
    m3 = lambda x: x[..., None]
    # Blanco: pintura de coche con algo de mugre donde no llega el trapo.
    mugre = np.clip((1 - ao) * 1.1 + .22 * suave(.55, .95, n1 * .6 + n2 * .4), 0, 1)
    color = np.where(m3(blanco), color * m3(1 - .30 * mugre) * m3(.97 + .06 * n1), color)
    color = np.where(m3(blanco), color * m3(1 - canto * .25 * suave(.45, .75, n2)), color)
    mate = np.where(blanco, mate + .06 * (n1 - .5) + .20 * mugre + .03 * (n3 - .5), mate)
    # Negro y metal: los cantos, rozados hasta el metal.
    duro = (mat == NEGRO) | (mat == GRIS)
    roce = .7 * canto * suave(.30, .75, n2 * .5 + n1 * .5) * duro
    color = color * (1 - m3(roce) * .75) + np.array((.20, .20, .205)) * m3(roce) * .75
    color = np.where(m3(duro), color * m3(.75 + .5 * n1), color)
    mate = np.where(duro, mate + .10 * (n1 - .5) + .03 * (n3 - .5) - .04 * roce, mate)
    brilla = mat == ACERO
    color = np.where(m3(brilla), color * m3(.72 + .36 * n1 + .16 * (n3 - .5)), color)
    mate = np.where(brilla, mate + .12 * (n3 - .5) + .14 * (n1 - .5), mate)
    # Lo dibujado.
    color = color * m3(1 - .82 * tinta) * m3(1 - negro) + np.array((.010, .010, .011)) * m3(negro)
    color = color * m3(1 - tuerca) + np.array((.16, .16, .165)) * m3(tuerca)
    metal = metal * (1 - tuerca) + .9 * tuerca
    mate = mate * (1 - negro) + .6 * negro
    color = color * m3(1 - ambar) + np.array(AMBAR) * m3(ambar)
    luz = mat == LUZ
    color = np.where(m3(luz), np.array(TONOS[LUZ][0]), color * m3((.30 + .70 * ao ** .9) * (1 - ambar) + ambar))
    # El halo de las luces, en lo que tienen alrededor.
    halo = np.zeros_like(hondo)
    de_dentro = np.isin(cual, [i for i, p in enumerate(r.PIEZAS) if p["hueso"] in r.PLACAS and p["m"][0] == GOMA])  # Ahí no: la placa caída seguiría encendida.
    for k, pieza in enumerate(r.PIEZAS):
        if pieza["m"][0] != LUZ or pieza["hueso"] == "cabeza":
            continue
        suyos = pieza["V"]
        cerca = hay & ~luz & ~de_dentro & np.all((P > suyos.min(0) - .035) & (P < suyos.max(0) + .035), -1)
        # A qué distancia queda de la luz, tomada como una barra.
        medio = suyos.mean(0)
        ejes = np.linalg.svd((suyos - medio)[::max(1, len(suyos) // 500)], full_matrices=False)[2]
        b = (suyos - medio) @ ejes.T
        q = (P[cerca] - medio) @ ejes.T
        e = np.linalg.norm(np.maximum(0, np.maximum(b.min(0) - q, q - b.max(0))), axis=-1)
        ancho = np.ptp(b, axis=0)
        if ancho[0] < 1.2 * ancho[1] and ancho[0] > .03:  # Un aro, como el del corazón: a su alrededor, no en todo el cuadro.
            e = np.hypot(np.hypot(q[:, 0], q[:, 1]) - ancho[0] * .44, q[:, 2])
        halo[cerca] = np.maximum(halo[cerca], .62 * np.exp(-e / .008) * suave(.034, .015, e))
    color = color * m3(1 - halo) + np.array(AZUL) * m3(halo)
    # El ojo: cristal negro con el centro encendido.
    o, e = r.OJO - (0, BAJO, 0), r.MIRA
    del_ojo = luz & np.isin(cual, np.nonzero(duenos == "cabeza")[0])
    v = P - o
    lejos = np.linalg.norm(v - m3((v * e).sum(-1)) * e, axis=-1)
    nucleo, aro = suave(.0088, .0058, lejos), suave(.0150, .0095, lejos)
    anillo = np.exp(-((lejos - .0142) / .0010) ** 2) * .30
    ojo = np.array((.004, .005, .008)) + np.array((.0, .085, .90)) * m3(np.minimum(1, aro ** 1.3 + anillo)) + np.array((.40, .62, .10)) * m3(nucleo)
    color = np.where(m3(del_ojo), ojo, color)
    mate = np.where(del_ojo, .07, mate)
    hondo[luz] = 0
    # El relieve: lo redondeado de Cycles y, encima, lo dibujado.
    gy, gx = np.gradient(hondo)
    limite = lambda g: np.clip(g / np.maximum(punto, 1e-5), -1.6, 1.6)
    q = np.maximum(rel[..., 2], .2)
    a, b = rel[..., 0] / q - limite(gx), rel[..., 1] / q - limite(gy)
    L = np.sqrt(a * a + b * b + 1)
    relieve = np.stack((a / L, b / L, 1 / L), -1) * .5 + .5
    relieve[~hay & (d["relieve"][..., 3] < .5)] = (.5, .5, 1)
    return np.clip(color, 0, 1), np.stack((ao, np.clip(mate, .05, 1), np.clip(metal, 0, 1)), -1), relieve


def guardar(nombre, px, ruta, srgb=False, mitad=False):
    if mitad:
        px = px.reshape(LADO // 2, 2, LADO // 2, 2, 3).mean((1, 3))
    if srgb:
        px = np.where(px <= .0031308, px * 12.92, 1.055 * np.maximum(px, 1e-9) ** (1 / 2.4) - .055)
    n = px.shape[0]
    im = bpy.data.images.new(nombre, n, n, alpha=False, is_data=not srgb)
    im.pixels.foreach_set(np.concatenate((px, np.ones((n, n, 1))), -1).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = ruta, "PNG"
    im.save()
    bpy.data.images.remove(im)
    im = bpy.data.images.load(ruta)
    im.name = nombre
    im.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    return im


def material(imagenes):
    m = bpy.data.materials.new("robot")
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    nodos = []
    for im in imagenes:
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = im
        nodos.append(n)
    sep, nm = t.nodes.new("ShaderNodeSeparateColor"), t.nodes.new("ShaderNodeNormalMap")
    t.links.new(nodos[0].outputs[0], b.inputs["Base Color"])
    t.links.new(nodos[1].outputs[0], sep.inputs[0])
    t.links.new(sep.outputs["Green"], b.inputs["Roughness"])
    t.links.new(sep.outputs["Blue"], b.inputs["Metallic"])
    t.links.new(nodos[2].outputs[0], nm.inputs["Color"])
    t.links.new(nm.outputs[0], b.inputs["Normal"])
    return m, nodos[0], b


def texturar(r, carpeta):
    t0 = time.time()
    paso = lambda n: print("PASO", n, round(time.time() - t0, 1), flush=True)
    os.makedirs(carpeta, exist_ok=True)
    nombre = os.path.join(os.path.abspath(carpeta), "robot_ligero" if r.LIGERO else "robot")
    ob = r.juntar(r.PIEZAS, "media")
    dobles = r.juntar(r.DOBLES, "dobles")
    desplegar(r, ob)
    paso("desplegado")
    datos = hornear(r, ob, dobles)
    paso("horneado")
    color, orm, relieve = pintar(r, datos)
    paso("pintado")
    imagenes = [guardar("robot_color", color, nombre + "_color.png", True, r.LIGERO), guardar("robot_mate", orm, nombre + "_mate.png", False, r.LIGERO), guardar("robot_relieve", relieve, nombre + "_relieve.png", False, r.LIGERO)]
    bpy.data.objects.remove(ob)
    bpy.data.objects.remove(dobles)
    todo = r.juntar(r.PIEZAS + [r.reflejada(p) for p in r.PIEZAS if p["espejo"]], "robot")
    uv = [p["UV"] for p in r.PIEZAS]
    for p in r.PIEZAS:
        if p["espejo"]:
            i, trozos = 0, []
            for f in p["F"]:
                trozos.append(p["UV"][i:i + len(f)][::-1])
                i += len(f)
            uv.append(np.concatenate(trozos))
    todo.data.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate(uv).astype(np.float32).ravel())
    m, color_, b = material(imagenes)
    todo.data.polygons.foreach_set("material_index", [0] * len(todo.data.polygons))
    todo.data.materials.clear()
    todo.data.materials.append(m)
    # Para las fotos de Blender, lo azul se enciende como en el juego.
    t = m.node_tree
    sep, resta, rampa = t.nodes.new("ShaderNodeSeparateColor"), t.nodes.new("ShaderNodeMath"), t.nodes.new("ShaderNodeMapRange")
    resta.operation = "SUBTRACT"
    t.links.new(color_.outputs[0], sep.inputs[0])
    t.links.new(sep.outputs["Blue"], resta.inputs[0])
    t.links.new(sep.outputs["Red"], resta.inputs[1])
    t.links.new(resta.outputs[0], rampa.inputs["Value"])
    rampa.inputs["From Min"].default_value, rampa.inputs["From Max"].default_value, rampa.inputs["To Max"].default_value = .06, .25, 1.7
    t.links.new(color_.outputs[0], b.inputs["Emission Color"])
    t.links.new(rampa.outputs[0], b.inputs["Emission Strength"])
    return todo


def exportar(r, ob, ruta):
    """Un solo bloque con un hueso por pieza. Dónde va cada uno en reposo viaja aparte, en los ejes del juego."""
    m = ob.data.materials[0]
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    guarda = [(l.from_socket, l.to_socket) for k in ("Emission Color", "Emission Strength") for l in b.inputs[k].links]
    for l in [l for k in ("Emission Color", "Emission Strength") for l in b.inputs[k].links]:
        m.node_tree.links.remove(l)
    b.inputs["Emission Strength"].default_value = 0
    arm = bpy.data.armatures.new("huesos")
    rig = bpy.data.objects.new("huesos", arm)
    bpy.context.scene.collection.objects.link(rig)
    elegir(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for n in r.NOMBRES:
        s = r.HUESOS[n][2]
        e = arm.edit_bones.new(n)
        e.head, e.tail = (s[0], -s[2], s[1]), (s[0], -s[2], s[1] + .03)
    for n in r.NOMBRES:
        p = r.HUESOS[n][0]
        if p:
            arm.edit_bones[n].parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    h = np.empty(len(ob.data.vertices), int)
    ob.data.attributes["hueso"].data.foreach_get("value", h)
    for i, n in enumerate(r.NOMBRES):
        g = ob.vertex_groups.new(name=n)
        g.add(np.nonzero(h == i)[0].tolist(), 1.0, "REPLACE")
    ob.data.attributes.remove(ob.data.attributes["hueso"])
    ob.parent = rig
    ob.modifiers.new("huesos", "ARMATURE").object = rig
    junto = {**r.HUESOS, **r.PUNTOS}
    rig["reposo"] = json.dumps({n: [p, *[round(float(x), 5) for x in s], *[round(float(x), 6) for x in np.asarray(g).T.ravel()]] for n, (p, g, s) in junto.items()})
    elegir(rig, ob)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(ruta), export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=90, export_animations=False, export_extras=True, export_lights=False, export_cameras=False,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12)
    print("GLB", ruta, round(os.path.getsize(ruta) / 1e6, 2), "MB")
    for a, c in guarda:
        m.node_tree.links.new(a, c)
    ob.data.attributes.new("hueso", "INT", "POINT").data.foreach_set("value", h)
    ob.modifiers.clear()
    ob.parent = None

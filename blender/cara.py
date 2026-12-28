"""La cabeza del protagonista. La forma y los gestos salen de ICT-FaceKit (USC Institute for Creative Technologies, licencia MIT:
ver blender/cabeza), hecho con caras escaneadas, ya ajustado a sus medidas; la piel, de blender/cabeza/cara.jpg y nuca.jpg. Se coloca
sobre el cuerpo de MPFB antes de encajarlo en las medidas del muñeco."""
import math
import os

import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

import rostro
import vestuario as v

CARPETA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cabeza")
CARA, NUCA, BOCA, CUENCAS, ENCIAS, DIENTES = (0, 9230), (9230, 11144), (11144, 13226), (13226, 14034), (14034, 17006), (17006, 21496)
ARRIBA, ABAJO = (17039, 19247), (19247, 21451)  # Los puntos de los dientes de cada lado.
OJOS = (21451, 23021)  # Dónde empiezan los 770 puntos de cada globo.
PESTANAS = (25351, 26035)  # Y los 684 de cada tira de pestañas.
EXPOSICION = np.array((0.86, 0.80, 0.74))  # De la luz de la lámina al color de la piel.
# Los ojos, abiertos como están medidos: entornados como en la lámina no le gustaron (28-12-2026).

# Los gestos que usa el juego, en el orden de src/expresion.ts: mezclas de los de ICT. Sin lado (_L, _R), los dos.
GESTOS = (
    {"eyeBlink": 1.0},  # parpadea
    {"browDown": 1.15, "eyeSquint": 0.35, "noseSneer": 0.25, "mouthPress": 0.5, "mouthFrown": 0.25},  # ceño
    {"browDown": 1.05, "eyeSquint": 0.6, "noseSneer": 0.45, "mouthUpperUp": 0.6, "mouthLowerDown": 0.65, "mouthStretch": 0.55, "cheekSquint": 0.3},  # aprieta los dientes
    {"jawOpen": 0.62, "browDown": 1.0, "eyeSquint": 0.4, "noseSneer": 0.45, "mouthUpperUp": 0.45, "mouthLowerDown": 0.4, "mouthStretch": 0.35, "cheekSquint": 0.25},  # grita
    {"jawOpen": 0.16, "eyeSquint": 1.0, "eyeBlink": 0.55, "browInnerUp": 1.15, "browDown": 0.45, "mouthStretch": 0.8, "mouthUpperUp": 0.4, "cheekSquint": 0.4, "noseSneer": 0.3},  # le duele
    {"jawOpen": 0.17, "mouthFunnel": 0.18},  # jadea
    {"mouthSmile_L": 0.75, "mouthSmile_R": 0.2, "cheekSquint_L": 0.4, "browOuterUp_R": 0.45, "eyeSquint": 0.2},  # media sonrisa
    {"eyeBlink_L": 1.0, "eyeSquint_L": 0.5, "cheekSquint_L": 0.45, "browDown_L": 0.5, "browOuterUp_R": 0.35},  # guiña el izquierdo
    {"jawOpen": 0.37, "mouthSmile_L": 0.7, "mouthSmile_R": 0.45, "mouthUpperUp": 0.12, "browOuterUp_R": 0.3, "LENGUA": 1.0},  # saca la lengua y se la muerde
)
MIRA = math.radians(18)  # Lo más que se van los ojos a un lado; arriba y abajo, lo mismo.
AL_JUEGO = 0.945 * 1.21  # Lo que se encoge y se agranda después (ESCALA y CABEZA_GRANDE, en luchador.py).


def apuntar_gestos(malla, D):
    """Lo que se mueve cada vértice en cada gesto, en los ejes y el tamaño del juego."""
    for k, d in enumerate(D):
        malla.attributes.new(f"_gesto{k}", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", d.astype(np.float32).ravel())


# --- Mechones -----------------------------------------------------------------------
# Tiras estrechas con varios pelos dibujados. Debajo, la piel ya trae el pelo de raíz.

DIBUJOS = 8  # El último es de canas.
NEGRO = (0.0125, 0.0088, 0.0086)


def dibujo_mechones(n=1024):
    """Ocho mechones, uno al lado del otro: de la raíz (abajo) a la punta. Color y transparencia."""
    azar = np.random.default_rng(5)
    alto, ancho = n, n
    alfa, tono = np.zeros((alto, ancho), np.float32), np.full((alto, ancho), 0.75, np.float32)
    x = np.arange(ancho, dtype=np.float32)[None]
    t = ((np.arange(alto) + 0.5) / alto)[:, None].astype(np.float32)
    casilla = ancho / DIBUJOS
    for d in range(DIBUJOS):
        for _ in range(5 if d < DIBUJOS - 1 else 1):
            largo = azar.uniform(0.62, 1.0) if d < DIBUJOS - 1 else 1.0  # Las canas, hasta la punta: es lo que asoma.
            nace, abre, onda, fase = azar.uniform(0.15, 0.85), azar.uniform(-0.34, 0.34), azar.uniform(0.0, 0.06), azar.uniform(0, 6)
            u = np.clip(nace + abre * t ** 1.5 + onda * np.sin(5 * t + fase), 0.06, 0.94)
            if d == DIBUJOS - 1:
                u = np.full_like(t, 0.5)  # Una cana sola, que llena su tira: más fina se perdería de lejos.
            raiz = azar.uniform(0.0, 0.22)
            grueso = (azar.uniform(3.6, 6.4) if d < DIBUJOS - 1 else 38.0) * np.clip((largo - t) / 0.5, 0, 1) ** 0.6 * np.clip((t - raiz) / 0.08, 0, 1)
            lejos = np.abs(x - (d + u) * casilla)
            k = np.clip(grueso - lejos + 0.5, 0, 1) * ((t < largo) & (t > raiz))
            brillo = (azar.uniform(0.35, 1.1) if azar.random() < 0.72 else azar.uniform(4.0, 10.0)) if d < DIBUJOS - 1 else azar.uniform(120, 190)
            tono = np.where(k > 0.3, brillo, tono)
            alfa = np.maximum(alfa, k)
    return alfa, tono


def material_pelo():
    import bpy

    alfa, tono = dibujo_mechones()
    n = alfa.shape[0]
    im = bpy.data.images.new("mechones", n, n, alpha=True)
    px = np.ones((n, n, 4), np.float32)
    c = np.clip(np.array(NEGRO)[None, None] * tono[..., None], 0, 0.8)
    px[..., :3] = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
    px[..., 3] = alfa
    im.alpha_mode = "CHANNEL_PACKED"
    im.pixels.foreach_set(px.ravel())
    im.pack()
    mat = v.material("pelo", im, 0.5, alfa=True)
    mat.surface_render_method = "DITHERED"
    mat.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.22
    return mat


class Tijera:
    """Recorta el pelo con las siluetas de las láminas: cada una, un mapa de lo que falta para salirse (en medios puntos de 1024)."""

    def __init__(self, desplaza):
        q = np.load(os.path.join(CARPETA, "silueta.npz"))
        self.q, self.desplaza = q, np.array(desplaza)

    def dentro(self, P, mapa, holgura):
        """Lo que falta para salirse de la silueta más estrecha; negativo, fuera."""
        menor = np.full(len(P), 1e3)
        for vista in ("frente2", "tres", "perfil"):
            Z = (P - self.desplaza - self.q["c0"]) @ self.q["R_" + vista].T + self.q["cam_" + vista][3:6]
            p = 13000 * Z[:, :2] / Z[:, 2:] + 1024
            sd = self.q[mapa + "_" + vista]
            u = np.clip((p / 4).astype(int), 0, sd.shape[0] - 1)
            menor = np.minimum(menor, sd[u[:, 1], u[:, 0]] / 2 + holgura.get(vista, 0))
        return menor


def peinar(nombre, raices, normales, rumbo, largo, ancho, cae, mat, azar, tramos=3, redondo=0.35, canas=0.0, riza=0.0, libre=False, punta=0.38, corte=None, suelo=None, mete=0.0, aire=0.0, gira=0.0, claro=1.0):
    """Una tira por raíz. `rumbo`: hacia dónde sale; `cae`: cuánto se dobla hacia abajo por el camino; `corte`: tijera, mapa y holgura;
    `mete`: cuánto se curva hacia dentro al final, `aire`: a qué altura de la piel puede hacerlo, `gira`: hacia dónde se va doblando a lo ancho, y `claro`: cuánto aclara su tono."""
    import bpy

    unidad = lambda a: a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-6)
    p, n, m = np.asarray(raices, float), np.asarray(normales, float), len(raices)
    ancho, cae, mete, aire, riza = (np.broadcast_to(a, m) for a in (ancho, cae, mete, aire, riza))
    sale = unidad(np.asarray(rumbo, float))
    if not libre:  # Que salga de la piel, no hacia dentro.
        sale = unidad(sale + n * np.maximum(0.24 - (sale * n).sum(1), 0)[:, None])
    lado = unidad(np.cross(sale, n))
    giro = azar.uniform(-0.9, 0.9, m)[:, None]
    lado = lado * np.cos(giro) + np.cross(sale, lado) * np.sin(giro)
    cana = azar.random(m) < canas
    ancho = np.where(cana, ancho * 0.19, ancho)  # Su tira es de un solo pelo.
    rizo = (lado * azar.normal(0, 1, (m, 1)) + n * azar.normal(0, 1, (m, 1))) * riza[:, None] * (1 + 1.7 * cana[:, None])  # Las canas, más rebeldes.
    rizo[:, 0] += gira

    fino = tramos * 5

    def camino(largo):
        q, d = p - n * (0 if libre else 0.0008), sale
        sitios, rumbos = [q], [d]
        for paso in range(fino):
            q = q + d * largo[:, None] / fino
            d = d + (np.array((0, 0, -1.0)) * cae[:, None] + rizo - n * (mete * 2 * paso / fino)[:, None]) / fino
            if not libre:  # Que no se meta en la piel.
                alto = ((q - p) * n).sum(1)
                d = d + n * (np.maximum(0.06 - (d * n).sum(1), 0) * ((alto < aire) | (aire == 0)))[:, None]
            d = unidad(d)
            sitios.append(q)
            rumbos.append(d)
        return np.array(sitios), np.array(rumbos)

    Q, Dr = camino(np.asarray(largo, float))
    hasta = np.full(m, float(fino))
    if corte:  # Se corta la punta y lo demás se queda con su curva.
        tijera, mapa, holgura = corte
        suelta = np.abs(azar.normal(0, 2.2, m)) - 5.0 * (azar.random(m) < 0.025)  # Alguno se escapa de la tijera.
        fuera = np.array([tijera.dentro(q, mapa, holgura) + suelta < 0 for q in Q])
        hasta = np.where(fuera.any(0), np.maximum(fuera.argmax(0) - azar.random(m), fino * 0.2), hasta)
    if suelo is not None:  # Lo que cuelga se corta a su altura.
        baja = Q[:, :, 2] < suelo
        hasta = np.where(baja.any(0), np.minimum(hasta, np.maximum(baja.argmax(0) - azar.random(m), 1.0)), hasta)
    paso = np.arange(tramos + 1)[:, None] / tramos * hasta[None]
    bajo = np.minimum(paso.astype(int), fino - 1)
    resto = (paso - bajo)[..., None]
    toma = lambda A: np.take_along_axis(A, bajo[..., None], 0) * (1 - resto) + np.take_along_axis(A, bajo[..., None] + 1, 0) * resto
    Q, Dr = toma(Q), toma(Dr)
    t = np.arange(tramos + 1) / tramos
    medio = np.array([0.5 if j < tramos and punta > 0.1 else 0.5 + (punta - 0.5) * t[j] for j in range(tramos + 1)])[:, None, None] * ancho[None, :, None]
    # Orden: mechón, tramo, lado.
    puntos = np.stack((Q - lado * medio, Q + lado * medio), 2).transpose(1, 0, 2, 3).reshape(-1, 3)
    luces = np.stack([n * (1 - redondo) + Dr * redondo * 0.4 + lado * s * redondo * 0.8 for s in (-1, 1)], 2).transpose(1, 0, 2, 3).reshape(-1, 3)
    # Cada tira con su tono, para que no sea una mancha negra; las canas, claras desde la raíz.
    propio = np.repeat(azar.uniform(0.35, 1.0, m) * claro, 2 * (tramos + 1))
    tonos = np.where(np.repeat(cana, 2 * (tramos + 1)), 1.0, np.tile(np.repeat(0.42 + 0.58 * t, 2), m) * propio)
    a = (np.arange(m)[:, None] * 2 * (tramos + 1) + 2 * np.arange(tramos)[None]).ravel()
    caras = np.stack((a, a + 1, a + 3, a + 2), 1)
    dibujo = np.where(cana, DIBUJOS - 1, azar.integers(0, DIBUJOS - 1, m))
    u0, u1 = (dibujo + 0.02) / DIBUJOS, (dibujo + 0.98) / DIBUJOS
    espejo = azar.random(m) < 0.5
    u0, u1 = np.repeat(np.where(espejo, u1, u0), tramos), np.repeat(np.where(espejo, u0, u1), tramos)
    v0, v1 = np.tile(t[:-1], m), np.tile(t[1:], m)
    uvs = np.stack((u0, v0, u1, v0, u1, v1, u0, v1), 1)
    malla = bpy.data.meshes.new(nombre)
    malla.from_pydata(puntos.tolist(), [], caras.tolist())
    malla.uv_layers.new(name="UVMap").data.foreach_set("uv", uvs.astype(np.float32).ravel())
    color = malla.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    tinte = np.ones((len(tonos), 4), np.float32)
    tinte[:, :3] = tonos[:, None]
    color.data.foreach_set("color", tinte.ravel())
    malla.color_attributes.active_color = color
    malla.materials.append(mat)
    malla.shade_smooth()
    malla.normals_split_custom_set_from_vertices(unidad(luces).tolist())
    o = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(o)
    o.vertex_groups.new(name="mixamorig:Head").add(list(range(len(puntos))), 1, "REPLACE")
    o["tira"] = 2 * (tramos + 1)
    return o


def leer(nombre):
    """Una imagen de la carpeta, en lineal y con la primera fila abajo."""
    import bpy

    im = bpy.data.images.load(os.path.join(CARPETA, nombre))
    im.colorspace_settings.name = "Non-Color"
    px = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(im.size[1], im.size[0], 4)[..., :3].copy()
    bpy.data.images.remove(im)
    return np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)


def imagen(nombre, px, dato=False):
    import bpy

    alto, ancho = px.shape[:2]
    im = bpy.data.images.new(nombre, ancho, alto)
    if dato:
        im.colorspace_settings.name = "Non-Color"
    else:
        px = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.maximum(px, 1e-6) ** (1 / 2.4) - 0.055)
    lleno = np.ones((alto, ancho, 4), np.float32)
    lleno[..., :3] = np.clip(px, 0, 1)
    im.pixels.foreach_set(lleno.ravel())
    im.pack()
    return im


def borroso(a, radio):
    """Desenfoque por frecuencias."""
    f, g = np.fft.fftfreq(a.shape[0]), np.fft.rfftfreq(a.shape[1])
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * radio) ** 2 * (f[:, None] ** 2 + g[None] ** 2)), a.shape).astype(np.float32)


def material_piel(nombre, archivo, poro, fuerza=0.21):
    """Color, relieve y brillo. El relieve: los poros, dibujados, y lo fino de la propia piel."""
    color = leer(archivo) * EXPOSICION
    luz = color.mean(-1)
    # Los poros y las rojeces se pierden al dibujarla: se realzan aquí, salvo donde hay pelo.
    piel = np.clip((borroso(luz, 6) - 0.10) / 0.12, 0, 1)[..., None]
    for radio, fuerte in ((3, 1.0), (14, 0.35)):
        suave = np.stack([borroso(color[..., k], radio) for k in range(3)], -1)
        color = color * (1 + fuerte * piel * np.clip(color / np.maximum(suave, 0.02) - 1, -0.25, 0.25))
    n = luz.shape[0]
    azar = np.random.default_rng(4)
    ruido = azar.normal(0, 1, luz.shape).astype(np.float32)
    grano = borroso(ruido, 1.5 * poro) * 5.0 * poro + np.minimum(borroso(ruido, 2.6 * poro) * 9 * poro, 0.2) * 1.3
    propio = np.clip((luz - borroso(luz, 5)) / np.maximum(borroso(luz, 5), 0.05), -0.35, 0.35)
    altura = 0.45 * grano + 2.6 * borroso(propio, 0.8)
    altura[(luz < 0.004) | (borroso((luz < 0.004).astype(np.float32), 6) > 0.02)] = 0
    dy, dx = np.gradient(altura)
    normal = np.stack((-dx * fuerza, -dy * fuerza, np.ones_like(dx)), -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    pelo = np.clip((0.20 - borroso(luz, 3)) / 0.14, 0, 1)
    brillo = 0.48 + 0.07 * np.clip(grano, -1, 1) + 0.32 * pelo + 0.25 * np.clip((0.035 - borroso(luz, 6)) / 0.02, 0, 1)  # Debajo del pelo, mate.
    if nombre == "cara":
        fila, columna = np.mgrid[0:n, 0:n] / n
        zona = lambda cx, cy, rx, ry: np.exp(-(((columna - cx) / rx) ** 2) - ((fila - cy) / ry) ** 2)
        brillo -= 0.10 * zona(0.5, 0.62, 0.07, 0.10) + 0.07 * zona(0.5, 0.88, 0.22, 0.07) + 0.12 * zona(0.5, 0.42, 0.11, 0.07)
    mat = v.material(nombre, imagen(nombre, color), 0.55)
    nodos, enlaces = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodos["Principled BSDF"]
    t = nodos.new("ShaderNodeTexImage")
    t.image = imagen(nombre + "-relieve", normal * 0.5 + 0.5, True)
    q = nodos.new("ShaderNodeNormalMap")
    enlaces.new(t.outputs[0], q.inputs["Color"])
    enlaces.new(q.outputs[0], bsdf.inputs["Normal"])
    t = nodos.new("ShaderNodeTexImage")
    t.image = imagen(nombre + "-brillo", np.repeat(np.clip(brillo, 0.3, 1)[..., None], 3, -1), True)
    q = nodos.new("ShaderNodeSeparateColor")
    enlaces.new(t.outputs[0], q.inputs[0])
    enlaces.new(q.outputs[1], bsdf.inputs["Roughness"])
    return mat


# --- La malla -------------------------------------------------------------------------


class Molde:
    """Los datos de la cabeza, ya en el sitio y con el tamaño del cuerpo: metros, mira a -Y."""

    def __init__(self, cuerpo, m):
        q = np.load(os.path.join(CARPETA, "cabeza.npz"))
        self.F, self.FT, self.vt, self.lm = q["F"], q["FT"], q["vt"], q["lm"]
        self.gestos = dict(zip(q["gestos"], q["D"].astype(np.float32)))
        self.oscuro = {"cara": q["oscuro_cara"] / 255.0, "nuca": q["oscuro_nuca"] / 255.0}
        lados = lambda k: (k,) if k in self.gestos else (k + "_L", k + "_R")
        self.muecas = np.stack([sum(peso * self.gestos[g] for k, peso in mezcla.items() if k != "LENGUA" for g in lados(k)) for mezcla in GESTOS]) / 100 * AL_JUEGO
        X = q["X"].astype(np.float64)
        # La oreja, del tamaño de la de la lámina: crece hacia atrás y algo hacia arriba y hacia abajo, y donde nace no se mueve.
        fuera = rostro.suave(7.25, 7.95, abs(X[:, 0])) * (abs(X[:, 1] - 0.4) < 4) * (X[:, 2] < 0.2) * (X[:, 2] > -3.6) * (np.arange(len(X)) < 11248)
        X = X + np.stack((0 * fuera, 0.10 * fuera * (X[:, 1] - 0.6), -0.30 * fuera * np.clip(-X[:, 2], 0, None)), 1)

        # Los dientes venían un centímetro por detrás de los labios: de lado se veía el hueco.
        i, delante = np.arange(len(X)), rostro.suave(2.5, 6.5, X[:, 2])
        X[:, 2] += delante * (0.68 * ((i >= ARRIBA[0]) & (i < ARRIBA[1])) + 0.84 * ((i >= ABAJO[0]) & (i < ABAJO[1])))
        self.lengua = lengua(X, self.gestos["jawOpen"])

        X = np.stack((X[:, 0], -X[:, 2], X[:, 1]), 1) / 100
        # El cuello, centrado en el del cuerpo; los ojos, a su altura.
        menton = X[self.lm[8]][2]
        centro = lambda P, z: (lambda y: (y.min() + y.max()) / 2)(P[(abs(P[:, 2] - z) < 0.012) & (abs(P[:, 0]) < 0.075)][:, 1])
        C = np.array([w.co[:] for w in cuerpo.data.vertices])
        sube = m.ojo.z - X[self.lm[36:48]][:, 2].mean()
        alto = menton + sube - 0.035
        atras = centro(C, alto) - centro(X[:11248], alto - sube)
        print(f"CABEZA sube {sube:.3f}, cuello atras {atras:.3f}, ojos del cuerpo {m.fondo(m.ojo.x, m.ojo.z):.3f} y suyos {X[self.lm[42]][1] + atras:.3f}")
        X += (0, atras, sube)
        self.lengua["X"] = np.stack((self.lengua["X"][:, 0], -self.lengua["X"][:, 2], self.lengua["X"][:, 1]), 1) / 100 + (0, atras, sube)
        self.desplaza = (0, atras, sube)
        self.menton = menton + sube
        # El cuello se va posando en el del cuerpo, para que casen debajo de la camiseta.
        piel = v.arbol(cuerpo)
        for i in range(11248):
            p = Vector(X[i])
            detras = v.suave(-0.09, 0.0, p.y)
            k = v.suave(self.menton - 0.022 + 0.030 * detras, self.menton - 0.075 + 0.020 * detras, p.z)
            if k > 0:
                pie, normal, _, _ = piel.find_nearest(p)
                X[i] = p.lerp(pie + normal * 0.0008, k)
        self.X = X

    def malla(self, nombre, tramos, materiales, tubo=None):
        """`tramos`: los trozos de caras, uno por material."""
        import bpy

        cuales = np.concatenate([np.arange(a, b) for a, b in tramos])
        usa = np.unique(self.F[cuales])
        usa = usa[usa >= 0]
        nuevo = np.full(len(self.X), -1)
        nuevo[usa] = np.arange(len(usa))
        caras = [[int(nuevo[k]) for k in f if k >= 0] for f in self.F[cuales]]
        malla = bpy.data.meshes.new(nombre)
        malla.from_pydata(self.X[usa].tolist(), [], caras)
        uv = np.concatenate([self.vt[[k for k in f if k >= 0]] for f in self.FT[cuales]])
        malla.uv_layers.new(name="UVMap").data.foreach_set("uv", (uv - np.floor(uv.min(0)) * 0 - np.array([[1.0, 0]]) * (uv[:, :1] > 1)).astype(np.float32).ravel())
        for mat in materiales:
            malla.materials.append(mat)
        malla.polygons.foreach_set("material_index", np.concatenate([np.full(b - a, i, np.int32) for i, (a, b) in enumerate(tramos)]))
        malla.shade_smooth()
        # El cuello, quieto: ahí se une con el del cuerpo.
        apuntar_gestos(malla, self.muecas[:, usa] * rostro.suave(self.menton - 0.055, self.menton - 0.02, self.X[usa][:, 2])[None, :, None])
        o = bpy.data.objects.new(nombre, malla)
        bpy.context.scene.collection.objects.link(o)
        return o

    def mover_pelo(self, o):
        """Cada pelo va con la piel de la que nace."""
        arbol = KDTree(9409)
        for i in range(9409):
            arbol.insert(self.X[i], i)
        arbol.balance()
        n = o["tira"]
        P = np.array([w.co[:] for w in o.data.vertices]).reshape(-1, n, 3)
        D = np.empty((len(self.muecas), len(P), 3))
        for j, raiz in enumerate(P[:, :2].mean(1)):
            cerca = arbol.find_n(raiz, 1 if o.name == "pestañas" else 3)
            f = np.array([1 / (d + 1e-4) for _, _, d in cerca])
            D[:, j] = (self.muecas[:, [i for _, i, _ in cerca]] * f[None, :, None]).sum(1) / f.sum()
        apuntar_gestos(o.data, np.repeat(D, n, 1))


def lengua(X, mandibula):
    """La lengua, en los ejes y el tamaño de ICT (centímetros, mira a +Z): dónde descansa y cuánto se mueve en cada gesto. Va con la
    mandíbula; y para sacarla, gorda y de comisura a comisura, se apoya en el labio de abajo y casi no lo pasa (28-12-2026: más
    estrecha parecía la de un pollo)."""
    n, m = 40, 32
    t = 1 - (1 - np.linspace(0, 1, n)) ** 1.7  # Más juntos hacia la punta, que es lo que se ve.
    f = 2 * math.pi * np.arange(m) / m

    def forma(eje, ancho, grueso, cae, punta, hondo):
        """`eje`: por dónde pasa, de atrás a la punta (x, y, z); `punta`: dónde empieza a redondearse; `hondo`: el surco."""
        eje = np.array(eje, float)
        paso = np.linspace(0, 1, len(eje))
        C = np.stack([np.interp(t, paso, eje[:, k]) for k in range(3)], 1)
        for _ in range(12):
            C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
        va = np.gradient(C, axis=0)
        va /= np.linalg.norm(va, axis=1)[:, None]
        alto = np.cross(va, (1.0, 0, 0))
        alto /= np.linalg.norm(alto, axis=1)[:, None]
        punta = np.sqrt(np.clip(1 - np.clip((t - punta) / (1 - punta), 0, 1) ** 2.3, 0, 1))
        w = np.interp(t, np.linspace(0, 1, len(ancho)), ancho) * np.maximum(punta, 0.02)
        h = np.interp(t, np.linspace(0, 1, len(grueso)), grueso) * np.maximum(punta ** 0.55, 0.03)
        c, s = np.cos(f), np.sin(f)
        lado = np.sign(c) * abs(c) ** 0.85
        P = C[:, None] + (w[:, None] * lado)[..., None] * np.array((1.0, 0, 0))
        s = np.sign(s) * abs(s) ** 0.8
        surco = hondo * np.exp(-(lado / 0.17) ** 2) * (s > 0) * (1 - 0.7 * t[:, None])
        return (P + (h[:, None] * (s - surco - cae * lado ** 2))[..., None] * alto[:, None]).reshape(-1, 3)

    quieta = forma([(0, -3.45, 2.2), (0, -3.05, 4.2), (0, -3.10, 6.0), (0, -3.42, 7.75)], (1.9, 1.85, 1.68, 1.4), (0.55, 0.5, 0.42, 0.28), -0.12, 0.74, 0.22)
    fuera = forma([(0, -3.75, 3.0), (0, -3.55, 5.0), (0.03, -3.54, 7.0), (0.06, -3.60, 8.3), (0.08, -3.90, 8.98)], (1.7, 1.75, 2.0, 2.3, 2.32), (0.5, 0.46, 0.46, 0.58, 0.58), 0.06, 0.78, 0.05)
    # Lo que baja la mandíbula, de lo que bajan los dientes de abajo.
    a = X[ABAJO[0]:ABAJO[1]]
    giro = np.linalg.lstsq(np.column_stack((a, np.ones(len(a)))), mandibula[ABAJO[0]:ABAJO[1]], rcond=None)[0]
    baja = np.column_stack((quieta, np.ones(len(quieta)))) @ giro
    D = [fuera - quieta if "LENGUA" in mezcla else 0.92 * mezcla.get("jawOpen", 0) * baja for mezcla in GESTOS]
    caras = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]
    caras += [tuple((n - 1) * m + j for j in range(m))]
    return {"X": quieta, "D": np.stack(D), "F": caras, "t": np.repeat(t, m), "lado": np.tile(np.cos(f), n), "arriba": np.tile(np.sin(f), n)}


def sombrear(o, valor):
    """Lo oscuro que está cada vértice: la boca, cuanto más adentro, menos luz le llega."""
    capa = o.data.color_attributes.new("tono", "FLOAT_COLOR", "POINT")
    capa.data.foreach_set("color", np.column_stack((valor, np.ones(len(valor)))).astype(np.float32).ravel())
    o.data.color_attributes.active_color = capa


def poner_boca(molde):
    """Dientes, encías y lengua."""
    import bpy

    encias = v.material("encias", rugosidad=0.42, color=(0.30, 0.075, 0.07))
    dientes = v.material("dientes", rugosidad=0.34, color=(0.57, 0.455, 0.33))
    o = de_cabeza(molde.malla("dentadura", (ENCIAS, DIENTES), (encias, dientes)))
    P = np.array([w.co[:] for w in o.data.vertices])
    frente = molde.X[ARRIBA[0]:ARRIBA[1], 1].min()
    luz = lambda P: 0.10 + 0.90 * rostro.suave(0.034, 0.002, P[:, 1] - frente)
    es_diente = np.zeros(len(P), bool)
    for f in o.data.polygons:
        if f.material_index == 1:
            es_diente[list(f.vertices)] = True
    tono = np.repeat(luz(P)[:, None], 3, 1)
    # Junto a la encía el diente amarillea; abajo, algo más a la sombra.
    borde = molde.X[ARRIBA[0]:ARRIBA[1], 2].min()
    cuello = rostro.suave(0.002, 0.009, abs(P[:, 2] - borde))[:, None] * es_diente[:, None]
    tono *= 1 - cuello * np.array((0.15, 0.27, 0.42))
    tono[(P[:, 2] < borde + 0.0004) & es_diente] *= 0.86
    sombrear(o, tono)

    q = molde.lengua
    malla = bpy.data.meshes.new("lengua")
    malla.from_pydata(q["X"].tolist(), [], q["F"])
    uv = np.column_stack((q["lado"] * 0.47 + 0.5, q["t"] * 0.96 + 0.02))
    malla.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array([uv[k] for f in malla.polygons for k in f.vertices], np.float32).ravel())
    # Mate y rosada, con el granillo blanquecino de las papilas.
    ruido = np.random.default_rng(5).normal(0, 1, (512, 512)).astype(np.float32)
    grano = np.clip(borroso(ruido, 2.0) * 8.5 - 0.25, 0, 1)[..., None]
    mancha = 1 + 0.9 * borroso(ruido, 14)[..., None] * 10 * 0.35
    color = np.array((0.47, 0.165, 0.155)) * np.clip(mancha, 0.8, 1.2) * (1 - 0.32 * grano) + np.array((0.66, 0.38, 0.35)) * 0.32 * grano
    carne = v.material("lengua", imagen("lengua", color), 0.6)
    malla.materials.append(carne)
    # Con su brillo, dentro de la boca reflejaban el cielo y se veían grises.
    for mat, brilla in ((encias, 0.08), (dientes, 0.2), (carne, 0.1)):
        mat.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = brilla
    malla.shade_smooth()
    malla.update()
    centro = q["X"].mean(0)
    if sum((f.center - Vector(centro)).dot(f.normal) for f in malla.polygons) < 0:
        malla.flip_normals()
    apuntar_gestos(malla, q["D"] / 100 * AL_JUEGO)
    o = bpy.data.objects.new("lengua", malla)
    bpy.context.scene.collection.objects.link(o)
    azar = np.random.default_rng(8)
    k = (0.12 + 0.88 * rostro.suave(0.35, 0.95, q["t"])) * azar.uniform(0.9, 1.05, len(q["t"])) * (1 - 0.10 * np.exp(-(q["lado"] / 0.2) ** 2))
    sombrear(o, np.repeat(k[:, None], 3, 1))
    de_cabeza(o)


def pesar(objeto, cuerpo, menton):
    """Los pesos de cuello y cabeza, copiados del cuerpo; de la mandíbula para arriba, todo es cabeza."""
    arbol = KDTree(len(cuerpo.data.vertices))
    for w in cuerpo.data.vertices:
        arbol.insert(w.co, w.index)
    arbol.balance()
    nombres = {g.index: g.name for g in cuerpo.vertex_groups if g.name.startswith("mixamorig:")}
    cabeza = objeto.vertex_groups.new(name="mixamorig:Head")
    for w in objeto.data.vertices:
        # Por detrás, la nuca empieza más arriba que la barbilla.
        k = v.suave(menton - 0.030, menton + 0.004, w.co.z - 0.030 * v.suave(-0.09, 0.0, w.co.y))
        suma = {}
        for _, i, lejos in arbol.find_n(w.co, 4):
            for g in cuerpo.data.vertices[i].groups:
                if g.group in nombres:
                    suma[nombres[g.group]] = suma.get(nombres[g.group], 0) + g.weight / (lejos + 0.002)
        total = sum(suma.values()) or 1
        for n, peso in suma.items():
            grupo = objeto.vertex_groups.get(n) or objeto.vertex_groups.new(name=n)
            grupo.add([w.index], peso / total * (1 - k) + (k if n == "mixamorig:Head" else 0), "REPLACE")
        if "mixamorig:Head" not in suma and k > 0:
            cabeza.add([w.index], k, "REPLACE")


def de_cabeza(o):
    o.vertex_groups.new(name="mixamorig:Head").add(list(range(len(o.data.vertices))), 1, "REPLACE")
    return o


def poner_ojos(molde):
    import bpy

    rostro.RADIO_OJO = (0.0125, 0.0125, 0.0125)
    rostro.IRIS = 0.0063
    textura = rostro.textura_ojo((1.0, 0.72))
    # El blanco, con la sombra del párpado de arriba; el iris, el de la lámina.
    n = textura.shape[0]
    eje = (np.arange(n) + 0.5) / n * 0.025 - 0.0125
    alto, ancho = np.meshgrid(eje, eje, indexing="ij")
    lejos = np.hypot(ancho, alto)
    rosa = rostro.suave(0.0070, 0.0125, abs(ancho))[..., None]
    textura[...] = (textura * 0.15 + np.array((0.225, 0.185, 0.163)) * 0.75) * (1 - rosa * np.array((0.10, 0.38, 0.38)))
    dibujo = bpy.data.images.load(os.path.join(CARPETA, "iris.png"))
    q = np.empty(len(dibujo.pixels), np.float32)
    dibujo.pixels.foreach_get(q)
    q = q.reshape(dibujo.size[1], dibujo.size[0], 4)
    k = lambda e: np.clip((e / rostro.IRIS * 0.5 + 0.5) * q.shape[0], 0, q.shape[0] - 1).astype(int)
    iris = q[k(alto), k(ancho)]
    capa = iris[..., 3:] * (lejos < rostro.IRIS)[..., None]
    textura[...] = textura * (1 - capa) + iris[..., :3] ** 2.2 * np.array((0.42, 0.45, 0.45)) * capa
    textura *= (1 - 0.68 * rostro.suave(0.0002, 0.0052, alto) - 0.45 * rostro.suave(-0.0034, -0.0056, alto))[..., None]
    # El reflejo que da vida a la mirada: en el juego no hay cielo que se refleje.
    chispa = rostro.suave(0.00085, 0.00055, np.hypot(ancho + 0.0017, alto - 0.0017))[..., None]
    textura[...] = textura * (1 - chispa) + 0.85 * chispa
    mat = v.material("ojo", v.imagen("ojo", textura), 0.35)
    mat.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.15
    puntos, caras, uvs, centros = [], [], [], []
    for i in OJOS:
        p = molde.X[i:i + 770]
        s = np.linalg.lstsq(np.column_stack((2 * p, np.ones(len(p)))), (p**2).sum(1), rcond=None)[0]
        c, r = s[:3], math.sqrt(s[3] + s[:3] @ s[:3])
        base, n, m = len(puntos), 32, 14
        for a in range(m + 1):
            t = 0.002 + (math.pi * 0.42) * a / m
            for b in range(n):
                f = 2 * math.pi * b / n
                x, z = math.sin(t) * math.cos(f), math.sin(t) * math.sin(f)
                puntos.append((c[0] + r * x, c[1] - r * math.cos(t), c[2] + r * z))
                centros.append(c)
                uvs.append(tuple(np.clip((0.5 + r * x / 0.025, 0.5 + r * z / 0.025), 0.002, 0.998)))
        for a in range(m):
            for b in range(n):
                k = lambda a, b: base + a * n + b % n
                caras.append((k(a, b), k(a, b + 1), k(a + 1, b + 1), k(a + 1, b)))
    malla = bpy.data.meshes.new("ojos")
    malla.from_pydata(puntos, [], caras)
    malla.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array([uvs[k] for f in caras for k in f], np.float32).ravel())
    if malla.polygons[0].normal.y > 0:
        malla.flip_normals()
    malla.materials.append(mat)
    malla.shade_smooth()
    # Mirar a su izquierda y mirar arriba.
    q = np.array(puntos) - np.array(centros)
    s, k = math.sin(MIRA), 1 - math.cos(MIRA)
    lado = np.column_stack((-q[:, 1] * s - q[:, 0] * k, 0 * q[:, 0], -(q[:, 0] * s - q[:, 1] * k)))
    alto = np.column_stack((0 * q[:, 0], -q[:, 1] * s - q[:, 2] * k, -(q[:, 2] * s - q[:, 1] * k)))
    apuntar_gestos(malla, np.stack((lado, alto)) * AL_JUEGO)
    o = bpy.data.objects.new("ojos", malla)
    bpy.context.scene.collection.objects.link(o)
    return de_cabeza(o)


# --- Pelo ----------------------------------------------------------------------------------


def sembrar(molde, zona, cuantos, densidad, azar, intentos=12):
    """Raíces según `densidad(oscuro, x, y)`, con el mapa de lo oscura que es ahí la piel; x e y, sobre el dibujo de 1100 por 1100
    (y hacia abajo). Devuelve sitio, normal, oscuro, x e y."""
    a, b = CARA if zona == "cara" else NUCA
    F, FT = molde.F[a:b], molde.FT[a:b]
    T = np.concatenate((F[:, [0, 1, 2]], F[:, [0, 2, 3]]))
    U = np.concatenate((FT[:, [0, 1, 2]], FT[:, [0, 2, 3]]))
    U, T = U[(T >= 0).all(1)], T[(T >= 0).all(1)]
    P, mapa = molde.X, molde.oscuro[zona]
    cruz = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, T[:, k], cruz)
    area = np.linalg.norm(cruz, axis=1)
    varios = cuantos * intentos
    i = azar.choice(len(T), varios, p=area / area.sum())
    r = np.sort(azar.uniform(0, 1, (varios, 2)), 1)
    peso = np.stack((r[:, 0], r[:, 1] - r[:, 0], 1 - r[:, 1]), 1)[..., None]
    uv = (molde.vt[U[i]] * peso).sum(1) % 1.0
    x, y = uv[:, 0] * 1100, (1 - uv[:, 1]) * 1100
    lado = mapa.shape[0]
    o = mapa[np.clip(((1 - uv[:, 1]) * lado).astype(int), 0, lado - 1), np.clip((uv[:, 0] * lado).astype(int), 0, lado - 1)]
    d = densidad(o, x, y)
    vale = np.nonzero(azar.uniform(0, 1, varios) < d)[0]
    if len(vale) > cuantos:
        vale = azar.choice(vale, cuantos, replace=False)
    n = (N[T[i[vale]]] * peso[vale]).sum(1)
    print("PELO", zona, len(vale), "de", cuantos)
    return (P[T[i[vale]]] * peso[vale]).sum(1), n / np.linalg.norm(n, axis=1, keepdims=True), o[vale], x[vale], y[vale]


def poner_pelo(molde):
    azar = np.random.default_rng(11)
    mat = material_pelo()
    tijera = Tijera(molde.desplaza)
    s = rostro.suave
    unidad = lambda a: a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-6)
    revuelto = lambda n, k: azar.normal(0, k, (n, 3))

    def mechon(P, cada, fuerza, junta):
        """Lo que comparten los pelos de un mismo mechón: un rumbo propio, y las puntas que se juntan."""
        sitios = P[azar.choice(len(P), max(len(P) // cada, 1), replace=False)]
        arbol = KDTree(len(sitios))
        for i, q in enumerate(sitios):
            arbol.insert(q, i)
        arbol.balance()
        cual = np.array([arbol.find(q)[1] for q in P])
        return azar.normal(0, fuerza, (len(sitios), 3))[cual] + (sitios[cual] - P) * junta


    # La barba larga: bigote peinado hacia fuera, patas, mosca y mentón.
    bajo = lambda o, x, y: s(0.4, 0.8, o) * s(785, 805, y) * s(240, 170, abs(x - 550))  # Debajo de la mandíbula.
    larga = lambda o, x, y: np.maximum(s(0.45, 1.0, o) ** 1.3 * (y > 484) * s(285, 190, abs(x - 550)) * np.where(y < 600, 1.0, np.where(y < 700, 0.55, 0.35 + 0.65 * s(715, 770, y))), bajo(o, x, y)) * (1 - 0.8 * s(196, 168, abs(x - 550)) * s(588, 604, y) * s(718, 692, y))
    P, N, o, x, y = sembrar(molde, "cara", 9500, larga, azar, 20)
    o = np.maximum(o, bajo(o, x, y))
    dx, lado = abs(x - 550), np.sign(x - 550)
    big = s(585, 545, y) * s(215, 190, dx)
    mosca = s(150, 100, dx) * s(680, 690, y) * s(765, 750, y)
    menton = s(690, 730, y)
    largo = (24.0 + 1.0 * s(40, 150, dx)) * big + (1 - big) * (10.5 * (1 - menton) + menton * (24 + 14 * s(765, 840, y)) * (1 - 0.22 * s(35, 130, dx) - 0.55 * s(130, 400, dx)))
    largo = np.where(mosca > 0.5, 13.0, largo) * (0.40 + 0.60 * s(0.30, 0.85, o))
    fuera = big * (0.12 + 0.85 * s(4, 130, dx)) + 0.10 * menton * s(40, 250, dx)
    hueco = s(210, 150, dx) * s(685, 700, y) * s(800, 765, y)  # Bajo el labio la piel se mete: que el pelo salga hacia fuera.
    boca, comisura = molde.X[molde.lm[62]][2], abs(molde.X[molde.lm[48]][0])
    print("COMISURA mm", round(comisura * 1000, 1))
    suelo = np.where(big > 0.4, boca - 0.0022 - 0.06 * s(comisura * 1.02, comisura * 1.35, abs(P[:, 0])) + azar.normal(0, 0.0007, len(P)), -9.0)
    capa = azar.uniform(0, 1, len(P))  # Unas pegadas y otras más salidas: el volumen.
    R = N * (0.38 + (0.5 + 3.4 * capa) * big + 3.4 * capa * menton * s(870, 830, y) + (0.6 + 1.6 * capa) * hueco * (1 - menton))[:, None] + np.column_stack((lado * (fuera - 0.30 * menton * s(90, 260, dx)), -0.35 * bajo(o, x, y) * s(835, 880, y), -0.95 + 0.25 * big * s(4, 130, dx)))
    # De frente acaba en pico: el centro, algo más largo, y las esquinas de abajo, recortadas.
    ancho = abs(P[:, 0])
    pico, lados = menton * np.exp(-((ancho / 0.015) ** 2)), menton * s(780, 810, y) * s(0.016, 0.030, ancho) * s(0.062, 0.048, ancho)
    peinar("barba", P, N, unidad(R) + revuelto(len(P), 0.07) + mechon(P, 12, 0.08, 35), largo / 1000 * azar.uniform(0.80, 1.06, len(P)), 0.0014 + 0.0003 * menton, 0.80 + 1.9 * big + 1.2 * capa * menton - 0.45 * hueco * (1 - menton), mat, azar, 5, canas=0.02 - 0.016 * big, riza=0.95 + 0.7 * menton, redondo=0.55, suelo=suelo, mete=2.0 * big + 1.3 * menton * (1 - big), aire=0.0045 * big + 0.006 * menton * (1 - big), corte=(tijera, "bd", {"perfil": 17 + 9 * pico, "frente2": 2 - 13 * lados, "tres": 6 + 6 * pico}))

    # La mosca: un cuadrado tupido que nace en el mismo borde del labio y se abre un poco al bajar.
    P, N, o, x, y = sembrar(molde, "cara", 1250, lambda o, x, y: s(0, -45, abs(x - 550) - np.interp(y, (684, 735, 800), (138, 98, 108))) * (0.45 * s(682, 694, y) + 0.55 * s(695, 735, y)) * s(800, 765, y), azar, 60)
    capa = azar.uniform(0, 1, len(P))
    R = N * (0.35 + 1.5 * capa)[:, None] + np.column_stack(((x - 550) / 100 * 0.30, 0 * x, -np.ones(len(P))))
    peinar("barba-mosca", P, N, unidad(R) + revuelto(len(P), 0.10) + mechon(P, 12, 0.09, 40), (0.0085 + 0.004 * s(690, 735, y)) * azar.uniform(0.6, 1.1, len(P)), 0.0014, 0.9 + 0.8 * capa, mat, azar, 4, canas=0.02, riza=0.5, redondo=0.55, corte=(tijera, "bd", {"perfil": 4, "frente2": 1}))

    # Lo pasado a máquina: pelos cortos y sueltos, que dejan ver la piel.
    corta = lambda o, x, y: (0.12 + 0.88 * s(0.10, 0.6, o)) * (o > 0.03) * (y > 470) * (abs(x - 550) > 120) * (abs(x - 550) < 455)
    P, N, o, x, y = sembrar(molde, "cara", 4500, corta, azar, 24)
    R = N * 0.40 + np.column_stack((0 * x, 0.35 * s(150, 400, abs(x - 550)), -np.ones(len(P))))
    peinar("barba-corta", P, N, unidad(R) + revuelto(len(P), 0.18), (2.2 + 3.5 * s(0.2, 0.7, o)) / 1000 * azar.uniform(0.7, 1.15, len(P)), np.full(len(P), 0.0013), np.full(len(P), 0.30), mat, azar, 2)

    # Arriba, tupido y a mechones gordos, peinado hacia delante y algo de lado; se acorta hasta el rapado. La tijera, con holgura: justa,
    # lo dejaba en cuatro pelos y se veía la piel.
    def peinado(P, arriba):
        """Hacia dónde va cada mechón: hacia delante, abriéndose en ondas anchas."""
        onda = np.sin(P[:, 0] * 95 + 1.7 * np.sin(P[:, 1] * 60)) * 0.30 + np.sin(P[:, 1] * 130 + P[:, 0] * 50) * 0.16
        return np.column_stack(((onda - 0.38) * arriba, -0.95 + 0.25 * (1 - arriba), -0.42 * (1 - arriba)))

    for zona, cuantos, cual in (("cara", 4200, lambda o, x, y: s(0.32, 0.95, o) * (y < 150)), ("nuca", 15000, lambda o, x, y: s(0.25, 0.7, o) * (y < 480) * (0.35 + 0.65 * s(400, 300, y) * s(300, 220, abs(x - 550))))):
        P, N, o, x, y = sembrar(molde, zona, cuantos, cual, azar, 40)
        arriba = s(0.30, 0.85, N[:, 2])
        largo = (1.8 + (7.0 + 13.0 * arriba) * s(0.45, 0.98, o)) * (0.85 if zona == "cara" else 1)
        capa = azar.uniform(0, 1, len(P))  # Unas pegadas y otras levantadas: el volumen.
        R = N * (0.30 + 0.42 * capa * arriba)[:, None] + peinado(P, arriba)
        peinar("pelo-" + zona, P, N, unidad(R) + revuelto(len(P), 0.05) + mechon(P, 42, 0.24, 150) * (0.25 + 0.75 * arriba)[:, None], largo / 1000 * azar.uniform(0.75, 1.15, len(P)), 0.0015 + 0.0019 * arriba, 0.16 + 0.95 * capa * arriba, mat, azar, 4, riza=0.20, canas=0.004, claro=0.5, corte=(tijera, "sd", {"frente2": 7, "tres": 10, "perfil": 7}))

    # El flequillo: un mechón grueso que se levanta, sale hacia delante y cae un poco sobre la frente.
    P, N, o, x, y = sembrar(molde, "cara", 2000, lambda o, x, y: s(0.45, 0.9, o) * (y < 90) * s(330, 240, abs(x - 550)), azar, 80)
    capa = azar.uniform(0, 1, len(P))
    centro = s(330, 190, abs(x - 550))
    R = N * (0.30 + 0.80 * capa)[:, None] + np.column_stack((-0.28 + 0.25 * np.sin(P[:, 0] * 120), -1.0 + 0 * x, 0.25 + 0 * x))
    peinar("pelo-flequillo", P, N, unidad(R) + revuelto(len(P), 0.05) + mechon(P, 36, 0.24, 130), (0.004 + (0.013 + 0.007 * capa) * centro) * azar.uniform(0.85, 1.1, len(P)), np.full(len(P), 0.0024), 1.1 + 1.5 * capa, mat, azar, 5, riza=0.30, canas=0.004, claro=0.6, corte=(tijera, "sd", {"frente2": 12, "tres": 20, "perfil": 28}))

    # El rapado: pelos cada vez más cortos hacia abajo, para que no haya escalón.
    for zona, cuantos, hasta in (("cara", 1500, 230), ("nuca", 6500, 560)):
        P, N, o, x, y = sembrar(molde, zona, cuantos, lambda o, x, y: s(0.06, 0.28, o) * s(0.95, 0.6, o) * (y < hasta) * (abs(x - 550) > (200 if zona == "cara" else -1)), azar, 40)
        R = N * 0.45 + np.column_stack((0 * x, -0.55 + 0 * x, -0.65 + 0 * x))
        peinar("rapado-" + zona, P, N, unidad(R) + revuelto(len(P), 0.16), (1.2 + 5.5 * s(0.12, 0.75, o)) / 1000 * azar.uniform(0.7, 1.2, len(P)), np.full(len(P), 0.0010), np.full(len(P), 0.2), mat, azar, 2, corte=(tijera, "sd", {"frente2": 2, "tres": 5}))

    # El nacimiento del pelo: pelillos sueltos y finos, para que no acabe en una línea.
    P, N, o, x, y = sembrar(molde, "cara", 1600, lambda o, x, y: s(0.06, 0.30, o) * s(0.98, 0.7, o) * (y < 165), azar, 60)
    R = N * 0.45 + np.column_stack((-0.30 + 0 * x, -0.75 + 0 * x, 0.05 + 0 * x))
    peinar("pelo-linea", P, N, unidad(R) + revuelto(len(P), 0.22), azar.uniform(0.003, 0.0075, len(P)), np.full(len(P), 0.0009), np.full(len(P), 0.30), mat, azar, 3, riza=0.25, corte=(tijera, "sd", {"frente2": 6, "tres": 7}))

    # Las canas del mentón, en dos mechones, a izquierda y derecha; en medio, casi ninguna. Salen hacia fuera y se curvan hacia dentro.
    # Más gruesas de lo real, para que se vean jugando (lo pidió el 26-12-2026).
    P, N, o, x, y = sembrar(molde, "cara", 230, lambda o, x, y: s(0.3, 0.8, o) * s(715, 760, y) * s(850, 800, y) * (0.06 + np.exp(-(((abs(x - 550) - 100) / 42) ** 2))) * s(270, 220, abs(x - 550)), azar, 300)
    # Uno, reflejo del otro.
    uno, espejo = x > 550, np.array((-1.0, 1.0, 1.0))
    P, N, x = np.concatenate((P[uno], P[uno] * espejo)), np.concatenate((N[uno], N[uno] * espejo)), np.concatenate((x[uno], 1100 - x[uno]))
    lado = np.sign(x - 550)
    R = N * azar.uniform(5.0, 11.0, len(P))[:, None] + np.column_stack((lado * azar.uniform(2.0, 6.0, len(P)), 0 * x, -np.ones(len(P)) * 1.5))
    peinar("barba-canas", P, N, unidad(R) + revuelto(len(P), 0.10) + mechon(P, 7, 0.08, 20), azar.uniform(0.026, 0.046, len(P)), np.full(len(P), 0.0022), azar.uniform(3.0, 6.0, len(P)), mat, azar, 7, canas=1.0, riza=0.35, gira=-lado * azar.uniform(0.8, 3.0, len(P)), mete=2.5, aire=0.008, corte=(tijera, "bd", {"perfil": 17, "frente2": -5, "tres": 6}))

    # Cejas: nacen de pie junto a la nariz, se tumban hacia fuera y, por arriba, van peinadas hacia abajo.
    P, N, o, x, y = sembrar(molde, "cara", 800, lambda o, x, y: s(0.12, 0.75, o) * (y > 170) * (y < 335) * (abs(x - 550) > 28), azar, 100)
    u = np.clip((abs(x - 550) - 45) / 265, 0, 1)
    medio = np.interp(u, (0, 0.2, 0.45, 0.7, 0.9, 1), (255, 240, 228, 225, 250, 290))
    sube = np.interp(u, (0, 0.15, 0.45, 0.7, 1), (0.95, 0.50, 0.18, -0.15, -1.1)) + 0.35 * np.clip((y - medio) / 25, -1, 1)
    R = N * 0.20 + np.column_stack((np.sign(x - 550) * np.interp(u, (0, 0.15, 1), (0.35, 0.95, 0.9)), 0 * x, sube))
    peinar("cejas", P, N, unidad(R) + revuelto(len(P), 0.09), np.interp(u, (0, 0.2, 1), (0.0058, 0.0078, 0.0066)) * azar.uniform(0.75, 1.1, len(P)), np.full(len(P), 0.0008), np.full(len(P), 0.08), mat, azar, 2, corte=(tijera, "sd", {}))
    poner_pestanas(molde, azar, unidad)


def poner_pestanas(molde, azar, unidad):
    """Muy largas y negras: una fila arriba, que se curva hacia el techo, y otra abajo. Nacen donde las tiras de ICT tocan el párpado."""
    piel = KDTree(9409)
    for i in range(9409):
        piel.insert(molde.X[i], i)
    piel.balance()
    P, R, L, C = [], [], [], []
    for inicio in PESTANAS:
        T = molde.X[inicio:inicio + 684]
        cerca = np.array([piel.find(p)[2] for p in T])
        raiz = T[cerca < np.percentile(cerca, 25)]
        lado = np.sign(raiz[:, 0].mean())
        a, b = abs(raiz[:, 0]).min(), abs(raiz[:, 0]).max()
        eje = np.interp(abs(raiz[:, 0]), (a, b), [raiz[np.argmin(abs(raiz[:, 0]))][2], raiz[np.argmax(abs(raiz[:, 0]))][2]])
        for filo, cuantas, largo, sentido in ((raiz[raiz[:, 2] > eje + 0.0004], 74, 0.0112, 1), (raiz[raiz[:, 2] < eje - 0.0004], 30, 0.0050, -1)):
            u = (abs(filo[:, 0]) - a) / (b - a)
            curva = [np.polyfit(u, filo[:, k], 4) for k in range(3)]
            for i in range(cuantas):
                t = 0.10 + 0.88 * (i + azar.uniform(0.1, 0.9)) / cuantas
                P.append([np.polyval(c, t) for c in curva])
                R.append(((t - 0.42) * 1.15 * lado + azar.normal(0, 0.07), -1.0, 0.02 * sentido - 0.15 + azar.normal(0, 0.05)))
                L.append(largo * (0.62 + 0.38 * math.sin(math.pi * min(t * 0.72 + 0.12, 1))) * azar.uniform(0.85, 1.08))
                C.append(-1.0 if sentido > 0 else 0.45)
    P, R = np.array(P), np.array(R)
    N = np.tile((0.0, -0.6, 0.8), (len(P), 1))
    negra = v.material("pestañas", rugosidad=0.7, color=(0.004, 0.003, 0.003))
    negra.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.0
    peinar("pestañas", P, N, unidad(R), np.array(L), np.full(len(P), 0.00055), np.array(C), negra, azar, 5, libre=True, punta=0.06)


def poner_aros(molde, cabeza):
    """Aro en los dos lóbulos y arito en el tabique, de oro."""
    import bpy

    oro = v.material("oro", rugosidad=0.24, color=(0.50, 0.30, 0.13), metal=1.0)
    X, O = molde.X[:9409], molde.X[:17039]
    sitios = []
    for lado in (-1, 1):
        oreja = O[(O[:, 0] * lado > 0.0685) & (abs(O[:, 1] - X[molde.lm[36]][1] - 0.084) < 0.012) & (O[:, 2] > X[molde.lm[33]][2] - 0.02)]
        lobulo = oreja[np.argmin(oreja[:, 2])]
        sitios.append(("aro", Vector(lobulo) + Vector((0.0008 * lado, -0.0015, -0.0028)), 0.0062, 0.0015, (math.pi / 2, 0, math.radians(62) * lado)))
    base = Vector(X[molde.lm[33]])
    sitios.append(("arito", base + Vector((0, -0.0046, 0.0052)), 0.0046, 0.0005, (math.radians(80), 0, 0)))
    for nombre, centro, radio, grueso, giro in sitios:
        bpy.ops.mesh.primitive_torus_add(major_radius=radio, minor_radius=grueso, major_segments=36, minor_segments=10, location=centro, rotation=giro)
        o = bpy.context.object
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.name = nombre
        o.data.materials.append(oro)
        o.data.shade_smooth()
        de_cabeza(o)


def tostar(cuerpo, m):
    """El tono de su cuello, para los brazos y las manos."""
    bsdf = next(n for n in cuerpo.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    nodo = bsdf.inputs["Base Color"].links[0].from_node
    tono = np.array([float(q) for q in rostro.color_mejilla(cuerpo, nodo.image, m.boca)][:3])
    suyo = np.median(leer("cara.jpg")[60:160, 300:900].reshape(-1, 3), 0) * EXPOSICION
    print("TONO cuerpo", tono.round(3), "suyo", suyo.round(3))
    n = nodo.image.copy()
    n.name = "piel"
    n.scale(2048, 2048)
    px = np.empty(len(n.pixels), np.float32)
    n.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, :3] = np.clip(px[:, :3] * (suyo / tono) ** (1 / 2.2), 0, 1)
    n.pixels.foreach_set(px.ravel())
    n.pack()
    nodo.image = n


def hacer(cuerpo):
    """Todo lo de la cabeza, antes de encajar el cuerpo en las medidas del muñeco."""
    import bpy

    m = rostro.Medidas(cuerpo)
    molde = Molde(cuerpo, m)
    m.barbilla = molde.menton
    interior = v.material("boca", rugosidad=0.35, color=(0.055, 0.012, 0.011))
    interior.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.0
    cabeza = molde.malla("cabeza", (CARA, NUCA, BOCA, CUENCAS), (material_piel("cara", "cara.jpg", 1.0), material_piel("cara-nuca", "nuca.jpg", 0.8, 0.09), interior, interior))
    pesar(cabeza, cuerpo, molde.menton)
    poner_boca(molde)
    poner_ojos(molde)
    poner_pelo(molde)
    for o in list(bpy.data.objects):
        if "tira" in o:
            if o.name.startswith(("barba", "cejas", "pesta")):
                molde.mover_pelo(o)
            del o["tira"]
    poner_aros(molde, cabeza)
    tostar(cuerpo, m)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and any(k in o.name for k in ("eyebrow", "teeth", "eyelash", "low-poly", "tongue")):
            bpy.data.objects.remove(o, do_unlink=True)
    return cabeza, m

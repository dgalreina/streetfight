"""Cómo sigue la ropa de la chica a sus brazos, y lo gordos que son. La ropa hereda el movimiento de lo que tiene más cerca, y con los
brazos bajados el costado de la chaquetilla tiene cerca el brazo: al levantarlo se iba detrás, hecho jirones."""
import bmesh
import luchador as L
import numpy as np

# De la costura del hombro hacia fuera (metros): hasta aquí manda el tronco, y desde aquí, el brazo.
COSTURA = (0.150, 0.262)
# A qué altura lo que no es del brazo pasa de seguir al pecho a seguir a la clavícula.
CLAVICULA = (1.40, 1.57)
# Por debajo de aquí, la chaquetilla no sigue al brazo; lo que tiene debajo, aún menos: así no asoma.
SISA, FORRO = (1.34, 1.46), (1.47, 1.57)
# Lo de debajo de la manga: entre qué distancias del hombro pasa a seguir al brazo, y cuánto.
BAJO_MANGA = (0.02, 0.13, 0.62)
# La hombrera va de una pieza: entre qué anchos y desde qué altura está, y con qué huesos va.
HOMBRERA = {"x": (0.105, 0.345), "alto": 1.455, "huesos": {"hombro_d": 0.35, "brazoM_d": 0.65}}
# Lo que engorda, del hombro al codo (0 a 1) y del codo a la muñeca (1 a 2).
GORDO = ((0.10, 0.45, 0.8, 1.0, 1.25, 1.6, 1.85, 2.0), (1.0, 1.13, 1.12, 1.09, 1.17, 1.14, 1.05, 1.0))


def rampa(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def piezas(m):
    """A qué pieza suelta pertenece cada punto."""
    de = np.arange(len(m.vertices))

    def raiz(i):
        while de[i] != i:
            de[i] = de[de[i]]
            i = de[i]
        return i

    for e in m.edges:
        a, b = (raiz(i) for i in e.vertices)
        if a != b:
            de[a] = b
    return np.array([raiz(i) for i in range(len(de))])


def escalonar(W, nombres, P, rig):
    """Lo que se tuerce cada brazo, repartido a lo largo entre varios huesos (como en luchador.py)."""
    col = {k: W[:, i] for i, k in enumerate(nombres)}
    cabeza = lambda k: np.array(rig.data.bones[k].head_local)
    for s in "id":
        for raiz, fin, cadena, suyos, desde, hasta in (("brazo_", "antebrazo_", L.TRAMOS_BRAZO + ("brazo",), ("brazoS", "brazo"), 0.02, 0.86), ("antebrazo_", "mano_", ("antebrazo",) + L.TRAMOS_ANTEBRAZO, ("antebrazo", "antebrazoG"), 0.12, 0.93)):
            a, b = cabeza(raiz + s), cabeza(fin + s)
            t = ((P - a) @ (b - a)) / ((b - a) @ (b - a))
            u = np.clip((t - desde) / (hasta - desde), 0, 1) * (len(cadena) - 1)
            total = sum(col[f"{k}_{s}"] for k in suyos)
            for i, k in enumerate(cadena):
                col[f"{k}_{s}"] = total * np.clip(1 - np.abs(u - i), 0, 1)
    return np.stack(list(col.values()), 1), list(col)


def quitar_retales(o):
    """Restos del cuerpo que quedaron sueltos dentro de la sisa: no se ven, salvo sus picos al mover el brazo."""
    m = o.data
    de, P = piezas(m), np.array([v.co[:] for v in m.vertices])
    suyos = {g.index for g in o.vertex_groups if g.name.startswith("brazo")}
    del_brazo = np.array([sum(g.weight for g in v.groups if g.group in suyos) for v in m.vertices])
    sobran = set()
    for k in np.unique(de):
        i = np.nonzero(de == k)[0]
        x = np.abs(P[i, 0])
        if len(i) > 60 and x.min() > 0.13 and x.max() < 0.26 and P[i, 2].min() > 1.44:
            print("DENTRO DE LA SISA", len(i), P[i].min(0).round(3), P[i].max(0).round(3), del_brazo[i].mean().round(2), {m.materials[f.material_index].name for f in m.polygons if de[f.vertices[0]] == k} if len(m.materials) > 1 else "")
            if del_brazo[i].mean() > 0.8:
                sobran.update(int(q) for q in i)
    bm = bmesh.new()
    bm.from_mesh(m)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in sobran], context="VERTS")
    bm.to_mesh(m)
    bm.free()


def arreglar(o, rig):
    quitar_retales(o)
    m, n = o.data, len(o.data.vertices)
    nombres = [g.name for g in o.vertex_groups]
    W = np.zeros((n, len(nombres)))
    for v in m.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    P = np.array([v.co[:] for v in m.vertices])  # Mira a -Y; lo alto, Z.
    viejo, de = W.copy(), piezas(m)
    col = {k: i for i, k in enumerate(nombres)}
    alto = P[:, 2]
    ante = W[:, [i for i, k in enumerate(nombres) if k.startswith("antebrazo")]].max(1)
    manga = np.isin(de, [k for k in np.unique(de) if (ante[de == k] > 0.5).any()])
    forro = de == np.bincount(de[P[:, 2] > 1.0]).argmax()
    for s, lado in (("i", 1), ("d", -1)):
        brazo = [col[k + "_" + s] for k in ("brazo", "brazoS")]
        tronco = [col[k] for k in ("hombro_" + s, "pecho", "cintura", "nuca")]
        x = P[:, 0] * lado
        zona = (viejo[:, brazo].sum(1) > 0.003) & (x < 0.34) & (alto > 1.15)
        todo = W[:, brazo + tronco].sum(1)
        t = rampa(*COSTURA, x)
        # Lo que cuelga por debajo de la sisa no es manga: se queda con el tronco.
        # Y lo de debajo de la manga va con el brazo, aunque caiga junto al costado.
        a, b = (np.array(rig.data.bones[k + s].head_local) for k in ("brazo_", "antebrazo_"))
        baja = (P - a) @ (b - a) / np.linalg.norm(b - a)
        t = np.where(manga, np.maximum(t, BAJO_MANGA[2] * rampa(*BAJO_MANGA[:2], baja)), t * np.where(forro, rampa(*FORRO, alto), rampa(*SISA, alto) * (0.4 + 0.6 * rampa(1.51, 1.60, alto))))
        resto = np.maximum(W[:, tronco[2:]], 0)
        abajo = resto.sum(1) / np.maximum(W[:, tronco].sum(1), 1e-6)
        clavicula = rampa(*CLAVICULA, alto) * rampa(0.03, 0.12, x)
        W[np.ix_(zona, brazo + tronco)] = 0
        W[zona, brazo[1]] = (todo * t)[zona]
        W[zona, tronco[0]] = (todo * (1 - t) * clavicula)[zona]
        W[zona, tronco[1]] = (todo * (1 - t) * (1 - clavicula) * (1 - abajo))[zona]
        W[np.ix_(zona, tronco[2:])] = (resto / np.maximum(resto.sum(1, keepdims=True), 1e-9) * (todo * (1 - t) * (1 - clavicula) * abajo)[:, None])[zona]
    W, nombres = L.mediar(*escalonar(W, nombres, P, rig))
    col = {k: i for i, k in enumerate(nombres)}
    viejo = np.hstack([viejo, np.zeros((n, len(nombres) - viejo.shape[1]))])
    # Remaches, hebillas y hombrera, rígidos.
    rigidas = 0
    for k in np.unique(de):
        i = np.nonzero(de == k)[0]
        if viejo[i][:, [c for c, q in enumerate(nombres) if q.startswith(("brazo", "hombro"))]].sum(1).mean() < 0.2:
            continue
        x = -P[i, 0]
        if len(i) < 1500 and x.min() > HOMBRERA["x"][0] and x.max() < HOMBRERA["x"][1] and alto[i].min() > HOMBRERA["alto"]:
            W[i] = 0
            for q, p in HOMBRERA["huesos"].items():
                W[i, col[q]] = p
            rigidas += 1
            print("HOMBRERA", len(i), x.min().round(3), x.max().round(3), alto[i].min().round(3))
        elif len(i) < 60:
            W[i] = W[i].mean(0)
    # Más gordos, desde el eje del brazo.
    for s in "id":
        A, B, M = (np.array(rig.data.bones[k + s].head_local) for k in ("brazo_", "antebrazo_", "mano_"))
        w = viejo[:, [i for i, k in enumerate(nombres) if k.startswith(("brazo", "antebrazo")) and k.endswith("_" + s)]].sum(1)
        suyo = np.nonzero((w > 0.02) & (P[:, 0] * np.sign(A[0]) > 0.17))[0]
        mejor = np.full(len(suyo), 9.0)
        eje, donde = np.zeros((len(suyo), 3)), np.zeros(len(suyo))
        for j, (a, b) in enumerate(((A, B), (B, M))):
            t = np.clip(((P[suyo] - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
            c = a + t[:, None] * (b - a)
            lejos = np.linalg.norm(P[suyo] - c, axis=1)
            cerca = lejos < mejor
            mejor[cerca], eje[cerca], donde[cerca] = lejos[cerca], c[cerca], t[cerca] + j
        f = 1 + (np.interp(donde, *GORDO) - 1) * w[suyo] * rampa(0.115, 0.085, mejor)
        for i, c, g in zip(suyo, eje, f):
            m.vertices[i].co = c + (P[i] - c) * g
    # Al juego solo van cuatro huesos por punto.
    orden = np.argsort(-W, 1)
    np.put_along_axis(W, orden[:, 4:], 0, 1)
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    for k in nombres[len(o.vertex_groups):]:
        o.vertex_groups.new(name=k)
    cambia = np.nonzero(np.abs(W - viejo).max(1) > 1e-4)[0]
    for i in cambia:
        for g in range(len(nombres)):
            if W[i, g] > 0.002:
                o.vertex_groups[g].add([int(i)], float(W[i, g]), "REPLACE")
            elif viejo[i, g] > 0:
                o.vertex_groups[g].remove([int(i)])
    m.update()
    print("PESOS", len(cambia), "puntos;", rigidas, "piezas de la hombrera")

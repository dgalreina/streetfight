"""El dibujo de los mechones de Sofi: pelos finos, de la raíz (arriba) a la punta, en ocho columnas distintas.

    python blender/pelo_sofi.py blender/sofi/mechones.png
"""
import sys

import cv2
import numpy as np

COLUMNAS, ANCHO, ALTO, FINO = 8, 128, 1024, 4  # Se dibuja cuatro veces más ancho y se reduce: los pelos salen suaves.


def mechon(azar, cuantos, abre, onda):
    """Color (cuánta luz le toca) y cobertura de un mechón: los pelos salen juntos, se separan y acaban en varias puntas."""
    w = ANCHO * FINO
    luz, tapa = np.zeros((ALTO, w), np.float32), np.zeros((ALTO, w), np.float32)
    y = np.linspace(0, 1, 60)
    puntas = azar.uniform(0.15, 0.85, 7)
    for i in range(cuantos):
        punta = puntas[azar.integers(7)] * abre + 0.5 * (1 - abre) + azar.normal(0, 0.045)
        raiz = 0.5 + azar.uniform(-0.33, 0.33)
        nace = azar.uniform(0.0, 0.10)  # Si nacieran todos a la vez, se vería el corte recto de la tira.
        largo = min(1.0, azar.uniform(0.62, 1.03))
        x = raiz + (punta - raiz) * y ** 1.3 + onda * np.sin(y * azar.uniform(3, 5) + azar.uniform(0, 0.9)) * y + azar.normal(0, 0.012) * np.sin(y * 11 + azar.uniform(0, 6))
        x = np.clip(x, 0.05, 0.95) * w
        tono = float(np.clip(azar.normal(0.92, 0.06) - 0.75 * (raiz - 0.5) ** 2 * 2, 0.6, 1.0))
        grueso = azar.uniform(5.0, 10.0)
        for a in range(len(y) - 1):
            k = max(1, int(round(grueso * (1 - 0.75 * y[a]))))
            p, q = (int(x[a]), int((nace + y[a] * (largo - nace)) * (ALTO - 6))), (int(x[a + 1]), int((nace + y[a + 1] * (largo - nace)) * (ALTO - 6)))
            cv2.line(luz, p, q, tono, k)
            cv2.line(tapa, p, q, 1.0, k)
    luz, tapa = (cv2.resize(a, (ANCHO, ALTO), interpolation=cv2.INTER_AREA) for a in (luz, tapa))
    return luz, tapa


def main(salida):
    azar = np.random.default_rng(5)
    hojas = [mechon(azar, n, a, o) for n, a, o in ((66, 0.9, 0.05), (62, 0.75, -0.06), (58, 0.95, 0.08), (62, 0.6, -0.04), (54, 0.9, 0.0), (50, 0.8, 0.06), (44, 0.85, -0.07), (30, 1.0, 0.05))]
    luz, tapa = np.concatenate([h[0] for h in hojas], 1), np.concatenate([h[1] for h in hojas], 1)
    # El color se extiende fuera de los pelos, para que los bordes no salgan oscuros al alejarse.
    suave = luz.copy(), tapa.copy()
    for _ in range(6):
        suave = tuple(cv2.GaussianBlur(a, (0, 0), 5) for a in suave)
        falta = suave[1] > 1e-4
        fuera = np.where(falta, suave[0] / np.maximum(suave[1], 1e-4), 0.86)
        luz = np.where(tapa > 0.02, luz, fuera * 1.0)
        suave = luz.copy(), np.maximum(tapa, 0.02)
    color = np.where(tapa > 0.02, np.clip(luz / np.maximum(tapa, 0.02), 0, 1), np.clip(luz, 0, 1))
    g = (np.clip(color, 0, 1) * 255).astype(np.uint8)
    # Nunca del todo transparente: al comprimir, lo invisible se vuelve negro y mancha los bordes.
    cv2.imwrite(salida, np.dstack((g, g, g, np.maximum(np.clip(tapa * 1.15, 0, 1) * 255, 4).astype(np.uint8))))


main(sys.argv[1])

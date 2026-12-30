/**
 * El suelo mojado: losas grandes en la calzada y pequeñas en la acera, rejilla, bordillo y filos de latón que siguen la curva. Todo se dibuja
 * en el propio material, a partir de los metros recorridos (`s`) y la distancia al centro (`lado`). Encima, el reflejo de la calle.
 */
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, float, floor, fract, fwidth, hash, mix, mx_noise_float, positionWorld, reflector, screenUV, shadow, sin, smoothstep, step, texture, time, uv, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { ACERA, enCalle, LARGO, mitad } from '../calle';
import { CALIDAD, EN_REFLEJO, ligera, SIN_REFLEJO } from './calidad';
import { abrirTextura, luzCruda as luz } from './materiales';
import type { Focos } from './obra';

type N = Node<'float'>;
/** Dónde está el espejo: entre la calzada y la acera, que queda 15 cm más alta. */
const ESPEJO = 0.03;
const FILA = 1.15;

/** Losas a rompejuntas: número de cada una, junta y sitio dentro de ella. */
function losas(s: N, lado: N, fila: number, largo: number) {
  const f = floor(lado.div(fila));
  const suerte = hash(f.add(500));
  const l = float(largo).mul(suerte.mul(0.5).add(0.75));
  const a = s.div(l).add(suerte.mul(13));
  const c = floor(a);
  const cual = hash(f.mul(173).add(c).add(30000));
  const x = float(0.5).sub(fract(a).sub(0.5).abs()).mul(l);
  const y = float(0.5).sub(fract(lado.div(fila)).sub(0.5).abs()).mul(fila);
  const cerca = x.min(y);
  const ancho = fwidth(lado).max(fwidth(s)).mul(0.8).add(0.007);
  return { cual, junta: smoothstep(ancho.mul(0.5), ancho, cerca).oneMinus().mul(float(0.02).div(ancho).clamp(0.25, 1)) };
}

const raya = (d: N, medio: number) => {
  const w = fwidth(d).max(0.002);
  return smoothstep(float(medio).add(w), float(medio), d.abs()).mul(float(medio * 2).div(w).clamp(0.3, 1));
};

export async function crearSuelo(focos: Focos, sol: THREE.DirectionalLight) {
  const piedra = await abrirTextura('losa.webp', true);
  const material = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-suelo' });
  const s = uv().x as N;
  const lado = uv().y as N;
  /** Metros desde el bordillo: negativo, la calzada. */
  const borde = attribute<'float'>('borde', 'float') as N;
  const acera = step(0, borde);

  const [g, p] = [losas(s, lado, FILA, 2.7), losas(s, lado, 0.62, 1.1)];
  const muestra = (escala: number, cual: N) => texture(piedra, vec2(s, lado).div(escala).add(vec2(cual.mul(7.3), cual.mul(3.7)))).rgb.mul(0.55).add(vec3(0.0165, 0.0185, 0.0215));
  const calzada = muestra(3, g.cual).mul(g.cual.mul(1.7).add(0.6)).mul(mix(vec3(1), vec3(1.25, 1.02, 0.86), step(0.8, fract(g.cual.mul(31)))));
  const baldosa = muestra(1.6, p.cual).mul(p.cual.mul(0.6).add(1.15)).mul(vec3(1.18, 1.06, 0.98));
  const junta = mix(g.junta, p.junta, acera);
  let color = mix(calzada, baldosa, acera).mul(junta.mul(-0.75).add(1)) as Node<'vec3'>;

  // Bordillo, rejilla y filos de latón.
  const bordillo = step(-0.02, borde).mul(step(borde, 0.24));
  color = mix(color, vec3(0.075, 0.08, 0.088), bordillo);
  const enRejilla = step(borde, -0.05).mul(step(-0.42, borde));
  const listones = smoothstep(0.32, 0.42, fract(s.div(0.085)).sub(0.5).abs().mul(2).add(0));
  const rejilla = mix(listones.mul(0.05).add(0.004), float(0.02), smoothstep(0.03, 0.08, fwidth(s)));
  color = mix(color, vec3(rejilla), enRejilla);
  const curva = sin(s.mul(0.085)).mul(2.6);
  const filos = raya(borde.add(0.5), 0.02).max(raya(borde.add(0.62), 0.012)).max(raya(lado.sub(curva), 0.016).mul(acera.oneMinus())).max(raya(lado.sub(curva).sub(0.13), 0.009).mul(acera.oneMinus())).max(raya(lado.sub(curva.mul(-0.7)).add(1.4), 0.013).mul(acera.oneMinus()));
  color = mix(color, vec3(0.62, 0.4, 0.17), filos.mul(0.85));

  // Agua: película fina en todo y charcos en lo hondo.
  const charco = smoothstep(0.12, 0.42, mx_noise_float(positionWorld.xz.mul(0.42)).add(mx_noise_float(positionWorld.xz.mul(1.7)).mul(0.3)) as unknown as N).mul(enRejilla.oneMinus());
  const relieve = texture(piedra, vec2(s, lado).div(2.2)).g.sub(0.05) as N;
  /** Ondas de las gotas: cada casilla tiene la suya, a su hora. */
  const ondas = (tam: number, desfase: number) => {
    const q = positionWorld.xz.div(tam).add(desfase);
    const casa = floor(q);
    const azar = hash(casa.x.add(casa.y.mul(157)).add(60000 + desfase * 100));
    const t = fract(time.mul(0.75).add(azar.mul(9)));
    const aqui = fract(q).sub(vec2(azar.mul(0.4).add(0.3), fract(azar.mul(13)).mul(0.4).add(0.3)));
    const r = aqui.length().mul(tam);
    const frente = t.mul(tam * 0.3);
    const cresta = sin(r.sub(frente).mul(95)).mul(smoothstep(0.075, 0.0, r.sub(frente).abs())).mul(t.oneMinus().pow(1.5));
    return aqui.normalize().mul(cresta);
  };
  const lejos = cameraPosition.sub(positionWorld).length() as N;
  const cercania = smoothstep(16, 5, lejos);
  const onda = ondas(0.62, 0).add(ondas(0.9, 3.4)).mul(cercania);
  const seco = charco.oneMinus();

  // El reflejo, estirado hacia abajo como en el agua: varias muestras en vertical.
  const espejo = reflector({ resolutionScale: CALIDAD.reflejo, bounces: false });
  const base = espejo.reflector;
  const suyaDeVerdad = base.getVirtualCamera.bind(base);
  base.getVirtualCamera = (camara) => {
    const c = suyaDeVerdad(camara);
    // En el móvil refleja solo su copia sencilla (Obra.paraReflejo), no la calle y los personajes otra vez.
    if (ligera) c.layers.set(EN_REFLEJO);
    else c.layers.disable(SIN_REFLEJO);
    return c;
  };
  espejo.target.rotation.x = -Math.PI / 2;
  espejo.target.position.y = ESPEJO;
  const temblor = vec2(relieve.mul(0.1).add(mx_noise_float(positionWorld.xz.mul(5)).mul(0.004)).mul(seco), relieve.mul(0.25).mul(seco)).add(onda.mul(0.018)).div(lejos.mul(0.16).add(0.7));
  const estira = mix(float(0.085), float(0.016), charco).mul(mix(float(1), float(1.25), acera));
  let reflejo = vec3(0) as unknown as Node<'vec3'>;
  let peso = 0;
  const ruido = hash(screenUV.x.mul(1931).add(floor(screenUV.y.mul(1080)).mul(2917)));
  for (let i = 0; i < CALIDAD.muestras; i++) {
    const k = (i + 0.5) / CALIDAD.muestras - 0.5;
    const w = 1 - Math.abs(k) * 1.2;
    const sitio = espejo.uvNode!.add(vec2(temblor.x, temblor.y.add(estira.mul(ruido.sub(0.5).mul(0.5).div(CALIDAD.muestras).add(k)).mul(2))) as never);
    reflejo = reflejo.add(espejo.sample(sitio as never).rgb.min(vec3(6)).mul(w)) as unknown as Node<'vec3'>;
    peso += w;
  }
  const mira = cameraPosition.sub(positionWorld).normalize().y.clamp(0, 1);
  const fresnel = mira.oneMinus().pow(2.6).mul(0.72).add(0.1);
  const moja = mix(float(0.62), float(1), charco).mul(mix(float(1), float(0.8), acera)).mul(junta.mul(-0.6).add(1)).mul(enRejilla.mul(-0.75).add(1));

  // La sombra de los personajes: la misma que les hace su luz.
  const suya = shadow(sol);
  sol.shadow.shadowNode = suya;
  const sombra = mix(float(0.3), float(1), suya as unknown as N);
  material.colorNode = color.mul(sombra).mul(luz.mul(0.85).add(vec3(0.34, 0.4, 0.5))).mul(charco.mul(-0.35).add(1)).add(reflejo.div(peso).mul(fresnel).mul(moja).mul(sombra.mul(0.5).add(0.5))).add(onda.length().mul(0.02).mul(charco.mul(0.5).add(0.5)));
  return { mallas: planchas(material, focos), espejo: espejo.target, material };
}

/** La calle en trozos, para no dibujar los que no se ven. */
function planchas(material: THREE.Material, focos: Focos) {
  const trozos = 14;
  const pasos = 26;
  const mallas: THREE.Mesh[] = [];
  const [sitio, sale, arriba] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];
  for (let t = 0; t < trozos; t++) {
    const [sitios, uvs, bordes, luces, indices] = [[], [], [], [], []] as number[][];
    const s0 = (t * LARGO) / trozos;
    for (let i = 0; i <= pasos; i++) {
      const s = s0 + ((i / pasos) * LARGO) / trozos;
      const m = mitad(s);
      const b = m - ACERA.ancho;
      // De pared a pared; en el bordillo, dos puntos por escalón.
      const calzada = Array.from({ length: 13 }, (_, k) => [-b + (k / 12) * 2 * b, 0]);
      const fila = [[-m - 0.3, 1], [-m + 0.8, 1], [-b - 0.8, 1], [-b, 1], ...calzada, [b, 1], [b + 0.8, 1], [m - 0.8, 1], [m + 0.3, 1]];
      for (const [lado, alto] of fila) {
        const { x, z } = enCalle(s, lado);
        sitio.set(x, alto * ACERA.alto, z);
        sitios.push(x, sitio.y, z);
        uvs.push(s, lado);
        bordes.push(alto ? Math.abs(lado) - b + 0.001 : Math.min(-0.0001, Math.abs(lado) - b));
        focos.alumbrar(sitio, arriba, sale);
        luces.push(sale.x, sale.y, sale.z);
      }
      if (i === pasos) continue;
      const n = fila.length;
      for (let k = 0; k < n - 1; k++) {
        const a = i * n + k;
        indices.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
    }
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3));
    forma.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    forma.setAttribute('borde', new THREE.Float32BufferAttribute(bordes, 1));
    forma.setAttribute('luz', new THREE.Float32BufferAttribute(luces, 3));
    forma.setIndex(indices);
    forma.computeVertexNormals();
    const malla = new THREE.Mesh(forma, material);
    malla.name = 'ciudad-suelo';
    mallas.push(malla);
  }
  return mallas;
}

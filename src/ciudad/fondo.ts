/** Lo de lejos: el cielo, la bruma, las torres, el viaducto con su tren y la lluvia. */
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, color, exp, float, fog, fract, mix, normalWorldGeometry, positionLocal, positionWorld, smoothstep, time, vec3 } from 'three/tsl';
import { enCalle, LARGO } from '../calle';
import { CALIDAD } from './calidad';
import { bloque, CIAN, METAL } from './fachadas';
import { dado, type Foco, type Obra } from './obra';

/** De noche, con la luz de la ciudad en las nubes bajas. */
const [ABAJO, ARRIBA] = [color(0x5f7289), color(0x18222f)];
const cielo = (alto: THREE.Node<'float'>) => mix(ABAJO, ARRIBA, smoothstep(-0.02, 0.75, alto));

export function abrirCielo(escena: THREE.Scene) {
  escena.backgroundNode = cielo(normalWorldGeometry.y as THREE.Node<'float'>);
  const rayo = positionWorld.sub(cameraPosition);
  const lejos = rayo.length();
  // Más espesa abajo; cerca, casi nada: que la pelea se vea limpia.
  const densa = lejos.sub(9).max(0).mul(0.019).mul(exp(positionWorld.y.max(0).mul(-0.012)));
  escena.fogNode = fog(cielo(rayo.normalize().y as THREE.Node<'float'>), float(1).sub(exp(densa.negate())));
}

const SEPARA = 17;
const VIA = { z: -94, alto: 31, de: -120, a: 200 };

/** Las torres, por fuera del circuito y también en medio. */
export function torres(o: Obra) {
  const azar = dado(77);
  const calle = Array.from({ length: 140 }, (_, i) => enCalle((i * LARGO) / 140));
  for (let x = -90; x <= 200; x += 21) {
    for (let z = -165; z <= 150; z += 21) {
      const [cx, cz] = [x + (azar() - 0.5) * 12, z + (azar() - 0.5) * 12];
      const cerca = Math.min(...calle.map((q) => Math.hypot(q.x - cx, q.z - cz)));
      if (cerca < SEPARA + 14 || cerca > 95 || Math.abs(cz - VIA.z) < 13) continue;
      const [w, f] = [7 + azar() * 8, 7 + azar() * 8];
      const alto = 45 + azar() ** 2 * 95 + Math.min(70, cerca) * 0.8;
      const cual = Math.floor(azar() * 97);
      bloque(o, [cx - w / 2, cx + w / 2], [0, alto], [cz - f / 2, cz + f / 2], cual, 1.6);
      if (azar() < 0.6) bloque(o, [cx - w * 0.32, cx + w * 0.32], [alto, alto + 14 + azar() * 22], [cz - f * 0.32, cz + f * 0.32], cual + 3, 1.2);
      // Líneas de luz en las esquinas, y algún platillo.
      if (azar() < 0.7) {
        const [lx, lz] = [cx + (azar() < 0.5 ? -1 : 1) * (w / 2 + 0.05), cz + (azar() < 0.5 ? -1 : 1) * (f / 2 + 0.05)];
        const de = 12 + azar() * alto * 0.4;
        o.caja('macizo', [lx - 0.16, lx + 0.16], [de, de + alto * (0.25 + azar() * 0.4)], [lz - 0.16, lz + 0.16], CIAN);
      }
      if (azar() < 0.14) {
        const y = alto + 1;
        o.poner('macizo', new THREE.CylinderGeometry(w * 0.95, w * 0.5, 2.4, 30).translate(cx, y, cz), METAL);
        o.poner('macizo', new THREE.TorusGeometry(w * 0.96, 0.22, 5, 36).rotateX(Math.PI / 2).translate(cx, y + 1.1, cz), { tono: 0xbfe6ff, brillo: 3 });
      }
    }
  }
}

/** El viaducto de arcos, al fondo de la primera recta, y su tren. */
export function viaducto(o: Obra) {
  const { z, alto, de, a } = VIA;
  o.caja('macizo', [de, a], [alto, alto + 1.2], [z - 2.4, z + 2.4], METAL);
  o.caja('macizo', [de, a], [alto + 1.25, alto + 1.4], [z + 2.3, z + 2.45], { tono: 0x9fdcff, brillo: 2 });
  const cada = 13;
  for (let x = de; x < a; x += cada) {
    const s = new THREE.Shape();
    const [m, r] = [x + cada / 2, cada / 2 - 1];
    s.moveTo(x, 0).lineTo(x + 1, 0).lineTo(x + 1, alto - 8).absellipse(m, alto - 8, r, 7, Math.PI, 0, true).lineTo(x + cada - 1, 0).lineTo(x + cada, 0).lineTo(x + cada, alto).lineTo(x, alto).lineTo(x, 0);
    o.alzado('macizo', s, [z - 1.2, z + 1.2], METAL, 10);
  }
}

export function crearTren(material: THREE.Material) {
  const tren = new THREE.Group();
  const [w, h] = [15, 3];
  for (let i = 0; i < 5; i++) {
    const vagon = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, w - 3, 5, 12).rotateZ(Math.PI / 2).scale(1, h / 3, 0.9), material);
    vagon.position.x = i * (w + 0.4);
    tren.add(vagon);
  }
  tren.position.set(0, VIA.alto + 2.9, VIA.z);
  tren.name = 'ciudad-tren';
  return tren;
}
export function materialTren() {
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-tren' });
  const banda = smoothstep(0.55, 0.45, positionLocal.y.sub(0.25).abs());
  const ventana = smoothstep(0.42, 0.36, fract(positionLocal.x.div(1.5)).sub(0.5).abs());
  m.colorNode = mix(vec3(0.05, 0.07, 0.1), vec3(1.9, 2.1, 2.3), banda.mul(ventana)).add(vec3(0.1, 0.9, 1.4).mul(smoothstep(0.1, 0.03, positionLocal.y.add(0.8).abs())));
  return m;
}
/** Pasa cada tanto. */
export function moverTren(tren: THREE.Group, ahora: number) {
  tren.position.x = VIA.a + 20 - ((ahora * 22 + 210) % 560);
}

/** Lluvia ligera: rayas finas que caen alrededor de la cámara, movidas por la gráfica. */
export function crearLluvia() {
  const azar = dado(5);
  const [sitios, puntas] = [[] as number[], [] as number[]];
  for (let i = 0; i < CALIDAD.gotas; i++) {
    const [x, y, z, k] = [azar(), azar(), azar(), azar()];
    for (const [lado, punta] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
      sitios.push(x, y, z);
      puntas.push(lado, punta, k);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3));
  forma.setAttribute('punta', new THREE.Float32BufferAttribute(puntas, 3));
  const punta = attribute<'vec3'>('punta', 'vec3');
  const caja = vec3(22, 12, 22);
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-lluvia', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const cae = vec3(0.6, -9.5, 0.3).mul(time.mul(punta.z.mul(0.35).add(0.85)));
  const semilla = attribute<'vec3'>('position', 'vec3');
  const sitio = fract(semilla.add(cae.sub(cameraPosition).div(caja))).sub(0.5).mul(caja).add(cameraPosition);
  const hacia = sitio.sub(cameraPosition);
  const canto = vec3(hacia.z.negate(), 0, hacia.x).normalize();
  const lejos = hacia.length();
  m.positionNode = sitio.add(canto.mul(punta.x).mul(lejos.mul(0.0004).add(0.0016))).add(vec3(-0.02, 0.32, -0.01).mul(punta.y));
  m.colorNode = vec3(0.62, 0.72, 0.85);
  m.opacityNode = smoothstep(1.2, 3, lejos).mul(smoothstep(11, 7, lejos)).mul(0.17).mul(float(1).sub(punta.y.mul(0.7)));
  m.fog = false;
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  malla.name = 'ciudad-lluvia';
  return malla;
}

/** Vapor que sale de las rejillas. */
export function crearVapor(sitios: readonly THREE.Vector3[]) {
  const [pos, dat] = [[] as number[], [] as number[]];
  const azar = dado(9);
  for (const s of sitios) for (let i = 0; i < 9; i++) {
    const k = [azar(), azar()];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(s.x, s.y, s.z);
      dat.push(x, y, i / 9 + k[0] * 0.05, k[1]);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  forma.setAttribute('soplo', new THREE.Float32BufferAttribute(dat, 4));
  const d = attribute<'vec4'>('soplo', 'vec4');
  const t = fract(d.z.add(time.mul(0.16)));
  const base = attribute<'vec3'>('position', 'vec3');
  const hacia = base.sub(cameraPosition);
  const canto = vec3(hacia.z.negate(), 0, hacia.x).normalize();
  const tam = t.mul(0.75).add(0.16);
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-vapor', transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.positionNode = base.add(vec3(t.mul(0.35).add(d.w.sub(0.5).mul(t).mul(0.8)), t.mul(1.7), d.w.sub(0.5).mul(0.4))).add(canto.mul(d.x.mul(tam))).add(vec3(0, 1, 0).mul(d.y.mul(tam)));
  m.colorNode = vec3(0.36, 0.38, 0.42);
  m.opacityNode = smoothstep(1, 0, d.xy.length()).pow(1.6).mul(smoothstep(0, 0.15, t)).mul(t.oneMinus()).mul(0.34);
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  malla.name = 'ciudad-vapor';
  return malla;
}

/** El halo de las luces en la lluvia: una mancha suave que siempre mira a la cámara. */
export function crearHalos(focos: readonly Foco[]) {
  const [pos, dat, tonos] = [[] as number[], [] as number[], [] as number[]];
  for (const { sitio, tono, fuerza, halo } of focos) {
    if (!halo) continue;
    const tam = 0.35 + Math.sqrt(fuerza) * 0.42;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(sitio.x, sitio.y + (fuerza > 20 ? 0.7 : 0), sitio.z);
      dat.push(x, y, tam);
      tonos.push(tono.r, tono.g, tono.b);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  forma.setAttribute('halo', new THREE.Float32BufferAttribute(dat, 3));
  forma.setAttribute('tono', new THREE.Float32BufferAttribute(tonos, 3));
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-halo', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const h = attribute<'vec3'>('halo', 'vec3');
  const base = attribute<'vec3'>('position', 'vec3');
  const hacia = cameraPosition.sub(base);
  const frente = hacia.normalize();
  const derecha = vec3(frente.z, 0, frente.x.negate()).normalize();
  const subida = frente.cross(derecha);
  // Un poco hacia la cámara, para que no lo corte la pared.
  m.positionNode = base.add(frente.mul(0.35)).add(derecha.mul(h.x.mul(h.z))).add(subida.mul(h.y.mul(h.z)));
  const r = h.xy.length();
  m.colorNode = attribute<'vec3'>('tono', 'vec3').mul(smoothstep(1, 0, r).pow(2.6)).mul(0.2).mul(smoothstep(1, 5, hacia.length())).mul(smoothstep(70, 25, hacia.length()));
  m.fog = false;
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  malla.name = 'ciudad-halos';
  return malla;
}

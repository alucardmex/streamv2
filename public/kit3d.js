// StreamV2 — piezas 3D compartidas por las alertas y los overlays (three.js, sin internet).
// Todo tiene volumen, luces y reflejos, pero solo se mueve cuando pasa algo: la escena se dibuja
// mientras hay una animación y luego se queda quieta (no gasta la compu en reposo).
import * as THREE from './vendor/three.module.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

export { THREE, RoundedBoxGeometry };

// ¿Esta compu (o OBS) puede dibujar 3D? Si no, cada página usa su versión normal.
export function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

export const ease = {
  linear: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------------------------------------
// Escenario: renderer transparente, cámara, luces de estudio y el "motor" que dibuja solo si hace falta.
// ---------------------------------------------------------------------------------------------
export class Stage3D {
  constructor(canvas, { fov = 30, z = 14, dpr = 1.5, exposure = 1, fit = null, shadows = false } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(dpr, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping; // respeta mejor los colores que ACES
    this.renderer.toneMappingExposure = exposure;
    this.renderer.localClippingEnabled = true;
    if (shadows) { this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; }
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
    this.camera.position.set(0, 0, z);
    // luz principal cálida arriba a la izquierda y un contraluz frío que dibuja el borde
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(-4, 6, 8);
    const rim = new THREE.DirectionalLight(0x9fd8ff, 1.4);
    rim.position.set(5, 2, -6);
    this.scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.25));
    this.key = key; this.rim = rim;
    if (shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
      this.scene.add(key.target);
    }
    // un foco que se prende en momentos (cofre abierto, meta cumplida); siempre existe para no recompilar
    this.flashLight = new THREE.PointLight(0xffd36b, 0, 12, 1.6);
    this.scene.add(this.flashLight);
    this.jobs = new Set();
    this.raf = 0;
    this.last = 0;
    this.fit = fit;
    this.resize();
    window.addEventListener('resize', () => { this.resize(); this.render(); });
  }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fit?.(this);
  }
  // Cuántas unidades del mundo mide un pixel de la pantalla en el plano z.
  unitsPerPx(z = 0) {
    const d = this.camera.position.z - z;
    return (2 * d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.h;
  }
  // Pixel de la pantalla → punto del mundo en el plano z (para poner algo detrás de un elemento HTML).
  screenToWorld(x, y, z = 0) {
    const v = new THREE.Vector3((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1, 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const t = (z - this.camera.position.z) / dir.z;
    return this.camera.position.clone().add(dir.multiplyScalar(t));
  }
  worldToScreen(v) {
    const p = v.clone().project(this.camera);
    return [((p.x + 1) / 2) * this.w, ((1 - p.y) / 2) * this.h];
  }
  // Una animación: fn(dt, t) se llama cada cuadro hasta que regresa false.
  animate(fn) {
    return new Promise((resolve) => {
      const job = { fn, resolve, t0: performance.now() };
      this.jobs.add(job);
      this.kick();
    });
  }
  tween(ms, update, e = ease.out) {
    return this.animate((dt, t) => { const k = clamp(t / ms, 0, 1); update(e(k), k); return k < 1; });
  }
  wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
  kick() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      for (const j of [...this.jobs]) {
        let keep = false;
        try { keep = j.fn(dt, now - j.t0) !== false; } catch (e) { console.error(e); }
        if (!keep) { this.jobs.delete(j); j.resolve(); }
      }
      this.renderer.render(this.scene, this.camera);
      this.raf = this.jobs.size ? requestAnimationFrame(loop) : 0;
    };
    this.raf = requestAnimationFrame(loop);
  }
  render() { if (!this.raf) this.renderer.render(this.scene, this.camera); }
  // Dónde caen las sombras: una caja de tamaño `size` alrededor de `center` (la luz principal las proyecta).
  shadowBox(center, size) {
    const k = this.key, cam = k.shadow.camera;
    k.target.position.copy(center);
    k.position.copy(center).add(new THREE.Vector3(-4, 6, 8).normalize().multiplyScalar(size * 2));
    cam.left = cam.bottom = -size; cam.right = cam.top = size; cam.near = 0.1; cam.far = size * 5;
    cam.updateProjectionMatrix();
  }
  // Quita algo de la escena y libera lo que solo era suyo.
  drop(obj) {
    obj.parent?.remove(obj);
    obj.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  }
}

// ---------------------------------------------------------------------------------------------
// Materiales
// ---------------------------------------------------------------------------------------------
const matCache = new Map();
const cached = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };
export const M = {
  gold: () => cached('gold', () => new THREE.MeshStandardMaterial({ color: 0xffc23d, metalness: 1, roughness: 0.22, envMapIntensity: 1.4 })),
  goldDark: () => cached('goldDark', () => new THREE.MeshStandardMaterial({ color: 0xd99a1e, metalness: 1, roughness: 0.35 })),
  silver: () => cached('silver', () => new THREE.MeshStandardMaterial({ color: 0xe3e9f2, metalness: 1, roughness: 0.2, envMapIntensity: 1.3 })),
  bronze: () => cached('bronze', () => new THREE.MeshStandardMaterial({ color: 0xd9894a, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 })),
  gem: (c) => cached('gem' + c, () => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.35, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02,
    flatShading: true, envMapIntensity: 1.8, emissive: new THREE.Color(c).multiplyScalar(0.28), iridescence: 0.35, iridescenceIOR: 1.5 })),
  plastic: (c) => cached('pl' + c, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.75 })),
  satin: (c) => cached('sa' + c, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.4 })),
  wood: () => cached('wood', () => new THREE.MeshStandardMaterial({ color: 0x7a431f, roughness: 0.62, metalness: 0.05 })),
  dark: () => cached('dark', () => new THREE.MeshPhysicalMaterial({ color: 0x15131c, roughness: 0.25, clearcoat: 1, metalness: 0.2 })),
  glass: () => cached('glass', () => new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.22,
    clearcoat: 1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false })),
  glow: (c) => cached('gl' + c, () => new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })),
  shadow: () => cached('shadow', () => new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.55 })),
};
let _glowTex = null, _shadowTex = null;
function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function glowTexture() { return (_glowTex ||= radialTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']])); }
function shadowTexture() { return (_shadowTex ||= radialTexture([[0, 'rgba(0,0,0,.85)'], [0.55, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']])); }

// Geometrías que se reusan (se marcan "shared" para no borrarlas).
const geoCache = new Map();
const geo = (key, make) => { if (!geoCache.has(key)) { const g = make(); g.userData.shared = true; geoCache.set(key, g); } return geoCache.get(key); };
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); return o; };

function starShape(R = 1, r = 0.45, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r : R;
    const x = Math.cos(a) * rr, y = -Math.sin(a) * rr;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  s.closePath();
  return s;
}
function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.95);
  s.bezierCurveTo(-0.25, -0.7, -1.05, -0.25, -1.05, 0.28);
  s.bezierCurveTo(-1.05, 0.75, -0.62, 1.02, -0.28, 0.98);
  s.bezierCurveTo(-0.08, 0.96, 0, 0.8, 0, 0.66);
  s.bezierCurveTo(0, 0.8, 0.08, 0.96, 0.28, 0.98);
  s.bezierCurveTo(0.62, 1.02, 1.05, 0.75, 1.05, 0.28);
  s.bezierCurveTo(1.05, -0.25, 0.25, -0.7, 0, -0.95);
  return s;
}
const centered = (g) => { g.computeBoundingBox(); const c = new THREE.Vector3(); g.boundingBox.getCenter(c); g.translate(-c.x, -c.y, -c.z); return g; };

// ---------------------------------------------------------------------------------------------
// Piezas (todas de tamaño ~1 unidad; se escalan al usarlas)
// ---------------------------------------------------------------------------------------------
export const B = {
  // Moneda de oro con borde y estrella en relieve.
  coin(mat = M.gold()) {
    const g = new THREE.Group();
    const body = mesh(geo('coin', () => new THREE.CylinderGeometry(0.5, 0.5, 0.1, 40)), mat);
    body.rotation.x = Math.PI / 2;
    const ringG = geo('coinRing', () => new THREE.TorusGeometry(0.42, 0.035, 8, 40));
    const r1 = mesh(ringG, mat); r1.position.z = 0.05;
    const r2 = mesh(ringG, mat); r2.position.z = -0.05;
    const starG = geo('coinStar', () => centered(new THREE.ExtrudeGeometry(starShape(0.26, 0.11), { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 })));
    const s1 = mesh(starG, mat); s1.position.z = 0.05;
    const s2 = mesh(starG, mat); s2.position.z = -0.05;
    g.add(body, r1, r2, s1, s2);
    return g;
  },
  // Gema con facetas (corte brillante).
  gem(color = 0x4fd8ff) {
    const g = geo('gem', () => {
      const pts = [new THREE.Vector2(0.001, -0.62), new THREE.Vector2(0.5, -0.02), new THREE.Vector2(0.5, 0.06), new THREE.Vector2(0.32, 0.28), new THREE.Vector2(0.001, 0.28)];
      return new THREE.LatheGeometry(pts, 8);
    });
    const m = mesh(g, M.gem(color));
    const grp = new THREE.Group();
    grp.add(m);
    return grp;
  },
  heart(color = 0xff3b6b) {
    const g = geo('heart', () => centered(new THREE.ExtrudeGeometry(heartShape(), { depth: 0.36, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 4, curveSegments: 18 })).scale(0.5, 0.5, 0.5));
    const grp = new THREE.Group();
    grp.add(mesh(g, M.plastic(color)));
    return grp;
  },
  star(mat = M.gold()) {
    const g = geo('star', () => centered(new THREE.ExtrudeGeometry(starShape(0.5, 0.22), { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 })));
    const grp = new THREE.Group();
    grp.add(mesh(g, mat));
    return grp;
  },
  // Listón de confeti (tira delgada).
  ribbon(color) {
    const grp = new THREE.Group();
    grp.add(mesh(geo('ribbon', () => new THREE.BoxGeometry(0.34, 0.08, 0.02)), M.satin(color)));
    return grp;
  },
  // Caja de regalo con tapa (la tapa se puede abrir).
  giftBox(color = 0xe8273d, ribbonColor = 0xffd23f) {
    const g = new THREE.Group();
    const body = mesh(geo('gbBody', () => new RoundedBoxGeometry(1, 0.78, 1, 3, 0.05)), M.plastic(color));
    body.position.y = 0.39;
    const rb = M.satin(ribbonColor);
    const bx = mesh(geo('gbRibX', () => new THREE.BoxGeometry(1.02, 0.79, 0.18)), rb); bx.position.y = 0.39;
    const bz = mesh(geo('gbRibZ', () => new THREE.BoxGeometry(0.18, 0.79, 1.02)), rb); bz.position.y = 0.39;
    const lid = new THREE.Group();
    lid.position.y = 0.78;
    const lidM = mesh(geo('gbLid', () => new RoundedBoxGeometry(1.1, 0.22, 1.1, 3, 0.05)), M.plastic(color)); lidM.position.y = 0.11;
    const lx = mesh(geo('gbLidX', () => new THREE.BoxGeometry(1.12, 0.23, 0.18)), rb); lx.position.y = 0.11;
    const lz = mesh(geo('gbLidZ', () => new THREE.BoxGeometry(0.18, 0.23, 1.12)), rb); lz.position.y = 0.11;
    const loopG = geo('gbLoop', () => new THREE.TorusGeometry(0.2, 0.065, 10, 24));
    const l1 = mesh(loopG, rb); l1.position.set(-0.17, 0.34, 0); l1.rotation.set(0, 0, 0.55); l1.scale.set(1, 0.8, 1);
    const l2 = mesh(loopG, rb); l2.position.set(0.17, 0.34, 0); l2.rotation.set(0, 0, -0.55); l2.scale.set(1, 0.8, 1);
    const knot = mesh(geo('gbKnot', () => new THREE.SphereGeometry(0.09, 16, 12)), rb); knot.position.y = 0.26;
    lid.add(lidM, lx, lz, l1, l2, knot);
    g.add(body, bx, bz, lid);
    g.userData.lid = lid;
    return g;
  },
  // Cofre del tesoro de madera con herrajes dorados; la tapa abre hacia atrás.
  chest() {
    const g = new THREE.Group();
    const W = 1.6, H = 0.85, D = 1;
    const body = mesh(geo('chBody', () => new RoundedBoxGeometry(W, H, D, 3, 0.05)), M.wood()); body.position.y = H / 2;
    const gold = M.gold();
    const bandG = geo('chBand', () => new THREE.BoxGeometry(0.12, H + 0.02, D + 0.04));
    [-0.55, 0.55].forEach((x) => { const b = mesh(bandG, gold); b.position.set(x, H / 2, 0); g.add(b); });
    const trim = mesh(geo('chTrim', () => new THREE.BoxGeometry(W + 0.04, 0.08, D + 0.04)), gold); trim.position.y = H - 0.04;
    const trimB = mesh(geo('chTrimB', () => new THREE.BoxGeometry(W + 0.04, 0.08, D + 0.04)), gold); trimB.position.y = 0.04;
    const lock = mesh(geo('chLock', () => new RoundedBoxGeometry(0.28, 0.32, 0.08, 2, 0.03)), gold); lock.position.set(0, H - 0.12, D / 2 + 0.03);
    const hole = mesh(geo('chHole', () => new THREE.CylinderGeometry(0.035, 0.035, 0.1, 12)), M.dark()); hole.rotation.x = Math.PI / 2; hole.position.set(0, H - 0.14, D / 2 + 0.06);
    // tapa: medio cilindro, con bisagra atrás
    const lid = new THREE.Group();
    lid.position.set(0, H, -D / 2);
    const top = mesh(geo('chLid', () => new THREE.CylinderGeometry(D / 2, D / 2, W, 28, 1, false, 0, Math.PI)), M.wood());
    top.rotation.set(0, 0, Math.PI / 2); top.position.set(0, 0, D / 2);
    const cap = geo('chLidCap', () => new THREE.CircleGeometry(D / 2, 20, 0, Math.PI));
    const lidBandG = geo('chLidBand', () => new THREE.CylinderGeometry(D / 2 + 0.02, D / 2 + 0.02, 0.12, 28, 1, true, 0, Math.PI));
    [-0.55, 0.55].forEach((x) => { const b = mesh(lidBandG, gold); b.rotation.copy(top.rotation); b.position.set(x, 0, D / 2); lid.add(b); });
    // tapas de los lados del medio cilindro
    [-W / 2, W / 2].forEach((x) => { const c = mesh(cap, M.wood()); c.position.set(x, 0, D / 2); c.rotation.set(0, x < 0 ? -Math.PI / 2 : Math.PI / 2, x < 0 ? Math.PI / 2 : -Math.PI / 2); c.material = M.wood(); lid.add(c); });
    lid.add(top);
    // brillo de adentro (se ve al abrir)
    const inner = mesh(geo('chInner', () => new THREE.PlaneGeometry(W - 0.12, D - 0.12)), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    inner.rotation.x = -Math.PI / 2; inner.position.y = H - 0.02;
    g.add(body, trim, trimB, lock, hole, inner, lid);
    g.userData.lid = lid;
    g.userData.inner = inner;
    return g;
  },
  // Trofeo dorado con asas sobre una base oscura.
  trophy() {
    const g = new THREE.Group();
    const cup = mesh(geo('trCup', () => {
      const p = [[0, 0.95], [0.16, 0.95], [0.18, 1.0], [0.1, 1.08], [0.08, 1.3], [0.2, 1.42], [0.48, 1.62], [0.6, 2.0], [0.64, 2.3], [0.6, 2.3], [0.55, 2.02], [0.42, 1.7], [0, 1.66]];
      return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y - 1.45)), 48);
    }), M.gold());
    const hG = geo('trHandle', () => new THREE.TorusGeometry(0.26, 0.05, 12, 30, Math.PI * 1.15));
    const h1 = mesh(hG, M.gold()); h1.position.set(-0.6, 0.6, 0); h1.rotation.z = Math.PI * 0.42;
    const h2 = mesh(hG, M.gold()); h2.position.set(0.6, 0.6, 0); h2.rotation.z = -Math.PI * 0.42 + Math.PI; h2.rotation.y = Math.PI;
    const base1 = mesh(geo('trBase1', () => new RoundedBoxGeometry(1, 0.32, 0.8, 3, 0.05)), M.dark()); base1.position.y = -0.84;
    const base2 = mesh(geo('trBase2', () => new RoundedBoxGeometry(0.7, 0.2, 0.56, 3, 0.04)), M.dark()); base2.position.y = -0.58;
    const plate = mesh(geo('trPlate', () => new RoundedBoxGeometry(0.6, 0.14, 0.02, 2, 0.01)), M.gold()); plate.position.set(0, -0.84, 0.41);
    const star = B.star(M.gold()); star.scale.setScalar(0.42); star.position.set(0, 1.12, 0);
    g.add(cup, h1, h2, base1, base2, plate, star);
    return g;
  },
  // Bloque de podio (oro, plata o bronce).
  podium(w, h, d, mat) {
    const grp = new THREE.Group();
    const m = mesh(new RoundedBoxGeometry(w, h, d, 4, 0.08), mat);
    m.position.y = h / 2;
    grp.add(m);
    return grp;
  },
  // Medalla (moneda grande) con el color que pidas en la cara.
  // gradient: colores de la cara de esquina a esquina (ej. los de TikTok).
  medal(faceColor = 0x25f4ee, gradient = null) {
    const g = new THREE.Group();
    const rim = mesh(geo('mdRim', () => new THREE.TorusGeometry(1, 0.13, 20, 64)), M.gold());
    const disc = mesh(geo('mdDisc', () => new THREE.CylinderGeometry(1, 1, 0.16, 64)), M.goldDark()); disc.rotation.x = Math.PI / 2;
    let faceMat = M.plastic(faceColor);
    if (gradient) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 256, 256);
      gradient.forEach((col, i) => gr.addColorStop(i / (gradient.length - 1), col));
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      faceMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0, envMapIntensity: 0.12, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 });
    }
    const face = mesh(geo('mdFace', () => new THREE.CylinderGeometry(0.86, 0.86, 0.2, 64)), faceMat); face.rotation.x = Math.PI / 2;
    g.add(rim, disc, face);
    g.userData.face = face;
    return g;
  },
  // Frasco de vidrio sin tapa.
  jar(radius = 1, height = 2.4) {
    const g = new THREE.Group();
    const wall = mesh(new THREE.CylinderGeometry(radius, radius * 0.96, height, 48, 1, true), M.glass());
    wall.position.y = height / 2;
    const bottom = mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 0.08, 48), M.glass());
    bottom.position.y = 0.04;
    const rim = mesh(new THREE.TorusGeometry(radius, 0.06, 12, 48), M.glass()); rim.rotation.x = Math.PI / 2; rim.position.y = height;
    const neck = mesh(new THREE.TorusGeometry(radius * 1.02, 0.08, 14, 48), M.gold()); neck.rotation.x = Math.PI / 2; neck.position.y = height - 0.22;
    g.add(bottom, wall, rim, neck);
    return g;
  },
  // Sombra suave en el piso.
  shadow(size = 1) {
    const m = mesh(geo('shadow', () => new THREE.PlaneGeometry(1, 1)), M.shadow().clone());
    m.rotation.x = -Math.PI / 2;
    m.scale.set(size, size, 1);
    m.renderOrder = -1;
    return m;
  },
  glow(color = 0xffd36b, size = 1) {
    const s = new THREE.Sprite(M.glow(color).clone());
    s.scale.setScalar(size);
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// Física sencilla para cosas que salen volando y caen (monedas, gemas, corazones, confeti).
// ---------------------------------------------------------------------------------------------
export class Bits {
  constructor(stage, { gravity = -22, floor = -Infinity, bounce = 0.38, life = 3.2 } = {}) {
    this.stage = stage; this.gravity = gravity; this.floor = floor; this.bounce = bounce; this.life = life;
    this.list = [];
    this.group = new THREE.Group();
    stage.scene.add(this.group);
  }
  add(obj, { p, v, spin = new THREE.Vector3(), scale = 1, life = this.life, delay = 0, drag = 0.3, flutter = 0 }) {
    obj.position.copy(p);
    obj.scale.setScalar(scale);
    obj.visible = delay <= 0;
    obj.rotation.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3));
    this.group.add(obj);
    this.list.push({ obj, v: v.clone(), spin, scale, life, age: -delay, drag, flutter, rested: false });
  }
  // Corre hasta que no quede nada (regresa la promesa de la animación).
  run() {
    return this.stage.animate((dt) => {
      for (const b of this.list) {
        b.age += dt;
        if (b.age < 0) continue;
        b.obj.visible = true;
        b.v.y += this.gravity * dt;
        if (b.flutter) { b.v.x += Math.sin(b.age * 7 + b.scale * 13) * b.flutter * dt; b.v.multiplyScalar(1 - 1.6 * dt); }
        else b.v.multiplyScalar(1 - b.drag * dt);
        b.obj.position.addScaledVector(b.v, dt);
        if (b.obj.position.y < this.floor) {
          b.obj.position.y = this.floor;
          if (Math.abs(b.v.y) > 1.2) { b.v.y = -b.v.y * this.bounce; b.v.x *= 0.7; b.v.z *= 0.7; b.spin.multiplyScalar(0.6); }
          else { b.v.set(0, 0, 0); b.spin.multiplyScalar(0.9); }
        }
        b.obj.rotation.x += b.spin.x * dt; b.obj.rotation.y += b.spin.y * dt; b.obj.rotation.z += b.spin.z * dt;
        // al final se encoge y desaparece
        const out = b.age - (b.life - 0.45);
        if (out > 0) b.obj.scale.setScalar(b.scale * Math.max(0, 1 - out / 0.45));
      }
      const alive = this.list.filter((b) => b.age < b.life);
      for (const b of this.list) if (b.age >= b.life) this.stage.drop(b.obj);
      this.list = alive;
      if (!alive.length) { this.stage.drop(this.group); return false; }
      return true;
    });
  }
}

// Colores por rareza: celeste, rosa, dorado, morado.
export const TIER_GEMS = [0x4fd8ff, 0xff4fa3, 0xffc23d, 0xb56bff];
export const TIER_HEX = ['#4fd8ff', '#ff4fa3', '#ffc23d', '#b56bff'];

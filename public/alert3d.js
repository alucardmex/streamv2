// StreamV2 — efectos 3D de las alertas, estilo battle royale:
//   Airdrop: una caja de suministros baja en paracaídas con humo rojo, aterriza, se abre y suelta el botín.
//   Granada: una granada entra rodando, explota (fuego, humo y chispas) y la foto sale de la explosión.
//   Botín:   cae botín por toda la pantalla (latas, botiquines, balas, gemas, monedas, sartén dorada).
// Se dibujan en una capa encima de la alerta, solo mientras dura el efecto.
import { Stage3D, B, M, Bits, THREE, ease, rnd, clamp, hasWebGL, TIER_GEMS } from './kit3d.js';
import * as T from './tac3d.js';

export const ok = hasWebGL();
let st = null;
function stage() {
  if (st) return st;
  const c = document.createElement('canvas');
  c.className = 'a3d';
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:20';
  document.body.appendChild(c);
  st = new Stage3D(c, { fov: 30, z: 18, shadows: true });
  return st;
}
// Prepara las piezas antes de la primera alerta (para que la primera no tarde).
export async function warm() {
  if (!ok) return;
  await T.ready();
  const s = stage();
  const fx = new T.Fx(s);
  fx.add({ p: new THREE.Vector3(0, 0, -50), life: 0.05 });
  fx.add({ p: new THREE.Vector3(0, 0, -50), life: 0.05, add: true });
  const g = new THREE.Group(); g.position.z = -60;
  const crate = T.supplyCrate(); crate.position.x = -3; g.add(crate, T.parachute(), T.grenade(), T.energyCan(), T.medkit(), T.cartridge(), T.pan(true), B.coin(), B.gem(), B.heart(), B.star());
  const catcher = T.shadowCatcher(4); catcher.position.z = -60; g.add(catcher);
  s.scene.add(g);
  s.renderer.compile(s.scene, s.camera);
  s.render();
  s.scene.remove(g);
  fx.clear();
  s.render();
}

const CAN = ['naranja', 'verde', 'azul'];
// Lo que sale: botín de juego. Regalos: latas, botiquines, balas, gemas y monedas (y sartén dorada en los grandes).
function loot(type, tier, i) {
  if (type === 'follow' || type === 'goal') return i % 3 ? [B.heart(i % 2 ? 0xff3b6b : 0xff7aa8), 0.24] : [T.medkit(), 0.3];
  if (type === 'share') return i % 2 ? [T.energyCan(CAN[i % 3]), 0.3] : [B.star(M.gold()), 0.24];
  if (type === 'sub') return i % 4 === 0 ? [T.pan(true), 0.22] : i % 2 ? [B.star(M.gold()), 0.24] : [B.coin(), 0.24];
  if (type === 'join') return [T.energyCan(CAN[i % 3]), 0.28];
  const r = i % 7;
  if (r === 0) return [T.energyCan(CAN[i % 3]), 0.3];
  if (r === 1) return [T.medkit(), 0.3];
  if (r === 2 || r === 3) return [T.cartridge(), 0.34];
  if (r === 4) return [B.gem(TIER_GEMS[tier]), 0.22];
  if (r === 5 && tier >= 2 && i % 14 === 5) return [T.pan(true), 0.24];
  return [B.coin(), 0.24];
}
// Centro y tamaño de la foto de la alerta, en el mundo 3D.
function anchor(el) {
  const s = stage();
  const core = el.querySelector('.bt-core') || el;
  el.classList.add('a3d-measure'); // se mide sin las animaciones de entrada
  const r = core.getBoundingClientRect();
  el.classList.remove('a3d-measure');
  const p = s.screenToWorld(r.left + r.width / 2, r.top + r.height / 2, 0);
  const size = r.width * s.unitsPerPx(0);
  return { p, size: size || 3 };
}
const COUNT = [12, 20, 32, 48];

export async function play(ef, { el, tier = 0, type = 'gift', calm = false }) {
  if (!ok || !el) return;
  await T.ready();
  const s = stage();
  s.resize();
  const { p, size } = anchor(el);
  const n = Math.round(COUNT[tier] * (calm ? 0.5 : 1));
  if (ef === 'airdrop') return airdrop(s, p, size, n, tier, type);
  if (ef === 'granada') return granada(s, p, size, n, tier, type, el);
  if (ef === 'botin3d') return lootRain(s, n, tier, type);
}

// Sacudida de cámara (golpe al aterrizar o explosión).
function shake(s, ms, amt) {
  const c0 = s.camera.position.clone();
  return s.tween(ms, (e, k) => {
    const a = amt * (1 - k);
    s.camera.position.set(c0.x + rnd(-a, a), c0.y + rnd(-a, a), c0.z);
  }, ease.linear).then(() => s.camera.position.copy(c0));
}
// Materiales propios (para poder desvanecer esta pieza sin tocar las demás).
function ownMaterials(obj) {
  const list = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.transparent = true; list.push(m); });
  });
  return list;
}
function burstLoot(s, from, size, n, tier, type, { up = [9, 15], side = 0.6, gravity = -20, fan = false } = {}) {
  const bits = new Bits(s, { gravity, life: 2.8 });
  for (let i = 0; i < n; i++) {
    const [obj, sc] = loot(type, tier, i);
    const a = rnd(-Math.PI, Math.PI);
    const sp = rnd(4, 9) * (0.8 + tier * 0.12);
    bits.add(obj, {
      p: from.clone().add(new THREE.Vector3(rnd(-0.25, 0.25) * size, 0, rnd(-0.2, 0.2) * size)),
      v: fan ? new THREE.Vector3((i % 2 ? 1 : -1) * rnd(4, 10), rnd(up[0], up[1]), rnd(0.5, 3)).multiplyScalar(size / 3)
        : new THREE.Vector3(Math.cos(a) * sp * side, rnd(up[0], up[1]), Math.abs(Math.sin(a)) * rnd(1, 5)),
      spin: new THREE.Vector3(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)),
      scale: size * sc * rnd(0.85, 1.15), delay: (i / n) * (fan ? 0.22 : 0.4), life: rnd(2.1, 2.9),
    });
  }
  return bits.run();
}

// ---- Airdrop ----------------------------------------------------------------------------------
async function airdrop(s, p, size, n, tier, type) {
  const fx = new T.Fx(s);
  const crate = T.supplyCrate();
  const { W, H, walls, lid, beacon, flareTip } = crate.userData;
  const HANG = 0.6;
  const k = (size * 1.08) / W;
  const groundY = p.y - size * 0.6;
  const rig = new THREE.Group();
  const chute = T.parachute(1.35, 1.45);
  crate.position.y = -(HANG + H);
  // tirantes de la tapa al punto donde se juntan las cuerdas
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) chute.userData.lines.add(T.rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(x * W * 0.42, -HANG, z * W * 0.42), 0.012, chute.userData.lineM));
  rig.add(crate, chute);
  rig.scale.setScalar(k);
  const restY = groundY + (HANG + H) * k;
  // viene de lejos (atrás y arriba) hacia la foto: así se alcanza a ver el paracaídas
  const Z0 = -34;
  const topFar = (s.camera.position.z - Z0) * Math.tan(THREE.MathUtils.degToRad(s.camera.fov / 2));
  const startY = topFar - 2.3 * k;
  const x0 = p.x + size * 1.6;
  rig.position.set(x0, startY, Z0);
  rig.rotation.y = 0.55;
  s.scene.add(rig);
  // piso invisible que recibe la sombra
  const catcher = T.shadowCatcher(size * 12, 0.42); catcher.position.set(p.x, groundY + 0.005, 0);
  s.scene.add(catcher);
  s.shadowBox(new THREE.Vector3(p.x, groundY, 0), Math.max(size * 3.2, 6));
  // humo rojo de la bengala desde que viene bajando
  let smoking = true;
  const wp = new THREE.Vector3();
  T.flareSmoke(fx, () => flareTip.getWorldPosition(wp), { sc: k * 0.55, rate: 30, on: () => smoking, wind: 0.5 });
  // baja meciéndose
  const DESC = 1250;
  await s.tween(DESC, (e, kk) => {
    rig.position.y = startY + (restY - startY) * e;
    rig.position.x = x0 + (p.x - x0) * e;
    rig.position.z = Z0 + (0.6 - Z0) * e;
    rig.rotation.z = Math.sin(kk * 9) * 0.11 * (1 - e);
    rig.rotation.y = 0.55 - 0.3 * e;
    beacon.material.emissiveIntensity = Math.sin(kk * 40) > 0 ? 3 : 0.15;
  }, (t) => 1 - (1 - t) ** 2);
  // aterriza: golpe, polvo y el paracaídas se suelta
  rig.rotation.z = 0;
  shake(s, 260, size * 0.03);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    fx.add({ p: new THREE.Vector3(p.x + Math.cos(a) * size * 0.45, groundY + size * 0.06, Math.sin(a) * size * 0.3), v: new THREE.Vector3(Math.cos(a) * size * 1.6, size * 0.15, Math.sin(a) * size * 0.9),
      size: size * 0.25, size2: size * 0.75, life: rnd(0.9, 1.4), c0: 0xa89276, c1: 0x857462, alpha: 0.6, drag: 3 });
  }
  s.tween(200, (e, kk) => { const w = Math.sin(kk * Math.PI); crate.scale.set(1 + w * 0.05, 1 - w * 0.08, 1 + w * 0.05); }, ease.linear).then(() => crate.scale.set(1, 1, 1));
  const canopy = chute.userData.canopy;
  const c0 = chute.position.clone();
  s.tween(1000, (e) => {
    chute.userData.lineM.opacity = Math.max(0, 1 - e * 5);
    chute.position.set(c0.x + e * 2.4, c0.y + e * 0.6, c0.z - e * 0.8);
    chute.rotation.z = -e * 0.9;
    canopy.scale.set(1 + e * 0.15, 1 - e * 0.6, 1 + e * 0.1);
    canopy.material.opacity = 1 - e;
  }, ease.out).then(() => s.drop(chute));
  await s.wait(180);
  // se abre: la tapa sale volando y las paredes caen hacia afuera; sale el botín con luz
  const mats = ownMaterials(crate);
  const glow = B.glow(0xffd36b, 0.1);
  const mid = new THREE.Vector3(p.x, groundY + size * 0.5, 0.6);
  glow.position.copy(mid); s.scene.add(glow);
  s.flashLight.color.set(0xffc86b); s.flashLight.distance = size * 8;
  s.flashLight.position.copy(mid).add(new THREE.Vector3(0, size * 0.3, size * 0.6));
  const flying = burstLoot(s, new THREE.Vector3(p.x, groundY + size * 0.55, 0.8), size, Math.round(n * 0.8), tier, type, { up: [5, 11], fan: true });
  const l0 = lid.position.clone();
  s.tween(900, (e) => {
    lid.position.set(l0.x - e * 0.5, l0.y + e * 2.6, l0.z - e * 1.6);
    lid.rotation.set(-e * 1.4, e * 0.6, e * 0.8);
  }, ease.out);
  await s.tween(420, (e) => {
    walls.forEach((w, i) => { w.rotation.x = e * (i === 0 ? 1.5 : 1.55); });
    glow.scale.setScalar(0.1 + e * size * 1.8);
    glow.material.opacity = 0.8;
    s.flashLight.intensity = 50 * e * size;
  }, ease.bounce);
  await s.wait(120);
  // la caja se desvanece (queda el humo un ratito) y se ve bien la foto
  await s.tween(550, (e) => {
    mats.forEach((m) => { m.opacity = 1 - e; });
    catcher.material.opacity = 0.42 * (1 - e);
    glow.material.opacity = 0.8 * (1 - e);
    s.flashLight.intensity = 50 * size * (1 - e);
  }, ease.in);
  s.flashLight.intensity = 0;
  s.drop(rig); s.drop(glow); s.drop(catcher);
  mats.forEach((m) => m.dispose());
  await s.wait(900);
  smoking = false;
  await flying;
  await fx.done();
  s.render();
}

// ---- Granada ----------------------------------------------------------------------------------
async function granada(s, p, size, n, tier, type, el) {
  const fx = new T.Fx(s);
  const gr = T.grenade();
  const k = size * 0.42;
  gr.scale.setScalar(k);
  const groundY = p.y - size * 0.6;
  const restY = groundY + 0.48 * k;
  const left = s.screenToWorld(0, 0, 0).x;
  const A = new THREE.Vector3(left - k * 2, groundY + size * 0.9, 1.2);
  const P1 = new THREE.Vector3(p.x - size * 0.62, restY, 1);
  const P2 = new THREE.Vector3(p.x - size * 0.12, restY, 0.9);
  const P3 = new THREE.Vector3(p.x + size * 0.05, restY, 0.85);
  gr.position.copy(A);
  s.scene.add(gr);
  const catcher = T.shadowCatcher(size * 10, 0.4); catcher.position.set(p.x, groundY + 0.005, 0);
  s.scene.add(catcher);
  s.shadowBox(new THREE.Vector3(p.x, groundY, 0), Math.max(size * 2.6, 5));
  // la palanca sale volando apenas la avientan
  const bits = new Bits(s, { gravity: -18, life: 1.4 });
  const spoon = gr.userData.spoon;
  setTimeout(() => {
    const wp = spoon.getWorldPosition(new THREE.Vector3());
    spoon.removeFromParent();
    bits.add(spoon, { p: wp, v: new THREE.Vector3(-1.5, 5, 1.5).multiplyScalar(size * 0.4), spin: new THREE.Vector3(14, 4, 9), scale: k, life: 1.3 });
    bits.run();
  }, 90);
  // chispas y humito de la mecha
  let fuse = true;
  const fp = new THREE.Vector3();
  let acc = 0;
  fx.emit((dt) => {
    if (!fuse) return false;
    acc += dt * 40;
    while (acc >= 1) {
      acc -= 1;
      gr.localToWorld(fp.set(0, 0.72, 0));
      if (Math.random() < 0.6) fx.add({ p: fp.clone(), v: new THREE.Vector3(rnd(-1, 1), rnd(0.5, 2.5), rnd(-1, 1)).multiplyScalar(size * 0.5), size: size * 0.05, size2: size * 0.02, life: 0.3, c0: 0xfff2a0, c1: 0xff6a10, alpha: 1, add: true, grav: -size * 3, stretch: 0.15 / size, fadeIn: 0.02 });
      else fx.add({ p: fp.clone(), v: new THREE.Vector3(0, size * 0.4, 0), size: size * 0.06, size2: size * 0.3, life: 0.9, c0: 0x9a9a96, c1: 0x6a6a66, alpha: 0.4, drag: 1 });
    }
    return true;
  });
  const arc = (a, b, h, ms, spinZ) => s.tween(ms, (e, kk) => {
    gr.position.lerpVectors(a, b, kk);
    gr.position.y += 4 * h * kk * (1 - kk);
    gr.rotation.z -= spinZ * 0.016;
    gr.rotation.x += spinZ * 0.006;
  }, ease.linear);
  await arc(A, P1, size * 1.1, 520, 14);
  shake(s, 120, size * 0.01);
  await arc(P1, P2, size * 0.3, 230, 9);
  await s.tween(220, (e) => { gr.position.lerpVectors(P2, P3, e); gr.rotation.z -= 0.05 * (1 - e); }, ease.out);
  // un instante quieta… y explota
  await s.tween(170, (e, kk) => { gr.rotation.y = Math.sin(kk * 30) * 0.06; }, ease.linear);
  fuse = false;
  const center = new THREE.Vector3(p.x, groundY + size * 0.4, 0.9);
  s.drop(gr); s.drop(catcher);
  el.classList.add('tac-boom');
  T.explode(fx, s, center, size * 0.72, { ground: groundY });
  shake(s, 420, size * 0.05);
  // escombros y botín
  const deb = new Bits(s, { gravity: -26, life: 1.8, floor: groundY, bounce: 0.3 });
  const rock = new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), rock);
    deb.add(m, { p: center.clone(), v: new THREE.Vector3(rnd(-1, 1) * 9, rnd(4, 12), rnd(-0.5, 1) * 5).multiplyScalar(size * 0.3), spin: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), scale: size * rnd(0.03, 0.07), life: rnd(1.2, 1.8) });
  }
  const flying = burstLoot(s, center, size, Math.round(n * 0.8), tier, type, { up: [6, 12], fan: true });
  await deb.run();
  rock.dispose();
  await flying;
  await fx.done();
  s.render();
}

// ---- Lluvia de botín --------------------------------------------------------------------------
async function lootRain(s, n, tier, type) {
  const top = s.screenToWorld(0, 0, 0).y;
  const bottom = s.screenToWorld(0, s.h, 0).y;
  const left = s.screenToWorld(0, 0, 0).x;
  const Wd = -left * 2;
  const unit = s.unitsPerPx(0) * Math.min(s.w, s.h);
  const bits = new Bits(s, { gravity: -16, floor: bottom + unit * 0.035, bounce: 0.32, life: 4.4 });
  const count = Math.round(n * 1.4);
  for (let i = 0; i < count; i++) {
    const [obj, sc] = loot(type, tier, i);
    bits.add(obj, {
      p: new THREE.Vector3(left + rnd(0.04, 0.96) * Wd, top + rnd(1, 4), rnd(-2, 3)),
      v: new THREE.Vector3(rnd(-1, 1), rnd(-6, -2), 0),
      spin: new THREE.Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)),
      scale: unit * sc * rnd(0.26, 0.36), delay: rnd(0, 1.6), life: rnd(3.6, 4.6),
    });
  }
  await bits.run();
  s.render();
}

// StreamV2 — efectos 3D de las alertas (diseño Botín): Cofre 3D, Regalo 3D y Lluvia 3D.
// Se dibujan en una capa encima de la alerta, solo mientras dura el efecto.
import { Stage3D, B, M, Bits, THREE, ease, rnd, clamp, hasWebGL, TIER_GEMS } from './kit3d.js';

export const ok = hasWebGL();
let st = null;
function stage() {
  if (st) return st;
  const c = document.createElement('canvas');
  c.className = 'a3d';
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:20';
  document.body.appendChild(c);
  st = new Stage3D(c, { fov: 30, z: 18 });
  return st;
}
// Prepara la escena antes de la primera alerta (para que no tarde la primera vez).
export function warm() { if (ok) { stage().render(); [B.coin(), B.gem(), B.heart(), B.star(), B.chest(), B.giftBox()].forEach((o) => { st.scene.add(o); st.render(); st.scene.remove(o); }); } }

// Lo que sale volando según la alerta: diamantes y monedas en regalos, corazones en seguidores…
function piece(type, tier, i) {
  if (type === 'follow' || type === 'goal') return i % 4 === 3 ? B.gem(0xff4fa3) : B.heart(i % 3 ? 0xff3b6b : 0xff7aa8);
  if (type === 'share') return i % 3 ? B.star(M.gold()) : B.gem(0x4fd8ff);
  if (type === 'sub') return i % 2 ? B.star(M.gold()) : B.coin();
  if (type === 'join') return B.star(M.gold());
  // regalos, cofres y kicks: monedas y gemas del color de la rareza
  if (i % 5 < 2) return B.coin();
  return B.gem(i % 7 === 0 ? TIER_GEMS[Math.max(0, tier - 1)] : TIER_GEMS[tier]);
}
// Centro y tamaño de la foto de la alerta, en el mundo 3D.
function anchor(el) {
  const s = stage();
  const core = el.querySelector('.bt-core') || el;
  // se mide sin las animaciones de entrada (al empezar la foto todavía está chiquita o movida)
  el.classList.add('a3d-measure');
  const r = core.getBoundingClientRect();
  el.classList.remove('a3d-measure');
  const p = s.screenToWorld(r.left + r.width / 2, r.top + r.height / 2, 0);
  const size = r.width * s.unitsPerPx(0);
  return { p, size: size || 3, s };
}
const COUNT = [14, 24, 40, 64];

export async function play(ef, { el, tier = 0, type = 'gift', calm = false }) {
  if (!ok || !el) return;
  const s = stage();
  s.resize();
  const { p, size } = anchor(el);
  const n = Math.round(COUNT[tier] * (calm ? 0.5 : 1));
  const bottom = s.screenToWorld(0, s.h, 0).y;
  if (ef === 'cofre3d') return chest(s, p, size, n, tier, type);
  if (ef === 'regalo3d') return gift(s, p, size, n, tier, type);
  if (ef === 'lluvia3d') return rain(s, n, tier, type, bottom);
}

// ---- Cofre 3D: cae, tiembla, se abre con luz y escupe monedas y gemas; la foto sale de adentro.
async function chest(s, p, size, n, tier, type) {
  const box = B.chest();
  const k = size * 0.72;
  box.scale.setScalar(k);
  const base = p.clone().add(new THREE.Vector3(0, -size * 1.02, 0.6)); // debajo de la foto: la foto sale de adentro
  box.position.copy(base);
  box.rotation.set(0.32, -0.22, 0);
  const shadow = B.shadow(1.9);
  box.add(shadow); shadow.position.y = 0.01;
  s.scene.add(box);
  const lid = box.userData.lid, inner = box.userData.inner;
  const glow = B.glow(0xffd36b, 0.1);
  glow.position.copy(base).add(new THREE.Vector3(0, k * 0.95, 0));
  s.scene.add(glow);
  s.flashLight.position.copy(base).add(new THREE.Vector3(0, k * 1.2, k * 0.8));
  // cae desde arriba con rebote
  await s.tween(480, (e) => { box.position.y = base.y + (1 - e) * 12; }, ease.bounce);
  // tiembla
  await s.tween(420, (e, kk) => { box.rotation.z = Math.sin(kk * Math.PI * 6) * 0.07 * (1 - kk); box.scale.set(k * (1 + 0.05 * Math.sin(kk * Math.PI * 6)), k * (1 - 0.05 * Math.sin(kk * Math.PI * 6)), k); });
  // se abre: luz dorada y salen las cosas
  const bits = new Bits(s, { gravity: -20, life: 2.8 });
  for (let i = 0; i < n; i++) {
    const a = rnd(-Math.PI, Math.PI);
    const sp = rnd(4, 9) * (0.8 + tier * 0.12);
    bits.add(piece(type, tier, i), {
      p: base.clone().add(new THREE.Vector3(rnd(-0.4, 0.4) * k, k * 0.9, 0)),
      v: new THREE.Vector3(Math.cos(a) * sp * 0.55, rnd(9, 15), Math.abs(Math.sin(a)) * rnd(1, 5)),
      spin: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)),
      scale: size * rnd(0.16, 0.26), delay: (i / n) * 0.45, life: rnd(2.2, 3),
    });
  }
  const flying = bits.run();
  await s.tween(380, (e) => {
    lid.rotation.x = -1.95 * e;
    inner.material.opacity = 0.9 * e;
    glow.scale.setScalar(0.1 + e * size * 1.5);
    glow.material.opacity = 0.75;
    s.flashLight.intensity = 60 * e;
  }, ease.back);
  // la luz se va apagando y el cofre se hunde (para que se vea bien la foto)
  await s.wait(260);
  await s.tween(520, (e) => {
    s.flashLight.intensity = 60 * (1 - e);
    glow.material.opacity = 1 - e;
    box.position.y = base.y - e * size * 1.4;
    box.scale.setScalar(k * (1 - e * 0.5));
  }, ease.in);
  s.drop(box); s.drop(glow); s.flashLight.intensity = 0;
  await flying;
  s.render();
}

// ---- Regalo 3D: una caja cae, se mueve, la tapa sale volando hacia la cámara y salen listones.
async function gift(s, p, size, n, tier, type) {
  const COLORS = [[0x2f7bff, 0xffffff], [0xff3b8d, 0xffd23f], [0xe8273d, 0xffd23f], [0x8b3dff, 0xffc23d]];
  const [c1, c2] = COLORS[tier];
  const box = B.giftBox(c1, c2);
  const k = size * 0.9;
  box.scale.setScalar(k);
  const base = p.clone().add(new THREE.Vector3(0, -size * 0.98, 0.4));
  box.position.copy(base);
  box.rotation.set(0.3, 0.6, 0);
  const shadow = B.shadow(1.8); box.add(shadow); shadow.position.y = 0.01;
  s.scene.add(box);
  const lid = box.userData.lid;
  await s.tween(460, (e) => { box.position.y = base.y + (1 - e) * 12; box.rotation.y = 0.6 + (1 - e) * 1.2; }, ease.bounce);
  await s.tween(380, (e, kk) => { const w = Math.sin(kk * Math.PI * 5) * (1 - kk); box.rotation.z = w * 0.12; box.scale.set(k * (1 - w * 0.05), k * (1 + w * 0.06), k); });
  // confeti de listones y algunas gemas
  const bits = new Bits(s, { gravity: -14, life: 3 });
  const RIB = [0xff3b6b, 0xffd23f, 0x25f4ee, 0x8b6bff, 0xffffff, 0x2ee66b];
  for (let i = 0; i < n; i++) {
    const isRib = i % 3 !== 0;
    const a = rnd(0, Math.PI);
    bits.add(isRib ? B.ribbon(RIB[i % RIB.length]) : piece(type, tier, i), {
      p: base.clone().add(new THREE.Vector3(rnd(-0.3, 0.3) * k, k * 0.9, 0)),
      v: new THREE.Vector3(Math.cos(a) * rnd(3, 8), rnd(8, 14), rnd(0, 5)),
      spin: new THREE.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)),
      scale: size * (isRib ? rnd(0.5, 0.8) : rnd(0.16, 0.24)), delay: (i / n) * 0.3, life: rnd(2.2, 3.2), flutter: isRib ? 14 : 0,
    });
  }
  const flying = bits.run();
  const l0 = lid.position.clone();
  s.tween(900, (e) => {
    lid.position.set(l0.x - e * 0.6, l0.y + e * 2.4, l0.z + e * 3.5);
    lid.rotation.set(-e * 1.6, e * 0.8, e * 0.9);
  }, ease.out);
  await s.wait(320);
  await s.tween(520, (e) => { box.position.y = base.y - e * size * 1.3; box.scale.setScalar(k * (1 - e * 0.6)); }, ease.in);
  s.drop(box);
  await flying;
  s.render();
}

// ---- Lluvia 3D: monedas y gemas (o corazones, estrellas…) que caen y rebotan en la parte de abajo.
async function rain(s, n, tier, type, bottom) {
  const top = s.screenToWorld(0, 0, 0).y;
  const left = s.screenToWorld(0, 0, 0).x;
  const W = -left * 2;
  const unit = s.unitsPerPx(0) * Math.min(s.w, s.h);
  const bits = new Bits(s, { gravity: -16, floor: bottom + unit * 0.03, bounce: 0.35, life: 4.2 });
  const count = Math.round(n * 1.5);
  for (let i = 0; i < count; i++) {
    bits.add(piece(type, tier, i), {
      p: new THREE.Vector3(left + rnd(0.04, 0.96) * W, top + rnd(1, 4), rnd(-2, 3)),
      v: new THREE.Vector3(rnd(-1, 1), rnd(-6, -2), 0),
      spin: new THREE.Vector3(rnd(-7, 7), rnd(-7, 7), rnd(-7, 7)),
      scale: unit * rnd(0.05, 0.085), delay: rnd(0, 1.6), life: rnd(3.6, 4.6),
    });
  }
  await bits.run();
  s.render();
}

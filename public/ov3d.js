// StreamV2 — estilos 3D de los overlays que ya existían: Podio 3D (Top taps / Top regalos),
// Trofeo 3D (Regalo más caro) y Medalla 3D (Seguidores). La escena se queda quieta y solo se mueve
// cuando pasa algo (alguien sube, llega un récord, alguien te sigue).
import { Stage3D, B, M, Bits, THREE, ease, rnd, TIER_GEMS } from './kit3d.js';

// ---------------------------------------------------------------------------------------------
// Podio 3D: tres bloques (oro al centro, plata a la izquierda, bronce a la derecha).
// ---------------------------------------------------------------------------------------------
export function podium(canvas, { icon = 'heart' } = {}) {
  const s = new Stage3D(canvas, { fov: 26, z: 11 });
  s.camera.position.set(0, 3.2, 11);
  s.camera.lookAt(0, 1.95, 0);
  const H = [1.75, 1.2, 0.85];
  const X = [0, -2.05, 2.05];
  const MATS = [M.gold(), M.silver(), M.bronze()];
  const blocks = H.map((h, i) => {
    const b = B.podium(1.9, h, 1.5, MATS[i]);
    b.position.x = X[i];
    const sh = B.shadow(2.6); sh.position.y = 0.002; b.add(sh);
    s.scene.add(b);
    return b;
  });
  // piso suave para que no floten
  const floor = B.shadow(8); floor.scale.set(8, 3, 1); floor.material.opacity = 0.35; s.scene.add(floor);
  s.render();
  // Dónde va cada cosa en la pantalla (en pixeles del canvas).
  const spots = () => blocks.map((b, i) => ({
    top: s.worldToScreen(new THREE.Vector3(X[i], H[i] * b.scale.y, 0.2)),
    face: s.worldToScreen(new THREE.Vector3(X[i], (H[i] * b.scale.y) / 2, 0.76)),
  }));
  // Alguien de ese lugar subió: su bloque brinca y salen corazones o diamantes.
  async function bump(pos, big = false) {
    const b = blocks[pos];
    if (!b) return;
    const bits = new Bits(s, { gravity: -14, life: 1.8 });
    const n = big ? 14 : 6;
    for (let i = 0; i < n; i++) {
      const o = icon === 'heart' ? B.heart(i % 2 ? 0xff3b6b : 0xff7aa8) : i % 3 ? B.gem(TIER_GEMS[i % 4]) : B.coin();
      bits.add(o, { p: new THREE.Vector3(X[pos] + rnd(-0.5, 0.5), H[pos] + 0.4, rnd(0, 0.6)), v: new THREE.Vector3(rnd(-2.5, 2.5), rnd(5, 8), rnd(0, 2.5)),
        spin: new THREE.Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)), scale: rnd(0.26, 0.38), life: rnd(1.2, 1.8) });
    }
    const fly = bits.run();
    await s.tween(520, (e, k) => { const w = Math.sin(k * Math.PI) * (1 - k * 0.4); b.scale.set(1 + w * 0.05, 1 + w * 0.12, 1 + w * 0.05); }, ease.linear);
    b.scale.set(1, 1, 1);
    await fly;
    s.render();
  }
  return { stage: s, spots, bump, resize: () => { s.resize(); s.render(); } };
}

// ---------------------------------------------------------------------------------------------
// Trofeo 3D: la copa dorada; la foto de quien mandó el regalo va al frente de la copa.
// ---------------------------------------------------------------------------------------------
export function trophy(canvas) {
  const s = new Stage3D(canvas, { fov: 26, z: 10 });
  s.camera.position.set(0, 0.6, 10);
  s.camera.lookAt(0, 0.25, 0);
  const t = B.trophy();
  t.scale.setScalar(1.55);
  t.position.y = 0.1;
  const sh = B.shadow(2.4); sh.position.y = -0.98; t.add(sh);
  s.scene.add(t);
  s.render();
  const photoAt = () => s.worldToScreen(new THREE.Vector3(0, 0.1 + 0.38 * 1.55, 1));
  const plateAt = () => s.worldToScreen(new THREE.Vector3(0, 0.1 - 0.84 * 1.55, 0.7));
  // Nuevo récord: el trofeo cae, brilla y salen monedas y gemas.
  async function record(tier = 2) {
    const bits = new Bits(s, { gravity: -16, life: 2.2 });
    const n = [10, 16, 24, 34][tier] || 16;
    for (let i = 0; i < n; i++) {
      bits.add(i % 3 ? B.coin() : B.gem(TIER_GEMS[tier]), { p: new THREE.Vector3(rnd(-0.4, 0.4), 1.6, rnd(0, 0.5)), v: new THREE.Vector3(rnd(-4, 4), rnd(6, 11), rnd(0, 3)),
        spin: new THREE.Vector3(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)), scale: rnd(0.3, 0.45), delay: i * 0.02, life: rnd(1.5, 2.2) });
    }
    s.flashLight.position.set(0, 2, 3);
    const y0 = t.position.y;
    await s.tween(480, (e) => { t.position.y = y0 + (1 - e) * 7; }, ease.bounce);
    const fly = bits.run();
    await s.tween(900, (e, k) => { t.rotation.y = Math.sin(k * Math.PI * 2) * 0.35 * (1 - k); s.flashLight.intensity = 40 * Math.sin(k * Math.PI); }, ease.linear);
    t.rotation.y = 0; s.flashLight.intensity = 0;
    await fly;
    s.render();
  }
  return { stage: s, photoAt, plateAt, record, resize: () => { s.resize(); s.render(); } };
}

// ---------------------------------------------------------------------------------------------
// Medalla 3D (Seguidores): una medalla dorada con cara de color; da una vuelta cuando alguien te sigue.
// ---------------------------------------------------------------------------------------------
export function medal(canvas, { color = 0xfe2c55 } = {}) {
  const s = new Stage3D(canvas, { fov: 24, z: 7 });
  const m = B.medal(color, ['#25f4ee', '#3a5bff', '#fe2c55']);
  m.rotation.x = -0.12;
  s.scene.add(m);
  s.render();
  let busy = false;
  async function flip() {
    if (busy) return;
    busy = true;
    const bits = new Bits(s, { gravity: -9, life: 1.6 });
    for (let i = 0; i < 9; i++) {
      bits.add(B.heart(i % 2 ? 0xff3b6b : 0xff7aa8), { p: new THREE.Vector3(rnd(-0.6, 0.6), rnd(-0.4, 0.4), 0.6), v: new THREE.Vector3(rnd(-3, 3), rnd(3, 6), rnd(1, 3)),
        spin: new THREE.Vector3(0, rnd(-5, 5), rnd(-2, 2)), scale: rnd(0.28, 0.4), delay: 0.25 + i * 0.03, life: rnd(1.1, 1.6) });
    }
    const fly = bits.run();
    await s.tween(900, (e) => { m.rotation.y = e * Math.PI * 2; m.scale.setScalar(1 + Math.sin(e * Math.PI) * 0.12); }, ease.inOut);
    m.rotation.y = 0; m.scale.setScalar(1);
    await fly;
    s.render();
    busy = false;
  }
  return { stage: s, flip, resize: () => { s.resize(); s.render(); } };
}

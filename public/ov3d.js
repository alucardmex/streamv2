// StreamV2 — estilos 3D tácticos (battle royale) de los overlays que ya existían:
//   Podio 3D (Top taps / Top regalos): cajas militares de madera apiladas, 1 · 2 · 3 en esténcil.
//   Trofeo 3D (Regalo más caro): la sartén dorada clavada en una caja, con la foto en la sartén.
//   Medalla 3D (Seguidores): placas militares con cadena que se mecen cuando alguien te sigue.
// La escena se queda quieta y solo se mueve cuando pasa algo.
import { Stage3D, B, M, Bits, THREE, ease, rnd, TIER_GEMS } from './kit3d.js';
import * as T from './tac3d.js';

export { ready } from './tac3d.js';

// ---------------------------------------------------------------------------------------------
// Podio de cajas: oro al centro (dos cajas), plata a la izquierda, bronce a la derecha.
// ---------------------------------------------------------------------------------------------
export function podium(canvas, { icon = 'heart' } = {}) {
  const s = new Stage3D(canvas, { fov: 26, z: 11, shadows: true });
  s.camera.position.set(0, 3.2, 11);
  s.camera.lookAt(0, 1.95, 0);
  const H = [1.75, 1.2, 0.85];
  const X = [0, -2.08, 2.08];
  const stacks = [];
  // 1º: caja grande abajo y la del número arriba
  const g1 = new THREE.Group();
  const a = T.woodCrate(1.95, 0.95, 1.5, '', 'V2 · AMMO 7.62', 4); g1.add(a);
  const b = T.woodCrate(1.7, 0.8, 1.3, '1', '', 1); b.position.y = 0.95; b.rotation.y = 0.05; g1.add(b);
  g1.userData.top = b;
  // 2º y 3º: una caja cada uno
  const g2 = new THREE.Group(); const c2 = T.woodCrate(1.85, 1.2, 1.45, '2', '', 2); c2.rotation.y = 0.06; g2.add(c2); g2.userData.top = c2;
  const g3 = new THREE.Group(); const c3 = T.woodCrate(1.85, 0.85, 1.45, '3', '', 3); c3.rotation.y = -0.07; g3.add(c3); g3.userData.top = c3;
  [g1, g2, g3].forEach((g, i) => { g.position.x = X[i]; s.scene.add(g); stacks.push(g); });
  // detalles en el piso: lata, botiquín y balas
  const can = T.energyCan('naranja'); can.scale.setScalar(0.62); can.position.set(-3.05, 0.31, 0.95); can.rotation.y = 0.6; s.scene.add(can);
  const mk = T.medkit(); mk.scale.setScalar(0.62); mk.position.set(2.9, 0.22, 1.05); mk.rotation.set(-Math.PI / 2, 0, 0.5); s.scene.add(mk);
  for (let i = 0; i < 3; i++) { const r = T.cartridge(); r.scale.setScalar(0.42); r.position.set(-1.0 + i * 0.16, 0.05, 1.1 + i * 0.05); r.rotation.y = 0.4 + i * 0.5; s.scene.add(r); }
  const floor = T.shadowCatcher(14, 0.5); s.scene.add(floor);
  s.shadowBox(new THREE.Vector3(0, 1, 0), 4.5);
  s.render();
  const spots = () => stacks.map((g, i) => ({
    top: s.worldToScreen(new THREE.Vector3(X[i], H[i] * g.scale.y, 0.2)),
    face: s.worldToScreen(new THREE.Vector3(X[i], (H[i] * g.scale.y) / 2, 0.76)),
  }));
  // Alguien de ese lugar subió: su caja brinca y salen balas y corazones (o gemas).
  async function bump(pos, big = false) {
    const g = stacks[pos];
    if (!g) return;
    const top = g.userData.top, y0 = top.position.y;
    const bits = new Bits(s, { gravity: -16, life: 1.8, floor: 0.02, bounce: 0.3 });
    const n = big ? 14 : 6;
    for (let i = 0; i < n; i++) {
      const o = i % 3 === 0 ? T.cartridge() : icon === 'heart' ? B.heart(i % 2 ? 0xff3b6b : 0xff7aa8) : B.gem(TIER_GEMS[i % 4]);
      bits.add(o, { p: new THREE.Vector3(X[pos] + rnd(-0.5, 0.5), H[pos] + 0.3, rnd(0, 0.6)), v: new THREE.Vector3(rnd(-2.5, 2.5), rnd(5, 8), rnd(0, 2.5)),
        spin: new THREE.Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)), scale: i % 3 === 0 ? rnd(0.4, 0.5) : rnd(0.26, 0.36), life: rnd(1.2, 1.8) });
    }
    const fly = bits.run();
    await s.tween(520, (e, k) => { const w = Math.sin(k * Math.PI); top.position.y = y0 + w * 0.22 * (1 - k * 0.3); top.rotation.z = Math.sin(k * Math.PI * 2) * 0.05 * (1 - k); }, ease.linear);
    top.position.y = y0; top.rotation.z = 0;
    await fly;
    s.render();
  }
  return { stage: s, spots, bump, resize: () => { s.resize(); s.render(); } };
}

// ---------------------------------------------------------------------------------------------
// Sartén dorada clavada en una caja de madera; la foto va en el centro de la sartén.
// ---------------------------------------------------------------------------------------------
export function trophy(canvas) {
  const s = new Stage3D(canvas, { fov: 26, z: 10, shadows: true });
  s.camera.position.set(0, 0.9, 10);
  s.camera.lookAt(0, 0.35, 0);
  const crate = T.woodCrate(2.3, 0.85, 1.4, '', 'V2 · MVP', 5);
  crate.position.y = -1.75;
  s.scene.add(crate);
  // la sartén de frente, con el mango para abajo metido en la caja
  const holder = new THREE.Group();
  const pan = T.pan(false);
  pan.rotation.x = Math.PI / 2 - 0.5;
  const turn = new THREE.Group(); turn.add(pan); turn.rotation.z = -Math.PI / 2 + 0.55;
  holder.add(turn);
  holder.scale.setScalar(1.42);
  holder.position.set(-0.3, 0.42, 0);
  s.scene.add(holder);
  const floor = T.shadowCatcher(10, 0.5); floor.position.y = -1.75; s.scene.add(floor);
  s.shadowBox(new THREE.Vector3(0, -0.5, 0), 3.5);
  s.render();
  // centro del fondo de la sartén (y qué tan aplastado se ve el círculo por la inclinación)
  const photoAt = () => s.worldToScreen(pan.localToWorld(new THREE.Vector3(0, 0.05, 0)));
  const squash = Math.cos(0.5);
  const plateAt = () => s.worldToScreen(new THREE.Vector3(0, -1.32, 0.72));
  // Nuevo récord: la sartén cae y se clava, suena "clang" (chispas) y salen monedas y gemas.
  async function record(tier = 2) {
    const bits = new Bits(s, { gravity: -16, life: 2.2, floor: -1.74, bounce: 0.3 });
    const n = [10, 16, 24, 34][tier] || 16;
    for (let i = 0; i < n; i++) {
      bits.add(i % 3 ? B.coin() : B.gem(TIER_GEMS[tier]), { p: new THREE.Vector3(rnd(-0.4, 0.4), 0.8, rnd(0, 0.5)), v: new THREE.Vector3(rnd(-4, 4), rnd(6, 10), rnd(0, 3)),
        spin: new THREE.Vector3(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)), scale: rnd(0.3, 0.42), delay: 0.45 + i * 0.02, life: rnd(1.5, 2.2) });
    }
    const y0 = 0.42;
    await s.tween(460, (e) => { holder.position.y = y0 + (1 - e) * 7; }, ease.in);
    const fx = new T.Fx(s);
    for (let i = 0; i < 30; i++) {
      const d = new THREE.Vector3(rnd(-1, 1), rnd(0.2, 1), rnd(0, 1)).normalize();
      fx.add({ p: new THREE.Vector3(0, -0.9, 0.5), v: d.multiplyScalar(rnd(4, 9)), size: 0.07, size2: 0.03, life: rnd(0.4, 0.8), c0: 0xfff2b0, c1: 0xff8a20, alpha: 1, add: true, grav: -12, stretch: 0.06, fadeIn: 0.02 });
    }
    s.flashLight.color.set(0xffd36b); s.flashLight.position.set(0, 0.8, 3); s.flashLight.distance = 14;
    const fly = bits.run();
    await s.tween(900, (e, k) => { turn.rotation.y = Math.sin(k * Math.PI * 5) * 0.16 * (1 - k); crate.scale.y = 1 - Math.sin(Math.min(1, k * 4) * Math.PI) * 0.06; s.flashLight.intensity = 60 * Math.sin(k * Math.PI); }, ease.linear);
    turn.rotation.y = 0; crate.scale.y = 1; s.flashLight.intensity = 0;
    await fly; await fx.done();
    s.render();
  }
  return { stage: s, photoAt, plateAt, record, squash, resize: () => { s.resize(); s.render(); } };
}

// ---------------------------------------------------------------------------------------------
// Placas militares (dog tags) con cadena de bolitas.
// ---------------------------------------------------------------------------------------------
function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}
function tagTexture(lines) {
  const W = 512, H = 320;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const b = document.createElement('canvas'); b.width = W; b.height = H;
  const bg = b.getContext('2d');
  // acero cepillado
  g.fillStyle = '#b9bec4'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '60,64,70'},${Math.random() * 0.12})`; g.fillRect(0, Math.random() * H, W, 1); }
  bg.fillStyle = '#909090'; bg.fillRect(0, 0, W, H);
  // borde enrollado
  bg.strokeStyle = '#d8d8d8'; bg.lineWidth = 16; bg.beginPath(); bg.roundRect(24, 24, W - 48, H - 48, 54); bg.stroke();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.roundRect(30, 30, W - 60, H - 60, 50); g.stroke();
  // letras troqueladas (hundidas y oscurecidas)
  const font = '"Black Ops One", Impact, sans-serif';
  lines.forEach(([txt, size, y], i) => {
    g.font = `${size}px ${font}`; bg.font = g.font;
    g.textAlign = bg.textAlign = 'left'; g.textBaseline = bg.textBaseline = 'middle';
    g.fillStyle = 'rgba(40,42,46,.85)'; g.fillText(txt, 128, y);
    bg.fillStyle = '#383838'; bg.fillText(txt, 128, y);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText(txt, 129.5, y + 1.5);
    g.fillStyle = 'rgba(40,42,46,.85)'; g.fillText(txt, 128, y);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { map: t, bump: new THREE.CanvasTexture(b) };
}
function dogTag(lines, w = 1.6, h = 1.0) {
  const shape = roundedRect(w, h, 0.26);
  const hole = new THREE.Path(); hole.absarc(-w / 2 + 0.19, 0, 0.075, 0, Math.PI * 2, true); shape.holes.push(hole);
  const uv = {
    generateTopUV: (geo, v, a, b, c) => [a, b, c].map((i) => new THREE.Vector2((v[i * 3] + w / 2) / w, (v[i * 3 + 1] + h / 2) / h)),
    generateSideWallUV: () => [new THREE.Vector2(0, 0), new THREE.Vector2(1, 0), new THREE.Vector2(1, 1), new THREE.Vector2(0, 1)],
  };
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3, curveSegments: 14, UVGenerator: uv });
  geo.translate(0, 0, -0.0175);
  const tx = tagTexture(lines);
  const m = new THREE.MeshStandardMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: 3, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.3 });
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = true;
  return mesh;
}
export function medal(canvas) {
  const s = new Stage3D(canvas, { fov: 24, z: 4.4 });
  const rig = new THREE.Group();
  // la cadena cuelga de arriba a la izquierda; las placas giran desde su agujero
  const pivot = new THREE.Group(); pivot.position.set(-0.55, 0.42, 0);
  const back = dogTag([['V2 GAMING', 44, 104], ['SQUAD · 26', 34, 160], ['O POS', 34, 214]], 1.6, 1.0);
  back.position.set(0.68, -0.08, -0.09); back.rotation.z = -0.32;
  const front = dogTag([['V2 GAMING', 46, 104], ['SEGUIDOR', 40, 162], ['NO. 0426  ·  MX', 30, 218]], 1.6, 1.0);
  front.position.set(0.62, -0.18, 0.03); front.rotation.z = -0.22;
  pivot.add(back, front);
  // cadena de bolitas
  const beadG = new THREE.SphereGeometry(0.032, 10, 8);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.6, 1.9, -0.2), new THREE.Vector3(-0.95, 0.95, 0), new THREE.Vector3(-0.62, 0.5, 0.03), new THREE.Vector3(-0.4, 0.62, 0.02), new THREE.Vector3(0.2, 1.6, -0.1), new THREE.Vector3(0.6, 2.2, -0.2)]);
  const N = 70;
  const beads = new THREE.InstancedMesh(beadG, T.TM.alu(), N);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < N; i++) { mtx.makeTranslation(curve.getPoint(i / (N - 1))); beads.setMatrixAt(i, mtx); }
  rig.add(beads, pivot);
  rig.position.set(0.15, -0.15, 0);
  rig.rotation.y = -0.25;
  s.scene.add(rig);
  s.render();
  let busy = false;
  // Alguien te siguió: las placas se mecen, brillan y salen corazones.
  async function flip() {
    if (busy) return;
    busy = true;
    const bits = new Bits(s, { gravity: -9, life: 1.6 });
    for (let i = 0; i < 9; i++) {
      bits.add(B.heart(i % 2 ? 0xff3b6b : 0xff7aa8), { p: new THREE.Vector3(rnd(-0.4, 0.9), rnd(-0.3, 0.2), 0.6), v: new THREE.Vector3(rnd(-3, 3), rnd(3, 6), rnd(1, 3)),
        spin: new THREE.Vector3(0, rnd(-5, 5), rnd(-2, 2)), scale: rnd(0.24, 0.34), delay: 0.2 + i * 0.03, life: rnd(1.1, 1.6) });
    }
    const fly = bits.run();
    s.flashLight.color.set(0xffffff); s.flashLight.distance = 8;
    await s.tween(1400, (e, k) => {
      const d = 1 - k;
      pivot.rotation.z = Math.sin(k * Math.PI * 5) * 0.45 * d * d;
      pivot.rotation.y = Math.sin(k * Math.PI * 3.3) * 0.5 * d;
      front.rotation.y = Math.sin(k * Math.PI * 4 + 1) * 0.2 * d;
      s.flashLight.position.set(-1.5 + k * 3.5, 0.6, 1.4);
      s.flashLight.intensity = 16 * Math.sin(k * Math.PI);
    }, ease.linear);
    pivot.rotation.set(0, 0, 0); front.rotation.y = 0; s.flashLight.intensity = 0;
    await fly;
    s.render();
    busy = false;
  }
  return { stage: s, flip, resize: () => { s.resize(); s.render(); } };
}

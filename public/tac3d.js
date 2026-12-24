// StreamV2 — piezas 3D del estilo táctico (battle royale): caja de suministros con paracaídas,
// granada, botín (latas de energía, botiquines, balas, sartén), cajas de madera militares,
// humo, fuego y chispas. Todo se dibuja con texturas hechas aquí mismo (sin descargar nada).
import { THREE, M, ease, rnd, clamp, RoundedBoxGeometry, glowTexture } from './kit3d.js';

const SRGB = THREE.SRGBColorSpace;

// ---------------------------------------------------------------------------------------------
// Letras: Black Ops One (esténcil) y Saira Condensed, incluidas en la app (vendor/fonts).
// ---------------------------------------------------------------------------------------------
let fontP = null;
export function ready() {
  return (fontP ||= (async () => {
    try {
      const has = (n) => [...document.fonts].some((f) => f.family.replace(/["']/g, '') === n);
      if (!has('Black Ops One')) document.fonts.add(new FontFace('Black Ops One', 'url(/vendor/fonts/black-ops-one-latin-400-normal.woff2)'));
      if (!has('Saira Condensed')) document.fonts.add(new FontFace('Saira Condensed', 'url(/vendor/fonts/saira-condensed-latin-700-normal.woff2)', { weight: '700' }));
      await Promise.all([document.fonts.load('80px "Black Ops One"'), document.fonts.load('700 40px "Saira Condensed"')]);
    } catch { /* sin la letra se usa Impact */ }
  })());
}
const STENCIL = '"Black Ops One", Impact, sans-serif';
const CONDF = '"Saira Condensed", "Arial Narrow", sans-serif';

// ---------------------------------------------------------------------------------------------
// Ayudas para pintar texturas
// ---------------------------------------------------------------------------------------------
function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function cnv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = SRGB; t.anisotropy = 8; return t; }
const texCache = new Map();
const tc = (k, f) => { if (!texCache.has(k)) texCache.set(k, f()); return texCache.get(k); };
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

// Manchas suaves (pintura dispareja, polvo, óxido).
function blotches(g, w, h, r, n, cols, a0, a1, s0, s1) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = s0 + r() * (s1 - s0), col = cols[(r() * cols.length) | 0], a = a0 + r() * (a1 - a0);
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
}
// Rayones finos.
function scratches(g, w, h, r, n, col, a = 0.5) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let x = r() * w, y = r() * h;
    const ang = r() * Math.PI * 2, len = 6 + r() * 40;
    g.strokeStyle = rgba(col, a * (0.3 + r() * 0.7));
    g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) { x += Math.cos(ang + (r() - 0.5) * 0.5) * len / 3; y += Math.sin(ang + (r() - 0.5) * 0.5) * len / 3; g.lineTo(x, y); }
    g.stroke();
  }
}
// Desgaste en las orillas: puntitos que muestran el metal de abajo.
function edgeWear(g, w, h, r, n, col, a = 0.85, band = 26) {
  for (let i = 0; i < n; i++) {
    const side = (r() * 4) | 0, d = Math.pow(r(), 2.6) * band, t = r();
    const x = side === 0 ? d : side === 1 ? w - d : t * w;
    const y = side === 2 ? d : side === 3 ? h - d : t * h;
    g.fillStyle = rgba(col, a * (0.4 + r() * 0.6));
    g.beginPath(); g.ellipse(x, y, 0.6 + r() * 3.2, 0.6 + r() * 2.2, r() * 3, 0, Math.PI * 2); g.fill();
  }
}
// Texto de esténcil gastado (se borran puntitos para que se vea pintado a mano).
function stencilText(g, text, x, y, size, col, { r = rng(7), font = STENCIL, weight = '', wear = 0.5, spacing = 0, align = 'center', rot = 0 } = {}) {
  const [c, t] = cnv(g.canvas.width, g.canvas.height);
  t.font = `${weight} ${size}px ${font}`;
  t.textAlign = align; t.textBaseline = 'middle';
  if (spacing) t.letterSpacing = `${spacing}px`;
  t.fillStyle = col;
  t.translate(x, y); t.rotate(rot); t.fillText(text, 0, 0);
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.globalCompositeOperation = 'destination-out';
  const m = t.measureText(text), wdt = m.width;
  for (let i = 0; i < 1400 * wear; i++) {
    const px = x - (align === 'center' ? wdt / 2 : 0) + r() * wdt * 1.1, py = y - size * 0.6 + r() * size * 1.2;
    t.globalAlpha = 0.25 + r() * 0.75;
    t.beginPath(); t.arc(px, py, 0.5 + r() * 2.4 * (size / 90), 0, Math.PI * 2); t.fill();
  }
  g.drawImage(c, 0, 0);
}
function hazard(g, x, y, w, h, r, { a = 0.95, step = 34 } = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = rgba([255, 184, 28], a); g.fillRect(x, y, w, h);
  g.fillStyle = rgba([22, 22, 18], a);
  for (let s = -h; s < w + h; s += step) { g.beginPath(); g.moveTo(x + s, y + h); g.lineTo(x + s + step / 2, y + h); g.lineTo(x + s + step / 2 + h, y); g.lineTo(x + s + h, y); g.fill(); }
  // gastado
  g.globalCompositeOperation = 'source-atop';
  blotches(g, x + w, y + h, r, 30, [[60, 50, 30]], 0.08, 0.22, 6, 24);
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Texturas
// ---------------------------------------------------------------------------------------------
const OLIVE = [88, 99, 58];
// Panel de la caja de suministros: verde olivo, con costillas, cinta de peligro y letras de esténcil.
function crateTex(kind) {
  return tc('crate-' + kind, () => {
    const S = 512, r = rng(kind.length * 31 + 5);
    const [c, g] = cnv(S);
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, '#68733f'); gr.addColorStop(1, '#4b5531');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    blotches(g, S, S, r, 260, [[120, 130, 80], [60, 68, 38], [95, 90, 60]], 0.05, 0.16, 10, 70);
    // marco hundido
    g.strokeStyle = 'rgba(20,24,12,.55)'; g.lineWidth = 6; g.strokeRect(30, 30, S - 60, S - 60);
    g.strokeStyle = 'rgba(190,200,140,.18)'; g.lineWidth = 2; g.strokeRect(34, 34, S - 68, S - 68);
    const [b, bg] = cnv(S); // relieve
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, S, S);
    bg.fillStyle = '#a8a8a8'; bg.fillRect(0, 0, S, 26); bg.fillRect(0, S - 26, S, 26); bg.fillRect(0, 0, 26, S); bg.fillRect(S - 26, 0, 26, S);
    if (kind === 'side') {
      // costillas horizontales
      for (const y of [150, 256, 362]) {
        const rb = bg.createLinearGradient(0, y - 18, 0, y + 18);
        rb.addColorStop(0, '#808080'); rb.addColorStop(0.5, '#c8c8c8'); rb.addColorStop(1, '#808080');
        bg.fillStyle = rb; bg.fillRect(40, y - 18, S - 80, 36);
        g.fillStyle = 'rgba(200,210,150,.10)'; g.fillRect(40, y - 14, S - 80, 4);
        g.fillStyle = 'rgba(15,18,8,.25)'; g.fillRect(40, y + 12, S - 80, 5);
      }
      stencilText(g, 'AIR DROP', S / 2, 98, 58, '#ece6cf', { r, spacing: 6 });
      stencilText(g, 'V2', S / 2, 300, 120, '#ece6cf', { r, wear: 0.7 });
      stencilText(g, '▲ ▲  THIS SIDE UP  ▲ ▲', S / 2, 430, 26, '#ece6cf', { r, font: CONDF, weight: '700' });
    } else if (kind === 'top') {
      hazard(g, 0, 0, S, 46, r); hazard(g, 0, S - 46, S, 46, r);
      g.save(); g.translate(S / 2, S / 2); g.strokeStyle = 'rgba(236,230,207,.8)'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 150, 0, Math.PI * 2); g.stroke(); g.restore();
      stencilText(g, 'V2', S / 2, S / 2 + 6, 150, '#ece6cf', { r, wear: 0.6 });
    } else {
      hazard(g, 0, S - 92, S, 54, r);
      stencilText(g, 'V2', S / 2, 196, 200, '#ece6cf', { r, wear: 0.55 });
      stencilText(g, 'SUPPLY', S / 2, 334, 70, '#ece6cf', { r, spacing: 10 });
      stencilText(g, 'LOT 26-12  ·  NSN 8970', 64, 64, 22, '#ece6cf', { r, font: CONDF, weight: '700', align: 'left', wear: 0.2 });
    }
    // tierra abajo, rayones y orillas gastadas
    const dirt = g.createLinearGradient(0, S * 0.7, 0, S);
    dirt.addColorStop(0, 'rgba(70,52,30,0)'); dirt.addColorStop(1, 'rgba(70,52,30,.45)');
    g.fillStyle = dirt; g.fillRect(0, 0, S, S);
    scratches(g, S, S, r, 90, [200, 205, 180], 0.35);
    edgeWear(g, S, S, r, 900, [168, 168, 150], 0.8, 34);
    // aspereza: el metal pelado brilla más
    const [q, qg] = cnv(S);
    qg.fillStyle = '#c8c8c8'; qg.fillRect(0, 0, S, S);
    edgeWear(qg, S, S, rng(9), 700, [70, 70, 70], 1, 34);
    blotches(bg, S, S, r, 120, [[70, 70, 70], [150, 150, 150]], 0.1, 0.25, 4, 20);
    return { map: tex(c), bump: tex(b, false), rough: tex(q, false) };
  });
}
// Fierro oscuro (marco de la caja, bisagras, herrajes).
function steelTex() {
  return tc('steel', () => {
    const S = 256, r = rng(3);
    const [c, g] = cnv(S);
    g.fillStyle = '#3a3d36'; g.fillRect(0, 0, S, S);
    blotches(g, S, S, r, 120, [[70, 72, 64], [28, 30, 26], [90, 70, 50]], 0.06, 0.2, 6, 40);
    scratches(g, S, S, r, 80, [180, 180, 170], 0.45);
    edgeWear(g, S, S, r, 300, [150, 150, 140], 0.7, 16);
    return tex(c);
  });
}
// Tablas de madera con veta, para las cajas militares (número grande de esténcil).
export function woodTex(label = '', sub = '', seed = 1) {
  return tc(`wood-${label}-${sub}-${seed}`, () => {
    const S = 512, r = rng(seed * 97 + label.length);
    const [c, g] = cnv(S);
    const [b, bg] = cnv(S);
    bg.fillStyle = '#909090'; bg.fillRect(0, 0, S, S);
    const PAL = [[150, 104, 58], [166, 118, 66], [138, 94, 50], [158, 110, 60]];
    const N = 4, ph = S / N;
    for (let i = 0; i < N; i++) {
      const col = PAL[(i + seed) % PAL.length], y0 = i * ph;
      g.fillStyle = `rgb(${col.join(',')})`; g.fillRect(0, y0, S, ph);
      // veta
      for (let k = 0; k < 46; k++) {
        const yy = y0 + r() * ph, amp = 1 + r() * 4, fr = 0.004 + r() * 0.012, phs = r() * 6;
        g.strokeStyle = `rgba(70,40,18,${0.05 + r() * 0.16})`; g.lineWidth = 0.7 + r() * 1.8;
        g.beginPath();
        for (let x = 0; x <= S; x += 8) { const y = yy + Math.sin(x * fr + phs) * amp + Math.sin(x * fr * 3.1 + phs) * amp * 0.3; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
      }
      // nudos
      if (r() < 0.6) {
        const kx = r() * S, ky = y0 + ph * (0.3 + r() * 0.4);
        const kg = g.createRadialGradient(kx, ky, 0, kx, ky, 18);
        kg.addColorStop(0, 'rgba(60,32,12,.75)'); kg.addColorStop(1, 'rgba(60,32,12,0)');
        g.fillStyle = kg; g.beginPath(); g.ellipse(kx, ky, 26, 12, 0, 0, Math.PI * 2); g.fill();
      }
      // separación entre tablas
      g.fillStyle = 'rgba(30,16,6,.85)'; g.fillRect(0, y0 + ph - 3, S, 4);
      g.fillStyle = 'rgba(255,220,170,.12)'; g.fillRect(0, y0 + 1, S, 2);
      bg.fillStyle = '#3a3a3a'; bg.fillRect(0, y0 + ph - 3, S, 4);
    }
    blotches(g, S, S, r, 70, [[90, 60, 30], [190, 150, 100]], 0.04, 0.12, 20, 90);
    // marco de tablas más oscuras
    const F = 40;
    g.fillStyle = 'rgba(70,42,18,.55)'; g.fillRect(0, 0, S, F); g.fillRect(0, S - F, S, F); g.fillRect(0, 0, F, S); g.fillRect(S - F, 0, F, S);
    g.strokeStyle = 'rgba(25,12,4,.7)'; g.lineWidth = 3; g.strokeRect(F, F, S - 2 * F, S - 2 * F);
    bg.fillStyle = '#c0c0c0'; bg.fillRect(0, 0, S, F); bg.fillRect(0, S - F, S, F); bg.fillRect(0, 0, F, S); bg.fillRect(S - F, 0, F, S);
    // clavos
    for (const [x, y] of [[F / 2, F / 2], [S - F / 2, F / 2], [F / 2, S - F / 2], [S - F / 2, S - F / 2], [S / 2, F / 2], [S / 2, S - F / 2]]) {
      g.fillStyle = '#2b2722'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(200,200,190,.5)'; g.beginPath(); g.arc(x - 1, y - 1, 2, 0, Math.PI * 2); g.fill();
      bg.fillStyle = '#ffffff'; bg.beginPath(); bg.arc(x, y, 5, 0, Math.PI * 2); bg.fill();
    }
    if (label) stencilText(g, label, S / 2, S / 2 + (sub ? -18 : 14), label.length > 2 ? 150 : 300, 'rgba(18,14,8,.92)', { r, wear: 0.1 });
    if (sub) stencilText(g, sub, S / 2, S - 92, 46, 'rgba(18,14,8,.88)', { r, spacing: 4, wear: 0.15 });
    scratches(g, S, S, r, 50, [230, 200, 160], 0.25);
    return { map: tex(c), bump: tex(b, false) };
  });
}
// Bocanada de humo (blanca: se pinta del color de cada partícula).
function puffTex(seed) {
  return tc('puff' + seed, () => {
    const S = 128, r = rng(seed * 13 + 1);
    const [c, g] = cnv(S);
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.8) * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 12 + r() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, s);
      const v = 200 + ((r() * 55) | 0);
      gr.addColorStop(0, `rgba(${v},${v},${v},${0.18 + r() * 0.22})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    g.globalCompositeOperation = 'destination-in';
    const m = g.createRadialGradient(64, 64, 10, 64, 64, 63);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.6, 'rgba(0,0,0,.85)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, S, S);
    return tex(c);
  });
}
// Gajos del paracaídas: naranja y hueso, con costuras.
function chuteTex(thetaLen) {
  return tc('chute', () => {
    const W = 1024, H = 256, G = 12;
    const [c, g] = cnv(W, H);
    for (let i = 0; i < G; i++) {
      const x0 = (i * W) / G, w = W / G;
      const gr = g.createLinearGradient(x0, 0, x0 + w, 0);
      const base = i % 2 ? [242, 236, 220] : [255, 112, 26];
      gr.addColorStop(0, rgba(base.map((v) => v * 0.82), 1)); gr.addColorStop(0.5, rgba(base, 1)); gr.addColorStop(1, rgba(base.map((v) => v * 0.82), 1));
      g.fillStyle = gr; g.fillRect(x0, 0, w, H);
      g.fillStyle = 'rgba(40,30,20,.45)'; g.fillRect(x0 - 1.5, 0, 3, H);
    }
    // dobladillo (orilla de abajo)
    const yr = (thetaLen / Math.PI) * H;
    g.fillStyle = 'rgba(40,30,20,.5)'; g.fillRect(0, yr - 7, W, 5);
    for (let y = 20; y < yr - 10; y += 34) { g.fillStyle = 'rgba(40,30,20,.12)'; g.fillRect(0, y, W, 1.5); }
    return tex(c);
  });
}
// Rejilla de la granada (gajos tipo piña).
function grenadeTex() {
  return tc('grenade', () => {
    const W = 512, H = 256, r = rng(21);
    const [c, g] = cnv(W, H);
    const [b, bg] = cnv(W, H);
    g.fillStyle = '#4c5a2e'; g.fillRect(0, 0, W, H);
    blotches(g, W, H, r, 120, [[100, 112, 64], [40, 46, 24]], 0.08, 0.2, 6, 30);
    bg.fillStyle = '#d0d0d0'; bg.fillRect(0, 0, W, H);
    const cols = 10, rows = 6;
    for (let i = 0; i <= cols; i++) { const x = (i * W) / cols; bg.fillStyle = '#303030'; bg.fillRect(x - 5, H * 0.12, 10, H * 0.76); g.fillStyle = 'rgba(20,24,10,.55)'; g.fillRect(x - 3, H * 0.12, 6, H * 0.76); }
    for (let j = 0; j <= rows; j++) { const y = H * 0.12 + (j * H * 0.76) / rows; bg.fillStyle = '#303030'; bg.fillRect(0, y - 4, W, 8); g.fillStyle = 'rgba(20,24,10,.55)'; g.fillRect(0, y - 3, W, 5); }
    edgeWear(g, W, H, r, 500, [170, 170, 150], 0.5, 120);
    stencilText(g, 'FRAG', W * 0.25, H * 0.5, 40, 'rgba(255,214,90,.85)', { r, spacing: 4, wear: 0.4 });
    return { map: tex(c), bump: tex(b, false) };
  });
}
// Etiqueta de la lata de energía (texto vertical y rayo).
const CAN_STYLES = { naranja: ['#ff7a12', '#1a1410', '#ffe3b8'], verde: ['#7dff3a', '#0f150c', '#e6ffd6'], azul: ['#2ea8ff', '#0a1220', '#d6efff'] };
function canTex(style = 'naranja') {
  return tc('can-' + style, () => {
    const [main, dark, light] = CAN_STYLES[style] || CAN_STYLES.naranja;
    const W = 1024, H = 512, r = rng(5);
    const [c, g] = cnv(W, H);
    g.fillStyle = dark; g.fillRect(0, 0, W, H);
    // franjas diagonales
    g.fillStyle = main;
    for (let k = 0; k < 2; k++) { const x = 140 + k * 520; g.beginPath(); g.moveTo(x, H); g.lineTo(x + 70, H); g.lineTo(x + 230, 0); g.lineTo(x + 160, 0); g.fill(); }
    // rayo
    g.save(); g.translate(W * 0.75, H * 0.5); g.fillStyle = main;
    g.beginPath(); g.moveTo(30, -200); g.lineTo(-90, 20); g.lineTo(-10, 20); g.lineTo(-40, 200); g.lineTo(90, -40); g.lineTo(10, -40); g.lineTo(50, -200); g.closePath(); g.fill(); g.restore();
    // texto vertical
    g.save(); g.translate(W * 0.28, H * 0.5); g.rotate(-Math.PI / 2);
    g.font = `150px ${STENCIL}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = light; g.fillText('BOOST', 0, 0);
    g.font = `46px ${STENCIL}`; g.fillStyle = main; g.fillText('ENERGY · V2', 0, 110);
    g.restore();
    blotches(g, W, H, r, 40, [[255, 255, 255]], 0.02, 0.06, 30, 120);
    // aros de aluminio arriba y abajo
    g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, W, 16); g.fillRect(0, H - 16, W, 16);
    // el cilindro pinta la etiqueta al revés: se voltea para que las letras se lean bien
    const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1;
    return t;
  });
}

// ---------------------------------------------------------------------------------------------
// Materiales tácticos
// ---------------------------------------------------------------------------------------------
const mats = new Map();
const mc = (k, f) => { if (!mats.has(k)) mats.set(k, f()); return mats.get(k); };
export const TM = {
  steel: () => mc('steel', () => new THREE.MeshStandardMaterial({ map: steelTex(), color: 0xffffff, metalness: 0.75, roughness: 0.48, envMapIntensity: 0.9 })),
  olive: () => mc('olive', () => new THREE.MeshStandardMaterial({ color: 0x55603a, metalness: 0.3, roughness: 0.7 })),
  inner: () => mc('inner', () => new THREE.MeshStandardMaterial({ color: 0x1b1f14, metalness: 0.2, roughness: 0.9 })),
  brass: () => mc('brass', () => new THREE.MeshStandardMaterial({ color: 0xd9a54b, metalness: 1, roughness: 0.26, envMapIntensity: 1.3 })),
  copper: () => mc('copper', () => new THREE.MeshStandardMaterial({ color: 0xc0703e, metalness: 1, roughness: 0.3 })),
  alu: () => mc('alu', () => new THREE.MeshStandardMaterial({ color: 0xd4d8dc, metalness: 1, roughness: 0.25 })),
  iron: () => mc('iron', () => new THREE.MeshStandardMaterial({ color: 0x232325, metalness: 0.65, roughness: 0.42, envMapIntensity: 1.1 })),
  red: () => mc('red', () => new THREE.MeshPhysicalMaterial({ color: 0xd8261b, roughness: 0.45, clearcoat: 0.6 })),
  white: () => mc('white', () => new THREE.MeshPhysicalMaterial({ color: 0xf2efe6, roughness: 0.5, clearcoat: 0.4 })),
  green: () => mc('green', () => new THREE.MeshPhysicalMaterial({ color: 0x2f7d3b, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.2 })),
  rope: () => mc('rope', () => new THREE.MeshStandardMaterial({ color: 0x7a6a4a, roughness: 0.95 })),
  wood: (label = '', sub = '', seed = 1) => mc(`wood-${label}-${sub}-${seed}`, () => { const t = woodTex(label, sub, seed); return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2.5, roughness: 0.78, metalness: 0.02 }); }),
  crate: (kind) => mc('crate-' + kind, () => { const t = crateTex(kind); return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 3, roughnessMap: t.rough, roughness: 0.85, metalness: 0.35 }); }),
};
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const rbox = (w, h, d, m, r = 0.02) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m);
const shadowAll = (o, cast = true, recv = true) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; };
// Un "palito" de a hasta b (cuerdas del paracaídas).
function rod(a, b, r, m) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 5, 1, true), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
}

// ---------------------------------------------------------------------------------------------
// Caja de suministros (airdrop): las cuatro paredes se pueden abrir hacia afuera y la tapa sale volando.
// ---------------------------------------------------------------------------------------------
export function supplyCrate() {
  const W = 1.3, H = 1.02, T = 0.07, BH = 0.12;
  const g = new THREE.Group();
  const steel = TM.steel();
  const base = rbox(W + 0.14, BH, W + 0.14, steel, 0.025); base.position.y = BH / 2;
  // patines del pallet
  for (const x of [-0.45, 0.45]) { const s = box(0.16, 0.06, W + 0.1, steel); s.position.set(x, -0.03, 0); g.add(s); }
  g.add(base);
  const walls = [];
  const ROT = [0, Math.PI, -Math.PI / 2, Math.PI / 2];
  ROT.forEach((ry, i) => {
    const front = i < 2;
    const width = front ? W : W - 2 * T;
    const holder = new THREE.Group(); holder.rotation.y = ry;
    const pivot = new THREE.Group(); pivot.position.set(0, BH, W / 2);
    const face = i === 0 ? TM.crate('front') : TM.crate('side');
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, H, T), [steel, steel, steel, steel, face, TM.inner()]);
    wall.position.set(0, H / 2, -T / 2);
    pivot.add(wall);
    // marco de fierro sobre la cara de afuera
    const bt = box(width, 0.1, 0.06, steel); bt.position.set(0, H - 0.05, 0.02);
    const bb = box(width, 0.1, 0.06, steel); bb.position.set(0, 0.05, 0.02);
    pivot.add(bt, bb);
    if (front) {
      for (const sx of [-1, 1]) {
        const post = box(0.1, H, 0.07, steel); post.position.set(sx * (width / 2 - 0.05), H / 2, 0.025); pivot.add(post);
        for (const y of [0.06, H - 0.06]) { const cap = rbox(0.17, 0.17, 0.17, steel, 0.03); cap.position.set(sx * (width / 2 - 0.04), y, 0.0); pivot.add(cap); }
      }
      // diagonal de refuerzo
      const diag = box(Math.hypot(width - 0.2, H - 0.2) * 0.98, 0.07, 0.04, steel);
      diag.position.set(0, H / 2, 0.025); diag.rotation.z = Math.atan2(H - 0.2, width - 0.2);
      if (i === 1) pivot.add(diag);
    }
    // tornillos
    for (const bx of [-0.3, 0, 0.3]) for (const by of [0.05, H - 0.05]) {
      const bo = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 8), TM.alu()); bo.rotation.x = Math.PI / 2; bo.position.set(bx * width, by, 0.06); pivot.add(bo);
    }
    holder.add(pivot);
    g.add(holder);
    walls.push(pivot);
  });
  // tapa
  const lid = new THREE.Group(); lid.position.y = BH + H;
  const lidM = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.09, W + 0.06), [steel, steel, TM.crate('top'), TM.inner(), steel, steel]);
  lidM.position.y = 0.045;
  lid.add(lidM);
  for (const [w, d, x, z] of [[W + 0.1, 0.1, 0, (W + 0.04) / 2], [W + 0.1, 0.1, 0, -(W + 0.04) / 2], [0.1, W, (W + 0.04) / 2, 0], [0.1, W, -(W + 0.04) / 2, 0]]) {
    const b = box(w, 0.08, d, steel); b.position.set(x, 0.1, z); lid.add(b);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 10, 24), TM.alu()); ring.position.y = 0.2; lid.add(ring);
  const mount = rbox(0.22, 0.06, 0.12, steel, 0.02); mount.position.y = 0.12; lid.add(mount);
  // baliza roja que parpadea
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.06, 12), steel); beaconBase.position.set(W / 2 - 0.12, 0.17, W / 2 - 0.12);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshStandardMaterial({ color: 0xff2a14, emissive: 0xff2a14, emissiveIntensity: 2, roughness: 0.3 }));
  beacon.position.set(W / 2 - 0.12, 0.23, W / 2 - 0.12);
  lid.add(beaconBase, beacon);
  g.add(lid);
  // bengala de humo rojo en la esquina (se queda en el piso)
  const flare = new THREE.Group(); flare.position.set(W / 2 + 0.16, BH, W / 2 - 0.05);
  const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 14), TM.red()); fb.position.y = 0.14;
  const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 14), TM.white()); fw.position.y = 0.2;
  const fc = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 14), steel); fc.position.y = 0.3;
  flare.add(fb, fw, fc);
  const tip = new THREE.Object3D(); tip.position.y = 0.33; flare.add(tip);
  flare.rotation.z = -0.25;
  g.add(flare);
  shadowAll(g);
  g.userData = { walls, lid, beacon, flareTip: tip, W, H: H + BH + 0.1 };
  return g;
}

// Paracaídas: domo de gajos con orilla en ondas y cuerdas que bajan a un punto (el origen).
export function parachute(R = 1.9, L = 2.1) {
  const g = new THREE.Group();
  const T0 = 0.12, TH = 1.18, G = 12, FL = 0.72;
  const geo = new THREE.SphereGeometry(R, 48, 12, 0, Math.PI * 2, T0, TH - T0);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const theta = Math.acos(clamp(v.y / R, -1, 1));
    const phi = Math.atan2(v.z, -v.x);
    const s = Math.abs(Math.sin((G / 2) * phi));
    const t = (theta - T0) / (TH - T0);
    const k = 1 + 0.045 * s * Math.sin(t * Math.PI);
    v.x *= k; v.z *= k;
    v.y = v.y * FL + Math.pow(t, 4) * 0.2 * R * s;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const map = chuteTex(TH);
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12, transparent: true });
  const canopy = new THREE.Mesh(geo, m);
  const rimY = R * Math.cos(TH) * FL;
  canopy.position.y = L - rimY;
  g.add(canopy);
  const lineM = new THREE.MeshBasicMaterial({ color: 0x3a342a, transparent: true });
  const lines = new THREE.Group();
  for (let k = 0; k < G; k++) {
    const phi = (k * Math.PI * 2) / G;
    const p = new THREE.Vector3(-R * Math.cos(phi) * Math.sin(TH), L, R * Math.sin(phi) * Math.sin(TH));
    lines.add(rod(p, new THREE.Vector3(0, 0, 0), 0.008, lineM));
  }
  g.add(lines);
  canopy.castShadow = true;
  g.userData = { canopy, lines, lineM };
  return g;
}

// ---------------------------------------------------------------------------------------------
// Botín
// ---------------------------------------------------------------------------------------------
// Lata de bebida energética (≈1 de alto).
export function energyCan(style = 'naranja') {
  const g = new THREE.Group();
  const label = new THREE.MeshStandardMaterial({ map: canTex(style), metalness: 0.55, roughness: 0.28, envMapIntensity: 1.2 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.8, 48, 1, true), label);
  const top = new THREE.Mesh(new THREE.LatheGeometry([[0.25, 0.4], [0.235, 0.44], [0.2, 0.48], [0.205, 0.5], [0.19, 0.505], [0.18, 0.49], [0, 0.49]].map(([x, y]) => new THREE.Vector2(x, y)), 48), TM.alu());
  const bot = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.44], [0.12, -0.45], [0.2, -0.455], [0.24, -0.43], [0.25, -0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 48), TM.alu());
  const tab = rbox(0.12, 0.012, 0.18, TM.alu(), 0.005); tab.position.set(0, 0.5, 0.03);
  tab.name = 'tab';
  g.add(body, top, bot, tab);
  g.userData.tab = tab;
  return shadowAll(g);
}
// Botiquín verde con cruz blanca.
export function medkit() {
  const g = new THREE.Group();
  g.add(rbox(1, 0.7, 0.34, TM.green(), 0.07));
  const c1 = rbox(0.4, 0.12, 0.04, TM.white(), 0.015); c1.position.z = 0.175;
  const c2 = rbox(0.12, 0.4, 0.04, TM.white(), 0.015); c2.position.z = 0.175;
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 20, Math.PI), TM.iron()); h.position.y = 0.35;
  for (const x of [-0.3, 0.3]) { const l = rbox(0.1, 0.12, 0.05, TM.iron(), 0.01); l.position.set(x, 0.3, 0.17); g.add(l); }
  g.add(c1, c2, h);
  return shadowAll(g);
}
// Bala (cartucho de latón con punta de cobre), acostada a lo largo de x, ≈1 de largo.
export function cartridge() {
  const g = new THREE.Group();
  const cs = [[0, 0], [0.13, 0], [0.13, 0.05], [0.108, 0.065], [0.108, 0.085], [0.125, 0.1], [0.12, 0.6], [0.082, 0.69], [0.076, 0.8]];
  const caseG = new THREE.LatheGeometry(cs.map(([x, y]) => new THREE.Vector2(x, y)), 24);
  const bs = [[0.076, 0.79], [0.076, 0.86], [0.066, 0.97], [0.04, 1.06], [0, 1.1]];
  const bulG = new THREE.LatheGeometry(bs.map(([x, y]) => new THREE.Vector2(x, y)), 24);
  const c = new THREE.Mesh(caseG, TM.brass()), b = new THREE.Mesh(bulG, TM.copper());
  const pr = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), TM.alu()); pr.rotation.x = Math.PI / 2; pr.position.y = -0.001;
  const inner = new THREE.Group(); inner.add(c, b, pr); inner.position.y = -0.55; inner.scale.setScalar(0.9);
  const holder = new THREE.Group(); holder.add(inner); holder.rotation.z = -Math.PI / 2;
  g.add(holder);
  return shadowAll(g);
}
// Sartén (de fierro o dorada), ≈2 de largo con el mango.
export function pan(gold = false) {
  const g = new THREE.Group();
  const mat = gold ? M.gold() : TM.iron();
  const prof = [[0, 0], [0.8, 0], [0.88, 0.03], [0.98, 0.22], [1.0, 0.25], [0.965, 0.255], [0.86, 0.065], [0.79, 0.045], [0, 0.045]];
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 64), mat);
  const handle = new THREE.Group();
  const hg = new THREE.CylinderGeometry(0.09, 0.115, 1.1, 18);
  const h = new THREE.Mesh(hg, gold ? M.goldDark() : TM.iron()); h.rotation.z = Math.PI / 2; h.position.x = 0.55;
  const hole = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 10, 20), gold ? M.goldDark() : TM.iron()); hole.position.x = 1.12; hole.rotation.x = Math.PI / 2;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.55, 18), gold ? M.dark() : new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.7 }));
  grip.rotation.z = Math.PI / 2; grip.position.x = 0.75;
  handle.add(h, grip, hole);
  handle.position.set(0.95, 0.2, 0); handle.rotation.z = 0.12;
  for (const z of [-0.05, 0.05]) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat); r.position.set(0.97, 0.18, z); g.add(r); }
  // aro dorado en la orilla (la sartén "edición dorada" también lo trae)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.985, 0.028, 10, 64), M.gold()); rim.rotation.x = Math.PI / 2; rim.position.y = 0.25;
  g.add(body, handle, rim);
  g.userData.body = body;
  return shadowAll(g);
}
// Granada de fragmentación con su palanca (spoon) y el aro del seguro.
export function grenade() {
  const g = new THREE.Group();
  const t = grenadeTex();
  const bodyM = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 4, roughness: 0.6, metalness: 0.25 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 40, 28), bodyM); body.scale.y = 1.2;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.12, 20), TM.steel()); neck.position.y = 0.5;
  const fuze = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 20), TM.steel()); fuze.position.y = 0.62;
  const spoon = new THREE.Group();
  const sTop = rbox(0.12, 0.03, 0.24, TM.olive(), 0.01); sTop.position.set(0, 0.72, 0.04);
  const sDown = rbox(0.12, 0.55, 0.03, TM.olive(), 0.01); sDown.position.set(0, 0.45, 0.2); sDown.rotation.x = -0.32;
  spoon.add(sTop, sDown);
  const ring = new THREE.Group();
  const rr = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 8, 24), TM.alu()); rr.position.set(-0.22, 0.62, 0); rr.rotation.y = Math.PI / 2;
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 6), TM.alu()); pin.rotation.z = Math.PI / 2; pin.position.set(-0.08, 0.62, 0);
  ring.add(rr, pin);
  g.add(body, neck, fuze, spoon, ring);
  g.userData = { spoon, ring };
  return shadowAll(g);
}
// Caja de madera militar (con número de esténcil al frente).
export function woodCrate(w, h, d, label = '', sub = '', seed = 1) {
  const g = new THREE.Group();
  const front = TM.wood(label, sub, seed), plain = TM.wood('', '', seed + 3), top = TM.wood('', '', seed + 7);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [plain, plain, top, plain, front, plain]);
  m.position.y = h / 2;
  g.add(m);
  const steel = TM.steel();
  // esquineros de fierro
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.06, h - 0.06]) {
    const c = rbox(0.14, 0.14, 0.14, steel, 0.025); c.position.set(sx * (w / 2 - 0.05), y, sz * (d / 2 - 0.05)); g.add(c);
  }
  // asas de cuerda a los lados
  for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 18, Math.PI), TM.rope());
    r.position.set(sx * (w / 2 + 0.01), h * 0.62, 0); r.rotation.set(Math.PI, sx * Math.PI / 2, 0); g.add(r);
  }
  return shadowAll(g);
}

// ---------------------------------------------------------------------------------------------
// Cargador curvo de rifle, de plástico ahumado (se ven las balas por dentro). 30 lugares para balas.
// ---------------------------------------------------------------------------------------------
export const MAG_STYLES = {
  laton: { body: 0x3a3630, opacity: 0.28, case: () => TM.brass(), tip: () => TM.copper(), follower: 0xff7a12 },
  dorado: { body: 0x222226, opacity: 0.3, case: () => M.gold(), tip: () => M.gold(), follower: 0xffb81c },
  trazadora: { body: 0x4a3618, opacity: 0.3, case: () => TM.brass(), tip: () => mc('tracer', () => new THREE.MeshStandardMaterial({ color: 0xff3a1a, emissive: 0xff2a0a, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.35 })), follower: 0xff3a1a },
};
export function magazine(style = 'laton') {
  const st = MAG_STYLES[style] || MAG_STYLES.laton;
  const g = new THREE.Group();
  const R = 6, A = 0.52, Wd = 0.95, D = 0.62, CAP = 30;
  const P = (t, off) => { const a = A * t, r = R + off; return new THREE.Vector2(R - r * Math.cos(a), -r * Math.sin(a)); };
  const band = (o1, o2, t0 = 0, t1 = 1, n = 28) => {
    const sh = new THREE.Shape();
    for (let i = 0; i <= n; i++) { const p = P(t0 + ((t1 - t0) * i) / n, o1); if (i) sh.lineTo(p.x, p.y); else sh.moveTo(p.x, p.y); }
    for (let i = n; i >= 0; i--) { const p = P(t0 + ((t1 - t0) * i) / n, o2); sh.lineTo(p.x, p.y); }
    sh.closePath();
    return sh;
  };
  // cuerpo transparente con los labios de arriba
  const body = band(Wd / 2, -Wd / 2);
  const bodyGeo = new THREE.ExtrudeGeometry(body, { depth: D, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 4 });
  bodyGeo.translate(0, 0, -D / 2);
  const bodyM = new THREE.MeshPhysicalMaterial({ color: st.body, transparent: true, opacity: st.opacity, roughness: 0.25, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.15, depthWrite: false, envMapIntensity: 0.9 });
  const shell = new THREE.Mesh(bodyGeo, bodyM);
  shell.renderOrder = 2;
  g.add(shell);
  // orillas de plástico negro (dan la forma) y costillas
  const edgeM = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.55, metalness: 0.1 });
  for (const [o1, o2] of [[Wd / 2 + 0.01, Wd / 2 - 0.09], [-Wd / 2 + 0.09, -Wd / 2 - 0.01]]) {
    const eg = new THREE.ExtrudeGeometry(band(o1, o2), { depth: D + 0.1, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 4 });
    eg.translate(0, 0, -(D + 0.1) / 2);
    g.add(new THREE.Mesh(eg, edgeM));
  }
  // labios de metal arriba
  for (const sz of [-1, 1]) { const l = box(Wd - 0.16, 0.06, 0.08, TM.steel()); l.position.set(0.02, 0.06, sz * (D / 2 - 0.02)); g.add(l); }
  // tapa de abajo con "V2"
  const endT = P(1, 0), aE = A;
  const plate = rbox(Wd + 0.22, 0.2, D + 0.18, edgeM, 0.05);
  plate.position.set(endT.x + Math.sin(aE) * 0.1, endT.y - Math.cos(aE) * 0.1, 0); plate.rotation.z = aE;
  g.add(plate);
  const [lc, lg] = cnv(256, 64);
  lg.font = `44px ${STENCIL}`; lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.fillStyle = '#ffb81c'; lg.fillText('V2 · 30', 128, 34);
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(Wd * 0.9, Wd * 0.225), new THREE.MeshBasicMaterial({ map: tex(lc), transparent: true, depthWrite: false }));
  decal.position.set(0, 0, (D + 0.18) / 2 + 0.003); plate.add(decal);
  // lugares de las balas (de abajo hacia arriba), en dos filas como un cargador de verdad
  const slots = [];
  for (let i = 0; i < CAP; i++) {
    const t = 0.955 - (i * 0.9) / (CAP - 1);
    const side = i % 2 ? 1 : -1;
    const p = P(t, side * 0.035);
    slots.push({ t, x: p.x, y: p.y, z: side * 0.115, rz: A * t });
  }
  const caseM = st.case(), tipM = st.tip();
  const makeRound = () => {
    const r = cartridge();
    r.traverse((o) => { if (o.isMesh) o.material = o.material === TM.copper() ? tipM : o.material === TM.brass() ? caseM : o.material; });
    r.scale.setScalar(0.84);
    return r;
  };
  const follower = rbox(Wd - 0.16, 0.08, D - 0.12, new THREE.MeshPhysicalMaterial({ color: st.follower, roughness: 0.4, clearcoat: 0.6 }), 0.02);
  g.add(follower);
  // dónde va algo en el arco (para que las balas nuevas entren por arriba y bajen a su lugar)
  const at = (t, side = 0) => { const p = P(t, side * 0.035); return { x: p.x, y: p.y, rz: A * t }; };
  g.userData = { slots, makeRound, follower, at, top: P(0, 0), bottom: P(1, 0), shell, CAP };
  return g;
}

// ---------------------------------------------------------------------------------------------
// Partículas: humo, fuego, chispas y destellos (sprites que siempre miran a la cámara).
// ---------------------------------------------------------------------------------------------
export class Fx {
  constructor(stage) {
    this.stage = stage; this.list = []; this.emitters = new Set();
    this.group = new THREE.Group(); stage.scene.add(this.group);
    this.running = null;
  }
  // p, v: Vector3 · size → size2 · c0 → c1 · add (brilla) · up: empuje hacia arriba · grav · drag · stretch: se estira con la velocidad
  add({ p, v = new THREE.Vector3(), size = 1, size2 = size * 2, life = 1, c0 = 0xffffff, c1 = c0, alpha = 0.8, add = false, up = 0, grav = 0, drag = 1, spin = rnd(-1, 1), delay = 0, stretch = 0, fadeIn = 0.12, tex = null }) {
    const map = tex || (add ? glowTexture() : puffTex(1 + ((Math.random() * 4) | 0)));
    const mat = new THREE.SpriteMaterial({ map, color: c0, transparent: true, depthWrite: false, opacity: 0, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, rotation: rnd(0, 6.28) });
    const s = new THREE.Sprite(mat);
    s.position.copy(p); s.scale.setScalar(size); s.visible = false;
    this.group.add(s);
    this.list.push({ s, v: v.clone(), size, size2, life, age: -delay, c0: new THREE.Color(c0), c1: new THREE.Color(c1), alpha, up, grav, drag, spin, stretch, fadeIn });
    this.start();
  }
  // Algo que suelta partículas cada cuadro mientras fn(dt) no regrese false.
  emit(fn) { this.emitters.add(fn); this.start(); }
  start() {
    if (this.running) return;
    const tmp = new THREE.Color();
    this.running = this.stage.animate((dt) => {
      for (const e of [...this.emitters]) if (e(dt) === false) this.emitters.delete(e);
      for (const q of this.list) {
        q.age += dt;
        if (q.age < 0) continue;
        const k = q.age / q.life;
        q.s.visible = true;
        q.v.y += (q.up + q.grav) * dt;
        q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
        q.s.position.addScaledVector(q.v, dt);
        const sz = q.size + (q.size2 - q.size) * ease.out(clamp(k, 0, 1));
        if (q.stretch) {
          const sp = Math.hypot(q.v.x, q.v.y);
          q.s.scale.set(sz * (1 + sp * q.stretch), sz, 1);
          q.s.material.rotation = Math.atan2(q.v.y, q.v.x);
        } else { q.s.scale.set(sz, sz, 1); q.s.material.rotation += q.spin * dt; }
        tmp.copy(q.c0).lerp(q.c1, clamp(k, 0, 1));
        q.s.material.color.copy(tmp);
        const fi = clamp(k / q.fadeIn, 0, 1), fo = clamp((1 - k) / 0.55, 0, 1);
        q.s.material.opacity = q.alpha * fi * fo;
      }
      const alive = [];
      for (const q of this.list) { if (q.age >= q.life) { this.group.remove(q.s); q.s.material.dispose(); } else alive.push(q); }
      this.list = alive;
      if (!alive.length && !this.emitters.size) { this.running = null; return false; }
      return true;
    });
  }
  done() { return this.running || Promise.resolve(); }
  clear() { for (const q of this.list) { this.group.remove(q.s); q.s.material.dispose(); } this.list = []; this.emitters.clear(); }
}

// Explosión: destello, bola de fuego, humo negro, chispas y polvo. sc = tamaño.
export function explode(fx, s, p, sc = 1, { ground = p.y } = {}) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  fx.add({ p: p.clone(), size: 0.3 * sc, size2: 3.4 * sc, life: 0.28, c0: 0xffffff, c1: 0xffb347, alpha: 1, add: true, fadeIn: 0.05 });
  fx.add({ p: p.clone(), size: 0.5 * sc, size2: 2.4 * sc, life: 0.42, c0: 0xfff3c0, c1: 0xff6a10, alpha: 1, add: true, fadeIn: 0.05 });
  for (let i = 0; i < 24; i++) {
    const d = V(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize();
    fx.add({ p: p.clone().addScaledVector(d, 0.15 * sc), v: d.multiplyScalar(rnd(2, 6) * sc), size: rnd(0.5, 0.9) * sc, size2: rnd(1.5, 2.4) * sc, life: rnd(0.35, 0.7),
      c0: 0xfff0a8, c1: 0xb3260a, alpha: 0.95, add: true, drag: 3.2, up: 1.5 * sc, delay: rnd(0, 0.06), fadeIn: 0.05 });
  }
  // humo: sale hacia los lados y arriba (no tapa lo que está en medio)
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd(-0.1, 0.1), up = rnd(0.05, 0.5);
    const d = V(Math.cos(a), up, Math.sin(a) * 0.4).normalize();
    const gv = 96 + ((Math.random() * 40) | 0);
    fx.add({ p: p.clone().addScaledVector(d, rnd(1, 1.35) * sc), v: d.multiplyScalar(rnd(1.6, 3.2) * sc), size: rnd(0.7, 1.1) * sc, size2: rnd(2, 3) * sc, life: rnd(1.1, 1.8),
      c0: (gv << 16) | ((gv - 6) << 8) | (gv - 12), c1: 0xa39d95, alpha: 0.36, drag: 2.2, up: 0.5 * sc, delay: rnd(0.12, 0.3), fadeIn: 0.15 });
  }
  for (let i = 0; i < 46; i++) {
    const d = V(rnd(-1, 1), rnd(0.1, 1.3), rnd(-0.5, 1)).normalize();
    fx.add({ p: p.clone(), v: d.multiplyScalar(rnd(6, 15) * sc), size: rnd(0.05, 0.1) * sc, size2: 0.03 * sc, life: rnd(0.5, 1.2), c0: 0xffe9a0, c1: 0xff5a10, alpha: 1, add: true,
      grav: -14 * sc, drag: 1.2, stretch: 0.09 / sc, fadeIn: 0.02 });
  }
  // polvo a ras del piso
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    fx.add({ p: V(p.x, ground + 0.1 * sc, p.z), v: V(Math.cos(a) * 5 * sc, 0.3, Math.sin(a) * 3 * sc), size: 0.6 * sc, size2: 2.2 * sc, life: rnd(1, 1.6), c0: 0x9c8466, c1: 0x7a6a58, alpha: 0.55, drag: 3, delay: 0.05 });
  }
  // luz de la explosión
  s.flashLight.color.set(0xff8a2a);
  s.flashLight.position.copy(p).add(V(0, 0.5 * sc, 1.5 * sc));
  s.flashLight.distance = 40 * sc;
  s.tween(700, (e) => { s.flashLight.intensity = 260 * sc * sc * (1 - e); }, ease.out).then(() => { s.flashLight.intensity = 0; });
  // onda expansiva en el piso
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, ground + 0.02, p.z);
  s.scene.add(ring);
  s.tween(520, (e) => { ring.scale.setScalar(0.2 + e * 5.5 * sc); ring.material.opacity = 0.9 * (1 - e); }, ease.out).then(() => { s.scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); });
}

// Humo de bengala que sale de un punto (pos() da el punto en el mundo) mientras on() sea true.
export function flareSmoke(fx, pos, { color = 0xe2321e, color2 = 0xff8a70, rate = 26, sc = 1, on = () => true, wind = 0.35 } = {}) {
  let acc = 0;
  fx.emit((dt) => {
    if (!on()) return false;
    acc += dt * rate;
    while (acc >= 1) {
      acc -= 1;
      const p = pos();
      const c0 = new THREE.Color(color).lerp(new THREE.Color(color2), Math.random() * 0.5);
      fx.add({ p: p.clone().add(new THREE.Vector3(rnd(-0.05, 0.05), 0, rnd(-0.05, 0.05)).multiplyScalar(sc)), v: new THREE.Vector3(rnd(-0.6, 0.6) + wind, rnd(1.1, 2.1), rnd(-0.4, 0.4)).multiplyScalar(sc),
        size: 0.3 * sc, size2: rnd(1.8, 3.2) * sc, life: rnd(1.8, 3), c0, c1: new THREE.Color(color).lerp(new THREE.Color(0xc9b4ac), 0.65), alpha: 0.5, drag: 0.7, up: 0.3 * sc, fadeIn: 0.1 });
    }
    return true;
  });
}

// Sombra que se ve sobre lo que haya detrás (piso invisible que solo muestra sombras).
export function shadowCatcher(size = 10, opacity = 0.45) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  return m;
}

export { rng, rod };

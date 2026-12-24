// StreamV2 — overlays con piezas renderizadas en Blender (imágenes y videos con fondo transparente en /fx/ov).
// Mismo uso que los 3D de antes: los números, nombres y fotos siguen siendo en vivo (HTML encima de la imagen).
//   OvImg.podium(caja)  → { spots(), bump(lugar, grande) }      cajas militares 1 · 2 · 3
//   OvImg.trophy(caja)  → { photoAt(), squash, record(rareza) }  sartén clavada en una caja
//   OvImg.medal(caja)   → { flip() }                              placas militares (se mecen con un video)
(function () {
  const BASE = '/fx/ov/';
  const css = `
  .ovi { position: absolute; inset: 0; pointer-events: none; }
  .ovi > img, .ovi > video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; }
  .ovi > video { opacity: 0; }
  .ovi.playing > video { opacity: 1; }
  .ovi.playing > img.still { opacity: 0; }
  .ovi.shake > img { animation: oviShake .5s cubic-bezier(.36,.07,.19,.97); }
  @keyframes oviShake { 10%, 90% { transform: translate(-1px, 1px); } 20%, 80% { transform: translate(3px, -2px); } 30%, 50%, 70% { transform: translate(-5px, 2px) rotate(-.6deg); } 40%, 60% { transform: translate(5px, -1px) rotate(.6deg); } }
  .ovi.drop > img { animation: oviDrop .7s cubic-bezier(.3,1.6,.5,1); }
  @keyframes oviDrop { 0% { transform: translateY(-60%) rotate(-6deg); opacity: 0; } 40% { opacity: 1; } }
  .ovi .glint { position: absolute; inset: 0; background: linear-gradient(105deg, transparent 35%, rgba(255,240,200,.55) 50%, transparent 65%) -150% 0 / 250% 100% no-repeat; mix-blend-mode: screen; opacity: 0; }
  .ovi.flash .glint { animation: oviGlint .9s ease-out; }
  @keyframes oviGlint { 0% { opacity: 1; background-position: -150% 0; } 100% { opacity: 1; background-position: 150% 0; } }
  .ovi-hop { animation: oviHop .6s cubic-bezier(.3,1.7,.5,1); }
  @keyframes oviHop { 0% { transform: translateY(-100%); } 35% { transform: translateY(-118%) scale(1.06); } 100% { transform: translateY(-100%); } }
  .ovi-spark { position: absolute; z-index: 6; width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: radial-gradient(circle, #fff6c8, #ffb81c 55%, transparent 70%); pointer-events: none;
    animation: oviSpark var(--d, .8s) cubic-bezier(.2,.8,.4,1) forwards; }
  @keyframes oviSpark { to { transform: translate(var(--x), var(--y)) scale(.3); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .ovi *, .ovi-hop, .ovi-spark { animation: none !important; } }`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // Pone las piezas en `host` (reemplaza al canvas 3D de antes si es uno).
  function mount(host, still, video) {
    const box = document.createElement('div'); box.className = 'ovi';
    box.innerHTML = `<img class="still" alt="" src="${BASE + still}">${video ? `<video muted playsinline preload="auto" src="${BASE + video}"></video>` : ''}<span class="glint"></span>`;
    if (host.tagName === 'CANVAS') host.replaceWith(box); else host.prepend(box);
    return box;
  }
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  // chispitas que salen de un punto (en px dentro de `host`)
  function sparks(host, x, y, n = 14, color) {
    if (document.hidden) return;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i'); s.className = 'ovi-spark';
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 90;
      s.style.cssText = `left:${x}px;top:${y}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 30}px;--d:${0.5 + Math.random() * 0.5}s${color ? `;background:${color}` : ''}`;
      host.appendChild(s);
      setTimeout(() => s.remove(), 1100);
    }
  }
  const size = (el) => { const r = el.getBoundingClientRect(); return [r.width || el.offsetWidth, r.height || el.offsetHeight]; };

  // Dónde quedan las cosas en cada imagen (sale del render: 0..1 del ancho y del alto)
  const PODIO = [{ top: [0.5, 0.4019], face: [0.5, 0.5972] }, { top: [0.2082, 0.5097], face: [0.1894, 0.654] }, { top: [0.7907, 0.5777], face: [0.81, 0.6899] }];
  const SARTEN = { photo: [0.3835, 0.2844], squash: 0.878 };

  function podium(host) {
    const parent = host.parentElement || host;
    const box = mount(host, 'podio.webp');
    const spots = () => {
      const [w, h] = size(box);
      return PODIO.map((p) => ({ top: [p.top[0] * w, p.top[1] * h], face: [p.face[0] * w, p.face[1] * h] }));
    };
    function bump(pos, big = false) {
      const who = parent.querySelector(`[data-pos="${pos}"]`);
      if (who) restart(who, 'ovi-hop');
      const sp = spots()[pos];
      if (sp) sparks(parent, sp.top[0], sp.top[1] - 10, big ? 18 : 9);
      if (big) restart(box, 'shake');
      return Promise.resolve();
    }
    return { spots, bump, resize() {} };
  }
  function trophy(host) {
    const parent = host.parentElement || host;
    const box = mount(host, 'sarten.webp');
    const photoAt = () => { const [w, h] = size(box); return [SARTEN.photo[0] * w, SARTEN.photo[1] * h]; };
    function record() {
      restart(box, 'drop');
      setTimeout(() => { restart(box, 'shake'); restart(box, 'flash'); const [x, y] = photoAt(); sparks(parent, x, y + 40, 20); }, 420);
      return Promise.resolve();
    }
    return { photoAt, squash: SARTEN.squash, record, resize() {} };
  }
  function medal(host) {
    const box = mount(host, 'placas.webp', 'placas-swing.webm');
    const v = box.querySelector('video');
    let busy = false;
    async function flip() {
      if (busy || !v) return;
      busy = true;
      try { v.currentTime = 0; await v.play(); box.classList.add('playing'); restart(box, 'flash'); await new Promise((r) => { v.onended = r; setTimeout(r, 2500); }); } catch { /* sin video: solo el brillo */ restart(box, 'flash'); }
      box.classList.remove('playing');
      busy = false;
    }
    return { flip, resize() {} };
  }
  window.OvImg = { podium, trophy, medal, sparks, BASE };
})();

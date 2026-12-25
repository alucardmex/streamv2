// StreamV2 — temporada navideña en los overlays: luces de colores en la orilla, nieve que cae adentro
// y gorro de Santa en lugar de la corona del #1. Se prende en el panel (Overlays → Temporada navideña);
// en "Automática" va del 1 de diciembre al 6 de enero. ?temporada=0 la apaga en un link, ?temporada=navidad la prende.
// Cada overlay la carga al final; window.SEASON_BOX = false quita las luces y la nieve (las alertas solo usan el gorro).
(() => {
  const P = new URLSearchParams(location.search);
  const S = (window.Season = { on: false, cfg: { mode: 'auto', sounds: true, snow: true, hats: true, lights: true } });
  const inSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
  S.active = (c = S.cfg) => {
    const q = P.get('temporada');
    if (q === '0') return false;
    if (q === 'navidad') return true;
    return c.mode === 'navidad' || (c.mode === 'auto' && inSeason());
  };

  const css = document.createElement('style');
  css.textContent = `
    .sx-layer { position: fixed; z-index: 50; pointer-events: none; }
    .sx-lights { position: absolute; left: -6px; top: -25px; height: 40px; overflow: visible; }
    .sx-lights .w { fill: none; stroke: #1c3b22; stroke-width: 2.2; }
    /* parpadeo de prender y apagar (cambia 2 veces por vuelta, no en cada cuadro: casi no gasta) */
    .sx-lights .bk { animation: sxTw 1.6s step-end infinite; }
    .sx-lights .s { fill: #3b4a3a; }
    @keyframes sxTw { 0% { opacity: 1; } 50% { opacity: .45; } }
    .sx-snow { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 20px; }
    .sx-hatted { color: transparent !important; text-shadow: none !important; -webkit-text-fill-color: transparent; filter: drop-shadow(0 4px 5px rgba(0,0,0,.45)) !important;
      background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 100'%3E%3Cdefs%3E%3ClinearGradient id='r' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23ff4d4d'/%3E%3Cstop offset='1' stop-color='%23a80f1d'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d='M14 78 C22 44 44 10 74 8 C92 7 104 18 106 32 C96 26 86 26 80 34 C88 46 94 60 96 74 Z' fill='url(%23r)'/%3E%3Cpath d='M74 8 C60 12 48 24 40 40' stroke='%23ff8a8a' stroke-width='4' fill='none' opacity='.5' stroke-linecap='round'/%3E%3Crect x='4' y='66' width='104' height='26' rx='13' fill='%23f4f7fb'/%3E%3Cpath d='M8 74 h96' stroke='%23d7dfe8' stroke-width='5' stroke-linecap='round' stroke-dasharray='1 9'/%3E%3Ccircle cx='106' cy='33' r='12' fill='%23f4f7fb'/%3E%3Ccircle cx='103' cy='30' r='4' fill='%23fff'/%3E%3C/svg%3E") center 70% / 135% no-repeat; }
  `;
  document.head.appendChild(css);

  // Gorro de Santa: la corona 👑 del #1 se cambia por un gorro (misma posición y animación).
  const CROWNS = '.mv-crown, .lg-crown, .crown';
  function hats() {
    const want = S.on && S.cfg.hats;
    document.querySelectorAll(CROWNS).forEach((el) => {
      const isCrown = el.textContent.trim() === '👑';
      el.classList.toggle('sx-hatted', want && isCrown);
    });
  }
  // (los overlays cambian números muy seguido: se revisa como mucho 4 veces por segundo)
  let hatT = 0;
  new MutationObserver(() => { if (!hatT) hatT = setTimeout(() => { hatT = 0; hats(); }, 250); }).observe(document.body, { childList: true, subtree: true });

  // Luces y nieve sobre la caja principal del overlay.
  let layer = null, svg = null, canvas = null, flakes = [], raf = 0, lastRect = '';
  const COLORS = ['#ff3b3b', '#ffd23f', '#2ee66b', '#3aa8ff', '#ff7ad9'];
  const boxEl = () => {
    const root = document.getElementById('root');
    const el = root?.firstElementChild;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 60 && r.height > 36 ? el : null;
  };
  function drawLights(w) {
    const sag = 12, span = Math.max(90, Math.min(140, w / Math.max(2, Math.round(w / 120))));
    const n = Math.max(2, Math.round(w / span));
    const seg = w / n;
    let d = 'M0 6';
    for (let i = 0; i < n; i++) d += ` Q${(i + 0.5) * seg} ${6 + sag * 2} ${(i + 1) * seg} 6`;
    let bulbs = '';
    let k = 0;
    for (let i = 0; i < n; i++) {
      for (const t of [0.22, 0.5, 0.78]) {
        const x = (i + t) * seg;
        const y = 6 + 4 * sag * t * (1 - t); // altura del cable en ese punto
        const col = COLORS[k % COLORS.length];
        bulbs += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect class="s" x="-2.6" y="-1" width="5.2" height="5" rx="1"/><g class="bk" style="animation-delay:${(-(k * 0.37) % 1.6).toFixed(2)}s"><ellipse cx="0" cy="9.5" rx="8.5" ry="10.5" fill="${col}" opacity=".3"/><ellipse cx="0" cy="9.5" rx="4.6" ry="6.6" fill="${col}"/></g><ellipse cx="-1.4" cy="7.6" rx="1.2" ry="2" fill="#fff" opacity=".6"/></g>`;
        k++;
      }
    }
    return `<svg class="sx-lights" viewBox="-6 0 ${w + 12} 40" style="width:${w + 12}px"><path class="w" d="${d}"/>${bulbs}</svg>`;
  }
  function snowStep() {
    raf = 0;
    if (!canvas || !S.on || !S.cfg.snow) return;
    const c = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (const f of flakes) {
      f.y += f.v; f.x += Math.sin((f.y + f.p) / 26) * 0.35;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      c.globalAlpha = f.a;
      c.beginPath(); c.arc(f.x, f.y, f.r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    if (!document.hidden) setTimeout(() => { if (!raf) raf = requestAnimationFrame(snowStep); }, 40);
  }
  function place() {
    const on = S.on && window.SEASON_BOX !== false && (S.cfg.lights || S.cfg.snow);
    const el = on ? boxEl() : null;
    // Un poco de espacio arriba para que las luces cuelguen sin tapar el título.
    const stg = document.getElementById('stage');
    if (stg) {
      if (stg.dataset.sxPt == null) stg.dataset.sxPt = parseFloat(getComputedStyle(stg).paddingTop) || 0;
      stg.style.paddingTop = el && S.cfg.lights ? Math.max(Number(stg.dataset.sxPt), 26) + 'px' : '';
    }
    if (!el) { layer?.remove(); layer = null; lastRect = ''; return; }
    const r = el.getBoundingClientRect();
    const key = [r.left, r.top, r.width, r.height, S.cfg.lights, S.cfg.snow].map((x) => (typeof x === 'number' ? Math.round(x) : x)).join(',');
    if (!layer) { layer = document.createElement('div'); layer.className = 'sx-layer'; document.body.appendChild(layer); }
    if (key === lastRect) return;
    lastRect = key;
    Object.assign(layer.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const radius = getComputedStyle(el).borderRadius;
    layer.innerHTML = (S.cfg.snow ? `<canvas class="sx-snow" style="border-radius:${radius}"></canvas>` : '') + (S.cfg.lights ? drawLights(Math.round(r.width)) : '');
    // Las luces cuelgan arriba de la caja; si no hay espacio arriba, se bajan lo justo para que se vea el cable.
    const lt = layer.querySelector('.sx-lights');
    if (lt) lt.style.top = -Math.round(Math.min(25, Math.max(8, r.top - 1))) + 'px';
    canvas = layer.querySelector('canvas');
    if (canvas) {
      canvas.width = Math.round(r.width);
      canvas.height = Math.round(r.height);
      const n = Math.round(Math.min(60, (r.width * r.height) / 6500));
      flakes = Array.from({ length: n }, () => ({ x: Math.random() * r.width, y: Math.random() * r.height, r: 0.8 + Math.random() * 2, v: 0.35 + Math.random() * 0.8, a: 0.35 + Math.random() * 0.5, p: Math.random() * 200 }));
      if (!raf) raf = requestAnimationFrame(snowStep);
    }
  }
  setInterval(place, 1000);
  // al volver a verse (OBS prende la fuente) la nieve sigue
  document.addEventListener('visibilitychange', () => { if (!document.hidden && canvas && !raf) raf = requestAnimationFrame(snowStep); });

  S.set = (c) => {
    S.cfg = { ...S.cfg, ...(c || {}) };
    S.on = S.active();
    document.documentElement.classList.toggle('navidad', S.on);
    hats();
    lastRect = '';
    place();
  };
  const sock = typeof socket !== 'undefined' ? socket : window.io?.();
  sock?.on('config', (c) => S.set(c.settings?.season));
  S.set();
})();

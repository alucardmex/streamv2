// StreamV2 — los textos fijos de cada overlay, para que el usuario los cambie desde el panel.
// Cada texto: [id, para qué es (se ve en el panel), texto de siempre, marcadores que acepta].
// Lo usan el servidor (valores de siempre), el panel (editor) y los overlays (mostrarlos).
// En los ajustes se guarda null = el de siempre, '' = no mostrarlo, o el texto que escribió el usuario.
(() => {
  const RANK = [
    ['empty', 'Cuando todavía no hay nadie', '¡Sé el primero en aparecer aquí!'],
    ['wait', 'Primer lugar vacío', '¿Quién será el primero?'],
    ['slot', 'Lugar vacío', '¿Quién será?'],
    ['mvp', 'Etiqueta del #1', 'MVP'],
    ['gap', 'Lo que le falta al #2 para alcanzar al #1', '{nombre} está a {falta}', ['nombre', 'falta']],
  ];
  globalThis.OV_TEXTS = {
    tree: [
      ['cta', 'Lo que falta para llenarlo', 'Faltan {faltan} 💎 para prender la estrella ⭐', ['faltan', 'meta', 'total']],
      ['done', 'Cuando se llena', '⭐ ¡Estrella encendida! Gracias a todos'],
      ['top', 'Antes de quien ha dado más', '👑 Más generoso:'],
      ['empty', 'Cuando todavía no hay regalos', 'Cada regalo que te manden cuelga en el árbol con tu foto 🎁'],
      ['round', 'Número de árbol', 'ÁRBOL #{n}', ['n']],
      ['complete', 'Etiqueta cuando se llena', '¡COMPLETO!'],
      ['banner', 'Letrero cuando se llena', '¡ÁRBOL COMPLETO!'],
      ['star', 'Quién puso la estrella', '⭐ La estrella la puso {nombre}', ['nombre']],
      ['plus', 'Diamantes de quien dona (en grande)', '+{diamantes} 💎', ['diamantes', 'nombre']],
      ['floor', 'Nombre en los regalos del piso', '{nombre} +{diamantes} 💎', ['nombre', 'diamantes']],
    ],
    followers: [
      ['left', 'Lo que falta', 'Faltan {faltan}', ['faltan', 'meta']],
      ['goal', 'La meta', 'Meta {meta}', ['meta']],
      ['done', 'Meta cumplida (abajo)', '¡Meta cumplida! 🎉'],
      ['pct', 'Porcentaje (estilo Círculo)', '{pct}% de {meta}', ['pct', 'meta']],
      ['follow', 'Seguidor nuevo', '{nombre} te sigue', ['nombre']],
      ['win', 'Letrero de meta cumplida', '¡META CUMPLIDA!'],
    ],
    jar: [
      ['cta', 'Lo que falta para la meta', 'Faltan {faltan} 💎 para la meta', ['faltan', 'meta', 'total']],
      ['done', 'Cuando se cumple (abajo)', '¡Meta cumplida! Gracias 💎'],
      ['win', 'Letrero de meta cumplida', '¡META CUMPLIDA!'],
      ['last', 'Último regalo', '{nombre} echó {diamantes} 💎', ['nombre', 'diamantes']],
      ['empty', 'Cuando todavía no hay regalos', 'Cada regalo llena el frasco 💎'],
    ],
    heart: [
      ['cta', 'Lo que falta para la meta', 'Faltan {faltan} taps para la meta', ['faltan', 'meta', 'total']],
      ['level', 'Nivel', 'NIVEL {n}', ['n']],
      ['win', 'Letrero de meta cumplida', '¡META DE TAPS!'],
      ['top', 'Quién da más taps', '👑 {nombre} va ganando', ['nombre']],
    ],
    likes: RANK,
    gifts: RANK,
    topGift: [
      ['record', 'Sello de nuevo récord', '¡Nuevo récord!'],
      ['sent', 'Antes del regalo', 'mandó'],
    ],
    timer: [
      ['over', 'Cuando llega a cero', '¡TIEMPO!'],
      ['overSub', 'Debajo, cuando se acaba', 'Se acabó el tiempo'],
      ['paused', 'En pausa', 'En pausa'],
    ],
    matches: [
      ['wwcd', 'Frase al ganar', 'Winner winner chicken dinner'],
      ['streak', 'Racha', 'Racha'],
      ['rate', 'Porcentaje de victorias', 'Win'],
    ],
  };
  const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const def = (key, id) => (globalThis.OV_TEXTS[key] || []).find((x) => x[0] === id)?.[2] ?? '';
  // El texto como lo escribió el usuario (o el de siempre).
  globalThis.ovTextRaw = (texts, key, id) => (typeof texts?.[id] === 'string' ? texts[id] : def(key, id));
  // Texto listo para la página: se escapa lo que escribió el usuario y los {marcadores} se cambian por su valor (HTML).
  globalThis.ovText = (texts, key, id, vars = {}) =>
    escH(globalThis.ovTextRaw(texts, key, id)).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  // Igual pero en texto plano (para dibujar en canvas).
  globalThis.ovTextPlain = (texts, key, id, vars = {}) =>
    globalThis.ovTextRaw(texts, key, id).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
})();

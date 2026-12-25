// StreamV2 — servidor local
// Se conecta a tu TikTok LIVE y reparte los eventos (regalos, likes, chat)
// al panel de control y a los overlays por socket.io.
// Lo arranca la app de escritorio (electron/main.js); también funciona con `node server.js`.

import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
  UserOfflineError,
} from 'tiktok-live-connector';
import { synthesize, listVoices, VoiceError, FISH_MODELS } from './tts.js';
import { KickConnection } from './kick.js';
import './public/texts.js'; // globalThis.OV_TEXTS: los textos fijos de cada overlay

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3939;
const HOST = '127.0.0.1';
// En la app de escritorio los datos viven en la carpeta del usuario (%APPDATA%\\StreamV2),
// así sobreviven a las actualizaciones.
const DESKTOP = Boolean(process.env.STREAMV2_DESKTOP);
export const DATA_DIR = process.env.STREAMV2_DATA_DIR || __dirname;
fs.mkdirSync(DATA_DIR, { recursive: true });
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const RANKING_FILE = path.join(DATA_DIR, 'ranking.json');

// ---------------------------------------------------------------------------
// Configuración (se guarda en config.json)
// ---------------------------------------------------------------------------
const DEFAULT_CONFIG = {
  username: '',
  signApiKey: '',
  autoConnect: false,
  // Plataformas prendidas: puedes usar TikTok, Kick o las dos al mismo tiempo.
  tiktokOn: true,
  kickOn: false,
  kickChannel: '',
  kickAuto: false, // reconectar Kick al abrir la app
  // API key de Fish Audio. Nunca se manda al navegador.
  voiceKeys: { fish: '' },
  settings: {
    // Todo lo de Kick va aparte (su pestaña en el panel). Usa las mismas voces, filtros y volúmenes de Voz.
    kick: {
      tts: {
        readChat: true, readKicks: true, readSubs: true, readFollows: true,
        kicksFormat: 'Gracias {nombre} por {cantidad} Kicks',
        subFormat: 'Gracias {nombre} por suscribirte',
        giftSubFormat: 'Gracias {nombre} por regalar {cantidad} subs',
        followFormat: '{nombre} te empezó a seguir en Kick',
      },
      alerts: { showKicks: true, showSubs: true, showFollows: true, minKicks: 1 },
      // Lo que suma cada cosa de Kick al mismo contador de tiempo (segundos).
      timer: { perKick: 10, sub: 300, follow: 30, chat: 0 },
    },
    // Al empezar un live nuevo (otra sala de TikTok) se borran comentarios, likes, diamantes y rankings del anterior.
    resetOnNewLive: true,
    voices: {
      // Tus voces de Fish Audio: { id, name, voice (ID de Fish), cover, author, emotion, speed, volume (0 a 2 = 200%) }
      characters: [],
      // Qué voz habla en cada momento. Vacío = voz de respaldo del navegador.
      assign: { chat: '', gift: '', bigGift: '', follow: '', share: '' },
      // Voces especiales por usuario de TikTok: { user, characterId, gifts }
      userVoices: [],
      bigGiftMin: 100,
      model: 's2.1-pro',
      // Si Fish Audio falla, se lee con la voz del navegador para no quedarse callado.
      fallback: true,
    },
    tts: {
      enabled: true,
      readChat: true,
      readGifts: true,
      readFollows: false,
      readShares: false,
      readSubs: true, // Super Fans (suscripciones) de TikTok
      voice: '',
      rate: 1.05,
      pitch: 1,
      volume: 1,
      // Volumen de cada tipo, encima del volumen general (1 = igual que el general).
      volumes: { chat: 1, gift: 1, bigGift: 1, follow: 1, share: 1 },
      chatFormat: '{nombre} dice: {mensaje}',
      giftFormat: 'Gracias {nombre} por {cantidad} {regalo}',
      followFormat: '{nombre} te empezó a seguir',
      shareFormat: '{nombre} compartió el live',
      subFormat: 'Gracias {nombre} por hacerte Super Fan',
      ignorePrefix: '!',
      maxLength: 150,
      maxQueue: 8,
      ignoreLinks: true,
      stripEmojis: true,
      sameUserCooldown: 0,
      delay: 0, // segundos de pausa entre un mensaje y el siguiente
      blockedWords: '',
      blockedUsers: '',
      onlyUsers: '',
      onlyFollowers: false, // el bot solo lee comentarios de quien te sigue (tus moderadores también pasan)
      readUsername: true,
    },
    alerts: {
      minDiamonds: 1,
      duration: 6,
      sound: true,
      volume: 0.6,
      showFollows: true,
      showShares: false,
      // Diseño de las alertas: 'botin' (foto, nombre y cantidad; el color dice qué tan grande es) o 'clasica'.
      style: 'botin',
      // Efecto con el que entran las alertas Botín: luz, explosion, portal, fuego, relampago, neon o aleatorio.
      effect: 'luz',
      // Otras alertas además de los regalos.
      showSubs: true, // Super Fans (suscripciones) de TikTok
      showLikeGoals: true, // metas de likes
      likeGoalEvery: 5000,
      showChests: true, // cofres
      showJoins: false, // bienvenida a quien entra al live (en lives con mucha gente pueden ser muchas)
      // Sonido de cada alerta: un sonido incluido o 'file:<archivo>' (uno tuyo), y su volumen (1 = el general).
      sounds: {
        regalo: { s: 'campana', v: 1 }, epico: { s: 'campana', v: 1 }, legendario: { s: 'campana', v: 1 }, mitico: { s: 'campana', v: 1 },
        follow: { s: 'campana', v: 1 }, share: { s: 'campana', v: 1 }, sub: { s: 'fanfarria', v: 1 },
        likes: { s: 'magia', v: 1 }, cofre: { s: 'moneda', v: 1 }, join: { s: 'burbuja', v: 0.8 },
      },
      soundFiles: [], // tus sonidos subidos: [{ file, name }]
      // Alertas con tu propio video, foto o GIF para un regalo o desde cierta cantidad de diamantes.
      // Lo que no tenga una propia usa la animación de siempre.
      custom: [],
    },
    // Temporada (adornos de los overlays y las alertas). mode: 'auto' (del 1 de diciembre al 6 de enero), 'navidad' o 'off'.
    season: { mode: 'auto', sounds: true, snow: true, hats: true, lights: true },
    // Escenas: varios overlays en un solo link (para tener una sola fuente de navegador).
    scenes: [],
    ranking: {
      top: 5,
    },
    // Estilo de cada overlay. El panel los cambia y OBS se actualiza solo.
    overlays: {
      // anim: movimiento continuo (idle), efecto al cambiar (change), intensidad,
      // números que suben (counters) y resaltar a quien sube de puesto (rankUp).
      likes: { titleStyle: { px: 0, color: '', font: '' }, style: 'mvp', title: '❤️ Top taps', showTitle: true, top: 5, bg: true, text: { name: { font: '', size: 1, color: '' }, value: { font: '', size: 1, color: '' } }, anim: { on: true, idle: 'ola', change: 'pop', intensity: 'normal', counters: true, rankUp: true } },
      gifts: { titleStyle: { px: 0, color: '', font: '' }, style: 'mvp', title: '💎 Top regalos', showTitle: true, top: 5, bg: true, text: { name: { font: '', size: 1, color: '' }, value: { font: '', size: 1, color: '' } }, anim: { on: true, idle: 'ola', change: 'pop', intensity: 'normal', counters: true, rankUp: true } },
      // Contador de tiempo (subathon): cada interacción suma (o resta, con número negativo) segundos.
      timer: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'digital', title: 'Tiempo restante', showTitle: true, bg: true, showAdds: true,
        start: 3600, perDiamond: 10, likesEvery: 100, likesSecs: 10, follow: 30, share: 15, chat: 0, max: 0, whilePaused: false,
        superFan: 300, // segundos por cada Super Fan (suscripción) de TikTok
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal', counters: true },
      },
      // Marcador de partidas de PUBG Mobile (pollos y derrotas), lo llevas tú desde el panel.
      matches: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'marcador', title: 'Partidas de hoy', showTitle: true, bg: true,
        winLabel: 'Pollos', lossLabel: 'Derrotas', showStreak: true, showRate: true, goal: 0,
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal', counters: true },
      },
      // Camino a Conquistador (PUBG Mobile): rango, puntos, promoción a As y cuenta regresiva.
      rank: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'completo', title: 'Camino a Conquistador', showTitle: true, bg: true, showTimer: true, showPath: true,
        start: '', end: '', // fecha y hora de inicio y fin del reto (hora de tu computadora)
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal', counters: true },
      },
      // Cuenta regresiva a una fecha y hora (por ejemplo, cuándo empieza un juego).
      countdown: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'vice', title: 'Jugamos GTA 6 en', showTitle: true, bg: true, showLabels: true,
        target: '', // fecha y hora, p. ej. "2026-11-19T12:00" (hora de tu computadora)
        endText: '¡A jugar!',
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal' },
      },
      // Árbol de regalos: se llena de esferas con cada regalo; al llegar a la meta se prende la estrella.
      tree: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'pino', spin: 20, title: '🎄 Árbol de regalos', showTitle: true, bg: true, goal: 5000, showBar: true, showLast: true, resetOnNewLive: true,
        // Tamaño (en %) de las fotos en el árbol, de los regalos del piso y de la imagen del regalo junto a la foto.
        photoSize: 100, floorSize: 100, giftSize: 100,
        text: { name: { font: '', size: 1, color: '' }, value: { font: '', size: 1, color: '' }, msg: { font: '', size: 1, color: '' } },
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal', counters: true },
      },
      // Cargador 3D (antes Frasco de diamantes): meta de diamantes del live; se va llenando de balas.
      jar: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'laton', title: '💎 Meta de diamantes', showTitle: true, bg: true, goal: 10000, showLast: true,
        text: { name: { font: '', size: 1, color: '' }, value: { font: '', size: 1, color: '' }, msg: { font: '', size: 1, color: '' } },
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal', counters: true },
      },
      // Boost 3D (antes Corazón de taps): se llena con los taps del live; al llenarse sube de nivel.
      heart: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'naranja', title: '⚡ Meta de taps', showTitle: true, bg: true, goal: 10000, showTop: true,
        text: { name: { font: '', size: 1, color: '' }, value: { font: '', size: 1, color: '' }, msg: { font: '', size: 1, color: '' } },
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal', counters: true },
      },
      // Seguidores de tu cuenta de TikTok, con meta.
      followers: {
        titleStyle: { px: 0, color: '', font: '' },
        style: 'tarjeta', title: 'Seguidores', showTitle: true, bg: true, goal: 1000, showGoal: true, showLast: true,
        text: { name: { font: '', size: 1, color: '' }, value: { font: '', size: 1, color: '' }, msg: { font: '', size: 1, color: '' } },
        anim: { on: true, idle: 'ninguno', change: 'pop', intensity: 'normal', counters: true },
      },
      topGift: { titleStyle: { px: 0, color: '', font: '' }, style: 'leyenda', title: 'Regalo más caro del stream', showTitle: true, bg: true, swap: 4, text: { name: { font: '', size: 1, color: '' }, gift: { font: '', size: 1, color: '' }, value: { font: '', size: 1, color: '' } }, anim: { on: true, idle: 'brillo', change: 'pop', intensity: 'normal', counters: true } },
    },
  },
};
// Los textos fijos de cada overlay se pueden cambiar: null = el de siempre, '' = no mostrarlo.
for (const [key, list] of Object.entries(globalThis.OV_TEXTS || {})) {
  const o = DEFAULT_CONFIG.settings.overlays[key];
  if (o) o.texts = Object.fromEntries(list.map(([id]) => [id, null]));
}
function cleanTexts(overlays) {
  for (const [key, list] of Object.entries(globalThis.OV_TEXTS || {})) {
    const t = overlays?.[key]?.texts;
    if (!t) continue;
    for (const [id] of list) t[id] = typeof t[id] === 'string' ? t[id].slice(0, 140) : null;
  }
}

function deepMerge(base, extra) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof base[k] === 'object') {
      out[k] = deepMerge(base[k], v);
    } else if (k in base) {
      out[k] = v;
    }
  }
  return out;
}

function loadJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

const savedConfig = loadJson(CONFIG_FILE, {});
let config = deepMerge(DEFAULT_CONFIG, savedConfig);
migrateVoices();
migrateTitles();
migrateKick();

// 1.18.0 tenía Kick como "una u otra" y sus ajustes mezclados con los de TikTok.
function migrateKick() {
  const old = savedConfig.settings || {};
  if (savedConfig.platform === 'kick') { config.kickOn = true; config.kickAuto = !!savedConfig.autoConnect; }
  const k = config.settings.kick;
  if (!savedConfig.settings?.kick) {
    if (old.tts?.subFormat) k.tts.subFormat = old.tts.subFormat;
    if (old.tts?.giftSubFormat) k.tts.giftSubFormat = old.tts.giftSubFormat;
    if (old.tts?.readSubs === false) k.tts.readSubs = false;
    if (old.alerts?.showSubs === false) k.alerts.showSubs = false;
    const t = old.overlays?.timer || {};
    if (t.perKick !== undefined) k.timer.perKick = Number(t.perKick) || 0;
    if (t.kickSub !== undefined) k.timer.sub = Number(t.kickSub) || 0;
  }
}

// Antes el título vacío significaba "el de siempre"; ahora vacío significa sin título.
// A quien venga de una versión anterior con el título vacío se le pone el de siempre.
function migrateTitles() {
  for (const k of ['likes', 'gifts', 'topGift']) {
    const old = savedConfig.settings?.overlays?.[k];
    if (old && old.showTitle === undefined && !String(old.title || '').trim()) {
      config.settings.overlays[k].title = DEFAULT_CONFIG.settings.overlays[k].title;
    }
  }
}

// Versiones anteriores tenían varios servicios de voz; ahora solo Fish Audio.
function migrateVoices() {
  const v = config.settings.voices;
  const before = JSON.stringify(v);
  v.characters = (v.characters || [])
    .filter((c) => c && (c.provider === undefined || c.provider === 'fish') && c.voice)
    .map((c) => ({
      id: String(c.id), name: String(c.name || 'Voz'), voice: String(c.voice),
      cover: c.cover || '', author: c.author || '', emotion: c.emotion || '', speed: Number(c.speed) || 1,
      volume: voiceVolume(c.volume),
    }));
  const ids = new Set(v.characters.map((c) => c.id));
  for (const k of Object.keys(DEFAULT_CONFIG.settings.voices.assign)) {
    if (!ids.has(v.assign?.[k])) v.assign[k] = '';
  }
  v.userVoices = (v.userVoices || []).filter((r) => r && r.user && ids.has(r.characterId));
  if (JSON.stringify(v) !== before) {
    try { fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2)); } catch {}
  }
}
const saveConfig = () => fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));

// Volumen de cada voz: de 0 a 2 (200%), para las voces que se escuchan bajito.
function voiceVolume(x) {
  const n = Number(x);
  return x === undefined || x === null || x === '' || !Number.isFinite(n) ? 1 : Math.max(0, Math.min(2, Math.round(n * 100) / 100));
}

// ---------------------------------------------------------------------------
// Alertas personalizadas: archivos que subes (video, foto o GIF)
// ---------------------------------------------------------------------------
const MEDIA_DIR = path.join(DATA_DIR, 'media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });
const MEDIA_EXT = { mp4: 'video', webm: 'video', mov: 'video', m4v: 'video', gif: 'image', png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', apng: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', aac: 'audio' };
const MEDIA_NAME = /^[a-z0-9][a-z0-9-]{0,80}\.(mp4|webm|mov|m4v|gif|png|jpe?g|webp|apng|mp3|wav|ogg|m4a|aac)$/;
const AUDIO_NAME = /^[a-z0-9][a-z0-9-]{0,80}\.(mp3|wav|ogg|m4a|aac)$/;
const pick1 = (v, list, d) => (list.includes(v) ? v : d);

function cleanCustom(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 60).filter((r) => r && typeof r === 'object').map((r) => ({
    id: String(r.id || Math.random().toString(36).slice(2, 10)).slice(0, 24),
    on: r.on !== false,
    kind: pick1(r.kind, ['gift', 'amount'], 'gift'),
    gift: String(r.gift || '').slice(0, 60),
    giftId: String(r.giftId || '').slice(0, 30),
    giftImage: String(r.giftImage || '').slice(0, 600),
    min: Math.max(1, Math.round(Number(r.min) || 100)),
    media: MEDIA_NAME.test(String(r.media || '')) ? String(r.media) : '',
    mediaType: pick1(r.mediaType, ['video', 'image'], 'image'),
    size: pick1(r.size, ['chico', 'mediano', 'grande', 'completo'], 'mediano'),
    // 'video' (el audio del video), 'campana' (el sonido de siempre de esa alerta), un sonido incluido o 'file:<archivo>' (tuyo).
    sound: ['video', 'campana', 'ninguno'].includes(r.sound) || SOUND_PRESETS.includes(r.sound) || (String(r.sound || '').startsWith('file:') && AUDIO_NAME.test(String(r.sound).slice(5))) ? String(r.sound) : 'campana',
    soundVol: Number.isFinite(Number(r.soundVol)) ? Math.max(0, Math.min(1.5, Number(r.soundVol))) : 1,
    showText: r.showText !== false,
    secs: Math.max(0, Math.min(60, Number(r.secs) || 0)),
  }));
}

// Sonidos de las alertas: solo sonidos incluidos o archivos de audio que subiste.
const SOUND_PRESETS = ['campana', 'moneda', 'fanfarria', 'arcade', 'laser', 'tambores', 'explosion', 'magia', 'latido', 'burbuja', 'villancico', 'cascabeles', 'ninguno'];
const ALERT_EFFECTS = ['luz', 'explosion', 'portal', 'fuego', 'relampago', 'neon', 'navidad', 'airdropcine', 'avioncine', 'granadacine', 'aleatorio'];
// Efectos que ya no existen: los 3D en vivo (gastaban mucho) pasan a su versión de cine.
const OLD_EFFECTS = { cofre3d: 'airdropcine', regalo3d: 'granadacine', lluvia3d: 'luz', airdrop: 'airdropcine', granada: 'granadacine', botin3d: 'luz' };
function cleanAlertSounds(a) {
  const def = DEFAULT_CONFIG.settings.alerts.sounds;
  const out = {};
  for (const k of Object.keys(def)) {
    const v = a.sounds?.[k] || {};
    const id = String(v.s || '');
    const ok = SOUND_PRESETS.includes(id) || (id.startsWith('file:') && AUDIO_NAME.test(id.slice(5)));
    const vol = Number(v.v);
    out[k] = { s: ok ? id : def[k].s, v: Number.isFinite(vol) ? Math.max(0, Math.min(1.5, vol)) : def[k].v };
  }
  a.sounds = out;
  const seen = new Set();
  a.soundFiles = (Array.isArray(a.soundFiles) ? a.soundFiles : []).filter((f) => f && AUDIO_NAME.test(String(f.file || '')) && !seen.has(f.file) && seen.add(f.file))
    .slice(0, 40).map((f) => ({ file: String(f.file), name: String(f.name || f.file).slice(0, 60) }));
  a.effect = pick1(OLD_EFFECTS[a.effect] || a.effect, ALERT_EFFECTS, 'luz');
  a.likeGoalEvery = Math.max(100, Math.min(10000000, Math.round(Number(a.likeGoalEvery) || 5000)));
}
cleanAlertSounds(config.settings.alerts);
config.settings.alerts.custom = cleanCustom(config.settings.alerts.custom);
const clampN = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
function cleanSeason(x) {
  x.mode = pick1(x.mode, ['auto', 'navidad', 'off'], 'auto');
  for (const k of ['sounds', 'snow', 'hats', 'lights']) x[k] = x[k] !== false;
  const t = config.settings.overlays.tree;
  t.goal = Math.max(10, Math.min(100000000, Math.round(Number(t.goal) || 5000)));
  t.style = pick1(t.style, ['pino', 'nevado', 'dorado'], 'pino');
  // Velocidad de giro de 0 a 100 (antes eran 4 opciones: se convierten).
  const old = { quieto: 0, lento: 10, normal: 20, rapido: 40 };
  t.spin = typeof t.spin === 'string' && t.spin in old ? old[t.spin] : clampN(t.spin, 0, 100, 20);
  t.photoSize = clampN(t.photoSize, 40, 250, 100);
  t.floorSize = clampN(t.floorSize, 40, 250, 100);
  t.giftSize = clampN(t.giftSize, 30, 200, 100);
  cleanTexts(config.settings.overlays);
  const f = config.settings.overlays.followers;
  f.goal = clampN(f.goal, 0, 1000000000, 1000);
  f.style = pick1(f.style, ['tarjeta', 'barra', 'circulo', 'minimal', 'medalla3d'], 'tarjeta');
  const jr = config.settings.overlays.jar, ht = config.settings.overlays.heart;
  // estilos de antes (frasco de gemas y corazón): pasan a los tácticos (cargador y bebida de energía)
  const OLD_JAR = { gemas: 'laton', monedas: 'dorado' }, OLD_HEART = { rojo: 'naranja', dorado: 'naranja', neon: 'azul' };
  jr.goal = clampN(jr.goal, 10, 1e9, 10000); jr.style = pick1(OLD_JAR[jr.style] || jr.style, ['laton', 'dorado', 'trazadora'], 'laton');
  ht.goal = clampN(ht.goal, 10, 1e10, 10000); ht.style = pick1(OLD_HEART[ht.style] || ht.style, ['naranja', 'verde', 'azul'], 'naranja');
}
cleanSeason(config.settings.season);

const SCENE_ITEM_TYPES = ['alertas', 'topGift', 'likes', 'gifts', 'chat', 'timer', 'matches', 'tree', 'followers', 'jar', 'heart', 'rank', 'kickGifts', 'kickTop', 'countdown'];
function cleanScenes(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 12).filter((s) => s && typeof s === 'object').map((s, i) => {
    const w = clampN(s.w, 320, 3840, 1920), h = clampN(s.h, 320, 3840, 1080);
    const seen = new Set();
    const items = (Array.isArray(s.items) ? s.items : []).filter((it) => it && SCENE_ITEM_TYPES.includes(it.type) && !seen.has(it.type) && seen.add(it.type)).map((it) => ({
      id: String(it.id || it.type).slice(0, 24),
      type: it.type,
      on: it.on !== false,
      x: clampN(it.x, -2000, 4000, 0), y: clampN(it.y, -2000, 4000, 0),
      w: clampN(it.w, 60, 3840, 400), h: clampN(it.h, 40, 3840, 300),
      scale: Math.max(0.3, Math.min(3, Number(it.scale) || 1)),
      pos: pick1(it.pos, ['arriba', 'centro', 'abajo'], 'centro'),
    }));
    return { id: String(s.id || `escena${i + 1}`).replace(/[^a-z0-9-]/gi, '').slice(0, 24) || `escena${i + 1}`, name: String(s.name || `Escena ${i + 1}`).slice(0, 40), w, h, items };
  });
}
config.settings.scenes = cleanScenes(config.settings.scenes);

// Al abrir, borra los archivos que ya no usa ninguna alerta.
try {
  // (los sonidos que subiste o bajaste de MyInstants también se quedan)
  const used = new Set([...config.settings.alerts.custom.map((r) => r.media), ...(config.settings.alerts.soundFiles || []).map((f) => f.file)]);
  for (const f of fs.readdirSync(MEDIA_DIR)) if (MEDIA_NAME.test(f) && !used.has(f)) fs.rmSync(path.join(MEDIA_DIR, f), { force: true });
} catch {}
// Tus sonidos cuyo archivo ya no existe se quitan de la lista (y esas alertas vuelven a su sonido de siempre).
try {
  const al = config.settings.alerts;
  const gone = new Set((al.soundFiles || []).map((f) => f.file).filter((f) => !fs.existsSync(path.join(MEDIA_DIR, f))));
  if (gone.size) {
    al.soundFiles = al.soundFiles.filter((f) => !gone.has(f.file));
    for (const [k, v] of Object.entries(al.sounds)) if (gone.has(String(v.s).slice(5))) v.s = DEFAULT_CONFIG.settings.alerts.sounds[k].s;
    for (const r of al.custom) if (gone.has(String(r.sound).slice(5))) r.sound = 'campana';
  }
} catch {}

// Regalos que te han mandado (nombre tal como lo manda TikTok, imagen y precio), para elegirlos en el panel.
const GIFTS_FILE = path.join(DATA_DIR, 'regalos.json');
const giftCatalog = new Map(Object.entries(loadJson(GIFTS_FILE, {})));
let catalogTimer = null;
const catalogList = () => [...giftCatalog.values()].sort((a, b) => (b.diamonds - a.diamonds) || a.name.localeCompare(b.name)).slice(0, 300);
function rememberGift(p) {
  const key = p.giftId || p.gift;
  if (!key) return;
  const prev = giftCatalog.get(key);
  if (prev && prev.name === p.gift && prev.image === (p.image || prev.image) && prev.diamonds === p.diamonds) return;
  giftCatalog.set(key, { id: p.giftId, name: p.gift, image: p.image || prev?.image || '', diamonds: p.diamonds });
  clearTimeout(catalogTimer);
  catalogTimer = setTimeout(() => {
    fs.writeFile(GIFTS_FILE, JSON.stringify(Object.fromEntries(giftCatalog), null, 1), () => {});
    io.emit('giftCatalog', catalogList());
  }, 1500);
}

// Caracteres usados por servicio de voz, por mes (para cuidar lo que gastas).
const USAGE_FILE = path.join(DATA_DIR, 'uso-voz.json');
const usage = loadJson(USAGE_FILE, {});
const monthKey = () => new Date().toISOString().slice(0, 7);
let usageTimer = null;
function addUsage(provider, chars) {
  const m = (usage[monthKey()] ||= {});
  m[provider] = (m[provider] || 0) + chars;
  clearTimeout(usageTimer);
  usageTimer = setTimeout(() => {
    fs.writeFile(USAGE_FILE, JSON.stringify(usage, null, 2), () => {});
    io.emit('voiceUsage', usage[monthKey()] || {});
  }, 1000);
}

// ---------------------------------------------------------------------------
// Estado de la sesión: rankings, estadísticas, historial
// ---------------------------------------------------------------------------
const saved = loadJson(RANKING_FILE, {});
const likesByUser = new Map(saved.likes || []);
const giftsByUser = new Map(saved.gifts || []);
const stats = {
  viewers: 0,
  totalLikes: saved.totalLikes || 0,
  diamonds: saved.diamonds || 0,
  follows: saved.follows || 0,
};
// Kick lleva su propio ranking (en Kicks) y su propio regalo más caro.
const savedKick = saved.kick || {};
const kickGifts = new Map(savedKick.gifts || []);
const kickStats = { viewers: 0, kicks: savedKick.kicks || 0, subs: savedKick.subs || 0, follows: savedKick.follows || 0 };
let kickTop = Array.isArray(savedKick.top) ? savedKick.top : [];
let kickLiveId = savedKick.liveId || '';
const chatHistory = [];
let rankingDirty = false;

// Regalos más caros del stream actual (por precio de cada regalo; empate = mayor cantidad).
let topGifts = Array.isArray(saved.topGifts) ? saved.topGifts : [];
let streamRoomId = saved.streamRoomId || '';
const giftRank = (a, b) => (b.diamonds - a.diamonds) || (b.count - a.count) || (a.ts - b.ts);

// Mete el regalo en la lista y dice si es nuevo récord.
function pushTop(list, p) {
  const entry = { user: p.user, name: p.name, avatar: p.avatar, gift: p.gift, giftId: p.giftId, image: p.image, diamonds: p.diamonds, count: p.count, total: p.total, unit: p.unit || 'diamonds', ts: Date.now(), test: !!p.test };
  const prevTop = list[0];
  const out = [...list, entry].sort(giftRank).slice(0, 10);
  rankingDirty = true;
  return { list: out, record: out[0] === entry && (!prevTop || giftRank(entry, prevTop) < 0) ? entry : null };
}
function trackTopGift(p) {
  if (!p.diamonds) return;
  const t = pushTop(topGifts, p);
  topGifts = t.list;
  io.emit('topGifts', t);
}
function trackKickTop(p) {
  if (!p.diamonds) return;
  const t = pushTop(kickTop, p);
  kickTop = t.list;
  io.emit('kickTopGifts', t);
}
function resetKickTop() {
  kickTop = [];
  rankingDirty = true;
  io.emit('kickTopGifts', { list: kickTop, record: null });
}

function resetTopGifts() {
  topGifts = [];
  rankingDirty = true;
  io.emit('topGifts', { list: topGifts, record: null });
}

// Live nuevo: borra lo del live anterior para que la app empiece ligera.
// No toca el contador de tiempo, las partidas, el rango ni la lista de regalos conocidos.
export function newLiveReset() {
  likesByUser.clear();
  giftsByUser.clear();
  stats.totalLikes = 0;
  stats.diamonds = 0;
  stats.follows = 0;
  likeGoal.primed = false;
  joinedNow.clear();
  dropChat('tiktok');
  followedNow.clear();
  resetTopGifts();
  if (trcfg().resetOnNewLive) treeReset();
  rankingDirty = true;
  saveRanking();
  io.emit('rankings', rankings());
  io.emit('newLive', { platform: 'tiktok' });
  console.log('[live] Live nuevo de TikTok: se reiniciaron comentarios, likes y diamantes');
}

// Live nuevo de Kick: solo borra lo de Kick.
export function kickReset() {
  kickGifts.clear();
  kickStats.kicks = 0;
  kickStats.subs = 0;
  kickStats.follows = 0;
  dropChat('kick');
  resetKickTop();
  rankingDirty = true;
  saveRanking();
  io.emit('rankings', rankings());
  io.emit('newLive', { platform: 'kick' });
  console.log('[live] Live nuevo de Kick: se reiniciaron comentarios, Kicks y subs');
}

function dropChat(platform) {
  const keep = chatHistory.filter((m) => (m.platform || 'tiktok') !== platform);
  chatHistory.length = 0;
  chatHistory.push(...keep);
}

function saveRanking(sync = false) {
  if (!rankingDirty) return;
  rankingDirty = false;
  const data = JSON.stringify({
    likes: [...likesByUser],
    gifts: [...giftsByUser],
    totalLikes: stats.totalLikes,
    diamonds: stats.diamonds,
    follows: stats.follows,
    topGifts,
    streamRoomId,
    kick: { gifts: [...kickGifts], kicks: kickStats.kicks, subs: kickStats.subs, follows: kickStats.follows, top: kickTop, liveId: kickLiveId },
  });
  if (sync) fs.writeFileSync(RANKING_FILE, data);
  else fs.writeFile(RANKING_FILE, data, () => {});
}
setInterval(saveRanking, 15000);

function topOf(map, n = 10) {
  return [...map.values()].sort((a, b) => b.value - a.value).slice(0, n);
}

function rankings() {
  return { likes: topOf(likesByUser), gifts: topOf(giftsByUser), stats, kick: { gifts: topOf(kickGifts), stats: kickStats } };
}

let rankingTimer = null;
function broadcastRankings() {
  // Los likes llegan en ráfagas; mandamos el ranking como máximo 2 veces por segundo.
  if (rankingTimer) return;
  rankingTimer = setTimeout(() => {
    rankingTimer = null;
    io.emit('rankings', rankings());
  }, 500);
}

// ---------------------------------------------------------------------------
// Normalización de datos de TikTok
// ---------------------------------------------------------------------------
const firstUrl = (img) => img?.urlList?.[0] || img?.url_list?.[0] || '';

function normUser(u = {}) {
  const id = u.uniqueId || u.displayId || u.id || 'anonimo';
  return {
    user: String(id),
    name: u.nickname || String(id),
    avatar: firstUrl(u.avatarThumb) || firstUrl(u.avatarMedium) || u.profilePictureUrl || '',
  };
}

function addToMap(map, who, amount) {
  const entry = map.get(who.user) || { ...who, value: 0 };
  entry.name = who.name;
  if (who.avatar) entry.avatar = who.avatar;
  entry.value += amount;
  map.set(who.user, entry);
  rankingDirty = true;
}

// --- Handlers que usan tanto TikTok real como el modo de prueba -------------
function handleGift(d, isTest = false) {
  const who = normUser(d.user);
  const g = d.gift || {};
  const ext = d.extendedGiftInfo || {};
  const name = g.name || ext.name || d.giftName || `Regalo ${d.giftId}`;
  const diamonds = Number(g.diamondCount || ext.diamond_count || d.diamondCount || 0);
  const image =
    firstUrl(g.image) || firstUrl(g.icon) || firstUrl(ext.image) || firstUrl(ext.icon) || d.giftPictureUrl || '';
  const type = g.type ?? ext.type ?? d.giftType;
  const count = Number(d.repeatCount || d.comboCount || 1);
  const payload = { ...who, gift: name, giftId: String(d.giftId || ''), image, diamonds, count, test: isTest, platform: 'tiktok' };
  if (!isTest) rememberGift(payload);

  // Regalos tipo "racha" (type 1): TikTok manda un evento por cada toque.
  // Mostramos el contador en vivo, pero la alerta y el conteo final van al terminar la racha.
  if (type === 1 && !d.repeatEnd) {
    io.emit('giftStreak', payload);
    return;
  }

  payload.total = diamonds * count;
  if (!isTest) timerAdd(payload.total * (Number(tcfg().perDiamond) || 0), payload, 'gift');
  stats.diamonds += payload.total;
  addToMap(giftsByUser, who, payload.total);
  io.emit('gift', payload);
  trackTopGift(payload);
  treeAdd(payload);
  broadcastRankings();
}

function handleLike(d) {
  const who = normUser(d.user);
  const count = Number(d.count ?? d.likeCount ?? 1);
  addToMap(likesByUser, who, count);
  timerLikes(count, who);
  const total = Number(d.total ?? d.totalLikeCount ?? 0);
  stats.totalLikes = total > stats.totalLikes ? total : stats.totalLikes + count;
  checkLikeGoal(who);
  broadcastRankings();
}

// Metas de likes: cada vez que el live pasa de 5,000, 10,000... sale una alerta con quien dio el tap que la cruzó.
// Al conectarte a un live que ya lleva likes (o si cambias la meta) solo se marca dónde va:
// no salen de golpe las metas que ya habían pasado.
const likeGoal = { every: 0, reached: 0, primed: false };
function syncLikeGoal() {
  likeGoal.every = config.settings.alerts.likeGoalEvery;
  likeGoal.reached = Math.floor(stats.totalLikes / likeGoal.every);
}
function checkLikeGoal(who) {
  if (!likeGoal.primed || likeGoal.every !== config.settings.alerts.likeGoalEvery) {
    likeGoal.primed = true;
    return syncLikeGoal();
  }
  const reached = Math.floor(stats.totalLikes / likeGoal.every);
  if (reached <= likeGoal.reached) return;
  likeGoal.reached = reached;
  if (config.settings.alerts.showLikeGoals) io.emit('likeGoal', { ...who, goal: reached * likeGoal.every, platform: 'tiktok' });
}
syncLikeGoal();

// Super Fans (así se llaman ahora las suscripciones de TikTok). Llegan por dos caminos: se evita repetir la alerta.
const recentSubs = new Map();
function handleSubscribe(d, isTest = false) {
  const who = normUser(d.user);
  if (!isTest) {
    if (Date.now() - (recentSubs.get(who.user) || 0) < 20000) return;
    recentSubs.set(who.user, Date.now());
  }
  const months = Math.max(0, Math.round(Number(d.subMonth) || 0));
  if (!isTest) timerAdd(Number(tcfg().superFan) || 0, who, 'superfan');
  io.emit('sub', { ...who, kind: 'sub', months, count: 1, platform: 'tiktok', test: isTest });
}

// Quién entra al live (para las bienvenidas). Cada quien una sola vez por live.
const joinedNow = new Set();
function handleMember(d) {
  const action = Number(d.action);
  if (action === 3) return handleSubscribe(d);
  if (action !== 1 || !config.settings.alerts.showJoins) return;
  const who = normUser(d.user);
  if (joinedNow.has(who.user)) return;
  joinedNow.add(who.user);
  io.emit('join', { ...who, platform: 'tiktok' });
}

// Cofres: alguien suelta diamantes para que los agarre la gente del live.
const seenChests = new Set();
function handleChest(d, isTest = false) {
  const e = d.envelopeInfo || {};
  const id = String(e.envelopeId || '');
  if (id) {
    if (seenChests.has(id)) return;
    seenChests.add(id);
  }
  const name = String(e.sendUserName || 'Alguien');
  io.emit('chest', {
    user: String(e.sendUserId || name).toLowerCase(), name, avatar: firstUrl(e.sendUserAvatar),
    diamonds: Math.max(0, Number(e.diamondCount) || 0), people: Math.max(0, Number(e.peopleCount) || 0), platform: 'tiktok', test: isTest,
  });
}

// Quién te sigue: TikTok lo manda en cada comentario. Además se recuerda a quien te sigue durante el live
// (por si su siguiente comentario todavía llega con el dato viejo).
const followedNow = new Set();
function followInfoOf(d) {
  const id = d.userIdentity || d.user?.userIdentity || {};
  const status = Number(d.user?.followInfo?.followStatus ?? d.followInfo?.followStatus ?? 0);
  const who = normUser(d.user);
  return {
    follower: Boolean(id.isFollowerOfAnchor || id.isMutualFollowingWithAnchor || status >= 1 || followedNow.has(who.user)),
    mod: Boolean(id.isModeratorOfAnchor || id.isAnchor || d.isModerator),
  };
}

function handleChat(d, isTest = false) {
  const who = normUser(d.user);
  const text = String(d.content ?? d.comment ?? '').trim();
  if (!text) return;
  // En las pruebas se puede elegir si el comentario es de un seguidor o no.
  const f = isTest ? { follower: d.follower !== false, mod: false } : followInfoOf(d);
  const msg = { ...who, text, ts: Date.now(), test: isTest, ...f, platform: 'tiktok' };
  chatHistory.push(msg);
  if (chatHistory.length > 50) chatHistory.shift();
  io.emit('chat', msg);
  if (!isTest) timerAdd(Number(config.settings.overlays.timer.chat) || 0, who, 'chat');
}

function handleFollow(d, isTest = false) {
  followedNow.add(normUser(d.user).user);
  // un seguidor más (los de prueba solo se ven, no se cuentan)
  lastFollower = { ...normUser(d.user), ts: Date.now() };
  if (!isTest && counters.followers.count > 0) { counters.followers.count += 1; counters.followers.at = Date.now(); saveCounters(); }
  io.emit('followers', followersState('follow', { test: isTest }));
  stats.follows += 1;
  timerAdd(Number(config.settings.overlays.timer.follow) || 0, normUser(d.user), 'follow');
  rankingDirty = true;
  io.emit('follow', { ...normUser(d.user), platform: 'tiktok' });
  broadcastRankings();
}

// --- Kick -------------------------------------------------------------------
const kcfg = () => config.settings.kick;
function kickChat(d, isTest = false) {
  const who = normUser(d.user);
  const text = String(d.content || '').trim();
  if (!text) return;
  // Kick no avisa si te siguen: para eso está el modo "solo seguidores" del chat de Kick.
  const msg = { ...who, text, ts: Date.now(), test: isTest, follower: true, mod: !!d.isModerator, platform: 'kick' };
  chatHistory.push(msg);
  if (chatHistory.length > 50) chatHistory.shift();
  io.emit('chat', msg);
  if (!isTest) timerAdd(Number(kcfg().timer.chat) || 0, who, 'chat');
}
// Kicks: la moneda para regalar de Kick. El valor va en Kicks, no en diamantes.
function kickGift(d, isTest = false) {
  const who = normUser(d.user);
  const amount = Math.max(0, Number(d.amount) || 0);
  if (!amount) return;
  const payload = { ...who, gift: d.name || 'Kicks', giftId: String(d.giftId || ''), image: '', diamonds: amount, count: 1, total: amount, unit: 'kicks', platform: 'kick', test: isTest };
  if (d.message) payload.message = String(d.message).slice(0, 200);
  kickStats.kicks += amount;
  addToMap(kickGifts, who, amount);
  if (!isTest) timerAdd(amount * (Number(kcfg().timer.perKick) || 0), payload, 'gift');
  io.emit('gift', payload);
  trackKickTop(payload);
  broadcastRankings();
}
// Sub nueva o renovada (kind 'sub') y subs regalados (kind 'giftsub', count = cuántos).
function kickSub(d, isTest = false) {
  const who = normUser(d.user);
  const count = Math.max(1, Number(d.count) || 1);
  const payload = { ...who, kind: d.kind === 'giftsub' ? 'giftsub' : 'sub', count, months: Number(d.months) || 0, test: isTest, platform: 'kick' };
  kickStats.subs += count;
  rankingDirty = true;
  if (!isTest) timerAdd((Number(kcfg().timer.sub) || 0) * count, who, payload.kind, { count });
  io.emit('sub', payload);
  broadcastRankings();
}
function kickFollow(d, isTest = false) {
  const who = normUser(d.user);
  kickStats.follows += 1;
  rankingDirty = true;
  if (!isTest) timerAdd(Number(kcfg().timer.follow) || 0, who, 'follow');
  io.emit('follow', { ...who, platform: 'kick', test: isTest });
  broadcastRankings();
}

function handleShare(d) {
  io.emit('share', normUser(d.user));
  timerAdd(Number(config.settings.overlays.timer.share) || 0, normUser(d.user), 'share');
}

// ---------------------------------------------------------------------------
// Contador de tiempo (subathon) y marcador de partidas
// ---------------------------------------------------------------------------
const COUNTERS_FILE = path.join(DATA_DIR, 'contadores.json');
const counters = loadJson(COUNTERS_FILE, {});
counters.timer ||= { running: false, remaining: (config.settings.overlays.timer.start || 3600) * 1000, endsAt: 0 };
counters.matches ||= { wins: 0, losses: 0, history: [] };
counters.tree ||= { total: 0, round: 1, ornaments: [] };
counters.followers ||= { count: 0, source: '', at: 0, user: '' };
// Si la app se cerró con el contador corriendo, sigue donde iba (el tiempo que estuvo cerrada sí cuenta).
let likeAcc = 0;
let countersTimer = null;
const saveCounters = () => {
  clearTimeout(countersTimer);
  countersTimer = setTimeout(() => fs.writeFile(COUNTERS_FILE, JSON.stringify(counters, null, 1), () => {}), 800);
};
const tcfg = () => config.settings.overlays.timer;
function timerRemaining() {
  const t = counters.timer;
  return t.running ? Math.max(0, t.endsAt - Date.now()) : Math.max(0, t.remaining);
}
function timerState(add) {
  const t = counters.timer;
  return { running: t.running, remaining: timerRemaining(), endsAt: t.running ? t.endsAt : 0, start: (tcfg().start || 0) * 1000, max: (tcfg().max || 0) * 1000, add: add || null };
}
function setRemaining(ms) {
  const t = counters.timer;
  const max = (Number(tcfg().max) || 0) * 1000;
  ms = Math.max(0, max > 0 ? Math.min(ms, max) : ms);
  if (t.running) t.endsAt = Date.now() + ms; else t.remaining = ms;
  if (t.running && ms === 0) { t.running = false; t.remaining = 0; }
}
// Suma (o resta) segundos al contador por una interacción.
function timerAdd(secs, who, kind, extra) {
  secs = Number(secs) || 0;
  if (!secs) return;
  const t = counters.timer;
  if (!t.running && !tcfg().whilePaused) return;
  if (!t.running && timerRemaining() === 0 && secs < 0) return;
  setRemaining(timerRemaining() + secs * 1000);
  saveCounters();
  io.emit('timer', timerState({ secs, kind, name: who?.name || '', gift: who?.gift || '', image: who?.image || '', ...extra }));
}
function timerLikes(count, who) {
  const every = Math.max(1, Number(tcfg().likesEvery) || 100);
  const secs = Number(tcfg().likesSecs) || 0;
  if (!secs) return;
  likeAcc += count;
  if (likeAcc < every) return;
  const times = Math.floor(likeAcc / every);
  likeAcc -= times * every;
  timerAdd(secs * times, who, 'likes', { likes: times * every });
}
export function timerAction(action, value) {
  const t = counters.timer;
  if (action === 'start') { if (timerRemaining() > 0 && !t.running) { t.endsAt = Date.now() + t.remaining; t.running = true; } }
  else if (action === 'pause') { if (t.running) { t.remaining = timerRemaining(); t.running = false; } }
  else if (action === 'toggle') return timerAction(t.running ? 'pause' : 'start');
  else if (action === 'reset') { t.running = false; t.remaining = (Number(tcfg().start) || 0) * 1000; likeAcc = 0; }
  else if (action === 'set') setRemaining((Number(value) || 0) * 1000);
  else if (action === 'add') { setRemaining(timerRemaining() + (Number(value) || 0) * 1000); }
  else return;
  saveCounters();
  io.emit('timer', timerState(action === 'add' ? { secs: Number(value) || 0, kind: 'manual' } : null));
}
setInterval(() => {
  const t = counters.timer;
  if (t.running && t.endsAt <= Date.now()) {
    t.running = false;
    t.remaining = 0;
    saveCounters();
    io.emit('timer', { ...timerState(), ended: true });
  }
}, 500);

// --- Camino a Conquistador -------------------------------------------------
// tier: 0 = Diamante V … 4 = Diamante I, 5 = Corona V … 9 = Corona I. Cada rango son 100 puntos.
// Al llenar Corona I empieza la promoción a As: al mejor de 3 (2 ganadas suben; 2 perdidas la reinician).
counters.rank ||= { tier: 0, points: 0, stage: 'rank', promo: { w: 0, l: 0 }, attempts: 0, undo: [] };
const rankPublic = (event) => {
  const r = counters.rank;
  return { tier: r.tier, points: r.points, stage: r.stage, promo: r.promo, attempts: r.attempts, event: event || null };
};
export function rankAction(action, value) {
  const r = counters.rank;
  const snap = JSON.stringify({ tier: r.tier, points: r.points, stage: r.stage, promo: r.promo, attempts: r.attempts });
  let event = action;
  if (action === 'add') {
    if (r.stage !== 'rank') return;
    const n = Math.round(Number(value) || 0);
    if (!n) return;
    const before = r.tier;
    r.points += n;
    while (r.points >= 100 && r.tier < 9) { r.tier++; r.points -= 100; }
    while (r.points < 0 && r.tier > 0) { r.tier--; r.points += 100; }
    r.points = Math.max(0, r.points);
    if (r.tier === 9 && r.points >= 100) { r.points = 100; r.stage = 'promo'; r.promo = { w: 0, l: 0 }; event = 'promo'; }
    else event = r.tier > before ? 'up' : r.tier < before ? 'down' : n > 0 ? 'plus' : 'minus';
  } else if (action === 'promoWin') {
    if (r.stage !== 'promo') return;
    r.promo.w++;
    if (r.promo.w >= 2) { r.stage = 'ace'; event = 'ace'; }
  } else if (action === 'promoLoss') {
    if (r.stage !== 'promo') return;
    r.promo.l++;
    if (r.promo.l >= 2) { r.attempts++; r.promo = { w: 0, l: 0 }; event = 'promoFail'; }
  } else if (action === 'set') {
    r.tier = Math.max(0, Math.min(9, Math.round(Number(value?.tier) || 0)));
    r.points = Math.max(0, Math.min(100, Math.round(Number(value?.points) || 0)));
    r.stage = ['rank', 'promo', 'ace'].includes(value?.stage) ? value.stage : 'rank';
    if (r.stage !== 'rank') { r.tier = 9; r.points = 100; }
    r.promo = { w: 0, l: 0 };
  } else if (action === 'undo') {
    const last = r.undo.pop();
    if (!last) return;
    Object.assign(r, JSON.parse(last));
    saveCounters();
    return io.emit('rank', rankPublic('undo'));
  } else if (action === 'reset') {
    Object.assign(r, { tier: 0, points: 0, stage: 'rank', promo: { w: 0, l: 0 }, attempts: 0 });
  } else return;
  r.undo.push(snap);
  if (r.undo.length > 40) r.undo.shift();
  saveCounters();
  io.emit('rank', rankPublic(event));
}

function matchesState(event) {
  const m = counters.matches;
  let streak = 0;
  for (let i = m.history.length - 1; i >= 0 && m.history[i] === 'w'; i--) streak++;
  return { wins: m.wins, losses: m.losses, streak, event: event || null };
}
export function matchesAction(action, value) {
  const m = counters.matches;
  if (action === 'win') { m.wins++; m.history.push('w'); }
  else if (action === 'loss') { m.losses++; m.history.push('l'); }
  else if (action === 'undo') {
    const last = m.history.pop();
    if (last === 'w') m.wins = Math.max(0, m.wins - 1);
    else if (last === 'l') m.losses = Math.max(0, m.losses - 1);
    else return;
  } else if (action === 'reset') { m.wins = 0; m.losses = 0; m.history = []; }
  else if (action === 'set') {
    m.wins = Math.max(0, Math.min(9999, Math.round(Number(value?.wins) || 0)));
    m.losses = Math.max(0, Math.min(9999, Math.round(Number(value?.losses) || 0)));
    m.history = [];
  } else return;
  if (m.history.length > 200) m.history = m.history.slice(-200);
  saveCounters();
  io.emit('matches', matchesState(action));
}

// ---------------------------------------------------------------------------
// Árbol de regalos: cada regalo cuelga una esfera y suma diamantes. Al llegar a la meta
// se prende la estrella, se festeja unos segundos y empieza un árbol nuevo (lo que sobró pasa al siguiente).
// ---------------------------------------------------------------------------
const trcfg = () => config.settings.overlays.tree;
let treeFull = null; // { until, carry: [], carryTotal } mientras se festeja el árbol lleno
// --- Seguidores -------------------------------------------------------------
// El número sale de tu perfil de TikTok (se revisa cada 10 min), de la info del live al conectarte
// y suma 1 con cada seguidor nuevo del live. Si TikTok no lo deja leer, lo puedes poner a mano.
let followersErr = '';
let lastFollower = null;
const fwcfg = () => config.settings.overlays.followers;
function followersState(event = null, extra = {}) {
  const f = counters.followers;
  return { count: f.count, goal: fwcfg().goal, source: f.source, at: f.at, error: followersErr, last: lastFollower, user: config.username || '', event, ...extra };
}
function setFollowers(n, source) {
  n = Math.round(Number(n));
  if (!Number.isFinite(n) || n < 0) return;
  const f = counters.followers;
  const changed = n !== f.count;
  counters.followers = { count: n, source, at: Date.now(), user: config.username || '' };
  if (source !== 'manual') followersErr = '';
  saveCounters();
  io.emit('followers', followersState(changed ? 'update' : null));
}
// Busca el número de seguidores dentro de lo que manda TikTok (cambia de forma seguido).
function findFollowerCount(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 7) return null;
  for (const k of ['follower_count', 'followerCount']) if (Number.isFinite(Number(obj[k])) && Number(obj[k]) > 0 && typeof obj[k] !== 'boolean') return Number(obj[k]);
  for (const k of ['owner', 'user', 'stats', 'follow_info', 'followInfo', 'data', 'liveRoomUserInfo', 'userInfo']) {
    const v = findFollowerCount(obj[k], depth + 1);
    if (v != null) return v;
  }
  return null;
}
let followersBusy = false;
async function refreshFollowers() {
  const u = (config.username || '').replace(/^@/, '').trim();
  if (!u || followersBusy) return;
  followersBusy = true;
  try {
    const res = await webFetch(`https://www.tiktok.com/@${encodeURIComponent(u)}?lang=es`, { headers: { Accept: 'text/html,application/xhtml+xml' } });
    const html = await res.text();
    const m = html.match(/"followerCount":\s*(\d+)/);
    if (m) setFollowers(Number(m[1]), 'perfil');
    else { followersErr = 'TikTok no dejó leer tu perfil esta vez. Se vuelve a intentar solo; mientras, cuenta los seguidores nuevos del live.'; io.emit('followers', followersState()); }
  } catch (e) {
    followersErr = 'No se pudo revisar tu perfil de TikTok (¿sin internet?). Se vuelve a intentar solo.';
    io.emit('followers', followersState());
  } finally { followersBusy = false; }
}
setTimeout(refreshFollowers, 4000);
setInterval(refreshFollowers, 10 * 60 * 1000);

function treeState(event = null, extra = {}) {
  const t = counters.tree;
  // Quién ha aportado más diamantes a este árbol.
  const top = Object.entries(t.donors || {}).sort((a, b) => b[1].diamonds - a[1].diamonds)[0];
  return { total: t.total, goal: trcfg().goal, round: t.round, ornaments: t.ornaments.slice(-80), full: !!treeFull,
    top: top ? { user: top[0], ...top[1] } : null, event, ...extra };
}
// Cada regalo cuelga en el árbol con la foto de quien lo mandó y la imagen del regalo.
// Si mandan varios del mismo (ej. 10 rosas) es uno solo con "×10".
function addDonor(t, p) {
  t.donors ||= {};
  const d = (t.donors[p.user] ||= { name: p.name, avatar: p.avatar, diamonds: 0 });
  d.name = p.name || d.name;
  d.avatar = p.avatar || d.avatar;
  d.diamonds += p.total;
}
function treeAdd(p) {
  if (!p.total) return;
  const count = Math.max(1, Number(p.count) || 1);
  const ts = Date.now();
  const unit = Number(p.diamonds) || Math.round(p.total / count) || 1;
  const make = () => ({ user: p.user, name: p.name, avatar: p.avatar, image: p.image, gift: p.gift, unit, count, badge: count > 1 ? count : 0, diamonds: p.total, ts, c: 0 });
  if (treeFull) {
    // Mientras se festeja, lo nuevo va para el siguiente árbol.
    treeFull.carry.push({ ...make(), i: treeFull.carry.length });
    treeFull.carryTotal += p.total;
    return;
  }
  const t = counters.tree;
  t.total += p.total;
  addDonor(t, p);
  const orn = { ...make(), i: t.seq || 0 };
  t.seq = (t.seq || 0) + 1;
  t.ornaments.push(orn);
  if (t.ornaments.length > 120) t.ornaments = t.ornaments.slice(-120);
  const goal = trcfg().goal;
  if (t.total >= goal) {
    treeFull = { carry: [], carryTotal: t.total - goal };
    t.total = goal;
    io.emit('tree', treeState('full', { orn }));
    setTimeout(treeNext, 9000);
  } else io.emit('tree', treeState('add', { orn }));
  saveCounters();
}
function treeNext() {
  if (!treeFull) return;
  const t = counters.tree;
  const goal = trcfg().goal;
  const over = treeFull.carryTotal;
  t.round += 1;
  t.ornaments = treeFull.carry;
  t.seq = t.ornaments.length;
  t.donors = {};
  for (const o of t.ornaments) addDonor(t, { ...o, total: o.diamonds });
  treeFull = null;
  if (over >= goal) {
    // Un regalo enorme puede llenar varios árboles seguidos: cada uno se festeja.
    treeFull = { carry: [], carryTotal: over - goal };
    t.total = goal;
    saveCounters();
    io.emit('tree', { ...treeState('next'), full: false, total: 0 });
    setTimeout(() => io.emit('tree', treeState('full', { orn: t.ornaments[t.ornaments.length - 1] || null })), 1600);
    setTimeout(treeNext, 1600 + 9000);
    return;
  }
  t.total = over;
  saveCounters();
  io.emit('tree', treeState('next'));
}
export function treeReset() {
  treeFull = null;
  counters.tree = { total: 0, round: 1, ornaments: [], seq: 0, donors: {} };
  saveCounters();
  io.emit('tree', treeState('reset'));
}

// ---------------------------------------------------------------------------
// Conexión con TikTok LIVE
// ---------------------------------------------------------------------------
let conn = null;
let wantConnected = false;
let retryTimer = null;
let status = { state: 'idle', message: 'Sin conectar' };

function setStatus(state, message, extra = {}) {
  status = { state, message, ...extra };
  io.emit('status', status);
  console.log(`[estado] ${message}`);
}

function scheduleRetry(seconds) {
  clearTimeout(retryTimer);
  if (!wantConnected) return;
  retryTimer = setTimeout(() => connectLive(), seconds * 1000);
}

// ---------------------------------------------------------------------------
// Conexión con Kick (va aparte de TikTok: se pueden tener las dos al mismo tiempo)
// ---------------------------------------------------------------------------
let kick = null;
let kickWant = false;
let kickRetry = null;
let kickStatus = { state: 'idle', message: 'Sin conectar' };
function setKickStatus(state, message, extra = {}) {
  kickStatus = { state, message, ...extra };
  io.emit('kickStatus', kickStatus);
  console.log(`[kick] ${message}`);
}
function closeKick() {
  clearTimeout(kickRetry);
  if (kick) { kick.disconnect(); kick = null; }
}
function kickScheduleRetry(seconds) {
  clearTimeout(kickRetry);
  if (!kickWant) return;
  kickRetry = setTimeout(() => connectKick(), seconds * 1000);
}
function kickNewLive(id) {
  if (!id || id === kickLiveId) return;
  kickLiveId = id;
  rankingDirty = true;
  if (config.settings.resetOnNewLive) kickReset();
  else resetKickTop();
}
async function connectKick() {
  closeKick();
  const slug = String(config.kickChannel || '').trim().toLowerCase();
  if (!slug) return setKickStatus('error', 'Escribe tu canal de Kick');
  const k = new KickConnection(slug);
  kick = k;
  const name = () => k.info?.username || slug;
  k.on('chat', (d) => kickChat(d));
  k.on('kicks', (d) => kickGift(d));
  k.on('sub', (d) => kickSub({ user: d.user, months: d.months, kind: 'sub' }));
  k.on('giftsub', (d) => kickSub({ user: d.user, count: d.count, kind: 'giftsub' }));
  k.on('follow', (d) => kickFollow(d));
  k.on('viewers', (n) => { kickStats.viewers = n; broadcastRankings(); });
  k.on('live', (id) => { kickNewLive(id); setKickStatus('connected', `Conectado al live de ${name()}`, { live: true }); });
  k.on('streamEnd', () => { kickStats.viewers = 0; setKickStatus('connected', `Conectado al chat de ${name()} (el live terminó)`, { live: false }); broadcastRankings(); });
  k.on('disconnected', () => {
    if (kick !== k || !kickWant) return;
    setKickStatus('reconnecting', 'Se perdió la conexión con Kick. Reintentando…');
    kickScheduleRetry(10);
  });
  k.on('warn', (err) => console.warn('[kick]', err?.message || err));
  setKickStatus('connecting', `Conectando con kick.com/${slug}…`);
  try {
    const info = await k.connect();
    if (kick !== k) return;
    if (info.live) { kickStats.viewers = info.live.viewers; kickNewLive(info.live.id); }
    setKickStatus('connected', info.live ? `Conectado al live de ${info.username}` : `Conectado al chat de ${info.username} (todavía no estás en vivo)`, { live: !!info.live });
    broadcastRankings();
  } catch (err) {
    if (kick !== k) return;
    const msg = err?.message || String(err);
    if (err?.code === 404) {
      kickWant = false;
      setKickStatus('error', `No encontré el canal "${slug}". Revisa que esté bien escrito (es lo que va después de kick.com/).`);
    } else {
      setKickStatus('error', `No se pudo conectar con Kick: ${msg}. Reintento en 20 s…`);
      kickScheduleRetry(20);
    }
  }
}
function disconnectKick() {
  kickWant = false;
  closeKick();
  kickStats.viewers = 0;
  setKickStatus('idle', 'Desconectado');
  broadcastRankings();
}

async function connectLive() {
  clearTimeout(retryTimer);
  const username = config.username.replace(/^@/, '').trim();
  if (!username) return setStatus('error', 'Escribe tu usuario de TikTok');

  if (conn) {
    try { conn.removeAllListeners(); await conn.disconnect(); } catch {}
    conn = null;
  }

  // enableExtendedGiftInfo queda apagado: descargar la lista de regalos requiere el plan
  // de pago de Euler Stream, y cada evento de regalo ya trae nombre, imagen y diamantes.
  const options = { enableExtendedGiftInfo: false, processInitialData: false };
  if (config.signApiKey) options.signApiKey = config.signApiKey.trim();

  const c = new TikTokLiveConnection(username, options);
  conn = c;
  likeGoal.primed = false;

  c.on(WebcastEvent.GIFT, (d) => handleGift(d));
  c.on(WebcastEvent.LIKE, (d) => handleLike(d));
  c.on(WebcastEvent.CHAT, (d) => handleChat(d));
  c.on(WebcastEvent.FOLLOW, (d) => handleFollow(d));
  c.on(WebcastEvent.SHARE, (d) => handleShare(d));
  c.on(WebcastEvent.SUPER_FAN_JOIN, (d) => handleSubscribe(d));
  c.on(WebcastEvent.SUB_NOTIFY, (d) => handleSubscribe(d));
  c.on(WebcastEvent.MEMBER, (d) => handleMember(d));
  c.on(WebcastEvent.ENVELOPE, (d) => handleChest(d));
  c.on(WebcastEvent.ROOM_USER, (d) => {
    stats.viewers = Number(d.total ?? d.viewerCount ?? 0);
    broadcastRankings();
  });
  c.on(WebcastEvent.STREAM_END, () => {
    setStatus('waiting', 'El live terminó. Esperando a que vuelvas a transmitir…');
    scheduleRetry(30);
  });
  c.on(ControlEvent.DISCONNECTED, () => {
    if (conn !== c || !wantConnected) return;
    if (status.state === 'connected') setStatus('reconnecting', 'Se perdió la conexión. Reintentando…');
    scheduleRetry(10);
  });
  c.on(ControlEvent.ERROR, (err) => console.warn('[tiktok]', err?.info || err?.message || err));

  setStatus('connecting', `Conectando con @${username}…`);
  try {
    const state = await c.connect();
    if (conn !== c) return;
    setStatus('connected', `Conectado al live de @${username}`, { roomId: state?.roomId });
    const fc = findFollowerCount(state?.roomInfo) ?? findFollowerCount(c.roomInfo);
    if (fc) setFollowers(fc, 'live');
    refreshFollowers();
    // Un live nuevo (otra sala) empieza en cero. Si solo se reconectó al mismo live, no se borra nada.
    const roomId = String(state?.roomId || c.roomId || '');
    if (roomId && roomId !== streamRoomId) {
      streamRoomId = roomId;
      if (config.settings.resetOnNewLive) newLiveReset();
      else resetTopGifts();
    }
  } catch (err) {
    if (conn !== c) return;
    const msg = err?.message || String(err);
    if (err instanceof UserOfflineError || /offline|not live|isn't online|not online/i.test(msg)) {
      setStatus('waiting', `@${username} no está en vivo. Reintento cada 30 s…`);
      scheduleRetry(30);
    } else if (/room ?id/i.test(msg)) {
      setStatus('waiting', `No encontré un live activo de @${username}. Revisa que el usuario esté bien escrito y que estés en vivo. Reintento en 30 s…`);
      scheduleRetry(30);
    } else if (/business plan|requires a .*plan|premium/i.test(msg)) {
      wantConnected = false;
      setStatus('error', `Esta función requiere un plan de pago de Euler Stream y la app no debería usarla. Actualiza la app. Detalle: ${msg}`);
    } else if (/rate.?limit/i.test(msg)) {
      setStatus('error', 'Límite de conexiones del servicio gratuito. Reintento en 60 s (una API key de Euler Stream lo evita).');
      scheduleRetry(60);
    } else {
      setStatus('error', `No se pudo conectar: ${msg}. Reintento en 20 s…`);
      scheduleRetry(20);
    }
  }
}

async function disconnectLive() {
  wantConnected = false;
  clearTimeout(retryTimer);
  if (conn) {
    try { conn.removeAllListeners(); await conn.disconnect(); } catch {}
    conn = null;
  }
  setStatus('idle', 'Desconectado');
}

// ---------------------------------------------------------------------------
// Servidor web + sockets
// ---------------------------------------------------------------------------
const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '64kb' }));
app.use('/media', express.static(MEDIA_DIR, { maxAge: '1h' }));

// Sube un archivo para una alerta personalizada. El panel manda el archivo tal cual.
app.post('/api/media', express.raw({ type: () => true, limit: '400mb' }), (req, res) => {
  const orig = String(req.query.name || 'archivo');
  const ext = (orig.split('.').pop() || '').toLowerCase();
  const kind = MEDIA_EXT[ext];
  if (!kind) return res.status(400).json({ error: 'Formato no compatible. Usa MP4, WEBM, GIF, PNG, JPG o WEBP (o MP3, WAV u OGG para sonidos).' });
  if (!req.body?.length) return res.status(400).json({ error: 'El archivo llegó vacío.' });
  const slug = orig.slice(0, -(ext.length + 1)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'alerta';
  const file = `${Date.now().toString(36)}-${slug}.${ext === 'jpeg' ? 'jpg' : ext}`;
  try {
    fs.writeFileSync(path.join(MEDIA_DIR, file), req.body);
    res.json({ file, kind });
  } catch (e) {
    res.status(500).json({ error: 'No se pudo guardar el archivo: ' + e.message });
  }
});

// Pide una página de internet. Dentro de la app usa la red de Chromium (como un navegador),
// que pasa mejor por las protecciones de sitios como TikTok o MyInstants.
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
async function webFetch(url, { timeout = 15000, headers = {} } = {}) {
  const h = { 'User-Agent': BROWSER_UA, 'Accept-Language': 'es-MX,es;q=0.9', ...headers };
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeout);
  try {
    if (process.versions.electron && !process.env.STREAMV2_NODE_FETCH) {
      const { net } = await import('electron');
      return await net.fetch(url, { headers: h, signal: ctl.signal });
    }
    return await fetch(url, { headers: h, signal: ctl.signal });
  } finally { clearTimeout(tm); }
}

// --- MyInstants: buscar botones de sonido y guardarlos como tus sonidos ----------------------
const MI_BASE = process.env.STREAMV2_MI_BASE || 'https://www.myinstants.com';
const MI_SOUND = /^\/media\/sounds\/[^?#\s'"<>]+\.mp3$/i;
const MI_INSTANT = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?instant\/[a-z0-9_-]+\/?$/i;
const htmlText = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, ' ').trim();
function parseInstants(html) {
  const out = [];
  const seen = new Set();
  for (const chunk of String(html).split(/<div[^>]+class="[^"]*\binstant\b[^"]*"/i).slice(1)) {
    const part = chunk.slice(0, 3000);
    const snd = part.match(/\/media\/sounds\/[^'"\s<>?#]+?\.mp3/i)?.[0] || '';
    const link = part.match(/href="(\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?instant\/[^"#?]+)"/i)?.[1] || '';
    const name = htmlText(part.match(/class="[^"]*instant-link[^"]*"[^>]*>([^<]+)</i)?.[1]
      || part.match(/title="(?:Reproducir (?:el )?sonido (?:de )?|Play )([^"]+)"/i)?.[1]
      || (link ? decodeURIComponent(link.split('/').filter(Boolean).pop()).replace(/-\d+$/, '').replace(/[-_]+/g, ' ') : ''));
    const key = link || snd;
    if (!key || seen.has(key) || !name) continue;
    seen.add(key);
    out.push({ name: name.slice(0, 60), sound: MI_SOUND.test(snd) ? snd : '', page: MI_INSTANT.test(link) ? link : '' });
    if (out.length >= 60) break;
  }
  return out;
}
// Si el botón no traía su mp3, se busca en su página.
async function miSoundPath({ sound, page }) {
  if (MI_SOUND.test(String(sound || ''))) return String(sound);
  if (!MI_INSTANT.test(String(page || ''))) throw new Error('Sonido no válido');
  const r = await webFetch(MI_BASE + page);
  const m = (await r.text()).match(/\/media\/sounds\/[^'"\s<>?#]+?\.mp3/i);
  if (!m) throw new Error('No encontré el audio de ese botón');
  return m[0];
}
app.get('/api/myinstants', async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const page = clampN(req.query.page, 1, 50, 1);
  // Sin búsqueda: los más populares en México.
  const url = q ? `${MI_BASE}/es/search/?name=${encodeURIComponent(q)}${page > 1 ? `&page=${page}` : ''}` : `${MI_BASE}/es/index/mx/${page > 1 ? `?page=${page}` : ''}`;
  try {
    const r = await webFetch(url);
    if (r.status === 404) return res.json({ items: [], more: false });
    if (!r.ok) throw new Error(`MyInstants respondió ${r.status}`);
    const html = await r.text();
    const items = parseInstants(html);
    if (!items.length && /cf-chl|challenge-platform|Just a moment/i.test(html)) throw new Error('MyInstants pidió verificación. Intenta de nuevo en un momento.');
    res.json({ items, more: new RegExp(`[?&]page=${page + 1}\\b`).test(html) });
  } catch (e) {
    res.status(502).json({ error: e.name === 'AbortError' ? 'MyInstants tardó demasiado. Revisa tu internet.' : `No se pudo buscar en MyInstants: ${e.message}` });
  }
});
// Escuchar un botón antes de guardarlo (pasa por aquí para que suene igual dentro de la app).
app.get('/api/myinstants/audio', async (req, res) => {
  try {
    const p = await miSoundPath({ sound: req.query.sound, page: req.query.page });
    const r = await webFetch(MI_BASE + p);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 10 * 1024 * 1024) throw new Error('El sonido es demasiado grande');
    res.set('Content-Type', 'audio/mpeg');
    res.set('Cache-Control', 'max-age=3600');
    res.send(buf);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});
// Guarda un botón de MyInstants como uno de tus sonidos.
app.post('/api/myinstants/save', async (req, res) => {
  try {
    const { sound, page } = req.body || {};
    const name = htmlText(req.body?.name).slice(0, 60) || 'Sonido de MyInstants';
    const p = await miSoundPath({ sound, page });
    const r = await webFetch(MI_BASE + p);
    if (!r.ok) throw new Error(`MyInstants respondió ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length) throw new Error('El sonido llegó vacío');
    if (buf.length > 10 * 1024 * 1024) throw new Error('El sonido es demasiado grande (más de 10 MB)');
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'sonido';
    const file = `${Date.now().toString(36)}-${slug}.mp3`;
    fs.writeFileSync(path.join(MEDIA_DIR, file), buf);
    res.json({ file, name, kind: 'audio' });
  } catch (e) {
    res.status(502).json({ error: e.name === 'AbortError' ? 'MyInstants tardó demasiado. Revisa tu internet.' : `No se pudo guardar el sonido: ${e.message}` });
  }
});

// Genera el audio de una voz. El panel manda la voz y el texto; la key se queda aquí.
app.post('/api/tts', async (req, res) => {
  try {
    const { character, text } = req.body || {};
    const c = character || {};
    const out = await synthesize(
      { voice: c.voice, emotion: c.emotion, speed: c.speed, model: config.settings.voices.model },
      text,
      config.voiceKeys.fish,
      addUsage
    );
    res.set('Content-Type', out.mime);
    res.set('X-Cache', out.cached ? 'HIT' : 'MISS');
    res.send(out.buffer);
  } catch (err) {
    sendError(res, err);
  }
});

// Explorador de voces de Fish Audio.
app.get('/api/voices', async (req, res) => {
  try {
    const out = await listVoices(config.voiceKeys.fish, {
      q: req.query.q,
      page: req.query.page,
      sort: req.query.sort,
      lang: req.query.lang ?? 'es',
      mine: req.query.mine === '1',
    });
    res.json(out);
  } catch (err) {
    sendError(res, err);
  }
});

function sendError(res, err) {
  const status = err instanceof VoiceError ? err.status : 500;
  if (!(err instanceof VoiceError)) console.error('[voz]', err);
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: err.message || String(err) });
}

const server = http.createServer(app);
const io = new Server(server);

const TEST_NAMES = ['Lupita', 'ElPana_77', 'Sofi.gg', 'DonCarlos', 'MaríaJosé', 'Kevin_mx', 'Valeria✨'];
const TEST_GIFTS = [
  { name: 'Rosa', diamonds: 1 },
  { name: 'TikTok', diamonds: 1 },
  { name: 'Corazón', diamonds: 10 },
  { name: 'Dona', diamonds: 30 },
  { name: 'Perfume', diamonds: 20 },
  { name: 'León', diamonds: 29999 },
  { name: 'Universo', diamonds: 44999 },
];
const TEST_COMMENTS = [
  '¡Saludos desde Guadalajara!',
  'jajaja qué buena jugada',
  '¿Qué sensibilidad usas?',
  'Primera vez en tu live, me encanta',
  '!comando que no se debe leer',
  'mira esto https://ejemplo.com',
];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fakeUser = (name = pick(TEST_NAMES)) => ({
  displayId: name.toLowerCase().replace(/[^a-z0-9_.]/g, ''),
  nickname: name,
});

io.on('connection', (socket) => {
  socket.emit('config', publicConfig());
  socket.emit('status', status);
  socket.emit('rankings', rankings());
  socket.emit('chatHistory', chatHistory.slice(-20));
  socket.emit('topGifts', { list: topGifts, record: null });
  socket.emit('kickStatus', kickStatus);
  socket.emit('kickTopGifts', { list: kickTop, record: null });
  socket.emit('timer', timerState());
  socket.emit('matches', matchesState());
  socket.emit('tree', treeState());
  socket.on('tree', (a = {}) => { if (a.action === 'reset') treeReset(); });
  socket.emit('followers', followersState());
  socket.on('followers', (a = {}) => {
    if (a.action === 'refresh') refreshFollowers();
    if (a.action === 'set') setFollowers(a.count, 'manual');
  });
  socket.on('timer', (a = {}) => timerAction(String(a.action || ''), a.value));
  socket.on('matches', (a = {}) => matchesAction(String(a.action || ''), a.value));
  socket.emit('rank', rankPublic());
  socket.on('rank', (a = {}) => rankAction(String(a.action || ''), a.value));

  // Qué plataformas están prendidas. Al apagar una se desconecta.
  socket.on('setPlatforms', ({ tiktok, kick: k } = {}) => {
    if (typeof tiktok === 'boolean') config.tiktokOn = tiktok;
    if (typeof k === 'boolean') config.kickOn = k;
    if (!config.tiktokOn && !config.kickOn) config.tiktokOn = true;
    if (!config.tiktokOn && (wantConnected || conn)) { config.autoConnect = false; disconnectLive(); }
    if (!config.kickOn && (kickWant || kick)) { config.kickAuto = false; disconnectKick(); }
    saveConfig();
    io.emit('config', publicConfig());
  });

  socket.on('connectKick', ({ channel } = {}) => {
    if (typeof channel === 'string') config.kickChannel = channel.replace(/^@/, '').replace(/^https?:\/\/(www\.)?kick\.com\//i, '').replace(/[/?#].*$/, '').trim().toLowerCase();
    config.kickOn = true;
    config.kickAuto = true;
    saveConfig();
    io.emit('config', publicConfig());
    kickWant = true;
    connectKick();
  });
  socket.on('disconnectKick', () => {
    config.kickAuto = false;
    saveConfig();
    disconnectKick();
  });
  socket.on('resetKick', () => kickReset());

  socket.on('connectLive', ({ username, signApiKey } = {}) => {
    if (typeof username === 'string') config.username = username.replace(/^@/, '').trim();
    if (typeof signApiKey === 'string') config.signApiKey = signApiKey.trim();
    // otra cuenta: los seguidores se vuelven a leer de su perfil
    if (counters.followers.user && counters.followers.user !== config.username) { counters.followers = { count: 0, source: '', at: 0, user: config.username }; saveCounters(); }
    setTimeout(refreshFollowers, 500);
    config.autoConnect = true;
    saveConfig();
    io.emit('config', publicConfig());
    wantConnected = true;
    connectLive();
  });

  socket.on('disconnectLive', () => {
    config.autoConnect = false;
    saveConfig();
    disconnectLive();
  });

  socket.on('saveVoiceKey', ({ provider, key } = {}) => {
    if (!(provider in config.voiceKeys)) return;
    config.voiceKeys[provider] = String(key || '').trim();
    saveConfig();
    io.emit('config', publicConfig());
  });

  socket.on('saveSettings', (settings) => {
    config.settings = deepMerge(DEFAULT_CONFIG.settings, settings);
    for (const c of config.settings.voices.characters || []) if (c && typeof c === 'object') c.volume = voiceVolume(c.volume);
    config.settings.alerts.custom = cleanCustom(config.settings.alerts.custom);
    cleanAlertSounds(config.settings.alerts);
    cleanSeason(config.settings.season);
    config.settings.scenes = cleanScenes(config.settings.scenes);
    saveConfig();
    io.emit('config', publicConfig());
    io.emit('tree', treeState());
  });

  socket.on('resetTopGifts', () => resetTopGifts());

  socket.on('resetRanking', () => {
    likesByUser.clear();
    giftsByUser.clear();
    stats.totalLikes = 0;
    likeGoal.primed = false;
    stats.diamonds = 0;
    stats.follows = 0;
    rankingDirty = true;
    saveRanking();
    io.emit('rankings', rankings());
  });

  // --- Modo de prueba (para revisar overlays sin estar en vivo) ---
  socket.on('test:gift', () => {
    // Si ya te han mandado regalos, la prueba usa uno de esos (nombre e imagen reales).
    const known = catalogList().filter((x) => x.diamonds > 0);
    const real = known.length ? pick(known) : null;
    const g = real || pick(TEST_GIFTS);
    handleGift(
      { user: fakeUser(), giftName: g.name, giftId: real?.id || '', giftPictureUrl: real?.image || '', diamondCount: g.diamonds, repeatCount: 1 + Math.floor(Math.random() * 5), repeatEnd: 1 },
      true
    );
  });
  socket.on('test:chat', (o) => handleChat({ user: fakeUser(), content: pick(TEST_COMMENTS), follower: o?.follower }, true));
  socket.on('test:likes', () => {
    for (let i = 0; i < 6; i++) handleLike({ user: fakeUser(), count: 1 + Math.floor(Math.random() * 40) });
  });
  socket.on('test:follow', () => handleFollow({ user: fakeUser() }, true));
  socket.on('test:sub', () => handleSubscribe({ user: fakeUser(), subMonth: pick([1, 1, 3, 6]) }, true));
  socket.on('test:likegoal', () => {
    const every = config.settings.alerts.likeGoalEvery;
    io.emit('likeGoal', { ...normUser(fakeUser()), goal: every * (1 + Math.floor(Math.random() * 6)), platform: 'tiktok', test: true });
  });
  socket.on('test:chest', () => {
    const u = normUser(fakeUser());
    handleChest({ envelopeInfo: { envelopeId: `prueba-${Date.now()}`, sendUserName: u.name, sendUserId: u.user, diamondCount: pick([99, 500, 1000, 5000]), peopleCount: pick([10, 25, 50]) } }, true);
  });
  socket.on('test:join', () => io.emit('join', { ...normUser(fakeUser()), platform: 'tiktok', test: true }));
  // Pruebas de Kick
  socket.on('test:kick:chat', () => kickChat({ user: fakeUser(), content: pick(TEST_COMMENTS) }, true));
  socket.on('test:kick:kicks', () => kickGift({ user: fakeUser(), name: 'Kicks', amount: pick([1, 10, 50, 100, 500, 1000]) }, true));
  socket.on('test:kick:sub', () => kickSub({ user: fakeUser(), months: 1 + Math.floor(Math.random() * 6), kind: 'sub' }, true));
  socket.on('test:kick:giftsub', () => kickSub({ user: fakeUser(), count: pick([1, 5, 10]), kind: 'giftsub' }, true));
  socket.on('test:kick:follow', () => kickFollow({ user: fakeUser() }, true));

  // Probador de alertas del panel: sale en OBS y el bot la lee, pero no cuenta para rankings ni récords.
  socket.on('test:alert', (t = {}) => {
    const name = String(t.name || 'Prueba').slice(0, 40);
    const who = { user: name.toLowerCase().replace(/[^a-z0-9._]/g, '') || 'prueba', name, avatar: '' };
    if (t.type === 'follow') return io.emit('follow', { ...who, test: true });
    if (t.type === 'share') return io.emit('share', { ...who, test: true });
    const diamonds = Math.max(0, Math.min(1e6, Math.round(Number(t.diamonds) || 0)));
    const count = Math.max(1, Math.min(9999, Math.round(Number(t.count) || 1)));
    io.emit('gift', {
      ...who, gift: String(t.gift || 'Regalo').slice(0, 60), giftId: String(t.giftId || '').slice(0, 30),
      image: String(t.image || '').slice(0, 600), diamonds, count, total: diamonds * count, test: true,
    });
  });

  // Solo para desarrollo: inyecta eventos con la forma exacta de TikTok.
  if (process.env.KIT_DEBUG) {
    socket.on('debug:raw', ({ type, data }) => {
      ({ gift: handleGift, like: handleLike, chat: handleChat, follow: handleFollow, sub: handleSubscribe, member: handleMember, chest: handleChest })[type]?.(data);
    });
  }
});

function publicConfig() {
  return {
    username: config.username,
    tiktokOn: config.tiktokOn,
    kickOn: config.kickOn,
    kickChannel: config.kickChannel,
    hasSignApiKey: Boolean(config.signApiKey),
    fishKey: config.voiceKeys.fish ? '••••' + config.voiceKeys.fish.slice(-4) : '',
    fishModels: FISH_MODELS,
    voiceUsage: usage[monthKey()] || {},
    settings: config.settings,
    giftCatalog: catalogList(),
    port: PORT,
  };
}

// Lo usa la app de escritorio para saber si estás en vivo antes de cerrar.
export const getStatus = () => (status.state === 'connected' || kickStatus.state !== 'connected' ? status : kickStatus);

// Guarda todo de inmediato (al cerrar la app o antes de actualizar).
export function flush() {
  try { fs.writeFileSync(COUNTERS_FILE, JSON.stringify(counters, null, 1)); } catch {}
  rankingDirty = true;
  saveRanking(true);
  try { fs.writeFileSync(USAGE_FILE, JSON.stringify(usage, null, 2)); } catch {}
}

export const ready = new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(PORT, HOST, () => {
    server.off('error', reject);
    const url = `http://${HOST}:${PORT}`;
    console.log(`StreamV2 listo en ${url} (datos en ${DATA_DIR})`);
    if (!DESKTOP && !process.env.NO_OPEN) openBrowser(url);
    if (config.tiktokOn && config.autoConnect && config.username) {
      wantConnected = true;
      connectLive();
    }
    if (config.kickOn && config.kickAuto && config.kickChannel) {
      kickWant = true;
      connectKick();
    }
    resolve({ url, port: PORT });
  });
});

if (!DESKTOP) {
  ready.catch((err) => {
    console.error(err.code === 'EADDRINUSE' ? `El puerto ${PORT} ya está en uso. ¿Ya tienes StreamV2 abierto?` : err);
    process.exit(1);
  });
  const shutdown = () => { flush(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

function openBrowser(url) {
  const cmd =
    process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

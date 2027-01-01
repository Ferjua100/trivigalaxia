#!/usr/bin/env node
// Trae el motor y los datos del juego de origen (el del propio dueño) a shared/torres/. Se hace una vez, y otra cada vez que cambie el origen.
//
//   TORRES_ORIGEN=/ruta/al/juego node tools/torres/traer.mjs                 escribe shared/torres/src, shared/torres/datos y tools/torres/huellas.json
//   TORRES_ORIGEN=/ruta/al/juego node tools/torres/traer.mjs --comprobar     no escribe: sale con error si lo que hay no es lo que saldría
//
// El origen solo se lee. Lo copiado NO se toca a mano: cada cambio está aquí, en CAMBIOS, y si un cambio no encuentra su sitio el guion se para.
// Tres archivos no se copian: van recortados en tools/torres/recortes/. `mazos.json` y `rivales.json` son nuestros y tampoco los toca.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ACERTAR, CAMPOS, CRIATURAS, TROPA_DE_TORRE, campo, cartel, torre, tropa } from './cartas.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = resolve(AQUI, '../..');
const ORIGEN = process.env.TORRES_ORIGEN, COMPROBAR = process.argv.includes('--comprobar');
if (!ORIGEN || !existsSync(join(ORIGEN, 'src/battle/battleEngine.js'))) { console.error('Falta TORRES_ORIGEN: la carpeta del juego de origen.'); process.exit(2); }
const leer = (...p) => readFileSync(join(...p), 'utf8');
const huella = (t) => createHash('sha256').update(t).digest('hex');

// ---------------------------------------------------------------- el motor
const COPIADOS = [
  ...['ai', 'anywhere', 'arenaLayout', 'battleEngine', 'battleRenderer', 'detMath', 'effects', 'entities', 'mirrorView', 'namedActions', 'renderFx2_0', 'renderFxAnywhere',
    'renderFxArenasAltas', 'renderFxBuildings', 'snapshot', 'targeting', 'towerTroops', 'modes/classic',
    'abilities/index', 'abilities/abilities_2_0', 'abilities/abilities_anywhere', 'abilities/abilities_arenas_altas', 'abilities/abilities_buildings', 'abilities/abilities_online'].map((f) => `battle/${f}.js`),
  ...['audio', 'audioData2_0', 'ambienceBeds', 'battleSounds'].map((f) => `audio/${f}.js`),
  ...['registry', 'rng', 'util'].map((f) => `core/${f}.js`),
];
const RECORTADOS = ['battle/battleSetup.js', 'battle/modes/index.js', 'core/contentLoader.js'];

/** [texto de origen, texto nuevo, cuántas veces sale]. Sin número, una. */
const CAMBIOS = {
  'battle/entities.js': [
    ["name: type === 'king' ? 'Torre del Rey' : 'Torre Princesa', emoji: type === 'king' ? '👑' : '🏰',", "name: type === 'king' ? 'Torre central' : 'Torre lateral', emoji: '',"],
    ["def.emoji || '❔'", "def.emoji || '?'"], ["def.emoji || '👹'", "def.emoji || '?'"],
  ],
  'battle/battleEngine.js': [
    ["def.emoji || '❔'", "def.emoji || '?'"],
    // Lo que cambia de forma (Brote → Roble) conserva la fuerza de haber acertado.
    [": { level: u.level, deploy: false });", ": { level: u.level, buff: u.buffMult > 1 ? { statMult: u.buffMult } : null, deploy: false });"],
  ],
  'battle/towerTroops.js': [["troop.emoji || '🏹'", "troop.emoji || ''"]],
  'battle/effects.js': [["emoji = '😀'", "emoji = ''"]],
  'battle/battleRenderer.js': [
    // El fondo pintado sin dibujo (mientras llega el del campo) va sin adornos.
    [/const DECOR_EMOJI_BASE = \{[\s\S]*?\};/, 'const DECOR_EMOJI_BASE = {};'],
    ["    if (!decor.length) decor.push('🌿');\n", ''],
    ['    for (const [x, y] of spots) {', '    for (const [x, y] of decor.length ? spots : []) {'],
    ["e.emoji || '❔'", "e.emoji || '?'"],
    [/ {6}ctx\.font = `\$\{r \* \(isKing \? 0\.9 : 0\.6\)\}px sans-serif`.*\n.*'👑' : '🚩'.*\n/, ''],
    ["ctx.fillText('💤',", "ctx.fillStyle = '#ffffff'; ctx.fillText('Zzz',"],
    ["ctx.fillText('🧁', x + r * 0.62, feetY - hgt * 0.85);", ''],
    ["emoji: '🎃'", "emoji: '?'"], ["polyDef.emoji || '🎃'", "polyDef.emoji || '?'"],
    ["ctx.fillText('❄️',", "ctx.fillText('*',"], ["Text('❄',", "Text('*',", 2],
    // La nota de la fanfarria, dibujada: la letra del juego no la trae.
    ["ctx.fillText('🎺', x + size * 0.34, topY - s * 0.05 + (reducedMotion ? 0 : Math.sin(time * 4 + e.id) * s * 0.06));",
      "drawNote(ctx, x + size * 0.34, topY - s * 0.05 + (reducedMotion ? 0 : Math.sin(time * 4 + e.id) * s * 0.06), s * 0.38);"],
    ['function hexA(hex, a) {', `/** Una corchea: la cabeza, el palo y el rabillo. */
function drawNote(ctx, x, y, size) {
  ctx.save(); ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#1b1f4b'; ctx.lineWidth = Math.max(1, size * 0.1);
  ctx.beginPath(); ctx.ellipse(x - size * 0.12, y + size * 0.32, size * 0.22, size * 0.16, -0.4, 0, 7);
  ctx.moveTo(x + size * 0.02, y + size * 0.3); ctx.lineTo(x + size * 0.02, y - size * 0.45); ctx.quadraticCurveTo(x + size * 0.4, y - size * 0.3, x + size * 0.32, y + size * 0.05);
  ctx.quadraticCurveTo(x + size * 0.3, y - size * 0.16, x + size * 0.12, y - size * 0.2); ctx.lineTo(x + size * 0.12, y + size * 0.3); ctx.closePath();
  ctx.stroke(); ctx.fill(); ctx.restore();
}
/** La estrella de quien ha acertado: dorada y con borde, para que se vea sobre cualquier campo. */
function drawPowerStar(ctx, x, y, r) {
  ctx.save(); ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#1b1f4b'; ctx.lineWidth = Math.max(1.5, r * 0.3); ctx.lineJoin = 'round'; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.48 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
}
function hexA(hex, a) {`],
    ["ctx.fillText('🧁', x + size * 0.34,", "ctx.fillText('', x + size * 0.34,"], ["f.gift ? '🎁' : '🧁'", "''"],
    ["|| '🌰'", "|| '?'"], ["emoji: '🥥'", "emoji: '?'"], ["d.emoji || '😀'", "d.emoji || ''"],
    ["1.6, '🛡️', { size: 0.5 }", "1.6, 'Escudo', { size: 0.42 }"], ["1.8, '🛡️', { size: 0.6, life: 0.6 }", "1.8, '¡Parado!', { size: 0.45, life: 0.7 }"],
    ["'⏳', { size: 1.2,", "'¡Tiempo!', { size: 0.8,"], ["'❗', { size: 1.1, life: 1 }", "'¡Despierta!', { color: '#ffd54f', size: 0.7, life: 1.3 }"],
    ["'💨', { size: 0.8 }", "'¡Casi!', { size: 0.6 }"], ["'💨', { size: 0.6, life: 0.5 }", "'¡A la carga!', { size: 0.45, life: 0.6 }"],
    ["`+${e.amount} ⚡`, { color: '#e040fb', size: 0.9,", "`+${e.amount} de energía`, { color: '#ffd54f', size: 0.8,"],
    ["'🎺', { size: 0.8, life: 0.9 }", "'¡Tararí!', { color: '#ffd54f', size: 0.6, life: 1 }"],
    // Quien ha acertado se nota mientras viva: más grande, con brillo y aro dorados y una estrella junto a su vida.
    ["'¡POTENCIADA!', { color: '#ffd54f', size: 0.75, life: 1.5, rise: 1.2 }", "'¡Más fuerza!', { color: '#ffd54f', size: 0.75, life: 1.5, rise: 1.2 }"],
    ['    const size = unitSize(e);\n    const anim = !reducedMotion;', '    const size = unitSize(e) * (e.powered ? 1.18 : 1);\n    const anim = !reducedMotion;'],
    ['ctx.globalAlpha = 0.45 + Math.sin(time * 6) * 0.2;', 'ctx.globalAlpha = reducedMotion ? 0.6 : 0.55 + Math.sin(time * 6) * 0.2;'],
    ['ctx.arc(x, y - lift - baseR * 0.4, baseR * 1.8, 0, 7); ctx.fill(); ctx.restore();', `ctx.arc(x, y - lift - baseR * 0.4, baseR * 1.8, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = Math.max(2.5, s * 0.1); ctx.beginPath(); ctx.ellipse(x, y + baseR * 0.32, baseR * 1.2, baseR * 0.52, 0, 0, 7); ctx.stroke(); ctx.restore();`],
    ["    if (showLevel && e.level && e.kind !== 'tower') {", "    if (e.powered) drawPowerStar(ctx, x - w / 2 - h * 0.7, y, h * 1.15);\n    if (showLevel && e.level && e.kind !== 'tower') {"],
    // Sin niveles de carta ni de torre en pantalla mientras todo vaya al mismo (el 1).
    ["if (showLevel && e.level && e.kind !== 'tower') {", "if (showLevel && e.level > 1 && e.kind !== 'tower') {"],
    ['  function drawTowerLevel(t, rightX, cy, h, centerX = null) {\n', '  function drawTowerLevel(t, rightX, cy, h, centerX = null) {\n    if (!(t.level > 1)) return;\n'],
    ["(skin.id ? `assets/towers/${skin.id}_${type === 'king' ? 'king' : 'princess'}.webp` : null)", 'null'],
    ['`assets/cosmetics/fx/${id}.webp`', '`/torres/dibujos/v1/efectos/${id}.webp`'],
    [/'Lilita One'/g, "'Fredoka'"],
  ],
  'battle/renderFx2_0.js': [
    [/export const DECOR_2_0 = \{[\s\S]*?\n\};/, 'export const DECOR_2_0 = {};'],
    ["'💨', { size: 0.7 }", "'¡Uy!', { size: 0.6 }"], ["'👀'", "'¡Te vi!'"], ["'🎵', { size: 0.7, life: 1 }", "'¡La, la!', { size: 0.6, life: 1 }"],
    ["'🎵'.repeat(Math.min(2, e.stacks || 1))", "'¡Más fuerza!'"], ["'👑'", "'¡Furia!'"], ["'⏳', { size: 0.8, life: 1.1 }", "'¡Atrás!', { size: 0.6, life: 1.1 }"],
    ["ctx.fillText('👻',", "ctx.fillText('',"], ["e.mimicOf.emoji || '❓'", "'?'"], ["'🎵'.repeat(Math.min(2, e.avengeStacks))", "'+'.repeat(Math.min(2, e.avengeStacks))"],
    ["emojiAt(ctx, '🛡️',", "emojiAt(ctx, '',"], ["emojiAt(ctx, '⏳',", "emojiAt(ctx, '',"],
  ],
  'battle/renderFxAnywhere.js': [
    // La señal de «aquí no», dibujada.
    ["emojiAt(ctx, '🚫', X(z.x), Y(z.y + dy * z.r * 0.72), Math.max(14, s * 0.75));", 'drawNoSign(ctx, X(z.x), Y(z.y + dy * z.r * 0.72), Math.max(14, s * 0.75) / 2);'],
    ['const emojiAt =', `const drawNoSign = (ctx, x, y, r) => {
  ctx.save(); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#d32f2f'; ctx.lineWidth = Math.max(2, r * 0.28);
  ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.6); ctx.lineTo(x + r * 0.6, y + r * 0.6); ctx.stroke(); ctx.restore();
};
const emojiAt =`],
    ["t.emoji || '❔'", "'!'"], ["fallbackEmoji = '🌰'", "fallbackEmoji = '?'"], ["'💫', { size: 0.7, life: 1 }", "'¡Qué mareo!', { size: 0.45, life: 1 }"],
  ],
  'battle/renderFxBuildings.js': [["ctx.fillText('⚡', x, y);", ''], ["ctx.fillText('⏳',", "ctx.fillText('',"], ['/ 10} ⚡`', '/ 10} de energía`']],
  'audio/audio.js': [
    ["'assets/music/batalla_epica.ogg'", "'/torres/musica/v1/batalla_epica.ogg'"], ["'assets/music/batalla_final.ogg'", "'/torres/musica/v1/batalla_final.ogg'"],
    // Con la música a 0 no se descarga; si luego se sube, empieza.
    ["    if (!ac || ac.state !== 'running') return;\n    if (track && !track.stopped && (track.theme === id", "    if (!ac || ac.state !== 'running' || vol.music <= 0) return;\n    if (track && !track.stopped && (track.theme === id"],
    ['      musicBus.gain.setTargetAtTime(vol.music * MUSIC_MASTER, now, 0.05);\n', '      musicBus.gain.setTargetAtTime(vol.music * MUSIC_MASTER, now, 0.05);\n      if (vol.music > 0 && wantedTheme && !track) playMusic(wantedTheme);\n'],
    // Al salir de la batalla hay que poder soltarlo todo.
    ["    document.addEventListener('visibilitychange', () => {\n      if (!ac) return;", "    document.addEventListener('visibilitychange', onVisible);\n  }\n  function onVisible() {\n      if (!ac) return;"],
    ["        }).catch(() => {});\n      }\n    });\n  }\n", `        }).catch(() => {});
      }
  }
  /** Calla, suelta el oyente de la pestaña y cierra el aparato. Después de esto ya no suena más: se hace otro. */
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    if (!ac) return;
    stopMusic(); stopAmbience();
    try { const p = ac.close(); if (p && p.catch) p.catch(() => {}); } catch { /* ya cerrado */ }
  }
`],
    ['    if (ac || !AC) return ac;\n', '    if (ac || !AC || destroyed) return ac;\n'],
    ['  let voices = 0;\n', '  let voices = 0; let destroyed = false;\n'],
    ['unlock, playAmbience, stopAmbience,\n', 'unlock, playAmbience, stopAmbience, destroy,\n'],
  ],
};
/** Marcas de otros juegos y emojis en los comentarios. */
const COMENTARIOS = [[/ \(como en \S+ Royale\)/g, ''], [/Touchdown Royale/g, 'Touchdown'], [/asesino_vacio/g, 'capa_vacio'], [/[\u{1F000}-\u{1FAFF}\u2600-\u2604\u2607-\u2668\u266C-\u267F\u2690-\u27BF\u2B00-\u2BFF\u231A-\u23FF\uFE0F]/gu, '']];

function motor() {
  const out = {};
  for (const f of COPIADOS) {
    let t = leer(ORIGEN, 'src', f);
    for (const [de, a, veces = 1] of CAMBIOS[f] ?? []) {
      const n = de instanceof RegExp ? (t.match(new RegExp(de.source, de.flags.replace('g', '') + 'g')) ?? []).length : t.split(de).length - 1;
      if (de instanceof RegExp && de.flags.includes('g') ? n < 1 : n !== veces) throw new Error(`${f}: el cambio «${String(de).slice(0, 70)}» sale ${n} veces, no ${veces}`);
      t = de instanceof RegExp ? t.replace(de, () => a) : t.split(de).join(a);
    }
    for (const [de, a] of COMENTARIOS) t = t.replace(de, a);
    out[f] = t;
  }
  for (const f of RECORTADOS) out[f] = leer(AQUI, 'recortes', f);
  // Nada puede quedar apuntando a un archivo que no está.
  for (const [f, t] of Object.entries(out)) for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
    const r = join(dirname(f), m[1]);
    if (!out[r]) throw new Error(`${f} pide ${r}, que no se copia`);
  }
  return out;
}

// ---------------------------------------------------------------- los datos
const { applyBalanceToRaw } = await import(pathToFileURL(join(ORIGEN, 'src/battle/balance.js')));
const quedarse = (o, claves) => Object.fromEntries(claves.filter((k) => o[k] != null).map((k) => [k, o[k]]));
/** Lo que se cambia en los textos de las cartas: nada de jerga. */
const TEXTOS = {
  bola_fuego: { name: 'Bola de Fuego' },
  tetera_sanadora: { description: 'Una tetera mágica que echa vapor calentito: cada segundo cura un poquito a tus tropas cercanas. ¡Ponla detrás de la más fuerte!' },
  reina_dragona: { description: 'La reina de todos los dragones. Su fuego se calienta cuanto más ataca. Si aciertas una operación, ¡hace caer meteoritos!' },
};
function carta(c) {
  const { artPrompt, emoji, mathGate, counters, sound, art, sprite, spriteBack, description, name, ...resto } = c;
  return {
    id: c.id, name, description, ...resto, ...TEXTOS[c.id],
    ...(mathGate ? { mathGate: { context: mathGate.context } } : {}), ...(counters ? { counters } : {}), ...(sound ? { sound } : {}),
    ...(art ? { art: cartel(c.id) } : {}), ...(sprite ? { sprite: tropa(c.id) } : {}), ...(spriteBack ? { spriteBack: tropa(c.id, true) } : {}),
  };
}
function datos() {
  const json = (f) => JSON.parse(leer(ORIGEN, 'content', f));
  // Con los ajustes de equilibrio ya puestos, como hace el origen al cargar.
  const equilibrado = applyBalanceToRaw({ cards: json('cards.json'), tokens: json('tokens.json') }, json('balance.json'));
  const cartas = equilibrado.cards.cards.filter((c) => CAMPOS.includes(c.unlockArena));
  const ids = new Set(cartas.map((c) => c.id));
  const cruda = (c) => { const { unlockArena, ...r } = carta(c); if (r.counters) r.counters = r.counters.filter((id) => ids.has(id)); return r; };
  const clasico = json('game_modes.json').modes.find((m) => m.id === 'classic');
  const prog = json('progression.json'), tt = json('tower_troops.json'), arquera = tt.troops.find((t) => t.id === TROPA_DE_TORRE);
  const arenas = json('arenas.json').arenas.filter((a) => CAMPOS.includes(a.id));
  return {
    'cartas.json': { cards: cartas.map(cruda) },
    'criaturas.json': { tokens: equilibrado.tokens.tokens.filter((t) => CRIATURAS.includes(t.id)).map((t) => { const { token, ...r } = cruda(t); return r; }) },
    // aiLevel: 1 en los tres. En el origen sube con el campo; aquí las cartas de los dos lados van siempre igual.
    'campos.json': { arenas: arenas.map((a) => ({ id: a.id, order: a.order, name: a.name, theme: a.theme, field: campo(a.id), towerSkin: a.towerSkin, aiLevel: 1 })) },
    'reglas.json': { modes: [{ id: 'classic', name: 'Contra la máquina', handler: 'classic', rules: { ...clasico.rules, mathBonus: ACERTAR } }] },
    'torres.json': {
      progression: { towers: prog.towers, cardLevels: quedarse(prog.cardLevels, ['max', 'statMultiplier']) },
      tower_troops: { default: TROPA_DE_TORRE, maxLevel: tt.maxLevel, troops: [{ ...quedarse(arquera, ['id', 'name', 'color', 'role', 'description', 'order', 'stats', 'abilities']), artFront: tropa(TROPA_DE_TORRE), artBack: tropa(TROPA_DE_TORRE, true) }] },
      torres: arenas.map((a) => ({ id: a.towerSkin, images: { king: torre(a.towerSkin, true), princess: torre(a.towerSkin, false) } })),
    },
  };
}

// ---------------------------------------------------------------- escribir o comprobar
const salida = {};
for (const [f, t] of Object.entries(motor())) salida[`shared/torres/src/${f}`] = t;
for (const [f, o] of Object.entries(datos())) salida[`shared/torres/datos/${f}`] = `${JSON.stringify(o, null, 1)}\n`;
const huellas = Object.fromEntries(Object.keys(salida).sort().map((f) => [f, huella(salida[f])]));
salida['tools/torres/huellas.json'] = `${JSON.stringify(huellas, null, 1)}\n`;

const dir = join(RAIZ, 'shared/torres/src');
const sobran = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(RAIZ, join(e.parentPath, e.name))).filter((f) => !salida[f]) : [];
const distintos = Object.keys(salida).filter((f) => !existsSync(join(RAIZ, f)) || leer(RAIZ, f) !== salida[f]);
if (COMPROBAR) {
  if (distintos.length || sobran.length) { console.error('No corresponde con el origen:', [...distintos, ...sobran].join(', ')); process.exit(1); }
  console.log(`Corresponde: ${Object.keys(salida).length} archivos.`);
} else {
  for (const f of sobran) rmSync(join(RAIZ, f));
  for (const f of distintos) { mkdirSync(dirname(join(RAIZ, f)), { recursive: true }); writeFileSync(join(RAIZ, f), salida[f]); }
  console.log(`${distintos.length} archivos escritos, ${sobran.length} quitados, ${Object.keys(salida).length} en total.`);
}

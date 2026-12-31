// TriviGalaxia — KIT DE COMPONENTES (#/dev/kit)
// Galería interactiva de todo el sistema de diseño: componentes, estados, sonidos, efectos y la
// secuencia de recompensas. Es el banco de pruebas visual y la referencia viva para construir pantallas.
// (Ejemplo real de una vista: cumple el contrato del router y limpia todo al salir.)

import { h, fmtNumber, wait, pick } from '../core/dom.js';
import { THEMES, AVATARS, FRAMES } from '/shared/catalog.js';
import { GAME_NAME, POWERUPS, LEAGUES, ROOM, levelFromXp } from '/shared/constants.js';
import { applyTheme, currentTheme } from '../core/theme.js';
import { settings } from '../core/settings.js';
import { session } from '../core/session.js';
import { tts } from '../core/tts.js';
import { safeArt } from '../core/art.js';
import { listIcons, LUMI_MOODS, EMPTY_KINDS, createMascot } from '../art/index.js';
import { audio } from '../audio/engine.js';
import { sfx } from '../audio/sfx.js';
import { music } from '../audio/music.js';
import { ISLA } from './ayuda/mapa.js';
import { particles } from '../fx/particles.js';
import { starfield } from '../fx/starfield.js';
import { shake, flash, floatText, hyperspace } from '../fx/screen.js';
import {
  Button, IconButton, PlayButton, LinkButton, BackButton, BUTTON_VARIANTS, BUTTON_SIZES,
  Panel, Card, PANEL_VARIANTS,
  openModal, confirmDialog, alertDialog, toast, Tabs, tooltip,
  ProgressBar, XpBar, Skeleton, SkeletonRows, Spinner, LoadingScreen, EmptyState,
  Currency, CoinCounter, GemCounter, Price,
  TimerRing, TimeBar, countdown321,
  AnswerButton, AnswerGrid, TrueFalse, QuestionCard, ANSWER_STATES, DifficultyIcon, DifficultyChip, FormatBoard, FormatAnswer,
  Stage, Section, ModeCard, MissionRow, DailyStrip, StatTile, MODE_TONES, GameHud, QuestionProgress, ScoreCounter, PowerupBar, showVerdict,
  ComboMeter, Hearts, Stars, LeagueBadge, RarityTag, Badge, Chip, PowerupButton,
  Podium, Leaderboard,
  Segmented, Switch, Slider, TextField, CodeInput, PinPad, Stepper, SettingRow,
  ScreenHeader, TopBar, MainNav, Placeholder, SpeechBubble,
  RewardCard, RewardChips, ChestPlaceholder, showRewards,
  glyph, GLYPHS, artIcon as uiArtIcon,
} from '../ui/index.js';

const KIT_CSS = '/css/kit.css';

/* ---------- datos de ejemplo ---------- */
const PACKS = [
  { id: 'mates', name: 'Planeta Númerix', subject: 'Matemáticas', emoji: '🔢', colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings' },
  { id: 'lengua', name: 'Planeta Letralia', subject: 'Lengua castellana', emoji: '📚', colors: ['#FF9ECD', '#F0569A', '#FFE66D'], style: 'stripes' },
  { id: 'naturaleza', name: 'Planeta Vivaria', subject: 'Ciencias de la naturaleza', emoji: '🌿', colors: ['#80ED99', '#38A169', '#56CFE1'], style: 'continents' },
  { id: 'cultura', name: 'Planeta Curiosix', subject: 'Cultura general', emoji: '💡', colors: ['#FFD166', '#FF9F1C', '#EF476F'], style: 'spots' },
  { id: 'espacio', name: 'Planeta Cosmos', subject: 'Espacio y universo', emoji: '🚀', colors: ['#B79CFF', '#5E60CE', '#FFD166'], style: 'rings' },
];

const kitCards = (...list) => list.map((text) => ({ text, image: null }));
const KIT_FORMATS = [
  { q: { t: 'match', q: 'Une cada país con su capital', left: kitCards('Italia', 'Portugal', 'Grecia'), right: kitCards('Atenas', 'Roma', 'Lisboa') }, correct: [1, 2, 0] },
  { q: { t: 'order', q: 'Ordena de menor a mayor', items: kitCards('35', '12', '21'), ends: ['Menor', 'Mayor'] }, correct: [1, 2, 0] },
  { q: { t: 'write', q: '¿Cuánto son 7 × 8 centímetros?', kind: 'number', unit: 'cm', maxLength: 12 }, correct: '56' },
  { q: ISLA.q, correct: ISLA.correct, texts: ISLA.texts },
  { q: { t: 'clock', q: 'Pon el reloj a las cinco y veinte', hands: { face: 'numeros', step: 5, from: 0, say: 'place' } }, correct: [320], texts: { t: 'clock', face: 'numeros', right: [320] }, chosen: 265, votes: [[320, 'Las cinco y veinte', true, 14], [265, 'Las cuatro y veinticinco', false, 6]] },
  { q: { t: 'clock', q: 'Son las cinco de la tarde. Ponlo en el digital', hands: { face: 'digital24', step: 5, from: 0, say: 'place' } }, correct: [1020], texts: { t: 'clock', face: 'digital24', right: [1020] }, chosen: 900, votes: [[1020, 'Las 17:00', true, 15], [900, 'Las 15:00', false, 5]] },
  { q: { t: 'pay', q: 'Cuesta 3,40 €. Paga justo', hands: { purse: [[200, 2], [100, 2], [50, 1], [20, 3], [10, 2]], total: true } }, correct: [200, 100, 20, 20], texts: { t: 'pay', amount: 340, way: [200, 100, 20, 20] }, chosen: [200, 100, 20], votes: [[340, '3,40 €', true, 16], [320, '3,20 €', false, 4]] },
];
const QUESTIONS = [
  { text: '¿Cuál es el planeta más grande del sistema solar?', options: ['Marte', 'Júpiter', 'Saturno', 'La Tierra'], correct: 1, category: 'Planeta Cosmos', pack: 4, difficulty: 1,
    explanation: 'Júpiter es tan grande que dentro cabrían más de 1.300 Tierras.' },
  { text: '¿Cuánto es 7 × 8?', options: ['54', '48', '56', '64'], correct: 2, category: 'Planeta Númerix', pack: 0, difficulty: 2,
    explanation: '7 × 8 = 56. Truco: «cinco, seis, siete, ocho» → 56 = 7 × 8.' },
  { text: '¿Qué palabra es un sinónimo de «veloz»?', options: ['Rápido', 'Lento', 'Pesado', 'Alto'], correct: 0, category: 'Planeta Letralia', pack: 1, difficulty: 1,
    explanation: 'Veloz y rápido significan lo mismo: son sinónimos.' },
];

const SAMPLE_REWARDS = {
  coins: 240, gems: 3, xp: 380,
  levelUps: [{ level: levelFromXp(2360 + 380).level, rewards: { coins: 100, powerups: { fifty: 1 } } }],
  powerups: { fifty: 1, freeze: 2 },
  chests: ['silver'],
  items: [{ kind: 'avatar', id: 'michi' }, { kind: 'theme', id: 'aurora' }],
  packs: ['naturaleza'],
  achievements: [{ id: 'racha10', name: 'Racha de 10 aciertos', icon: 'fuego', tier: 'plata' }],
  missions: [{ id: 'd1', name: 'Acierta 20 preguntas', title: 'Misión diaria completada' }],
};

const PLAYERS = [
  { name: 'Luna_Estelar', score: 1840, sub: 'Capitana galáctica' },
  { name: 'Bolt99', score: 1710, sub: 'Sabio de Númerix' },
  { name: 'Astro_Dev', score: 1655, sub: 'Aprendiz espacial', isMe: true },
  { name: 'Michi_7', score: 1320 },
  { name: 'Robotina', score: 1190 },
  { name: 'Cometa_Azul', score: 980 },
  { name: 'Pompa', score: 760 },
];

/* ---------- ayudantes de maquetación de la galería ---------- */
const row = (...kids) => h('div.row.row--wrap', ...kids);
const center = (...kids) => h('div.row.row--wrap.row--center', ...kids);
const col = (...kids) => h('div.col', ...kids);
const demo = (label, ...kids) => h('div.kit-demo', h('div.kit-demo__stage', ...kids), label ? h('div.kit-demo__label', label) : null);
const wide = (label, ...kids) => { const d = demo(label, ...kids); d.classList.add('kit-demo--wide'); return d; };
const note = (text) => h('p.kit-note', text);
const code = (text) => h('code.kit-code', text);

export default async function devKit(ctx) {
  ctx.setTitle('Kit de componentes');

  // hoja de estilos propia de la galería (solo mientras está abierta)
  let link = document.querySelector(`link[href="${KIT_CSS}"]`);
  const ownLink = !link;
  if (!link) {
    link = h('link', { rel: 'stylesheet', href: KIT_CSS });
    await new Promise((res) => { link.addEventListener('load', res, { once: true }); link.addEventListener('error', res, { once: true }); document.head.appendChild(link); });
  }
  const cleanups = [];
  const later = (fn) => cleanups.push(fn);

  // arte (con marcador de posición de respaldo por si una pieza fallara)
  const avatar = (id, size = 64, frame) => safeArt('avatarEl', id, { size, frame }) ?? Placeholder({ shape: 'avatar', size: `${size}px`, label: id.slice(0, 1).toUpperCase() });
  const planet = (pack, size = 120, opts = {}) => safeArt('planetEl', pack, { size, animated: false, ...opts }) ?? Placeholder({ shape: 'planet', size: `${size ?? 96}px`, colors: pack.colors });
  const lumi = (mood = 'happy', size = 120) => safeArt('lumiEl', { size, mood, animated: true }) ?? Placeholder({ shape: 'planet', size: `${size}px`, label: 'Lumi' });
  const chest = (id, size = 120) => safeArt('chestEl', id, { size }) ?? ChestPlaceholder(id);

  const sections = [];
  const sec = (id, title, sub, ...kids) => {
    const el = h('section.kit-sec', { id: `kit-${id}`, aria: { labelledby: `kit-${id}-t` } },
      h('header.kit-sec__head', h('h2.kit-sec__title', { id: `kit-${id}-t` }, title), sub ? h('p.kit-sec__sub', sub) : null),
      ...kids);
    sections.push({ id, title, el });
    return el;
  };
  const grid = (...kids) => h('div.kit-grid', ...kids);

  /* ================================================================== */
  /* 0. CABECERA Y AJUSTES GLOBALES                                      */
  /* ================================================================== */
  const themeSeg = h('div.kit-themes', { role: 'radiogroup', aria: { label: 'Tema de color' } },
    THEMES.map((t) => {
      const b = h('button.kit-theme', {
        type: 'button', role: 'radio', title: t.name, aria: { label: `Tema ${t.name}`, checked: String(currentTheme()?.id === t.id) },
        style: { '--c1': t.colors[1], '--c2': t.colors[2], '--c3': t.colors[4] },
        'on:click': () => {
          applyTheme(t); sfx.play('select');
          for (const x of themeSeg.children) x.setAttribute('aria-checked', String(x === b));
        },
      }, h('span.kit-theme__dot'), h('span.kit-theme__name', t.name));
      return b;
    }));

  const sw = (key, label) => Switch({ label, checked: key === 'reduceMotion' ? settings.reducedMotion : !!settings.get(key), onChange: (v) => settings.set(key, v) });
  const mockBtn = Button({
    label: session.authed ? 'Quitar sesión simulada' : 'Simular sesión', variant: 'secondary', size: 'sm', icon: 'perfil',
    onClick: () => {
      if (session.authed) { session.devMock(false); toast('Sesión simulada desactivada', { type: 'info' }); }
      else { session.devMock(true); toast.success('Sesión simulada: ya puedes abrir las rutas con sesión'); }
      mockBtn.setLabel(session.authed ? 'Quitar sesión simulada' : 'Simular sesión');
    },
  });

  const logo = safeArt('logoEl', { size: null, variant: 'horizontal' });
  if (logo) logo.classList.add('kit-hero__logo');
  const hero = h('header.kit-hero',
    h('div.kit-hero__brand',
      logo ?? h('div.t-hero.t-gradient', GAME_NAME),
      h('h1.kit-hero__title', 'Kit de componentes'),
      h('p.kit-hero__sub', 'Sistema de diseño, arte, sonido y efectos. Todo lo que ves aquí se importa de ', code('/js/ui/index.js'), ', ', code('/js/art/index.js'), ', ', code('/js/audio/*'), ' y ', code('/js/fx/*'), '. Guía: ', code('docs/CLIENT.md'), '.')),
    Panel({ variant: 'glass', pad: 'md', class: 'kit-hero__panel' },
      h('div.t-label', 'Tema (applyTheme)'), themeSeg,
      h('div.kit-hero__switches', sw('reduceMotion', 'Reducir movimiento'), sw('dyslexia', 'Fuente dislexia'), sw('highContrast', 'Alto contraste'), sw('largeText', 'Texto grande')),
      row(mockBtn, Button({ label: 'Ir a la portada', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('/') }), Button({ label: 'Probar 404', variant: 'ghost', size: 'sm', onClick: () => ctx.navigate('/no-existe') })),
      h('div.t-label', 'Maquetas de referencia'),
      row(Button({ label: 'Inicio (hub)', icon: 'casa', size: 'sm', href: '#/dev/maqueta-inicio' }), Button({ label: 'Partida', icon: 'jugar', size: 'sm', variant: 'info', href: '#/dev/maqueta-partida' }), Button({ label: 'Galería de arte', icon: 'planeta', size: 'sm', variant: 'ghost', href: '/dev/art.html', attrs: { target: '_blank', rel: 'noopener' } }))));

  /* ================================================================== */
  /* 1. FUNDAMENTOS                                                      */
  /* ================================================================== */
  const swatch = (name, v) => h('div.kit-swatch', h('span.kit-swatch__chip', { style: { background: `var(${v})` } }), h('span.kit-swatch__name', name), h('code.kit-swatch__var', v));
  const sFund = sec('fundamentos', 'Fundamentos', 'Color, tipografía y profundidad. Todo sale de variables CSS (css/tokens.css); el tema cambia solo cinco colores y el resto se deriva.',
    h('div.kit-swatches',
      swatch('Acento', '--accent'), swatch('Nebulosa 1', '--neb-1'), swatch('Nebulosa 2', '--neb-2'), swatch('Fondo medio', '--bg-mid'), swatch('Fondo', '--bg-deep'),
      swatch('Acierto', '--ok'), swatch('Fallo', '--bad'), swatch('Aviso', '--warn'), swatch('Info', '--info'), swatch('Moneda', '--coin'),
      swatch('Gema', '--gem'), swatch('XP', '--xp'), swatch('Vida', '--heart'), swatch('Racha', '--fire'),
      swatch('Resp. A ▲', '--ans-a'), swatch('Resp. B ◆', '--ans-b'), swatch('Resp. C ●', '--ans-c'), swatch('Resp. D ■', '--ans-d')),
    grid(
      wide('Escala tipográfica fluida (Fredoka para títulos y números, Nunito para leer)',
        h('div.col.kit-type',
          h('div.t-hero.t-gradient', '¡A jugar!'),
          h('div.t-title', 'Título de pantalla'),
          h('div.t-subtitle', 'Subtítulo de sección'),
          h('div.t-heading', 'Encabezado de tarjeta'),
          h('p.t-body', 'Texto de lectura: claro, redondo y con buen tamaño para peques de 6 a 12 años.'),
          h('p.t-small.t-dim', 'Texto secundario (--text-dim): pistas y descripciones.'),
          h('div.t-label', 'Etiqueta en versalitas'),
          h('div.t-num', { style: { fontSize: 'var(--fs-2xl)' } }, fmtNumber(1234567)))),
      demo('Glifos internos de los componentes (glyph(nombre))', h('div.kit-glyphs', GLYPHS.map((g) => { const s = h('span.kit-glyph', { title: g }, glyph(g, { size: 28 })); return s; }))),
      demo('Marcadores de posición (Placeholder) para arte que falte',
        center(Placeholder({ shape: 'avatar', size: '4rem', label: 'A' }), Placeholder({ shape: 'planet', size: '5rem', colors: ['#FF9ECD', '#F0569A'] }), Placeholder({ shape: 'circle', size: '3.5rem' }), Placeholder({ shape: 'box', size: '5rem', label: 'arte' })))));

  /* ================================================================== */
  /* 1b. ARTE                                                            */
  /* ================================================================== */
  const mascot = createMascot({ size: 170, mood: 'wave', bubble: 'right' });
  later(() => mascot.destroy());
  const moodBtns = LUMI_MOODS.map((m) => Button({ label: m, size: 'sm', variant: 'ghost', onClick: () => mascot.setMood(m) }));
  const sArt = sec('arte', 'Arte', "SVG generado por código: import { avatarEl, planetEl, createMascot, icon, chestEl… } from '/js/art/index.js'. En cualquier componente, icon: 'tienda' pinta el icono propio del juego. Galería completa: /dev/art.html",
    grid(
      wide('Lumi — createMascot({ size, mood }) → { el, setMood(mood, ms), say(texto, ms), hush() }',
        h('div.kit-lumi', h('div.kit-lumi__stage', mascot.el),
          h('div.col', h('div.row.row--wrap', moodBtns),
            row(Button({ label: 'say("¡Hola!")', size: 'sm', icon: 'altavoz-voz', onClick: () => mascot.say('¡Hola! Soy Lumi. ¿Jugamos una partida?', 3200) }),
              Button({ label: 'Acierto: setMood("cheer", 1600)', size: 'sm', variant: 'success', onClick: () => mascot.setMood('cheer', 1600) }),
              Button({ label: 'Fallo: setMood("sad-soft", 1800)', size: 'sm', variant: 'secondary', onClick: () => { mascot.setMood('sad-soft', 1800); mascot.say('¡Casi! La próxima sale.', 1800); } }))))),
      demo('avatarEl(id, { size, frame, animated })', center(avatar('lumi', 84, 'fuego'), avatar('bolt', 64), avatar('michi', 64, 'cielo'), avatar('unicornio', 84, 'arcoiris'), avatar('fenix', 84, 'cosmico'), avatar('pingu', 48), avatar('dino', 48), avatar('astro', 48))),
      demo('planetEl(pack, { size, locked, face }) · bossEl(pack, { mood })', center(planet(PACKS[0], 110, { animated: true }), planet(PACKS[1], 96, { face: true }), planet(PACKS[2], 96), planet(PACKS[3], 96, { locked: true }),
        safeArt('bossEl', PACKS[0], { size: 120, mood: 'desafiante', animated: true }))),
      demo('coinEl · gemEl · chestEl(id, { open }) · trophyEl(liga) · medalEl · badgeEl', center(
        safeArt('coinEl', { size: 64, animated: true }), safeArt('gemEl', { size: 64, animated: true }), chest('wood', 84), chest('silver', 84), safeArt('chestEl', 'gold', { size: 96, open: true, animated: true }),
        safeArt('trophyEl', 'oro', { size: 84 }), safeArt('trophyEl', 'leyenda', { size: 84, animated: true }), safeArt('medalEl', 'oro', { size: 60 }), safeArt('badgeEl', 'cerebro', 'plata', { size: 64 }), safeArt('badgeEl', 'fuego', 'oro', { size: 64, locked: true }))),
      demo('rocketEl · ufoEl · emptyStateEl(kind)', center(safeArt('rocketEl', { size: 96, animated: true }), safeArt('ufoEl', { size: 110, animated: true }), ...EMPTY_KINDS.slice(0, 3).map((k) => safeArt('emptyStateEl', k, { size: 130 })))),
      wide(`icon(nombre) — ${listIcons().length} iconos (pasa el ratón para ver el nombre). También: icon(n, { mono: true }) hereda el color del texto`,
        h('div.kit-icons', listIcons().map((n) => h('span.kit-icon', { title: n }, uiArtIcon(n), h('small', n)))))));

  /* ================================================================== */
  /* 2. BOTONES                                                          */
  /* ================================================================== */
  const loadingBtn = Button({ label: 'Guardar', icon: 'check', variant: 'success', onClick: () => wait(1600) });
  const sBtn = sec('botones', 'Botones', 'Relieve 3D, brillo, pulsación con rebote y sonido integrado. Si onClick devuelve una promesa, el botón se pone en «cargando» solo.',
    grid(
      wide('PlayButton — el botón gigante', h('div.row.row--wrap.row--center', { style: { gap: 'var(--sp-6)' } }, PlayButton({ onClick: () => { particles.starBurst(null); } }), PlayButton({ label: '¡Otra vez!', sub: 'Partida rápida · 10 preguntas', icon: safeArt('rocketEl', { size: null, animated: true }) }))),
      demo('Variantes', center(BUTTON_VARIANTS.map((v) => Button({ label: v[0].toUpperCase() + v.slice(1), variant: v })))),
      demo('Tamaños sm · md · lg · xl', center(BUTTON_SIZES.map((s) => Button({ label: s.toUpperCase(), size: s, variant: 'secondary' })))),
      demo('Con icono, segunda línea y precio',
        center(Button({ label: 'Tienda', icon: 'tienda', variant: 'info' }),
          Button({ label: 'Comprar', variant: 'success', iconRight: Price({ kind: 'coin', amount: 300 }) }),
          Button({ label: 'Campaña', sub: 'Planeta 3 de 23', icon: 'aventura', size: 'lg' }))),
      demo('Estados: cargando (pulsa), deshabilitado, destello, insignia',
        center(loadingBtn, Button({ label: 'Cargando', loading: true, variant: 'secondary' }), Button({ label: 'Bloqueado', disabled: true }),
          Button({ label: 'Reclamar', shine: true, variant: 'primary', badge: Badge({ count: 3 }) }))),
      demo('Solo icono (IconButton) y atrás',
        center(BackButton({ onClick: () => {} }), IconButton({ icon: 'ajustes', label: 'Ajustes' }), IconButton({ icon: 'sound', label: 'Sonido', variant: 'secondary', round: true }),
          IconButton({ icon: 'close', label: 'Cerrar', variant: 'danger', round: true, size: 'sm' }), IconButton({ icon: 'plus', label: 'Añadir', variant: 'success', size: 'lg' }),
          LinkButton({ label: '¿Has olvidado tu contraseña?' }))),
      demo('Ancho completo (block)', col(Button({ label: 'Crear jugador', block: true, size: 'lg' }), Button({ label: 'Ya tengo cuenta', block: true, variant: 'ghost' })))));

  /* ================================================================== */
  /* 3. PANELES Y TARJETAS                                               */
  /* ================================================================== */
  const selCards = PACKS.slice(0, 3).map((p, i) => {
    const c = Card({ variant: 'glass', pad: 'md', selected: i === 0, ribbon: i === 1 ? 'Nuevo' : null, ariaLabel: p.name, onClick: () => { selCards.forEach((x) => x.setSelected(x === c)); } },
      h('div.col.col--center', planet(p, 96), h('div.t-heading', p.name), h('div.t-small.t-dim', p.subject)));
    return c;
  });
  const sPanel = sec('paneles', 'Paneles y tarjetas', 'Panel(o, ...hijos) agrupa contenido; Card es un panel que se pulsa. Variantes para dar ambiente a cada zona del juego.',
    h('div.kit-grid.kit-grid--panels', PANEL_VARIANTS.map((v) => Panel({ variant: v, title: v[0].toUpperCase() + v.slice(1), icon: { glass: 'planeta', solid: 'mochila', sunk: 'buscar', paper: 'editar', accent: 'estrella', wood: 'cofre-madera', metal: 'ajustes', neon: 'rayo' }[v] },
      h('p', { glass: 'Cristal translúcido: el panel por defecto.', solid: 'Sólido: para listas largas y formularios.', sunk: 'Hundido: huecos, ranuras y fondos de lista.', paper: 'Papel: lectura cómoda (preguntas, cartas).',
        accent: 'Acento: destacados y ofertas.', wood: 'Madera espacial: cofres, tienda y tesoros.', metal: 'Metal de nave: paneles de control.', neon: 'Neón: retos, jefes y eventos.' }[v]),
      row(Chip({ label: `variant: '${v}'` }))))),
    grid(
      wide('Card interactiva: seleccionable, con cinta y bloqueada', h('div.kit-cards', selCards,
        Card({ variant: 'glass', pad: 'md', locked: true, ariaLabel: 'Planeta bloqueado', onClick: () => toast('Consigue 3 estrellas en Curiosix para desbloquearlo', { type: 'info', icon: 'candado' }) },
          h('div.col.col--center', planet(PACKS[3], 96, { locked: true }), h('div.t-heading', 'Planeta Curiosix'), h('div.t-small.t-dim', 'Bloqueado'))))),
      demo('Panel con brillo (glow) y acciones', Panel({ variant: 'accent', glow: true, title: 'Oferta del día', icon: 'regalo', actions: Chip({ label: '−30 %', variant: 'ok' }) },
        h('p', 'Los paneles aceptan cualquier nodo como hijo.'), Button({ label: 'Ver', size: 'sm', variant: 'paper' }))),
      demo('Bocadillo (SpeechBubble) para la mascota', row(lumi('happy', 96), SpeechBubble({ text: '¡Hola! Soy Lumi. ¿Jugamos una partida?', tail: 'left' })))));

  /* ================================================================== */
  /* 4. MODALES, AVISOS Y TOOLTIPS                                       */
  /* ================================================================== */
  const tipBtn = Button({ label: 'Pasa el ratón o enfócame', variant: 'secondary' });
  later(tooltip(tipBtn, 'Tooltip: elimina dos respuestas incorrectas'));
  const sModal = sec('modales', 'Modales, diálogos y avisos', 'Trampa de foco, Escape, clic fuera y fondo inerte. Los avisos (toast) se apilan arriba y los lee el lector de pantalla.',
    grid(
      demo('Modal',
        center(
          Button({ label: 'Modal con ilustración', onClick: () => {
            const m = openModal({
              title: '¡Planeta desbloqueado!', hero: planet(PACKS[2], 150, { animated: true }),
              content: h('p', 'Has abierto el camino a Vivaria. Allí te esperan 60 preguntas nuevas sobre plantas y animales.'),
              actions: [Button({ label: '¡Vamos!', size: 'lg', onClick: () => m.close('ok') })],
            });
          } }),
          Button({ label: 'Modal grande (izquierda)', variant: 'secondary', onClick: () => openModal({
            title: 'Cómo se juega', size: 'lg', align: 'left',
            content: [h('p', 'Lee la pregunta, elige una de las cuatro respuestas y gana puntos. Cuanto más rápido respondas, más puntos.'),
              h('p', 'Usa Tab para moverte: el foco no puede salir del modal. Escape lo cierra.'), TextField({ label: 'Un campo para probar el foco', placeholder: 'Escribe algo' })],
          }) }))),
      demo('Diálogos',
        center(
          Button({ label: 'Confirmar', variant: 'info', onClick: async () => { const ok = await confirmDialog({ title: '¿Comprar el avatar Michi?', message: 'Cuesta 300 monedas.', confirmLabel: 'Comprar', cancelLabel: 'Ahora no', hero: avatar('michi', 110) }); toast(ok ? '¡Comprado!' : 'Otra vez será', { type: ok ? 'success' : 'info' }); } }),
          Button({ label: 'Confirmar (peligro)', variant: 'danger', onClick: async () => { const ok = await confirmDialog({ title: '¿Salir de la partida?', message: 'Perderás el progreso de esta partida.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', danger: true, hero: lumi('sad-soft', 110) }); if (ok) toast('Has salido', { type: 'warn' }); } }),
          Button({ label: 'Aviso', variant: 'secondary', onClick: () => alertDialog({ title: '¡Descanso!', message: 'Llevas 40 minutos jugando. Estira las piernas y bebe agua.', hero: lumi('sleep', 130) }) }))),
      demo('Toasts',
        center(
          Button({ label: 'Info', size: 'sm', variant: 'info', onClick: () => toast('Tu amiga Luna se ha conectado') }),
          Button({ label: 'Éxito', size: 'sm', variant: 'success', onClick: () => toast.success('¡Misión completada!') }),
          Button({ label: 'Error', size: 'sm', variant: 'danger', onClick: () => toast.error('No se ha podido guardar. Inténtalo otra vez.') }),
          Button({ label: 'Aviso', size: 'sm', variant: 'secondary', onClick: () => toast.warn('Quedan 5 minutos de juego') }),
          Button({ label: 'Monedas', size: 'sm', onClick: () => toast('+50 monedas por entrar hoy', { type: 'coin' }) }),
          Button({ label: 'Con acción', size: 'sm', variant: 'ghost', onClick: () => toast('Luna te reta a un duelo', { duration: 6000, icon: 'online', action: { label: 'Aceptar', onClick: () => toast.success('¡Reto aceptado!') } }) }))),
      demo('Tooltip', center(tipBtn))));

  /* ================================================================== */
  /* 5. FORMULARIOS Y CONTROLES                                          */
  /* ================================================================== */
  const user = TextField({ label: 'Nombre de jugador', placeholder: 'Por ejemplo: Luna_Estelar', icon: 'perfil', maxLength: 16, hint: 'De 3 a 16 letras o números. No uses tu nombre real.',
    onInput: (v) => { if (!v) user.clearState(); else if (v.length < 3) user.setError('Demasiado corto: mínimo 3 letras'); else user.setOk('¡Ese nombre está libre!'); } });
  const codeIn = CodeInput({ hint: 'Pídele el código a quien ha creado la sala', onComplete: (c) => { codeIn.setOk(`Buscando la sala ${c}…`); sfx.play('join'); } });
  const pin = PinPad({ label: 'Código secreto', hint: 'Prueba 1234', onComplete: (v) => { if (v === '1234') { pin.setHint('¡Correcto!'); sfx.play('unlock'); } else { pin.setError('PIN incorrecto'); pin.clear(); } } });
  const tabs = Tabs({
    label: 'Tipo de misión', value: 'diarias',
    tabs: [
      { id: 'diarias', label: 'Diarias', icon: 'calendario', content: () => col(h('p', 'Contenido perezoso: se crea la primera vez que se abre la pestaña.'), ProgressBar({ value: 0.6, label: '12 / 20', color: 'ok' })) },
      { id: 'semanales', label: 'Semanales', badge: Badge({ count: 2 }), content: () => h('p', 'Flechas ← → para moverte entre pestañas, Inicio y Fin para ir a los extremos.') },
      { id: 'logros', label: 'Logros', content: () => EmptyState({ kind: 'coleccion', size: 150, title: 'Aún no hay logros', text: 'Juega tu primera partida para conseguir uno.' }) },
    ],
  });
  const sForm = sec('controles', 'Formularios y controles', 'Grandes, claros y utilizables con teclado. Roles ARIA correctos (radiogroup, switch, slider, tablist).',
    grid(
      demo('Tabs', tabs),
      demo('Segmented (dificultad)', col(
        Segmented({ label: 'Dificultad', value: 2, fill: true, options: [{ value: 'auto', label: 'Auto', icon: DifficultyIcon('auto') }, { value: 1, label: 'Fácil', icon: DifficultyIcon(1) }, { value: 2, label: 'Media', icon: DifficultyIcon(2) }, { value: 3, label: 'Difícil', icon: DifficultyIcon(3) }, { value: 4, label: 'Experto', icon: DifficultyIcon(4) }] }),
        Segmented({ label: 'Preguntas', size: 'sm', value: 10, options: ROOM.questionCounts.map((n) => ({ value: n, label: String(n) })) }))),
      demo('TextField (con validación en vivo y contraseña)', col(user, TextField({ label: 'Contraseña', type: 'password', placeholder: 'Mínimo 6 caracteres', icon: 'candado' }))),
      demo('CodeInput — código de sala', codeIn),
      demo('PinPad', pin),
      demo('Switch · Slider · Stepper en filas de ajuste (SettingRow)', col(
        SettingRow({ icon: 'sonido-on', label: 'Efectos de sonido', sub: 'Clics, aciertos y fanfarrias', control: Switch({ ariaLabel: 'Efectos de sonido', checked: settings.get('sfxOn'), onChange: (v) => settings.set('sfxOn', v) }) }),
        SettingRow({ icon: 'musica-on', label: 'Volumen de la música', stack: true, control: Slider({ ariaLabel: 'Volumen de la música', value: settings.get('musicVolume'), icon: 'music', onInput: (v) => settings.set('musicVolume', v) }) }),
        SettingRow({ icon: 'ayuda', label: 'Preguntas por partida', control: Stepper({ label: 'Preguntas por partida', value: 10, values: ROOM.questionCounts }) }),
        SettingRow({ icon: 'cronometro', label: 'Segundos por pregunta', control: Stepper({ label: 'Segundos por pregunta', value: 20, min: 5, max: 60, step: 5, format: (v) => `${v} s` }) })))));

  /* ================================================================== */
  /* 6. PROGRESO, MONEDAS Y CARGA                                        */
  /* ================================================================== */
  const bar = ProgressBar({ value: 0.35, color: 'accent', size: 'lg', label: '35 %', animateIn: true });
  const xp = XpBar({ totalXp: 2360, size: 'lg' });
  const coins = CoinCounter({ value: 1250, size: 'lg', onClick: () => toast('Abriría la tienda') });
  const gems = GemCounter({ value: 18, size: 'lg' });
  const giftBtn = Button({ label: 'Recoger 120', icon: 'coin', variant: 'success', onClick: () => coins.collect(giftBtn, 120) });
  const gemBtn = Button({ label: 'Recoger 5', icon: 'gem', variant: 'info', onClick: () => gems.collect(gemBtn, 5) });
  const inlineLoad = LoadingScreen({ inline: true, title: 'Preparando la partida…', tips: ['Consejo: cuanto antes respondas, más puntos.', 'Consejo: tres aciertos seguidos encienden la racha.', 'Consejo: el comodín 50/50 quita dos respuestas falsas.'], progress: 0.3 });
  let lp = 0.3; const lpT = setInterval(() => { lp = lp >= 1 ? 0 : Math.min(1, lp + 0.07); inlineLoad.setProgress(lp); }, 700); later(() => clearInterval(lpT));
  const sProg = sec('progreso', 'Progreso, monedas y carga', 'Barras con brillo y llenado suave, nivel/XP con subida de nivel encadenada, y contadores que reciben «monedas voladoras».',
    grid(
      demo('ProgressBar', col(bar,
        row(Button({ label: '−', size: 'sm', variant: 'ghost', ariaLabel: 'Menos', onClick: () => { const v = Math.max(0, bar.value - 0.15); bar.setValue(v); bar.setLabel(`${Math.round(v * 100)} %`); } }),
          Button({ label: '+', size: 'sm', variant: 'ghost', ariaLabel: 'Más', onClick: () => { const v = Math.min(1, bar.value + 0.15); bar.setValue(v); bar.setLabel(`${Math.round(v * 100)} %`); } })),
        ProgressBar({ value: 0.8, color: 'ok', label: '8 / 10' }), ProgressBar({ value: 0.55, color: 'xp', size: 'sm' }), ProgressBar({ value: 0.4, color: 'info', striped: true }), ProgressBar({ value: 0.22, color: 'bad', size: 'sm' }), ProgressBar({ value: 0.66, color: 'coin', label: '2 de 3 cofres' }))),
      demo('XpBar — nivel y experiencia', col(xp, XpBar({ totalXp: 640 }), XpBar({ totalXp: 5200, size: 'compact' }),
        row(Button({ label: '+150 XP', size: 'sm', variant: 'secondary', onClick: () => xp.animateTo(xp.totalXp + 150) }),
          Button({ label: '+900 XP (sube de nivel)', size: 'sm', onClick: () => xp.animateTo(xp.totalXp + 900, { onLevelUp: (lv) => { particles.starBurst(xp.badgeEl ?? xp); toast.success(`¡Nivel ${lv}!`); } }) })))),
      demo('Currency — contadores (pulsa «Recoger»: vuelan hasta el contador)', col(
        row(coins, gems, Currency({ kind: 'trophy', value: 420 }), Currency({ kind: 'streak', value: 5 }), Currency({ kind: 'star', value: 37, plain: true })),
        row(giftBtn, gemBtn, Button({ label: 'Gastar 300', size: 'sm', variant: 'ghost', onClick: () => coins.add(-300, { sound: true }) })),
        row(h('span.t-small.t-dim', 'Price:'), Price({ kind: 'coin', amount: 300 }), Price({ kind: 'gem', amount: 15, old: 20 }), Price({ kind: 'coin', amount: 9999, short: true })))),
      demo('Skeleton y Spinner', col(SkeletonRows({ rows: 2 }), Skeleton({ variant: 'text', lines: 2 }), row(Skeleton({ variant: 'card', width: '8rem', height: '5rem' }), Spinner({ size: 'sm' }), Spinner({ size: 'md' }), Spinner({ size: 'lg' })))),
      demo('EmptyState', EmptyState({ kind: 'amigos', title: 'Todavía no tienes amigos aquí', text: 'Comparte tu código de amistad para empezar.', action: Button({ label: 'Añadir amigo', icon: 'plus', size: 'sm' }) })),
      demo('LoadingScreen (inline: true)', inlineLoad,
        center(Button({ label: 'Ver a pantalla completa (2 s)', size: 'sm', variant: 'ghost', onClick: async () => { const l = LoadingScreen({ title: 'Viajando a Númerix…', art: planet(PACKS[0], 150, { animated: true }), tips: ['Abróchate el cinturón.'], progress: 0 }); document.body.appendChild(l); for (let i = 1; i <= 10; i++) { await wait(200); l.setProgress(i / 10); } l.remove(); } })))));

  /* ================================================================== */
  /* 7. TIEMPO                                                           */
  /* ================================================================== */
  const ring = TimerRing({ size: '7rem', seconds: 15, sound: true, onEnd: () => toast('¡Tiempo!', { type: 'warn', sound: false }) });
  const tbar = TimeBar({ sound: false });
  tbar.set?.(12000, 20000);
  later(() => { ring.destroy?.(); tbar.destroy?.(); });
  const sTime = sec('tiempo', 'Tiempo', 'Anillo y barra comparten API: start(ms), pause(), resume(), freeze(ms), addTime(ms), stop(). Cambian de color y laten los últimos segundos.',
    grid(
      demo('TimerRing', center(ring, col(
        row(Button({ label: '15 s', size: 'sm', onClick: () => ring.start(15000) }), Button({ label: '7 s (urgente)', size: 'sm', variant: 'danger', onClick: () => ring.start(7000) })),
        row(Button({ label: 'Pausa', size: 'sm', variant: 'ghost', onClick: () => ring.pause() }), Button({ label: 'Seguir', size: 'sm', variant: 'ghost', onClick: () => ring.resume() }),
          Button({ label: 'Congelar 3 s', icon: 'copo', size: 'sm', variant: 'info', onClick: () => { ring.freeze(3000); sfx.play('freeze'); } }))))),
      demo('TimeBar', col(tbar, row(Button({ label: 'Empezar 20 s', size: 'sm', onClick: () => tbar.start(20000) }), Button({ label: '+5 s', size: 'sm', variant: 'success', onClick: () => tbar.addTime(5000) }), Button({ label: 'Parar', size: 'sm', variant: 'ghost', onClick: () => tbar.stop() })))),
      demo('countdown321()', center(Button({ label: '3 · 2 · 1 · ¡YA!', size: 'lg', variant: 'secondary', onClick: () => countdown321({ signal: ctx.signal }) })))));

  /* ================================================================== */
  /* 8. TRIVIAL                                                          */
  /* ================================================================== */
  let qi = 0, streak = 0;
  const combo = ComboMeter({ value: 0 });
  const hearts = Hearts({ max: 3, value: 3 });
  const qTimer = TimerRing({ size: '4.6rem', seconds: 20, sound: false });
  later(() => qTimer.destroy?.());
  const qcard = QuestionCard({ onSpeak: () => tts.speakQuestion(QUESTIONS[qi].text, QUESTIONS[qi].options, { force: true }) });
  const nextBtn = Button({ label: 'Siguiente pregunta', iconRight: 'next', variant: 'secondary', onClick: () => loadQ((qi + 1) % QUESTIONS.length) });
  const answers = AnswerGrid({
    options: QUESTIONS[0].options,
    onSelect: async (i) => {
      const q = QUESTIONS[qi];
      answers.lock(); qTimer.pause();
      await wait(550, ctx.signal).catch(() => {});
      const ok = i === q.correct;
      answers.reveal({ correct: q.correct, chosen: i, sound: true });
      if (ok) { streak++; combo.set(streak); particles.starBurst(answers.buttons[i], { count: 14 }); floatText(`+${100 + streak * 10}`, answers.buttons[i], { color: 'var(--ok-hi, #7CF5C4)' }); }
      else { streak = 0; combo.set(0); hearts.set(Math.max(0, hearts.value - 1)); shake(); if (hearts.value === 0) setTimeout(() => hearts.set(3, { sound: false }), 1400); }
      qcard.showExplanation(q.explanation, { correct: ok });
      nextBtn.hidden = false;
    },
  });
  function loadQ(i) {
    qi = i; const q = QUESTIONS[i];
    nextBtn.hidden = true;
    qcard.setQuestion({ text: q.text, number: i + 1, total: QUESTIONS.length, category: q.category, categoryIcon: planet(PACKS[q.pack], 30), difficulty: q.difficulty });
    answers.setOptions(q.options); answers.unlock();
    qTimer.start(20000);
  }
  let fiftyLeft = 2;
  const fifty = PowerupButton({ id: 'fifty', count: 2, onUse: () => { const q = QUESTIONS[qi]; const wrong = [0, 1, 2, 3].filter((x) => x !== q.correct).sort(() => Math.random() - 0.5).slice(0, 2); answers.eliminate(wrong); fifty.use(); fifty.setCount(--fiftyLeft); } });
  const freeze = PowerupButton({ id: 'freeze', count: 1, onUse: () => { qTimer.freeze(5000); freeze.use(); sfx.play('freeze'); } });
  const stateBtns = ANSWER_STATES.map((st, i) => { const b = AnswerButton({ index: i % 4, text: st, state: st, keyHint: false }); return b; });
  const tf = TrueFalse({ onSelect: async (v) => { tf.lock(); await wait(500); tf.reveal({ correct: true, chosen: v, sound: true }); setTimeout(() => { tf.reset(); }, 2200); } });
  const stars = Stars({ value: 0, size: '3.6rem', arc: true });
  const starsSm = Stars({ value: 2, size: '1.6rem' });
  const sTrivia = sec('trivial', 'Trivial', 'Las piezas de la partida. Cada respuesta tiene color Y forma (▲ ◆ ● ■) para no depender solo del color. Teclas 1-4 (o V / F).',
    h('div.kit-game',
      h('div.kit-game__hud', hearts, combo, h('span.grow'), fifty, freeze, qTimer),
      qcard, answers, h('div.row.row--center', nextBtn)),
    note('↑ Demostración jugable: elegir → pausa dramática → corrección con explicación. Así se encadenan AnswerGrid.lock() / reveal() / QuestionCard.showExplanation().'),
    grid(
      wide('Estados de AnswerButton: ' + ANSWER_STATES.join(' · '), h('div.kit-states', stateBtns)),
      demo("layout: 'compact' (móvil apaisado, salas)", AnswerGrid({ options: ['Madrid', 'Lisboa', 'París', 'Roma'], layout: 'compact', keyHint: false, animateIn: false, keys: false })),
      demo("layout: 'shapes' (modo clase: la pregunta está en el proyector)", AnswerGrid({ options: ['', '', '', ''], layout: 'shapes', animateIn: false, keys: false })),
      demo('TrueFalse', col(h('p.t-heading.t-center', 'El Sol es una estrella.'), tf)),
      ...KIT_FORMATS.map(({ q, correct, texts }) => wide(`FormatBoard: ${q.t}`, (() => { const el = FormatBoard({ question: q, keys: false, animateIn: false, autofocus: false, hint: true, onSelect: (v) => { el.reveal({ correct, chosen: v, texts, sound: true }); setTimeout(() => el.setQuestion(q), 3500); } }); return el; })())),
      ...KIT_FORMATS.slice(0, 2).map(({ q, correct }) => wide(`readOnly (pizarra) y FormatAnswer: ${q.t}`, (() => { const el = FormatBoard({ question: q, readOnly: true, animateIn: false }); el.reveal({ correct, tallies: [18, 12, 21], total: 24, animate: false }); return col(el, FormatAnswer(q, { correct, chosen: [correct[1], correct[0], correct[2]] })); })())),
      wide('readOnly (pizarra) y FormatAnswer: tap', (() => { const el = FormatBoard({ question: ISLA.q, readOnly: true, animateIn: false }); el.reveal({ correct: ISLA.correct, chosen: null, texts: ISLA.texts, votes: { 1: 14, 3: 2, 5: 6 }, animate: false }); return col(el, FormatAnswer({ ...ISLA.q, names: ISLA.texts }, { correct: ISLA.correct, chosen: 5 })); })()),
      ...KIT_FORMATS.slice(4).map(({ q, correct, texts, chosen, votes }) => wide(`readOnly (pizarra) y FormatAnswer: ${q.t}`, (() => { const el = FormatBoard({ question: q, readOnly: true, animateIn: false }); el.reveal({ correct, chosen: null, texts, votes: { hands: votes.map(([value, text, right, count]) => ({ value, text, right, count })) }, animate: false }); return col(el, FormatAnswer({ ...q, solution: texts }, { correct, chosen })); })())),
      demo('QuestionCard en modo proyector', QuestionCard({ text: '¿Qué animal es un mamífero?', number: 4, total: 10, category: 'Planeta Vivaria', categoryIcon: planet(PACKS[2], 30), difficulty: 3, projector: true })),
      demo('ComboMeter · Hearts', col(
        h('div.row.row--wrap', { style: { gap: 'var(--sp-6)' } }, ComboMeter({ value: 3 }), ComboMeter({ value: 6 }), ComboMeter({ value: 12 })),
        row(Hearts({ max: 3, value: 2 }), Hearts({ max: 5, value: 5, size: '1.5rem' })),
        row(Button({ label: 'Racha +1', size: 'sm', onClick: () => combo.set(combo.value + 1) }), Button({ label: 'Romper racha', size: 'sm', variant: 'ghost', onClick: () => combo.set(0) }), Button({ label: 'Perder vida', size: 'sm', variant: 'danger', onClick: () => hearts.set(hearts.value > 0 ? hearts.value - 1 : 3) })))),
      demo('Stars — aparecen una a una', col(center(stars), center(starsSm, Stars({ value: 3, size: '1.6rem' }), Stars({ value: 0, size: '1.6rem' })),
        center([1, 2, 3].map((n) => Button({ label: `${n} ★`, size: 'sm', variant: 'secondary', onClick: () => { stars.set(0); stars.reveal(n); } }))))),
      demo('PowerupButton (comodines)', center(Object.keys(POWERUPS).map((id, i) => PowerupButton({ id, count: [2, 1, 0, 3, 1][i], disabled: i === 2, onUse: () => toast(`Comodín: ${POWERUPS[id].name}`, { icon: id }) }))))));
  loadQ(0); qTimer.pause();

  /* ================================================================== */
  /* 9. INSIGNIAS Y ETIQUETAS                                            */
  /* ================================================================== */
  const sBadges = sec('insignias', 'Insignias y etiquetas', 'Ligas, rarezas, contadores de avisos y etiquetas.',
    grid(
      wide('LeagueBadge (LEAGUES de shared/constants.js)', center(LEAGUES.map((l) => LeagueBadge({ league: l.id, size: '4.2rem', showName: true })))),
      demo('RarityTag', center(['comun', 'raro', 'epico', 'legendario'].map((r) => RarityTag(r)))),
      demo('Badge', center(
        h('span.kit-badged', IconButton({ icon: 'misiones', label: 'Misiones', variant: 'secondary' }), Badge({ count: 3 })),
        h('span.kit-badged', IconButton({ icon: 'amigos', label: 'Amigos', variant: 'secondary' }), Badge({ count: 128 })),
        h('span.kit-badged', IconButton({ icon: 'tienda', label: 'Tienda', variant: 'secondary' }), Badge({ dot: true })),
        Badge({ text: 'NUEVO', variant: 'new' }), Badge({ text: 'x2', variant: 'accent' }))),
      demo('Chip', center(Chip({ icon: planet(PACKS[0], 30), label: 'Matemáticas' }), Chip({ label: 'Fácil', variant: 'ok' }), Chip({ label: 'Difícil', variant: 'bad' }), Chip({ icon: 'amigos', label: '4 jugadores', variant: 'info' }), Chip({ label: 'Destacado', variant: 'accent' }), DifficultyChip(1), DifficultyChip(2), DifficultyChip(3), DifficultyChip(4)))));

  /* ================================================================== */
  /* 10. CLASIFICACIÓN                                                   */
  /* ================================================================== */
  const entries = () => PLAYERS.map((p, i) => ({ ...p, rank: i + 1, avatar: avatar(AVATARS[i % AVATARS.length].id, 56, i < 3 ? FRAMES[(i * 3 + 3) % FRAMES.length].id : undefined) }));
  let board = entries();
  const lb = Leaderboard({ entries: board, podium: true, scoreIcon: 'trophy', me: { rank: 57, name: 'Astro_Dev', score: 320 } });
  lb.setEntries(board, null);
  const sBoard = sec('clasificacion', 'Clasificación', 'Podio animado para los tres primeros y lista para el resto. Al actualizar, las filas que cambian de puesto destellan.',
    grid(
      wide('Leaderboard({ podium: true })', lb, center(Button({ label: 'Simular cambios', variant: 'secondary', size: 'sm', onClick: () => {
        board = board.map((e) => ({ ...e, score: e.score + Math.round(Math.random() * 400) })).sort((a, b) => b.score - a.score).map((e, i) => ({ ...e, delta: e.rank - (i + 1), rank: i + 1 }));
        lb.setEntries(board, null); sfx.play('reveal');
      } }))),
      demo('Lista sin podio (final de sala, amigos)', Leaderboard({ entries: entries().slice(0, 4), scoreIcon: 'star' }).setEntries(entries().slice(0, 4))),
      demo('Podium suelto', Podium({ entries: entries().slice(0, 3) }))));

  /* ================================================================== */
  /* 10b. PIEZAS DE PANTALLA: INICIO Y PARTIDA                           */
  /* ================================================================== */
  const kProg = QuestionProgress({ total: 10, index: 4, results: [true, true, false, true] });
  const kScore = ScoreCounter({ value: 1240 });
  const kRing = TimerRing({ size: '5.6rem', seconds: 20 });
  later(() => kRing.stop());
  const kCombo = ComboMeter({ value: 4 });
  const kHud = GameHud({ left: [IconButton({ icon: 'pausa', label: 'Pausa', size: 'sm', round: true }), kProg], center: kRing, right: [kCombo, kScore] });
  const kDaily = DailyStrip({ days: [{ coins: 20 }, { coins: 30 }, { coins: 50 }, { gems: 1 }, { coins: 80 }, { gems: 2 }, { chest: 'silver' }], today: 2, onClaim: async (i, cell) => { particles.starBurst(cell, { count: 10 }); sfx.play('coin'); } });
  const sScreen = sec('pantalla', 'Piezas de pantalla', 'Lo que compone el inicio y la partida. Maquetas completas: #/dev/maqueta-inicio y #/dev/maqueta-partida.',
    grid(
      wide('ModeCard({ title, sub, art, tone, progress, badge, locked }) — tonos: ' + MODE_TONES.join(' · '),
        h('div.kit-modes',
          ModeCard({ title: 'Campaña', sub: 'Planeta 3 de 23', tone: 'violet', art: planet(PACKS[0], null), progress: .14 }),
          ModeCard({ title: 'Reto diario', sub: 'Una partida, un cofre', tone: 'gold', art: 'calendario', badge: 'Nuevo' }),
          ModeCard({ title: 'Online', sub: 'Liga Plata · 420', tone: 'blue', art: safeArt('trophyEl', 'plata', { size: null }) }),
          ModeCard({ title: 'Con amigos', sub: 'Crea una sala', tone: 'pink', art: safeArt('ufoEl', { size: null, beam: false }) }),
          ModeCard({ title: 'Repaso', sub: '8 por repasar', tone: 'teal', art: 'cerebro' }),
          ModeCard({ title: 'Ruleta', sub: '1 tirada gratis', tone: 'orange', art: 'ruleta', badge: 'Gratis' }),
          ModeCard({ title: 'Contrarreloj', sub: '60 segundos', tone: 'cyan', art: 'cronometro' }),
          ModeCard({ title: 'Modo clase', sub: 'Juega con tu profe', tone: 'green', art: 'clase', locked: true, lockText: 'Nivel 5', onLocked: () => toast('Se desbloquea en el nivel 5.', { type: 'info', icon: 'candado' }) }))),
      demo('MissionRow({ icon, title, value, goal, reward, onClaim })', h('div.col', { style: { width: '100%', gap: '.5rem' } },
        MissionRow({ icon: 'jugar', title: 'Juega 3 partidas', value: 3, goal: 3, reward: { coins: 60 }, onClaim: () => sfx.play('achievement') }),
        MissionRow({ icon: 'fuego', title: 'Acierta 5 seguidas', value: 3, goal: 5, reward: { coins: 80 } }),
        MissionRow({ icon: 'planeta', title: 'Gana 2 estrellas', value: 2, goal: 2, reward: { gems: 1 }, claimed: true }))),
      demo('DailyStrip({ days, today, onClaim })', h('div', { style: { width: '100%' } }, kDaily)),
      demo('StatTile({ icon, value, label, tone })', h('div.col', { style: { width: '100%', gap: '.5rem' } },
        StatTile({ icon: 'check', value: '87 %', label: 'Aciertos', tone: 'ok' }), StatTile({ icon: 'fuego', value: 12, label: 'Mejor racha' }), StatTile({ icon: 'reloj', value: '4,2 s', label: 'Tiempo medio', tone: 'info' }))),
      wide('Stage({ backdrop: [nodos] }, ...contenido) — escenario con profundidad para la zona principal de una pantalla',
        Stage({ class: 'kit-stage', backdrop: [h('span.kit-stage__planet', planet(PACKS[1], null, { animated: true, face: true }))] },
          h('div.t-label', 'Próximo destino'), h('div.t-title', 'Planeta Letralia'), h('p.t-dim', 'El decorado va detrás, recortado por el marco; el contenido, delante.'),
          row(Button({ label: 'Viajar', icon: 'aventura' }), Button({ label: 'Ver niveles', variant: 'secondary' })))),
      wide('GameHud({ left, center, right }) con QuestionProgress, TimerRing, ComboMeter y ScoreCounter',
        h('div.kit-hud', kHud),
        row(Button({ label: 'Acierto: mark + add(150)', size: 'sm', variant: 'success', onClick: (ev) => { const i = kProg.index; kProg.mark(i, true); kProg.setCurrent(Math.min(9, i + 1)); kCombo.set(kCombo.value + 1); kScore.add(150, { from: ev.currentTarget }); showVerdict(true, { points: 150, bonus: `Racha ×${kCombo.value}`, at: kHud }); sfx.play('correct', { combo: kCombo.value }); } }),
          Button({ label: 'Fallo', size: 'sm', variant: 'secondary', onClick: () => { const i = kProg.index; kProg.mark(i, false); kProg.setCurrent(Math.min(9, i + 1)); kCombo.set(0); showVerdict(false, { at: kHud }); sfx.play('wrong'); } }),
          Button({ label: 'Tiempo', size: 'sm', variant: 'ghost', onClick: () => showVerdict(null, { at: kHud }) }),
          Button({ label: 'Reiniciar', size: 'sm', variant: 'ghost', onClick: () => { kProg.reset({ index: 0 }); kScore.set(0); kCombo.set(0); } })),
        PowerupBar({ items: ['fifty', 'freeze', 'double', 'shield', 'skip'].map((id, i) => PowerupButton({ id, count: [2, 1, 1, 0, 3][i] })) }))));

  /* ================================================================== */
  /* 11. NAVEGACIÓN Y ESTRUCTURA                                         */
  /* ================================================================== */
  const demoTop = TopBar({ name: 'Astro_Dev', level: 7, xpRatio: 0.62, avatar: avatar('lumi', 48, 'cielo'), coins: 1250, gems: 18, onProfile: () => toast('Abriría el perfil'), onCoins: () => toast('Abriría la tienda'), onGems: () => toast('Abriría la tienda'),
    extra: [Currency({ kind: 'streak', value: 3, size: 'sm' })] });
  const navItems = [['inicio', 'Inicio', 'casa'], ['aventura', 'Campaña', 'aventura'], ['jugar', 'Jugar', 'jugar'], ['online', 'Online', 'online'], ['tienda', 'Tienda', 'tienda'], ['perfil', 'Perfil', 'perfil']];
  const demoNav = MainNav({ items: navItems.map(([id, label, ic], i) => ({ id, label, icon: ic, href: `#/dev/kit`, badge: i === 4 ? 2 : 0 })), active: 'inicio', onSelect: (id) => demoNav.setActive(id) });
  const sNav = sec('navegacion', 'Navegación y estructura', "Las rutas con chrome: 'hub' muestran solas la barra superior y la navegación (ui/chrome.js). Aquí van sueltas, dentro de un marco.",
    grid(
      wide('TopBar + MainNav (en la app van fijas: arriba, y abajo en móvil / raíl lateral en escritorio)', h('div.kit-device', h('div.kit-device__top', demoTop), h('div.kit-device__body', h('p.t-dim', 'Contenido de la pantalla')), h('div.kit-device__nav', demoNav))),
      wide('ScreenHeader', col(
        ScreenHeader({ title: 'Tienda', subtitle: 'Avatares, marcos y temas', icon: 'tienda', back: () => toast('Atrás'), actions: [CoinCounter({ value: 1250, size: 'sm' })] }),
        ScreenHeader({ title: 'Sala ABCDE', subtitle: 'Esperando jugadores…', back: () => toast('Atrás'), center: true, level: 2, actions: [IconButton({ icon: 'ajustes', label: 'Opciones', size: 'sm' })] })))));

  /* ================================================================== */
  /* 12. RECOMPENSAS                                                     */
  /* ================================================================== */
  const render = {
    item: ({ kind, id, def }) => (kind === 'avatar' ? avatar(id, 150) : kind === 'frame' ? (safeArt('frameEl', id, { size: 150 }) ?? null) : kind === 'theme' && def ? h('span.kit-themeball', { style: { '--c1': def.colors[1], '--c2': def.colors[2], '--c3': def.colors[4] } }) : null),
    pack: (id) => planet(PACKS.find((p) => p.id === id) ?? PACKS[0], 170, { animated: true }),
    chest: (id) => safeArt('chestEl', id, { size: 170, animated: true }),
    mascot: () => safeArt('lumiEl', { size: 130, mood: 'celebrate', animated: true }),
  };
  const run = (rewards, before = { xp: 2360, coins: 1250, gems: 18 }) => showRewards(rewards, { before, render, packName: (id) => PACKS.find((p) => p.id === id)?.name ?? id });
  const sRew = sec('recompensas', 'Recompensas', 'showRewards(rewards, opts) recibe el objeto uniforme de la SPEC §7 y lo presenta por pasos: monedas → gemas → XP con barra → subida de nivel → logros → misiones → comodines → cofres → objetos → planetas.',
    grid(
      wide('Secuencia de recompensas (clic, Intro o Espacio para avanzar; «Saltar» la cierra)', center(
        Button({ label: 'Secuencia completa', size: 'lg', shine: true, icon: 'regalo', onClick: () => run(SAMPLE_REWARDS) }),
        Button({ label: 'Fin de partida (monedas + XP)', variant: 'secondary', onClick: () => run({ coins: 85, xp: 120 }) }),
        Button({ label: 'Subida de nivel', variant: 'secondary', onClick: () => { const lv = levelFromXp(2360).level; run({ xp: 1100, levelUps: [{ level: lv + 1, rewards: { coins: 100 } }, { level: lv + 2, rewards: { gems: 2 } }] }); } }),
        Button({ label: 'Cofre de oro', variant: 'secondary', onClick: () => run({ chests: ['gold'], items: [{ kind: 'frame', id: 'fuego' }] }) }),
        Button({ label: 'Logro', variant: 'secondary', onClick: () => run({ gems: 5, achievements: [{ id: 'sabio', name: 'Sabelotodo', icon: 'cerebro', tier: 'oro' }] }) }))),
      wide('RewardCard', h('div.kit-rewards',
        RewardCard({ art: 'coin', amount: '+240', title: 'Monedas' }), RewardCard({ art: 'gem', amount: '+3', title: 'Gemas' }),
        RewardCard({ art: avatar('michi', 96), title: 'Michi', sub: 'Avatar', rarity: 'raro', isNew: true }),
        RewardCard({ art: chest('silver', 96), title: 'Cofre de plata', sub: 'Tócalo para abrirlo', rarity: 'epico' }),
        RewardCard({ art: 'fifty', amount: '×2', title: '50/50', sub: 'Comodín', size: 'sm' }), RewardCard({ art: safeArt('badgeEl', 'fuego', 'plata', { size: 84 }), title: 'Racha de 10', sub: 'Logro de plata', rarity: 'legendario', size: 'sm' }))),
      demo('RewardChips(rewards) — resumen en línea', RewardChips(SAMPLE_REWARDS), RewardChips({ coins: 50, xp: 20 }, { size: 'sm' })),
      demo('ChestPlaceholder (respaldo sin arte)', center(ChestPlaceholder('wood'), ChestPlaceholder('silver'), ChestPlaceholder('gold')))));

  /* ================================================================== */
  /* 13. SONIDO                                                          */
  /* ================================================================== */
  const SFX_GROUPS = [
    ['Interfaz', ['click', 'clickBig', 'hover', 'nav', 'back', 'modalOpen', 'modalClose', 'toggleOn', 'toggleOff', 'select', 'key', 'pop', 'toast', 'notify', 'error', 'whoosh', 'hyperspace']],
    ['Partida', ['correct', 'wrong', 'reveal', 'tick', 'tickUrgent', 'timeUp', 'countdown', 'powerup', 'freeze', 'shield', 'combo', 'heartLose', 'rival', 'emote', 'join', 'leave']],
    ['Premios', ['coin', 'coinRain', 'gem', 'xp', 'xpFill', 'levelUp', 'star', 'chestDrum', 'chestOpen', 'wheelTick', 'wheelStop', 'achievement', 'buy', 'unlock', 'win', 'lose', 'draw']],
  ];
  const listed = new Set(SFX_GROUPS.flatMap((g) => g[1]));
  const others = sfx.names.filter((n) => !listed.has(n));
  if (others.length) SFX_GROUPS.push(['Otros', others]);
  const sfxBtn = (name) => Button({ label: name, size: 'sm', variant: 'ghost', sound: false, class: 'kit-sfx', onClick: () => sfx.play(name) });
  const trackBtns = new Map();
  const paintTracks = () => { for (const [n, b] of trackBtns) b.classList.toggle('is-pressed', music.current === n); };
  const TRACK_INFO = { menu: ['Menú', 'Tranquila y espacial', 'planeta'], juego: ['Juego', 'Animada', 'jugar'], jefe: ['Jefe', 'Tensa pero divertida', 'fuego'], victoria: ['Victoria', 'Corta, no se repite', 'trofeo'] };
  for (const n of music.tracks) trackBtns.set(n, Button({ label: TRACK_INFO[n]?.[0] ?? n, sub: TRACK_INFO[n]?.[1], icon: TRACK_INFO[n]?.[2], variant: 'secondary', sound: false, onClick: () => { music.play(n, { restart: n === 'victoria' }); setTimeout(paintTracks, 50); } }));
  const tracksT = setInterval(paintTracks, 800); later(() => clearInterval(tracksT));
  const meterOut = h('output.kit-meter', 'Sin medir');
  const sSound = sec('sonido', 'Sonido', '100 % sintetizado con WebAudio (sin archivos), afinado en Do pentatónica para que todo combine. El audio arranca con el primer gesto.',
    grid(
      wide('Música generativa — music.play(pista): fundido cruzado entre pistas', center([...trackBtns.values()], Button({ label: 'Parar', icon: 'pausa', variant: 'ghost', sound: false, onClick: () => { music.stop(); setTimeout(paintTracks, 50); } }))),
      demo('Volúmenes independientes (settings)', col(
        Slider({ label: 'Efectos', icon: 'sound', value: settings.get('sfxVolume'), onInput: (v) => settings.set('sfxVolume', v), onChange: () => sfx.play('coin') }),
        Slider({ label: 'Música', icon: 'music', value: settings.get('musicVolume'), onInput: (v) => settings.set('musicVolume', v) }),
        row(Switch({ label: 'Efectos', checked: settings.get('sfxOn'), onChange: (v) => settings.set('sfxOn', v) }), Switch({ label: 'Música', checked: settings.get('musicOn'), onChange: (v) => settings.set('musicOn', v) })))),
      demo('Variantes con parámetros', col(
        row(h('span.t-small.t-dim', 'correct { combo }'), [0, 2, 4, 6, 8, 10].map((c) => Button({ label: String(c), size: 'sm', variant: 'success', sound: false, onClick: () => sfx.play('correct', { combo: c }) }))),
        row(h('span.t-small.t-dim', 'star { index }'), [0, 1, 2].map((i) => Button({ label: `★${i + 1}`, size: 'sm', sound: false, onClick: () => sfx.play('star', { index: i }) }))),
        row(h('span.t-small.t-dim', 'countdown { n }'), [3, 2, 1, 0].map((n) => Button({ label: n ? String(n) : '¡YA!', size: 'sm', variant: 'info', sound: false, onClick: () => sfx.play('countdown', { n }) }))),
        row(h('span.t-small.t-dim', 'combo { level }'), [1, 2, 3, 4].map((n) => Button({ label: `x${n}`, size: 'sm', variant: 'secondary', sound: false, onClick: () => sfx.play('combo', { level: n }) }))),
        row(Button({ label: 'Ruleta: sfx.wheel(4200)', size: 'sm', variant: 'secondary', sound: false, onClick: () => sfx.wheel(4200) })))),
      demo('Voz — tts.speak() (SpeechSynthesis, es-ES si hay)', col(
        row(Button({ label: 'Leer pregunta', icon: 'speak', variant: 'secondary', sound: false, onClick: () => tts.speakQuestion(QUESTIONS[0].text, QUESTIONS[0].options, { force: true }) }), Button({ label: 'Callar', size: 'sm', variant: 'ghost', onClick: () => tts.cancel() })),
        h('p.t-small.t-dim', tts.supported ? (tts.hasSpanishVoice ? 'Hay voz en español disponible.' : 'Sin voz española instalada: se usa la voz por defecto del sistema.') : 'Este navegador no tiene síntesis de voz: los botones de lectura se ocultan solos.'))),
      demo('Medidor de mezcla (render sin conexión de 4 compases)', col(row(Button({ label: 'Medir pico de la mezcla', size: 'sm', variant: 'ghost', sound: false, onClick: async () => {
        meterOut.textContent = 'Midiendo…';
        const out = [];
        for (const n of music.tracks) { const r = await audio.renderOffline(6, (t0) => music._renderBars(n, t0, 2)).catch((e) => ({ error: e })); out.push(`${n}: ${r.error ? 'n/d' : `pico ${r.peak.toFixed(2)} · rms ${r.rms.toFixed(3)}`}`); }
        meterOut.textContent = out.join('  |  ');
      } })), meterOut))),
    ...SFX_GROUPS.map(([title, names]) => h('div.kit-sfxgroup', h('h3.t-label', `${title} · sfx.play('…')`), h('div.kit-sfxgrid', names.filter((n) => sfx.names.includes(n)).map(sfxBtn)))));

  /* ================================================================== */
  /* 14. EFECTOS                                                         */
  /* ================================================================== */
  const fxTarget = CoinCounter({ value: 0, size: 'lg' });
  const fxBtn = (label, icon, fn, variant = 'secondary') => { const b = Button({ label, icon, variant, onClick: () => fn(b) }); return b; };
  const sFx = sec('efectos', 'Efectos', 'Partículas en un único canvas por encima de todo (no intercepta clics). Con «reducir movimiento» se apagan los decorativos y los informativos terminan al instante.',
    grid(
      wide('particles.* y efectos de pantalla', h('div.kit-fx',
        fxBtn('Confeti', 'regalo', () => { particles.confetti(); sfx.play('win'); }, 'primary'),
        fxBtn('Cañón de confeti', 'bandera', (b) => particles.confetti({ ...centerXY(b), count: 70, spread: 75 })),
        fxBtn('Explosión de estrellas', 'estrella', (b) => { particles.starBurst(b); sfx.play('star', { index: 2 }); }),
        fxBtn('Chispas', 'rayo', (b) => particles.sparks(b, { color: '#7CF5C4' })),
        fxBtn('Onda', 'circulo', (b) => particles.ring(b)),
        fxBtn('Lluvia de monedas', 'coin', () => { particles.coinRain({ count: 46 }); sfx.play('coinRain'); }),
        fxBtn('Fuegos artificiales', 'corona', () => { particles.fireworks({ bursts: 6 }); }),
        fxBtn('Texto flotante', 'anadir', (b) => floatText('+150', b, { color: 'var(--coin)', icon: glyph('coin') })),
        fxBtn('Sacudida suave', 'recargar', () => { shake(); sfx.play('wrong'); }, 'ghost'),
        fxBtn('Destello', 'ojo', () => flash({ color: '#fff', opacity: 0.7 }), 'ghost'),
        fxBtn('Salto al hiperespacio', 'aventura', async () => { sfx.play('hyperspace'); const hs = hyperspace(); await hs.done; }, 'info'),
        fxBtn('Motores: starfield.warp', 'planeta', () => { starfield.warp(1, 500); setTimeout(() => starfield.warp(0, 900), 900); }, 'ghost'))),
      demo('Monedas voladoras: particles.flyCoins(desde, hasta) / contador.collect(desde, n)', col(center(fxTarget),
        center(fxBtn('12 monedas', 'coin', (b) => fxTarget.collect(b, 120), 'success'), fxBtn('40 monedas', 'coin', (b) => fxTarget.collect(b, 1000, { count: 40 }), 'success'),
          fxBtn('Gemas sueltas', 'gem', (b) => particles.flyCoins(b, fxTarget, { kind: 'gem', count: 6, onArrive: () => sfx.play('gem') }), 'info')))),
      demo('Transiciones del router', center(['pop', 'fade', 'slide', 'hyperspace'].map((t) => Button({ label: t, size: 'sm', variant: 'ghost', onClick: () => ctx.navigate('/ayuda', { transition: t }) }))),
        note('Abre una ruta de ejemplo con esa transición (vuelve con «Volver»).'))));

  function centerXY(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

  /* ---------- índice ---------- */
  const index = h('nav.kit-index', { aria: { label: 'Secciones del kit' } },
    sections.map((s) => h('a.kit-index__link', { href: `#/dev/kit?s=${s.id}`, 'on:click': (ev) => { ev.preventDefault(); sfx.play('nav'); s.el.scrollIntoView({ behavior: settings.reducedMotion ? 'auto' : 'smooth', block: 'start' }); s.el.querySelector('h2')?.focus?.({ preventScroll: true }); } }, s.title)));
  for (const s of sections) s.el.querySelector('h2').tabIndex = -1;

  const el = h('div.kit', hero, index, sFund, sArt, sBtn, sPanel, sModal, sForm, sProg, sTime, sTrivia, sScreen, sBadges, sBoard, sNav, sRew, sSound, sFx,
    h('footer.kit-foot', `${GAME_NAME} · kit de componentes · `, h('a', { href: '#/' }, 'portada')));

  // ?s=<sección> abre directamente en esa sección (útil para capturas)
  const jump = ctx.query.s ? sections.find((s) => s.id === ctx.query.s) : null;

  return {
    el,
    onShow() { if (jump) jump.el.scrollIntoView({ block: 'start' }); },
    destroy() {
      for (const fn of cleanups) { try { fn(); } catch { /* */ } }
      particles.clear();
      if (ownLink) link.remove();
    },
  };
}

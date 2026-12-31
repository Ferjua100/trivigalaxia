// EXTRAS DEL MAPA DE MUNDOS 4.0 (agente `endgame-hub`; el mapa es del agente `menu`: aquí va todo el código para
// que en WorldMapScene solo haya dos llamadas).
//
//  1) PORTAL LEGENDARIO al final del mapa (a la derecha del mundo 8). Solo existe con el endgame desbloqueado (un
//     guardado nuevo no ve nada: sin spoilers). Tocarlo lleva al mapa del endgame ('EndgameHub').
//  2) DIARIO DEL EXPLORADOR: botón fijo abajo a la izquierda. El menú principal 4.0 ya no tiene accesos sueltos a
//     Exploración, Secretos y Descubrimientos; todo lo que ofrecían se alcanza desde aquí: resumen e insignias,
//     objetos, niveles secretos (lista), encuentros, rutas, sorpresas, pistas y fondos (pestaña Exploración del Álbum
//     clásico, escena 'Collection'), además de los niveles secretos descubiertos, que siguen siendo nodos del mapa.
//
// Uso (WorldMapScene.create):
//   extendMap(this);       justo después de calcular this.contentW (deja sitio al portal)
//   buildMapExtras(this);  después de crear las tarjetas y los nodos
// QA: scene.endgamePortal {x, y, container, tap()} | null · scene.diaryBtn · scene.openDiary() → modal · scene.diary
import { GAME_W, GAME_H, COLORS, DEPTHS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Endgame from '../progression/Endgame.js';
import Exploration from '../progression/Exploration.js';
import SecretLevels from '../progression/SecretLevels.js';
import { SECRET_LEVELS } from '../data/levels/index.js';
import { MAP_LAYOUT } from '../data/map.js';
import Button from './Button.js';
import Theme from './Theme.js';
import Modal from './Modal.js';
import Transitions from './Transitions.js';
import { fit } from './V4Kit.js';

const EXTRA_W = 440; // ancho añadido al mapa para el portal
const PURPLE = 0x6a3fd1;

/** Secciones de la pestaña Exploración del Álbum clásico (ui/album/Discoveries.js) */
const DIARY_SECTIONS = [
  { id: 'resumen', label: 'Resumen e insignias', icon: 'icon_badge_gold', color: 'teal' },
  { id: 'niveles', label: 'Niveles secretos', icon: 'icon_secret_level', color: 'purple' },
  { id: 'pistas', label: 'Pistas', icon: 'icon_hint', color: 'primary' },
  { id: 'objetos', label: 'Objetos', icon: 'icon_trophy', color: 'gold' },
  { id: 'encuentros', label: 'Encuentros', icon: null, color: 'bad' },
  { id: 'rutas', label: 'Rutas', icon: 'icon_route', color: 'ok' },
  { id: 'sorpresas', label: 'Sorpresas', icon: null, color: 'blue' },
  { id: 'fondos', label: 'Fondos', icon: null, color: 'pink' },
];

/** Deja sitio al portal al final del mapa (solo con el endgame abierto) */
export function extendMap(scene) {
  scene.endgamePortal = null;
  scene.endgamePortalX = null;
  try {
    if (!Endgame.isUnlocked()) return;
    scene.endgamePortalX = scene.contentW + 130;
    scene.contentW += EXTRA_W;
  } catch (e) {
    console.warn('[EndgameMapExtras] extendMap', e);
  }
}

export function buildMapExtras(scene) {
  try {
    if (scene.endgamePortalX != null) buildPortal(scene);
  } catch (e) {
    console.warn('[EndgameMapExtras] portal', e);
  }
  try {
    buildDiary(scene);
  } catch (e) {
    console.warn('[EndgameMapExtras] diario', e);
  }
}

// ---------------------------------------------------------------------------
// Portal legendario
// ---------------------------------------------------------------------------
function buildPortal(scene) {
  const x = scene.endgamePortalX;
  const y = MAP_LAYOUT.baseY - 10;
  for (const k of ['obj_portal_magenta', 'particle_star', 'fx_sec_glow', 'menu_endgame']) PlaceholderFactory.ensure(scene, k);
  // sendero de luz desde el último mundo
  const last = scene.points && scene.points[scene.points.length - 1];
  if (last) {
    const g = scene.add.graphics().setDepth(-20);
    const n = Math.max(4, Math.floor((x - last.x) / 34));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const px = last.x + (x - last.x) * t;
      const py = last.y + (y - last.y) * t + Math.sin(t * Math.PI) * -26;
      g.fillStyle(0x000000, 0.2).fillCircle(px, py + 4, 9);
      g.fillStyle(0x3a2470, 1).fillCircle(px, py, 10);
      g.fillStyle(0xd9b8ff, 1).fillCircle(px, py, 6.5);
    }
  }
  // islote morado bajo el portal
  const isl = scene.add.graphics().setDepth(-11);
  isl.fillStyle(0x1f86c4, 0.5).fillEllipse(x, y + 132, 330, 92);
  isl.fillStyle(0x4a2f8f, 1).fillEllipse(x, y + 120, 290, 74);
  isl.fillStyle(0x7e57c2, 1).fillEllipse(x, y + 112, 240, 50);

  const c = scene.add.container(x, y).setDepth(5);
  const glow = scene.add.image(0, 0, 'fx_sec_glow').setTint(0xff7ad9).setBlendMode('ADD');
  glow.setScale(470 / glow.width).setAlpha(0.6);
  scene.tweens.add({ targets: glow, alpha: 0.3, scale: glow.scale * 1.12, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const portal = fit(scene.add.image(0, 0, 'obj_portal_magenta'), 250);
  scene.tweens.add({ targets: portal, angle: -360, duration: 9000, repeat: -1 });
  c.add([glow, portal]);
  // rótulo
  const lg = scene.add.graphics();
  lg.fillStyle(0x000000, 0.3).fillRoundedRect(-150, 150, 300, 70, 22);
  lg.fillStyle(COLORS.border, 1).fillRoundedRect(-154, 140, 308, 74, 24);
  lg.fillStyle(PURPLE, 1).fillRoundedRect(-150, 144, 300, 66, 20);
  lg.fillStyle(0xffffff, 0.25).fillRoundedRect(-138, 150, 276, 14, 7);
  c.add(lg);
  c.add(Theme.text(scene, 0, 177, 'Portal legendario', { size: 30, style: 'heading', color: '#FFFFFF', stroke: '#2a1660', strokeThickness: 6 }));
  const sum = Endgame.summary();
  c.add(Theme.text(scene, 0, 238, Endgame.introPending() ? '¡Algo nuevo te espera!' : `Endgame  ·  ${sum.percent} %`, { size: 24, style: 'heading', color: '#FFFFFF', stroke: '#1b2a49', strokeThickness: 6 }));
  // chispas
  const sp = scene.add.particles(x, y, 'particle_star', { speed: { min: 20, max: 80 }, lifespan: 1100, scale: { start: 0.34, end: 0 }, tint: [0xff9ae6, 0xd1b3ff, 0xfff59d], frequency: 230, emitZone: { type: 'edge', source: new Phaser.Geom.Circle(0, 0, 118), quantity: 14 } });
  sp.setDepth(6);

  const tap = () => {
    if (scene.busy || scene.__modals) return;
    AudioManager.play('eh_island');
    Transitions.go(scene, 'EndgameHub', {}, { style: 'portal', color: PURPLE });
  };
  c.setSize(300, 330).setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => scene.tweens.add({ targets: c, scale: 0.95, duration: 70 }));
  c.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 120 }));
  c.on('pointerup', () => {
    scene.tweens.add({ targets: c, scale: 1, duration: 120 });
    if (scene.scroller && !scene.scroller.wasTap()) return;
    tap();
  });
  scene.endgamePortal = { x, y, container: c, tap };
}

// ---------------------------------------------------------------------------
// Diario del explorador
// ---------------------------------------------------------------------------
function counts() {
  const out = { discoveries: 0, secretsFound: 0, secretsTotal: SECRET_LEVELS.length, secretsDone: 0, tokens: 0, hintsOpen: 0, badges: 0, badgesTotal: 0 };
  try {
    out.discoveries = Exploration.discoveries().total || 0;
    out.tokens = Exploration.tokens();
    const hints = Exploration.hints();
    out.hintsOpen = hints.filter((h) => h.revealed && !h.got).length;
    const badges = Exploration.badges();
    out.badges = badges.filter((b) => b.got).length;
    out.badgesTotal = badges.length;
  } catch (e) {
    /* guardado sin exploración */
  }
  try {
    for (const l of SECRET_LEVELS) {
      if (SecretLevels.isPlayable(l.id)) out.secretsFound++;
      if (SecretLevels.isCompleted(l.id)) out.secretsDone++;
    }
  } catch (e) {
    /* sin secretos */
  }
  return out;
}

function buildDiary(scene) {
  PlaceholderFactory.ensure(scene, 'icon_badge_gold');
  const n = counts();
  const b = new Button(scene, 254, GAME_H - 58, { text: 'Diario', width: 300, height: 80, color: 'teal', icon: 'icon_badge_gold', iconSize: 52, fontSize: 32, onClick: () => !scene.busy && openDiary(scene) });
  b.setDepth(DEPTHS.hud);
  scene.diaryBtn = b;
  scene.openDiary = () => openDiary(scene);
  // chapa con las pistas sin gastar (algo que hacer)
  if (n.tokens > 0) {
    const chip = scene.add.container(b.x + 138, b.y - 32).setDepth(DEPTHS.hud + 0.1).setScrollFactor(0);
    const g = scene.add.graphics();
    g.fillStyle(0xffffff, 1).fillCircle(0, 0, 22);
    g.fillStyle(COLORS.bad, 1).fillCircle(0, 0, 18);
    chip.add([g, Theme.text(scene, 0, -1, String(Math.min(99, n.tokens)), { size: 22, style: 'heading', color: '#FFFFFF' })]);
    chip.list.forEach((ch) => ch.setScrollFactor && ch.setScrollFactor(0));
    scene.tweens.add({ targets: chip, scale: 1.14, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
}

export function openDiary(scene) {
  if (scene.__modals) return null;
  const n = counts();
  const m = Modal.open(scene, { w: 1240, h: 700, title: 'Diario del explorador', ribbonColor: 0x00838f, onClose: () => (scene.diary = null) });
  scene.diary = m;
  const p = m.panel;
  // resumen
  const stats = [
    ['Descubrimientos', String(n.discoveries)],
    ['Niveles secretos', `${n.secretsFound} de ${n.secretsTotal}`],
    ['Insignias', `${n.badges} de ${n.badgesTotal}`],
    ['Pistas por usar', String(n.tokens)],
  ];
  stats.forEach(([k, v], i) => {
    const x = (i - 1.5) * 285;
    const g = scene.add.graphics();
    g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 133, -263, 266, 106, 20);
    g.fillStyle(0xe0f7fa, 1).fillRoundedRect(x - 130, -260, 260, 100, 18);
    p.add(g);
    p.add(Theme.text(scene, x, -232, k, { size: 23, style: 'heading', color: '#00695c' }));
    p.add(Theme.text(scene, x, -192, v, { size: 34, style: 'heading', color: '#2B2D42' }));
  });
  p.add(Theme.text(scene, 0, -128, n.hintsOpen > 0 ? `Tienes ${n.hintsOpen} ${n.hintsOpen === 1 ? 'pista abierta' : 'pistas abiertas'} de cosas sin encontrar. ¿Qué quieres mirar?` : 'Los niveles secretos que descubras aparecen en el mapa. ¿Qué quieres mirar?', { size: 26, color: '#5D3A1A', wrap: 1100 }));
  // secciones (todo lo que ofrecían Exploración, Secretos y Descubrimientos)
  DIARY_SECTIONS.forEach((s, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = (col - 1.5) * 290;
    const y = -40 + row * 104;
    const icon = s.icon && (scene.textures.exists(s.icon) || PlaceholderFactory.ensure(scene, s.icon)) && scene.textures.exists(s.icon) ? s.icon : null;
    const btn = new Button(scene, x, y, { text: s.label, width: 274, height: 88, color: s.color, icon, iconSize: 44, fontSize: s.label.length > 12 ? 21 : 27, onClick: () => m.close(() => Transitions.go(scene, 'Collection', { tab: 'discoveries', section: s.id })) });
    btn.sectionId = s.id;
    p.add(btn);
  });
  m.sections = DIARY_SECTIONS.map((s) => s.id);
  m.goSection = (id) => Transitions.go(scene, 'Collection', { tab: 'discoveries', section: id });
  // secreto más reciente por estrenar: acceso directo
  let fresh = null;
  try {
    fresh = SECRET_LEVELS.find((l) => SecretLevels.isPlayable(l.id) && !SecretLevels.isCompleted(l.id)) || null;
  } catch (e) {
    fresh = null;
  }
  if (fresh) {
    p.add(
      new Button(scene, 180, 262, {
        text: 'Jugar secreto nuevo',
        width: 460,
        height: 84,
        color: 'purple',
        icon: scene.textures.exists('icon_secret_level') ? 'icon_secret_level' : null,
        iconSize: 50,
        fontSize: 30,
        onClick: () => m.close(() => Transitions.go(scene, 'LevelSelect', { worldId: Number(fresh.world) || Number(String(fresh.id).split('-')[0]) || 1, secretId: fresh.id })),
      }),
    );
    m.freshSecret = fresh.id;
  } else if (n.secretsFound === 0) {
    p.add(Theme.text(scene, 180, 262, 'Aún no has descubierto niveles secretos.\n¡Explora y consigue pistas!', { size: 24, color: '#8A5A2B', wrap: 520 }));
  } else {
    p.add(Theme.text(scene, 180, 262, 'Toca un secreto del mapa para jugarlo.', { size: 26, color: '#8A5A2B', wrap: 520 }));
  }
  p.add(new Button(scene, -330, 262, { text: 'Cerrar', width: 260, height: 84, color: 'blue', fontSize: 32, onClick: () => m.close() }));
  return m;
}

export default { extendMap, buildMapExtras, openDiary };

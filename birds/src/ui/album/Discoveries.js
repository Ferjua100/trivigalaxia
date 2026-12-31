// Pestaña «Exploración» del Álbum (3.0, agente "pickups"): la COLECCIÓN DE DESCUBRIMIENTOS.
// La monta scenes/CollectionScene.js → buildDiscoveries(scene) dentro de su ScrollList (scene.list).
// Secciones (scene.discSection; init del Álbum: {tab:'discoveries', section}):
//   resumen     artefacto (8 fragmentos + hitos), insignias de explorador, contadores de objetos,
//               cofres legendarios (abrir / forjar con 3 llaves) y Fénix compañero
//   objetos     todos los objetos escondidos de los niveles (siluetas «???» los pendientes)
//   niveles     niveles secretos (ocultos como «???», sin revelar el nombre) · «Jugar» los descubiertos
//   encuentros  enemigos especiales vistos / vencidos
//   rutas       caminos secretos y estructuras misteriosas
//   sorpresas   eventos vividos en los niveles (tormentas, meteoritos, cofres…)
//   pistas      pistas disponibles, compra con monedas, y las pistas ya reveladas
//   fondos      fondos alternativos para la pantalla de título y el entrenamiento
// QA: scene.discSection = 'pistas'; scene.showTab('discoveries');  window.__MBExploration

import AssetLoader from '../../core/AssetLoader.js';
import { COLORS, FONTS } from '../../config/constants.js';
import SaveManager from '../../core/SaveManager.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import Exploration from '../../progression/Exploration.js';
import { PICKUP_TYPES, PICKUP_ART } from '../../data/pickups.js';
import { HINT_PRICE, KEYS_PER_CHEST } from '../../data/exploration.js';
import { EVENT_LABELS, EVENT_MIN_WORLD } from '../../data/events.js';
import { RARITIES } from '../../data/cosmetics.js';
import Theme from '../Theme.js';
import Button from '../Button.js';
import Toast from '../Toast.js';
import Transitions from '../Transitions.js';
import ChestOpening from '../ChestOpening.js';
import ItemCard from '../shop/ItemCard.js';
import { fitTo } from '../shop/ItemVisual.js';

export const SECTIONS = [
  { id: 'resumen', label: 'Resumen', color: 0x00838f },
  { id: 'objetos', label: 'Objetos', color: 0xd99a10 },
  { id: 'niveles', label: 'Niveles secretos', color: 0x7b1fa2 },
  { id: 'encuentros', label: 'Encuentros', color: 0xc62828 },
  { id: 'rutas', label: 'Rutas', color: 0x2e7d32 },
  { id: 'sorpresas', label: 'Sorpresas', color: 0x5c6bc0 }, // INTEGRACIÓN 3.0: eventos vividos
  { id: 'pistas', label: 'Pistas', color: 0xff8a00 },
  { id: 'fondos', label: 'Fondos', color: 0x3a8ee6 },
];

const W = 1500; // ancho útil de la lista del Álbum
const T = (scene, x, y, str, size = 24, color = '#2B2D42', o = {}) => scene.add.text(x, y, str, { fontFamily: o.body ? FONTS.body : FONTS.title, fontStyle: 'bold', fontSize: `${size}px`, color, align: o.align || 'left', wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined, lineSpacing: o.lineSpacing ?? -2 }).setOrigin(o.ox ?? 0, o.oy ?? 0.5);
const img = (scene, key, size) => fitTo(scene.add.image(0, 0, PlaceholderFactory.ensure(scene, key)), size);

function rebuild(scene, section) {
  if (section) scene.discSection = section;
  scene.showTab('discoveries');
}

function chips(scene) {
  const L = scene.list.content;
  const cat = Exploration.catalog();
  const count = { objetos: cat.objects, niveles: cat.levels, encuentros: cat.encounters, rutas: [...cat.routes, ...cat.structures], sorpresas: eventEntries() };
  let x = 0;
  for (const ch of SECTIONS) {
    const sel = scene.discSection === ch.id;
    const list = count[ch.id];
    let label = ch.label;
    if (list) label += ` ${list.filter((e) => e.got).length}/${list.length}`;
    if (ch.id === 'pistas' && Exploration.tokens() > 0) label += ` (${Exploration.tokens()})`;
    const t = scene.add.text(0, 0, label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 4 }).setOrigin(0.5);
    const w = t.width + 34;
    const c = scene.add.container(x + w / 2, 28);
    const g = scene.add.graphics();
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 3, -25, w + 6, 50, 25);
    g.fillStyle(ch.color, sel ? 1 : 0.5).fillRoundedRect(-w / 2, -22, w, 44, 22);
    if (sel) g.lineStyle(4, 0xffffff, 1).strokeRoundedRect(-w / 2 - 6, -28, w + 12, 56, 28);
    c.add([g, t]);
    c.setSize(w, 50).setInteractive({ useHandCursor: true });
    c.on('pointerup', (p) => {
      if (!scene.list.canTap(p) || sel) return;
      AudioManager.play('click');
      rebuild(scene, ch.id);
    });
    c.sectionId = ch.id;
    L.add(c);
    x += w + 12;
  }
}

function panel(scene, x, y, w, h, title, color = '#C25E00', fill = COLORS.panel) {
  const g = scene.add.graphics();
  Theme.drawPanel(g, x, y, w, h, { radius: 26, borderWidth: 6, shadow: 6, fill });
  scene.list.content.add(g);
  if (title) scene.list.content.add(T(scene, x + 24, y + 34, title, 30, color));
  return g;
}

function empty(scene, text) {
  const L = scene.list.content;
  panel(scene, 0, 76, W - 6, 150);
  L.add(T(scene, W / 2, 150, text, 28, '#8A5A2B', { ox: 0.5, align: 'center', wrap: 1300, body: true }));
  scene.list.setContentHeight(260);
}

// ---------------------------------------------------------------------------------------------
// RESUMEN
// ---------------------------------------------------------------------------------------------
function buildSummary(scene) {
  const L = scene.list.content;
  const top = 70;
  const H = 500;
  // ---- artefacto ----
  const a = Exploration.artifact();
  panel(scene, 0, top, 520, H, a.name, '#00796B', 0xe0f7f4);
  const cx = 150;
  const cy = top + 190;
  const ring = scene.add.graphics();
  ring.lineStyle(6, 0x80cbc4, 0.7).strokeCircle(cx, cy, 118);
  L.add(ring);
  const art = img(scene, a.texture, 150).setPosition(cx, cy);
  if (!a.complete) art.setTintFill(0x14102a).setAlpha(a.fragments ? 0.35 + 0.5 * (a.fragments / a.total) : 0.3);
  L.add(art);
  if (a.complete) scene.tweens.add({ targets: art, angle: 360, duration: 14000, repeat: -1 });
  for (let i = 0; i < a.total; i++) {
    const ang = -Math.PI / 2 + (i / a.total) * Math.PI * 2;
    const f = img(scene, a.fragmentTexture, 46).setPosition(cx + Math.cos(ang) * 118, cy + Math.sin(ang) * 118);
    if (i >= a.fragments) f.setTintFill(0x14102a).setAlpha(0.45);
    else scene.tweens.add({ targets: f, scale: f.scale * 1.12, duration: 700, yoyo: true, repeat: -1, delay: i * 90, ease: 'Sine.easeInOut' });
    L.add(f);
  }
  L.add(T(scene, cx, top + 348, `${a.fragments} de ${a.total} fragmentos`, 28, '#00695C', { ox: 0.5 }));
  L.add(T(scene, 24, top + 420, a.complete ? '¡El sello está completo y el Fénix ha despertado!' : a.description, 19, '#4E6E6A', { wrap: 470, body: true }));
  a.milestones.forEach((m, i) => {
    const y = top + 86 + i * 62;
    const g = scene.add.graphics();
    g.fillStyle(m.done ? 0x2ecc71 : 0xb0bec5, 1).fillCircle(312, y, 20);
    g.lineStyle(3, COLORS.border, 0.8).strokeCircle(312, y, 20);
    L.add(g);
    L.add(T(scene, 312, y, String(m.n), 22, '#FFFFFF', { ox: 0.5 }));
    L.add(T(scene, 342, y, m.label, 19, m.done ? '#1E7E46' : '#5D3A1A', { wrap: 168, body: true }));
  });

  // ---- insignias + contadores ----
  const bx = 540;
  const d = Exploration.discoveries();
  panel(scene, bx, top, 520, 270, 'Insignias de explorador');
  L.add(T(scene, bx + 260, top + 248, d.total === 1 ? 'Llevas 1 descubrimiento' : `Llevas ${d.total} descubrimientos`, 18, '#8A5A2B', { ox: 0.5, body: true }));
  Exploration.badges().forEach((b, i) => {
    const x = bx + 74 + i * 124;
    const y = top + 118;
    const ic = img(scene, b.icon, 92).setPosition(x, y);
    if (!b.got) ic.setTintFill(0x14102a).setAlpha(0.55);
    else scene.tweens.add({ targets: ic, y: y - 6, duration: 900, yoyo: true, repeat: -1, delay: i * 120, ease: 'Sine.easeInOut' });
    L.add(ic);
    const nm = T(scene, x, y + 64, b.name.replace('Explorador ', '').replace(/^de /, '').replace(/^./, (c) => c.toUpperCase()), 20, b.got ? '#2B2D42' : '#8A7F9A', { ox: 0.5 });
    L.add(nm);
    L.add(T(scene, x, y + 88, b.got ? '¡Conseguida!' : `${b.progress}/${b.need}`, 18, b.got ? '#1E9E54' : '#C25E00', { ox: 0.5, body: true }));
    ic.setInteractive({ useHandCursor: true });
    ic.on('pointerup', (p) => {
      if (!scene.list.canTap(p) || (scene.__modals || 0) > 0) return;
      AudioManager.play('click');
      scene.openEntry({ title: b.got ? b.name : 'Insignia por conseguir', image: b.icon, silhouette: !b.got, color: b.color, text: b.got ? b.text : `Haz ${b.need} descubrimientos: objetos escondidos, niveles secretos, enemigos especiales, caminos secretos…`, lines: [b.got ? '¡Ya es tuya!' : `Llevas ${b.progress} de ${b.need}`] });
    });
  });
  // contadores
  panel(scene, bx, top + 290, 520, 210, 'Tu tesoro');
  const e = SaveManager.get().exploration;
  const counters = [
    ['obj_key', Exploration.keys(), 'Llaves'],
    ['obj_chest_wood', Exploration.count('chests'), 'Cofres'],
    [PICKUP_ART.map, Exploration.count('maps'), 'Mapas'],
    ['obj_relic', Exploration.count('relics'), 'Reliquias'],
    ['obj_goldstar', Exploration.count('goldStars'), 'Estrellas'],
    [PICKUP_ART.gem_red, e.gemstones.red || 0, 'Rojas'],
    [PICKUP_ART.gem_blue, e.gemstones.blue || 0, 'Azules'],
    [PICKUP_ART.gem_green, e.gemstones.green || 0, 'Verdes'],
  ];
  counters.forEach(([key, n, label], i) => {
    const x = bx + 66 + (i % 4) * 128;
    const y = top + 290 + 86 + Math.floor(i / 4) * 72;
    const ic = img(scene, key, 46).setPosition(x - 24, y);
    if (!n) ic.setAlpha(0.45);
    L.add(ic);
    L.add(T(scene, x + 6, y - 9, String(n), 26, n ? '#2B2D42' : '#9A8F86'));
    L.add(T(scene, x + 6, y + 15, label, 15, '#8A5A2B', { body: true }));
  });

  // ---- cofres legendarios + Fénix compañero ----
  const rx = 1080;
  const n = Exploration.legendaryChests();
  panel(scene, rx, top, 414, 330, 'Cofres legendarios', '#6A1B9A', 0xf3e5f5);
  const chest = img(scene, 'obj_chest_gold', 130).setPosition(rx + 96, top + 130);
  if (!n) chest.setAlpha(0.5);
  else scene.tweens.add({ targets: chest, angle: { from: -4, to: 4 }, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  L.add(chest);
  L.add(T(scene, rx + 180, top + 104, n === 1 ? 'Tienes 1' : `Tienes ${n}`, 30, '#4A148C'));
  L.add(T(scene, rx + 180, top + 150, 'Se ganan con insignias y con el artefacto, o se forjan con llaves.', 16, '#6D5A7A', { wrap: 216, body: true }));
  const open = new Button(scene, rx + 207, top + 232, { text: '¡Abrir!', width: 340, height: 64, fontSize: 28, color: n ? 'purple' : 'grey', onClick: () => scene.list.dist < 14 && openChest(scene) });
  open.discAction = 'open';
  L.add(open);
  const keys = Exploration.keys();
  const forge = new Button(scene, rx + 207, top + 292, { text: `Forjar con ${KEYS_PER_CHEST} llaves (${keys})`, width: 340, height: 48, fontSize: 20, color: keys >= KEYS_PER_CHEST ? 'gold' : 'grey', onClick: () => scene.list.dist < 14 && forgeChest(scene) });
  forge.discAction = 'forge';
  L.add(forge);

  panel(scene, rx, top + 350, 414, 150, 'Pájaro secreto', '#BF360C', 0xfff3e0);
  const has = Exploration.hasPhoenix();
  const ph = img(scene, 'bird_phoenix', 84).setPosition(rx + 66, top + 440);
  if (!has) ph.setTintFill(0x14102a).setAlpha(0.6);
  L.add(ph);
  if (!has) L.add(T(scene, rx + 124, top + 440, 'Completa el Sello del Fénix para despertarlo.', 19, '#8A5A2B', { wrap: 270, body: true }));
  else {
    const on = Exploration.companion();
    L.add(T(scene, rx + 124, top + 410, 'Fénix compañero', 22, '#BF360C'));
    L.add(T(scene, rx + 124, top + 436, 'Se une como pájaro extra en los niveles.', 15, '#8A5A2B', { wrap: 270, body: true }));
    const tg = new Button(scene, rx + 258, top + 472, { text: on ? 'Activado' : 'Desactivado', width: 240, height: 44, fontSize: 20, color: on ? 'ok' : 'grey', onClick: () => {
      if (scene.list.dist >= 14) return;
      Exploration.setCompanion(!on);
      rebuild(scene);
    } });
    tg.discAction = 'companion';
    L.add(tg);
  }
  scene.list.setContentHeight(top + H + 30);
}

function openChest(scene) {
  if ((scene.__modals || 0) > 0) return;
  if (Exploration.legendaryChests() <= 0) return Toast.show(scene, 'Aún no tienes cofres legendarios. ¡Consigue insignias o reúne 3 llaves!', { color: COLORS.primary, icon: 'obj_chest_gold', size: 28 });
  const r = Exploration.openLegendaryChest();
  if (!r) return;
  ChestOpening.play(scene, { type: 'legendary', rewards: { coins: r.coins, gems: r.gems, cosmetic: r.cosmetic }, onDone: () => rebuild(scene) });
}

function forgeChest(scene) {
  if ((scene.__modals || 0) > 0) return;
  const r = Exploration.forgeChest();
  if (!r.ok) return Toast.show(scene, `Necesitas ${KEYS_PER_CHEST} llaves. Búscalas en los niveles.`, { color: COLORS.primary, icon: 'obj_key', size: 28 });
  AudioManager.play('pk_key');
  AudioManager.play('pk_chest_rattle');
  Toast.show(scene, '¡Has forjado un cofre legendario!', { color: 0x7b1fa2, icon: 'obj_chest_gold', size: 30 });
  rebuild(scene);
}

// ---------------------------------------------------------------------------------------------
// Rejillas: objetos, niveles, encuentros, rutas
// ---------------------------------------------------------------------------------------------
/** Botones de pista para una entrada todavía no encontrada */
function hintButtons(scene, hintId) {
  const h = Exploration.hints().find((x) => x.id === hintId);
  if (!h || h.revealed || !h.text) return [];
  const n = Exploration.tokens();
  if (n > 0) {
    return [
      {
        text: `Usar una pista (${n})`,
        color: 'gold',
        onClick: () => {
          const r = Exploration.revealHint(hintId);
          if (r.ok) {
            AudioManager.play('pk_hint');
            Toast.show(scene, `Pista: ${r.hint.text}`, { color: 0x8d6e63, icon: 'icon_hint', size: 26, duration: 5000 });
          }
          rebuild(scene);
        },
      },
    ];
  }
  return [{ text: 'Conseguir pistas', color: 'gold', onClick: () => rebuild(scene, 'pistas') }];
}

function hintLine(hintId) {
  const h = Exploration.hints().find((x) => x.id === hintId);
  if (!h) return null;
  return h.revealed ? `Pista: ${h.text}` : null;
}

function buildObjects(scene) {
  const list = Exploration.catalog().objects.sort((a, b) => (b.got ? 1 : 0) - (a.got ? 1 : 0) || a.worldId - b.worldId);
  if (!list.length) return empty(scene, 'Todavía no hay objetos escondidos en los niveles. ¡Vuelve pronto!');
  scene.grid(
    list,
    6,
    250,
    (e, x, y, w, h) => {
      const th = scene.imageThumb(e.texture, 126);
      const rar = e.type === 'fragment' || (e.entry && e.entry.legendary) ? RARITIES.legendary : e.type === 'chest' || e.type === 'relic' ? RARITIES.epic : e.type === 'gem' || e.type === 'goldStar' ? RARITIES.rare : RARITIES.common;
      const hint = hintLine(`object:${e.id}`);
      const card = new ItemCard(scene, x, y, { w, h, rarity: rar, thumb: th, name: e.name, list: scene.list, state: e.got ? 'owned' : 'silhouette', okText: 'ENCONTRADO', lockText: hint ? 'Tienes su pista' : `Escondido en el mundo ${e.worldId}`, badge: !e.got && hint ? 'PISTA' : null, badgeColor: 0xff8a00, onTap: () => openObject(scene, e) });
      card.entryId = e.id;
      return card;
    },
    { top: 70 },
  );
}

function openObject(scene, e) {
  const t = PICKUP_TYPES[e.type];
  const d = e.when ? new Date(e.when) : null;
  const hint = hintLine(`object:${e.id}`);
  scene.openEntry({
    title: e.got ? e.name : '???',
    image: e.texture,
    silhouette: !e.got,
    color: 0xd99a10,
    text: e.got ? t.about : hint || 'Un objeto escondido que todavía no has encontrado. Usa una pista para saber dónde está.',
    lines: e.got ? [e.secret ? `Encontrado en «${e.levelName}»` : `Encontrado en el nivel ${e.levelId}`, d ? `El ${d.toLocaleDateString('es-ES')}` : ''] : [`Mundo ${e.worldId}`],
    buttons: e.got ? [] : hintButtons(scene, `object:${e.id}`),
  });
}

function buildLevels(scene) {
  const list = Exploration.catalog().levels;
  if (!list.length) return empty(scene, 'Todavía no hay niveles secretos. ¡Vuelve pronto!');
  scene.grid(
    list,
    6,
    250,
    (e, x, y, w, h) => {
      const th = scene.imageThumb(e.got ? e.texture : 'icon_secret_level', 126);
      const card = new ItemCard(scene, x, y, { w, h, rarity: e.completed ? RARITIES.legendary : RARITIES.epic, thumb: th, name: e.name, list: scene.list, state: e.got ? 'owned' : 'silhouette', okText: e.completed ? 'SUPERADO' : 'DESCUBIERTO', lockText: `Oculto en el mundo ${e.worldId}`, onTap: () => openLevel(scene, e) });
      card.entryId = e.id;
      // estrellas conseguidas: iconos (no caracteres) en la esquina de la ficha
      if (e.completed) {
        const n = Math.max(1, Math.min(3, e.stars || 1));
        const key = PlaceholderFactory.ensure(scene, 'icon_star');
        for (let k = 0; k < n; k++) {
          const st = scene.add.image(-w / 2 + 30 + k * 30, -h / 2 + 28, key);
          st.setScale(30 / Math.max(st.width, st.height));
          card.add(st);
        }
      }
      return card;
    },
    { top: 70 },
  );
}

function openLevel(scene, e) {
  const hint = hintLine(`level:${e.id}`);
  const buttons = e.got ? [{ text: '¡Jugar!', color: 'ok', onClick: () => Transitions.go(scene, 'Game', { secretId: e.id }) }] : hintButtons(scene, `level:${e.id}`);
  scene.openEntry({
    title: e.got ? e.name : '???',
    image: e.got ? e.texture : 'icon_secret_level',
    silhouette: !e.got,
    color: 0x7b1fa2,
    text: e.got ? e.description || 'Un nivel secreto que has descubierto.' : hint || 'Un nivel secreto que sigue oculto. Explora, rompe estructuras y busca objetos… o usa una pista.',
    lines: e.got ? [`${e.typeName} · Mundo ${e.worldId}`, e.completed ? `Superado con ${e.stars} ${e.stars === 1 ? 'estrella' : 'estrellas'}` : '¡Aún no lo has superado!'] : [`Mundo ${e.worldId}`],
    buttons,
  });
}

function buildEncounters(scene) {
  const list = Exploration.catalog().encounters;
  if (!list.length) return empty(scene, 'Todavía no hay enemigos especiales.');
  scene.grid(
    list,
    6,
    250,
    (e, x, y, w, h) => {
      const th = scene.imageThumb(e.texture, 130);
      const card = new ItemCard(scene, x, y, { w, h, rarity: RARITIES.epic, thumb: th, name: e.name, list: scene.list, state: e.got ? 'owned' : 'silhouette', okText: e.defeated ? `VENCIDO ×${e.defeated}` : 'VISTO', lockText: `Desde el mundo ${e.worldId}`, onTap: () => openEncounter(scene, e) });
      card.entryId = e.id;
      return card;
    },
    { top: 70 },
  );
}

function openEncounter(scene, e) {
  const hint = hintLine(`encounter:${e.id}`);
  const rw = e.def.reward || {};
  const prize = [rw.coins ? `${rw.coins} monedas` : '', rw.gems ? `${rw.gems} ${rw.gems === 1 ? 'gema' : 'gemas'}` : ''].filter(Boolean).join(' y ');
  scene.openEntry({
    title: e.got ? e.name : '???',
    image: e.texture,
    silhouette: !e.got,
    color: 0xc62828,
    text: e.got ? (e.def.intro || '').replace(/\n/g, ' ') + (e.def.onlyBird ? ' Solo un pájaro concreto puede vencerlo.' : '') : hint || 'Un enemigo especial que aparece por sorpresa. Todavía no te has cruzado con él.',
    lines: e.got ? [e.defeated ? `Lo has vencido ${e.defeated} ${e.defeated === 1 ? 'vez' : 'veces'}` : 'Lo has visto, ¡pero aún no lo has vencido!', prize ? `Premio: ${prize}` : ''] : [`Aparece desde el mundo ${e.worldId}`],
    buttons: e.got ? [] : hintButtons(scene, `encounter:${e.id}`),
  });
}

function buildRoutes(scene) {
  const cat = Exploration.catalog();
  const list = [...cat.routes, ...cat.structures];
  if (!list.length) return empty(scene, 'Todavía no hay caminos secretos en los niveles. ¡Vuelve pronto!');
  scene.grid(
    list,
    6,
    250,
    (e, x, y, w, h) => {
      const th = scene.imageThumb(e.texture, 120);
      const route = e.kind === 'route';
      const card = new ItemCard(scene, x, y, { w, h, rarity: route ? RARITIES.epic : RARITIES.rare, thumb: th, name: e.name, list: scene.list, state: e.got ? 'owned' : 'silhouette', okText: route ? 'ENCONTRADO' : 'DERRIBADA', lockText: `${route ? 'Camino' : 'Estructura'} del mundo ${e.worldId}`, onTap: () => openRoute(scene, e) });
      card.entryId = e.id;
      return card;
    },
    { top: 70 },
  );
}

function openRoute(scene, e) {
  const route = e.kind === 'route';
  const hint = route ? hintLine(`route:${e.id}`) : null;
  scene.openEntry({
    title: e.got ? e.name : '???',
    image: e.texture,
    silhouette: !e.got,
    color: 0x2e7d32,
    text: e.got ? (route ? 'Una entrada secreta que encontraste con uno de tus pájaros.' : 'Una estructura misteriosa que derribaste por completo.') : hint || (route ? 'Un camino secreto que nadie ha encontrado todavía.' : 'Una estructura que parece poco importante… pero esconde algo. ¡Derríbala entera!'),
    lines: e.got ? [e.secret ? `En «${e.levelName}»` : `En el nivel ${e.levelId}`] : [`Mundo ${e.worldId}`],
    buttons: e.got || !route ? [] : hintButtons(scene, `route:${e.id}`),
  });
}

// ---------------------------------------------------------------------------------------------
// PISTAS
// ---------------------------------------------------------------------------------------------
function buildHints(scene) {
  const L = scene.list.content;
  const top = 70;
  const tokens = Exploration.tokens();
  const pr = Exploration.hintProgress();
  panel(scene, 0, top, W - 6, 130, null, null, 0xfff3c4);
  const bulb = img(scene, 'icon_hint', 96).setPosition(70, top + 65);
  L.add(bulb);
  scene.tweens.add({ targets: bulb, angle: { from: -6, to: 6 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  L.add(T(scene, 136, top + 42, tokens === 1 ? 'Tienes 1 pista' : `Tienes ${tokens} pistas`, 34, '#C25E00'));
  L.add(T(scene, 136, top + 88, `Cada ${pr.target} aciertos ganas una. Te faltan ${pr.target - pr.cur}. Los mapas del tesoro revelan una gratis.`, 20, '#7a5a3a', { body: true }));
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.15).fillRoundedRect(620, top + 30, 360, 22, 11);
  g.fillStyle(0xff8a00, 1).fillRoundedRect(620, top + 30, Math.max(22, (360 * pr.cur) / pr.target), 22, 11);
  L.add(g);
  L.add(T(scene, 800, top + 41, `${pr.cur}/${pr.target}`, 17, '#FFFFFF', { ox: 0.5 }));
  const coins = SaveManager.get().player.coins;
  const buy = new Button(scene, W - 190, top + 65, { text: `Comprar pista: ${HINT_PRICE}`, icon: 'icon_coin', width: 340, height: 76, fontSize: 24, color: coins >= HINT_PRICE ? 'gold' : 'grey', onClick: () => {
    if (scene.list.dist >= 14 || (scene.__modals || 0) > 0) return;
    const r = Exploration.buyHint();
    if (!r.ok) return Toast.show(scene, `Necesitas ${HINT_PRICE} monedas para comprar una pista.`, { color: COLORS.primary, icon: 'icon_coin', size: 28 });
    AudioManager.play('coin');
    Toast.show(scene, '¡Pista comprada! Elige qué secreto quieres descubrir.', { color: COLORS.ok, icon: 'icon_hint', size: 28 });
    rebuild(scene);
  } });
  buy.discAction = 'buy';
  L.add(buy);

  const all = Exploration.hints().filter((h) => !h.got && h.text);
  const list = all.sort((a, b) => (b.revealed ? 1 : 0) - (a.revealed ? 1 : 0) || a.worldId - b.worldId);
  if (!list.length) {
    L.add(T(scene, W / 2, top + 220, '¡Has encontrado todos los secretos que tienen pista!', 28, '#FFFFFF', { ox: 0.5 }));
    scene.list.setContentHeight(top + 300);
    return;
  }
  const cw = (W - 18) / 2;
  const ch = 118;
  list.forEach((h, i) => {
    const x = (i % 2) * (cw + 12);
    const y = top + 150 + Math.floor(i / 2) * (ch + 12);
    const c = scene.add.container(x, y);
    const gg = scene.add.graphics();
    Theme.drawPanel(gg, 0, 0, cw - 6, ch, { radius: 22, borderWidth: 6, shadow: 5, fill: h.revealed ? 0xfff6e5 : 0xe6e0f0 });
    c.add(gg);
    const icon = h.kind === 'level' ? 'icon_secret_level' : h.kind === 'route' ? 'icon_route' : h.texture;
    const ic = img(scene, icon, 72).setPosition(54, ch / 2);
    if (!h.revealed) ic.setTintFill(0x14102a).setAlpha(0.6);
    c.add(ic);
    c.add(T(scene, 104, 28, h.revealed && h.kind !== 'level' ? h.title : h.title.replace(/^.*\(mundo/, 'Objeto secreto (mundo'), 22, '#C25E00'));
    if (h.revealed) {
      const tx = T(scene, 104, 46, h.text, 19, '#2B2D42', { wrap: cw - 130, body: true, oy: 0, lineSpacing: -4 });
      if (tx.height > 64) tx.setScale(64 / tx.height);
      c.add(tx);
    } else {
      c.add(T(scene, 104, 70, 'Pista oculta', 20, '#6D5A8A', { body: true }));
      const b = new Button(scene, cw - 120, ch / 2 + 8, { text: 'Revelar', width: 190, height: 58, fontSize: 24, color: tokens > 0 ? 'ok' : 'grey', onClick: () => {
        if (scene.list.dist >= 14 || (scene.__modals || 0) > 0) return;
        const r = Exploration.revealHint(h.id);
        if (!r.ok) return Toast.show(scene, 'No te quedan pistas. Acierta multiplicaciones o compra una.', { color: COLORS.primary, icon: 'icon_hint', size: 28 });
        AudioManager.play('pk_hint');
        rebuild(scene);
      } });
      b.hintId = h.id;
      c.add(b);
    }
    c.hintId = h.id;
    L.add(c);
    c.setAlpha(0);
    scene.tweens.add({ targets: c, alpha: 1, duration: 220, delay: Math.min(i, 12) * 25 });
  });
  scene.list.setContentHeight(top + 150 + Math.ceil(list.length / 2) * (ch + 12) + 20);
}

// ---------------------------------------------------------------------------------------------
// FONDOS alternativos
// ---------------------------------------------------------------------------------------------
function buildBackgrounds(scene) {
  const list = Exploration.backgrounds();
  // INTEGRACIÓN 3.0 (carga perezosa): las miniaturas usan los fondos reales; si aún no están en memoria se
  // cargan ahora y la sección se vuelve a dibujar al terminar (mientras, se ve la ilustración del título)
  const lazy = list.map((b) => b.key).filter((k) => k && !AssetLoader.isReady(k) && !AssetLoader.failed.includes(k));
  if (lazy.length) {
    const token = (scene.discBgLoad = {});
    AssetLoader.ensure(scene, lazy).then(() => {
      if (scene.discBgLoad === token && scene.sys.isActive() && scene.tab === 'discoveries' && scene.discSection === 'fondos') rebuild(scene);
    });
    // las tarjetas se montan UNA vez, cuando ya están las imágenes (si no, un toque durante la carga se perdía)
    scene.list.content.add(T(scene, W / 2, 200, 'Cargando los fondos…', 30, '#FFFFFF', { ox: 0.5 }));
    scene.list.setContentHeight(320);
    return;
  }
  const L = scene.list.content;
  L.add(T(scene, 4, 92, 'Elige el fondo de la pantalla de título y del entrenamiento. Se desbloquean explorando.', 22, '#FFFFFF', { body: true }));
  scene.grid(
    list,
    4,
    286,
    (b, x, y, w, h) => {
      const key = b.key && scene.textures.exists(b.key) ? b.key : 'title_art';
      PlaceholderFactory.ensure(scene, key);
      const th = scene.add.container(0, 0);
      const im = scene.add.image(0, 0, key);
      const k = Math.max((w - 40) / im.width, 176 / im.height);
      im.setScale(k);
      im.setCrop((im.width - (w - 40) / k) / 2, (im.height - 176 / k) / 2, (w - 40) / k, 176 / k);
      if (!b.unlocked) im.setTint(0x555577);
      th.add(im);
      const pr = b.progress;
      const card = new ItemCard(scene, x, y, {
        w,
        h,
        rarity: b.selected ? RARITIES.legendary : b.unlocked ? RARITIES.rare : RARITIES.common,
        thumb: th,
        name: b.name,
        list: scene.list,
        state: b.selected ? 'equipped' : b.unlocked ? 'owned' : 'locked',
        okText: b.selected ? 'ELEGIDO' : 'TOCA PARA ELEGIR',
        lockText: b.unlocked ? '' : `${pr.text}${pr.target > 1 ? ` (${pr.cur}/${pr.target})` : ''}`,
        onTap: () => {
          if (!b.unlocked) return Toast.show(scene, `Para desbloquearlo: ${pr.text.charAt(0).toLowerCase()}${pr.text.slice(1)}.`, { color: COLORS.primary, icon: 'icon_lock', size: 28 });
          if (b.selected) return;
          Exploration.selectBackground(b.id);
          AudioManager.play('star', { intensity: 0.5 });
          Toast.show(scene, `Fondo elegido: ${b.name}`, { color: COLORS.ok, size: 30 });
          rebuild(scene);
        },
      });
      card.entryId = b.id || 'default';
      return card;
    },
    { top: 120 },
  );
}

/** Monta la pestaña (la llama CollectionScene.showTab) */
// ---------------------------------------------------------------------------------------------
// SORPRESAS (INTEGRACIÓN 3.0): los eventos vividos en los niveles (save.exploration.stats.events)
// ---------------------------------------------------------------------------------------------
const EVENT_INFO = {
  supplyDrop: ['obj_supplycrate', 'Una caja con paracaídas cae del cielo. Tócala con un pájaro: trae un pájaro extra, un potenciador o monedas.'],
  surpriseChest: ['obj_chest_gold', 'Un cofre aparece de repente en el escenario. Dale con un pájaro para llevarte las monedas.'],
  storm: ['fx_stormcloud', 'El viento empuja a los pájaros durante un par de turnos. La línea de puntos te enseña por dónde irán.'],
  movingStructure: ['obj_hub', 'Una fortaleza entera, con sus gremlins, echa a rodar. Se para si la golpeas.'],
  trap: ['trap_glove', 'Una trampa oculta de los gremlins… que lanza a tu pájaro justo contra ellos.'],
  meteors: ['fx_meteor', 'Caen meteoritos sobre los puntos marcados y rompen bloques. ¡A veces te hacen el trabajo!'],
  reinforcements: ['enemy_basic', 'Llegan más gremlins… pero tú recibes un pájaro extra para compensar.'],
  portal: ['fx_portal_blue', 'Un portal azul lleva a tu pájaro hasta el portal naranja, justo encima de los gremlins.'],
  quake: ['prop_lavarock', 'El suelo tiembla y todos los bloques se agrietan: caerán más fácil.'],
  giant: ['enemy_ogre', 'Un gigante dormilón irrumpe en mitad de la partida. Te dan pájaros extra para plantarle cara.'],
  lowGravity: ['prop_floatrock', 'Durante un par de turnos todo pesa menos, como en la Luna. ¡Los pájaros llegan lejísimos!'],
};

function eventEntries() {
  const st = (SaveManager.get().exploration || {}).stats || {};
  const seen = st.events || {};
  return Object.keys(EVENT_LABELS).map((type) => ({ id: type, name: EVENT_LABELS[type], texture: (EVENT_INFO[type] || ['icon_event'])[0], text: (EVENT_INFO[type] || [null, ''])[1], world: EVENT_MIN_WORLD[type] || 1, times: Number(seen[type]) || 0, got: (Number(seen[type]) || 0) > 0 }));
}

function buildEvents(scene) {
  const list = eventEntries();
  scene.grid(
    list,
    6,
    250,
    (e, x, y, w, h) => {
      const th = scene.imageThumb(e.texture, 130);
      const card = new ItemCard(scene, x, y, { w, h, rarity: RARITIES.rare, thumb: th, name: e.name, list: scene.list, state: e.got ? 'owned' : 'silhouette', okText: `VIVIDA ×${e.times}`, lockText: `Desde el mundo ${e.world}`, onTap: () => openEvent(scene, e) });
      card.entryId = e.id;
      return card;
    },
    { top: 70 },
  );
}

function openEvent(scene, e) {
  scene.openEntry({
    title: e.got ? e.name : '???',
    image: e.texture,
    silhouette: !e.got,
    color: 0x5c6bc0,
    text: e.got ? e.text : 'Una sorpresa que todavía no has vivido. Aparecen de vez en cuando en los niveles, ¡sigue jugando!',
    lines: e.got ? [`La has vivido ${e.times} ${e.times === 1 ? 'vez' : 'veces'}`] : [`Puede aparecer desde el mundo ${e.world}`, 'Las sorpresas se pueden apagar en Ajustes'],
    buttons: [],
  });
}

export function buildDiscoveries(scene) {
  if (!SECTIONS.some((s) => s.id === scene.discSection)) scene.discSection = 'resumen';
  Exploration.sync({ quiet: true });
  chips(scene);
  const build = { resumen: buildSummary, objetos: buildObjects, niveles: buildLevels, encuentros: buildEncounters, rutas: buildRoutes, sorpresas: buildEvents, pistas: buildHints, fondos: buildBackgrounds }[scene.discSection];
  build(scene);
}

export default buildDiscoveries;

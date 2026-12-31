// CATÁLOGO DEL ÁLBUM 4.0 (dueño: agente `album`). Une los catálogos del juego (pájaros, enemigos, jefes, cosméticos,
// mundos) con lo que el jugador ha conseguido (progression/Album.js, Collections.js, guardado) y devuelve FICHAS
// listas para pintar. También calcula los porcentajes y gestiona las recompensas de colección.
//
//   AlbumCatalog.entries(section, filters?) → [ficha]      section: 'birds'|'bestiary'|'bosses'|'cosmetics'|'worlds'
//        ficha común: {id, kind, name, texture, rarity, got, isNew, date, sub, special?}  + campos de su sección
//   AlbumCatalog.progress(section) → {got, total, pct}     ·   AlbumCatalog.overall() → {pct, sections: {id: pct}}
//   AlbumCatalog.math() → Album.math() + {sessions: [{day, label, c, w, pct}]}
//   AlbumCatalog.worldBestiary(w) → [tipos]  (enemigos que aparecen en los niveles de ese mundo)
//   AlbumCatalog.rewards(section?) → [{…def, source: 'album'|'classic', cur, target, frac, done, claimed, items}]
//   AlbumCatalog.claimable(section?) → nº     ·   AlbumCatalog.claimReward(id) → {title, subtitle, items} | null
//   AlbumCatalog.invalidate()   (tras reclamar o al entrar en la escena)
//
// Regla «sin spoilers»: lo no descubierto se enseña como silueta con nombre «???» y una pista.

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { BIRDS } from '../data/birds.js';
import { ENEMIES } from '../data/enemies.js';
import { ALL_WORLDS, getWorld, isEndgameWorld } from '../data/worlds.js';
import { LEVELS_BY_WORLD, getLevelCount } from '../data/levels/index.js';
import { COSMETICS, getCosmetic, isOwned, rarityOf, cosmeticsFor, exclusiveLabel, howToGet, SLOT_INFO, isEndgameSecret, MYSTERY_TEXT } from '../data/cosmetics.js';
import { COLLECTION_REWARDS, WORLD_REWARDS, BOSS_REWARDS, BOSS_TEXTS } from '../data/collections.js';
import { ENDGAME_BOSSES, FINAL_BOSS_IDS, LAIR_BOSS_IDS, getEndgameBoss } from '../data/endgameBosses.js';
import { getFrame } from '../data/profile.js';
import { VARIANTS } from '../data/variants.js';
import { BOSSES, BOSS_IDS, bossInfo, BossBase } from '../entities/bosses/index.js';
import { bossFile } from '../entities/bosses/v4/index.js';
import { isWorldComplete, worldStars, worldMaxStars, worldDoneCount, isWorldUnlocked } from '../ui/MapProgress.js';
import { BIRD_EXTRA, ENEMY_KINDS, ENEMY_EXTRA, BOSS_EXTRA, WORLD_EXTRA, RESISTANCE_LABELS, COSMETIC_CATEGORIES, cosmeticCategory, ALBUM_REWARDS, getAlbumReward, ALBUM_SECTIONS } from '../data/album.js';
import Album from './Album.js';
import Collections from './Collections.js';
import WorldRewards from './WorldRewards.js';
import Chests from './Chests.js';
import Endgame, { LAIR_REQUIRES, MULTIVERSE_COLLECTION } from './Endgame.js';
import Profile from './Profile.js';

const C1_BOSS_IDS = ['v1', 'king', 'golem', 'iceQueen', 'robot', 'lavaDragon', 'shadowLord', 'shadowKing', 'emperor'];
const ENDGAME_IDS = ENDGAME_BOSSES.map((b) => b.id);
const pct = (got, total) => (total ? Math.round((got / total) * 100) : 0);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const titleCase = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');

// ---------------------------------------------------------------------------
// Exploración de los niveles (qué enemigos y jefes hay en cada mundo). Se calcula una vez.
// ---------------------------------------------------------------------------
let scanCache = null;
function scan() {
  if (scanCache) return scanCache;
  const worldTypes = {}; // mundo → Set de tipos
  const typeWorlds = {}; // tipo → Set de mundos
  const worldBosses = {}; // mundo → [ids de jefe]
  const bossWorld = {}; // jefe → primer mundo
  for (const wid of Object.keys(LEVELS_BY_WORLD)) {
    const w = Number(wid);
    worldTypes[w] = new Set();
    worldBosses[w] = [];
    for (const level of LEVELS_BY_WORLD[wid] || []) {
      for (const e of level.enemies || []) {
        if (!e || !e.type) continue;
        if (e.type === 'boss') {
          const k = e.bossType || 'v1';
          if (!worldBosses[w].includes(k)) worldBosses[w].push(k);
          if (bossWorld[k] == null) bossWorld[k] = w;
          continue;
        }
        if (!ENEMIES[e.type]) continue;
        worldTypes[w].add(e.type);
        (typeWorlds[e.type] = typeWorlds[e.type] || new Set()).add(w);
      }
    }
  }
  scanCache = { worldTypes, typeWorlds, worldBosses, bossWorld };
  return scanCache;
}

function enemyTypes() {
  return Object.keys(ENEMIES).filter((t) => t !== 'boss' && ENEMIES[t] && !ENEMIES[t].hidden && !ENEMIES[t].boss);
}

function enemyWorlds(type) {
  const e = ENEMIES[type] || {};
  const ex = ENEMY_EXTRA[type] || {};
  const set = new Set(scan().typeWorlds[type] || []);
  for (const w of e.worlds || []) set.add(w);
  if (e.world) set.add(e.world);
  if (ex.world) set.add(ex.world);
  return [...set].sort((a, b) => a - b);
}

function enemyKindId(type) {
  const e = ENEMIES[type] || {};
  if (['basic', 'bucket', 'helmet'].includes(type)) return 'v1';
  if (e.family === 'encuentro') return 'encuentro';
  return e.category || 'especial';
}

function enemyRarity(type) {
  const e = ENEMIES[type] || {};
  const ex = ENEMY_EXTRA[type] || {};
  if (e.rarity) return e.rarity;
  if (ex.rarity) return ex.rarity;
  const kind = enemyKindId(type);
  const hp = (e.hp || 10) / (e.vulnerability || 1);
  if (['abismo', 'dragones', 'caos', 'cosmos'].includes(kind)) return hp >= 55 ? 'epic' : 'rare';
  if (hp >= 100) return 'epic';
  if (kind === 'v1' || kind === 'basico') return hp >= 60 ? 'rare' : 'common';
  return hp >= 40 ? 'rare' : kind === 'especial' && hp < 20 ? 'common' : 'rare';
}

function resistanceLevel(e) {
  const hp = (e.hp || 10) / (e.vulnerability || 1);
  return hp <= 12 ? 1 : hp <= 24 ? 2 : hp <= 40 ? 3 : hp <= 75 ? 4 : 5;
}

function isEnemyDiscovered(type) {
  return Album.has('enemies', type) || Album.kills(type) > 0 || Collections.isEnemyDiscovered(type);
}

function worldLabel(w) {
  const world = getWorld(w);
  if (!world) return `Mundo ${w}`;
  if (isEndgameWorld(w) && !Endgame.isUnlocked()) return 'Un mundo legendario';
  return `${w}. ${world.name}`;
}

/** 'El Abismo de los Titanes' / 'Mundos 1, 2 y 5' */
function worldsText(ws) {
  if (!ws.length) return 'Sigue explorando los mundos';
  if (ws.length === 1) return worldLabel(ws[0]);
  const known = ws.filter((w) => !isEndgameWorld(w) || Endgame.isUnlocked());
  if (!known.length) return 'Los mundos legendarios';
  if (known.length === 1) return worldLabel(known[0]);
  return `Mundos ${known.slice(0, -1).join(', ')} y ${known[known.length - 1]}`;
}

function unlockText(bird) {
  const u = bird.unlock || {};
  switch (u.type) {
    case 'start':
      return 'Te acompaña desde el principio.';
    case 'level':
      return `Se consigue al superar el nivel ${u.value}.`;
    case 'world':
      return u.price ? `Se consigue al llegar al mundo ${u.value} (o antes, en la Tienda).` : `Se consigue al llegar al mundo ${u.value}.`;
    case 'worldComplete':
      return `Se consigue al completar el mundo ${u.value} (o antes, con gemas en la Tienda).`;
    case 'shop':
      return `Se compra en la Tienda por ${u.value} monedas.`;
    case 'artifact':
      return 'Pájaro secreto: reúne los 8 fragmentos del Sello del Fénix.';
    default:
      return 'Sigue jugando para conseguirlo.';
  }
}

function birdWorld(bird) {
  const u = bird.unlock || {};
  if (u.type === 'start') return worldLabel(1);
  if (u.type === 'level') return worldLabel(Number(String(u.value).split('-')[0]) || 1);
  if (u.type === 'world' || u.type === 'worldComplete') return worldLabel(u.value);
  if (u.type === 'artifact') return 'Secreto: escondido por los ocho mundos';
  return 'La Tienda';
}

// ---------------------------------------------------------------------------
// Fichas
// ---------------------------------------------------------------------------
function birdEntries() {
  const un = new Set((SaveManager.get().birds || {}).unlocked || ['red']);
  return BIRDS.map((b) => {
    const ex = BIRD_EXTRA[b.id] || { rarity: 'rare' };
    const got = un.has(b.id);
    const cos = cosmeticsFor(b.id);
    return {
      id: b.id,
      kind: 'birds',
      bird: b,
      name: b.name,
      texture: b.texture,
      rarity: ex.rarity,
      got,
      isNew: got && Album.isNew('birds', b.id),
      date: Album.date('birds', b.id),
      sub: got ? ex.nick || '' : '',
      nick: ex.nick || '',
      fact: ex.fact || '',
      hint: unlockText(b),
      world: birdWorld(b),
      secret: !!b.secret,
      cosmetics: { got: cos.filter((c) => isOwned(c.id)).length, total: cos.length },
    };
  });
}

function enemyEntries() {
  const types = enemyTypes();
  const order = (t) => {
    const k = enemyKindId(t);
    const ws = enemyWorlds(t);
    const base = k === 'élite' || k === 'esbirro' ? 200 : k === 'encuentro' ? 150 : ws.length ? ws[0] * 10 : 140;
    return base + (k === 'v1' ? -5 : 0);
  };
  return types
    .map((t, i) => ({ t, i, o: order(t) }))
    .sort((a, b) => a.o - b.o || a.i - b.i)
    .map(({ t }) => {
      const e = ENEMIES[t];
      const ex = ENEMY_EXTRA[t] || {};
      const got = isEnemyDiscovered(t);
      const kind = enemyKindId(t);
      const ws = enemyWorlds(t);
      const lvl = resistanceLevel(e);
      const variants = Object.keys(VARIANTS)
        .filter((v) => v !== 'normal')
        .map((v) => ({ id: v, label: (VARIANTS[v] && VARIANTS[v].label) || cap(v), kills: Album.variantKills(t, v) }))
        .filter((v) => v.kills > 0);
      const weak = e.weaknesses && e.weaknesses.length ? e.weaknesses : [e.weakness || ex.weakness].filter(Boolean);
      return {
        id: t,
        kind: 'enemies',
        def: e,
        name: e.name || t,
        texture: e.texture || `enemy_${t.toLowerCase()}`,
        rarity: enemyRarity(t),
        got,
        isNew: got && Album.isNew('enemies', t),
        date: Album.date('enemies', t),
        sub: got ? ENEMY_KINDS[kind] || cap(kind) : '',
        type: e.kind && ENEMY_KINDS[kind] ? ENEMY_KINDS[kind] : ENEMY_KINDS[kind] || cap(kind),
        description: e.description || ex.description || '¡Un gremlin muy travieso!',
        abilities: e.abilities && e.abilities.length ? e.abilities : ex.abilities || [],
        resistance: { level: e.resistance && e.resistance.level ? e.resistance.level : lvl, text: (e.resistance && e.resistance.text) || RESISTANCE_LABELS[lvl], hp: e.hp },
        weaknesses: weak,
        worlds: ws,
        worldText: kind === 'encuentro' ? 'Aparece por sorpresa en cualquier mundo' : worldsText(ws),
        hint: kind === 'encuentro' ? 'Aparece por sorpresa: ¡estate atento!' : ws.length ? `Vive en: ${worldLabel(ws[0])}` : 'Sigue explorando los mundos',
        kills: Album.kills(t),
        variants,
        elite: kind === 'élite',
      };
    });
}

function oldBossPhases(id) {
  try {
    const cfg = BossBase.resolveConfig(BOSSES[id], {});
    return (cfg.phases || []).map((p) => p.name).filter(Boolean);
  } catch (e) {
    return [];
  }
}

function rewardInfo(id) {
  const c = getCosmetic(id);
  if (c) return { id, kind: 'cosmetic', name: c.name, got: isOwned(id), item: c };
  const f = getFrame(id);
  if (f) return { id, kind: 'frame', name: f.name || 'Marco de perfil', got: Profile.hasFrame(id), texture: f.texture || id };
  return null;
}

function bossEntries() {
  const sc = scan();
  const classic = {};
  for (const e of Collections.bossEntries()) classic[e.id] = e;
  const lairs = ((SaveManager.get().endgame || {}).bossLairs) || {};
  const ids = ['v1', ...BOSS_IDS.filter((id) => !ENDGAME_IDS.includes(id)), ...ENDGAME_IDS.filter((id) => BOSSES[id])];
  return ids.map((id) => {
    const rec = Album.boss(id);
    const v4 = ENDGAME_IDS.includes(id);
    const file = v4 ? bossFile(id) || getEndgameBoss(id) || {} : null;
    const ex = BOSS_EXTRA[id] || {};
    const info = id === 'v1' ? { name: 'REY GREMLIN', texture: 'boss_king', hurtTexture: 'boss_king_hurt' } : bossInfo(id);
    const lairWins = (lairs[id] && lairs[id].wins) || 0;
    const wins = Math.max(rec.wins, (classic[id] && classic[id].got ? Math.max(1, classic[id].times || 1) : 0), lairWins);
    const best = rec.bestTime || (lairs[id] && lairs[id].bestTime) || 0;
    const world = v4 ? file.world || null : sc.bossWorld[id] || ex.world || null;
    const rewards = [];
    if (v4) for (const r of file.rewards || []) rewards.push(rewardInfo(r));
    else if (BOSS_REWARDS[id]) rewards.push(rewardInfo(BOSS_REWARDS[id].cosmetic));
    const hiddenWorld = v4 && !Endgame.isUnlocked();
    return {
      id,
      kind: 'bosses',
      name: v4 ? file.short || titleCase(file.name) : ex.name || titleCase(info.name),
      fullName: v4 ? file.name : (ex.name || info.name || '').toUpperCase(),
      texture: v4 ? file.texture : info.texture,
      hurtTexture: v4 ? file.hurtTexture : info.hurtTexture,
      rarity: v4 ? 'legendary' : id === 'emperor' ? 'legendary' : (ex.difficulty || 2) >= 3 ? 'epic' : 'rare',
      special: v4, // jefes legendarios: ficha con marco y efectos propios
      bossKind: v4 ? file.kind : 'campaign',
      got: wins > 0,
      isNew: wins > 0 && Album.isNew('bosses', id),
      date: Album.date('bosses', id) || rec.first || 0,
      sub: wins > 0 ? (v4 ? (file.kind === 'final' ? 'Jefe final legendario' : 'Jefe de guarida') : 'Jefe de mundo') : '',
      title: v4 ? file.title || '' : '',
      story: v4 ? file.story || '' : ex.story || BOSS_TEXTS[id] || '',
      abilities: v4 ? file.abilities || [] : ex.abilities || [],
      phases: v4 ? file.phases || [] : ex.phases || oldBossPhases(id),
      extraPhases: v4 ? file.legendaryPhases || file.ascendedPhases || [] : [],
      extraPhasesLabel: v4 && file.legendaryPhases ? 'legendaria' : 'ascendida',
      weaknesses: v4 ? file.weaknesses || [] : ex.weaknesses || [],
      difficulty: v4 ? file.difficulty || 4 : ex.difficulty || 2,
      lair: v4 ? file.lair || '' : '',
      world,
      worldText: world ? worldLabel(world) : v4 ? `Guarida del Endgame${file.lair ? `: ${file.lair}` : ''}` : '',
      hint: hiddenWorld ? 'Te espera más allá del último mundo…' : world ? `Te espera al final de: ${worldLabel(world)}` : LAIR_REQUIRES[id] ? `Guarida del Endgame (se abre al completar el mundo ${LAIR_REQUIRES[id]})` : 'Se esconde en un mundo lejano',
      wins,
      bestTime: best,
      variants: rec.variants || {},
      rewards: rewards.filter(Boolean),
      color: v4 ? file.color : info.color,
    };
  });
}

function cosmeticEntries({ category = 'all', rarity = 'all', state = 'all' } = {}) {
  const cat = COSMETIC_CATEGORIES.find((c) => c.id === category) || COSMETIC_CATEGORIES[0];
  const out = [];
  for (const c of COSMETICS) {
    if (!cat.match(c)) continue;
    const r = rarityOf(c);
    if (rarity !== 'all' && r.id !== rarity) continue;
    const got = isOwned(c.id);
    if ((state === 'owned' && !got) || (state === 'missing' && got)) continue;
    const k = cosmeticCategory(c);
    // sin spoilers (auditoría 4.0): los cosméticos del endgame cuentan para el total, pero son «???» hasta que se abre
    if (isEndgameSecret(c)) {
      out.push({ id: c.id, kind: 'cosmetics', item: c, name: '???', texture: null, rarity: r.id, got: false, isNew: false, date: 0, sub: (SLOT_INFO[c.slot] || {}).single || '', category: k, description: MYSTERY_TEXT, how: { kind: 'secret', text: MYSTERY_TEXT }, exclusive: null, visible: false, secret: true });
      continue;
    }
    out.push({
      id: c.id,
      kind: 'cosmetics',
      item: c,
      name: c.name,
      texture: null,
      rarity: r.id,
      got,
      isNew: got && Album.isNew('cosmetics', c.id),
      date: Album.date('cosmetics', c.id),
      sub: (SLOT_INFO[c.slot] || {}).single || '',
      category: k,
      description: c.description || (c.legacy && c.birdId ? 'Un aspecto clásico, de los primeros que hubo en la Tienda.' : ''),
      how: got ? null : howToGet(c),
      exclusive: exclusiveLabel(c),
      visible: true, // los cosméticos no son secretos: se enseñan apagados
    });
  }
  return out;
}

function worldEntries() {
  const sc = scan();
  return ALL_WORLDS.map((w) => {
    const endgame = isEndgameWorld(w.id);
    const known = !endgame || Endgame.isUnlocked();
    const levels = getLevelCount(w.id);
    const done = worldDoneCount(w.id);
    const stars = worldStars(w.id);
    const maxStars = worldMaxStars(w.id);
    const types = [...(sc.worldTypes[w.id] || [])];
    const seen = types.filter(isEnemyDiscovered).length;
    const bosses = sc.worldBosses[w.id] || [];
    const beaten = bosses.filter((b) => bossWon(b)).length;
    const parts = [levels ? done / levels : 0, maxStars ? stars / maxStars : 0];
    if (types.length) parts.push(seen / types.length);
    if (bosses.length) parts.push(beaten / bosses.length);
    const percent = Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
    const complete = isWorldComplete(w.id);
    const rewards = [];
    const wr = WORLD_REWARDS[w.id];
    if (wr) rewards.push({ ...(rewardInfo(wr.cosmetic) || { name: 'Premio de mundo' }), got: WorldRewards.isClaimed(w.id), how: 'Completar el mundo' });
    const piece = MULTIVERSE_COLLECTION.pieces.find((p) => p.worldId === w.id);
    if (piece) rewards.push({ ...(rewardInfo(piece.cosmetic) || { name: piece.name }), how: 'Derrotar a su jefe final' });
    const br = getAlbumReward(`alb_bestiary_w${w.id}`);
    if (br) rewards.push({ ...(rewardInfo(br.reward.cosmetic) || { name: br.name }), how: 'Completar su bestiario' });
    return {
      id: String(w.id),
      kind: 'worlds',
      world: w,
      name: known ? w.name : 'Mundo legendario',
      texture: w.icon || w.bg,
      cover: w.icon || w.bg,
      rarity: endgame ? 'legendary' : w.id >= 7 ? 'epic' : w.id >= 4 ? 'rare' : 'common',
      got: known,
      complete,
      unlocked: isWorldUnlocked(w.id),
      isNew: false,
      date: Album.date('worlds', String(w.id)),
      sub: known ? `Mundo ${w.id} · ${percent} %` : '',
      subOnly: true,
      description: w.description || '',
      motto: (WORLD_EXTRA[w.id] || {}).motto || '',
      tables: w.tables || [],
      levels: { done, total: levels },
      stars: { got: stars, max: maxStars },
      enemies: { got: seen, total: types.length },
      bosses: { got: beaten, total: bosses.length, ids: bosses },
      percent,
      rewards,
      hint: 'Vence al jefe final de la Galaxia Multiplicadora para descubrirlo.',
      endgame,
    };
  });
}

function bossWon(id) {
  if (Album.boss(id).wins > 0) return true;
  const lairs = ((SaveManager.get().endgame || {}).bossLairs) || {};
  if (lairs[id] && lairs[id].wins > 0) return true;
  if (ENDGAME_IDS.includes(id)) return false;
  return Collections.bossEntries().some((e) => e.id === id && e.got);
}

// ---------------------------------------------------------------------------
// Caché por «versión» del guardado (las fichas se recalculan al invalidar)
// ---------------------------------------------------------------------------
let cache = {};
const memo = (key, fn) => (key in cache ? cache[key] : (cache[key] = fn()));

const AlbumCatalog = {
  SECTIONS: ALBUM_SECTIONS,
  C1_BOSS_IDS,

  invalidate() {
    cache = {};
  },

  entries(section, filters) {
    switch (section) {
      case 'birds':
        return memo('birds', birdEntries);
      case 'bestiary':
        return memo('bestiary', enemyEntries);
      case 'bosses':
        return memo('bosses', bossEntries);
      case 'cosmetics':
        return filters ? cosmeticEntries(filters) : memo('cosmetics', () => cosmeticEntries());
      case 'worlds':
        return memo('worlds', worldEntries);
      default:
        return [];
    }
  },

  entry(section, id) {
    return this.entries(section).find((e) => e.id === String(id)) || null;
  },

  math() {
    return memo('math', () => {
      const m = Album.math();
      const sessions = m.days.slice(-14).map((d) => {
        const [, mo, da] = d.day.split('-');
        return { ...d, label: `${Number(da)}/${Number(mo)}`, total: d.c + d.w };
      });
      return { ...m, sessions };
    });
  },

  progress(section) {
    return memo(`p:${section}`, () => {
      if (section === 'math') {
        const m = Album.math();
        return { got: m.mastered.length, total: 11, pct: pct(m.mastered.length, 11) };
      }
      const list = this.entries(section);
      if (section === 'worlds') {
        const got = list.filter((e) => e.complete).length;
        const avg = list.length ? Math.round(list.reduce((n, e) => n + e.percent, 0) / list.length) : 0;
        return { got, total: list.length, pct: avg };
      }
      const got = list.filter((e) => e.got).length;
      return { got, total: list.length, pct: pct(got, list.length) };
    });
  },

  overall() {
    return memo('overall', () => {
      const sections = {};
      let sum = 0;
      for (const s of ALBUM_SECTIONS) {
        sections[s.id] = this.progress(s.id).pct;
        sum += sections[s.id];
      }
      return { pct: Math.floor(sum / ALBUM_SECTIONS.length), sections };
    });
  },

  worldBestiary(w) {
    return [...(scan().worldTypes[Number(w)] || [])];
  },

  // ---- recompensas -----------------------------------------------------------
  goalProgress(def) {
    const g = def.goal || {};
    let cur = 0;
    let total = 0;
    const count = (list) => {
      total = list.length;
      cur = list.filter((e) => e.got).length;
    };
    switch (g.kind) {
      case 'birds':
        count(this.entries('birds'));
        break;
      case 'bestiary':
        count(this.entries('bestiary'));
        break;
      case 'bestiaryWorld': {
        const types = this.worldBestiary(g.world);
        total = types.length;
        cur = types.filter(isEnemyDiscovered).length;
        break;
      }
      case 'bestiaryElite':
        count(this.entries('bestiary').filter((e) => e.elite));
        break;
      case 'bosses':
        count(this.entries('bosses'));
        break;
      case 'bossGroup': {
        const ids = g.group === 'c1' ? C1_BOSS_IDS : g.group === 'final' ? FINAL_BOSS_IDS : LAIR_BOSS_IDS;
        count(this.entries('bosses').filter((e) => ids.includes(e.id)));
        break;
      }
      case 'cosmetics':
        count(this.entries('cosmetics'));
        break;
      case 'worlds': {
        const list = this.entries('worlds');
        total = list.length;
        cur = list.filter((e) => e.complete).length;
        break;
      }
      case 'math':
        total = 11;
        cur = Album.math().mastered.length;
        break;
      case 'album':
        total = 100;
        cur = this.overall().pct;
        break;
      default:
        break;
    }
    const target = g.pct ? g.pct : g.n ? Math.min(g.n, total || g.n) : total;
    return { cur: Math.min(cur, target), target, frac: target ? Math.min(1, cur / target) : 0, done: target > 0 && cur >= target };
  },

  /** Lo que da una recompensa, como elementos de ventana de premio (ui/shop/RewardModal) */
  rewardItems(reward = {}) {
    const items = [];
    if (reward.cosmetic && getCosmetic(reward.cosmetic)) items.push({ kind: 'cosmetic', id: reward.cosmetic });
    if (reward.chest) {
      const t = Chests.TIER_INFO[reward.chest] || Chests.TIER_INFO.wood;
      items.push({ icon: `${t.texture}_closed`, text: t.name, color: t.color, chest: reward.chest });
    }
    if (reward.gems) items.push({ kind: 'gems', n: reward.gems });
    if (reward.coins) items.push({ kind: 'coins', n: reward.coins });
    return items;
  },

  rewards(section = null) {
    const list = memo('rewards', () => {
      const out = [];
      const open = Endgame.isUnlocked();
      for (const def of ALBUM_REWARDS) {
        if (def.endgame && !open) continue; // sin spoilers: aparecen al abrir el Endgame
        const p = this.goalProgress(def);
        const reward = def.collection && !def.reward.chest ? { ...def.reward, chest: 'gold' } : def.reward;
        out.push({ ...def, reward, source: 'album', ...p, claimed: Album.isClaimed(def.id), items: this.rewardItems(reward) });
      }
      // recompensas de colección de la 2.0/3.0 (siguen siendo las mismas: progression/Collections.js)
      const map = { birds: 'birds', enemies: 'bestiary', bosses: 'bosses', cosmetics: 'cosmetics', worlds: 'worlds', secrets: 'diary', discoveries: 'diary' };
      for (const def of COLLECTION_REWARDS) {
        const p = Collections.goalProgress(def);
        out.push({ ...def, section: map[def.tab] || 'diary', source: 'classic', cur: p.cur, target: p.target, frac: p.target ? Math.min(1, p.cur / p.target) : 0, done: p.done, claimed: p.claimed, items: this.rewardItems({ ...def.reward, chest: 'gold' }) });
      }
      return out;
    });
    return section ? list.filter((r) => r.section === section) : list;
  },

  claimable(section = null) {
    return this.rewards(section).filter((r) => r.done && !r.claimed).length;
  },

  /**
   * Reclama una recompensa (del álbum 4.0 o de la colección clásica). Aplica el premio de verdad (cosmético, cofre,
   * monedas, gemas) y guarda. @returns {{title, subtitle, items}} | null
   */
  claimReward(id) {
    const r = this.rewards().find((x) => x.id === id);
    if (!r || !r.done || r.claimed) return null;
    let grant = null;
    if (r.source === 'classic') {
      const g = Collections.claim(id); // emite 'collection:claimed' → cofre de oro (progression/index.js)
      if (!g) return null;
      Chests.grantOnce(`collection:${id}`, 'gold', 'collection'); // por si los oyentes aún no estaban montados (no duplica)
      const t = Chests.TIER_INFO.gold;
      grant = { title: g.title, subtitle: g.subtitle, items: [...g.items, { icon: `${t.texture}_closed`, text: t.name, color: t.color }] };
    } else {
      if (!Album.claim(id, { silent: !r.collection })) return null;
      const res = WorldRewards.applyReward(r.reward);
      const items = [...res.items];
      if (r.reward.chest) {
        // colección completa: el cofre de oro es el de «completar una colección» (misma clave que usa progression/index.js)
        if (r.collection && r.reward.chest === 'gold') Chests.grantOnce(`collection:${id}`, 'gold', 'collection');
        else Chests.grantOnce(`album:${id}`, r.reward.chest, 'collection');
        const t = Chests.TIER_INFO[r.reward.chest] || Chests.TIER_INFO.wood;
        items.splice(res.cosmetic ? 1 : 0, 0, { icon: `${t.texture}_closed`, text: t.name, color: t.color });
      }
      SaveManager.save();
      grant = { title: r.collection ? '¡Colección completada!' : '¡Recompensa del álbum!', subtitle: `«${r.name}»: ${r.text}${res.duplicate ? '. Ya tenías el cosmético: ¡monedas extra!' : ''}`, items };
      EventBus.emit('album:reward', { id, reward: r.reward, items });
    }
    this.invalidate();
    return grant;
  },

  /** Resumen para QA */
  state() {
    const sections = {};
    for (const s of ALBUM_SECTIONS) sections[s.id] = this.progress(s.id);
    return { overall: this.overall().pct, sections, claimable: this.claimable(), rewards: this.rewards().map((r) => ({ id: r.id, cur: r.cur, target: r.target, done: r.done, claimed: r.claimed })) };
  },
};

EventBus.on('qa:ready', (MB) => {
  Object.assign(MB, {
    AlbumCatalog,
    /** Estado del álbum 4.0: porcentajes por sección, global y recompensas */
    albumState: () => {
      AlbumCatalog.invalidate();
      return AlbumCatalog.state();
    },
    albumEntries: (section, filters) => {
      AlbumCatalog.invalidate();
      // auditoría 4.0: la sección matemática no tiene tarjetas sino tablas (antes este gancho lanzaba una excepción)
      if (section === 'math') return ((AlbumCatalog.math() || {}).tables || []).map((t) => ({ id: `table_${t.table ?? t.n ?? t.id}`, name: `Tabla del ${t.table ?? t.n ?? t.id}`, got: !!(t.mastered ?? t.done), pct: t.pct ?? t.accuracy ?? null }));
      return (AlbumCatalog.entries(section, filters) || []).map((e) => ({ id: e.id, name: e.name, got: e.got, rarity: e.rarity, kills: e.kills, wins: e.wins }));
    },
    claimAlbumReward: (id) => {
      AlbumCatalog.invalidate();
      const g = AlbumCatalog.claimReward(id);
      return g ? { title: g.title, items: g.items.map((i) => i.id || i.text || `${i.kind}:${i.n}`) } : null;
    },
  });
});

export default AlbumCatalog;
export { AlbumCatalog, isEnemyDiscovered };

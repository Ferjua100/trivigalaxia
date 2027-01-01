// Pantalla Perfil: tarjeta de jugador, estadísticas, historial de batallas, carta favorita y accesos.
import { h, clear, imgWithFallback } from '../dom.js';
import { RARITIES, fmt } from '../../core/util.js';
import { renderCard, openCardDetail, equippedCardFrame } from '../components/cardView.js';
import { sfx, renderProfileCard, cosmeticVisual } from './cosmeticArt.js';
import { openCosmeticDetail } from './customize.js';

export const NAME_MAX = 14;
const BAD_PREFIX = ['tont', 'idiot', 'imbecil', 'estupid', 'gilipoll', 'mierd', 'puta', 'puto', 'putit', 'jode', 'jodid', 'polla', 'cabron', 'capull', 'zorra', 'maric', 'subnormal', 'mongol', 'retrasad', 'cagon', 'cagar', 'mamon', 'pring', 'hostia', 'fuck', 'shit', 'bitch', 'nazi'];
const BAD_EXACT = ['cono', 'culo', 'caca', 'pedo', 'pene', 'teta', 'tetas', 'feo', 'fea', 'ass', 'sex', 'sexo', 'bobo', 'boba', 'burro', 'burra'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Valida el nombre del jugador → { ok, value, error } (máx. 14, sin símbolos raros ni palabrotas). */
export function validateName(raw) {
  const value = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (value.length < 2) return { ok: false, value, error: 'El nombre necesita al menos 2 letras.' };
  if (value.length > NAME_MAX) return { ok: false, value, error: `Máximo ${NAME_MAX} letras.` };
  if (!/^[\p{L}\p{N} ._-]+$/u.test(value)) return { ok: false, value, error: 'Usa solo letras, números y espacios.' };
  if (!/\p{L}/u.test(value)) return { ok: false, value, error: 'El nombre debe tener alguna letra.' };
  const n = norm(value);
  const tokens = n.split(/[^a-zñ]+/).filter(Boolean);
  const leet = n.replace(/[013457@$]/g, (c) => LEET[c] || c).replace(/[^a-zñ]/g, '');
  const bad = tokens.some((t) => BAD_EXACT.includes(t) || BAD_PREFIX.some((p) => t.startsWith(p))) || BAD_PREFIX.some((p) => leet.startsWith(p)) || BAD_EXACT.includes(leet);
  if (bad) return { ok: false, value, error: 'Ese nombre no está permitido. ¡Elige uno simpático!' };
  return { ok: true, value, error: null };
}

export function formatPlayTime(sec = 0) {
  const m = Math.floor(sec / 60); const hrs = Math.floor(m / 60);
  return hrs > 0 ? `${hrs} h ${m % 60} min` : `${m} min`;
}

function relDate(t) {
  if (!t) return '';
  const d = new Date(t); const today = new Date();
  const hm = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days === 0) return `Hoy ${hm}`;
  if (days === 1) return `Ayer ${hm}`;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

let rootEl = null;
let mountedCtx = null;
let offs = [];

// ---------------------------------------------------------------- Personalizar el perfil (vista previa en vivo)

const STYLE_TYPES = [
  { type: 'avatar', label: 'Avatar', icon: '🙂' }, { type: 'profileFrame', label: 'Marco', icon: '🖼️' },
  { type: 'profileBackground', label: 'Fondo', icon: '🌄' }, { type: 'title', label: 'Título', icon: '🎖️' },
];
const style = { tab: 'avatar', draft: {} };

function equippedStyle(ctx) { return Object.fromEntries(STYLE_TYPES.map(({ type }) => [type, ctx.cosmetics.equipped(type)])); }
function draftDiffers(ctx) { const eq = equippedStyle(ctx); return STYLE_TYPES.some(({ type }) => style.draft[type] && style.draft[type] !== eq[type]); }

/** Sección «Tu estilo»: avatar + marco + fondo + título con vista previa en vivo antes de guardar. */
function styleSection(ctx) {
  const cos = ctx.cosmetics;
  const eq = equippedStyle(ctx);
  const cur = { ...eq, ...style.draft };
  const previewHost = h('div.pst-preview');
  const paint = () => { clear(previewHost).appendChild(renderProfileCard(ctx, { override: { ...eq, ...style.draft }, compact: true })); };
  paint();
  const owned = cos.list(style.tab).filter((e) => e.owned);
  const lockedN = cos.list(style.tab).length - owned.length;
  const changed = draftDiffers(ctx);
  const rerender = () => render(ctx);
  const row = h('div.pst-row.hscroll', { role: 'listbox', 'aria-label': `Elige ${style.tab}` }, owned.map((e) => {
    const sel = cur[style.tab] === e.id;
    return h(`button.pst-item.t-${style.tab}.r-${e.rarity}${sel ? '.is-sel' : ''}${e.isNew ? '.is-new' : ''}`, { 'aria-selected': sel ? 'true' : 'false', title: e.name,
      onclick: () => { sfx(ctx, 'tap'); if (e.isNew) cos.markSeen(e.id); style.draft[style.tab] = e.id; rerender(); } },
    h('div.pst-item-vis', {}, cosmeticVisual(e.def, { size: 's', ctx })), h('span.pst-item-name', {}, e.name), e.isNew ? h('span.col-new', {}, '¡Nuevo!') : null);
  }), lockedN ? h('button.pst-item.pst-more', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('customize', { tab: style.tab }); } },
    h('div.pst-item-vis', {}, h('span', {}, '🔒')), h('span.pst-item-name', {}, `${lockedN} por conseguir`)) : null);
  const randomize = () => {
    sfx(ctx, 'tap');
    for (const { type } of STYLE_TYPES) { const l = cos.list(type).filter((e) => e.owned); if (l.length) style.draft[type] = l[Math.floor(Math.random() * l.length)].id; }
    rerender();
  };
  const save = () => {
    for (const { type } of STYLE_TYPES) if (style.draft[type] && style.draft[type] !== eq[type]) cos.equip(style.draft[type]);
    style.draft = {};
    sfx(ctx, 'unlock');
    ctx.ui.toast.show('¡Nuevo estilo guardado!', { icon: '🎨', type: 'success' });
    rerender();
  };
  return h('section.prof-section.pst', { dataset: { section: 'style' } },
    h('h2.prof-sec-title', {}, '🎨 Tu estilo'),
    h('div.pst-body', {},
      h('div.pst-left', {}, previewHost,
        h('div.pst-btns', {},
          changed ? h('button.btn.btn-green.pst-save', { onclick: save }, '✔ Usar este estilo') : null,
          changed ? h('button.btn.btn-ghost.btn-small', { onclick: () => { sfx(ctx, 'tap'); style.draft = {}; rerender(); } }, '↩ Deshacer') : null,
          h('button.btn.btn-blue.btn-small', { onclick: randomize }, '🎲 Sorpréndeme'))),
      h('div.pst-right', {},
        h('div.pst-tabs', { role: 'tablist' }, STYLE_TYPES.map((t) => {
          const d = ctx.content.cosmeticsById?.[cur[t.type]];
          return h(`button.pst-tab${style.tab === t.type ? '.is-active' : ''}`, { role: 'tab', 'aria-selected': style.tab === t.type ? 'true' : 'false', onclick: () => { sfx(ctx, 'tap'); style.tab = t.type; rerender(); } },
            h('span.pst-tab-i', {}, t.icon), h('span.pst-tab-l', {}, t.label), h('small.pst-tab-v', {}, d?.name || '—'),
            style.draft[t.type] && style.draft[t.type] !== eq[t.type] ? h('span.pst-tab-dot', { title: 'Sin guardar' }) : null);
        })),
        row,
        h('div.pst-foot', {},
          h('span.dim', {}, changed ? '👀 Vista previa: pulsa «Usar este estilo» (si sales, se guarda solo; «Deshacer» lo quita).' : 'Toca un objeto para verlo en tu tarjeta.'),
          cur[style.tab] ? h('button.btn.btn-small.btn-ghost', { onclick: () => { sfx(ctx, 'click'); openCosmeticDetail(ctx, cur[style.tab], { onChange: rerender }); } }, '🔍 Ver ficha') : null,
          h('button.btn.btn-small.btn-blue', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('customize', { tab: style.tab }); } }, '🎨 Colección')))));
}

function favoriteCard(ctx) {
  const s = ctx.store.get();
  const counts = {};
  for (const b of s.battleHistory || []) if (!b.draft) for (const id of b.cardsPlayed || []) counts[id] = (counts[id] || 0) + 1;
  const ids = Object.keys(s.cards || {});
  const scored = ids.map((id) => ({ id, def: ctx.content.cardsById?.[id], uses: counts[id] || 0, level: s.cards[id]?.level || 1 })).filter((x) => x.def);
  const deck = new Set(ctx.decks?.getActive?.() || []);
  scored.sort((a, b) => b.uses - a.uses || (deck.has(b.id) - deck.has(a.id)) || b.level - a.level || RARITIES.indexOf(b.def.rarity) - RARITIES.indexOf(a.def.rarity));
  return scored[0] || null;
}

/** Tropa de torre elegida + nivel de las torres (lleva a su pantalla). */
function towerBadge(ctx, go) {
  const tt = ctx.towerTroops;
  const t = tt?.def?.(tt.selected());
  if (!t) return null;
  return h('div.prof-badge.is-tower', { onclick: go('towerTroops'), role: 'button', dataset: { nav: 'towerTroops' } },
    imgWithFallback(t.art, { emoji: t.emoji || '🏹', color: t.color || '#43a047', className: 'prof-tower-img', alt: '' }),
    h('div.prof-tower-text', {}, h('small', {}, `Tropa de torre · 🏰 Torres nivel ${tt.towerLevel()}`), h('b', {}, t.name)));
}

function collectionPct(ctx) {
  try { const st = ctx.cosmetics.stats(); return h('small.prof-link-sub', {}, `${st.pct} %${st.newCount ? ` · ✨${st.newCount}` : ''}`); } catch { return null; }
}


/**
 * Liga Online (Competitivo Online, SOLO contra compañeros de clase): ficha propia, separada del Competitivo contra la IA.
 * Solo sale cuando ya se ha jugado alguna partida de liga. → [] | [[icono, etiqueta, valor, tipo]]
 */
export function leagueStat(ctx) {
  try {
    const L = ctx.onlineLeague;
    const t = L?.state?.()?.lifetime;
    if (!t || !(t.battles > 0)) return [];
    const cfg = L.config();
    const best = cfg.leagues[Math.min(Number(t.bestLeague) || 0, cfg.leagues.length - 1)] || cfg.leagues[0];
    return [['👥', 'Liga Online (contra compañeros)', `${fmt(t.wins || 0)} de ${fmt(t.battles)} · ${best.name}`, 'win']];
  } catch { return []; }
}

/**
 * 2 vs 2 online (design/two_v_two §10): copas 2 vs 2 con su récord y victorias/derrotas, aparte de todo lo demás.
 * Solo sale cuando ya se ha jugado alguna partida 2 vs 2. → [] | [[icono, etiqueta, valor, tipo], …]
 */
export function duoStat(ctx) {
  try {
    const D = ctx.duo;
    if (!D?.enabled?.() || !D.hasGames()) return [];
    const st = D.state()?.stats || {};
    const games = (st.wins || 0) + (st.losses || 0) + (st.draws || 0);
    return [['👫', `Copas 2 vs 2 (récord ${fmt(D.best())})`, fmt(D.trophies()), ''], ['👫', 'Victorias en 2 vs 2', `${fmt(st.wins || 0)} de ${fmt(games)}`, 'win']];
  } catch { return []; }
}

function render(ctx) {
  const root = rootEl; if (!root) return;
  const scroll = root.scrollTop;
  clear(root);
  const s = ctx.store.get();
  const st = s.stats || {};
  const ms = ctx.math?.getStats?.() || { totals: { correct: s.math?.totals?.correct || 0 }, accuracy: 0 };
  const battles = st.battles || (st.wins || 0) + (st.losses || 0) + (st.draws || 0);
  const winPct = battles ? Math.round(((st.wins || 0) / battles) * 100) : 0;
  const trophies = ctx.arenas?.trophies?.() ?? s.trophies ?? 0;
  const arena = ctx.arenas?.current?.() || ctx.content.arenas?.[0];
  const stats = [
    ['🏆', 'Victorias', fmt(st.wins || 0), 'win'], ['💔', 'Derrotas', fmt(st.losses || 0), 'lose'], ['📈', '% victorias', `${winPct} %`, ''],
    ['👑', 'Coronas', fmt(st.crowns || 0), ''], ['🏰', 'Torres destruidas', fmt(st.towersDestroyed || 0), ''], ['🐲', 'Jefes derrotados', fmt((st.bossesDefeated || []).length), ''],
    ['🧗', 'Victorias en la Subida', fmt(st.ladderWins || 0), 'win'], ['🥇', 'Récord de trofeos', fmt(Math.max(st.highestTrophies || 0, s.arenas?.bestTrophies || 0, trophies)), ''],
    ['🌊', 'Mejor oleada', fmt(st.survivalBestWave || 0), ''], ['🎁', 'Cofres abiertos', fmt(st.chestsOpened || 0), ''], ['⬆️', 'Cartas mejoradas', fmt(st.cardsUpgraded || 0), ''],
    ...((st.draftBattles || 0) > 0 ? [['🃏', 'Victorias en Elección', `${fmt(st.draftWins || 0)} de ${fmt(st.draftBattles || 0)}`, 'win']] : []),
    ...leagueStat(ctx),
    ...duoStat(ctx),
    ['⏱️', 'Tiempo de juego', formatPlayTime(st.playTimeSec || 0), ''], ['✖️', 'Multiplicaciones correctas', fmt(ms.totals?.correct || 0), 'math'], ['🎯', 'Precisión', `${Math.round((ms.accuracy || 0) * 100)} %`, 'math'],
  ];
  const history = [...(s.battleHistory || [])].sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 10);
  const fav = favoriteCard(ctx);
  const RESULT = { win: ['Victoria', '🏆'], lose: ['Derrota', '💔'], draw: ['Empate', '🤝'] };
  const go = (id) => () => { sfx(ctx, 'click'); ctx.router.go(id); };

  root.appendChild(h('div.eco-page.prof-page', {},
    h('div.eco-head', {}, h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🛡️'), 'Mi perfil')),
    h('div.prof-top', {},
      h('div.prof-card-col', {},
        renderProfileCard(ctx),
        h('div.prof-badges', {},
          h('div.prof-badge.is-trophy', {}, h('span.i', {}, '🏆'), h('b', {}, fmt(trophies)), h('small', {}, 'Trofeos')),
          h('div.prof-badge.is-arena', { onclick: go('arenas'), role: 'button' },
            imgWithFallback(arena?.banner, { emoji: '🏟️', color: arena?.theme?.primary || '#4caf50', className: 'prof-arena-img' }),
            h('div.prof-arena-text', {}, h('small', {}, `Arena ${arena?.order || 1}`), h('b', {}, arena?.name || '—'))),
          towerBadge(ctx, go))),
      h('div.prof-links', {},
        h('button.prof-link.is-customize', { onclick: go('customize') }, h('span.i', {}, '🎨'), h('span', {}, 'Colección'), collectionPct(ctx)),
        h('button.prof-link.is-road', { onclick: go('trophyRoad') }, h('span.i', {}, '🛤️'), h('span', {}, 'Camino de trofeos')),
        h('button.prof-link.is-ach', { onclick: go('achievements') }, h('span.i', {}, '🏅'), h('span', {}, 'Logros')),
        h('button.prof-link.is-math', { onclick: go('mathStats') }, h('span.i', {}, '📊'), h('span', {}, 'Estadísticas matemáticas')),
        h('button.prof-link.is-settings', { onclick: go('settings') }, h('span.i', {}, '⚙️'), h('span', {}, 'Ajustes')))),
    styleSection(ctx),
    h('section.prof-section', {},
      h('h2.prof-sec-title', {}, '📋 Estadísticas'),
      h('div.prof-stats', {}, stats.map(([icon, label, value, kind], i) => h(`div.prof-stat${kind ? `.is-${kind}` : ''}`, { style: { animationDelay: `${i * 35}ms` } },
        h('span.prof-stat-icon', {}, icon), h('b.prof-stat-val', {}, value), h('small.prof-stat-label', {}, label))))),
    h('div.prof-bottom', {},
      h('section.prof-section.prof-fav', {},
        h('h2.prof-sec-title', {}, '💖 Carta favorita'),
        fav ? h('div.prof-fav-card', {}, h('div.prof-fav-rays'), renderCard(fav.def, { size: 'm', level: fav.level, frame: equippedCardFrame(ctx), onClick: () => { sfx(ctx, 'click'); openCardDetail(ctx, fav.def.id); } }),
          h('div.prof-fav-text', {}, fav.uses ? `¡La has jugado ${fav.uses} ${fav.uses === 1 ? 'vez' : 'veces'}!` : `Nivel ${fav.level}`)) : h('p.dim', {}, 'Aún no tienes cartas.')),
      h('section.prof-section.prof-history', {},
        h('h2.prof-sec-title', {}, '⚔️ Últimas batallas'),
        history.length ? h('div.prof-hist-list', {}, history.map((b) => {
          const [label, icon] = RESULT[b.result] || ['Partida', '⚔️'];
          const mode = ctx.content.modesById?.[b.modeId];
          const ar = ctx.content.arenasById?.[b.arenaId];
          return h(`div.prof-hist.is-${b.result || 'draw'}`, {},
            h('span.prof-hist-res', {}, icon),
            h('div.prof-hist-main', {}, h('b', {}, label), h('small', {}, b.draft ? h('span.chip.prof-hist-draft', {}, '🃏 Elección') : null, b.draft ? ' ' : null, `${mode?.icon || '⚔️'} ${mode?.name || b.modeId || 'Batalla'} · ${ar?.name || ''}`)),
            b.wave != null ? h('div.prof-hist-crowns', {}, h('span', {}, `🌊 Oleada ${b.wave}`))
              : b.crowns != null ? h('div.prof-hist-crowns', {}, h('span', {}, `👑 ${b.crowns}`), h('span.vs', {}, '–'), h('span', {}, `${b.enemyCrowns ?? 0}`)) : null,
            h('small.prof-hist-date', {}, relDate(b.t)));
        })) : h('div.prof-hist-empty', {}, h('span', {}, '⚔️'), h('p', {}, '¡Aún no has jugado ninguna batalla!'),
          h('button.btn.btn-primary', { onclick: go('play') }, '¡A jugar!'))))));
  root.scrollTop = scroll;
}

export default {
  id: 'profile', title: 'Perfil', showTopBar: true, showNav: true,
  mount(root, params, ctx) {
    rootEl = root;
    mountedCtx = ctx;
    style.draft = {};
    render(ctx);
    if (params?.section) requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector(`[data-section="${params.section}"]`)?.scrollIntoView({ block: 'start' })));
    offs = [ctx.bus.on('cosmetic:equipped', () => render(ctx)), ctx.bus.on('player:levelUp', () => render(ctx))];
  },
  unmount() {
    // Salir con una vista previa sin guardar la guarda (como en la Colección, que equipa al tocar): nada se pierde en silencio.
    const ctx = mountedCtx;
    offs.forEach((f) => f?.()); offs = []; rootEl = null;
    try {
      if (ctx && draftDiffers(ctx)) {
        const eq = equippedStyle(ctx);
        for (const { type } of STYLE_TYPES) if (style.draft[type] && style.draft[type] !== eq[type]) ctx.cosmetics.equip(style.draft[type]);
        ctx.ui.toast.show('¡Tu estilo nuevo se ha guardado!', { icon: '🎨', type: 'success' });
      }
    } catch (e) { console.warn('[profile] estilo', e); }
    style.draft = {};
    mountedCtx = null;
  },
};

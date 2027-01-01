// TriviGalaxia — PERFIL · #/perfil (el tuyo) y #/perfil/:username (el de otro jugador)
//
// Tarjeta de jugador (avatar con marco, título, nivel, liga, días que ha venido, estrellas de Campaña, planetas), mejores marcas
// y logros destacados. Todo sale de `GET /api/profile/:username` (docs/API.md §15); en tu propio perfil la barra de
// XP sale de `store.me`. Seguro por diseño: sin texto libre y sin datos personales.
// Rango (docs/NIVELES.md): en tu perfil, la insignia con tu nivel, la barra y el siguiente premio llevan al Camino de
// niveles; en el de otro jugador, su insignia va sobre el avatar y su rango junto al título.
//
//   .perfil                        rejilla de 2 columnas (≥ 1100 px) → 1 columna
//     .perfil__main   Stage (tarjeta de jugador) · accesos (solo en tu perfil)
//     .perfil__side   Panel «Mejores marcas» · Panel «Logros destacados»

import { h, useCss, fx, fmtNumber, countUp, plural } from '/js/core/dom.js';
import {
  ScreenHeader, Stage, Panel, Card, Button, LinkButton, XpBar, StatTile, Chip, EmptyState, Skeleton, SkeletonRows,
  LeagueBadge, Badge, confirmDialog, tooltip, levelBadgeSvg,
} from '/js/ui/index.js';
import { badgeEl, icon, createGuide, guideEl, planetEl, PLANET_STYLES } from '/js/art/index.js';
import { control } from '/js/core/control.js';
import { crosswordTiles } from './perfil/crucigramas.js';
import { classicTiles } from './perfil/clasicos.js';
import { birdsTiles } from './perfil/birds.js';
import { BIRDS_NAME, PAQUETE } from '/shared/birds/contrato.js';
import { findItem } from '/shared/catalog.js';
import {
  titleName, leagueName, monthLabel, playerAvatar, achievementIcon, achievementTier, achievementIconsReady, failState, friendActions, onlineChip,
} from '/js/views/perfil/social.js';

const lower = (s) => String(s ?? '').toLocaleLowerCase('es');
// Piezas del Camino de niveles, con red de seguridad: una pestaña abierta con la versión anterior sigue sin ellas.
const caminoReady = import('/js/views/niveles/comun.js').catch(() => null);
const vitrinaReady = import('/js/views/perfil/vitrina.js').catch((e) => { console.warn('[perfil] vitrina', e); return null; });   // sin ella, el perfil sale igual

/** Planeta decorativo «natal» de cada jugador: colores de su avatar y textura fija según su apodo. */
function homePlanet(p) {
  const colors = findItem('avatar', p.equipped?.avatar)?.colors ?? ['#7CF5C4', '#2EC4A6', '#FFE66D'];
  let n = 0;
  for (const ch of lower(p.username)) n = (n * 31 + ch.codePointAt(0)) >>> 0;
  return { id: `jugador-${lower(p.username)}`, colors, style: PLANET_STYLES[n % PLANET_STYLES.length] };
}

/**
 * El apodo va siempre en una sola línea: si no cabe, la letra se encoge hasta que quepa (con un mínimo; por debajo,
 * puntos suspensivos). Se recalcula cuando cambia el ancho (giro, ventana, letra grande) y cuando llega la fuente.
 */
function fitToWidth(el, signal) {
  let lastW = -1, raf = 0;
  const fit = () => {
    raf = 0;
    if (!el.isConnected) return;
    el.style.fontSize = '';
    const avail = el.clientWidth;
    lastW = avail;
    if (!avail || el.scrollWidth <= avail) return;
    const min = parseFloat(getComputedStyle(document.documentElement).fontSize);
    let fs = Math.max(min, Math.floor((parseFloat(getComputedStyle(el).fontSize) * avail) / el.scrollWidth));
    el.style.fontSize = `${fs}px`;
    // el ancho no es del todo proporcional (redondeos, interletra): se afina de píxel en píxel
    for (let i = 0; i < 4 && fs > min && el.scrollWidth > avail; i++) el.style.fontSize = `${(fs = Math.max(min, fs - 1))}px`;
  };
  // se mide en el fotograma siguiente: cambiar la letra dentro del aviso del observador lo haría saltar en bucle
  const ro = new ResizeObserver((entries) => {
    if (raf || Math.round(entries[0].contentRect.width) === lastW) return;
    raf = requestAnimationFrame(fit);
  });
  ro.observe(el);
  document.fonts?.ready.then(() => { if (!signal?.aborted) fit(); });
  signal?.addEventListener('abort', () => { ro.disconnect(); cancelAnimationFrame(raf); }, { once: true });
  return el;
}

const ACCESOS = [
  { id: 'coleccion', label: 'Colección', sub: 'Avatares, marcos y temas', icon: 'mochila', to: '/coleccion' },
  { id: 'guias', label: 'Guías', sub: 'Quién te acompaña', to: '/guias' },
  { id: 'logros', label: 'Logros', sub: 'Tus insignias', icon: 'logros', to: '/logros' },
  { id: 'estadisticas', label: 'Estadísticas', sub: 'Cómo vas aprendiendo', icon: 'cerebro', to: '/estadisticas' },
  { id: 'amigos', label: 'Amigos', sub: 'Tu pandilla espacial', icon: 'amigos', to: '/amigos' },
  { id: 'ajustes', label: 'Ajustes', sub: 'Sonido y accesibilidad', icon: 'ajustes', to: '/ajustes' },
];

export default async function view(ctx) {
  await useCss('/css/views/perfil.css');
  const [Camino, Vitrina] = await Promise.all([caminoReady, vitrinaReady]);
  const me = ctx.session.me;
  const username = ctx.params.username || me.username;
  let own = lower(username) === lower(me.username);
  const amistad = friendActions(ctx);
  let lumi = null;
  ctx.onCleanup(() => lumi?.destroy());

  const head = own ? null : ScreenHeader({ title: 'Perfil', icon: 'perfil', back: '/amigos' });
  const body = h('div.perfil__body');
  const el = h('section.view--wide.perfil', head, body);
  ctx.setTitle(own ? 'Mi perfil' : `Perfil de ${username}`);
  ctx.keys({ Escape: () => { if (!own) ctx.back('/amigos'); } });

  function skeleton() {
    return h('div.perfil__grid', { aria: { busy: 'true', label: 'Cargando perfil' }, role: 'status' },
      h('div.perfil__main', Skeleton({ variant: 'card', height: '19rem' }), Skeleton({ variant: 'card', height: '5.5rem' })),
      h('div.perfil__side', Panel({ pad: 'sm' }, SkeletonRows({ rows: 3 })), Panel({ pad: 'sm' }, SkeletonRows({ rows: 2 }))));
  }

  async function load() {
    body.replaceChildren(skeleton());
    let profile;
    try {
      [{ profile }] = await Promise.all([ctx.api.get(`/profile/${encodeURIComponent(username)}`, { signal: ctx.signal }), achievementIconsReady]);
    } catch (e) {
      if (e.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      if (ctx.api.is(e, 'not_found') || ctx.api.is(e, 'validation')) { body.replaceChildren(notFound()); return; }
      body.replaceChildren(failState(ctx, e, load));
      return;
    }
    if (profile.relation === 'self') own = true;
    ctx.setTitle(own ? 'Mi perfil' : `Perfil de ${profile.username}`);
    paint(profile);
  }

  function notFound() {
    return EmptyState({
      kind: 'resultados', size: 190,
      title: 'No encontramos a ese jugador',
      text: `No hay nadie que se llame «${username}». ¿Está bien escrito el apodo?`,
      action: h('div.row.row--center.row--wrap',
        Button({ label: 'Buscar amigos', icon: 'buscar', onClick: () => ctx.navigate('/amigos') }),
        Button({ label: 'Mi perfil', variant: 'secondary', icon: 'perfil', onClick: () => ctx.navigate('/perfil') })),
    });
  }

  /* ---------- tarjeta de jugador ---------- */
  function hero(p) {
    // en tu perfil el nivel ya lo enseña la barra de XP; en el de otro jugador, una insignia sobre el avatar
    const theirs = own ? null : Camino?.profileRank(p.level) ?? null;        // rango de otro jugador (el tuyo va en la barra)
    const medal = theirs?.badge() ?? null;
    const avatar = h('div.perfil-card__avatar', playerAvatar(p, null, { animated: true, title: `Avatar de ${p.username}` }),
      own ? null : medal
        ? h('span.perfil-card__level', { title: `Nivel ${p.level} · ${theirs.rank.name}`, role: 'img', aria: { label: `Nivel ${p.level}, rango ${theirs.rank.name}` } }, medal)
        : h('span.perfil-card__level', { title: `Nivel ${p.level}`, role: 'img', aria: { label: `Nivel ${p.level}` } }, levelBadgeSvg(), h('span', String(p.level))));
    const chips = h('div.perfil-card__chips',
      Chip({ icon: 'corona', label: titleName(p.equipped?.title), variant: 'accent' }),
      theirs ? Chip({ icon: theirs.icon() ?? 'estrella', label: theirs.text }) : null,
      own ? null : onlineChip(p.online, 'perfil-presence'));
    const since = monthLabel(p.memberSince);
    // mes de alta, número de amigos, días que ha venido y marcas solo llegan entre amigos (el servidor manda null a los demás)
    const meta = h('p.perfil-card__meta',
      since ? h('span', icon('aventura', { size: 18 }), ` Explorando desde ${since}`) : null,
      p.friends != null ? h('span', icon('amigos', { size: 18 }), ` ${plural(p.friends, 'amigo', 'amigos')}`) : null);

    const nivel = !own ? null
      : Camino ? Camino.ProfileLevel(ctx, { back: '/perfil' })
        : XpBar({ level: me.level, xpInLevel: me.xpInLevel, xpToNext: me.xpToNext, size: 'md' });

    const league = h('div.perfil-card__league',
      LeagueBadge({ league: p.league, trophies: p.trophies, size: '4.6rem', showName: true, animated: true }),
      (p.bestTrophies ?? 0) > (p.trophies ?? 0) ? h('span.perfil-card__best', `Récord: ${fmtNumber(p.bestTrophies)} · ${leagueName(p.bestLeague)}`) : null);

    const dias = p.streak ? bigStat({ icon: 'calendario', value: p.streak.current ?? 0, label: (p.streak.current ?? 0) === 1 ? 'día' : 'días', sub: own ? 'que has venido' : 'que ha venido', tone: 'days' }) : null;
    const estrellas = bigStat({ icon: 'estrella', value: p.stars ?? 0, label: (p.stars ?? 0) === 1 ? 'estrella' : 'estrellas', sub: 'de Campaña', tone: 'star' });
    const planetas = bigStat({ icon: 'planeta', value: p.packsOwned ?? 0, label: (p.packsOwned ?? 0) === 1 ? 'planeta' : 'planetas', sub: `de ${fmtNumber(p.packsTotal ?? 0)} que existen`, tone: 'info' });

    const actions = h('div.perfil-card__actions', { role: 'group', aria: { label: 'Acciones' } });
    paintActions(actions, p);

    const stage = Stage({
      class: 'perfil-card', tone: 'aurora', aria: { label: `Tarjeta de ${p.username}` },
      backdrop: [h('span.perfil-card__planet', planetEl(homePlanet(p), { size: null, animated: true }))],
    },
      h('div.perfil-card__id',
        avatar,
        h('div.perfil-card__who',
          fitToWidth(h('h1.perfil-card__name', { class: { 'is-long': p.username.length > 11 }, attrs: own ? {} : { 'data-autofocus': '', tabindex: '-1' } }, p.username), ctx.signal),
          chips, nivel, meta)),
      h('div.perfil-card__stats', { class: { 'perfil-card__stats--3': !dias } }, league, dias, estrellas, planetas),
      actions);
    stage._counts = [dias, estrellas, planetas].filter(Boolean);
    return stage;
  }

  function bigStat({ icon: ic, value, label, sub, tone }) {
    const num = h('span.perfil-big__num.t-num', fmtNumber(value));
    const node = h('div', { class: ['perfil-big', `perfil-big--${tone}`], role: 'img', aria: { label: `${fmtNumber(value)} ${label}${sub ? ` ${sub}` : ''}` } },
      h('span.perfil-big__icon', icon(ic, { size: null })),
      h('span.perfil-big__text', num, h('span.perfil-big__label', label), sub ? h('span.perfil-big__sub', sub) : null));
    node._num = num; node._value = value;
    return node;
  }

  /* ---------- acciones según la relación ---------- */
  function paintActions(box, p) {
    const again = (patch) => { Object.assign(p, patch); paintActions(box, p); fx.popIn(box, { duration: 320 }); };
    const user = { id: p.id, username: p.username };
    if (own) {
      box.replaceChildren(
        Button({ label: 'Personalizar', sub: 'Cambia tu avatar, tu marco y tu título', icon: 'mochila', size: 'lg', shine: true, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/coleccion') }));
      return;
    }
    if (p.relation === 'friend') {
      box.replaceChildren(
        h('span.perfil-rel', icon('check', { size: 22 }), ' Ya sois amigos'),
        ...(control.modeOn('private') ? [Button({ label: 'Retar', icon: 'rayo', size: 'lg', onClick: () => ctx.navigate('/online') })] : []),
        Button({
          label: 'Eliminar', ariaLabel: `Eliminar a ${p.username} de tus amigos`, icon: 'borrar', variant: 'ghost', onClick: async () => {
            if (!await confirmDialog({ title: `¿Eliminar a ${p.username}?`, message: 'Dejará de estar en tu lista de amigos. Podrás volver a enviarle una solicitud cuando quieras.', confirmLabel: 'Sí, eliminar', cancelLabel: 'No, mejor no', danger: true, icon: 'amigos' })) return;
            const r = await amistad.remove(user);
            if (r.ok || ctx.api.is(r.error, 'not_found')) { again({ relation: 'none', online: null }); refreshQuietly(); }
          },
        }));
    } else if (p.relation === 'outgoing') {
      box.replaceChildren(
        h('span.perfil-rel', icon('reloj', { size: 22 }), ' Solicitud enviada'),
        Button({ label: 'Cancelar solicitud', icon: 'cruz', variant: 'secondary', onClick: async () => { const r = await amistad.cancel(user); if (r.ok || ctx.api.is(r.error, 'not_found')) again({ relation: 'none' }); } }));
    } else if (p.relation === 'incoming') {
      box.replaceChildren(
        h('span.perfil-rel', icon('amigos', { size: 22 }), ' ¡Quiere ser tu amigo!'),
        Button({ label: 'Aceptar', icon: 'check', variant: 'success', size: 'lg', shine: true, onClick: async () => { const r = await amistad.accept(user); if (r.ok) { again({ relation: 'friend', online: r.user?.online ?? null }); refreshQuietly(); } else if (ctx.api.is(r.error, 'not_found')) load(); } }),
        Button({ label: 'Rechazar', icon: 'cruz', variant: 'ghost', onClick: async () => { const r = await amistad.reject(user); if (r.ok || ctx.api.is(r.error, 'not_found')) again({ relation: 'none' }); } }));
    } else {
      box.replaceChildren(
        Button({
          label: 'Añadir amigo', icon: 'anadir', size: 'lg', shine: true, onClick: async () => {
            const r = await amistad.request(user);
            if (r.ok) { again(r.status === 'accepted' ? { relation: 'friend', online: r.user?.online ?? null } : { relation: 'outgoing' }); if (r.status === 'accepted') refreshQuietly(); }
            else if (ctx.api.is(r.error, 'conflict')) load();
          },
        }),
        h('span.perfil-safe', icon('escudo', { size: 20 }), ' Añade solo a amigos que conozcas de verdad.'));
    }
  }

  /** Tras hacerse (o dejar de ser) amigos cambia lo que se puede ver: se vuelve a pedir el perfil sin esqueleto. */
  async function refreshQuietly() {
    try {
      const { profile } = await ctx.api.get(`/profile/${encodeURIComponent(username)}`, { signal: ctx.signal });
      if (profile) paint(profile);
    } catch { /* se queda lo que hay */ }
  }

  /* ---------- mejores marcas ---------- */
  function marks(p) {
    if (!own && !p.stats) {
      // quien no es amigo no ve las marcas (el servidor no las manda): solo el récord de trofeos, que es público
      const panel = Panel({ title: 'Mejores marcas', icon: 'ranking', pad: 'sm', class: 'perfil-marks' },
        h('div.perfil-marks__grid', StatTile({ icon: 'trofeo', value: p.bestTrophies ?? 0, label: 'Récord de trofeos', tone: 'accent' })),
        h('p.perfil-note', icon('escudo', { size: 18 }), ` Sus partidas, los días que ha venido y sus amigos solo los ven sus amigos.`));
      panel._tiles = [];
      return panel;
    }
    const s = p.stats ?? {};
    const played = (s.games ?? 0) > 0;
    const tiles = [
      StatTile({ icon: 'jugar', value: s.games ?? 0, label: 'Partidas', tone: 'info' }),
      StatTile({ icon: 'check', value: played ? `${s.accuracy ?? 0} %` : '–', label: 'Precisión', tone: 'ok' }),
      StatTile({ icon: 'rayo', value: s.bestStreak ?? 0, label: 'Aciertos seguidos', tone: 'accent' }),
      StatTile({ icon: 'estrella', value: s.perfectGames ?? 0, label: 'Partidas perfectas', tone: 'xp' }),
      StatTile({ icon: 'online', value: s.onlineWins ?? 0, label: 'Victorias online', tone: 'info' }),
      StatTile({ icon: 'trofeo', value: p.bestTrophies ?? 0, label: 'Récord de trofeos', tone: 'accent' }),
    ];
    const cross = crosswordTiles(p.crosswords), classic = classicTiles(p.classics), birds = birdsTiles(p.birds);
    const panel = Panel({ title: 'Mejores marcas', icon: 'ranking', pad: 'sm', class: 'perfil-marks', actions: own ? LinkButton({ label: 'Ver todo', href: '#/estadisticas' }) : null },
      h('div.perfil-marks__grid', tiles),
      cross ? h('h3.perfil-marks__game', icon('crucigrama', { size: 22 }), h('span', 'Crucigramas')) : null, cross ? h('div.perfil-marks__grid', cross) : null,
      classic ? h('h3.perfil-marks__game', icon('juegos', { size: 22 }), h('span', 'Clásicos')) : null, classic ? h('div.perfil-marks__grid', classic) : null,
      birds ? h('h3.perfil-marks__game', h('img', { src: `${PAQUETE.arte}bird_red.webp`, alt: '', width: 24, height: 24 }), h('span', BIRDS_NAME)) : null, birds ? h('div.perfil-marks__grid', birds) : null,
      played || cross || classic || birds ? null : h('p.perfil-note', own ? '¡Juega tu primera partida para estrenar tus marcas!' : 'Todavía no ha jugado ninguna partida.'));
    panel._tiles = tiles;
    return panel;
  }

  /* ---------- logros destacados ---------- */
  function achievements(p) {
    const a = p.achievements ?? { unlocked: 0, total: 0, featured: [] };
    const list = (a.featured ?? []).slice(0, 6);
    const count = Chip({ icon: 'logros', label: `${fmtNumber(a.unlocked ?? 0)} de ${fmtNumber(a.total ?? 0)}` });
    const badges = list.map((x) => {
      const tier = achievementTier(x);
      const item = h('li.perfil-badge', { tabindex: '0', aria: { label: `${x.name}${tier ? `, medalla de ${tier}` : ''}` } },
        badgeEl(achievementIcon(x), tier, { size: null }), h('span.perfil-badge__name', x.name));
      tooltip(item, tier ? `${x.name} · medalla de ${tier}` : x.name);
      return item;
    });
    const panel = Panel({ title: 'Logros destacados', icon: 'logros', pad: 'sm', class: 'perfil-ach', actions: count },
      list.length
        ? h('ul.perfil-ach__list', { aria: { label: 'Logros destacados' } }, badges)
        : h('div.perfil-ach__empty', badgeEl('logros', null, { size: 64, locked: true }),
          h('p.perfil-note', own ? 'Aquí lucirán tus mejores insignias. ¡A por la primera!' : 'Aún no tiene insignias que enseñar.')));
    panel._badges = badges;
    return panel;
  }

  /* ---------- accesos (solo en tu perfil) ---------- */
  function shortcuts() {
    // avisos del servidor (GET /api/me → notices): solicitudes de amistad y logros por recoger
    const notices = ctx.store.get('meta')?.notices ?? {};
    const pending = { amigos: notices.friendRequests ?? 0, logros: notices.achievements ?? 0 };
    const cards = ACCESOS.map((a) => Card({ pad: 'sm', class: 'perfil-link', href: `#${a.to}`, ariaLabel: `${a.label}: ${a.sub}${pending[a.id] ? ` (${pending[a.id]} por ver)` : ''}` },
      pending[a.id] ? Badge({ count: pending[a.id], class: 'perfil-link__badge' }) : null,
      h('span.perfil-link__icon', a.id === 'guias' ? guideEl({ size: null, mood: 'happy' }) : icon(a.icon, { size: null })),
      h('span.perfil-link__text', h('span.perfil-link__label', a.label), h('span.perfil-link__sub', a.sub))));
    const salir = Button({
      label: 'Cerrar sesión', icon: 'salir', variant: 'ghost', class: 'perfil-logout',
      onClick: async () => {
        lumi?.destroy();
        lumi = createGuide({ size: 120, mood: 'wave' });
        const ok = await confirmDialog({ title: '¿Cerrar sesión?', message: 'Tu progreso está guardado. Para volver a entrar necesitarás tu apodo y tu contraseña.', confirmLabel: 'Cerrar sesión', cancelLabel: 'Seguir jugando', hero: lumi.el });
        if (!ok) return;
        await ctx.session.logout();
        ctx.navigate('/', { replace: true });
      },
    });
    const nav = h('nav.perfil-links', { aria: { label: 'Tus cosas' } }, cards, salir);
    nav._cards = [...cards, salir];
    return nav;
  }

  function paint(p) {
    const card = hero(p);
    const m = marks(p), a = achievements(p);
    const links = own ? shortcuts() : null;
    const grid = h('div.perfil__grid',
      h('div.perfil__main', card, links),
      h('aside.perfil__side', { aria: { label: 'Marcas y logros' } }, m, a),
      Vitrina?.Showcase(ctx, own ? {} : { cups: p.tournamentCups ?? [] }) ?? null);
    body.replaceChildren(grid);
    // entrada escalonada + cifras que cuentan
    fx.stagger([card, ...(links?._cards ?? []), m, a], { step: 55 });
    for (const st of card._counts) if (st._value > 0) countUp(st._num, 0, st._value, 700);
    fx.stagger(a._badges, { step: 70, delay: 350 });
    if (own) ctx.onCleanup(ctx.store.subscribe('me', (now) => { if (now) card.querySelector('.xpbar')?.set?.({ level: now.level, xpInLevel: now.xpInLevel, xpToNext: now.xpToNext }); }));
    // el contenido llega después de la transición: el foco se pone aquí si nadie lo ha movido ya
    const focusTarget = body.querySelector('[data-autofocus]');
    const idle = !document.activeElement || document.activeElement === document.body || document.activeElement.id === 'view';
    if (focusTarget && shown && idle) focusTarget.focus({ preventScroll: true });
    if (own && ctx.query.ver === 'vitrina') toShowcase(grid.querySelector('#vitrina'));
  }

  /** #/perfil?ver=vitrina: se baja hasta ella cuando ya mide lo suyo y la pantalla ha entrado (al entrar, el router sube arriba), una sola vez. */
  async function toShowcase(box) {
    if (!box || arrived) return;
    arrived = true;
    await Promise.all([box.loaded, entered]);
    if (box.isConnected) requestAnimationFrame(() => box.scrollIntoView({ block: 'start' }));
  }

  let shown = false, arrived = false, enter;
  const entered = new Promise((resolve) => { enter = resolve; });
  load();
  return { el, onShow() { shown = true; enter(); } };
}

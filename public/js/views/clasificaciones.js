// TriviGalaxia — CLASIFICACIONES · #/clasificaciones  (docs/API.md §13)
//
// Cuatro clasificaciones (Nivel · Semana · Trofeos · Reto diario) en dos ámbitos (Global · Amigos).
//   GET /api/leaderboards?scope=            → mi puesto en cada una (chapita de cada pestaña)
//   GET /api/leaderboards/:type?scope=&day= → los 50 primeros y siempre mi posición
//
//   .clasif
//     ScreenHeader  (acciones: Segmented Global | Amigos)
//     Tabs
//       .clasif-board             rejilla de 2 columnas (≥ 1100 px) → 1 columna
//         Stage .clasif-top       título, de qué va, (selector de día), podio y cómo voy yo
//         Panel .clasif-list      resto de la lista (ui/leaderboard.js); tocar un jugador abre su perfil
//         .clasif-pin             mi fila, fijada abajo cuando mi puesto no está a la vista
//
// Se puede abrir en una pestaña concreta: #/clasificaciones?tab=daily&scope=friends

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, useCss, fx, fmtNumber, plural, reducedMotion } from '/js/core/dom.js';
import {
  ScreenHeader, Stage, Panel, Button, IconButton, LinkButton, Chip, EmptyState, Skeleton, SkeletonRows,
  Leaderboard, Podium, Tabs, Segmented,
} from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { titleName, leagueName, dayParts, shiftDay, fmtCountdown, fmtSeconds, playerAvatar, failState } from '/js/views/perfil/social.js';

const unit = (txt, label) => () => h('span.clasif-unit', { aria: { label } }, txt);
const BOARDS = [
  {
    id: 'xp', label: 'Nivel', icon: 'estrella', title: 'Los más expertos', what: 'Cada partida te da experiencia para subir de nivel.',
    scoreIcon: unit('XP', 'puntos de experiencia'), unitName: 'XP', sub: (e) => `Nivel ${e.level} · ${titleName(e.equipped?.title)}`,
    cta: { label: '¡Jugar ahora!', to: '/jugar', icon: 'jugar' }, empty: 'Aún no tienes experiencia. ¡Juega y entra en la lista!',
  },
  {
    id: 'weekly', label: 'Semana', icon: 'calendario', title: 'Los puntos de la semana', what: 'Suman todas tus partidas de lunes a domingo.',
    scoreIcon: unit('pts', 'puntos'), unitName: 'puntos', sub: (e) => `Nivel ${e.level} · ${leagueName(e.league)}`,
    cta: { label: '¡Jugar ahora!', to: '/jugar', icon: 'jugar' }, resets: 'Empieza de cero en',
    empty: 'Esta semana aún no tienes puntos. ¡Juega y entra en la lista!',
  },
  {
    id: 'trophies', label: 'Trofeos', icon: 'trofeo', title: 'Los campeones online', what: 'Gana batallas online para conseguir trofeos.',
    scoreIcon: 'trofeo', unitName: 'trofeos', sub: (e) => `${leagueName(e.league)} · Nivel ${e.level}`,
    cta: { label: 'Ir a Online', to: '/online', icon: 'online' }, empty: 'Aún no tienes trofeos. ¡Gana tu primera batalla online!',
  },
  {
    id: 'daily', label: 'Reto diario', icon: 'fuego', title: 'El reto diario', what: 'Las mismas preguntas para todos y un solo intento al día.',
    scoreIcon: unit('pts', 'puntos'), unitName: 'puntos',
    sub: (e) => (e.total ? `${e.correct} de ${e.total} aciertos · ${fmtSeconds(e.durationMs)}` : `Nivel ${e.level}`),
    cta: { label: 'Jugar el reto de hoy', to: '/reto-diario', icon: 'fuego' }, resets: 'Cambia en',
    empty: 'Aún no has jugado el reto de hoy. ¡Entra en la lista!',
  },
];
const SCOPES = [{ value: 'global', label: 'Global', icon: 'planeta' }, { value: 'friends', label: 'Amigos', icon: 'amigos' }];
const DAYS_BACK = 13;         // hasta dónde deja retroceder el selector de día del reto
const CACHE_MS = 30000;
const memo = { tab: 'xp', scope: 'global' };   // se recuerda al volver de un perfil

// Con el Reto diario o la Batalla rápida apagados por el profe se sigue viendo la tabla, pero no se invita a jugar.
const boardOff = (b) => (b.id === 'daily' ? !control.modeOn('daily') : b.id === 'trophies' ? !control.modeOn('quick') : false);
const OFF_TEXT = { daily: 'El Reto diario está descansando por ahora.', trophies: 'La Batalla rápida está descansando por ahora.' };

const profileHref = (name) => `#/perfil/${encodeURIComponent(name)}`;

export default async function view(ctx) {
  await useCss('/css/views/clasificaciones.css');
  if (BOARDS.some((b) => b.id === ctx.query?.tab)) memo.tab = ctx.query.tab;
  if (SCOPES.some((x) => x.value === ctx.query?.scope)) memo.scope = ctx.query.scope;
  let scope = memo.scope;
  let today = ctx.store.get('meta')?.day ?? null;     // día de juego del servidor
  let day = null;                                     // día elegido en «Reto diario» (null = hoy)
  const cache = new Map();                            // `${type}|${scope}|${day}` → { at, data }
  const hosts = Object.fromEntries(BOARDS.map((b) => [b.id, h('div.clasif-board')]));
  const tokens = {};
  let io = null;
  ctx.onCleanup(() => io?.disconnect());

  const scopeSel = Segmented({
    options: SCOPES, value: scope, label: 'Con quién te comparas', size: 'sm', class: 'clasif__scope',
    onChange: (v) => { scope = memo.scope = v; loadRanks(); show(tabs.value); },
  });
  const tabs = Tabs({
    class: 'clasif__tabs', label: 'Clasificación', value: memo.tab,
    tabs: BOARDS.map((b) => ({ id: b.id, label: b.label, icon: b.icon, content: hosts[b.id] })),
    onChange: (id) => { memo.tab = id; show(id); },
  });
  const el = h('section.view--wide.clasif',
    ScreenHeader({ title: 'Clasificaciones', icon: 'ranking', subtitle: '¿Quién va en cabeza?', back: '/online', actions: [scopeSel] }),
    tabs);
  ctx.keys({ Escape: () => ctx.back('/online') });
  onControl(ctx, () => { for (const host of Object.values(hosts)) host.dataset.key = ''; show(memo.tab); });

  /* ----------------------------- datos ----------------------------- */
  const keyOf = (type) => `${type}|${scope}|${type === 'daily' ? (day ?? '') : ''}`;

  // mi puesto en cada clasificación → chapita de cada pestaña (si falla, no pasa nada: es un adorno)
  async function loadRanks() {
    const asked = scope;
    try {
      const res = await ctx.api.get('/leaderboards', { query: { scope }, signal: ctx.signal });
      if (asked !== scope) return;
      for (const b of res.boards ?? []) {
        tabs.setBadge(b.type, b.rank && b.value > 0 ? h('span.clasif-tabrank', { aria: { label: `, vas en el puesto ${b.rank}` } }, `${b.rank}.º`) : null);
      }
    } catch { /* adorno */ }
  }

  async function show(type, { force = false } = {}) {
    const board = BOARDS.find((b) => b.id === type);
    const host = hosts[type];
    const key = keyOf(type);
    const hit = cache.get(key);
    if (!force && hit && Date.now() - hit.at < CACHE_MS) { if (host.dataset.key !== key) paint(board, hit.data, key); else watchMe(host); return; }
    const token = tokens[type] = (tokens[type] ?? 0) + 1;
    host.dataset.key = '';
    host.replaceChildren(skeleton(board));
    try {
      const query = { scope };
      if (type === 'daily' && day) query.day = day;
      const data = await ctx.api.get(`/leaderboards/${type}`, { query, signal: ctx.signal });
      if (type === 'daily' && !day && data.period) today = data.period;
      cache.set(key, { at: Date.now(), data });
      if (token !== tokens[type] || key !== keyOf(type)) return;
      paint(board, data, key);
    } catch (e) {
      if (e.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      if (token !== tokens[type]) return;
      host.replaceChildren(h('div.clasif-board__full', failState(ctx, e, () => show(type, { force: true }))));
    }
  }

  /* ----------------------------- pintar ----------------------------- */
  function skeleton(board) {
    return h('div.clasif-board__grid', { role: 'status', aria: { busy: 'true', label: `Cargando la clasificación: ${board.label}` } },
      Skeleton({ variant: 'card', height: '21rem' }),
      Panel({ pad: 'sm' }, SkeletonRows({ rows: 6 })));
  }

  const entryOf = (board, e) => ({
    rank: e.rank, id: e.id, name: e.username, score: e.value, isMe: e.isMe, level: e.level,       // level → insignia de rango
    avatar: playerAvatar(e, null), sub: board.sub(e),
    href: e.isMe ? '#/perfil' : profileHref(e.username),
  });

  function daySelector() {
    const cur = day ?? today;
    const p = dayParts(cur);
    if (!p || !today) return null;
    const back = Math.round((dayParts(today).date - p.date) / 86400000);
    const name = back === 0 ? 'Hoy' : back === 1 ? 'Ayer' : p.weekday;
    const go = (d) => { day = d === today ? null : d; show('daily'); };
    return h('div.clasif-days', { role: 'group', aria: { label: 'Día del reto' } },
      IconButton({ icon: 'flecha-atras', label: 'Día anterior', size: 'sm', round: true, variant: 'secondary', disabled: back >= DAYS_BACK, dataset: { day: 'prev' }, onClick: () => go(shiftDay(cur, -1)) }),
      h('div.clasif-days__label', { aria: { live: 'polite' } },
        h('strong', name), h('span', back <= 1 ? p.long : `${p.dayNum} de ${p.long.split(' de ')[1]}`)),
      IconButton({ icon: 'flecha-derecha', label: 'Día siguiente', size: 'sm', round: true, variant: 'secondary', disabled: back <= 0, dataset: { day: 'next' }, onClick: () => go(shiftDay(cur, 1)) }),
      back > 0 ? LinkButton({ label: 'Volver a hoy', class: 'clasif-days__today', onClick: () => go(today) }) : null);
  }

  // Cómo voy yo: una frase que anima (solo compara lo que ya ha dicho el servidor).
  function myStatus(board, data, isPast) {
    const me = data.me ?? {};
    const who = scope === 'friends' ? 'entre tus amigos' : '';
    if (me.rank == null || !(me.value > 0)) {
      if (isPast) return { text: 'Ese día no jugaste el reto.' };
      return boardOff(board) ? { text: OFF_TEXT[board.id] } : { text: board.empty, cta: board.cta };
    }
    if (isPast) return { text: `Ese día quedaste en el puesto ${me.rank}.` };
    if (me.rank === 1) return { text: data.total > 1 ? (who ? `¡Vas en cabeza ${who}! Sigue así.` : '¡Vas en cabeza! Sigue así.') : '¡Eres el primero en llegar!', top: true };
    const above = (data.entries ?? []).find((e) => e.rank === me.rank - 1);
    const lead = me.rank <= 3 ? '¡Estás en el podio!' : `Estás en el puesto ${me.rank}.`;
    if (above) {
      const gap = above.value - me.value;
      return { text: gap > 0 ? `${lead} Te faltan ${fmtNumber(gap)} ${board.unitName} para alcanzar a ${above.username}.` : `${lead} ¡Vas igual que ${above.username}!`, top: me.rank <= 3 };
    }
    return { text: `${lead} ¡Cada partida te acerca a los primeros!` };
  }

  function emptyState(board, isPast) {
    const friends = scope === 'friends';
    return EmptyState({
      kind: 'ranking', size: 170,
      title: isPast ? 'Ese día no jugó nadie' : 'Aún no hay nadie',
      text: isPast ? 'Prueba con otro día o vuelve al de hoy.' : boardOff(board) ? OFF_TEXT[board.id] : (friends ? 'Ninguno de tus amigos tiene puntos aquí todavía. ¡Sé el primero!' : '¡Sé el primero en aparecer aquí!'),
      action: isPast
        ? Button({ label: 'Volver a hoy', icon: 'calendario', onClick: () => { day = null; show('daily'); } })
        : boardOff(board) ? null : Button({ label: board.cta.label, icon: board.cta.icon, onClick: () => ctx.navigate(board.cta.to) }),
    });
  }

  function paint(board, data, key) {
    const host = hosts[board.id];
    host.dataset.key = key;
    const isPast = board.id === 'daily' && !!day && day !== today;
    const entries = (data.entries ?? []).map((e) => entryOf(board, e));
    const usePodium = entries.length >= 3;
    const rest = usePodium ? entries.slice(3) : entries;
    const meIn = entries.some((e) => e.isMe);
    const me = data.me ? { ...entryOf(board, data.me), href: undefined } : null;
    const st = myStatus(board, data, isPast);

    /* --- columna del podio --- */
    const chips = h('div.clasif-top__chips',
      Chip({ label: plural(data.total ?? 0, 'jugador', 'jugadores'), icon: scope === 'friends' ? 'amigos' : 'planeta' }),
      data.resetsInMs > 0 && board.resets ? Chip({ label: `${board.resets} ${fmtCountdown(data.resetsInMs)}`, icon: 'reloj' }) : null);
    const status = h('div', { class: ['clasif-status', { 'is-top': st.top }], dataset: { status: '' } },
      h('span.clasif-status__icon', { aria: { hidden: 'true' } }, icon(st.top ? 'corona' : 'ranking', { size: null })),
      h('p.clasif-status__text', st.text),
      st.cta ? Button({ label: st.cta.label, icon: st.cta.icon, size: 'sm', onClick: () => ctx.navigate(st.cta.to) }) : null);
    const top = Stage({ tone: board.id === 'daily' ? 'dawn' : board.id === 'trophies' ? 'aurora' : 'night', class: ['clasif-top', `clasif-top--${board.id}`], aria: { label: board.title } },
      h('header.clasif-top__head',
        h('h2.clasif-top__title', board.title),
        h('p.clasif-top__what', board.what)),
      board.id === 'daily' ? daySelector() : null,
      chips,
      usePodium ? Podium({ entries: entries.slice(0, 3), animate: !reducedMotion(), class: 'clasif-podium' }) : null,
      entries.length ? status : null);

    /* --- lista --- */
    let list;
    if (!entries.length) {
      list = Panel({ pad: 'md', class: 'clasif-list clasif-list--empty' }, emptyState(board, isPast));
    } else if (!rest.length && (meIn || !me || me.rank == null)) {
      list = Panel({ pad: 'md', class: 'clasif-list clasif-list--short' },
        h('p.clasif-list__note', scope === 'friends' ? 'De momento sois pocos. ¡Añade más amigos y compite con ellos!' : '¡Todos están en el podio! Invita a tus amigos a jugar.'),
        scope === 'friends' ? Button({ label: 'Buscar amigos', icon: 'amigos', variant: 'secondary', onClick: () => ctx.navigate('/amigos') }) : null);
    } else {
      const lb = Leaderboard({
        entries: rest, podium: false, scoreIcon: board.scoreIcon, label: `${board.title}: lista`,
        me: !meIn && me && me.rank != null ? me : undefined,
      });
      // con un solo jugador en la lista, el mensaje depende de quién es: tú, o un amigo que ya ha sumado (y tú aún no)
      const alone = scope === 'friends' && (data.total ?? 0) <= 1;
      const hint = alone
        ? h('div.clasif-list__more',
          h('p.clasif-list__note', meIn ? 'Aquí solo estás tú. ¡Añade amigos y compite con ellos!' : 'De momento solo ha sumado puntos un amigo. ¡Juega y adelanta a tus amigos!'),
          Button({ label: 'Buscar amigos', icon: 'amigos', variant: 'secondary', size: 'sm', onClick: () => ctx.navigate('/amigos') }))
        : (data.total > entries.length ? h('p.clasif-list__note', `Se ven los ${entries.length} primeros de ${fmtNumber(data.total)}.`) : null);
      list = Panel({ pad: 'sm', class: 'clasif-list' },
        usePodium ? h('h3.clasif-list__title', rest.length ? 'Y a continuación…' : 'Tu puesto') : h('h3.sr-only', 'Lista'),
        lb, hint);
      fx.stagger([...lb.querySelectorAll('.lboard__row')].slice(0, 14), { delay: 35 });
    }

    /* --- mi fila fijada --- */
    let pin = null;
    if (me && entries.length) {
      const hasPlace = me.rank != null;
      pin = h('div.clasif-pin', { hidden: true, role: 'region', aria: { label: 'Tu puesto' } },
        Leaderboard({ entries: [{ ...me, sub: hasPlace ? me.sub : 'Aún sin puesto: ¡juega para entrar!' }], podium: false, scoreIcon: board.scoreIcon, label: 'Tu puesto' }),
        hasPlace && meIn ? IconButton({ icon: 'ojo', label: 'Ver mi puesto en la lista', variant: 'secondary', round: true, size: 'sm', class: 'clasif-pin__go', onClick: () => scrollToMe(host) }) : null);
    }

    host.replaceChildren(h('div.clasif-board__grid', top, list), ...(pin ? [pin] : []));
    watchMe(host);
  }

  /* -------------------- mi fila, siempre a la vista -------------------- */
  const myTarget = (host) => host.querySelector('.clasif-podium .podium__col.is-me, .clasif-list .lboard__row.is-me') ?? host.querySelector('[data-status]');
  function scrollToMe(host) {
    const t = myTarget(host);
    t?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    t?.querySelector('a')?.focus({ preventScroll: true });
  }
  function watchMe(host) {
    io?.disconnect(); io = null;
    const pin = host.querySelector('.clasif-pin');
    const target = myTarget(host);
    if (!pin || !target || typeof IntersectionObserver !== 'function') return;
    io = new IntersectionObserver(([entry]) => {
      const off = !entry.isIntersecting;
      if (pin.hidden === !off) return;
      pin.hidden = !off;
      if (off && !reducedMotion()) pin.animate([{ transform: 'translateY(120%)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    }, { rootMargin: '-72px 0px -64px 0px' });
    io.observe(target);
  }

  ctx.timeout(() => { loadRanks(); show(tabs.value); }, 0);
  // en móvil las pestañas se desplazan: la elegida al entrar (p. ej. ?tab=daily) tiene que quedar a la vista
  ctx.timeout(() => {
    const list = tabs.querySelector('.tabs__list'); const tb = tabs.querySelector('[role="tab"][aria-selected="true"]');
    if (list && tb && list.scrollWidth > list.clientWidth) list.scrollLeft = tb.offsetLeft - (list.clientWidth - tb.offsetWidth) / 2;
  }, 60);
  return el;
}

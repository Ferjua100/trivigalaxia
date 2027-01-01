// TriviGalaxia — LOGROS · #/logros  (acepta ?categoria=<id> y ?logro=<id>)
//
//   ScreenHeader
//   Stage resumen          Lumi · «12 de 50 logros» · barra de insignias · cuántas de cada nivel (únicas, bronce, plata, oro)
//   «Conseguidos hace poco»   los últimos, con «¡Nuevo!» en los que aún no habías visto
//   Tabs por categoría     «Todos» + las del servidor; tarjetas con insignia, niveles, progreso y premio del siguiente nivel
//   Detalle (modal)        todos los niveles con su meta y su premio, y lo que regala
//
// Los logros NO se reclaman: el servidor los paga solo. Al entrar se marcan como vistos (POST /api/achievements/seen)
// para apagar el aviso del menú. Los iconos salen de /js/views/logros/iconos.js (nunca el emoji del servidor).

import { h, useCss, fx, fmtNumber, plural, countUp, reducedMotion } from '/js/core/dom.js';
import {
  ScreenHeader, Stage, Tabs, Card, Button, Price, Chip, Badge, Skeleton, EmptyState, ProgressBar, SpeechBubble,
  openModal, artIcon,
} from '/js/ui/index.js';
import { badgeEl, createGuide } from '/js/art/index.js';
import { control } from '/js/core/control.js';
import { gameAvailable, playPath } from '/js/core/games.js';
import { HelpArt, helpEntries, helpName } from '/js/ui/help-prize.js';
import { iconoLogro, iconoCategoria, nivelLogro } from '/js/views/logros/iconos.js';
import { BIRDS, BIRDS_NAME } from '/shared/birds/contrato.js';

const NIVELES = [
  { id: 'unico', label: 'Únicas', uno: 'Única' },
  { id: 'bronce', label: 'Bronce', uno: 'Bronce' },
  { id: 'plata', label: 'Plata', uno: 'Plata' },
  { id: 'oro', label: 'Oro', uno: 'Oro' },
];
const NOMBRE_NIVEL = { unico: 'Insignia única', bronce: 'Bronce', plata: 'Plata', oro: 'Oro' };
const CORTO = { 'Modos de juego': 'Modos', 'Batallas online': 'Online' };
const NOMBRE_TIPO = { pack: 'Planeta', avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título' };
// dónde se trabaja cada categoría
const DESTINO = {
  aciertos: { label: '¡A jugar!', icon: 'jugar', to: '/jugar' },
  habilidad: { label: '¡A jugar!', icon: 'jugar', to: '/jugar' },
  modos: { label: '¡A jugar!', icon: 'jugar', to: '/jugar' },
  campana: { label: 'Ir a la Campaña', icon: 'aventura', to: '/aventura' },
  online: { label: 'Jugar online', icon: 'online', to: '/online' },
  coleccion: { label: 'Ir a la tienda', icon: 'tienda', to: '/tienda' },
  constancia: { label: 'Ver misiones', icon: 'misiones', to: '/misiones' },
  social: { label: 'Ver amigos', icon: 'amigos', to: '/amigos' },
  crucigramas: { label: 'Ir a Crucigramas', icon: 'crucigrama', to: '/crucigramas' },
  birds: { label: `Ir a ${BIRDS_NAME}`, icon: 'jugar', to: '/birds' },
  clasicos: { label: 'Ir a Clásicos', icon: 'juegos', to: '/clasicos' },
  ajedrez: { label: 'Ir a Ajedrez', icon: 'juegos', to: '/ajedrez' },
  dibuja: { label: 'Ir a Clásicos', icon: 'juegos', to: '/clasicos' },
};

// si el profe ha apagado la Campaña o el juego online, sus logros siguen contando pero el botón lleva a jugar a otra cosa
const sinAjedrez = () => !gameAvailable('classics') || !control.modeOn('chess'), sinDibuja = () => !gameAvailable('classics') || !control.modeOn('draw');
const apagado = { crucigramas: () => !gameAvailable('crosswords'), clasicos: () => !gameAvailable('classics'), ajedrez: sinAjedrez, dibuja: sinDibuja, campana: () => !control.modeOn('adventure'), online: () => !control.modeOn('quick') && !control.modeOn('private') && !control.modeOn('board') };
// los de cálculo se consiguen en Multiplica Birds y en las cartas: lleva al que esté encendido
const destino = (id) => (id === 'calculo' ? DESTINO[gameAvailable(BIRDS) ? 'birds' : 'clasicos'] : apagado[id]?.() ? DESTINO.modos : DESTINO[id]);

/** Con el ajedrez apagado sus logros se guardan, pero no se enseñan ni se cuentan. Con «Dibuja y adivina» apagado, los ganados sí se ven (docs/DIBUJA.md §12). */
function sinLosApagados(res) {
  const ajedrez = sinAjedrez(), dibuja = sinDibuja();
  if (!ajedrez && !dibuja) return res;
  const lista = (res.achievements ?? []).filter((a) => !(ajedrez && a.category === 'ajedrez') && !(dibuja && a.category === 'dibuja' && !a.tier));
  return {
    ...res, achievements: lista, categories: (res.categories ?? []).filter((c) => !(ajedrez && c.id === 'ajedrez') && !(dibuja && c.id === 'dibuja' && !lista.some((a) => a.category === 'dibuja'))),
    summary: {
      ...res.summary, total: lista.length, unlocked: lista.filter((a) => a.tier > 0).length, completed: lista.filter((a) => a.completed).length,
      tiersTotal: lista.reduce((n, a) => n + a.maxTier, 0), tiersUnlocked: lista.reduce((n, a) => n + a.tier, 0),
    },
  };
}

const haceCuanto = (iso) => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 60) return 'Hace un momento';
  const horas = Math.round(min / 60);
  if (horas < 24) return `Hace ${plural(horas, 'hora', 'horas')}`;
  const dias = Math.round(horas / 24);
  return dias === 1 ? 'Ayer' : `Hace ${plural(dias, 'día', 'días')}`;
};
const insignia = (a, size, o = {}) => badgeEl(iconoLogro(a.id, a.category), nivelLogro(a.tierName), { size, locked: a.tier === 0, ...o });

export default async function logros(ctx) {
  await useCss('/css/views/logros.css');

  let datos = null;
  let categoria = ctx.query.categoria ?? 'todos';
  let enfoque = ctx.query.logro ?? null;
  let tabs = null;
  const tarjetas = new Map();

  const lumi = createGuide({ size: 112, mood: 'happy' });
  ctx.onCleanup(() => lumi.destroy());

  const resumen = h('div.logros__hero');
  const cuerpo = h('div.logros__body');
  const el = h('section.view--wide.logros', ScreenHeader({ title: 'Logros', icon: 'logros', back: '/perfil' }), resumen, cuerpo);

  /* ------------------------------------------------------------------ */
  /* Datos                                                               */
  /* ------------------------------------------------------------------ */
  async function cargar() {
    pintarCarga();
    let res;
    try { res = await ctx.api.get('/achievements', { signal: ctx.signal }); }
    catch (e) {
      if (e.name === 'AbortError' || e.status === 401) return;        // sesión caducada: la app ya avisa y vuelve a la portada
      pintarError(e);
      return;
    }
    datos = sinLosApagados(res);
    if (!['todos', ...(res.categories ?? []).map((c) => c.id)].includes(categoria)) categoria = 'todos';
    pintar();
    marcarVistos();
  }

  /** Apaga el aviso del menú. Lo «nuevo» sigue destacado en esta visita (los datos ya están pintados). */
  async function marcarVistos() {
    const avisos = ctx.store.get('meta')?.notices?.achievements ?? 0;
    if (!(datos.summary?.new > 0) && !(avisos > 0)) return;
    try {
      await ctx.api.post('/achievements/seen', {}, { signal: ctx.signal });
      await ctx.session.refresh();
    } catch { /* no pasa nada: se volverá a intentar la próxima vez que entres */ }
  }

  function pintarCarga() {
    resumen.replaceChildren(Skeleton({ variant: 'card', height: '9rem' }));
    cuerpo.replaceChildren(h('div.logros-skel', { role: 'status', aria: { label: 'Cargando tus logros', busy: 'true' } },
      Skeleton({ variant: 'card', height: '3.1rem' }),
      h('div.logros-grid', Array.from({ length: 9 }, () => Skeleton({ variant: 'card', height: '8.4rem' })))));
  }
  function pintarError(e) {
    resumen.replaceChildren();
    cuerpo.replaceChildren(EmptyState({
      kind: 'conexion', title: 'No hemos podido abrir tus logros',
      text: e?.isNetwork ? 'Parece que no hay conexión. Comprueba el wifi y vuelve a intentarlo.' : ctx.api.messageOf(e),
      action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => cargar() }),
    }));
  }

  /* ------------------------------------------------------------------ */
  /* Resumen                                                             */
  /* ------------------------------------------------------------------ */
  function pintarResumen() {
    const s = datos.summary ?? {};
    const todos = datos.achievements ?? [];
    const porNivel = Object.fromEntries(NIVELES.map((n) => [n.id, { tengo: 0, total: 0 }]));
    for (const a of todos) for (const t of a.tiers ?? []) { const n = porNivel[t.name]; if (!n) continue; n.total++; if (t.achieved) n.tengo++; }
    const pct = s.tiersTotal ? (s.tiersUnlocked ?? 0) / s.tiersTotal : 0;
    const frase = !s.unlocked ? '¡Tu primera insignia te está esperando!'
      : s.completed >= s.total ? '¡Los tienes todos! Eres una leyenda de la galaxia.'
      : pct < 0.25 ? '¡Buen comienzo! Cada partida te acerca a la siguiente.'
      : pct < 0.6 ? '¡Qué colección! Sigue así.'
      : '¡Impresionante! Ya queda poco para tenerlas todas.';
    lumi.setMood(!s.unlocked ? 'point' : pct >= 0.6 ? 'celebrate' : 'happy');
    const num = h('span.logros-hero__num', reducedMotion() ? fmtNumber(s.unlocked ?? 0) : '0');
    const st = Stage({ class: 'logros-hero', aria: { label: 'Resumen de tus logros' } },
      h('div.logros-hero__lumi', lumi.el),
      h('div.logros-hero__main',
        h('div.logros-hero__bubble', SpeechBubble({ text: frase, tail: 'left' })),
        h('p.logros-hero__count', num, h('span.logros-hero__of', ` de ${fmtNumber(s.total ?? todos.length)}`), h('span.logros-hero__what', ' logros')),
        ProgressBar({ value: pct, color: 'accent', size: 'sm', animateIn: true, label: `${fmtNumber(s.tiersUnlocked ?? 0)} / ${fmtNumber(s.tiersTotal ?? 0)} insignias`, ariaLabel: `Tienes ${s.tiersUnlocked ?? 0} de ${s.tiersTotal ?? 0} insignias` })),
      h('ul.logros-hero__tiers', { aria: { label: 'Insignias por nivel' } }, NIVELES.map((n) => h('li.logros-tier', { class: { 'is-empty': !porNivel[n.id].tengo } },
        h('span.logros-tier__art', { aria: { hidden: 'true' } }, badgeEl('estrella', n.id === 'unico' ? null : n.id, { size: null, locked: !porNivel[n.id].tengo })),
        h('span.logros-tier__num', fmtNumber(porNivel[n.id].tengo), h('small', ` / ${fmtNumber(porNivel[n.id].total)}`)),
        h('span.logros-tier__label', n.label)))));
    resumen.replaceChildren(st);
    if (!reducedMotion()) countUp(num, 0, s.unlocked ?? 0, 700);
    return st;
  }

  /* ------------------------------------------------------------------ */
  /* Conseguidos hace poco                                               */
  /* ------------------------------------------------------------------ */
  function pintarRecientes() {
    const hechos = (datos.achievements ?? []).filter((a) => a.tier > 0)
      .sort((a, b) => (Number(b.isNew) - Number(a.isNew)) || (Date.parse(b.unlockedAt ?? 0) - Date.parse(a.unlockedAt ?? 0)))
      .slice(0, 6);
    if (!hechos.length) {
      return h('section.logros-recent.logros-recent--empty', { aria: { label: 'Conseguidos hace poco' } },
        h('p.logros-recent__none', artIcon('estrella'), h('span', 'Aún no tienes ninguno. ¡Juega una partida y caerá el primero!')),
        Button({ label: '¡A jugar!', icon: 'jugar', size: 'sm', href: playPath() }));
    }
    return h('section.logros-recent', { aria: { label: 'Conseguidos hace poco' } },
      h('h2.logros-recent__title', artIcon('estrella'), h('span', 'Conseguidos hace poco')),
      h('div.logros-recent__row', hechos.map((a) => h('button.logros-new', {
        type: 'button', class: { 'is-new': a.isNew }, aria: { label: `${a.name}${a.isNew ? ', nuevo' : ''}. ${NOMBRE_NIVEL[a.tierName] ?? ''}. ${haceCuanto(a.unlockedAt)}` },
        'on:click': () => { ctx.sfx.play('click'); abrir(a); },
      },
      h('span.logros-new__art', insignia(a, null, { animated: a.isNew })),
      h('span.logros-new__text', h('span.logros-new__name', a.name), h('span.logros-new__when', a.isNew ? NOMBRE_NIVEL[a.tierName] ?? '' : haceCuanto(a.unlockedAt))),
      a.isNew ? Badge({ text: '¡Nuevo!', variant: 'new', class: 'logros-new__badge' }) : null))));
  }

  /* ------------------------------------------------------------------ */
  /* Categorías y tarjetas                                               */
  /* ------------------------------------------------------------------ */
  const deCategoria = (id) => (datos.achievements ?? []).filter((a) => a.category === id);

  function pintar() {
    tarjetas.clear();
    const hero = pintarResumen();
    const recientes = pintarRecientes();
    const cats = datos.categories ?? [];
    tabs = Tabs({
      label: 'Categorías de logros', value: categoria, class: 'logros-tabs',
      tabs: [
        { id: 'todos', label: 'Todos', icon: 'logros', content: () => h('div.logros-sec', cats.map((c) => grupo(c, true))) },
        ...cats.map((c) => ({
          id: c.id, label: CORTO[c.name] ?? c.name, icon: iconoCategoria(c.id),
          badge: deCategoria(c.id).some((a) => a.isNew) ? Badge({ dot: true, class: 'logros-tabs__dot' }) : null,
          content: () => h('div.logros-sec', grupo(c, false)),
        })),
      ],
      onChange: (id) => { categoria = id; recordar(); centrarPestana(); },
    });
    cuerpo.replaceChildren(recientes, tabs);
    ctx.timeout(centrarPestana, 60); ctx.timeout(centrarPestana, 600);
    const visibles = [...(tabs.panel(categoria)?.querySelectorAll('.logros-card') ?? [])].slice(0, 9);
    fx.stagger([hero, ...recientes.querySelectorAll('.logros-new'), tabs.firstElementChild, ...visibles].filter(Boolean), { step: 34, fill: 'backwards' });
    alEstarLista();
  }

  // ?articulo= / ?logro=: se abre cuando hay datos Y la vista ya está en pantalla (el router cierra los modales al cambiar
  // de pantalla; abrirlo antes lo perdería).
  let visible = false;
  function alEstarLista() {
    if (!visible || !enfoque || !datos) return;
    const id = enfoque; enfoque = null;
    ctx.timeout(() => enfocar(id), 240);
  }

  function centrarPestana() {
    const l = tabs?.querySelector('.tabs__list');
    const activa = l?.querySelector('[aria-selected="true"]');
    if (!l || !activa || l.scrollWidth <= l.clientWidth) return;
    l.scrollLeft = activa.offsetLeft - (l.clientWidth - activa.offsetWidth) / 2;
  }
  function recordar() {
    try { history.replaceState(history.state, '', categoria === 'todos' ? '#/logros' : `#/logros?categoria=${categoria}`); } catch { /* da igual */ }
  }

  function grupo(c, conTitulo) {
    const lista = deCategoria(c.id);
    if (!lista.length) return null;
    const hechos = lista.filter((a) => a.tier > 0).length;
    return h('section.logros-group', { aria: { label: c.name } },
      h('h2.logros-group__title', artIcon(iconoCategoria(c.id)), h('span', conTitulo ? c.name : `${c.name}`), h('span.logros-group__count', `${hechos} / ${lista.length}`)),
      h('div.logros-grid', lista.map(tarjeta)));
  }

  /** Puntos de nivel: uno por cada nivel del logro, encendidos los conseguidos. */
  const puntos = (a) => (a.maxTier > 1
    ? h('span.logros-pips', { aria: { hidden: 'true' } }, a.tiers.map((t) => h('i', { class: [`logros-pips__${t.name}`, { 'is-on': t.achieved }] })))
    : null);

  const premio = (r, o = {}) => {
    const helps = helpEntries(r?.helps);
    if (!r || (!r.coins && !r.gems && !helps.length)) return null;
    return h('span', { class: ['logros-prize', o.class] },
      r.coins ? Price({ kind: 'coin', amount: r.coins }) : null,
      r.gems ? Price({ kind: 'gem', amount: r.gems }) : null,
      helps.map(([kind, n]) => h('span.logros-help', { title: helpName(kind) }, HelpArt(kind, { size: '1.6em' }), h('span', { aria: { hidden: 'true' } }, `×${n}`), h('span.sr-only', `${n} ${helpName(kind)}`))));
  };

  function tarjeta(a) {
    const siguiente = a.tiers?.[Math.min(a.tier, a.maxTier - 1)];
    const estado = a.completed ? 'Completado.' : a.tier > 0 ? `Tienes el nivel ${NOMBRE_NIVEL[a.tierName] ?? a.tier}. Siguiente: ${fmtNumber(a.progress)} de ${fmtNumber(a.target)}.` : `Aún no lo tienes: ${fmtNumber(a.progress)} de ${fmtNumber(a.target)}.`;
    const card = Card({
      pad: 'sm', class: ['logros-card', { 'is-done': a.completed, 'is-locked': a.tier === 0, 'is-new': a.isNew }],
      dataset: { logro: a.id, tier: a.tierName ?? '' },
      ariaLabel: `${a.name}. ${a.description} ${estado}`,
      onClick: () => abrir(a),
    },
    h('span.logros-card__art', insignia(a, null)),
    h('span.logros-card__text',
      h('span.logros-card__head', h('span.logros-card__name', a.name), a.isNew ? Badge({ text: '¡Nuevo!', variant: 'new' }) : null),
      h('span.logros-card__desc', a.description),
      a.completed
        ? h('span.logros-card__done', artIcon('check', { mono: true }), a.maxTier > 1 ? '¡Completado en oro!' : '¡Conseguido!')
        : h('span.logros-card__prog',
          ProgressBar({ value: a.target ? a.progress / a.target : 0, color: a.tier === 0 ? 'info' : 'accent', size: 'sm', label: `${fmtNumber(a.progress)} / ${fmtNumber(a.target)}`, ariaLabel: `Progreso: ${a.progress} de ${a.target}` })),
      h('span.logros-card__foot', puntos(a),
        a.completed ? null : h('span.logros-card__prize', h('span.logros-card__prize-label', a.maxTier > 1 && siguiente ? `${NOMBRE_NIVEL[siguiente.name]}:` : 'Premio:'), premio(siguiente?.reward)))));
    card.dataset.focusKey = `logros-${a.id}`;
    tarjetas.set(a.id, card);
    return card;
  }

  /* ------------------------------------------------------------------ */
  /* Detalle                                                             */
  /* ------------------------------------------------------------------ */
  function abrir(a) {
    const ir = destino(a.category) ?? DESTINO.aciertos;
    const fila = (t) => {
      const esSiguiente = !t.achieved && t.tier === a.tier + 1;
      return h('li.logros-step', { class: { 'is-on': t.achieved, 'is-next': esSiguiente } },
        h('span.logros-step__art', { aria: { hidden: 'true' } }, badgeEl(iconoLogro(a.id, a.category), nivelLogro(t.name), { size: null, locked: !t.achieved })),
        h('span.logros-step__text',
          h('span.logros-step__name', NOMBRE_NIVEL[t.name] ?? `Nivel ${t.tier}`),
          h('span.logros-step__goal', t.achieved ? '¡Conseguido!' : esSiguiente ? `Llevas ${fmtNumber(a.progress)} de ${fmtNumber(t.target)}` : `Meta: ${fmtNumber(t.target)}`),
          esSiguiente ? ProgressBar({ value: t.target ? a.progress / t.target : 0, color: 'accent', size: 'sm', animateIn: true, ariaLabel: `Progreso: ${a.progress} de ${t.target}` }) : null),
        h('span.logros-step__prize', premio(t.reward), t.achieved ? h('span.logros-step__paid', artIcon('check', { mono: true }), 'Cobrado') : null));
    };
    const m = openModal({
      title: a.name, size: 'md', class: 'logros-modal',
      hero: h('span.logros-modal__art', insignia(a, 150, { animated: a.tier > 0 })),
      content: [
        h('p.logros-modal__desc', a.description),
        h('ul.logros-steps', { aria: { label: 'Niveles del logro' } }, (a.tiers ?? []).map(fila)),
        a.unlocks?.length
          ? h('p.logros-modal__gifts', artIcon('regalo'), h('span', h('strong', 'También regala: '), a.unlocks.map((u) => (u.kind === 'pack' ? u.name : `${NOMBRE_TIPO[u.kind] ?? ''} «${u.name}»`.trim())).join(' · ')))
          : null,
        h('p.logros-modal__note', a.completed ? '¡Lo has completado entero!' : 'No hay que reclamar nada: el premio llega solo en cuanto lo consigues.'),
      ],
      actions: [a.completed
        ? Button({ label: '¡Genial!', size: 'lg', onClick: () => m.close() })
        : Button({ label: ir.label, icon: ir.icon, size: 'lg', class: 'logros-modal__go', onClick: () => { m.close(); ctx.navigate(ir.to); } })],
    });
    return m;
  }

  function enfocar(id) {
    const a = (datos.achievements ?? []).find((x) => x.id === id);
    if (!a) return;
    const card = tarjetas.get(id);
    card?.scrollIntoView({ block: 'center', behavior: 'auto' });
    abrir(a);
  }

  cargar();
  // Los atajos se registran al mostrarse la vista (no antes): si la pantalla anterior tenía un modal abierto mientras
  // esta se preparaba, registrarlos antes los dejaría en la capa de ese modal y se perderían al cerrarse.
  let atajos = false;
  return {
    el,
    onShow: () => {
      visible = true;
      centrarPestana();
      alEstarLista();
      if (!atajos) { atajos = true; ctx.keys({ Escape: () => ctx.back('/perfil') }); }
    },
  };
}

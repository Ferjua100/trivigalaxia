// TriviGalaxia — ZONA DE ADULTOS · #/adultos (pantalla completa; docs/API.md §17 y §18, SPEC §10)
//
//   .adultos
//     ScreenHeader            «Zona de adultos» · reloj de la sesión de adulto · «Salir de la zona de adultos»
//     ENTRADA (.adultos-entry)  Stage con Lumi (mensaje para los peques) | tarjeta de entrada (adultos/entrada.js):
//                               contraseña de adultos de la instalación → (bloqueo con cuenta atrás) · o, si el servidor no
//                               la tiene (status.configured === false), «Falta configurar la contraseña de adultos»
//     DENTRO  (.adultos-in)     navegación de secciones (vertical en escritorio, tira en móvil) | sección:
//                               Resumen · Juego online · Tiempo de juego · Monedas y contenido · Cuenta · Cuentas (todas las de
//                               alumno de la instalación) · Copia de seguridad (profes) · Privacidad · Servidor (admin)
//
// El token de adulto vive solo en memoria (adultos/sesion.js) y se cierra al salir de la pantalla. Caduca a los 10 min:
// entonces se vuelve a pedir la contraseña en un diálogo, sin perder lo que se estaba viendo, y se repite la petición pendiente.
//
//   ?seccion=<id>            abre esa sección después de poner la contraseña de adultos
//   ?seccion=cuentas&alumno=<apodo>   … y la contraseña de ese alumno (enlace de la ficha de «Mis clases»)
//   ?seccion=cuentas&clase=<id>       … solo con los alumnos de esa clase (enlace de la clase)
//   … &crear=1                         … y «Crear cuentas» abierto para esa clase

import { h, useCss, fx } from '/js/core/dom.js';
import { ScreenHeader, Stage, Button, SpeechBubble, Panel, toast, alertDialog } from '/js/ui/index.js';
import { createMascot, lumiEl, icon } from '/js/art/index.js';
import { createAdultSession, fmtClock } from './adultos/sesion.js';
import { EntryCard, passwordDialog } from './adultos/entrada.js';
import { failBox, gradeName } from './adultos/comun.js';
import { Actividad } from './adultos/actividad.js';
import { JuegoOnline, TiempoJuego } from './adultos/control.js';
import { Economia, Privacidad } from './adultos/info.js';
import { Cuenta } from './adultos/cuenta.js';
import { Cuentas } from './adultos/cuentas.js';
import { CopiaSeguridad } from './adultos/copia.js';
import { Servidor } from './adultos/admin.js';
import { GAME_NAME } from '/shared/constants.js';

let lastSection = 'actividad';          // solo en memoria: al volver a entrar en esta visita se abre la última sección

const SECTIONS = [
  { id: 'actividad', label: 'Resumen', sub: 'Actividad y progreso', icon: 'cerebro', make: (ctx, z) => Actividad(ctx, z) },
  { id: 'online', label: 'Juego online', sub: 'Con quién puede jugar', icon: 'online', make: (ctx, z) => JuegoOnline(ctx, z) },
  { id: 'tiempo', label: 'Tiempo de juego', sub: 'Aviso de descanso', icon: 'reloj', make: (ctx, z) => TiempoJuego(ctx, z) },
  { id: 'economia', label: 'Monedas y contenido', sub: 'Sin dinero real', icon: 'moneda', make: (ctx, z) => Economia(ctx, z) },
  { id: 'cuenta', label: 'Cuenta', sub: 'Contraseñas y datos', icon: 'perfil', make: (ctx, z) => Cuenta(ctx, z, { onDeleted: z.onDeleted }) },
  { id: 'cuentas', label: 'Cuentas', sub: 'Alumnos de este juego', icon: 'clase', make: (ctx, z) => Cuentas(ctx, z) },
  { id: 'copia', label: 'Copia de seguridad', sub: 'Guárdala en tu ordenador', icon: 'descargar', teacher: true, make: (ctx, z) => CopiaSeguridad(ctx, z) },
  { id: 'privacidad', label: 'Privacidad', sub: 'Qué se guarda', icon: 'escudo', make: (ctx) => Privacidad(ctx) },
  { id: 'servidor', label: 'Servidor', sub: 'Administración', icon: 'ranking', admin: true, make: (ctx) => Servidor(ctx) },
];

export default async function view(ctx) {
  await useCss('/css/views/adultos.css');
  ctx.setTitle('Zona de adultos');
  const me = ctx.session.me ?? {};

  /* ---------------- sesión de adulto ---------------- */
  let leaving = false;
  const adult = createAdultSession(ctx, { reauth: (reason) => askPasswordAgain(reason) });
  ctx.onCleanup(() => { if (!zone?.z?.deleting) adult.lock(); });

  /* ---------------- cabecera ---------------- */
  const clockNum = h('span.t-num', '10:00');
  const clock = h('span.adultos-clock', { role: 'timer', aria: { label: 'Tiempo que queda de la sesión de adulto' }, hidden: true },
    icon('reloj', { size: 22 }), h('span.adultos-clock__txt', h('span.adultos-clock__lbl', 'Sesión: '), clockNum));
  const exitBtn = Button({ label: 'Salir de la zona de adultos', icon: 'salir', variant: 'secondary', class: 'adultos-exit', onClick: () => exit() });
  const header = ScreenHeader({
    title: 'Zona de adultos', icon: 'adultos',
    subtitle: me.username ? `Cuenta de ${me.username} · ${gradeName(me.grade)}` : 'Control parental',
    back: () => exit(), backLabel: 'Salir de la zona de adultos',
    actions: [clock, exitBtn],
  });
  const main = h('div.adultos-main');
  const el = h('section.view--wide.adultos', header, main);

  async function exit() {
    if (leaving) return;
    leaving = true;
    await adult.lock();
    ctx.back('/inicio');
  }
  ctx.keys({ Escape: () => { exit(); } });

  /* ---------------- entrada ---------------- */
  let lumi = null;
  ctx.onCleanup(() => lumi?.destroy());

  async function start() {
    main.replaceChildren(h('div.adultos-entry', entryHero(), h('div.adultos-entry__card.panel.panel--glass.is-loading', h('div.adultos-step',
      h('div.skeleton.skeleton--text', { style: { width: '60%' } }), h('div.skeleton.skeleton--block', { style: { height: '12rem' } })))));
    try {
      const status = await ctx.api.get('/adults/status', { signal: ctx.signal });
      showEntry(status);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      main.replaceChildren(Panel({ pad: 'lg', class: 'adultos-entry-fail' }, failBox(ctx, e, start)));
    }
  }

  function entryHero() {
    lumi?.destroy();
    lumi = createMascot({ size: 150, mood: 'wave', bubble: 'right' });
    const bubble = SpeechBubble({ text: '¡Hola! Esta parte es para tu familia o tu profe. ¿Volvemos a jugar?', tail: 'left' });
    return Stage({ class: 'adultos-hero', tone: 'dawn', aria: { label: 'Zona de adultos' } },
      h('div.adultos-hero__kid', h('div.adultos-hero__lumi', lumi.el), h('div.adultos-hero__bubble', bubble)),
      h('div.adultos-hero__back', Button({ label: 'Volver al juego', icon: 'casa', variant: 'secondary', onClick: () => exit() })),
      h('div.adultos-hero__adult',
        h('h2.adultos-hero__title', 'Para madres, padres y docentes'),
        h('ul.adultos-hero__list',
          h('li', icon('cerebro', { size: 28 }), h('span', h('b', 'Actividad'), ' y progreso de aprendizaje')),
          h('li', icon('online', { size: 28 }), h('span', h('b', 'Juego online'), ': con quién puede jugar')),
          h('li', icon('reloj', { size: 28 }), h('span', h('b', 'Tiempo de juego'), ' y avisos de descanso')),
          h('li', icon('escudo', { size: 28 }), h('span', h('b', 'Datos'), ': descargar o borrar la cuenta')))));
  }

  function showEntry(status) {
    const hero = entryHero();
    const card = EntryCard(ctx, { status, onEnter: (res) => enter(res), onMood: (m, ms) => lumi?.setMood(m, ms) });
    const wrap = h('div.adultos-entry', hero, card);
    main.replaceChildren(wrap);
    fx.stagger([hero, card], { step: 90 });
  }

  /* ---------------- dentro ---------------- */
  let zone = null;
  async function enter(res) {
    adult.set(res);
    lumi?.destroy(); lumi = null;
    ctx.sfx.play('whoosh');
    zone = buildZone();
    main.replaceChildren(zone.el);
    clock.hidden = false;
    fx.popIn(clock, { duration: 360 });
    const open = [ctx.query.seccion, lastSection].find((id) => zone.has(id));
    zone.select(open ?? 'actividad', { focus: false });
    fx.stagger([zone.nav, zone.content], { step: 80 });
    zone.nav.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
  }

  function buildZone() {
    let overviewCache = null, learningCache = null, exportCache = null;
    const z = {
      adult,
      wantedAccount: ctx.query.alumno ?? '',
      wantedGroup: Number(ctx.query.clase) || null,
      wantedNew: ctx.query.crear === '1',
      get account() { return overviewCache?.account ?? null; },
      async overview({ fresh = false } = {}) {
        if (!overviewCache || fresh) overviewCache = await adult.get('/adults/overview');
        if (overviewCache?.account) header.setSubtitle(`Cuenta de ${overviewCache.account.username} · ${gradeName(overviewCache.account.grade)}`);
        return overviewCache;
      },
      patchOverview(p) { if (p.teacher) { isTeacher = p.teacher.enabled === true; syncTabs(); } if (overviewCache) overviewCache = { ...overviewCache, ...p, settings: { ...overviewCache.settings, ...(p.settings ?? {}) } }; },
      async learning({ fresh = false } = {}) {
        if (!learningCache || fresh || Date.now() - learningCache.at > 60_000) learningCache = { at: Date.now(), data: await adult.get('/adults/learning') };
        return learningCache.data;
      },
      async exportData({ fresh = false } = {}) {
        if (!exportCache || fresh || Date.now() - exportCache.at > 30_000) exportCache = { at: Date.now(), data: await adult.get('/adults/export', { timeout: 20000 }) };
        return exportCache.data;
      },
      onDeleted: (username) => deleted(username),
    };
    z.overview().catch(() => {});

    let isTeacher = me.isTeacher === true;      // se activa y se quita desde «Juego online», sin salir de la zona
    const can = (s) => (!s.admin || me.isAdmin) && (!s.teacher || isTeacher);
    const visible = () => SECTIONS.filter(can);
    const panes = new Map();
    const tabs = SECTIONS.map((s) => h('button.adultos-nav__item', {
      type: 'button', role: 'tab', id: `adultos-tab-${s.id}`, dataset: { id: s.id }, tabindex: '-1',
      aria: { selected: 'false', controls: `adultos-pane-${s.id}` },
      'on:click': () => { if (current !== s.id) { ctx.sfx.play('select'); select(s.id); } },
    }, h('span.adultos-nav__icon', icon(s.icon, { size: 30 })), h('span.adultos-nav__txt', h('span.adultos-nav__label', s.label), h('span.adultos-nav__sub', s.sub)),
    s.admin ? h('span.adultos-nav__admin', 'Admin') : null));
    function syncTabs() { SECTIONS.forEach((s, i) => { tabs[i].hidden = !can(s); }); }
    syncTabs();
    const list = h('div.adultos-nav__list', { role: 'tablist', aria: { label: 'Secciones de la zona de adultos', orientation: 'vertical' } }, tabs);
    list.addEventListener('keydown', (e) => {
      const ids = visible().map((s) => s.id); const i = ids.indexOf(current);
      let n = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') n = (i + 1) % ids.length;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') n = (i - 1 + ids.length) % ids.length;
      else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = ids.length - 1;
      if (n === null) return;
      e.preventDefault(); ctx.sfx.play('select'); select(ids[n]); tabs.find((t) => t.dataset.id === ids[n]).focus();
    });
    const foot = h('div.adultos-nav__foot', lumiEl({ size: 54, mood: 'happy' }),
      h('p', 'Por seguridad, la sesión de adulto se cierra sola a los ', h('b', '10 minutos'), ' y al salir de esta pantalla.'));
    const nav = h('nav.adultos-nav', { aria: { label: 'Zona de adultos' } }, list, foot);
    const content = h('div.adultos-content-host');
    const wrapEl = h('div.adultos-in', nav, content);
    let current = null;

    function select(id, { focus = true } = {}) {
      const s = visible().find((x) => x.id === id) ?? visible()[0];
      if (current && current !== s.id) panes.get(current)?.sec.leave?.();      // lo que no debe quedarse a la vista (contraseñas)
      current = s.id; lastSection = s.id;
      tabs.forEach((t) => { const on = t.dataset.id === s.id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; t.classList.toggle('is-on', on); });
      let pane = panes.get(s.id);
      const isNew = !pane;
      if (isNew) {
        const sec = s.make(ctx, z);
        pane = h('div.adultos-pane', { role: 'tabpanel', id: `adultos-pane-${s.id}`, aria: { labelledby: `adultos-tab-${s.id}` } }, sec);
        pane.sec = sec;
        panes.set(s.id, pane); content.append(pane);
      }
      for (const [pid, p] of panes) p.hidden = pid !== s.id;
      // se recargan al volver: lo que cambia sin tocar nada (actividad, servidor) si pasó un rato; los ajustes, siempre (vienen de caché)
      const stale = Date.now() - (pane.loadedAt ?? 0) > 60_000;
      if (isNew || stale || s.id === 'online' || s.id === 'tiempo' || s.id === 'copia') { pane.loadedAt = Date.now(); pane.sec.load?.(); }
      fx.settle(pane);
      const t = tabs.find((x) => x.dataset.id === s.id);
      t?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      if (focus && window.matchMedia('(max-width: 63.99rem)').matches) content.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    const reload = (id) => { const p = panes.get(id); if (p) { p.loadedAt = Date.now(); p.sec.load?.(); } };
    return { el: wrapEl, nav, content, select, reload, has: (id) => visible().some((s) => s.id === id), z };
  }

  /* ---------------- reloj y caducidad ---------------- */
  let warned = false, asking = false;
  ctx.interval(() => {
    if (!adult.token) return;
    const left = adult.remainingMs;
    clockNum.textContent = fmtClock(left);
    clock.classList.toggle('is-warn', left > 0 && left <= 60_000);
    clock.classList.toggle('is-over', left <= 0);
    if (left <= 60_000 && left > 0 && !warned) {
      warned = true;
      toast.warn('La sesión de adulto se cierra en 1 minuto. Después habrá que volver a escribir la contraseña de adultos.', { id: 'adultos-sesion', duration: 6000 });
    }
    if (left <= 0 && !asking) askPasswordAgain('expired');
  }, 1000);

  async function askPasswordAgain(reason = 'expired') {
    if (leaving) return false;
    if (asking) return asking;
    adult.expire();
    asking = passwordDialog(ctx, {
      reason,
      onUnlocked: (res) => { adult.set(res); warned = false; toast.success('Sesión renovada. Sigue donde lo dejaste.', { id: 'adultos-sesion' }); },
      onExit: () => { exit(); },
    }).finally(() => { asking = false; });
    return asking;
  }

  /* ---------------- cuenta borrada ---------------- */
  async function deleted(username) {
    leaving = true;
    adult.forget();
    ctx.sfx.play('whoosh');
    await alertDialog({
      title: 'Cuenta borrada', okLabel: 'Ir a la portada',
      message: `La cuenta «${username}» y todos sus datos se han borrado. Gracias por haber jugado en ${GAME_NAME}.`,
      hero: lumiEl({ size: 120, mood: 'wave', animated: true }),
    });
    await ctx.session.logout();
    ctx.navigate('/', { replace: true });
  }

  start();
  return {
    el,
    destroy() { lumi?.destroy(); },
  };
}

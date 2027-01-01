// TriviGalaxia — MI COLECCIÓN · #/coleccion  (acepta ?tipo=avatar|frame|theme|title|emotes, ?juego=birds|torres y ?articulo=<id>)
//
//   ScreenHeader
//   FilaJuegos          para todo · Multiplica Birds (coleccion/birds.js) · Multiplication Royale, que solo lleva a sus cartas
//   «Así te ven»        tarjeta de jugador en vivo (avatar + marco + título) y el tema · total de la colección
//                       cuando pruebas algo distinto de lo que llevas: «Equipar» / «Deshacer»
//   Tabs por tipo       contador (6/28) · filtro por rareza · «Los tienes» y «Te faltan» (en silueta, con cómo conseguirlos)
//   «Mis emotes»        va aparte: ni se ponen ni salen en «Así te ven». Sus datos y su pantalla, en coleccion/emotes.js (docs/EMOTES.md §6)
//
// Probar es gratis y al instante: tocar algo tuyo lo enseña en la tarjeta (y el tema se aplica a toda la pantalla).
// Solo se guarda al pulsar «Equipar» (POST /api/inventory/equip por cada cosa cambiada). Si sales sin confirmar,
// vuelve el tema que llevabas. Las tarjetas reutilizan los estilos de la tienda (/css/views/tienda.css).

import { h, useCss, fx, fmtNumber, plural, animate } from '/js/core/dom.js';
import { applyTheme } from '/js/core/theme.js';
import { OPEN_BY_TEACHER, isMine } from '/js/core/access.js';
import {
  ScreenHeader, Panel, Tabs, Card, Button, Price, RarityTag, Chip, Skeleton, EmptyState, ProgressBar, Segmented,
  openModal, toast, artIcon,
} from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { findItem } from '/shared/catalog.js';
import {
  CSS_PIEZAS, seccionDe, NOMBRE_TIPO, MONEDA, arteDe, ThemePreview, PlayerCard, comoSeConsigue, progresoLiga,
} from '/js/views/tienda/piezas.js';
import * as piezas from '/js/views/tienda/piezas.js';
import { misEmotes } from '/js/views/coleccion/emotes.js';
import { ChapaJuego, CSS_JUEGOS, FilaJuegos, TODO } from '/js/views/tienda/juegos.js';
import { BIRDS } from '/shared/birds/contrato.js';
import { ROYALE, ROYALE_NAME } from '/shared/royale/contrato.js';
import { blockedText, currentGame, gameAvailable } from '/js/core/games.js';
import { onControl } from '/js/core/control.js';
import { CSS_RUEDA } from '/js/views/coleccion/rueda.js';
import { emoteQuieto } from '/js/views/coleccion/dibujo.js';

/** Ruta del Camino de niveles. Se pide así, y no por su nombre, porque una pestaña abierta con la versión anterior puede
 *  tener ya en memoria su piezas.js, que no la trae (docs/CLIENT.md §4.10 quater). */
const RUTA_CAMINO = piezas.RUTA_CAMINO ?? null;

const TIPOS = [
  { kind: 'avatar', label: 'Avatares', icon: 'perfil', uno: 'avatar', falta: 'Te faltan' },
  { kind: 'frame', label: 'Marcos', icon: 'estrella', uno: 'marco', falta: 'Te faltan' },
  { kind: 'theme', label: 'Temas', icon: 'planeta', uno: 'tema', falta: 'Te faltan' },
  { kind: 'title', label: 'Títulos', icon: 'corona', uno: 'título', falta: 'Te faltan' },
];
const EMOTES = 'emotes';
const ALIAS_TIPO = { avatares: 'avatar', marcos: 'frame', temas: 'theme', titulos: 'title' };
const RAREZAS = [
  { value: 'todas', label: 'Todas' },
  { value: 'comun', label: 'Común' },
  { value: 'raro', label: 'Raro' },
  { value: 'epico', label: 'Épico' },
  { value: 'legendario', label: 'Legendario' },
];
const NOMBRE_RAREZA = { comun: 'comunes', raro: 'raros', epico: 'épicos', legendario: 'legendarios' };

export default async function coleccion(ctx) {
  await Promise.all([useCss(CSS_PIEZAS), useCss('/css/views/tienda.css'), useCss('/css/views/coleccion.css'), useCss(CSS_RUEDA), useCss(CSS_JUEGOS)]);

  let inv = null;                      // GET /api/inventory
  let tipo = ALIAS_TIPO[ctx.query.tipo] ?? (ctx.query.tipo === EMOTES || TIPOS.some((t) => t.kind === ctx.query.tipo) ? ctx.query.tipo : 'avatar');
  let rareza = 'todas';
  let enfoque = ctx.query.articulo ?? null;
  let prueba = null;                   // lo que se está probando: { avatar, frame, theme, title }
  // sin pedir nada, quien viene de jugar a Multiplica Birds ve lo suyo
  let juego = ctx.query.juego === BIRDS || ctx.query.juego === ROYALE ? ctx.query.juego : !ctx.query.juego && !ctx.query.tipo && !enfoque && currentGame().id === BIRDS ? BIRDS : TODO;
  let pajaros = null, guardaBirds = false;       // su apartado, la primera vez que se abre · apagado, pero con cosas suyas
  let guardando = false;
  let primera = true;
  let logrosP = null;
  let tabs = null, jugador = null, emotes = null;
  const rejillas = {};                 // kind → contenedor de su rejilla
  const tarjetas = new Map();          // 'kind:id' → tarjeta

  const lado = h('aside.coleccion__side', { aria: { label: 'Así te ven' } });
  const cuerpo = h('div.coleccion__main');
  const filaHost = h('div.coleccion__juegos'), reparto = h('div.coleccion__layout', lado, cuerpo);
  const el = h('section.view--wide.coleccion',
    ScreenHeader({
      title: 'Mi colección', icon: 'mochila', back: '/perfil',
      actions: [Button({ label: 'Tienda', icon: 'tienda', variant: 'secondary', size: 'sm', href: '#/tienda', class: 'coleccion__shop' })],
    }),
    filaHost, reparto);

  const me = () => ctx.session.me ?? {};
  const puesto = () => inv?.equipped ?? me().equipped ?? {};
  const lista = (kind) => inv?.items?.[kind] ?? [];
  const buscar = (kind, id) => lista(kind).find((x) => x.id === id) ?? null;
  const cambios = () => (prueba ? TIPOS.map((t) => t.kind).filter((k) => prueba[k] !== puesto()[k]) : []);
  const logros = () => (logrosP ??= ctx.api.get('/achievements', { signal: ctx.signal }).then((r) => r.achievements ?? []).catch(() => null));

  // si sales sin confirmar, vuelve el tema que llevabas
  ctx.onCleanup(() => { if (prueba && prueba.theme !== puesto().theme) applyTheme(ctx.session.me?.equipped?.theme ?? puesto().theme ?? 'galaxia'); });

  /* ------------------------------------------------------------------ */
  /* De qué juego                                                        */
  /* ------------------------------------------------------------------ */
  const juegos = () => [TODO, ...(gameAvailable(BIRDS) || guardaBirds ? [BIRDS] : []), ...(gameAvailable(ROYALE) ? [ROYALE] : [])];
  function pintarFila() {
    if (!juegos().includes(juego)) { toast.info(blockedText(juego), { id: 'coleccion-juego' }); juego = TODO; }
    filaHost.replaceChildren(...(juegos().length > 1 ? [FilaJuegos({ juegos: juegos(), value: juego, label: '¿De qué juego?', onChange: (id) => { juego = id; recordar(); pintarJuego(); } })] : []));
  }
  function pintarJuego() {
    el.classList.toggle('es-de-juego', juego !== TODO);
    if (juego === TODO) { cambiaReparto(reparto); if (inv) { centrarPestana(); ajustarLado(); } else cargar(); return; }
    if (juego === ROYALE) {
      cambiaReparto(EmptyState({ kind: 'coleccion', size: 170, title: `Tus cartas de ${ROYALE_NAME}`, text: `Las cartas, sus niveles y tus mazos están dentro de ${ROYALE_NAME}.`, action: Button({ label: 'Ver mis cartas', icon: 'escudo', href: '#/torres' }) }));
      return;
    }
    if (pajaros) { cambiaReparto(pajaros.el); return; }
    cambiaReparto(Skeleton({ variant: 'card', height: '12rem' }));
    import('/js/views/coleccion/birds.js').then(({ coleccionBirds }) => {
      if (ctx.signal.aborted) return;
      pajaros ??= coleccionBirds(ctx, { articulo: enfoque });
      enfoque = null;
      if (juego !== BIRDS) return;
      cambiaReparto(pajaros.el);
      alMostrar(() => pajaros.cargar());
    }, () => { if (juego === BIRDS) cambiaReparto(EmptyState({ kind: 'conexion', title: 'No hemos podido abrir tu colección', text: 'Comprueba el wifi y vuelve a intentarlo.', action: Button({ label: 'Reintentar', icon: 'recargar', onClick: pintarJuego }) })); });
  }
  const cambiaReparto = (nodo) => { while (filaHost.nextSibling) filaHost.nextSibling.remove(); filaHost.after(nodo); };
  /** Apagado por el profe: quien tenga algo suyo lo sigue viendo. */
  async function mirarBirds() {
    if (gameAvailable(BIRDS) || guardaBirds) return;
    const cuenta = await ctx.api.get('/birds/cuenta', { signal: ctx.signal }).then((r) => r.cuenta, () => null);
    if (cuenta && !cuenta.profe && cuenta.adornos.length) guardaBirds = true;
  }

  /* ------------------------------------------------------------------ */
  /* Datos                                                               */
  /* ------------------------------------------------------------------ */
  async function cargar() {
    pintarCarga();
    let res;
    try { res = await ctx.api.get('/inventory', { signal: ctx.signal }); }
    catch (e) {
      if (e.name === 'AbortError' || e.status === 401) return;        // sesión caducada: la app ya avisa y vuelve a la portada
      pintarError(e);
      return;
    }
    inv = res;
    prueba = { ...res.equipped };
    pintar();
  }

  function pintarCarga() {
    lado.replaceChildren(Skeleton({ variant: 'card', height: '100%', class: 'coleccion-skel__side' }));
    cuerpo.replaceChildren(h('div.coleccion-skel', { role: 'status', aria: { label: 'Cargando tu colección', busy: 'true' } },
      Skeleton({ variant: 'card', height: '3.1rem' }),
      h('div.tienda-grid', Array.from({ length: 12 }, () => Skeleton({ variant: 'card', height: '11rem' })))));
  }
  function pintarError(e) {
    lado.replaceChildren();
    el.classList.add('is-error');
    cuerpo.replaceChildren(EmptyState({
      kind: 'conexion', title: 'No hemos podido abrir tu colección',
      text: e?.isNetwork ? 'Parece que no hay conexión. Comprueba el wifi y vuelve a intentarlo.' : ctx.api.messageOf(e),
      action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => { el.classList.remove('is-error'); return cargar(); } }),
    }));
  }

  /* ------------------------------------------------------------------ */
  /* Lado: así te ven                                                    */
  /* ------------------------------------------------------------------ */
  let temaMini = null, temaNombre = null, pendiente = null, totalEl = null;

  function pintarLado() {
    const yo = me();
    jugador = PlayerCard({ username: yo.username, level: yo.level, avatar: prueba.avatar, frame: prueba.frame, title: prueba.title, class: 'coleccion-player' });
    temaMini = h('span.coleccion-theme__mini', ThemePreview(prueba.theme));
    temaNombre = h('span.coleccion-theme__name', findItem('theme', prueba.theme)?.name ?? '');
    pendiente = h('div.coleccion-pending', { hidden: true });
    totalEl = h('div.coleccion-total');
    pintarTotal();
    lado.replaceChildren(Panel({ variant: 'glass', class: 'coleccion-side' },
      h('h2.coleccion-side__title', artIcon('perfil'), h('span', 'Así te ven')),
      jugador,
      h('div.coleccion-theme', temaMini, h('span.coleccion-theme__text', h('span.coleccion-theme__label', 'Tema'), temaNombre)),
      pendiente,
      totalEl));
  }

  function pintarTotal() {
    const c = inv.counts ?? {};
    const tengo = TIPOS.reduce((n, t) => n + (c[t.kind]?.owned ?? 0), 0);
    const total = TIPOS.reduce((n, t) => n + (c[t.kind]?.total ?? 0), 0);
    const pct = total ? Math.round((tengo / total) * 100) : 0;
    totalEl.replaceChildren(
      h('div.coleccion-total__head',
        h('span.coleccion-total__label', 'Colección completa'),
        h('span.coleccion-total__pct', `${pct} %`)),
      ProgressBar({ value: total ? tengo / total : 0, color: 'ok', size: 'sm', animateIn: primera, ariaLabel: `Tienes ${tengo} de ${total} objetos` }),
      h('span.coleccion-total__sub', tengo >= total ? '¡La tienes entera! Eres un coleccionista de leyenda.' : `Tienes ${fmtNumber(tengo)} de ${fmtNumber(total)}. ¡A por el siguiente!`));
  }

  /** Barra «¿Te lo pones?»: solo aparece cuando lo que pruebas no es lo que llevas. */
  function pintarPendiente() {
    const ks = cambios();
    el.classList.toggle('has-pending', ks.length > 0);
    if (!ks.length) { pendiente.hidden = true; pendiente.replaceChildren(); return; }
    const nombres = ks.map((k) => buscar(k, prueba[k])?.name).filter(Boolean);
    const estaba = !pendiente.hidden;
    pendiente.hidden = false;
    pendiente.replaceChildren(
      h('p.coleccion-pending__text', { role: 'status' }, h('strong', 'Probando: '), nombres.join(' · ')),
      h('div.coleccion-pending__actions',
        Button({ label: 'Deshacer', variant: 'ghost', size: 'sm', sound: 'back', class: 'coleccion-pending__undo', onClick: deshacer }),
        Button({ label: 'Equipar', icon: 'check', size: 'sm', class: 'coleccion-pending__ok', onClick: equipar })));
    if (!estaba) animate(pendiente, [{ opacity: 0, transform: 'translateY(-.4rem) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'spring', fill: 'none' });
  }

  /* ------------------------------------------------------------------ */
  /* Pintar                                                              */
  /* ------------------------------------------------------------------ */
  const contador = (kind) => h('span.coleccion-count', `${inv.counts?.[kind]?.owned ?? 0}/${inv.counts?.[kind]?.total ?? lista(kind).length}`);

  function pintar() {
    tarjetas.clear();
    pintarLado();
    tabs = Tabs({
      label: 'Tipos de objetos', value: tipo, class: 'coleccion-tabs',
      tabs: [...TIPOS.map((t) => ({ id: t.kind, label: t.label, icon: t.icon, badge: contador(t.kind), content: () => panelDe(t) })),
        { id: EMOTES, label: 'Mis emotes', icon: emoteQuieto('risa', { size: null }), content: () => losEmotes().el }],
      onChange: (id) => { tipo = id; recordar(); centrarPestana(); ajustarLado(); },
    });
    const filtro = h('div.coleccion-filter',
      h('span.coleccion-filter__label', { aria: { hidden: 'true' } }, 'Rareza'),
      h('div.coleccion-filter__scroll', Segmented({ options: RAREZAS, value: rareza, size: 'sm', label: 'Filtrar por rareza', onChange: (v) => { rareza = v; TIPOS.forEach((t) => pintarRejilla(t.kind, true)); } })));
    cuerpo.replaceChildren(tabs, filtro);
    tabs.querySelector('.tabs__list')?.after(filtro);          // el filtro, entre las pestañas y su contenido
    pintarPendiente();
    ajustarLado();
    ctx.timeout(centrarPestana, 60); ctx.timeout(centrarPestana, 600);
    if (primera) {
      primera = false;
      const visibles = [...(tabs.panel(tipo)?.querySelectorAll('.tienda-card') ?? [])].slice(0, 14);
      fx.stagger([lado.firstElementChild, tabs.firstElementChild, filtro, ...visibles].filter(Boolean), { step: 36, fill: 'backwards' });
      alEstarLista();
    }
  }

  // ?articulo= / ?logro=: se abre cuando hay datos Y la vista ya está en pantalla (el router cierra los modales al cambiar
  // de pantalla; abrirlo antes lo perdería).
  let visible = false;
  const alVerse = [];
  const alMostrar = (fn) => { if (visible) fn(); else alVerse.push(fn); };
  function alEstarLista() {
    if (!visible || !enfoque || !inv) return;
    const id = enfoque; enfoque = null;
    ctx.timeout(() => enfocar(id), 240);
  }

  /** Se piden la primera vez que se abre su pestaña, no antes. */
  function losEmotes() {
    if (!emotes) {
      emotes = misEmotes(ctx);
      emotes.cuenta.then((n) => { if (n) tabs.setBadge(EMOTES, h('span.coleccion-count', n)); });
    }
    return emotes;
  }
  /** Con los emotes no hay nada que ponerse: sobran «Así te ven» y la rareza, y la pestaña ocupa todo el ancho. */
  function ajustarLado() { el.classList.toggle('es-emotes', tipo === EMOTES); }

  function centrarPestana() {
    const l = tabs?.querySelector('.tabs__list');
    const activa = l?.querySelector('[aria-selected="true"]');
    if (!l || !activa || l.scrollWidth <= l.clientWidth) return;
    l.scrollLeft = activa.offsetLeft - (l.clientWidth - activa.offsetWidth) / 2;
  }
  function recordar() {
    try { history.replaceState(history.state, '', juego === TODO ? `#/coleccion?tipo=${tipo}` : `#/coleccion?juego=${juego}`); } catch { /* da igual */ }
  }

  function panelDe(t) {
    rejillas[t.kind] = h('div.coleccion-sec');
    pintarRejilla(t.kind);
    return rejillas[t.kind];
  }

  function pintarRejilla(kind, animar = false) {
    const host = rejillas[kind];
    if (!host) return;
    const t = TIPOS.find((x) => x.kind === kind);
    const todos = lista(kind).filter((it) => rareza === 'todas' || it.rarity === rareza);
    if (!todos.length) {
      host.replaceChildren(EmptyState({
        kind: 'coleccion', size: 150, title: `No hay ${t.label.toLowerCase()} ${NOMBRE_RAREZA[rareza] ?? ''}`.trim(),
        text: 'Prueba con otra rareza: seguro que encuentras algo chulo.',
        action: Button({ label: 'Ver todas', variant: 'secondary', size: 'sm', onClick: () => { rareza = 'todas'; cuerpo.querySelector('.segmented')?.setValue('todas'); TIPOS.forEach((x) => pintarRejilla(x.kind, true)); } }),
      }));
      return;
    }
    const mios = todos.filter(isMine), abiertos = todos.filter((it) => it.byTeacher);
    const faltan = todos.filter((it) => !it.owned);
    const grupo = (titulo, icono, items) => (items.length
      ? h('section.tienda-group', { aria: { label: titulo } },
        h('h2.tienda-group__title', artIcon(icono), h('span', titulo), h('span.tienda-group__count', String(items.length))),
        h('div.tienda-grid.coleccion-grid', items.map(tarjeta)))
      : null);
    host.replaceChildren(...[
      grupo('Los tienes', 'check', mios),
      grupo(OPEN_BY_TEACHER, 'candado-abierto', abiertos),
      faltan.length ? grupo('Te faltan', 'candado', faltan)
        : (rareza === 'todas' && !abiertos.length ? h('p.coleccion-sec__done', artIcon('trofeo'), ` ¡Tienes todos los ${t.label.toLowerCase()}!`) : null)].filter(Boolean));
    if (animar) fx.stagger([...host.querySelectorAll('.tienda-card')].slice(0, 16), { step: 22, fill: 'backwards' });
  }

  /* ---------- tarjetas ---------- */
  function pie(it) {
    if (it.owned) {
      const llevas = puesto()[it.kind] === it.id;
      const probando = prueba[it.kind] === it.id;
      if (probando && !llevas) return h('span.tienda-card__foot', h('span.tienda-pill.coleccion-pill--try', 'Probando'));
      if (llevas) return h('span.tienda-card__foot', h('span.tienda-pill.tienda-pill--owned', artIcon('check', { mono: true }), 'Puesto'));
      return h('span.tienda-card__foot', h('span.tienda-pill.tienda-pill--lock', 'Probar'));
    }
    if (it.state === 'buyable' && it.price) {
      const m = MONEDA[it.price.currency] ?? MONEDA.coins;
      return h('span.tienda-card__foot', h('span.tienda-pill.tienda-pill--short', Price({ kind: m.kind, amount: it.price.amount })), h('span.tienda-card__need', 'En la tienda'));
    }
    return h('span.tienda-card__foot', h('span.tienda-pill.tienda-pill--lock', artIcon('candado'), comoSeConsigue(it.obtain).corto));
  }

  function tarjeta(it) {
    const llevas = puesto()[it.kind] === it.id;
    const probando = it.owned && prueba[it.kind] === it.id;
    const estado = it.owned ? (llevas ? 'Lo llevas puesto.' : probando ? 'Lo estás probando.' : `${it.byTeacher ? OPEN_BY_TEACHER : 'Es tuyo'}. Pulsa para probarlo.`) : `No lo tienes. ${it.howTo ?? ''}`;
    const card = Card({
      pad: 'sm', class: ['tienda-card', `tienda-card--${it.kind}`, 'coleccion-card', it.owned ? 'is-owned' : 'is-missing', { 'is-trying': probando }],
      dataset: { art: `${it.kind}:${it.id}`, rarity: it.rarity, obtain: it.obtain?.type },
      ariaLabel: `${it.name}. ${NOMBRE_TIPO[it.kind]}. ${estado}`,
      onClick: () => (it.owned ? probar(it) : abrirFaltante(it)),
    },
    h('span.tienda-card__art', arteDe(it.kind, it, { avatar: prueba.avatar ?? puesto().avatar })),
    it.kind === 'title' ? null : h('span.tienda-card__name', it.name),
    RarityTag(it.rarity),
    pie(it));
    if (it.owned) card.setAttribute('aria-pressed', String(probando));
    card.dataset.focusKey = `coleccion-${it.kind}-${it.id}`;
    tarjetas.set(`${it.kind}:${it.id}`, card);
    return card;
  }

  /** Repinta solo las tarjetas de un tipo que cambian de estado (sin perder el foco). */
  function refrescarTarjetas(kind) {
    for (const it of lista(kind)) {
      if (!it.owned) continue;
      const vieja = tarjetas.get(`${kind}:${it.id}`);
      if (!vieja?.isConnected) continue;
      const teniaFoco = document.activeElement === vieja;
      const nueva = tarjeta(it);
      vieja.replaceWith(nueva);
      if (teniaFoco) nueva.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Probar y equipar                                                    */
  /* ------------------------------------------------------------------ */
  function aplicarVista(kind) {
    if (kind === 'theme') {
      applyTheme(prueba.theme);
      temaMini.replaceChildren(ThemePreview(prueba.theme));
      temaNombre.textContent = findItem('theme', prueba.theme)?.name ?? '';
      animate(temaMini, [{ transform: 'scale(.8)' }, { transform: 'scale(1.08)', offset: .6 }, { transform: 'none' }], { duration: 380, easing: 'out', fill: 'none' });
    } else jugador.set({ [kind]: prueba[kind] });
  }

  function probar(it) {
    if (guardando) return;
    if (prueba[it.kind] === it.id) {                                 // ya es lo que se ve: un saltito y nada más
      const c = tarjetas.get(`${it.kind}:${it.id}`)?.querySelector('.tienda-card__art');
      if (c) animate(c, [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'out', fill: 'none' });
      ctx.sfx.play('pop');
      return;
    }
    prueba[it.kind] = it.id;
    ctx.sfx.play('select');
    aplicarVista(it.kind);
    refrescarTarjetas(it.kind);
    if (it.kind === 'avatar') refrescarArteMarcos();
    pintarPendiente();
  }

  // los marcos se enseñan sobre el avatar que estás probando
  function refrescarArteMarcos() {
    for (const it of lista('frame')) {
      const c = tarjetas.get(`frame:${it.id}`);
      c?.querySelector('.tienda-card__art')?.replaceChildren(arteDe('frame', it, { avatar: prueba.avatar }));
    }
  }

  function deshacer() {
    if (guardando) return;
    const ks = cambios();
    prueba = { ...puesto() };
    ks.forEach((k) => { aplicarVista(k); refrescarTarjetas(k); });
    if (ks.includes('avatar')) refrescarArteMarcos();
    pintarPendiente();
  }

  async function equipar() {
    if (guardando) return;
    const ks = cambios();
    if (!ks.length) return;
    guardando = true;
    let ok = 0, fallo = null;
    try {
      for (const k of ks) {
        try {
          const r = await ctx.api.post('/inventory/equip', { kind: k, id: prueba[k] });
          inv.equipped = r.equipped ?? { ...inv.equipped, [k]: prueba[k] };
          for (const it of lista(k)) it.equipped = it.id === inv.equipped[k];
          ok++;
        } catch (e) { fallo = e; break; }
      }
    } finally { guardando = false; }
    if (fallo && (fallo.name === 'AbortError' || fallo.status === 401)) return;
    ks.forEach(refrescarTarjetas);
    pintarPendiente();
    if (ok) {
      ctx.sfx.play('unlock');
      ctx.particles.starBurst(jugador.querySelector('.tienda-player__avatar') ?? jugador, { count: 14 });
      await ctx.session.refresh().catch(() => {});
      if (ctx.signal.aborted) return;
    }
    if (fallo) toast.error(fallo.isNetwork ? 'No hemos podido guardarlo. Prueba otra vez.' : ctx.api.messageOf(fallo));
    else toast.success('¡Equipado! Así te verán ahora.', { id: 'coleccion-equipar' });
  }

  /* ------------------------------------------------------------------ */
  /* Lo que te falta: cómo conseguirlo                                   */
  /* ------------------------------------------------------------------ */
  function abrirFaltante(it) {
    const yo = me();
    const como = comoSeConsigue(it.obtain, '/coleccion');
    const vende = it.state === 'buyable' && it.price;
    const previa = it.kind === 'theme'
      ? h('div.tienda-prev.tienda-prev--theme', ThemePreview(it.id))
      : h('div.tienda-prev', PlayerCard({ username: yo.username, level: yo.level, avatar: prueba.avatar, frame: prueba.frame, title: prueba.title, [it.kind]: it.id, class: 'tienda-player--col' }),
        h('p.tienda-prev__note', 'Así te quedaría.'));
    const texto = h('div.tienda-detail__lock-text', h('p.tienda-detail__how', it.obtain?.type === 'level' && RUTA_CAMINO ? `Se consigue en el nivel ${it.obtain.value} del Camino de niveles.` : it.howTo ?? 'Se consigue jugando.'));
    const barra = (p, etiqueta) => texto.append(ProgressBar({ value: p.target ? p.current / p.target : 0, color: 'accent', size: 'sm', label: etiqueta, animateIn: true, ariaLabel: `Tu progreso: ${etiqueta}` }));
    const p = it.progress ?? (it.obtain?.type === 'league' ? progresoLiga(it.obtain.value, yo.bestTrophies ?? yo.trophies ?? 0) : null);
    if (vende) {
      const m = MONEDA[it.price.currency] ?? MONEDA.coins;
      const tengo = yo[m.clave] ?? 0;
      const f = Math.max(0, it.price.amount - tengo);
      texto.append(f > 0
        ? h('p.tienda-detail__wait', `Te faltan ${plural(f, m.uno, m.varios)}. ¡Ya queda menos!`)
        : h('p.tienda-detail__wait', '¡Te llega! Pásate por la tienda.'));
      barra({ current: Math.min(tengo, it.price.amount), target: it.price.amount }, `${fmtNumber(Math.min(tengo, it.price.amount))} / ${fmtNumber(it.price.amount)}`);
    } else if (p) {
      barra(p, it.obtain?.type === 'level' ? `Nivel ${fmtNumber(Math.min(p.current, p.target))} de ${fmtNumber(p.target)}` : `${fmtNumber(p.current)} / ${fmtNumber(p.target)}${it.obtain?.type === 'league' ? ' trofeos' : ''}`);
    } else if (it.obtain?.type === 'achievement') {
      const espera = h('p.tienda-detail__wait', 'Mirando cómo vas…');
      texto.append(espera);
      logros().then((ls) => {
        if (!espera.isConnected) return;
        const l = ls?.find((x) => x.id === it.obtain.value);
        if (!l) { espera.remove(); return; }
        const meta = l.tiers?.[0]?.target ?? l.target;
        const llevo = l.tier > 0 ? meta : Math.min(l.progress, meta);
        espera.textContent = l.tier === 0 ? l.description : '¡Ya tienes el logro! Juega una partida y será tuyo.';
        barra({ current: llevo, target: meta }, `${fmtNumber(llevo)} / ${fmtNumber(meta)}`);
      });
    }
    const m = openModal({
      title: it.name, size: 'lg', class: 'tienda-modal coleccion-modal',
      content: h('div.tienda-detail', { dataset: { kind: it.kind } },
        previa,
        h('div.tienda-detail__info',
          h('div.tienda-detail__tags', Chip({ label: NOMBRE_TIPO[it.kind] }), ChapaJuego(it), RarityTag(it.rarity), Chip({ icon: 'candado', label: 'Aún no lo tienes' })),
          h('div.tienda-detail__state',
            h('div.tienda-detail__lock', h('span.tienda-detail__lock-icon', { aria: { hidden: 'true' } }, icon(vende ? 'tienda' : 'candado', { size: null })), texto)))),
      actions: [vende
        ? Button({ label: 'Verlo en la tienda', icon: 'tienda', size: 'lg', class: 'coleccion-modal__go', attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); ctx.navigate('/tienda', { query: { seccion: seccionDe(it.kind), articulo: it.id } }); } })
        : Button({ label: como.ir.label, icon: como.ir.icon, variant: 'secondary', size: 'lg', class: 'coleccion-modal__go', onClick: () => { m.close(); ctx.navigate(como.ir.to, { query: como.ir.query }); } })],
    });
    return m;
  }

  /** ?articulo=: va a su pestaña, lo deja a la vista y lo prueba (si es tuyo) o enseña cómo conseguirlo. */
  function enfocar(id) {
    if (tipo === EMOTES) { losEmotes().mostrar(id); return; }
    const it = buscar(tipo, id) ?? TIPOS.map((t) => buscar(t.kind, id)).find(Boolean);
    if (!it) return;
    if (tabs.value !== it.kind) { tipo = it.kind; tabs.select(it.kind); recordar(); }
    const card = tarjetas.get(`${it.kind}:${it.id}`);
    card?.scrollIntoView({ block: 'center', behavior: 'auto' });
    card?.classList.add('is-highlight');
    if (it.owned) probar(it); else abrirFaltante(it);
  }

  const abre = () => { pintarFila(); pintarJuego(); };
  if (gameAvailable(BIRDS)) abre();
  else { if (juego !== BIRDS) abre(); mirarBirds().then(() => { if (ctx.signal.aborted) return; if (juego === BIRDS) abre(); else if (guardaBirds) pintarFila(); }); }
  onControl(ctx, async () => { await mirarBirds(); if (ctx.signal.aborted) return; const antes = juego; pintarFila(); if (juego !== antes) pintarJuego(); });
  // Los atajos se registran al mostrarse la vista (no antes): si la pantalla anterior tenía un modal abierto mientras
  // esta se preparaba, registrarlos antes los dejaría en la capa de ese modal y se perderían al cerrarse.
  let atajos = false;
  return {
    el,
    onShow: () => {
      visible = true;
      alVerse.splice(0).forEach((fn) => fn());
      centrarPestana();
      alEstarLista();
      if (!atajos) { atajos = true; ctx.keys({ Escape: () => { if (juego === BIRDS && pajaros?.quitar()) return; if (juego === TODO && cambios().length) deshacer(); else ctx.back('/perfil'); } }); }
    },
  };
}

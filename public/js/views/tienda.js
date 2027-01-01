// TriviGalaxia — TIENDA · #/tienda  (acepta ?seccion=planetas|profe|avatares|guias|emotes|marcos|temas|titulos|comodines|cofres, ?juego=todo|trivia|torres|birds y ?articulo=<id>)
//
//   ScreenHeader
//   Stage «Oferta del día»      Lumi · arte con −30 % · nombre, cuenta atrás · precio y «¡La quiero!»
//   FilaJuegos                  para todo · los del Trivial · Operation Royale, que lleva a la suya · Multiplica Birds, que tiene su apartado (tienda/birds.js). Cada sección está en uno
//   Tabs                        una pestaña por sección; en cada una, tarjetas agrupadas:
//                               «A la venta» · «Se consiguen jugando» · «Ya son tuyos»
//                               «De tu profe» (kind 'custom'): paquetes hechos por los profes (docs/CONTROL.md §1.3). Un alumno
//                               solo ve la pestaña si hay alguno; un profe la ve siempre, tal como les sale a los alumnos.
//   Detalle (modal)             vista previa grande + estado + acción (comprar / cómo conseguirlo / equipar)
//
// Flujo de compra: detalle → confirmación → POST /api/shop/buy → el saldo baja en la barra superior →
// showRewards (lo comprado + logros) → planeta: «¡Planeta desbloqueado!» · cosmético: «¿Lo estrenas ya?».
// Todos los precios, saldos y estados vienen del servidor (GET /api/shop); aquí no se calcula ningún premio.

import { h, useCss, fx, wait, fmtNumber, plural, animate } from '/js/core/dom.js';
import { applyTheme } from '/js/core/theme.js';
import { ADVENTURE, ECONOMY, TRIVIA_NAME } from '/shared/constants.js';
import { findItem } from '/shared/catalog.js';
import {
  ScreenHeader, Stage, Tabs, Card, Button, LinkButton, Price, RarityTag, Chip, Skeleton, EmptyState, ProgressBar, Stepper,
  Modal, openModal, toast, showRewards, artIcon, SpeechBubble, RestingTag,
} from '/js/ui/index.js';
import { createGuide, guideEl, planetEl, chestEl, icon } from '/js/art/index.js';
import {
  CSS_PIEZAS, SECCIONES, seccionDe, NOMBRE_TIPO, MONEDA, arteDe, cofreHonesto, ThemePreview, PlayerCard, comoSeConsigue, progresoLiga,
} from '/js/views/tienda/piezas.js';
import * as piezas from '/js/views/tienda/piezas.js';
import { ChapaJuego, CSS_JUEGOS, FilaJuegos, TODO } from '/js/views/tienda/juegos.js';
import { BIRDS } from '/shared/birds/contrato.js';
import { ROYALE, ROYALE_NAME } from '/shared/royale/contrato.js';
import { blockedText, currentGame, gameAvailable } from '/js/core/games.js';
import { control, onControl, onPacksChanged } from '/js/core/control.js';
import { OPEN_BY_TEACHER } from '/js/core/access.js';
import { insigniaLogro } from '/js/views/logros/iconos.js';
import { guideNews } from '/js/online/guide-news.js';
import { emoteNews } from '/js/online/emote-news.js';
import { emoteMovido, emoteQuieto } from '/js/views/coleccion/dibujo.js';
import { losDemas } from '/js/views/coleccion/emotes.js';
import { CSS_RUEDA } from '/js/views/coleccion/rueda.js';
import { findEmote } from '/shared/emotes.js';

/** Ruta del Camino de niveles. Se pide así, y no por su nombre, porque una pestaña abierta con la versión anterior puede
 *  tener ya en memoria su piezas.js, que no la trae (docs/CLIENT.md §4.10 quater). */
const RUTA_CAMINO = piezas.RUTA_CAMINO ?? null;

/** Los planetas que estrena esta versión: salen los primeros de su grupo y con su cinta, hasta que son suyos. Se cambia al añadir otros. */
const NUEVOS = ['superheroes', 'magia', 'cine', 'videojuegos', 'musica', 'personajes', 'futbol', 'libros'];
const COSMETICOS = ['avatar', 'frame', 'theme', 'title'];
const SECCION_GUIAS = { id: 'guias', kind: 'guide', label: 'Guías' };      // docs/GUIAS.md: siempre «el guía Tuerca», que hay un avatar con ese nombre
const SECCION_EMOTES = { id: 'emotes', kind: 'emote', label: 'Emotes' };      // docs/EMOTES.md §6: como los guías, fuera del catálogo y de la oferta del día
const SECCION_PROFE = { id: 'profe', kind: 'custom', label: 'De tu profe' };
const ALIAS_SECCION = { guide: 'guias', emote: 'emotes', custom: 'profe', pack: 'planetas', packs: 'planetas', avatar: 'avatares', frame: 'marcos', theme: 'temas', title: 'titulos', powerup: 'comodines', powerups: 'comodines', chest: 'cofres', chests: 'cofres' };
/** Las secciones que solo sirven en un juego; las demás son para todos. */
const DE_TRIVIA = ['planetas', 'profe', 'comodines'];
/** Estos no salen del catálogo de la web: cada uno tiene su tienda. */
const APARTE = new Set([ROYALE, BIRDS]);
const juegoDeSeccion = (id) => (DE_TRIVIA.includes(id) ? 'trivia' : TODO);
const TEXTO_TIPO = {
  avatar: 'Tu personaje en la barra de arriba, en las salas y en las clasificaciones.',
  frame: 'Un marco que rodea tu avatar allá donde vayas.',
  theme: 'Cambia el fondo del espacio y los colores de todo el juego.',
  title: 'Aparece bajo tu nombre en tu perfil y en las partidas online.',
  guide: 'Te acompaña en lugar de Lumi en los juegos y te anima a su manera. Se juega igual con cualquiera.',
  emote: 'Un dibujo que se mueve, para mandarlo a los demás en las partidas.',
};
const GRUPOS = [
  { id: 'buyable', title: 'A la venta', icon: 'tienda' },
  { id: 'locked', title: 'Se consiguen jugando', icon: 'candado' },
  { id: 'teacher', title: OPEN_BY_TEACHER, icon: 'candado-abierto' },
  { id: 'owned', title: 'Ya son tuyos', icon: 'check' },
];
/** El grupo en el que sale: lo que un profe tiene abierto sin ser suyo va aparte. */
const grupoDe = (a) => (a.raw?.byTeacher ? 'teacher' : a.state);
/** Un paquete de profe no se lleva puesto ni tiene Campaña: se juega eligiéndolo junto a los planetas. */
const tipoDe = (a) => (a.kind === 'custom' ? 'De tu profe' : a.kind === 'guide' ? 'Guía' : a.kind === 'emote' ? 'Emote' : NOMBRE_TIPO[a.kind]);
const dibujo = (kind, it, o = {}) => (kind === 'guide' ? guideEl({ guide: it.id, size: null, mood: 'wave', animated: !!o.animated }) : kind === 'emote' ? emoteQuieto(it.id, { size: null }) : arteDe(kind, it, o));
const totalPreguntas = (a) => a.raw.questionCount ?? Object.values(a.raw.questionCounts ?? {}).reduce((x, y) => x + y, 0);
const reloj = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};

export default async function tienda(ctx) {
  await Promise.all([useCss(CSS_PIEZAS), useCss('/css/views/tienda.css'), useCss(CSS_RUEDA), useCss(CSS_JUEGOS)]);

  let shop = null;                 // respuesta de GET /api/shop
  let arts = null;                 // artículos normalizados por tipo
  let tabs = null;
  let primera = true;              // la primera pintura entra escalonada
  let comprando = false;           // candado contra dobles compras
  let enviando = false;            // la compra ya va camino del servidor: no se toca lo que hay en pantalla
  let detalle = null;              // el artículo abierto: { a, poner(nuevo), cerrar() }
  let enfoque = ctx.query.articulo ?? null;
  let seccion = ALIAS_SECCION[ctx.query.seccion] ?? (['profe', 'guias', 'emotes'].includes(ctx.query.seccion) || SECCIONES.some((s) => s.id === ctx.query.seccion) ? ctx.query.seccion : 'planetas');
  // sin pedir nada, quien viene de jugar a Multiplica Birds ve lo suyo; con ?seccion=, el juego de esa sección
  let juego = ctx.query.juego === ROYALE ? ROYALE : ctx.query.juego === BIRDS || (!ctx.query.seccion && !ctx.query.juego && !enfoque && currentGame().id === BIRDS) ? BIRDS : juegoDeSeccion(seccion);
  if (ctx.query.juego === TODO && juego !== TODO) { juego = TODO; seccion = 'avatares'; }
  let pajaros = null;              // su apartado (tienda/birds.js), la primera vez que se abre
  let logrosP = null;              // logros (para enseñar el progreso de lo que se consigue con un logro)
  let logrosLista = null;          // …ya cargados: así las tarjetas bloqueadas por logro también llevan su barrita
  let finOferta = 0, relojEl = null;
  let temaDePrueba = false;
  const tarjetas = new Map();      // 'kind:id' → nodo

  const lumi = createGuide({ size: 118, mood: 'point', bubble: 'top' });
  ctx.onCleanup(() => lumi.destroy());
  ctx.onCleanup(() => { if (temaDePrueba) applyTheme(ctx.session.me?.equipped?.theme ?? 'galaxia'); });

  const filaHost = h('div.tienda__juegos'), ofertaHost = h('div.tienda__offer');
  const cuerpo = h('div.tienda__body');
  const el = h('section.view--wide.tienda',
    ScreenHeader({
      title: 'Tienda', icon: 'tienda', back: '/inicio',
      actions: [Button({ label: 'Mi colección', icon: 'mochila', variant: 'secondary', size: 'sm', href: '#/coleccion', class: 'tienda__coll' })],
    }),
    filaHost, ofertaHost, cuerpo);

  /* ------------------------------------------------------------------ */
  /* Datos                                                               */
  /* ------------------------------------------------------------------ */
  const me = () => ctx.session.me ?? {};
  const saldo = (currency) => shop?.wallet?.[currency] ?? me()[currency] ?? 0;
  const logros = () => (logrosP ??= ctx.api.get('/achievements', { signal: ctx.signal }).then((r) => r.achievements ?? []).catch(() => null));

  /** Pestañas que tocan: la de los profes, justo después de los planetas y solo si hay algo que enseñar. */
  const todas = () => [SECCIONES[0], ...(arts?.custom.length || me().isTeacher ? [SECCION_PROFE] : []), ...SECCIONES.slice(1, 2), ...(arts?.guide.length ? [SECCION_GUIAS] : []), ...(arts?.emote.length ? [SECCION_EMOTES] : []), ...SECCIONES.slice(2)];

  const secciones = () => todas().filter((s) => juegoDeSeccion(s.id) === juego);
  /** A esa sección, aunque sea de otro juego. */
  function irASeccion(id) {
    seccion = id;
    if (juego !== juegoDeSeccion(id)) { juego = juegoDeSeccion(id); pintar(); } else tabs.select(id);
    recordarSeccion();
  }

  /* ---------- de qué juego ---------- */
  function pintarFila() {
    const juegos = [TODO, 'trivia', ...[ROYALE, BIRDS].filter(gameAvailable)];
    if (APARTE.has(juego) && !gameAvailable(juego)) { toast.info(blockedText(juego), { id: `tienda-${juego}` }); juego = 'trivia'; }
    filaHost.replaceChildren(FilaJuegos({ juegos, value: juego, label: '¿De qué juego?', onChange: cambiarJuego }));
  }
  function cambiarJuego(id) {
    juego = id;
    if (!APARTE.has(id) && juegoDeSeccion(seccion) !== id) seccion = id === TODO ? 'avatares' : 'planetas';
    recordarSeccion();
    if (APARTE.has(id)) pintarAparte(); else if (shop) pintar(); else cargar();
  }
  const pintarAparte = () => (juego === ROYALE ? pintarRoyale() : pintarBirds());
  /** La tienda de este juego está dentro de él, con las mismas monedas: aquí, la puerta. */
  function pintarRoyale() {
    ofertaHost.replaceChildren();
    cuerpo.replaceChildren(EmptyState({ kind: 'tienda', size: 170, title: `La tienda de ${ROYALE_NAME}`, text: 'Cofres, cartas y adornos para tus batallas. Se pagan con estas mismas monedas.',
      action: Button({ label: 'Entrar en su tienda', icon: 'tienda', size: 'lg', href: '#/torres?abrir=tienda' }) }));
  }
  /** Su apartado pide sus datos él solo. La oferta del día es de lo demás: aquí no sale. */
  let verBirds = ctx.query.ver === 'ayudas' ? 'ayudas' : 'adornos';
  function pintarBirds() {
    ofertaHost.replaceChildren();
    if (pajaros) { cuerpo.replaceChildren(pajaros.el); pajaros.recargar(); return; }
    const hueco = Skeleton({ variant: 'card', height: '12rem' });
    cuerpo.replaceChildren(hueco);
    import('/js/views/tienda/birds.js').then(({ tiendaBirds }) => {
      if (ctx.signal.aborted) return;
      pajaros ??= tiendaBirds(ctx, { ver: verBirds, articulo: enfoque, alCambiar: (v) => { verBirds = v; recordarSeccion(); } });
      enfoque = null;
      if (juego !== BIRDS) return;
      cuerpo.replaceChildren(pajaros.el);
      alMostrar(() => pajaros.cargar());
    }, () => { if (juego === BIRDS) pintarError({ isNetwork: true }); });
  }

  function normalizar(s) {
    const por = { pack: [], custom: [], avatar: [], frame: [], theme: [], title: [], powerup: [], chest: [], guide: [], emote: [] };
    for (const p of s.packs ?? []) por.pack.push({ kind: 'pack', id: p.id, name: p.name, state: p.state, price: p.price, canAfford: p.canAfford, howTo: p.howTo, regla: p.unlock, raw: p });
    for (const p of s.teacherPacks ?? []) por.custom.push({ kind: 'custom', id: p.packId, name: p.name, state: p.state, price: { currency: 'coins', amount: p.price, base: p.price, onOffer: false }, canAfford: p.canAfford, raw: p });
    for (const k of COSMETICOS) {
      for (const it of s.items?.[k] ?? []) por[k].push({ kind: k, id: it.id, name: it.name, rarity: it.rarity, state: it.state, price: it.price, canAfford: it.canAfford, howTo: it.howTo, regla: it.obtain, equipped: it.equipped, raw: it });
    }
    for (const g of s.guides ?? []) por.guide.push({ kind: 'guide', id: g.id, name: `Guía ${g.name}`, state: g.owned ? 'owned' : 'buyable', price: { ...g.price, base: g.price?.amount, onOffer: false }, canAfford: g.canAfford, equipped: me().equipped?.guide === g.id, raw: g });
    for (const e of s.emotes ?? []) if (findEmote(e.id)) por.emote.push({ kind: 'emote', id: e.id, name: e.name, rarity: e.rarity, state: e.owned ? 'owned' : 'buyable', price: { ...e.price, base: e.price?.amount, onOffer: false }, canAfford: e.canAfford, raw: e });
    for (const p of s.powerups ?? []) por.powerup.push({ kind: 'powerup', id: p.id, name: p.name, state: p.maxQty > 0 ? 'buyable' : 'full', price: p.price, canAfford: p.canAfford, maxQty: p.maxQty, have: p.owned, desc: p.desc, multi: true, raw: p });
    for (const c of (s.chests ?? []).map((x) => cofreHonesto(x, s.packs))) por.chest.push({ kind: 'chest', id: c.id, name: c.name, state: c.state, price: c.price, canAfford: c.canAfford, maxQty: c.maxQty, howTo: c.howTo, loot: c.loot ?? [], multi: c.state === 'buyable', regla: null, raw: c });
    return por;
  }
  const esNuevo = (a) => a.kind === 'pack' && NUEVOS.includes(a.id) && (a.state === 'buyable' || !!a.raw.byTeacher);
  const buscar = (kind, id) => arts?.[kind]?.find((a) => a.id === id) ?? null;
  const falta = (a, qty = 1) => (a.price ? Math.max(0, a.price.amount * qty - saldo(a.price.currency)) : 0);

  async function cargar({ silent = false, soloSiCambia = false } = {}) {
    if (APARTE.has(juego)) { pintarAparte(); return true; }
    if (!silent) pintarCarga();
    let res;
    const conLogros = logros();          // en paralelo con la tienda: si falla, las tarjetas van sin barrita y ya está
    try { res = await ctx.api.get('/shop', { signal: ctx.signal }); logrosLista = (await conLogros) ?? logrosLista; }
    catch (e) {
      if (e.name === 'AbortError') return false;
      if (e.status === 401) return false;                 // sesión caducada: la app ya avisa y vuelve a la portada
      if (soloSiCambia) return false;                     // era un repaso de fondo: se queda lo que había
      if (silent) toast.error(ctx.api.messageOf(e)); else pintarError(e);
      return false;
    }
    const antes = firma(shop);
    shop = res; arts = normalizar(res);
    if (soloSiCambia && firma(res) === antes) return true;
    const foco = cuerpo.contains(document.activeElement) ? document.activeElement.closest('[data-focus-key], [role="tab"]') : null;
    pintar();
    if (foco && !foco.isConnected) (foco.dataset.focusKey ? cuerpo.querySelector(`[data-focus-key="${CSS.escape(foco.dataset.focusKey)}"]`) : cuerpo.querySelector('[role="tab"][aria-selected="true"]'))?.focus({ preventScroll: true });
    if (!enviando) ponerAlDia();
    return true;
  }
  const firma = (s) => (s ? JSON.stringify([s.packs, s.teacherPacks, s.offer?.kind, s.offer?.id]) : '');

  /** Un profe ha tocado algo con el detalle abierto: se enseña lo de ahora (precio incluido) o, si ya no está, se cierra. */
  function ponerAlDia() {
    if (!detalle) return;
    const { a } = detalle, b = buscar(a.kind, a.id);
    if (!b) { detalle.cerrar(); toast.info(`${a.name} ya no está en la tienda por ahora.`, { id: 'tienda-cambio', icon: 'tienda' }); return; }
    if (JSON.stringify(b.raw) !== JSON.stringify(a.raw)) detalle.poner(b);
  }
  onPacksChanged(ctx, () => { if (shop && !enviando) cargar({ silent: true, soloSiCambia: true }); });

  /* ------------------------------------------------------------------ */
  /* Estados de carga y error                                            */
  /* ------------------------------------------------------------------ */
  function pintarCarga() {
    ofertaHost.replaceChildren(Skeleton({ variant: 'card', height: '9.6rem' }));
    cuerpo.replaceChildren(h('div.tienda-skel', { role: 'status', aria: { label: 'Cargando la tienda', busy: 'true' } },
      Skeleton({ variant: 'card', height: '3.1rem', class: 'tienda-skel__tabs' }),
      h('div.tienda-grid', Array.from({ length: 12 }, () => Skeleton({ variant: 'card', height: '12.6rem' })))));
  }
  function pintarError(e) {
    ofertaHost.replaceChildren();
    cuerpo.replaceChildren(EmptyState({
      kind: 'conexion', title: 'No hemos podido abrir la tienda',
      text: e?.isNetwork ? 'Parece que no hay conexión. Comprueba el wifi y vuelve a intentarlo.' : ctx.api.messageOf(e),
      action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => cargar() }),
    }));
  }

  /* ------------------------------------------------------------------ */
  /* Pintar                                                              */
  /* ------------------------------------------------------------------ */
  function pintar() {
    tarjetas.clear();
    if (APARTE.has(juego)) { pintarAparte(); return; }
    filaHost.firstElementChild?.pon(juego);
    if (!secciones().some((s) => s.id === seccion)) seccion = secciones()[0].id;       // ya no queda ningún paquete de profe
    const oferta = pintarOferta();
    tabs = Tabs({
      label: 'Secciones de la tienda', value: seccion, class: 'tienda-tabs',
      tabs: secciones().map((s) => ({ id: s.id, label: s.label, icon: iconoSeccion(s), content: () => panelDe(s) })),
      onChange: (id) => { seccion = id; recordarSeccion(); centrarPestana(); },
    });
    cuerpo.replaceChildren(tabs);
    ctx.timeout(centrarPestana, 60); ctx.timeout(centrarPestana, 600);
    if (primera) {
      primera = false;
      const visibles = [...(tabs.panel(seccion)?.querySelectorAll('.tienda-card') ?? [])].slice(0, 14);
      fx.stagger([oferta, tabs.firstElementChild, ...visibles].filter(Boolean), { step: 38, fill: 'backwards' });
      alEstarLista();
    }
  }

  /** En pantallas estrechas la barra de pestañas se desliza: deja a la vista la elegida. */
  // ?articulo= / ?logro=: se abre cuando hay datos Y la vista ya está en pantalla (el router cierra los modales al cambiar
  // de pantalla; abrirlo antes lo perdería).
  let visible = false;
  const alVerse = [];
  const alMostrar = (fn) => { if (visible) fn(); else alVerse.push(fn); };
  function alEstarLista() {
    if (!visible || !enfoque || !shop) return;
    const id = enfoque; enfoque = null;
    ctx.timeout(() => enfocar(id), 240);
  }

  function centrarPestana() {
    const lista = tabs?.querySelector('.tabs__list');
    const activa = lista?.querySelector('[aria-selected="true"]');
    if (!lista || !activa || lista.scrollWidth <= lista.clientWidth) return;
    lista.scrollLeft = activa.offsetLeft - (lista.clientWidth - activa.offsetWidth) / 2;
  }

  function iconoSeccion(s) {
    if (s.kind === 'pack') return 'planeta';
    if (s.kind === 'custom') return 'mochila';
    if (s.kind === 'avatar') return 'perfil';
    if (s.kind === 'guide') return 'amigos';
    if (s.kind === 'emote') return emoteQuieto('risa', { size: null });
    if (s.kind === 'frame') return arteDe('frame', { id: 'arcoiris' }, { avatar: me().equipped?.avatar });
    if (s.kind === 'theme') return h('span.tienda-tabs__theme', { aria: { hidden: 'true' } });
    if (s.kind === 'title') return 'corona';
    if (s.kind === 'powerup') return 'rayo';
    return 'cofre-oro';
  }

  /** Guarda la pestaña en la dirección (sin recargar la vista) para que «atrás» y recargar vuelvan a ella. */
  function recordarSeccion() {
    try { history.replaceState(history.state, '', APARTE.has(juego) ? `#/tienda?juego=${juego}${juego === BIRDS && verBirds === 'ayudas' ? '&ver=ayudas' : ''}` : `#/tienda?seccion=${seccion}`); } catch { /* da igual */ }
  }

  /** Abre el artículo pedido con ?articulo= (lo busca en su sección o, si no, en todas). */
  function enfocar(id) {
    const kindPref = secciones().find((s) => s.id === seccion)?.kind;
    const a = buscar(kindPref, id) ?? Object.keys(arts).map((k) => buscar(k, id)).find(Boolean);
    if (!a) return;
    const sec = a.kind === 'custom' ? 'profe' : a.kind === 'guide' ? 'guias' : a.kind === 'emote' ? 'emotes' : seccionDe(a.kind);
    if (tabs.value !== sec) irASeccion(sec);
    const card = tarjetas.get(`${a.kind}:${a.id}`);
    card?.scrollIntoView({ block: 'center', behavior: 'auto' });
    abrir(a);
  }

  /* ---------- oferta del día ---------- */
  function pintarOferta() {
    const o = shop.offer;
    relojEl = null;
    if (!o) {
      const vacia = Stage({ class: 'tienda-offer tienda-offer--empty', aria: { label: 'Oferta del día' } },
        h('div.tienda-offer__lumi', lumi.el),
        h('div.tienda-offer__info', h('span.tienda-offer__kicker', 'Oferta del día'), h('h2.tienda-offer__name', 'Hoy no hay oferta'), h('p.tienda-offer__sub', '¡Vuelve mañana! Cada día rebajamos una cosa distinta.')));
      lumi.setMood('idle');
      ofertaHost.replaceChildren(vacia);
      return vacia;
    }
    const a = buscar(o.kind, o.id);
    const moneda = MONEDA[o.currency] ?? MONEDA.coins;
    finOferta = performance.now() + (o.endsInMs ?? 0);
    relojEl = h('span.tienda-offer__clock', { role: 'timer', aria: { label: 'Tiempo que queda de oferta' } }, reloj(o.endsInMs ?? 0));
    const abrirOferta = () => { if (a) abrir(a); };
    const arte = h('button.tienda-offer__art', { type: 'button', class: `tienda-offer__art--${o.kind}`, aria: { label: `Ver ${o.name}` }, 'on:click': () => { ctx.sfx.play('click'); abrirOferta(); } },
      a ? arteDe(o.kind, a.raw, { avatar: me().equipped?.avatar, animated: true }) : icon('regalo', { size: null }),
      h('span.tienda-offer__burst', { aria: { hidden: 'true' } }, `−${o.discountPercent} %`));
    const cta = o.owned
      ? h('div.tienda-offer__cta', Chip({ icon: 'check', label: o.byTeacher ? OPEN_BY_TEACHER : '¡Ya es tuyo!', variant: 'ok' }), h('span.tienda-offer__hint', 'Mañana, oferta nueva'))
      : h('div.tienda-offer__cta',
        h('span.tienda-offer__price', Price({ kind: moneda.kind, amount: o.price, old: o.basePrice })),
        Button({ label: '¡La quiero!', size: 'lg', shine: true, class: 'tienda-offer__buy', onClick: abrirOferta }));
    const f = a ? falta(a) : 0;
    const frase = o.byTeacher ? `Hoy tus alumnos lo tienen a ${plural(o.price, moneda.uno, moneda.varios)}. ¡Tú no lo necesitas!`
      : o.owned ? '¡Esta ya la tienes! Mañana traigo otra oferta.'
      : f > 0 ? `¡Solo hoy! Te faltan ${plural(f, moneda.uno, moneda.varios)} para llevártelo.`
      : '¡Hoy te llega! Aprovecha, que mañana cambia.';
    lumi.setMood(o.owned ? 'happy' : 'point');
    const st = Stage({ class: 'tienda-offer', aria: { label: 'Oferta del día' }, backdrop: [h('span.tienda-offer__rays')] },
      h('div.tienda-offer__lumi', lumi.el),
      h('div.tienda-offer__bubble', SpeechBubble({ text: frase, tail: 'left' })),
      arte,
      h('div.tienda-offer__info',
        h('span.tienda-offer__kicker', 'Oferta del día'),
        h('h2.tienda-offer__name', o.name),
        h('div.tienda-offer__tags', Chip({ label: NOMBRE_TIPO[o.kind] ?? 'Artículo' }), a?.rarity ? RarityTag(a.rarity) : null, a?.kind === 'pack' ? Chip({ label: a.raw.subject }) : null),
        h('div.tienda-offer__timer', artIcon('reloj'), h('span', 'Termina en '), relojEl)),
      cta);
    ofertaHost.replaceChildren(st);
    return st;
  }
  ctx.interval(() => {
    if (!relojEl || !relojEl.isConnected) return;
    const queda = finOferta - performance.now();
    relojEl.textContent = reloj(queda);
    if (queda <= 0) { relojEl = null; cargar({ silent: true }); }
  }, 1000);

  /* ---------- paneles de cada sección ---------- */
  function panelDe(s) {
    const lista = arts[s.kind] ?? [];
    if (s.kind === 'custom' && me().isTeacher) return panelDelProfe(lista);
    if (!lista.length) {
      return EmptyState({ kind: 'coleccion', size: 170, title: 'Aquí todavía no hay nada', text: 'Vuelve pronto: seguro que llega algo nuevo.' });
    }
    if (s.kind === 'powerup') {
      return h('div.tienda-sec',
        h('p.tienda-sec__intro', artIcon('rayo'), ` Los comodines son para las partidas de ${TRIVIA_NAME}. Puedes usar hasta 3 en cada una.`),
        h('div.tienda-grid.tienda-grid--wide', lista.map(tarjeta)));
    }
    if (s.kind === 'chest') {
      const sinAbrir = ctx.store.get('meta')?.notices?.chests ?? 0;
      return h('div.tienda-sec',
        sinAbrir > 0
          ? h('div.tienda-sec__banner', h('span.tienda-sec__banner-art', chestEl('silver', { size: null })),
            h('span.tienda-sec__banner-text', `Tienes ${plural(sinAbrir, 'cofre', 'cofres')} sin abrir.`),
            Button({ label: 'Abrir cofres', size: 'sm', variant: 'info', href: '#/cofres' }))
          : h('p.tienda-sec__intro', artIcon('cofre-oro'), ' Cada cofre guarda monedas, comodines y, con suerte, objetos que no se venden.'),
        h('div.tienda-grid.tienda-grid--wide', lista.map(tarjeta)));
    }
    const intro = s.kind === 'guide' ? h('p.tienda-sec__intro', 'Te acompañan en lugar de Lumi. Los demás se consiguen jugando. ', h('a', { href: '#/guias' }, 'Ver todos los guías'))
      : s.kind === 'emote' ? h('p.tienda-sec__intro', 'Se mandan a los demás en las partidas. Toca uno para verlo moverse. ', h('a', { href: '#/coleccion?tipo=emotes' }, 'Ver mis emotes'), control.emotesOn() ? null : ' Ahora tu profe los tiene apagados en las partidas: lo que compres te espera.')
      : s.kind === 'custom' ? h('p.tienda-sec__intro', artIcon('mochila'), ` Paquetes de preguntas que han hecho los profes. Cuando son tuyos, los eliges en ${TRIVIA_NAME}, junto a los planetas.`)
      : s.kind === 'pack' ? h('p.tienda-sec__intro', artIcon('planeta'), ` Los planetas son de ${TRIVIA_NAME}: cada uno trae sus preguntas.`) : null;
    const grupos = GRUPOS.map((g) => ({ ...g, items: lista.filter((a) => grupoDe(a) === g.id).sort((a, b) => esNuevo(b) - esNuevo(a)) })).filter((g) => g.items.length);
    return h('div.tienda-sec', intro, grupos.map((g) => h('section.tienda-group', { aria: { label: g.title } },
      h('h2.tienda-group__title', artIcon(g.icon), h('span', g.title), h('span.tienda-group__count', String(g.items.length))),
      h('div.tienda-grid', g.items.map(tarjeta)))), s.kind === 'emote' ? losDemas(ctx) : null);
  }

  /** Un profe no compra paquetes: los ve como en un escaparate, con su precio y si están a la venta. */
  function panelDelProfe(lista) {
    if (!lista.length) {
      return EmptyState({
        kind: 'coleccion', size: 170, title: 'Todavía no hay paquetes de profe',
        text: 'Crea uno en «Mis paquetes» y ponlo en la tienda: tus alumnos lo verán aquí.',
        action: Button({ label: 'Mis paquetes', icon: 'editar', href: '#/paquetes' }),
      });
    }
    const grupo = (title, ico, items) => (items.length ? h('section.tienda-group', { aria: { label: title } },
      h('h2.tienda-group__title', artIcon(ico), h('span', title), h('span.tienda-group__count', String(items.length))),
      h('div.tienda-grid', items.map(tarjeta))) : null);
    return h('div.tienda-sec',
      h('div.tienda-sec__banner', h('span.tienda-sec__banner-text', 'Los alumnos ven aquí los paquetes que están a la venta. A los profes no les hace falta comprarlos.'),
        Button({ label: 'Mis paquetes', icon: 'editar', size: 'sm', variant: 'info', href: '#/paquetes' }),
        Button({ label: 'Panel del profe', icon: 'ajustes', size: 'sm', variant: 'secondary', href: '#/panel' })),
      grupo('A la venta', 'tienda', lista.filter((a) => a.raw.on)),
      grupo('Fuera de la tienda', 'pausa', lista.filter((a) => !a.raw.on)));
  }

  const mini = (p) => h('span.tienda-mini', { role: 'img', aria: { label: `${fmtNumber(p.current)} de ${fmtNumber(p.target)}` } },
    h('span.tienda-mini__fill', { style: { '--p': Math.max(0, Math.min(1, p.target ? p.current / p.target : 0)) } }));

  /** Progreso hacia un logro (de la lista de GET /api/achievements, si ya ha llegado): primer nivel del logro. */
  function progresoLogro(id) {
    const l = logrosLista?.find((x) => x.id === id);
    if (!l) return null;
    const meta = l.tiers?.[0]?.target ?? l.target;
    return meta > 0 ? { current: l.tier > 0 ? meta : Math.min(l.progress ?? 0, meta), target: meta } : null;
  }
  /** Progreso hacia algo que no se vende (lo que el servidor ya da, los trofeos para las ligas o el logro que lo regala). */
  function progresoDe(a) {
    if (a.kind === 'pack') {
      const u = a.raw.unlockProgress;
      if (u?.type === 'achievement') return progresoLogro(u.value ?? a.regla?.value);
      return u && ['level', 'stars', 'streak'].includes(u.type) ? { current: u.current, target: u.target } : null;
    }
    if (a.raw?.progress) return a.raw.progress;
    // la liga cuenta por tu MEJOR marca de trofeos (como el servidor al regalarlo)
    if (a.regla?.type === 'league') return progresoLiga(a.regla.value, me().bestTrophies ?? me().trophies ?? 0);
    if (a.regla?.type === 'achievement') return progresoLogro(a.regla.value);
    return null;
  }
  const unidad = (a) => ({ level: 'nivel', stars: 'estrellas', streak: 'días', league: 'trofeos' }[a.regla?.type] ?? '');

  /** Precio de algo: en los paquetes de profe, 0 monedas es «Gratis». */
  const precio = (a, o = {}) => (a.price.amount === 0 ? h('span.tienda-free', 'Gratis') : Price({ kind: MONEDA[a.price.currency].kind, amount: a.price.amount, ...o }));

  function estadoTexto(a) {
    if (a.kind === 'custom' && me().isTeacher) return a.raw.on ? `A la venta. ${a.price.amount ? `Cuesta ${plural(a.price.amount, 'moneda', 'monedas')}` : 'Es gratis'}.` : 'Fuera de la tienda.';
    if (a.raw?.off) return 'Es tuyo. Descansando: tu profe lo ha apagado por ahora.';
    if (a.price?.amount === 0 && a.state === 'buyable') return 'Es gratis.';
    if (a.state === 'owned') return a.equipped ? 'Lo llevas puesto.' : a.raw?.byTeacher ? `${OPEN_BY_TEACHER}.` : 'Ya es tuyo.';
    if (a.price && (a.state === 'buyable')) {
      const m = MONEDA[a.price.currency];
      const f = falta(a);
      return `Cuesta ${plural(a.price.amount, m.uno, m.varios)}${a.multi ? ' cada uno' : ''}.${f > 0 ? ` Te faltan ${fmtNumber(f)}.` : ''}`;
    }
    if (a.state === 'full') return 'Ya no te caben más.';
    return a.howTo ?? '';
  }

  function pie(a) {
    if (a.kind === 'custom' && me().isTeacher) return h('span.tienda-card__foot', a.raw.on ? h('span.tienda-pill.tienda-pill--price', precio(a)) : h('span.tienda-pill.tienda-pill--lock', 'Sin vender'));
    if (a.raw?.off) return h('span.tienda-card__foot', RestingTag());
    if (a.raw?.byTeacher && !a.equipped) return h('span.tienda-card__foot', h('span.tienda-pill.tienda-pill--open', 'Abierto'));
    if (a.state === 'owned') return h('span.tienda-card__foot', h('span.tienda-pill.tienda-pill--owned', artIcon('check', { mono: true }), a.equipped ? 'Puesto' : 'Tuyo'));
    if (a.state === 'full') return h('span.tienda-card__foot', h('span.tienda-pill.tienda-pill--lock', 'Al máximo'));
    if (a.state === 'buyable' && a.price) {
      const m = MONEDA[a.price.currency];
      const f = falta(a);
      return h('span.tienda-card__foot',
        h('span', { class: ['tienda-pill', f > 0 ? 'tienda-pill--short' : 'tienda-pill--price'] },
          precio(a, { old: a.price.onOffer ? a.price.base : undefined, short: f > 0 })),
        f > 0 ? h('span.tienda-card__need', `Te faltan ${fmtNumber(f)}`) : null);
    }
    const como = comoSeConsigue(a.regla);
    const p = progresoDe(a);
    return h('span.tienda-card__foot',
      h('span.tienda-pill.tienda-pill--lock', artIcon('candado'), como.corto),
      p ? mini(p) : null);
  }

  function tarjeta(a) {
    const sub = a.kind === 'pack' ? h('span.tienda-card__sub', a.raw.subject)
      : a.kind === 'custom' ? h('span.tienda-card__sub', plural(totalPreguntas(a), 'pregunta', 'preguntas'))
      : a.kind === 'powerup' ? h('span.tienda-card__sub', a.desc)
      : a.kind === 'chest' ? h('span.tienda-card__sub', a.loot[0] ?? '')
      : a.rarity ? RarityTag(a.rarity) : null;
    const card = Card({
      pad: 'sm', class: ['tienda-card', `tienda-card--${a.kind}`, `is-${a.state}`, { 'is-off': a.raw?.off }],
      dataset: { art: `${a.kind}:${a.id}`, rarity: a.rarity ?? (a.kind === 'chest' ? { wood: 'comun', silver: 'raro', gold: 'legendario' }[a.id] : null) },
      ribbon: a.price?.onOffer && a.state === 'buyable' ? '−30 %' : esNuevo(a) ? 'Nuevo' : null,
      ariaLabel: `${a.name}. ${tipoDe(a)}. ${esNuevo(a) ? 'Nuevo. ' : ''}${estadoTexto(a)}`,
      onClick: () => abrir(a),
    },
    h('span.tienda-card__art', dibujo(a.kind, a.raw, { avatar: me().equipped?.avatar })),
    a.kind === 'title' ? null : h('span.tienda-card__name', a.name),
    sub,
    a.kind === 'powerup' ? h('span.tienda-card__have', `Tienes ${fmtNumber(a.have ?? 0)}`) : null,
    pie(a));
    card.dataset.focusKey = `tienda-${a.kind}-${a.id}`;
    tarjetas.set(`${a.kind}:${a.id}`, card);
    return card;
  }

  /* ------------------------------------------------------------------ */
  /* Detalle del artículo                                                */
  /* ------------------------------------------------------------------ */
  let emoteVivo = null;            // el de la ventana abierta: al cerrarla deja de moverse
  function vistaPrevia(a) {
    const yo = me();
    const jugador = (extra) => PlayerCard({ username: yo.username, level: yo.level, avatar: yo.equipped?.avatar, frame: yo.equipped?.frame, title: yo.equipped?.title, class: 'tienda-player--col', ...extra });
    switch (a.kind) {
      case 'custom':
      case 'pack': return h('div.tienda-prev.tienda-prev--pack', planetEl(a.raw, { size: null, animated: true, face: true, title: a.name }));
      case 'avatar': return h('div.tienda-prev', jugador({ avatar: a.id }), h('p.tienda-prev__note', 'Así te verán, con tu marco puesto.'));
      case 'frame': return h('div.tienda-prev', jugador({ frame: a.id }), h('p.tienda-prev__note', 'Así queda en tu avatar.'));
      case 'title': return h('div.tienda-prev', jugador({ title: a.id }), h('p.tienda-prev__note', 'Así se lee bajo tu nombre.'));
      case 'theme': {
        const probar = LinkButton({
          label: 'Probarlo en toda la pantalla',
          onClick: () => { temaDePrueba = true; applyTheme(a.id); probar.textContent = '¡Mira detrás! Al cerrar vuelve tu tema.'; },
        });
        return h('div.tienda-prev.tienda-prev--theme', ThemePreview(a.id), a.state === 'owned' && a.equipped ? null : probar);
      }
      case 'guide': return h('div.tienda-prev.tienda-prev--icon', dibujo('guide', a.raw, { animated: true }));
      case 'emote': emoteVivo = emoteMovido(a.id, { size: null }); return h('div.tienda-prev.tienda-prev--emote', h('span.em-burbuja', emoteVivo));      // se mueve antes de comprarlo
      case 'powerup': return h('div.tienda-prev.tienda-prev--icon', icon(a.id, { size: null, title: a.name }));
      case 'chest': return h('div.tienda-prev.tienda-prev--icon', chestEl(a.id, { size: null, animated: true, title: a.name }));
      default: return h('div.tienda-prev');
    }
  }

  function abrir(a) {
    const m0 = MONEDA[a.price?.currency] ?? MONEDA.coins;
    let qty = 1;
    const estado = h('div.tienda-detail__state');
    const info = h('div.tienda-detail__info',
      h('div.tienda-detail__tags', Chip({ label: tipoDe(a) }), ChapaJuego(a), a.rarity ? RarityTag(a.rarity) : null, a.kind === 'pack' ? Chip({ icon: 'cerebro', label: a.raw.subject }) : null,
        a.price?.onOffer && a.state === 'buyable' ? Chip({ icon: 'regalo', label: 'Oferta de hoy', variant: 'accent' }) : null),
      descripcion(a),
      estado);
    const m = Modal({
      title: a.name, size: 'lg', class: 'tienda-modal',
      content: h('div.tienda-detail', { dataset: { kind: a.kind } }, vistaPrevia(a), info),
      actions: [],
    });
    const abierto = detalle = { a, poner: (b) => { a = abierto.a = b; confirmando?.close(false); render(); }, cerrar: () => { confirmando?.close(false); m.close(); } };
    const vivo = emoteVivo; emoteVivo = null;
    m.closed.then(() => { vivo?.destroy(); if (detalle === abierto) detalle = null; if (temaDePrueba) { temaDePrueba = false; applyTheme(ctx.session.me?.equipped?.theme ?? 'galaxia'); } });

    const irA = (ir) => { m.close(); if (ir.query?.seccion && ir.to === '/tienda') irASeccion(ir.query.seccion); else ctx.navigate(ir.to, { query: ir.query }); };

    // el selector de cantidad se crea una vez: al repintar no pierde el foco
    const filaCantidad = a.multi && a.state === 'buyable'
      ? h('div.tienda-detail__qty',
        h('span.tienda-detail__qty-label', h('span', '¿Cuántos quieres?'),
          a.kind === 'powerup' ? h('span.tienda-detail__have', `Ahora tienes ${fmtNumber(a.have ?? 0)}`) : null),
        Stepper({ label: 'Cantidad', value: 1, min: 1, max: Math.max(1, a.maxQty ?? 1), onChange: (v) => { qty = v; render(); } }))
      : null;

    function render() {
      /* --- escaparate del profe --- */
      if (a.kind === 'custom' && me().isTeacher) {
        estado.replaceChildren(h('p.tienda-detail__how', artIcon(a.raw.on ? 'tienda' : 'pausa'), a.raw.on ? h('span', 'A la venta por ', h('strong', a.price.amount ? plural(a.price.amount, 'moneda', 'monedas') : 'nada: es gratis'), '.') : ' Ahora mismo no está en la tienda: los alumnos no lo ven ni lo juegan.'));
        m.setActions([
          a.raw.mine ? Button({ label: 'Editarlo', icon: 'editar', variant: 'secondary', onClick: () => { m.close(); ctx.navigate('/paquetes/:id', { params: { id: a.raw.id } }); } }) : null,
          Button({ label: 'Probarlo', icon: 'jugar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); jugarlo(a); } }),
        ].filter((b, i) => b && (i === 0 || !a.raw.off)));
        return;
      }
      /* --- tuyo, pero apagado por ahora --- */
      if (a.raw?.off && a.state === 'owned') {
        estado.replaceChildren(h('p.tienda-detail__how', artIcon('pausa'), ' Está descansando: tu profe lo ha apagado por ahora. Sigue siendo tuyo y volverá cuando lo encienda.'));
        m.setActions([Button({ label: 'Vale', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })]);
        return;
      }
      /* --- ya es tuyo --- */
      if (a.state === 'owned') {
        const deProfe = a.raw?.byTeacher, como = a.howTo ?? (a.price ? `Se compra en la tienda por ${plural(a.price.amount, m0.uno, m0.varios)}.` : '');
        estado.replaceChildren(h('p.tienda-detail__ok', artIcon('check'), a.equipped ? ' ¡Lo llevas puesto!' : deProfe ? ` ${OPEN_BY_TEACHER}` : ' ¡Ya es tuyo!'),
          deProfe && como ? h('p.tienda-detail__how', h('b', 'En la cuenta de un alumno: '), `${como[0].toLowerCase()}${como.slice(1)}`) : '');
        if (a.kind === 'custom') m.setActions([Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); jugarlo(a); } })]);
        else if (a.kind === 'guide') m.setActions([Button({ label: 'Ver los guías', size: 'lg', onClick: () => { m.close(); ctx.navigate('/guias'); } })]);
        else if (a.kind === 'emote') m.setActions([Button({ label: 'Ver mis emotes', size: 'lg', onClick: () => { m.close(); ctx.navigate('/coleccion', { query: { tipo: 'emotes' } }); } })]);
        else if (a.kind === 'pack') m.setActions([Button({ label: 'Ir al planeta', icon: 'aventura', size: 'lg', onClick: () => { m.close(); ctx.navigate('/planeta/:id', { params: { id: a.id } }); } })]);
        else if (a.equipped) m.setActions([Button({ label: 'Ver mi colección', icon: 'mochila', variant: 'secondary', onClick: () => { m.close(); ctx.navigate('/coleccion', { query: { tipo: a.kind } }); } })]);
        else m.setActions([Button({ label: '¡Ponérmelo!', icon: 'check', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: async () => { if (await equipar(a)) m.close(); } })]);
        return;
      }
      /* --- no caben más comodines --- */
      if (a.state === 'full') {
        estado.replaceChildren(h('p.tienda-detail__how', artIcon('info'), ` Ya tienes ${fmtNumber(a.have)}: no te caben más. ¡Úsalos en tus partidas!`));
        m.setActions([Button({ label: '¡A jugar!', icon: 'jugar', onClick: () => { m.close(); ctx.navigate('/jugar'); } })]);
        return;
      }
      /* --- se vende --- */
      if (a.state === 'buyable' && a.price) {
        const total = a.price.amount * qty;
        const f = falta(a, qty);
        const linea = h('div.tienda-detail__price',
          h('span.tienda-detail__price-label', a.multi && qty > 1 ? `Total por ${qty}` : 'Precio'),
          precio(a, { amount: total, old: a.price.onOffer ? a.price.base : undefined, short: f > 0 }));
        const nodos = [];
        if (filaCantidad) nodos.push(filaCantidad);
        nodos.push(linea);
        if (f > 0) {
          nodos.push(h('div.tienda-detail__short',
            h('p', { role: 'status' }, `Te faltan ${plural(f, m0.uno, m0.varios)}. ¡Ya queda menos!`),
            ProgressBar({ value: saldo(a.price.currency) / total, color: m0.kind === 'gem' ? 'info' : 'coin', size: 'sm', ariaLabel: `Tienes ${fmtNumber(saldo(a.price.currency))} de ${fmtNumber(total)}` })));
        }
        estado.replaceChildren(...nodos);
        if (f > 0) {
          m.setActions([Button({ label: `Cómo ganar ${m0.varios}`, icon: m0.kind === 'gem' ? 'gema' : 'moneda', size: 'lg', variant: 'info', class: 'tienda-detail__earn', onClick: () => comoGanar(a, f, total) })]);
        } else {
          m.setActions([Button({
            label: total ? 'Comprar' : '¡Lo quiero!', size: 'lg', class: 'tienda-detail__buy', attrs: { 'data-autofocus': '' },
            iconRight: total ? Price({ kind: m0.kind, amount: total }) : null,
            onClick: () => comprar(a, qty, m),
          })]);
        }
        return;
      }
      /* --- no se vende: cómo se consigue y cuánto te falta --- */
      const como = comoSeConsigue(a.regla, '/tienda');
      const caja = h('div.tienda-detail__lock', h('span.tienda-detail__lock-icon', { aria: { hidden: 'true' } }, icon('candado', { size: null })),
        h('div.tienda-detail__lock-text', h('p.tienda-detail__how', a.regla?.type === 'level' && RUTA_CAMINO ? `Se consigue en el nivel ${a.regla.value} del Camino de niveles.` : a.howTo ?? 'Se consigue jugando.')));
      const texto = caja.lastChild;
      const barra = (p, etiqueta) => texto.append(ProgressBar({ value: p.target ? p.current / p.target : 0, color: 'accent', size: 'sm', label: etiqueta, animateIn: true, ariaLabel: `Tu progreso: ${etiqueta}` }));
      const p = a.regla?.type === 'achievement' ? null : progresoDe(a);
      if (p) {
        barra(p, a.regla?.type === 'level' ? `Nivel ${fmtNumber(Math.min(p.current, p.target))} de ${fmtNumber(p.target)}` : `${fmtNumber(p.current)} / ${fmtNumber(p.target)} ${unidad(a)}`.trim());
        if (p.current >= p.target) texto.append(h('p.tienda-detail__wait', '¡Ya lo tienes a punto! Juega una partida y será tuyo.'));
      }
      else if (a.regla?.type === 'achievement') {
        const espera = h('p.tienda-detail__wait', 'Mirando cómo vas…');
        texto.append(espera);
        logros().then((lista) => {
          if (!espera.isConnected) return;
          const l = lista?.find((x) => x.id === a.regla.value);
          if (!l) { espera.remove(); return; }
          espera.textContent = l.tier === 0 ? l.description : '¡Ya tienes el logro! Juega una partida y será tuyo.';
          const meta = l.tiers?.[0]?.target ?? l.target;
          const llevo = l.tier > 0 ? meta : Math.min(l.progress, meta);
          barra({ current: llevo, target: meta }, `${fmtNumber(llevo)} / ${fmtNumber(meta)}`);
        });
      }
      estado.replaceChildren(caja);
      m.setActions([Button({ label: como.ir.label, icon: como.ir.icon, variant: 'secondary', size: 'lg', onClick: () => irA(como.ir) })]);
    }
    render();
    m.open();                      // se abre ya pintado: el foco va a la acción principal
    return m;
  }

  /** A preparar una Partida rápida con ese paquete ya elegido. */
  const jugarlo = (a) => ctx.navigate('/jugar/:mode', { params: { mode: 'classic' }, query: { paquete: a.id } });

  function descripcion(a) {
    if (a.kind === 'custom') {
      return h('div.tienda-detail__desc',
        a.raw.description ? h('p', a.raw.description) : null,
        h('div.tienda-detail__facts',
          Chip({ icon: 'ayuda', label: plural(totalPreguntas(a), 'pregunta', 'preguntas') }),
          a.raw.author ? Chip({ icon: 'perfil', label: a.raw.mine ? 'Hecho por ti' : `De ${a.raw.author}` }) : null),
        h('p.tienda-detail__where', 'Se juega en Partida rápida y en los demás modos donde eliges planetas.'));
    }
    if (a.kind === 'pack') {
      const n = totalPreguntas(a);
      return h('div.tienda-detail__desc',
        h('p', a.raw.description),
        h('div.tienda-detail__facts',
          Chip({ icon: 'ayuda', label: `${fmtNumber(n)} preguntas` }),
          Chip({ icon: 'aventura', label: `${ADVENTURE.levelsPerPlanet} niveles de Campaña` }),
          Chip({ icon: 'escudo', label: 'Un jefe final' })));
    }
    if (a.kind === 'powerup') return h('div.tienda-detail__desc', h('p', a.desc));
    if (a.kind === 'chest') {
      return h('div.tienda-detail__desc', h('p', 'Dentro puede haber:'),
        h('ul.tienda-detail__loot', a.loot.map((l) => h('li', artIcon('estrella'), h('span', l)))));
    }
    return h('div.tienda-detail__desc', h('p', TEXTO_TIPO[a.kind] ?? ''));
  }

  /* ------------------------------------------------------------------ */
  /* «Te faltan monedas»: mensaje amable con formas de ganarlas          */
  /* ------------------------------------------------------------------ */
  function comoGanar(a, cuanto, total) {
    const m0 = MONEDA[a.price.currency];
    const via = (o) => Card({ pad: 'sm', class: 'tienda-way', href: o.href, ariaLabel: `${o.title}. ${o.text}` },
      h('span.tienda-way__icon', icon(o.icon, { size: null })),
      h('span.tienda-way__text', h('span.tienda-way__title', o.title), h('span.tienda-way__sub', o.text)),
      h('span.tienda-way__go', { aria: { hidden: 'true' } }, icon('flecha-derecha', { size: null, mono: true })));
    const vias = m0.kind === 'gem'
      ? [
        via({ href: '#/recompensa-diaria', icon: 'calendario', title: 'Recompensa diaria', text: 'Cada día que entras, un premio más: en el camino hay gemas.' }),
        via({ href: RUTA_CAMINO ? `#${RUTA_CAMINO}?volver=/tienda` : '#/jugar', icon: 'flecha-arriba', title: 'Sube de nivel', text: 'Cada nivel nuevo trae gemas y un premio. ¡Míralos en el Camino!' }),
        via({ href: '#/aventura', icon: 'aventura', title: 'Campaña', text: `Vence a un jefe por primera vez: ${plural(ECONOMY.gemsBossFirstWin, 'gema', 'gemas')}.` }),
      ]
      : [
        via({ href: '#/misiones', icon: 'misiones', title: 'Misiones', text: 'Completa las de hoy y recoge tus monedas.' }),
        via({ href: '#/reto-diario', icon: 'calendario', title: 'Reto diario', text: `${fmtNumber(ECONOMY.dailyChallengeCoins)} monedas por completarlo cada día.` }),
        via({ href: '#/jugar', icon: 'jugar', title: 'Jugar una partida', text: 'Cada acierto te da monedas.' }),
      ];
    return openModal({
      title: '¡Ya casi es tuyo!', size: 'md', class: 'tienda-modal tienda-earn',
      hero: guideEl({ size: 120, mood: 'cheer', animated: true }),
      content: [
        h('p', 'Te faltan ', h('strong', plural(cuanto, m0.uno, m0.varios)), ` para ${a.multi ? 'esta compra' : a.name}. Así puedes ganarlas:`),
        ProgressBar({ value: saldo(a.price.currency) / total, color: m0.kind === 'gem' ? 'info' : 'coin', label: `${fmtNumber(saldo(a.price.currency))} / ${fmtNumber(total)}`, animateIn: true, ariaLabel: 'Lo que ya tienes' }),
        h('div.tienda-earn__list', vias),
      ],
    });
  }

  /* ------------------------------------------------------------------ */
  /* Comprar                                                             */
  /* ------------------------------------------------------------------ */
  let confirmando = null;          // el «¿Comprar…?» que está abierto (se cierra solo si cambia el precio)
  function confirmar(a, qty) {
    if (a.price.amount === 0) return Promise.resolve(true);        // gratis: no hay nada que confirmar
    const m0 = MONEDA[a.price.currency];
    const total = a.price.amount * qty;
    const tengo = saldo(a.price.currency);
    return new Promise((resolve) => {
      const abierto = performance.now();
      let m;
      const si = Button({
        label: 'Comprar', size: 'lg', class: 'tienda-confirm__ok', iconRight: Price({ kind: m0.kind, amount: total }), attrs: { 'data-autofocus': '' },
        onClick: () => { if (performance.now() - abierto < 350) return; m.close(true); },          // un doble clic rápido no confirma solo
      });
      const no = Button({ label: 'Ahora no', variant: 'ghost', sound: false, onClick: () => m.close(false) });
      m = confirmando = openModal({
        title: a.multi && qty > 1 ? `¿Comprar ${qty} × ${a.name}?` : `¿Comprar ${a.kind === 'guide' ? `el guía ${a.raw.name}` : a.kind === 'emote' ? `«${a.name}»` : a.name}?`, size: 'sm', role: 'alertdialog', closeButton: false, class: 'tienda-modal tienda-confirm',
        hero: h('span.tienda-confirm__art', { class: `tienda-confirm__art--${a.kind === 'custom' ? 'pack' : a.kind}` }, dibujo(a.kind, a.raw, { avatar: me().equipped?.avatar })),
        content: h('div.tienda-confirm__sum',
          h('div.tienda-confirm__row', h('span', 'Tienes'), Price({ kind: m0.kind, amount: tengo })),
          h('div.tienda-confirm__row', h('span', 'Cuesta'), Price({ kind: m0.kind, amount: total })),
          h('div.tienda-confirm__row.tienda-confirm__row--total', h('span', 'Te quedarán'), Price({ kind: m0.kind, amount: tengo - total }))),
        actions: [no, si],
        onClose: (r) => { confirmando = null; resolve(r === true); },
      });
    });
  }

  async function comprar(a, qty, ventana) {
    if (comprando) return;
    comprando = true;
    const precioVisto = a.price.amount;
    try {
      if (!await confirmar(a, qty)) {
        const ahora = buscar(a.kind, a.id);
        if (ahora?.price && ahora.price.amount !== precioVisto) toast.info('El precio acaba de cambiar. Míralo antes de comprar.', { id: 'tienda-cambio', icon: 'tienda' });
        return;
      }
      enviando = true;
      const yo = me();
      const antes = { xp: yo.xp ?? 0, coins: yo.coins ?? 0, gems: yo.gems ?? 0 };
      let res;
      try { res = await ctx.api.post('/shop/buy', { kind: a.kind === 'custom' ? 'pack' : a.kind, id: a.id, qty }); }
      catch (e) {
        if (e.name === 'AbortError' || e.status === 401) { if (e.status === 401) ventana.close(); return; }   // sesión caducada: la app ya avisa y vuelve a la portada
        if (ctx.api.is(e, 'not_enough_coins') || ctx.api.is(e, 'not_enough_gems')) { await cargar({ silent: true }); ventana.close(); const b = buscar(a.kind, a.id) ?? a; comoGanar(b, Math.max(1, falta(b, qty)), b.price.amount * qty); return; }
        if (ctx.api.is(e, 'already_owned')) { ventana.close(); toast(e.message, { type: 'info', icon: 'check' }); await cargar({ silent: true }); return; }
        toast.error(e.isNetwork ? 'No hemos podido hacer la compra. No se ha cobrado nada: prueba otra vez.' : ctx.api.messageOf(e));
        if (ctx.api.is(e, 'locked') || ctx.api.is(e, 'conflict') || ctx.api.is(e, 'not_found')) { ventana.close(); await cargar({ silent: true }); }
        return;
      }
      await ventana.close();
      await celebrar(a, qty, res, antes);
    } finally { comprando = enviando = false; }
  }

  async function celebrar(a, qty, res, antes) {
    const pago = res.purchase ?? {};
    const clave = MONEDA[pago.currency]?.clave ?? 'coins';
    const trasPagar = { ...antes, [clave]: Math.max(0, antes[clave] - (pago.price ?? 0)) };
    // 1. el saldo baja en la barra superior
    ctx.sfx.play('buy');
    lumi.setMood('celebrate', 2600);
    ctx.session.patch({ coins: trasPagar.coins, gems: trasPagar.gems });
    const contador = clave === 'gems' ? ctx.chrome.topbar.gems : ctx.chrome.topbar.coins;
    if (ctx.chrome.visible && pago.price) ctx.fx.floatText(`−${fmtNumber(pago.price)}`, contador, { color: 'var(--bad-hi)', size: 'lg', rise: -46 });
    const card = tarjetas.get(`${a.kind}:${a.id}`);
    if (card?.isConnected) ctx.particles.starBurst(card.querySelector('.tienda-card__art') ?? card, { count: 12 });
    await wait(850, ctx.signal).catch(() => {});
    if (ctx.signal.aborted) return;
    if (a.kind === 'guide') { await guideNews(res.rewards); if (ctx.signal.aborted) return; }      // primero el guía; lo que haya dado de más, después
    if (a.kind === 'emote') { await emoteNews(res.rewards); if (ctx.signal.aborted) return; }
    // 2. lo comprado (y los logros que haya dado), a pantalla completa. El planeta se celebra aparte, con su botón.
    const planetas = res.rewards?.packs ?? [];
    const resto = { ...res.rewards, packs: [] };
    await showRewards(resto, {
      before: trasPagar, title: '¡Compra hecha!',
      render: { achievement: insigniaLogro, item: ({ kind, id }) => (kind === 'frame' ? arteDe('frame', { id }, { avatar: me().equipped?.avatar, animated: true }) : kind === 'title' ? arteDe('title', findItem('title', id) ?? { name: id }) : null) },
    });
    // 3. los datos mandan desde el servidor
    if (res.wallet) ctx.session.patch({ coins: res.wallet.coins, gems: res.wallet.gems, xp: res.wallet.xp, level: res.wallet.level, xpInLevel: res.wallet.xpInLevel, xpToNext: res.wallet.xpToNext });
    await Promise.all([ctx.session.refresh(), cargar({ silent: true })]);
    if (ctx.signal.aborted) return;
    // 4. ¿y ahora?
    if (a.kind === 'custom') await paqueteConseguido(a);
    else if (planetas.includes(a.id) || a.kind === 'pack') await planetaDesbloqueado(a);
    else if (COSMETICOS.includes(a.kind)) await estrenar(buscar(a.kind, a.id) ?? a);
    else if (a.kind === 'chest') toast.success(qty > 1 ? `¡${qty} cofres guardados! Ábrelos cuando quieras.` : '¡Cofre guardado! Ábrelo cuando quieras.', { duration: 7000, action: { label: 'Abrir', onClick: () => ctx.navigate('/cofres') } });
    else if (a.kind !== 'guide' && a.kind !== 'emote') toast.success('¡Listo! Úsalos en tu próxima partida.', { icon: a.id });
  }

  async function paqueteConseguido(a) {
    ctx.sfx.play('unlock');
    ctx.particles.confetti({ count: 110 });
    const m = openModal({
      title: '¡Es tuyo!', size: 'md', class: 'tienda-modal tienda-unlocked',
      hero: planetEl(a.raw, { size: 190, animated: true, face: true }),
      content: h('p', h('strong', a.name), ` tiene ${plural(totalPreguntas(a), 'pregunta', 'preguntas')} de tu profe. Lo encontrarás en Jugar, junto a tus planetas.`),
      actions: [
        Button({ label: 'Seguir en la tienda', variant: 'ghost', onClick: () => m.close() }),
        Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', shine: true, class: 'tienda-unlocked__go', attrs: { 'data-autofocus': '' }, onClick: () => m.close('ir') }),
      ],
    });
    if (await m.closed === 'ir') jugarlo(a);
  }

  async function planetaDesbloqueado(a) {
    const n = totalPreguntas(a);
    ctx.sfx.play('unlock');
    ctx.particles.confetti({ count: 110 });
    const m = openModal({
      title: '¡Planeta desbloqueado!', size: 'md', class: 'tienda-modal tienda-unlocked',
      hero: planetEl(a.raw, { size: 190, animated: true, face: true }),
      content: h('p', h('strong', a.name), ` ya es tuyo. Te esperan ${fmtNumber(n)} preguntas nuevas y ${ADVENTURE.levelsPerPlanet} niveles de Campaña.`),
      actions: [
        Button({ label: 'Seguir en la tienda', variant: 'ghost', onClick: () => m.close() }),
        Button({ label: 'Ir al planeta', icon: 'aventura', size: 'lg', shine: true, class: 'tienda-unlocked__go', attrs: { 'data-autofocus': '' }, onClick: () => m.close('ir') }),
      ],
    });
    if (await m.closed === 'ir') ctx.navigate('/planeta/:id', { params: { id: a.id } });
  }

  async function estrenar(a) {
    const yo = me();
    const m = openModal({
      title: '¿Lo estrenas ya?', size: 'sm', class: 'tienda-modal tienda-wear',
      content: [
        a.kind === 'theme' ? h('div.tienda-prev.tienda-prev--theme', ThemePreview(a.id))
          : PlayerCard({ username: yo.username, level: yo.level, avatar: yo.equipped?.avatar, frame: yo.equipped?.frame, title: yo.equipped?.title, [a.kind]: a.id, class: 'tienda-player--col' }),
        h('p', h('strong', a.name), ' ya está en tu colección.'),
      ],
      actions: [
        Button({ label: 'Luego', variant: 'ghost', onClick: () => m.close() }),
        Button({ label: '¡Ponérmelo!', class: 'tienda-wear__ok', attrs: { 'data-autofocus': '' }, onClick: async () => { if (await equipar(a)) m.close(); } }),
      ],
    });
    await m.closed;
  }

  async function equipar(a) {
    try { await ctx.api.post('/inventory/equip', { kind: a.kind, id: a.id }); }
    catch (e) { if (e.name !== 'AbortError' && e.status !== 401) toast.error(ctx.api.messageOf(e)); return false; }
    temaDePrueba = false;
    ctx.sfx.play('unlock');
    await Promise.all([ctx.session.refresh(), cargar({ silent: true })]);
    toast.success(`¡${a.name} puesto!`, { id: 'equipar' });
    if (ctx.chrome.visible) animate(document.querySelector('.topbar__avatar') ?? document.body, [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 420, fill: 'none' });
    return true;
  }

  pintarFila();
  // el profe lo enciende o lo apaga con la tienda abierta
  onControl(ctx, () => { const era = juego; pintarFila(); if (juego !== era) { recordarSeccion(); if (shop) pintar(); else cargar(); } });
  cargar();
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
      if (!atajos) { atajos = true; ctx.keys({ Escape: () => ctx.back('/inicio') }); }
    },
  };
}

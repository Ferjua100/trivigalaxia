// MultiGalaxia — TIENDA, el apartado de Multiplica Birds · #/tienda?juego=birds  (acepta &ver=ayudas y &articulo=<id de adorno o de ayuda>)
//
//   Adornos | Ayudas                     cofres sin abrir, si los hay, y «¿Qué hay en los cofres?»
//   «Estás juntando»                     el adorno elegido, sus trozos y «Cambiar»
//   Para: … · Rareza: …                  filtros
//   A la venta · Se abren más adelante · Se consiguen jugando · Ya son tuyos
//
// Un adorno se consigue con monedas, con trozos (se elige uno y cada cofre trae unos cuantos) o jugando. Todo lo decide y lo cobra el servidor
// (docs/API.md §32): aquí se pinta la `cuenta` que devuelve cada llamada.
import { h, useCss, fmtNumber, plural, wait } from '/js/core/dom.js';
import { Button, Card, Chip, EmptyState, Modal, Price, ProgressBar, RarityTag, Segmented, Skeleton, openModal, rewardsEmpty, showRewards, toast, artIcon } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { insigniaLogro } from '/js/views/logros/iconos.js';
import { ADORNOS, CSS_ADORNOS, arte, cuesta, estadoDe, pideCuenta, porRareza, tarjetaAdorno, ventanaCofres } from '/js/views/birds/adornos.js';
import { CSS_PAJARO, ElegirPajaro, Pajaro, RANURAS, RAREZA, estampa, nombrePajaro, queHace, ranura } from '/js/views/birds/pajaro.js';
import { OPEN_BY_TEACHER } from '/js/core/access.js';
import { adornoPorId } from '/shared/birds/adornos.js';
import { AYUDAS, PAGOS, TOPES_AYUDA, pegaAyuda } from '/shared/birds/economia.js';
import { BIRDS_NAME } from '/shared/birds/contrato.js';
import { ChapaJuego } from '/js/views/tienda/juegos.js';

const GRUPOS = [
  { id: 'venta', title: 'A la venta', icon: 'tienda' },
  { id: 'espera', title: 'Se abren más adelante', icon: 'candado' },
  { id: 'jugando', title: 'Se consiguen jugando', icon: 'jugar' },
  { id: 'profe', title: OPEN_BY_TEACHER, icon: 'candado-abierto' },
  { id: 'tuyo', title: 'Ya son tuyos', icon: 'check' },
];
const RAREZAS = [{ value: 'todas', label: 'Todas' }, { value: 'common', label: 'Común' }, { value: 'rare', label: 'Raro' }, { value: 'epic', label: 'Épico' }, { value: 'legendary', label: 'Legendario' }];
/** Qué hace cada ayuda, con las palabras de shared/birds/economia.js para lo demás. */
const AYUDA = {
  pista: { dibujo: 'icon_bolt', que: 'Quita 2 respuestas que están mal en una multiplicación.' },
  pajaro: { dibujo: 'icon_heart', que: 'Un pájaro más para lanzar en el nivel.' },
  escudo: { dibujo: 'icon_medal', que: 'Si fallas una vez, no pierdes la racha.' },
};
/** El mismo toque, mandado dos veces porque se ha cortado la red, se cobra una. */
const nuevaClave = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, '0')).join('');

/** El apartado. `alCambiar(ver)`: se ha pasado de adornos a ayudas o al revés. */
export function tiendaBirds(ctx, { ver = 'adornos', articulo = null, alCambiar = () => {} } = {}) {
  let cuenta = null, para = 'todos', rareza = 'todas', comprando = false, enfoque = articulo, abierta = null;
  const listos = Promise.all([useCss(CSS_PAJARO), useCss(CSS_ADORNOS)]);
  const el = h('div.tienda-birds');
  const me = () => ctx.session.me ?? {}, saldo = () => me().coins ?? 0;
  const falta = (n) => Math.max(0, n - saldo());

  async function cargar() {
    el.replaceChildren(h('div.tienda-skel', { role: 'status', aria: { label: `Cargando la tienda de ${BIRDS_NAME}`, busy: 'true' } }, Skeleton({ variant: 'card', height: '3.1rem' }), h('div.tienda-grid', Array.from({ length: 8 }, () => Skeleton({ variant: 'card', height: '12.6rem' })))));
    try { [cuenta] = await Promise.all([pideCuenta(ctx), listos]); } catch (e) {
      if (e.name === 'AbortError' || e.status === 401) return;
      el.replaceChildren(EmptyState({ kind: 'conexion', title: 'No hemos podido abrir esta parte de la tienda', text: e?.isNetwork ? 'Parece que no hay conexión. Comprueba el wifi y vuelve a intentarlo.' : ctx.api.messageOf(e), action: Button({ label: 'Reintentar', icon: 'recargar', onClick: cargar }) }));
      return;
    }
    pintar();
    if (enfoque) { const id = enfoque; enfoque = null; if (AYUDAS[id]) { if (ver !== 'ayudas') cambiar('ayudas'); ctx.timeout(() => abrirAyuda(id), 200); } else if (adornoPorId(id)) { if (ver !== 'adornos') cambiar('adornos'); ctx.timeout(() => abrir(adornoPorId(id)), 200); } }
  }
  function cambiar(a) { ver = a; alCambiar(ver); pintar(); }

  /* ---------- pintar ---------- */
  const cuerpo = h('div.tb-cuerpo');
  function pintar() {
    const sinAbrir = cuenta.profe ? 0 : cuenta.cofres.length;
    el.replaceChildren(
      h('div.tb-arriba',
        Segmented({ options: [{ value: 'adornos', label: 'Adornos' }, { value: 'ayudas', label: 'Ayudas' }], value: ver, label: `Secciones de ${BIRDS_NAME}`, onChange: cambiar }),
        ver === 'adornos' && !cuenta.profe ? barraJuntar() : null,
        sinAbrir ? Button({ label: `Abrir ${plural(sinAbrir, 'cofre', 'cofres')}`, icon: 'cofre-oro', size: 'sm', variant: 'info', href: '#/birds?abrir=cofres' }) : null,
        Button({ label: '¿Qué hay en los cofres?', icon: 'ayuda', size: 'sm', variant: 'ghost', class: 'tb-que', ariaLabel: '¿Qué hay en los cofres?', onClick: () => ventanaCofres(ctx, cuenta) })),
      cuerpo);
    pintarCuerpo();
  }
  function repinta() {
    const foco = el.contains(document.activeElement) ? document.activeElement.closest('[data-focus-key]')?.dataset.focusKey : null;
    pintar();
    if (foco) el.querySelector(`[data-focus-key="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }
  function pintarCuerpo() {
    if (ver === 'ayudas') { cuerpo.replaceChildren(panelAyudas()); return; }
    const rejilla = h('div.tienda-sec');
    const filtro = (titulo, options, value, onChange) => h('div.tb-filtro__fila', Segmented({ options, value, size: 'sm', label: `Filtrar por ${titulo}`, onChange }));
    cuerpo.replaceChildren(
      h('div.tb-filtros',
        filtro('tipo', [{ value: 'todos', label: 'Todos' }, ...RANURAS.map((r) => ({ value: r.id, label: r.nombre }))], para, (v) => { para = v; pintarRejilla(rejilla); }),
        filtro('rareza', RAREZAS, rareza, (v) => { rareza = v; pintarRejilla(rejilla); })),
      rejilla);
    pintarRejilla(rejilla);
  }
  function pintarRejilla(donde) {
    const lista = ADORNOS.filter((x) => (para === 'todos' || x.ranura === para) && (rareza === 'todas' || x.rareza === rareza)).map((x) => ({ x, e: estadoDe(x, cuenta) }));
    const grupos = GRUPOS.map((g) => ({ ...g, suyos: lista.filter(({ e }) => e.grupo === g.id).sort((a, b) => porRareza(a.x, b.x)) })).filter((g) => g.suyos.length);
    donde.replaceChildren(...(grupos.length ? grupos.map((g) => h('section.tienda-group', { aria: { label: g.title } },
      h('h2.tienda-group__title', artIcon(g.icon), h('span', g.title), h('span.tienda-group__count', String(g.suyos.length))),
      h('div.tienda-grid', g.suyos.map(({ x, e }) => tarjeta(x, e)))))
      : [EmptyState({ kind: 'coleccion', size: 150, title: 'No hay ninguno así', text: 'Prueba con otra rareza o con otro tipo de adorno.' })]));
  }
  function tarjeta(x, e) {
    const { monedas, trozos } = cuesta(x), busca = cuenta.busca === x.id, f = falta(monedas ?? 0);
    const pie = e.grupo === 'tuyo' ? h('span.tienda-pill.tienda-pill--owned', artIcon('check', { mono: true }), 'Tuyo')
      : e.grupo === 'profe' ? h('span.tienda-pill.tienda-pill--open', 'Abierto')
      : e.grupo !== 'venta' ? [h('span.tienda-pill.tienda-pill--lock', artIcon('candado'), e.corto), e.avance ? h('span.tienda-card__need', `Llevas ${fmtNumber(e.avance.llevo)} de ${fmtNumber(e.avance.de)}`) : null]
      : [h('span', { class: ['tienda-pill', f ? 'tienda-pill--short' : 'tienda-pill--price'] }, Price({ kind: 'coin', amount: monedas, short: f > 0 })),
        h('span', { class: ['tienda-card__need', { 'tb-juntando': busca }] }, busca ? `Juntando: ${Math.min(cuenta.trozos, trozos)} de ${trozos}` : `o ${trozos} trozos`)];
    const estado = e.grupo === 'venta' ? `Cuesta ${plural(monedas, 'moneda', 'monedas')} o ${trozos} trozos.${f ? ` Te faltan ${fmtNumber(f)} monedas.` : ''}${busca ? ' Es el que estás juntando.' : ''}` : e.texto || e.corto;
    return tarjetaAdorno(x, { pie, estado, clase: `is-${{ tuyo: 'owned', profe: 'owned', venta: 'buyable' }[e.grupo] ?? 'locked'}`, onClick: () => abrir(x) });
  }

  /* ---------- «estás juntando» ---------- */
  function barraJuntar() {
    const x = cuenta.busca && adornoPorId(cuenta.busca);
    if (!x) {
      const quedan = ADORNOS.some((a) => estadoDe(a, cuenta).grupo === 'venta');
      return quedan ? h('div.tb-junta', h('span.tb-junta__dibujo', artIcon('estrella')), h('p.tb-junta__texto', h('strong', cuenta.trozos ? `Tienes ${cuenta.trozos} trozos. ` : 'Junta trozos para un adorno. '), 'Toca uno y pulsa «Juntar trozos». Salen en los cofres.')) : null;
    }
    const { trozos } = cuesta(x), ya = cuenta.trozos >= trozos;
    return h('div.tb-junta', { class: { 'es-ya': ya } },
      h('button.tb-junta__dibujo', { type: 'button', aria: { label: `Ver ${x.nombre}` }, 'on:click': () => { ctx.sfx.play('click'); abrir(x); } }, estampa(x.id)),
      h('div.tb-junta__texto', h('span.tb-junta__que', 'Estás juntando: ', h('strong', x.nombre)),
        ProgressBar({ value: Math.min(1, cuenta.trozos / trozos), color: 'accent', size: 'sm', ariaLabel: `${Math.min(cuenta.trozos, trozos)} de ${trozos} trozos` }),
        h('span.tb-junta__cuenta', ya ? `¡Ya tienes los ${trozos} trozos!` : `${cuenta.trozos} de ${trozos} trozos`)),
      ya ? Button({ label: '¡Me lo llevo!', size: 'sm', shine: true, onClick: () => elegir(x) }) : Button({ label: 'Cambiar', size: 'sm', variant: 'secondary', onClick: () => toast.info('Toca otro adorno y pulsa «Juntar trozos». No pierdes ninguno.', { id: 'tb-cambiar', icon: 'estrella' }) }));
  }

  /* ---------- un adorno ---------- */
  function abrir(x) {
    abierta?.close();
    let quien = x.pajaro ?? 'red';
    const figura = Pajaro({ pajaro: quien, puesto: { [x.ranura]: x.id }, vivo: true });
    const efecto = ['trail', 'impact'].includes(x.ranura);
    const aviso = h('p.tienda-prev__note', { role: 'status' }, x.pajaro ? soloDe(x) : efecto ? 'Se ve al lanzarlo.' : 'Pruébaselo al que quieras.');
    const m = Modal({
      title: x.nombre, size: 'lg', class: 'tienda-modal tb-modal',
      content: h('div.tienda-detail',
        h('div.tienda-prev.tb-prev', efecto ? h('div.tb-efecto', estampa(x.id)) : figura, aviso, efecto || x.pajaro ? null : ElegirPajaro({ value: quien, mios: cuenta.pajaros, onChange: (id) => { quien = id; ctx.sfx.play('select'); figura.pon(id, { [x.ranura]: x.id }); } })),
        h('div.tienda-detail__info',
          h('div.tienda-detail__tags', ChapaJuego({ obtain: { type: 'birds' } }), Chip({ label: ranura(x.ranura).uno }), RarityTag(RAREZA[x.rareza])),
          queHace(x.id) ? h('div.tienda-detail__desc', h('p', queHace(x.id))) : null,
          h('div.tienda-detail__state'))),
      actions: [],
    });
    abierta = m; m.closed.then(() => { if (abierta === m) abierta = null; });
    const estado = m.el.querySelector('.tienda-detail__state');
    const e = estadoDe(x, cuenta), { monedas, trozos } = cuesta(x);
    const vestir = Button({ label: 'Vestir en el juego', icon: 'jugar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); irAVestir(quien, x.id); } });
    if (e.grupo === 'tuyo' || e.grupo === 'profe') {
      estado.replaceChildren(h('p.tienda-detail__ok', artIcon('check'), e.grupo === 'tuyo' ? ' ¡Ya es tuyo!' : ` ${OPEN_BY_TEACHER}`),
        e.grupo === 'profe' ? h('p.tienda-detail__how', h('b', 'En la cuenta de un alumno: '), monedas ? `cuesta ${fmtNumber(monedas)} monedas o ${trozos} trozos.` : `${x.como[0].toLowerCase()}${x.como.slice(1)}.`) : '');
      m.setActions(esperaPajaro(x) ? [] : [vestir]);
    } else if (e.grupo === 'venta') {
      const f = falta(monedas), ya = cuenta.trozos >= trozos, busca = cuenta.busca === x.id;
      estado.replaceChildren(
        h('div.tienda-detail__price', h('span.tienda-detail__price-label', 'Precio'), Price({ kind: 'coin', amount: monedas, short: f > 0 })),
        h('div.tb-trozos', h('p', ya ? h('strong', `¡Tienes trozos de sobra! Con ${trozos} te lo llevas sin gastar monedas.`) : busca ? [h('strong', 'Es el que estás juntando. '), `Llevas ${cuenta.trozos} de ${trozos} trozos.`] : `O junta ${trozos} trozos, que salen en los cofres, y te lo llevas sin gastar monedas. Ya tienes ${cuenta.trozos}.`),
          ProgressBar({ value: Math.min(1, cuenta.trozos / trozos), color: 'accent', size: 'sm', ariaLabel: `Tienes ${Math.min(cuenta.trozos, trozos)} de ${trozos} trozos` })));
      m.setActions([
        ya ? Button({ label: `Cambiar por ${trozos} trozos`, icon: 'estrella', size: 'lg', class: 'tb-junta-ya', onClick: async () => { if (await elegir(x)) m.close(); } })
          : busca ? null : Button({ label: 'Juntar trozos', icon: 'estrella', variant: 'secondary', size: 'lg', class: 'tb-elegir', onClick: async () => { if (await elegir(x)) m.close(); } }),
        f ? Button({ label: 'Cómo ganar monedas', icon: 'moneda', variant: 'info', size: 'lg', onClick: () => comoGanar(x.nombre, monedas) })
          : Button({ label: 'Comprar', size: 'lg', class: 'tienda-detail__buy', iconRight: Price({ kind: 'coin', amount: monedas }), attrs: { 'data-autofocus': '' }, onClick: () => comprar(x, m) }),
      ].filter(Boolean));
    } else {
      estado.replaceChildren(h('div.tienda-detail__lock', h('span.tienda-detail__lock-icon', { aria: { hidden: 'true' } }, icon('candado', { size: null })),
        h('div.tienda-detail__lock-text', h('p.tienda-detail__how', e.texto), e.avance ? ProgressBar({ value: e.avance.llevo / e.avance.de, color: 'accent', size: 'sm', label: `${fmtNumber(e.avance.llevo)} / ${fmtNumber(e.avance.de)}`, ariaLabel: `Llevas ${e.avance.llevo} de ${e.avance.de}` }) : null)));
      m.setActions([Button({ label: `Ir a ${BIRDS_NAME}`, icon: 'jugar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); ctx.navigate('/birds'); } })]);
    }
    m.open();
  }
  /** Un aspecto es de un solo pájaro: si aún no lo tiene, que lo sepa antes de pagar. */
  const esperaPajaro = (x) => !!x.pajaro && !cuenta.pajaros.includes(x.pajaro);
  const soloDe = (x) => (esperaPajaro(x) ? `Es solo para ${nombrePajaro(x.pajaro)}, y aún no lo tienes.` : `Es solo para ${nombrePajaro(x.pajaro)}.`);
  const irAVestir = (pajaro, id) => ctx.navigate('/birds', { query: { abrir: 'vestir', pajaro, probar: id } });

  /** Una llamada que cobra o da algo: una cada vez, y la cuenta nueva manda. Devuelve la respuesta, o null si no ha salido. */
  async function pide(ruta, cosa) {
    if (comprando) return null;
    comprando = true;
    try {
      const r = await ctx.api.post(ruta, cosa);
      cuenta = r.cuenta ?? cuenta;
      return r;
    } catch (e) {
      if (e.name === 'AbortError' || e.status === 401) return null;
      toast.error(e.isNetwork ? 'Se ha cortado la conexión. Mira si te ha llegado antes de volver a probar.' : ctx.api.messageOf(e), { id: 'tb-fallo' });
      await pideCuenta(ctx).then((c) => { cuenta = c; repinta(); }, () => {});        // puede haber llegado aunque no volviera la respuesta, o haber cambiado algo en otra pestaña
      if (!e.isNetwork) abierta?.close();
      return null;
    } finally { comprando = false; }
  }

  async function elegir(x) {
    const r = await pide('/birds/adornos/buscar', { adorno: x.id });
    if (!r) return false;
    repinta();
    if (r.junto) { abierta?.close(); await celebrar(x, r, me()); } else { ctx.sfx.play('select'); toast.success(`Ahora juntas trozos para «${x.nombre}».`, { id: 'tb-elegido', icon: 'estrella' }); }
    return true;
  }

  function confirmar(nombre, dibujo, cuestan) {
    return new Promise((resolve) => {
      const abierto = performance.now();
      const m = openModal({
        title: `¿Comprar «${nombre}»?`, size: 'sm', role: 'alertdialog', closeButton: false, class: 'tienda-modal tienda-confirm',
        hero: h('span.tienda-confirm__art.tb-confirma', dibujo),
        content: h('div.tienda-confirm__sum', [['Tienes', saldo()], ['Cuesta', cuestan], ['Te quedarán', saldo() - cuestan]].map(([t, n], i) => h('div', { class: ['tienda-confirm__row', { 'tienda-confirm__row--total': i === 2 }] }, h('span', t), Price({ kind: 'coin', amount: n })))),
        actions: [Button({ label: 'Ahora no', variant: 'ghost', sound: false, onClick: () => m.close(false) }),
          Button({ label: 'Comprar', size: 'lg', class: 'tienda-confirm__ok', iconRight: Price({ kind: 'coin', amount: cuestan }), attrs: { 'data-autofocus': '' }, onClick: () => { if (performance.now() - abierto >= 350) m.close(true); } })],      // un doble clic no confirma solo
        onClose: (r) => resolve(r === true),
      });
    });
  }
  async function pagado(cuestan) {
    ctx.sfx.play('buy');
    ctx.session.patch({ coins: Math.max(0, saldo() - cuestan) });
    if (ctx.chrome.visible) ctx.fx.floatText(`−${fmtNumber(cuestan)}`, ctx.chrome.topbar.coins, { color: 'var(--bad-hi)', size: 'lg', rise: -46 });
    await wait(500, ctx.signal).catch(() => {});
  }
  /** Lo que haya dado de más (un logro); el saldo y lo demás, del servidor. */
  async function premios(r, antes) {
    const resto = { ...r.rewards, coins: Math.max(0, r.rewards?.coins ?? 0) };
    if (r.rewards && !rewardsEmpty(resto)) await showRewards(resto, { before: { xp: antes.xp ?? 0, coins: saldo(), gems: antes.gems ?? 0 }, render: { achievement: insigniaLogro } });
    if (!ctx.signal.aborted) await ctx.session.refresh().catch(() => {});
  }

  async function comprar(x, ventana) {
    const { monedas } = cuesta(x), antes = { ...me() };
    if (!await confirmar(x.nombre, estampa(x.id), monedas)) return;
    const r = await pide('/birds/adornos/comprar', { adorno: x.id });
    if (!r) return;
    await ventana.close();
    repinta();
    await pagado(monedas);
    if (!ctx.signal.aborted) await celebrar(x, r, antes);
  }
  async function celebrar(x, r, antes) {
    ctx.sfx.play('unlock');
    ctx.particles.confetti({ count: 90 });
    const quien = x.pajaro ?? 'red', efecto = ['trail', 'impact'].includes(x.ranura);
    const m = openModal({
      title: '¡Es tuyo!', size: 'md', class: 'tienda-modal tb-nuevo',
      content: [efecto ? h('div.tb-efecto', estampa(x.id)) : Pajaro({ pajaro: quien, puesto: { [x.ranura]: x.id }, vivo: true }), h('p', h('strong', x.nombre), ` ya está en tu colección. ${!x.pajaro ? 'Pónselo a tus pájaros en el juego.' : esperaPajaro(x) ? `Se lo podrás poner a ${nombrePajaro(x.pajaro)} cuando lo consigas.` : `Pónselo a ${nombrePajaro(x.pajaro)} en el juego.`}`)],
      actions: [Button({ label: 'Seguir en la tienda', variant: 'ghost', onClick: () => m.close() }), esperaPajaro(x) ? null : Button({ label: 'Vestir en el juego', icon: 'jugar', size: 'lg', shine: true, attrs: { 'data-autofocus': '' }, onClick: () => m.close('ir') })].filter(Boolean),
    });
    const ir = await m.closed === 'ir';
    await premios(r, antes);
    if (ir && !ctx.signal.aborted) irAVestir(quien, x.id);
  }

  /* ---------- ayudas ---------- */
  const compradas = (id) => cuenta.compradas?.[id] ?? 0;
  const PEGA = { llena: () => `Ya guardas ${TOPES_AYUDA.guardadas}: no te caben más. ¡Gasta alguna!`, hoy: () => `Hoy ya has comprado ${TOPES_AYUDA.dia}. Mañana, más.` };
  const pegaDe = (id) => { const p = pegaAyuda(id, { monedas: Infinity, compradasHoy: compradas(id), guardadas: cuenta.ayudas[id] ?? 0 }); return p === 'llena' ? PEGA.llena() : p ? PEGA.hoy() : null; };
  function panelAyudas() {
    return h('div.tienda-sec',
      h('p.tienda-sec__intro', artIcon('rayo'), h('span', `Se guardan en tu cuenta y se gastan jugando a ${BIRDS_NAME}. También salen en los cofres. Hasta ${TOPES_AYUDA.dia} de cada una al día.`)),
      h('div.tienda-grid.tienda-grid--wide', Object.entries(AYUDAS).map(([id, a]) => {
        const pega = cuenta.profe ? null : pegaDe(id), f = falta(a.precio);
        const card = Card({ pad: 'sm', class: ['tienda-card', 'tb-card', pega ? 'is-full' : 'is-buyable'], dataset: { art: `ayuda:${id}` }, ariaLabel: `${a.nombre}. ${AYUDA[id].que} ${cuenta.profe ? OPEN_BY_TEACHER : pega ?? `Cuesta ${a.precio} monedas.`}`, onClick: () => abrirAyuda(id) },
          h('span.tienda-card__art', h('img.tb-ayuda', { src: arte(AYUDA[id].dibujo), alt: '' })), h('span.tienda-card__name', a.nombre), h('span.tienda-card__sub', AYUDA[id].que),
          cuenta.profe ? null : h('span.tienda-card__have', `Tienes ${cuenta.ayudas[id] ?? 0}`),
          h('span.tienda-card__foot', cuenta.profe ? h('span.tienda-pill.tienda-pill--open', 'Abierto') : pega ? h('span.tienda-pill.tienda-pill--lock', (cuenta.ayudas[id] ?? 0) >= TOPES_AYUDA.guardadas ? 'Al máximo' : 'Mañana, más') : h('span', { class: ['tienda-pill', f ? 'tienda-pill--short' : 'tienda-pill--price'] }, Price({ kind: 'coin', amount: a.precio, short: f > 0 }))));
        card.dataset.focusKey = `ayuda-${id}`;
        return card;
      })));
  }
  function abrirAyuda(id) {
    const a = AYUDAS[id];
    let clave = nuevaClave();
    abierta?.close();
    const estado = h('div.tienda-detail__state');
    const m = Modal({ title: a.nombre, size: 'lg', class: 'tienda-modal tb-modal', actions: [],
      content: h('div.tienda-detail', h('div.tienda-prev.tienda-prev--icon', h('img.tb-ayuda.tb-ayuda--grande', { src: arte(AYUDA[id].dibujo), alt: '' })),
        h('div.tienda-detail__info', h('div.tienda-detail__tags', ChapaJuego({ obtain: { type: 'birds' } }), Chip({ label: 'Ayuda' })), h('div.tienda-detail__desc', h('p', AYUDA[id].que)), estado)) });
    abierta = m; m.closed.then(() => { if (abierta === m) abierta = null; });
    const pinta = () => {
      if (cuenta.profe) { estado.replaceChildren(h('p.tienda-detail__ok', artIcon('check'), ` ${OPEN_BY_TEACHER}`), h('p.tienda-detail__how', h('b', 'En la cuenta de un alumno: '), `cuesta ${a.precio} monedas.`)); m.setActions([Button({ label: 'Vale', size: 'lg', onClick: () => m.close() })]); return; }
      const pega = pegaDe(id), f = falta(a.precio), hoy = TOPES_AYUDA.dia - compradas(id);
      estado.replaceChildren(h('p.tb-tienes', { role: 'status' }, `Tienes ${cuenta.ayudas[id] ?? 0}.`, pega ? ` ${pega}` : ` Hoy puedes comprar ${hoy === TOPES_AYUDA.dia ? `hasta ${hoy}` : plural(hoy, 'más', 'más')}.`),
        pega ? '' : h('div.tienda-detail__price', h('span.tienda-detail__price-label', 'Precio'), Price({ kind: 'coin', amount: a.precio, short: f > 0 })));
      m.setActions([pega ? Button({ label: 'Vale', size: 'lg', onClick: () => m.close() })
        : f ? Button({ label: 'Cómo ganar monedas', icon: 'moneda', variant: 'info', size: 'lg', onClick: () => comoGanar(a.nombre, a.precio) })
        : Button({ label: 'Comprar', size: 'lg', class: 'tienda-detail__buy', iconRight: Price({ kind: 'coin', amount: a.precio }), attrs: { 'data-autofocus': '' }, onClick: async () => {
          const antes = { ...me() }, r = await pide('/birds/ayudas/comprar', { ayuda: id, clave });
          if (!r) return;
          clave = nuevaClave();
          repinta(); pinta();
          await pagado(a.precio);
          toast.success(`¡Una más! Ya tienes ${cuenta.ayudas[id]}.`, { id: 'tb-ayuda', icon: 'rayo' });
          await premios(r, antes); pinta();
        } })]);
    };
    pinta(); m.open();
  }

  /* ---------- te faltan monedas ---------- */
  function comoGanar(nombre, cuestan) {
    const via = (o) => Card({ pad: 'sm', class: 'tienda-way', href: o.href, ariaLabel: `${o.title}. ${o.text}` },
      h('span.tienda-way__icon', typeof o.icon === 'string' ? icon(o.icon, { size: null }) : o.icon), h('span.tienda-way__text', h('span.tienda-way__title', o.title), h('span.tienda-way__sub', o.text)),
      h('span.tienda-way__go', { aria: { hidden: 'true' } }, icon('flecha-derecha', { size: null, mono: true })));
    return openModal({
      title: '¡Ya casi es tuyo!', size: 'md', class: 'tienda-modal tienda-earn',
      content: [h('p', 'Te faltan ', h('strong', plural(falta(cuestan), 'moneda', 'monedas')), ` para «${nombre}». Las monedas son las mismas en todos los juegos:`),
        ProgressBar({ value: saldo() / cuestan, color: 'coin', label: `${fmtNumber(saldo())} / ${fmtNumber(cuestan)}`, ariaLabel: 'Lo que ya tienes' }),
        h('div.tienda-earn__list',
          via({ href: '#/birds', icon: h('img', { src: arte('bird_red'), alt: '' }), title: `Jugar a ${BIRDS_NAME}`, text: `Un nivel nuevo: ${PAGOS.estrella} monedas por estrella y ${PAGOS.operacion} por cada multiplicación bien.` }),
          via({ href: '#/misiones', icon: 'misiones', title: 'Misiones', text: 'Completa las de hoy y recoge tus monedas.' }),
          via({ href: '#/reto-diario', icon: 'calendario', title: 'Reto diario', text: 'Un premio cada día.' }))],
    });
  }

  return { el, cargar, recargar: () => (cuenta ? pideCuenta(ctx).then((c) => { cuenta = c; repinta(); }, () => {}) : cargar()) };
}

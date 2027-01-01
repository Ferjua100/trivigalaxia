// MultiGalaxia — MI COLECCIÓN, el apartado de Multiplica Birds · #/coleccion?juego=birds  (acepta &articulo=<id de adorno>)
//
//   Probador         un pájaro, a quién vestir y lo que se está probando · «Vestir en el juego»
//   Álbum            lo que va completo de cada cosa y «Abrir el álbum» (está dentro del juego: es la memoria de lo jugado)
//   Adornos          por tipo, con su cuenta: los suyos, para probárselos; los que faltan, en sombra y con cómo se consiguen
//
// Aquí se prueba, no se guarda: lo que lleva puesto cada pájaro vive en la partida, y se cambia dentro del juego.
import { h, useCss, fmtNumber } from '/js/core/dom.js';
import { Button, Chip, EmptyState, Panel, ProgressBar, RarityTag, Segmented, Skeleton, openModal, artIcon } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { gameAvailable, blockedText } from '/js/core/games.js';
import { OPEN_BY_TEACHER } from '/js/core/access.js';
import { ADORNOS, CSS_ADORNOS, arte, cuesta, estadoDe, pideCuenta, porRareza, tarjetaAdorno } from '/js/views/birds/adornos.js';
import { CSS_PAJARO, ElegirPajaro, Pajaro, RANURAS, RAREZA, estampa, nombrePajaro, queHace, ranura } from '/js/views/birds/pajaro.js';
import { ChapaJuego } from '/js/views/tienda/juegos.js';
import { adornoPorId } from '/shared/birds/adornos.js';
import { BIRDS, BIRDS_NAME } from '/shared/birds/contrato.js';
import { GUARIDAS, HALLAZGOS, MUNDOS, NIVELES, PAJAROS } from '/shared/birds/niveles.js';
import { jefesVencidos } from '/shared/birds/progreso.js';

const JEFES = new Set(NIVELES.map((l) => l.jefe).filter(Boolean)).size + GUARIDAS.length;
const RAREZAS = [{ value: 'todas', label: 'Todas' }, { value: 'common', label: 'Común' }, { value: 'rare', label: 'Raro' }, { value: 'epic', label: 'Épico' }, { value: 'legendary', label: 'Legendario' }];

export function coleccionBirds(ctx, { articulo = null } = {}) {
  let cuenta = null, tipo = 'hat', rareza = 'todas', quien = 'red', puesto = {}, enfoque = articulo;
  let figura = null, quienes = null, lleva = null, rejilla = null;
  const listos = Promise.all([useCss(CSS_PAJARO), useCss(CSS_ADORNOS)]);
  const lado = h('aside.coleccion__side', { aria: { label: 'Probador' } }), cuerpo = h('div.coleccion__main');
  const el = h('div.coleccion__layout.cb', lado, cuerpo);
  const tiene = (x) => cuenta.profe || cuenta.adornos.includes(x.id);

  async function cargar() {
    lado.replaceChildren(Skeleton({ variant: 'card', height: '100%', class: 'coleccion-skel__side' }));
    cuerpo.replaceChildren(h('div.coleccion-skel', { role: 'status', aria: { label: 'Cargando tu colección', busy: 'true' } }, Skeleton({ variant: 'card', height: '3.1rem' }), h('div.tienda-grid', Array.from({ length: 8 }, () => Skeleton({ variant: 'card', height: '11rem' })))));
    try { [cuenta] = await Promise.all([pideCuenta(ctx), listos]); } catch (e) {
      if (e.name === 'AbortError' || e.status === 401) return;
      lado.replaceChildren();
      cuerpo.replaceChildren(EmptyState({ kind: 'conexion', title: 'No hemos podido abrir tu colección', text: e?.isNetwork ? 'Parece que no hay conexión. Comprueba el wifi y vuelve a intentarlo.' : ctx.api.messageOf(e), action: Button({ label: 'Reintentar', icon: 'recargar', onClick: cargar }) }));
      return;
    }
    const x = enfoque && adornoPorId(enfoque);
    if (x) tipo = x.ranura;
    else if (!cuenta.profe) tipo = RANURAS.find((r) => ADORNOS.some((a) => a.ranura === r.id && tiene(a)))?.id ?? tipo;       // lo primero que se ve, algo suyo
    pintar();
    if (x) { enfoque = null; ctx.timeout(() => toca(x), 200); }
  }

  function pintar() {
    const encendido = gameAvailable(BIRDS);
    figura = Pajaro({ pajaro: quien, puesto, vivo: true, clase: 'cb-figura' });
    quienes = ElegirPajaro({ value: quien, mios: cuenta.pajaros, onChange: (id) => { ctx.sfx.play('select'); const s = adornoPorId(puesto.skin); if (s?.pajaro && s.pajaro !== id) puesto = { ...puesto, skin: null }; quien = id; viste(); } });
    lleva = h('div.cb-lleva');
    lado.replaceChildren(Panel({ variant: 'glass', class: 'coleccion-side cb-lado' },
      figura, h('div.cb-lado__resto', quienes, lleva,
        encendido ? Button({ label: 'Vestir en el juego', icon: 'jugar', size: 'sm', class: 'cb-vestir', onClick: () => ctx.navigate('/birds', { query: { abrir: 'vestir', pajaro: quien, ...(Object.values(puesto).some(Boolean) ? { probar: Object.values(puesto).filter(Boolean).join(',') } : {}) } }) })
          : h('p.cb-apagado', artIcon('pausa'), ` ${blockedText(BIRDS)} Todo lo tuyo te espera.`))));
    const cuantos = ADORNOS.filter(tiene).length;
    rejilla = h('div.coleccion-sec');
    cuerpo.replaceChildren(album(encendido),
      h('div.cb-cabeza', h('h2.cb-titulo', 'Adornos'), h('span.coleccion-count', `${cuantos} de ${ADORNOS.length}`), h('div.tb-filtro__fila', Segmented({ options: RAREZAS, value: rareza, size: 'sm', label: 'Filtrar por rareza', onChange: (v) => { rareza = v; pintarRejilla(); } }))),
      h('div.tb-filtro__fila.cb-tipos', Segmented({ value: tipo, size: 'sm', label: 'Tipo de adorno', onChange: (v) => { tipo = v; pintarRejilla(); },
        options: RANURAS.map((r) => { const suyos = ADORNOS.filter((a) => a.ranura === r.id); return { value: r.id, label: r.nombre, sub: `${suyos.filter(tiene).length}/${suyos.length}` }; }) })),
      rejilla);
    pintarRejilla(); pintarLleva();
  }

  /* ---------- el álbum ---------- */
  function album(encendido) {
    const d = cuenta.dichos ?? {};
    const cosas = [['Pájaros', cuenta.pajaros.length, PAJAROS.length], ['Jefes', jefesVencidos(cuenta.estrellas, cuenta.guaridas).length, JEFES], ['Enemigos', d.enemigos ?? 0, HALLAZGOS.enemigos], ['Mundos', cuenta.mundos.length, MUNDOS.length]];
    return h('section.cb-album', { aria: { label: 'Álbum' } },
      h('img.cb-album__dibujo', { src: arte('menu_album'), alt: '' }),
      h('div.cb-album__cosas', cosas.map(([que, n, de]) => h('div.cb-cosa', h('span.cb-cosa__que', que), h('strong.cb-cosa__n', `${fmtNumber(Math.min(n, de))}/${de}`), ProgressBar({ value: Math.min(1, n / de), color: 'ok', size: 'sm', ariaLabel: `${que}: ${n} de ${de}` })))),
      encendido ? Button({ label: 'Abrir el álbum', icon: 'mochila', size: 'sm', variant: 'info', href: '#/birds?abrir=album' }) : null);
  }

  /* ---------- los adornos ---------- */
  function pintarRejilla() {
    const todos = ADORNOS.filter((x) => x.ranura === tipo && (rareza === 'todas' || x.rareza === rareza)).sort(porRareza), mios = todos.filter(tiene), faltan = todos.filter((x) => !tiene(x));
    const grupo = (titulo, ico, lista) => (lista.length ? h('section.tienda-group', { aria: { label: titulo } }, h('h3.tienda-group__title', artIcon(ico), h('span', titulo), h('span.tienda-group__count', String(lista.length))), h('div.tienda-grid.coleccion-grid', lista.map(tarjeta))) : null);
    rejilla.replaceChildren(...(todos.length ? [grupo(cuenta.profe ? OPEN_BY_TEACHER : 'Los tienes', cuenta.profe ? 'candado-abierto' : 'check', mios), grupo('Te faltan', 'candado', faltan)].filter(Boolean)
      : [EmptyState({ kind: 'coleccion', size: 150, title: 'No hay ninguno así', text: 'Prueba con otra rareza.' })]));
  }
  function tarjeta(x) {
    const suyo = tiene(x), probando = puesto[x.ranura] === x.id, e = estadoDe(x, cuenta);
    const pie = suyo ? h('span', { class: ['tienda-pill', probando ? 'coleccion-pill--try' : 'tienda-pill--lock'] }, probando ? 'Probando' : 'Probar')
      : e.grupo === 'venta' ? [h('span.tienda-pill.tienda-pill--lock', artIcon('tienda'), 'En la tienda')] : h('span.tienda-pill.tienda-pill--lock', artIcon('candado'), e.corto);
    const card = tarjetaAdorno(x, { pie, clase: ['coleccion-card', suyo ? 'is-owned' : 'is-missing', { 'is-trying': probando }].flatMap((c) => (typeof c === 'string' ? c : Object.keys(c).filter((k) => c[k]))).join(' '),
      estado: suyo ? (probando ? 'Lo estás probando. Pulsa para quitarlo.' : 'Es tuyo. Pulsa para probarlo.') : `No lo tienes. ${e.texto || 'Está en la tienda.'}`, onClick: () => toca(x) });
    if (suyo) card.setAttribute('aria-pressed', String(probando));
    return card;
  }
  function refresca() {
    const foco = document.activeElement?.closest?.('.tb-card')?.dataset.focusKey;
    for (const vieja of rejilla.querySelectorAll('.tb-card')) { const x = adornoPorId(vieja.dataset.art.slice(7)); if (tiene(x) && vieja.classList.contains('is-trying') !== (puesto[x.ranura] === x.id)) vieja.replaceWith(tarjeta(x)); }
    if (foco) rejilla.querySelector(`[data-focus-key="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }

  /* ---------- probárselo ---------- */
  function toca(x) {
    if (!tiene(x)) { abrirFaltante(x); return; }
    if (puesto[x.ranura] === x.id) puesto = { ...puesto, [x.ranura]: null };
    else { puesto = { ...puesto, [x.ranura]: x.id }; if (x.pajaro && x.pajaro !== quien) { quien = x.pajaro; quienes.elige(quien); } }
    ctx.sfx.play('select');
    viste();
  }
  function viste() { figura.pon(quien, puesto); pintarLleva(); refresca(); }
  function pintarLleva() {
    const cosas = RANURAS.filter((r) => puesto[r.id]);
    lleva.replaceChildren(h('p.cb-lleva__que', { role: 'status' }, cosas.length ? [h('strong', `${nombrePajaro(quien)}: `), cosas.map((r) => adornoPorId(puesto[r.id]).nombre).join(' · ')] : `Toca un adorno tuyo para probárselo a ${nombrePajaro(quien)}.`,
      ...Object.entries(figura.tapado).map(([r, porque]) => h('span.cb-tapado', ` «${adornoPorId(puesto[r]).nombre}» no se ve: ${porque}.`))),
    cosas.length ? Button({ label: 'Quitar todo', variant: 'ghost', size: 'sm', sound: 'back', onClick: () => { puesto = {}; viste(); } }) : '');
  }
  function abrirFaltante(x) {
    const e = estadoDe(x, cuenta), { monedas, trozos } = cuesta(x), vende = e.grupo === 'venta', efecto = ['trail', 'impact'].includes(x.ranura), busca = cuenta.busca === x.id;
    const puede = gameAvailable(BIRDS), suPajaro = x.pajaro ?? quien;
    const m = openModal({
      title: x.nombre, size: 'lg', class: 'tienda-modal coleccion-modal tb-modal',
      content: h('div.tienda-detail',
        h('div.tienda-prev.tb-prev', efecto ? h('div.tb-efecto', estampa(x.id)) : Pajaro({ pajaro: suPajaro, puesto: { [x.ranura]: x.id }, vivo: true }), h('p.tienda-prev__note', efecto ? 'Se ve al lanzarlo.' : `Así le quedaría a ${nombrePajaro(suPajaro)}.`)),
        h('div.tienda-detail__info',
          h('div.tienda-detail__tags', ChapaJuego({ obtain: { type: 'birds' } }), Chip({ label: ranura(x.ranura).uno }), RarityTag(RAREZA[x.rareza]), Chip({ icon: 'candado', label: 'Aún no lo tienes' })),
          queHace(x.id) ? h('div.tienda-detail__desc', h('p', queHace(x.id))) : null,
          h('div.tienda-detail__state', h('div.tienda-detail__lock', h('span.tienda-detail__lock-icon', { aria: { hidden: 'true' } }, icon(vende ? 'tienda' : 'candado', { size: null })),
            h('div.tienda-detail__lock-text', h('p.tienda-detail__how', vende ? `Cuesta ${monedas} monedas en la tienda, o ${trozos} trozos de los cofres.` : e.texto),
              busca ? ProgressBar({ value: Math.min(1, cuenta.trozos / trozos), color: 'accent', size: 'sm', label: `${Math.min(cuenta.trozos, trozos)} / ${trozos} trozos`, ariaLabel: `Llevas ${cuenta.trozos} de ${trozos} trozos` })
                : e.avance ? ProgressBar({ value: e.avance.llevo / e.avance.de, color: 'accent', size: 'sm', label: `${fmtNumber(e.avance.llevo)} / ${fmtNumber(e.avance.de)}`, ariaLabel: `Llevas ${e.avance.llevo} de ${e.avance.de}` }) : null))))),
      actions: [!puede ? Button({ label: 'Vale', size: 'lg', onClick: () => m.close() })
        : vende ? Button({ label: 'Verlo en la tienda', icon: 'tienda', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); ctx.navigate('/tienda', { query: { juego: BIRDS, articulo: x.id } }); } })
          : Button({ label: `Ir a ${BIRDS_NAME}`, icon: 'jugar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); ctx.navigate('/birds'); } })],
    });
  }
  /** Escape: primero, quitarse lo que se está probando. */
  const quitar = () => { if (!Object.values(puesto).some(Boolean)) return false; puesto = {}; viste(); return true; };
  return { el, cargar, quitar };
}

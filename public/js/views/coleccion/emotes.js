// TriviGalaxia — MIS EMOTES: la pestaña de «Mi colección» (#/coleccion?tipo=emotes; docs/EMOTES.md §6). Datos: GET /api/emotes (API §30).
//
//   .mis-emotes
//     .em-lado      la rueda: se toca un hueco y luego, en una ventana, el emote que va ahí. Se guarda al momento
//     .em-cuerpo    «El que tienes más cerca» · «Tienes X de Y» · y todos, por de dónde salen
//
// Los que faltan se ven: en silueta, con cómo se consiguen y lo que se lleva. Al tocar uno se abre su ficha y ahí se mueve, sea suyo o no.
import { h, useCss, fx } from '/js/core/dom.js';
import { control, onControl } from '/js/core/control.js';
import { OPEN_BY_TEACHER, isMine } from '/js/core/access.js';
import { Button, Card, EmptyState, Price, ProgressBar, RarityTag, Skeleton, artIcon, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { emoteMovido, emoteQuieto } from '/js/views/coleccion/dibujo.js';
import { comoSeConsigue, findEmote } from '/shared/emotes.js';
import { origenDe, porApartados } from './origen.js';
import { CSS_RUEDA, RuedaDeColocar, conEsteEn, guardarRueda, ponerEnRueda } from './rueda.js';

const frase = (text) => `${text}${/[.!?]$/.test(text) ? '' : '.'}`;
const Barra = ({ current, target, text }, o) => ProgressBar({ value: target ? current / target : 0, color: 'accent', size: 'sm', label: text, ariaLabel: `Llevas: ${text}`, ...o });

/** La tarjeta de un emote. `view`: el suyo de GET /api/emotes; sin él, solo se dice cómo se consigue. @param {{ view?: object, puesto?: boolean, onClick: () => void }} o */
export function TarjetaEmote(emote, { view = {}, puesto = false, onClick }) {
  const { id, name, rarity, obtain } = emote, { owned, byTeacher, progress, price, blocked } = view, como = comoSeConsigue(emote), { icon: juego } = origenDe(emote);
  const pie = owned ? h('span.em-card__tengo', artIcon(byTeacher ? 'candado-abierto' : 'check', { mono: true }), puesto ? 'En tu rueda' : byTeacher ? 'Abierto' : 'Lo tienes')
    : [h('span.em-card__como', obtain[0] === 'tienda' ? 'En la tienda' : como),
      price ? Price({ kind: 'coins', amount: price.amount }) : blocked ? h('span.em-card__no', 'Ahora está apagado') : progress ? Barra(progress) : null];
  const dice = owned ? (puesto ? 'Está en tu rueda.' : byTeacher ? `${OPEN_BY_TEACHER}.` : 'Lo tienes.') : `Te falta. ${frase(como)} ${blocked ? blocked.message : progress ? `Llevas: ${progress.text}.` : ''}`;
  return Card({
    pad: 'sm', class: ['em-card', { 'es-suyo': owned, falta: !owned }], dataset: { emote: id, rarity }, ariaLabel: `${name} ${dice}`.trim(), onClick,
  },
  h('span.em-card__dibujo', emoteQuieto(id, { size: null }), owned ? null : h('span.em-card__juego', { aria: { hidden: 'true' } }, icon(juego, { size: null }))),
  h('span.em-card__nombre', name), pie);
}

/** Los apartados con sus tarjetas. `tarjeta(emote)` → nodo; `cuenta(emotes)` → texto o null */
export const Apartados = (emotes, tarjeta, cuenta = () => null) => porApartados(emotes).map(({ grupo, icon: dibujo, emotes: suyos }) => {
  const n = cuenta(suyos), clase = suyos.every((emote) => emote.clase);
  return h('section.em-grupo', { aria: { label: grupo }, class: { 'em-grupo--aparte': clase } },
    h('h2.em-grupo__titulo', artIcon(dibujo), h('span', grupo), n ? h('span.em-grupo__cuenta', n) : null),
    h('div.em-grupo__fila', suyos.map(tarjeta)));
});

/**
 * La ficha: se mueve, dice qué hace y cómo se consigue. @param {{ view?: object, puesto?: boolean, alPoner?: () => void }} o
 */
export function fichaEmote(ctx, emote, { view = {}, puesto = false, alPoner } = {}) {
  const { owned, byTeacher, progress, price, blocked } = view, { grupo, icon: juego, ir } = origenDe(emote), tienda = emote.obtain[0] === 'tienda', entrada = emote.obtain[0] === 'entrada';
  const dibujo = emoteMovido(emote.id, { size: null });
  const estado = owned
    ? h('p.em-ficha__como.es-suyo', artIcon(byTeacher ? 'candado-abierto' : 'check'), h('span', byTeacher ? `${OPEN_BY_TEACHER}. ${entrada ? '' : `Así se gana: ${como(emote)}`}` : entrada ? frase(comoSeConsigue(emote)) : 'Es tuyo.', puesto ? h('b', ' Lo llevas en la rueda.') : null))
    : h('div.em-ficha__como', h('span.em-ficha__juego', { aria: { hidden: 'true' } }, icon(juego, { size: null })),
      h('div', h('b', tienda ? 'Se compra en la tienda' : `Se consigue en: ${grupo}`), h('p', tienda && price ? ['Cuesta ', Price({ kind: 'coins', amount: price.amount })] : frase(comoSeConsigue(emote))),
        blocked ? h('p.em-ficha__no', blocked.message) : progress ? Barra(progress, { size: 'md', animateIn: true }) : null));
  const m = openModal({
    title: emote.name, size: 'lg', class: 'em-ficha',
    content: h('div.em-ficha__fila',
      h('button.em-ficha__dibujo', { type: 'button', aria: { label: 'Verlo otra vez desde el principio' }, 'on:click': () => dibujo.play() }, h('span.em-burbuja', dibujo)),
      h('div.em-ficha__texto', RarityTag(emote.rarity), h('p.em-ficha__hace', frase(emote.hace)), estado)),
    actions: [
      owned ? Button({ label: puesto ? 'Cambiarlo de hueco' : 'Ponerlo en mi rueda', icon: puesto ? 'recargar' : 'anadir', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: async () => { await m.close(); if (await ponerEnRueda(emote, { signal: ctx.signal })) alPoner?.(); } })
        : ir && !blocked ? Button({ label: ir.label, icon: tienda ? 'tienda' : 'jugar', size: 'lg', shine: true, attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); ctx.navigate(ir.to, ir.query ? { query: ir.query } : undefined); } }) : null].filter(Boolean),
  });
  m.closed.then(() => dibujo.destroy());
  return m;
}
const como = (emote) => { const text = frase(comoSeConsigue(emote)); return text[0].toLowerCase() + text.slice(1); };

/** Para la tienda, donde se vende uno: los que faltan y se ganan jugando, cada uno con su juego. Vacío si no llegan o ya no falta ninguno. */
export function losDemas(ctx) {
  const el = h('div.em-demas');
  ctx.api.get('/emotes', { signal: ctx.signal }).then(async ({ emotes }) => {
    await useCss(CSS_RUEDA);
    const vistas = new Map(emotes.filter((view) => !view.owned).map((view) => [view.id, view]));
    const faltan = emotes.map(({ id }) => vistas.has(id) && findEmote(id)).filter((emote) => emote && !['tienda', 'entrada'].includes(emote.obtain[0]));
    if (!faltan.length) return;
    el.replaceChildren(h('h2.tienda-group__title', artIcon('jugar'), h('span', 'Estos se ganan jugando'), h('span.tienda-group__count', String(faltan.length))),
      h('div.em-grupos', Apartados(faltan, (emote) => TarjetaEmote(emote, { view: vistas.get(emote.id), onClick: () => fichaEmote(ctx, emote, { view: vistas.get(emote.id) }) }))));
  }).catch(() => { /* la tienda sigue sin ellos */ });
  return el;
}

/** @returns {{ el: HTMLElement, mostrar: (id: string) => void, cuenta: Promise<string|null> }} `cuenta`: «13/21», para la pestaña */
export function misEmotes(ctx) {
  const el = h('div.mis-emotes'), aviso = h('p.em-aviso', { role: 'status', hidden: true }, artIcon('pausa', { mono: true }), h('span', 'Ahora los emotes están apagados en las partidas: lo ha decidido tu profe. Los tuyos siguen aquí, esperándote.'));
  let datos = null, porId = new Map(), rueda = null;

  const repasarAviso = () => { aviso.hidden = control.emotesOn(); };
  onControl(ctx, repasarAviso); repasarAviso();

  async function cargar() {
    el.replaceChildren(h('div.em-carga', { role: 'status', aria: { label: 'Cargando tus emotes', busy: 'true' } }, Skeleton({ variant: 'card', height: '20rem' }), Skeleton({ variant: 'card', height: '20rem' })));
    try {
      await useCss(CSS_RUEDA);
      recibir(await ctx.api.get('/emotes', { signal: ctx.signal }));
      pintar();
    } catch (e) {
      if (e.name === 'AbortError') return null;
      if (e.status === 401) { el.replaceChildren(EmptyState({ kind: 'coleccion', size: 150, title: 'Los emotes se guardan en tu cuenta', text: 'Sin cuenta juegas con los de siempre. Con una, puedes ganar muchos más.' })); return null; }
      el.replaceChildren(EmptyState({ kind: 'conexion', size: 150, title: 'No hemos podido traer tus emotes', text: e.isNetwork ? 'Parece que no hay conexión. Comprueba el wifi y vuelve a intentarlo.' : ctx.api.messageOf(e), action: Button({ label: 'Reintentar', icon: 'recargar', onClick: cargar }) }));
      return null;
    }
    return `${datos.count.owned}/${datos.count.total}`;
  }
  function recibir(res) { datos = res; porId = new Map(res.emotes.map((view) => [view.id, view])); }
  /** Otra vez, sin borrar lo que hay: tras cambiar la rueda desde una ficha. */
  async function repasar() { try { recibir(await ctx.api.get('/emotes', { signal: ctx.signal })); pintar(); } catch { /* se queda como está */ } }

  const emotes = () => datos.emotes.map(({ id }) => findEmote(id)).filter(Boolean);
  const opciones = (emote) => ({ view: porId.get(emote.id), puesto: datos.wheel.includes(emote.id) });
  const abrir = (emote) => fichaEmote(ctx, emote, { ...opciones(emote), alPoner: repasar });
  const tarjeta = (emote) => { const card = TarjetaEmote(emote, { ...opciones(emote), onClick: () => abrir(emote) }); card.dataset.focusKey = `emote-${emote.id}`; return card; };

  function pintar() {
    const foco = el.contains(document.activeElement) ? document.activeElement.dataset : null;
    const { count } = datos, cerca = datos.nearest && findEmote(datos.nearest), abiertos = datos.emotes.filter((view) => view.byTeacher).length;
    rueda = RuedaDeColocar({ wheel: datos.wheel, onHueco: elegirPara });
    el.replaceChildren(
      h('aside.em-lado.panel', { aria: { label: 'Tu rueda' } }, h('h2.em-lado__titulo', 'Tu rueda'), rueda, h('p.em-lado__nota', 'Estos ocho son los que puedes mandar en las partidas.')),
      h('div.em-cuerpo', aviso,
        h('div.em-arriba',
          cerca ? Cerca(cerca) : null,
          h('div.em-total', h('b', `Tienes ${count.owned} de ${count.total}`), ProgressBar({ value: count.owned / count.total, color: 'ok', size: 'sm', ariaLabel: `Tienes ${count.owned} de ${count.total} emotes` }),
            h('span', abiertos ? 'Con tu cuenta de profe puedes usarlos todos.' : count.owned >= count.total ? '¡Los tienes todos!' : 'Toca uno para verlo moverse y saber cómo se gana.'))),
        h('div.em-grupos', Apartados(emotes(), tarjeta, (suyos) => (suyos.length > 1 ? `${suyos.filter((emote) => isMine(porId.get(emote.id))).length} de ${suyos.length}` : null)))));
    if (foco?.focusKey) el.querySelector(`[data-focus-key="${foco.focusKey}"]`)?.focus({ preventScroll: true });
    else if (foco?.hueco) el.querySelector(`[data-hueco="${foco.hueco}"]`)?.focus({ preventScroll: true });
  }
  function Cerca(emote) {
    const { ir, grupo } = origenDe(emote), { progress } = porId.get(emote.id);
    return h('section.em-cerca', { aria: { label: 'El que tienes más cerca' } },
      h('button.em-cerca__dibujo.falta', { type: 'button', aria: { label: `Ver «${emote.name}»` }, 'on:click': () => { ctx.sfx.play('click'); abrir(emote); } }, emoteQuieto(emote.id, { size: null })),
      h('div.em-cerca__texto', h('span.em-cerca__rotulo', 'El que tienes más cerca'), h('strong', emote.name), h('span.em-cerca__como', comoSeConsigue(emote).toLowerCase().includes(grupo.toLowerCase().replace(/^(el|la) /, '')) ? frase(comoSeConsigue(emote)) : `${grupo}: ${como(emote)}`), Barra(progress, { size: 'md', animateIn: true })),
      ir ? Button({ label: ir.label, icon: 'jugar', class: 'em-cerca__ir', onClick: () => ctx.navigate(ir.to, ir.query ? { query: ir.query } : undefined) }) : null);
  }

  /** Se ha tocado un hueco: los que puede usar, en una ventana. Uno que ya está en la rueda se cambia de sitio. */
  function elegirPara(i) {
    const ahora = datos.wheel[i], suyos = emotes().filter((emote) => porId.get(emote.id).owned);
    let ocupada = false;
    const m = openModal({
      title: `¿Qué emote va en el hueco ${i + 1}?`, size: 'xl', class: 'em-elegir',
      content: h('div.em-elegir__fila', suyos.map((emote) => h('button.em-elegir__uno', {
        type: 'button', dataset: { emote: emote.id }, aria: { pressed: String(emote.id === ahora) }, attrs: emote.id === ahora ? { 'data-autofocus': '' } : {},
        'on:click': async () => {
          if (ocupada) return;
          if (emote.id === ahora) { m.close(); return; }
          ocupada = true;
          const next = conEsteEn(datos.wheel, i, emote.id), bien = await guardarRueda(next);
          ocupada = false;
          if (!bien) return;
          datos.wheel = next; ctx.sfx.play('unlock');
          await m.close();
          if (ctx.signal.aborted) return;
          pintar();
          const hueco = el.querySelector(`[data-hueco="${i}"]`);
          hueco?.focus({ preventScroll: true }); if (hueco) fx.bump(hueco.firstChild);
        },
      }, emoteQuieto(emote.id, { size: null }), h('b', emote.name), h('span', emote.id === ahora ? 'Está aquí' : datos.wheel.includes(emote.id) ? 'En otro hueco' : '')))),
    });
  }

  const cuenta = cargar();
  /** ?articulo=: a la vista y con su ficha abierta. */
  async function mostrar(id) {
    await cuenta;
    const emote = findEmote(id), card = el.querySelector(`.em-card[data-emote="${id}"]`);
    if (!emote || !card || ctx.signal.aborted) return;
    card.scrollIntoView({ block: 'center', behavior: 'auto' }); card.focus({ preventScroll: true });
    abrir(emote);
  }
  return { el, mostrar, cuenta };
}

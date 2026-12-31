// TriviGalaxia — EL MAPA DE JUEGOS · «Hoy» (docs/MAPA-JUEGOS.md): lo del profe, el premio, los deberes y lo que espera. En el portátil es una columna
// siempre a la vista; en el móvil, una hoja que se abre con su botón. Qué filas salen lo decide todayOf (pendiente.js).
//
//   const hoy = TodayPanel(ctx, { onGame(id), onPrize() });
//   hoy.paint(filas); hoy.load(); hoy.count      cuántas cosas quedan por hacer (para el número del botón del móvil)
//   hoy.open() · hoy.close()                     la hoja del móvil; en el portátil no hacen nada
//   hoy.tells(notices.soloGame)                  ¿hablan los deberes de lo que hay a medias?

import { h } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { draw } from '/js/art/mapa/mundos.js';
import { HomeworkStrip } from '../inicio/deberes.js';
import { TeacherStrip } from '../inicio/clases-profe.js';

export function TodayPanel(ctx, { onGame, onPrize, onToggle }) {
  const homework = HomeworkStrip(ctx, { onChange: () => fit() }), teacher = TeacherStrip(ctx);
  const picture = h('span.mj-hoy__dibujo', { aria: { hidden: 'true' } }), before = h('ul.mj-filas'), after = h('ul.mj-filas');
  const body = h('div.mj-hoy__cuerpo', teacher.el, before, homework.el, after);
  const shut = h('button.mj-hoy__cerrar', { type: 'button', aria: { label: 'Cerrar' }, 'on:click': () => close() }, glyph('close'));
  const el = h('section.mj-hoy', { aria: { label: 'Hoy' }, tabindex: -1 }, h('h2', picture, 'Hoy'), shut, body);
  draw(picture, 'ico-hoy');
  let told = '', rows = [];

  function Row(row) {
    const pic = h('span.mj-fila__dibujo', { aria: { hidden: 'true' } }, row.game ? null : icon(row.icon, { size: null }));
    if (row.game) draw(pic, row.game);
    const text = h('span.mj-fila__texto', h('b', row.title), h('span', row.text));
    if (row.done) return h('li.mj-fila.esta-hecha', { dataset: { fila: row.id } }, pic, text, h('span.mj-fila__va', glyph('check')));
    const act = () => { ctx.sfx.play('click'); if (row.gameId) { close(); onGame(row.gameId); } else if (row.id === 'prize') onPrize(); else ctx.navigate(row.to); };
    return h('li', { dataset: { fila: row.id } }, h('button.mj-fila', { type: 'button', class: row.game ? 'es-del-profe' : '', dataset: { focusKey: `hoy-${row.id}` }, 'on:click': act }, pic, text, h('span.mj-fila__va', { aria: { hidden: 'true' } }, row.go)));
  }
  function paint(next) {
    homework.paint(); teacher.paint();
    const key = JSON.stringify(next);
    if (key !== told) {
      told = key; rows = next;
      const had = el.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
      const cut = next.filter((r) => ['featured', 'prize'].includes(r.id) && !r.done).length;      // los deberes, detrás de lo del profe y del premio
      before.replaceChildren(...next.slice(0, cut).map(Row)); after.replaceChildren(...next.slice(cut).map(Row));
      if (had && !el.contains(document.activeElement)) (el.querySelector(`[data-focus-key="${had}"]`) ?? el.querySelector('a, .mj-fila:not(.esta-hecha)') ?? el).focus({ preventScroll: true });
    }
    fit();
  }
  /** Lo que no cabe en la columna se quita por abajo: siempre es lo menos urgente, y está también dentro de su juego. En la hoja se desplaza. */
  function fit() {
    if (!sheet()) close();        // se ha girado o ensanchado la pantalla con la hoja abierta: ya está siempre a la vista
    const items = [...after.children];
    for (const li of items) li.hidden = false;
    if (sheet()) return;
    for (const li of items.reverse()) { if (body.scrollHeight <= body.clientHeight + 1) break; if (!li.contains(document.activeElement)) li.hidden = true; }
  }
  const sheet = () => getComputedStyle(shut).display !== 'none';
  const watch = new ResizeObserver(() => fit());
  watch.observe(body);
  ctx.onCleanup(() => watch.disconnect());

  const away = (ev) => { if (!el.contains(ev.target)) { ev.preventDefault(); ev.stopPropagation(); close(); } };
  function open() { if (el.classList.contains('esta-abierta')) return close(); el.classList.add('esta-abierta'); document.addEventListener('click', away, true); onToggle(true); el.focus({ preventScroll: true }); }
  function close() { if (!el.classList.contains('esta-abierta')) return false; el.classList.remove('esta-abierta'); document.removeEventListener('click', away, true); onToggle(false); return true; }
  ctx.onCleanup(() => document.removeEventListener('click', away, true));
  return {
    el, paint, open, close, fit, tells: (solo) => homework.tells(solo),
    async load() { await Promise.allSettled([homework.load(), teacher.load()]); fit(); },
    get count() { return rows.filter((r) => !r.done).length + (homework.el.classList.contains('has-work') && !homework.el.hidden ? 1 : 0); },
  };
}

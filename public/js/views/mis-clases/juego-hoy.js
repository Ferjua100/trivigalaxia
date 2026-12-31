// TriviGalaxia — MIS CLASES · PROFE · «Hoy jugamos a…»: el juego que ven destacado en el mapa los alumnos de una clase (docs/MAPA-JUEGOS.md).
// Un botón por clase: se toca, se toca el juego y ya está. Vale solo para hoy, si no se cambia.
//
//   const today = FeaturedGame(ctx);
//   today.button(group)        el botón de esa clase ({ id, name }), que se pinta solo. Sin nada entre qué elegir, no se ve

import { h, useCss } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { availableGames, gameAvailable, gameById } from '/js/core/games.js';
import { onControl } from '/js/core/control.js';
import { Button, Segmented, openModal, toast } from '/js/ui/index.js';
import { draw, worldOf } from '/js/art/mapa/mundos.js';
import { actionFailed } from './profe-comun.js';

const DAYS = [{ value: '1', label: 'Solo hoy' }, { value: '2', label: 'Hasta mañana' }, { value: '7', label: 'Una semana' }];
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`);
/** «Solo hoy», «Hasta mañana», «Hasta el jueves» */
function untilText(lastDay) {
  const left = Math.round((dayOf(lastDay) - dayOf(store.get('meta')?.day ?? lastDay)) / 864e5);
  return left <= 0 ? 'Solo hoy' : left === 1 ? 'Hasta mañana' : `Hasta el ${dayOf(lastDay).toLocaleDateString('es-ES', { weekday: 'long', timeZone: 'UTC' })}`;
}

export function FeaturedGame(ctx) {
  let classes = null;
  const painters = new Map();
  const of = (id) => { const f = classes?.find((c) => String(c.groupId) === String(id))?.featured; return f && gameById(f.gameId) ? { ...f, off: !gameAvailable(f.gameId) } : null; };      // apagado, sigue puesto: vuelve al encenderlo, así que se dice y se puede quitar
  const css = useCss('/css/views/juego-hoy.css');
  const paint = () => { for (const fn of painters.values()) fn(); };
  function take(next) {
    classes = next; paint();
    // a quien da clase no le llega el aviso: lo suyo se pone al día aquí
    const { notices } = store.get('meta') ?? {};
    if (notices?.gamesMenu) store.patch('meta', { notices: { ...notices, gamesMenu: { ...notices.gamesMenu, featured: next.filter((c) => c.featured).map((c) => ({ groupId: c.groupId, groupName: c.name, ...c.featured })) } } });
  }
  Promise.all([ctx.api.get('/games-menu/featured', { signal: ctx.signal, retries: 1 }), css]).then(([r]) => { if (!ctx.signal.aborted) take(r.classes); }, () => {});      // sin esto, el botón no sale
  onControl(ctx, paint);

  function choose(group) {
    let days = '1', busy = false;
    const now = of(group.id), send = async (path, run, said) => {
      if (busy) return;
      busy = true;
      try { take((await run(path)).classes); ctx.sfx.play('pop'); toast.success(said, { id: 'juego-hoy' }); dialog.close(); } catch (e) { actionFailed(ctx, e); } finally { busy = false; }
    };
    const path = `/games-menu/featured/${group.id}`;
    const pick = (id) => send(path, (p) => ctx.api.put(p, { gameId: id, days: Number(days) }), `${gameById(id).name}, destacado en ${group.name}.`);
    const games = h('div.jh-juegos', availableGames().map(({ id, name }, i) => {
      const art = h('span', { aria: { hidden: 'true' } }), look = worldOf(id), on = now?.gameId === id;
      draw(art, id);
      return h('button.jh-juego', { type: 'button', aria: { pressed: String(on) }, dataset: { juego: id, ...((now && !now.off ? on : !i) && { autofocus: '' }) }, style: { '--borde': look.edge, '--fondo': look.fill }, 'on:click': () => pick(id) }, art, h('b', name));
    }));
    const dialog = openModal({
      title: '¿A qué jugáis hoy?', size: 'lg', class: 'jh-ventana',
      content: [h('p.jh-lema', `Los alumnos de ${group.name} lo verán destacado en su mapa. Pueden jugar a los demás igual.`), Segmented({ label: '¿Hasta cuándo?', options: DAYS, value: days, onChange: (v) => { days = v; } }), games],
      actions: now ? [Button({ label: 'Quitar', icon: 'borrar', variant: 'ghost', dataset: { act: 'quitar-juego' }, onClick: () => send(path, (p) => ctx.api.del(p), 'Ya no hay ningún juego destacado.') })] : [],
    });
  }
  return {
    button(group) {
      const art = h('span.jh-boton__dibujo', { aria: { hidden: 'true' } }), title = h('b'), sub = h('span'), act = h('span.jh-boton__va', { aria: { hidden: 'true' } });
      const el = h('button.jh-boton', { type: 'button', hidden: true, dataset: { act: 'juego-hoy', focusKey: `juego-hoy-${group.id}` }, 'on:click': () => { ctx.sfx.play('click'); choose(group); } }, art, h('span.jh-boton__texto', title, sub), act);
      let shown = '';
      painters.set(group.id, () => {
        const now = of(group.id), pic = now?.gameId ?? 'ico-profe';
        el.hidden = !classes || availableGames().length < 2;
        title.textContent = now ? `Destacado: ${gameById(now.gameId).name}` : 'Destacar un juego';
        sub.textContent = now?.off ? 'Ahora está apagado: no lo ven' : now ? untilText(now.lastDay) : 'En el mapa de sus alumnos';
        act.textContent = now ? 'Cambiar' : 'Elegir'; el.classList.toggle('esta-puesto', !!now);
        if (pic !== shown) { shown = pic; draw(art, pic); }
      });
      if (classes) painters.get(group.id)();
      return el;
    },
  };
}

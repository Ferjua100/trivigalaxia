// Clásicos · AJEDREZ · dos piezas que llevan el menú de Clásicos y el del ajedrez (docs/CLASICOS.md §10.2).
//
//   FriendsPanel(ctx, { canInvite, invite }) → { el, paint() }     «Amigos conectados», cada cual con su «Invitar»
//   HalfBand(ctx) → { el, paint() }                               «¡Tu partida sigue en marcha!», la que sea de las dos
import { h, mount } from '/js/core/dom.js';
import { Button, SkeletonRows } from '/js/ui/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { tables } from '/js/online/tables-client.js';
import { STATE, byState, friendFace, friendsOf, stateOf } from '../clasicos/comun.js';

const SHOWN = 4;             // amigos a la vista: los demás, en «Amigos»

/** La partida a medias, la que sea de las dos. */
export function HalfBand(ctx) {
  const now = () => {
    const t = tables.session?.table;
    if (t) return !t.batch && (t.phase === 'playing' || t.phase === 'paused') ? t : null;      // una mesa de torneo (`batch`) no sale aquí: se vuelve por el torneo (docs/TORNEO-AJEDREZ.md §7.1)
    return tables.session ? null : ctx.store.get('meta')?.notices?.classics?.table ?? null;
  };
  const text = h('small'), go = Button({ label: 'Volver', icon: 'jugar', variant: 'success', dataset: { act: 'seguir' }, onClick: () => ctx.navigate('/clasicos/mesa/:code', { params: { code: now()?.code } }) });
  const el = h('div.cla-sigue', { role: 'region', aria: { label: 'Tu partida a medias' }, hidden: true }, h('span', h('b', '¡Tu partida sigue en marcha!'), text), go);
  const paint = () => { const t = now(); el.hidden = !t; text.textContent = { chess: 'Te guardamos el sitio.', draw: 'Te guardamos el sitio y el dibujo.' }[t?.game] ?? 'Te guardamos el sitio y las cartas.'; };
  for (const off of [tables.on('session', paint), tables.on('room', paint)]) ctx.onCleanup(off);
  paint();
  return { el, paint };
}
/** @param {{ canInvite(): boolean, invite(amigo): any }} o */
export function FriendsPanel(ctx, { canInvite, invite }) {
  let friends = null;
  const box = h('div', SkeletonRows({ rows: 3 })), el = h('section.cla-panel.cla-amigos', h('h2', 'Amigos conectados'), box);
  const allFriends = () => Button({ label: 'Ver amigos', size: 'sm', variant: 'ghost', icon: 'amigos', onClick: () => ctx.navigate('/amigos') });
  function paint() {
    if (!friends) return;
    const list = byState(friends).filter((f) => stateOf(f) !== 'offline'), keep = box.contains(document.activeElement) ? document.activeElement.closest('li')?.dataset.user : null;
    if (!friends.length) mount(box, h('p.cla-fino', 'Aún no tienes amigos aquí. Cuando los tengas, los verás y podrás invitarles.'), Button({ label: 'Buscar amigos', size: 'sm', variant: 'info', icon: 'amigos', onClick: () => ctx.navigate('/amigos') }));
    else if (!list.length) mount(box, h('p.cla-fino', 'Ahora no hay nadie conectado. Crea una sala y pásales el código.'), allFriends());
    else mount(box, h('ul.cla-amigos__lista', list.slice(0, SHOWN).map((f) => {
      const st = stateOf(f);
      return h('li', { class: `es-${st}`, dataset: { user: f.username } }, friendFace(f), h('span.cla-amigos__quien', h('b', f.username), h('small', STATE[st])),
        st === 'online' && canInvite() ? Button({ label: 'Invitar', size: 'sm', ariaLabel: `Invitar a ${f.username}`, dataset: { act: 'invitar' }, onClick: () => invite(f) }) : null);
    })), list.length > SHOWN ? allFriends() : null);
    if (keep) box.querySelector(`li[data-user="${CSS.escape(keep)}"] .btn`)?.focus({ preventScroll: true });
  }
  const load = () => friendsOf(ctx).then((list) => { friends = list; paint(); }).catch((e) => {
    if (e?.name !== 'AbortError') mount(box, h('p.cla-fino', 'No se han podido cargar tus amigos.'), Button({ label: 'Reintentar', size: 'sm', icon: 'recargar', variant: 'secondary', onClick: load }));
  });
  ctx.onCleanup(rc.on('presence', paint)); ctx.onCleanup(() => { friends = null; });
  load();
  return { el, paint };
}

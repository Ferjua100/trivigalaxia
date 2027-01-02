// TriviGalaxia — MIS CLASES · PROFE · el clan: cómo está el chat y cómo escriben (docs/CLAN.md §14, punto 1). Un botón para abrir o cerrar, el horario y nada más.
import { h, mount } from '/js/core/dom.js';
import { Button, Segmented, Switch, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Hint } from './comun.js';
import { hoursText, openNowDialog, planOf, scheduleDialog } from './horario.js';

/** «hasta las 20:00» · «mañana a las 17:00»: lo que dice el servidor, sin el principio. */
const until = (says) => says.replace(/^Abierto ahora, hasta /, '').replace(/^Cerrado ahora\. Se abre /, '').replace(/\.$/, '');
function line({ state, says, hours }) {
  if (state.open) return state.until ? ['Hasta ', h('b', until(says)), '. Lo que escriben lo ves aquí.'] : 'Se queda abierto hasta que tú lo cierres.';
  return [state.next ? ['Se abre solo ', h('b', until(says))] : planOf(hours) === 'mano' || state.by === 'hand' ? 'Hasta que tú lo abras' : 'No hay ninguna hora puesta', '. Pueden leer, no escribir.'];
}

/** Cerrar en el acto, y decir cuándo se abre. @param call (ruta, cuerpo) → Ajustes nuevos o null */
export async function closeChat(call) {
  const chat = await call('close', {});
  if (!chat) return;
  if (chat.state.next) toast.success(`Cerrado. Se abre ${until(chat.says)}.`, { id: 'clan-chat', duration: 9000, action: { label: 'Que no se abra', onClick: async () => { if (await call('close', { stay: true })) toast.success('Cerrado hasta que tú lo abras.', { id: 'clan-chat' }); } } });
  else toast.success('Cerrado hasta que tú lo abras.', { id: 'clan-chat' });
}
export const openChat = (call) => openNowDialog(async (minutes) => { if (await call('open', { minutes })) toast.dismiss?.('clan-chat'); });

/** @param env { chat() → Ajustes, post(ruta, cuerpo) y patch(cuerpo) → Ajustes nuevos o null } */
export function StatusCard({ chat, post, patch }) {
  const el = h('section.clp-caja.clp-estado', { aria: { label: 'El chat de la clase' } });
  function paint() {
    const c = chat(), open = c.state.open;
    const act = open ? Button({ label: 'Cerrar', icon: 'candado', variant: 'secondary', dataset: { act: 'chat-cerrar' }, onClick: () => closeChat(post) }) : Button({ label: 'Abrir ahora', icon: 'candado-abierto', dataset: { act: 'chat-abrir' }, onClick: () => { openChat(post); } });
    if (!c.on) {
      mount(el, light(false), h('div', h('h2', 'El chat está apagado'), h('p.clp-sub', 'En esta clase nadie lo ve.')), h('div.clp-acc', Button({ label: 'Encender el chat', dataset: { act: 'chat-encender' }, onClick: () => patch({ chat: true }) })));
      return;
    }
    const own = c.textMode === 'own';
    mount(el, light(open), h('div', h('h2', open ? 'El chat está abierto' : 'El chat está cerrado'), h('p.clp-sub', { role: 'status' }, line(c))),
      h('div.clp-acc', act, Button({ label: 'Horario', icon: 'reloj', variant: 'secondary', dataset: { act: 'chat-horario' }, onClick: () => { scheduleDialog({ get: chat, save: (hours) => patch({ hours }) }); } })),
      h('p.clp-sub.clp-todo', h('b', 'Horario: '), hoursText(c.hours)),
      !c.ownReady ? null : h('div.clp-como', h('div', h('b', '¿Cómo escriben?'), Hint(own ? 'También con sus palabras. El filtro no lo para todo. Una frase como «contigo no jugamos» sí le llega a la clase: léelo de vez en cuando.' : 'Con frases ya preparadas y sus emotes.')),
        Segmented({ label: 'Cómo escriben', value: c.textMode, options: [{ value: 'phrases', label: 'Frases y emotes' }, { value: 'own', label: 'También su texto' }], onChange: async (textMode) => { await patch({ textMode }); el.querySelector('.segmented [aria-checked="true"]')?.focus({ preventScroll: true }); } })),
      !c.ownReady || !own ? null : h('div.clp-red', Switch({ checked: c.fallback, label: 'Si paso una semana sin mirarlo, que vuelva a frases', sub: 'En cuanto entres a mirar, vuelve solo. El horario no cambia.', onChange: (fallback) => patch({ fallback }) })));
  }
  const light = (on) => h('span.clp-luz', { class: { si: on }, aria: { hidden: 'true' } }, icon(on ? 'check' : 'candado', { size: 28, mono: true }));
  return { el, paint };
}

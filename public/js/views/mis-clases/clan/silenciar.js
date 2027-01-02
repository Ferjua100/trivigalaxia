// TriviGalaxia — MIS CLASES · PROFE · el clan: poner en pausa a alguien (docs/CLAN.md §13). Lee y juega igual; no manda nada. La clase no se entera.
import { h } from '/js/core/dom.js';
import { Button, Switch, openModal, toast } from '/js/ui/index.js';
import { control } from '/js/core/control.js';
import { Hint, nameFor, when } from './comun.js';

const TIMES = [['hour', 'Una hora'], ['tomorrow', 'Hasta mañana'], ['always', 'Hasta que yo lo cambie']];
export const mutedText = (s) => (s.mutedUntil ? `Silenciado: vuelve ${when(s.mutedUntil).replace(/^./, (c) => c.toLowerCase()).replace(', ', ' a las ')}` : 'Silenciado hasta que tú lo cambies');

/** @returns {Promise<object|null>} su permiso nuevo, o null si no se ha hecho */
export async function muteDialog(env, userId, by) {
  const name = nameFor(env.S, userId, by);
  let student = null, secret = false;
  const m = openModal({ title: `Silenciar a ${name}`, size: 'sm', class: 'clp-modal', content: h('div.clp-listas',
    TIMES.map(([mute, label]) => Button({ label, block: true, variant: mute === 'tomorrow' ? 'primary' : 'secondary', attrs: mute === 'tomorrow' ? { 'data-autofocus': '' } : {}, dataset: { act: `silenciar-${mute}` }, onClick: async () => {
      const done = await env.call('patch', `/students/${userId}`, { mute });
      if (!done) return;
      student = done.student;
      if (secret) try { await env.ctx.api.put(`/groups/${env.id}/members/${userId}/messages`, { stopped: true }); } catch (e) { toast.error(`En el chat ya no puede escribir, pero sus mensajes secretos siguen: ${env.ctx.api.messageOf(e)}`, { id: 'clan-secretos' }); }
      toast.success(`${name} ya no puede escribir en el chat.`, { id: 'clan-silencio' });
      m.close();
    } })),
    Hint(`${name} podrá leer y jugar, pero no escribir ni mandar emotes. Solo lo sabrá ${name}; la clase, no.`),
    control.messagesOn() ? Switch({ checked: false, label: 'Parar también sus mensajes secretos', onChange: (on) => { secret = on; } }) : null) });
  await m.closed;
  return student;
}
export async function unmute(env, userId, by) {
  const done = await env.call('patch', `/students/${userId}`, { mute: null });
  if (done) toast.success(`${nameFor(env.S, userId, by)} ya puede escribir.`, { id: 'clan-silencio' });
  return done?.student ?? null;
}

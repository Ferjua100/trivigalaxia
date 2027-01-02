// TriviGalaxia — MIS CLASES · PROFE · el clan: «Necesita tu atención» y «Échale un ojo» (docs/CLAN.md §14, puntos 2 y 3).
import { h, plural } from '/js/core/dom.js';
import { Button, IconButton, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Hint, face, nameFor, said, when } from './comun.js';
import { muteDialog } from './silenciar.js';

const CARE = 'Puede ser una broma o puede ser de verdad. Habla con tranquilidad con quien lo ha escrito y sigue el protocolo de tu centro.';

/** @param {{ attention, review(body, dicho), env }} o */
export function AttentionBlock({ attention, review, env }) {
  if (!attention.length) return h('section.clp-caja.clp-ok', h('span.clp-ok__v', { aria: { hidden: 'true' } }, icon('check', { size: 24, mono: true })), h('div', h('b', 'Nada que mirar'), Hint('Si alguien pide ayuda o marca un mensaje, sale aquí.')));
  return h('section.mcp-block', { tabindex: '-1', dataset: { atencion: '' }, aria: { label: 'Necesita tu atención' } }, h('h2.mcp-block__title', 'Necesita tu atención', h('span.mcp-block__n', String(attention.length))), h('ul.clp-avisos', attention.map((one) => item(one, review, env))));
}

function item({ kind, urgent, id, userId, at, message: m, before }, review, env) {
  const { S } = env, name = nameFor(S, userId, m?.by), head = (title, sub) => h('div.mcp-msg__quien', face(S, userId, m?.by), h('div', h('b', title), h('span', sub)));
  const seen = (body, label = 'Ya lo he visto') => Button({ label, icon: 'check', size: 'sm', dataset: { act: 'visto' }, onClick: () => review(body, 'Visto. Sigue guardado en «Leer el chat».') });
  const mute = Button({ label: `Silenciar a ${name}`, size: 'sm', variant: 'ghost', dataset: { act: 'silenciar' }, onClick: () => muteDialog(env, userId, m?.by) });
  const box = (...rest) => h('li.mcp-msg__aviso', { class: { 'es-urgente': urgent || kind === 'help', 'es-ayuda': kind === 'help' }, dataset: { asunto: kind, ...(id && { mensaje: id }) } }, rest);
  const context = before && ['phrase', 'own', 'teacher'].includes(before.kind) ? h('p.clp-antes', 'Antes, ', h('b', `${before.by?.teacher ? 'tú' : nameFor(S, before.by?.id, before.by)}: `), said(before)) : null;
  const words = h('p.mcp-msg__texto', m?.kind === 'own' ? `«${m.text}»` : m ? said(m) : null);

  if (kind === 'help') {
    const button = m.kind === 'help';
    return box(head(button ? `${name} quiere hablar contigo` : `Puede que pida ayuda: ${name}`, `${when(at)} · ${button ? 'Ha pulsado el botón de la mano' : 'No se ha enviado: solo lo ves tú'}`), button ? null : words,
      h('p.mcp-msg__guia', urgent ? h('b', 'No lo dejes para mañana. ') : null, button ? 'Búscale un momento con tranquilidad, sin decirlo delante de la clase.' : CARE), h('div.mcp-msg__botones', seen({ id, action: 'keep' })));
  }
  if (kind === 'threat') return box(head(`Amenaza: ${name}`, `${when(at)} · No se ha enviado: solo lo ves tú`), context, words, h('div.mcp-msg__botones', seen({ id, action: 'keep' }), mute));
  if (kind === 'quits') return box(head(`Varias personas no quieren ver nada de ${name}`, 'No decimos quiénes'), h('p.mcp-msg__guia', 'Puede que haya hecho daño, o que lo estén dejando fuera.'), h('div.mcp-msg__botones', seen({ quits: userId }, 'Ya lo he hablado'), mute));
  return box(head(m.reports > 1 ? `A ${plural(m.reports, 'persona', 'personas')} no les ha gustado un mensaje` : 'A alguien no le ha gustado un mensaje', `${when(at)} · Lo escribió ${name}${m.status === 'hidden' ? ' · Escondido a la clase hasta que decidas' : ''}`), context, words,
    h('p.mcp-msg__guia', `Hasta que decidas, quien se ha quejado no ve nada suyo. ${name} no lo sabe.`),
    h('div.mcp-msg__botones',
      ['sent', 'hidden'].includes(m.status) ? [Button({ label: 'Quitar el mensaje', icon: 'borrar', size: 'sm', dataset: { act: 'quitar' }, onClick: () => review({ id, action: 'remove' }, 'Quitado para toda la clase. Tú lo sigues teniendo 60 días.') }),
        Button({ label: 'Dejarlo', size: 'sm', variant: 'secondary', dataset: { act: 'dejar' }, onClick: () => review({ id, action: 'keep' }, 'Visto. El mensaje se queda.') })] : seen({ id, action: 'keep' }), mute));
}

export function LookBlock({ look, review, env }) {
  if (!look.length) return null;
  return h('section.mcp-block', { aria: { label: 'Échale un ojo' } },
    h('div.clp-cab', h('h2.mcp-block__title', 'Échale un ojo'), Button({ label: 'Todo bien', icon: 'check', size: 'sm', variant: 'secondary', dataset: { act: 'todo-bien' }, onClick: () => review({ upTo: Math.max(...look.map((m) => m.id)) }, 'Hecho.') }), Hint('El juego les preguntó antes de mandarlos, y los mandaron. Nadie se ha quejado.')),
    h('ul.clp-ojo', look.map((m) => h('li', { dataset: { mensaje: m.id } }, face(env.S, m.by.id, m.by), h('p', said(m), h('small', `${nameFor(env.S, m.by.id, m.by)} · ${when(m.at)}`)),
      IconButton({ icon: 'borrar', label: 'Quitar este mensaje', size: 'sm', dataset: { act: 'quitar' }, onClick: () => review({ id: m.id, action: 'remove' }, 'Quitado para toda la clase.') })))));
}
export const reviewed = (text) => toast.success(text, { id: 'clan-visto' });

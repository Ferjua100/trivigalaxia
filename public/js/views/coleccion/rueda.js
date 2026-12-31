// TriviGalaxia — LA RUEDA, para colocarla (docs/EMOTES.md §3 y §6). La de mandarlos en una partida es ui/emotes.js, y es otra.
//
//   RuedaDeColocar({ wheel, onHueco(i) })     → nodo con .pon(wheel). Ocho huecos en redondo, cada uno un botón: el primero, arriba, y siguiendo el reloj
//   ponerEnRueda(emote, { signal })           → Promise<boolean>. Una ventana: «¿En qué hueco?». true si queda puesto
//   guardarRueda(ids)                         → Promise<boolean>. Si no se puede, lo dice
import { h, useCss } from '/js/core/dom.js';
import { api } from '/js/core/api.js';
import { sfx } from '/js/audio/sfx.js';
import { openModal } from '/js/ui/modal.js';
import { Button } from '/js/ui/button.js';
import { toast } from '/js/ui/toast.js';
import { emoteQuieto } from '/js/views/coleccion/dibujo.js';
import { myWheel, saveWheel } from '/js/online/emote-wheel.js';
import { WHEEL_SIZE, findEmote } from '/shared/emotes.js';

export const CSS_RUEDA = '/css/views/emotes.css';
const SITIOS = Array.from({ length: WHEEL_SIZE }, (_, i) => { const a = (i / WHEEL_SIZE) * 2 * Math.PI; return [50 + 38 * Math.sin(a), 50 - 38 * Math.cos(a)].map((n) => `${n.toFixed(2)}%`); });
const PASO = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function RuedaDeColocar({ wheel, onHueco, foco = false, centro = 'Toca uno para cambiarlo' }) {
  const huecos = SITIOS.map(([left, top], i) => h('button.em-rueda__hueco', { type: 'button', style: { left, top }, dataset: { hueco: i }, attrs: foco && i === 0 ? { 'data-autofocus': '' } : {}, 'on:click': () => { sfx.play('click'); onHueco(i); } }));
  const el = h('div.em-rueda', { role: 'group', aria: { label: 'Tu rueda de emotes' } }, huecos, h('span.em-rueda__centro', centro));
  el.addEventListener('keydown', (e) => {
    const i = huecos.indexOf(document.activeElement);
    if (i < 0 || !PASO[e.key]) return;
    e.preventDefault(); e.stopPropagation();
    huecos[(i + PASO[e.key] + WHEEL_SIZE) % WHEEL_SIZE].focus();
  });
  el.pon = (ids) => huecos.forEach((b, i) => {
    if (b.dataset.emote === ids[i]) return;
    b.dataset.emote = ids[i];
    b.setAttribute('aria-label', `Hueco ${i + 1}: ${findEmote(ids[i])?.name ?? ''}. Cambiarlo`);
    b.replaceChildren(emoteQuieto(ids[i], { size: null }));
  });
  el.pon(wheel);
  return el;
}

/** Deja `id` en ese hueco. Si ya estaba en otro, se cambian el sitio: nunca hay dos iguales. */
export function conEsteEn(wheel, i, id) {
  const next = [...wheel], antes = next.indexOf(id);
  if (antes >= 0) next[antes] = next[i];
  next[i] = id;
  return next;
}
export async function guardarRueda(ids) {
  try { await saveWheel(ids); return true; } catch (e) {
    if (e?.status !== 401) toast.error(e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : api.messageOf(e), { id: 'rueda' });
    return false;
  }
}

export async function ponerEnRueda(emote, { signal } = {}) {
  const [wheel] = await Promise.all([myWheel(), useCss(CSS_RUEDA)]);
  if (signal?.aborted) return false;
  let ocupada = false;
  const m = openModal({
    title: '¿En qué hueco lo pones?', size: 'lg', class: 'em-poner',
    content: h('div.em-poner__fila',
      h('div.em-poner__nuevo', emoteQuieto(emote.id, { size: null }), h('b', emote.name)),
      RuedaDeColocar({ wheel, foco: true, centro: 'Toca el que quieres cambiar', onHueco: async (i) => {
        if (ocupada) return;
        ocupada = true;
        const bien = await guardarRueda(conEsteEn(wheel, i, emote.id));
        ocupada = false;
        if (!bien) return;
        sfx.play('unlock');
        toast.success(`«${emote.name}» ya está en tu rueda.`, { id: 'rueda' });
        m.close(true);
      } })),
    actions: [Button({ label: 'Ahora no', variant: 'ghost', onClick: () => m.close(false) })],
  });
  const cut = () => m.close(false);
  signal?.addEventListener('abort', cut);
  const puesto = await m.closed;
  signal?.removeEventListener('abort', cut);
  return puesto === true;
}

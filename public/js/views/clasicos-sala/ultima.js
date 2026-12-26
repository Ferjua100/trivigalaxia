// Clásicos · «¡ÚLTIMA!» Y «¡TE PILLÉ!» (contrato: docs/CLASICOS.md §3.5 y §6.6). Quién puede pulsar qué y cuándo sale cada botón; quien decide es el servidor.
//
//   canSayLast(room)              ¿sale mi botón?                      lastMove(room)   la jugada: antes de echar la penúltima o con mi ventana abierta
//   catchable(room, now, sent)    [{ seat, key }]: a quién se puede pillar en este momento
//   nextWindow(room, now)         cuándo cambia algo de eso (hora del servidor), o null
//   lastButton(alPulsar) · catchButton(nombre, alPulsar)     los botones
import { h } from '/js/core/dom.js';

const late = (room) => (room.phase === 'playing' ? room.windows.filter((w) => w.key.startsWith('late:')) : []);
const myLate = (room) => late(room).find((w) => w.seat === room.you.seat);

export const canSayLast = (room) => room.phase === 'playing' && Boolean(room.state.you?.canCall);
export function lastMove(room) { const w = myLate(room); return { type: 'call', ...(w ? { window: w.key } : {}) }; }
/** Solo sobre quien tiene una carta y no lleva la etiqueta, y solo dentro de su rato. `sent`: las que ya he pulsado. */
export function catchable(room, now, sent = new Set()) {
  const { state, you } = room;
  if (you.seat === null) return [];
  return late(room).filter((w) => w.seat !== you.seat && now >= w.from && now < w.until && state.counts[w.seat] === 1 && !state.called[w.seat] && !sent.has(w.key)).map((w) => ({ seat: w.seat, key: w.key }));
}
export function nextWindow(room, now) {
  const times = late(room).flatMap((w) => [w.from, w.until]).filter((t) => t > now);
  return times.length ? Math.min(...times) : null;
}

export const lastButton = (onClick, cls = '') => h('button', { type: 'button', class: ['cme-ultima', cls], dataset: { act: 'ultima' }, aria: { keyshortcuts: 'U' }, 'on:click': onClick }, '¡Última!');
export const catchButton = (name, onClick) => h('button.cme__pillar', { type: 'button', dataset: { act: 'pillar' }, aria: { label: `¡Te pillé!: ${name}`, keyshortcuts: 'P' }, 'on:click': onClick }, '¡Te pillé!');

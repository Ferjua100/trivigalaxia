// Clásicos · AJEDREZ · TORNEO · EL DOCENTE: «Acabar por hoy» (docs/TORNEO-AJEDREZ.md §4.8 y §6.4). Suena el timbre: un toque y una pregunta para
// todas las mesas a la vez. No se apaga nunca. Viene elegido «Guardar»: es lo que pasa solo a los 10 minutos si se cierra el portátil sin más.
// En semifinales las dos opciones son «Guardarlo todo» y «Guardar solo las semifinales»: las del cuadro se guardan siempre, con sus relojes enteros.
import { h, mount } from '/js/core/dom.js';
import { Button, glyph, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { COLORES } from '/js/ui/torneo-ajedrez/piezas.js';
import { TIMINGS } from '/shared/clasicos/ajedrez/torneo-online.js';
import { calendario, delCuadro, elDia, enJuego, queViene } from './barra.js';

export function abrirAcabar(env) {
  const { tour } = env, c = calendario(tour, env.now()), vivas = enJuego(tour), cuadro = vivas.filter((t) => delCuadro(tour).includes(t.n)), otras = vivas.length - cuadro.length, min = TIMINGS.savedBankMs / 60_000;
  const luego = c.luego ? elDia(c.luego, c) : 'el próximo día', final = tour.stage === 'final', que = final ? (cuadro.length === 1 ? 'la Gran Final' : '') : cuadro.length === 1 ? 'la semifinal' : `las ${cuadro.length} semifinales`;
  let elegido = 'save', modal = null;
  const caja = h('div.ta-acabar__o', { role: 'radiogroup', aria: { label: 'Qué hacemos con las partidas' } });
  const op = (id, ico, titulo, sub) => h('button.cla-version', { type: 'button', class: { 'es-on': elegido === id }, role: 'radio', dataset: { act: id }, aria: { checked: String(elegido === id) }, 'on:click': () => { elegido = id; pinta(); caja.querySelector('.es-on')?.focus(); } }, h('span.ta-cuando', icon(ico, { size: null })), h('span.cla-version__t', h('b', titulo), h('small', sub)), h('i', glyph('check')));
  const pinta = () => mount(caja, !vivas.length ? null : cuadro.length && otras ? [
    op('save', 'candado', 'Guardarlo todo', `${final ? 'La final' : 'Las del cuadro'}, con el tiempo que les queda. Las demás, con ${min} minutos como mucho en cada reloj.`),
    op('draw', 'escudo', final ? 'Guardar solo la final' : 'Guardar solo las semifinales', otras === 1 ? 'La otra acaba en tablas.' : `Las otras ${otras} acaban en tablas.`)]
    : cuadro.length ? [op('save', 'candado', `Guardar ${que || 'la partida'}`, 'Con el tiempo que les queda ahora. Las partidas del cuadro no acaban nunca en tablas.')]
      : [op('save', 'candado', vivas.length === 1 ? 'Guardar la partida' : `Guardar las ${vivas.length} partidas`, `Siguen ${luego}, lo primero. Con ${min} minutos como mucho en cada reloj.`),
        op('draw', 'escudo', 'Que sean tablas', 'Medio punto para cada persona, y no queda nada a medias.')]);
  pinta();
  const texto = !vivas.length ? `Ahora no hay partidas en juego. Lo siguiente, ${queViene(tour)}, queda para ${luego}. Lo de hoy ya está guardado.`
    : cuadro.length ? `Quedan ${que}${otras ? ` y ${otras === 1 ? '1 partida' : `${otras} partidas`}` : ''}. ${c.luego ? `${elDia(c.luego, c).replace(/^e/, 'E')}, primero esto.` : 'El próximo día, primero esto.'}`
      : `${vivas.length === 1 ? 'Queda 1 partida' : `Quedan ${vivas.length} partidas`} sin terminar. Los puntos de hoy ya están guardados.`;
  modal = openModal({ title: '¿Acabamos por hoy?', size: 'lg', class: 'ta-acabar', content: h('div', { style: COLORES }, h('p', texto), caja),
    actions: [Button({ label: 'Seguir jugando', variant: 'ghost', dataset: { act: 'seguir' }, onClick: () => modal.close() }), Button({ label: 'Acabar por hoy', icon: 'check', size: 'lg', dataset: { act: 'acabar-si' }, onClick: async () => { if (await env.do('later', { tables: elegido })) modal.close(); } })] });
  return modal;
}

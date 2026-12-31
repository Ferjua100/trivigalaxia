// TriviGalaxia — TORRES · #/torres: elegir mazo, campo y nivel, y a jugar (docs/TORRES.md §4). La batalla es otra pantalla: torres-batalla.js.
//
// En la entrega 1 no hay premios: aquí no se promete ninguno.
import { h, useCss } from '/js/core/dom.js';
import { Button, Segmented } from '/js/ui/index.js';
import { CAMPOS, MAZOS, NIVELES, TORRES_NAME } from '/shared/torres/contrato.js';
import { guardado, guardar } from './torres/guardado.js';

export default async function torres(ctx) {
  await useCss('/css/views/torres.css');
  const id = ctx.session.me?.id, elegido = guardado(id);
  const linea = h('p.torres-menu__linea', { role: 'status' });
  const pinta = () => { linea.textContent = MAZOS.find((m) => m.id === elegido.mazo).line; };
  const fila = (clave, titulo, lista) => h('section.torres-menu__fila', h('h2', titulo),
    Segmented({ label: titulo, fill: true, value: elegido[clave], options: lista.map((x) => ({ value: x.id, label: x.name })), onChange: (v) => { elegido[clave] = v; guardar(id, elegido); pinta(); } }));
  pinta();
  return h('section.screen.torres-menu',
    h('header', h('h1', TORRES_NAME), h('p', 'Echa cartas, acierta operaciones y derriba las torres del otro lado.')),
    fila('mazo', 'Tu mazo', MAZOS), linea,
    fila('campo', 'El campo', CAMPOS),
    fila('nivel', 'El nivel', NIVELES),
    Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', sound: 'clickBig', attrs: { 'data-autofocus': '', 'data-focus-key': 'torres-jugar' }, onClick: () => ctx.navigate('/torres/batalla', { query: { ...elegido } }) }));
}

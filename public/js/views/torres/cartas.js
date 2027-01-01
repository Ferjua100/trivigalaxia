// Torres · «Ver las cartas»: las ocho del mazo elegido, con lo que gastan y lo que hace cada una. Los textos y los dibujos son los de la batalla.
import { h } from '/js/core/dom.js';
import { openModal, toast } from '/js/ui/index.js';
import { VIEWS_VERSION } from '/shared/version.js';
import { MAZOS, PAQUETE } from '/shared/torres/contrato.js';

let abriendo = false;
export async function verCartas(mazo, { signal } = {}) {
  if (abriendo) return;
  abriendo = true;
  try {
    const r = await fetch(`${PAQUETE.datos}?v=${VIEWS_VERSION}`, { signal });
    if (!r.ok) throw new Error(String(r.status));
    const { raw, mazos, frases } = await r.json(), por = new Map(raw.cards.cards.map((c) => [c.id, c]));
    if (signal?.aborted) return;
    const cartas = mazos[mazo].cartas.map((id) => por.get(id));
    openModal({
      title: MAZOS.find((m) => m.id === mazo).name, size: 'lg', class: 'torres-cartas',
      content: [
        h('p', 'El número es la energía que gasta. Las que traen operación salen con mucha más fuerza si aciertas: la mitad más de vida y de daño.'),
        h('ul', cartas.map((c) => h('li', h('span.torres-cartas__dibujo', h('img', { src: c.art, alt: '', decoding: 'async' }), h('b', { aria: { label: `Gasta ${c.cost} de energía` } }, c.cost)),
          h('div', h('strong', c.name), h('p', frases[c.id]), c.mathGate ? h('small', 'Trae operación') : null)))),
      ],
    });
  } catch (error) {
    if (!signal?.aborted) { console.warn('[torres] no llegan las cartas:', error); toast.error('Las cartas no han llegado. Prueba otra vez.', { id: 'torres-cartas' }); }
  } finally { abriendo = false; }
}

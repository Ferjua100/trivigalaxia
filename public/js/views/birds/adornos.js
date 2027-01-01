// Multiplica Birds — LO QUE DICEN DE CADA ADORNO la tienda y «Mi colección»: si es suyo, si se vende o cómo se consigue, y cuánto lleva.
// `cuenta`: GET /api/birds/cuenta (docs/API.md §32). Las reglas son las de shared/birds: aquí solo se ponen las palabras.
import { h } from '/js/core/dom.js';
import { Button, Card, RarityTag, openModal, artIcon } from '/js/ui/index.js';
import { RANURAS, RAREZA, estampa, ranura } from '/js/views/birds/pajaro.js';
import { ADORNOS } from '/shared/birds/adornos.js';
import { ARMARIO, TROZOS_COFRE, frase, pegaAdorno, precioDe } from '/shared/birds/cofres.js';
import { TROZOS } from '/shared/birds/economia.js';
import { mundoPorId } from '/shared/birds/niveles.js';
import { avanceDe } from '/shared/birds/progreso.js';
import { BIRDS_NAME, PAQUETE } from '/shared/birds/contrato.js';
import { GRAN, NORMAL } from '/shared/cofres-de-juego.js';

export const CSS_ADORNOS = '/css/views/tienda-birds.css';
export const pideCuenta = async (ctx) => (await ctx.api.get('/birds/cuenta', { signal: ctx.signal })).cuenta;
export const arte = (archivo) => `${PAQUETE.arte}${archivo}.webp`;

const ORDEN = { common: 0, rare: 1, epic: 2, legendary: 3 };
const LUGAR = Object.fromEntries(RANURAS.map((r, i) => [r.id, i]));
/** Por rareza, que es también por precio, y luego por tipo. */
export const porRareza = (a, b) => ORDEN[a.rareza] - ORDEN[b.rareza] || LUGAR[a.ranura] - LUGAR[b.ranura];
export const cuesta = (x) => ({ monedas: precioDe(x.id), trozos: TROZOS[x.rareza] });

/**
 * { grupo: 'tuyo' | 'profe' | 'venta' | 'espera' | 'jugando', corto, texto, avance: { llevo, de } | null }
 * `corto` cabe en la chapa de una tarjeta; `texto` es la frase entera.
 */
export function estadoDe(x, cuenta) {
  const pega = pegaAdorno(x.id, { tengo: cuenta.adornos, mundos: cuenta.mundos });
  const mundo = x.espera && mundoPorId(x.espera), como = x.camino ? `${x.como}.` : mundo ? `Podrás comprarlo y te podrá salir en los cofres cuando completes el mundo ${mundo.id}, «${mundo.nombre}».` : '';
  if (cuenta.profe) return { grupo: 'profe', corto: 'Abierto', texto: como, avance: null };
  if (pega === 'ya-lo-tiene') return { grupo: 'tuyo', corto: 'Tuyo', texto: '¡Ya es tuyo!', avance: null };
  if (pega === 'solo-jugando') {
    const avance = avanceDe(x.camino, cuenta);
    return { grupo: 'jugando', corto: x.como, texto: como, avance: avance.de > 1 ? avance : null };
  }
  if (pega === 'espera-a-su-mundo') return { grupo: 'espera', corto: `Completa el mundo ${mundo.id}`, texto: como, avance: null };
  return { grupo: 'venta', corto: '', texto: '', avance: null };
}

/** Una tarjeta con el pájaro llevándolo. `pie`: lo de abajo; `estado`: lo que lee quien no la ve. */
export function tarjetaAdorno(x, { pie, estado, clase, onClick }) {
  const card = Card({ pad: 'sm', class: ['tienda-card', 'tb-card', clase], dataset: { art: `adorno:${x.id}`, rarity: RAREZA[x.rareza], ranura: x.ranura }, ariaLabel: `${x.nombre}. ${ranura(x.ranura).uno}. ${estado}`, onClick },
    h('span.tienda-card__art', estampa(x.id)), h('span.tienda-card__name', x.nombre), RarityTag(RAREZA[x.rareza]), h('span.tienda-card__foot', pie));
  card.dataset.focusKey = `adorno-${x.id}`;
  return card;
}

/** «¿Qué hay en los cofres?»: la misma tabla del sorteo, dicha por shared/birds/cofres.js. */
export function ventanaCofres(ctx, cuenta) {
  const armario = { ...ARMARIO, tengo: cuenta.adornos, mundos: cuenta.mundos, busca: cuenta.busca, trozos: cuenta.trozos, ayudas: cuenta.ayudas };
  const fila = (dibujo, texto) => h('li.tb-como__fila', h('img', { src: arte(dibujo), alt: '', width: 64, height: 60 }), h('p', texto));
  const m = openModal({
    title: '¿Qué hay en los cofres?', size: 'lg', class: 'tienda-modal tb-como', align: 'left',
    content: [
      h('p', `Los cofres de adornos se ganan jugando a ${BIRDS_NAME}. No se compran.`),
      h('ul.tb-como__lista',
        fila('chest_wood_closed', frase(armario, { clase: NORMAL }, cuenta.candados)),
        fila('chest_epic_closed', frase(armario, { clase: GRAN }, cuenta.candados)),
        h('li.tb-como__fila', h('span.tb-como__icono', artIcon('candado-abierto')), h('p', 'Cada partida abre candados del cofre: al acabarla, al ganar algo nuevo y al acertar multiplicaciones.')),
        h('li.tb-como__fila', h('span.tb-como__icono', artIcon('estrella')), h('p', `En cada cofre hay ${TROZOS_COFRE} trozos. Elige un adorno, junta los suyos y te lo llevas sin gastar monedas. Si cambias de adorno, no pierdes ninguno.`)))],
    actions: [Button({ label: 'Vale', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })],
  });
  return m;
}
export { ADORNOS };

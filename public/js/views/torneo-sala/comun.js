// TriviGalaxia · Modo torneo · PIEZAS COMUNES de la sala de quien juega (docs/TORNEO.md §12). Las del duelo, el camino y la estampa están en ui/torneo/piezas.js.
//
//   env (lo crea ../torneo-sala.js): { ctx, to, rc, code, guest, planets, live(texto), exit(), go(ruta, opciones) }
//   Todas las pantallas: Pantalla(env, extra?) → { el, update(), destroy?() }
//
//   yo(env) · persona(env, id)               de `to_people`; si falta, una ficha en blanco para no dejar un hueco
//   luz(n) · frase(env, { id, arg })         «4 luces» · el texto de una mención
//   miDuelo(env)                             { duel, mates: [id], final, trio } de la ronda en curso, o null
//   Planeta(env, pack)                       su dibujo, o su emoji si aún no se sabe cómo es
//   Cuenta({ before, after })                «Empieza en 8» → { el, set(hora del servidor | null), destroy() }
//   Barra({ title, sub, onExit, end })       la cabecera con el botón de salir
import { h, mount, fmtNumber } from '/js/core/dom.js';
import { IconButton } from '/js/ui/index.js';
import { planetEl } from '/js/art/index.js';
import { ws } from '/js/core/ws.js';
import { MENTIONS } from '/shared/torneo/online.js';

const NOBODY = { id: null, name: '…', equipped: { avatar: 'lumi', frame: null, title: null, guide: 'lumi' }, here: false };
export const persona = (env, id) => env.to.person(id) ?? { ...NOBODY, id };
export const yo = (env) => persona(env, env.to.you?.id);
export const luz = (n) => `${fmtNumber(n)} ${n === 1 ? 'luz' : 'luces'}`;
export const plural = (n, one, many) => `${fmtNumber(n)} ${n === 1 ? one : many}`;
export const corto = (pack) => String(pack?.name ?? '').replace(/^Planeta\s+/i, '');
const NUMBERS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco'];
export const letra = (n) => NUMBERS[n] ?? String(n);
export const Mayus = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function frase(env, { id, arg = null }) {
  const text = MENTIONS.find((mention) => mention.id === id)?.text ?? '';
  return text.replace('{n}', arg).replace('{planeta}', env.to.tour?.config.packs.find((pack) => pack.id === arg)?.name ?? 'su planeta').replace('{nombre}', () => persona(env, arg).name);
}

export function miDuelo(env) {
  const { tour, you } = env.to, duel = tour?.duels.find(({ who }) => who.includes(you?.id));
  return duel ? { duel, mates: duel.who.filter((id) => id !== you.id), final: tour.step?.kind === 'final', trio: duel.who.length === 3 } : null;
}

export function Planeta(env, pack) {
  const full = pack.colors ? pack : { ...env.planets.get(pack.id), ...pack };
  return h('span.tor-planeta', { aria: { hidden: 'true' } }, full.colors ? planetEl(full, { size: null, animated: false }) : h('span.emoji', pack.emoji ?? '🪐'));
}

/** Lo que queda de una fase, en segundos. Quieto en una pausa: basta con `set(null)`. */
export function Cuenta({ before = 'Empieza en ', after = '', onSecond } = {}) {
  const n = h('b.t-num'), el = h('p.tor-cuenta', { role: 'timer', aria: { live: 'off' } }, before, n, after);
  let endsAt = null, timer = 0, last = null;
  function tick() {
    const s = Math.max(0, Math.ceil((endsAt - ws.serverNow()) / 1000));
    if (s === last) return;
    last = s; n.textContent = String(s); onSecond?.(s);
  }
  return {
    el,
    set(at) {
      if (at === endsAt && at !== null) return;
      endsAt = at; last = null; clearInterval(timer); el.hidden = at === null;
      if (at !== null) { tick(); timer = setInterval(tick, 200); }
    },
    destroy() { clearInterval(timer); },
  };
}

export const Barra = ({ title, sub = null, onExit, end = null }) => h('header.tor-barra', IconButton({ icon: 'salir', label: 'Salir del torneo', round: true, size: 'sm', variant: 'secondary', dataset: { act: 'salir' }, onClick: onExit }),
  h('div.tor-barra__t', h('h1', { tabindex: -1 }, title), sub ? h('p', sub) : null), end);

/** Cambia el contenido solo si ha cambiado de verdad: así un `to_state` repetido no reinicia un dibujo ni se lleva el foco. */
export function repinta(host, key, make) {
  if (host.dataset.key === key) return false;
  host.dataset.key = key;
  mount(host, make());
  return true;
}

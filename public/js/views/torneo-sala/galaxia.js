// TriviGalaxia · Modo torneo · LA COPA GALAXIA en la pantalla de quien juega: tu equipo, antes de las preguntas y con la cuenta (docs/TORNEO.md §24.7).
// Las preguntas son las de siempre (duelo.js, con la cabecera de tu equipo) y mirar, WatchScreen (momentos.js).
//   miEquipo(env)      { cup, lead, instead, who } de `tour.galaxy`, o null si no tienes
//   TeamsScreen(env)   → { el, update(), onShow(), destroy() }
import { h, listText } from '/js/core/dom.js';
import { Cara, colorDeCopa, emblemaEl, encogeNombre, nombreEl } from '/js/ui/torneo/piezas.js';
import { GALAXY } from '/shared/torneo/galaxia.js';
import { CUP_NAMES } from '/shared/torneo/online.js';
import { Cuenta, persona, repinta } from './comun.js';

export const miEquipo = ({ to: { tour, you } }) => tour?.galaxy?.teams.find(({ lead, who }) => lead === you.id || who.includes(you.id)) ?? null;

export function TeamsScreen(env) {
  const { ctx, to, rc } = env, me = to.you.id, body = h('div.tor-equipo__c'), el = h('section.tor-pant.tor-equipo', h('div.tor-toca__luz', { aria: { hidden: 'true' } }), body);
  let counting = false, told = null;
  /** Encoge los nombres que no quepan, y el que ni así (16 letras muy anchas en un móvil) va en dos líneas. */
  const fit = () => {
    if (!el.isConnected) return;
    const names = body.querySelectorAll('li [data-fit]');
    for (const node of names) node.classList.remove('is-dos');
    encogeNombre(el);
    for (const node of names) if (node.scrollWidth > node.clientWidth + 1) node.classList.add('is-dos');
  };
  const cuenta = Cuenta({ onSecond: (n) => { if (counting && n > 0) ctx.sfx.play('countdown', { n }); } });
  el.append(cuenta.el);
  function update() {
    const team = miEquipo(env), room = rc.room;
    // sin equipo no se llega aquí; y al cerrarse la fase, se queda lo que hubiera
    if (team) {
      const { cup, lead, instead, who } = team, mine = lead === me, person = persona(env, lead), people = who.map((id) => persona(env, id)), gone = instead && mine ? persona(env, instead).name : null;
      for (const [k, value] of Object.entries(colorDeCopa(cup))) el.style.setProperty(k, value);
      const focused = body.contains(document.activeElement);
      if (repinta(body, JSON.stringify([team, person.here, person.name, people.map(({ name }) => name), gone]), () => [
        h('div.tor-equipo__lleva', { class: { 'is-lejos': person.here === false } }, Cara(person, { animated: true }), h('i', emblemaEl(cup, { size: null }))),
        h('p.tor-equipo__copa', `La ${GALAXY.name}`),
        h('h1', { tabindex: -1 }, mine ? '¡Llevas un equipo!' : ['Vas en el equipo de ', nombreEl(person.name), '.']),
        gone ? h('p.tor-equipo__por', `Llevas el equipo de la ${CUP_NAMES[cup]}: `, nombreEl(gone), ' no está.') : null,
        h('p.tor-equipo__regla', mine ? 'Una luz si aciertas tú. ' : ['Una luz si acierta ', nombreEl(person.name), '. '], 'Otra si acierta al menos la mitad del equipo.'),
        people.length ? h('ul', people.map((one) => h('li', { class: { 'is-yo': one.id === me }, aria: { current: one.id === me ? 'true' : null } }, Cara(one), h('span', { dataset: { fit: '' } }, nombreEl(one.name))))) : null,
      ])) {
        fit();
        if (focused) body.querySelector('h1').focus({ preventScroll: true });
      }
      const says = mine ? `Llevas un equipo: ${listText(people.map(({ name }) => name))}` : `Vas en el equipo de ${person.name}`;
      if (told !== `${lead}`) { told = `${lead}`; env.live(says); }
    }
    counting = room?.phase === 'countdown' && !room.paused;
    cuenta.set(room?.phase === 'countdown' ? (room.paused ? null : room.phaseEndsAt) : to.tour.phaseEndsAt);
  }
  update();
  return { el, update, onShow() { fit(); document.fonts?.ready.then(fit); }, destroy: cuenta.destroy };
}

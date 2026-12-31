// TriviGalaxia — LA PIZARRA DEL TORNEO: la barra del profe (docs/TORNEO.md §6.1 y §12.3).
// Sale al mover el ratón, tocar la pantalla o con el tabulador, y se esconde a los 4 s aunque el ratón se quede encima. Donde hay un botón grande que
// pulsar (cómo va, la pausa y el silencio) tiene sitio reservado: su alto está en --barra y así no tapa nada. Lo que solo le importa al profe (quién puede necesitar
// ayuda, que se va justo de tiempo) se queda dentro: en grande no se ve nunca.
import { h, mount } from '/js/core/dom.js';
import { Button, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { silencioEl } from '/js/art/torneo/rondas.js';
import { prefs } from '/js/core/store.js';
import { Cara, nombreEl } from '/js/ui/torneo/piezas.js';
import { GALAXY } from '/shared/torneo/galaxia.js';
import { joinAddress } from '../comun.js';
import { hora } from './comun.js';
import { Hasta } from './crear.js';

const HIDE_MS = 4000;
/** Con el teclado, o leyendo la respuesta de «¿Qué copa es mejor?», algo más. */
const SLOW_MS = 8000;
const PLAYING = ['draw', 'vs', 'pick', 'duels', 'recap', 'cups', 'fans', 'final', 'teams', 'galaxy'];
const LEAGUE_ON = ['draw', 'vs', 'pick', 'duels', 'recap', 'cups', 'fans'];
/** Lo que pasará con la Copa Galaxia (§24.2), en cualquier momento en que lo diga el servidor; también en la ceremonia, si no se ha jugado. */
const GALAXY_SAYS = {
  on: () => `Al final, la ${GALAXY.name}.`, part: () => `La ${GALAXY.name}, al acabar la segunda parte.`, skip: () => `Sin ${GALAXY.name}.`, people: () => `Sin ${GALAXY.name}: hacen falta más personas.`,
  cups: () => `Sin ${GALAXY.name}: hacen falta dos copas con quien las ha ganado.`, time: (until) => `Sin ${GALAXY.name}: no da tiempo${until ? ` antes de las ${hora(until)}` : ''}.`,
};
export const suena = () => prefs.get('sfxOn') || prefs.get('musicOn');

export function Barra(env) {
  const { ctx } = env;
  let timer = 0, people = null;

  const tool = (act, iconName, label, onClick, more = {}) => { const text = h('span.tor-barra__letra', label), node = h('button.tor-barra__boton', { type: 'button', dataset: { act }, 'on:click': () => { ctx.sfx.play('click'); onClick(); }, ...more }, h('span.tor-barra__icono', typeof iconName === 'string' ? icon(iconName, { size: null }) : iconName), text); node.write = (name, words) => { if (node.dataset.icon === name && text.textContent === words) return; node.dataset.icon = name; node.querySelector('.tor-barra__icono').replaceChildren(icon(name, { size: null })); text.textContent = words; }; return node; };
  const running = () => env.tour.duels.some((duel) => !duel.over);

  /* lo que pide confirmación */
  async function next() {
    const { phase } = env.tour;      // va en la orden: si mientras tanto ha cambiado, el servidor no hace nada (§24.2)
    if (env.tour.phase === 'duels' && running() && !await confirmDialog({ title: '¿Pasamos ya?', message: 'Aún hay duelos en marcha. Se cierran con las luces que lleven y se quedan todas en el cielo.', confirmLabel: 'Pasar', cancelLabel: 'Esperar' })) return;
    if (env.tour.phase === 'final' && !await confirmDialog({ title: env.you.host.galaxy === 'on' ? `¿Pasamos a la ${GALAXY.name}?` : '¿Pasamos a la ceremonia?', message: 'La Gran Final se cierra con las luces que haya ahora.', confirmLabel: 'Pasar', cancelLabel: 'Esperar' })) return;
    if (env.tour.phase === 'galaxy' && !await confirmDialog({ title: '¿Pasamos a la ceremonia?', message: `La ${GALAXY.name} se cierra con las luces que haya ahora. Las copas ya ganadas no cambian.`, confirmLabel: 'Pasar', cancelLabel: 'Esperar' })) return;
    env.host('next', { phase });
  }
  async function shorter() {
    const at = env.you.host.shorterEndsAt;
    if (at !== null && await env.host('shorter')) toast.info(`Quitamos una ronda. Acabaríais sobre las ${hora(env.toLocal(at))}.`, { id: 'torneo-barra' });
  }
  async function toFinal() { if (await confirmDialog({ title: '¡Directos a la Gran Final!', message: `Se cierran los duelos en marcha y de cada copa pasan los mejores con lo jugado. Todo el mundo conserva sus luces.${env.you.host.galaxy === 'on' ? ` La ${GALAXY.name} no se juega; puedes volver a ponerla en la barra.` : ''}`, confirmLabel: 'Ir a la Gran Final', cancelLabel: 'Ahora no' })) env.host('final'); }
  async function end() { if (await confirmDialog({ title: '¿Acabar el torneo ya?', message: ['teams', 'galaxy'].includes(env.tour.phase) ? `Sin ${GALAXY.name}: iréis directos a la ceremonia, con las copas que ya se han ganado. Lo jugado cuenta.` : 'Sin Gran Final ni copas: veréis el cielo y los momentos de cada persona. Lo jugado cuenta.', confirmLabel: 'Acabar', cancelLabel: 'Seguir jugando', danger: true })) env.host('end'); }

  const pause = tool('pausa', 'pausa', 'Pausa', env.togglePause), hush = tool('silencio', silencioEl(), 'Silencio', () => env.host('hush')), forward = tool('siguiente', 'siguiente', 'Siguiente', next);
  const less = tool('una-menos', 'saltar', 'Una ronda menos', shorter), final = tool('final', 'bandera', 'Ir ya a la Gran Final', toFinal), galaxy = tool('copa-galaxia', 'planeta', `Quitar la ${GALAXY.name}`, () => env.host('galaxy', { on: env.you.host.galaxy !== 'on' })), fast = tool('deprisa', 'rayo', 'Deprisa', () => env.host('fast'));
  const lock = tool('entrada', 'candado-abierto', 'Entrada abierta', () => env.host('lock', { on: !env.tour.locked })), sound = tool('sonido', 'sonido-on', 'Sonido', env.toggleSound), again = tool('leer', 'altavoz-voz', 'Leer otra vez', () => env.readAgain());
  const badge = h('i.tor-barra__punto'), group = tool('gente', 'amigos', 'Quiénes están', openPeople), stop = tool('acabar', 'salir', 'Acabar', end);
  group.append(badge);
  const code = h('span.tor-barra__codigo'), time = h('button.tor-barra__hora', { type: 'button', title: 'Cambiar la hora', dataset: { act: 'hora' }, 'on:click': () => { ctx.sfx.play('click'); openTime(); } }), advice = h('div.tor-barra__consejo'), says = h('span.tor-barra__galaxia', { role: 'status' }), question = h('button.link-btn.tor-barra__copas', { type: 'button', dataset: { act: 'copas' }, 'on:click': () => { answer.hidden = !answer.hidden; show(SLOW_MS); } }, '¿Qué copa es mejor?'), answer = h('span.tor-barra__respuesta', { role: 'status' }, '«Ninguna es mejor: el nombre se sortea.»');
  answer.hidden = true;
  const el = h('div.tor-barra', { role: 'toolbar', aria: { label: 'Mandos del profe' } }, h('div.tor-barra__arriba', code, time, says, advice, question, answer), h('div.tor-barra__botones', pause, hush, forward, less, final, galaxy, fast, lock, sound, again, group, stop));

  /* la hora de acabar */
  function openTime() {
    let picked = env.you.host.until;
    const modal = openModal({ title: 'Tenemos hasta las…', size: 'md', align: 'left', content: h('div.clase-field', Hasta({ value: picked, onChange: (ms) => { picked = ms; } }), h('p', 'El torneo se ajusta para acabar a esa hora. En la pizarra no se ve.')),
      actions: [Button({ label: 'Ahora no', variant: 'ghost', onClick: () => modal.close() }), Button({ label: 'Guardar', icon: 'check', dataset: { act: 'guardar-hora' }, onClick: async () => { if (picked === env.you.host.until || await env.host('until', { at: picked })) modal.close(); } })] });
  }
  /* quiénes están */
  function openPeople() {
    if (people) return;
    const list = h('div.tor-gente'), modal = openModal({ title: 'Quiénes están', size: 'lg', align: 'left', content: list, onClose: () => { people = null; } });
    const paint = () => {
      const needy = new Set(env.you.host.needsHelp), named = [...needy].map(env.person).filter(Boolean), sorted = [...env.people].sort((a, b) => a.name.localeCompare(b.name, 'es'));
      mount(list, ...named.map(({ name }) => h('p.tor-gente__ayuda', icon('ayuda', { size: 26 }), `Puede que ${name} necesite ayuda.`)),
        h('ul', sorted.map((person) => h('li', { class: { 'is-lejos': !person.here } }, Cara(person), h('span', h('b', nombreEl(person.name)), h('span', person.here ? (person.guest ? 'Sin cuenta' : 'Con cuenta') : 'Sin conexión ahora')),
          Button({ label: 'Sacar', size: 'sm', variant: 'ghost', dataset: { act: 'sacar', who: person.id }, attrs: { 'aria-label': `Sacar a ${person.name}` }, onClick: async () => { if (await confirmDialog({ title: `¿Sacar a ${person.name}?`, message: 'Saldrá del torneo y no podrá volver a entrar en este.', confirmLabel: 'Sacar', cancelLabel: 'Que siga', danger: true }) && await env.host('kick', { who: person.id })) people?.paint(); } })))));
      if (!sorted.length) mount(list, h('p', 'Todavía no ha entrado nadie.'));
    };
    people = { paint, close: () => modal.close() }; paint();
  }

  function update() {
    const { tour, you } = env, { phase, step, paused } = tour, { needsHelp, endsAt, until, suggest, shorterEndsAt } = you.host, playing = PLAYING.includes(phase);
    pause.write(paused ? 'jugar' : 'pausa', paused ? 'Seguir' : 'Pausa'); hush.hidden = Boolean(paused); lock.write(tour.locked ? 'candado' : 'candado-abierto', tour.locked ? 'Entrada cerrada' : 'Entrada abierta'); lock.hidden = phase === 'ceremony';
    lock.setAttribute('aria-pressed', String(tour.locked)); sound.write(suena() ? 'sonido-on' : 'sonido-off', suena() ? 'Con sonido' : 'Sin sonido');
    less.hidden = shorterEndsAt === null || suggest === 'shorter'; final.hidden = !LEAGUE_ON.includes(phase) || step?.kind === 'final' || suggest === 'final'; fast.hidden = phase !== 'ceremony' || tour.scene?.id === 'aplauso'; stop.hidden = !playing && phase !== 'intro';
    const cup = you.host.galaxy;
    says.textContent = cup ? GALAXY_SAYS[cup]?.(until) ?? '' : ''; says.hidden = !says.textContent;
    galaxy.hidden = !['on', 'skip'].includes(cup) || ['lobby', 'teams', 'galaxy', 'ceremony', 'finished'].includes(phase); galaxy.write(cup === 'on' ? 'cruz' : 'planeta', `${cup === 'on' ? 'Quitar' : 'Poner'} la ${GALAXY.name}`);
    badge.hidden = !needsHelp.length; badge.textContent = String(needsHelp.length); group.setAttribute('aria-label', needsHelp.length ? `Quiénes están. ${needsHelp.length === 1 ? 'Puede que alguien necesite ayuda' : `Puede que ${needsHelp.length} personas necesiten ayuda`}` : 'Quiénes están');
    time.hidden = !playing && phase !== 'intro';
    time.replaceChildren(icon('reloj', { size: null }), h('span', [endsAt ? `Acaba sobre las ${hora(env.toLocal(endsAt))}` : null, until ? `Tenéis hasta las ${hora(until)}` : 'Poner hora de acabar'].filter(Boolean).join(' · ')));
    code.hidden = tour.locked || !playing; code.replaceChildren(`Entra en ${joinAddress()} con `, h('b', tour.code));
    const kind = suggest === 'shorter' && shorterEndsAt === null ? null : suggest;
    if (advice.dataset.kind !== String(kind)) {
      advice.dataset.kind = String(kind);
      mount(advice, ...(!kind ? [] : [h('b', kind === 'final' ? 'Para acabar a tiempo, ve ya a la Gran Final.' : 'Vais justos de tiempo.'), Button({ label: kind === 'final' ? 'Ir ya' : 'Una ronda menos', size: 'sm', variant: 'primary', dataset: { act: 'consejo' }, onClick: kind === 'final' ? toFinal : shorter })]));
    }
    advice.hidden = !kind || !playing;
    question.hidden = !tour.cups || !playing; if (question.hidden) answer.hidden = true;
    people?.paint();
  }

  /* cuándo se ve */
  let until = 0;
  function show(ms = HIDE_MS) {
    if (el.hidden) return;
    el.classList.add('is-on'); env.root.classList.add('con-barra');
    until = Math.max(until, Date.now() + ms); clearTimeout(timer); timer = setTimeout(hide, until - Date.now());
  }
  function hide(force) {
    clearTimeout(timer);
    if (force !== true && document.documentElement.classList.contains('has-modal')) { timer = setTimeout(hide, HIDE_MS); return; }      // con una ventana abierta, espera
    until = 0; answer.hidden = true;
    if (el.contains(document.activeElement)) document.activeElement.blur();
    el.classList.remove('is-on'); env.root.classList.remove('con-barra');
  }
  let spot = null;
  ctx.on(env.root, 'pointermove', (e) => { const now = `${e.clientX} ${e.clientY}`; if (now !== spot) { spot = now; show(); } });
  ctx.on(env.root, 'pointerdown', () => show());
  el.addEventListener('focusin', () => show()); el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') show(SLOW_MS); });
  const tall = new ResizeObserver(() => { if (el.offsetHeight) env.root.style.setProperty('--barra', `${el.offsetHeight}px`); });
  tall.observe(el);
  ctx.onCleanup(() => { clearTimeout(timer); tall.disconnect(); people?.close(); });
  return { el, update, show, hide: () => hide(true), get visible() { return el.classList.contains('is-on'); }, next, openPeople, setHidden(off) { if (off === el.hidden) return; el.hidden = off; if (off) { el.classList.remove('is-on'); env.root.classList.remove('con-barra'); } } };
}

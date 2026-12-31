// TriviGalaxia — CREAR UN TORNEO CON AMIGOS · #/torneo   (docs/TORNEO.md §12.2 y §13.1)
//
// Cuánto dura, la dificultad (en Fácil, «Con calma» a la vista) y los planetas; en «Más opciones», lo demás. Un botón: «¡Crear torneo!». El de clase se
// crea en el Modo clase (views/clase/torneo/crear.js).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, DifficultyIcon, EmptyState, IconButton, Segmented, Stage, Switch, glyph, openModal, toast } from '/js/ui/index.js';
import { icon, planetEl } from '/js/art/index.js';
import { control, offReason, onControl } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { soloHoja, useScenes } from '/js/ui/torneo/escenas.js';
import { copaEl, rayos } from '/js/ui/torneo/piezas.js';
import { tournaments } from '/js/online/tournament-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { CUPS, PACES, TOURNAMENT_CONFIG, TOURNAMENT_MODE } from '/shared/torneo/online.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { plan, shortsWarning } from '/shared/torneo/reglas.js';
import { corto } from './torneo-sala/comun.js';

const HOME = '/online', KEY = 'tg:torneo:amigos:v1', FIRST = 3, REST = 'Los torneos con amigos están descansando.', ADULT = 'Pide a un adulto que lo active en la Zona de adultos.';
const PACE_NAMES = { corto: 'Corto', normal: 'Normal' };
const KEEP = ['pace', 'packIds', 'difficulty', 'rounds', 'questions', 'calm', 'surprises', 'cheers', 'fans', 'crowd'];
const last = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {}; } catch { return {}; } };
const keep = (config) => { try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* modo privado */ } };

export default async function view(ctx) {
  await Promise.all([useScenes(), ...['/css/game.css', '/css/views/sala.css', '/css/emotes-sala.css', '/css/views/torneo.css'].map((path) => useCss(path))]);      // el mismo orden que la sala (torneo-sala.js)
  soloHoja('/css/views/torneo.css');
  ctx.setTitle(TOURNAMENT_MODE.name);
  const body = h('div.tor-ami__cuerpo'), foot = h('footer.tor-pie');
  const head = h('header.tor-barra', IconButton({ icon: 'back', label: 'Volver', round: true, size: 'sm', variant: 'secondary', sound: 'back', dataset: { act: 'volver' }, onClick: () => ctx.navigate(HOME) }), h('div.tor-barra__t', h('h1', { tabindex: -1 }, 'Torneo con amigos'), h('p', `De ${TOURNAMENT_MODE.minPlayers} a ${TOURNAMENT_MODE.maxPlayers} jugadores.`)));
  const el = h('section.view.tor-pant.tor-ami', head, body, foot);
  const closed = (node) => { mount(body, node); mount(foot); };
  const back = () => Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => ctx.navigate(HOME) });

  function form(options) {
    const known = new Set(options.packs.map(({ id }) => id)), saved = last(), { maxPacks } = options.limits;
    const cfg = Object.fromEntries(KEEP.map((key) => [key, saved[key] ?? TOURNAMENT_CONFIG[key]]));
    cfg.packIds = cfg.packIds.filter((id) => known.has(id)).slice(0, maxPacks);
    if (!cfg.packIds.length) cfg.packIds = options.packs.filter((pack) => !pack.custom && pack.enough[2]).map(({ id }) => [Math.random(), id]).sort(([a], [b]) => a - b).slice(0, FIRST).map(([, id]) => id);
    if (!PACE_NAMES[cfg.pace]) cfg.pace = 'normal';
    if (cfg.difficulty !== 'auto' && !options.difficulties.includes(cfg.difficulty)) cfg.difficulty = 'auto';
    const packOf = (id) => options.packs.find((pack) => pack.id === id);
    const field = (iconName, title, ...content) => h('div.tor-campo', h('h2.tor-campo__t', icon(iconName, { size: 22 }), title), content);

    const pace = Segmented({ fill: true, label: 'Duración', value: cfg.pace, options: options.paces.map(({ id, minutes }) => ({ value: id, label: PACE_NAMES[id], sub: `unos ${minutes} minutos` })), onChange: (id) => { cfg.pace = id; if (cfg.questions === PACES[id].questions) cfg.questions = null; paint(); } });
    const level = Segmented({ fill: true, size: 'sm', label: 'Dificultad', value: cfg.difficulty, options: ['auto', ...options.difficulties].map((id) => ({ value: id, label: id === 'auto' ? 'Auto' : DIFFICULTIES[id].name, icon: DifficultyIcon(id) })), onChange: (id) => { cfg.difficulty = id; paint(); } });
    const calm = Switch({ checked: cfg.calm, label: 'Con calma', sub: 'Más tiempo en cada pregunta', class: 'tor-ami__calma', onChange: (on) => { cfg.calm = on; } });
    const chosen = h('div.tor-planetas'), why = h('p.tor-ami__aviso', { role: 'status', hidden: true });
    const more = h('button.tor-ami__mas', { type: 'button', dataset: { act: 'mas-opciones' }, 'on:click': openMore }, h('b', 'Más opciones'), h('span', 'Rondas, preguntas, sorpresas…'), glyph('next'));
    const go = Button({ label: '¡Crear torneo!', icon: 'jugar', size: 'xl', shine: true, block: true, sound: 'clickBig', dataset: { act: 'crear' }, onClick: create });

    function problem() {
      if (!cfg.packIds.length) return 'Elige al menos un planeta.';
      const level = cfg.difficulty === 'auto' ? 2 : cfg.difficulty, { pace, rounds, questions, calm: slow } = cfg;
      return shortsWarning({ packs: cfg.packIds.map(packOf), level, plan: plan({ people: options.limits.minPlayers, pace, difficulty: level, rounds, questions, calm: slow, kind: 'friends' }) });
    }
    function paint() {
      calm.hidden = cfg.difficulty !== 1;
      mount(chosen, h('ul', cfg.packIds.map(packOf).map((pack) => h('li', h('span.tor-planeta', { aria: { hidden: 'true' } }, planetEl(pack, { size: null, animated: false })), h('span', corto(pack))))), Button({ label: 'Cambiar', size: 'sm', variant: 'secondary', dataset: { act: 'planetas' }, onClick: openPlanets }));
      const text = problem();
      why.hidden = !text; why.textContent = text ?? ''; go.setDisabled(!!text);
    }
    function openPlanets() {
      const count = h('p', { role: 'status' }), say = () => { count.textContent = `${cfg.packIds.length} de ${maxPacks}, como mucho.`; };
      const list = h('div.tor-elige', { role: 'group', aria: { label: 'Planetas del torneo' } }, options.packs.map((pack) => h('button', { type: 'button', dataset: { pack: pack.id }, aria: { pressed: String(cfg.packIds.includes(pack.id)) }, 'on:click': (e) => {
        const on = cfg.packIds.includes(pack.id);
        if (!on && cfg.packIds.length >= maxPacks) { ctx.sfx.play('error'); count.textContent = `Ya tienes ${maxPacks}. Quita uno para poner otro.`; return; }
        cfg.packIds = on ? cfg.packIds.filter((id) => id !== pack.id) : [...cfg.packIds, pack.id];
        ctx.sfx.play(on ? 'toggleOff' : 'toggleOn'); e.currentTarget.setAttribute('aria-pressed', String(!on)); say(); paint();
      } }, h('span.tor-planeta', { aria: { hidden: 'true' } }, planetEl(pack, { size: null, animated: false })), h('span', corto(pack)), h('i', { aria: { hidden: 'true' } }, glyph('check')))));
      say();
      const m = openModal({ title: 'Planetas', size: 'md', content: [count, list], actions: [Button({ label: '¡Listo!', icon: 'check', block: true, onClick: () => m.close() })] });
    }
    function openMore() {
      const flag = (key, label, sub) => Switch({ checked: cfg[key], label, sub, onChange: (on) => { cfg[key] = on; calm.setChecked(cfg.calm); } });
      const rounds = Segmented({ size: 'sm', fill: true, label: 'Rondas de clasificación', value: cfg.rounds, options: [{ value: null, label: 'Las que quepan' }, ...options.limits.roundsOptions.map((n) => ({ value: n, label: String(n) }))], onChange: (n) => { cfg.rounds = n; paint(); } });
      const questions = Segmented({ size: 'sm', fill: true, label: 'Preguntas por duelo', value: cfg.questions ?? PACES[cfg.pace].questions, options: options.limits.questionsOptions.map((n) => ({ value: n, label: String(n) })), onChange: (n) => { cfg.questions = n === PACES[cfg.pace].questions ? null : n; paint(); } });
      const m = openModal({ title: 'Más opciones', size: 'sm', content: h('div.tor-opciones', field('recargar', 'Rondas de clasificación', rounds), field('misiones', 'Preguntas por duelo', questions), cfg.difficulty === 1 ? null : flag('calm', 'Con calma', 'Más tiempo en cada pregunta'),
        flag('surprises', 'Rondas sorpresa'), flag('cheers', 'Ánimos de la grada'), flag('fans', '«¿Con quién vas?»'), flag('crowd', 'La grada contesta en la final')), actions: [Button({ label: '¡Listo!', icon: 'check', block: true, onClick: () => m.close() })] });
    }
    let busy = false;
    async function create() {
      if (busy || problem()) return;
      busy = true; go.setDisabled(true); keep(cfg);
      try {
        await tournaments.connect();
        await tournaments.create('friends', cfg);
        ctx.sfx.play('unlock');
        await ctx.navigate('/torneo/:code', { params: { code: tournaments.tour.code } });
      } catch (e) {
        if (e?.code === 'already_in_room' && e.details?.code) { toast('Ya tienes una partida en marcha. ¡Te llevo a ella!', { type: 'info', id: 'torneo' }); ctx.navigate(...roomTarget(e.details)); return; }
        if (e?.code === 'online_off' || e?.code === 'online_private_only') toast(ADULT, { type: 'info', id: 'online-bloqueo', icon: 'adultos' });
        else toast(e?.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.' : e?.message ?? 'Ahora no se puede. Prueba otra vez.', { type: 'info', id: 'torneo' });
        if (offReason(e) || e?.code === 'mode_off') load();
      } finally { busy = false; if (go.isConnected) paint(); }
    }
    mount(body, Stage({ tone: 'aurora', pad: 'none', class: 'tor-ami__hero' }, h('div.tor-ami__copas', { aria: { hidden: 'true' } }, rayos('#9A7BFF'), CUPS.ids.map((id) => h('span', copaEl(id, { size: null, animated: true })))), h('p', 'Duelos a la vez, copas y una gran final. Nadie se queda fuera.')),
      h('div.tor-ami__campos', field('cronometro', 'Duración', pace), field('cerebro', 'Dificultad', level, calm), field('planeta', 'Planetas', chosen, why), more));
    mount(foot, go); paint();
  }

  async function load() {
    if (!control.modeOn(TOURNAMENT_MODE.id)) { closed(RestingState(ctx, { title: REST, text: '¡Hay más juegos!', actions: [back()] })); return; }
    try { form(await ctx.api.get('/tournaments/options', { query: { kind: 'friends' }, signal: ctx.signal })); } catch (e) {
      if (e?.name === 'AbortError') return;
      closed(e?.code === 'online_off' || e?.code === 'online_private_only' ? RestingState(ctx, { title: 'Ahora no puedes jugar online', text: ADULT, actions: [back()] }) : offReason(e) || e?.code === 'mode_off' ? RestingState(ctx, { title: REST, text: e.message, actions: [back()] })
        : EmptyState({ kind: 'conexion', title: 'No se ha podido abrir', text: 'Comprueba el wifi y prueba otra vez.', action: Button({ label: 'Reintentar', icon: 'recargar', onClick: load }) }));
    }
  }
  let was = control.modeOn(TOURNAMENT_MODE.id);
  onControl(ctx, () => { const on = control.modeOn(TOURNAMENT_MODE.id); if (on !== was) { was = on; load(); } });
  await load();
  return el;
}

// TriviGalaxia — CREAR UN TORNEO DE CLASE: la pestaña «Torneo» del Modo clase y «Cambiar el torneo» de la espera (docs/TORNEO.md §13.1).
import { h, mount, fx, plural, useCss } from '/js/core/dom.js';
import { control } from '/js/core/control.js';
import { Button, DifficultyIcon, EmptyState, Panel, Segmented, Skeleton, Switch, TextField, confirmDialog, glyph, toast } from '/js/ui/index.js';
import { icon, planetEl } from '/js/art/index.js';
import { copaEl } from '/js/art/torneo/copas.js';
import { soloHoja, useScenes } from '/js/ui/torneo/escenas.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { tournaments } from '/js/online/tournament-client.js';
import { CALM, CUPS, PACES, SECONDS, TOURNAMENT_CONFIG } from '/shared/torneo/online.js';
import { shortsWarning } from '/shared/torneo/reglas.js';
import { GALAXY, galaxyMinutes } from '/shared/torneo/galaxia.js';      // de aquí y no de online.js: docs/CLIENT.md §4.10 quater
import { TOURNAMENT_CLIENT } from '/shared/torneo/version.js';
import { DIFF_GRADES, diffChoices, shortPack } from '../comun.js';
import { cuenta, hora, minutosDe, planDe } from './comun.js';

const MIN = 60_000, QUARTER = 15 * MIN, USUAL = 25, BETWEEN_LEGS_MIN = 3;       // con cuánta gente se echan las cuentas antes de saber quién viene
const PLAYING = ['countdown', 'question', 'reveal', 'scoreboard'];
const PACE_NAMES = { corto: 'Corto', normal: 'Normal', sesion: 'Sesión' };
const KEY = 'tg:clase:torneo:v2', OLD_KEY = 'tg:clase:torneo:v1';       // lo guardado con la 1 llevaba «Con calma» quitado sin que nadie lo hubiera elegido
const lastConfig = () => {
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
  const last = read(KEY); if (last) return last;
  const { calm: _, ...old } = read(OLD_KEY) ?? {};
  return old;
};
const keepConfig = (config) => { try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* modo privado */ } };
export const opcionesDe = (ctx) => ctx.api.get('/tournaments/options', { query: { kind: 'class' }, signal: ctx.signal });

/* ------------------------------------------------------------------ */
/* la hora de acabar                                                    */
/* ------------------------------------------------------------------ */
/** Los tres cuartos de hora en punto que vienen, con sitio al menos para uno Corto. */
const nextHours = (now) => { const first = Math.ceil((now + 12 * MIN) / QUARTER) * QUARTER; return [first, first + QUARTER, first + 2 * QUARTER]; };
/** «11:52» → la próxima vez que lo sean. */
function hourToMs(text, now) {
  const [hours, minutes] = text.split(':').map(Number), at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  return at.getTime() <= now ? at.getTime() + 24 * 60 * MIN : at.getTime();
}
const toField = (ms) => { const at = new Date(ms); return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`; };
/** «Tenemos hasta las…»: también lo usa la barra del profe. `value`, null o la hora en ms. */
export function Hasta({ value = null, onChange }) {
  const near = nextHours(Date.now()), known = value !== null && near.includes(value);
  const input = h('input.tor-hasta__hora', { type: 'time', value: value === null ? toField(near[1]) : toField(value), aria: { label: 'Tenemos hasta las' } }), error = h('span.clase-field__hint.tor-hasta__error', { role: 'alert' }), other = h('div.tor-hasta__otra', input, error);
  const read = () => {
    const now = Date.now(), at = input.value ? hourToMs(input.value, now) : null, far = at !== null && at - now > TOURNAMENT_CONFIG.untilMaxMs;
    error.textContent = at === null ? 'Escribe la hora.' : far ? `Como mucho, dentro de ${TOURNAMENT_CONFIG.untilMaxMs / (60 * MIN)} horas.` : '';
    if (!error.textContent) onChange(at);
  };
  const seg = Segmented({ size: 'sm', fill: true, label: 'Tenemos hasta las', value: value === null ? 'no' : known ? value : 'other', options: [{ value: 'no', label: 'Sin hora' }, ...near.map((ms) => ({ value: ms, label: hora(ms) })), { value: 'other', label: 'Otra' }],
    onChange: (picked) => { other.hidden = picked !== 'other'; if (picked === 'other') { input.focus(); read(); } else onChange(picked === 'no' ? null : picked); } });
  other.hidden = seg.value !== 'other';
  input.addEventListener('change', read);
  return h('div.tor-hasta', seg, other);
}

/* ------------------------------------------------------------------ */
/* el formulario                                                        */
/* ------------------------------------------------------------------ */
/**
 * @param {object} o  options: lo de GET /tournaments/options · value: la configuración de la que se parte · people: con cuánta gente se echan las cuentas · onChange()
 * @returns {{ el, value(): object, problem(): string|null, lasts(): string, titleField }}  lasts: «Unos 26 minutos»
 */
function Formulario(ctx, { options, value, people, leg = null, onChange }) {
  const cfg = { ...value }, known = new Set(options.packs.map((pack) => pack.id)), picked = new Set(cfg.packIds.filter((id) => known.has(id)));
  if (!picked.size) for (const pack of options.packs.slice(0, 3)) picked.add(pack.id);
  cfg.difficulty = control.effective(cfg.difficulty);
  const legsOf = () => leg ?? { n: 1, of: PACES[cfg.pace].legs ?? 1 };
  /** Lo que duraría cada rato con lo elegido, y lo que cabe si hay hora de acabar. */
  const planned = (pace, until) => planDe({ config: { ...cfg, pace }, leg: pace === cfg.pace ? legsOf() : { n: 1, of: PACES[pace].legs ?? 1 } }, { people, until });
  /** `galaxy`: contando la Copa Galaxia, que en una Sesión se juega solo en la segunda parte. `until`: con hora, la segunda parte es la que quepa. */
  const minutes = (pace, one = planned(pace, null), { galaxy = cfg.galaxy, until = null } = {}) => {
    const more = { people, pace, difficulty: cfg.difficulty, calm: cfg.calm }, two = (pace === cfg.pace ? legsOf() : { n: 1, of: PACES[pace].legs ?? 1 });
    if (two.n >= two.of) return minutosDe(one, { ...more, galaxy });
    const first = minutosDe(one, more) + BETWEEN_LEGS_MIN;
    return first + minutosDe(planDe({ config: { ...cfg, pace }, leg: { n: 2, of: 2 } }, { people, until: until && until - first * MIN }), { ...more, galaxy });
  };

  const field = (label, iconName, control_, ...hints) => h('div.clase-field', h('span.clase-field__label', icon(iconName, { size: 20 }), label), control_, hints);
  const titleField = TextField({ label: 'Nombre de la clase (opcional)', placeholder: 'Por ejemplo: 4.º B', maxLength: TOURNAMENT_CONFIG.titleMax, value: cfg.title ?? '', icon: 'clase', hint: 'Con el mismo nombre, los cielos de otros días salen en la espera.', onInput: (text) => { cfg.title = text; } });
  const paces = Segmented({ fill: true, label: 'Cuánto rato', value: cfg.pace, class: 'tor-ratos', options: options.paces.map(({ id }) => ({ value: id, label: PACE_NAMES[id], sub: `unos ${minutes(id)} min` })), onChange: (id) => { cfg.pace = id; if (cfg.questions === null) questions.setValue(PACES[id].questions); paint(); } });
  const paceHint = h('span.clase-field__hint');
  const until = Hasta({ value: cfg.until ?? null, onChange: (ms) => { cfg.until = ms; paint(); } }), untilHint = h('p.tor-crear__hora', { role: 'status' });

  const packCount = h('span.clase-count.t-num'), packHint = h('p.clase-field__hint.tor-crear__aviso', { role: 'status' });
  const packs = h('div.clase-packs__grid.tor-crear__planetas', { role: 'group', aria: { label: 'Planetas del torneo' } }, options.packs.map((pack) => {
    const button = h('button.clase-pack.clase-pack--mini', { type: 'button', aria: { pressed: String(picked.has(pack.id)) }, dataset: { pack: pack.id }, title: pack.custom ? pack.name : `${pack.name} · ${pack.subject ?? ''}`, 'on:click': () => {
      if (!picked.has(pack.id) && picked.size >= options.limits.maxPacks) { ctx.sfx.play('error'); fx.wiggle(packCount); toast.info(`Como mucho, ${options.limits.maxPacks} planetas.`, { id: 'torneo-planetas' }); return; }
      if (!picked.delete(pack.id)) picked.add(pack.id);
      ctx.sfx.play(picked.has(pack.id) ? 'toggleOn' : 'toggleOff');
      button.setAttribute('aria-pressed', String(picked.has(pack.id))); paint();
    } }, h('span.clase-pack__art', planetEl(pack, { size: null, animated: false })), h('span.clase-pack__text', h('span.clase-pack__name', pack.custom ? pack.name : shortPack(pack.name)), h('span.clase-pack__sub', pack.subject ?? '')), h('span.clase-pack__check', { aria: { hidden: 'true' } }, glyph('check')));
    return button;
  }));

  const diffHint = h('span.clase-field__hint');
  const difficulty = Segmented({ size: 'sm', fill: true, label: 'Dificultad', value: cfg.difficulty, options: diffChoices(DifficultyIcon), onChange: (id) => { cfg.difficulty = id; paint(); } });
  const calmHint = h('span.clase-field__hint'), calm = h('div.clase-field', Switch({ checked: cfg.calm, label: 'Con calma', sub: 'Más tiempo en cada pregunta. Viene bien en portátiles sin ratón y a quien lee despacio', onChange: (on) => { cfg.calm = on; paint(); } }), calmHint);
  const rounds = Segmented({ size: 'sm', fill: true, label: 'Rondas de clasificación', value: cfg.rounds, options: [{ value: null, label: 'Las que quepan' }, ...options.limits.roundsOptions.map((n) => ({ value: n, label: String(n) }))], onChange: (n) => { cfg.rounds = n; paint(); } });
  const questions = Segmented({ size: 'sm', fill: true, label: 'Preguntas por duelo', value: cfg.questions ?? PACES[cfg.pace].questions, options: options.limits.questionsOptions.map((n) => ({ value: n, label: String(n) })), onChange: (n) => { cfg.questions = n === PACES[cfg.pace].questions ? null : n; paint(); } });
  const flag = (key, label, sub) => Switch({ checked: cfg[key], label, sub, onChange: (on) => { cfg[key] = on; paint(); } });
  const more = h('details.tor-mas', h('summary', icon('ajustes', { size: 22 }), 'Más opciones'), h('div.tor-mas__dentro',
    field('Rondas de clasificación', 'recargar', rounds), field('Preguntas por duelo', 'misiones', questions),
    flag('surprises', 'Rondas sorpresa', 'Eclipse, Dos rumbos, Manos a la obra y Puente'), flag('cheers', 'Ánimos de la grada'), flag('fans', '«¿Con quién vas?»'), flag('crowd', 'La grada contesta en la final'),
    flag('slowMentions', 'Momentos despacio', 'De tres en tres. Si no, doce a la vez')));

  // la Copa Galaxia, solo si esta pestaña ya sabe pintarla
  const galaxySwitch = flag('galaxy', GALAXY.name, ' '), galaxyHint = h('p.clase-field__hint.tor-crear__aviso', { role: 'status' }), galaxy = TOURNAMENT_CLIENT >= GALAXY.client ? h('div.clase-field', galaxySwitch, galaxyHint) : null;

  const preview = h('div.tor-asi');
  let problem = null, lasts = '';
  function paint() {
    cfg.packIds = options.packs.map((pack) => pack.id).filter((id) => picked.has(id));
    const now = Date.now(), one = planned(cfg.pace, null), total = minutes(cfg.pace, one), fit = cfg.until ? planned(cfg.pace, cfg.until) : null, final = fit ?? one, level = cfg.difficulty === 'auto' ? 2 : cfg.difficulty;
    options.paces.forEach(({ id }, i) => { paces.querySelectorAll('.segmented__sub')[i].textContent = `unos ${minutes(id)} min`; });
    paceHint.textContent = cfg.pace === 'sesion' ? 'Dos torneos seguidos, con otras parejas y otro cielo.' : 'El tiempo cuenta desde que empezáis, sin lo que se tarda en entrar.';
    diffHint.textContent = cfg.difficulty === 'auto' ? 'Se ajusta a la media de los cursos de quienes tienen cuenta.' : `Preguntas pensadas para ${DIFF_GRADES[cfg.difficulty]}.`;
    calmHint.textContent = cfg.calm ? `Unos ${Math.floor(SECONDS[level] * CALM)} segundos por pregunta, en vez de ${SECONDS[level]}.` : `Unos ${SECONDS[level]} segundos por pregunta.`;
    lasts = fit?.fits ? `Hasta las ${hora(cfg.until)}` : `Unos ${total} minutos`;
    untilHint.classList.toggle('is-mal', Boolean(fit && !fit.fits));
    const changed = fit?.fits && ['roundsLeague', 'roundsCup', 'questions'].some((key) => fit[key] !== one[key]);
    untilHint.textContent = !fit ? '' : !fit.fits ? `En ese rato no cabe un torneo. Hacen falta unos ${minutes(cfg.pace, fit, { galaxy: false })} minutos.` : changed ? `Para acabar a las ${hora(cfg.until)}: ${cuenta(fit.roundsLeague, 'ronda', 'rondas')} y copas${fit.questions !== one.questions ? `, a ${cuenta(fit.questions, 'pregunta', 'preguntas')}` : ''}.` : `Acabaréis a tiempo para las ${hora(cfg.until)}.`;
    packCount.textContent = `${picked.size} de ${options.limits.maxPacks}`; packCount.classList.toggle('is-empty', !picked.size);
    const chosen = options.packs.filter((pack) => picked.has(pack.id)), few = (plan) => shortsWarning({ packs: chosen, level, plan });
    galaxySwitch.querySelector('.switch__sub').textContent = `Al acabar, una final por equipos para toda la clase. Unos ${Math.round(galaxyMinutes({ questions: final.questions, difficulty: level, calm: cfg.calm, short: cfg.pace === 'corto' }))} minutos más. Hacen falta ocho personas.`;
    galaxyHint.textContent = cfg.galaxy && fit && minutes(cfg.pace, fit, { until: cfg.until }) * MIN > cfg.until - now ? 'Con esa hora no da tiempo a jugarla.' : '';
    // el aviso sale con la gente que se espera; que no se pueda crear, solo si ni con el grupo más pequeño llegaría
    problem = !picked.size ? 'Elige al menos un planeta.' : few(planDe({ config: cfg, leg: legsOf() }, { people: options.limits.minPlayers, until: cfg.until }));
    packHint.textContent = problem ?? few({ ...final, galaxy: cfg.galaxy }) ?? '';
    const line = (iconName, title, text) => h('li', icon(iconName, { size: 34 }), h('span', h('b', title), h('span', text)));
    preview.replaceChildren(h('div.tor-asi__copas', { aria: { hidden: 'true' } }, CUPS.ids.slice(0, final.cups).map((id) => copaEl(id, { size: null }))),
      h('ol', line('rayo', plural(final.roundsLeague, 'duelo por persona', 'duelos por persona'), `De ${cuenta(final.questions, 'pregunta', 'preguntas')}. Todo el mundo juega a la vez.`),
        line('bandera', plural(final.cups, 'copa', 'copas'), `${final.roundsCup === 3 ? 'Cuartos, semifinales' : 'Semifinales'} y final. Nadie se queda sin jugar.`), line('estrella', 'La Gran Final y el cielo', cfg.crowd ? 'Contesta toda la clase, y entre todos encendéis un dibujo.' : 'La clase mira, y entre todos encendéis un dibujo.'),
        cfg.galaxy ? line('planeta', `La ${GALAXY.name}`, `Por equipos: juega toda la clase.${cfg.until ? ' Solo si da tiempo.' : ''}`) : null,
        cfg.pace === 'sesion' ? line('recargar', 'Y otra vez', 'Otras parejas, otro cielo, un poco más corto.') : null),
      h('p.tor-asi__total', h('b', lasts), h('span', fit?.fits ? 'como mucho' : `Si empezáis ya, acabaréis hacia las ${hora(now + total * MIN)}.`)), h('p.tor-asi__gente', `Cuentas hechas con ${people} personas. Caben de ${options.limits.minPlayers} a ${options.limits.maxPlayers}.`));
    onChange?.();
  }
  const el = h('div.tor-crear-clase', h('div.tor-crear-clase__form',
    h('div.tor-crear-clase__dos', field('Cuánto rato', 'reloj', paces, paceHint), field('Tenemos hasta las…', 'cronometro', until, untilHint)),
    h('div.clase-field', h('span.clase-field__label', icon('planeta', { size: 20 }), 'Planetas', packCount), packs, packHint),
    h('div.tor-crear-clase__dos', field('Dificultad', 'cerebro', difficulty, diffHint), titleField), calm, galaxy, more), h('aside.tor-crear-clase__lado', h('h3', 'Así será'), preview));
  paint();
  return { el, titleField, value: () => ({ ...cfg, title: (cfg.title ?? '').trim().replace(/\s+/g, ' ') }), problem: () => problem, lasts: () => lasts };
}
const fresh = (o = {}) => ({ pace: 'normal', packIds: [], difficulty: 'auto', rounds: null, questions: null, calm: true, surprises: true, cheers: true, fans: true, crowd: true, slowMentions: true, title: '', ...o, until: null, galaxy: false });      // ni la hora ni la Copa Galaxia se quedan puestas de un día para otro

/* ------------------------------------------------------------------ */
/* «Cambiar el torneo», en la espera                                    */
/* ------------------------------------------------------------------ */
/** @returns {{ el, changes(): object|null, destroy() }}  changes: solo lo que ha cambiado; null si aún no se puede guardar */
export function Ajustes(ctx, { tour, until, people }) {
  const el = h('div.tor-ajustes__dentro', Skeleton({ variant: 'card', height: '16rem' }));
  const { packs, ...rest } = tour.config, before = { ...rest, packIds: packs.map(({ id }) => id), title: tour.title ?? '', until: until ?? null, galaxy: rest.galaxy === true };
  if (before.questions === PACES[before.pace].questions) before.questions = null;
  let form = null, dead = false;
  opcionesDe(ctx).then((options) => { if (dead) return; form = Formulario(ctx, { options, value: before, people: Math.max(people, options.limits.minPlayers), leg: tour.leg }); mount(el, form.el); })
    .catch((e) => { if (!dead && e.name !== 'AbortError') mount(el, h('p', ctx.api.messageOf(e))); });
  return {
    el, destroy() { dead = true; },
    changes() {
      if (!form || form.problem()) return null;
      const now = form.value();
      return Object.fromEntries(Object.entries(now).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])));
    },
  };
}

/* ------------------------------------------------------------------ */
/* la pestaña «Torneo»                                                  */
/* ------------------------------------------------------------------ */
export function CrearTorneo(ctx, { onGate }) {
  const host = h('div', Skeleton({ variant: 'card', height: '22rem' })), summary = h('p.clase-new__summary', { role: 'status' });
  const go = Button({ label: '¡Crear torneo!', iconRight: 'siguiente', size: 'lg', shine: true, sound: 'clickBig', disabled: true, dataset: { act: 'crear-torneo' }, onClick: create });
  const el = h('div.tor-pestana', Panel({ pad: 'sm', title: 'Torneo de clase', icon: 'bandera' }, h('p.tor-pestana__lead', 'Duelos, copas y una gran final. Juega toda la clase hasta el final.'), host), h('div.clase-new__go', h('span.clase-new__go-icon', icon('bandera', { size: null })), summary, go));
  let form = null, dead = false, loading = false;
  ctx.onCleanup(() => { dead = true; });

  async function load() {
    if (form || loading) return;
    loading = true;
    try {
      const [options] = await Promise.all([opcionesDe(ctx), useScenes(), useCss('/css/views/torneo-pizarra.css')]);      // las piezas, antes: manda la de la pizarra
      if (dead) return;
      soloHoja('/css/views/torneo-pizarra.css');
      const last = lastConfig(), name = typeof ctx.query.nombre === 'string' ? ctx.query.nombre.slice(0, TOURNAMENT_CONFIG.titleMax) : last.title;
      form = Formulario(ctx, { options, value: fresh({ ...last, ...(name && { title: name }), packIds: Array.isArray(last.packIds) ? last.packIds : [] }), people: USUAL, onChange: () => form && paintGo() });
      mount(host, form.el); paintGo(); go.setDisabled(false);
    } catch (e) {
      if (dead || e.name === 'AbortError') return;
      if (e.code === 'teacher_required') { onGate(); return; }
      mount(host, EmptyState({ kind: 'conexion', size: 130, title: 'No hemos podido preparar el torneo', text: e.isNetwork ? 'Comprueba la conexión y vuelve a probar.' : ctx.api.messageOf(e), action: Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', dataset: { act: 'reintentar-torneo' }, onClick: () => load() }) }));
    } finally { loading = false; }
  }
  function paintGo() {
    const { packIds, pace, calm } = form.value();
    summary.replaceChildren(h('b', `${PACE_NAMES[pace]}${calm ? ', con calma' : ''} · ${plural(packIds.length, 'planeta', 'planetas')}`), h('span', `${form.lasts()}. Se abrirá la pizarra, con el código para tu clase.`));
  }
  async function create() {
    if (!form) return;
    if (form.problem()) { ctx.sfx.play('error'); toast.info(form.problem(), { id: 'torneo-crear', icon: 'planeta' }); return; }
    const { galaxy, ...rest } = form.value(), config = galaxy ? { ...rest, galaxy } : rest, { until, ...keep } = rest;
    keepConfig(keep);
    try {
      const { room: open } = await tournaments.connect();
      if (dead) return;
      if (open) {
        const mine = open.kind === 'class' && open.role === 'host';
        if (!mine && open.phase !== 'finished') { toast.info('Estás en un torneo con esta cuenta. Sal de él antes de crear otro.', { id: 'torneo-crear' }); return; }
        if (mine && await confirmDialog({ title: 'Ya tienes un torneo abierto', message: `El torneo con código ${open.code} sigue abierto. ¿Quieres volver a él o cerrarlo y crear este?`, confirmLabel: 'Volver a él', cancelLabel: 'Cerrarlo y crear otro' })) { ctx.navigate('/clase/torneo/:code', { params: { code: open.code } }); return; }
        if (!open.here) await tournaments.resume().catch(() => {});
        await tournaments.leave();
      }
      const { room } = rc.session ?? await rc.connect();
      if (room) {
        if (room.mode === 'class' && room.role === 'host') {
          if (await confirmDialog({ title: 'Ya tienes una clase abierta', message: `La clase con código ${room.code} sigue abierta. ¿Quieres volver a ella o cerrarla y crear el torneo?`, confirmLabel: 'Volver a ella', cancelLabel: 'Cerrarla y crear el torneo' })) { ctx.navigate('/clase/:code', { params: { code: room.code } }); return; }
        } else if (PLAYING.includes(room.phase)) { toast.info('Estás en mitad de una partida online con esta cuenta. Termínala antes de crear un torneo.', { id: 'torneo-crear' }); return; }
        await rc.leaveRoom().catch(() => {});
      }
      if (rc.queue) await rc.queueLeave().catch(() => {});
      const { tour } = await tournaments.create('class', config).then(() => tournaments);
      if (dead) return;
      ctx.sfx.play('unlock');
      ctx.navigate('/clase/torneo/:code', { params: { code: tour.code }, transition: 'hyperspace' });
    } catch (e) {
      if (dead) return;
      if (e.details?.field === 'title') { form.titleField.setError(e.message); form.titleField.focus(); return; }
      if (e.code === 'teacher_required') { toast.info(e.message, { id: 'torneo-crear', icon: 'adultos' }); onGate(); return; }
      toast.error(e.code === 'online_off' ? 'El juego online está desactivado en la Zona de adultos de esta cuenta.' : e.message, { id: 'torneo-crear' });
    }
  }
  return { el, load };
}

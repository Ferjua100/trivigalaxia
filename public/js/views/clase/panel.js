// TriviGalaxia — MODO CLASE · PANEL DEL PROFESOR · #/clase  (con sesión; ?tab=informes abre «Mis informes» y ?tab=torneo, «Torneo»)
//
// Solo para CUENTAS DE PROFE (me.isTeacher / GET /api/online → isTeacher; se activa en la Zona de adultos, decisión del
// dueño). Si la cuenta no es de profe se enseña una pantalla amable que lo explica (TeacherGate): botón a la Zona de
// adultos, «Tengo un código» (los alumnos no necesitan nada) y «Volver»; y, si ya tenía informes, siguen ahí.
//
//   «Nueva clase»: contenido (los 36 planetas del juego — GET /api/online → classPacks, tenga o no cada uno, sin
//                  candados — + paquetes propios jugables, con buscador y «Elegir todos»), nombre, preguntas, segundos,
//                  dificultad, ritmo y equipos (opciones de GET /api/online → options) → room_create { mode: 'class' }
//                  y a #/clase/:code. Se recuerda la última configuración en este navegador.
//   «Mis informes»: GET /api/class-reports (paginado con nextBefore) → ver (#/clase?informe=<id>), CSV y borrar.
//   «Torneo»: crear un torneo de clase (torneo/crear.js) y a su pizarra, #/clase/torneo/:code.
//   «Cómo funciona»: explicación breve para quien lo ve por primera vez.

import { h, mount, fx, fmtNumber, plural } from '/js/core/dom.js';
import { control, onControl, onPacksChanged } from '/js/core/control.js';
import { ROOM, DIFFICULTY_IDS } from '/shared/constants.js';
import { isRushed, secondsHint } from '/shared/tiempos.js';
import {
  ScreenHeader, Panel, Tabs, Segmented, Switch, TextField, Button, IconButton, LinkButton, Chip, EmptyState, SkeletonRows, Skeleton,
  ProgressBar, DifficultyIcon, confirmDialog, toast, glyph,
} from '/js/ui/index.js';
import { planetEl, lumiEl, icon } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { csvHref } from './informe.js';
import { CrearTorneo } from './torneo/crear.js';
import { DIFF_NAME, DIFF_GRADES, diffChoices, shortPack, fmtDateTime, pct, reportTitle, joinAddress, loadLastConfig, saveLastConfig } from './comun.js';

const PLAYING = ['countdown', 'question', 'reveal', 'scoreboard'];
const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * A dónde lleva «Volver»: a la pantalla desde la que se entró en el modo clase (Inicio, Online, Mis clases…). No se usa el
 * historial: después de dar una clase, lo anterior es esa clase ya cerrada, o esta misma pantalla.
 */
const FROM_KEY = 'tg:clase:desde';
function cameFrom(ctx) {
  const prev = ctx.store.get('route');      // la pantalla de la que se viene: aún no se ha anunciado esta
  const outside = prev?.path && !/^\/(clase|sala|unirse)(\/|$)/.test(prev.path) ? prev.path : null;
  try {
    if (outside) sessionStorage.setItem(FROM_KEY, outside);
    return sessionStorage.getItem(FROM_KEY) ?? '/inicio';
  } catch { return outside ?? '/inicio'; }
}

export function PanelView(ctx) {
  const from = cameFrom(ctx);
  // Sin cuenta de profe no hay panel: se explica cómo activarla (el servidor también lo exige: 403 teacher_required).
  if (ctx.session.me && ctx.session.me.isTeacher === false) return TeacherGate(ctx);
  const last = loadLastConfig();
  let online = null;                 // GET /api/online
  let destroyed = false;
  ctx.onCleanup(() => { destroyed = true; });
  ctx.setTitle('Modo clase');

  /* ================================================================ */
  /* cabecera y aviso de clase abierta                                 */
  /* ================================================================ */
  const header = ScreenHeader({
    title: 'Modo clase', icon: 'clase', back: () => ctx.navigate(from), backText: 'Volver', backLabel: 'Volver',
    subtitle: 'Proyecta las preguntas en la pizarra y tus alumnos responden desde su equipo.',
    actions: [Button({ label: 'Mis clases', icon: 'amigos', variant: 'secondary', size: 'sm', href: '#/mis-clases', class: 'hide-mobile', dataset: { act: 'mis-clases' } }),
      Button({ label: 'Mis paquetes', icon: 'editar', variant: 'secondary', size: 'sm', href: '#/paquetes', class: 'hide-mobile', dataset: { act: 'paquetes' } })],
  });
  const openBanner = h('div.clase-open', { role: 'status' }); openBanner.hidden = true;
  let openTournament = null;         // el torneo de clase que tiene abierto (GET /api/online → room)
  function paintOpen(room) {
    const mine = room && room.mode === 'class' && room.role === 'host', tour = mine ? null : openTournament;
    openBanner.hidden = !mine && !tour;
    if (tour) {
      mount(openBanner,
        h('span.clase-open__icon', icon('bandera', { size: 34 })),
        h('span.clase-open__text', h('b', 'Tienes un torneo abierto'), h('span', `Código ${tour.code} · ${tour.phase === 'finished' ? 'torneo terminado' : tour.phase === 'lobby' ? 'esperando a la clase' : 'en pleno torneo'}`)),
        Button({ label: 'Volver al torneo', icon: 'jugar', size: 'md', dataset: { act: 'volver-torneo' }, onClick: () => ctx.navigate('/clase/torneo/:code', { params: { code: tour.code } }) }));
      return;
    }
    if (!mine) return;
    mount(openBanner,
      h('span.clase-open__icon', icon('clase', { size: 34 })),
      h('span.clase-open__text', h('b', 'Tienes una clase abierta'), h('span', `Código ${room.code} · ${PLAYING.includes(room.phase) ? 'en plena partida' : room.phase === 'finished' ? 'partida terminada' : 'esperando a los alumnos'}`)),
      Button({ label: 'Volver a la clase', icon: 'jugar', size: 'md', dataset: { act: 'volver-clase' }, onClick: () => ctx.navigate('/clase/:code', { params: { code: room.code } }) }));
  }

  /* ================================================================ */
  /* NUEVA CLASE                                                       */
  /* ================================================================ */
  const selected = new Set(Array.isArray(last.packIds) ? last.packIds : []);
  let query = '';
  const packHost = h('div.clase-packs', { role: 'group', aria: { label: 'Contenido de la clase' } }, h('div.clase-packs__grid', [0, 1, 2, 3, 4, 5].map(() => Skeleton({ variant: 'card', height: '4.6rem' }))));
  const countChip = h('span.clase-count.t-num', '…');
  const search = TextField({ label: 'Buscar', ariaLabel: 'Buscar planeta o paquete', placeholder: 'Planeta, asignatura o paquete…', icon: 'buscar', class: 'clase-search', onInput: (v) => { query = norm(v.trim()); paintPacks(); } });
  search.querySelector('label')?.classList.add('sr-only');
  const allBtn = LinkButton({ label: 'Elegir todos', onClick: () => { for (const p of allPacks()) selected.add(p.id); paintPacks(); } });
  const noneBtn = LinkButton({ label: 'Quitar todos', onClick: () => { selected.clear(); paintPacks(); } });
  const contentPanel = Panel({ pad: 'sm', title: h('span', 'Contenido ', countChip), icon: 'planeta', class: 'clase-new__content', actions: h('div.clase-new__quick', allBtn, noneBtn) },
    search, packHost);

  // Planetas del juego: con cuenta de profe, TODOS (classPacks); los alumnos no los ganan por jugar la clase.
  const officialPacks = () => (online ? (online.classPacks?.length ? online.classPacks : online.packs ?? []) : []);
  const allPacks = () => (online ? [...officialPacks(), ...(online.customPacks ?? [])] : []);
  const packBtns = new Map();
  function packButton(p) {
    const btn = h('button.clase-pack', { type: 'button', aria: { pressed: String(selected.has(p.id)) }, dataset: { pack: p.id }, title: p.custom ? `${p.name} (paquete ${p.mine === false ? 'de otro profe' : 'propio'})` : `${p.name} · ${p.subject ?? ''}`,
      'on:click': () => {
        if (selected.has(p.id)) selected.delete(p.id); else selected.add(p.id);
        ctx.sfx.play(selected.has(p.id) ? 'toggleOn' : 'toggleOff');
        btn.setAttribute('aria-pressed', String(selected.has(p.id)));
        if (selected.has(p.id)) fx.bump(btn.querySelector('.clase-pack__art'));
        paintCount();
      } },
    h('span.clase-pack__art', planetEl(p, { size: null, animated: false })),
    h('span.clase-pack__text',
      h('span.clase-pack__name', p.custom ? p.name : shortPack(p.name)),
      h('span.clase-pack__sub', p.custom ? `${p.mine === false ? 'De otro profe' : 'Paquete propio'}${p.questionCount ? ` · ${plural(p.questionCount, 'pregunta', 'preguntas')}` : ''}` : p.subject ?? '')),
    h('span.clase-pack__check', { aria: { hidden: 'true' } }, glyph('check')));
    return btn;
  }
  function paintCount() {
    const valid = allPacks().filter((p) => selected.has(p.id)).length;
    countChip.textContent = online ? `${valid} elegido${valid === 1 ? '' : 's'}` : '…';
    countChip.classList.toggle('is-empty', online && valid === 0);
    paintGo();
  }
  function paintPacks() {
    if (!online) return;
    for (const id of [...selected]) if (!allPacks().some((p) => p.id === id)) selected.delete(id);    // ya no los tiene
    const match = (p) => !query || norm(`${p.name} ${p.subject ?? ''} ${p.description ?? ''}`).includes(query);
    const official = officialPacks().filter(match);
    const own = (online.customPacks ?? []).filter((p) => p.mine !== false && match(p));
    const others = (online.customPacks ?? []).filter((p) => p.mine === false && match(p));
    packBtns.clear();
    const section = (title, list, extra, link) => h('section.clase-packs__section',
      h('h3.clase-packs__title', title, h('span.clase-packs__n', String(list.length)), link ?? null),
      list.length ? h('div.clase-packs__grid', list.map((p) => { const b = packButton(p); packBtns.set(p.id, b); return b; })) : null, extra);
    const ownHint = !(online.customPacks ?? []).some((p) => p.mine !== false)
      ? h('a.clase-packs__make', { href: '#/paquetes', 'on:click': () => ctx.sfx.play('click') }, icon('anadir', { size: 28 }),
        h('span', h('b', 'Crea tus propias preguntas'), h('span', 'Con 5 preguntas o más, tu paquete aparece aquí.')))
      : null;
    const nothing = !official.length && !own.length && !others.length;
    mount(packHost,
      nothing ? EmptyState({ guide: 'lumi', kind: 'resultados', size: 120, title: 'No hay nada con ese nombre', text: 'Prueba con otra palabra o borra la búsqueda.' }) : null,
      official.length ? section('Planetas del juego', official) : null,
      own.length || !query ? section('Tus paquetes', own, ownHint, own.length ? h('a.clase-packs__edit', { href: '#/paquetes' }, icon('editar', { size: 16 }), 'Editar mis paquetes') : null) : null,
      others.length ? section('Paquetes de otros profes', others) : null,
      !query ? h('p.clase-packs__note', icon('info', { size: 18 }), online.classPacks?.length
        ? 'Con tu cuenta de profe puedes usar en clase todos los planetas del juego. Tus alumnos los juegan, pero no los ganan para su cuenta.'
        : 'Solo aparecen los planetas de tu cuenta.') : null);
    paintCount();
  }

  // opciones
  const opt = {
    questionCount: ROOM.questionCounts.includes(last.questionCount) ? last.questionCount : 10,
    seconds: ROOM.secondsOptions.includes(last.seconds) ? last.seconds : 20,
    difficulty: control.effective([...DIFFICULTY_IDS, 'auto'].includes(last.difficulty) ? last.difficulty : 2),
    pace: last.pace === 'manual' ? 'manual' : 'auto',
    teams: !!last.teams,
    teamCount: [2, 3, 4].includes(last.teamCount) ? last.teamCount : 2,
  };
  // desde «Mis clases» («Partida en directo») se llega con el nombre puesto: #/clase?nombre=4.º B
  const presetTitle = ctx.query.nombre ?? last.title;
  const titleField = TextField({ label: 'Nombre de la clase (opcional)', placeholder: 'Por ejemplo: 4.º B · Repaso de Ciencias', maxLength: 40, value: typeof presetTitle === 'string' ? presetTitle.slice(0, 40) : '', icon: 'clase', hint: 'Lo verán tus alumnos al entrar.', onEnter: () => createBtn.press() });
  const field = (label, iconName, control, hint) => h('div.clase-field', h('span.clase-field__label', icon(iconName, { size: 20 }), label), control, hint ?? null);
  const segCount = Segmented({ size: 'sm', fill: true, label: 'Número de preguntas', value: opt.questionCount, options: ROOM.questionCounts.map((n) => ({ value: n, label: String(n) })), onChange: (v) => { opt.questionCount = v; paintGo(); } });
  const segSecs = Segmented({ size: 'sm', fill: true, label: 'Segundos por pregunta', value: opt.seconds, options: ROOM.secondsOptions.map((n) => ({ value: n, label: `${n} s` })), onChange: (v) => { opt.seconds = v; paintSecs(); paintGo(); } });
  const secsHint = h('span.clase-field__hint');
  const paintSecs = () => { secsHint.textContent = secondsHint(opt.seconds); secsHint.classList.toggle('is-rushed', isRushed(opt.seconds)); };
  paintSecs();
  const diffHint = h('span.clase-field__hint');
  const diffHost = h('div.clase-field__host');
  // se rehace si en el Panel del profe se apaga o se enciende una dificultad con esta pantalla abierta
  function paintDiff() {
    const hint = (v) => { diffHint.textContent = v === 'auto' ? 'Se ajusta a la media de los cursos de los alumnos con cuenta.' : `Preguntas pensadas para ${DIFF_GRADES[v]}.`; };
    opt.difficulty = control.effective(opt.difficulty);
    hint(opt.difficulty);
    mount(diffHost, Segmented({ size: 'sm', fill: true, label: 'Dificultad', value: opt.difficulty, options: diffChoices(DifficultyIcon), onChange: (v) => { opt.difficulty = v; hint(v); } }));
  }
  paintDiff();
  const paceHint = h('span.clase-field__hint');
  const paintPaceHint = () => { paceHint.textContent = opt.pace === 'manual' ? 'Tras cada corrección esperas tú: pulsa «Siguiente» (o Espacio) cuando hayáis comentado la respuesta.' : 'Corrección y clasificación pasan solas. Puedes pausar cuando quieras.'; };
  const segPace = Segmented({ size: 'sm', fill: true, label: 'Ritmo', value: opt.pace, options: [{ value: 'auto', label: 'Automático' }, { value: 'manual', label: 'Lo paso yo' }], onChange: (v) => { opt.pace = v; paintPaceHint(); } });
  paintPaceHint();
  const segTeams = Segmented({ size: 'sm', fill: true, label: 'Número de equipos', value: opt.teamCount, options: [2, 3, 4].map((n) => ({ value: n, label: `${n} equipos` })), onChange: (v) => { opt.teamCount = v; } });
  const teamsRow = h('div.clase-field.clase-field--sub', segTeams); teamsRow.hidden = !opt.teams;
  const swTeams = Switch({ checked: opt.teams, label: 'Jugar por equipos', sub: 'Se reparten al azar al empezar', onChange: (v) => { opt.teams = v; teamsRow.hidden = !v; if (v) fx.slideUp(teamsRow); } });
  const permNote = h('p.clase-perm', { role: 'note' }); permNote.hidden = true;
  const createBtn = Button({ label: 'Crear la clase', iconRight: 'siguiente', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, disabled: true, onClick: create });

  const optionsPanel = Panel({ pad: 'sm', title: 'Opciones', icon: 'ajustes', class: 'clase-new__options' },
    titleField,
    field('Preguntas', 'misiones', segCount),
    field('Tiempo para contestar', 'cronometro', segSecs, secsHint),
    field('Dificultad', 'cerebro', diffHost, diffHint),
    field('Ritmo', 'reloj', segPace, paceHint),
    h('div.clase-field', swTeams), teamsRow);
  const goSummary = h('p.clase-new__summary', { role: 'status' });
  const paintGo = () => {
    const n = online ? allPacks().filter((p) => selected.has(p.id)).length : 0;
    goSummary.replaceChildren(h('b', online ? `${n} ${n === 1 ? 'planeta' : 'planetas'} · ${opt.questionCount} preguntas · ${opt.seconds} s` : 'Preparando…'),
      h('span', 'Se abrirá la pantalla para proyectar, con el código para tus alumnos.'));
  };
  const goBar = h('div.clase-new__go', h('span.clase-new__go-icon', icon('clase', { size: null })), goSummary, permNote, createBtn);
  const newTab = h('div.clase-new', contentPanel, optionsPanel, goBar);

  paintGo();
  async function loadOnline({ quiet = false } = {}) {
    if (!quiet) mount(packHost, h('div.clase-packs__grid', [0, 1, 2, 3, 4, 5].map(() => Skeleton({ variant: 'card', height: '4.6rem' }))));
    try {
      online = await ctx.api.get('/online', { query: { torneo: 1 }, signal: ctx.signal });
      if (destroyed) return;
      if (online.isTeacher === false) { showGate(); return; }      // se desactivó en otra pestaña
      if (!allPacks().some((p) => selected.has(p.id))) for (const p of officialPacks()) if (p.owned !== false) selected.add(p.id);
      paintPacks();
      openTournament = online.room?.mode === 'tournament' && online.room.kind === 'class' && online.room.role === 'host' ? online.room : null;
      paintOpen(online.room);
      const can = online.available !== false && online.canRooms !== false;
      createBtn.setDisabled(!can);
      permNote.hidden = can;
      permNote.replaceChildren(icon('adultos', { size: 22 }), h('span', online.available === false
        ? 'El juego online no está disponible ahora mismo. Prueba en un rato.'
        : 'El juego online de esta cuenta está desactivado en la Zona de adultos. Actívalo allí para poder crear clases.'));
    } catch (e) {
      if (e.name === 'AbortError' || quiet) return;
      mount(packHost, EmptyState({ kind: 'conexion', size: 130, title: 'No hemos podido cargar tus planetas', text: e.isNetwork ? 'Comprueba la conexión y vuelve a probar.' : ctx.api.messageOf(e),
        action: Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', dataset: { act: 'reintentar' }, onClick: () => loadOnline() }) }));
      countChip.textContent = '–';
    }
  }

  async function create() {
    if (!online) { toast.info('Espera a que carguen tus planetas.', { id: 'clase-crear' }); return; }
    const packIds = allPacks().map((p) => p.id).filter((id) => selected.has(id));
    if (!packIds.length) {
      ctx.sfx.play('error'); fx.wiggle(contentPanel);
      toast.info('Elige al menos un planeta o paquete.', { id: 'clase-crear', icon: 'planeta' });
      return;
    }
    const title = titleField.value.trim().replace(/\s+/g, ' ');
    const config = { packIds, questionCount: opt.questionCount, seconds: opt.seconds, difficulty: opt.difficulty, pace: opt.pace, teams: opt.teams, teamCount: opt.teamCount, title };
    saveLastConfig(config);
    try {
      const s = await rc.connect();
      if (destroyed) return;
      if (s.room) {
        if (s.room.mode === 'class' && s.room.role === 'host') {
          const ok = await confirmDialog({ title: 'Ya tienes una clase abierta', message: `La clase con código ${s.room.code} sigue abierta. ¿Quieres volver a ella o cerrarla y crear esta?`, confirmLabel: 'Volver a ella', cancelLabel: 'Cerrarla y crear otra' });
          if (ok) { ctx.navigate('/clase/:code', { params: { code: s.room.code } }); return; }
          await rc.leaveRoom().catch(() => {});
        } else if (PLAYING.includes(s.room.phase)) {
          toast.info('Estás en mitad de una partida online con esta cuenta. Termínala antes de crear una clase.', { id: 'clase-crear' });
          return;
        } else await rc.leaveRoom().catch(() => {});
      }
      if (rc.queue) await rc.queueLeave().catch(() => {});
      const snap = await rc.createRoom('class', config);
      if (destroyed) return;
      ctx.sfx.play('unlock');
      ctx.navigate('/clase/:code', { params: { code: snap.room.code }, transition: 'hyperspace' });
    } catch (e) {
      if (destroyed) return;
      const f = e.details?.field ?? '';
      if (f === 'title') { titleField.setError(e.message); titleField.focus(); return; }
      if (e.code === 'teacher_required') { toast.info(e.message, { id: 'clase-crear', icon: 'adultos' }); ctx.session.refresh?.(); showGate(); return; }
      if (f.startsWith('packIds') || e.code === 'locked') { toast.error(e.message, { id: 'clase-crear' }); loadOnline(); return; }
      toast.error(e.code === 'online_off' ? 'El juego online está desactivado en la Zona de adultos de esta cuenta.' : e.message, { id: 'clase-crear' });
    }
  }

  /* ================================================================ */
  /* MIS INFORMES                                                      */
  /* ================================================================ */
  const reps = ClassReports(ctx, {
    onTotal: (n) => tabs.setBadge('informes', n ? h('span.chip.clase-tabcount', fmtNumber(n)) : null),
    emptyAction: Button({ label: 'Crear una clase', icon: 'clase', onClick: () => tabs.select('nueva') }),
  });

  /* ================================================================ */
  /* CÓMO FUNCIONA                                                     */
  /* ================================================================ */
  const step = (n, iconName, title, text) => h('li.clase-how__step', h('span.clase-how__n', String(n)), h('span.clase-how__icon', icon(iconName, { size: null })), h('span.clase-how__text', h('b', title), h('span', text)));
  const how = Panel({ pad: 'sm', title: 'Cómo funciona', icon: 'info', class: 'clase-how', tag: 'aside' },
    h('div.clase-how__lumi', lumiEl({ size: null, mood: 'point', animated: true })),
    h('ol.clase-how__steps',
      step(1, 'clase', 'Crea la clase', 'Elige el contenido y abre la pantalla de proyección en la pizarra digital.'),
      step(2, 'sala', 'Tus alumnos entran', h('span', 'Desde su equipo, en ', h('b.clase-how__url', joinAddress()), ', con el código. Con su cuenta o solo con su nombre.')),
      step(3, 'jugar', 'Tú das la salida', 'Ellos contestan en su pantalla; tú ves cuántos han respondido, pausas o pasas de pregunta.'),
      step(4, 'ranking', 'Repasad juntos', 'Tras cada pregunta salen la respuesta, la explicación y cuántos eligieron cada opción.'),
      step(5, 'descargar', 'Informe al final', 'Por alumno y por pregunta, y en CSV para tu hoja de notas.')),
    h('p.clase-how__note', icon('escudo', { size: 18 }), 'Sin chat ni comodines. Los alumnos invitados no guardan datos.'));

  /* ================================================================ */
  /* composición                                                       */
  /* ================================================================ */
  const TABS = { informes: '?tab=informes', torneo: '?tab=torneo' }, torneo = CrearTorneo(ctx, { onGate: showGate });
  const tabs = Tabs({
    label: 'Modo clase', value: Object.hasOwn(TABS, ctx.query.tab ?? '') ? ctx.query.tab : 'nueva', class: 'clase-tabs', fill: true,
    tabs: [
      { id: 'nueva', label: 'Nueva clase', icon: 'anadir', content: newTab },
      { id: 'torneo', label: 'Torneo', icon: 'bandera', content: () => { torneo.load(); return torneo.el; } },
      { id: 'informes', label: 'Mis informes', icon: 'ranking', content: () => { if (!reps.loaded) reps.load(); return reps.el; } },
    ],
    onChange: (id) => { el.classList.toggle('es-torneo', id === 'torneo'); history.replaceState(history.state, '', `#/clase${TABS[id] ?? ''}`); },
  });
  const el = h('section.view--wide.clase-panel', { class: { 'es-torneo': tabs.value === 'torneo' } }, header, openBanner, h('div.clase-panel__grid', h('div.clase-panel__main', tabs), how));

  // Si el servidor dice que la cuenta ya no es de profe, el panel se cambia por la explicación.
  function showGate() {
    if (destroyed) return;
    const gate = TeacherGate(ctx);
    el.className = gate.el.className;
    el.replaceChildren(...gate.el.childNodes);
  }

  loadOnline();
  onControl(ctx, () => { paintDiff(); loadOnline({ quiet: !!online }); });
  onPacksChanged(ctx, async () => {              // otro profe pone o quita un paquete de la tienda
    if (destroyed || !online) return;
    const now = await ctx.api.get('/online', { query: { torneo: 1 }, signal: ctx.signal }).catch(() => null);
    if (destroyed || !now || JSON.stringify(now.customPacks) === JSON.stringify(online.customPacks)) return;
    online = now; paintPacks();
  });
  if (ctx.query.tab === 'informes') reps.load();
  else ctx.api.get('/class-reports', { query: { limit: 1 }, signal: ctx.signal }).then((res) => { if (!destroyed && res.total) tabs.setBadge('informes', h('span.chip.clase-tabcount', fmtNumber(res.total))); }).catch(() => {});
  if (ctx.session.me && !ctx.session.me.flags?.classIntroSeen) {
    how.classList.add('is-new');
    ctx.api.post('/me/flags', { key: 'classIntroSeen', value: true }).catch(() => {});
  }
  // si la clase se abre o se cierra desde otra pestaña, el aviso se entera
  ctx.onCleanup(rc.on('session', (s) => paintOpen(s.room)));

  fx.stagger([header, tabs, how], { step: 70 });
  return { el };
}

/* ==================================================================== */
/* MIS INFORMES (también para una cuenta que ya no es de profe)          */
/* ==================================================================== */
/**
 * Lista de informes de las clases que ha dirigido esta cuenta (GET /api/class-reports, paginada). Los informes son de
 * quien los creó: aunque la cuenta deje de ser de profe, se conservan y se pueden ver, descargar y borrar.
 * o: { onTotal(n), emptyAction (nodo o null) } → { el, load(more), loaded }
 */
function ClassReports(ctx, o = {}) {
  let destroyed = false;
  ctx.onCleanup(() => { destroyed = true; });
  const repList = h('ol.clase-reps', { aria: { label: 'Informes de tus clases' } });
  const repMore = h('div.clase-reps__more');
  const repHost = h('div.clase-reps-host', SkeletonRows({ rows: 4 }));
  let nextBefore = null;
  let total = null;
  const api = { el: repHost, load: loadReports, loaded: false };

  function reportRow(r) {
    const d = new Date(r.createdAt);
    const day = Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('es-ES', { day: 'numeric', timeZone: 'Europe/Madrid' }).format(d);
    const mon = Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'Europe/Madrid' }).format(d).replace('.', '');
    const li = h('li.clase-reps__row', { dataset: { id: String(r.id) } },
      h('span.clase-reps__date', { aria: { hidden: 'true' } }, h('b', day), h('span', mon)),
      h('span.clase-reps__who',
        h('b.clase-reps__title', reportTitle(r)),
        h('span.clase-reps__meta', `${fmtDateTime(r.createdAt)} · ${plural(r.playerCount, 'alumno', 'alumnos')} · ${plural(r.questionCount, 'pregunta', 'preguntas')}`)),
      h('span.clase-reps__pct',
        h('b', pct(r.avgCorrectPct)),
        ProgressBar({ value: (r.avgCorrectPct ?? 0) / 100, color: (r.avgCorrectPct ?? 0) < 50 ? 'warn' : 'ok', size: 'sm', shine: false, ariaLabel: `Acierto medio ${pct(r.avgCorrectPct)}` }),
        h('span', 'acierto medio')),
      h('span.clase-reps__actions',
        Button({ label: 'Ver informe', icon: 'ojo', size: 'sm', variant: 'secondary', dataset: { act: 'ver-informe' }, onClick: () => ctx.navigate('/clase', { query: { informe: r.id } }) }),
        Button({ label: 'CSV', icon: 'descargar', size: 'sm', variant: 'ghost', href: csvHref(r.id), attrs: { download: '' }, ariaLabel: `Descargar CSV de ${reportTitle(r)}`, dataset: { act: 'csv' } }),
        IconButton({ icon: 'borrar', label: `Borrar el informe ${reportTitle(r)}`, size: 'sm', variant: 'ghost', round: true, dataset: { act: 'borrar' }, onClick: () => removeReport(r, li) })));
    return li;
  }
  async function loadReports(more = false) {
    if (!more) { mount(repHost, SkeletonRows({ rows: 4 })); nextBefore = null; }
    try {
      const res = await ctx.api.get('/class-reports', { query: { limit: 20, before: more ? nextBefore : undefined }, signal: ctx.signal });
      if (destroyed) return;
      api.loaded = true;
      total = res.total ?? res.reports.length;
      nextBefore = res.nextBefore ?? null;
      o.onTotal?.(total);
      if (!more) repList.replaceChildren();
      const rows = res.reports.map(reportRow);
      repList.append(...rows);
      if (!repList.children.length) {
        mount(repHost, EmptyState({ guide: 'lumi', kind: 'resultados', title: 'Todavía no hay informes', text: 'Cuando termines tu primera clase, aquí tendrás los resultados de cada alumno y de cada pregunta.',
          action: o.emptyAction ?? null }));
        return;
      }
      mount(repMore, nextBefore ? Button({ label: 'Ver más informes', icon: 'down', variant: 'secondary', size: 'sm', dataset: { act: 'mas' }, onClick: () => loadReports(true) }) : null);
      mount(repHost, h('p.clase-reps__hint', icon('info', { size: 18 }), `Se guardan tus ${fmtNumber(200)} últimas clases. El CSV se abre en Excel o LibreOffice.`), repList, repMore);
      fx.stagger(rows, { step: 40 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      mount(repHost, EmptyState({ kind: 'conexion', title: 'No hemos podido cargar tus informes', text: e.isNetwork ? 'Comprueba la conexión y vuelve a probar.' : ctx.api.messageOf(e),
        action: Button({ label: 'Reintentar', icon: 'recargar', dataset: { act: 'reintentar' }, onClick: () => loadReports(more) }) }));
    }
  }
  async function removeReport(r, li) {
    if (!await confirmDialog({ title: '¿Borrar este informe?', message: `«${reportTitle(r)}» (${fmtDateTime(r.createdAt)}) se borrará para siempre. Descarga el CSV antes si lo necesitas.`, confirmLabel: 'Borrar', cancelLabel: 'Cancelar', danger: true })) return;
    try {
      await ctx.api.del(`/class-reports/${r.id}`);
      ctx.sfx.play('pop');
      await fx.popOut(li);
      li.remove();
      total = Math.max(0, (total ?? 1) - 1);
      o.onTotal?.(total);
      toast.success('Informe borrado.', { icon: 'borrar', id: 'clase-borrar' });
      if (!repList.children.length) loadReports();
    } catch (e) {
      if (e.status === 404) { li.remove(); return; }
      toast.error(ctx.api.messageOf(e), { id: 'clase-borrar' });
    }
  }
  return api;
}

/* ==================================================================== */
/* SIN CUENTA DE PROFE                                                   */
/* ==================================================================== */
/**
 * Pantalla amable para una cuenta que no es de profe: qué es el modo clase, que se activa en la Zona de adultos (con la
 * contraseña de adultos) y que los alumnos no necesitan nada para jugar una clase (entran con el código). Si la cuenta tuvo
 * clases (dejó de ser de profe), sus informes siguen aquí.
 */
export function TeacherGate(ctx) {
  const from = cameFrom(ctx);
  ctx.setTitle('Modo clase');
  const header = ScreenHeader({
    title: 'Modo clase', icon: 'clase', back: () => ctx.navigate(from), backText: 'Volver', backLabel: 'Volver',
    subtitle: 'Para profes: proyecta las preguntas en la pizarra y toda la clase responde a la vez.',
  });
  const card = h('section.clase-gate.panel.panel--glass', { aria: { labelledby: 'clase-gate-title' } },
    h('div.clase-gate__art', lumiEl({ size: null, mood: 'point', animated: true })),
    h('div.clase-gate__body',
      h('h2.clase-gate__title', { id: 'clase-gate-title' }, 'El modo clase es para profes'),
      h('p.clase-gate__lead', 'Sirve para que un profe dirija una partida para toda la clase: las preguntas se ven en la pizarra y cada alumno contesta desde su equipo.'),
      h('ul.clase-gate__list',
        h('li', icon('adultos', { size: 30 }), h('span', h('b', '¿Eres profe? '), 'Actívalo en la ', h('b', 'Zona de adultos'), ' → «Juego online» → «Cuenta de profe». Hace falta la contraseña de adultos del juego.')),
        h('li', icon('sala', { size: 30 }), h('span', h('b', '¿Eres alumno o alumna? '), 'No necesitas activar nada: entra en la clase con el código que te dé tu profe.'))),
      h('div.clase-gate__actions',
        Button({ label: 'Ir a la Zona de adultos', icon: 'adultos', size: 'lg', dataset: { act: 'zona-adultos' }, onClick: () => ctx.navigate('/adultos') }),
        Button({ label: 'Tengo un código', icon: 'sala', variant: 'secondary', dataset: { act: 'codigo' }, onClick: () => ctx.navigate('/unirse') }),
        Button({ label: 'Volver', icon: 'atras', variant: 'ghost', dataset: { act: 'volver' }, onClick: () => ctx.navigate(from) }))));
  const reportsHost = h('div.clase-gate__reports');
  const el = h('section.view--wide.clase-panel.clase-panel--gate', header, card, reportsHost);
  // Informes de cuando la cuenta era de profe: se conservan.
  ctx.api.get('/class-reports', { query: { limit: 1 }, signal: ctx.signal }).then((res) => {
    if (!res.total) return;
    const reps = ClassReports(ctx, { emptyAction: null });
    mount(reportsHost, Panel({ pad: 'sm', title: 'Tus informes de clases anteriores', icon: 'ranking', class: 'clase-gate__reps' }, reps.el));
    reps.load();
  }).catch(() => {});
  fx.stagger([header, card], { step: 70 });
  return { el };
}

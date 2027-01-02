// TriviGalaxia — PANEL DEL PROFE · #/panel (docs/CONTROL.md §5)
//
// Qué se puede usar en TODO el juego: planetas, modos, dificultades, preguntas con sonido y paquetes en la tienda. Cada interruptor se guarda al
// pulsarlo; si no se puede, vuelve a su sitio y se dice por qué. Todos los profes comparten los mismos interruptores: si
// otro cambia algo con esta pantalla abierta, se ve al momento.
//
//   .pnl
//     ScreenHeader
//     .pnl-open                una línea: su cuenta lo tiene todo abierto (§1.6)
//     .pnl-bar                 resumen («Apagado: 2 planetas»), último cambio y estado del guardado (se queda arriba al bajar)
//     .pnl__grid
//       Planetas               buscador, «Encender todos» y un interruptor por planeta
//       Avisos de preguntas    el botón «Esta pregunta está mal» de los alumnos y la entrada a las avisadas (#/panel/preguntas, docs/AVISOS.md §8)
//       Deberes               «Deberes que salen solos» y «El globo de la clase», apagados de salida
//       Emotes y frases en las partidas (docs/EMOTES.md §7), encendidos de salida
//       Preguntas con sonido · Modos de juego · Dificultades · Crucigramas (si este servidor los tiene), con los mensajes escritos por los alumnos
//     Paquetes en la tienda    los de todos los profes
//
// Datos: GET y PATCH /api/teacher/control · PATCH /api/teacher/store-packs/:id

import { h, mount, useCss, fx, plural } from '/js/core/dom.js';
import { control } from '/js/core/control.js';
import { OPEN_BY_TEACHER } from '/js/core/access.js';
import { Badge, Button, DifficultyIcon, EmptyState, Panel, ScreenHeader, Skeleton, Switch, TextField, glyph, toast } from '/js/ui/index.js';
import { icon, lumiEl, planetEl } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { shortName } from '/js/views/modos/comun.js';
import { DIFFICULTIES, ONLINE_MODES, SOLO_MODES } from '/shared/constants.js';
import { ROYALE_NAME } from '/shared/royale/contrato.js';
import { BIRDS_NAME } from '/shared/birds/contrato.js';
import { ladderIcon } from '/js/art/escalera.js';
import { globoEl } from '/js/art/deberes.js';
import { approveDialog, loadWaiting } from '/js/views/mis-clases/profe-visto-bueno.js';
import { whenText } from '/js/views/avisos-profe/comun.js';

/** Cada modo, con una frase de qué es y otra de qué pasa mientras está apagado. */
const MODES = {
  timeattack: { name: SOLO_MODES.timeattack.name, icon: 'cronometro', on: `${SOLO_MODES.timeattack.seconds} segundos para acertar todas las que puedan. Los aciertos suman tiempo. La partida dura, como mucho, ${SOLO_MODES.timeattack.maxSeconds / 60} minutos.`, off: 'No sale en «Jugar».' },
  survival: { name: SOLO_MODES.survival.name, icon: 'corazon', on: `${SOLO_MODES.survival.lives} vidas y preguntas cada vez más difíciles.`, off: 'No sale en «Jugar».' },
  ladder: { name: SOLO_MODES.ladder.name, art: () => ladderIcon({ size: null }), on: `${SOLO_MODES.ladder.questions} preguntas de cuatro respuestas, sin reloj y cada una con más premio. Pueden plantarse o seguir subiendo, con tres comodines.`, off: 'No sale en «Jugar». Nadie pierde su récord.' },
  adventure: { name: 'Campaña', icon: 'aventura', on: 'El mapa de planetas, con niveles y jefes.', off: 'El mapa está cerrado. Nadie pierde sus estrellas.' },
  daily: { name: SOLO_MODES.daily.name, icon: 'calendario', on: `Las mismas ${SOLO_MODES.daily.questions} preguntas para todos, una vez al día.`, off: 'No hay reto. Los resultados de otros días se guardan.' },
  review: { name: SOLO_MODES.review.name, icon: 'cerebro', on: 'Vuelven a salir las preguntas que ha fallado cada uno.', off: 'Los fallos se siguen guardando para cuando lo enciendas.' },
  quick: { name: ONLINE_MODES.quick.name, icon: 'online', on: 'Partidas online contra quien esté buscando rival.', off: 'Nadie puede buscar rival. El Modo clase sigue igual.' },
  private: { name: 'Salas privadas', icon: 'sala', on: 'Salas con código para jugar con amigos.', off: 'No se pueden crear salas. El Modo clase sigue igual.' },
  crosswords: { name: 'Crucigramas', icon: 'crucigrama', on: 'Mapas con palabras secretas, el crucigrama del día y envíos entre amigos.', off: 'Deja de salir al elegir juego. Nadie pierde sus estrellas, sus ayudas ni lo que tenga a medias.' },
  'crosswords-online': { name: 'Crucigramas online', icon: 'online', on: 'Carreras y crucigramas a dúo, en salas con código o buscando rival.', off: 'No se puede jugar en línea a los crucigramas. Lo demás sigue igual.' },
  board: { name: 'El Gran Viaje', icon: 'online', on: 'Un tablero con dado y planetas para jugar entre 2 y 6, en salas con código.', off: 'No se pueden crear salas del tablero. Las que ya han empezado terminan.' },
  tournament: { name: 'Torneo con amigos', icon: 'bandera', on: 'Duelos y copas entre 4 y 16 amigos, con código.', off: 'Nadie puede crear torneos. El torneo de clase sigue igual.' },
  classics: { name: 'Clásicos', icon: 'juegos', on: 'Los juegos de siempre, en salas con código: La Última Carta, el Ajedrez y Dibuja y adivina. Debajo se apagan por separado.', off: 'No se pueden crear salas. Las partidas empezadas terminan.' },
  cards: { name: 'La Última Carta', icon: 'juegos', on: 'Un juego de cartas para jugar entre 2 y 8, en salas con código.', off: 'No se pueden crear salas. Las partidas empezadas terminan.' },
  chess: { name: 'Ajedrez', icon: 'juegos', on: 'Partidas de dos con código, lecciones y retos.', off: 'No se pueden crear partidas; las empezadas terminan.' },
  draw: { name: 'Dibuja y adivina', icon: 'editar', on: 'Dibujar para que tu equipo lo adivine, solo con gente de su clase.', off: 'No se pueden crear salas. Las partidas empezadas terminan.' },
  torres: { name: ROYALE_NAME, art: () => h('img', { src: '/img/mapa/torres.svg', alt: '' }), on: 'Cartas, torres y tablas de multiplicar contra la máquina. En su Zona del profesor (☰ dentro del juego) eliges qué operaciones salen en tus clases. Da monedas de la cuenta, con un tope al día, y sus operaciones salen en Mis clases.', off: 'No se puede entrar. Quien esté en una batalla puede acabarla, y nadie pierde su partida.' },
  birds: { name: BIRDS_NAME, art: () => h('img', { src: '/img/mapa/birds.svg', alt: '' }), on: 'Pájaros, tirachinas y tablas de multiplicar. Da monedas de la cuenta, con un tope al día, y sus multiplicaciones salen en Mis clases.', off: 'No se puede entrar. Quien esté en un nivel puede acabarlo, y nadie pierde su partida.' },
  wheel: { name: 'Ruleta diaria', icon: 'ruleta', on: 'Una tirada gratis al día, con premio.', off: 'No hay tirada. El premio de cada día sigue igual.' },
};
/** Los que tienen su propio recuadro. */
const CROSSWORDS = ['crosswords', 'crosswords-online'];
/** Los que no sirven de nada con otro apagado, y lo que se dice entonces. */
const INSIDE = {
  crosswords: { modes: [CROSSWORDS[1]], text: 'Con los Crucigramas apagados no hay partidas en línea.' },
  classics: { modes: ['cards', 'chess', 'draw'], text: 'Con los Clásicos apagados, este juego también lo está.' },
};
const GRADES = { 1: '1.º y 2.º', 2: '3.º y 4.º', 3: '5.º y 6.º', 4: 'Para retarse, más allá de 6.º' };
const LAST_FREE = 'Tiene que quedar encendido al menos un planeta gratis: es con lo que empieza a jugar cada alumno nuevo. Enciende otro gratis y ya podrás apagar este.';

const ownersText = (n) => (n ? `lo ${n === 1 ? 'tiene 1' : `tienen ${n}`}` : 'aún nadie lo tiene');
const norm = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export default async function panelProfe(ctx) {
  await useCss('/css/views/panel-profe.css');
  if (!ctx.session.me?.isTeacher) return NotForYou(ctx);

  let data = null;                    // GET /api/teacher/control
  const packs = new Map();            // id → { pack, el, sub, label }
  const modes = new Map();
  const difficulties = new Map();
  let shops = new Map();
  let query = '';

  /* ================================================================ */
  /* Cabecera y barra de estado                                         */
  /* ================================================================ */
  const header = ScreenHeader({ title: 'Panel del profe', icon: 'ajustes', back: '/inicio', subtitle: 'Decide qué se usa en el juego. Vale para todo el mundo, también para ti.' });
  const summary = h('b.pnl-bar__what', 'Cargando…');
  const last = h('span.pnl-bar__last');
  const status = h('span.pnl-status', { role: 'status' });
  const open = h('p.pnl-note.pnl-open', icon('candado-abierto', { size: 20 }), h('span', h('b', `${OPEN_BY_TEACHER}: `), 'tu cuenta entra en todo el juego, sin ganarlo ni comprarlo, menos en lo que apagues aquí.'));
  const bar = h('div.pnl-bar', h('div.pnl-bar__text', summary, last), status);
  function setStatus(kind) {
    status.dataset.state = kind ?? '';
    status.replaceChildren(...(kind === 'saving' ? ['Guardando…'] : kind === 'saved' ? [glyph('check'), 'Guardado'] : kind === 'error' ? [glyph('cross'), 'No se ha guardado'] : []));
    if (kind === 'saved') fx.bump(status, { duration: 260 });
  }
  function paintBar() {
    const off = [
      [data.packs, 'planeta', 'planetas'], [data.modes, 'modo', 'modos'], [data.difficulties, 'dificultad', 'dificultades'],
    ].map(([list, one, many]) => [list.filter((x) => !x.on).length, one, many]).filter(([n]) => n);
    const names = off.map(([n, one, many]) => plural(n, one, many)).concat(data.sounds ? [] : 'preguntas con sonido', data.reports === false ? 'avisos de preguntas' : [], data.emotes === false ? 'emotes y frases' : [], data.clans === false ? 'clanes de clase' : []);
    summary.textContent = names.length ? `Apagado: ${new Intl.ListFormat('es').format(names)}` : 'Todo está encendido';
    last.textContent = data.updatedAt ? `Cambiado ${data.updatedBy ? `por ${data.updatedBy} ` : ''}${whenText(data.updatedAt)}` : 'Nadie ha cambiado nada todavía';
  }

  /* ================================================================ */
  /* Guardar: de una en una y en orden; lo que falla vuelve a su sitio  */
  /* ================================================================ */
  let queued = {};                    // { packs: { id: on }, modes, difficulties, sounds: { on }, messages: { on }, plans: { on }, globe: { on }, reports: { on }, emotes: { on }, clans: { on } } aún sin mandar
  let sending = null;
  let sentAt = 0;
  const waiting = (kind, key) => queued[kind]?.[key] ?? sending?.[kind]?.[key];
  function save(kind, values) {
    queued[kind] = { ...queued[kind], ...values };
    if (!sending) flush();
  }
  async function flush() {
    sending = queued; queued = {};
    setStatus('saving');
    let failed = null;
    const { sounds, messages, plans, globe, reports, emotes, clans, ...changes } = sending, before = data.messages === true;
    try { data = await ctx.api.patch('/teacher/control', { ...changes, ...(sounds && { sounds: sounds.on }), ...(messages && { messages: messages.on }), ...(plans && { plans: plans.on }), ...(globe && { globe: globe.on }), ...(reports && { reports: reports.on }), ...(emotes && { emotes: emotes.on }), ...(clans && { clans: clans.on }) }); } catch (e) { failed = e; }
    sentAt = Date.now();
    sending = null;
    if (failed) {
      if (failed.name === 'AbortError' || await lostTeacher(failed)) return;
      queued = {};                    // lo que venía detrás se apoyaba en un cambio que no ha salido
      setStatus('error');
      toast.error(failed.isNetwork ? 'No hay conexión: el cambio no se ha guardado.' : failed.details?.reason === 'last_free_pack' ? LAST_FREE : ctx.api.messageOf(failed), { id: 'panel' });
      paintSwitches();
      if (!failed.isNetwork) reload();
      return;
    }
    if (Object.keys(queued).length) { paintSwitches(); flush(); return; }
    setStatus('saved');
    paintSwitches();
    if (!!messages && before !== (data.messages === true)) lookWaiting({ ask: true });
  }
  async function lostTeacher(error) {
    if (error?.code !== 'teacher_required') return false;
    await ctx.session.refresh();
    if (!ctx.signal.aborted) ctx.navigate('/panel', { replace: true, force: true });
    return true;
  }

  /* ================================================================ */
  /* Interruptores                                                      */
  /* ================================================================ */
  /** Fila con interruptor: toda ella se pulsa. `text(on)`: frase de debajo. */
  function row({ art, name, tag, text, on, cls, key, onChange }) {
    const el = Switch({ checked: on, label: name, sub: ' ', class: ['pnl-switch', cls], onChange: (v) => { onChange(v, el); sync(v); } });
    const sub = el.querySelector('.switch__sub');
    el.prepend(h('span.pnl-switch__art', { aria: { hidden: 'true' } }, art));
    if (tag) el.querySelector('.switch__label').append(h('span.pnl-tag', tag));
    el.dataset.focusKey = `panel-${key}`;
    function sync(v) { el.classList.toggle('is-off', !v); sub.replaceChildren(...[].concat(text(v)).filter(Boolean)); }
    sync(on);
    return { el, set(v) { if (el.checked !== v) el.setChecked(v); sync(v); } };
  }

  const isOn = (kind, key, saved) => waiting(kind, key) ?? saved;
  const freeOn = () => data.packs.filter((p) => p.free && isOn('packs', p.id, p.on));

  function packRow(p) {
    const r = row({
      key: p.id, cls: 'pnl-pack', art: planetEl(p, { size: null, animated: false }), name: p.subject, on: p.on,
      text: (on) => [h('span', `${shortName(p.name)}${on && !p.free ? ` · ${ownersText(p.owners)}` : ''}`), p.free ? h('span.pnl-tag', 'Gratis') : null, on ? null : h('b', 'Apagado')],
      onChange(on, el) {
        if (!on && p.free && freeOn().length <= 1) {
          queueMicrotask(() => r.set(true));
          fx.wiggle(el);
          toast.info(LAST_FREE, { id: 'panel', icon: 'planeta', duration: 9000 });
          return;
        }
        save('packs', { [p.id]: on });
        paintAll();
      },
    });
    packs.set(p.id, { ...r, find: norm(`${p.name} ${p.subject}`) });
    return h('li', r.el);
  }
  function modeRow(m) {
    const meta = MODES[m.id];
    if (!meta) return null;
    const r = row({ key: m.id, art: meta.art ? meta.art() : icon(meta.icon, { size: null }), name: meta.name, on: m.on, text: (on) => (on ? meta.on : meta.off), onChange: (on) => { save('modes', { [m.id]: on }); paintInside(m.id, on); } });
    modes.set(m.id, r);
    return h('li', r.el);
  }
  /** Apagado el juego entero, los que van dentro conservan su posición, pero no se pueden tocar. */
  function paintInside(id, on) {
    for (const r of (INSIDE[id]?.modes ?? []).map((mode) => modes.get(mode)).filter(Boolean)) {
      r.el.classList.toggle('is-idle', !on);
      r.el.disabled = !on;
      r.set(r.el.checked);
      if (!on) r.el.querySelector('.switch__sub').replaceChildren(INSIDE[id].text);
    }
  }
  const paintAllInside = () => { for (const { id, on } of data.modes) paintInside(id, isOn('modes', id, on)); };
  function difficultyRow({ d, on, locked }) {
    const name = DIFFICULTIES[d].name;
    if (locked) {
      return h('li', h('div.pnl-switch.pnl-switch--fixed', h('span.pnl-switch__art', { aria: { hidden: 'true' } }, DifficultyIcon(d)),
        h('span.switch__text', h('span.switch__label', name), h('span.switch__sub', GRADES[d])), h('span.pnl-fixed', icon('candado', { size: 18 }), 'Siempre')));
    }
    const r = row({ key: `d${d}`, art: DifficultyIcon(d), name, on, text: (v) => (v ? GRADES[d] : 'No se puede elegir ni sale en la Automática.'), onChange: (v) => save('difficulties', { [d]: v }) });
    difficulties.set(d, r);
    return h('li', r.el);
  }

  let soundRow = null;
  function soundsPanel() {
    soundRow = row({
      key: 'sonidos', art: icon('sonido-on', { size: null }), name: 'Preguntas con sonido', on: data.sounds,
      text: (on) => (on ? 'Algunas preguntas llevan una voz, un animal o un instrumento.' : 'No sale ninguna: ni en las partidas, ni en clase, ni en tus paquetes.'),
      onChange: (on) => { save('sounds', { on }); soundNote(on); },
    });
    return h('div.pnl-rows', soundRow.el);
  }
  const soundHint = h('span');
  const soundNote = (on) => soundHint.replaceChildren(on
    ? 'Como mucho, 2 de cada 10. Hacen falta altavoces o auriculares; quien no los tenga puede quitarlas en Ajustes.'
    : 'Las partidas empezadas y los deberes ya mandados se terminan tal como están.');

  /** Los dibujos y las frases que se mandan jugando. Nace encendido. */
  let emoteRow = null;
  function emotesPanel() {
    emoteRow = row({
      key: 'emotes', art: icon('amigos', { size: null }), name: 'Emotes y frases en las partidas', on: data.emotes !== false,
      text: (on) => (on ? 'Dibujos y frases ya preparadas para animarse. Nadie puede escribir.' : 'No se manda ni se ve ninguno en las partidas.'),
      onChange: (on) => save('emotes', { on }),
    });
    return h('div.pnl-rows', emoteRow.el);
  }

  /** El clan de la clase (docs/CLAN.md §2): cada uno nace apagado y se crea en su clase. Esto es para cerrarlos todos de una vez. */
  let clanRow = null;
  function clansPanel() {
    clanRow = row({
      key: 'clanes', art: icon('clase', { size: null }), name: 'Clanes de clase', on: data.clans !== false,
      text: (on) => (on ? 'Cada clase tiene el suyo solo si su profe lo crea, en Mis clases, pestaña «Clan».' : 'Todos cerrados. Lo que tienen se guarda.'),
      onChange: (on) => save('clans', { on }),
    });
    return h('div.pnl-rows', clanRow.el);
  }

  /** El botón con el que los alumnos avisan. Nace encendido; apagado, el profe sigue editando y apagando preguntas. */
  let reportRow = null;
  const reported = Badge({ count: 0 }), reportedText = h('span');
  const paintReported = () => { const n = Number(ctx.store.get('meta')?.notices?.questionReports) || 0; reported.set(n); reportedText.textContent = n ? plural(n, 'pregunta por mirar', 'preguntas por mirar') : 'No hay ninguna por mirar.'; };
  function reportsPanel() {
    reportRow = row({
      key: 'avisos', art: icon('ayuda', { size: null }), name: 'Botón «Esta pregunta está mal»', on: data.reports !== false,
      text: (on) => (on ? 'Los alumnos pueden avisar al ver la solución.' : 'Los alumnos no ven el botón. Tú puedes seguir editando y apagando preguntas.'),
      onChange: (on) => save('reports', { on }),
    });
    paintReported();
    return Panel({ pad: 'sm', title: 'Avisos de preguntas', icon: 'ayuda', class: 'pnl-avisos' }, h('div.pnl-rows', reportRow.el),
      h('div.pnl-avisos__ver', Button({ label: 'Ver las preguntas avisadas', icon: 'ojo', size: 'sm', variant: 'secondary', href: '#/panel/preguntas', dataset: { act: 'avisadas' } }), reported, reportedText));
  }

  /** Los mensajes con sus palabras: es lo único que nace apagado, así que no cuenta como «apagado» en el resumen. */
  let messageRow = null;
  let plansRow = null, globeRow = null;
  /** Lo nuevo de los deberes: los dos salen apagados y, mientras lo están, no se ven en ninguna parte. */
  function homeworkPanel() {
    plansRow = row({
      key: 'programados', art: icon('calendario', { size: null }), name: 'Deberes que salen solos', on: data.plans === true,
      text: (on) => (on ? 'Al mandar deberes se puede elegir «cada semana» o un día. Salen solos y se ven en la clase, en «Se mandan solos».' : 'Al encenderlo, los deberes se podrán programar: cada semana o para un día. Si había alguno programado, está guardado y seguirá con el próximo que toque.'),
      onChange: (on) => save('plans', { on }),
    });
    globeRow = row({
      key: 'globo', art: globoEl({ etapa: 2 }), name: 'El globo de la clase', on: data.globe === true,
      text: (on) => (on ? 'Se hincha con lo que hace toda la clase y, al volar, da monedas a cada persona. Nunca dice quién falta.' : 'Al encenderlo, cada clase tendrá un globo que se hincha entre todos con los deberes.'),
      onChange: (on) => save('globe', { on }),
    });
    return Panel({ pad: 'sm', title: 'Deberes', icon: 'mochila', class: 'pnl-deberes' }, h('ul.pnl-rows', h('li', plansRow.el), h('li', globeRow.el)), note('Mandar deberes funciona siempre. Esto son dos cosas de más: enciéndelas cuando quieras.'));
  }
  function messagesRow() {
    messageRow = row({
      key: 'mensajes', art: icon('editar', { size: null }), name: 'Mensajes escritos por los alumnos', on: data.messages === true,
      text: (on) => (on ? 'Dos alumnos de la misma clase, si son amigos y tienen el visto bueno de su profe, se escriben mensajes cortos con sus palabras dentro de un crucigrama.' : 'Solo se mandan mensajes preparados. Al encenderlo, dos alumnos de la misma clase, si son amigos y tienen el visto bueno de su profe, podrán escribirse con sus palabras.'),
      onChange: (on) => save('messages', { on }),
    });
    return h('li', messageRow.el, waitingHost);
  }
  /* Quién espera el visto bueno, debajo del interruptor. Solo con los mensajes encendidos, que es cuando sirve de algo. */
  const waitingHost = h('div.pnl-espera', { hidden: true, role: 'status' });
  let waitingFor = null;                                    // los de la última vez que se miró; null: apagados, o aún no se ha mirado
  async function lookWaiting({ ask = false } = {}) {
    if (data.messages !== true || !messageRow) { waitingFor = null; waitingHost.hidden = true; return; }
    try { waitingFor = (await loadWaiting(ctx)).groups; } catch (e) { if (e.name !== 'AbortError') lostTeacher(e); return; }
    if (data.messages !== true) return;
    const n = new Set(waitingFor.flatMap((g) => g.students.map((s) => s.userId))).size;
    waitingHost.hidden = !n;
    if (n) mount(waitingHost, h('b', n === 1 ? '1 alumno espera tu visto bueno' : `${n} alumnos esperan tu visto bueno`), Button({ label: 'Ver quiénes son', size: 'sm', icon: 'amigos', variant: 'secondary', dataset: { act: 'espera' }, onClick: () => openWaiting() }));
    if (n && ask) openWaiting({ marked: true, lead: 'Ya están encendidos. Falta tu visto bueno: hasta que se lo des, tus alumnos solo mandan mensajes preparados.' });
  }
  /** Al encenderlos salen todos marcados; al volver a mirar, nadie: quien queda puede ser justo quien el profe no conocía. */
  async function openWaiting({ marked = false, lead = null } = {}) {
    await approveDialog(ctx, waitingFor, { later: 'Ahora no', lead, marked });
    ctx.session.refresh();
    if (!ctx.signal.aborted) lookWaiting();
  }

  /** Lo que diga el servidor, salvo lo que se acaba de pulsar y aún va de camino. */
  function paintSwitches() {
    for (const p of data.packs) packs.get(p.id)?.set(isOn('packs', p.id, p.on));
    for (const m of data.modes) modes.get(m.id)?.set(isOn('modes', m.id, m.on));
    paintAllInside();
    for (const { d, on } of data.difficulties) difficulties.get(d)?.set(isOn('difficulties', d, on));
    const sounds = isOn('sounds', 'on', data.sounds);
    soundRow?.set(sounds); soundNote(sounds);
    messageRow?.set(isOn('messages', 'on', data.messages === true));
    plansRow?.set(isOn('plans', 'on', data.plans === true)); globeRow?.set(isOn('globe', 'on', data.globe === true));
    reportRow?.set(isOn('reports', 'on', data.reports !== false)); emoteRow?.set(isOn('emotes', 'on', data.emotes !== false)); clanRow?.set(isOn('clans', 'on', data.clans !== false));
    paintAll(); paintBar();
  }

  /* ================================================================ */
  /* Planetas                                                           */
  /* ================================================================ */
  const search = TextField({ label: 'Buscar', ariaLabel: 'Buscar planeta', placeholder: 'Asignatura o planeta…', icon: 'buscar', class: 'pnl-search', onInput: (v) => { query = norm(v); filter(); } });
  search.querySelector('label')?.classList.add('sr-only');
  const allOn = Button({ label: 'Encender todos', icon: 'check', size: 'sm', variant: 'secondary', dataset: { act: 'encender-todos' }, onClick: () => {
    const off = data.packs.filter((p) => !isOn('packs', p.id, p.on));
    save('packs', Object.fromEntries(off.map((p) => [p.id, true])));
    paintSwitches();
    search.input.focus({ preventScroll: true });
  } });
  const packList = h('ul.pnl-packs', { aria: { label: 'Planetas' } });
  const nothing = h('p.pnl-none', { role: 'status', hidden: true });
  function filter() {
    let shown = 0;
    for (const { el, find } of packs.values()) { const ok = !query || find.includes(query); el.parentElement.hidden = !ok; if (ok) shown += 1; }
    nothing.hidden = shown > 0;
    nothing.textContent = shown ? '' : 'Ningún planeta se llama así. Prueba con otra palabra.';
  }
  const paintAll = () => { allOn.hidden = data.packs.every((p) => isOn('packs', p.id, p.on)); };

  /* ================================================================ */
  /* Paquetes en la tienda                                              */
  /* ================================================================ */
  const shopHost = h('div.pnl-shop');
  let shopSig = '';
  function paintShop() {
    const list = data.storePacks ?? [];
    const sig = JSON.stringify(list);
    if (sig === shopSig) return;
    shopSig = sig;
    if (!list.length) {
      mount(shopHost, h('div.pnl-empty', h('span.pnl-empty__art', { aria: { hidden: 'true' } }, icon('tienda', { size: null })),
        h('div', h('b', 'Todavía no hay paquetes en la tienda'), h('p', 'Crea un paquete con tus preguntas, ponle precio y enciéndelo: tus alumnos lo comprarán con las monedas que ganan jugando.')),
        Button({ label: 'Mis paquetes', icon: 'editar', variant: 'secondary', size: 'sm', href: '#/paquetes' })));
      return;
    }
    const focused = document.activeElement?.dataset?.focusKey;
    shops = new Map();
    mount(shopHost, h('ul.pnl-packs.pnl-packs--shop', { aria: { label: 'Paquetes en la tienda' } }, list.map(shopRow)));
    if (focused) shopHost.querySelector(`[data-focus-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }
  function shopRow(p) {
    let busy = false;
    const r = row({
      key: p.packId, cls: 'pnl-pack', art: planetEl({ id: p.packId, colors: p.colors, style: p.style }, { size: null, animated: false }), name: p.name, tag: p.mine ? 'Tuyo' : null, on: p.on,
      text: (on) => [h('span', `${p.mine ? '' : `De ${p.author} · `}${plural(p.questionCount, 'pregunta', 'preguntas')} · ${p.price ? plural(p.price, 'moneda', 'monedas') : 'gratis'} · ${ownersText(p.owners)}`),
        on ? null : h('b', 'Apagado')],
      async onChange(on) {
        if (busy) { queueMicrotask(() => r.set(!on)); return; }
        busy = true; setStatus('saving');
        try {
          const res = await ctx.api.patch(`/teacher/store-packs/${encodeURIComponent(p.id)}`, { on });
          sentAt = Date.now();
          Object.assign(p, res?.pack ?? { on });
          r.set(p.on); setStatus('saved');
        } catch (e) {
          if (e.name === 'AbortError' || await lostTeacher(e)) return;
          r.set(!on); setStatus('error');
          toast.error(e.isNetwork ? 'No hay conexión: el cambio no se ha guardado.' : ctx.api.messageOf(e), { id: 'panel' });
          if (!e.isNetwork) reload();
        } finally { busy = false; }
      },
    });
    shops.set(p.packId, r);
    return h('li', r.el);
  }

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  const note = (...content) => h('p.pnl-note', icon('info', { size: 20 }), h('span', content));
  const body = h('div.pnl__body', skeleton());
  function skeleton() {
    return h('div.pnl__grid', { aria: { busy: 'true', label: 'Cargando el panel' } }, Skeleton({ variant: 'card', height: '30rem' }), Skeleton({ variant: 'card', height: '30rem' }));
  }
  function build() {
    mount(packList, data.packs.map(packRow));
    const planets = Panel({ pad: 'sm', title: 'Planetas', icon: 'planeta', class: 'pnl-planets', actions: allOn },
      note(h('b', 'Apagar no quita nada. '), 'Quien tenga el planeta lo verá descansando y, al encenderlo, volverá con todas sus estrellas.'),
      search, packList, nothing);
    const play = Panel({ pad: 'sm', title: 'Modos de juego', icon: 'jugar', class: 'pnl-modes' },
      h('ul.pnl-rows', data.modes.filter((m) => !CROSSWORDS.includes(m.id)).map(modeRow)), note('La Partida rápida, los deberes y el Modo clase están siempre encendidos.'));
    const levels = Panel({ pad: 'sm', title: 'Dificultades', icon: 'cerebro', class: 'pnl-levels' },
      h('ul.pnl-rows', data.difficulties.map(difficultyRow)), note('Donde la elige el juego (la Automática, los jefes…) se usa la más alta que esté encendida.'));
    const sounds = Panel({ pad: 'sm', title: 'Sonido', icon: 'sonido-on', class: 'pnl-sounds' }, soundsPanel(), note(soundHint));
    soundNote(data.sounds);
    const emotes = Panel({ pad: 'sm', title: 'Emotes', icon: 'amigos', class: 'pnl-emotes' }, emotesPanel(), note('Los que tenga cada cual no se pierden: siguen en su colección. En las salas del Modo clase no salen nunca.'));
    const clans = Panel({ pad: 'sm', title: 'Clan de la clase', icon: 'clase', class: 'pnl-clanes' }, clansPanel(), note(`No son los clanes de ${ROYALE_NAME}: esos van dentro de ese juego.`));
    // Sin crucigramas en este servidor (aún no están montados) no se enseñan interruptores de algo que no existe.
    const cross = ctx.store.get('meta')?.notices?.crosswords ? Panel({ pad: 'sm', title: 'Crucigramas', icon: 'crucigrama', class: 'pnl-crosswords' },
      h('ul.pnl-rows', data.modes.filter((m) => CROSSWORDS.includes(m.id)).map(modeRow), messagesRow()),
      note(h('b', 'Sobre los mensajes: '), 'el filtro frena lo más directo, pero se le escapan muchos que hacen daño. Puedes leerlos en Mis clases, en la pestaña «Mensajes» de cada clase. Quien entra en una clase no escribe con sus palabras hasta que su profe le da el visto bueno; los que ya estaban también lo necesitan. Todo lo demás de la clase funciona sin él.'),
      note('Quien tenga un crucigrama abierto cuando lo apagues puede terminarlo.')) : null;
    paintAllInside();
    const homework = homeworkPanel(), reports = reportsPanel();
    const store = Panel({ pad: 'sm', title: 'Paquetes en la tienda', icon: 'tienda', class: 'pnl-store' }, shopHost);
    mount(body, h('div.pnl__grid', h('div.pnl__main', planets, cross), h('div.pnl__side', reports, homework, clans, emotes, sounds, play, levels), store));
    paintShop(); paintAll(); paintBar(); lookWaiting();
    fx.stagger([planets, reports, homework, clans, emotes, sounds, play, levels, cross, store].filter(Boolean), { step: 60 });
  }
  async function load() {
    try {
      data = await ctx.api.get('/teacher/control', { signal: ctx.signal });
      build();
    } catch (e) {
      if (e.name === 'AbortError' || await lostTeacher(e)) return;
      summary.textContent = '';
      mount(body, EmptyState({ kind: 'conexion', title: 'No hemos podido abrir el panel', text: e.isNetwork ? 'Comprueba la conexión a internet y vuelve a probar.' : ctx.api.messageOf(e),
        action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => { mount(body, skeleton()); load(); } }) }));
    }
  }
  /** Al día sin rehacer la pantalla (otro profe ha cambiado algo, o un cambio no ha salido). */
  async function reload() {
    try {
      const next = await ctx.api.get('/teacher/control', { signal: ctx.signal });
      if (sending) return;                                  // ya vendrá con la respuesta
      data = next;
      paintSwitches(); paintShop(); lookWaiting();
    } catch (e) { if (e.name !== 'AbortError') lostTeacher(e); }
  }
  let timer = 0;
  ctx.onCleanup(rc.on('control_changed', (m) => {
    if (!data || sending) return;
    const offIds = (list, key = 'id') => list.filter((x) => !x.on).map((x) => x[key]);
    const mine = control.signature({ packsOff: offIds(data.packs), modesOff: offIds(data.modes), difficultiesOff: offIds(data.difficulties, 'd'), soundsOff: !data.sounds, messagesOn: data.messages, plansOn: data.plans, globeOn: data.globe, reportsOff: data.reports === false, emotesOff: data.emotes === false, clansOff: data.clans === false });
    if (Date.now() - sentAt < 1500 && mine === control.signature(m.control)) return;     // el eco de lo mío
    clearTimeout(timer); timer = setTimeout(reload, 300);
  }));
  ctx.onCleanup(() => clearTimeout(timer));
  ctx.onCleanup(ctx.store.subscribe('meta', () => { if (reportRow) paintReported(); }));
  ctx.onCleanup(rc.on('class_waiting', () => { if (data) lookWaiting(); }));

  load();
  ctx.keys({ Escape: () => ctx.back('/inicio') });
  const el = h('section.view--wide.pnl', header, open, bar, body);
  fx.stagger([header, open, bar], { step: 50 });
  return { el };
}

/** Un alumno que llega con un enlace: para qué es y de vuelta al juego. */
function NotForYou(ctx) {
  ctx.keys({ Escape: () => ctx.navigate('/inicio', { replace: true }) });
  return h('section.view--center.pnl-gate', EmptyState({
    art: lumiEl({ size: 170, mood: 'wave', animated: true }), title: 'Esta pantalla es para profes', text: 'Aquí tu profe elige qué planetas y modos se usan. ¡Tú sigue jugando!',
    action: h('div.pnl-gate__actions',
      Button({ label: 'Ir a Inicio', icon: 'casa', attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/inicio', { replace: true }) }),
      Button({ label: 'Soy profe', icon: 'adultos', variant: 'ghost', href: '#/adultos' })),
  }));
}

// TriviGalaxia — MIS CLASES · DOCENTE · #/mis-clases/:id/deberes/n/:aid: resultados de unos deberes nuevos (docs/DEBERES.md §13.1 a §13.4 y §14.6).
//
// Arriba, UNA frase que sirve para la clase del lunes y qué hacer con ella. El ordenador del aula suele estar puesto en la pizarra: al entrar no
// hay ni un nombre ni una cara. Salen al tocar «Ver quiénes» o «Ver la lista» (GET …/people), y no se recuerda para la próxima vez.
//
//   ResultsView(ctx)   la usa views/mis-clases.js

import { h, mount, fx } from '/js/core/dom.js';
import { Button, EmptyState, IconButton, ScreenHeader, Segmented, Skeleton, TextField, confirmDialog, glyph, toast } from '/js/ui/index.js';
import { SoundLine } from '/js/ui/listen.js';
import { icon } from '/js/art/index.js';
import { paradaEl, tipoDe } from '/js/art/deberes.js';
import { ASSIGNMENTS } from '/shared/assignments.js';
import { questionLines } from '/js/views/clase/lineas.js';
import { withPicture } from '/js/views/clase/dibujo.js';
import { actionFailed, classExit, failBox, today } from './profe-comun.js';
import { Face, Rows, Section, SideSheet, bold, dayChoices, dayName, dot, loadStyles, names, sendSheet, undoBar } from './nuevos-piezas.js';
import { nombrePartido } from './nombre-partido.js';

const WATCH_MS = 15_000;
const BOARD_FROM = 5;                         // con menos personas todavía no hay nada que repasar en la pizarra
const EACH = [['fácil', 'fáciles'], ['media', 'medias'], ['difícil', 'difíciles'], ['de experto', 'de experto']];
/** Los dos primeros valen para toda la clase. */
export const SEALS = ['¡Bien hecho!', '¡Cuánto te has esforzado!', '¡Has mejorado mucho!', 'Repasa esto con calma', 'Ven a verme y lo miramos'];
const COURAGE = '¡Ánimo, empieza por una parada!';
const STATES = { done: 'Los ha acabado', half: 'Los tiene a medias', todo: 'Aún no los ha empezado' };
const say = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const finishedText = ({ done, people }) => `${done === 1 ? 'ha acabado' : 'han acabado'} ${done} de ${people}`;
/** «Eran para el miércoles 13» · «Para el viernes 15». */
export const whenText = (one) => `${one.dueDay < today() ? 'Eran para' : 'Para'} ${dayName(one.dueDay)}`;
/** «7 fáciles y 3 medias»: lo que le ha tocado, para que se entienda su «8 de 10». */
export function countsText(person) {
  const total = [0, 0, 0, 0];
  for (const stop of Object.values(person.stops)) stop.counts?.forEach((n, i) => { total[i] += n; });
  return names(total.map((n, i) => (n ? say(n, ...EACH[i]) : null)).filter(Boolean));
}
/** «Aciertan 4 de 5»: la clase entera, redondeando a quintos. */
export function fifths(questions) {
  const answers = questions.reduce((n, q) => n + q.answers, 0), correct = questions.reduce((n, q) => n + q.correct, 0);
  return answers ? Math.round((5 * correct) / answers) : null;
}

/** De cuánto sale la frase. «few» (solo una o dos personas) puede ser de cuentas o de preguntas: lo dice su id. */
export function baseText({ kind, id = '' }) {
  if (kind === 'calc' || (kind === 'few' && id.startsWith('calc:'))) return 'Con 5 cuentas o más de cada persona, en los 30 días antes.';
  return kind === 'concept' || kind === 'few' ? 'Con 8 respuestas o más de cada persona, en los 30 días antes.' : '';
}

export async function ResultsView(ctx) {
  await loadStyles();
  const id = Number(ctx.params.id), aid = Number(ctx.params.aid), classUrl = `/mis-clases/${id}`, url = `/assignments/${aid}`, exit = classExit(ctx, classUrl);
  let data = null, who = null, people = null, whoOpen = null, listOpen = false, filter = 'todos', painted = '';

  const header = ScreenHeader({ title: 'Deberes', back: classUrl, backLabel: 'Volver a la clase' });
  const left = h('div.dp-res__izq', Skeleton({ variant: 'card', height: '16rem' }), Skeleton({ variant: 'card', height: '6rem' })), right = h('div.dp-res__der', { hidden: true });
  const cols = h('div.dp-res__cols', left, right), el = h('section.view--wide.dp.dp-res', header, cols);
  const togetherUrl = `#/pizarra/deberes/${aid}/crucigrama`;
  const nameOf = (userId) => people.find((one) => one.userId === userId);

  /* ───────── cabecera ───────── */
  function paintHeader() {
    const one = data.assignment;
    header.setTitle(one.title); ctx.setTitle('Deberes');
    header.setSubtitle([whenText(one), finishedText(one), one.closed ? 'cerrados' : null].filter(Boolean).join(' · '));
    header.querySelector('.screen-head__actions').replaceChildren(...[
      one.done ? Button({ label: '¡Bien hecho! a la clase', icon: 'estrella', variant: 'secondary', dataset: { act: 'bien-clase' }, onClick: () => tellAll(SEALS[0]) }) : null,
      IconButton({ icon: 'dots', label: 'Más cosas de estos deberes', dataset: { act: 'mas' }, onClick: menu })].filter(Boolean));
  }
  function menu() {
    const one = data.assignment, to = (query) => { m.close(); ctx.navigate(`${classUrl}/deberes/nuevo?${query}`); };
    const m = SideSheet({ title: one.title, content: [
      Rows([
        { icon: 'editar', label: 'Cambiar', sub: 'La fecha, el título, la nota…', act: 'cambiar', onClick: () => to(`cambiar=${aid}`) },
        { icon: 'recargar', label: 'Otra vez', sub: 'Unos iguales, con preguntas nuevas', act: 'otra', onClick: () => to(`otra=${aid}`) },
        one.stops.some((stop) => stop.kind === 'crossword') ? { icon: 'crucigrama', label: 'El crucigrama, en la pizarra', sub: 'Para hacerlo juntos. No guarda nada', act: 'crucigrama-pizarra', href: togetherUrl } : null,
        one.done ? { icon: 'estrella', label: `${SEALS[1]} a la clase`, sub: 'A quienes los han acabado', act: 'esfuerzo-clase', onClick: () => { m.close(); tellAll(SEALS[1]); } } : null,
        { icon: 'descargar', label: 'Descargar', sub: 'Una hoja de cálculo, con nombres', act: 'csv', href: `/api${url}/csv`, download: '' },
        { icon: one.closed ? 'candado-abierto' : 'candado', label: one.closed ? 'Abrirlos otra vez' : 'Cerrar', sub: one.closed ? 'Se podrán volver a hacer' : 'Nadie más podrá hacerlos. Los resultados se quedan', act: 'cerrar', onClick: () => { m.close(); toggle(); } },
        one.canWithdraw ? { icon: 'volver', label: 'Retirar', sub: 'No los ha empezado nadie: vuelven a «Sin terminar»', act: 'retirar', onClick: () => { m.close(); withdraw(); } }
          : { icon: 'borrar', label: 'Borrar', sub: 'Con sus resultados. Lo que ganaron es suyo', act: 'borrar', danger: true, onClick: () => { m.close(); remove(); } }]),
    ] });
  }
  async function toggle() {
    const closed = !data.assignment.closed;
    if (closed && !await confirmDialog({ title: '¿Cerrar estos deberes?', message: 'Ya no se podrán hacer ni repetir. Los resultados se quedan aquí y puedes abrirlos otra vez cuando quieras.', confirmLabel: 'Cerrar', cancelLabel: 'Dejarlo' })) return;
    try { await ctx.api.patch(url, { closed }); toast.success(closed ? 'Deberes cerrados.' : 'Se pueden volver a hacer.', { id: 'dp-deberes' }); refresh(true); } catch (e) { actionFailed(ctx, e); }
  }
  async function withdraw() {
    try { await ctx.api.post('/assignments/withdraw', { ids: [aid] }); toast.success('Retirados. Están en «Sin terminar».', { id: 'dp-deberes' }); exit(); } catch (e) { actionFailed(ctx, e); refresh(true); }
  }
  async function remove() {
    if (!await confirmDialog({ title: '¿Borrar estos deberes?', message: `«${data.assignment.title}» y sus resultados se borrarán para siempre. Lo que ganaron es suyo. Si solo quieres que no se hagan más, ciérralos.`, confirmLabel: 'Borrar', cancelLabel: 'Dejarlo', danger: true })) return;
    try { await ctx.api.del(url); toast.success('Deberes borrados.', { id: 'dp-deberes' }); exit(); } catch (e) { actionFailed(ctx, e); }
  }

  /* ───────── ¡bien hecho! ───────── */
  /** «Aya y Hugo ya tenían el suyo» solo si la lista ya está a la vista: si no, cuántos. */
  function keptText(kept) {
    if (!kept) return '';
    const had = listOpen && people ? people.filter((one) => one.status === 'done' && !one.excused && !one.fast && one.feedback).map((one) => one.alias) : [];
    return had.length === kept && kept <= 3 ? `${names(had)} ya ${kept === 1 ? 'tenía' : 'tenían'} el suyo.` : `${kept} ya ${kept === 1 ? 'tenía' : 'tenían'} el suyo.`;
  }
  async function tell(userIds, text, strong) {
    const { sent, kept } = await ctx.api.post(`${url}/feedback`, { userIds, text });
    if (!sent) { toast.info(kept ? 'Ya tenían todos el suyo.' : 'Todavía no los ha acabado nadie.', { id: 'dp-dicho' }); return; }
    const rest = keptText(kept);
    await reloadPeople();
    undoBar(ctx, { strong: strong ?? `Se lo has dicho a ${sent}.`, rest, onUndo: async () => { await ctx.api.post(`${url}/feedback/undo`); await reloadPeople(); } });
  }
  const tellAll = (text) => tell('done', text).catch((e) => actionFailed(ctx, e));

  /* ───────── la frase ───────── */
  const withWho = (one) => one.count > 0 && !['fine', 'soon'].includes(one.kind);
  const boardUrl = (one) => `#/pizarra/deberes/${aid}?say=${encodeURIComponent(one.id)}`;
  function buttons(one) {
    const send = (kind) => () => openSend(one, kind);
    const reinforce = (variant = 'primary') => Button({ label: 'Mandar un refuerzo', icon: 'anadir', variant, shine: variant === 'primary', dataset: { act: 'refuerzo' }, onClick: send('reinforce') });
    const board = (variant = 'paper') => data.assignment.done < Math.min(BOARD_FROM, data.assignment.people) ? null : Button({ label: 'Repasar en la pizarra', sub: 'Sin nombres', icon: 'clase', variant, href: boardUrl(one), dataset: { act: 'pizarra' } });
    if (one.kind === 'pack') return [Button({ label: 'Ver qué han fallado', icon: 'ojo', dataset: { act: 'fallos' }, onClick: () => openStops(null, one) }), reinforce('paper')];
    if (one.action === 'reinforce') return one.kind === 'few' ? [reinforce()] : [reinforce(), board()].filter(Boolean);
    if (one.action === 'board') return [board('primary')].filter(Boolean);
    if (one.action === 'challenge') return [Button({ label: 'Mandar un reto', icon: 'rayo', dataset: { act: 'reto' }, onClick: send('challenge') })];
    return [];
  }
  function Phrase(one) {
    const acts = buttons(one);
    return h('article.dp-frase', { class: { 'es-bien': one.kind === 'fine' }, dataset: { say: one.id } },
      h('div', h('h2', dot(one.text) === one.text ? bold(one.text, 'span') : [...bold(one.text, 'span'), '.']), one.why ? h('p', dot(one.why)) : null,
        baseText(one) ? h('p.dp-frase__base', baseText(one)) : null, withWho(one) ? WhoBox(one) : null),
      one.sample ? h('div.dp-ejemplo', { aria: { label: `En ${one.sample.text} ponen ${one.sample.put} y es ${one.sample.is}` }, role: 'img' }, h('b', one.sample.text), h('span', 'Ponen ', h('s', one.sample.put)), h('span', 'Es ', h('strong', one.sample.is))) : null,
      acts.length ? h('footer', { class: { 'es-uno': acts.length === 1 } }, acts) : null);
  }
  function WhoBox(one) {
    const ids = who?.[one.id] ?? [], open = whoOpen === one.id && people;
    const button = h('button.dp-ver', { type: 'button', aria: { expanded: String(!!open) }, dataset: { act: 'quienes', k: `quienes-${one.id}` }, 'on:click': () => toggleWho(one) }, icon(open ? 'ojo-off' : 'ojo', { size: 24 }), open ? 'Ocultar' : 'Ver quiénes');
    return h('div.dp-quienes', open ? h('ul', { aria: { label: 'Quiénes' } }, ids.map(nameOf).filter(Boolean).map((person) => h('li', h('a', { href: `#${classUrl}/alumno/${person.userId}` }, Face(person.avatar), person.alias)))) : null, button);
  }
  async function toggleWho(one) {
    if (whoOpen === one.id) whoOpen = null;
    else { if (!await needPeople()) return; whoOpen = one.id; }
    paintLeft();
    left.querySelector(`[data-k="${CSS.escape(`quienes-${one.id}`)}"]`)?.focus({ preventScroll: true });
  }

  function openSend(one, kind) {
    const query = (to) => `say=${encodeURIComponent(one.id)}&kind=${kind}&to=${to}`;
    sendSheet(ctx, { kind, people: data.assignment.people, className: data.group.name, packs: data.assignment.stops.flatMap((stop) => stop.packs), load: (to) => ctx.api.get(`${url}/next?${query(to)}`, { signal: ctx.signal }),
      changeUrl: (to) => `${classUrl}/deberes/nuevo?refuerzo=${aid}&de=${encodeURIComponent(one.id)}${kind === 'challenge' ? '&tipo=challenge' : ''}${to === 'those' ? '&para=those' : ''}` });
  }

  /* ───────── las paradas ───────── */
  const itemStop = (stop) => data.assignment.stops.find((one) => one.id === stop.id) ?? stop;
  const finishedLine = (stop) => [h('b', String(stop.finished)), stop.finished === 1 ? ' ha acabado' : ' han acabado'];
  function stopLine(stop) {
    if (!stop.finished) return ['Nadie la ha acabado aún'];
    if (stop.kind === 'crossword') return stop.words[0]?.resisted >= 2 ? ['Se resiste ', h('b', stop.words[0].word)] : finishedLine(stop);
    const [first] = stop.questions ?? [], misses = first ? first.answers - first.correct : 0;
    if (stop.kind === 'calc' && misses >= 2) return ['Se resiste ', h('b', first.text.replaceAll(' ', '\u00a0'))];
    const n = stop.kind === 'mistakes' || data.assignment.tailored ? null : fifths(stop.questions);
    return n === null ? finishedLine(stop) : ['Aciertan ', h('b', `${n}\u00a0de\u00a05`)];
  }
  const Stop = (stop) => h('button.dp-parada', { type: 'button', dataset: { act: 'parada', k: `parada-${stop.id}` }, 'on:click': () => openStops(stop) }, h('span.dp-parada__art', { aria: { hidden: 'true' } }, paradaEl(tipoDe(itemStop(stop)))), h('span', h('b', stop.label), h('small', stopLine(stop))), glyph('next'));

  function QuestionRow(q, i) {
    const { caption, lines } = questionLines(q);
    return h('li.mcp-q', h('div.mcp-q__head', h('span.mcp-q__n', String(i + 1)), withPicture(h('p.mcp-q__text', q.q), q), h('span.dp-de', h('b', String(q.correct)), ` de ${q.answers}`)), SoundLine(q), caption ? h('p.mcp-q__caption', caption) : null,
      h('ul.mcp-q__votes', lines.map(({ mark, body, good, tag, n }) => h('li', { class: { 'is-right': good } }, mark, h('span.mcp-q__opt', body, tag ? h('span.mcp-q__ok', glyph('check'), h('span', tag)) : null),
        h('span.mcp-q__bar', { aria: { hidden: 'true' } }, h('i', { style: { '--w': q.answers ? (n / q.answers).toFixed(3) : 0 } })), h('span.mcp-q__votes-n', h('b.t-num', String(n ?? 0)))))));
  }
  function StopDetail(stop, alone) {
    const head = alone ? null : h('header.dp-det__cab', h('span.dp-parada__art', { aria: { hidden: 'true' } }, paradaEl(tipoDe(itemStop(stop)))), h('div', h('h3', stop.label), h('p', finishedLine(stop))));
    if (stop.kind === 'crossword') {
      return h('section.dp-det', head, h('ul.dp-cifras', h('li', 'Estrellas: ', h('b', stop.stars.map((n, i) => (n ? `${n} con ${i}` : null)).filter(Boolean).reverse().join(' · ') || '–')), h('li', 'Ayudas por persona: ', h('b', String(stop.helps.mean).replace('.', ',')))),
        h('ul.dp-palabras', stop.words.map((word) => h('li', h('span', h('b', word.word), h('small', word.clue)), h('span.dp-de', word.resisted ? [h('b', `${word.resisted} de ${word.people}`), word.resisted === 1 ? ' necesitó ayuda' : ' necesitaron ayuda'] : 'Les sale')))),
        Button({ label: 'Hacerlo en la pizarra', sub: 'Para toda la clase', icon: 'clase', variant: 'paper', href: togetherUrl, dataset: { act: 'crucigrama-pizarra' } }));
    }
    if (!stop.questions.length) return h('section.dp-det', head, h('p.dp-pista', 'Nadie ha contestado aún.'));
    if (stop.kind === 'calc') return h('section.dp-det', head, h('ol.dp-cuentas', stop.questions.map((op) => h('li', h('span', h('b', op.text), ' = ', h('strong', String(op.result))), h('small', op.wrong.length ? `Ponen ${names(op.wrong.map((one) => (one.answer === '' ? 'nada' : one.answer) + (one.n > 1 ? ` (${one.n})` : '')))}` : ''), h('span.dp-de', h('b', String(op.correct)), ` de ${op.answers}`)))));
    return h('section.dp-det', head, h('ol.mcp-qs', stop.questions.map(QuestionRow)));
  }
  /** Una parada por dentro o, sin decir cuál, todas. `one`: la frase desde la que se viene («Ver qué han fallado»), con su refuerzo detrás. */
  function openStops(stop, one = null) {
    const packId = one?.kind === 'pack' ? one.id.slice(5) : null, pick = (list) => list.map((each) => (packId && each.questions ? { ...each, questions: each.questions.filter((q) => q.packId === packId && q.correct < q.answers) } : each)).filter((each) => !packId || each.questions?.length);
    const m = SideSheet({ title: stop ? stop.label : one ? 'Qué han fallado' : 'Todo, de más a menos fallado', wide: true, content: [h('p.dp-pista', stop?.finished ? [finishedLine(stop), '. '] : null, 'Lo que contestaron la primera vez. Sin nombres.'), ...pick(stop ? [stop] : data.stops).map((each) => StopDetail(each, !!stop))],
      actions: one ? [Button({ label: 'Mandar un refuerzo', icon: 'anadir', dataset: { act: 'refuerzo' }, onClick: () => { m.close(); openSend(one, 'reinforce'); } })] : null });
    m.body.setAttribute('tabindex', '0');
  }

  function paintLeft() {
    const one = data.assignment, more = data.more ?? [];
    if (!one.started) {
      mount(left, EmptyState({ guide: 'lumi', kind: 'resultados', size: 150, title: 'Todavía no los ha abierto nadie.', text: one.dueDay < today() ? `Eran para ${dayName(one.dueDay)}.` : 'Aquí verás qué repasar en clase cuando los vayan haciendo.' }), Folded());
      return;
    }
    mount(left, Phrase(data.says), h('div.dp-paradas', { class: `son-${data.stops.length}` }, data.stops.map(Stop)),
      h('div.dp-tambien', more.length ? h('div', h('b', 'También:'), h('ul', more.map((each) => h('li', h('span', bold(dot(each.text))), withWho(each) ? WhoBox(each) : null, each.action === 'reinforce' ? h('button.dp-enlace', { type: 'button', dataset: { act: 'refuerzo-de' }, 'on:click': () => openSend(each, 'reinforce') }, 'Mandar un refuerzo') : null)))) : null,
        h('button.dp-enlace', { type: 'button', dataset: { act: 'todo' }, 'on:click': () => openStops(null) }, 'Verlo todo')), Folded());
  }

  /* ───────── la lista ───────── */
  const Folded = () => (listOpen ? null : h('button.dp-plegada', { type: 'button', dataset: { act: 'ver-lista' }, aria: { expanded: 'false' }, 'on:click': openList }, icon('ojo-off', { size: 40 }), h('span', h('b', 'Ver la lista'), h('small', 'Lleva nombres: ábrela sin el proyector.')), glyph('next')));
  async function needPeople() {
    if (people) return true;
    try { ({ people, who } = await ctx.api.get(`${url}/people`, { signal: ctx.signal })); return true; } catch (e) { actionFailed(ctx, e); return false; }
  }
  /** Tras cambiar algo: los contadores de arriba y, si están pedidos, los de cada persona. */
  async function reloadPeople() { if (people) { ({ people, who } = await ctx.api.get(`${url}/people`, { signal: ctx.signal })); if (listOpen) paintList(); } }
  async function openList() {
    if (!await needPeople()) return;
    listOpen = true;
    cols.classList.add('es-abierta'); right.hidden = false;
    paintLeft(); paintList();
    right.querySelector('h2').focus({ preventScroll: true });
    if (right.getBoundingClientRect().top > window.innerHeight * 0.6) right.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function closeList() { listOpen = false; cols.classList.remove('es-abierta'); right.hidden = true; right.replaceChildren(); paintLeft(); left.querySelector('[data-act="ver-lista"]')?.focus({ preventScroll: true }); }

  const isMissing = (one) => one.status !== 'done' && !one.excused;
  function Person(one) {
    const done = one.status === 'done', more = [one.fast ? 'muy deprisa' : null, one.late ? 'fuera de plazo' : null, data.assignment.tailored && done ? countsText(one) : null, one.best?.times > 1 && one.first && one.best.right > one.first.right ? `luego, ${one.best.right} de ${one.best.total}` : null, one.fixed ? `arregló ${one.fixed[0]} de ${one.fixed[1]}` : null, one.extended && !done ? `hasta ${dayName(one.dueDay)}` : null].filter(Boolean);
    const mini = (label, name, act, onClick, on = false) => h('button.dp-bien', { type: 'button', class: { 'es-on': on }, dataset: { act, k: `boton-${one.userId}` }, aria: { label: `${label}: ${one.alias}` }, 'on:click': onClick }, icon(name, { size: 20 }), h('span', label));
    const open = () => openPerson(one.userId);
    return h('li', { dataset: { id: one.userId } }, Face(one.avatar), h('span.dp-fila__n', h('b', nombrePartido(one.alias)), more.length ? h('small', more.join(' · ')) : null),
      h('span.dp-fila__p', one.excused ? 'No hace falta' : done && one.first ? [h('b', String(one.first.right)), ` de ${one.first.total}`] : one.status === 'half' ? 'A medias' : 'Aún no'),
      one.excused ? mini('Que los haga', 'volver', 'que-los-haga', () => patch(one, { excused: false }, `${one.alias} los tiene otra vez.`)) : done && one.fast ? mini('Otra vez', 'recargar', 'otra-vez', () => again(one))
        : done ? mini(one.feedback ? 'Dicho' : '¡Bien!', 'estrella', 'bien', () => (one.feedback ? open() : tell([one.userId], SEALS[0], `Le has dicho «${SEALS[0]}» a ${one.alias}.`).catch((e) => actionFailed(ctx, e))), !!one.feedback) : mini('Más días', 'calendario', 'mas-dias', open),
      h('button.dp-puntos', { type: 'button', dataset: { act: 'persona', k: `puntos-${one.userId}` }, aria: { label: `Más cosas de ${one.alias}` }, 'on:click': open }, h('i'), h('i'), h('i')));
  }
  function paintList() {
    const shown = filter === 'faltan' ? people.filter(isMissing) : people, key = right.contains(document.activeElement) ? document.activeElement.dataset.k : null, top = right.querySelector('ul')?.scrollTop ?? 0;
    mount(right, h('div.dp-alus__cab', h('h2', { tabindex: '-1' }, 'A la primera'), Segmented({ size: 'sm', label: 'A quién ver', value: filter, options: [{ value: 'todos', label: 'Todos' }, { value: 'faltan', label: 'Los que faltan' }], onChange: (value) => { filter = value; paintList(); } }),
      h('button.dp-enlace', { type: 'button', dataset: { act: 'ocultar-lista' }, 'on:click': closeList }, 'Ocultar la lista')),
    shown.length ? h('ul', { aria: { label: 'La clase, por orden alfabético' } }, shown.map(Person)) : h('p.dp-pista.es-vacia', filter === 'faltan' ? 'No falta nadie.' : 'Estos deberes no los tiene nadie de la clase.'));
    if (right.querySelector('ul')) right.querySelector('ul').scrollTop = top;
    if (key) right.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  /* ───────── una persona ───────── */
  async function patch(one, body, done) {
    try { put((await ctx.api.patch(`${url}/people/${one.userId}`, body)).person); toast.success(done, { id: 'dp-persona' }); refresh(true); return true; } catch (e) { actionFailed(ctx, e); return false; }
  }
  function put(person) { people = people.map((one) => (one.userId === person.userId ? person : one)); if (listOpen) paintList(); }
  async function again(one) {
    if (!await confirmDialog({ title: `¿Que ${one.alias} los haga otra vez?`, message: 'Se borra lo que sacó y empieza de cero. Lo que ganó es suyo.', confirmLabel: 'Que los haga otra vez', cancelLabel: 'Dejarlo' })) return false;
    try { put((await ctx.api.post(`${url}/people/${one.userId}/again`)).person); toast.success(`${one.alias} los tiene otra vez, desde el principio.`, { id: 'dp-persona' }); refresh(true); return true; } catch (e) { actionFailed(ctx, e); return false; }
  }
  function stopText(stop, own) {
    if (own.status === 'todo') return 'Sin empezar';
    if (own.status === 'half') return 'A medias';
    if (stop.kind === 'crossword') return `${say(own.stars ?? 0, 'estrella', 'estrellas')} · ${say(own.helps ?? 0, 'ayuda', 'ayudas')}`;
    return `${own.right} de ${own.total}`;
  }
  function openPerson(userId) {
    const one = nameOf(userId), started = one.status !== 'todo', m = SideSheet({ title: one.alias, class: 'dp-persona', content: [] });
    const go = async (work) => { if (await work) m.close(); };
    function first() {
      m.setTitle(one.alias);
      m.setContent(
        h('div.dp-quien', Face(one.avatar), h('p', h('b', one.excused ? 'No hace falta que los haga' : STATES[one.status]), data.assignment.title)),
        started ? h('ul.dp-suyo', data.assignment.stops.map((stop) => h('li', h('span', stop.label), h('b', stopText(stop, one.stops[stop.id]))))) : '',
        one.blind ? h('p.dp-pista', `Contestó ${one.blind[0]} de ${one.blind[1]} sin tiempo de leerlas.`) : '',
        one.feedback ? h('p.dp-pista', 'Le has dicho: ', h('b', `«${one.feedback}»`), one.feedbackSeen ? ' Ya lo ha leído.' : '') : '',
        one.status === 'done' || one.excused ? '' : Section([icon('calendario', { size: 22 }), 'Más días'], dayChoices({ from: one.dueDay, onPick: (day) => go(patch(one, { dueDay: day }, `${one.alias} tiene hasta ${dayName(day)}.`)) }), h('p.dp-pista', 'Le vale lo mismo que a los demás.', one.extended ? [' ', h('button.dp-enlace', { type: 'button', dataset: { act: 'quitar-dias' }, 'on:click': () => go(patch(one, { dueDay: null }, `${one.alias} tiene la fecha de los demás.`)) }, 'Dejarle la de los demás')] : null)),
        Rows([
          one.excused ? { icon: 'volver', label: 'Que los haga', sub: 'Vuelven a salirle', act: 'que-los-haga', onClick: () => go(patch(one, { excused: false }, `${one.alias} los tiene otra vez.`)) }
            : { icon: 'amigos', label: 'No hace falta que los haga', sub: 'Dejan de salirle y no le cuentan. Se puede deshacer.', act: 'no-hace-falta', onClick: () => go(patch(one, { excused: true }, `${one.alias} ya no los tiene. No se le dice nada.`)) },
          started && !one.excused ? { icon: 'recargar', label: 'Que los haga otra vez', sub: 'Si contestó otra persona o fue sin leer. Lo de antes no cuenta.', act: 'otra-vez', onClick: () => go(again(one)) } : null,
          one.excused ? null : { icon: 'editar', label: 'Escribirle', sub: started ? 'Un sello o lo que quieras' : `«${COURAGE}» o lo que quieras`, act: 'escribir', onClick: write },
          { icon: 'perfil', label: 'Su ficha', sub: 'Cómo le va, y el informe para la familia', act: 'ficha', onClick: () => { m.close(); ctx.navigate(`${classUrl}/alumno/${userId}`); } }]),
        h('p.dp-pista', `${one.alias} solo verá lo suyo. A nadie más se le dice.`));
      m.setActions(null);
    }
    function write() {
      const send = (text) => tell([userId], text, text ? `Le has dicho «${text}» a ${one.alias}.` : 'Quitado.').then(() => m.close());
      const field = TextField({ label: 'O escríbeselo', value: one.feedback && !SEALS.includes(one.feedback) && one.feedback !== COURAGE ? one.feedback : '', maxLength: ASSIGNMENTS.feedbackMax, icon: 'editar', onEnter: () => ok.press() });
      const ok = Button({ label: 'Decírselo', icon: 'check', block: true, dataset: { act: 'decir' }, onClick: async () => { const text = field.value.trim(); if (!text) { field.setError('Escribe algo o toca un sello.'); field.focus(); return; } try { await send(text); } catch (e) { field.setError(ctx.api.messageOf(e)); field.focus(); } } });
      const seals = one.status === 'done' ? SEALS : one.status === 'half' ? [COURAGE, ...SEALS.slice(1, 2), ...SEALS.slice(3)] : [COURAGE, SEALS[4]];
      m.setTitle(`Escribir a ${one.alias}`);
      m.setContent(h('div.dp-sellos', seals.map((text) => h('button', { type: 'button', aria: { pressed: String(one.feedback === text) }, dataset: { act: 'sello' }, 'on:click': () => send(text).catch((e) => actionFailed(ctx, e)) }, text))), field,
        one.feedback ? h('button.dp-enlace', { type: 'button', dataset: { act: 'quitar-dicho' }, 'on:click': () => send('').catch((e) => actionFailed(ctx, e)) }, 'Quitar lo que le habías dicho') : '');
      m.setActions([ok, Button({ label: 'Volver', variant: 'ghost', block: true, onClick: first })]);
      m.body.querySelector('button').focus({ preventScroll: true });
    }
    first();
  }

  /* ───────── carga ───────── */
  function paint() { paintHeader(); paintLeft(); }
  /** Con la pantalla abierta mientras los hacen, se pone al día sola, sin mover el foco. */
  async function refresh(now = false) {
    if (!data || document.hidden || (!now && document.querySelector('.modal'))) return;
    const fresh = await ctx.api.get(url, { signal: ctx.signal, retries: 0 }).catch(() => null), json = JSON.stringify(fresh);
    if (!fresh || json === painted) return;
    const { k, act } = el.contains(document.activeElement) ? document.activeElement.dataset : {};
    painted = json; data = fresh;
    if (people) await reloadPeople().catch(() => {});
    paint();
    if (k || act) el.querySelector(k ? `[data-k="${CSS.escape(k)}"]` : `[data-act="${act}"]`)?.focus({ preventScroll: true });
  }
  async function load() {
    try {
      data = await ctx.api.get(url, { signal: ctx.signal }); painted = JSON.stringify(data);
      paint();
      fx.stagger([...left.children], { step: 60 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      mount(left, failBox(ctx, e, () => { mount(left, Skeleton({ variant: 'card', height: '16rem' })); return load(); }, { gone: 'Estos deberes ya no están' }));
    }
  }
  load();
  ctx.interval(refresh, WATCH_MS);
  ctx.on(document, 'visibilitychange', () => refresh());
  ctx.keys({ Escape: () => (listOpen ? closeList() : ctx.back(classUrl)) });
  return { el };
}

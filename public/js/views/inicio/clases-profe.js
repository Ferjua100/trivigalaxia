// TriviGalaxia — INICIO · accesos del profe: «Mis clases» (docs/CLASES.md §5) y «Panel del profe» (docs/CONTROL.md §5).
// Mismo sitio y aspecto que la tarjeta «Deberes» del alumno (./deberes.js), que con una cuenta de profe no sale.
//
//   const profe = TeacherStrip(ctx);
//   main.append(profe.el);  profe.load();  profe.paint();       // load: GET /groups y /assignments/start · paint: con lo apagado de /api/me
// Si hay preguntas avisadas por mirar (docs/AVISOS.md §8), «Panel del profe» lleva su número.
//
// Con clase y alumnos, delante va el botón amarillo «Mandar deberes» (docs/DEBERES.md §14.1): a la última clase usada. Con él van «Sigue donde lo
// dejaste: Lengua», si quedó algo sin mandar, y una línea en ámbar si unos que se mandan solos están parados.

import { h, mount, plural, useCss } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { icon } from '/js/art/index.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { Badge } from '/js/ui/status.js';
import { porRevisar, sumarAvisos } from '../mis-clases/avisos.js';

/** «3 clases · 30 alumnos · 2 deberes abiertos» */
function summary(groups, alerts) {
  if (alerts.n || alerts.waiting) return porRevisar(alerts);             // una queja, alguien que pide ayuda o que espera el visto bueno: va por delante
  if (!groups.length) return 'Crea tu clase, manda deberes y mira cómo van';
  const sum = (key) => groups.reduce((n, g) => n + g[key], 0);
  const open = sum('homeworkOpen') + groups.reduce((n, g) => n + (g.assignmentsOpen ?? 0), 0);
  return [plural(groups.length, 'clase', 'clases'), plural(sum('memberCount'), 'alumno', 'alumnos'), open ? `${open} deberes abiertos` : null].filter(Boolean).join(' · ');
}

const reported = () => Number(store.get('meta')?.notices?.questionReports) || 0;
/** Qué hay apagado en el juego, en una línea corta: «Apagado: 3 planetas», «5 cosas apagadas», o que está todo encendido. */
function offSummary() {
  const c = store.get('meta')?.control;
  if (!c) return 'Elige qué se usa en el juego';
  const parts = [[c.packsOff, 'planeta', 'planetas'], [c.modesOff, 'modo', 'modos'], [c.difficultiesOff, 'dificultad', 'dificultades']]
    .filter(([list]) => list?.length);
  if (!parts.length) return 'Todo está encendido';
  if (parts.length > 1) return `${parts.reduce((n, [list]) => n + list.length, 0)} cosas apagadas`;      // todas juntas no caben
  const [[list, one, many]] = parts;
  return `Apagado: ${plural(list.length, one, many)}`;
}

function tile(id, iconName, title, href, sub, badge = null) {
  return h('a.inicio-hw', { href, 'data-focus-key': `inicio-${id}`, 'on:click': () => sfx.play('click') },
    h('span.inicio-hw__icon', { aria: { hidden: 'true' } }, icon(iconName, { size: null })),
    h('span.inicio-hw__text', h('strong', title), sub), badge, h('span.inicio-hw__go', { aria: { hidden: 'true' } }, glyph('next')));
}

/** El botón de mandar, con la clase puesta; debajo, lo que quedó a medias y lo que está parado. */
function sendBox({ group, draft }, stuck) {
  const url = `#/mis-clases/${group.id}/deberes/nuevo`, go = () => sfx.play('click');
  return [
    h('a.inicio-manda', { href: url, dataset: { act: 'mandar-deberes', focusKey: 'inicio-mandar' }, 'on:click': go }, h('span.inicio-manda__icon', { aria: { hidden: 'true' } }, icon('misiones', { size: null })), h('span', h('strong', 'Mandar deberes'), h('small', `A ${group.name}`))),
    draft ? h('a.inicio-sigue', { href: `${url}?borrador=${draft.id}`, dataset: { act: 'seguir' }, 'on:click': go }, 'Sigue donde lo dejaste: ', h('b', draft.title || 'sin título')) : null,
    stuck ? h('p.inicio-parado', { role: 'status' }, h('span', stuck.problem?.text), h('a', { href: `#/mis-clases/${stuck.recipe.groupIds[0] ?? group.id}/deberes/nuevo?programado=${stuck.id}`, dataset: { act: 'arreglar' }, 'on:click': go }, 'Arreglar')) : null,
  ];
}

/** Un dibujo avisado, desde cualquier clase: lleva a esa ventana, con el más nuevo. Sin nombres ni palabra: el inicio puede estar en la pizarra. */
function drawnBox({ total, group }) {
  return [h('span', `Han avisado de ${plural(total, 'dibujo', 'dibujos')} del Pictionary · ${group.name}`),
    h('a', { href: `#/mis-clases/${group.id}/dibuja?avisos=1`, dataset: { act: 'dibujos-avisados', focusKey: 'inicio-dibujos' }, 'on:click': () => sfx.play('click') }, total === 1 ? 'Verlo' : 'Verlos')];
}

export function TeacherStrip(ctx) {
  const visible = !!ctx.session.me?.isTeacher;
  const classes = h('span', 'Tus grupos, sus deberes y cómo van');
  const panel = h('span'), badge = Badge({ count: 0 });
  const drawn = h('p.inicio-parado.inicio-dibujos', { role: 'status', hidden: true });
  let told = '';
  function paint() {
    const n = reported(), draws = store.get('meta')?.notices?.drawReports ?? null, key = JSON.stringify(draws);
    badge.set(n); panel.textContent = n ? plural(n, 'pregunta por mirar', 'preguntas por mirar') : offSummary();
    if (key === told) return;                                              // sin cambios no se toca: podría tener el foco
    told = key; drawn.hidden = !draws;
    if (draws) { useCss('/css/views/mandar.css'); mount(drawn, drawnBox(draws)); }
  }
  paint();
  const send = h('div.inicio-profe__manda', { hidden: true });
  const el = h('nav.inicio-profe', { hidden: !visible, aria: { label: 'Para el profe' } }, drawn, send,
    tile('mis-clases', 'clase', 'Mis clases', '#/mis-clases', classes),
    tile('panel', 'ajustes', 'Panel del profe', '#/panel', panel, badge));
  async function load() {
    if (!visible) return;
    const { groups, messageAlerts = {} } = await ctx.api.get('/groups', { signal: ctx.signal });
    classes.textContent = summary(groups, sumarAvisos(Object.values(messageAlerts)));
    if (!groups.some((g) => g.memberCount)) { send.hidden = true; return; }
    const [start, plans] = await Promise.allSettled([ctx.api.get('/assignments/start', { signal: ctx.signal }), ctx.api.get('/assignments/plans', { signal: ctx.signal })]);
    if (start.status !== 'fulfilled') return;                              // sin saber la clase no hay botón: queda «Mis clases»
    await useCss('/css/views/mandar.css');
    mount(send, sendBox(start.value, (plans.value?.plans ?? []).find((p) => p.kind === 'schedule' && p.state === 'stuck')));
    send.hidden = false;
  }
  return { el, load, visible, paint };
}

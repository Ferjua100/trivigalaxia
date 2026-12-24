// TriviGalaxia — INICIO · accesos del profe: «Mis clases» (docs/CLASES.md §5) y «Panel del profe» (docs/CONTROL.md §5).
// Mismo sitio y aspecto que la tarjeta «Deberes» del alumno (./deberes.js), que con una cuenta de profe no sale.
//
//   const profe = TeacherStrip(ctx);
//   main.append(profe.el);  profe.load();  profe.paint();       // load: GET /groups · paint: con lo apagado de /api/me

import { h, plural } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { icon } from '/js/art/index.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { porRevisar, sumarAvisos } from '../mis-clases/avisos.js';

/** «3 clases · 30 alumnos · 2 deberes abiertos» */
function summary(groups, alerts) {
  if (alerts.n || alerts.waiting) return porRevisar(alerts);             // una queja, alguien que pide ayuda o que espera el visto bueno: va por delante
  if (!groups.length) return 'Crea tu clase, manda deberes y mira cómo van';
  const sum = (key) => groups.reduce((n, g) => n + g[key], 0);
  const open = sum('homeworkOpen');
  return [plural(groups.length, 'clase', 'clases'), plural(sum('memberCount'), 'alumno', 'alumnos'), open ? `${open} deberes abiertos` : null].filter(Boolean).join(' · ');
}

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

function tile(id, iconName, title, href, sub) {
  return h('a.inicio-hw', { href, 'data-focus-key': `inicio-${id}`, 'on:click': () => sfx.play('click') },
    h('span.inicio-hw__icon', { aria: { hidden: 'true' } }, icon(iconName, { size: null })),
    h('span.inicio-hw__text', h('strong', title), sub), h('span.inicio-hw__go', { aria: { hidden: 'true' } }, glyph('next')));
}

export function TeacherStrip(ctx) {
  const visible = !!ctx.session.me?.isTeacher;
  const classes = h('span', 'Tus grupos, sus deberes y cómo van');
  const panel = h('span', offSummary());
  const el = h('nav.inicio-profe', { hidden: !visible, aria: { label: 'Para el profe' } },
    tile('mis-clases', 'clase', 'Mis clases', '#/mis-clases', classes),
    tile('panel', 'ajustes', 'Panel del profe', '#/panel', panel));
  async function load() {
    if (!visible) return;
    const { groups, messageAlerts = {} } = await ctx.api.get('/groups', { signal: ctx.signal });
    classes.textContent = summary(groups, sumarAvisos(Object.values(messageAlerts)));
  }
  return { el, load, visible, paint() { panel.textContent = offSummary(); } };
}

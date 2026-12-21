// TriviGalaxia — INICIO · tarjeta «Mis clases» del profe (docs/CLASES.md §5). Mismo sitio y aspecto que la tarjeta
// «Deberes» del alumno (./deberes.js), que con una cuenta de profe no sale.
//
//   const clases = TeacherClassesStrip(ctx);
//   main.append(clases.el);  clases.load();                          // load: GET /groups

import { h, plural } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';

/** «3 clases · 30 alumnos · 2 deberes abiertos» */
function summary(groups) {
  if (!groups.length) return 'Crea tu clase, manda deberes y mira cómo van';
  const sum = (key) => groups.reduce((n, g) => n + g[key], 0);
  const open = sum('homeworkOpen');
  return [plural(groups.length, 'clase', 'clases'), plural(sum('memberCount'), 'alumno', 'alumnos'), open ? `${open} deberes abiertos` : null].filter(Boolean).join(' · ');
}

export function TeacherClassesStrip(ctx) {
  const visible = !!ctx.session.me?.isTeacher;
  const sub = h('span', 'Tus grupos, sus deberes y cómo van');
  const el = h('a.inicio-hw', { href: '#/mis-clases', hidden: !visible, 'data-focus-key': 'inicio-mis-clases', 'on:click': () => sfx.play('click') },
    h('span.inicio-hw__icon', { aria: { hidden: 'true' } }, icon('clase', { size: null })),
    h('span.inicio-hw__text', h('strong', 'Mis clases'), sub), h('span.inicio-hw__go', { aria: { hidden: 'true' } }, glyph('next')));
  async function load() {
    if (visible) sub.textContent = summary((await ctx.api.get('/groups', { signal: ctx.signal })).groups);
  }
  return { el, load, visible };
}

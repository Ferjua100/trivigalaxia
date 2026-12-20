// TriviGalaxia — GRÁFICOS SENCILLOS de la zona de adultos (HTML/CSS + SVG del sistema, sin bibliotecas).
//
//   DayColumns({ days: [{ day: '2026-12-20', value: 12, label?: '12' }], caption, unit, today })  → columnas de 14 días
//     .setData(days)  repinta (con animación de crecimiento)
//   HBars({ items: [{ art, name, value: 0..100, text: '82 %', sub: '45 respuestas', tone: 'ok'|'warn'|'info', tag }], caption })
//   Ring({ value: 0..100, label: 'aciertos', size: '7rem' })  → anillo con el % en el centro
//
// Todos escriben el valor junto a la marca y llevan una tabla oculta para lectores de pantalla (la parte visual va aria-hidden).

import { h, s, animate, fmtNumber } from '/js/core/dom.js';

const WEEKDAY = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const WEEKDAY_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** '2026-12-20' → { wd: 'D', n: 20, long: 'domingo 20' } (sin depender de la zona horaria del dispositivo). */
export function dayLabel(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const wd = date.getUTCDay();
  return { wd: WEEKDAY[wd], n: d, long: `${WEEKDAY_LONG[wd]} ${d}` };
}

function srTable(caption, head, rows) {
  // la tabla va DENTRO de un div.sr-only: una <table> no respeta el ancho de 1px y desbordaría en móvil
  return h('div.sr-only', h('table', h('caption', caption),
    h('thead', h('tr', head.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', rows.map((r) => h('tr', h('th', { scope: 'row' }, r[0]), r.slice(1).map((c) => h('td', c)))))));
}

/** Columnas de los últimos días. */
export function DayColumns(o = {}) {
  const grid = h('div.adultos-cols__grid', { aria: { hidden: 'true' } });
  const sr = h('div');
  const el = h('figure.adultos-cols', grid, sr);
  el.setData = (days = [], { animateIn = true } = {}) => {
    const max = Math.max(1, ...days.map((d) => d.value || 0));
    const cols = days.map((d) => {
      const lab = dayLabel(d.day);
      const ratio = (d.value || 0) / max;
      const bar = h('span.adultos-cols__bar', { style: { '--h': ratio.toFixed(3) } });
      const isToday = d.day === o.today;
      return h('div', { class: ['adultos-cols__col', { 'is-today': isToday, 'is-zero': !d.value }] },
        h('span.adultos-cols__val.t-num', d.value ? (d.label ?? fmtNumber(d.value)) : ''),
        h('span.adultos-cols__track', bar),
        h('span.adultos-cols__day', h('b', lab.wd), h('span.t-num', String(lab.n))));
    });
    grid.replaceChildren(...cols);
    sr.replaceChildren(srTable(o.caption ?? 'Últimos días', ['Día', o.unit ?? 'Valor'], days.map((d) => [dayLabel(d.day).long, d.value ? (d.label ?? fmtNumber(d.value)) : '0'])));
    if (animateIn) {
      cols.forEach((c, i) => animate(c.querySelector('.adultos-cols__bar'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 520, delay: 30 * i, easing: 'out' }));
    }
    return el;
  };
  el.setData(o.days ?? [], { animateIn: o.animateIn !== false });
  return el;
}

/** Barras horizontales con porcentaje. */
export function HBars(o = {}) {
  const items = o.items ?? [];
  const list = h('ul.adultos-hbars', { aria: { hidden: 'true' } }, items.map((it) => {
    const fill = h('span.adultos-hbars__fill', { class: it.tone ? `is-${it.tone}` : null, style: { '--w': (Math.max(0, Math.min(100, it.value ?? 0)) / 100).toFixed(3) } });
    return h('li.adultos-hbars__row',
      it.art ? h('span.adultos-hbars__art', it.art) : null,
      h('span.adultos-hbars__name', h('span.adultos-hbars__label', it.name), it.tag ?? null, it.sub ? h('span.adultos-hbars__sub', it.sub) : null),
      h('span.adultos-hbars__track', fill),
      h('span.adultos-hbars__val.t-num', it.text ?? `${fmtNumber(it.value ?? 0)}\u00a0%`));
  }));
  const el = h('figure.adultos-hbars-fig', list,
    srTable(o.caption ?? 'Datos', o.head ?? ['Nombre', 'Valor', 'Detalle'], items.map((it) => [it.name, it.text ?? `${it.value} %`, it.sub ?? ''])));
  requestAnimationFrame(() => {
    list.querySelectorAll('.adultos-hbars__fill').forEach((f, i) => animate(f, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 600, delay: 40 * i, easing: 'out' }));
  });
  return el;
}

/** Anillo de porcentaje (SVG). */
export function Ring(o = {}) {
  const v = Math.max(0, Math.min(100, o.value ?? 0));
  const r = 42, c = 2 * Math.PI * r;
  const arc = s('circle', { cx: 50, cy: 50, r, fill: 'none', class: 'adultos-ring__arc', 'stroke-dasharray': `${c}`, 'stroke-dashoffset': `${c * (1 - v / 100)}`, transform: 'rotate(-90 50 50)' });
  const svg = s('svg', { viewBox: '0 0 100 100', attrs: { 'aria-hidden': 'true' } },
    s('circle', { cx: 50, cy: 50, r, fill: 'none', class: 'adultos-ring__track' }), arc);
  const num = h('span.adultos-ring__num.t-num', `${fmtNumber(Math.round(v))}\u00a0%`);
  const el = h('div.adultos-ring', { role: 'img', aria: { label: `${Math.round(v)} % ${o.label ?? ''}`.trim() }, style: { '--size': o.size ?? '7rem', '--ring': o.color ?? 'var(--ok)' } },
    svg, h('span.adultos-ring__center', { aria: { hidden: 'true' } }, num, o.label ? h('span.adultos-ring__label', o.label) : null));
  el.num = num;
  return el;
}

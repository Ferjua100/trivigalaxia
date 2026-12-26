// TriviGalaxia — MANDAR DEBERES · qué cuentas (docs/DEBERES.md §4.3): lo de su curso, o las operaciones que se elijan.
//
//   openCalc(M, i)      cambia la parada `i`; al cerrar la hoja queda puesto

import { h, mount } from '/js/core/dom.js';
import { Switch } from '/js/ui/index.js';
import { CALC_OPS } from '/shared/assignments.js';
import { Field, Pill, Sheet, keepFocus } from './comun.js';
import { OP_NAMES, again, calcText, gradeName, replaceTask } from './estado.js';

const TABLES = [2, 3, 4, 5, 6, 7, 8, 9];                         // las de shared/clasicos/calculo.js
/** En 1.º no hay tablas ni divisiones, ni «Solo llevando». */
export const opsFor = (grade) => CALC_OPS.filter((op) => grade > 1 || (op !== 'tablas' && op !== 'division'));

export function openCalc(M, i) {
  const { S, ctx } = M, { grade } = M, before = S.recipe.tasks[i], host = h('div.mnd-temas');
  let task = before;
  const change = (patch) => { task = again(task, patch); ctx.sfx.play('select'); keepFocus(host, paint); };
  const toggle = (list, one) => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);
  function paint() {
    const sums = task.ops.some((op) => op === 'suma' || op === 'resta');
    mount(host,
      Field('cerebro', 'Qué cuentas', h('div.mnd-chapas', Pill({ label: `Lo de ${gradeName(grade)}`, on: !task.ops.length, k: 'op-todo', onClick: () => change({ ops: [], tables: [], carry: false }) }),
        opsFor(grade).map((op) => Pill({ label: OP_NAMES[op], on: task.ops.includes(op), k: `op-${op}`, dataset: { act: `op-${op}` }, onClick: () => { const ops = CALC_OPS.filter((one) => toggle(task.ops, op).includes(one)); change({ ops, tables: ops.includes('tablas') ? task.tables : [], carry: ops.some((one) => one === 'suma' || one === 'resta') && task.carry }); } })))),
      task.ops.includes('tablas') ? Field(null, 'Qué tablas', h('div.mnd-tablas', TABLES.map((n) => Pill({ label: String(n), on: task.tables.includes(n), k: `tabla-${n}`, dataset: { act: `tabla-${n}` }, onClick: () => change({ tables: toggle(task.tables, n).sort((a, b) => a - b) }) }))), task.tables.length ? null : h('p.mnd-pista', 'Sin elegir ninguna, salen todas.')) : null,
      sums && grade > 1 ? Switch({ checked: task.carry, label: 'Solo llevando', sub: 'Todas las sumas y restas, de las que llevan.', onChange: (on) => { task = again(task, { carry: on }); say(); } }) : null,
      line);
    say();
  }
  const line = h('p.mnd-pista', { aria: { live: 'polite' } });
  const say = () => { line.textContent = `${calcText(task, grade)} · ${task.count} cuentas, sin reloj.`; };
  paint();
  Sheet({ title: 'Cálculo', content: host, onClose: () => { if (task !== before && S.recipe.tasks[i]?.kind === 'calc') M.set(replaceTask(S.recipe, i, { ...task, count: S.recipe.tasks[i].count })); } });
}

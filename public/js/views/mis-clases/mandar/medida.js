// TriviGalaxia — MANDAR DEBERES · «A medida» y «Quién lleva qué» (docs/DEBERES.md §3 y §14.3).
//
//   TailorBox(M) → { el, refresh() }      el interruptor, con cuántos llevan más fáciles o más difíciles
//   openWho(M)                            la lista de la clase, SIEMPRE por orden alfabético
//
// Solo se dice «más fáciles», «como su curso» y «más difíciles». Nada de esto lo ve nadie más que quien manda.

import { h, mount } from '/js/core/dom.js';
import { Button, IconButton, Skeleton, Switch } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Bottom, Face, Sheet, SubScreen, TextButton, keepFocus } from './comun.js';
import { SIDES, countWords, sidesText, taskName } from './estado.js';
import { QuestionText } from './ver.js';

const KEY = 'tg-deberes-a-medida';                                            // ya se le ha ofrecido una vez, a esta persona
const offered = (ctx) => { try { return localStorage.getItem(`${KEY}:${ctx.session?.user?.id ?? ''}`) === '1'; } catch { return true; } };
const forget = (ctx) => { try { localStorage.setItem(`${KEY}:${ctx.session?.user?.id ?? ''}`, '1'); } catch { /* sin sitio donde apuntarlo */ } };

export function TailorBox(M) {
  const { S, ctx } = M;
  const toggle = Switch({ checked: false, label: 'A medida', sub: ' ', onChange: (on) => set(on) });
  toggle.dataset.act = 'medida';
  const offer = h('div.mnd-prueba-medida', { hidden: true }, h('p', '¿Pruebas «A medida»? Cada cual recibe lo que le viene bien. No se nota.'),
    h('span', h('button', { type: 'button', dataset: { act: 'encender' }, 'on:click': () => { set(true); toggle.focus({ preventScroll: true }); } }, 'Encender'), h('button', { type: 'button', 'on:click': () => { forget(ctx); M.refresh(); toggle.focus({ preventScroll: true }); } }, 'Ahora no')));
  const who = TextButton('Ver quién lleva qué', () => openWho(M), { dataset: { k: 'quien-lleva', act: 'quien-lleva' } });
  const el = h('div.mnd-medida', icon('cerebro', { size: 34 }), toggle, who, offer);
  // Con «a medida» la dificultad a mano se olvida: la pone el juego (§6).
  const set = (on) => { forget(ctx); M.set({ ...S.recipe, tailored: on, tasks: S.recipe.tasks.map((task) => ({ ...task, ...('difficulty' in task && { difficulty: null }), ...('pool' in task && { pool: null }) })) }); };
  return {
    el,
    refresh() {
      const { recipe, people, stale } = S, on = recipe.tailored, n = recipe.tasks.length;
      if (toggle.checked !== on) toggle.setChecked(on);
      el.classList.toggle('es-on', on);
      el.hidden = (!!S.editing && !!S.editing.item.started) || (n > 0 && recipe.tasks.every((task) => task.kind === 'mistakes'));       // «Sus fallos» ya son de cada cual
      toggle.querySelector('.switch__sub').textContent = on && people?.length ? sidesText(people) : on && n && (stale || !S.failed) ? 'Mirando lo que sabe cada cual…' : 'Cada cual, preguntas de su nivel. Solo lo sabes tú.';
      who.hidden = !on || !n || (!people?.length && !stale);
      offer.hidden = on || !n || offered(ctx) || !!S.editing || !S.touched;
    },
  };
}

export function openWho(M) {
  const { S, ctx } = M, list = h('div');
  let asking = null;                                                          // a quién se le acaba de cambiar: { userId }
  const task = () => S.recipe.tasks.find((one) => one.kind === 'questions') ?? S.recipe.tasks[0], n = S.recipe.tasks.reduce((sum, one) => sum + (one.count ?? 0), 0);
  // Lo que se lee de cada persona es de la asignatura entera, no del contenido elegido; y lo repartido, solo las preguntas (las cuentas van aparte)
  const topic = taskName(task(), S.start), subject = taskName({ ...task(), concept: null }, S.start), asked = S.recipe.tasks.filter((one) => one.kind === 'questions' || one.kind === 'mistakes').reduce((sum, one) => sum + (one.count ?? 0), 0);
  // El ajuste de esta vez se suma al que ya tenga guardado esa persona (§3.2); cada uno, de −1 a +1.
  const shiftOf = (one) => S.recipe.people[one.userId]?.shift ?? 0;
  const put = (one, shift) => { const { [one.userId]: _old, ...others } = S.recipe.people; M.set({ ...S.recipe, people: shift ? { ...others, [one.userId]: { shift } } : others }, { preview: false }); };
  async function look() { list.classList.add('es-pensando'); try { await M.preview(); } catch (e) { M.failed(e); } list.classList.remove('es-pensando'); paint(); }
  async function move(one, by) {
    const next = shiftOf(one) + by;
    if (Math.abs(next) > 1) { ctx.sfx.play('error'); return; }
    ctx.sfx.play('select'); asking = next && Math.abs((one.shift ?? 0) + next) <= 1 ? { userId: one.userId } : null;
    put(one, next); await look();
  }
  /** Se guarda para las próximas veces y deja de ser «de esta vez»: si no, se sumaría dos veces. */
  async function always(one) {
    try {
      await ctx.api.put('/assignments/prefs', { groupId: S.start.group.id, userId: one.userId, shift: (one.shift ?? 0) + shiftOf(one) });
      asking = null; put(one, 0); said.textContent = `Hecho. A partir de ahora, así para ${one.alias}.`; await look(); focusOn(one);
    } catch (e) { M.failed(e); }
  }
  const focusOn = (one) => list.querySelector(`[data-k="ver-${one.userId}"]`)?.focus({ preventScroll: true });
  const calcAt = () => S.recipe.tasks.findIndex((one) => one.kind === 'calc');
  function Row(one) {
    const { alias, side, counts, right, total } = one, mine = asking?.userId === one.userId, less = Math.sign(shiftOf(one)) < 0;
    const minus = IconButton({ icon: 'minus', label: `Más fáciles para ${alias}`, size: 'sm', disabled: one.noEasier || shiftOf(one) <= -1, onClick: () => move(one, -1) }), plus = IconButton({ icon: 'plus', label: `Más difíciles para ${alias}`, size: 'sm', disabled: shiftOf(one) >= 1, onClick: () => move(one, 1) });
    const eye = IconButton({ icon: icon('ojo', { size: null }), label: `Ver las de ${alias}`, size: 'sm', variant: 'ghost', onClick: () => theirs(one) });
    minus.dataset.k = `menos-${one.userId}`; plus.dataset.k = `mas-${one.userId}`; eye.dataset.k = `ver-${one.userId}`;
    return h('li', { dataset: { persona: one.userId } }, Face(one), h('div', h('b', alias, h('em', { class: `es-${side}` }, SIDES[side])), h('p', countWords(counts), h('small', total ? `${subject}: ${right} de ${total}` : 'Sin datos todavía')),
      one.noEasier ? h('p.mnd-lleva__no', `Para ${alias} no hay preguntas más fáciles de este tema. ${S.start.can.calc && calcAt() < 0 ? 'Quizá le venga mejor una parada de Cálculo.' : ''}`) : null,
      mine && shiftOf(one) ? h('div.mnd-siempre', h('p', `¿Lo dejamos así para ${alias} a partir de ahora?`), h('span', h('button', { type: 'button', dataset: { k: `siempre-${one.userId}`, act: 'siempre' }, 'on:click': () => always(one) }, `Sí, siempre un poco más ${less ? 'fácil' : 'difícil'}`), h('button', { type: 'button', dataset: { act: 'solo-esta' }, 'on:click': () => { asking = null; paint(); focusOn(one); } }, 'Solo esta vez'))) : null),
    h('span.mnd-lleva__b', minus, plus, eye));
  }
  function theirs(one) {
    const all = new Map(S.recipe.tasks.flatMap((t) => { const seen = M.seenOf(t); return [...(seen?.questions ?? []), ...(seen?.bag ?? [])]; }).map((q) => [q.id, q])), list = one.questionIds.map((id) => all.get(id)).filter(Boolean);
    Sheet({ title: `Las de ${one.alias}`, content: list.length ? h('ol.mnd-diez.son-suyas', list.map((q, i) => h('li', h('i', String(i + 1)), QuestionText(q)))) : h('p.mnd-pista', 'Se eligen al mandar.') });
  }
  const said = h('p.sr-only', { aria: { live: 'polite' } });
  function paint() {
    const people = S.people ? [...S.people].sort((a, b) => a.alias.localeCompare(b.alias, 'es')) : null;
    if (!people) { mount(list, h('ul.mnd-lleva__l', Array.from({ length: 6 }, () => h('li.es-pronto', Skeleton({ height: '3.4rem' }))))); return; }
    const unknown = people.filter((one) => !one.total).length;
    keepFocus(list, () => mount(list, unknown && unknown > people.length / 3 ? h('p.mnd-pista', `Aún sabemos poco de ${unknown}. Irá afinando solo.`) : null, h('ul.mnd-lleva__l', people.map(Row))));
  }
  const screen = SubScreen({ title: 'Quién lleva qué', subtitle: `${S.recipe.tasks.length > 1 ? 'Entre todas las paradas' : topic} · ${asked && asked !== n ? `En las ${asked} preguntas` : `${n} para cada cual`}. Solo lo ves tú.`, back: () => M.back(), class: 'mnd-lleva' },
    h('p.mnd-pista.mnd-lleva__di', icon('ayuda', { size: 24 }), h('span', 'Si te preguntan: ', h('b', '«El juego mezcla las preguntas y a cada cual le tocan las suyas.»'))), said, list,
    Bottom(Button({ label: 'Listo', icon: 'check', size: 'lg', block: true, dataset: { act: 'listo' }, onClick: () => M.back() })));
  paint(); M.open(screen);
  if (!S.people) M.preview().then(paint, (e) => { M.back(); M.failed(e); });
}

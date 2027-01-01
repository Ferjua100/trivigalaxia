// Zona del profesor › 🎉 Eventos (design/events_2/ARCHITECTURE.md §6.4): calendario de eventos del curso con un interruptor
// por evento, «Empezar ahora» durante 1, 3 o 7 días para enseñar un evento fuera de temporada y un interruptor general de
// los Desafíos online. Todo se guarda SOLO en este dispositivo (ctx.events.teacher.*).
import { abierto } from '../../../casa/juego/enlinea.js';   // [web]
import { h } from '../dom.js';
import { dayMonthText } from '../../progression/events.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* nada */ } };

/** Fila de un evento para el profe (puro): fechas, estado y edición activa. r = fila de ctx.events.teacher.list(). → { dates, state, kind, edition } */
export function teacherEventRow(r) {
  const range = (ed) => (ed ? `${dayMonthText(ed.start)} – ${dayMonthText(ed.end)}` : '');
  const ed = r.current || r.next || null;
  const dates = r.forced && r.forcedUntil ? `Prueba hasta el ${dayMonthText(new Date(r.forcedUntil).toISOString())}` : ed ? range(ed) : 'Sin más fechas programadas';
  // Edición activa: los alumnos solo se emparejan en el desafío si están en la MISMA (la de prueba es una por año).
  const edition = r.active && r.edition ? (r.forced ? `Edición de prueba ${String(r.edition).replace(/^t/, '')}: la misma en todos los dispositivos que la empiecen este año${r.hasChallenge ? ' (juegan el mismo desafío)' : ''}` : `Edición ${r.edition}`) : null;
  if (!r.enabled) return { dates, state: 'Apagado', kind: 'off', edition: null };
  if (r.active) return { dates, state: r.forced ? 'Activo (prueba)' : 'Activo', kind: 'on', edition };
  return { dates, state: r.next ? `Empieza el ${dayMonthText(r.next.start)}` : 'Terminado', kind: '', edition: null };
}

export function tabEvents(view, body) {
  const { ctx } = view;
  const T = ctx.events?.teacher;
  body.append(h('h2', {}, 'Eventos'),
    h('p.mx-dim', {}, 'Los eventos empiezan y terminan solos por fecha y vuelven cada año. Aquí puedes apagar un evento, o empezarlo ahora unos días para enseñarlo en clase. Estos ajustes solo cambian tus clases.'));
  if (!T) { body.append(h('p.mx-dim', {}, 'Los eventos no están disponibles en esta versión.')); return; }
  const st = T.state();
  const repaint = () => view.renderPanel();
  const toast = (t, icon = '🎉') => ctx.ui.toast?.show(t, { icon, type: 'info' });

  const chOn = !st.challengesOff;
  const chBox = h('input', { type: 'checkbox', 'aria-label': 'Desafíos online' });
  chBox.checked = chOn;
  chBox.addEventListener('change', () => { sfx(ctx, 'click'); T.setChallenges(chBox.checked); toast(chBox.checked ? 'Desafíos online encendidos.' : 'Desafíos online apagados en tus clases.', '🏆'); repaint(); });
  body.append(h('div.te-ev-global', { dataset: { challenges: String(chOn) } },
    h('label.te-ev-switch', {}, chBox, h('span', {}, '🏆 Desafíos online (partidas del evento contra compañeros, solo online)')),
    h('p.mx-dim', {}, abierto() ? 'Los desafíos se juegan en directo, entre compañeros de la misma clase.' : 'Los desafíos se jugarán en Online: ¡muy pronto!')));

  const list = h('div.te-ev-list');
  for (const r of T.list()) {
    const ev = r.ev;
    const info = teacherEventRow(r);
    const sw = h('input', { type: 'checkbox', 'aria-label': `${ev.name}: activado en tus clases` });
    sw.checked = r.enabled;
    sw.addEventListener('change', () => { sfx(ctx, 'click'); T.setEnabled(ev.id, sw.checked); toast(sw.checked ? `${ev.name}: encendido.` : `${ev.name}: apagado en tus clases (no se pierde nada).`, ev.emoji || '🎉'); repaint(); });
    let now = null;
    if (r.forced) {
      now = h('span.te-ev-now', {}, h('button.btn.btn-small.btn-red.te-ev-stop', { dataset: { event: ev.id }, onclick: () => { sfx(ctx, 'click'); T.stopNow(ev.id); toast(`${ev.name}: prueba terminada.`, ev.emoji || '🎉'); repaint(); } }, '⏹ Parar'));
    } else if (!r.current && r.enabled) {
      const sel = h('select', { 'aria-label': `Días de prueba de ${ev.name}` }, (T.days || [1, 3, 7]).map((d) => h('option', { value: String(d) }, d === 1 ? '1 día' : `${d} días`)));
      now = h('span.te-ev-now', {}, sel, h('button.btn.btn-small.btn-green.te-ev-start', { dataset: { event: ev.id }, onclick: () => {
        sfx(ctx, 'click');
        const ok = T.startNow(ev.id, Number(sel.value) || 1);
        toast(ok ? `${ev.name}: empieza ahora durante ${sel.value} ${sel.value === '1' ? 'día' : 'días'}.` : 'Ese evento ya está activo por fecha.', ev.emoji || '🎉');
        repaint();
      } }, '▶ Empezar ahora'));
    }
    list.append(h(`div.te-ev-row${r.enabled ? '' : '.is-off'}`, { dataset: { event: ev.id, active: String(!!r.active), forced: String(!!r.forced), edition: r.edition || '' } },
      h('span.te-ev-emoji', { 'aria-hidden': 'true' }, ev.emoji || '🎉'),
      h('span.te-ev-main', {}, h('b', {}, ev.name), h('small', {}, `${info.dates}${r.hasTokens ? ' · fichas, Camino y tienda' : ' · solo misiones'}${r.hasChallenge ? ' · desafío online' : ''}`),
        info.edition ? h('small.te-ev-edition', { dataset: { edition: r.edition } }, info.edition) : null),
      h(`span.te-ev-state${info.kind ? `.is-${info.kind}` : ''}`, {}, info.state),
      h('div.te-ev-ctl', {}, h('label.te-ev-switch', {}, sw, h('span', {}, 'Activado en tus clases')), now)));
  }
  body.append(list,
    h('p.mx-dim', {}, 'Apagar un evento lo deja en pausa: no se ganan fichas ni se pierden. Si sus fechas pasan mientras está apagado, las fichas que sobren se cambian por monedas como siempre. Un evento de prueba es una edición aparte (una por año): al terminar, sus fichas también se cambian por monedas, y si lo vuelves a empezar ese año sigue donde se quedó, sin repetir premios.'));
}

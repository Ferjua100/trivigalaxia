// TriviGalaxia — MIS CLASES · PROFE · pestaña «Torneos» (docs/TORNEO-AJEDREZ.md §13, §8.4 y §9.2): los torneos de ajedrez de esta clase.
//
//   TournamentsTab({ ctx, id, S })  → { el, load() }      GET /api/chess-tournaments/group/:id. Se carga al abrir la pestaña
//
// El que está en marcha: su tarjeta con «Abrir el torneo» (lleva a la sala de espera, y allí se empieza), el cuadro cuando lo hay, su calendario, las
// partidas a medias y qué pasa si alguien falta; «Cambiar los días» (PATCH) y «Abrir la pizarra». Debajo, los acabados, con sus resultados (GET /:id):
// el docente ve mesas, resultados y puntos SOLO de los torneos que monta, y el alumnado lo sabe (el aviso de Mis clases lo dice).
// Sin torneos: qué es y «Crear torneo». Las piezas del torneo solo se cargan aquí, al abrir la pestaña.
//
// Del servidor (routes/chessTournaments.js): { running: [Tarjeta], finished: [Acabado], people }. `people` trae, para el docente, `name`: el nombre que
// le ha puesto en su clase. De las partidas a medias llega cuántas son (`saved`), no de quién.
import { h, mount } from '/js/core/dom.js';
import { Button, SkeletonRows, Stepper, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { LESSON, SAVED, SETUP, dayMinutes, fits } from '/shared/clasicos/ajedrez/torneo.js';
import { CHESS_TOURNAMENT, CREATE } from '/shared/clasicos/ajedrez/torneo-online.js';
import { Cuadro, copaAjedrez, cuadroDe, cuantos, persona } from '/js/ui/torneo-ajedrez/piezas.js';
import { chessOn } from '../ajedrez/portal.js';
import { LETRAS } from '../torneo-ajedrez/calendario.js';
import { Tarjeta, abrir, forma, tarjetaCss, titulo } from '../torneo-ajedrez/tarjeta.js';
import { actionFailed } from './profe-comun.js';

const nombre = (p) => p?.name || p?.alias || p?.username || 'Jugador eliminado';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const elDe = (when) => { const d = new Date(when); return Number.isNaN(d.getTime()) ? '' : `el ${d.getDate()} de ${MESES[d.getMonth()]}`; };

export function TournamentsTab({ ctx, id, S }) {
  const el = h('div.mcp-tab.ta-prof', SkeletonRows({ rows: 3 }));
  let loaded = false, request = 0;

  /* ---------- cambiar los días (§8.4: days, perDay, lesson, minutes) ---------- */
  function cambiar(t) {
    const s = { days: [...t.days], perDay: t.perDay, lesson: t.lesson ?? LESSON.usual, minutes: t.minutes };
    const mal = h('p.ta-cambia__mal', { role: 'status', hidden: true });
    const dias = LETRAS.slice(0, 5).map(([n, letra, name]) => h('button', { type: 'button', aria: { label: name }, dataset: { dia: String(n) }, 'on:click': () => { s.days = s.days.includes(n) ? s.days.filter((x) => x !== n) : [...s.days, n].sort((a, b) => a - b); paint(); } }, letra));
    const opcion = (key, v, text) => h('button', { type: 'button', dataset: { [key]: String(v) }, 'on:click': () => { s[key] = v; paint(); } }, text);
    const porDia = [...CREATE.perDay].reverse().map((n) => opcion('perDay', n, n === 1 ? '1 ronda al día' : `${n} rondas al día`)), minutos = CREATE.minutes.map((n) => opcion('minutes', n, `${n} min`));
    const save = Button({ label: 'Guardar', icon: 'check', attrs: { 'data-autofocus': '' }, onClick: async () => {
      save.setLoading(true);
      try { await ctx.api.patch(`/chess-tournaments/${t.id}`, { days: s.days, perDay: s.perDay, lesson: s.lesson, minutes: s.minutes }); m.close(); toast('Guardado. Vale desde la próxima ronda.', { type: 'success', id: 'torneo-ajedrez' }); load(); } catch (e) { actionFailed(ctx, e); } finally { if (save.isConnected) save.setLoading(false); }
    } });
    function paint() {
      for (const b of dias) { const on = s.days.includes(Number(b.dataset.dia)); b.classList.toggle('es-on', on); b.setAttribute('aria-pressed', String(on)); }
      for (const [list, key] of [[porDia, 'perDay'], [minutos, 'minutes']]) for (const b of list) { const on = Number(b.dataset[key]) === s[key]; b.classList.toggle('es-on', on); b.setAttribute('aria-pressed', String(on)); }
      const each = dayMinutes(s.perDay, s.minutes), cabe = fits(each, s.lesson);
      mal.hidden = Boolean(s.days.length) && cabe;
      mal.textContent = !s.days.length ? 'Elige al menos un día.' : `Con encender, ${each + SETUP} min: no cabe.`;
      save.setDisabled(!s.days.length);
    }
    const m = openModal({ title: 'Cambiar los días', size: 'md', content: h('div.ta-cambia',
      h('h3', 'Qué días'), h('div.ta-cambia__d', { role: 'group', aria: { label: 'Qué días jugáis' } }, dias),
      h('div.ta-cambia__r', { role: 'group', aria: { label: 'Cuántas rondas al día' } }, porDia),
      h('h3', 'Minutos por persona'), h('div.ta-cambia__r.son-3', { role: 'group', aria: { label: 'Minutos por persona' } }, minutos),
      h('div.ta-cambia__f', h('h3', 'Tu clase dura'), Stepper({ min: LESSON.min, max: LESSON.max, step: LESSON.step, value: s.lesson, label: 'Minutos que dura tu clase, de timbre a timbre', format: (n) => `${n} min`, onChange: (n) => { s.lesson = n; paint(); } })),
      mal, h('p', 'Los días son un plan: tú abres el torneo cuando quieras. Lo que cambies vale desde la próxima ronda.')),
    actions: [Button({ label: 'Dejarlo como está', variant: 'ghost', onClick: () => m.close() }), save] });
    paint();
  }

  async function borrar(t) {
    if (!await confirmDialog({ title: `¿Borrar «${titulo(t)}»?`, icon: 'papelera', message: t.round ? 'Se pierde lo jugado en el torneo. Cada persona conserva sus partidas y sus premios.' : 'Aún no se ha jugado nada.', confirmLabel: 'Borrar el torneo', cancelLabel: 'Dejarlo', danger: true, focus: 'cancel' })) return;
    try { await ctx.api.del(`/chess-tournaments/${t.id}`); toast('Torneo borrado.', { type: 'success', id: 'torneo-ajedrez' }); } catch (e) {
      if (e?.status === 409) { toast('Ahora mismo está abierto. Ciérralo antes con «Acabar por hoy».', { type: 'info', id: 'torneo-ajedrez' }); return; }
      if (e?.status !== 404) { actionFailed(ctx, e); return; }
    }
    load();
  }

  /* ---------- los resultados de un torneo (GET /:id): rondas, resultados y puntos ---------- */
  async function resultados(t) {
    const body = h('div.ta-resumen', SkeletonRows({ rows: 4 })), m = openModal({ title: titulo(t), size: 'lg', content: body, actions: [Button({ label: 'Cerrar', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })] });
    try {
      const d = await ctx.api.get(`/chess-tournaments/${t.id}`, { signal: ctx.signal }), who = new Map((d.people ?? []).map((p) => [p.id, p])), n = (pid) => nombre(who.get(pid));
      const fin = (g) => (g.won === 'w' ? `gana ${n(g.white)}` : g.won === 'b' ? `gana ${n(g.black)}` : g.won === 'draw' ? 'tablas' : g.state === 'saved' ? 'guardada, a medias' : 'jugando');
      const queRonda = (r) => (r.stage === 'final' ? 'La Gran Final' : r.stage === 'semis' ? 'Semifinales' : `Ronda ${r.round}`);
      mount(body,
        d.table?.length ? h('section', h('h3', 'Puntos'), h('ul.ta-resumen__p', d.table.map((row) => h('li', h('span', n(row.id)), h('b', cuantos((row.half ?? 0) / 2)))))) : null,
        (d.rounds ?? []).map((r) => h('section', h('h3', queRonda(r)), h('ul.ta-resumen__r', (r.games ?? []).map((g) => h('li', h('b', `${n(g.white)} y ${n(g.black)}${g.cup === 'short' ? ' (cortita)' : ''}`), h('span', fin(g)))), r.rest ? h('li', h('b', n(r.rest)), h('span', 'descansa: 1 punto')) : null, r.off?.length ? h('li', h('b', r.off.map(n).join(', ')), h('span', r.off.length === 1 ? 'no estaba: ½ punto' : 'no estaban: ½ punto')) : null))),
        !d.table?.length && !d.rounds?.length ? h('p', 'Aún no se ha jugado ninguna ronda.') : null,
        h('p.ta-prof__p.es-fino', 'Quien falta a una ronda se lleva medio punto, como unas tablas, para que faltar un día no deje a nadie fuera.'));
    } catch (e) { if (e?.name !== 'AbortError') mount(body, h('p', 'No se han podido cargar los resultados. Prueba otra vez.')); }
  }

  /* ---------- pintar ---------- */
  const crearBtn = (o = {}) => Button({ label: 'Crear torneo', icon: 'corona', dataset: { act: 'crear-torneo' }, onClick: () => ctx.navigate('/ajedrez/torneo/nuevo', { query: { clase: id } }), ...o });
  function vacio() {
    const pocos = S.members.length < CHESS_TOURNAMENT.min, off = !chessOn();
    return h('section.ta-prof__vacio', h('span', { aria: { hidden: 'true' } }, copaAjedrez()), h('h2', `Un torneo de ajedrez para ${S.group?.name ?? 'tu clase'}`),
      h('p', 'Unas rondas en las que juega toda la clase, semifinales con las cuatro personas que más puntos tengan y la Gran Final. Nadie queda eliminado, y se juega un poco cada día de clase.'),
      off ? h('p', h('b', 'El ajedrez está apagado para tu clase. Enciéndelo en Ajustes.')) : pocos ? h('p', h('b', `Hacen falta ${CHESS_TOURNAMENT.min} alumnos en la clase.`)) : crearBtn({ size: 'lg', shine: true }));
  }
  function enMarcha(t, gente) {
    const cuadro = t.cup ? h('section.ta-prof__caja', h('h2', 'El cuadro'), h('div.ta-prof__cuadro', Cuadro({ ...cuadroDe({ cup: t.cup, total: t.people, champion: null }, gente), animado: false }))) : null;
    const medias = t.saved ? h('p.ta-prof__p', t.saved === 1 ? `Hay una partida a medias. La siguen al empezar: ${SAVED} minutos como mucho.` : `Hay ${t.saved} partidas a medias. Las siguen al empezar: ${SAVED} minutos como mucho.`) : null;
    return [Tarjeta(ctx, t, { docente: true }), cuadro,
      h('div.ta-prof__dos',
        h('section.ta-prof__caja', h('h2', 'Antes de empezar'), medias ?? h('p.ta-prof__p', t.open ? 'El torneo está abierto. Vuelve a él para ver quién ha entrado y quién falta.' : t.round ? 'No hay partidas a medias.' : 'Abre el torneo cuando la clase esté lista: en la sala de espera verás quién ha entrado y quién falta, y ahí se empieza.'),
          medias ? h('p.ta-prof__p.es-fino', '¿Vais justos? Al empezar puedes dar a «Que sean tablas y seguimos».') : null),
        h('section.ta-prof__caja', h('h2', 'Si alguien falta'), h('p.ta-prof__p', 'Juega quien esté ese día, y quien llega nuevo entra en la ronda que toque. Solo te preguntaremos si falta alguien de las semifinales o de la final.'),
          h('div.ta-prof__b', t.mode === 'days' ? Button({ label: 'Cambiar los días', icon: 'calendario', size: 'sm', variant: 'secondary', dataset: { act: 'cambiar-dias' }, onClick: () => cambiar(t) }) : null,
            Button({ label: 'Abrir la pizarra', icon: 'clase', size: 'sm', variant: 'info', dataset: { act: 'abrir-pizarra' }, onClick: async () => { try { await abrir(ctx, t, { pizarra: true }); } catch (e) { actionFailed(ctx, e); } } }),
            t.round ? Button({ label: 'Ver los resultados', icon: 'ranking', size: 'sm', variant: 'secondary', dataset: { act: 'resultados' }, onClick: () => resultados(t) }) : null,
            t.open ? null : Button({ label: 'Borrar', icon: 'papelera', size: 'sm', variant: 'ghost', dataset: { act: 'borrar-torneo' }, ariaLabel: `Borrar ${titulo(t)}`, onClick: () => borrar(t) }))))];
  }
  const acabado = (t, gente) => { const p = gente.find((x) => x.id === t.champion), name = titulo({ ...t, group: S.group });
    return h('li', h('span', { aria: { hidden: 'true' } }, copaAjedrez()), h('span.ta-hechos-l__t', h('b', name), h('small', [t.state === 'stopped' ? 'Terminó sin final' : t.champion ? `La Copa es para ${nombre(p)}` : 'Acabado', t.finishedAt ? ` · ${elDe(t.finishedAt)}` : ''])),
      Button({ label: 'Ver los resultados', icon: 'ranking', size: 'sm', variant: 'secondary', ariaLabel: `Ver los resultados de ${name}`, onClick: () => resultados({ ...t, group: S.group }) })); };

  function paint({ running = [], finished = [], people = [] } = {}) {
    const vivos = running.map((t) => forma(t, undefined, { gente: S.members.length })), gente = people.map((p) => ({ ...persona(p), name: nombre(p) }));
    mount(el, vivos.length ? vivos.map((t) => enMarcha(t, gente)) : vacio(),
      vivos.length === 1 && chessOn() && !vivos[0].open ? h('div.ta-prof__b', crearBtn({ label: 'Crear otro torneo', size: 'sm', variant: 'secondary' })) : null,
      finished.length ? h('section.ta-prof__caja', h('h2', finished.length === 1 ? 'Torneo acabado' : 'Torneos acabados'), h('ul.ta-hechos-l', finished.map((t) => acabado(t, gente)))) : null);
  }
  async function load() {
    const mine = ++request; loaded = true;
    try {
      const [r] = await Promise.all([ctx.api.get(`/chess-tournaments/group/${id}`, { signal: ctx.signal }), tarjetaCss()]);
      if (mine === request) paint(r);
    } catch (e) {
      if (e?.name === 'AbortError' || mine !== request) return;
      mount(el, h('p.mcp-none', 'No se han podido cargar los torneos.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', onClick: load }));
    }
  }
  return { el, load, open() { if (!loaded) load(); }, get loaded() { return loaded; } };
}

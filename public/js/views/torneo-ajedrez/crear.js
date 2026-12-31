// Clásicos · AJEDREZ · TORNEO · CREAR · #/ajedrez/torneo/nuevo (docs/TORNEO-AJEDREZ.md §4.3, §5 y §13). La abre views/torneo-ajedrez-nuevo.js.
//
// Una pantalla, sin bajar en un portátil: cuándo (por jornadas u hoy), quién, qué días o hasta qué hora, minutos y ayudas; y al lado, «Así será», con los
// días que son y su fecha, lo que dura la clase y el aviso si no cabe. Todo viene ya elegido: para la clase bastan dos toques. El docente lo crea para su
// clase (no juega); cualquier otra cuenta, con sus amigos (juega). Las cuentas son las de shared/clasicos/ajedrez/torneo.js, por ./calendario.js.
//
// Teclado: con el tabulador se va de grupo en grupo y con las flechas se cambia dentro de cada uno; los días se marcan con Intro o Espacio. Al abrir,
// el foco está en «¡Crear torneo!»: si lo elegido vale, basta Intro. Escape vuelve al Ajedrez.
//
//   lo que se manda: `ct_create` (createProblem, de torneo-online.js, dice si vale) → `ct_made { id }`. Después: si se juega hoy, se abre (`ct_open`) y se
//   va a la sala de espera; si no, a la pestaña «Torneos» de la clase (o al menú del Ajedrez), donde está su tarjeta con «Abrir el torneo».
import { h, mount, plural } from '/js/core/dom.js';
import { Button, Stepper, glyph, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { ERRORS as ONLINE } from '/shared/clasicos/online.js';
import { LESSON, SETUP, dayMinutes } from '/shared/clasicos/ajedrez/torneo.js';
import { CHESS_TOURNAMENT, CREATE, ERRORS, createProblem } from '/shared/clasicos/ajedrez/torneo-online.js';
import { Cuadro, copaAjedrez, queDia } from '/js/ui/torneo-ajedrez/piezas.js';
import { ChessBack, chessCss, chessOn, resting, trozo } from '../ajedrez/portal.js';
import { enterError } from '../clasicos/comun.js';
import { volver } from '../clasicos/volver.js';
import { LETRAS, calendario, diaQueCabe, diaSemana, elDia, fechas, minutosHoy, planDias, planHoy } from './calendario.js';
import { abrir, tarjetaCss, torneos } from './tarjeta.js';

const KEY = 'tg.torneo-ajedrez.crear', HOME = '/ajedrez';
const SIN_CLASE = 20;                         // «Con código»: no se sabe cuánta gente vendrá. Para la cuenta, una clase normal (de 8 a 32 sale lo mismo)
const MINUTOS = { 5: 'rápida', 7: 'normal', 10: 'tranquila' };
const AYUDAS = [[true, 'Con ayudas', 'Se ven las jugadas', { '1,1': '!wN', '0,0': '.', '2,0': 'xbP' }], [false, 'Sin ayudas', 'Solo el tablero', { '1,1': 'wN', '2,0': 'bP' }]];
const hora = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function recordado() { try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
function recuerda(s) { try { localStorage.setItem(KEY, JSON.stringify({ days: s.days, lesson: s.lesson, help: s.help, group: s.group, friends: s.people })); } catch { /* modo privado */ } }

/** Las horas de acabar que se ofrecen: los cuatro cuartos de hora desde que quedan 40 minutos. */
function horas(now = new Date()) {
  const first = new Date(now.getTime() + 40 * 60_000); first.setSeconds(0, 0); first.setMinutes(Math.ceil(first.getMinutes() / 15) * 15);
  return [0, 1, 2, 3].map((i) => new Date(first.getTime() + i * 15 * 60_000));
}
const libres = (until, now = Date.now()) => Math.floor((until.getTime() - now) / 60_000);

/**
 * @param {object} ctx @param {{ now?: () => Date }} [o] `now`: el reloj (las pruebas ponen el suyo)
 * @returns {Promise<HTMLElement>}
 */
export async function CrearTorneo(ctx, { now = () => new Date() } = {}) {
  await Promise.all([chessCss(), tarjetaCss()]);
  const me = ctx.session.me, docente = Boolean(me?.isTeacher), kind = docente ? 'class' : 'friends', ayer = recordado(), def = CREATE.defaults[kind];
  const el = h('section.view--full.cla-crear.cr.ta-crear');
  const salir = () => { ctx.sfx.play('back'); volver(ctx, HOME); };
  ctx.keys({ Escape: salir });
  const cab = h('header.cla-cab', ChessBack(ctx, HOME, { label: 'Volver al ajedrez', text: 'Ajedrez' }), h('h1.cr-rotulo', { aria: { label: 'Crear un torneo de ajedrez' } }, rotuloAjedrezEl({ title: false })), h('b.ta-crear__t', docente ? 'Torneo de clase' : 'Torneo con amigos'));
  const para = (o) => { mount(el, cab, h('div.cla-crear__cuerpo', RestingState(ctx, o))); return el; };
  const fuera = () => [Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: salir })];

  /* ---------- quién puede (§5) ---------- */
  const puede = () => chessOn() && (docente || control.modeOn('tournament'));
  let was = puede();
  onControl(ctx, () => { if (puede() !== was && !ctx.leaving) ctx.navigate('/ajedrez/torneo/nuevo', { replace: true, force: true }); });
  if (!chessOn()) { mount(el, cab, resting(ctx)); return el; }
  if (!was) return para({ title: 'Los torneos están descansando', text: 'Tu profe los ha apagado por ahora. Al ajedrez sí puedes jugar.', actions: [Button({ label: 'Ir al ajedrez', icon: 'jugar', size: 'lg', href: '#/ajedrez', attrs: { 'data-autofocus': '' } })] });
  if (!docente && me?.permissions?.online === 'off') return para({ title: 'Ahora no puedes jugar en línea', text: `${ONLINE.online_off} Mientras, tienes las lecciones y los retos.`, actions: [...fuera(), Button({ label: 'Aprender', icon: 'cerebro', size: 'lg', onClick: () => ctx.navigate('/ajedrez/aprender') })] });

  /* ---------- las clases del docente ---------- */
  let clases = [];
  if (docente) { try { clases = ((await ctx.api.get('/groups', { signal: ctx.signal })).groups ?? []).map((g) => ({ id: g.id, name: g.name, n: g.memberCount ?? g.members ?? 0 })); } catch (e) { if (e?.name === 'AbortError') return el; clases = []; } }
  const vale = (g) => g.n >= CHESS_TOURNAMENT.min, pedida = Number(ctx.query.clase) || ayer.group;
  const elegida = clases.find((g) => g.id === pedida && vale(g)) ?? clases.find(vale) ?? null;

  /* ---------- lo elegido ---------- */
  const hoyDia = diaSemana(now()), opciones = horas(now());
  const s = {
    mode: def.mode, group: elegida?.id ?? null, people: docente ? (elegida?.n ?? SIN_CLASE) : Math.min(CHESS_TOURNAMENT.max.friends, Math.max(CHESS_TOURNAMENT.min, Number(ayer.friends) || 6)),
    days: Array.isArray(ayer.days) && ayer.days.length && ayer.days.every((d) => CREATE.days.includes(d)) ? [...new Set(ayer.days)] : [docente && hoyDia > 5 ? 1 : hoyDia],
    perDay: def.perDay ?? 2, minutes: def.minutes, lesson: docente ? (Number.isInteger(ayer.lesson) && ayer.lesson >= LESSON.min && ayer.lesson <= LESSON.max && ayer.lesson % LESSON.step === 0 ? ayer.lesson : LESSON.usual) : null,
    help: typeof ayer.help === 'boolean' ? ayer.help : def.help, until: 0, short: false,
  };
  if (docente) ({ perDay: s.perDay, minutes: s.minutes } = diaQueCabe(s.lesson));
  const free = () => (docente ? libres(opciones[s.until], now().getTime()) : null);
  /** La hora que viene elegida: la primera en la que cabe entero; si en ninguna, la última. */
  const mejorHora = () => { const i = opciones.findIndex((t) => planHoy({ people: s.people, minutes: 5, free: libres(t, now().getTime()) }).rounds === planHoy({ people: s.people, minutes: 5 }).rounds && planHoy({ people: s.people, minutes: 5, free: libres(t, now().getTime()) }).fits); return i < 0 ? opciones.length - 1 : i; };
  const alCambiar = { mode() { if (s.mode === 'today') { if (docente) { s.until = mejorHora(); s.minutes = minutosHoy(s.people, free()); } else s.minutes = 5; } else if (docente) ({ perDay: s.perDay, minutes: s.minutes } = diaQueCabe(s.lesson)); s.short = false; } };

  /* ---------- piezas: grupos de botones de los que hay uno puesto ---------- */
  const paints = [];
  /** Con el tabulador se entra en el que está puesto; con las flechas se cambia. `items`: [valor, clase, hijos, { disabled }]. */
  function grupo(label, cls, nowOf, set, items) {
    const list = items.map(([v, c, kids, o = {}]) => [v, h(`button.${c}`, { type: 'button', role: 'radio', disabled: Boolean(o.disabled), dataset: { valor: String(v) }, 'on:click': () => { if (nowOf() !== v) { set(v); pinta(); } } }, kids)]);
    const vivos = () => list.filter(([, b]) => !b.disabled);
    paints.push(() => { for (const [v, b] of list) { const on = nowOf() === v; b.classList.toggle('es-on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on || (!vivos().some(([x]) => x === nowOf()) && b === vivos()[0]?.[1]) ? 0 : -1; } });
    return h('div', { class: cls, role: 'radiogroup', aria: { label }, 'on:keydown': (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], ok = vivos();
      if (!d || !ok.length) return;
      e.preventDefault();
      const [v, b] = ok[(Math.max(0, ok.findIndex(([x]) => x === nowOf())) + d + ok.length) % ok.length];
      set(v); pinta(); b.focus();
    } }, list.map(([, b]) => b));
  }
  const caja = (titulo, ico, ...c) => h('section.cla-panel', h('h2', icon(ico, { size: 26 }), titulo), c);

  const modos = grupo('Cuándo se juega', 'cr-modos', () => s.mode, (v) => { s.mode = v; alCambiar.mode(); }, [
    ['days', 'cla-version', [h('span.ta-cuando', { aria: { hidden: 'true' } }, icon('calendario', { size: null })), h('span.cla-version__t', h('b', 'Por jornadas'), h('small', docente ? 'Un poco cada día de clase' : 'Un poco cada día que quedéis')), h('i', glyph('check'))]],
    ['today', 'cla-version', [h('span.ta-cuando', { aria: { hidden: 'true' } }, icon('rayo', { size: null })), h('span.cla-version__t', h('b', 'Hoy'), h('small', docente ? 'Seguido, hasta la hora que digas' : 'Todo seguido, hasta la final')), h('i', glyph('check'))]]]);

  /* quién juega */
  const como = h('p');
  const quien = docente
    ? caja('Quién juega', 'clase', grupo('Quién juega', `ta-ops son-${Math.min(3, clases.length + 1)}`, () => s.group, (v) => { s.group = v; s.people = clases.find((g) => g.id === v)?.n ?? SIN_CLASE; if (s.mode === 'today') s.minutes = minutosHoy(s.people, free()); },
      [...clases.slice(0, 5).map((g) => [g.id, 'cla-op', [h('b', g.name), h('small', vale(g) ? plural(g.n, 'alumno', 'alumnos') : `Hacen falta ${CHESS_TOURNAMENT.min}`)], { disabled: !vale(g) }]), [null, 'cla-op', [h('b', 'Con código'), h('small', 'Quien lo tenga')]]]))
    : caja('Cuántos sois', 'amigos', h('div.ta-cuantos', Stepper({ min: CHESS_TOURNAMENT.min, max: CHESS_TOURNAMENT.max.friends, value: s.people, label: 'Cuántos sois', onChange: (n) => { s.people = n; s.short = false; pinta(); } }), como));

  /* cuándo: los días, la hora o, con amigos y hoy, cómo se entra */
  const dias = LETRAS.slice(0, docente ? 5 : 7).map(([n, letra, nombre]) => { const b = h('button.cla-op', { type: 'button', dataset: { dia: String(n) }, aria: { label: nombre }, 'on:click': () => { s.days = s.days.includes(n) ? s.days.filter((x) => x !== n) : [...s.days, n].sort((a, c) => a - c); pinta(); } }, h('b', { aria: { hidden: 'true' } }, letra)); paints.push(() => { const on = s.days.includes(n); b.classList.toggle('es-on', on); b.setAttribute('aria-pressed', String(on)); }); return b; });
  const cajaDias = caja('Qué días', 'calendario', h('div.ta-dias', { class: docente ? 'son-5' : 'son-7', role: 'group', aria: { label: 'Qué días jugáis' } }, dias),
    grupo('Cuántas rondas al día', 'ta-pordia', () => s.perDay, (v) => { s.perDay = v; }, [...CREATE.perDay].reverse().map((n) => [n, 'cla-op', [h('b', n === 1 ? '1 ronda al día' : `${n} rondas al día`)]])));
  const cajaHora = docente ? caja('Acabamos a las', 'reloj', grupo('A qué hora acabáis', 'ta-ops son-4', () => s.until, (v) => { s.until = v; s.minutes = minutosHoy(s.people, free()); }, opciones.map((t, i) => [i, 'cla-op', [h('b', hora(t))]])))
    : caja('Quién entra', 'llave', h('p.ta-crear__p', 'Te damos un código. Pásaselo a tus amigos y ¡a jugar!'));

  const minutos = caja('Minutos por persona', 'cronometro', grupo('Minutos por persona', 'ta-ops son-3', () => s.minutes, (v) => { s.minutes = v; }, CREATE.minutes.map((n) => [n, 'cla-op', [h('b', String(n)), h('small', MINUTOS[n] ?? '')]])));
  const ayudas = caja('Cómo se juega', 'ojo', grupo('Cómo se juega', 'ta-ops son-2', () => s.help, (v) => { s.help = v; }, AYUDAS.map(([v, t, sub, celdas]) => [v, 'cla-op.ta-op-ayuda', [trozo(3, 2, celdas), h('span', h('b', t), h('small', sub))]])));

  /* ---------- «Así será» ---------- */
  const arriba = h('div.ta-asi__in'), abajo = h('div.ta-asi__in'), lista = h('ul');
  const duraNota = h('small', `Contando ${SETUP} para encender`);
  const cuanto = docente ? Stepper({ min: LESSON.min, max: LESSON.max, step: LESSON.step, value: s.lesson, label: 'Minutos que dura tu clase, de timbre a timbre', format: (n) => `${n} min`, onChange: (n) => { if (n === s.lesson) return; s.lesson = n; ({ perDay: s.perDay, minutes: s.minutes } = diaQueCabe(n)); pinta(); } }) : null;
  const dura = docente ? h('div.ta-asi__dura', h('span', 'Tu clase dura'), cuanto, duraNota) : null;
  const asi = h('aside.ta-asi', { aria: { label: 'Así será el torneo' } }, h('span.ta-asi__copa', { aria: { hidden: 'true' } }, copaAjedrez()), h('h2', 'Así será'), arriba, dura, abajo, lista);
  const filas = (rows, cls = null) => h('ol', { class: `${cls ?? ''}${rows.length > 4 ? ' son-muchos' : ''}`.trim() || null }, rows.map(([a, b], i) => h('li', { class: { 'es-final': i === rows.length - 1, 'es-larga': a.length > 14 } }, h('b', a), h('span', b))));
  const total = (a, b) => h('p.ta-asi__total', h('b', a), h('span', b));
  const check = (t) => h('li', glyph('check'), t);

  const info = h('span'), crear = Button({ label: '¡Crear torneo!', icon: 'corona', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'crear-torneo' }, attrs: { 'data-autofocus': '' }, onClick: () => create() });
  const pie = h('footer.cla-pie', h('p', icon('info', { size: 22 }), info), h('div.cla-pie__b', crear));
  mount(el, cab, h('div.ta-crear__dos', h('div.ta-crear__form', modos, h('div.ta-crear__cajas', quien, cajaDias, cajaHora, minutos, ayudas)), asi), pie);

  /** Lo que se mandaría ahora, y por qué no se puede (o null). */
  function ahora() {
    const hoy = s.mode === 'today', base = { kind, mode: s.mode, minutes: s.minutes, help: s.help, ...(docente && s.group !== null && { groupId: s.group }) };
    if (!hoy) { const p = planDias({ people: s.people, perDay: s.perDay, minutes: s.minutes, days: s.days, lesson: s.lesson, from: now() }); return { hoy, p, falta: s.days.length ? null : 'Elige al menos un día.', data: { ...base, days: s.days, perDay: s.perDay, ...(docente && { lesson: s.lesson }) } }; }
    const p = planHoy({ people: s.people, minutes: s.minutes, free: free(), short: s.short }), menos = p.rounds < planHoy({ people: s.people, minutes: s.minutes }).rounds;
    return { hoy, p, falta: p.fits ? null : 'Entero no cabe. Pero podéis empezar hoy.', data: { ...base, ...(docente && { until: opciones[s.until].getTime() }), ...(menos && { rounds: p.rounds }) } };
  }
  /** «Empezar hoy y seguir»: lo que no cabe entero se deja por jornadas, a cinco minutos, con hoy como primer día. */
  const seguir = () => ({ days: [...new Set([hoyDia, ...s.days])].sort((a, b) => a - b), perDay: 2, minutes: 5, lesson: Math.max(35, s.lesson ?? LESSON.usual) });

  function pinta() {
    const { hoy, p, falta } = ahora(), todos = s.people <= 6 && !s.short;
    for (const one of paints) one();
    cajaDias.hidden = hoy; cajaHora.hidden = !hoy;
    como.textContent = todos ? 'Jugáis todos contra todos.' : 'Cada ronda, con alguien que va parecido.';
    if (dura) { dura.hidden = hoy || Boolean(falta); if (cuanto.value !== s.lesson) cuanto.setValue(s.lesson); }
    asi.classList.toggle('con-clase', Boolean(dura && !dura.hidden));
    if (hoy && falta) {
      const plan = seguir(), dd = calendario({ people: s.people, perDay: 2, days: plan.days, from: now() });
      mount(arriba, h('p.ta-asi__mal.es-arriba', falta), filas(dd.map((d, i) => (i === 0 ? ['Hoy', `${queDia(d).toLowerCase()}, unos ${dayMinutes(2, 5)} min`] : d.final ? ['La Gran Final', elDia(d.day, now(), { largo: true })] : [mayus(elDia(d.day, now())), queDia(d).toLowerCase()])), 'es-plan'));
      mount(abajo, Button({ label: 'Empezar hoy y seguir', icon: 'calendario', dataset: { act: 'empezar-hoy' }, onClick: () => { Object.assign(s, plan, { mode: 'days' }); pinta(); crear.focus(); } }));
    } else if (hoy) {
      mount(arriba, filas([[plural(p.rounds, 'ronda', 'rondas'), p.cup ? `${p.each} minutos cada una` : `Unos ${p.each} minutos cada una`], ...(p.cup ? [['Semifinales', 'cuatro personas']] : []), ['La Gran Final', p.cup ? 'por la Copa' : 'Quienes más puntos tengan']]),
        total(`Unos ${p.total} min`, docente ? `Acaba antes de las ${hora(opciones[s.until])}` : 'Todo seguido'),
        p.cup && !p.long ? h('div.ta-asi__cuadro', { aria: { hidden: 'true' } }, Cuadro({ mini: true, animado: false })) : null);
      mount(abajo, p.long ? [h('p.ta-asi__mal', 'Es más de una hora seguida.'), Button({ label: `Más corto: ${plural(p.less, 'ronda', 'rondas')}`, icon: 'rayo', dataset: { act: 'mas-corto' }, onClick: () => { s.short = true; pinta(); crear.focus(); } })] : null);
    } else {
      const cuando = fechas(p.days);
      mount(arriba, falta ? h('p.ta-asi__mal.es-arriba', falta) : [filas(p.days.map((d, i) => [d.final ? 'La Gran Final' : queDia(d), cuando[i]])), total(`${p.days.length} días${docente ? ' de clase' : ''}`, `Unos ${p.each} minutos cada día`)]);
      mount(abajo, p.over && !falta ? h('p.ta-asi__mal', docente ? `Con encender, ${p.over} min: no cabe.` : `Son ${p.over} minutos cada día.`) : null);
      duraNota.hidden = Boolean(p.over);
    }
    lista.hidden = hoy && Boolean(falta);            // ahí va el plan de «Empezar hoy y seguir», y no cabe todo
    mount(lista, hoy && p.long ? null : check('Nadie queda eliminado'), hoy ? check('Una sola Copa, para quien gana') : check('Quien falte un día, sigue al otro'), !p.cup && !(hoy && (p.long || falta)) ? check('Con 8 o más, también hay semifinales') : null);
    mount(info, !docente ? `Podéis empezar con ${CHESS_TOURNAMENT.min}.` : hoy ? 'Se puede cambiar hasta que empecéis.' : 'Los días se pueden cambiar cuando quieras.');
    crear.setDisabled(Boolean(falta));
  }

  /* ---------- crear ---------- */
  let busy = false;
  const fallo = (e) => { if (e?.name === 'AbortError') return; if (ERRORS[e?.code]) toast(ERRORS[e.code], { type: 'info', id: 'torneo-ajedrez' }); else if (e?.code === 'validation' && e.message) toast(e.message, { type: 'info', id: 'torneo-ajedrez' }); else enterError(ctx, e); };
  async function create() {
    const { data, falta } = ahora(), mal = falta ? { message: falta } : createProblem(data, now().getTime());
    if (busy) return;
    if (mal) { toast(mal.message, { type: 'info', id: 'torneo-ajedrez' }); return; }
    busy = true; crear.setLoading(true);
    try {
      const client = await torneos(); await client.connect();
      const { id } = await client.create(data);
      recuerda(s);
      const t = { id, kind };
      // se juega hoy (o es con amigos, que quedan cuando quieren): a la sala de espera. Si no, adonde está su tarjeta
      const aSuTarjeta = () => (docente && s.group !== null ? ctx.navigate(`/mis-clases/${s.group}`, { query: { ver: 'torneos' }, replace: true }) : ctx.navigate(HOME, { replace: true }));
      if (s.mode === 'today' || !docente || s.days.includes(hoyDia)) {
        // ya existe: si no se puede abrir ahora, no se crea otro; se va adonde está, y allí se abre
        try { await abrir(ctx, t); } catch (e) { fallo(e); await aSuTarjeta(); }
        return;
      }
      const primero = calendario({ people: s.people, perDay: s.perDay, days: s.days, from: now() })[0];
      toast(`¡Torneo creado! Empieza ${elDia(primero.day, now(), { largo: true })}.`, { type: 'success', id: 'torneo-ajedrez' });
      await aSuTarjeta();
    } catch (e) {
      fallo(e);
    } finally { busy = false; if (crear.isConnected) crear.setLoading(false); }
  }

  if (ctx.query.cuando === 'hoy') { s.mode = 'today'; alCambiar.mode(); }
  pinta();
  return el;
}

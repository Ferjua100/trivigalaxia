// Clásicos · AJEDREZ · TORNEO · EL DOCENTE: todas las mesas a la vez, con su tablero en pequeño, y una mesa en grande (docs/TORNEO-AJEDREZ.md §6.4).
//
//   Tarjetas(env, { onPick })     la rejilla: cada tablero, a quién le toca, sus relojes y, si ha acabado, quién ha ganado (`host.results`: solo lo ve
//                                 quien lleva el torneo). Una mesa se marca sola con «3 min sin mover» o «Se le ha ido internet»: es un aviso, no una tarea
//   abrirMesa(env, n)             se toca y se ve grande: parar su reloj (vuelve solo a los 3 minutos) · 2 minutos más · dejarla para otro día · poner el
//                                 resultado, que pregunta y deja 8 segundos para deshacer. En el cuadro no hay tablas: hay que elegir a alguien
//   abrirPartidas(env)            con una sola pantalla: la misma rejilla, en una ventana, y dentro «¿Por qué estas cuatro?»
import { h, mount } from '/js/core/dom.js';
import { Button, openModal } from '/js/ui/index.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { COLORES, mini, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { TIMINGS } from '/shared/clasicos/ajedrez/torneo-online.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { Nombre, delCuadro } from './barra.js';
import { Reloj, relojes } from './directo.js';
import { abrirPorque } from './porque.js';

const MOTIVO = { mate: 'Mate', time: 'Por tiempo', resign: 'Se ha rendido', left: 'Se ha ido', agreed: 'Tablas', stalemate: 'Tablas', repetition: 'Tablas', material: 'Tablas', fifty: 'Tablas', host: 'Lo has puesto tú', hostDraw: 'Tablas, puestas por ti' };
const AVISO = { idle: '3 min sin mover', net: 'Se le ha ido internet' };
const posDe = (x) => ({ pos: { board: x.b, turn: x.t, castle: '', ep: null, half: 0, full: 1 }, last: x.l ? { from: x.l.slice(0, 2), to: x.l.slice(2, 4) } : null });
/** Cómo se llama una mesa: las del cuadro, por lo que son. */
export const nombreDe = (env, n) => { const { tour } = env; return !delCuadro(tour).includes(n) ? `Tablero ${n}` : tour.stage === 'final' ? 'La Gran Final' : 'Semifinal'; };
const quienGana = (t, r) => (!r ? null : r.won === 'w' ? t.white : r.won === 'b' ? t.black : null);
const Lado = (env, t, id, c, { cup = false } = {}) => {
  const x = env.tablero(t.n), r = env.host?.results.find((one) => one.n === t.n) ?? null, fin = t.state === 'done', on = t.state === 'playing' && x?.t === c, p = env.person(id);
  return h('span.ta-mm__p', { class: { 'es-turno': on } }, rey(c), Nombre(p), fin ? (r?.won === 'draw' ? h('i', '½') : quienGana(t, r) === id ? h('i', cup ? 'Gana' : '+1') : null) : Reloj(env, t.n, c === 'w' ? 0 : 1));
};
function Tarjeta(env, t, onPick) {
  const { tour, host } = env, x = env.tablero(t.n), cup = delCuadro(tour).includes(t.n), fin = t.state === 'done', flag = fin ? null : host?.flags.find((f) => f.n === t.n) ?? null, r = host?.results.find((one) => one.n === t.n) ?? null;
  const nota = fin ? MOTIVO[r?.reason] ?? 'Acabada' : t.state === 'saved' ? 'Guardada' : flag ? AVISO[flag.why] : t.state === 'paused' && tour.phase !== 'pairs' && !tour.paused ? 'Reloj parado' : null;
  return h('button.ta-mm', { type: 'button', class: { 'es-fin': fin, 'es-ojo': Boolean(flag), 'es-semi': cup }, dataset: { n: t.n }, aria: { label: `${nombreDe(env, t.n)}: ${env.person(t.white).name} y ${env.person(t.black).name}${nota ? `. ${nota}` : ''}` }, 'on:click': () => onPick(t.n) },
    h('span.ta-mm__n', h('b', nombreDe(env, t.n)), nota ? h('em', { class: { 'es-ojo': Boolean(flag) } }, nota) : null), x ? mini({ ...x, label: '' }) : h('span.ta-mini.es-vacio'), h('span.ta-mm__x', Lado(env, t, t.black, 'b', { cup }), Lado(env, t, t.white, 'w', { cup })));
}
/** La rejilla. Hasta 10, dos filas con el tablero arriba; con más, tarjetas tumbadas, para que quepan veinte sin bajar. */
export function Tarjetas(env, { onPick = (n) => abrirMesa(env, n) } = {}) {
  const el = h('div.ta-mandos__m');
  function pinta() {
    const { tour } = env, cuadro = delCuadro(tour), orden = [...tour.tables.filter((t) => cuadro.includes(t.n)), ...tour.tables.filter((t) => !cuadro.includes(t.n))], descansa = tour.resting !== null ? env.person(tour.resting) : null, n = orden.length + (descansa ? 1 : 0);
    const muchas = n > 10, cols = muchas ? (n <= 15 ? 3 : 4) : Math.min(5, Math.max(1, Math.ceil(n / 2)));
    el.classList.toggle('tam-muchas', muchas); el.style.setProperty('--cols', String(n <= 5 ? Math.max(1, n) : cols)); el.style.setProperty('--rows', String(n <= 5 ? 1 : Math.ceil(n / cols)));
    mount(el, orden.map((t) => Tarjeta(env, t, onPick)), descansa ? h('div.ta-mm.es-libra', h('span.ta-mm__c', Cara(descansa)), Nombre(descansa), h('span', cuadro.length ? (tour.stage === 'final' ? 'Descansa. Puede presentar la final' : 'Descansa. Puede presentar las semifinales') : 'Descansa esta ronda'), cuadro.length ? null : h('i', '+1 punto')) : null);
  }
  pinta();
  return { el, update: pinta, boards(changed) { for (const x of changed) { const node = el.querySelector(`[data-n="${x.n}"]`), t = env.mesa(x.n); if (node && t) { const foco = node === document.activeElement, nuevo = Tarjeta(env, t, onPick); node.replaceWith(nuevo); if (foco) nuevo.focus({ preventScroll: true }); } } }, tick() { relojes(env, el); } };
}

/** Una mesa, en grande. Elegir, preguntar y deshacer, en el mismo sitio. */
export function abrirMesa(env, n) {
  if (!env.mesa(n)) return null;
  const caja = h('div.ta-una__t'), lados = [h('div.ta-una__p'), h('div.ta-una__p')], sigan = h('section'), poner = h('section');
  const board = mountBoard(caja, { readOnly: true });
  let estado = 'elige', elegido = null, puesto = '', off = null, modal = null;
  const cup = () => delCuadro(env.tour).includes(n);
  function pinta(what = 'state') {
    const t = env.mesa(n), x = env.tablero(n);
    if (!t) { modal?.close(); return; }
    if (what === 'tick') { relojes(env, modal.el ?? document); const undo = env.host?.undo; if (undo?.n === n) { const b = poner.querySelector('[data-act="deshacer"] .btn__label'); if (b) b.textContent = `Deshacer (${Math.max(0, Math.ceil((undo.until - env.now()) / 1000))})`; } return; }
    const fin = t.state === 'done', r = env.host?.results.find((one) => one.n === n) ?? null, undo = env.host?.undo?.n === n ? env.host.undo : null, parado = t.state === 'paused';
    const lado = (node, id, c, k) => { const p = env.person(id), on = t.state === 'playing' && x?.t === c; node.className = `ta-una__p${on ? ' es-turno' : ''}`; mount(node, h('span.ta-mira__c', Cara(p), rey(c)), Nombre(p), fin ? null : Reloj(env, n, k)); };
    lado(lados[0], t.black, 'b', 1); lado(lados[1], t.white, 'w', 0);
    if (x && puesto !== `${x.b}${x.t}`) { puesto = `${x.b}${x.t}`; board.set({ ...posDe(x), turn: x.t }); }
    sigan.hidden = fin || t.state === 'saved';
    mount(sigan, h('h3', 'Que sigan'), h('div.ta-una__b',
      Button({ label: parado ? 'Que siga su reloj' : 'Parar su reloj', icon: parado ? 'jugar' : 'pausa', variant: 'info', dataset: { act: 'reloj' }, onClick: () => env.table(n, parado ? 'resume' : 'pause') }),
      Button({ label: '2 minutos más', icon: 'reloj', variant: 'info', dataset: { act: 'mas-tiempo' }, onClick: () => env.table(n, 'time') }),
      Button({ label: 'Dejarla para otro día', icon: 'calendario', variant: 'secondary', dataset: { act: 'guardar' }, onClick: async () => { if (await env.table(n, 'save')) modal.close(); } })),
    h('p', parado ? `El reloj vuelve solo a los ${TIMINGS.tablePauseMs / 60_000} minutos.` : 'Con 2 minutos más, la ronda puede durar 4 más.'));
    const gana = (id, c) => h('button.ta-res', { type: 'button', class: `es-${c}`, dataset: { act: `gana-${c}` }, 'on:click': () => { elegido = c; estado = 'pregunta'; pinta(); poner.querySelector('.btn--primary, .btn')?.focus(); } }, rey(c), h('span', h('small', 'Gana'), Nombre(env.person(id))));
    const nombre = (c) => env.person(c === 'w' ? t.white : t.black).name;
    if (undo) mount(poner, h('h3', r?.won === 'draw' ? 'Tablas' : r ? `Gana ${nombre(r.won)}` : 'Resultado puesto'), h('div.ta-una__s', Button({ label: `Deshacer (${Math.max(0, Math.ceil((undo.until - env.now()) / 1000))})`, icon: 'recargar', variant: 'secondary', dataset: { act: 'deshacer' }, onClick: async () => { if (await env.table(n, 'undo')) { estado = 'elige'; pinta(); } } })), h('p', 'La partida está solo en pausa: aún no se ha cerrado nada.'));
    else if (estado === 'pregunta') mount(poner, h('h3', elegido === 'draw' ? '¿Tablas?' : `¿Gana ${nombre(elegido)}?`), h('p', fin ? 'Los puntos se rehacen solos. Las monedas no se tocan.' : 'La partida se acaba aquí.'),
      h('div.ta-una__s', Button({ label: 'Volver', variant: 'secondary', dataset: { act: 'no' }, onClick: () => { estado = 'elige'; pinta(); } }), Button({ label: elegido === 'draw' ? 'Sí, tablas' : `Sí, gana ${nombre(elegido)}`, icon: 'check', dataset: { act: 'si' }, onClick: async () => { await env.table(n, 'result', { result: elegido }); estado = 'elige'; pinta(); } })));
    else mount(poner, h('h3', fin ? `${r?.won === 'draw' ? 'Han quedado en tablas' : r ? `Ha ganado ${nombre(r.won)}` : 'Ha acabado'}. Cambiar el resultado` : 'O poner el resultado'),
      h('div.ta-una__r', { class: { 'tam-sin-tablas': cup() } }, gana(t.white, 'w'), cup() ? null : h('button.ta-res.es-tablas', { type: 'button', dataset: { act: 'tablas' }, 'on:click': () => { elegido = 'draw'; estado = 'pregunta'; pinta(); poner.querySelector('.btn')?.focus(); } }, h('span', h('b', 'Tablas'), h('small', 'Medio punto'))), gana(t.black, 'b')),
      h('p', cup() ? 'En el cuadro no hay tablas: si empatan, juegan otra partida cortita.' : 'Lo puedes cambiar hasta la ronda siguiente.'));
    env.encoge(modal?.el ?? document.getElementById('overlay-root') ?? document.body, 14);
  }
  modal = openModal({ title: nombreDe(env, n), size: 'xl', class: 'ta-una', content: h('div.ta-una__in', { style: COLORES }, h('div.ta-una__iz', lados[0], caja, lados[1]), h('div.ta-una__de', sigan, poner)), onClose: () => { off?.(); board.destroy(); } });
  off = env.alCambiar(pinta);
  pinta();
  return modal;
}

/**
 * Los resultados de la ronda recién acabada (`host.last`: entre rondas, al acabar el día y con el cuadro recién hecho), con «Cambiar»: se puede hasta que
 * empieza la ronda siguiente (§6.4). Los puntos se rehacen solos; las monedas no se tocan. En el cuadro no hay tablas.
 */
export function abrirResultados(env) {
  const caja = h('div.ta-resultados', { style: COLORES });
  let abierta = null, modal = null;
  const nombre = (id) => (id === null || id === undefined ? 'Jugador eliminado' : env.person(id).name);
  function pinta() {
    const last = env.host?.last ?? [];
    if (!last.length) { mount(caja, h('p', 'Ya ha empezado lo siguiente: estos resultados ya no se pueden cambiar.')); return; }
    const foco = caja.contains(document.activeElement) ? document.activeElement.closest('li')?.dataset.n : null;
    mount(caja, h('p', 'Si cambias uno, los puntos se rehacen solos. Las monedas no se tocan.'), h('ul.ta-resultados__l', last.map((r) => {
      const que = r.won === 'draw' ? 'Tablas' : `Gana ${nombre(r.won === 'w' ? r.white : r.black)}`;
      const pon = (res, label) => Button({ label, size: 'sm', variant: 'secondary', disabled: r.won === res, dataset: { act: `pon-${res}` }, onClick: async () => { if (await env.table(r.n, 'result', { result: res })) { abierta = null; pinta(); } } });
      return h('li', { dataset: { n: r.n }, class: { 'es-abierta': abierta === r.n } }, h('span.ta-resultados__q', h('b', r.cup ? 'Del cuadro' : `Tablero ${r.n}`), h('span', `${nombre(r.white)} y ${nombre(r.black)}`)), h('em', que),
        abierta === r.n ? h('span.ta-resultados__o', pon('w', `Gana ${nombre(r.white)}`), r.cup ? null : pon('draw', 'Tablas'), pon('b', `Gana ${nombre(r.black)}`))
          : Button({ label: 'Cambiar', ariaLabel: `Cambiar el resultado de ${nombre(r.white)} y ${nombre(r.black)}`, size: 'sm', variant: 'ghost', icon: 'recargar', dataset: { act: 'cambiar' }, onClick: () => { abierta = r.n; pinta(); caja.querySelector('.ta-resultados__o .btn:not([disabled])')?.focus(); } }));
    })));
    if (foco) caja.querySelector(`li[data-n="${foco}"] .btn:not([disabled])`)?.focus({ preventScroll: true });
  }
  const off = env.alCambiar((what) => { if (what !== 'tick') pinta(); });
  modal = openModal({ title: 'Resultados de la ronda', size: 'lg', class: 'ta-resultados-modal', content: caja, onClose: off });
  pinta();
  return modal;
}

/** Con una sola pantalla: los tableros, en una ventana. Aquí sí hay nombres y resultados: se abre a propósito. */
export function abrirPartidas(env) {
  const tarjetas = Tarjetas(env), caja = h('div.ta-partidas', { style: COLORES }), pie = h('div.ta-partidas__pie');
  const pinta = (what = 'state') => { if (what === 'tick') { tarjetas.tick(); return; } tarjetas.update(); mount(pie, env.tour.tables.length ? null : h('p', 'Ahora no hay partidas en juego.'), env.host?.last?.length ? Button({ label: 'Resultados de la ronda', icon: 'recargar', variant: 'secondary', size: 'sm', dataset: { act: 'resultados' }, onClick: () => abrirResultados(env) }) : null, env.host?.cut ? Button({ label: '¿Por qué estas cuatro?', icon: 'ayuda', variant: 'secondary', size: 'sm', dataset: { act: 'porque' }, onClick: () => abrirPorque(env) }) : null); env.encoge(caja, 14); };
  caja.append(tarjetas.el, pie);
  const off = env.alCambiar(pinta), modal = openModal({ title: 'Las partidas', size: 'xl', class: 'ta-partidas-modal', content: caja, onClose: off });
  pinta();
  return modal;
}

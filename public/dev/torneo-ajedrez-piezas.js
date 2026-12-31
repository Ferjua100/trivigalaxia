// Torneo de ajedrez · LAS PIEZAS COMUNES pintadas con LOS EJEMPLOS, sin servidor (paso 0). Para quien haga las pantallas: cómo se pasa de un `ct_state`
// (o de un `ct_boards`) a cada pieza de /js/ui/torneo-ajedrez/piezas.js.
//   /dev/torneo-ajedrez-piezas.html                 el índice de los ejemplos y el cuadro en cada estado
//   ?ej=<nombre>                                    un ejemplo: su cuadro (tumbado, de pie y pequeño), sus mesas, lo suyo y el mensaje
//   ?tableros=<nombre>                              un `ct_boards`, con sus relojes
//   &letra=grande|facil · &contraste=alto · &quieto=1
import { h, mount } from '/js/core/dom.js';
import { Cara, encogeNombre } from '/js/ui/torneo/piezas.js';
import { Cuadro, Dias, Hechos, anima, corona, chapa, copaAjedrez, cuadroDe, cuantos, diasDe, ganadas, hechos, medalla, mini, nombreMedalla, pasa, persona, piezasCss, rey, reloj } from '/js/ui/torneo-ajedrez/piezas.js';
import { BOARDS, EXAMPLES, INFO, peopleOf } from './torneo-ajedrez-ejemplos.js';

const q = new URLSearchParams(location.search), main = document.getElementById('view'), root = document.documentElement;
root.classList.toggle('large-text', q.get('letra') === 'grande'); root.classList.toggle('dyslexia', q.get('letra') === 'facil'); root.classList.toggle('high-contrast', q.get('contraste') === 'alto');
root.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);
await piezasCss();

const caja = (title, ...kids) => h('section.tp__caja', h('h2', title), kids), uno = (node, text) => h('div.tp__uno', node, text ? h('small', text) : null);
const nombres = (msg) => { const by = new Map(peopleOf(msg).map((p) => [p.id, p.username])); return (id) => by.get(id) ?? '—'; };
/** El cuadro de un ejemplo, en las cuatro maneras. Con `yo`, su casilla lleva «Tú». */
function cuadros(msg, { grande = false } = {}) {
  const o = { ...cuadroDe(msg.tour, peopleOf(msg), { yo: msg.you?.id ?? null }), animado: false };
  if (grande) return h('div.tp__grande', Cuadro(o));
  return h('div.tp__fila', uno(Cuadro(o), o.solo ? 'una sola partida (`solo`)' : 'tumbado'), o.solo ? null : uno(Cuadro({ ...o, alto: true }), 'de pie (`alto`)'), uno(Cuadro({ ...o, mini: true }), 'pequeño (`mini`)'));
}
function tableros(boards, msg = null) {
  const name = msg ? nombres(msg) : () => '', table = (n) => msg?.tour.tables.find((x) => x.n === n);
  return h('div.tp__fila', boards.tables.map((x) => h('div.tp__tablero', h('b', `Tablero ${x.n}`), mini({ ...x, label: `Tablero ${x.n}.${table(x.n) ? ` Blancas, ${name(table(x.n).white)}; negras, ${name(table(x.n).black)}.` : ''}${x.k ? ' Jaque.' : ''}` }),
    h('span', reloj(x.c[0], { on: x.t === 'w' }), reloj(x.c[1], { on: x.t === 'b' })))));
}

function ejemplo(name) {
  const msg = EXAMPLES[name], { tour, you, host } = msg, n = nombres(msg), gente = peopleOf(msg).map(persona), quien = (id) => gente.find((p) => p.id === id);
  const lo = you ? [`Estado: ${you.state}`, you.half !== undefined ? cuantos(you.half / 2) : ganadas(you.wins), `le quedan ${you.left[0] === you.left[1] ? you.left[0] : `${you.left[0]} o ${you.left[1]}`} partidas`,
    you.rival ? `con ${n(you.rival)}, con ${you.colour === 'w' ? 'blancas' : 'negras'}` : null, you.cup ? `en el cuadro: ${you.cup}` : null, you.tied ? 'empató con alguien que entra' : null, you.can ? '¡puede llegar a semifinales!' : null, you.missed ? `se ganó el sitio y jugó ${you.missed.by.map(n).join(' y ')}` : null].filter(Boolean) : [];
  const last = you?.log.findLast((l) => l.moves), medal = you?.cup === 'silver' ? 2 : you?.cup === 'bronze' ? 3 : null;
  return [h('p', h('a', { href: '?' }, '← todos los ejemplos'), ` · ${INFO[name].role} · torneo «${INFO[name].tour}»`), h('h1', name), h('p', INFO[name].about),
    caja(`El momento: ${tour.phase} (${tour.stage}), ronda ${tour.round} de ${tour.rounds ?? '?'}${tour.paused ? ` · en pausa (${tour.paused.by})` : ''}${tour.reveal ? ' · las caras están volando en la pizarra' : ''}`,
      tour.cup || tour.round >= 2 ? cuadros(msg) : h('p', 'Aún no se enseña el cuadro.'), tour.cup?.why ? h('p.tp__datos', `Había empate a puntos: lo deshizo «${tour.cup.why}».`) : null),
    tour.days ? caja('El calendario', Dias(diasDe(tour.days), { hechas: tour.days.findIndex((d) => d.rounds.includes(tour.round) || (tour.stage === 'semis' && d.semis) || (tour.stage === 'final' && d.final)) })) : null,
    tour.tables.length ? caja(`Las mesas (${tour.tables.length})${tour.resting ? ` · descansa ${n(tour.resting)}` : ''}`, h('p.tp__datos', tour.tables.map((x) => `Tablero ${x.n}: ${n(x.white)} y ${n(x.black)} (${x.state})`).join(' · '))) : null,
    you ? caja(`Lo suyo: ${n(you.id)}`, h('div.tp__fila', uno(h('span.tp__copa', Cara(quien(you.id))), null), medal ? uno(h('span.tp__medalla', medalla(medal)), nombreMedalla(medal)) : null, tour.champion === you.id ? uno(h('span.tp__copa', copaAjedrez({ animated: true })), '¡La Copa de Ajedrez es tuya!') : null,
      h('p.tp__datos', lo.map((x, i) => [i ? ' · ' : '', h('b', x)])), last ? Hechos(hechos(last.moves, last.colour, { gana: last.got === 2 })) : null)) : null,
    host ? caja('Lo del docente', h('p.tp__datos', [`${host.all.filter((p) => p.here).length} de ${host.all.length} han entrado`, host.key?.length ? `conviene esperar a ${host.key.map(n).join(' y ')}` : null, host.today ? `lo de hoy: unos ${host.today.minutes} minutos` : null,
      host.missing ? `falta ${host.missing.ids.map(n).join(' y ')} (${host.missing.what}); entraría ${host.missing.next.map(n).join(' y ') || 'nadie'}` : null, host.cut?.out.length ? host.cut.out.map((o) => `los rivales de ${n(host.cut.last)} suman ${cuantos(o.last)}; los de ${n(o.id)}, ${cuantos(o.own)}`).join(' · ') : null].filter(Boolean).join(' · '))) : null,
    caja('El mensaje', h('pre', JSON.stringify(msg)))];
}

const ESTADOS = [['entre-pizarra', 'vacío: la meta entre rondas'], ['cuadro-pizarra', 'recién hecho'], ['una-semifinal-acabada', 'una semifinal acabada'], ['cortita-anuncio', 'cortita, anunciada'], ['cuadro-una-guardada', 'una guardada a medias'], ['cuadro-con-hueco', 'falta una persona'],
  ['cuadro-con-dos-huecos', 'faltan dos'], ['cuadro-final-pizarra', 'ya hay finalistas'], ['ceremonia-pizarra', 'con la Copa'], ['cuadro-solo', 'con 7 personas: solo la final'], ['amigos-copa', 'solo la final, con la Copa']];
function indice() {
  return [h('h1', 'Torneo de ajedrez: las piezas comunes, con los ejemplos'), h('p', 'Todo sale de /dev/torneo-ajedrez-ejemplos.js y de /js/ui/torneo-ajedrez/piezas.js, sin servidor.'),
    caja('El cuadro, en cada estado', h('div.tp__fila', ESTADOS.map(([name, text]) => uno(h('a', { href: `?ej=${name}`, aria: { label: text } }, Cuadro({ ...cuadroDe(EXAMPLES[name].tour, peopleOf(EXAMPLES[name])), animado: false })), text)))),
    caja('De pie y pequeño', h('div.tp__fila', ['cuadro-pizarra', 'una-semifinal-acabada', 'ceremonia-pizarra'].map((name) => uno(Cuadro({ ...cuadroDe(EXAMPLES[name].tour, peopleOf(EXAMPLES[name]), { yo: 104 }), alto: true, animado: false }), name)),
      ['entre-pizarra', 'una-semifinal-acabada', 'cuadro-con-hueco', 'cuadro-solo'].map((name) => uno(Cuadro({ ...cuadroDe(EXAMPLES[name].tour, peopleOf(EXAMPLES[name])), mini: true, animado: false }), name)))),
    caja('Sueltas', h('div.tp__fila', h('span.tp__reyes', rey('w'), rey('b'), reloj(301_000), reloj(190_000, { on: true }), reloj(38_000, { on: true })), chapa(), h('span.tp__medalla', medalla(2)), h('span.tp__medalla', medalla(3)), h('span.tp__copa', copaAjedrez()))),
    caja('Los tableros en pequeño (`ct_boards`)', h('ul.tp__indice', Object.keys(BOARDS).map((name) => h('li', h('a', { href: `?tableros=${name}` }, name), ' ', h('small', INFO[name].about))))),
    caja(`Los ${Object.keys(EXAMPLES).length} ejemplos`, h('ul.tp__indice', Object.keys(EXAMPLES).map((name) => h('li', h('a', { href: `?ej=${name}` }, name), ' ', h('small', `(${INFO[name].role}) ${INFO[name].about}`)))))];
}

const ej = q.get('ej'), tb = q.get('tableros');
if (ej && q.has('vuela')) {          // el movimiento: las caras vuelan desde abajo, pasa quien gana y la Copa
  const msg = EXAMPLES[ej], gente = peopleOf(msg).map(persona), cuadro = Cuadro(cuadroDe(msg.tour, peopleOf(msg))), fila = h('div.tp__fila', gente.map((p) => h('span', { style: { width: '3rem' }, dataset: { p: p.id } }, Cara(p))));
  mount(main, h('div.tp', h('h1', ej), h('div.tp__grande', cuadro), fila));
  if (msg.tour.champion) corona(cuadro); else if (msg.tour.cup?.semis?.some((g) => g.won)) pasa(cuadro); else anima(cuadro, { desde: (id) => fila.querySelector(`[data-p="${id}"] .tor-cara`) });
} else mount(main, h('div.tp', EXAMPLES[ej] ? ejemplo(ej) : BOARDS[tb] ? [h('p', h('a', { href: '?' }, '← todos los ejemplos')), h('h1', tb), h('p', INFO[tb].about), caja('Los tableros', tableros(BOARDS[tb]))] : indice()));
encogeNombre(main);
await document.fonts.ready;
window.listo = true;

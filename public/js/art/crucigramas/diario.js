// TriviGalaxia · Arte — CRUCIGRAMAS: el diario (calendario del mes) y la postal de «enviar a un amigo».
// Estilos: ./diario.css (CRU_DAILY_CSS) y ./atlas.css por el matasellos. Interfaz: docs/CRUCIGRAMAS.md, «Arte».
import { h } from '../../core/dom.js';
import { root, P, C, R, g, defs, starD, stroke, rng, f } from '../core.js';
import { icon } from '../icons.js';
import { avatarEl } from '../avatars.js';
import { mapInfo, mapStampEl, applyMapPalette } from './mapas.js';
import { mapIconEl } from './iconos.js';
import { guideMapEl } from '../guias/gorros.js';
import { postmarkEl } from './atlas.js';
import { kit } from './kit.js';

export const CRU_DAILY_CSS = '/js/art/crucigramas/diario.css';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = [['L', 'Lunes'], ['M', 'Martes'], ['X', 'Miércoles'], ['J', 'Jueves'], ['V', 'Viernes'], ['S', 'Sábado'], ['D', 'Domingo']];
const estrella = (ganada) => { const s = root('0 0 24 24', { cls: 'cru-dia__estrella' }); s.append(P(starD(12, 12.6, 10.4, 5), ganada ? '#FFB800' : '#FFFFFF', stroke(ganada ? '#8A4E00' : '#C4A46C', 2.4))); return s; };

/** Cabecera ilustrada del mes: cuatro paisajes, uno por estación, con el detalle del mes. 720 × 170. */
export function monthArtEl(month) {
  const d = defs(), k = kit(d), s = root('0 0 720 170', { cls: 'cru-mes__dibujo' }), q = rng(`mes${month}`), out = [];
  s.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  const est = month === 12 || month <= 2 ? 0 : month <= 5 ? 1 : month <= 8 ? 2 : 3;
  const cielo = [['#5B7FC4', '#BFD6F2', '#F7E4E8'], ['#6FC3EE', '#BDE8F5', '#E9F9DC'], ['#35B4E8', '#9FE1F5', '#FFF0C0'], ['#F08A4B', '#FFC27A', '#FFE7B8']][est];
  const suelo = [['#DCE9F7', '#FFFFFF'], ['#7CCB6A', '#A9DE78'], ['#F2CF8C', '#FFE3A8'], ['#B9653A', '#D98A4A']][est];
  out.push(R(0, 0, 720, 170, 0, d.lin([cielo[0], [0.6, cielo[1]], [1, cielo[2]]])), k.halo(590, 46, 110, '#FFF6CF', 0.95), C(590, 46, 26, '#FFF3C2'));
  if (est === 2) out.push(R(0, 104, 720, 40, 0, k.vv('#3FA9D6', '#7FD6E8')), P('M40 116h50M200 124h70M420 114h60M610 126h50', null, stroke('#FFFFFF', 3, { opacity: 0.7 })), P('M330 108L352 60L374 108Z', '#FFFFFF', k.o('#8FA3B8', 3)), P('M322 110H382L372 122H332Z', k.v('#F0566F'), k.o('#A82038', 3)));
  else out.push(P('M0 120Q90 60 180 104T380 84T560 104T720 76V170H0Z', suelo[0], { opacity: 0.75 }));
  out.push(P('M0 146Q180 112 360 140T720 128V170H0Z', suelo[1]), k.nube(150, 40, 0.42), k.nube(420, 30, 0.34));
  if (est === 0) { out.push(k.pino(70, 156, 0.42, '#3F8F73'), k.pino(130, 160, 0.3, '#3F8F73'), k.pino(660, 156, 0.4, '#3F8F73'), g({ transform: 'translate(-115 0)' }, [k.sombra(330, 158, 34, 5, 0.2), C(330, 140, 22, k.r('#FFFFFF'), k.o('#A9BBD6', 3)), C(330, 106, 16, k.r('#FFFFFF'), k.o('#A9BBD6', 3)), k.cara(330, 104, 0.6), P('M314 92H346M320 92V76H340V92', '#3E3488', k.o('#1F1850', 3)), P('M314 120Q330 128 346 120L350 134', null, stroke('#F0566F', 7))]), Array.from({ length: 34 }, () => C(q.r(0, 720), q.r(4, 160), q.r(1.6, 3.6), '#FFFFFF', { opacity: 0.9 }))); if (month === 12) out.push(P(starD(70, 60, 11, 5), '#FFD23F', k.o('#C98A00', 2)), [[58, 118], [82, 130], [66, 100]].map(([x, y], i) => C(x, y, 4.5, ['#F0566F', '#FFC23C', '#46B9D6'][i]))); }
  if (est === 1) out.push(k.arbol(90, 158, 0.52, month === 3 ? '#FF9EC0' : '#6FC46A'), k.arbol(640, 156, 0.46, '#7CCB6A'), Array.from({ length: 14 }, (_, i) => k.flor(180 + i * 32, 150 + (i % 3) * 7, 0.7, ['#FF8FB1', '#FFFFFF', '#FFD166', '#8FA9F2'][i % 4])), k.gato(480, 150, 0.6, '#F2A65A'));
  if (est === 2) out.push(P('M560 168L590 74', null, k.o('#8E5E40', 6)), P('M528 88Q560 40 640 76Z', k.v('#F0566F'), k.o('#A82038', 3)), P('M552 74Q566 56 590 62L584 82ZM606 64Q628 68 640 76L608 80Z', '#FFFFFF'), C(150, 146, 15, k.r('#FFFFFF'), k.o('#8FA3B8', 3)), P('M150 131Q140 146 150 161M136 142Q150 150 164 142', null, stroke('#F0566F', 4)), P(starD(250, 154, 13, 6), '#FF8A4A', k.o('#B9501E', 3)), k.gaviota(470, 140, 0.5));
  if (est === 3) out.push(k.arbol(90, 158, 0.52, '#E2743C'), k.arbol(640, 156, 0.46, '#F2A632'), Array.from({ length: 20 }, () => P('M0 0Q-7-6 0-15Q7-6 0 0Z', q.pick(['#E2563F', '#F2A632', '#C9743C']), { transform: `translate(${f(q.r(20, 700))} ${f(q.r(30, 164))}) rotate(${q.i(0, 360)})` })), P('M320 156Q306 132 330 128Q352 122 372 128Q396 132 380 156Q350 164 320 156Z', k.v('#F2853C'), k.o('#B9501E', 3)), P('M350 126V158M336 130Q328 144 338 158M364 130Q372 144 362 158M350 126Q350 116 358 112', null, stroke('#B9501E', 3)));
  const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) s.append(n); };
  s.append(d.el); put(out);
  return s;
}

/**
 * Calendario del mes, como un taco de pared.
 * @param {{ today: string, month: string, days: Array<{ day, map, stars, onTime, started }>, streak?: { current, best }, prev?: string|null, next?: string|null }} data   la respuesta de GET /api/crosswords/daily
 * @param {{ onOpen?: (day) => void, onMonth?: (month) => void }} [o]
 */
export function calendarArt(data, { onOpen, onMonth } = {}) {
  const [anio, mes] = data.month.split('-').map(Number), total = new Date(Date.UTC(anio, mes, 0)).getUTCDate(), hueco = (new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay() + 6) % 7;
  const porDia = new Map(data.days.map((d) => [d.day, d])), hechos = data.days.filter((d) => d.stars).length;
  const flecha = (a, label, d) => h('button.cru-mes__flecha', { type: 'button', disabled: !a, aria: { label }, 'on:click': () => onMonth?.(a) }, (() => { const s = root('0 0 24 24', { size: null }); s.append(P(d, null, { stroke: 'currentColor', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); return s; })());
  const celdas = [];
  for (let n = 1; n <= total; n++) {
    const day = `${data.month}-${String(n).padStart(2, '0')}`, d = porDia.get(day), hoy = day === data.today;
    const estado = d?.stars ? 'hecho' : hoy ? 'hoy' : d ? 'pendiente' : 'futuro';
    const nombre = d ? mapInfo(d.map)?.name : '';
    const texto = `${DIAS[(hueco + n - 1) % 7][1]} ${n}${hoy ? ', hoy' : ''}. ${d ? `${nombre}. ${d.stars ? `Hecho, ${d.stars} de 3 estrellas${d.onTime ? ', en su día' : ''}` : d.started ? 'A medias' : 'Por hacer'}` : 'Aún no ha llegado'}`;
    const b = h('button.cru-dia', { type: 'button', class: [`es-${estado}`, { 'es-hoy': hoy, 'a-medias': d?.started && !d.stars, 'a-tiempo': d?.onTime }], disabled: !d, aria: { label: texto, current: hoy ? 'date' : null }, style: n === 1 ? { gridColumnStart: hueco + 1 } : null, 'on:click': () => onOpen?.(day) },
      h('span.cru-dia__n', String(n)), d ? h('span.cru-dia__dibujo', mapIconEl(d.map, { size: null })) : null, d?.stars ? h('span.cru-dia__estrellas', [1, 2, 3].map((i) => estrella(i <= d.stars))) : hoy ? h('span.cru-dia__jugar', '¡Hoy!') : null);
    celdas.push(b);
  }
  return h('section.cru-mes', { aria: { label: `Calendario de ${MESES[mes - 1]} de ${anio}` } },
    h('div.cru-mes__anillas', { aria: { hidden: 'true' } }, Array.from({ length: 8 }, () => h('i'))),
    h('div.cru-mes__cabecera', monthArtEl(mes), h('div.cru-mes__titulo', flecha(data.prev, 'Mes anterior', 'M15 4L7 12L15 20'), h('h2', `${MESES[mes - 1][0].toUpperCase()}${MESES[mes - 1].slice(1)} ${anio}`), flecha(data.next, 'Mes siguiente', 'M9 4L17 12L9 20'))),
    h('div.cru-mes__semana', { aria: { hidden: 'true' } }, DIAS.map(([l]) => h('span', l))),
    h('div.cru-mes__dias', celdas),
    h('p.cru-mes__pie', h('b', `${hechos} de ${total}`), ' este mes'));
}

/** Tira de la racha del diario: los siete pasos hasta el cofre. */
export function streakArt({ current = 0, best = 0, nextChestIn = 0, every = 7 }) {
  const hecho = every - nextChestIn;
  return h('section.cru-racha', { aria: { label: `Racha de ${current} ${current === 1 ? 'día' : 'días'}. Tu mejor racha: ${best}. ${nextChestIn === 1 ? 'Falta 1 día' : `Faltan ${nextChestIn} días`} para el cofre` } },
    h('div.cru-racha__llama', { aria: { hidden: 'true' } }, icon('racha', { size: null }), h('b', String(current))),
    h('div.cru-racha__texto', h('b', current === 1 ? '1 día seguido' : `${current} días seguidos`), h('span', `Tu mejor racha: ${best}`)),
    h('div.cru-racha__pasos', { aria: { hidden: 'true' } }, Array.from({ length: every }, (_, i) => h('span', { class: { 'es-hecho': i < hecho, 'es-cofre': i === every - 1 } }, i === every - 1 ? icon('cofre-plata', { size: null }) : ''))));
}

/** Un crucigrama en miniatura. @param {number[]} rows largo de cada fila @param {number[]} at casilla de cada fila que cae en la columna secreta */
export function miniCrosswordEl(rows, at) {
  const s = root('0 0 90 60', { cls: 'cru-carta__mini' }), a = 90 / 11, b = Math.min(a, 60 / rows.length), col = Math.max(...at);
  const x = (90 - a * Math.max(...rows.map((n, i) => col - at[i] + n))) / 2;       // centrado
  rows.forEach((n, i) => { for (let c = 0; c < n; c++) s.append(R(x + (col - at[i] + c) * a + 0.6, i * b + 0.6, a - 1.2, b - 1.2, 1.6, c === at[i] ? '#FFCB2E' : '#FFFFFF', stroke(c === at[i] ? '#9A5A00' : '#8E6A44', 0.9))); });
  return s;
}

/**
 * Postal de un crucigrama enviado.
 * @param {{ map: string, title: string, friend: { name: string, avatar: string, guide?: string }, side?: 'to'|'from', state?: 'new'|'pending'|'started'|'done'|'expired',
 *           mine?: { stars, helps }|null, theirs?: { stars, helps }|null, gesture?: string|null, note?: string, rows?: number[], at?: number[], actions?: Node[] }} o
 *   secret: es un mensaje secreto; { text } si ya se puede leer (y entonces sale en lugar del crucigrama en miniatura), sin comparar resultados
 *   side: 'to' se envía a… · 'from' lo envía… (en el sello, con el gorro del mapa, el guía de quien lo envía) · rows y at: el crucigrama en miniatura (miniCrosswordEl) · note: línea pequeña (caduca, quedan…)
 */
export function sendCardArt({ map, title, friend, side = 'to', state = 'pending', mine = null, theirs = null, gesture = null, note = '', rows = [5, 6, 4, 7, 5], at = [2, 3, 1, 4, 0], secret = null, actions = [] }) {
  const foto = h('div.cru-carta__foto'); mapStampEl(map).then((s) => foto.prepend(s)).catch(() => {});
  const marca = (quien, r) => h('div.cru-carta__marca', h('b', quien), r ? h('span.cru-carta__estrellas', { role: 'img', aria: { label: `${r.stars} de 3 estrellas` } }, [1, 2, 3].map((i) => estrella(i <= r.stars))) : h('span.cru-carta__espera', '· · ·'), h('small', r ? (r.helps ? `${r.helps} ${r.helps === 1 ? 'ayuda' : 'ayudas'}` : 'Sin ayudas') : 'Aún no'));
  const el = h('article.cru-carta', { class: `es-${state}` },
    foto,
    h('div.cru-carta__lado',
      h('div.cru-carta__sellos', { aria: { hidden: 'true' } }, h('span.cru-carta__sello', guideMapEl(map, { guide: side === 'from' ? friend.guide ?? 'lumi' : undefined, size: null, mood: 'happy' })), state === 'pending' && side === 'to' ? null : postmarkEl(state === 'done' ? 'HECHO' : state === 'expired' ? 'CADUCADO' : 'CORREO', { color: '#2F4A8E' })),
      h('p.cru-carta__de', side === 'to' ? 'Para' : 'De parte de'), h('p.cru-carta__amigo', { class: { 'es-largo': friend.name.length > 8 } }, h('span.cru-carta__avatar', avatarEl(friend.avatar, { size: null })), h('b', friend.name)),
      h('p.cru-carta__titulo', title),
      secret ? (secret.text ? h('p.cru-carta__dicho', `«${secret.text}»`) : miniCrosswordEl(rows, at)) : state === 'done' ? h('div.cru-carta__marcas', marca('Tú', mine), marca(friend.name, theirs)) : miniCrosswordEl(rows, at),
      gesture ? h('p.cru-carta__gesto', gesture) : null, note ? h('p.cru-carta__nota', note) : null),
    actions.length ? h('div.cru-carta__acciones', actions) : null);
  applyMapPalette(el, map);
  return el;
}

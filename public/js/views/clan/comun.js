// Lo que comparten las pantallas de «Mi clan» (docs/CLAN.md §18): la cabecera con sus pestañas, la bienvenida, las barras, una misión y los dos iconos que son solo de aquí.
import { TRIVIA_NAME } from '/shared/constants.js';
import { h } from '/js/core/dom.js';
import { Button, IconButton, SpeechBubble, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { guideEl } from '/js/art/guias/index.js';
import { ws } from '/js/core/ws.js';
import { P, root } from '/js/art/core.js';
import { escudoEl } from '/js/art/clan/escudo.js';
import { rememberClan } from '/js/core/clan.js';

const WIDE = matchMedia('(min-width: 64rem)');
/** ¿Cabe todo a la vez? Entonces el chat va al lado, y no hay pestañas. */
export const wide = () => WIDE.matches;
/** fn() cuando se pasa de una cosa a la otra (girar una tableta) → quitar */
export const onWide = (fn) => { WIDE.addEventListener('change', fn); return () => WIDE.removeEventListener('change', fn); };

export const bocadillo = (size = 24) => { const s = root('0 0 24 24', { size }); s.append(P('M4 3.5H20Q22.5 3.5 22.5 6V14.5Q22.5 17 20 17H12L6.5 21.5V17H4Q1.5 17 1.5 14.5V6Q1.5 3.5 4 3.5Z', '#7BE7F7', { stroke: '#0B4F6E', 'stroke-width': 1.7, 'stroke-linejoin': 'round' }), P('M6 8.5H18M6 12H14', null, { stroke: '#0B4F6E', 'stroke-width': 2, 'stroke-linecap': 'round' })); return s; };
export const mano = (size = 26) => { const s = root('0 0 24 24', { size }); s.append(P('M7.2 13V6.2a1.5 1.5 0 0 1 3 0V11 4.3a1.5 1.5 0 0 1 3 0V11 5.2a1.5 1.5 0 0 1 3 0V12 8.3a1.5 1.5 0 0 1 3 0V15.5c0 4-2.7 6.7-6.400 6.700-2.900 0-4.700-1.200-6.100-3.600L3.900 14.300c-.900-1.600 1.200-3 2.300-1.600Z', '#FFD9B0', { stroke: '#7A3B16', 'stroke-width': 1.6, 'stroke-linejoin': 'round' })); return s; };
export const cara = (who, size = 40) => h('span.clan-cara', { aria: { hidden: 'true' } }, avatarEl(who.avatar ?? 'lumi', { size, frame: who.frame && who.frame !== 'basico' ? who.frame : null }));
export const barra = (percent, { label = null, mision = false } = {}) => h('span.clan-barra', { class: { 'es-mision': mision }, ...(label ? { role: 'progressbar', aria: { label, valuemin: 0, valuemax: 100, valuenow: percent } } : { aria: { hidden: 'true' } }) }, h('i', { style: { width: `${Math.max(percent, percent ? 6 : 0)}%` } }));

const ZONE = 'Europe/Madrid', hour = new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', timeZone: ZONE }), dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }), weekday = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: ZONE });
/** Hasta cuándo se vota: «Vota hasta las 11:05.», «Vota hasta mañana.», «Vota hasta el jueves.» Las que acaban a las 0:00 duran hasta el final del día de antes. */
export function voteText(until, now = ws.serverNow()) {
  if (until === null) return '';
  const time = hour.format(until), midnight = /^0?0:00$/.test(time), days = Math.round((Date.parse(dayKey.format(until - 1)) - Date.parse(dayKey.format(now))) / 86_400_000);
  if (!midnight && until - now < 43_200_000) return `Vota hasta ${/^1:/.test(time) ? 'la' : 'las'} ${time}.`;
  return days <= 0 ? 'Vota hoy: es el último día.' : days === 1 ? 'Vota hasta mañana.' : `Vota hasta el ${weekday.format(until - 1)}.`;
}

const TABS = [['/clan', 'Clan', () => icon('escudo', { size: 24 })], ['/clan/chat', 'Chat', () => bocadillo(24)], ['/clan/misiones', 'Misiones', () => icon('misiones', { size: 24 })]];
/** El escudo con su nombre, su clase y su profe; a quien está en dos clases, para pasar de una a otra; y en el móvil, las pestañas. `here`: su dirección. */
export function Cabecera({ ctx, clan, clans, reload }, here) {
  const go = (path) => () => ctx.navigate(path), sub = here === '/clan/gente' || (wide() && here !== '/clan');
  const pick = clans.length < 2 ? null : h('div.clan-clases', { role: 'group', aria: { label: '¿Qué clase?' } }, clans.map((c) => h('button', { type: 'button', aria: { pressed: String(c.groupId === clan.groupId) }, class: { 'es-esta': c.groupId === clan.groupId }, dataset: { clase: c.groupId }, 'on:click': () => {
    if (c.groupId === clan.groupId) return;
    ctx.sfx.play('click'); rememberClan(c.groupId);
    if (ctx.query.clase) ctx.navigate(here, { replace: true }); else reload();
  } }, c.className)));
  const head = h('header.clan-cabecera',
    sub || (!wide() && here === '/clan/chat') ? IconButton({ icon: 'back', label: 'Volver a mi clan', round: true, size: 'sm', variant: 'secondary', sound: 'back', dataset: { act: 'volver' }, onClick: go('/clan') }) : null,
    h('span.clan-cabecera__escudo', { aria: { hidden: 'true' } }, escudoEl(clan.shield, { level: clan.level })),
    h('div.clan-cabecera__texto', h('h1', clan.name), h('p', clan.named ? [h('b', clan.className), ' · '] : null, `con ${clan.teacher}`)),
    pick,
    here === '/clan' ? h('div.clan-cabecera__botones',
      clan.gate ? null : Button({ label: wide() ? 'La gente del clan' : 'Gente', icon: 'amigos', variant: 'secondary', size: 'sm', dataset: { act: 'gente' }, onClick: go('/clan/gente') }),
      wide() && !clan.teaches ? Button({ label: 'Mi clase', icon: 'clase', variant: 'secondary', size: 'sm', dataset: { act: 'clase' }, onClick: go('/mis-clases') }) : null) : null);
  if (wide() || here === '/clan/gente') return head;
  return [head, h('nav.clan-pestanas', { aria: { label: 'Mi clan' } }, TABS.map(([path, text, pic]) => h('a', { href: `#${path}`, class: { 'es-esta': path === here }, aria: { current: path === here ? 'page' : null }, 'on:click': () => ctx.sfx.play('nav') }, pic(), h('span', text))))];
}

/** La primera vez: con quién estás, quién lo lee y qué ven de ti. Hasta el «Entendido» no hay nada más. */
export function Bienvenida({ ctx, clan, reload }) {
  const go = Button({ label: '¡Entendido!', icon: 'check', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'entendido' }, onClick: async () => {
    try { await ctx.api.post(`/clan/${clan.groupId}/welcome`); } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'clan' }); return; }
    ctx.session.refresh();
    reload();
  } });
  const say = (pic, title, text) => h('li', h('span', { aria: { hidden: 'true' } }, pic), h('p', h('b', title), ' ', text));
  return { onShow: () => go.focus({ preventScroll: true }), el: h('div.clan-falta',
    h('div.clan-falta__lumi', SpeechBubble({ text: '¡Hola! Este es el clan de tu clase. Lo que jugáis lo hace crecer.', tail: 'bottom' }), guideEl({ guide: 'lumi', mood: 'wave', size: null, animated: true })),
    h('div.clan-falta__papel', h('span.clan-falta__escudo', { aria: { hidden: 'true' } }, escudoEl(clan.shield, { level: clan.level })), h('h1', clan.name),
      h('ul', say(icon('clase', { size: 34 }), 'Es solo vuestro.', `Aquí estáis solo los de ${clan.className}.`), say(icon('ojo', { size: 34 }), 'Tu profe lo lee todo.', 'Todo lo que se escribe.'),
        say(icon('perfil', { size: 34 }), 'Verán tu apodo y tu avatar.', 'Nunca tus resultados.'), say(mano(34), '¿Algo no te gusta?', 'Márcalo y tu profe lo mira.')), go)) };
}

/* ---------- misiones ---------- */
export const MISSIONS = { triatlon: 'Triatlón de juegos', galaxia: 'La vuelta a la galaxia', cabeza: 'Cabeza y cartas', repaso: 'Repaso en equipo' };
const ASKS = { triatlon: 'Partidas de los tres juegos, entre toda la clase.', galaxia: 'Aciertos en ocho planetas, entre toda la clase.', cabeza: 'Operaciones bien hechas, entre toda la clase.', repaso: 'Preguntas que antes fallasteis y ahora os salen.' };
const PART_ICONS = { trivial: 'planeta', crosswords: 'crucigrama', classics: 'corona', calc: 'cerebro', review: 'repaso' };
const LACKS = { trivial: `Falta ${TRIVIA_NAME}`, crosswords: 'Faltan crucigramas', classics: 'Faltan clásicos', calc: 'Faltan operaciones', review: 'Faltan preguntas de repaso' };

/** Una misión: qué piden, cómo va cada parte y el premio, igual para cada persona. Tocar lo que falta lleva a jugarlo. */
export function Mision(ctx, m, { short = false } = {}) {
  const left = m.parts.filter((p) => !p.done && p.href).sort((a, b) => a.percent - b.percent)[0], many = m.parts.length > 3;
  const part = (p) => h(p.href && !many ? 'a' : 'span', { class: ['clan-parte', { 'es-hecha': p.done }], href: p.href && !many ? p.href : null, aria: { label: `${p.label}: ${p.done ? 'hecho' : `${p.percent} por ciento`}` } },
    icon(many ? (p.done ? 'estrella' : 'planeta') : PART_ICONS[p.id] ?? 'planeta', { size: 28 }), many ? null : h('span', h('small', p.label), barra(p.percent, { mision: true })), !many && p.done ? icon('check', { size: 24 }) : null);
  const done = m.parts.filter((p) => p.done).length, total = Math.round(m.parts.reduce((n, p) => n + p.percent, 0) / (m.parts.length || 1));
  return h('article.clan-mision', { class: `es-${m.slot}`, dataset: { mision: m.id } },
    h('header', h('h3', m.name), h('span.clan-premio', { title: 'Lo mismo para cada persona del clan' }, icon('moneda', { size: 26 }), h('span', h('b', String(m.coins)), h('small', 'para cada uno'))), h('p', m.mineFull ? 'Has ayudado un montón. Ahora faltan los demás juegos.' : short ? null : ASKS[m.id])),
    h('div.clan-partes', { class: { 'son-muchas': many } }, m.parts.map(part)),
    many ? h('p.clan-mision__van', barra(total, { mision: true, label: m.name }), h('b', `${done} de ${m.parts.length} planetas`)) : null,
    left ? h('footer', Button({ label: many ? `Faltan aciertos en ${left.label}` : LACKS[left.id] ?? 'Jugar', size: 'sm', iconRight: 'next', dataset: { act: 'falta' }, onClick: () => ctx.navigate(left.href.slice(1)) })) : null);
}

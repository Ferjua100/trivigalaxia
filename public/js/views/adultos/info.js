// TriviGalaxia — zona de adultos · MONEDAS Y CONTENIDO y PRIVACIDAD Y SEGURIDAD.
//
//   const eco = Economia(ctx, zona);  const priv = Privacidad(ctx, zona);   (.load() al mostrarlas)
//
// Economía: solo CONSULTA (la API no tiene ajustes de economía): saldo, cómo se ganan y gastan las monedas, tope
// diario por partidas (ECONOMY.dailyGameCoinCap), últimos movimientos (wallet_log de GET /api/adults/export) y
// contenido de la cuenta (planetas y paquetes de los profes). Recuerda siempre que NO hay dinero real.

import { h, fx, fmtNumber, fmtSigned, plural } from '/js/core/dom.js';
import { Panel, Button, Currency, ProgressBar, EmptyState, LinkButton } from '/js/ui/index.js';
import { icon, planetEl } from '/js/art/index.js';
import { GAME_NAME, CONTROL, ECONOMY, SOLO_MODES, ONLINE_MODES, CHESTS, POWERUPS } from '/shared/constants.js';
import { TOURNAMENT_MODE } from '/shared/torneo/online.js';
import { findItem } from '/shared/catalog.js';
import { asPacks } from '/js/views/modos/comun.js';
import { SecHead, failBox, loadingBox, Facts, gameDayOf, fmtDate } from './comun.js';

const KIND = { pack: 'Planeta', avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título', powerup: 'Comodín', chest: 'Cofre' };

/** Texto legible del motivo de un movimiento del monedero (wallet_log.reason). */
export function walletReason(reason = '', packs = new Map()) {
  const [a, b, c, d] = String(reason).split(':');
  if (a === 'gift') return `Premio de su profe · ${CONTROL.giftReasons.find((r) => r.id === b)?.label ?? 'Monedas'}`;
  if (a === 'pack_refund') return 'Devolución · se ha borrado un paquete que tenía';
  if (a === 'shop' && c === 'custom') { const name = packs.get(`custom:${d}`); return `Tienda · Paquete de un profe${name ? ` «${name}»` : ''}`; }
  if (a === 'welcome') return 'Regalo de bienvenida';
  if (a === 'game') return `Partida · ${SOLO_MODES[b]?.name ?? 'individual'}`;
  if (a.startsWith('online_')) return `Online · ${ONLINE_MODES[a.slice(7)]?.name ?? (a === `online_${TOURNAMENT_MODE.id}` ? TOURNAMENT_MODE.name : 'partida')}`;
  if (a === 'adventure') return 'Campaña · estrellas y jefes';
  if (a === 'daily_challenge') return 'Reto diario';
  if (a === 'daily_reward') return 'Recompensa diaria';
  if (a === 'wheel') return 'Ruleta diaria';
  if (a === 'chest') return CHESTS[b]?.name ?? 'Cofre';
  if (a === 'mission') return 'Misión cumplida';
  if (a === 'missions_daily_bonus') return 'Misiones del día completas';
  // `level_<n>:camino`: lo que la cuenta recibió por un nivel que ya tenía, al llegar el Camino de niveles (docs/NIVELES.md §2.4)
  if (a.startsWith('level_')) return b === 'camino' ? `Novedad del Camino · nivel ${a.slice(6)}` : `Subida al nivel ${a.slice(6)}`;
  if (a === 'achievement') return 'Logro conseguido';
  if (a === 'shop') {
    const name = b === 'pack' ? packs.get(c) : b === 'powerup' ? POWERUPS[c]?.name : b === 'chest' ? CHESTS[c]?.name : findItem?.(b, c)?.name;
    return `Tienda · ${KIND[b] ?? 'compra'}${name ? ` «${name}»` : ''}`;
  }
  return 'Otros';
}

/* =================================================================== */
/* MONEDAS Y CONTENIDO                                                 */
/* =================================================================== */
export function Economia(ctx, z) {
  const body = h('div.adultos-sec__body');
  const el = h('section.adultos-sec', SecHead({ icon: 'moneda', title: 'Monedas y contenido', text: `Las monedas y gemas son del juego: se ganan jugando y solo sirven dentro de ${GAME_NAME}.` }), body);

  el.load = async () => {
    body.replaceChildren(loadingBox(4, { label: 'Cargando monedas y contenido' }));
    try {
      const [packsRes, customRes] = await Promise.all([
        ctx.api.get('/packs', { signal: ctx.signal }).catch((e) => { if (e?.name === 'AbortError') throw e; return null; }),
        ctx.api.get('/custom-packs', { signal: ctx.signal }).catch((e) => { if (e?.name === 'AbortError') throw e; return null; }),
      ]);
      paint(packsRes, customRes);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      body.replaceChildren(failBox(ctx, e, el.load));
    }
  };

  function paint(packsRes, customRes) {
    const me = ctx.session.me ?? {};
    const packs = packsRes?.packs ?? [];
    const teacherPacks = packsRes?.teacherPacks ?? [];
    const packNames = new Map([...packs, ...asPacks(teacherPacks)].map((p) => [p.id, p.name]));

    const money = Panel({ pad: 'md', class: 'adultos-money', title: 'Sin dinero real', icon: 'escudo' },
      h('p.adultos-money__lead', `En ${GAME_NAME} `, h('b', 'no se puede pagar con dinero real'), ': no hay compras dentro de la aplicación, ni anuncios, ni datos de pago. Nunca te pedirá una tarjeta.'),
      h('div.adultos-money__wallet',
        h('div', h('span.adultos-mini-title', 'Monedas'), Currency({ kind: 'coin', value: me.coins ?? 0, size: 'md' })),
        h('div', h('span.adultos-mini-title', 'Gemas'), Currency({ kind: 'gem', value: me.gems ?? 0, size: 'md' })),
        h('div', h('span.adultos-mini-title', 'Nivel'), h('b.adultos-money__lvl.t-num', String(me.level ?? 1)))));

    const how = Panel({ pad: 'md', class: 'adultos-how', title: 'Cómo funcionan', icon: 'info' },
      Facts([
        { icon: 'jugar', title: 'Se ganan jugando', text: 'Por cada acierto, por terminar partidas, en la Campaña, el reto diario, las misiones y los logros. Las gemas son más escasas.' },
        { icon: 'candado', title: `Tope diario de ${fmtNumber(ECONOMY.dailyGameCoinCap)} monedas`, text: 'Las partidas dejan de dar monedas al llegar a ese tope cada día. Así no compensa jugar horas sin parar.' },
        { icon: 'tienda', title: 'Se gastan en la tienda del juego', text: 'Planetas nuevos, paquetes de los profes, avatares, marcos, temas, comodines y cofres. Todo con monedas o gemas del juego.' },
        { icon: 'clase', title: 'Premios de su profe', text: `Un profe puede dar monedas a los alumnos de su clase, hasta ${fmtNumber(CONTROL.giftPerStudentPerDay)} al día para cada uno. Van aparte del tope de las partidas.` },
        { icon: 'regalo', title: 'Premios diarios gratis', text: 'Una recompensa por entrar y una tirada de ruleta al día. No se pueden comprar más.' },
      ], { class: 'adultos-facts--compact' }));

    const moves = MovesPanel(ctx, z, packNames);

    const owned = new Set(me.ownedPacks ?? []);
    const ownedPacks = packs.filter((p) => owned.has(p.id));
    const custom = customRes?.packs ?? [];
    const bought = teacherPacks.filter((p) => p.owned);
    const packList = (list) => h('ul.adultos-list', list.slice(0, 6).map((c) => h('li', h('b', c.name), ` · ${plural(c.questionCount ?? 0, 'pregunta', 'preguntas')}`)), list.length > 6 ? h('li', `y ${list.length - 6} más`) : null);
    const content = Panel({ pad: 'md', class: 'adultos-content', title: 'Contenido de la cuenta', icon: 'planeta' },
      h('div.adultos-content__row',
        h('div.adultos-content__count', h('b.t-num', `${ownedPacks.length || owned.size}`), h('span', `de ${packs.length || 36} planetas conseguidos`)),
        ProgressBar({ value: (ownedPacks.length || owned.size) / (packs.length || 36), color: 'info', size: 'sm', ariaLabel: 'Planetas conseguidos' })),
      ownedPacks.length ? h('ul.adultos-planets', ownedPacks.map((p) => h('li', { title: p.name },
        planetEl(p, { size: 46, animated: false }), h('span', p.subject ?? p.name)))) : null,
      h('div.adultos-content__custom',
        ...(me.isTeacher ? [
          h('h4.adultos-mini-title', 'Paquetes que ha creado'),
          custom.length ? packList(custom) : h('p.adultos-muted', 'Esta cuenta de profe todavía no ha creado paquetes de preguntas.'),
          h('p.adultos-note', icon('info', { size: 18 }), h('span', 'Los alumnos solo los ven en la tienda si el profe los pone a la venta. Los que no, se usan en sus clases y deberes.')),
          LinkButton({ label: 'Ver «Mis paquetes»', onClick: () => ctx.navigate('/paquetes') }),
        ] : [
          h('h4.adultos-mini-title', 'Paquetes de los profes'),
          bought.length ? packList(bought) : h('p.adultos-muted', 'Esta cuenta no tiene ningún paquete de los profes.'),
          h('p.adultos-note', icon('info', { size: 18 }), h('span', 'Son preguntas que escriben los profes de este juego. Se compran con monedas del juego, nunca con dinero. Solo los profes pueden crearlos.')),
          custom.length ? LinkButton({ label: `Ver ${custom.length === 1 ? 'el paquete' : `los ${custom.length} paquetes`} que hizo antes`, onClick: () => ctx.navigate('/paquetes') }) : null,
        ])));

    body.replaceChildren(h('div.adultos-stack', h('div.adultos-grid', money, how), h('div.adultos-grid', moves, content)));
    fx.stagger([money, how, moves, content], { step: 60 });
  }

  return el;
}

/** Últimos movimientos del monedero (se cargan a petición: usan la exportación completa). */
function MovesPanel(ctx, z, packNames) {
  const host = h('div.adultos-moves__host');
  const cargar = Button({ label: 'Ver movimientos', icon: 'buscar', variant: 'secondary', onClick: () => load() });
  host.append(h('p.adultos-muted', 'De dónde salen y en qué se gastan las monedas y gemas, con fecha y hora.'), cargar);
  const el = Panel({ pad: 'md', class: 'adultos-moves', title: 'Últimos movimientos', icon: 'moneda' }, host);

  async function load() {
    host.replaceChildren(loadingBox(5, { label: 'Cargando movimientos' }));
    try {
      const data = await z.exportData();
      paint(data.tables?.wallet_log ?? []);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      host.replaceChildren(failBox(ctx, e, load, { size: 120 }));
    }
  }
  function paint(log) {
    const today = ctx.store.get('meta')?.day ?? gameDayOf(new Date().toISOString());
    const gameToday = log.filter((r) => r.currency === 'coins' && r.delta > 0 && gameDayOf(r.created_at) === today && (/^game:/.test(r.reason) || /^online_/.test(r.reason)))
      .reduce((a, r) => a + r.delta, 0);
    const rows = [...log].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id).slice(0, 25);
    const cap = ECONOMY.dailyGameCoinCap;
    host.replaceChildren(...[
      h('div.adultos-moves__cap',
        h('span', 'Monedas ganadas hoy en partidas: ', h('b.t-num', `${fmtNumber(gameToday)} de ${fmtNumber(cap)}`)),
        ProgressBar({ value: Math.min(1, gameToday / cap), color: 'coin', size: 'sm', ariaLabel: 'Monedas de partidas hoy respecto al tope diario' })),
      rows.length ? h('ol.adultos-moves__list', rows.map((r) => h('li', { class: r.delta < 0 ? 'is-out' : 'is-in' },
        h('span.adultos-moves__what', h('b', walletReason(r.reason, packNames)), h('span', fmtDate(r.created_at, { time: true }))),
        h('span.adultos-moves__amount.t-num', icon(r.currency === 'gems' ? 'gema' : 'moneda', { size: 20 }), fmtSigned(r.delta))))) : EmptyState({ guide: 'lumi', kind: 'coleccion', size: 120, title: 'Sin movimientos', text: 'Todavía no hay movimientos de monedas.' }),
      log.length > rows.length ? h('p.adultos-note', icon('info', { size: 18 }), h('span', `Se muestran los ${rows.length} últimos de ${fmtNumber(log.length)}. Todos están en la descarga de datos (sección «Cuenta»).`)) : null].filter(Boolean));
  }
  return el;
}

/* =================================================================== */
/* PRIVACIDAD Y SEGURIDAD                                              */
/* =================================================================== */
export function Privacidad(ctx) {
  const el = h('section.adultos-sec', SecHead({ icon: 'escudo', title: 'Privacidad y seguridad', text: 'Qué datos guarda el juego, qué no guarda nunca y unos consejos rápidos.' }));
  el.load = () => {
    if (el.dataset.ready) return;
    el.dataset.ready = '1';
    const keeps = Panel({ pad: 'md', title: 'Lo que se guarda', icon: 'check', class: 'adultos-priv' },
      h('ul.adultos-checklist.is-yes',
        h('li', h('b', 'Apodo y curso'), ' (no el nombre real).'),
        h('li', h('b', 'Las contraseñas que eligen los jugadores y los códigos de recuperación'), ', de forma que nadie puede leerlos.'),
        h('li', h('b', 'Las contraseñas que pones tú en «Cuentas»'), ', cifradas, para que las puedas volver a ver. Se borran cuando el alumno la cambia. Las puede ver cualquiera que sepa la contraseña de adultos.'),
        h('li', h('b', 'Progreso'), ': nivel, monedas, planetas, Campaña, logros y estadísticas de aciertos.'),
        h('li', h('b', 'Ajustes'), ' de sonido, accesibilidad y de esta zona.'),
        h('li', h('b', 'Amigos'), ', los paquetes de los profes que tenga y los premios de monedas que le dé su profe.'),
        h('li', h('b', 'Mensajes secretos'), ' de los crucigramas, durante 60 días, y de quién no quiere recibir nada. El profe puede leer los que se mandan los alumnos de su clase.'),
        h('li', h('b', 'El chat del clan'), ' de su clase, si el profe lo enciende: 30 días, o 60 lo que el juego ha parado o alguien ha marcado. El profe lo lee todo.'),
        h('li', h('b', 'Clases y deberes'), ', si entra en la clase de su profe: lo que contesta y el «nombre en clase» que el profe le ponga. Su profe ve sus aciertos desde ese día.')));
    const never = Panel({ pad: 'md', title: 'Lo que nunca se le pide', icon: 'cruz', class: 'adultos-priv' },
      h('ul.adultos-checklist.is-no',
        h('li', 'Nombre y apellidos, correo electrónico, teléfono, dirección o fecha de nacimiento.'),
        h('li', 'Fotos, su voz, la cámara, el micrófono o la ubicación.'),
        h('li', 'Datos de pago: no hay dinero real.'),
        h('li', 'Publicidad, enlaces externos o escribirse con desconocidos.')),
      h('div.adultos-priv__actions',
        Button({ label: 'Leer la política de privacidad', icon: 'escudo', variant: 'secondary', onClick: () => ctx.navigate('/privacidad') })));
    const tips = Panel({ pad: 'md', title: 'Consejos rápidos', icon: 'adultos', class: 'adultos-tips' },
      Facts([
        { icon: 'perfil', title: 'Un apodo que no le identifique', text: 'Mejor «Cometa_7» que su nombre y apellido.' },
        { icon: 'sala', title: 'Guarda el código de recuperación', text: 'Sirve para poner una contraseña nueva al jugador si la olvida. En «Cuentas» también se le puede poner una, y volver a verla después.' },
        { icon: 'candado', title: 'Contraseña de adultos solo para adultos', text: 'No la apuntéis donde la vean los peques y cambiadla si creéis que la saben.' },
        { icon: 'online', title: 'Online a su medida', text: 'Con los más pequeños, «Solo salas con código» suele ser la mejor opción.' },
        { icon: 'amigos', title: 'Hablad de lo que juega', text: 'Mirad juntos el resumen de actividad y celebrad lo que aprende.' },
      ], { class: 'adultos-facts--compact' }));
    el.append(h('div.adultos-sec__body', h('div.adultos-grid.adultos-grid--3', keeps, never, tips)));
    fx.stagger([keeps, never, tips], { step: 60 });
  };
  return el;
}

// LAS MONEDAS: cuánto se paga de verdad por cada cosa (docs/ROYALE.md §6). Las mismas cuentas en el ordenador, para enseñarlas al momento, y en el servidor, que es el que vale.
//
// `estado` llega del servidor: { saldo, profe, dia, hoy, web, debe, ultima, bien, pagos: { motivo: día } }
//   hoy    lo ganado hoy repitiendo (batallas, cofres, misiones del día…), con tope TOPE_DIA · web   lo que aún cabe hoy en el tope de toda la web
//   debe   lo de una sola vez que no cupo en el tope de la web: se cobra otro día, no se pierde
//   pagos  por qué se ha pagado ya, y qué día: lo de una vez en la vida, lo de un evento (vuelve al año siguiente) y lo de hoy o esta semana
//   bien   preguntas acertadas que aún no se han pagado en una batalla · ultima   cuándo fue la última batalla pagada
//   dados  lo mismo que `pagos`, para lo que no son monedas (cofres, cartas, adornos, experiencia): { clave: [día, veces] }. Si el profe pone la partida a cero se borra, porque todo eso también se pierde
import { dayKey, weekKey } from '../src/core/time.js';

const DIA = 86_400_000, numeroDeDia = () => Math.floor(Date.now() / DIA), OTRO_AÑO = 300;
/** Lo más que se puede sacar de las fichas que sobran de un evento, jugando todos sus días. */
export const FICHAS_MAX = 1600;
export const TOPE_DIA = 400, TOPE_WEB = 1500, ENTRE_BATALLAS = 20_000;
/** Lo que se paga una vez en la vida. */
const UNA_VEZ = /^(trophyRoad|level|achievement|competitive:(rank|season)|touchdown:road|jefe|tutorial:(done|practice\d+)|online\w*Road|duoRoad|onlineLeague:(league|season)):?/;
/** Y lo que se paga una vez al día. */
const AL_DIA = /^(daily:(?!complete$)|shop:gift_daily$|touchdown:coach(Board|Bonus)$)/;

/** El motivo con el que se apunta un pago para no repetirlo. `aparte`: fuera del tope de cada día. null: se puede repetir. */
export function motivo(ctx, source) {
  if (UNA_VEZ.test(source)) return { clave: source, aparte: true };
  if (AL_DIA.test(source)) return { clave: `${source}@${dayKey()}` };
  if (source.startsWith('eventRoad:') || /^event:.*:fichas$/.test(source) || /^eventChallenge:\w+:\d+$/.test(source)) return { clave: source, aparte: true, alAño: true };
  const td = /^touchdown:mission:(.+)/.exec(source), mision = td ?? /^mission:(.+)/.exec(source);
  if (mision) {
    const def = td ? ctx.touchdown?.missions?.def?.(mision[1]) : ctx.missions?.def?.(mision[1]);
    if (def?.kind === 'daily') return { clave: `${source}@${dayKey()}` };
    if (def?.kind === 'weekly') return { clave: `${source}@${weekKey()}` };
    return { clave: source, aparte: true, alAño: !!def?.eventId };
  }
  if (source.startsWith('clanWar:') || source.startsWith('encargo:')) return { clave: source, aparte: source.startsWith('clanWar:') };      // un cofre de guerra por semana; lo que da el servidor, una vez
  if (source.startsWith('touchdown:prizeRound:')) return { clave: `${source.slice(0, 60)}@${dayKey()}` };      // con el día, para que se borren solas
  return null;
}

/** Cuántas veces se da una cosa, cofres y cartas incluidos: { clave, veces, alAño }. null: las que haga falta. */
function cupo(ctx, source) {
  if (source === 'tutorial:gift') return { clave: source, veces: 1 };
  if (source === 'daily:complete') return { clave: `${source}@${dayKey()}`, veces: 3 };
  const [, id] = /^eventShop:(.+)/.exec(source) ?? [];
  if (id) for (const { tokenShop: t } of ctx.content?.events?.events ?? []) {
    const fija = t?.offers?.find((o) => o.id === id), suelta = t?.rotation?.pool?.find((o) => o.id === id);
    if (fija || suelta) return { clave: fija ? source : `${source}@${dayKey()}`, veces: Math.max(1, (fija ?? suelta).stock || 1), alAño: true };
  }
  const m = motivo(ctx, source);
  return m && { ...m, veces: 1 };
}

export function crearCaja(ctx, estado) {
  const movimientos = [], enEsta = new Set();
  estado.dados ??= {};
  let seca = false;      // una batalla que no puede ser de verdad no da nada, pero el juego sigue
  let deVerdad = false;   // una batalla en línea que ha visto el árbitro: el rato se mira en lo que ha durado
  let repetida = false;  // esta orden ha pedido algo que ya se dio: no da nada más
  /** Cambia el día: lo de ayer deja de contar. */
  function dia() {
    const d = dayKey();
    if (estado.dia === d) return;
    Object.assign(estado, { dia: d, hoy: 0, web: estado.webHoy ?? TOPE_WEB }); delete estado.webHoy;
    const s = weekKey(); for (const que of [estado.pagos, estado.dados]) for (const k of Object.keys(que)) if (/@\d{4}-/.test(k) && !k.endsWith(`@${d}`) && !k.endsWith(`@${s}`)) delete que[k];
  }
  const mueve = (n, por) => { if (n) { estado.saldo += n; movimientos.push({ n, por }); } return Math.abs(n); };
  return {
    estado, movimientos,
    /** Paga lo que toca. → lo que se ha pagado de verdad */
    paga(n, por) {
      dia();
      if (!(n > 0)) return 0;
      let m = motivo(ctx, por), cuanto = por.startsWith('event:') ? Math.min(n, FICHAS_MAX) : n;
      if (seca && !m) return 0;
      if (m && estado.pagos[m.clave] && !(m.alAño && numeroDeDia() - estado.pagos[m.clave] > OTRO_AÑO)) { if (!por.startsWith('jefe:')) return 0; m = null; cuanto = Math.min(n, 6); }      // un jefe otra vez, tras empezar de cero: como una victoria de siempre
      if (m) estado.pagos[m.clave] = numeroDeDia();
      const da = Math.min(cuanto, estado.web, m?.aparte ? Infinity : Math.max(0, TOPE_DIA - estado.hoy));
      if (m?.aparte && da < cuanto) { estado.debe += cuanto - da; ctx.bus?.emit?.('caja:manana', { n: cuanto - da }); } else if (da < cuanto) ctx.bus?.emit?.('caja:tope', {});
      estado.web -= da; if (!m?.aparte) estado.hoy += da;
      return mueve(da, por);
    },
    /** Lo que quedó a deber otro día. */
    debido() { dia(); const da = Math.min(estado.debe, estado.web); if (!(da > 0)) return 0; estado.debe -= da; estado.web -= da; ctx.bus?.emit?.('caja:debido', { n: da }); return mueve(da, 'debido'); },
    llega: (n) => estado.saldo >= n,
    cobra(n, por) { if (estado.saldo < n) return false; mueve(-n, por); return true; },
    /** Aciertos que se pagan de los que dice una práctica o un reto. */
    acertadas(n) { const k = Math.min(Math.max(0, Math.floor(Number(n) || 0)), estado.bien ?? 0); estado.bien = 0; return k; },
    abre() { seca = repetida = deVerdad = false; movimientos.length = 0; enEsta.clear(); },
    /** ¿Se da este premio, con sus cofres y sus cartas? Lo apunta: la segunda vez, no. */
    da(source) {
      dia();
      const c = cupo(ctx, source);
      if (!c) return !seca && !repetida;
      if (enEsta.has(c.clave)) return true;      // el mismo premio, por partes
      const [cuando, veces] = estado.dados[c.clave] ?? [0, 0], van = c.alAño && numeroDeDia() - cuando > OTRO_AÑO ? 0 : veces;
      if (van >= c.veces) { repetida = true; return false; }
      enEsta.add(c.clave); estado.dados[c.clave] = [numeroDeDia(), van + 1];
      return true;
    },
    /** La batalla que viene la ha jugado el árbitro. Si ha durado muy poco, nada que se pueda repetir: dos amigos rindiéndose por turnos no sacan monedas. */
    arbitrada(segundos) { deVerdad = true; seca = segundos * 1000 < ENTRE_BATALLAS; },
    /** ¿Puede ser de verdad esta batalla? Entre dos pagadas pasa un rato, y los aciertos son los que se han contestado. → la batalla que cuenta: ganada justo después de otra, un empate sin premio */
    batalla(summary) {
      if (deVerdad) { const aciertos = Math.min(Math.max(0, Math.floor(Number(summary.mathCorrect) || 0)), estado.bien ?? 0); estado.bien = 0; return { ...summary, mathCorrect: seca ? 0 : aciertos }; }
      const t = Date.now(), vale = t - (estado.ultima ?? 0) >= ENTRE_BATALLAS, bien = Math.min(Math.max(0, Math.floor(Number(summary.mathCorrect) || 0)), estado.bien ?? 0);
      if (vale) estado.ultima = t;
      estado.bien = 0; seca = !vale;
      return { ...summary, mathCorrect: bien, ...(seca && summary.result === 'win' && { result: 'draw' }) };
    },
  };
}

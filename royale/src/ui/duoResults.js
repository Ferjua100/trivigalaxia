// «2 VS 2» online: las piezas de la pantalla de resultados (design/two_v_two/SPEC.md §9). results.js las coloca cuando la
// partida trae `params.online.duo` = { level, outcome, rivalsGone, mateLeft, teams: { mine, rivals, mineName, rivalsName }, mate }.
// Nunca aparece «IA» ni «Amistosa»: aquí solo hay personas y copas 2 vs 2.
import { h } from './dom.js';
import { fmt } from '../core/util.js';
import { DUO_TEXT, duoBoxData } from './duoView.js';

const safe = (fn, fb) => { try { const v = fn(); return v ?? fb; } catch { return fb; } };
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** Texto del final de un 2 vs 2 (sustituye al de las partidas de dos, que habla de «tu rival»). */
export function duoReasonText(s = {}, duo = {}) {
  const r = s.reason; const out = duo?.outcome || {};
  if (out.abandoned) return 'Saliste antes de terminar: la partida siguió sin ti.';
  if (r === 'rivalLeft' || duo?.rivalsGone) return s.result === 'win' ? (duo?.mateLeft ? DUO_TEXT.rivalsGoneOne : DUO_TEXT.rivalsGone) : 'Tu equipo se quedó sin jugadores: ganan los rivales.';
  if (r === 'towerHp') return s.result === 'win' ? '¡Empate a coronas! Ganáis porque a vuestras torres les queda más vida.' : '¡Empate a coronas! Gana el equipo con más vida en sus torres… ¡y a los rivales les quedaba más!';
  if (r === 'draw') return '¡Empate a coronas y con la misma vida en las torres!';
  if (duo?.mateLeft) return s.result === 'win' ? `${DUO_TEXT.wonAlone} Tu compañero se fue y aun así lo lograste.` : 'Tu compañero se fue y jugaste solo. ¡Bien peleado!';
  return null;
}

function teamLabel(team, fallback) {
  const members = list(team);
  if (!members.length) return h('div.rs-crown-label.rs-duo-team', {}, fallback);
  const el = h('div.rs-crown-label.rs-duo-team');
  members.forEach((p, i) => {
    if (i) el.append(h('span.rs-duo-and', {}, ' y '));
    el.append(h(`span.rs-duo-name${p.left ? '.is-gone' : ''}${p.me ? '.is-me' : ''}`, {}, p.nick || 'Jugador'));
    if (p.left) el.append(h('small.rs-duo-gone', {}, ' se fue'));   // ojo: append(null) escribiría «null»
  });
  return el;
}

/** Coronas por EQUIPOS: «Lucía y Marco 👑👑 VS 👑 Sara y Hugo»; quien se fue sale tachado con «se fue». */
export function duoCrownsEl(duo = {}) {
  const t = duo.teams || {};
  const crowns = () => [0, 1, 2].map(() => h('span.rs-crown', {}, '👑'));
  return h('div.rs-crowns.rs-duo-crowns', {},
    h('div.rs-crown-side', {}, teamLabel(t.mine, t.mineName || 'Tu equipo'), h('div.rs-crown-row.me', {}, crowns())),
    h('div.rs-vs', {}, 'VS'),
    h('div.rs-crown-side', {}, teamLabel(t.rivals, t.rivalsName || 'Los rivales'), h('small.rs-opp-trophies.rs-opp-online', {}, '👥 Compañeros de clase'), h('div.rs-crown-row.enemy', {}, crowns())));
}

/** Caja de copas 2 vs 2: antes → después, la línea de §7 y la barra al siguiente premio del Camino 2 vs 2. */
export function duoResultBox(ctx, duo = {}) {
  const out = duo.outcome;
  if (!out || typeof out !== 'object') return null;
  const d = duoBoxData(out, safe(() => ctx.duo.road(), null));
  const line = d.line || safe(() => ctx.duo.resultLine(out), null);
  const fill = h('div.progress-fill', { style: { '--p': d.pctBefore } });
  const box = h('div.rs-online-road.rs-duo-box', { dataset: { mode: 'duo' } },
    h('div.rs-online-road-row', {},
      h('span.rs-online-road-now', {}, `🏆 Copas 2 vs 2: ${fmt(d.before)} → `, h('b', {}, fmt(d.after))),
      h(`span.rs-online-road-delta${d.delta < 0 ? '.is-neg' : d.delta === 0 ? '.is-zero' : ''}`, {}, `(${d.deltaText})`)),
    line?.text ? h(`div.rs-duo-line.is-${line.tone || 'same'}`, {}, `${line.icon || '🏆'} ${line.text}`) : null,
    h('div.progress.progress-trophy.rs-online-road-bar', {}, fill,
      h('span.progress-label', {}, d.next != null ? `${d.best > d.after ? 'Récord ' : ''}${fmt(d.best)} / ${fmt(d.next)} · siguiente premio` : `${fmt(d.best)} 🏆 ¡Camino 2 vs 2 completado!`)),
    d.next != null ? h('div.rs-online-road-hint', {}, d.hint) : null);
  box._grow = () => { fill.style.setProperty('--p', d.pctAfter); };
  return box;
}

/** «¡Premio nuevo en el Camino 2 vs 2!» con botón al camino (solo si hay algo que reclamar). */
export function duoRoadButton(ctx, { cls = 'rs-road', play = null } = {}) {
  const n = Number(safe(() => ctx.duo.claimableCount(), 0)) || 0;
  if (!n || !(ctx.router?.has?.('duoRoad') ?? true)) return null;
  return h(`button.${cls}.is-online.rs-duo-road-btn`, { onclick: (e) => { e.stopPropagation(); play?.('click'); ctx.router.go('duoRoad', {}, { replace: true }); } },
    h('span.rs-road-icon', {}, '🛣️'),
    h('span.rs-road-text', {}, h('b', {}, '¡Premio nuevo en el Camino 2 vs 2!'), h('small', {}, `${n === 1 ? 'Tienes un premio' : `Tienes ${n} premios`} por reclamar. Toca para recogerlo${n === 1 ? '' : 's'}.`)),
    h('span.rs-road-go', {}, '▶'));
}

/** Parámetros de la sala para cada botón (puro; lo usan las pruebas). */
export function duoAgainParams(duo = {}, kind = 'lobby') {
  const base = { mode: 'duo', again: true };
  const m = duo?.mate;
  if (kind === 'mate') return m && m.uid && !m.left && !duo?.outcome?.abandoned ? { ...base, duoInvite: { uid: m.uid, nick: m.nick || 'tu compañero', avatar: m.avatar || null } } : null;
  if (kind === 'find') return { ...base, duoAuto: true };
  return base;
}

/** Botones: [👫 Otra con Marco] (solo si terminó conmigo) · [🔎 Buscar otro compañero] · [Volver a la sala]. */
export function duoButtons(ctx, duo = {}, play = () => {}) {
  const go = (p) => { play('click'); ctx.router.go('online', p, { replace: true }); };
  const again = duoAgainParams(duo, 'mate');
  return [
    again ? h('button.btn.btn-green.btn-big.rs-duo-again', { onclick: () => go(again) }, `👫 Otra con ${again.duoInvite.nick}`) : null,
    h('button.btn.btn-blue.btn-big.rs-duo-find', { onclick: () => go(duoAgainParams(duo, 'find')) }, DUO_TEXT.findAnother),
    h('button.btn.btn-primary.btn-big.rs-continue.rs-duo-lobby', { onclick: () => go(duoAgainParams(duo, 'lobby')) }, DUO_TEXT.backLobby),
  ].filter(Boolean);
}

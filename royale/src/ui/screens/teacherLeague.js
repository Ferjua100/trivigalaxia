// Zona del profesor · Liga Online (Competitivo Online, design/competitive_online §4): el MISMO ranking de la clase que ven
// los alumnos (solo personas reales de esa clase; nunca IA ni nombres inventados) y la posibilidad de quitar una fila.
// Honestidad: los puntos los calcula el dispositivo de cada alumno; la profe puede quitar una fila rara con «✕».
// Si el alumno sigue en la clase y juega otra partida de liga, su fila vuelve a salir; si se le quita de la clase, no.
import { h } from '../dom.js';
import { leagueRankingRows, leagueSeasonIndex, leagueSeasonName } from '../../progression/onlineLeague.js';
import { LEAGUE_TEXT, leagueRankingList } from '../onlineLeagueView.js';

const svc = () => import('../../net/leagueService.js');
const nowOf = (fb) => { try { const n = Number(fb?.serverNow?.()); return Number.isFinite(n) && n > 0 ? n : Date.now(); } catch { return Date.now(); } };

/** Temporada en curso según la hora del servidor de esa conexión. → { index, name } */
export function teacherLeagueSeason(ctx, fb) {
  const cfg = ctx.onlineLeague.config();
  const index = leagueSeasonIndex(cfg, nowOf(fb));
  return { index, name: leagueSeasonName(cfg, index) };
}

/** Al quitar a un alumno de la clase: su fila del ranking de esta temporada también se va (si la tenía). Nunca lanza. */
export async function removeStudentLeagueRow(ctx, fb, code, uid) {
  try {
    if (!ctx.onlineLeague?.enabled?.() || !fb || !code || !uid) return false;
    const { removeLeagueRow } = await svc();
    return await removeLeagueRow(fb, { code, season: teacherLeagueSeason(ctx, fb).index, uid });
  } catch { return false; }
}

/** Ventana «🏆 Liga Online de la clase»: ranking de la temporada, «🔄 Actualizar» y «✕» para quitar una fila. */
export function openTeacherLeague(ctx, fb, cls) {
  const cfg = ctx.onlineLeague.config();
  const season = teacherLeagueSeason(ctx, fb);
  const host = h('div.olg-rank-host', {}, leagueRankingList(ctx, null, { teacher: true }));
  const note = h('p.te-online-msg.te-lg-msg', { role: 'status' });
  let open = true; let busy = false;
  const load = async () => {
    if (busy || !open) return;
    busy = true; refresh.disabled = true; refresh.textContent = LEAGUE_TEXT.refreshing;
    let result;
    try {
      const { readLeagueRanking } = await svc();
      const node = await readLeagueRanking(fb, cls.code, season.index);
      result = leagueRankingRows(cfg, node, { season: season.index });
    } catch { result = { error: true }; }
    busy = false;
    if (!open) return;
    refresh.disabled = false; refresh.textContent = LEAGUE_TEXT.refresh;
    host.replaceChildren(leagueRankingList(ctx, result, { teacher: true, onRemove: remove }));
    if (result.error) note.textContent = 'No se pudo leer el ranking. Si acabas de actualizar el juego, copia las reglas (pestaña Online) y pégalas otra vez en Firebase.';
  };
  const remove = async (r) => {
    const ok = await ctx.ui.modal.confirm('🏆 ¿Quitar del ranking?', LEAGUE_TEXT.removeAsk(r.nick), { okLabel: 'Sí, quitar', cancelLabel: 'Cancelar' });
    if (!ok || !open) return;
    let done = false;
    try { const { removeLeagueRow } = await svc(); done = await removeLeagueRow(fb, { code: cls.code, season: season.index, uid: r.uid }); } catch { done = false; }
    if (!open) return;
    note.textContent = done ? `${r.nick} ya no sale en el ranking de esta temporada.` : 'No se pudo quitar: solo puede hacerlo el dispositivo que creó la clase o uno con tu clave de profe.';
    load();
  };
  const refresh = h('button.btn.btn-small.btn-blue.olg-rank-refresh', { onclick: () => load() }, LEAGUE_TEXT.refresh);
  const body = h('div.te-lg', {},
    h('p.te-lg-head', {}, h('b', {}, season.name), ` · clase ${cls.code}${cls.label ? ` (${cls.label})` : ''}`),
    h('p.mx-dim.te-lg-hint', {}, 'Solo salen alumnos de esta clase que han jugado al Competitivo Online esta temporada. Los puntos los calcula el dispositivo de cada alumno: si ves una fila rara, quítala con ✕.'),
    host, h('div.te-lg-foot', {}, refresh), note);
  const m = ctx.ui.modal.open({ title: '🏆 Liga Online de la clase', content: body, className: 'te-lg-modal.olg-teacher-modal', onClose: () => { open = false; } });
  load();
  return m;
}

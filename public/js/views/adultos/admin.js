// TriviGalaxia — zona de adultos · SERVIDOR (solo administradores: me.isAdmin; GET /api/admin/stats, docs/API.md §18).
//
//   const adm = Servidor(ctx);   (.load() al mostrarla; se actualiza sola cada 30 s mientras está a la vista: .stop())

import { h, fx, fmtNumber, countUp } from '/js/core/dom.js';
import { Panel, Button, StatTile, Chip } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { SecHead, failBox, loadingBox, fmtDate } from './comun.js';

const fmtBytes = (b) => (b >= 1048576 ? `${(b / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB` : `${fmtNumber(Math.round((b || 0) / 1024))} kB`);
function fmtUptime(s) {
  s = Math.max(0, Math.floor(s || 0));
  const d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), mm = Math.floor((s % 3600) / 60);
  return d ? `${d} d ${hh} h` : hh ? `${hh} h ${mm} min` : `${mm} min`;
}
const MODE_NAMES = { classic: 'Partida rápida', timeattack: 'Contrarreloj', survival: 'Supervivencia', ladder: 'Escalera estelar', adventure: 'Campaña', daily: 'Reto diario', review: 'Repaso', quick: 'Batalla rápida', private: 'Sala privada', class: 'Modo clase', tournament: 'Torneo' };

export function Servidor(ctx) {
  const body = h('div.adultos-sec__body');
  const stamp = h('span.adultos-muted', { aria: { live: 'polite' } });
  const refresh = Button({ label: 'Actualizar', icon: 'recargar', variant: 'secondary', size: 'sm', onClick: () => el.load(true) });
  const el = h('section.adultos-sec', SecHead({ icon: 'ranking', title: 'Servidor', text: 'Solo para administración: estado del servidor y uso del juego. Solo lectura.', action: h('div.row', stamp, refresh) }), body);
  let timer = 0, first = true;

  el.load = async (quiet = false) => {
    if (!quiet || first) body.replaceChildren(loadingBox(4, { tiles: 4, label: 'Cargando el estado del servidor' }));
    try {
      const st = await ctx.api.get('/admin/stats', { signal: ctx.signal });
      paint(st, first);
      first = false;
      stamp.textContent = `Actualizado: ${fmtDate(st.generatedAt, { time: true })}`;
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      body.replaceChildren(failBox(ctx, e, () => el.load(), { title: ctx.api.is(e, 'forbidden') ? 'Esta parte es solo para administración' : undefined }));
    }
    clearTimeout(timer);
    timer = setTimeout(() => { if (el.isConnected && !el.closest('[hidden]')) el.load(true); }, 30_000);
  };
  el.stop = () => clearTimeout(timer);
  ctx.onCleanup(el.stop);

  function paint(st, animateIn) {
    const u = st.users ?? {}, g = st.games ?? {}, a = st.answers ?? {}, live = st.live ?? {}, srv = st.server ?? {}, db = st.database ?? {};
    const errs = srv.moduleErrors ?? [];
    const skipped = st.packs?.skipped ?? [];
    const healthy = !errs.length && !skipped.length;
    const tiles = h('div.adultos-tiles',
      StatTile({ icon: 'perfil', value: u.total ?? 0, label: 'Jugadores', tone: 'accent' }),
      StatTile({ icon: 'online', value: live.users ?? 0, label: 'Conectados ahora', tone: 'ok' }),
      StatTile({ icon: 'jugar', value: g.today ?? 0, label: 'Partidas hoy', tone: 'info' }),
      StatTile({ icon: 'ayuda', value: a.today ?? 0, label: 'Respuestas hoy', tone: 'xp' }));
    const health = Panel({ pad: 'md', title: 'Estado', icon: healthy ? 'check' : 'info', class: 'adultos-health' },
      h('p.adultos-health__state', { class: healthy ? 'is-ok' : 'is-warn' }, healthy ? 'Todo en orden' : 'Hay avisos que revisar'),
      h('dl.adultos-dl',
        h('div', h('dt', 'Encendido'), h('dd', fmtUptime(srv.uptimeSeconds))),
        h('div', h('dt', 'Entorno'), h('dd', srv.environment === 'production' ? 'Producción' : srv.environment === 'development' ? 'Desarrollo' : (srv.environment ?? '—'))),
        h('div', h('dt', 'Node'), h('dd', srv.node ?? '—')),
        h('div', h('dt', 'Memoria'), h('dd', `${fmtNumber(srv.memoryMb ?? 0)} MB`)),
        h('div', h('dt', 'Día de juego'), h('dd', st.day ?? '—'))),
      errs.length ? h('p.adultos-warn', icon('info', { size: 18 }), `Módulos sin cargar: ${errs.map((e) => e.module ?? e.name ?? String(e)).join(', ')}`) : null,
      skipped.length ? h('p.adultos-warn', icon('info', { size: 18 }), `Planetas sin cargar: ${skipped.map((p) => p.id ?? String(p)).join(', ')}`) : null);
    const users = Panel({ pad: 'md', title: 'Jugadores', icon: 'amigos' },
      h('dl.adultos-dl',
        h('div', h('dt', 'Nuevos hoy'), h('dd.t-num', fmtNumber(u.newToday ?? 0))),
        h('div', h('dt', 'Nuevos en 7 días'), h('dd.t-num', fmtNumber(u.newLast7Days ?? 0))),
        h('div', h('dt', 'Activos hoy'), h('dd.t-num', fmtNumber(u.activeToday ?? 0))),
        h('div', h('dt', 'Activos en 7 días'), h('dd.t-num', fmtNumber(u.activeLast7Days ?? 0))),
        h('div', h('dt', 'Cuentas de profe'), h('dd.t-num', fmtNumber(u.teachers ?? 0))),
        h('div', h('dt', 'Sesiones abiertas'), h('dd.t-num', fmtNumber(u.sessions ?? 0)))));
    const byMode = Object.entries(g.byModeLast7Days ?? {}).sort((x, y) => y[1] - x[1]);
    const games = Panel({ pad: 'md', title: 'Partidas', icon: 'jugar' },
      h('dl.adultos-dl',
        h('div', h('dt', 'Total'), h('dd.t-num', fmtNumber(g.total ?? 0))),
        h('div', h('dt', 'Últimos 7 días'), h('dd.t-num', fmtNumber(g.last7Days ?? 0))),
        h('div', h('dt', 'Online (por jugador)'), h('dd.t-num', fmtNumber(g.online ?? 0))),
        h('div', h('dt', 'Partidas online distintas'), h('dd.t-num', fmtNumber(g.onlineMatches?.total ?? 0))),
        h('div', h('dt', 'Respuestas en total'), h('dd.t-num', fmtNumber(a.total ?? 0)))),
      byMode.length ? h('div.adultos-chips', byMode.map(([m, n]) => Chip({ label: `${MODE_NAMES[m] ?? m}: ${fmtNumber(n)}` }))) : h('p.adultos-muted', 'Sin partidas en los últimos 7 días.'));
    const on = live.online;
    const now = Panel({ pad: 'md', title: 'En directo', icon: 'online' },
      h('dl.adultos-dl',
        h('div', h('dt', 'Conexiones'), h('dd.t-num', fmtNumber(live.connections ?? 0))),
        h('div', h('dt', 'Usuarios conectados'), h('dd.t-num', fmtNumber(live.users ?? 0))),
        on ? h('div', h('dt', 'Salas activas'), h('dd.t-num', fmtNumber(on.rooms ?? 0))) : null,
        on ? h('div', h('dt', 'Jugando online'), h('dd.t-num', fmtNumber(on.players ?? 0))) : null,
        on ? h('div', h('dt', 'En cola'), h('dd.t-num', fmtNumber(on.queue ?? 0))) : null));
    const data = Panel({ pad: 'md', title: 'Contenido y datos', icon: 'planeta' },
      h('dl.adultos-dl',
        h('div', h('dt', 'Planetas cargados'), h('dd.t-num', fmtNumber(st.packs?.loaded ?? 0))),
        h('div', h('dt', 'Preguntas oficiales'), h('dd.t-num', fmtNumber(st.packs?.questions ?? 0))),
        h('div', h('dt', 'Paquetes creados'), h('dd.t-num', `${fmtNumber(st.customPacks?.packs ?? 0)} (${fmtNumber(st.customPacks?.questions ?? 0)} preguntas)`)),
        h('div', h('dt', 'Base de datos'), h('dd.t-num', db.inMemory ? 'en memoria' : fmtBytes(db.sizeBytes))),
        db.inMemory ? null : h('div', h('dt', 'Diario (WAL)'), h('dd.t-num', fmtBytes(db.walBytes)))));
    body.replaceChildren(h('div.adultos-stack', tiles, h('div.adultos-grid.adultos-grid--3', health, users, games, now, data)));
    if (animateIn) fx.stagger([...tiles.children, health, users, games, now, data], { step: 45 });
    for (const t of tiles.querySelectorAll('.stat__value')) { const n = Number(t.textContent.replace(/\D/g, '')) || 0; if (animateIn) countUp(t, 0, n, 700); }
  }

  return el;
}

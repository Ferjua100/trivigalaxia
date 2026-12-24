// TriviGalaxia — ENVIAR UN CRUCIGRAMA A UN AMIGO (docs/CRUCIGRAMAS.md §6.7): elegir a quién.
//
//   import { openSendDialog } from '/js/online/cruci-send.js';
//   const n = await openSendDialog(ctx, { play: 'pirata-07' });     cuántos se han enviado (0 si se cierra sin más)
//
// `play` es una jugada terminada: el nivel de un mapa, un diario o uno recibido. El servidor dice si se puede y por qué no.
// Desde aquí también se va a escribir un mensaje secreto (#/crucigramas/mensaje).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, SkeletonRows, openModal, toast } from '/js/ui/index.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { miniCrosswordEl } from '/js/art/crucigramas/diario.js';
import { avatarEl } from '/js/art/index.js';
import { RankBadge } from '/js/ui/rank.js';
import { playName } from '/js/views/cruci-partida/comun.js';
import { parsePuzzleId } from '/shared/crosswords.js';

/** Motivos que solo afectan a ese amigo: se apuntan en su fila y se puede probar con otro. */
const ROW_NOTE = {
  already_sent: 'Ya se lo has enviado', already_played: 'Ya lo ha hecho', inbox_full: 'Tiene muchos esperando', friend_unavailable: 'Ahora no puede', not_friends: 'Ya no sois amigos', sends_friend: 'Hoy ya le has enviado varios',
};
const byName = (a, b) => a.username.localeCompare(b.username, 'es', { sensitivity: 'base' });

function name(play) {
  const where = parsePuzzleId(play);
  return where?.kind === 'map' ? playName({ play, map: where.map, n: where.n, kind: 'map' }) : where?.kind === 'daily' ? playName({ play, day: where.day, kind: 'daily' }) : 'Este crucigrama';
}

export async function openSendDialog(ctx, { play }) {
  await Promise.all([useCss('/css/views/cruci-comun.css'), useCss('/css/views/cruci-envios.css')]);
  const body = h('div.cruc-enviar', SkeletonRows({ rows: 3 }));
  const mini = h('span.cruc-enviar__mini', { aria: { hidden: 'true' } });         // el que se envía, sin letras
  const m = openModal({
    title: 'Enviar a un amigo', size: 'sm', class: 'modal--cruci', hero: h('span.cruc-ayudas__hero', helpIconEl('send', { size: null })),
    content: h('div', h('p.cruc-enviar__que', name(play)), mini, body), actions: [Button({ label: 'Cerrar', variant: 'ghost', block: true, onClick: () => m.close() })],
  });
  let friends = [], left = 0, sent = 0;
  const rows = new Map();                 // id → { state: 'sent' | 'no', text }

  const foot = () => (left > 0 ? `Hoy te ${left === 1 ? 'queda 1 envío' : `quedan ${left} envíos`}. Tus amigos tienen 7 días para hacerlo.` : 'Hoy ya no puedes enviar más. ¡Mañana, otra vez!');
  function paint() {
    if (!friends.length) {
      mount(body, EmptyState({ art: 'amigos', title: 'Aún no tienes amigos aquí', text: 'Añade a alguien que conozcas de verdad y podrás enviarle crucigramas.', action: Button({ label: 'Buscar amigos', icon: 'buscar', size: 'sm', onClick: () => { m.close(); ctx.navigate('/amigos'); } }) }));
      return;
    }
    mount(body, h('ul.cruc-enviar__lista', friends.map((f) => {
      const row = rows.get(f.id);
      return h('li.cruc-enviar__fila', { dataset: { user: f.username } },
        h('span.cruc-enviar__avatar', avatarEl(f.equipped?.avatar ?? 'lumi', { size: null, frame: f.equipped?.frame ?? null }), RankBadge(f.level, { pin: true })),
        h('span.cruc-enviar__quien', h('b', f.username), row?.state === 'no' ? h('small', row.text) : null),
        row?.state === 'sent' ? h('span.cruc-enviar__hecho', { role: 'status' }, '¡Enviado!')
          : Button({ label: 'Enviar', size: 'sm', disabled: !left || row?.state === 'no', ariaLabel: `Enviar a ${f.username}`, dataset: { act: 'enviar' }, onClick: () => send(f) }));
    })), h('p.cruc-enviar__pie', { role: 'status' }, foot()), left ? mensaje() : null);
  }
  const mensaje = () => h('button.cruc-enviar__mensaje', { type: 'button', dataset: { act: 'mensaje' }, 'on:click': () => { ctx.sfx.play('click'); m.close(); ctx.navigate('/crucigramas/mensaje'); } },
    h('span', { aria: { hidden: 'true' } }, helpIconEl('secret', { size: null })), h('span', h('b', 'Mejor, un mensaje secreto'), h('small', 'Va escondido en un crucigrama hecho para tu amigo')));
  async function send(f) {
    try {
      const res = await ctx.api.post('/crosswords/sends', { play, to: f.id });
      sent += 1; left = res.leftToday;
      rows.set(f.id, { state: 'sent' });
      ctx.sfx.play('whoosh');
    } catch (e) {
      const reason = e?.details?.reason;
      if (ROW_NOTE[reason]) { rows.set(f.id, { state: 'no', text: ROW_NOTE[reason] }); ctx.sfx.play('error'); } else if (reason === 'sends_day') left = 0;
      else { toast(e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : e?.message ?? 'No se ha podido enviar.', { type: 'error', id: 'cruci-enviar' }); return; }
    }
    if (m.isOpen) paint();
  }
  async function load() {
    try {
      const [mine, box] = await Promise.all([ctx.api.get('/friends', { signal: ctx.signal }), ctx.api.get('/crosswords/sends', { signal: ctx.signal })]);
      if (!m.isOpen) return;
      if (!box.allowed) { mount(body, EmptyState({ art: 'adultos', title: 'Jugar con otros está apagado', text: 'Pide a un adulto que lo active en la Zona de adultos.' })); return; }
      friends = (mine.friends ?? []).sort(byName); left = box.leftToday;
      paint();
    } catch (e) {
      if (e?.name === 'AbortError' || !m.isOpen) return;
      mount(body, EmptyState({ kind: 'conexion', size: 130, title: 'No se ha podido cargar', text: e?.isNetwork ? 'Comprueba la conexión y prueba otra vez.' : ctx.api.messageOf(e), action: Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', onClick: () => { mount(body, SkeletonRows({ rows: 3 })); load(); } }) }));
    }
  }
  ctx.api.get(`/crosswords/plays/${play}`, { signal: ctx.signal }).then(({ board }) => mount(mini, miniCrosswordEl(board.rows.map((r) => r.len), board.rows.map((r) => board.col - r.start)))).catch(() => { mini.hidden = true; });
  const drop = () => m.close();
  ctx.signal.addEventListener('abort', drop, { once: true });
  load();
  await m.closed;
  ctx.signal.removeEventListener('abort', drop);
  return sent;
}

// TriviGalaxia — MI CLAN, el de la clase (docs/CLAN.md §18). Lo que es común a sus cinco pantallas; cada una es un archivo de views/clan/, que se pide al abrirla:
//
//   #/clan            portada.js     escudo, nombre y nivel; la bienvenida; lo que le falta a quien aún no está del todo
//   #/clan/chat       chat.js
//   #/clan/misiones   misiones.js
//   #/clan/gente      gente.js
//   #/clan/voto       voto.js
//
//   ?clase=ID   de qué clase, si está en varias. Sin ello, la última que abrió.
//
// Cada pieza exporta una función (env) → { el }, con env = { ctx, clan, clans, reload }: `clan`, lo de GET /api/clan/:id; `clans`, la lista entera; `reload()`, volver a
// pedirlo y a montar la pieza. Quién puede qué lo dice el servidor: si deja de poder (`clan_out`, o un 404), aquí se cierra sola y se dice una vez.
// No es de Operation Royale: sus clanes están dentro de ese juego.
import { h, mount, useCss } from '/js/core/dom.js';
import { currentClan, dropClan, rememberClan } from '/js/core/clan.js';
import { ws } from '/js/core/ws.js';
import { Button, EmptyState, ScreenHeader, Skeleton, toast } from '/js/ui/index.js';

const PIECES = {
  '/clan': () => import('./clan/portada.js'),
  '/clan/chat': () => import('./clan/chat.js'),
  '/clan/misiones': () => import('./clan/misiones.js'),
  '/clan/gente': () => import('./clan/gente.js'),
  '/clan/voto': () => import('./clan/voto.js'),
};

export default async function clanView(ctx) {
  await useCss('/css/views/clan.css');
  const host = h('section.view--wide.clan', Skeleton({ height: '14rem' }));
  let clans = null, clan = null, over = false;
  const message = (title, text, action) => mount(host, ScreenHeader({ title: 'Mi clan', back: true }), EmptyState({ kind: 'amigos', title, text, action }));
  const none = () => message('Ahora no tienes clan', 'El clan de la clase lo crea tu profe. Cuando lo haga, verás su escudo arriba.', Button({ label: 'Volver', onClick: () => ctx.navigate('/juegos') }));

  /** Ya no se puede: el clan entero, o solo el chat (y entonces, a la portada). */
  function close(what) {
    if (over || ctx.signal.aborted) return;
    over = true;
    if (what === 'clan') dropClan(clan.groupId);
    toast(what === 'chat' ? 'El chat del clan se ha cerrado para ti.' : 'El clan de la clase ya no está abierto para ti.', { id: 'clan-fuera' });
    ctx.navigate(what === 'chat' ? '/clan' : '/juegos', { replace: true });
  }

  async function load() {
    try {
      clans = (await ctx.api.get('/clan', { signal: ctx.signal })).clans;
      const wanted = ctx.query.clase ?? currentClan()?.groupId, chosen = clans.find((c) => String(c.groupId) === String(wanted)) ?? clans[0];
      if (!chosen) return none();
      const [data, piece] = await Promise.all([ctx.api.get(`/clan/${chosen.groupId}`, { signal: ctx.signal }), PIECES[ctx.route.pattern]()]);
      if (ctx.signal.aborted) return undefined;
      clan = data.clan;
      rememberClan(clan.groupId);
      return mount(host, (await piece.default({ ctx, clan, clans, reload: load })).el);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return undefined;
      if (e?.status === 404) return none();
      return message('No se ha podido abrir', e?.isNetwork ? 'No hay conexión.' : ctx.api.messageOf(e), Button({ label: 'Probar otra vez', onClick: load }));
    }
  }
  ctx.onCleanup(ws.on('clan_out', (m) => { if (clan && m.groupId === clan.groupId && (m.what === 'clan' || ctx.route.pattern === '/clan/chat')) close(m.what); }));
  load();
  return { el: host };
}

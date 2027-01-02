// TriviGalaxia — MI CLAN, el de la clase (docs/CLAN.md §18). Lo que es común a sus cinco pantallas; cada una es un archivo de views/clan/, que se pide al abrirla:
//
//   #/clan            portada.js     escudo, nombre y nivel; la barra, los rayos y la misión; en el ordenador, también el chat
//   #/clan/chat       chat.js
//   #/clan/misiones   misiones.js
//   #/clan/gente      gente.js
//   #/clan/voto       voto.js
//
//   ?clase=ID   de qué clase, si está en varias. Sin ello, la última que abrió.
//
// Cada pieza exporta una función (env) → { el, destroy? }, con env = { ctx, clan, clans, front, reload }: `clan`, lo de GET /api/clan/:id; `front`, el resto de esa respuesta
// (energy, mission, vote, voteUntil, rewards, levelUp); `clans`, la lista entera; `reload()`, volver a pedirlo y a montar la pieza, soltando la de antes.
// Quien aún no ha dicho «Entendido» ve la bienvenida, entre por donde entre. Quién puede qué lo dice el servidor: si deja de poder (`clan_out`, o un 404), aquí se cierra sola
// y se dice una vez. No es de Operation Royale: sus clanes están dentro de ese juego.
import { h, mount, useCss } from '/js/core/dom.js';
import { currentClan, dropClan, rememberClan } from '/js/core/clan.js';
import { ws } from '/js/core/ws.js';
import { Button, EmptyState, ScreenHeader, Skeleton, toast } from '/js/ui/index.js';
import { Bienvenida, wide } from './clan/comun.js';

const PIECES = {
  '/clan': () => import('./clan/portada.js'),
  '/clan/chat': () => import('./clan/chat.js'),
  '/clan/misiones': () => import('./clan/misiones.js'),
  '/clan/gente': () => import('./clan/gente.js'),
  '/clan/voto': () => import('./clan/voto.js'),
};

export default async function clanView(ctx) {
  const here = ctx.route.pattern, chatHere = () => here === '/clan/chat' || (here === '/clan' && wide());
  await Promise.all([useCss('/css/views/clan.css'), useCss('/css/views/clan-chat.css')]);
  const host = h('section.view--wide.clan', { class: `clan--${here.slice(6) || 'portada'}` }, Skeleton({ height: '14rem' }));
  let clans = null, clan = null, over = false, piece = null, turn = 0, arrived = null;
  const entered = new Promise((ok) => { arrived = ok; });      // al entrar, el router cierra las ventanas abiertas: las de aquí, después
  function show(next) { piece?.destroy?.(); piece = next; mount(host, next.el); }
  const message = (title, text, action) => show({ el: h('div', ScreenHeader({ title: 'Mi clan', back: '/juegos' }), EmptyState({ kind: 'amigos', title, text, action })) });
  const none = () => (ctx.session.me?.isTeacher
    ? message('El clan de tu clase', 'Se enciende en «Mis clases», en la pestaña «Clan» de cada clase.', Button({ label: 'Ir a mis clases', icon: 'clase', onClick: () => ctx.navigate('/mis-clases') }))
    : message('Los clanes son de clase', 'Si tu profe te ha dado un código, ponlo aquí. Si ya estás en su clase, el escudo saldrá solo cuando encienda el clan.', Button({ label: 'Tengo un código', icon: 'clase', size: 'lg', onClick: () => ctx.navigate('/mis-clases/unirse') })));

  /** Ya no se puede: el clan entero, o solo el chat (y entonces, a la portada). */
  function close(what) {
    if (over || ctx.signal.aborted) return;
    if (what === 'chat' && here === '/clan') { load(); return; }
    over = true;
    if (what === 'clan') dropClan(clan.groupId);
    toast(what === 'chat' ? 'El chat del clan se ha cerrado para ti.' : 'El clan de la clase ya no está abierto para ti.', { id: 'clan-fuera' });
    ctx.navigate(what === 'chat' ? '/clan' : '/juegos', { replace: true });
  }

  async function load() {
    const mine = ++turn;
    try {
      clans = (await ctx.api.get('/clan', { signal: ctx.signal })).clans;
      const wanted = ctx.query.clase ?? currentClan()?.groupId, chosen = clans.find((c) => String(c.groupId) === String(wanted)) ?? clans[0];
      if (!chosen) return none();
      const [front, { default: open }] = await Promise.all([ctx.api.get(`/clan/${chosen.groupId}`, { signal: ctx.signal }), PIECES[here]()]);
      if (ctx.signal.aborted || mine !== turn) return undefined;
      clan = front.clan;
      rememberClan(clan.groupId);
      const env = { ctx, clan, clans, front, reload: load }, next = clan.gate === 'welcome' ? Bienvenida(env) : await open(env);
      if (ctx.signal.aborted || mine !== turn) { next.destroy?.(); return undefined; }
      show(next);
      await entered;
      if (piece === next) next.onShow?.();
      return undefined;
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return undefined;
      if (e?.status === 404) return none();
      return message('No se ha podido abrir', e?.isNetwork ? 'No hay conexión.' : ctx.api.messageOf(e), Button({ label: 'Probar otra vez', onClick: load }));
    }
  }
  ctx.onCleanup(ws.on('clan_out', (m) => { if (clan && m.groupId === clan.groupId && (m.what === 'clan' || chatHere())) close(m.what); }));
  ctx.onCleanup(() => { turn++; piece?.destroy?.(); });
  load();
  return { el: host, onShow: () => arrived() };
}

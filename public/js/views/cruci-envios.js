// TriviGalaxia — DE TUS AMIGOS · #/crucigramas/envios : los crucigramas que te han enviado y los que has enviado tú.
// Datos: GET /api/crosswords/sends. Cada envío es una postal: se juega, y al terminarlo se ven los dos resultados y se contesta con un
// gesto. Los mensajes secretos (§12) van en la misma bandeja: su texto no se ve hasta resolverlos, se contestan con otro y se puede decir
// que no han gustado; desde entonces no llega nada de esa persona, y abajo se ve de quién y se puede cambiar. Lo que llega mientras se mira (uno nuevo, un resultado, un gesto) sale solo.
import { h, mount, fx, plural } from '/js/core/dom.js';
import { Button, EmptyState, IconButton, Segmented, Skeleton, confirmDialog, toast } from '/js/ui/index.js';
import { onControl } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { openReport, unfriend } from '/js/online/cruci-message.js';
import { sendCardArt } from '/js/art/crucigramas/diario.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { guideMapEl } from '/js/art/guias/gorros.js';
import { SEND_GESTURES } from '/shared/crosswords.js';
import { cruCss, diaTexto, fallo, pantalla, playTitle } from './cruci-partida/comun.js';

const DAY = 86_400_000;
const mark = (r) => (r ? { stars: r.stars, helps: r.helps + r.told } : null);
const title = (s) => (s.kind === 'message' ? (s.mine ? 'Mensaje secreto' : `Un mensaje de ${s.friend.username}`) : s.kind === 'daily' ? `El del ${diaTexto(s.day)}` : s.kind === 'map' ? `${playTitle({ play: s.puzzle, map: s.map, n: s.n, kind: 'map' }).title} · Nivel ${s.n}` : 'Crucigrama');
function left(expiresAt) {
  const days = Math.ceil((Date.parse(expiresAt) - rc.serverNow()) / DAY);
  return days <= 1 ? 'Último día' : `Quedan ${days} días`;
}

export default async function view(ctx) {
  await cruCss('envios');
  const el = pantalla('cruc-envios');
  let data = null, side = 'received', answering = null, painted = false;      // answering: id del envío con los gestos abiertos
  const bodyEl = h('div.cruc-envios__cuerpo');
  const leftEl = h('p.cruc-envios__quedan');
  const tabs = h('div.cruc-envios__pestanas');
  const escribir = Button({ label: 'Escribir un mensaje', icon: 'editar', class: 'cruc-envios__escribir', dataset: { act: 'mensaje' }, onClick: () => ctx.navigate('/crucigramas/mensaje') });
  escribir.hidden = true;
  let picker = null;

  /* ---------- una postal ---------- */
  function card(s) {
    const mine = s.mine, them = s.friend.username;
    const [my, their] = mine ? [s.results.from, s.results.to] : [s.results.to, s.results.from];
    const [myGesture, theirGesture] = mine ? [s.gestures.from, s.gestures.to] : [s.gestures.to, s.gestures.from];
    const open = !mine && (s.status === 'pending' || s.status === 'started');
    const secreto = s.kind === 'message', escribible = secreto && !mine && s.status === 'done' && data.leftToday > 0;
    const note = s.status === 'done' ? (secreto && mine && myGesture == null && theirGesture == null ? '¡Lo ha descubierto!' : myGesture != null ? `Le has dicho: «${SEND_GESTURES[myGesture]}»` : '')
      : s.status === 'expired' ? 'Se acabó el tiempo' : mine ? `${s.status === 'started' ? 'Lo está haciendo' : 'Aún no lo ha empezado'} · ${left(s.expiresAt)}` : left(s.expiresAt);
    const actions = answering === s.id ? [gestures(s)] : [
      open ? Button({ label: s.status === 'started' ? 'Seguir' : '¡Jugar!', icon: 'jugar', dataset: { act: 'jugar' }, onClick: () => ctx.navigate(`/crucigramas/jugar/${s.play}`) }) : null,
      escribible ? Button({ label: 'Contestar', icon: 'editar', size: 'sm', dataset: { act: 'escribir' }, onClick: () => ctx.navigate('/crucigramas/mensaje', { query: { para: s.friend.id } }) }) : null,
      s.canGesture ? Button({ label: escribible ? 'Un gesto' : 'Contestar', icon: 'corazon', variant: escribible ? 'secondary' : 'primary', size: 'sm', dataset: { act: 'contestar' }, onClick: () => { answering = s.id; paint(); el.querySelector(`[data-envio="${s.id}"] .cruc-gesto`)?.focus({ preventScroll: true }); } }) : null,
      mine ? null : IconButton({ icon: 'borrar', label: `Quitar el de ${them}`, size: 'sm', round: true, variant: 'ghost', class: 'cruc-envios__quitar', dataset: { act: 'quitar' }, onClick: () => discard(s) }),
      secreto && !mine ? h('button.cruc-envios__queja', { type: 'button', dataset: { act: 'queja' }, 'on:click': async () => { ctx.sfx.play('click'); if (await openReport(ctx, { id: s.id, name: them })) load(); } }, 'Esto no me ha gustado') : null,
    ].filter(Boolean);
    const art = sendCardArt({
      map: s.map ?? 'barrio', title: title(s), friend: { name: them, avatar: s.friend.equipped?.avatar ?? 'lumi', guide: s.friend.equipped?.guide }, side: mine ? 'to' : 'from', state: open && s.status === 'pending' ? 'new' : s.status,
      mine: mark(my), theirs: mark(their), gesture: theirGesture != null ? SEND_GESTURES[theirGesture] : null, note, ...(s.rows.length && { rows: s.rows, at: s.at }), secret: secreto ? { text: s.message?.text ?? null } : null, actions,
    });
    return h('li.cruc-envios__uno', { class: { 'es-nuevo': s.news }, dataset: { envio: s.id } }, art, s.news ? h('span.cruc-envios__nuevo', '¡Nuevo!') : null);
  }
  function gestures(s) {
    return h('div.cruc-envios__gestos', { role: 'group', aria: { label: `Contesta a ${s.friend.username}` } }, SEND_GESTURES.map((g, i) => h('button.cruc-gesto', { type: 'button', 'on:click': async (e) => {
      const all = [...e.currentTarget.parentElement.children];
      ctx.sfx.play('pop');
      for (const b of all) b.disabled = true;
      try {
        const { send } = await ctx.api.post(`/crosswords/sends/${s.id}/gesture`, { i });
        replace(send); answering = null; paint();
      } catch (err) {
        if (err?.name === 'AbortError') return;
        toast(err?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : err.message, { type: 'error', id: 'cruci-gesto' });
        answering = null; load();
      }
    } }, g)));
  }
  const replace = (send) => { for (const k of ['received', 'sent']) data[k] = data[k].map((x) => (x.id === send.id ? send : x)); };

  async function discard(s) {
    if (s.status !== 'done' && s.status !== 'expired' && !await confirmDialog({ title: '¿Quitar este crucigrama?', message: `Ya no podrás hacerlo. ${s.friend.username} no se entera.`, confirmLabel: 'Quitar', cancelLabel: 'Dejarlo' })) return;
    try { await ctx.api.del(`/crosswords/sends/${s.id}`); data.received = data.received.filter((x) => x.id !== s.id); ctx.session.refresh(); paint(); } catch (e) {
      if (e?.name === 'AbortError') return;
      if (e?.status === 404) load(); else toast(e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : e.message, { type: 'error', id: 'cruci-quitar' });
    }
  }

  /* ---------- de quién no le llega nada ---------- */
  let quietOpen = false;
  function quietBox() {
    if (side !== 'received' || !data.quiet?.length) return null;
    const box = h('details.cruc-envios__callados.cruc-papel', { open: quietOpen, 'on:toggle': () => { quietOpen = box.open; } },
      h('summary', `No te llega nada de ${plural(data.quiet.length, 'persona', 'personas')}`),
      h('p', 'Dijiste que un mensaje suyo no te había gustado. A quien lo mandó no se lo hemos dicho.'),
      h('ul', data.quiet.map((q) => h('li', h('span', h('b', q.username), h('small', q.byTeacher ? 'Hasta que tu profe lo mire.' : 'Hasta que tú lo cambies o dejéis de ser amigos.')),
        q.byTeacher ? null : Button({ label: 'Volver a recibir', size: 'sm', variant: 'secondary', ariaLabel: `Volver a recibir lo de ${q.username}`, dataset: { act: 'recibir' }, onClick: () => again(q) }),
        Button({ label: 'Quitar de amigos', size: 'sm', variant: 'secondary', ariaLabel: `Quitar a ${q.username} de tus amigos`, dataset: { act: 'quitar-amigo' }, onClick: async () => { if (await unfriend(ctx, q)) load(); } })))));
    return box;
  }
  async function again(q) {
    try { data.quiet = (await ctx.api.del(`/crosswords/messages/quiet/${q.id}`)).quiet; toast(`Te volverá a llegar lo que te mande ${q.username}.`, { type: 'success', id: 'cruci-callado' }); paint(); } catch (e) {
      if (e?.name !== 'AbortError') toast(e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : e.message, { type: 'error', id: 'cruci-callado' });
    }
  }

  /* ---------- pintar ---------- */
  function paint() {
    if (!data.allowed) {
      tabs.hidden = true; leftEl.hidden = true; escribir.hidden = true;
      mount(bodyEl, EmptyState({ art: 'adultos', title: 'Jugar con otros está apagado', text: 'Pide a un adulto que lo active en la Zona de adultos.', action: Button({ label: 'Volver', variant: 'secondary', sound: 'back', onClick: () => ctx.back('/crucigramas') }) }));
      return;
    }
    tabs.hidden = false; leftEl.hidden = false; escribir.hidden = !data.leftToday;
    const toPlay = data.received.filter((s) => s.status === 'pending' || s.status === 'started').length;
    const key = `${toPlay}`;
    if (picker?.key !== key) {
      picker = { key, el: Segmented({ options: [{ value: 'received', label: toPlay ? `Para ti (${toPlay})` : 'Para ti' }, { value: 'sent', label: 'Enviados' }], value: side, label: 'Qué crucigramas ver', fill: true, onChange: (v) => { side = v; answering = null; paint(); } }) };
      mount(tabs, picker.el);
    }
    leftEl.textContent = data.leftToday ? `Hoy te ${data.leftToday === 1 ? 'queda 1 envío' : `quedan ${data.leftToday} envíos`}` : 'Hoy ya has enviado todos los que puedes';
    const list = data[side];
    if (!list.length) {
      mount(bodyEl, h('div.cruc-envios__vacio.cruc-papel', h('span.cruc-envios__lumi', { aria: { hidden: 'true' } }, guideMapEl('barrio', { size: null, mood: 'wave', animated: true })),
        h('div', h('h2', side === 'received' ? 'Todavía no te han enviado ninguno' : 'Todavía no has enviado ninguno'),
          h('p', 'Escribe un mensaje secreto, o termina un crucigrama y pulsa «Enviar a un amigo»: cuando lo acabe, veréis quién lo ha sacado mejor y ganaréis una ayuda.')),
        Button({ label: 'Ir a los mapas', icon: 'aventura', onClick: () => ctx.navigate('/crucigramas/mapas') })), quietBox());
      return;
    }
    mount(bodyEl, h('ul.cruc-envios__lista', list.map(card)), quietBox());
  }

  async function load() {
    try {
      const next = await ctx.api.get('/crosswords/sends', { signal: ctx.signal });
      if (ctx.signal.aborted) return;
      data = next;
      // entra por donde hay novedades
      if (!painted && !data.received.some((s) => s.news || s.status === 'pending' || s.status === 'started') && data.sent.some((s) => s.news)) side = 'sent';
      paint();
      if (!painted) { painted = true; fx.stagger([...bodyEl.querySelectorAll('.cruc-envios__uno')].slice(0, 6), { step: 60 }); }
      if ([...data.received, ...data.sent].some((s) => s.news)) ctx.api.post('/crosswords/sends/seen', {}).then(() => ctx.session.refresh()).catch(() => {});
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return;
      tabs.hidden = true; leftEl.hidden = true; escribir.hidden = true;
      mount(bodyEl, fallo(ctx, e, () => { mount(bodyEl, Skeleton({ width: '100%', height: '16rem', radius: '1.2rem' })); load(); }));
    }
  }

  mount(el,
    h('header.cruc-cabeza', h('div', h('h1', 'De tus amigos'), h('p', 'Enviaos crucigramas y mensajes secretos')), escribir, h('span.cruc-envios__dibujo', { aria: { hidden: 'true' } }, helpIconEl('send', { size: null }))),
    h('div.cruc-envios__barra', tabs, leftEl), bodyEl);
  tabs.hidden = true;
  mount(bodyEl, Skeleton({ width: '100%', height: '16rem', radius: '1.2rem' }));
  load();
  for (const t of ['cw_send_new', 'cw_send_done', 'cw_send_gesture', 'friends_update', 'permission']) ctx.onCleanup(rc.on(t, () => load()));
  ctx.on(document, 'visibilitychange', () => { if (data && !document.hidden) load(); });
  onControl(ctx, () => load());
  return el;
}

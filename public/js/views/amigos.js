// TriviGalaxia — AMIGOS · #/amigos  (docs/API.md §14)
//
// Tu lista de amigos (avatar, nivel, liga y si están conectados), las solicitudes que te llegan y las que has
// enviado, y un buscador por apodo. Seguro por diseño: sin chat y sin datos personales. «Mensaje» lleva a
// los mensajes secretos de los crucigramas (docs/CRUCIGRAMAS.md §12): a quién se le puede escribir qué lo decide el servidor.
//
//   .amigos
//     ScreenHeader  (acción: «Añadir amigo» → lleva al buscador)
//     .amigos__grid               2 columnas (≥ 1100 px) → 1 columna
//       .amigos__main   Panel «Quieren ser tus amigos» (si hay) · Panel «Mis amigos»
//       .amigos__side   Panel «Buscar amigos» · aviso de seguridad · Panel «Solicitudes enviadas» (si hay)
//
// En vivo: el servidor avisa por WebSocket con `friends_update` (y `presence` cuando un amigo entra o sale); la
// vista abre el socket compartido (`ctx.ws`) y repinta. Los premios (logro del primer amigo…) llegan en la
// respuesta del servidor y los celebra `friendActions` (js/views/perfil/social.js).

import { h, useCss, fx, plural, reducedMotion } from '/js/core/dom.js';
import {
  ScreenHeader, Panel, Button, IconButton, LinkButton, Chip, Badge, EmptyState, SkeletonRows, TextField, toast, confirmDialog,
} from '/js/ui/index.js';
import { icon, createMascot } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { gameAvailable } from '/js/core/games.js';
import { ACCOUNT } from '/shared/constants.js';
import { leagueName, playerAvatar, failState, friendActions } from '/js/views/perfil/social.js';
import { RankBadge } from '/js/ui/rank.js';

const MAX_PENDING = 30;       // solicitudes enviadas sin contestar (docs/API.md §14)
const SEARCH_WAIT = 350;      // espera entre pulsaciones antes de buscar
const SEARCH_MIN = 2;
const NAME_MAX = ACCOUNT?.usernameMax ?? 16;
const profileHref = (u) => `#/perfil/${encodeURIComponent(u.username)}`;
const subOf = (u) => `Nivel ${u.level} · ${leagueName(u.league)}`;
const byName = (a, b) => a.username.localeCompare(b.username, 'es', { sensitivity: 'base' });

export default async function view(ctx) {
  await useCss('/css/views/amigos.css');
  const amistad = friendActions(ctx);
  let data = null;                    // última respuesta de GET /friends
  const presence = new Map();         // id → 'online' | 'playing' | 'offline' (avisos en vivo, mandan sobre `online`)
  let loadToken = 0;
  let lumi = null;
  ctx.onCleanup(() => lumi?.destroy());

  /* ----------------------------- esqueleto fijo ----------------------------- */
  const inBox = h('div.amigos__slot');
  const outBox = h('div.amigos__slot');
  const listBox = h('div.amigos__slot');
  const search = buildSearch();
  const safety = h('aside.amigos-safe', { aria: { label: 'Consejo de seguridad' } },
    h('span.amigos-safe__icon', { aria: { hidden: 'true' } }, icon('escudo', { size: null })),
    h('p', h('strong', 'Añade solo a amigos que conozcas de verdad.'), ' Nadie ve tus datos, y quien no es tu amigo no te puede escribir.'));
  const grid = h('div.amigos__grid',
    h('div.amigos__main', inBox, listBox),
    h('div.amigos__side', search.el, safety, outBox));
  const body = h('div.amigos__body', grid);
  const el = h('section.view--wide.amigos',
    ScreenHeader({
      title: 'Amigos', icon: 'amigos', subtitle: 'Tu pandilla espacial', back: '/online',
      actions: [Button({ label: 'Añadir amigo', icon: 'anadir', size: 'sm', variant: 'secondary', class: 'amigos__add', onClick: () => search.focus(true) })],
    }),
    body);
  ctx.keys({
    Escape: () => { if (search.clear()) return; ctx.back('/online'); },
    '/': (e) => { e?.preventDefault?.(); search.focus(true); },
  });

  /* ----------------------------- datos ----------------------------- */
  const full = () => !!data && data.counts.friends >= data.max;
  const pendingFull = () => !!data && data.counts.outgoing >= MAX_PENDING;
  const stateOf = (f) => presence.get(f.id) ?? (f.online ? 'online' : 'offline');

  async function load({ silent = false } = {}) {
    const token = ++loadToken;
    if (!silent) {
      body.replaceChildren(grid);
      listBox.replaceChildren(Panel({ pad: 'sm', title: 'Mis amigos', icon: 'amigos', aria: { busy: 'true' } }, h('div', { role: 'status', aria: { label: 'Cargando tus amigos' } }, SkeletonRows({ rows: 4 }))));
      inBox.replaceChildren(); outBox.replaceChildren();
    }
    try {
      const res = await ctx.api.get('/friends', { signal: ctx.signal });
      if (token !== loadToken) return;
      const first = !data;
      data = res;
      for (const f of res.friends ?? []) if (presence.has(f.id) && (presence.get(f.id) !== 'offline') === !!f.online && presence.get(f.id) !== 'playing') presence.delete(f.id);
      paint({ animate: !silent || first });
    } catch (e) {
      if (e.name === 'AbortError' || ctx.api.is(e, 'unauthorized') || token !== loadToken) return;
      if (silent && data) return;                         // un refresco en segundo plano que falla no rompe la pantalla
      body.replaceChildren(failState(ctx, e, () => load()));
    }
  }
  /** Tras cualquier cambio: vuelve a pedir la lista (el servidor manda) y repite la búsqueda en pantalla. */
  const refresh = () => Promise.all([load({ silent: true }), search.rerun()]);

  /* ----------------------------- acciones ----------------------------- */
  const act = async (fn, user) => { const r = await fn(user); if (r.ok || !ctx.api.is(r.error, 'unauthorized')) await refresh(); return r; };
  async function removeFriend(f) {
    const ok = await confirmDialog({
      title: `¿Eliminar a ${f.username}?`, danger: true, icon: 'amigos',
      message: 'Dejará de estar en tu lista de amigos. Podrás volver a enviarle una solicitud cuando quieras.',
      confirmLabel: 'Sí, eliminar', cancelLabel: 'No, mejor no',
    });
    if (ok) await act(amistad.remove, f);
  }

  /* ----------------------------- pintar ----------------------------- */
  function personRow(u, sub, ...actions) {
    return h('li.amigos-row', { dataset: { user: u.username } },
      h('span.amigos-row__avatar', playerAvatar(u, null), RankBadge(u.level, { pin: true })),       // insignia de rango, prendida en el avatar
      h('span.amigos-row__who',
        h('a.amigos-row__name', { href: profileHref(u), title: `Ver el perfil de ${u.username}`, 'on:click': () => ctx.sfx.play('click') }, u.username),
        h('span.amigos-row__sub', sub)),
      h('span.amigos-row__actions', actions));
  }

  function presenceChip(f) {
    const st = stateOf(f);
    return h('span', { class: ['amigos-presence', st !== 'offline' ? 'is-on' : 'is-off'] }, h('i', { aria: { hidden: 'true' } }), st === 'playing' ? 'Jugando' : st === 'online' ? 'En línea' : 'Sin conexión');
  }

  function friendCard(f) {
    const on = stateOf(f) !== 'offline';
    return h('li', { class: ['amigos-card', { 'is-on': on }], dataset: { user: f.username, id: String(f.id) } },
      h('div.amigos-card__who',
        h('span.amigos-card__avatar', playerAvatar(f, null), RankBadge(f.level, { pin: true })),
        h('span.amigos-card__text',
          h('a.amigos-card__name', { href: profileHref(f), aria: { label: `${f.username}: ver su perfil` }, 'on:click': () => ctx.sfx.play('click') }, f.username),
          h('span.amigos-card__sub', subOf(f)),
          presenceChip(f)),
        h('span.amigos-card__go', { aria: { hidden: 'true' } }, icon('flecha-derecha', { size: null }))),
      h('div.amigos-card__actions',
        !control.modeOn('private') ? null : Button({ label: 'Retar', icon: 'rayo', size: 'sm', variant: on ? 'primary' : 'secondary', ariaLabel: `Retar a ${f.username}`, dataset: { act: 'retar' }, onClick: () => ctx.navigate('/online', { query: { retar: f.username } }) }),
        !gameAvailable('crosswords') ? null : Button({ label: 'Mensaje', icon: 'editar', size: 'sm', variant: 'secondary', ariaLabel: `Mandar un mensaje secreto a ${f.username}`, dataset: { act: 'mensaje' }, onClick: () => ctx.navigate('/crucigramas/mensaje', { query: { para: f.id } }) }),
        Button({ label: 'Perfil', icon: 'perfil', size: 'sm', variant: 'ghost', ariaLabel: `Ver el perfil de ${f.username}`, dataset: { act: 'perfil' }, onClick: () => ctx.navigate(`/perfil/${encodeURIComponent(f.username)}`) }),
        IconButton({ icon: 'borrar', label: `Eliminar a ${f.username} de tus amigos`, size: 'sm', dataset: { act: 'eliminar' }, onClick: () => removeFriend(f) })));
  }

  onControl(ctx, () => { if (data?.friends?.length && listBox.isConnected) paintFriends(false); });
  function paintFriends(animate) {
    const friends = [...(data.friends ?? [])].sort((a, b) => (stateOf(b) !== 'offline') - (stateOf(a) !== 'offline') || byName(a, b));
    const online = friends.filter((f) => stateOf(f) !== 'offline').length;
    const head = [
      online ? Chip({ label: `${online} en línea`, variant: 'ok', class: 'amigos__online' }) : null,
      Chip({ label: `${data.counts.friends} de ${data.max}`, class: 'amigos__count' }),
    ];
    let content;
    if (!friends.length) {
      content = EmptyState({
        kind: 'amigos', size: 170, title: 'Aún no tienes amigos aquí',
        text: 'Busca a tus amigos por su apodo y envíales una solicitud. ¡Jugar juntos mola más!',
        action: Button({ label: 'Buscar amigos', icon: 'buscar', onClick: () => search.focus(true) }),
      });
    } else {
      const list = h('ul.amigos-cards', { aria: { label: 'Mis amigos' } }, friends.map(friendCard));
      content = [list, full() ? h('p.amigos-note.is-warn', `Tu lista está completa (${data.max} amigos). Para añadir a alguien, antes tendrás que quitar a otro.`) : null];
      if (animate) fx.stagger([...list.children].slice(0, 12), { delay: 45 });
    }
    listBox.replaceChildren(Panel({ pad: 'sm', title: 'Mis amigos', icon: 'amigos', actions: head, class: 'amigos-panel amigos-panel--list' }, content));
  }

  function paintRequests(animate) {
    const incoming = data.incoming ?? [];
    if (incoming.length) {
      const list = h('ul.amigos-rows', { aria: { label: 'Solicitudes recibidas' } }, incoming.map((u) => personRow(u, subOf(u),
        Button({ label: 'Aceptar', icon: 'check', size: 'sm', variant: 'success', ariaLabel: `Aceptar a ${u.username}`, dataset: { act: 'aceptar' }, onClick: () => act(amistad.accept, u) }),
        Button({ label: 'Rechazar', size: 'sm', variant: 'ghost', ariaLabel: `Rechazar a ${u.username}`, dataset: { act: 'rechazar' }, onClick: () => act(amistad.reject, u) }))));
      inBox.replaceChildren(Panel({
        pad: 'sm', title: 'Quieren ser tus amigos', icon: 'regalo', glow: true, class: 'amigos-panel amigos-panel--in',
        actions: [Badge({ count: incoming.length })],
      }, list, full() ? h('p.amigos-note.is-warn', 'Tu lista está completa: para aceptar, antes tendrás que quitar a un amigo.') : null));
      if (animate) fx.stagger([...list.children], { delay: 60 });
    } else inBox.replaceChildren();

    const outgoing = data.outgoing ?? [];
    if (outgoing.length) {
      outBox.replaceChildren(Panel({
        pad: 'sm', title: 'Solicitudes enviadas', icon: 'reloj', class: 'amigos-panel amigos-panel--out',
        actions: [Chip({ label: `${outgoing.length} de ${MAX_PENDING}` })],
      },
        h('ul.amigos-rows', { aria: { label: 'Solicitudes enviadas' } }, outgoing.map((u) => personRow(u, 'Esperando su respuesta',
          Button({ label: 'Cancelar', size: 'sm', variant: 'ghost', ariaLabel: `Cancelar la solicitud a ${u.username}`, dataset: { act: 'cancelar' }, onClick: () => act(amistad.cancel, u) })))),
        pendingFull() ? h('p.amigos-note.is-warn', `Tienes ${MAX_PENDING} solicitudes esperando respuesta. Cancela alguna para poder enviar más.`) : null));
    } else outBox.replaceChildren();
  }

  function paint({ animate = true } = {}) {
    // el foco no se pierde al repintar: si estaba en un botón de una fila, vuelve al mismo sitio (o al buscador)
    const active = document.activeElement;
    const keep = active && grid.contains(active) && !search.el.contains(active)
      ? { user: active.closest('[data-user]')?.dataset.user, act: active.dataset?.act } : null;
    paintRequests(animate);
    paintFriends(animate);
    search.setLimits();
    if (keep) {
      const again = keep.user ? [...grid.querySelectorAll('[data-user]')].find((n) => n.dataset.user === keep.user && !search.el.contains(n))?.querySelector(keep.act ? `[data-act="${keep.act}"]` : 'a, button') : null;
      (again ?? grid.querySelector('.amigos-panel a, .amigos-panel button') ?? search.field.input).focus({ preventScroll: true });
    }
  }

  /* ----------------------------- buscador ----------------------------- */
  function buildSearch() {
    let q = '';
    let timer = 0;
    let token = 0;
    let ctrl = null;
    const results = h('div.amigos-search__results', { aria: { live: 'polite' } });
    const limits = h('p.amigos-note');
    const field = TextField({
      label: 'Apodo de tu amigo', placeholder: 'Escribe su apodo…', icon: 'buscar', maxLength: NAME_MAX, name: 'buscar-amigo',
      transform: (t) => t.replace(/\s+/g, ''),
      onInput: (v) => schedule(v), onEnter: (v) => { clearTimeout(timer); run(v); },
    });
    field.input.setAttribute('role', 'searchbox');
    const panel = Panel({ pad: 'sm', title: 'Buscar amigos', icon: 'buscar', class: 'amigos-panel amigos-search' }, field, results, limits);
    ctx.onCleanup(() => { clearTimeout(timer); ctrl?.abort(); });

    function idle() {
      if (!lumi) lumi = createMascot({ size: 84, mood: 'idle' });
      results.replaceChildren(h('div.amigos-search__idle', h('span.amigos-search__lumi', { aria: { hidden: 'true' } }, lumi.el),
        h('p', 'Pídele a tu amigo su apodo y escríbelo aquí. Con ', h('strong', '2 letras'), ' ya empiezo a buscar.')));
    }
    function schedule(v) {
      clearTimeout(timer);
      const text = v.trim();
      if (text.length < SEARCH_MIN) { q = ''; token++; ctrl?.abort(); idle(); return; }
      timer = setTimeout(() => run(text), SEARCH_WAIT);
    }
    async function run(v, { silent = false } = {}) {
      const text = String(v ?? '').trim();
      if (text.length < SEARCH_MIN) { if (!silent) { field.setError(`Escribe al menos ${SEARCH_MIN} letras del apodo.`); } return; }
      q = text;
      const mine = ++token;
      ctrl?.abort(); ctrl = new AbortController();
      const off = () => ctrl?.abort();
      ctx.signal?.addEventListener('abort', off, { once: true });
      if (!silent) results.replaceChildren(h('div', { role: 'status', aria: { label: 'Buscando' } }, SkeletonRows({ rows: 2 })));
      try {
        const res = await ctx.api.get('/friends/search', { query: { q: text }, signal: ctrl.signal, retries: 0 });
        if (mine !== token) return;
        paintResults(res.results ?? [], text, !silent);
      } catch (e) {
        if (e.name === 'AbortError' || mine !== token || ctx.api.is(e, 'unauthorized')) return;
        if (silent) return;
        results.replaceChildren(h('div.amigos-search__msg', { role: 'alert' },
          h('p', e.isNetwork ? 'No hay conexión. Comprueba el wifi y vuelve a probar.' : ctx.api.messageOf(e)),
          Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', onClick: () => run(text) })));
      }
    }
    function actionFor(u) {
      if (u.relation === 'friend') return Chip({ label: 'Ya sois amigos', variant: 'ok', icon: 'check' });
      if (u.relation === 'incoming') return Button({ label: 'Aceptar', icon: 'check', size: 'sm', variant: 'success', ariaLabel: `Aceptar a ${u.username}`, dataset: { act: 'aceptar' }, onClick: () => act(amistad.accept, u) });
      if (u.relation === 'outgoing') return [Chip({ label: 'Enviada', icon: 'reloj' }), Button({ label: 'Cancelar', size: 'sm', variant: 'ghost', ariaLabel: `Cancelar la solicitud a ${u.username}`, dataset: { act: 'cancelar' }, onClick: () => act(amistad.cancel, u) })];
      const blocked = full() || pendingFull();
      return Button({ label: 'Añadir', icon: 'anadir', size: 'sm', disabled: blocked, title: blocked ? 'Ahora mismo no puedes enviar más solicitudes' : undefined, ariaLabel: `Enviar solicitud de amistad a ${u.username}`, dataset: { act: 'anadir' }, onClick: () => act(amistad.request, u) });
    }
    function paintResults(list, text, animate) {
      if (!list.length) {
        results.replaceChildren(h('div.amigos-search__msg',
          h('p', h('strong', `No encontramos a nadie que empiece por «${text}».`), ' Revisa cómo se escribe, letra a letra, o pregúntaselo otra vez a tu amigo.')));
        return;
      }
      const ul = h('ul.amigos-rows', { aria: { label: `Jugadores que empiezan por ${text}` } }, list.map((u) => personRow(u, subOf(u), actionFor(u))));
      results.replaceChildren(ul);
      if (animate) fx.stagger([...ul.children], { delay: 40 });
    }
    idle();
    return {
      el: panel, field,
      focus(scroll) {
        if (scroll) panel.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
        field.input.focus({ preventScroll: true });
      },
      /** Vacía el campo si tenía algo (para Escape). Devuelve si hizo algo. */
      clear() { if (!field.input.value) return false; field.value = ''; schedule(''); field.clearState(); return true; },
      rerun: () => (q ? run(q, { silent: true }) : Promise.resolve()),
      setLimits() {
        if (!data) { limits.textContent = ''; return; }
        limits.classList.toggle('is-warn', full() || pendingFull());
        limits.textContent = full()
          ? `Tu lista está completa (${data.max} amigos). Quita a alguien para poder añadir a otro.`
          : pendingFull()
            ? `Tienes ${MAX_PENDING} solicitudes esperando respuesta. Cancela alguna para enviar más.`
            : `Puedes tener hasta ${data.max} amigos y ${MAX_PENDING} solicitudes esperando respuesta.`;
        for (const b of results.querySelectorAll('[data-act="anadir"]')) b.setDisabled?.(full() || pendingFull());
      },
    };
  }

  /* ----------------------------- en vivo ----------------------------- */
  const offs = [
    ctx.ws.on('friends_update', (msg) => {
      const name = msg.user?.username;
      if (msg.reason === 'request' && name) { ctx.sfx.play('notify'); toast(`¡${name} quiere ser tu amigo!`, { type: 'info', icon: 'amigos', id: 'amistad-viva' }); }
      else if (msg.reason === 'accepted' && name) { toast.success(`¡${name} ha aceptado tu solicitud!`, { icon: 'amigos', id: 'amistad-viva' }); ctx.particles.confetti({ count: 40 }); }
      // «cancelled» y «removed» no se anuncian: solo se actualiza la lista (nadie tiene que sentirse mal)
      ctx.session.refresh();
      refresh();
    }),
    ctx.ws.on('presence', (msg) => {
      if (!data || msg.userId == null) return;
      const f = (data.friends ?? []).find((x) => x.id === msg.userId);
      if (!f) return;
      presence.set(f.id, ['online', 'playing'].includes(msg.status) ? msg.status : 'offline');
      paintFriends(false);
    }),
  ];
  ctx.onCleanup(() => offs.forEach((off) => off()));
  try { ctx.ws.connectAsUser(); } catch { /* sin tiempo real: la pantalla funciona igual */ }
  // si el socket no está abierto, se refresca cada cierto tiempo para no quedarse viejo
  ctx.interval(() => { if (ctx.store.get('ws') !== 'open' && !document.hidden) load({ silent: true }); }, 45000);

  ctx.timeout(() => load(), 0);
  return el;
}

// TriviGalaxia — MIS CLASES · PROFE · pestaña «Clan» (docs/CLAN.md §14): el clan de ESTA clase. Nace apagado: hasta que se crea aquí, los alumnos no ven nada.
//
//   ClanTab(env, { onPending(n) })  → { el, load(), refresh() }      se carga al abrir la pestaña
//
// Cada pantalla, en ./clan/: preparar (la primera vez) · estado, avisos (lo de arriba) · leer · gente · ajustes. Las horas, en horario.js.
// «Mirar» (§9.1) es pedir los mensajes: lo hace esta pestaña al abrirse. Lo que pintan la lista de clases y los números de las pestañas no cuenta.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, SkeletonRows } from '/js/ui/index.js';
import { ws } from '/js/core/ws.js';
import { icon } from '/js/art/index.js';
import { escudoEl } from '/js/art/clan/escudo.js';
import { actionFailed, failBox } from './profe-comun.js';
import { Hint } from './clan/comun.js';
import { StatusCard } from './clan/estado.js';
import { AttentionBlock, LookBlock, reviewed } from './clan/avisos.js';
import { ReadView } from './clan/leer.js';
import { PeopleView } from './clan/gente.js';
import { SettingsView } from './clan/ajustes.js';
import { PrepareView } from './clan/preparar.js';

const VIEWS = { leer: ReadView, gente: PeopleView, ajustes: SettingsView };

export function ClanTab({ ctx, id, S, WaitingList, membersChanged, openMessages }, { onPending = () => {} } = {}) {
  const el = h('div.mcp-tab.mcp-clan.mcp-msg', SkeletonRows({ rows: 3 })), url = `/groups/${id}/clan`;
  let data = null, inbox = { attention: [], look: [] }, view = 'inicio', open = null, offEsc = null, timer = 0, prepare = null;
  const css = Promise.all([useCss('/css/views/mis-clases-clan.css'), useCss('/css/views/visto-bueno.css')]);

  /** Una petición: lo que responde, o null si ha fallado (y ya se ha dicho). */
  async function call(method, path, body = null) {
    try { return await (method === 'get' ? ctx.api.get(url + path, { signal: ctx.signal, query: body ?? {} }) : ctx.api[method](url + path, body)); } catch (e) { actionFailed(ctx, e); return null; }
  }
  function takeChat(chat) { data = { ...data, chat }; card.paint(); later(); return chat; }
  async function patch(body) {
    const r = await call('patch', '', body);
    if (!r) { card.paint(); return null; }
    data = { ...data, ...r }; S.group = { ...S.group, ...(data.on ? { clan: true } : { clan: undefined }) };
    return takeChat(r.chat);
  }
  async function post(path, body) { const r = await call('post', `/${path}`, body); return r && takeChat(r.chat); }
  async function reload() { const r = await call('get', ''); if (r) data = { ...data, ...r }; }
  function attention({ attention: list, look }) { inbox = { attention: list, look }; onPending(list.length, list.some((one) => one.kind === 'help')); ctx.session.refresh(); }

  const env = { ctx, id, S, WaitingList, call, patch, reload, go, attention, data: () => data, chat: () => data.chat, created(r) { data = r; prepare = null; membersChanged?.(); load(); } };
  const card = StatusCard({ chat: () => data.chat, post, patch });
  /** A su hora se abre o se cierra solo, y la votación también: entonces, y solo entonces, se vuelve a mirar. */
  function later() {
    clearTimeout(timer);
    const now = ws.serverNow(), at = Math.min(...[data.chat?.state.until ?? data.chat?.state.next, data.vote === 'open' ? data.voteUntil : null].filter((one) => one > now)), ms = at - now + 1500;      // sin ninguna, infinito
    if (ms < 86_400_000) timer = setTimeout(async () => { await reload(); if (ctx.signal.aborted) return; card.paint(); if (view === 'inicio' && data.vote === 'closed') paint(); later(); }, ms);
  }

  async function review(body, done) {
    const r = await call('post', '/review', body);
    if (!r) return;
    attention(r); reviewed(done);
    paint(); (el.querySelector('[data-atencion], .clp-ok') ?? el.querySelector('button'))?.focus?.({ preventScroll: true });
  }
  function paint() {
    if (!data.allOn) { mount(el, Hint('Los clanes de clase están apagados para todos en el Panel del profe.'), Button({ label: 'Panel del profe', icon: 'ajustes', size: 'sm', variant: 'secondary', href: '#/panel' })); return; }
    if (!data.ready) { prepare ??= PrepareView(env); mount(el, prepare.el); return; }
    const { clan, on } = data, head = h('div.clp-nombre', { class: { 'es-apagado': !on } }, escudoEl(clan.shield, { level: clan.level, size: 56 }), h('div', h('h2', clan.name), Hint(on ? `Nivel ${clan.level}` : 'Apagado: tus alumnos no lo ven.')));
    const nav = (label, icon, to) => Button({ label, icon, size: 'sm', variant: 'secondary', dataset: { act: `clan-${to}` }, onClick: () => { go(to); } });
    if (!on) {
      // apagado también llegan las peticiones de ayuda que quedaran sin ver
      mount(el, head, h('div', Button({ label: 'Encender el clan', dataset: { act: 'clan-encender' }, onClick: async () => { if (await patch({ enabled: true })) { paint(); } } })), inbox.attention.length ? AttentionBlock({ attention: inbox.attention, review, env }) : null);
      return;
    }
    const notes = AttentionBlock({ attention: inbox.attention, review, env });      // si hay algo, lo primero: en un portátil, debajo del chat no se vería
    const voted = data.vote !== 'closed' ? null : h('section.clp-caja.clp-votado', { role: 'status' }, icon('escudo', { size: 32 }), h('p', h('b', 'La votación del escudo y el nombre ha terminado.'), ' Falta tu visto bueno.'), Button({ label: 'Verlo', size: 'sm', dataset: { act: 'clan-votado' }, onClick: () => go('ajustes') }));
    mount(el, h('div.clp', voted, inbox.attention.length ? [notes, card.el] : [card.el, notes], LookBlock({ look: inbox.look, review, env }),
      h('div.clp-pie', head, h('div.mcp-msg__botones.clp-mas', nav('Leer el chat', 'ojo', 'leer'), nav('Quién puede escribir', 'amigos', 'gente'), Button({ label: 'Mensajes secretos', icon: 'crucigrama', size: 'sm', variant: 'secondary', dataset: { act: 'clan-secretos' }, onClick: () => openMessages?.() }), nav('Ajustes del clan', 'escudo', 'ajustes'))),
      h('p.mcp-msg__pie', 'La clase sabe que lo lees todo. El chat se borra solo a los 30 días; lo que alguien ha marcado o el filtro ha parado, a los 60.')));
  }

  /** Una de las pantallas de dentro, o «inicio», la de arriba. */
  async function go(to) {
    const from = view;
    open?.stop(); open = null; offEsc?.(); offEsc = null; view = to;
    if (to === 'inicio') { await load(); (el.querySelector(`[data-act="clan-${from}"]`) ?? el.querySelector('button'))?.focus({ preventScroll: true }); return; }
    open = VIEWS[to](env);
    offEsc = ctx.keys({ Escape: () => { go('inicio'); } });
    mount(el, open.el); el.scrollIntoView({ block: 'start' });
    await open.load();
  }
  async function load() {
    try {
      await css;
      const r = await ctx.api.get(url, { signal: ctx.signal });
      data = r;
      if (r.ready) attention(await ctx.api.get(`${url}/messages`, { signal: ctx.signal }));
    } catch (e) {
      if (e?.name !== 'AbortError') { if (data) actionFailed(ctx, e); else mount(el, failBox(ctx, e, load)); }
      return;
    }
    if (view !== 'inicio') return;
    if (data.chat) { card.paint(); later(); }
    paint();
  }
  ctx.onCleanup(() => clearTimeout(timer));
  ctx.onCleanup(ws.on('clan_alert', (m) => { if (String(m.groupId) === String(id) && view === 'inicio' && el.isConnected && el.offsetParent) load(); }));
  return { el, load, /** Ha cambiado quién está en la clase, o su visto bueno. */ refresh() { if (!data) return; if (!data.ready) prepare?.refresh(); else if (view === 'gente') open?.refresh(); }, /** Se ha vuelto a abrir la pestaña. */ open() { if (data && view === 'inicio') load(); } };
}

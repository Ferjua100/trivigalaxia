// TriviGalaxia — MIS CLASES · PROFE · el clan: «Ajustes del clan» (docs/CLAN.md §4 y §14): escudo y nombre, la votación, el chat y apagarlo en esta clase.
import { h, mount, plural } from '/js/core/dom.js';
import { Button, Switch, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { escudoEl } from '/js/art/clan/escudo.js';
import { CLAN, NAMES, SHIELDS } from '/shared/clan.js';
import { ws } from '/js/core/ws.js';
import { Hint, when } from './comun.js';

const nameOf = (id) => NAMES.find((n) => n.id === id)?.name ?? '';
export const VOTE_TIMES = [['five', 'Cinco minutos, ahora en clase'], ['tomorrow', 'Hasta mañana'], ['days', 'Tres días'], ['hand', 'Hasta que yo la cierre']];

/** «¿Cuánto dura la votación?» @returns {Promise<string|null>} */
export async function voteTimeDialog({ later = false } = {}) {
  let chosen = null;
  const m = openModal({ title: 'Que vote la clase', size: 'sm', class: 'clp-modal', content: h('div.clp-listas', [...VOTE_TIMES, ...(later ? [['later', 'Ahora no']] : [])].map(([id, label]) => Button({ label, block: true, variant: id === 'five' ? 'primary' : 'secondary', dataset: { act: `votar-${id}` }, onClick: () => { chosen = id; m.close(); } })),
    Hint(`Cada persona marca hasta ${CLAN.vote.picks} escudos y ${CLAN.vote.picks} nombres. Es secreto. Al cerrar, tú das el visto bueno.`)) });
  await m.closed;
  return chosen;
}
/** Elegir escudo y nombre entre los que hay. `shields`/`names`: los más votados, para enseñar solo esos. @returns {Promise<{shield, name}|null>} */
export async function lookDialog({ level = 1, shield = null, name = null, shields = null, names = null } = {}) {
  let out = null;
  const pick = { shield, name }, tiles = (key, ids, draw, label) => h('div', { class: `clp-${key === 'shield' ? 'escudos' : 'nombres'}`, role: 'group', aria: { label } }, ids.map((id) => h('button', { type: 'button', aria: { pressed: String(pick[key] === id), label: key === 'shield' ? `Escudo: ${id.replace('-', ', ')}` : undefined }, 'on:click': (e) => {
    pick[key] = id; for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); go.setDisabled(!pick.shield || !pick.name);
  } }, draw(id))));
  const go = Button({ label: 'Ponerlos', icon: 'check', disabled: !pick.shield || !pick.name, dataset: { act: 'poner' }, onClick: () => { out = { ...pick }; m.close(); } });
  const m = openModal({ title: shields ? 'Lo más votado' : 'Escudo y nombre', size: 'lg', align: 'left', class: 'clp-modal', content: h('div.clp-listas', shields ? Hint('Da el visto bueno a uno de cada. El primero es el que más votos tiene.') : null,
    tiles('shield', shields ?? SHIELDS.map((s) => s.id), (id) => escudoEl(id, { level, size: 64 }), 'Escudo'), tiles('name', names ?? NAMES.map((n) => n.id), nameOf, 'Nombre')), actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() }), go] });
  await m.closed;
  return out;
}

export function SettingsView(env) {
  const el = h('div.clp'), look = h('section.clp-caja.clp-marca'), rest = h('div.clp');
  let vote = { state: 'none', until: null, shields: [], names: [] }, timer = 0, stopped = false;
  mount(el, h('div.clp-cab', Button({ label: 'Clan', icon: 'atras', size: 'sm', variant: 'secondary', sound: 'back', dataset: { act: 'volver' }, onClick: () => env.go('inicio') })), look, rest);

  async function act(body, done) {
    const r = await env.call('post', '/vote', body);
    if (!r) return;
    vote = r;
    if (done) toast.success(done, { id: 'clan-voto' });
    await env.reload(); paint();
  }
  const open = async () => { const time = await voteTimeDialog(); if (time) await act({ open: time }, 'Votación abierta. Tus alumnos la ven en su clan.'); };
  async function choose(top) {
    const chosen = await lookDialog({ level: env.data().clan.level, ...(top ? { shields: top.shields, names: top.names, shield: top.shields[0], name: top.names[0] } : {}) });
    if (chosen) await act(chosen, `Ahora el clan se llama ${nameOf(chosen.name)}.`);
  }
  /** La votación, como está ahora. Si se cierra sola, a su hora se vuelve a pedir. */
  async function fetchVote() {
    const r = await env.call('get', '/vote');
    if (!r || stopped) return;
    vote = r; paint();
  }
  function later() {
    clearTimeout(timer);
    const ms = vote.state === 'open' && vote.until !== null ? vote.until - ws.serverNow() + 1500 : 0;
    if (ms > 0 && ms < 86_400_000) timer = setTimeout(fetchVote, ms);
  }
  function paint() {
    later();
    const { clan, chat } = env.data(), n = CLAN.vote.offer, counted = vote.shields.length && vote.names.length, top = (list) => list.slice(0, n).map((x) => x.id);
    const row = (...nodes) => h('div.mcp-msg__botones', nodes);
    const body = vote.state === 'open' ? [Hint('La clase está votando. ', vote.until ? `Se cierra sola: ${when(vote.until).replace(/^./, (c) => c.toLowerCase())}.` : 'La cierras tú.', ' Hasta entonces no se ve ningún recuento.'), row(Button({ label: 'Cerrar la votación', size: 'sm', dataset: { act: 'voto-cerrar' }, onClick: () => act({ close: true }) }))]
      : vote.state === 'closed' ? (counted ? [h('p', 'Ya han votado. Falta tu visto bueno.'), h('ol.clp-recuento', vote.shields.slice(0, n).map((s) => h('li', escudoEl(s.id, { level: clan.level, size: 52 }), plural(s.votes, 'voto', 'votos')))), h('ol.clp-recuento', vote.names.slice(0, n).map((x) => h('li', h('b', nameOf(x.id)), plural(x.votes, 'voto', 'votos')))), row(Button({ label: 'Dar el visto bueno', icon: 'check', size: 'sm', dataset: { act: 'voto-bueno' }, onClick: () => choose({ shields: top(vote.shields), names: top(vote.names) }) }))]
        : [Hint('Han votado muy pocos para enseñar el recuento: se sabría de quién es cada voto. Elige tú, o que voten otra vez.'), row(Button({ label: 'Elegir yo', size: 'sm', dataset: { act: 'elegir' }, onClick: () => choose() }), Button({ label: 'Votar otra vez', size: 'sm', variant: 'secondary', dataset: { act: 'votar' }, onClick: open }))])
        : [Hint(`${clan.named ? 'Elegido.' : 'Todavía tiene el escudo y el nombre de salida.'} Puede votar la clase, o los eliges tú.`), row(Button({ label: 'Que vote la clase', size: 'sm', dataset: { act: 'votar' }, onClick: open }), Button({ label: 'Elegir yo', size: 'sm', variant: 'secondary', dataset: { act: 'elegir' }, onClick: () => choose() }))];
    mount(look, escudoEl(clan.shield, { level: clan.level, size: 96 }), h('div.clp-listas', h('h2', clan.name), body));
    mount(rest, h('section.clp-caja', Switch({ checked: chat.on, label: 'El chat de esta clase', sub: 'Apagado, nadie lo ve. Lo escrito se guarda hasta que caduque.', onChange: async (on) => { await env.patch({ chat: on }); paint(); } })),
      h('section.clp-caja.clp-apagar', h('div', h('b', 'Apagar el clan'), Hint('Tus alumnos dejan de verlo entero. No se borra nada: al encenderlo sigue igual.')), Button({ label: 'Apagar el clan', size: 'sm', variant: 'ghost', dataset: { act: 'clan-apagar' }, onClick: off })));
  }
  async function off() {
    if (!await confirmDialog({ title: '¿Apagar el clan?', message: 'Tus alumnos dejarán de verlo, también el chat. Se guarda todo, y sigue igual cuando lo enciendas.', confirmLabel: 'Apagar', cancelLabel: 'Dejarlo' })) return;
    if (await env.patch({ enabled: false })) env.go('inicio');
  }
  async function load() {
    paint();
    await fetchVote();
    el.querySelector('[data-act="volver"]')?.focus({ preventScroll: true });
  }
  const stop = () => { stopped = true; clearTimeout(timer); };
  env.ctx.onCleanup(stop);
  return { el, load, stop };
}

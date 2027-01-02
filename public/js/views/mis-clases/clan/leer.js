// TriviGalaxia — MIS CLASES · PROFE · el clan: «Leer el chat» (docs/CLAN.md §14). Todo: también lo parado, lo quitado y lo que borró quien lo escribió, cada cosa con su borde y su frase.
// Mientras está abierta se mira en directo (clan_watch); al salir, se deja de mirar.
import { h, mount } from '/js/core/dom.js';
import { Button, EmptyState, IconButton, Segmented, Switch, TextField, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { ws } from '/js/core/ws.js';
import { CLAN } from '/shared/clan.js';
import { slotOfText } from '/shared/clan-frases.js';
import { dayOf } from '../profe-comun.js';
import { dayTitle, face, hourOf, nameFor, said, whyStopped } from './comun.js';
import { muteDialog } from './silenciar.js';

export function ReadView(env) {
  const { ctx, S, id } = env;
  let messages = [], more = false, phrases = null, only = 'todo', alive = true, pin = false, wait = 0, pinned = null;
  const list = h('ol.clp-hilo', { aria: { label: `El chat de ${S.group.name}` } }), older = h('div.clp-mas'), filter = h('div'), box = h('div.clp-escribe'), fresh = Button({ label: 'Mensajes nuevos', icon: 'abajo', size: 'sm', dataset: { act: 'bajar' }, onClick: () => toEnd() });
  const freshHost = h('div.clp-nuevos', { hidden: true }, fresh);
  const el = h('div.clp', h('div.clp-cab.clp-barra', Button({ label: 'Clan', icon: 'atras', size: 'sm', variant: 'secondary', sound: 'back', dataset: { act: 'volver' }, onClick: () => env.go('inicio') }), filter), older, list, freshHost, box);

  /* ---------- un mensaje ---------- */
  function note(m, name) {
    if (m.status === 'stopped') return m.kind === 'help' ? 'Solo lo ves tú' : whyStopped(m);
    if (m.status === 'removed') return `Lo has quitado. La clase ya no lo ve; ${name} sabe que lo quitaste tú.`;
    if (m.status === 'self_removed' && m.reason === 'alone') return 'Nadie fue a esa partida, y se quitó sola. Solo lo ves tú.';
    if (m.status === 'self_removed') return `Lo borró ${name}. Solo lo ves tú.`;
    if (m.status === 'hidden') return 'Escondido a la clase: a varias personas no les ha gustado. Decide tú en «Clan».';
    if (m.id === pinned) return 'Fijado hasta mañana';
    return m.reports ? (m.reviewed ? 'Alguien lo marcó. Ya lo has visto.' : 'A alguien no le ha gustado') : null;
  }
  const CLASS = { stopped: 'parado', removed: 'quitado', self_removed: 'quitado', hidden: 'parado' };
  function row(m) {
    if (m.kind === 'system') return h('li.clp-aviso', { dataset: { mensaje: m.id } }, said(m));
    const mine = m.kind === 'teacher', name = mine ? 'Tú' : nameFor(S, m.by.id, m.by), live = m.status === 'sent' || m.status === 'hidden', text = note(m, name);
    return h('li.clp-m', { class: [CLASS[m.status], mine && 'profe', ['phrase', 'emote'].includes(m.kind) && 'frase'], dataset: { mensaje: m.id } }, mine ? h('span.clp-profe', { aria: { hidden: 'true' } }, icon('clase', { size: 34 })) : face(S, m.by.id, m.by),
      h('div', h('span.clp-m__n', name, h('small', hourOf(m.at))), h('p', said(m)), text ? h('em', text) : null),
      h('span.mcp-msg__acciones', live ? IconButton({ icon: 'borrar', label: mine ? 'Quitar tu mensaje' : `Quitar el mensaje de ${name}`, size: 'sm', dataset: { act: 'quitar', k: `q${m.id}` }, onClick: () => act({ id: m.id, action: 'remove' }, 'Quitado para toda la clase. Tú lo sigues teniendo 60 días.') })
        : m.kind === 'help' ? null : Button({ label: 'Borrar del todo', size: 'sm', variant: 'ghost', dataset: { act: 'borrar-todo', k: `b${m.id}` }, onClick: () => erase(m) }),
      mine || !live ? null : Button({ label: 'Silenciar', ariaLabel: `Silenciar a ${name}`, size: 'sm', variant: 'ghost', dataset: { act: 'silenciar', k: `s${m.id}` }, onClick: () => muteDialog(env, m.by.id, m.by) })));
  }
  async function act(body, done) {
    const r = await env.call('post', '/review', body);
    if (!r || !alive) return;
    toast.success(done, { id: 'clan-visto' });
    take(r); env.attention(r);
  }
  async function erase(m) {
    if (await confirmDialog({ title: '¿Borrar del todo?', message: 'Desaparece también de aquí. Si crees que hace falta guardarlo, apúntalo antes.', confirmLabel: 'Borrarlo', cancelLabel: 'Dejarlo', danger: true })) await act({ id: m.id, action: 'erase' }, 'Borrado del todo.');
  }

  /* ---------- la lista ---------- */
  /** La primera página, puesta al día; lo más viejo que ya estaba cargado se queda. */
  function take(r) {
    const first = r.messages[0]?.id ?? Infinity, old = messages.filter((m) => m.id < first);
    if (!old.length) more = r.more;
    messages = [...old, ...r.messages];
    if (r.phrases) phrases = r.phrases;
    paint();
  }
  const scroller = () => document.scrollingElement;
  const atEnd = () => { const s = scroller(); return s.scrollHeight - s.scrollTop - s.clientHeight < 160; };
  const toEnd = () => { freshHost.hidden = true; scroller().scrollTo({ top: scroller().scrollHeight, behavior: 'instant' }); };
  function paint() {
    const own = messages.some((m) => m.kind === 'own') || only === 'propio', shown = only === 'propio' ? messages.filter((m) => m.kind === 'own') : messages, focused = list.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    if (own && !filter.firstChild) mount(filter, Segmented({ size: 'sm', label: 'Qué se enseña', value: only, options: [{ value: 'todo', label: 'Todo' }, { value: 'propio', label: 'Solo su texto' }], onChange: (v) => { only = v; paint(); toEnd(); } }));
    mount(older, more ? Button({ label: 'Ver anteriores', size: 'sm', variant: 'ghost', dataset: { act: 'anteriores' }, onClick: before }) : null);
    let day = null;
    mount(list, shown.length ? shown.flatMap((m) => { const d = dayOf(m.at), head = d === day ? null : h('li.clp-dia', dayTitle(d)); day = d; return [head, row(m)]; }) : h('li', EmptyState({ guide: 'lumi', kind: 'amigos', size: 130, title: 'Todavía no hay mensajes', text: 'Aquí verás todo lo que se escriba en el chat de esta clase.' })));
    if (focused) (list.querySelector(`[data-k="${focused}"]`) ?? list.querySelector(`[data-mensaje="${focused.slice(1)}"] button`))?.focus({ preventScroll: true });
  }
  async function before() {
    const r = await env.call('get', '/messages', { before: messages[0].id });
    if (!r || !alive) return;
    const s = scroller(), from = s.scrollHeight - s.scrollTop;
    more = r.more; messages = [...r.messages, ...messages]; paint();
    s.scrollTo({ top: s.scrollHeight - from, behavior: 'instant' });
    older.querySelector('button')?.focus({ preventScroll: true });
  }
  async function refresh({ end = false } = {}) {
    const r = await env.call('get', '/messages');
    if (!r || !alive) return;
    const last = messages.at(-1)?.id ?? 0, near = end || atEnd();
    take(r); env.attention(r);
    if (near) toEnd(); else if ((messages.at(-1)?.id ?? 0) > last) freshHost.hidden = false;
  }
  /** Llega algo: se pide una vez aunque sean varios seguidos. */
  const soon = (m) => { if (String(m.groupId) !== String(id) || wait) return; wait = setTimeout(() => { wait = 0; refresh(); }, 700); };

  /* ---------- escribir a la clase ---------- */
  function composer() {
    if (!env.chat().on) { mount(box, h('p.clp-sub', 'El chat de esta clase está apagado. Se enciende en «Clan».')); return; }
    const field = TextField({ label: 'Escribe a la clase', placeholder: 'Escribe a la clase…', maxLength: CLAN.chat.chars, spellcheck: true, onEnter: () => go.press() });
    const go = Button({ label: 'Enviar', dataset: { act: 'enviar' }, onClick: async () => { const text = field.value.trim(); if (!text) { field.focus(); return; } if (await send({ text })) field.value = ''; field.focus(); } });
    mount(box, field, go, h('div.clp-escribe__mas', Switch({ checked: pin, label: 'Fijarlo hasta mañana', onChange: (on) => { pin = on; } }), phrases?.topics.length ? Button({ label: 'Frases', size: 'sm', variant: 'ghost', dataset: { act: 'frases' }, onClick: () => { pick(); } }) : null));
  }
  async function send(body) {
    const r = await env.call('post', '/messages', { ...body, ...(pin && { pin: true }) });
    if (!r) return false;
    if (pin) { pinned = r.message.id; pin = false; box.querySelector('.switch')?.setChecked(false); }
    await refresh({ end: true });
    return true;
  }
  function pick() {
    const all = phrases.topics.flatMap((t) => t.phrases);
    const m = openModal({ title: 'Frases hechas', size: 'sm', class: 'clp-modal', content: h('div.clp-listas', all.map((p) => {
      const slot = slotOfText(p.text), options = slot ? phrases.slots[slot] ?? [] : null;
      if (slot && !options.length) return null;
      const select = slot ? h('select', { aria: { label: 'Elige' } }, options.map((o) => h('option', { value: o.id }, o.text))) : null, [a, b] = p.text.split(/\{\w+\}/);
      const run = async () => { if (await send({ phrase: p.id, ...(slot && { v: select.value }) })) m.close(); };
      return slot ? h('div.clp-frase', h('span', a, select, b), Button({ label: 'Enviar', size: 'sm', onClick: run })) : Button({ label: p.text, block: true, variant: 'secondary', onClick: run });
    })) });
  }

  const offs = [ws.on('clan_msg', soon), ws.on('clan_gone', soon), ws.on('clan_alert', soon), ws.onStatus((now) => { if (now === 'open') watch(); })];
  function watch() { if (alive && env.chat().on) ws.send('clan_watch', { groupId: Number(id) }); }
  function stop() {
    if (!alive) return;
    alive = false; clearTimeout(wait);
    for (const off of offs) off?.();
    if (ws.status === 'open') ws.send('clan_leave', { groupId: Number(id) });
  }
  ctx.onCleanup(stop);
  return { el, stop, back: () => env.go('inicio'), async load() { await refresh({ end: true }); if (!alive) return; composer(); watch(); toEnd(); el.querySelector('[data-act="volver"]')?.focus({ preventScroll: true }); } };
}

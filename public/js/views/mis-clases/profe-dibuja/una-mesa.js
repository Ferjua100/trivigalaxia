// Mis clases · «Dibuja y adivina» · UNA MESA EN GRANDE (docs/DIBUJA.md §8.4): su lámina, su gente y lo que solo se le manda a ella. Al acabar, sus dibujos.
//
//   openTable({ S, code, red, shown, names, teach, orders, onShown, onClose }) → { update(), tick(código, segundos), close() }
import { h, listText } from '/js/core/dom.js';
import { Button, confirmDialog, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { sfx } from '/js/audio/sfx.js';
import { caraEl } from '/js/views/dibuja/piezas.js';
import { thumbEl } from '/js/views/dibuja/lamina.js';
import { Options } from '/js/views/dibuja/opciones.js';
import { TEAMS, describe } from '/shared/clasicos/dibuja/opciones.js';
import { sheetId } from '/shared/clasicos/dibuja/tinta.js';
import { isOver, secondsOf, sheetsOf, signName, wordOf } from './datos.js';
import { mountSheets } from './mesas.js';
import { tables } from '/js/online/tables-client.js';

const SURE_MS = 3000;
/** Un botón que pide otro toque, con la forma de los de siempre. */
function Twice(o) {
  let timer = 0;
  const off = () => { clearTimeout(timer); timer = 0; b.classList.replace('btn--primary', `btn--${o.variant}`); b.setLabel(o.label); };
  const b = Button({ ...o, onClick: () => { if (timer) { off(); o.onClick(); return; } b.classList.replace(`btn--${o.variant}`, 'btn--primary'); b.setLabel('¿Seguro?'); timer = setTimeout(off, SURE_MS); } });
  return b;
}

export function openTable({ S, code, red, shown, names, teach, orders, onShown, onClose }) {
  const host = h('div.dib-sola__h'), hall = h('div.dib-sola__g'), secs = h('b.dib-sola__s'), word = h('button.dib-vista__w', { type: 'button', dataset: { k: 'palabra' }, 'on:click': () => { if (!shown.delete(code)) shown.add(code); sfx.play('select'); update(); onShown(); } }), side = h('div.dib-sola__d'), acts = h('div.dib-sola__o');
  const sheets = mountSheets(host, red, 'Lo que está dibujando'), foto = () => S.cls.tables.find((t) => t.code === code);
  let keys = {}, galeria = '';
  const m = openModal({ title: `Mesa ${signName(foto().sign, code)}`, size: 'xl', class: 'dib-sola', content: h('div.dib-sola__c', h('div.dib-sola__l', host, hall), h('div.dib-sola__r', h('div.dib-sola__w', word, secs), side, acts)), onClose: () => { sheets.destroy(); onClose(); } });
  const once = (name, key, node, make) => { const text = JSON.stringify(key); if (keys[name] === text) return; keys[name] = text; const k = node.contains(document.activeElement) ? document.activeElement.dataset.k : null; node.replaceChildren(...make().flat(Infinity).filter(Boolean)); if (k) (node.querySelector(`[data-k="${k}"]`) ?? m.el).focus({ preventScroll: true }); };

  const row = (p, t, over) => {
    const team = t.state?.teams.findIndex((x) => x.seats.includes(p.seat)), draws = !over && t.state?.drawers.includes(p.seat);
    return h('li', caraEl({ ...p, team: TEAMS[team]?.id ?? null }), h('span', h('b', p.name), h('small', !p.connected ? 'Sin conexión' : draws ? 'Dibuja' : p.pencil ? '' : 'Sin lápiz')),
      t.state && !over ? (p.pencil ? Twice({ label: 'Quitar lápiz', variant: 'info', size: 'sm', dataset: { k: `lapiz-${p.id}` }, onClick: () => teach('pencil', { code, id: p.id, on: false }) }) : Button({ label: 'Devolver lápiz', variant: 'success', size: 'sm', dataset: { k: `lapiz-${p.id}` }, onClick: () => teach('pencil', { code, id: p.id, on: true }) })) : null,
      Twice({ label: 'Sacar', variant: 'secondary', size: 'sm', dataset: { k: `sacar-${p.id}` }, onClick: () => teach('kick', { code, id: p.id }) }));
  };
  /** Quien ha llegado tarde y es de esta mesa. */
  const entran = (t) => { const list = t.watching.map(names).filter(Boolean); return list.length ? h('p.dib-sola__f', `${listText(list)} ${list.length > 1 ? 'miran y entran' : 'mira y entra'} en la siguiente`) : null; };
  function update() {
    const t = foto();
    if (!t) { m.close(); return; }
    const over = isOver(t), lobby = t.phase === 'lobby', yes = shown.has(code), text = over ? '' : wordOf(t.state?.word), people = t.people.filter((p) => !p.left);
    host.hidden = over || lobby; hall.hidden = !(over || lobby); sheets.update(over || lobby ? [] : sheetsOf(t));
    word.hidden = !text; word.classList.toggle('es-tapada', !yes); word.setAttribute('aria-pressed', String(yes)); word.setAttribute('aria-label', yes ? `${text}. Tapar la palabra` : 'Ver la palabra');
    once('word', [yes, yes && text], word, () => (yes ? [h('b', text.toUpperCase())] : [icon('ojo', { size: null }), h('span', 'Ver palabra')]));
    once('side', [people.map((p) => [p.id, p.name, p.avatar, p.frame, p.connected, p.pencil]), t.missing, t.watching, over, lobby, t.state?.drawers, t.state?.teams.map((x) => x.seats)], side, () => [
      people.length ? h('ul', people.map((p) => row(p, t, over))) : h('p', 'Todavía no ha entrado nadie.'), t.missing.length ? h('p.dib-sola__f', `Falta${t.missing.length > 1 ? 'n' : ''} ${listText(t.missing.map(names).filter(Boolean))}`) : null, entran(t)]);
    const several = !over && t.state?.drawers.length > 1;
    once('acts', [over, lobby, people.length > 1, t.stopped, t.enough, t.state?.halt, several, t.state?.n, t.state?.drawers], acts, () => (lobby ? [
      Button({ label: '¡Empezar!', icon: 'jugar', size: 'md', variant: 'success', disabled: people.length < 2, dataset: { k: 'empezar' }, onClick: () => teach('start', { code }) }), Button({ label: 'Cambiar', icon: 'ajustes', size: 'md', variant: 'info', dataset: { k: 'cambiar' }, onClick: change })] : over ? [t.enough ? Button({ label: 'Que jueguen otra', icon: 'recargar', variant: 'info', size: 'sm', dataset: { k: 'otra' }, onClick: () => teach('more', { code }) }) : null] : [
      Twice({ label: 'Este no vale', variant: 'info', size: 'sm', disabled: t.state.halt === null, dataset: { k: 'no-vale' }, onClick: () => orders.onStop({ id: code, halt: t.state.halt }) }),
      ...(t.state.drawers.map((seat) => Twice({ label: several ? `Borrar el de ${t.people.find((p) => p.seat === seat)?.name ?? ''}` : 'Borrar', variant: 'info', size: 'sm', dataset: { k: `borrar-${seat}` }, onClick: () => teach('wipe', { code, sheet: sheetId(t.state.n, seat) }) }))),
      Button({ label: t.stopped ? 'Seguir' : 'Parar esta mesa', icon: t.stopped ? 'jugar' : 'pausa', variant: t.stopped ? 'success' : 'info', size: 'sm', dataset: { k: 'parar' }, onClick: () => teach(t.stopped ? 'resume' : 'pause', { code }) }),
      t.enough ? null : Button({ label: 'Ir acabando', icon: 'reloj', variant: 'info', size: 'sm', dataset: { k: 'acabando' }, onClick: () => teach('bell', { code }) })]).concat(Button({ label: 'Cerrar la mesa', icon: 'salir', variant: 'secondary', size: lobby ? 'md' : 'sm', dataset: { k: 'cerrar' }, onClick: close })));
    if (lobby) once('hall', ['lobby', t.config, people.length], hall, () => [h('h3', 'Van a jugar a esto'), h('ul.dib-sola__a', describe(t.config, Math.max(2, people.length + t.missing.length)).map((x) => h('li', x.text)))]);
    else if (over) gallery(t, yes);
    tick(code, secondsOf(t, (at) => tables.left(at)));
  }
  /** Sus dibujos, de uno en uno. Con las palabras tapadas, sin ellas. */
  async function gallery({ state }, yes) {
    const log = state?.log ?? [], key = `${yes}·${log.map((x) => x.n).join()}`;
    if (galeria === key) return;
    galeria = key; keys.hall = null;
    hall.replaceChildren(...[h('div.dib-sola__t', h('h3', 'Sus dibujos'), log.length ? Button({ label: yes ? 'Tapar palabras' : 'Enseñar palabras', icon: yes ? 'ojo-off' : 'ojo', size: 'sm', variant: 'info', onClick: () => { if (!shown.delete(code)) shown.add(code); update(); onShown(); } }) : null), log.length ? null : h('p', 'No han llegado a dibujar nada.')].filter(Boolean));
    const list = h('ul.dib-sola__m'); hall.append(list);
    for (const one of log) for (const seat of one.drawers) {
      const id = sheetId(one.n, seat), ink = await red.fetch(id).catch(() => null);
      if (!m.isOpen || galeria !== key) return;
      if (!ink) continue;
      const li = h('li', thumbEl(ink, { width: 200, label: 'Un dibujo suyo' }), yes ? h('b', typeof one.w === 'string' ? one.w : wordOf(one.w)) : null, Twice({ label: 'Borrar', variant: 'info', size: 'sm', onClick: async () => { if (await teach('wipe', { code, sheet: id })) li.remove(); } }));
      list.append(li);
    }
  }
  async function close() { if (await confirmDialog({ title: '¿Cerrar esta mesa?', message: 'Lo que llevan hecho cuenta.', confirmLabel: 'Cerrar', cancelLabel: 'Dejarla', danger: true })) { await teach('close', { code }); } }
  /** Solo antes de empezar. Cada cambio se manda al momento, como hace quien abre una mesa. */
  function change() {
    const options = Options({ config: foto().config, subjects: S.subjects, lists: S.lists, own: S.group.grade, onChange: async (patch) => { if (!(await teach('config', { code, patch }))) options.set(foto()?.config ?? {}); } });
    const w = openModal({ title: '¿A qué juegan?', size: 'xl', class: 'dib-cambiar', content: options.el, actions: [Button({ label: '¡Vale!', size: 'lg', onClick: () => { w.close(); } })] });
  }
  function tick(of, n) { if (of !== code) return; secs.hidden = n === null; if (n !== null) secs.textContent = String(n); }
  update();
  return { update, tick, close: () => m.close() };
}

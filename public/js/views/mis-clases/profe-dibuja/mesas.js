// Mis clases · «Dibuja y adivina» · LAS MESAS EN DIRECTO (docs/DIBUJA.md §8.3 y §8.4): la cuadrícula de views/dibuja/profe.js con lo que manda el servidor y la tinta de cada mesa.
//
//   createGrid({ clase, S, look, teach, shown, onBack, onNotes, onMore }) → { el, update(), destroy() }
//     S.cls     lo último de `tb_class_all`, con cada `tb_class_one` ya puesto      teach(orden, más) → respuesta, o null si ha fallado (y ya se ha dicho)
//
// Una `createRed` por mesa y una lámina por dibujo. Al salir no queda ninguna: ni se baja ni se pinta nada.
import { h } from '/js/core/dom.js';
import { ws } from '/js/core/ws.js';
import { confirmDialog, toast } from '/js/ui/index.js';
import { tables } from '/js/online/tables-client.js';
import { mesasEl } from '/js/views/dibuja/profe.js';
import { createRed, eyeOf } from '/js/views/dibuja/red.js';
import { mountLamina } from '/js/views/dibuja/lamina.js';
import { byNeed, cardOf, secondsOf, sheetsOf, signName } from './datos.js';
import { openTable } from './una-mesa.js';

const TICK_MS = 250;
/** Después de tocar algo, las mesas no cambian de sitio debajo del dedo. */
const STILL_MS = 4000;

/** Las láminas de una mesa en un hueco. Cambian solo cuando empieza otro dibujo. */
export function mountSheets(host, red, label) {
  let key = null, offs = [];
  const clear = () => { for (const off of offs) off(); offs = []; host.replaceChildren(); };
  return {
    update(ids, size = '') {
      if (key === ids.join()) return;
      key = ids.join(); clear(); host.classList.toggle('son-varias', ids.length > 1);
      for (const id of ids) {
        const hole = ids.length > 1 ? h('div.dib-vista__u') : host;
        if (hole !== host) host.append(hole);
        const lamina = mountLamina(hole, { label, pencil: size !== 'quieta' }), stop = red.watch(id, lamina);
        offs.push(() => { stop(); lamina.destroy(); });
      }
    },
    destroy: clear,
  };
}

export function createGrid({ clase, S, look, teach, shown, onBack, onNotes, onMore }) {
  const live = new Map();                       // código → { red, sheets }
  let view = null, pick = null, big = null, touched = 0, order = [], dead = false;
  const names = (id) => S.cls.people.find((p) => p.id === id)?.name ?? '', left = (at) => tables.left(at);
  const cardsNow = () => S.cls.tables.map((foto) => cardOf(foto, { names, left }));

  /** Conectado, con permiso y sin mesa: ni sentado, ni mirando (entra en la siguiente), ni con sitio guardado. */
  function loose() {
    const busy = new Set(S.cls.tables.flatMap((t) => [...t.missing, ...t.watching, ...t.people.filter((p) => !p.left).map((p) => p.userId)]));
    return S.cls.people.filter((p) => p.allowed && p.online && !p.busy && !busy.has(p.id)).map(({ id, name }) => ({ id, name }));
  }
  /** Las que piden atención suben, pero no mientras se está tocando algo. */
  function sorted(cards) {
    const still = Date.now() - touched < STILL_MS || view?.cards && [...view.cards.values()].some((c) => c.busy), wanted = still ? [...cards].sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)) : byNeed(cards, shown);
    order = wanted.map((c) => c.id);
    return wanted;
  }
  function props() {
    const cards = cardsNow(), free = loose(), playing = cards.some((c) => c.foto.state && !c.foto.enough);
    if (pick !== null && !free.some((p) => p.id === pick)) pick = null;
    const people = cards.reduce((n, c) => n + c.people, 0), all = people + cards.reduce((n, c) => n + c.foto.missing.length, 0);
    return { tables: sorted(cards), people, count: cards.every((c) => c.lobby) ? `Han entrado ${people} de ${all}` : null, paused: S.cls.stopped, notes: S.cls.notes, waiting: cards.some((c) => c.lobby?.ready), playing, loose: free, pick };
  }

  const orders = {
    async onStop(t) { const r = await teach('halt', { code: t.id, n: t.halt }); if (r?.why === 'late') toast('Ya han empezado otro dibujo. No se ha anulado nada.', { type: 'info', id: 'dib-profe' }); },
    onWipe: (t) => { for (const sheet of sheetsOf(t.foto)) teach('wipe', { code: t.id, sheet }); },
    onPencil: (t) => { if (t.member) teach('pencil', { code: t.id, id: t.member, on: !t.pencil }); },
    onStart: (t) => teach('start', { code: t.id }),
    onAnother: (t) => teach('more', { code: t.id }),
    onOpen: (t) => { big = openTable({ S, code: t.id, red: live.get(t.id).red, shown, names, teach, orders, onShown: () => view.update({}), onClose: () => { big = null; update(); } }); },
    onPause: async () => { const on = !S.cls.stopped; if (await teach(on ? 'pause' : 'resume')) { S.cls.stopped = on; update(); } },
    onBegin: async () => { if (await teach('start')) look(); },
    onEnding: async () => { if (await teach('bell')) toast('Última vuelta en todas las mesas. Al acabar, verán sus dibujos.', { type: 'info', id: 'dib-profe', icon: 'reloj' }); },
    async onClose() {
      if (!(await confirmDialog({ title: '¿Cerrar todas las mesas?', message: 'Se acaba la partida en todas. Lo que llevan hecho cuenta.', confirmLabel: 'Cerrar', cancelLabel: 'Dejarlas', danger: true }))) return;
      if (await teach('close')) look();
    },
    onLoose: (p) => { pick = p?.id ?? null; update(); },
    async onSeat(p, t) { pick = null; if (await teach('call', { code: t.id, user: p.id })) toast(`A ${p.name} le sale «Tu mesa: la ${signName(t.foto.sign, 'tuya')}».`, { type: 'success', id: 'dib-profe', icon: 'check' }); look(); },
  };

  function update() {
    if (dead) return;
    const o = props();
    if (view) view.update(o); else view = mesasEl({ clase, shown, ...o, ...orders, onBack, onNotes, onMore });
    for (const [code, one] of live) if (!S.cls.tables.some((t) => t.code === code)) { one.sheets.destroy(); one.red.destroy(); live.delete(code); }
    for (const t of o.tables) {
      if (!live.has(t.id)) { const red = createRed(eyeOf(ws, t.id)); live.set(t.id, { red, sheets: mountSheets(view.hosts.get(t.id), red, 'Lo que está dibujando') }); }
      live.get(t.id).sheets.update(sheetsOf(t.foto));
    }
    big?.update();
  }
  /** Solo los segundos: entre foto y foto no hay nada más que cambie. */
  function tick() { for (const foto of S.cls.tables) { const n = secondsOf(foto, left); view.cards.get(foto.code)?.tick(n); big?.tick(foto.code, n); } }
  update();
  const touch = () => { touched = Date.now(); };
  view.el.addEventListener('pointerdown', touch); view.el.addEventListener('keydown', touch);
  const timer = setInterval(tick, TICK_MS);
  return { el: view.el, update, destroy() { dead = true; clearInterval(timer); big?.close(); for (const one of live.values()) { one.sheets.destroy(); one.red.destroy(); } live.clear(); } };
}

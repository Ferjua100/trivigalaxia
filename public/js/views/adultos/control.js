// TriviGalaxia — zona de adultos · JUEGO ONLINE (con «Cuenta de profe») y TIEMPO DE JUEGO
// (PATCH /api/adults/settings y PATCH /api/adults/teacher).
//
//   const online = JuegoOnline(ctx, zona);  const tiempo = TiempoJuego(ctx, zona);   (.load() al mostrarlas)
//
// Cada cambio se guarda al momento, con confirmación visible (línea de estado + aviso) y se comprueba después en
// GET /api/me (ctx.session.refresh()): `me.permissions.online` / `me.permissions.breakMinutes` deben coincidir.
// El servidor aplica el permiso online también a lo que el jugador tenga abierto (cola, sala) y avisa por WebSocket.

import { h, fx, fmtNumber, plural } from '/js/core/dom.js';
import { Panel, Button, Switch, Slider, EmptyState, confirmDialog, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { emoteQuieto } from '/js/views/coleccion/dibujo.js';
import { QUICK_PHRASES } from '/shared/constants.js';
import { DRAWN_EMOTES } from '/shared/emotes.js';
import { SecHead, SaveNote, failBox, loadingBox, Facts } from './comun.js';

const PERMISSION_UI = {
  all: {
    icon: 'online',
    points: ['Batalla rápida contra otros jugadores de cualquier sitio (de 2 a 4).', 'Siempre son personas: no hay bots. Si no hay nadie buscando, espera hasta que llegue alguien o cancela.', 'También salas privadas, torneos con amigos y modo clase con código.'],
  },
  'private-only': {
    icon: 'sala',
    points: ['Sin Batalla rápida: no juega con desconocidos.', 'Solo entra en salas con el código que le den (familia, amigos, su clase).', 'Si estaba buscando rival, sale de la cola al momento.'],
  },
  off: {
    icon: 'candado',
    points: ['Solo modos individuales, Campaña, reto diario y repaso.', 'Si está en una sala online, sale de ella al momento.', 'Los paquetes de los profes que tenga los juega en los modos individuales.'],
  },
};
const FALLBACK_OPTIONS = [
  { id: 'all', name: 'Todo permitido', description: 'Puede jugar batallas rápidas contra otros jugadores y entrar en salas con código.' },
  { id: 'private-only', name: 'Solo salas con código', description: 'Solo puede jugar con quien le dé un código de sala (familia, amigos, clase).' },
  { id: 'off', name: 'Sin juego online', description: 'Solo puede jugar a los modos individuales.' },
];

/* =================================================================== */
/* JUEGO ONLINE                                                        */
/* =================================================================== */
export function JuegoOnline(ctx, z) {
  const body = h('div.adultos-sec__body');
  const el = h('section.adultos-sec', SecHead({ icon: 'online', title: 'Juego online', text: 'Decide con quién puede jugar. El cambio se aplica al momento, también si ahora mismo está jugando.' }), body);

  el.load = async () => {
    body.replaceChildren(loadingBox(4, { label: 'Cargando el juego online' }));
    try {
      const ov = await z.overview();
      paint(ov);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      body.replaceChildren(failBox(ctx, e, el.load));
    }
  };

  function paint(ov) {
    const options = ov.options?.onlinePermissions?.length ? ov.options.onlinePermissions : FALLBACK_OPTIONS;
    let current = ov.settings?.onlinePermission ?? ctx.session.me?.permissions?.online ?? 'all';
    let saving = false, queued = null;
    const note = SaveNote();
    const cards = options.map((op) => {
      const ui = PERMISSION_UI[op.id] ?? { icon: 'online', points: [] };
      const card = h('button.adultos-perm', {
        type: 'button', role: 'radio', dataset: { id: op.id }, aria: { checked: String(op.id === current) },
        tabindex: op.id === current ? '0' : '-1',
        'on:click': () => choose(op.id),
      },
      h('span.adultos-perm__check', { aria: { hidden: 'true' } }, icon('check', { size: 20, mono: true })),
      h('span.adultos-perm__icon', icon(ui.icon, { size: 40 })),
      h('span.adultos-perm__name', op.name),
      h('span.adultos-perm__desc', op.description),
      h('ul.adultos-perm__points', ui.points.map((p) => h('li', p))));
      return card;
    });
    const group = h('div.adultos-perms', { role: 'radiogroup', aria: { label: 'Permiso de juego online' } }, cards);
    group.addEventListener('keydown', (e) => {
      const i = cards.findIndex((c) => c === document.activeElement);
      if (i < 0) return;
      let n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % cards.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + cards.length) % cards.length;
      if (n === null) return;
      e.preventDefault(); cards[n].focus(); choose(cards[n].dataset.id);
    });
    const sync = () => cards.forEach((c) => { const on = c.dataset.id === current; c.setAttribute('aria-checked', String(on)); c.tabIndex = on ? 0 : -1; c.classList.toggle('is-on', on); });
    sync();

    async function choose(id) {
      if (saving) { queued = id; return; }          // se aplica al terminar el guardado en curso
      if (id === current) return;
      const prev = current;
      saving = true; current = id; sync(); ctx.sfx.play('select');
      const card = cards.find((c) => c.dataset.id === id);
      card.classList.add('is-saving'); group.setAttribute('aria-busy', 'true');
      note.saving();
      try {
        const res = await z.adult.patch('/adults/settings', { onlinePermission: id });
        current = res.settings?.onlinePermission ?? id;
        z.patchOverview({ settings: res.settings });
        await ctx.session.refresh();
        const applied = ctx.session.me?.permissions?.online;
        const name = options.find((o) => o.id === current)?.name ?? current;
        if (applied && applied !== current) note.error('Guardado, pero el juego aún no lo refleja. Vuelve a cargar la página.');
        else note.ok(`Guardado: «${name}». Ya se aplica en el juego.`);
        ctx.sfx.play('toggleOn'); fx.bump(card);
        toast.success(`Juego online: ${name}.`, { id: 'adultos-guardado' });
      } catch (e) {
        if (e?.name === 'AbortError') return;
        current = prev;
        note.error(ctx.api.messageOf(e));
      } finally {
        saving = false; sync(); card.classList.remove('is-saving'); group.removeAttribute('aria-busy');
        if (queued && queued !== current) { const q = queued; queued = null; choose(q); } else queued = null;
      }
    }

    const safety = Panel({ pad: 'md', title: 'Así es el juego online', icon: 'escudo', class: 'adultos-safety' },
      Facts([
        { icon: 'cruz', title: 'Chat solo con su clase', text: 'En el clan de la clase se puede chatear si el profe lo enciende: con frases, o con sus palabras si también lo permite. El profe lo lee todo. En las partidas nadie puede escribir: solo se pueden enviar estos dibujos («emotes») y estas frases, ya preparados. El profe puede apagarlos y, en Ajustes, se pueden dejar de ver:',
          extra: h('div.adultos-chips',
            h('span.adultos-emotes', { aria: { label: 'Emotes' } }, DRAWN_EMOTES.map(({ id, name }) => h('span.adultos-emote', emoteQuieto(id, { size: 40, title: name })))),
            QUICK_PHRASES.map((p) => h('span.adultos-phrase', p))) },
        { icon: 'perfil', title: 'Apodos filtrados, sin datos personales', text: 'Los apodos pasan un filtro de palabras malsonantes. El juego no pide nombre real, correo, teléfono ni fotos.' },
        { icon: 'online', title: 'Solo personas, sin bots', text: 'En la Batalla rápida todos los rivales son otros jugadores (de 2 a 4). Si no hay nadie buscando, espera o puede crear una sala privada con código.' },
        { icon: 'amigos', title: 'Amigos con permiso', text: 'Se añaden por apodo y la otra persona tiene que aceptar. El perfil de juego (apodo, avatar, nivel, liga y logros) lo puede ver cualquier jugador; los días que ha venido, las estadísticas de partidas, el número de amigos y si está conectado, solo sus amigos. Quien tiene el online desactivado no aparece en las búsquedas.' },
        { icon: 'editar', title: 'Mensajes secretos, con límites', text: 'En los crucigramas, un amigo puede mandarle un mensaje ya preparado. Con sus propias palabras solo se escriben amigos de la misma clase, con el visto bueno del profe a los dos y si lo ha encendido: viene apagado. Los de cariño, solo entre compañeros de clase. El filtro no lo para todo; el profe puede leerlos. Con «Esto no me ha gustado» deja de llegarle todo lo de esa persona. Con el juego online desactivado no se envían ni se reciben.' },
        { icon: 'sala', title: 'Invitaciones solo de amigos', text: 'Un amigo conectado puede invitarle a su sala: le llega un aviso que puede aceptar o ignorar.' },
        { icon: 'clase', title: 'Modo clase', text: 'El profe (con la «Cuenta de profe» activada) proyecta las preguntas y el alumnado solo responde. Se puede entrar como invitado con un nombre (también filtrado).' },
      ]));

    const friends = FriendsPanel(ctx);
    body.replaceChildren(h('div.adultos-stack',
      Panel({ pad: 'md', title: 'Permiso de juego online', icon: 'online', class: 'adultos-perm-panel' }, group, note),
      TeacherPanel(ctx, z, ov),
      h('div.adultos-grid.adultos-grid--wide-first', safety, friends)));
    fx.stagger(cards, { step: 60 });
    friends.load();
  }

  return el;
}

/**
 * Cuenta de profe (decisión del dueño): solo con ella se pueden crear clases del Modo clase, y lo tiene todo abierto
 * para enseñarlo (docs/CONTROL.md §1.6). Se guarda al momento con PATCH /api/adults/teacher { enabled } y se comprueba en
 * GET /api/me (`me.isTeacher`). Los alumnos no necesitan esto: entran en la clase con el código.
 */
function TeacherPanel(ctx, z, ov) {
  let saved = ov.teacher?.enabled ?? ctx.session.me?.isTeacher ?? false;
  let saving = false;
  const note = SaveNote();
  const sw = Switch({
    checked: saved, label: 'Cuenta de profe', sub: 'Puede crear clases para proyectar en la pizarra y tiene abierto todo el juego',
    onChange: (on) => save(on),
  });
  async function save(on) {
    if (saving) { sw.setChecked(saved); return; }
    saving = true; note.saving(); sw.setAttribute('aria-busy', 'true');
    try {
      const res = await z.adult.patch('/adults/teacher', { enabled: on });
      saved = res.teacher?.enabled ?? on;
      z.patchOverview({ teacher: res.teacher });
      await ctx.session.refresh();
      const applied = ctx.session.me?.isTeacher;
      if (applied !== undefined && applied !== saved) note.error('Guardado, pero el juego aún no lo refleja. Vuelve a cargar la página.');
      else note.ok(saved ? 'Guardado: cuenta de profe activada. Ya puede crear clases en el Modo clase y tiene abierto todo el juego.' : 'Guardado: ya no es cuenta de profe y vuelve a tener solo lo suyo. Sus informes de clase se conservan.');
      toast.success(saved ? 'Cuenta de profe activada.' : 'Cuenta de profe desactivada.', { id: 'adultos-guardado', icon: 'clase' });
    } catch (e) {
      if (e?.name === 'AbortError') return;
      note.error(ctx.api.messageOf(e));
    } finally {
      saving = false; sw.removeAttribute('aria-busy'); sw.setChecked(saved);
    }
  }
  return Panel({ pad: 'md', title: 'Cuenta de profe', icon: 'clase', class: 'adultos-teacher' },
    h('div.adultos-teacher__grid',
      h('div.adultos-teacher__main',
        h('div.adultos-break__controls', sw), note,
        h('p.adultos-note', icon('info', { size: 18 }), h('span', 'Actívala solo en la cuenta del profe o la profe que dirige la clase. ', h('b', 'El alumnado no la necesita'), ': para jugar una clase basta con el código que da el profe (con su cuenta o como invitado).'))),
      Facts([
        { icon: 'clase', title: 'Clases para proyectar', text: 'Permite crear clases en el Modo clase: las preguntas se ven en la pizarra digital y cada alumno contesta desde su equipo. El profe no juega: dirige.' },
        { icon: 'planeta', title: 'Todo el juego abierto', text: 'Puede entrar en todos los planetas, niveles, mapas y crucigramas, y ponerse cualquier avatar, marco, guía o emote, para enseñarlo. No gasta monedas ni cuenta como conseguido. En sus clases los alumnos juegan cualquier planeta, pero no lo ganan para su cuenta.' },
        { icon: 'ranking', title: 'Informes de cada clase', text: 'Al terminar se guarda un informe por alumno y por pregunta (también en CSV). Si se desactiva, los informes se conservan.' },
      ], { class: 'adultos-facts--compact' })));
}

/** Amigos de la cuenta (GET /api/friends con la sesión del jugador) con opción de quitar uno. */
function FriendsPanel(ctx) {
  const list = h('div.adultos-friends');
  const count = h('span.adultos-muted');
  const el = Panel({ pad: 'md', title: 'Amigos de la cuenta', icon: 'amigos', class: 'adultos-friends-panel', actions: count }, list,
    h('p.adultos-note', icon('info', { size: 18 }), h('span', 'Quitar a un amigo no le avisa: simplemente deja de estar en la lista de los dos.')));
  el.load = async () => {
    list.replaceChildren(loadingBox(3));
    try {
      const data = await ctx.api.get('/friends', { signal: ctx.signal });
      paint(data);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      list.replaceChildren(failBox(ctx, e, el.load, { size: 130 }));
    }
  };
  function paint(data) {
    const friends = data.friends ?? [];
    const pend = (data.counts?.incoming ?? 0) + (data.counts?.outgoing ?? 0);
    count.textContent = friends.length ? plural(friends.length, 'amigo', 'amigos') : '';
    if (!friends.length) {
      list.replaceChildren(EmptyState({ guide: 'lumi', kind: 'amigos', size: 140, title: 'Sin amigos todavía', text: pend ? `${plural(pend, 'solicitud pendiente', 'solicitudes pendientes')} de aceptar.` : 'Cuando añada amigos por su apodo, aparecerán aquí.' }));
      return;
    }
    const rows = friends.map((f) => {
      const quitar = Button({
        label: 'Quitar', icon: 'borrar', variant: 'ghost', size: 'sm', ariaLabel: `Quitar a ${f.username} de amigos`,
        onClick: async () => {
          if (!await confirmDialog({ title: `¿Quitar a ${f.username}?`, message: 'Dejaréis de ser amigos. Podréis volver a serlo si os enviáis otra solicitud.', confirmLabel: 'Quitar', cancelLabel: 'Cancelar', danger: true })) return;
          try {
            await ctx.api.del(`/friends/${f.id}`);
            ctx.sfx.play('pop');
            await fx.fadeOut(row, { duration: 220 });
            toast.success(`${f.username} ya no está en la lista de amigos.`, { id: 'adultos-amigos' });
            el.load();
          } catch (e) { if (e?.name !== 'AbortError') toast.error(ctx.api.messageOf(e), { id: 'adultos-amigos' }); }
        },
      });
      const row = h('div.adultos-friend',
        avatarEl(f.equipped?.avatar, { size: 44, frame: f.equipped?.frame }),
        h('span.adultos-friend__name', h('b', f.username), h('span', `Nivel ${fmtNumber(f.level ?? 1)}`, f.online ? h('span.adultos-online', ' · conectado') : null)),
        quitar);
      return row;
    });
    list.replaceChildren(...rows, ...(pend ? [h('p.adultos-muted', `${plural(pend, 'solicitud pendiente', 'solicitudes pendientes')}.`)] : []));
  }
  return el;
}

/* =================================================================== */
/* TIEMPO DE JUEGO                                                     */
/* =================================================================== */
export function TiempoJuego(ctx, z) {
  const body = h('div.adultos-sec__body');
  const el = h('section.adultos-sec', SecHead({ icon: 'reloj', title: 'Tiempo de juego', text: 'Un aviso amable para descansar y un vistazo a lo que ha jugado hoy.' }), body);

  el.load = async () => {
    body.replaceChildren(loadingBox(4, { label: 'Cargando el tiempo de juego' }));
    try {
      const [ov, learn] = await Promise.all([z.overview(), z.learning().catch(() => null)]);
      paint(ov, learn);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      body.replaceChildren(failBox(ctx, e, el.load));
    }
  };

  function paint(ov, learn) {
    const range = ov.options?.breakMinutes ?? { off: 0, min: 15, max: 120 };
    let saved = ov.settings?.breakMinutes ?? ctx.session.me?.permissions?.breakMinutes ?? 0;
    let lastOn = saved > 0 ? saved : 45;
    const note = SaveNote();
    let pending = null, timer = 0;

    const minutesText = (v) => `${fmtNumber(v)} min`;
    const slider = Slider({
      label: 'Avisar cada', min: range.min, max: range.max, step: 5, value: lastOn, format: minutesText, disabled: saved === 0,
      onChange: (v) => { lastOn = v; queue(v); },
    });
    const sw = Switch({
      checked: saved > 0, label: 'Aviso de descanso', sub: 'Lumi propone hacer una pausa',
      onChange: (on) => { slider.input.disabled = !on; slider.classList.toggle('is-disabled', !on); queue(on ? lastOn : 0); },
    });
    slider.classList.toggle('is-disabled', saved === 0);

    function queue(v) {
      pending = v;
      clearTimeout(timer);
      note.saving();
      timer = setTimeout(save, 450);
    }
    ctx.onCleanup(() => clearTimeout(timer));
    async function save() {
      const v = pending;
      if (v === saved) { note.ok(v ? `Guardado: aviso cada ${v} minutos.` : 'Guardado: sin aviso de descanso.'); return; }
      try {
        const res = await z.adult.patch('/adults/settings', { breakMinutes: v });
        saved = res.settings?.breakMinutes ?? v;
        z.patchOverview({ settings: res.settings });
        await ctx.session.refresh();
        const applied = ctx.session.me?.permissions?.breakMinutes;
        if (pending !== v) return;                         // ya hay otro cambio en camino
        if (applied !== undefined && applied !== saved) note.error('Guardado, pero el juego aún no lo refleja. Vuelve a cargar la página.');
        else note.ok(saved ? `Guardado: aviso cada ${saved} minutos de juego seguido.` : 'Guardado: sin aviso de descanso.');
        ctx.sfx.play(saved ? 'toggleOn' : 'toggleOff');
        toast.success(saved ? `Aviso de descanso cada ${saved} minutos.` : 'Aviso de descanso desactivado.', { id: 'adultos-guardado' });
      } catch (e) {
        if (e?.name === 'AbortError') return;
        note.error(ctx.api.messageOf(e));
        sw.setChecked(saved > 0); slider.input.disabled = saved === 0; slider.classList.toggle('is-disabled', saved === 0);
        if (saved > 0) slider.setValue(saved);
      }
    }

    const breakPanel = Panel({ pad: 'md', title: 'Aviso de descanso', icon: 'reloj', class: 'adultos-break' },
      h('div.adultos-break__controls', sw, slider), note,
      h('h4.adultos-mini-title', 'Cómo funciona'),
      Facts([
        { icon: 'cronometro', text: 'Cuenta el rato seguido que lleva jugando en este dispositivo.' },
        { icon: 'casa', text: 'Al pasar ese tiempo, cuando vuelve a la pantalla de inicio, Lumi le propone descansar: estirar las piernas y beber agua.' },
        { icon: 'corazon', text: 'Es un aviso amable: no cierra el juego ni corta una partida a medias.' },
        { icon: 'recargar', text: 'Si deja de jugar 15 minutos, la cuenta vuelve a empezar.' },
      ], { class: 'adultos-facts--compact' }));

    const days = learn?.days ?? [];
    const td = days.at(-1);
    const mins = td ? (td.answers * td.avgMs) / 60000 : 0;
    const todayPanel = Panel({ pad: 'md', title: 'Hoy', icon: 'calendario', class: 'adultos-today' },
      td ? h('div.adultos-today__nums',
        h('div', h('b.t-num', fmtNumber(td.answers || 0)), h('span', 'preguntas')),
        typeof td.games === 'number' ? h('div', h('b.t-num', fmtNumber(td.games)), h('span', 'partidas')) : null,
        h('div', h('b.t-num', mins <= 0 ? '0' : mins < 1 ? '<1' : fmtNumber(Math.round(mins))), h('span', 'min respondiendo'))) : h('p.adultos-muted', 'Sin datos de hoy.'),
      h('p.adultos-note', icon('info', { size: 18 }), h('span', 'Los minutos suman lo que tarda en contestar cada pregunta (no los menús). Tienes más detalle en «Resumen».')));

    const limitPanel = Panel({ pad: 'md', title: 'Límite diario', icon: 'candado', class: 'adultos-limit' },
      h('p', 'Por ahora el juego ', h('b', 'no tiene un límite diario que bloquee'), ' el acceso. Os proponemos:'),
      h('ul.adultos-list',
        h('li', 'Acordar en familia un rato de juego (por ejemplo, 20–30 minutos en días de cole).'),
        h('li', 'Usar el aviso de descanso como recordatorio.'),
        h('li', 'Mirar juntos el «Resumen» de vez en cuando: ¡a los peques les encanta enseñar lo que aprenden!')),
      h('p.adultos-note', icon('info', { size: 18 }), h('span', 'Las monedas que se ganan jugando tienen un tope diario, así que jugar más horas no da más premios.')));

    body.replaceChildren(h('div.adultos-grid', breakPanel, h('div.adultos-stack', todayPanel, limitPanel)));
    fx.stagger([breakPanel, todayPanel, limitPanel], { step: 60 });
  }

  return el;
}


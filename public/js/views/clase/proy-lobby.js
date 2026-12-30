// TriviGalaxia — MODO CLASE (profesor) · VESTÍBULO proyectado: cómo entrar (dirección, código gigante y QR), alumnos
// que van llegando (con «sacar» para un apodo inadecuado), resumen de la partida con «Cambiar» y «¡Empezar!».
//
//   LobbyScreen(env) → { el, update(snap), onShow(), primary(), destroy() }

import { h, mount, fx, animate, plural, reducedMotion } from '/js/core/dom.js';
import { ROOM } from '/shared/constants.js';
import { isRushed, secondsHint } from '/shared/tiempos.js';
import { Button, IconButton, Panel, Stage, Segmented, Switch, TextField, SpeechBubble, DifficultyIcon, openModal, toast, glyph, Skeleton } from '/js/ui/index.js';
import { createMascot, planetEl, icon } from '/js/art/index.js';
import { seatAvatar } from '/js/views/sala/comun.js';
import { RankBadge } from '/js/ui/rank.js';
import { qrSvg } from './qr.js';
import { joinAddress, joinLink, DIFF_NAME, PACE_NAME, diffChoices, shortPack } from './comun.js';

const TIPS = [
  'Abrid el navegador y entrad en la dirección de la pizarra.',
  'Escribid el código: son 5 letras y números.',
  '¿Sin cuenta? Basta con poner vuestro nombre.',
  'Con tablet, podéis escanear el código QR.',
];

export function LobbyScreen(env) {
  const { ctx, rc, code } = env;
  const sfx = ctx.sfx;
  let destroyed = false;
  const kids = new Map();          // id → { el, off }
  let first = true;
  let lastCount = -1;

  /* ---------- cómo entrar ---------- */
  const lockNote = h('p.clase-join__locked', { role: 'status' }, icon('candado', { size: 26 }), 'Entrada cerrada: ya no puede entrar nadie nuevo');
  lockNote.hidden = true;
  let qr = null;
  try { qr = qrSvg(joinLink(code), { title: `Código QR para entrar en la clase ${code}` }); } catch { qr = null; }
  const join = Stage({ tone: 'aurora', pad: 'lg', class: 'clase-join', aria: { label: 'Cómo entrar en la clase' } },
    h('div.clase-join__steps',
      h('p.clase-join__label', h('span.clase-join__n', '1'), 'Entrad en'),
      h('p.clase-join__url', joinAddress()),
      h('p.clase-join__label', h('span.clase-join__n', '2'), 'y escribid el código'),
      h('div.clase-code', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c, i) => h('span.clase-code__tile', { style: { '--i': i } }, c))),
      lockNote),
    qr ? h('figure.clase-qr', h('div.clase-qr__box', qr), h('figcaption', icon('pantalla-completa', { size: 18 }), 'o escanead con la tablet')) : null);

  /* ---------- alumnos ---------- */
  const lumi = createMascot({ size: 120, mood: 'wave', bubble: 'right' });
  const bubble = SpeechBubble({ text: TIPS[0], tail: 'left' });
  let tip = 0;
  const tipTimer = setInterval(() => { if (destroyed || reducedMotion()) return; tip = (tip + 1) % TIPS.length; bubble.setText(TIPS[tip]); fx.popIn(bubble, { duration: 320 }); }, 6500);
  const countNum = h('b.clase-room__num.t-num', '0');
  const countText = h('span.clase-room__label', 'alumnos dentro');
  const list = h('ul.clase-kids', { aria: { label: 'Alumnos que han entrado' } });
  const waiting = h('div.clase-room__empty', h('div.clase-room__lumi', lumi.el), bubble);
  const room = Panel({ pad: 'md', class: 'clase-room', title: h('span.clase-room__count', countNum, countText), icon: 'amigos' }, waiting, list);

  // la insignia de rango va prendida en la esquina del avatar, pequeña y sin número: el nombre no pierde sitio ni con 30 alumnos
  function kidChip(p) {
    const name = h('span.clase-kid__name', p.name);
    const kick = IconButton({ icon: icon('cruz', { mono: true, size: 22 }), label: `Sacar a ${p.name} de la clase`, size: 'sm', round: true, variant: 'ghost', class: 'clase-kid__kick', dataset: { act: 'sacar', name: p.name }, onClick: () => kickKid(p.id) });
    const el = h('li.clase-kid', { dataset: { id: p.id } }, h('span.clase-kid__avatar', seatAvatar(p, null), RankBadge(p.level, { pin: true })), h('span.clase-kid__who', name, h('span.clase-kid__sub', p.isGuest ? 'Invitado' : `Nivel ${p.level ?? 1}`)), kick);
    return { el };
  }
  const kickKid = (id) => env.kick(id);         // confirmación y aviso: proyector.js (también sirve en plena partida)
  function paintKids(players) {
    const ids = new Set(players.map((p) => p.id));
    for (const [id, k] of kids) {
      if (ids.has(id)) continue;
      kids.delete(id);
      if (!first) sfx.play('leave');
      animate(k.el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.7)' }], { duration: 220, easing: 'in' }).finished.then(() => k.el.remove());
    }
    let joined = 0;
    players.forEach((p) => {
      let k = kids.get(p.id);
      if (!k) {
        k = kidChip(p); kids.set(p.id, k); list.append(k.el);
        if (!first) { joined++; fx.popIn(k.el); }
      }
      k.el.classList.toggle('is-off', p.connected === false);
      k.el.title = p.connected === false ? `${p.name} se ha desconectado (puede volver)` : '';
    });
    if (joined) { sfx.play('join'); lumi.setMood('happy', 1400); }
    const n = players.length;
    if (n !== lastCount) {
      countNum.textContent = String(n);
      countText.textContent = n === 1 ? 'alumno dentro' : 'alumnos dentro';
      if (!first) fx.bump(countNum);
      lastCount = n;
    }
    waiting.hidden = n > 0;
    list.hidden = n === 0;
    room.classList.toggle('is-many', n > 16);
    room.classList.toggle('is-lots', n > 28);
  }

  /* ---------- resumen de la partida y «¡Empezar!» ---------- */
  const summary = h('ul.clase-sum', { aria: { label: 'Cómo será la partida' } });
  const changeBtn = Button({ label: 'Cambiar', icon: 'ajustes', size: 'sm', variant: 'secondary', dataset: { act: 'cambiar' }, onClick: openConfig });
  const startHint = h('p.clase-lobby__hint', { role: 'status' });
  const startBtn = Button({ label: '¡Empezar!', icon: 'jugar', size: 'xl', shine: true, dataset: { act: 'empezar' }, onClick: start });
  const foot = h('footer.clase-lobby__foot', h('div.clase-lobby__sum', summary), h('div.clase-lobby__go', startHint, startBtn));

  function paintSummary(cfg) {
    const packs = cfg.packs ?? [];
    mount(summary,
      h('li.clase-sum__packs', { title: packs.map((p) => p.name).join(', ') },
        h('span.clase-sum__planets', packs.slice(0, 5).map((p) => h('span.clase-sum__planet', planetEl(p, { size: null, animated: false })))),
        h('span', packs.length === 1 ? (packs[0].custom ? packs[0].name : shortPack(packs[0].name)) : `${packs.length} planetas`)),
      h('li', icon('misiones', { size: 22 }), plural(cfg.questionCount, 'pregunta', 'preguntas')),
      h('li', icon('cronometro', { size: 22 }), `${cfg.seconds} s`),
      h('li', DifficultyIcon(cfg.difficulty), DIFF_NAME[cfg.difficulty] ?? 'Media'),
      h('li', icon('reloj', { size: 22 }), cfg.pace === 'manual' ? 'Lo pasas tú' : 'Ritmo automático'),
      cfg.teams ? h('li', icon('bandera', { size: 22 }), `${cfg.teamCount} equipos`) : null,
      h('li.clase-sum__edit', changeBtn));
  }

  async function start() {
    if (!rc.room?.players.length) { sfx.play('error'); fx.wiggle(room); toast.info('Espera a que entre al menos un alumno.', { id: 'clase-empezar' }); return; }
    try { await rc.startRoom(); } catch (e) { toast.error(e.code === 'not_enough_players' ? 'Hace falta al menos un alumno para empezar.' : e.message, { id: 'clase-empezar' }); }
  }

  /* ---------- cambiar la configuración (solo en el vestíbulo) ---------- */
  async function openConfig() {
    const cfg = { ...rc.room.config };
    const patch = {};
    const packsBox = h('div.clase-cfg__packs', Skeleton({ variant: 'block', height: '5rem' }));
    const selected = new Set(cfg.packIds);
    const field = (label, iconName, control, hint) => h('div.clase-field', h('span.clase-field__label', icon(iconName, { size: 20 }), label), control, hint ?? null);
    const secsHint = h('span.clase-field__hint');
    const paintSecs = (n) => { secsHint.textContent = secondsHint(n); secsHint.classList.toggle('is-rushed', isRushed(n)); };
    paintSecs(cfg.seconds);
    const title = TextField({ label: 'Nombre de la clase', value: cfg.title ?? '', maxLength: 40, placeholder: 'Por ejemplo: 4.º B · Repaso', onInput: (v) => { patch.title = v.trim().replace(/\s+/g, ' '); } });
    const teamCount = Segmented({ size: 'sm', fill: true, label: 'Número de equipos', value: cfg.teamCount, options: [2, 3, 4].map((n) => ({ value: n, label: `${n} equipos` })), onChange: (v) => { patch.teamCount = v; } });
    const teamRow = h('div.clase-field.clase-field--sub', teamCount); teamRow.hidden = !cfg.teams;
    const content = h('div.clase-cfg',
      title,
      field('Contenido', 'planeta', packsBox),
      field('Preguntas', 'misiones', Segmented({ size: 'sm', fill: true, label: 'Número de preguntas', value: cfg.questionCount, options: ROOM.questionCounts.map((n) => ({ value: n, label: String(n) })), onChange: (v) => { patch.questionCount = v; } })),
      field('Tiempo para contestar', 'cronometro', Segmented({ size: 'sm', fill: true, label: 'Segundos por pregunta', value: cfg.seconds, options: ROOM.secondsOptions.map((n) => ({ value: n, label: `${n} s` })), onChange: (v) => { patch.seconds = v; paintSecs(v); } }), secsHint),
      field('Dificultad', 'cerebro', Segmented({ size: 'sm', fill: true, label: 'Dificultad', value: cfg.difficulty, options: diffChoices(DifficultyIcon), onChange: (v) => { patch.difficulty = v; } })),
      field('Ritmo', 'reloj', Segmented({ size: 'sm', fill: true, label: 'Ritmo', value: cfg.pace, options: [{ value: 'auto', label: PACE_NAME.auto }, { value: 'manual', label: PACE_NAME.manual }], onChange: (v) => { patch.pace = v; } })),
      h('div.clase-field', Switch({ checked: cfg.teams, label: 'Jugar por equipos', onChange: (v) => { patch.teams = v; teamRow.hidden = !v; } })), teamRow);
    const save = Button({ label: 'Guardar', icon: 'check', dataset: { act: 'guardar' },
      onClick: async () => {
        const packIds = [...selected];
        if (!packIds.length) { toast.info('Elige al menos un planeta o paquete.', { id: 'clase-cfg' }); return; }
        if (packIds.join() !== cfg.packIds.join()) patch.packIds = packIds;
        if (!Object.keys(patch).length) { m.close(); return; }
        try { await rc.configRoom(patch); m.close(); toast.success('Cambios guardados.', { id: 'clase-cfg', icon: 'check' }); } catch (e) {
          if (e.details?.field === 'title') title.setError(e.message); else toast.error(e.message, { id: 'clase-cfg' });
        }
      } });
    const m = openModal({ title: 'Cómo será la partida', size: 'lg', align: 'left', content, actions: [Button({ label: 'Cancelar', variant: 'secondary', onClick: () => m.close() }), save] });
    try {
      const online = await ctx.api.get('/online', { signal: ctx.signal });
      if (!m.isOpen) return;
      const all = [...(online.classPacks?.length ? online.classPacks : online.packs ?? []), ...(online.customPacks ?? [])];
      mount(packsBox, all.map((p) => {
        const b = h('button.clase-pack.clase-pack--mini', { type: 'button', aria: { pressed: String(selected.has(p.id)) }, title: p.name,
          'on:click': () => { if (selected.has(p.id)) selected.delete(p.id); else selected.add(p.id); b.setAttribute('aria-pressed', String(selected.has(p.id))); sfx.play(selected.has(p.id) ? 'toggleOn' : 'toggleOff'); } },
        h('span.clase-pack__art', planetEl(p, { size: null, animated: false })), h('span.clase-pack__name', p.custom ? p.name : shortPack(p.name)), h('span.clase-pack__check', { aria: { hidden: 'true' } }, glyph('check')));
        return b;
      }));
    } catch (e) {
      if (e.name === 'AbortError' || !m.isOpen) return;
      mount(packsBox, h('p.clase-field__hint', 'No se han podido cargar tus planetas; el contenido se queda como está.'));
    }
  }

  const el = h('section.clase-lobby', join, room, foot);

  function update(s) {
    const { room: r } = s;
    paintKids(r.players);
    paintSummary(r.config);
    lockNote.hidden = !r.locked;
    join.classList.toggle('is-locked', !!r.locked);
    const n = r.players.length;
    startBtn.setDisabled(n === 0);
    startHint.replaceChildren(...(n === 0 ? ['Esperando al primer alumno…'] : [h('span', `${plural(n, 'alumno listo', 'alumnos listos')} para jugar.`), h('span.clase-lobby__key', 'Pulsa ', h('kbd.kbd.kbd--auto', 'Espacio'), ' o el botón')]));
    first = false;
  }
  if (rc.snapshot) update(rc.snapshot);
  fx.stagger([join, room, foot], { step: 80 });
  fx.enter(bubble, 'popIn', { duration: 380, delay: 500 });

  return {
    el, update,
    onShow() {},
    primary() { startBtn.press(); },
    destroy() { destroyed = true; clearInterval(tipTimer); lumi.destroy(); },
  };
}

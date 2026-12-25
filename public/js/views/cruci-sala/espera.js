// TriviGalaxia — Sala de crucigramas · la espera: el código, quién está, y (quien manda) modo y nivel.
//   LobbyScreen(env) → { el, update(snap), onEmote(m), destroy() }      env: { ctx, code, exit }
import { h, mount, animate, reducedMotion } from '/js/core/dom.js';
import { Button, IconButton, Segmented, confirmDialog, iconNode, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { offReason } from '/js/core/control.js';
import { cruciRooms as cr } from '/js/online/cruci-client.js';
import { guideMapEl } from '/js/art/guias/gorros.js';
import { RankBadge } from '/js/ui/rank.js';
import { GuideBeside } from '/js/ui/guides.js';
import { CopyButton, EmoteTray, floatEmote } from '/js/views/sala/comun.js';
import { CROSSWORD_ONLINE } from '/shared/crosswords.js';
import { MODE, colorOf, face, openInvite } from './comun.js';

const list = new Intl.ListFormat('es', { type: 'conjunction' });

export function LobbyScreen({ ctx, code, exit }) {
  let snap = cr.snapshot, starting = false;
  const seats = new Map();                 // id → { el, key }

  /* ---------- código ---------- */
  const copied = (ok, text) => toast(ok ? text : `No se ha podido copiar. El código es ${code}.`, { type: ok ? 'success' : 'info', id: 'sala-copia', icon: ok ? 'copiar' : undefined });
  const codeBox = h('section.cruc-espera-codigo.cruc-papel', { aria: { label: 'Código de la sala' } },
    h('div', h('p.cruc-espera-codigo__que', 'Código de la sala'),
      h('div.cruc-letras', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c) => h('span', c))),
      h('div.cruc-espera-codigo__botones',
        CopyButton({ label: 'Copiar código', text: code, variant: 'info', dataset: { act: 'copiar' }, onCopy: (ok) => copied(ok, '¡Código copiado! Pásaselo a tus amigos.') }),
        CopyButton({ label: 'Copiar enlace', icon: 'compartir', variant: 'info', text: `${location.origin}/#/unirse/${code}`, onCopy: (ok) => copied(ok, '¡Enlace copiado! Quien lo abra entrará en tu sala.') })),
      h('p.cruc-espera-codigo__nota', 'Desde otro ordenador o una tableta: «Tengo un código» y estas 5 letras.')),
    h('span.cruc-espera-codigo__lumi', { aria: { hidden: 'true' } }, guideMapEl('teatro', { size: null, mood: 'wave', animated: true })));

  /* ---------- jugadores ---------- */
  const seatList = h('ul.cruc-sitios', { aria: { label: 'Jugadores de la sala' } }), count = h('span.cru-chapa');
  const inviteBtn = Button({ label: 'Invitar', icon: 'amigos', size: 'sm', dataset: { act: 'invitar' }, onClick: () => openInvite(ctx) });
  function paintSeats({ room, you }) {
    const ids = new Set(room.players.map((p) => p.id));
    for (const [id, s] of seats) if (!ids.has(id)) { s.el.remove(); seats.delete(id); ctx.sfx.play('leave'); }
    for (const p of room.players) {
      let s = seats.get(p.id);
      const fresh = !s;
      if (!s) { s = { el: h('li.cruc-sitio', { dataset: { id: p.id } }) }; seats.set(p.id, s); }
      const host = p.id === room.hostId, mine = p.id === you.id, key = [p.ready, p.connected, host, you.isHost, p.level].join();
      if (s.key !== key) {
        const ready = !fresh && p.ready && !s.ready;
        s.key = key; s.ready = p.ready;
        s.el.classList.toggle('es-listo', host || p.ready); s.el.classList.toggle('es-ausente', !p.connected);
        s.el.style.setProperty('--quien', colorOf(p));
        mount(s.el, h('span.cruc-sitio__cara', face(p), RankBadge(p.level, { pin: true }), GuideBeside(p.guide, { class: 'cruc-sitio__guia' })), h('b', p.name), h('small', !p.connected ? 'Reconectando…' : host ? 'Manda en la sala' : p.ready ? '¡Listo!' : 'Preparándose…'),
          mine ? h('span.cruc-sitio__tu', 'Tú') : null,
          you.isHost && !mine ? IconButton({ icon: 'cruz', label: `Sacar a ${p.name}`, size: 'sm', round: true, variant: 'ghost', class: 'cruc-sitio__sacar', dataset: { act: 'sacar' }, onClick: () => kick(p) }) : null);
        if (ready) { ctx.sfx.play('pop'); bump(s.el); }
      }
      if (fresh) { seatList.append(s.el); if (seats.size > 1) { ctx.sfx.play('join'); bump(s.el); } }
    }
    seatList.querySelectorAll('.es-libre').forEach((n) => n.remove());
    const free = Math.max(0, Math.min(room.maxPlayers, Math.max(2, room.players.length + 1)) - room.players.length);
    for (let i = 0; i < free; i++) seatList.append(h('li.cruc-sitio.es-libre', { aria: { hidden: 'true' } }, h('span.cruc-sitio__cara', iconNode('plus')), h('b', 'Libre')));
    count.textContent = `${room.players.length} de ${room.maxPlayers}`;
    inviteBtn.hidden = room.players.length >= room.maxPlayers;
  }
  const bump = (n) => { if (!reducedMotion()) animate(n, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 300 }); };
  async function kick(p) {
    if (!await confirmDialog({ title: `¿Sacar a ${p.name}?`, message: 'No podrá volver a esta sala.', confirmLabel: 'Sacar', cancelLabel: 'No', danger: true })) return;
    cr.kick(p.id).catch((e) => toast(e.message, { type: 'error', id: 'cruci-sala' }));
  }

  /* ---------- modo y nivel ---------- */
  const config = h('div.cruc-ajuste');
  let asHost = null, modeCtl = null, levelCtl = null;
  const send = (patch) => cr.configRoom(patch).catch((e) => { toast(e.message, { type: offReason(e) ? 'info' : 'error', id: 'cruci-sala' }); if (cr.snapshot) paintConfig(cr.snapshot); });
  const modeText = h('p.cruc-ajuste__que');
  function paintConfig({ room, you }) {
    if (you.isHost && asHost !== true) {
      modeCtl = Segmented({ options: Object.entries(MODE).map(([value, m]) => ({ value, label: m.name })), value: room.mode, label: 'Cómo se juega', fill: true, onChange: (mode) => {
        if (mode === 'duo' && cr.room.players.length > 2) { toast('A dúo solo caben dos. Sois más en la sala.', { type: 'info', id: 'cruci-sala' }); modeCtl.setValue('race'); return; }
        send({ mode });
      } });
      levelCtl = Segmented({ options: Object.entries(CROSSWORD_ONLINE.levels).map(([value, label]) => ({ value: Number(value), label })), value: room.level, label: 'Nivel de las pistas', fill: true, onChange: (level) => send({ level }) });
      mount(config, h('div.cruc-ajuste__uno', h('span', 'Cómo se juega'), modeCtl), h('div.cruc-ajuste__uno', h('span', 'Nivel'), levelCtl), modeText);
    } else if (!you.isHost && asHost !== false) mount(config, modeText);
    asHost = you.isHost;
    if (asHost) { if (modeCtl.value !== room.mode) modeCtl.setValue(room.mode); if (levelCtl.value !== room.level) levelCtl.setValue(room.level); modeText.textContent = MODE[room.mode].text; } else mount(modeText, h('b', `${MODE[room.mode].name} · ${CROSSWORD_ONLINE.levels[room.level]}. `), MODE[room.mode].text);
  }

  /* ---------- pie ---------- */
  const tray = EmoteTray({ variant: 'bar', onEmote: (i) => cr.emote(i), onPhrase: (i) => cr.phrase(i) });
  const hint = h('p.cruc-pie__aviso', { role: 'status' }), action = h('div.cruc-pie__boton');
  let button = null, buttonKind = null;
  function paintFoot({ room, you }) {
    const here = room.players.filter((p) => p.connected), late = here.filter((p) => p.id !== room.hostId && !p.ready), me = room.players.find((p) => p.id === you.id);
    const kind = you.isHost ? 'host' : 'guest';
    if (kind !== buttonKind) {
      buttonKind = kind;
      button = kind === 'host' ? Button({ label: '¡Empezar!', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'empezar' }, onClick: start })
        : Button({ label: '¡Listo!', size: 'lg', dataset: { act: 'listo' }, onClick: () => cr.setReady(!cr.room.players.find((p) => p.id === cr.you.id)?.ready).catch((e) => toast(e.message, { type: 'error', id: 'cruci-sala' })) });
      mount(action, button);
    }
    if (kind === 'host') {
      button.setDisabled(here.length < 2 || late.length > 0);
      hint.textContent = here.length < 2 ? 'Falta alguien más para empezar' : late.length ? `Esperando a ${list.format(late.map((p) => p.name))}` : '¡Estáis todos listos!';
    } else {
      button.setLabel(me?.ready ? 'Esperad un poco' : '¡Estoy listo!');
      hint.textContent = me?.ready ? `Empieza cuando quiera ${room.players.find((p) => p.id === room.hostId)?.name ?? 'quien manda'}` : 'Avisa cuando estés listo';
    }
  }
  async function start() {
    if (starting) return;
    starting = true;
    try { await cr.startRoom(); } catch (e) { toast(e.message, { type: offReason(e) || !e.isNetwork ? 'info' : 'error', id: 'cruci-sala' }); } finally { starting = false; }
  }

  const el = h('div.cruc.cruc-sala-espera',
    h('header.cruc-sala-espera__arriba', h('button.cru-mes__flecha.cruc-cab__volver', { type: 'button', aria: { label: 'Salir de la sala' }, dataset: { act: 'salir' }, 'on:click': () => { ctx.sfx.play('back'); exit(); } }, icon('atras', { size: null })), h('h1', 'Sala de crucigramas')),
    h('div.cruc-sala-espera__rejilla', codeBox,
      h('section.cruc-gente', h('div.cruc-gente__titulo', h('h2', 'Jugadores'), count, inviteBtn), seatList),
      h('section.cruc-ajustes', h('h2', 'La partida'), config)),
    h('footer.cruc-pie', tray, hint, action));

  function update(next) { snap = next; paintSeats(snap); paintConfig(snap); paintFoot(snap); }
  const offInvite = cr.on('invite_result', (m) => toast(m.accepted ? `¡${m.username} viene a jugar!` : `${m.username} ahora no puede. ¡Otra vez será!`, { type: m.accepted ? 'success' : 'info', id: `inv-${m.userId}` }));
  update(snap);
  return {
    el, update,
    onEmote(m) { const p = cr.room?.players.find((x) => x.id === m.playerId); floatEmote(seats.get(m.playerId)?.el.querySelector('.cruc-sitio__cara'), m, p?.name); if (p?.id !== cr.you?.id) ctx.sfx.play('emote'); },
    destroy() { offInvite(); },
  };
}

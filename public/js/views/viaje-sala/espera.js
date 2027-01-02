// TriviGalaxia · «El Gran Viaje» · ESPERA: el código, quién está, los planetas elegidos, tu dificultad (solo la ves tú) y, quien manda, los ajustes.
//   LobbyScreen(env) → { el, update(snap), onEmote(m), destroy() }      env: { ctx, code, br, exit }
import { h, mount, animate, reducedMotion, listText } from '/js/core/dom.js';
import { Button, IconButton, Segmented, confirmDialog, iconNode, openModal, toast } from '/js/ui/index.js';
import { icon, createGuide } from '/js/art/index.js';
import { GuideBeside } from '/js/ui/guides.js';
import { RankBadge } from '/js/ui/rank.js';
import { CopyButton } from '/js/views/sala/comun.js';
import { loadMaps } from '/js/art/tablero/eleccion.js';
import { onControl } from '/js/core/control.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { BOARD_MODE } from '/shared/tablero/online.js';
import { EmoteBar, enterError, faceOf, openInvite, styled } from './comun.js';
import { Settings, Summary } from './ajustes.js';
import { avisarAMiClan } from '/js/online/clan-global.js';

const levelName = (id) => DIFFICULTIES[id]?.name ?? String(id);

export function LobbyScreen(env) {
  const { ctx, code, br, exit } = env;
  const seats = new Map();                 // id → { el, key }
  let starting = false, dead = false, settings = null, box = null;

  /* ---------- código ---------- */
  const copied = (ok, text) => toast(ok ? text : `No se ha podido copiar. El código es ${code}.`, { type: ok ? 'success' : 'info', id: 'sala-copia', icon: ok ? 'copiar' : undefined });
  const lumi = createGuide({ size: 92, mood: 'wave' });
  const codeBox = h('section.via-panel.via-codigo', { aria: { label: 'Código de la sala' } },
    h('div.via-codigo__texto', h('h2', 'Código de la sala'), h('div.via-letras', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c) => h('span', c)))),
    h('span.via-codigo__lumi', { aria: { hidden: 'true' } }, lumi.el),
    h('div.via-codigo__botones',
      CopyButton({ label: 'Copiar código', text: code, variant: 'info', size: 'sm', dataset: { act: 'copiar' }, onCopy: (ok) => copied(ok, '¡Código copiado! Pásaselo a tus amigos.') }),
      CopyButton({ label: 'Copiar enlace', icon: 'compartir', variant: 'info', size: 'sm', text: `${location.origin}/#/unirse/${code}`, onCopy: (ok) => copied(ok, '¡Enlace copiado! Quien lo abra entrará en tu sala.') })),
    h('p.via-nota', 'Desde otro ordenador o una tableta: «Tengo un código» y estas letras.'));

  /* ---------- quién está ---------- */
  const list = h('ul.via-sitios', { aria: { label: 'Quién está en la sala' } }), count = h('span.via-chapa');
  const inviteBtn = Button({ label: 'Invitar', icon: 'amigos', size: 'sm', dataset: { act: 'invitar' }, onClick: () => openInvite(env) });
  const bump = (n) => { if (!reducedMotion()) animate(n, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 300 }); };
  function paintSeats({ room, you }) {
    const ids = new Set(room.players.map((p) => p.id));
    for (const [id, s] of seats) if (!ids.has(id)) { s.el.remove(); seats.delete(id); ctx.sfx.play('leave'); }
    room.players.forEach((p, i) => {
      let s = seats.get(p.id);
      const fresh = !s, host = p.id === room.hostId, mine = p.id === you.id, key = [i, p.connected, host, you.isHost, p.level, p.avatar, p.frame, p.guide].join();
      if (!s) { s = { el: h('li.via-sitio', { dataset: { id: p.id } }) }; seats.set(p.id, s); }
      if (s.key !== key) {
        s.key = key; s.el.classList.toggle('es-ausente', !p.connected); s.el.style.setProperty('--pc', styled(p, i).color);
        mount(s.el, h('span.via-sitio__cara', faceOf(p, { i }), RankBadge(p.level, { pin: true }), GuideBeside(p.guide, { class: 'via-sitio__guia' })), h('b', p.name), h('small', !p.connected ? 'Reconectando…' : host ? 'Manda en la sala' : '¡Ya está aquí!'),
          mine ? h('span.via-sitio__tu', 'Tú') : null, emotes.tap(p.id),
          you.isHost && !mine ? IconButton({ icon: 'cruz', label: `Sacar a ${p.name}`, size: 'sm', round: true, variant: 'ghost', class: 'via-sitio__sacar', dataset: { act: 'sacar' }, onClick: () => kick(p) }) : null);
      }
      if (fresh && seats.size > 1) { ctx.sfx.play('join'); bump(s.el); }
      if (list.children[i] !== s.el) list.insertBefore(s.el, list.children[i] ?? null);
    });
    list.querySelectorAll('.es-libre').forEach((n) => n.remove());
    if (room.players.length < room.maxPlayers) list.append(h('li.via-sitio.es-libre', { aria: { hidden: 'true' } }, h('span.via-sitio__cara', iconNode('plus')), h('b', 'Libre')));
    count.textContent = `${room.players.length} de ${room.maxPlayers}`;
    inviteBtn.hidden = room.players.length >= room.maxPlayers;
  }
  async function kick(p) {
    if (await confirmDialog({ title: `¿Sacar a ${p.name}?`, message: 'No podrá volver a esta sala.', confirmLabel: 'Sacar', cancelLabel: 'No', danger: true })) br.kick(p.id).catch(fail);
  }
  const fail = (e) => { if (!dead) enterError(ctx, e, env.go); };

  /* ---------- la partida ---------- */
  const summary = Summary(), edit = Button({ label: 'Cambiar', icon: 'ajustes', size: 'sm', variant: 'info', dataset: { act: 'ajustes' }, onClick: openSettings });
  async function openSettings() {
    if (box) return;
    edit.setDisabled(true);
    try {
      const [options, maps] = await Promise.all([ctx.api.get('/board/options', { signal: ctx.signal }), loadMaps()]);
      if (dead || !br.you?.isHost) return;
      settings = Settings({ ctx, maps, options, config: br.room.config, people: Math.max(2, br.room.players.length), packs: br.room.packs, onChange: (patch) => br.config(patch).catch((e) => { fail(e); if (br.room) settings?.set(br.room.config); }) });
      box = openModal({ title: 'La partida', size: 'lg', class: 'via-modal', content: settings.el, actions: [Button({ label: '¡Así está bien!', size: 'lg', block: true, dataset: { act: 'hecho' }, onClick: () => box?.close() })] });
      box.closed.then(() => { box = null; settings = null; });
    } catch (e) { if (e?.name !== 'AbortError') fail(e); } finally { edit.setDisabled(false); }
  }

  /* ---------- mi dificultad ---------- */
  const levelBox = h('section.via-panel.via-dificultad');
  let level = null;
  function paintLevel({ you }) {
    levelBox.hidden = !(you.difficulties?.length > 1);
    if (levelBox.hidden) return;
    if (!level) {
      level = Segmented({ options: you.difficulties.map((id) => ({ value: id, label: levelName(id) })), value: you.difficulty, label: 'Tus preguntas', fill: true, onChange: (n) => br.difficulty(n).catch((e) => { fail(e); if (br.you) level.setValue(br.you.difficulty); }) });
      mount(levelBox, h('h2', 'Tus preguntas'), level, h('p.via-nota', icon('candado', { size: 16 }), ' Esto solo lo ves tú. Cada cual juega con las suyas.'));
    } else if (level.value !== you.difficulty) level.setValue(you.difficulty);
  }

  /* ---------- pie ---------- */
  const emotes = EmoteBar(env, { variant: 'bar', anchor: (id) => seats.get(id)?.el.querySelector('.via-sitio__cara'), avoid: '.via-letras, .via-sitio__cara' });
  const hint = h('p.via-pie__aviso', { role: 'status' }), action = h('div.via-pie__boton'), startBtn = Button({ label: '¡Despegar!', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'despegar' }, onClick: start });
  function paintFoot({ room, you }) {
    const here = room.players.filter((p) => p.connected).length, enough = here >= BOARD_MODE.minPlayers;
    if (you.isHost) { if (!startBtn.isConnected) mount(action, startBtn); startBtn.setDisabled(!enough); } else mount(action);
    const text = !enough ? 'Falta alguien más para empezar' : you.isHost ? '¡Cuando queráis!' : `Empieza cuando quiera ${room.players.find((p) => p.id === room.hostId)?.name ?? 'quien manda'}`;
    if (hint.textContent !== text) hint.textContent = text;
    edit.hidden = !you.isHost;
  }
  async function start() {
    if (starting) return;
    starting = true;
    try { await br.start(); } catch (e) { fail(e); } finally { starting = false; }
  }

  const el = h('div.via-espera',
    h('header.via-cab', h('button.via-volver', { type: 'button', aria: { label: 'Salir de la sala' }, dataset: { act: 'salir' }, 'on:click': () => { ctx.sfx.play('back'); exit(); } }, icon('atras', { size: 26 })), h('h1', BOARD_MODE.name)),
    h('div.via-espera__rejilla', codeBox,
      h('section.via-panel.via-gente', h('div.via-ajuste__cabeza', h('h2', 'Quién juega'), count, avisarAMiClan({ ctx, code }), inviteBtn), list),
      h('section.via-panel.via-partida', h('div.via-ajuste__cabeza', h('h2', 'La partida'), edit), summary.el), levelBox),
    h('footer.via-pie', emotes.el, hint, action));

  let names = '';
  function update(snap) {
    if (!snap) return;
    paintSeats(snap); paintLevel(snap); paintFoot(snap); summary.set(snap.room, snap.you.isHost);
    if (box && !snap.you.isHost) box.close(); else settings?.set(snap.room.config, Math.max(2, snap.room.players.length));
    names = listText(snap.room.players.map((p) => p.name)); list.setAttribute('aria-label', `Quién está en la sala: ${names}`);
  }
  onControl(ctx, () => { if (!dead) { update(br.snapshot); settings?.repaint(); } });      // el profe apaga o enciende un planeta: se ve en la tarjeta
  const offInvite = br.on('invite_result', (m) => toast(m.accepted ? `¡${m.username} viene a jugar!` : `${m.username} ahora no puede. ¡Otra vez será!`, { type: m.accepted ? 'success' : 'info', id: `inv-${m.userId}` }));
  update(br.snapshot);
  return { el, update, onEmote: (m) => emotes.show(m), destroy() { dead = true; offInvite(); emotes.destroy(); lumi.destroy?.(); box?.close(); } };
}

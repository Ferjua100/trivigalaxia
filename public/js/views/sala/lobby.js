// TriviGalaxia — SALA online · sala de espera (vestíbulo) desde el lado del jugador.
//
//   LobbyScreen(env) → { el, update(snap, prev), onEmote(msg), onShow(), destroy() }
//   env: { ctx, rc (cliente de sala), code, guest (boolean), exit() (salir con confirmación) }
//
// Sala PRIVADA: código en grande con «Copiar», asientos, «¡Listo!», emotes y frases; quien manda configura la partida
// (planetas, preguntas, segundos, dificultad, comodines, equipos), invita amigos, expulsa, pasa el mando y empieza.
// Modo CLASE (alumno): sala de espera tranquila («Mira la pizarra: tu profe empezará enseguida»).

import { h, mount, animate, fx, plural, reducedMotion } from '/js/core/dom.js';
import { ROOM, DIFFICULTIES, DIFFICULTY_IDS } from '/shared/constants.js';
import { isRushed, secondsHint } from '/shared/tiempos.js';
import {
  Button, IconButton, Panel, Stage, Segmented, Switch, DifficultyIcon, openModal, confirmDialog, toast,
  SkeletonRows, EmptyState, SpeechBubble, glyph,
} from '/js/ui/index.js';
import { planetEl, createGuide, icon } from '/js/art/index.js';
import { control, offReason, onControl, onPacksChanged } from '/js/core/control.js';
import { GuideBeside } from '/js/ui/guides.js';
import { CopyButton, roomTray, seatAvatar, seatSub } from './comun.js';
import { RankBadge } from '/js/ui/rank.js';
import { avisarAMiClan } from '/js/online/clan-global.js';

const DIFF_NAME = { auto: 'Automática', ...Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, DIFFICULTIES[d].name])) };
const shortPack = (name) => String(name ?? '').replace(/^Planeta\s+/i, '');

export function LobbyScreen(env) {
  return env.rc.room?.mode === 'class' ? ClassLobby(env) : PrivateLobby(env);
}

/* ================================================================== */
/* Sala privada                                                         */
/* ================================================================== */
function PrivateLobby(env) {
  const { ctx, rc, code } = env;
  const sfx = ctx.sfx;
  let snap = rc.snapshot;
  let online = null;            // GET /api/online (planetas y opciones para quien manda)
  let onlineAsked = false;
  let destroyed = false;
  const seats = new Map();      // id → { el, ... }
  const sentInvites = new Map();   // userId → expiresAt (hora local)

  /* ---------- cabecera ---------- */
  const top = h('header.sala-top',
    IconButton({ icon: 'salir', label: 'Salir de la sala', round: true, size: 'sm', variant: 'secondary', dataset: { act: 'salir' }, onClick: () => env.exit() }),
    h('h1.sala-top__title', icon('sala', { size: 30 }), h('span', 'Sala privada')),
    h('span.sala-top__end'));

  /* ---------- código ---------- */
  const link = `${location.origin}/#/unirse/${code}`;
  const lumi = createGuide({ size: 104, mood: 'wave' });
  const tipBubble = SpeechBubble({ text: '', tail: 'bottom' });
  const hero = Stage({ tone: 'aurora', pad: 'md', class: 'sala-hero', aria: { label: 'Código de la sala' } },
    h('div.sala-hero__main',
      h('p.sala-hero__label', 'Código de la sala'),
      h('div.sala-code', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c, i) => h('span.sala-code__tile', { style: { '--i': i } }, c))),
      h('div.sala-hero__actions',
        CopyButton({ label: 'Copiar código', text: code, dataset: { act: 'copiar-codigo' }, onCopy: (ok) => copied(ok, '¡Código copiado! Pásaselo a tus amigos.') }),
        CopyButton({ label: 'Copiar enlace', icon: 'compartir', text: link, dataset: { act: 'copiar-enlace' }, onCopy: (ok) => copied(ok, '¡Enlace copiado! Quien lo abra entrará en tu sala.') }),
        env.guest ? null : avisarAMiClan({ ctx, code })),
      h('p.sala-hero__hint', 'Tus amigos entran en «Online» → «Tengo un código».')),
    h('div.sala-hero__lumi', tipBubble, lumi.el));
  function copied(ok, text) {
    if (ok) { toast.success(text, { id: 'sala-copia', icon: 'copiar' }); lumi.setMood('cheer', 1400); } else toast.info(`No se ha podido copiar. El código es ${code}.`, { id: 'sala-copia' });
  }

  /* ---------- jugadores ---------- */
  const seatList = h('ul.sala-seats', { aria: { label: 'Jugadores de la sala' } });
  const countEl = h('span.sala-count.t-num');
  const inviteBtn = Button({ label: 'Invitar amigos', icon: 'amigos', size: 'sm', variant: 'secondary', dataset: { act: 'invitar' }, onClick: openInvite });
  const playersPanel = Panel({ pad: 'sm', class: 'sala-players', title: h('span', 'Jugadores ', countEl), icon: 'amigos', actions: env.guest ? null : inviteBtn }, seatList);

  function makeSeat(p) {
    const el = h('li.sala-seat', { dataset: { id: p.id } });
    const avatar = h('span.sala-seat__avatar');
    const name = h('span.sala-seat__name');
    const sub = h('span.sala-seat__sub');
    const tags = h('span.sala-seat__tags');
    const menu = h('span.sala-seat__menu');
    el.append(avatar, h('span.sala-seat__who', name, sub), tags, emotes.tap(p.id), menu);
    return { el, avatar, name, sub, tags, menu, key: '' };
  }
  function paintSeat(s, p, you) {
    const mine = p.id === you.id;
    const key = [p.name, p.equipped?.avatar, p.equipped?.frame, p.isHost, p.ready, p.connected, mine, you.isHost, p.level, p.league].join('|');
    if (key === s.key) return;
    const firstPaint = !s.key;
    const wasReady = s.ready;
    s.key = key; s.ready = p.ready;
    if (firstPaint || s.avatarKey !== `${p.equipped?.avatar}|${p.equipped?.frame}|${p.level}`) {
      s.avatarKey = `${p.equipped?.avatar}|${p.equipped?.frame}|${p.level}`;
      // insignia de rango prendida en la esquina del avatar: ahí no le quita sitio al nombre (los invitados no tienen)
      mount(s.avatar, seatAvatar(p, null, { animated: mine }), RankBadge(p.level, { pin: true }), GuideBeside(p.equipped?.guide, { class: 'sala-seat__guia' }));      // invitados: sin guía
    }
    s.name.textContent = p.name;
    s.sub.textContent = p.connected === false ? 'Reconectando…' : seatSub(p);
    s.el.classList.toggle('is-me', mine);
    s.el.classList.toggle('is-off', p.connected === false);
    s.el.classList.toggle('is-ready', !!p.ready && !p.isHost);
    s.el.classList.toggle('is-host', !!p.isHost);
    mount(s.tags,
      mine ? h('span.chip.sala-seat__you', 'Tú') : null,
      p.isHost ? h('span.chip.chip--accent.sala-seat__host', icon('corona', { size: 18 }), 'Manda en la sala') : null,
      !p.isHost && p.ready ? h('span.chip.chip--ok.sala-seat__ready', glyph('check'), '¡Listo!') : null,
      !p.isHost && !p.ready && !mine && p.connected !== false ? h('span.sala-seat__wait', 'Preparándose…') : null);
    if (!firstPaint && p.ready && !wasReady && !p.isHost) { sfx.play('pop'); fx.bump(s.el); }
    mount(s.menu, you.isHost && !mine
      ? IconButton({ icon: glyph('dots'), label: `Opciones de ${p.name}`, size: 'sm', round: true, variant: 'ghost', dataset: { act: 'opciones' }, onClick: () => seatMenu(p.id) })
      : null);
  }
  function paintSeats(room, you, first) {
    const ids = new Set(room.players.map((p) => p.id));
    for (const [id, s] of seats) {
      if (ids.has(id)) continue;
      seats.delete(id);
      if (!first) sfx.play('leave');
      animate(s.el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.8)' }], { duration: 200, easing: 'in' }).finished.then(() => s.el.remove());
    }
    room.players.forEach((p) => {
      let s = seats.get(p.id);
      if (!s) {
        s = makeSeat(p); seats.set(p.id, s);
        seatList.insertBefore(s.el, seatList.querySelector('.sala-seat--free'));
        if (!first) { sfx.play('join'); fx.popIn(s.el); if (p.id !== you.id) lumi.setMood('happy', 1500); }
      }
      paintSeat(s, p, you);
    });
    // huecos libres (hasta 4 a la vista para que la rejilla no baile)
    const free = Math.max(0, Math.min(room.maxPlayers, Math.max(4, room.players.length + 1)) - room.players.length);
    const current = [...seatList.querySelectorAll('.sala-seat--free')];
    current.slice(free).forEach((n) => n.remove());
    for (let i = current.length; i < free; i++) seatList.append(h('li.sala-seat.sala-seat--free', { aria: { hidden: 'true' } }, h('span.sala-seat__avatar', h('span.sala-seat__hole', glyph('plus'))), h('span.sala-seat__who', h('span.sala-seat__name', 'Libre'))));
    countEl.textContent = `${room.players.length}/${room.maxPlayers}`;
  }

  async function seatMenu(id) {
    const p = rc.room?.players.find((x) => x.id === id);
    if (!p) return;
    const m = openModal({
      title: p.name, size: 'sm', hero: seatAvatar(p, 96),
      content: h('p.t-dim.t-center', p.connected === false ? 'Se le ha ido la conexión. Si vuelve pronto, recupera su sitio.' : '¿Qué quieres hacer?'),
      actions: [
        p.connected !== false ? Button({ label: 'Pasar el mando', icon: 'corona', variant: 'secondary', block: true, dataset: { act: 'dar-mando' }, onClick: () => m.close('host') }) : null,
        emotes.muteButton(id, () => m.close()),
        Button({ label: 'Sacar de la sala', icon: 'salir', variant: 'danger', block: true, dataset: { act: 'expulsar' }, onClick: () => m.close('kick') }),
      ].filter(Boolean),
    });
    const what = await m.closed;
    try {
      if (what === 'host') { await rc.giveHost(id); toast.success(`Ahora manda ${p.name}.`, { id: 'sala-host', icon: 'corona' }); }
      if (what === 'kick') {
        if (!await confirmDialog({ title: `¿Sacar a ${p.name}?`, message: 'No podrá volver a entrar en esta sala.', confirmLabel: 'Sí, sacar', cancelLabel: 'No', danger: true })) return;
        await rc.kick(id);
      }
    } catch (e) { toast.error(e.message, { id: 'sala-error' }); }
  }

  /* ---------- invitar amigos ---------- */
  async function openInvite() {
    const body = h('div.sala-invite', SkeletonRows({ rows: 3 }));
    const m = openModal({ title: 'Invitar amigos', size: 'md', align: 'left', content: body, actions: [Button({ label: 'Hecho', variant: 'secondary', onClick: () => m.close() })] });
    let friends = null;
    const paint = () => {
      if (!m.isOpen || !friends) return;
      if (!friends.length) {
        mount(body, EmptyState({ kind: 'amigos', size: 150, title: 'Todavía no tienes amigos', text: 'Añade amigos con su apodo y podrás invitarlos a tus salas.', action: Button({ label: 'Ir a Amigos', icon: 'amigos', size: 'sm', onClick: () => { m.close(); ctx.navigate('/amigos'); } }) }));
        return;
      }
      const inRoom = new Set((rc.room?.players ?? []).map((p) => p.userId).filter(Boolean));
      const state = (f) => (inRoom.has(f.id) ? 'here' : rc.presence.get(f.id) ?? (f.online ? 'online' : 'offline'));
      const order = { online: 0, here: 1, playing: 2, offline: 3 };
      const rows = [...friends].sort((a, b) => order[state(a)] - order[state(b)] || a.username.localeCompare(b.username, 'es'));
      const focused = body.contains(document.activeElement) ? document.activeElement.dataset?.user : null;   // repintar no debe soltar el foco (Escape dejaría de cerrar)
      queueMicrotask(() => {
        if (focused == null || !m.isOpen) return;
        const again = [...body.querySelectorAll('[data-act="invitar-amigo"]')].find((x) => x.dataset.user === focused && !x.disabled);
        (again ?? body.closest('.modal'))?.focus?.();
      });
      mount(body,
        h('p.sala-invite__hint', 'Solo puedes invitar a quien tenga el juego abierto ahora.'),
        h('ul.sala-invite__list', rows.map((f) => {
          const st = state(f);
          const pending = (sentInvites.get(f.id) ?? 0) > Date.now();
          const text = { here: 'Ya está en la sala', online: 'Conectado', playing: 'Jugando una partida', offline: 'Desconectado' }[st];
          const btn = st === 'online'
            ? Button({ label: pending ? 'Invitado' : 'Invitar', icon: pending ? 'check' : 'anadir', size: 'sm', variant: pending ? 'secondary' : 'primary', disabled: pending, ariaLabel: `Invitar a ${f.username}`, dataset: { act: 'invitar-amigo', user: f.username },
              onClick: async () => {
                try {
                  const res = await rc.invite(f.id);
                  sentInvites.set(f.id, rc.toLocal(res.expiresAt));
                  toast.success(`¡Invitación enviada a ${f.username}!`, { id: `inv-${f.id}`, icon: 'amigos' });
                } catch (e) { toast.error(inviteError(e, f.username), { id: `inv-${f.id}` }); }
                paint();
              } })
            : null;
          return h('li', { class: ['sala-invite__row', `is-${st}`] },
            h('span.sala-invite__avatar', seatAvatar(f, 44), RankBadge(f.level, { pin: true })), h('span.sala-invite__who', h('strong', f.username), h('span', { class: ['sala-invite__state', `is-${st}`] }, h('i', { aria: { hidden: 'true' } }), text)), btn);
        })));
    };
    const offPresence = rc.on('presence', paint);
    const offRoom = rc.on('room', paint);
    m.closed.then(() => { offPresence(); offRoom(); });
    try {
      const [res] = await Promise.all([ctx.api.get('/friends'), rc.presenceGet().catch(() => null)]);
      friends = res.friends ?? [];
      paint();
    } catch (e) {
      if (!m.isOpen) return;
      mount(body, EmptyState({ kind: 'conexion', size: 140, title: 'No se han podido cargar tus amigos', text: 'Comprueba la conexión y prueba otra vez.', action: Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', onClick: () => { m.close(); openInvite(); } }) }));
    }
  }
  const inviteError = (e, name) => ({
    friend_offline: `${name} ya no está conectado.`,
    friend_unavailable: `${name} no puede jugar online ahora.`,
    already_in_room: `${name} ya está en una sala.`,
    room_full: 'La sala está llena.',
  }[e.code] ?? e.message);
  const offInvite = rc.on('invite_result', (m) => {
    if (m.accepted) toast.success(`¡${m.username} ha aceptado tu invitación!`, { id: `inv-${m.userId}`, icon: 'amigos' });
    else { sentInvites.delete(m.userId); toast.info(`${m.username} ahora no puede. ¡Otra vez será!`, { id: `inv-${m.userId}` }); }
  });

  /* ---------- configuración ---------- */
  const configBody = h('div.sala-config');
  const configPanel = Panel({ pad: 'sm', class: 'sala-settings', title: 'Así será la partida', icon: 'ajustes' }, configBody);
  let editor = null;          // controles de quien manda
  let configMode = null;      // 'host' | 'view'

  // el profe apaga o enciende algo: planetas y dificultades nuevos (la sala ya llega ajustada por el servidor)
  onControl(ctx, () => {
    if (destroyed || !rc.snapshot || configMode !== 'host') return;
    onlineAsked = false;
    paintConfig(rc.snapshot);
  });
  onPacksChanged(ctx, async () => {
    if (destroyed || configMode !== 'host' || !online) return;
    const res = await ctx.api.get('/online').catch(() => null);
    if (!res || destroyed || configMode !== 'host' || !rc.snapshot) return;
    if (JSON.stringify(res.customPacks) === JSON.stringify(online.customPacks)) return;
    online = res; if (editor) editor.packKey = null;
    paintConfig(rc.snapshot);
  });

  const send = (patch) => rc.configRoom(patch).catch((e) => {
    if (offReason(e)) toast.info(e.message, { id: 'sala-config', icon: 'pausa' });
    else toast.error(e.code === 'locked' ? 'Ese planeta todavía no lo tienes.' : e.message, { id: 'sala-config' });
    if (rc.snapshot) paintConfig(rc.snapshot);
  });

  function buildEditor(cfg) {
    const opts = online?.options ?? {};
    const counts = opts.questionCounts ?? ROOM.questionCounts;
    const secs = opts.secondsOptions ?? ROOM.secondsOptions;
    const teamCounts = opts.teamCounts ?? [2, 3, 4];
    const packs = h('div.sala-packs', { role: 'group', aria: { label: 'Planetas de la partida' } });
    const packBtns = new Map();
    const packHint = h('span.sala-field__hint');
    const e = {
      packs, packBtns, packHint, packKey: '',
      count: Segmented({ options: counts.map((n) => ({ value: n, label: String(n) })), value: cfg.questionCount, label: 'Número de preguntas', size: 'sm', fill: true, onChange: (v) => send({ questionCount: v }) }),
      seconds: Segmented({ options: secs.map((n) => ({ value: n, label: `${n} s` })), value: cfg.seconds, label: 'Segundos por pregunta', size: 'sm', fill: true, onChange: (v) => { e.paintSeconds(v); send({ seconds: v }); } }),
      difficulty: Segmented({ options: ['auto', ...control.difficulties()].map((d) => ({ value: d, label: d === 'auto' ? 'Auto' : DIFF_NAME[d], icon: DifficultyIcon(d) })), value: cfg.difficulty, label: 'Dificultad', size: 'sm', fill: true, onChange: (v) => send({ difficulty: v }) }),
      powerups: Switch({ checked: cfg.powerups, label: 'Comodines', ariaLabel: 'Comodines: cada uno usa los suyos', onChange: (v) => send({ powerups: v }) }),
      teams: Switch({ checked: cfg.teams, label: 'Por equipos', ariaLabel: 'Por equipos: se reparten al empezar', onChange: (v) => send({ teams: v }) }),
      teamCount: Segmented({ options: teamCounts.map((n) => ({ value: n, label: `${n} equipos` })), value: cfg.teamCount, label: 'Número de equipos', size: 'sm', fill: true, onChange: (v) => send({ teamCount: v }) }),
      emotes: Switch({ checked: cfg.emotes, label: 'Emotes y frases', ariaLabel: 'Emoticonos y frases rápidas', onChange: (v) => send({ emotes: v }) }),
    };
    e.secondsHint = h('p.sala-field__note');
    e.paintSeconds = (n) => { e.secondsHint.textContent = secondsHint(n); e.secondsHint.classList.toggle('is-rushed', isRushed(n)); };
    e.paintSeconds(cfg.seconds);
    e.teamRow = h('div.sala-field.sala-field--sub', e.teamCount);
    e.el = h('div.sala-config__form',
      h('div.sala-field', h('span.sala-field__label', icon('planeta', { size: 20 }), 'Planetas', packHint), packs),
      h('div.sala-field', h('span.sala-field__label', icon('misiones', { size: 20 }), 'Preguntas'), e.count),
      h('div.sala-field', h('span.sala-field__label', icon('cronometro', { size: 20 }), 'Tiempo por pregunta'), e.seconds, e.secondsHint),
      h('div.sala-field', h('span.sala-field__label', icon('cerebro', { size: 20 }), 'Dificultad'), e.difficulty),
      h('div.sala-switches', e.powerups, e.emotes, e.teams),
      e.teamRow);
    return e;
  }
  function paintPacks(e, cfg) {
    const all = online ? [...(online.packs ?? []), ...(online.customPacks ?? [])] : [...(cfg.packs ?? [])];
    const mine = new Map((online?.customPacks ?? []).map((x) => [x.id, x])), own = online && new Set((online.packs ?? []).map((x) => x.id));
    // los que la sala lleva y no son de quien manda: los dejó puestos quien mandaba antes
    for (const p of cfg.packs ?? []) if (!all.some((x) => x.id === p.id)) all.push(p);
    const key = `${all.map((p) => p.id).join(',')}|${[...mine.keys()].join(',')}|${own ? [...own].join(',') : ''}`;
    if (key !== e.packKey) {
      e.packKey = key; e.packBtns.clear();
      mount(e.packs, all.map((p) => {
        // un paquete de preguntas es «Tuyo» si lo has hecho tú o «De tu profe» si lo has conseguido; lo que trajo otro anfitrión (te pasaron el mando),
        // paquete o planeta, es «Prestado»: se puede jugar, pero si lo quitas ya no podrás volver a ponerlo
        const borrowed = p.custom ? !mine.has(p.id) : !!own && !own.has(p.id), que = p.custom ? 'paquete' : 'planeta';
        const btn = h('button.sala-pack', { type: 'button', aria: { pressed: 'false' }, title: borrowed ? `Este ${que} no es tuyo: si lo quitas, no podrás volver a ponerlo` : p.subject ?? p.description ?? p.name, dataset: { pack: p.id },
          'on:click': async () => {
            const now = new Set(rc.room?.config.packIds ?? []);
            if (now.has(p.id)) {
              if (now.size === 1) { sfx.play('error'); fx.wiggle(btn); toast.info('Hace falta al menos un planeta.', { id: 'sala-config' }); return; }
              if (borrowed && !await confirmDialog({ title: `¿Quitar «${p.name}»?`, message: `Este ${que} no es tuyo. Si lo quitas, no podrás volver a ponerlo.`, confirmLabel: 'Quitar', cancelLabel: 'Dejarlo' })) return;
              const fresh = new Set(rc.room?.config.packIds ?? []);
              if (!fresh.has(p.id)) return;
              now.clear(); fresh.forEach((x) => now.add(x));
              now.delete(p.id);
            } else now.add(p.id);
            sfx.play(now.has(p.id) ? 'toggleOn' : 'toggleOff');
            btn.setAttribute('aria-pressed', String(now.has(p.id)));
            send({ packIds: all.map((x) => x.id).filter((idp) => now.has(idp)) });
          } },
        h('span.sala-pack__art', planetEl(p, { size: 40, animated: false })),
        h('span.sala-pack__name', shortPack(p.name)),
        p.custom || borrowed ? h('span', { class: ['sala-pack__own', borrowed ? 'is-borrowed' : null] }, borrowed ? 'Prestado' : mine.get(p.id)?.mine ? 'Tuyo' : ctx.session.me?.isTeacher ? 'De otro profe' : 'De tu profe') : null,
        h('span.sala-pack__check', { aria: { hidden: 'true' } }, glyph('check')));
        e.packBtns.set(p.id, btn);
        return btn;
      }));
    }
    const on = new Set(cfg.packIds);
    for (const [idp, btn] of e.packBtns) btn.setAttribute('aria-pressed', String(on.has(idp)));
    e.packHint.textContent = `${on.size} de ${e.packBtns.size}`;
  }
  function paintConfig(s) {
    const cfg = s.room.config;
    const mode = s.you.isHost ? 'host' : 'view';
    if (mode === 'host') {
      if (!onlineAsked) {
        onlineAsked = true;
        ctx.api.get('/online', { retries: 1 }).then((res) => { online = res; if (!destroyed && rc.snapshot && configMode === 'host') { editor = null; configMode = null; paintConfig(rc.snapshot); } }).catch(() => { onlineAsked = false; });
      }
      if (configMode !== 'host' || !editor) { editor = buildEditor(cfg); mount(configBody, editor.el); }
      paintPacks(editor, cfg);
      if (editor.count.value !== cfg.questionCount) editor.count.setValue(cfg.questionCount);
      if (editor.seconds.value !== cfg.seconds) editor.seconds.setValue(cfg.seconds);
      editor.paintSeconds(cfg.seconds);
      if (editor.difficulty.value !== cfg.difficulty) editor.difficulty.setValue(cfg.difficulty);
      editor.powerups.setChecked(cfg.powerups); editor.teams.setChecked(cfg.teams); editor.emotes.setChecked(cfg.emotes);
      if (editor.teamCount.value !== cfg.teamCount) editor.teamCount.setValue(cfg.teamCount);
      editor.teamRow.hidden = !cfg.teams;
    } else {
      editor = null;
      const hostName = s.room.players.find((p) => p.isHost)?.name ?? 'Quien manda';
      mount(configBody,
        h('ul.sala-summary',
          h('li.sala-summary__packs', h('span.sala-summary__label', 'Planetas'),
            h('span.sala-summary__planets', (cfg.packs ?? []).slice(0, 8).map((p, _, all) => {
              const planet = h('span.sala-summary__planet', { title: p.name }, planetEl(p, { size: 34, animated: false, title: p.name }));
              return all.length > 3 ? planet : h('span.sala-summary__named', planet, h('span', { aria: { hidden: 'true' } }, shortPack(p.name)));      // con pocos cabe el nombre
            }),
              (cfg.packs ?? []).length > 8 ? h('span.chip', `+${cfg.packs.length - 8}`) : null)),
          h('li', icon('misiones', { size: 22 }), h('span', plural(cfg.questionCount, 'pregunta', 'preguntas'))),
          h('li', icon('cronometro', { size: 22 }), h('span', `${cfg.seconds} segundos para contestar`)),
          h('li', cfg.difficulty === 'auto' ? icon('cerebro', { size: 22 }) : h('span.sala-summary__diff', DifficultyIcon(cfg.difficulty)), h('span', `Dificultad: ${DIFF_NAME[cfg.difficulty] ?? 'Automática'}`)),
          h('li', icon('rayo', { size: 22 }), h('span', cfg.powerups ? 'Con comodines' : 'Sin comodines')),
          cfg.teams ? h('li', icon('bandera', { size: 22 }), h('span', `Por equipos (${cfg.teamCount})`)) : null),
        h('p.sala-config__note', icon('corona', { size: 18 }), `${hostName} elige cómo será la partida.`));
    }
    configMode = mode;
  }

  /* ---------- pie: emotes y botón principal ---------- */
  const emotes = roomTray(rc, { anchor: (id) => seats.get(id)?.avatar, avoid: '.sala-code, .sala-seat[data-id] .sala-seat__avatar' }), tray = emotes.el;
  const status = h('p.sala-foot__status', { role: 'status', aria: { live: 'polite' } });
  const readyBtn = Button({ label: '¡Ya estoy!', icon: 'check', size: 'lg', variant: 'success', sound: 'clickBig', class: 'sala-foot__main', dataset: { act: 'listo' },
    onClick: async () => { try { await rc.setReady(!rc.room?.players.find((p) => p.id === rc.you?.id)?.ready); } catch (e) { toast.error(e.message, { id: 'sala-error' }); } } });
  const startBtn = Button({ label: '¡Empezar!', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', class: 'sala-foot__main', dataset: { act: 'empezar' }, onClick: start });
  const foot = h('footer.sala-foot', tray, h('div.sala-foot__go', status, readyBtn, startBtn));

  async function start() {
    try { await rc.startRoom(); } catch (e) {
      if (e.code === 'not_ready') {
        const names = (e.details?.players ?? []).map((id) => rc.room?.players.find((p) => p.id === id)?.name).filter(Boolean);
        const ok = await confirmDialog({ title: '¿Empezar ya?', message: names.length ? `${names.join(', ')} todavía no ${names.length === 1 ? 'ha' : 'han'} dicho «¡Listo!».` : 'Todavía hay jugadores que no están listos.', confirmLabel: 'Empezar ya', cancelLabel: 'Esperar' });
        if (ok) { try { await rc.startRoom({ force: true }); } catch (e2) { toast.error(e2.message, { id: 'sala-error' }); } }
      } else toast.error(e.code === 'not_enough_players' ? 'Hace falta al menos otro jugador para empezar.' : e.message, { id: 'sala-error' });
    }
  }

  let lastTip = '';
  function paintFoot(s) {
    const { room, you } = s;
    const me = room.players.find((p) => p.id === you.id);
    const others = room.players.filter((p) => !p.isHost && p.connected !== false);
    const waiting = others.filter((p) => !p.ready).length;
    tray.hidden = !room.config.emotes;
    readyBtn.hidden = you.isHost; startBtn.hidden = !you.isHost;
    let tip;
    if (you.isHost) {
      const enough = room.players.length >= room.minPlayers;
      startBtn.setDisabled(!enough);
      status.textContent = !enough ? 'Esperando a que entre alguien…' : waiting ? `${waiting === 1 ? 'Falta 1' : `Faltan ${waiting}`} por decir «¡Ya estoy!»` : '¡Ya estáis!';
      tip = !enough ? '¡Pasa el código a tus amigos!' : waiting ? 'Cuando digan «¡Ya estoy!», ¡tú das la salida!' : '¡Ya estáis! Dale a Empezar.';
    } else {
      const ready = !!me?.ready;
      readyBtn.setLabel(ready ? '¡Ya estoy! (cambiar)' : '¡Ya estoy!');
      readyBtn.classList.toggle('is-on', ready);
      readyBtn.setAttribute('aria-pressed', String(ready));
      const hostName = room.players.find((p) => p.isHost)?.name ?? 'Quien manda';
      status.textContent = ready ? `Esperando a que ${hostName} empiece…` : 'Pulsa cuando quieras empezar';
      tip = ready ? `¡Genial! ${hostName} empezará enseguida.` : '¿Empezamos? ¡Dale a «¡Ya estoy!»!';
    }
    if (tip !== lastTip) { lastTip = tip; tipBubble.setText(tip); }
  }

  /* ---------- composición ---------- */
  const grid = h('div.sala-lobby__grid', h('div.sala-lobby__left', hero, playersPanel), configPanel);
  const el = h('section.view--full.sala.sala-lobby', top, grid, foot);

  let first = true;
  function update(s) {
    snap = s;
    paintSeats(s.room, s.you, first);
    paintConfig(s);
    paintFoot(s);
    inviteBtn.setDisabled(s.room.players.length >= s.room.maxPlayers);
    first = false;
  }
  if (snap) update(snap);
  fx.stagger([top, hero, playersPanel, configPanel, foot], { step: 60 });

  return {
    el, update,
    onShow() {},
    onEmote(msg) {
      const s = seats.get(msg.playerId);
      emotes.show(msg);
      if (s && !reducedMotion()) fx.bump(s.avatar);
    },
    destroy() { destroyed = true; offInvite(); lumi.destroy(); emotes.destroy(); },
  };
}

/* ================================================================== */
/* Modo clase: sala de espera del alumno                                */
/* ================================================================== */
function ClassLobby(env) {
  const { ctx, rc } = env;
  const lumi = createGuide({ size: 170, mood: 'wave' });
  const title = h('h1.sala-class__title');
  const sub = h('p.sala-class__sub');
  const meBox = h('div.sala-class__me');
  const mates = h('ul.sala-class__mates', { aria: { label: 'Compañeros que ya han entrado' } });
  const matesCount = h('p.sala-class__count', { role: 'status' });
  const teacher = h('p.sala-class__teacher');
  const emotes = roomTray(rc, { anchor: (id) => (id === rc.you?.id ? meBox : shown.get(id)?.firstChild), soft: '.sala-class__mate, .sala-class__hello', quiet: () => true }), tray = emotes.el;
  const top = h('header.sala-top',
    IconButton({ icon: 'salir', label: 'Salir de la clase', round: true, size: 'sm', variant: 'secondary', dataset: { act: 'salir' }, onClick: () => env.exit() }),
    h('h1.sala-top__title', icon('clase', { size: 30 }), h('span', 'Modo clase')),
    h('span.sala-top__end'));
  const stage = Stage({ tone: 'night', pad: 'lg', class: 'sala-class__stage' },
    h('div.sala-class__lumi', lumi.el),
    h('div.sala-class__text', h('div.sala-class__hello', meBox, title), sub,
      h('div.sala-class__wait', teacher, h('span.sala-class__dots', { aria: { hidden: 'true' } }, h('i'), h('i'), h('i')))));
  const el = h('section.view--full.sala.sala-class', top, h('div.sala-class__body', stage, Panel({ pad: 'sm', class: 'sala-class__panel' }, matesCount, mates)), h('footer.sala-foot.sala-class__foot', tray));
  const shown = new Map();
  let said = false;

  function update(s) {
    const { room, you } = s;
    const me = room.players.find((p) => p.id === you.id);
    if (me && meBox.dataset.key !== `${me.equipped?.avatar}|${me.equipped?.frame}`) { meBox.dataset.key = `${me.equipped?.avatar}|${me.equipped?.frame}`; mount(meBox, seatAvatar(me, 84, { animated: true })); }
    title.textContent = me ? `¡Ya estás dentro, ${me.name}!` : '¡Ya estás dentro!';
    sub.textContent = room.host?.connected === false ? 'Tu profe vuelve enseguida. ¡No te vayas!' : 'Mira la pizarra: tu profe empezará enseguida.';
    mount(teacher, icon('clase', { size: 22 }), h('span', room.config.title ? `«${room.config.title}»` : 'Clase', room.host?.name ? ` · ${room.host.name}` : ''));
    const others = room.players.filter((p) => p.id !== you.id);
    matesCount.textContent = others.length ? `${others.length === 1 ? 'Ya hay 1 más en la clase' : `Ya hay ${others.length} más en la clase`}` : 'Has llegado antes que nadie. ¡Bien!';
    const ids = new Set(others.map((p) => p.id));
    for (const [id, node] of shown) if (!ids.has(id)) { node.remove(); shown.delete(id); }
    const MAX = 23;
    others.slice(0, MAX).forEach((p) => {
      let node = shown.get(p.id);
      if (!node) {
        node = h('li.sala-class__mate', { dataset: { id: p.id } }, h('span.sala-class__mate-avatar', seatAvatar(p, 44), RankBadge(p.level, { pin: true })), h('span.sala-class__mate-name', p.name), emotes.tap(p.id));
        shown.set(p.id, node); mates.insertBefore(node, mates.querySelector('.sala-class__more'));
        if (said) { ctx.sfx.play('join'); fx.popIn(node); }
      }
      node.classList.toggle('is-off', p.connected === false);
    });
    mates.querySelector('.sala-class__more')?.remove();
    if (others.length > MAX) mates.append(h('li.sala-class__more.chip', `+${others.length - MAX}`));
    tray.hidden = tray.parentElement.hidden = !room.config.emotes;
    said = true;
  }
  if (rc.snapshot) update(rc.snapshot);
  fx.stagger([top, stage, el.querySelector('.sala-class__panel')], { step: 70 });

  return {
    el, update,
    onShow() {},
    onEmote: (msg) => emotes.show(msg),
    destroy() { lumi.destroy(); emotes.destroy(); },
  };
}

// HUD del combate (DOM): mano de 4 cartas + siguiente, barra de Energía, reloj, coronas, rival, jefe, banners,
// botones de habilidad, escudo del jefe, emotes y rendición. Entrada: arrastrar y soltar o tocar carta + tocar campo.
import { h, imgWithFallback } from '../ui/dom.js';
import { RARITY_COLOR } from '../core/util.js';
import { TOWER_POS } from './arenaLayout.js';
import { keepoutsFor, portalEligible, behindKingZone } from './anywhere.js';
import { renderEmoteSticker, popSticker, EMOTE_SHOW_MS } from '../ui/fx/emotes.js';
import { renderTitleRibbon } from '../ui/fx/titles.js';
import { renderCardFrameLayer } from '../ui/fx/cardFrames.js';
import { attachBattleSounds } from '../audio/battleSounds.js';
import { hudFlags, createScoreboard, attachTouchdownEvents, scoreOf, scoreLineHtml } from './touchdown/touchdownHUD.js';

export const EMOTE_COOLDOWN = 3;   // s entre emotes del jugador (evita el spam)

const fmtTime = (t) => { const s = Math.max(0, Math.ceil(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function createBattleHUD({ root, stage, ctx, engine, renderer, config, callbacks = {}, cosmetics = {} }) {
  const st = engine.state;
  const content = ctx.content;
  const defOf = (id) => content.cardsById?.[id] || content.unitsById?.[id];
  const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
  // 2.0: sonidos de las mecánicas nuevas y cama de ambiente de la arena (ranas, viento, olas…); se paran al terminar.
  const offSounds2 = attachBattleSounds(engine, ctx.audio);
  try { ctx.audio?.playAmbience?.(config.arena?.theme?.ambience || null); } catch { /* sin audio */ }
  const offEndAmb = engine.on?.('end', () => { try { ctx.audio?.stopAmbience?.(); } catch { /* nada */ } });
  const isSurvival = config.handlerId === 'survival';
  const isComp = config.rules?.compMatchId != null;   // Competitivo (Rival IA emparejado por liga)
  const isBoss = config.handlerId === 'boss';
  const opp = config.opponent || null;   // Subida de trofeos: rival emparejado por trofeos
  // 3.0 Touchdown: marcador en vez de coronas; sin insignia matemática (mathGate false) ni botones de poder (auto).
  const tdFlags = hudFlags(config, st.rules);
  const isTouchdown = tdFlags.touchdown;
  let tdBoard = null;
  const maxE = st.rules.maxElixir ?? 10;
  const els = {};
  let selected = null;     // índice de la mano seleccionado
  let drag = null;         // { slot, id, def, startX, startY, moved, pointerId }
  let lastElixirInt = -1; let lastElixirW = -1;
  const abilityBtns = new Map();
  let locked = false;

  // ---------- Barra superior ----------
  const survivalSub = () => { const best = ctx.store?.get?.()?.stats?.survivalBestWave || 0; return best ? `Tu récord: ${best} oleada${best === 1 ? '' : 's'}` : '¡Aguanta todas las oleadas que puedas!'; };
  // Línea del rival en trozos («🤖 IA», «· 🏆 0», «· Nv 2»): en el móvil, si no cabe, salta de línea entre trozos (nunca
  // dentro de uno) en vez de cortarse con «…» y esconder el nivel.
  const subSegs = (text) => { const parts = String(text).split(' · '); return parts.length < 2 ? text : parts.flatMap((p, i) => [i ? ' ' : null, h('span.bt-sub-seg', {}, (i ? '· ' : '') + p)]).filter((x) => x != null); };
  const crownRow = (side) => h(`div.bt-crowns.bt-crowns-${side}`, {}, [0, 1, 2].map(() => h('span.bt-crown', {}, '👑')));
  if (isTouchdown) {
    tdBoard = createScoreboard({ h, imgWithFallback, ctx, content, config, cosmetics, state: st });
    els.top = h('div.bt-top.bt-td-top', {}, tdBoard.el);
    els.opp = tdBoard.teams[1];
    els.timer = tdBoard.timer;
  } else {
    // Online: el rival es un compañero de clase (nunca «🤖 IA»): su avatar y «👥 Compañero».
    const onl = config.onlineRival || null;
    const oppAvatar = onl
      ? imgWithFallback(onl.avatarSrc || null, { emoji: onl.avatarEmoji || '👥', color: '#e53935', className: 'bt-opp-portrait bt-opp-online' })
      : isBoss && config.boss
      ? imgWithFallback(config.boss.portrait, { emoji: config.boss.emoji || '👹', color: config.boss.color || '#c62828', className: 'bt-opp-portrait' })
      : config.opponentPortrait && !isSurvival
        ? imgWithFallback(config.opponentPortrait, { emoji: '🧙', color: '#7e57c2', className: 'bt-opp-portrait bt-opp-ai' })
        : (isSurvival ? '👾' : '🤖');
    els.top = h(`div.bt-top${isBoss ? '.bt-bossmode' : ''}`, {},
      els.opp = h('div.bt-opp', {},
        h('div.bt-opp-avatar', {}, oppAvatar),
        h('div.bt-opp-info', {}, h('div.bt-opp-name', { title: config.names?.[1] || 'Rival' }, isComp || config.draft ? String(config.names?.[1] || 'Rival IA').replace(/\s*\(IA\)\s*$/, '') : (config.names?.[1] || 'Rival')),
          // Competitivo: la liga del Rival IA (no «Difícil», que confundía con un rival de Aspirante); el 🤖 dice que es IA.
          h(`div.bt-opp-sub${onl ? '.is-online' : ''}`, {}, subSegs(onl ? `👥 Compañero · Nv ${config.onlineLevel || config.aiLevel || 9}` : isComp ? `🤖 IA · ${config.rules.compRankName ? `${config.rules.compRankName} · ` : ''}Nv ${config.aiLevel || config.rules.compLevel || 9}` : isSurvival ? survivalSub() : isBoss ? (config.boss?.title || 'Jefe') : opp ? `🤖 IA · 🏆 ${Number(opp.trophies || 0).toLocaleString('es-ES', { useGrouping: 'always' })} · Nv ${opp.level}` : config.draft ? `🤖 IA · Nv ${config.aiLevel || 9} · ${({ easy: 'Fácil', normal: 'Normal', hard: 'Difícil' })[config.difficulty] || ''}`   // Elección: la etiqueta «IA» va en su línea (en el nombre se cortaría en móvil)
          : `${config.raceStage != null ? `🏁 Etapa ${config.raceStage + 1}/${config.raceTotal} · ` : ''}Nv ${config.aiLevel || 1} · ${({ easy: 'Fácil', normal: 'Normal', hard: 'Difícil' })[config.difficulty] || ''}`)),
          opp && cosmetics.oppTitle ? h('div.bt-opp-title', {}, renderTitleRibbon(cosmetics.oppTitle, { size: 's' })) : null)),
      isSurvival ? null : crownRow(1),
      els.timer = h('div.bt-timer', {}, h('div.bt-timer-label', {}, isSurvival ? 'Oleada' : 'Tiempo'), h('div.bt-timer-value', {}, isSurvival ? '0' : fmtTime(st.timeLeft))),
      isSurvival ? h('div.bt-wave-next', {}, h('span', {}, 'Siguiente'), els.waveNext = h('b', {}, '—')) : crownRow(0),
    );
  }
  els.crowns = [els.top.querySelector('.bt-crowns-0'), els.top.querySelector('.bt-crowns-1')];
  els.timerValue = els.timer.querySelector('.bt-timer-value');
  els.timerLabel = els.timer.querySelector('.bt-timer-label');

  // ---------- Superposiciones sobre el campo ----------
  els.overlay = h('div.bt-overlay');
  els.banner = h('div.bt-banner');
  els.abilities = h('div.bt-abilities');
  // Botones de poder FIJOS (abajo a la derecha del campo, grandes y quietos: fáciles de tocar para un niño); sobre cada
  // legendaria va solo una marca con el mismo emoji para saber de quién es el poder.
  els.abilityDock = h('div.bt-ability-dock');
  els.speech = h('div.bt-speech');
  els.countdown = h('div.bt-countdown');
  els.overlay.append(els.abilities, els.abilityDock, els.banner, els.speech, els.countdown);
  // Barra del jefe: fija en el modo Jefe; en Supervivencia aparece cuando llega un jefe en una oleada.
  let bossBarDef = null;
  function buildBossBar(b) {
    els.bossBar?.remove();
    bossBarDef = b;
    els.bossBar = h('div.bt-bossbar', {},
      imgWithFallback(b.portrait, { emoji: b.emoji || '👹', color: b.color || '#c62828', className: 'bt-boss-portrait' }),
      h('div.bt-boss-main', {},
        h('div.bt-boss-name', {}, b.name, h('span.bt-boss-phase', {}, '')),
        h('div.bt-boss-hp', {}, h('div.bt-boss-hp-fill'), h('div.bt-boss-hp-shield'), h('div.bt-boss-hp-text'),
          ...(b.phases || []).slice(1).map((ph) => h('i.bt-boss-mark', { style: { left: `${(ph.hpPct ?? 0.5) * 100}%` } }))),
      ));
    els.bossFill = els.bossBar.querySelector('.bt-boss-hp-fill');
    els.bossText = els.bossBar.querySelector('.bt-boss-hp-text');
    els.bossPhase = els.bossBar.querySelector('.bt-boss-phase');
    els.opp.after(els.bossBar);
    els.top.classList.add('has-boss');
  }
  if (config.boss && isBoss) buildBossBar(config.boss);
  els.shieldBtn = h('button.btn.btn-blue.bt-shield-btn', { onclick: () => { play('click'); callbacks.onBreakShield?.(); } },
    h('span.bt-shield-icon', {}, '🛡️'), h('span', {}, '¡Rompe el escudo!'));
  els.shieldBtn.style.display = 'none';
  els.overlay.append(els.shieldBtn);
  // 2 vs 2 (config.duo = { mate: { nick, seat, avatarSrc?, avatarEmoji? } }; el motor llega como vista de asiento): ficha de mi
  // compañero abajo a la izquierda del campo con SU energía (para coordinarse) y el aviso de que se ha ido. Sin config.duo
  // no se crea nada.
  const duo = config.duo && config.duo.mate && Number.isInteger(config.duo.mate.seat) ? config.duo : null;
  const mateSeat = () => (engine.real || engine).state?.seats?.[duo.mate.seat] || null;
  let lastMateW = -1; let lastMateN = -1; let offDuo = null;
  if (duo) {
    const m = duo.mate;
    els.duoMate = h('div.bt-duo-mate', { title: 'Tu compañero de equipo' },
      h('div.bt-duo-avatar', {}, imgWithFallback(m.avatarSrc || null, { emoji: m.avatarEmoji || '🙂', color: '#2ecc71', className: 'bt-duo-portrait' })),
      h('div.bt-duo-info', {},
        h('div.bt-duo-name', {}, String(m.nick || 'Compañero')),
        h('div.bt-duo-energy', {}, h('span.bt-duo-bolt', {}, '⚡'), els.duoNum = h('b', {}, '0'), h('div.bt-duo-bar', {}, els.duoFill = h('i')))));
    els.overlay.append(els.duoMate);
    const gone = () => { els.duoMate.classList.add('is-gone'); els.duoNum.textContent = '–'; els.duoFill.style.width = '0%'; els.duoMate.querySelector('.bt-duo-name').textContent = `${String(m.nick || 'Compañero')} se fue`; };
    // Los DOS rivales arriba (avatar y apodo de cada uno) en el sitio del rival de siempre; quien se va queda gris con «se fue».
    els.duoRivals = {};
    const rivals = (Array.isArray(duo.rivals) ? duo.rivals : []).filter((r) => r && Number.isInteger(r.seat)).slice(0, 2);
    if (rivals.length && els.opp) {
      els.opp.classList.add('bt-opp-duo');
      els.opp.replaceChildren(...rivals.map((r) => (els.duoRivals[r.seat] = h('div.bt-duo-rival', { dataset: { seat: String(r.seat) }, title: 'Rival' },
        h('div.bt-duo-rival-avatar', {}, imgWithFallback(r.avatarSrc || null, { emoji: r.avatarEmoji || '👥', color: '#e53935', className: 'bt-duo-portrait' })),
        h('div.bt-duo-rival-name', {}, String(r.nick || 'Rival'))))));
    }
    const rivalGone = (seat) => { const el = els.duoRivals[seat]; if (!el || el.classList.contains('is-gone')) return; el.classList.add('is-gone'); el.append(h('small.bt-duo-rival-gone', {}, 'se fue')); };
    offDuo = engine.on?.('seatLeft', (e) => { if (e.seat === m.seat) gone(); else rivalGone(e.seat); });
    if (mateSeat() && mateSeat().active === false) gone();
    for (const r of rivals) if ((engine.real || engine).state?.seats?.[r.seat]?.active === false) rivalGone(r.seat);
  }
  /** 2 vs 2: miniatura de la carta que acaba de jugar mi compañero, 1 s sobre su ficha (para coordinarse). */
  function mateCard(cardId) {
    if (!duo || !els.duoMate) return null;
    const d = defOf(cardId);
    if (!d) return null;
    els.duoMate.querySelector('.bt-duo-played')?.remove();
    const el = h('div.bt-duo-played', { title: d.name || '' }, imgWithFallback(d.art || null, { emoji: d.emoji || '🃏', color: d.color || '#2ecc71', className: 'bt-duo-played-img' }));
    els.duoMate.append(el);
    setTimeout(() => el.remove(), 1100);
    return el;
  }
  stage.append(els.overlay);

  // ---------- Barra inferior ----------
  els.hand = h('div.bt-hand');
  els.next = h('div.bt-next', {}, h('div.bt-next-label', {}, 'Siguiente'), h('div.bt-next-card'));
  els.energy = h('div.bt-energy', {},
    h('div.bt-energy-icon', {}, h('span', {}, '⚡'), els.energyNum = h('b', {}, '0')),
    h('div.bt-energy-bar', {}, els.energyFill = h('div.bt-energy-fill'), h('div.bt-energy-segs', {}, Array.from({ length: maxE }, () => h('i')))),
  );
  // Rueda de emotes: los 6 huecos equipados (solo los ocupados). Tocar uno lo envía; enfriamiento de EMOTE_COOLDOWN s.
  els.emoteMenu = h('div.bt-emote-wheel', { role: 'menu', 'aria-label': 'Emotes' });
  const emoteCdRing = h('i.bt-emote-cd');
  const emoteBtn = h('button.bt-round-btn.bt-emote-btn', { 'aria-label': 'Emotes', 'aria-haspopup': 'menu', onclick: () => {
    play('click');
    if (emoteCd > 0) { banner('¡Espera un momento para otro emote!', 'bt-banner-info', 900); return; }
    toggleWheel();
  } }, '💬', emoteCdRing);
  const flagBtn = h('button.bt-round-btn.bt-flag-btn', { 'aria-label': duo ? 'Salir de la partida' : 'Rendirse', onclick: async () => { play('click'); callbacks.onSurrender?.(); } }, '🏳️');
  els.side = h('div.bt-side-btns', {}, emoteBtn, flagBtn, els.emoteMenu);
  els.bottom = h('div.bt-bottom', {}, els.side, els.next, els.hand, els.energy);

  // Emotes equipados (solo los que el jugador posee; cosmetics.equipped ya aplica los de por defecto si no hay ninguno).
  let emoteIds = [];
  try {
    emoteIds = Array.isArray(cosmetics.emotes) ? cosmetics.emotes
      : typeof ctx.cosmetics?.equipped === 'function' ? (ctx.cosmetics.equipped('emote') || [])
        : (ctx.store?.get?.()?.cosmetics?.equipped?.emotes || []);
  } catch { emoteIds = []; }
  const emotes = emoteIds.filter(Boolean).map((id) => content.cosmeticsById?.[id]).filter((d) => d && d.type === 'emote').slice(0, 6);
  let emoteCd = 0;
  function toggleWheel(force) {
    const open = force ?? !els.emoteMenu.classList.contains('open');
    els.emoteMenu.classList.toggle('open', open);
    emoteBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  for (const em of emotes) {
    els.emoteMenu.append(h('button.bt-emote', { type: 'button', role: 'menuitem', title: em.text || em.name, 'aria-label': em.text || em.name, dataset: { emote: em.id }, onclick: (ev) => {
      ev.stopPropagation();
      if (emoteCd > 0) return;
      emoteCd = EMOTE_COOLDOWN; play('tap');
      toggleWheel(false);
      callbacks.onEmote?.(em);
    } }, renderEmoteSticker(em, { size: 'm', content })));
  }
  if (!emotes.length) emoteBtn.style.display = 'none';
  // La rueda nunca bloquea: tocar fuera (cartas, campo) la cierra y el toque sigue su camino.
  const onOutside = (e) => {
    if (!els.emoteMenu.classList.contains('open')) return;
    if (els.emoteMenu.contains(e.target) || emoteBtn.contains(e.target)) return;
    toggleWheel(false);
  };
  window.addEventListener('pointerdown', onOutside, true);

  /** Pegatina sobre la torre del rey de quien envía el emote (rival: debajo de su torre, para no salirse del campo). */
  function showEmote(side, emoteId, o = {}) {
    const def = content.cosmeticsById?.[emoteId];
    if (!def) return null;
    // 2 vs 2: el emote sale sobre la FICHA de quien lo envía (mi compañero abajo, cada rival arriba); el mío, sobre mi torre.
    if (duo && Number.isInteger(o.seat)) {
      const chip = o.seat === duo.mate.seat ? els.duoMate : els.duoRivals?.[o.seat] || null;
      if (chip) {
        const a = chip.getBoundingClientRect(); const b = els.overlay.getBoundingClientRect();
        const below = o.seat !== duo.mate.seat;
        const x = Math.max(46, Math.min(b.width - 46, a.left - b.left + a.width / 2));
        const y = below ? Math.max(8, a.bottom - b.top + 6) : a.top - b.top - 6;
        const reduced = !!ctx.store?.get?.()?.settings?.reducedMotion;
        return popSticker(els.overlay, def, { x, y, side: `s${o.seat}`, below, reduced, content, ms: EMOTE_SHOW_MS });
      }
    }
    const k = TOWER_POS[side]?.king || { x: 9, y: side === 0 ? 29 : 3 };
    const p = renderer.fieldToLocal(k.x, side === 0 ? k.y - 2.3 : k.y + 1.6);
    const reduced = !!ctx.store?.get?.()?.settings?.reducedMotion;
    return popSticker(els.overlay, def, { x: p.x, y: p.y, side, below: side === 1, reduced, content, ms: EMOTE_SHOW_MS });
  }

  // Pantalla completa: en el ordenador quita pestañas y barra del navegador y el campo (limitado por la altura) crece.
  // Solo si el navegador lo permite (en iPhone no existe: el botón no aparece). Se ve en horizontal (css/battle.css).
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  const fsOk = !!(typeof document !== 'undefined' && document.fullscreenEnabled && docEl?.requestFullscreen);
  let onFsChange = null;
  if (fsOk) {
    const fsLabel = h('span.bt-fs-label');
    const fsIcon = h('span.bt-fs-icon', { 'aria-hidden': 'true' });
    els.fsBtn = h('button.bt-fs-btn', { type: 'button', onclick: async () => {
      play('click');
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await docEl.requestFullscreen({ navigationUI: 'hide' });
      } catch { banner('Este navegador no deja usar la pantalla completa.', 'bt-banner-info', 1600); }
    } }, fsIcon, fsLabel);
    onFsChange = () => {
      const on = !!document.fullscreenElement;
      fsIcon.textContent = on ? '↙️' : '⛶';
      fsLabel.textContent = on ? 'Salir de pantalla completa' : 'Pantalla completa';
      els.fsBtn.classList.toggle('on', on);
    };
    onFsChange();
    document.addEventListener('fullscreenchange', onFsChange);
    els.top.append(els.fsBtn);
  }

  root.prepend(els.top);
  root.append(els.bottom);

  // ---------- Cartas ----------
  function cardEl(id, { mini = false } = {}) {
    const d = defOf(id) || { name: id, emoji: '❔', color: '#666', cost: 3 };
    const lvl = typeof config.levels?.[0] === 'object' ? config.levels[0][id] : config.levels?.[0];
    const el = h(`div.bt-card${mini ? '.bt-card-mini' : ''}`, { dataset: { id }, style: { '--rc': RARITY_COLOR[d.rarity] || '#8fa3b8' } },
      imgWithFallback(d.art, { emoji: d.emoji || '❔', color: d.color || '#5b6ee1', className: 'bt-card-art' }),
      h('div.bt-card-cost', {}, String(d.cost ?? 3)),
      mini ? null : h('div.bt-card-name', {}, d.name),
      !mini && lvl ? h('div.bt-card-lvl', {}, `Nv.${lvl}`) : null,
      !mini && d.mathGate && !tdFlags.hideMath ? h('div.bt-card-math', { title: 'Carta matemática: si aciertas sale potenciada' }, '×') : null,
      mini ? null : h('div.bt-card-fill'),
    );
    return el;
  }
  const slots = [0, 1, 2, 3].map((i) => {
    const slot = h('div.bt-slot', { dataset: { slot: i } });
    els.hand.append(slot);
    slot.addEventListener('pointerdown', (e) => onCardDown(e, i));
    return { el: slot, id: null, card: null };
  });

  // Marco de carta equipado: overlay encima de cada carta de la mano (solo anima la seleccionada, ver css/fx.css).
  const handFrame = cosmetics.cardFrame?.data?.overlay ? cosmetics.cardFrame : null;
  function renderHand() {
    const p = st.players[0];
    p.hand.forEach((id, i) => {
      const s = slots[i];
      if (s.id === id && s.card) return;
      s.id = id;
      s.el.innerHTML = '';
      s.card = cardEl(id);
      s.card.classList.add('bt-card-in');
      s.el.append(s.card);
      if (handFrame) { const fl = renderCardFrameLayer(handFrame); if (fl) { fl.classList.add('bt-card-in'); s.el.append(fl); s.el.classList.add('has-cf-ovl'); } }
      if (selected === i) select(null);
    });
    const nextId = p.queue[0];
    const nc = els.next.querySelector('.bt-next-card');
    if (nc.dataset.id !== (nextId || '')) { nc.dataset.id = nextId || ''; nc.innerHTML = ''; if (nextId) nc.append(cardEl(nextId, { mini: true })); }
    // Sin siguiente carta (mazos de 4 de las prácticas), la etiqueta «Siguiente» sola confundiría: se oculta.
    els.next.classList.toggle('is-empty', !nextId);
  }

  function select(i) {
    selected = i;
    slots.forEach((s, k) => s.el.classList.toggle('selected', k === i));
    if (i == null) renderer.setPreview(null);
    else { const d = defOf(st.players[0].hand[i]); renderer.setPreview({ def: d, x: null, y: null, valid: false }); }
  }

  function notEnough(slotIdx) {
    play('error');
    const s = slots[slotIdx];
    s?.el.classList.remove('shake'); void s?.el.offsetWidth; s?.el.classList.add('shake');
    els.energy.classList.remove('bt-energy-warn'); void els.energy.offsetWidth; els.energy.classList.add('bt-energy-warn');
    banner('¡Falta energía!', 'bt-banner-warn', 900);
  }

  // ---------- Entrada (arrastrar / tocar) ----------
  const ghost = h('div.bt-drag-ghost');
  document.body.append(ghost);

  function fieldAt(cx, cy) {
    const f = renderer.screenToField(cx, cy);
    const inside = f.x >= 0 && f.x <= 18 && f.y >= 0 && f.y <= 32;
    return { ...f, inside };
  }
  // Tropa soltada sobre la parte trasera de mi torre del rey: se coloca en el hueco de detrás (renderer.snapDrop).
  const dropAt = (def, x, y) => renderer.snapDrop?.(def, x, y) || { x, y };
  function previewAt(def, x, y) { const p = dropAt(def, x, y); renderer.setPreview({ def, x: p.x, y: p.y, valid: renderer.isValidDrop(def, p.x, p.y) }); }

  function onCardDown(e, i) {
    if (locked || st.ended || callbacks.canInteract?.() === false) return;
    const id = st.players[0].hand[i];
    if (!id) return;
    e.preventDefault();
    play('tap');
    const def = defOf(id);
    drag = { slot: i, id, def, startX: e.clientX, startY: e.clientY, moved: false, pointerId: e.pointerId, wasSelected: selected === i };
    try { slots[i].el.setPointerCapture(e.pointerId); } catch { /* nada */ }
    select(i);
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) {
      // Vista previa al pasar el ratón en modo "tocar"
      if (selected != null && e.pointerType === 'mouse' && !drag) {
        const f = fieldAt(e.clientX, e.clientY);
        const d = defOf(st.players[0].hand[selected]);
        if (d && f.inside) previewAt(d, f.x, f.y);
      }
      return;
    }
    const dx = e.clientX - drag.startX; const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 12) { drag.moved = true; ghost.innerHTML = ''; ghost.append(cardEl(drag.id, { mini: true })); ghost.classList.add('show'); slots[drag.slot].el.classList.add('dragging'); }
    if (!drag.moved) return;
    const f = fieldAt(e.clientX, e.clientY);
    ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -60%)`;
    if (f.inside) {
      ghost.classList.add('over-field');
      previewAt(drag.def, f.x, f.y);
    } else {
      ghost.classList.remove('over-field');
      renderer.setPreview({ def: drag.def, x: null, y: null, valid: false });
    }
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag; drag = null;
    ghost.classList.remove('show', 'over-field');
    slots[d.slot]?.el.classList.remove('dragging');
    if (!d.moved) {
      // Modo tocar: alterna la selección.
      if (d.wasSelected) select(null);
      return;
    }
    const f = fieldAt(e.clientX, e.clientY);
    if (f.inside) tryDeploy(d.slot, f.x, f.y);
    else select(null);
  }
  function onCancel(e) { if (drag && e.pointerId === drag.pointerId) { slots[drag.slot]?.el.classList.remove('dragging'); drag = null; ghost.classList.remove('show'); select(null); } }

  // Mi Portal Cuántico acaba de cerrarse (cargas gastadas, tiempo o destruido): si el niño intenta soltar ahí otra tropa,
  // se le dice por qué ya no se puede.
  let portalGoneAt = -99;
  const offPortal = [
    engine.on?.('portalClose', (e) => { if (e.side === 0) portalGoneAt = st.time; }),
    engine.on?.('death', (e) => { if (e.unit?.portal && e.unit.side === 0) portalGoneAt = st.time; }),
  ];
  function tryDeploy(slot, x, y) {
    const id = st.players[0].hand[slot];
    const def = defOf(id);
    if (!def) return;
    ({ x, y } = dropAt(def, x, y));
    if (!renderer.isValidDrop(def, x, y)) {
      play('error');
      // Si el Profe Búho está explicando, el aviso sale en su bocadillo (el letrero quedaría tapado o en penumbra).
      let shown = false; try { shown = callbacks.onInvalidDrop?.(def, x, y) === true; } catch { /* nada */ }
      // Cartas «a cualquier sitio» (y el Excavador junto al rey): si cae dentro de un círculo 🚫, se explica por qué.
      const nearTower = keepoutsFor(st, 0, def).some((z) => Math.hypot(z.x - x, z.y - y) < z.r);
      const portalGone = !nearTower && portalEligible(def) && st.time - portalGoneAt < 6;
      const bk = def.type === 'building' ? behindKingZone(st, 0) : null;
      const behindKing = !!bk && x >= bk.x0 && x <= bk.x1 && y >= bk.y0 - 0.9;
      if (!shown) banner(nearTower ? '¡Muy cerca de una torre!' : portalGone ? '¡El portal ya se cerró!' : behindKing ? '¡Detrás del rey solo tropas!' : '¡Ahí no se puede!', 'bt-banner-warn', portalGone || behindKing ? 1300 : 900);
      renderer.setPreview({ def, x: null, y: null, valid: false }); return;
    }
    if (st.players[0].elixir + 1e-6 < (def.cost ?? 3)) { notEnough(slot); select(null); return; }
    select(null);
    callbacks.onDeploy?.(id, x, y, slot);
  }

  const canvas = stage.querySelector('canvas');
  canvas.addEventListener('pointerdown', (e) => {
    if (selected == null || drag || locked) return;
    const f = fieldAt(e.clientX, e.clientY);
    if (!f.inside) return;
    e.preventDefault();
    tryDeploy(selected, f.x, f.y);
  });
  canvas.addEventListener('pointerleave', () => { if (selected != null && !drag) { const d = defOf(st.players[0].hand[selected]); renderer.setPreview(d ? { def: d, x: null, y: null, valid: false } : null); } });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  const onKey = (e) => {
    if (e.key === 'Escape') { select(null); toggleWheel(false); }
    if (/^[1-4]$/.test(e.key) && !locked) select(Number(e.key) - 1 === selected ? null : Number(e.key) - 1);
  };
  window.addEventListener('keydown', onKey);

  // ---------- Banners, cuenta atrás, bocadillos ----------
  let bannerTimer = null;
  function banner(text, cls = '', ms = 1800) {
    clearTimeout(bannerTimer);
    els.banner.className = `bt-banner show ${cls}`;
    els.banner.textContent = text;
    bannerTimer = setTimeout(() => { els.banner.className = 'bt-banner'; }, ms);
  }
  function bigBanner(html, cls = '', ms = 2200) {
    clearTimeout(bannerTimer); els.banner.className = 'bt-banner'; // no amontonar el aviso pequeño con el grande
    const el = h('div.bt-big-banner', { class: cls || 'plain', html });
    els.overlay.append(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 500); }, ms);
    return el;
  }
  let speechTimer = null;
  function speech(text, ms = 4200, emoji = null) {
    if (!text) return;
    clearTimeout(speechTimer);
    els.speech.innerHTML = '';
    els.speech.append(h('span.bt-speech-emoji', {}, emoji || config.boss?.emoji || '💬'), h('span', {}, text));
    els.speech.classList.add('show');
    placeSpeech();
    speechTimer = setTimeout(() => els.speech.classList.remove('show'), ms);
  }
  // El bocadillo se coloca junto al jefe (debajo; encima si el jefe ya ha bajado mucho) para no taparlo.
  function placeSpeech() {
    if (!els.speech.classList.contains('show')) return;
    const b = st.entities?.find?.((e) => e.kind === 'boss' && e.alive !== false);
    const ow = els.overlay.clientWidth; const oh = els.overlay.clientHeight;
    if (!b || !ow || !oh || typeof renderer?.fieldToLocal !== 'function') { els.speech.classList.remove('anchored'); els.speech.style.left = ''; els.speech.style.top = ''; return; }
    const p = renderer.fieldToLocal(b.x, b.y);
    const baseR = (b.radius || 1) * (renderer.scale || 1);
    const w = els.speech.offsetWidth; const hh = els.speech.offsetHeight;
    const belowTop = p.y + baseR * 0.9 + 12;
    const aboveTop = p.y - baseR * 2.6 - 12 - hh;
    const below = belowTop + hh <= oh - 8 || aboveTop < 8;
    const top = Math.max(8, Math.min(oh - hh - 8, below ? belowTop : aboveTop));
    const left = Math.max(8, Math.min(ow - w - 8, p.x - w / 2));
    els.speech.classList.add('anchored');
    els.speech.classList.toggle('above', !below);
    els.speech.style.left = `${Math.round(left)}px`;
    els.speech.style.top = `${Math.round(top)}px`;
    els.speech.style.setProperty('--tail-x', `${Math.round(Math.max(22, Math.min(w - 22, p.x - left)))}px`);
  }
  // Touchdown: «¡Listos!» al sacar y «¡Ya!» al volver a jugar, con el mismo estilo que la cuenta atrás.
  let cueTimer = null;
  function cue(text, go = false) {
    clearTimeout(cueTimer);
    els.countdown.textContent = text;
    els.countdown.className = 'bt-countdown';
    void els.countdown.offsetWidth;
    els.countdown.className = `bt-countdown show bt-td-cue ${go ? 'go' : ''}`;
    play(go ? 'whoosh' : 'countdown');
    cueTimer = setTimeout(() => { els.countdown.className = 'bt-countdown'; }, go ? 750 : 1100);
  }
  function countdown(onDone) {
    const seq = ['3', '2', '1', '¡A luchar!'];
    let i = 0;
    const tick = () => {
      if (i >= seq.length) { els.countdown.className = 'bt-countdown'; onDone?.(); return; }
      els.countdown.textContent = seq[i];
      // Quitar la clase y forzar un reflujo para que la animación se reinicie en cada número (3, 2, 1).
      els.countdown.className = 'bt-countdown';
      void els.countdown.offsetWidth;
      els.countdown.className = `bt-countdown show ${i === seq.length - 1 ? 'go' : ''}`;
      play(i === seq.length - 1 ? 'whoosh' : 'countdown');
      i++;
      setTimeout(tick, i === seq.length ? 750 : 800);
    };
    tick();
  }
  // Presentación de la Subida de trofeos: «Tú 🏆 N  VS  Rival 🏆 M» antes de la cuenta atrás.
  function versus({ me = {}, opp: o = {}, portrait = null } = {}) {
    // Tropa de torre de cada uno (con el nivel de sus torres).
    const troop = (id, lvl) => {
      const t = content.towerTroopsById?.[id];
      return t ? h('div.bt-vs-troop', { dataset: { troop: t.id } }, imgWithFallback(t.art, { emoji: t.emoji || '🏹', color: t.color || '#43a047', className: 'bt-vs-troop-img', alt: t.name }), h('span', {}, t.name), h('b', {}, `🏰 Nv ${lvl || 1}`)) : null;
    };
    const side = (cls, name, trophies, extra, pic, tr, title) => h(`div.bt-vs-side.${cls}`, {},
      pic || null,
      h('div.bt-vs-name', {}, name || ''),
      title ? h('div.bt-vs-title', {}, renderTitleRibbon(title, { size: 's' })) : null,
      h('div.bt-vs-trophies', {}, `🏆 ${trophies ?? 0}`),
      extra ? h('div.bt-vs-extra', {}, extra) : null,
      tr || null);
    const pic = portrait ? imgWithFallback(portrait, { emoji: '🧙', color: '#7e57c2', className: 'bt-vs-portrait' }) : null;
    const el = h('div.bt-versus', {},
      side('me', me.name || 'Tú', me.trophies, null, null, troop(me.troopId, me.towerLevel), cosmetics.title),
      h('div.bt-vs-mid', {}, 'VS'),
      side('opp', o.name || 'Rival', o.trophies, o.extra || `🤖 IA · Nivel ${o.level || 1}`, pic, troop(o.troopId, o.towerLevel), cosmetics.oppTitle));
    els.overlay.append(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 500); }, 2100);
    return el;
  }
  function showEnd(result, crowns) {
    const label = result === 'win' ? '¡Victoria!' : result === 'lose' ? 'Derrota' : 'Empate';
    // Coronas: 3 por bando, las ganadas encendidas y las demás en gris (como en la pantalla de resultados), nunca un «—».
    const crownSet = (n) => `<span class="bt-end-crowns">${[0, 1, 2].map((i) => `<span class="bt-end-crown${i < (n || 0) ? '' : ' is-off'}">👑</span>`).join('')}</span>`;
    const sub = isTouchdown ? scoreLineHtml(scoreOf(st)) : isSurvival ? `Oleada ${st.modeData.wave || 0}` : `${crownSet(crowns[0])}  <small>vs</small>  ${crownSet(crowns[1])}`;
    return bigBanner(`<div class="bt-end-title">${label}</div><div class="bt-end-sub">${sub}</div>`, `bt-end bt-end-${result}`, 3000);
  }

  // Una corona sale volando de la torre derribada hacia el marcador de quien la ganó.
  function crownFly(side, from = null) {
    const target = els.crowns[side === 1 ? 0 : 1];
    if (!target) return;
    const pop = () => { target.classList.remove('pop'); void target.offsetWidth; target.classList.add('pop'); };
    if (!from) { pop(); return; }
    const slot = [...target.children].find((c) => !c.classList.contains('on')) || target.lastElementChild || target;
    const r = slot.getBoundingClientRect();
    const el = h('div.bt-crown-fly', {}, '👑');
    el.style.left = `${from.x}px`; el.style.top = `${from.y}px`;
    document.body.append(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.left = `${r.left + r.width / 2}px`; el.style.top = `${r.top + r.height / 2}px`; el.classList.add('go');
    }));
    setTimeout(() => { el.remove(); pop(); }, 900);
  }

  // ---------- Botones de habilidad ----------
  function updateAbilities() {
    if (tdFlags.hideAbilities) return;   // poderes automáticos (Touchdown): sin botones
    const seen = new Set();
    for (const e of st.entities) {
      if (e.side !== 0 || !e.active || !e.alive || e.deployTimer > 0) continue;
      // 2 vs 2: el poder de una tropa lo lanza quien la desplegó; el de mi compañero solo si él ya se ha ido.
      if (duo && e.seat === duo.mate.seat && mateSeat()?.active !== false) continue;
      seen.add(e.id);
      let b = abilityBtns.get(e.id);
      if (!b) {
        const label = e.active.def.label || 'Habilidad';
        const lbl = h('span.bt-ability-label', {}, label);
        b = h('button.bt-ability', { title: label, 'aria-label': `Poder: ${label}`, onclick: (ev) => {
          ev.stopPropagation();
          if (locked) return;
          if (!b.classList.contains('ready')) {   // aún cargando: se nota (sacudida), y el toque no cae en el campo
            b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); play('error'); return;
          }
          play('click'); callbacks.onAbility?.(e);
        } }, h('span.bt-ability-icon', {}, e.emoji || '✨'), lbl, h('i.bt-ability-ring'));
        b._label = label; b._lbl = lbl; b._last = '';
        b._pin = h('div.bt-ability-pin', { 'aria-hidden': 'true' }, e.emoji || '✨');
        els.abilityDock.append(b); els.abilities.append(b._pin); abilityBtns.set(e.id, b);
      }
      const p = renderer.fieldToLocal(e.x, e.y);
      b._pin.style.transform = `translate(${p.x}px, ${p.y - renderer.scale * (e.air ? 3.2 : 2.6)}px) translate(-50%, -100%)`;
      const ready = e.active.cd <= 0.05;
      b.classList.toggle('ready', ready);
      b._pin.classList.toggle('ready', ready);
      const txt = ready ? b._label : `⏳ ${Math.ceil(e.active.cd)} s`;
      if (txt !== b._last) { b._last = txt; b._lbl.textContent = txt; }
      const pct = Math.max(0, Math.min(1, 1 - e.active.cd / (e.active.def.cooldown || 15)));
      b.style.setProperty('--p', pct.toFixed(3));
    }
    for (const [id, b] of abilityBtns) if (!seen.has(id)) { b._pin?.remove(); b.remove(); abilityBtns.delete(id); }
  }

  // ---------- Actualización por frame ----------
  let lastTimer = ''; let lastCrowns = [-1, -1];
  function update(dt) {
    if (emoteCd > 0) {
      emoteCd = Math.max(0, emoteCd - dt);
      emoteBtn.classList.toggle('cooling', emoteCd > 0);
      emoteBtn.style.setProperty('--cd', (emoteCd / EMOTE_COOLDOWN).toFixed(3));
    }
    placeSpeech();
    const p = st.players[0];
    renderHand();
    if (duo) {
      const ms = mateSeat();
      if (ms && ms.active !== false) {
        const mw = Math.round((ms.elixir / maxE) * 100);
        if (mw !== lastMateW) { lastMateW = mw; els.duoFill.style.width = `${mw}%`; }
        const mn = Math.floor(ms.elixir + 1e-6);
        if (mn !== lastMateN) { lastMateN = mn; els.duoNum.textContent = String(mn); }
      }
    }
    // Energía
    const w = Math.round((p.elixir / maxE) * 1000) / 10;
    if (w !== lastElixirW) { lastElixirW = w; els.energyFill.style.setProperty('--e', `${w}%`); }
    const ei = Math.floor(p.elixir + 1e-6);
    if (ei !== lastElixirInt) { lastElixirInt = ei; els.energyNum.textContent = String(ei); els.energyNum.classList.remove('bump'); void els.energyNum.offsetWidth; els.energyNum.classList.add('bump'); }
    els.energy.classList.toggle('double', !!(st.doubleElixir || st.overtime));
    // Cartas asequibles
    const gateReady = callbacks.mathGateReady?.() ?? false;
    slots.forEach((s) => {
      if (!s.card) return;
      const d = defOf(s.id); const cost = d?.cost ?? 3;
      const ok = p.elixir + 1e-6 >= cost;
      s.card.classList.toggle('disabled', !ok);
      const fill = s.card.querySelector('.bt-card-fill');
      if (fill) fill.style.height = ok ? '0%' : `${Math.round((1 - p.elixir / cost) * 100)}%`;
      const m = s.card.querySelector('.bt-card-math');
      if (m) m.classList.toggle('ready', gateReady);
    });
    // Reloj
    let t;
    if (tdBoard) {
      if (tdBoard.update(st).tick) play('tick');
    } else if (isSurvival) {
      t = String(st.modeData.wave || 0);
      const nw = st.modeData.queue?.length ? '¡Ya!' : `${Math.max(0, Math.ceil(st.modeData.nextWaveIn || 0))} s`;
      if (els.waveNext.textContent !== nw) els.waveNext.textContent = nw;
    } else t = st.overtime ? fmtTime(st.overtimeLeft) : fmtTime(st.timeLeft);
    if (!tdBoard && t !== lastTimer) {
      lastTimer = t; els.timerValue.textContent = t;
      els.timer.classList.toggle('overtime', !!st.overtime);
      els.timer.classList.toggle('hurry', !isSurvival && !st.overtime && st.timeLeft <= 10);
      if (st.overtime) els.timerLabel.textContent = 'Tiempo extra';
      if (!isSurvival && !st.overtime && st.timeLeft <= 10 && st.timeLeft > 0) play('tick');
    }
    // Coronas
    for (const side of [0, 1]) {
      const c = st.players[side].crowns;
      if (c !== lastCrowns[side] && els.crowns[side]) {
        lastCrowns[side] = c;
        [...els.crowns[side].children].forEach((el, k) => el.classList.toggle('on', k < c));
      }
    }
    // Jefe
    const b = st.boss;
    if (b && b.alive && b.def && b.def !== bossBarDef && (b.def.id !== bossBarDef?.id)) buildBossBar(b.def);
    if (els.bossBar) {
      if (b && b.alive) {
        if (els.bossBar.style.display) { els.bossBar.style.display = ''; els.top.classList.add('has-boss'); }
        els.bossFill.style.width = `${Math.max(0, (b.hp / b.maxHp) * 100)}%`;
        const txt = `${Math.ceil(b.hp)} / ${b.maxHp}`;
        if (els.bossText.textContent !== txt) els.bossText.textContent = txt;
        els.bossBar.classList.toggle('shielded', !!b.shieldPct);
        const ctl = st.bossCtl;
        const ph = ctl && ctl.phases.length > 1 ? `Fase ${ctl.phaseIndex + 1}/${ctl.phases.length}` : '';
        if (els.bossPhase.textContent !== ph) els.bossPhase.textContent = ph;
      } else if (!isBoss) { els.bossBar.style.display = 'none'; els.top.classList.remove('has-boss'); }
      else { els.bossFill.style.width = '0%'; els.bossText.textContent = '0'; }
    }
    const shieldOn = !!(st.bossCtl?.shield?.active && st.boss?.alive);
    els.shieldBtn.style.display = shieldOn && !callbacks.shieldBusy?.() ? '' : 'none';
    updateAbilities();
  }

  function destroy() {
    for (const off of offPortal) { try { if (typeof off === 'function') off(); } catch { /* nada */ } }
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('pointerdown', onOutside, true);
    if (onFsChange) document.removeEventListener('fullscreenchange', onFsChange);
    try { offTd?.(); } catch { /* nada */ }
    try { offDuo?.(); } catch { /* nada */ }
    clearTimeout(cueTimer);
    root.classList.remove('bt-td-hide-math', 'bt-td-hide-abilities');
    ghost.remove();
    clearTimeout(bannerTimer); clearTimeout(speechTimer);
    try { offSounds2(); offEndAmb?.(); ctx.audio?.stopAmbience?.(); } catch { /* nada */ }
  }

  // Touchdown: letreros de anotación, saque, «¡Ya!» y muerte súbita (la pantalla solo pone sonidos, público y avisos al bus).
  const offTd = isTouchdown ? attachTouchdownEvents(engine, { bigBanner, cue, flip: (side) => tdBoard?.flip(side) }, { config, play: () => {} }) : null;
  if (tdFlags.hideMath) root.classList.add('bt-td-hide-math');
  if (tdFlags.hideAbilities) root.classList.add('bt-td-hide-abilities');

  return {
    update, banner, bigBanner, speech, countdown, showEnd, crownFly, destroy, versus, showEmote, mateCard, toggleWheel, cue,
    get tdScoreboard() { return tdBoard; },
    get emoteCooldown() { return emoteCd; },
    setLocked(v) { locked = v; root.classList.toggle('bt-locked', v); if (v) { select(null); } },
    deselect: () => select(null),
    flashCard(slot) { const s = slots[slot]; if (s) { s.el.classList.remove('played'); void s.el.offsetWidth; s.el.classList.add('played'); } },
    notEnough,
    els,
  };
}

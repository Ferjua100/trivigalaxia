// 3.0 Touchdown Royale: piezas del HUD del combate (TOUCHDOWN_SPEC.md §8.3).
// battleHUD.js las usa SOLO cuando config.handlerId === 'touchdown'; el HUD clásico no cambia.
//   - Marcador (arriba, a todo el ancho): avatar + nombre + tanteo del jugador (azul) · reloj (mm:ss, «Muerte súbita» en la
//     prórroga, latido con menos de 10 s) + puntos de las anotaciones · tanteo + nombre + avatar del rival (rojo).
//   - Animación «flip» del tanteo cuando cambia modeData.score.
//   - Avisos en vivo (eventos del modo): touchdown → «¡TOUCHDOWN DE <nombre>!» (bigBanner, nombre escapado);
//     kickoff → «¡Listos!»; roundStart → «¡Ya!»; overtime → «¡Muerte súbita!» + «¡El próximo touchdown gana!».
//   - Sin matemáticas en el combate (rules.mathGate === false) ni botones de poder (rules.activeAbilities === 'auto').
// Las funciones puras (sin DOM) se exportan para las pruebas.

export const TD_STR = Object.freeze({
  time: 'Tiempo',
  suddenDeath: 'Muerte súbita',
  ready: '¡Listos!',
  go: '¡Ya!',
  overtimeTitle: '¡Muerte súbita!',
  overtimeSub: '¡El próximo touchdown gana!',
  you: 'Tú',
  rival: 'Rival',
  ai: '🤖 IA',
});

export const TD_HURRY_SEC = 10;
export const TD_MAX_DOTS = 7;

/** Escapa texto para meterlo en HTML (los nombres los escribe el jugador). */
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export const fmtClock = (t) => {
  const s = Math.max(0, Math.ceil(Number.isFinite(t) ? t : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** ¿Es un combate de Touchdown? */
export const isTouchdownConfig = (config) => config?.handlerId === 'touchdown';

/**
 * Qué partes del HUD clásico se esconden. Solo cuando las reglas lo dicen EXPLÍCITAMENTE (el clásico no tiene estas
 * claves, así que nunca se esconde nada en él). `rules` son las reglas efectivas del motor (state.rules).
 */
export function hudFlags(config = {}, rules = {}) {
  const pick = (k) => rules?.[k] ?? config?.rules?.[k] ?? config?.mode?.rules?.[k];
  return {
    touchdown: isTouchdownConfig(config),
    hideMath: pick('mathGate') === false,
    hideAbilities: pick('activeAbilities') === 'auto',
  };
}

/** Nombre que se muestra (el rival sin el sufijo « (IA)»: ya lo dice la etiqueta 🤖 IA). */
export function displayName(name, side) {
  const n = String(name ?? '').trim();
  if (side === 1) return n.replace(/\s*\(IA\)\s*$/, '') || TD_STR.rival;
  return n || TD_STR.you;
}

/** Nombre de quien anota para el letrero: el del perfil (bando 0) o el del rival (bando 1). */
export function scorerName(config = {}, side, fallback = null) {
  const n = config?.names?.[side] ?? fallback;
  return String(n ?? '').trim() || (side === 1 ? TD_STR.rival : TD_STR.you);
}

/** HTML del letrero de touchdown (nombre escapado). */
export function touchdownBannerHtml(name) {
  // Dos líneas que nunca parten una palabra: «¡TOUCHDOWN» grande y «DE <nombre>!» debajo (el texto sigue siendo
  // «¡TOUCHDOWN DE <nombre>!»).
  return `<span class="bt-td-word">¡TOUCHDOWN</span> <span class="bt-td-by">DE ${escapeHtml(name)}!</span>`;
}
export const touchdownBannerClass = (side) => `bt-td bt-td-${side === 1 ? 1 : 0}`;

/** HTML del letrero de muerte súbita. */
export function overtimeBannerHtml() {
  return `${TD_STR.overtimeTitle}<small>${TD_STR.overtimeSub}</small>`;
}

/** Tanteo [a, b] seguro (números enteros ≥ 0). */
export function scoreOf(state) {
  const s = state?.modeData?.score;
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  return Array.isArray(s) ? [n(s[0]), n(s[1])] : [0, 0];
}

/** Línea del final: «3 - 1» (texto). */
export function scoreLine(score) {
  const [a, b] = Array.isArray(score) ? score : [0, 0];
  return `${Math.max(0, a | 0)} - ${Math.max(0, b | 0)}`;
}

/** HTML de la línea del final, con los colores de cada bando. */
export function scoreLineHtml(score) {
  const [a, b] = Array.isArray(score) ? score : [0, 0];
  return `<span class="bt-td-end-score"><b class="bt-td-end-0">${Math.max(0, a | 0)}</b> - <b class="bt-td-end-1">${Math.max(0, b | 0)}</b></span>`;
}

/** Estado del reloj: texto, etiqueta, prórroga y latido (< 10 s, también en la muerte súbita). */
export function timerState(state) {
  const ot = !!state?.overtime;
  const left = ot ? Number(state?.overtimeLeft) : Number(state?.timeLeft);
  const l = Number.isFinite(left) ? left : 0;
  return {
    text: fmtClock(l),
    label: ot ? TD_STR.suddenDeath : TD_STR.time,
    overtime: ot,
    hurry: l <= TD_HURRY_SEC && l > 0 && !state?.ended,
  };
}

/** Puntos del marcador: un punto por touchdown, del color de quien anotó (los últimos TD_MAX_DOTS). */
export function roundDots(state, max = TD_MAX_DOTS) {
  const list = Array.isArray(state?.modeData?.touchdowns) ? state.modeData.touchdowns : [];
  return list.slice(-max).map((t) => (t?.side === 1 ? 1 : 0));
}

/** Avatar del jugador: el equipado (imagen + emoji de respaldo). */
export function playerAvatar(ctx, content, cosmetics = {}) {
  try {
    const def = cosmetics.avatar || ctx?.cosmetics?.equippedDef?.('avatar') || content?.cosmeticsById?.[ctx?.store?.get?.()?.profile?.avatar];
    if (def) return { src: def.image || def.art?.[0]?.path || null, emoji: def.emoji || '🧒', color: def.data?.color || '#3a8dff' };
  } catch { /* sin perfil */ }
  return { src: null, emoji: '🧒', color: '#3a8dff' };
}

/** Avatar del rival IA: retrato si lo hay; si no, el emoji de los rivales de Touchdown. */
export function rivalAvatar(config = {}, content = null) {
  // Online: el avatar que eligió el compañero de clase.
  if (config.onlineRival) return { src: config.onlineRival.avatarSrc || null, emoji: config.onlineRival.avatarEmoji || '👥', color: '#c62828' };
  return {
    src: config.opponentPortrait || null,
    emoji: config.opponentEmoji || content?.touchdown?.rivals?.avatarEmoji || '🏈',
    color: '#c62828',
  };
}

// ------------------------------------------------------------------------------------------------ estilos
export const TD_HUD_CSS = `
.bt-top.bt-td-top { padding: 4px 8px; min-height: 60px; border-bottom-color: rgba(255,255,255,.35); }
.bt-td-board { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; }
.bt-td-team { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 3px 6px; border-radius: 14px; }
.bt-td-team-0 { background: linear-gradient(90deg, rgba(58,141,255,.55), rgba(58,141,255,.12)); border: 2px solid rgba(58,141,255,.75); }
.bt-td-team-1 { flex-direction: row-reverse; background: linear-gradient(270deg, rgba(255,77,94,.55), rgba(255,77,94,.12)); border: 2px solid rgba(255,77,94,.75); }
.bt-td-avatar { width: 40px; height: 40px; flex: none; border-radius: 12px; display: grid; place-items: center; font-size: 24px; overflow: hidden;
  border: 2px solid rgba(255,255,255,.5); box-shadow: var(--shadow-s); }
.bt-td-avatar img { width: 100%; height: 100%; object-fit: cover; }
.bt-td-avatar > .img-fallback-wrap { width: 100%; height: 100%; font-size: 12px; }
.bt-td-avatar .img-fallback span { font-size: 22px; }
.bt-td-team-0 .bt-td-avatar { background: linear-gradient(135deg, #3a8dff, #1f4fb0); }
.bt-td-team-1 .bt-td-avatar { background: linear-gradient(135deg, #ff4d5e, #a3162a); }
.bt-td-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.bt-td-team-1 .bt-td-who { align-items: flex-end; text-align: right; }
.bt-td-name { font-family: var(--font-display); font-size: 15px; line-height: 1.05; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.bt-td-team-0 .bt-td-name { color: #d6e7ff; } .bt-td-team-1 .bt-td-name { color: #ffd0d5; }
.bt-td-sub { font-size: 11px; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.bt-td-score { flex: none; min-width: 34px; text-align: center; font-family: var(--font-display); font-size: 34px; line-height: 1; color: #fff;
  text-shadow: 0 3px 0 rgba(0,0,0,.45); perspective: 200px; }
.bt-td-score.flip { animation: bt-td-flip .7s cubic-bezier(.3,1.4,.5,1); }
.bt-td-team.scored { animation: bt-td-glow 1.2s ease-out; }
@keyframes bt-td-flip { 0% { transform: rotateX(90deg) scale(1.6); color: var(--gold); } 60% { transform: rotateX(-15deg) scale(1.25); color: var(--gold); } 100% { transform: none; } }
@keyframes bt-td-glow { 0% { box-shadow: 0 0 0 0 rgba(255,214,64,.95); } 100% { box-shadow: 0 0 0 14px rgba(255,214,64,0); } }
.bt-td-mid { flex: none; display: flex; flex-direction: column; align-items: center; gap: 3px; }
.bt-td-mid .bt-timer { min-width: 74px; }
.bt-td-mid .bt-timer.hurry .bt-timer-value { color: #ff6b6b; animation: bt-beat .5s infinite; }
.bt-td-dots { display: flex; gap: 3px; min-height: 8px; }
.bt-td-dot { width: 8px; height: 8px; border-radius: 50%; border: 1px solid rgba(255,255,255,.7); }
.bt-td-dot-0 { background: #3a8dff; } .bt-td-dot-1 { background: #ff4d5e; }
/* El letrero vive en la capa del campo (puede medir solo 260 px en horizontal): su tamaño sale del ancho del campo (cqw). */
.td-battle .bt-overlay { container-type: inline-size; }
.bt-big-banner.bt-td { color: var(--gold); font-size: clamp(22px, 12.5cqw, 56px); padding: 0 6px; top: 30%; line-height: 1.02;
  word-break: normal; overflow-wrap: normal; hyphens: none; }
.bt-big-banner.bt-td:not(.show):not(.hide) { transform: scale(1.25); }   /* entrada suave: nunca se sale del campo */
.bt-big-banner.bt-td .bt-td-word { display: block; white-space: nowrap; }
.bt-big-banner.bt-td .bt-td-by { display: block; font-size: .56em; margin-top: .18em; overflow-wrap: break-word;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; padding-bottom: .12em; }
/* Ronda 2: contorno oscuro de 2 px alrededor de cada letra, para leerse también sobre el hielo claro del Estadio Glacial. */
.bt-big-banner.bt-td-0 { color: #8fc2ff; text-shadow: -2px -2px 0 #0d2b66, 2px -2px 0 #0d2b66, -2px 2px 0 #0d2b66, 2px 2px 0 #0d2b66,
  0 -2px 0 #0d2b66, 0 2px 0 #0d2b66, -2px 0 0 #0d2b66, 2px 0 0 #0d2b66, 0 5px 0 #0d2b66, 0 0 28px rgba(13,43,102,.85); }
.bt-big-banner.bt-td-1 { color: #ff9aa5; text-shadow: -2px -2px 0 #5c0b16, 2px -2px 0 #5c0b16, -2px 2px 0 #5c0b16, 2px 2px 0 #5c0b16,
  0 -2px 0 #5c0b16, 0 2px 0 #5c0b16, -2px 0 0 #5c0b16, 2px 0 0 #5c0b16, 0 5px 0 #5c0b16, 0 0 28px rgba(92,11,22,.85); }
.bt-td-end-score { font-size: 1.5em; letter-spacing: 2px; }
.bt-td-end-0 { color: #8fc2ff; font-weight: 400; } .bt-td-end-1 { color: #ff9aa5; font-weight: 400; }
.bt-countdown.bt-td-cue { font-size: clamp(44px, 12vw, 84px); }
.bt-td-hide-math .bt-card-math, .bt-td-hide-abilities .bt-ability-dock, .bt-td-hide-abilities .bt-abilities { display: none !important; }
@media (max-width: 560px) {
  .bt-td-avatar { width: 32px; height: 32px; font-size: 19px; border-radius: 10px; }
  .bt-td-name { font-size: 13px; }
  /* Letra legible para 3.º (≥ 11 px): la línea del rival puede ocupar dos renglones en vez de cortarse. */
  .bt-td-sub { font-size: 11px; line-height: 1.1; white-space: normal; text-overflow: clip; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  .bt-td-score { font-size: 28px; min-width: 24px; }
  .bt-td-team { gap: 4px; padding: 2px 4px; }
  .bt-td-mid .bt-timer { min-width: 56px; padding: 2px 4px 3px; }
  .bt-td-mid .bt-timer.overtime .bt-timer-label { font-size: 11px; letter-spacing: 0; line-height: 1; white-space: normal; max-width: 60px; margin: 0 auto; }   /* «MUERTE / SÚBITA» en dos renglones: no ensancha el reloj */
  /* Ronda 2: en la prórroga el reloj mide lo mismo que en el tiempo normal (no aprieta al panel del rival). */
  .bt-td-mid .bt-timer.overtime { width: 60px; min-width: 60px; max-width: 60px; box-sizing: border-box; }
  .bt-td-name.is-long { font-size: 11.5px; letter-spacing: -.2px; }
}
@media (max-width: 440px) { .bt-td-ia { display: none; } }
@media (max-width: 380px) { .bt-td-sub { display: none; } .bt-td-avatar { display: none; } }
.bt-landscape .bt-td-board { flex-direction: column-reverse; align-items: stretch; gap: 10px; }
.bt-landscape .bt-td-team-1 { flex-direction: row; background: linear-gradient(90deg, rgba(255,77,94,.55), rgba(255,77,94,.12)); }
.bt-landscape .bt-td-team-1 .bt-td-who { align-items: flex-start; text-align: left; }
.bt-landscape .bt-td-mid { align-self: center; }
`;

/** Inserta los estilos del marcador una sola vez. */
export function ensureTouchdownHudStyles(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.head || doc.getElementById('mr-td-hud-css')) return;
  const s = doc.createElement('style');
  s.id = 'mr-td-hud-css';
  s.textContent = TD_HUD_CSS;
  doc.head.append(s);
}

// ------------------------------------------------------------------------------------------------ marcador (DOM)
/**
 * Crea el marcador. `h` e `imgWithFallback` vienen de ui/dom.js (se inyectan para no atar este módulo al DOM en las pruebas).
 * Devuelve { el, timer, timerValue, timerLabel, teams, update(state), flip(side) }.
 */
export function createScoreboard({ h, imgWithFallback, ctx = null, content = null, config = {}, cosmetics = {}, state = null }) {
  ensureTouchdownHudStyles();
  const me = playerAvatar(ctx, content, cosmetics);
  const rv = rivalAvatar(config, content);
  const pic = (a, cls) => h('div.bt-td-avatar', {}, imgWithFallback(a.src, { emoji: a.emoji, color: a.color, className: cls }));
  // «Nv 1» con espacio duro: si la línea no cabe, baja entero (nunca «Nv» / «1»).
  const sub1 = config.onlineRival ? `👥 Compañero · Nv\u00a0${config.onlineLevel || 9}` : [TD_STR.ai, config.difficultyName || null, config.aiLevel ? `Nv\u00a0${config.aiLevel}` : null].filter(Boolean).join(' · ');
  // En móvil estrecho «IA · » se oculta (queda «🤖 Normal · Nv 1»): el robot ya dice que es la IA y así no se corta.
  const sub1Parts = () => {
    const rest = sub1.slice(TD_STR.ai.length);
    if (!sub1.startsWith(TD_STR.ai) || !rest) return sub1;
    const [robot, ...word] = TD_STR.ai.split(' ');
    return [`${robot} `, h('span.bt-td-ia', {}, `${word.join(' ')}${rest.replace(/^ · /, ' · ').slice(0, 3)}`), rest.slice(3)];
  };
  const scoreEls = [h('div.bt-td-score', { 'aria-live': 'polite' }, '0'), h('div.bt-td-score', { 'aria-live': 'polite' }, '0')];
  const team = (side) => h(`div.bt-td-team.bt-td-team-${side}`, { dataset: { side: String(side) } },
    pic(side === 0 ? me : rv, side === 0 ? 'bt-td-pic-me' : 'bt-td-pic-rival'),
    h('div.bt-td-who', {},
      h(`div.bt-td-name${displayName(config.names?.[side], side).length > 10 ? '.is-long' : ''}`, { title: String(config.names?.[side] ?? '') }, displayName(config.names?.[side], side)),
      h('div.bt-td-sub', {}, side === 0 ? (Number.isFinite(config.tdTrophies) ? `🏆 ${config.tdTrophies}` : '🏈 Touchdown') : sub1Parts())),
    scoreEls[side]);
  const teams = [team(0), team(1)];
  const timerValue = h('div.bt-timer-value', {}, fmtClock(state?.timeLeft));
  const timerLabel = h('div.bt-timer-label', {}, TD_STR.time);
  const timer = h('div.bt-timer.bt-td-timer', {}, timerLabel, timerValue);
  const dots = h('div.bt-td-dots', { 'aria-hidden': 'true' });
  const el = h('div.bt-td-board', {}, teams[0], h('div.bt-td-mid', {}, timer, dots), teams[1]);

  let last = [0, 0]; let lastT = ''; let lastLabel = TD_STR.time; let lastDots = '';
  function flip(side) {
    const s = scoreEls[side]; const t = teams[side];
    if (!s) return;
    s.classList.remove('flip'); t.classList.remove('scored');
    void s.offsetWidth;
    s.classList.add('flip'); t.classList.add('scored');
  }
  /** Devuelve { tick: true } cuando el segundo cambia en la cuenta final (para el «tic»). */
  function update(st) {
    const sc = scoreOf(st);
    for (const side of [0, 1]) {
      if (sc[side] !== last[side]) {
        scoreEls[side].textContent = String(sc[side]);
        if (sc[side] > last[side]) flip(side);
        last[side] = sc[side];
      }
    }
    const ts = timerState(st);
    let tick = false;
    if (ts.text !== lastT) {
      lastT = ts.text; timerValue.textContent = ts.text;
      tick = ts.hurry;
    }
    if (ts.label !== lastLabel) { lastLabel = ts.label; timerLabel.textContent = ts.label; }
    timer.classList.toggle('overtime', ts.overtime);
    timer.classList.toggle('hurry', ts.hurry);
    const d = roundDots(st);
    const key = d.join('');
    if (key !== lastDots) {
      lastDots = key;
      dots.textContent = '';
      for (const s of d) dots.append(h(`i.bt-td-dot.bt-td-dot-${s}`));
    }
    return { tick };
  }
  update(state);
  return { el, timer, timerValue, timerLabel, teams, scoreEls, update, flip, get score() { return [...last]; } };
}

// ------------------------------------------------------------------------------------------------ avisos en vivo
/**
 * Conecta los eventos del modo con los avisos del HUD. `hud` = { bigBanner, cue(text, go), flip(side) }.
 * Devuelve la función para desconectar.
 */
export function attachTouchdownEvents(engine, hud, { config = {}, play = () => {} } = {}) {
  if (!engine?.on) return () => {};
  const offs = [
    engine.on('touchdown', (e) => {
      const side = e?.side === 1 ? 1 : 0;
      hud.flip?.(side);
      hud.bigBanner?.(touchdownBannerHtml(scorerName(config, side, e?.name)), touchdownBannerClass(side), 2300);
    }),
    engine.on('kickoff', () => { hud.cue?.(TD_STR.ready, false); }),
    engine.on('roundStart', () => { hud.cue?.(TD_STR.go, true); play('whoosh'); }),
    engine.on('overtime', () => { hud.bigBanner?.(overtimeBannerHtml(), 'bt-overtime', 2400); }),
  ];
  return () => { for (const off of offs) { try { if (typeof off === 'function') off(); } catch { /* nada */ } } };
}

// Pantalla «Tropa de torre»: elige quién defiende tus dos torres laterales (como en Clash Royale, con personajes
// originales) y mejórala con oro. El nivel de la tropa elegida es el nivel de tus 3 torres.
// Se llega desde Mazos, desde el Inicio (tarjeta de torres) y desde el Perfil.
import { h, clear, imgWithFallback } from '../dom.js';
import { sfx, burst, sparkles, isReduced } from '../components/shell.js';

const fmtNum = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 1 });
const fmtSec = (n) => `${Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })} s`;

/** Filas de estadísticas de una tropa (para la ficha). a = ahora, b = siguiente nivel (o null), c = tropa en uso (o null). */
export function troopStatRows(a, b = null, c = null) {
  const rows = [
    { key: 'hp', icon: '❤️', label: 'Vida de cada torre', v: a.hp, nv: b?.hp, cv: c?.hp, fmt: fmtNum },
    { key: 'damage', icon: '⚔️', label: a.targetsCount > 1 ? (a.secondaryDamage && a.secondaryDamage !== a.damage ? `Daño (y ${fmtNum(a.secondaryDamage)} al 2.º enemigo)` : `Daño (a ${a.targetsCount} enemigos)`) : 'Daño por golpe', v: a.damage, nv: b?.damage, cv: c?.damage, fmt: fmtNum },
    { key: 'hitSpeed', icon: '⏱️', label: 'Velocidad de ataque', v: a.hitSpeed, cv: c?.hitSpeed, fmt: fmtSec, lowerIsBetter: true },
    { key: 'range', icon: '🎯', label: 'Alcance', v: a.range, cv: c?.range, fmt: (n) => `${fmtNum(n)} casillas` },
    { key: 'targets', icon: a.air ? '🕊️' : '🦶', label: 'Ataca a', text: targetsText(a), ctext: c ? targetsText(c) : null },
  ];
  return rows;
}

/** Texto de comparación sin ambigüedad: «▲ Más vida que Arquera Vigía (1400)» (la flecha habla de ESTA tropa). */
export function cmpText(r, better, worse, otherName) {
  const other = r.text != null ? r.ctext : r.fmt(r.cv);
  if (r.text != null) return r.text === r.ctext ? `= Igual que ${otherName}` : `${otherName} ataca a: ${other}`;
  const words = {
    hp: ['Más vida que', 'Menos vida que'], damage: ['Más daño que', 'Menos daño que'],
    hitSpeed: ['Más rápida que', 'Más lenta que'], range: ['Más alcance que', 'Menos alcance que'],
  }[r.key] || ['Más que', 'Menos que'];
  if (better) return `▲ ${words[0]} ${otherName} (${other})`;
  if (worse) return `▼ ${words[1]} ${otherName} (${other})`;
  return `= Igual que ${otherName} (${other})`;
}

/** «Tierra y aire» / «Tierra (y aire flojito)» / «Solo tierra». */
export function targetsText(x) {
  if (!x?.air) return 'Solo tierra';
  return x.weakAir ? 'Tierra (y aire flojito)' : 'Tierra y aire';
}

let st = null; // { ctx, root, focus, offs }

function troopPortrait(t, cls = 'tt-portrait') {
  return imgWithFallback(t.art, { emoji: t.emoji || '🏹', color: t.color || '#43a047', className: cls, alt: t.name });
}

function render() {
  if (!st) return;
  const { ctx, root } = st;
  const tt = ctx.towerTroops;
  const scroll = root.scrollTop;
  clear(root);
  const sel = tt.selected();
  const focusId = tt.def(st.focus) ? st.focus : sel;
  const focus = tt.def(focusId);
  const selDef = tt.def(sel);
  const towerLevel = tt.towerLevel();

  // Cabecera: tus torres ahora mismo.
  const hero = h('section.panel.tt-hero', { style: { '--tc': selDef?.color || '#43a047' } },
    h('div.tt-hero-art', {}, troopPortrait(selDef || {}, 'tt-hero-img'), h('span.tt-hero-lvl', {}, `Nv ${towerLevel}`)),
    h('div.tt-hero-text', {},
      h('div.tt-hero-kicker', {}, 'Defiende tus torres'),
      h('h2.tt-hero-name', {}, selDef?.name || '—'),
      h('div.tt-hero-towers', {}, h('span', {}, '🏰'), h('b', {}, `Tus torres: nivel ${towerLevel}`)),
      h('p.tt-hero-help', {}, 'Su nivel es el de tus 3 torres. ¡Mejórala con monedas para que tus torres sean más fuertes!')),
    heroAction(sel));
  if (!isReduced(ctx)) sparkles(hero, 4);

  // Las 5 tropas
  const grid = h('div.tt-grid', {}, tt.list().map((t, i) => {
    const owned = tt.isOwned(t.id);
    const isSel = t.id === sel;
    const arena = tt.unlockArena(t.id);
    return h(`button.tt-card${isSel ? '.is-selected' : ''}${t.id === focusId ? '.is-focus' : ''}${owned ? '' : '.is-locked'}`, {
      dataset: { troop: t.id }, style: { '--tc': t.color || '#43a047', animationDelay: `${i * 50}ms` },
      'aria-label': `${t.name}${owned ? `, nivel ${tt.level(t.id)}` : ', bloqueada'}`,
      onclick: () => { sfx(ctx, 'tap'); st.focus = t.id; render(); st.root.querySelector('.tt-detail')?.scrollIntoView?.({ block: 'nearest', behavior: isReduced(ctx) ? 'auto' : 'smooth' }); },
    },
    troopPortrait(t, 'tt-card-img'),
    owned ? h('span.tt-card-lvl', {}, `Nv ${tt.level(t.id)}`) : h('span.tt-card-lock', {}, '🔒'),
    isSel ? h('span.tt-card-sel', {}, '✅ En tus torres') : null,
    owned && !isSel && st.fresh?.has(t.id) ? h('span.tt-card-new', {}, '✨ ¡Nueva!') : null,
    h('span.tt-card-name', {}, t.name),
    owned ? h('span.tt-card-role', {}, t.roleLabel || '') : h('span.tt-card-unlock', {}, `Se desbloquea en Arena ${arena?.order || '?'}`));
  }));

  root.appendChild(h('div.eco-page.tt-page', {},
    h('div.eco-head', {}, h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🏰'), 'Tropa de torre'),
      h('button.btn.btn-small.btn-blue.tt-to-decks', { 'aria-label': 'Volver a tus mazos', onclick: () => { sfx(ctx, 'click'); ctx.router.go('cards', { tab: 'decks' }); } }, '← Mazos')),
    hero,
    h('section.panel.tt-list', {}, h('div.panel-header', {}, h('span.panel-icon', {}, '🛡️'), h('h3', {}, 'Elige tu tropa')), grid),
    focus ? detail(focus) : null));
  root.scrollTop = scroll;
}

/** Acción principal de la tropa en uso dentro de la cabecera (visible sin bajar, también en una tablet). */
function heroAction(id) {
  const { ctx } = st;
  const chk = ctx.towerTroops.canUpgrade(id);
  if (chk.reason === 'locked') return null;
  if (chk.reason === 'max') return h('div.tt-hero-action', {}, h('div.tt-max', {}, '⭐ ¡Nivel máximo!'));
  if (chk.reason === 'cap') return h('div.tt-hero-action', {}, h('button.btn.tt-upgrade.tt-hero-upgrade.is-capped', { 'aria-disabled': 'true', onclick: () => upgradeTroop(id) },
    `🔒 Nivel de jugador ${chk.nextCapAt || '?'}`), h('small.tt-hero-action-note', {}, `Nivel ${chk.cap}: tope por ahora`));
  return h('div.tt-hero-action', {}, h('button.btn.btn-primary.tt-upgrade.tt-hero-upgrade', { onclick: () => upgradeTroop(id) },
    h('span', {}, `Mejorar (${fmtNum(chk.cost)} monedas)`), h('span.tt-upgrade-coin', {}, '💰')),
  h('small.tt-hero-action-note', {}, `Torres → nivel ${ctx.towerTroops.towerLevel() + 1}`));
}

/** «En Subida de trofeos tus rivales tendrán torres de nivel X (a Y).» */
function rivalNote(tt, lvl) {
  let r = null;
  try { r = tt.rivalTowerRange?.(lvl) || null; } catch { r = null; }
  if (!r) return '';
  return r[0] === r[1] ? `En Subida de trofeos tus rivales tendrán torres de nivel ${r[0]}.` : `En Subida de trofeos tus rivales tendrán torres de nivel ${r[0]} a ${r[1]}.`;
}

function detail(t) {
  const { ctx } = st;
  const tt = ctx.towerTroops;
  const owned = tt.isOwned(t.id);
  const sel = tt.selected();
  const isSel = t.id === sel;
  const lvl = Math.max(1, tt.level(t.id));
  const now = tt.stats(t.id, lvl);
  const chk = tt.canUpgrade(t.id);
  const next = owned && chk.reason !== 'max' ? tt.stats(t.id, lvl + 1) : null;
  // Comparación con la tropa en uso AL MISMO NIVEL (así se ve la diferencia de tipo, no la de nivel).
  const cmp = !isSel && owned ? tt.stats(sel, lvl) : null;
  const selName = tt.def(sel)?.name || '';
  const rows = troopStatRows(now, next, cmp);
  const arena = tt.unlockArena(t.id);

  const statEls = rows.map((r) => {
    let delta = null;
    if (r.nv != null && r.nv !== r.v) delta = h('span.tt-stat-next', {}, `→ ${r.fmt(r.nv)}`);
    let compare = null;
    if (cmp && (r.cv != null || r.ctext)) {
      const better = r.text != null ? null : (r.lowerIsBetter ? r.v < r.cv : r.v > r.cv);
      const worse = r.text != null ? null : (r.lowerIsBetter ? r.v > r.cv : r.v < r.cv);
      const txt = cmpText(r, better, worse, selName);
      compare = h(`span.tt-stat-cmp${better ? '.is-better' : worse ? '.is-worse' : ''}`, { title: txt }, txt);
    }
    return h(`div.tt-stat`, { dataset: { stat: r.key } }, h('span.tt-stat-icon', {}, r.icon), h('span.tt-stat-label', {}, r.label),
      h('span.tt-stat-vals', {}, h('b.tt-stat-val', {}, r.text != null ? r.text : r.fmt(r.v)), delta), compare);
  });

  // Botones: usar / mejorar (o por qué no se puede).
  const actions = [];
  if (!owned) {
    actions.push(h('div.tt-locked-note', {}, `🔒 Se desbloquea al llegar a la Arena ${arena?.order || '?'}${arena ? `: ${arena.name}` : ''}.`),
      h('button.btn.btn-blue.tt-see-arenas', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('arenas'); } }, '🏟️ Ver arenas'));
  } else {
    if (isSel) actions.push(h('div.tt-using', {}, '✅ Defendiendo tus torres'));
    else actions.push(h('button.btn.btn-green.tt-use', { onclick: () => useTroop(t.id) }, `Usar (torres nivel ${lvl})`));
    if (chk.reason === 'max') actions.push(h('div.tt-max', {}, '⭐ ¡Nivel máximo!'));
    else if (chk.reason === 'cap') {
      // En el tope: botón claramente bloqueado (no parece que se pueda pulsar) y la explicación al lado.
      actions.push(h('button.btn.tt-upgrade.is-capped', { 'aria-disabled': 'true', onclick: () => upgradeTroop(t.id) },
        `🔒 Nivel de jugador ${chk.nextCapAt || '?'}`));
      actions.push(h('div.tt-cap-note', {}, `🔝 Nivel ${chk.cap} es el tope por ahora. Llega a nivel de jugador ${chk.nextCapAt || '?'} para seguir mejorándola (${fmtNum(chk.cost)} monedas).`));
    } else actions.push(h('button.btn.btn-primary.tt-upgrade', { onclick: () => upgradeTroop(t.id) },
      h('span', {}, `Mejorar (${fmtNum(chk.cost)} monedas)`), h('span.tt-upgrade-coin', {}, '💰')));
  }

  return h(`section.panel.tt-detail${owned ? '' : '.is-locked'}`, { dataset: { troop: t.id }, style: { '--tc': t.color || '#43a047' } },
    h('div.tt-detail-top', {},
      h('div.tt-detail-art', {}, troopPortrait(t, 'tt-detail-img')),
      h('div.tt-detail-head', {},
        h('h2.tt-detail-name', {}, t.name),
        h('div.tt-detail-tags', {}, h('span.tt-tag', {}, t.roleLabel || ''), owned ? h('span.tt-tag.is-level', {}, `Nivel ${lvl}`) : h('span.tt-tag.is-lock', {}, '🔒 Bloqueada')),
        h('p.tt-detail-desc', {}, t.description || ''),
        t.special ? h('div.tt-special', {}, h('b', {}, `✨ ${t.special.label}: `), h('span', {}, t.special.text)) : null)),
    h('div.tt-stats', {}, statEls),
    next && owned ? h('div.tt-next-hint', {}, `Verde = cómo quedará en el nivel ${lvl + 1}.`) : null,
    cmp ? h('div.tt-next-hint.tt-cmp-hint', {}, `Comparada con ${selName} (la que usas) si las dos fueran nivel ${lvl}.`) : null,
    !isSel && owned && lvl < tt.towerLevel() ? h('div.tt-warn', {}, `⚠️ Si la usas, tus torres bajarán del nivel ${tt.towerLevel()} al ${lvl}. ${rivalNote(tt, lvl)}`) : null,
    h('div.tt-actions', {}, actions));
}

async function useTroop(id) {
  const { ctx } = st;
  const tt = ctx.towerTroops;
  const t = tt.def(id); const from = tt.towerLevel(); const to = Math.max(1, tt.level(id));
  if (to < from) {
    sfx(ctx, 'click');
    const ok = await ctx.ui.modal.confirm('¿Cambiar de tropa?', `<b>${t.name}</b> es nivel ${to}. Si la usas, tus torres bajarán del <b>nivel ${from}</b> al <b>nivel ${to}</b>. ${rivalNote(tt, to)} Puedes volver a cambiar cuando quieras.`, { okLabel: 'Usarla', cancelLabel: 'Mejor no' });
    if (!ok || !st) return;
  }
  if (!tt.select(id)) { sfx(ctx, 'error'); return; }
  sfx(ctx, 'unlock');
  ctx.ui.toast.show(to === from ? `¡${t.name} defiende tus torres!` : `¡${t.name} defiende tus torres! 🏰 Ahora son nivel ${to}.`, { icon: t.emoji || '🏰', type: 'success' });
  render();
}

async function upgradeTroop(id) {
  const { ctx } = st;
  const tt = ctx.towerTroops;
  const t = tt.def(id);
  const chk = tt.canUpgrade(id);
  if (chk.reason === 'cap') {
    sfx(ctx, 'error');
    ctx.ui.toast.show(`Llega a nivel de jugador ${chk.nextCapAt || '?'} para subirla más. ¡Juega y gana experiencia!`, { icon: '🔝', type: 'warn', duration: 3600 });
    return;
  }
  if (chk.reason === 'gold') { noGold(chk); return; }
  if (!chk.ok) { sfx(ctx, 'error'); return; }
  sfx(ctx, 'click');
  const lvl = tt.level(id);
  const isSel = id === tt.selected();
  const ok = await ctx.ui.modal.confirm(`¿Mejorar ${t.name}?`, `Subirá del nivel ${lvl} al <b>nivel ${lvl + 1}</b> por <b>${fmtNum(chk.cost)} monedas 💰</b>.${isSel ? ' ¡Tus 3 torres subirán de nivel!' : ''}`, { okLabel: `Mejorar (${fmtNum(chk.cost)} 💰)`, cancelLabel: 'Ahora no' });
  if (!ok || !st) return;
  const r = tt.upgrade(id);
  if (!r.ok) { if (r.reason === 'gold') noGold(tt.canUpgrade(id)); else sfx(ctx, 'error'); return; }
  sfx(ctx, 'levelUp');
  render();
  const card = st.root.querySelector(`.tt-card[data-troop="${id}"]`);
  if (card && !isReduced(ctx)) burst(card, { count: 22 });
  if (r.towers) celebrateTowers(ctx, t, r.level);
  else ctx.ui.toast.show(`¡${t.name} ha subido a nivel ${r.level}! Úsala para que tus torres sean nivel ${r.level}.`, { icon: t.emoji || '⬆️', type: 'reward', duration: 3400 });
}

/** «¡Tus torres han subido al nivel N!» */
export function celebrateTowers(ctx, t, level) {
  const hero = h('div.celebrate-hero.tt-celebrate', {}, h('div.celebrate-rays'), h('div.tt-celebrate-castle', {}, '🏰', h('span.tt-celebrate-lvl', {}, String(level))));
  if (!isReduced(ctx)) sparkles(hero, 8);
  const body = h('div.celebrate', {}, hero,
    h('h2.celebrate-title', {}, `¡Tus torres han subido al nivel ${level}!`),
    h('p.celebrate-text', {}, `${t?.emoji || '🏹'} ${t?.name || 'Tu tropa'} es más fuerte: tus 3 torres tienen más vida y hacen más daño.`));
  ctx.ui.modal.open({ content: body, className: 'celebrate-modal.tt-celebrate-modal', actions: [{ label: '¡Genial!', primary: true }] });
  if (!isReduced(ctx)) requestAnimationFrame(() => burst(hero, { count: 26 }));
}

function noGold(chk) {
  const { ctx } = st;
  sfx(ctx, 'error');
  ctx.ui.modal.open({ title: '¡Te faltan monedas!', className: 'tt-nogold-modal',
    content: h('div.tt-nogold', {}, h('div.tt-nogold-icon', {}, '💰'),
      h('p', {}, `Te faltan `, h('b', {}, `${fmtNum(chk.missing)} monedas`), ` para esta mejora.`),
      h('p.dim', {}, 'Gana batallas, completa misiones, abre cofres… ¡o mira las ofertas de la tienda!')),
    actions: [{ label: 'Vale' }, { label: '🏪 Ir a la tienda', primary: true, onClick: () => { setTimeout(() => ctx.router.go('shop'), 60); } }] });
}

/** Consejo del Profe Búho la primera vez (solo con el tutorial terminado). */
function coachTip(ctx) {
  const s = ctx.store.get();
  if (s.flags?.towerTroopTip || !ctx.tutorial?.isDone?.() || !ctx.tutorialUi?.coach) return;
  setTimeout(async () => {
    if (!st || ctx.router.current !== 'towerTroops' || (ctx.ui.modal?.count || 0) > 0) return;
    ctx.store.update((sv) => { sv.flags ||= {}; sv.flags.towerTroopTip = true; });
    const coach = ctx.tutorialUi.coach;
    const r = await coach.step({ mode: 'next', skippable: false, targets: ['.tt-hero'], text: 'Esta es tu <b>tropa de torre</b> 🏰: defiende tus dos torres laterales. ¡Cada tropa defiende de una forma distinta!' });
    if (r !== 'next' || !st || ctx.router.current !== 'towerTroops') return;
    await coach.step({ mode: 'next', skippable: false, targets: ['.tt-grid'], text: 'El <b>nivel</b> de la tropa que uses es el nivel de tus 3 torres. Mejórala con <b>monedas</b> 💰 y consigue tropas nuevas al llegar a otras arenas.', nextLabel: '¡Entendido!' });
  }, 650);
}

export default {
  id: 'towerTroops', title: 'Tropa de torre', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    if (!ctx.towerTroops) { root.appendChild(h('div.eco-page', {}, h('p', {}, 'Las tropas de torre no están disponibles.'))); return; }
    try { ctx.towerTroops.syncUnlocks(); } catch { /* nada */ }
    // Las nuevas sin ver llevan «¡Nueva!» durante esta visita; al abrir la pantalla ya cuentan como vistas.
    let fresh = [];
    try { fresh = ctx.towerTroops.unseen?.() || []; ctx.towerTroops.markSeen?.(); } catch { fresh = []; }
    st = { ctx, root, focus: params.troopId || ctx.towerTroops.selected(), offs: [], fresh: new Set(fresh) };
    render();
    st.offs = ['wallet:changed', 'towerTroop:unlocked', 'player:levelUp'].map((e) => ctx.bus.on(e, () => { if (st && !(ctx.ui.modal?.count)) render(); }));
    coachTip(ctx);
  },
  unmount() { st?.offs.forEach((f) => f?.()); st = null; },
};

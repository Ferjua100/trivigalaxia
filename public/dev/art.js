// Galería de arte de TriviGalaxia (solo desarrollo): TODAS las piezas de public/js/art/.
// Parámetros: ?only=avatars,planets  ?bg=dark|light  ?anim=0  ?sizes=256,128,64,32   (Escalera estelar: ?only=escalera, por defecto a 240, 96, 48 y 24)
import { AVATARS, FRAMES } from '/shared/catalog.js';
import { LEAGUES, CHESTS } from '/shared/constants.js';

const q = new URLSearchParams(location.search);
const only = q.get('only')?.split(',') ?? null;
const bgs = q.get('bg') ? [q.get('bg')] : ['dark', 'light'];
let anim = q.get('anim') !== '0';
const SIZES = (q.get('sizes') ?? '256,128,64,32').split(',').map(Number);
const main = document.getElementById('gal');
const nav = document.getElementById('gal-nav');
const stats = document.getElementById('gal-stats');

const h = (tag, props = {}, kids = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v); }
  for (const c of [].concat(kids)) if (c) e.append(c);
  return e;
};
const item = (nodes, caption, sub, cls = '') => h('figure', { class: `gal-item ${cls}` }, [h('div', { class: 'gal-row' }, [].concat(nodes)), h('figcaption', {}, [caption ?? '', sub ? h('small', { text: sub }) : null])]);
const label = (t) => h('div', { class: 'gal-label', text: t });
const brk = () => h('div', { class: 'gal-break' });

const SECTIONS = [];
const section = (id, title, desc, build) => SECTIONS.push({ id, title, desc, build });
const packs = async () => (await (await fetch('/content/packs.manifest.json')).json()).packs;

// ───────── Avatares ─────────
section('avatars', 'Avatares', `${AVATARS.length} avatares de AVATARS (especie × colores × accesorio) a 256, 128, 64 y 32 px.`, async (panel) => {
  const { avatarEl } = await import('/js/art/avatars.js');
  let max = 0, sum = 0;
  for (const a of AVATARS) {
    const big = avatarEl(a, { size: SIZES[0], animated: anim, title: a.name });
    const len = big.outerHTML.length; max = Math.max(max, len); sum += len;
    panel.append(item([big, ...SIZES.slice(1).map((s) => avatarEl(a, { size: s, animated: anim }))], a.name, `${a.species} · ${a.extra} · ${a.rarity} · ${(len / 1024).toFixed(1)} kB`));
  }
  stats.textContent = `Avatar: DOM medio ${(sum / AVATARS.length / 1024).toFixed(1)} kB, máx ${(max / 1024).toFixed(1)} kB`;
});
section('avatars48', 'Avatares a 48 px', '¿Se reconoce cada animal en pequeño?', async (panel) => {
  const { avatarEl } = await import('/js/art/avatars.js');
  for (const a of AVATARS) panel.append(item(avatarEl(a, { size: 48 }), a.name));
  panel.append(brk());
  for (const a of AVATARS) panel.append(avatarEl(a, { size: 40, frame: 'basico' }));
});
section('frames', 'Marcos', `${FRAMES.length} marcos de FRAMES sueltos y con avatar.`, async (panel) => {
  const { avatarEl, frameEl } = await import('/js/art/avatars.js');
  FRAMES.forEach((fr, i) => {
    const av = AVATARS[(i * 5 + 2) % AVATARS.length];
    panel.append(item([avatarEl(av, { size: 200, frame: fr, animated: anim }), frameEl(fr, { size: 112, animated: anim }), avatarEl(av, { size: 64, frame: fr }), avatarEl(av, { size: 36, frame: fr })], fr.name, `${fr.style} · ${fr.rarity}`));
  });
});
section('matrix', 'Avatares × marcos', `Los ${AVATARS.length} avatares sin marco y con cada uno de los ${FRAMES.length} marcos.`, async (panel) => {
  const { avatarEl } = await import('/js/art/avatars.js');
  const grid = h('div', { class: 'gal-grid-tight' });
  grid.style.gridTemplateColumns = `repeat(${FRAMES.length + 2}, auto)`;
  grid.append(h('span', { class: 'h', text: '' }), h('span', { class: 'h', text: 'sin marco' }), ...FRAMES.map((fr) => h('span', { class: 'h', text: fr.name })));
  for (const a of AVATARS) {
    grid.append(h('span', { class: 'h', text: a.name }), avatarEl(a, { size: 56 }), ...FRAMES.map((fr) => avatarEl(a, { size: 64, frame: fr })));
  }
  panel.append(grid);
});

// ───────── Planetas y jefes ─────────
section('planets', 'Planetas', 'Los planetas del manifiesto: normal, con cara, bloqueado; a varios tamaños.', async (panel) => {
  const { planetEl } = await import('/js/art/planets.js');
  for (const p of await packs()) {
    panel.append(item([
      planetEl(p, { size: SIZES[0], animated: anim, title: p.name }), planetEl(p, { size: 128, animated: anim, face: true }),
      planetEl(p, { size: 128, locked: true }), planetEl(p, { size: 64, animated: false }), planetEl(p, { size: 64, locked: true }), planetEl(p, { size: 32, animated: false }),
    ], p.name, `${p.id} · ${p.style}`));
  }
});
section('planets-row', 'Planetas en fila (96 px)', '¿Se distinguen todos entre sí?', async (panel) => {
  const { planetEl } = await import('/js/art/planets.js');
  for (const p of await packs()) panel.append(item(planetEl(p, { size: 96, animated: false }), p.name.replace('Planeta ', '')));
});
section('bosses', 'Jefes', 'El guardián de cada planeta en sus 3 estados: desafiante, dañado, vencido.', async (panel) => {
  const { bossEl } = await import('/js/art/planets.js');
  for (const p of await packs()) {
    panel.append(item([bossEl(p, { size: 180, mood: 'desafiante', animated: anim }), bossEl(p, { size: 120, mood: 'danado', animated: anim }), bossEl(p, { size: 120, mood: 'vencido', animated: anim }), bossEl(p, { size: 48, mood: 'desafiante' })], `Guardián de ${p.name.replace(/Planeta |Planet /, '')}`, p.style));
  }
});

// ───────── Lumi ─────────
section('lumi', 'Lumi (mascota)', 'Todos los estados. Los botones cambian el estado del Lumi grande.', async (panel) => {
  const { createMascot, LUMI_MOODS, lumiEl } = await import('/js/art/mascot.js');
  const big = createMascot({ size: 280, mood: 'idle' });
  const btns = h('div', { class: 'gal-btns' });
  const press = (m) => { for (const b of btns.children) b.setAttribute('aria-pressed', String(b.dataset.mood === m)); };
  for (const m of LUMI_MOODS) {
    const b = h('button', { type: 'button', 'data-mood': m, 'aria-pressed': String(m === 'idle'), text: m });
    b.addEventListener('click', () => { big.setMood(m); press(m); });
    btns.append(b);
  }
  const say = h('button', { type: 'button', text: '💬 say()' });
  const phrases = ['¡Hola! Soy Lumi.', '¡Casi! La próxima seguro que sí.', '¿Sabías que Saturno flotaría en el agua?', '¡Genial!'];
  let pi = 0;
  say.addEventListener('click', () => big.say(phrases[pi++ % phrases.length], 3500));
  btns.append(say);
  panel.append(btns, item(big.el, 'createMascot({ size: 280 })'), brk());
  for (const m of LUMI_MOODS) {
    const mm = createMascot({ size: +(q.get('lumi') ?? 150), mood: m });
    if (!anim) mm.el.classList.add('tga-paused');
    panel.append(item(mm.el, m));
  }
  panel.append(brk(), label('lumiEl() estático a 96, 64, 40 px'));
  for (const m of LUMI_MOODS) panel.append(item([lumiEl({ size: 96, mood: m }), lumiEl({ size: 64, mood: m }), lumiEl({ size: 40, mood: m })], m));
});

// ───────── Logo ─────────
section('logo', 'Logotipo e icono', 'logoEl horizontal y apilado, appIconEl (favicon / PWA).', async (panel) => {
  const { logoEl, appIconEl } = await import('/js/art/logo.js');
  panel.append(item(logoEl({ size: 720, animated: anim }), 'logoEl({ size: 720 })'), item(logoEl({ size: 720, animated: anim, brand: 'trivi' }), "logoEl({ brand: 'trivi' })"), brk());
  panel.append(item(logoEl({ size: 520, variant: 'stacked', animated: anim }), "logoEl({ variant: 'stacked', size: 520 })"), item(logoEl({ size: 360 }), '360'), item(logoEl({ size: 200 }), '200'), item(logoEl({ size: 200, variant: 'stacked' }), 'stacked 200'), brk());
  panel.append(item([256, 128, 64, 48, 32, 16].map((s) => appIconEl({ size: s })), 'appIconEl'), item([128, 64].map((s) => appIconEl({ size: s, maskable: true })), 'appIconEl({ maskable: true })'));
  for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'icon.svg']) panel.append(item(h('img', { src: `/icons/${f}`, width: 96, height: 96, alt: f }), f));
});

// ───────── Iconos ─────────
section('icons', 'Iconos', 'icon(name) a 48, 32 y 24 px (color) y en modo mono (currentColor).', async (panel) => {
  const { icon, listIcons, coinEl, gemEl } = await import('/js/art/icons.js');
  panel.append(item([coinEl({ size: 160, animated: anim }), coinEl({ size: 64 }), coinEl({ size: 32 }), coinEl({ size: 20 })], 'coinEl'), item([gemEl({ size: 160, animated: anim }), gemEl({ size: 64 }), gemEl({ size: 32 }), gemEl({ size: 20 })], 'gemEl'), brk());
  for (const n of listIcons()) panel.append(item([icon(n, { size: 48 }), icon(n, { size: 32 }), icon(n, { size: 24 }), icon(n, { size: 24, mono: true })], n, null, 'gal-icon'));
});
section('icons-xl', 'Iconos a 96 px', 'Revisión de detalle.', async (panel) => {
  const { icon, listIcons } = await import('/js/art/icons.js');
  for (const n of listIcons()) panel.append(item(icon(n, { size: 96 }), n));
});

// ───────── Escenas ─────────
section('scenes', 'Escenas', 'Cohete, ovni, podio, estados vacíos, trofeos de liga, cofres, ruleta, medallas e insignias.', async (panel) => {
  const S = await import('/js/art/scenes.js');
  const { avatarEl } = await import('/js/art/avatars.js');
  panel.append(item([S.rocketEl({ size: 220, animated: anim }), S.rocketEl({ size: 96 }), S.rocketEl({ size: 48 })], 'rocketEl'), item([S.ufoEl({ size: 220, animated: anim }), S.ufoEl({ size: 96 }), S.ufoEl({ size: 48 })], 'ufoEl'), brk());
  panel.append(item(S.podiumEl({ first: avatarEl('fenix', { size: null, frame: 'oro' }), second: avatarEl('michi', { size: null, frame: 'cielo' }), third: avatarEl('pompa', { size: null }), size: 420, animated: anim }), 'podiumEl({ first, second, third })'), item(S.podiumEl({ size: 200 }), 'podiumEl() vacío'), brk());
  panel.append(label('emptyStateEl(kind)'));
  for (const kind of S.EMPTY_KINDS) panel.append(item([S.emptyStateEl(kind, { size: 220, animated: anim }), S.emptyStateEl(kind, { size: 96 })], kind));
  panel.append(brk(), label('trophyEl(leagueId)'));
  for (const l of LEAGUES) panel.append(item([S.trophyEl(l.id, { size: 180, animated: anim }), S.trophyEl(l.id, { size: 64 }), S.trophyEl(l.id, { size: 32 })], l.name));
  panel.append(brk(), label('chestEl(chestId, { open })'));
  for (const c of Object.values(CHESTS)) panel.append(item([S.chestEl(c.id, { size: 200, animated: anim }), S.chestEl(c.id, { size: 200, open: true, animated: anim }), S.chestEl(c.id, { size: 64 }), S.chestEl(c.id, { size: 64, open: true }), S.chestEl(c.id, { size: 32 })], c.name));
  panel.append(brk(), label('wheelEl(sectors)'));
  const sectors = [{ label: '50', icon: 'moneda' }, { label: '1', icon: 'gema' }, { label: '100', icon: 'moneda' }, { label: '50/50', icon: '50-50' }, { label: '200', icon: 'moneda' }, { label: '3', icon: 'gema' }, { label: 'x2', icon: 'x2' }, { label: 'Cofre', icon: '🎁' }];
  const wheel = S.wheelEl(sectors, { size: 380, animated: anim });
  const spinBtn = h('button', { type: 'button', text: 'Girar' });
  let turns = 0;
  spinBtn.addEventListener('click', () => { turns += 5 + Math.random(); wheel.rotor.style.transition = 'transform 4s cubic-bezier(.12,.72,.1,1)'; wheel.rotor.style.transform = `rotate(${turns * 360}deg)`; });
  panel.append(item(wheel, 'wheelEl(sectors, { size: 380 })'), h('div', { class: 'gal-btns' }, spinBtn), item(S.wheelEl(sectors, { size: 140 }), '140'), brk(), label('medalEl(tier) · badgeEl(emoji, tier)'));
  for (const t of ['bronce', 'plata', 'oro']) panel.append(item([S.medalEl(t, { size: 140, animated: anim }), S.medalEl(t, { size: 48 }), S.medalEl(t, { size: 24 })], `medalEl('${t}')`));
  panel.append(brk());
  for (const [e, t] of [['🎯', 'bronce'], ['⚡', 'plata'], ['🧠', 'oro'], ['🔥', null], ['🪐', 'oro']]) panel.append(item([S.badgeEl(e, t, { size: 140 }), S.badgeEl(e, t, { size: 64 }), S.badgeEl(e, t, { size: 64, locked: true })], `badgeEl('${e}', ${t ? `'${t}'` : 'null'})`));
});

// ───────── Escalera estelar ─────────
section('escalera', 'Escalera estelar', 'Las piezas del modo (public/js/art/escalera.js) a 240, 96, 48 y 24 px: icono y tarjeta, peldaño, estación, cima, nave, comodines, público y medalla del récord.', async (panel) => {
  const A = await import('/js/art/escalera.js');
  const { lumiEl } = await import('/js/art/mascot.js');
  const SZ = q.get('sizes') ? SIZES : [240, 96, 48, 24];
  const row = (make, caption, sub) => panel.append(item(SZ.map((s, i) => make(s, i === 0 && anim)), caption, sub));
  panel.append(label('El modo'));
  row((s) => A.ladderIcon({ size: s }), 'ladderIcon', 'icono del modo');
  row((s, a) => A.ladderCardEl({ size: s, animated: a }), 'ladderCardEl', 'ilustración de la tarjeta');
  panel.append(brk(), label('La escalera'));
  row((s) => A.rungEl({ size: s }), 'rungEl', 'peldaño por subir');
  row((s, a) => A.rungEl({ size: s, lit: true, animated: a }), 'rungEl({ lit })', 'peldaño superado');
  row((s, a) => A.rungEl({ size: s, current: true, animated: a }), 'rungEl({ current })', 'el que se juega');
  panel.append(brk());
  row((s) => A.stationEl({ size: s }), 'stationEl', 'estación por alcanzar');
  row((s, a) => A.stationEl({ size: s, lit: true, animated: a }), 'stationEl({ lit })', 'estación alcanzada');
  panel.append(brk());
  row((s) => A.summitEl({ size: s }), 'summitEl', 'la cima, dormida');
  row((s, a) => A.summitEl({ size: s, lit: true, animated: a }), 'summitEl({ lit })', 'la cima, alcanzada');
  row((s, a) => A.climberEl({ size: s, animated: a }), 'climberEl', 'la nave que sube');
  panel.append(brk(), label('Así se apilan (mismo size = misma columna)'));
  const stack = (sz, step) => {
    const col = h('div', { class: 'gal-esc-stack' });
    for (let n = 15; n >= 1; n--) {
      const lit = n <= step, cur = n === step + 1;
      const cell = h('div', { class: 'gal-esc-cell' }, [n === 15 ? A.summitEl({ size: sz, lit }) : n % 5 === 0 ? A.stationEl({ size: sz, lit }) : A.rungEl({ size: sz, lit, current: cur })]);
      if (cur) cell.append(h('span', { class: 'gal-esc-ship' }, A.climberEl({ size: sz * 0.5, animated: anim })));
      col.append(cell);
    }
    return col;
  };
  panel.append(item(stack(64, 6), 'peldaño 6 superado, size 64'), item(stack(40, 11), 'peldaño 11, size 40'), item(stack(28, 15), 'cima, size 28'));
  panel.append(brk(), label('Comodines'));
  for (const id of A.LIFELINE_ICONS) row((s) => A.lifelineIcon(id, { size: s }), `lifelineIcon('${id}')`, { half: 'Mitad', crowd: 'El público', lumi: 'Llamada a Lumi' }[id]);
  panel.append(brk());
  for (const id of A.LIFELINE_ICONS) panel.append(item([96, 48, 24].map((s) => A.lifelineIcon(id, { size: s, used: true })), `'${id}' gastado`));
  panel.append(brk(), label('El público: habitantes de la galaxia'));
  for (const m of A.CITIZEN_MOODS) row((s, a) => A.crowdEl({ size: s, mood: m, animated: a }), `crowdEl({ mood: '${m}' })`);
  panel.append(brk());
  for (let i = 0; i < A.CITIZENS; i++) panel.append(item(A.CITIZEN_MOODS.map((m) => A.citizenEl(i, { size: 96, mood: m, animated: anim })), `citizenEl(${i})`, A.CITIZEN_MOODS.join(' · ')));
  panel.append(brk());
  for (const s of [48, 24]) panel.append(item(Array.from({ length: A.CITIZENS }, (_, i) => A.citizenEl(i, { size: s, mood: A.CITIZEN_MOODS[i % 4] })), `los seis a ${s} px`));
  panel.append(brk(), label('Medalla del récord (recordMedalEl({ step }))'));
  for (const st of [0, 3, 7, 12, 15]) row((s, a) => A.recordMedalEl({ size: s * 0.8, step: st, animated: a }), st ? `peldaño ${st}` : 'sin récord', A.recordTier(st));
  panel.append(brk(), label('Lumi (la de siempre) en la «Llamada a Lumi»: LADDER_LUMI'));
  for (const [k, t] of [['calling', 'pensando'], ['sure', 'segura'], ['discard', 'descarta una'], ['unsure', 'dudando'], ['fall', 'ánimo tras un fallo'], ['summit', 'la cima']]) panel.append(item([lumiEl({ size: 120, mood: A.LADDER_LUMI[k] }), lumiEl({ size: 48, mood: A.LADDER_LUMI[k] })], `${k} → '${A.LADDER_LUMI[k]}'`, t));
});

// ───────── Camino de niveles: insignias de rango y premios ─────────
section('niveles', 'Camino de niveles', 'rankEl de los 10 rangos (120, 48, 32 y 20 px; con número) y prizeEl del premio principal de cada nivel (shared/levels.js).', async (panel) => {
  const { rankEl, prizeEl } = await import('/js/art/ranks.js');
  const { RANKS, LEVEL_TRACK, levelPrizes } = await import('/shared/levels.js');
  const all = await packs().catch(() => undefined);      // sin el manifiesto (servidor del juego), el planeta de nivel sale con interrogación
  panel.append(label('rankEl(nivel | id de rango, { level })'));
  for (const r of RANKS) panel.append(item([rankEl(r.id, { size: 120, animated: anim }), rankEl(r.to, { size: 120, level: true, animated: anim }), rankEl(r.id, { size: 48 }), rankEl(r.from, { size: 32, level: true }), rankEl(r.id, { size: 20 })], r.name, `${r.from}-${r.to} · ${r.emblem}`));
  panel.append(brk(), label('Las diez a 20 px, como van junto a un nombre'), h('div', { class: 'gal-row' }, RANKS.map((r) => rankEl(r.id, { size: 20 }))));
  panel.append(brk(), label('prizeEl(levelPrizes(n, { packs }).main)'));
  for (const e of LEVEL_TRACK) {
    const main = levelPrizes(e.level, { packs: all }).main;
    panel.append(item([prizeEl(main, { size: 96, animated: anim }), prizeEl(main, { size: 40 })], `${e.level} · ${main.text}`, e.rank ? `${main.type} · estrena ${e.rank}` : main.type));
  }
  panel.append(brk(), label('Planeta sin resolver (sin `packs`) y un premio desconocido'), item([prizeEl({ type: 'planet', text: 'Planeta nuevo' }, { size: 96 }), prizeEl({ type: 'otro' }, { size: 96 })], 'planet · regalo'));
});

// ───────── montaje ─────────
async function run() {
  main.textContent = '';
  for (const s of SECTIONS) {
    if (only && !only.includes(s.id)) continue;
    nav.append(h('a', { href: `#${s.id}`, text: s.title }));
    const sec = h('section', { class: 'gal-sec', id: s.id }, [h('h2', { text: s.title }), h('p', { text: s.desc })]);
    main.append(sec);
    for (const bg of bgs) {
      const panel = h('div', { class: `gal-panel ${bg}` });
      sec.append(panel);
      try { await s.build(panel, bg); } catch (e) { console.error(`[galería] ${s.id}:`, e); panel.append(h('div', { class: 'gal-err', text: `${s.id}: ${e.message}` })); }
    }
  }
  document.documentElement.dataset.ready = '1';
}
const animBtn = document.getElementById('gal-anim');
animBtn.setAttribute('aria-pressed', String(anim)); animBtn.textContent = `Animación: ${anim ? 'sí' : 'no'}`;
animBtn.addEventListener('click', () => { q.set('anim', anim ? '0' : '1'); location.search = q.toString(); });
const rmBtn = document.getElementById('gal-rm');
rmBtn.addEventListener('click', () => { const on = document.documentElement.classList.toggle('reduce-motion'); rmBtn.setAttribute('aria-pressed', String(on)); rmBtn.textContent = `Reducir movimiento: ${on ? 'sí' : 'no'}`; });
run();

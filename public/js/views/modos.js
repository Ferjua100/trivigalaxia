// TriviGalaxia — #/jugar · ESCAPARATE DE MODOS
//
// Tarjetas grandes de cada modo individual con tu récord y el estado de hoy (reto diario, repaso) y,
// si hay una partida a medias, una banda para continuarla. Todo sale de `GET /api/games/overview`
// (docs/API.md §10); las tarjetas se pintan al instante y los datos las completan al llegar.
//
//   .modos
//     ScreenHeader
//     .modos__resume          banda «partida a medias» (solo si la hay)
//     .modos__grid            8 ModeCard + casilla de Lumi con un consejo (los modos apagados por el profe no salen)
//     .modos__resting         qué modos están descansando (solo si hay alguno)

import { h, useCss, fx, fmtNumber, fmtOrdinal } from '/js/core/dom.js';
import { ScreenHeader, ModeCard, Panel, Button, LinkButton, SpeechBubble, RestingLine, confirmDialog, toast, artIcon } from '/js/ui/index.js';
import { createGuide, icon } from '/js/art/index.js';
import { resumeGame, setLastResult } from '/js/core/launch.js';
import { clearMemo } from '/js/views/partida/memoria.js';
import { control, onControl } from '/js/core/control.js';
import { countMyPacks } from '/js/views/paquetes/comun.js';
import { MAX_DIFFICULTY, SOLO_MODES, autoMaxDifficulty } from '/shared/constants.js';
import { VIEWS_VERSION } from '/shared/version.js';
import { MODES, modeArt, recordLine, recordIcon, planetArt, softGet, pl } from '/js/views/modos/comun.js';
import { leaveDialog } from '/js/views/escalera/textos.js';

export default async function view(ctx) {
  await Promise.all([useCss('/css/views/modos-comun.css'), useCss('/css/views/modos.css')]);
  const me = ctx.session.me ?? {};

  /* ---------- piezas de tarjeta ---------- */
  const pill = (iconName, text) => h('span.modos-pill', iconName instanceof Element ? iconName : iconName ? artIcon(iconName) : null, h('span', text));
  const loadingPill = () => h('span.modos-pill.modos-pill--loading', { aria: { hidden: 'true' } }, h('span.skeleton.skeleton--text'));
  const subOf = (desc, extra) => [h('span.modos-card__desc', desc), extra ?? null];

  function card(id, o) {
    const c = ModeCard({ size: o.size ?? 'md', class: ['modos-card', `modos-card--${id}`], ...o, sub: subOf(o.desc, loadingPill()), ariaLabel: `${o.title}. ${o.desc}` });
    c.dataset.focusKey = `modo-${id}`;
    c.fill = (desc, extraNode, label) => {
      c.setSub(''); const sub = c.querySelector('.modecard__sub');
      sub.replaceChildren(...subOf(desc, extraNode).filter(Boolean)); sub.hidden = false;
      c.setAttribute('aria-label', label ?? `${o.title}. ${desc}`);
      return c;
    };
    c.desc = o.desc;
    return c;
  }

  const cards = {
    classic: card('classic', { title: MODES.classic.name, desc: MODES.classic.desc, tone: MODES.classic.tone, art: modeArt('classic', { animated: true }), size: 'lg', href: '#/jugar/classic', attrs: {} }),
    timeattack: card('timeattack', { title: MODES.timeattack.name, desc: MODES.timeattack.desc, tone: MODES.timeattack.tone, art: modeArt('timeattack'), size: 'lg', href: '#/jugar/timeattack' }),
    survival: card('survival', { title: MODES.survival.name, desc: MODES.survival.desc, tone: MODES.survival.tone, art: modeArt('survival'), size: 'lg', href: '#/jugar/survival' }),
    ladder: card('ladder', { title: MODES.ladder.name, desc: MODES.ladder.desc, tone: MODES.ladder.tone, art: modeArt('ladder', { card: true, animated: true }), size: 'lg', href: '#/jugar/ladder' }),
    adventure: card('adventure', { title: 'Campaña', desc: 'Conquista los planetas del mapa', tone: 'violet', art: icon('planeta', { size: null }), size: 'lg', href: '#/aventura', progress: 0 }),
    daily: card('daily', { title: 'Reto diario', desc: 'Las mismas 10 preguntas para todos', tone: 'orange', art: icon('calendario', { size: null }), href: '#/reto-diario' }),
    review: card('review', { title: 'Repaso', desc: 'Vuelve a intentar las que fallaste', tone: 'teal', art: icon('cerebro', { size: null }), href: '#/repaso' }),
    packs: card('packs', { title: 'Mis paquetes', desc: 'Crea preguntas para tus alumnos', tone: 'cyan', art: icon('editar', { size: null }), href: '#/paquetes' }),
  };
  cards.classic.setAttribute('data-autofocus', '');
  cards.packs.fill(cards.packs.desc, pill('tienda', 'Para clase, deberes y tienda'));

  /* ---------- Lumi con un consejo ---------- */
  const lumi = createGuide({ size: 118, mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bubble = SpeechBubble({ text: `¡Hola, ${me.username ?? 'astronauta'}! ¿A qué jugamos hoy?`, tail: 'left' });
  const lumiTile = h('div.modos-lumi', h('div.modos-lumi__art', lumi.el), h('div.modos-lumi__bubble', bubble));
  let tips = [];
  let tipI = -1;
  function nextTip() {
    if (!tips.length) return;
    tipI = (tipI + 1) % tips.length;
    const t = tips[tipI];
    bubble.setText(t.text);
    lumi.setMood(t.mood ?? 'happy', 2400);
  }
  ctx.interval(nextTip, 8000);

  /* ---------- banda «partida a medias» ---------- */
  const resume = h('div.modos__resume'); resume.hidden = true;
  function paintResume(current, coinsLeftToday) {
    const was = resume.hidden;
    if (!current) { resume.hidden = true; resume.replaceChildren(); return; }
    const nombre = SOLO_MODES[current.mode]?.name ?? 'Partida', deberes = ['homework', 'assignment'].includes(current.mode);
    const seguir = Button({ label: 'Continuar', icon: 'jugar', variant: 'success', shine: true, sound: 'clickBig', onClick: () => (current.assignment ? ctx.navigate(`/deberes/${current.assignment.id}`) : resumeGame(ctx, { from: '/jugar' })) });
    const dejar = LinkButton({
      label: deberes ? 'Dejarlos para luego' : 'Dejarla',
      onClick: async () => {
        // En la Escalera estelar dejar la partida es plantarse: lo ganado no se pierde (docs/ESCALERA.md §4.9)
        const escalera = current.mode === 'ladder';
        const si = deberes || await confirmDialog({ title: '¿Dejar la partida a medias?', message: current.mode === 'daily' ? 'Es tu reto de hoy: si lo dejas, hoy ya no podrás repetirlo. Mañana habrá uno nuevo.' : escalera ? leaveDialog({ ...current.ladder, coinsLeftToday }).message.replace('Si sales ahora', 'Si la dejas') : 'Se pierde lo que llevabas en esa partida. Lo demás sigue igual.', confirmLabel: 'Sí, dejarla', cancelLabel: 'No, la sigo', icon: 'jugar', focus: 'cancel', danger: !escalera || !(current.ladder?.step > 0) });   // con algún peldaño no se pierde nada: es plantarse
        if (!si) return;
        let res = null;
        // `gameId`: se deja ESA partida (si en otro dispositivo ya hay otra, no se toca: se vuelve a mirar). `views`: quien deja una
        // Escalera sabe que es plantarse (una pestaña anterior avisaría de que «se pierde» y recibe en su lugar el aviso de recargar).
        try { res = await ctx.api.post('/games/current/abandon', { gameId: current.id, views: VIEWS_VERSION }); }
        catch (e) {
          if (e.name === 'AbortError') return;
          if (e.details?.reason === 'not_current') { load(); return; }
          if (!ctx.api.is(e, 'not_found')) { toast.error(ctx.api.messageOf(e)); return; }
        }
        clearMemo();        // esa partida ya está cerrada: el recuerdo que esta pestaña guardara de ella no sirve (y #/partida no repite su final)
        if (escalera && res?.finished && res.summary && !res.abandoned) {       // se ha plantado: que vea lo que se lleva
          setLastResult({ game: res.game, summary: res.summary, rewards: res.rewards, wallet: res.wallet ?? null, from: '/jugar', body: null, uid: ctx.session.me?.id ?? null });
          ctx.navigate('/resultados');
          return;
        }
        toast(current.assignment ? '¡Guardado! Te esperan en «Deberes».' : deberes ? 'Deberes guardados. Sigue cuando quieras en «Mis clases».' : 'Partida cerrada. ¡A por otra!', { type: 'info', icon: 'jugar', id: 'modos-resume' });
        ctx.session.refresh();
        load();
      },
    });
    resume.replaceChildren(Panel({ pad: 'sm', glow: true, class: 'modos-resume', aria: { label: 'Partida a medias' } },
      h('span.modos-resume__icon', { aria: { hidden: 'true' } }, icon('pausa', { size: null })),
      h('div.modos-resume__text', h('b', deberes ? 'Tienes unos deberes a medias' : 'Tienes una partida a medias'), h('span', deberes ? 'Tus respuestas están guardadas' : `${nombre} · te está esperando`)),
      h('div.modos-resume__actions', dejar, seguir)));
    resume.hidden = false;
    if (was) fx.slideUp(resume, { duration: 320 });
  }

  /* ---------- aviso de carga fallida (no bloquea: las tarjetas siguen funcionando) ---------- */
  const warn = h('div.modos__warn', { role: 'status' }); warn.hidden = true;
  function paintWarn(e) {
    if (!e) { warn.hidden = true; warn.replaceChildren(); return; }
    warn.replaceChildren(
      h('span.modos__warn-icon', { aria: { hidden: 'true' } }, icon(e.isNetwork ? 'sin-conexion' : 'info', { size: 26 })),
      h('span.modos__warn-text', e.isNetwork ? 'No hay conexión: no hemos podido traer tus récords.' : 'No hemos podido traer tus récords.'),
      Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'ghost', onClick: () => load() }));
    warn.hidden = false;
  }

  /* ---------- datos ---------- */
  function paint(ov, packs) {
    const rec = ov.records?.modes ?? {};
    for (const id of ['classic', 'timeattack', 'survival', 'ladder']) {
      const line = recordLine(id, rec[id]);
      cards[id].fill(MODES[id].desc, pill(line ? recordIcon(id, rec[id]) : 'estrella', line ?? '¡Estrena tu récord!'), `${MODES[id].name}. ${MODES[id].desc}. ${line ?? 'Aún sin récord'}.`);
    }

    // Campaña: estrellas totales y planeta de portada
    const tot = packs?.totals;
    const stars = tot?.stars ?? ctx.session.me?.stars ?? 0;
    const owned = (packs?.packs ?? []).filter((p) => p.owned && !p.off);
    const portada = owned.find((p) => p.adventure && p.adventure.levelsCleared < p.adventure.levels) ?? owned[0];
    if (portada) cards.adventure.querySelector('.modecard__art')?.replaceChildren(planetArt(portada));
    const maxStars = tot?.maxStars ?? 0;
    cards.adventure.fill('Conquista los planetas del mapa', pill('estrella', maxStars ? `${fmtNumber(stars)} / ${fmtNumber(maxStars)} estrellas` : `${fmtNumber(stars)} estrellas`), `Campaña. Conquista los planetas del mapa. ${stars} estrellas.`);
    cards.adventure.setProgress(maxStars ? stars / maxStars : 0);

    // Reto diario
    const d = ov.daily ?? {};
    const premio = d.reward?.coins ?? 0;
    const st = d.status;
    if (st === 'done' && d.myScore) {
      const s = d.myScore;
      cards.daily.setBadge('¡Hecho!');
      cards.daily.fill(`Hecho hoy: ${fmtNumber(s.score)} puntos`, pill('ranking', `${fmtOrdinal(s.rank)} de ${fmtNumber(s.players)}`), `Reto diario. Hecho hoy con ${s.score} puntos. Puesto ${s.rank} de ${s.players}.`);
    } else if (st === 'playing') {
      cards.daily.setBadge('A medias');
      cards.daily.fill('Lo tienes a medias. ¡Termínalo!', pill('jugar', 'Continuar'));
    } else if (st === 'missed') {
      cards.daily.setBadge(null);
      cards.daily.fill('Hoy ya no se puede repetir', pill('calendario', 'Mañana hay otro'));
    } else if (st === 'unavailable') {
      cards.daily.setBadge(null);
      cards.daily.fill('Hoy no hay reto', pill('calendario', 'Vuelve mañana'));
    } else {
      cards.daily.setBadge('Disponible');
      cards.daily.fill('Las mismas 10 preguntas para todos', pill('moneda', `Premio: ${fmtNumber(premio)} monedas`), `Reto diario. Disponible. Premio: ${premio} monedas.`);
    }

    // Repaso
    const pend = ov.review?.pending ?? 0;
    cards.review.setBadge(pend > 0 ? (pend > 99 ? '99+' : String(pend)) : null);
    cards.review.fill(pend > 0 ? 'Vuelve a intentar las que fallaste' : '¡Lo llevas todo al día!',
      pill(pend > 0 ? 'cerebro' : 'check', pend > 0 ? `${fmtNumber(pend)} por repasar` : 'Nada que repasar'),
      `Repaso. ${pend > 0 ? `${pend} preguntas pendientes` : 'Nada que repasar'}.`);

    // consejos de Lumi a partir de los datos
    tips = [];
    if (ov.current) tips.push({ text: '¡Tienes una partida a medias! ¿La terminamos?', mood: 'point' });
    if (st === 'available' && control.modeOn('daily')) tips.push({ text: `El reto de hoy da ${fmtNumber(premio)} monedas. ¡Solo hay un intento!`, mood: 'cheer' });
    if (pend > 0 && control.modeOn('review')) tips.push({ text: `Tienes ${fmtNumber(pend)} ${pl(pend, 'pregunta', 'preguntas')} para repasar. ¡Repasar te hace más fuerte!`, mood: 'think' });
    const sv = rec.survival;
    if (sv?.games && control.modeOn('survival')) tips.push({ text: `Tu récord en Supervivencia es ${fmtNumber(sv.bestCorrect)}. ¿Lo superas?`, mood: 'happy' });
    const ld = rec.ladder;
    if (control.modeOn('ladder')) tips.push(ld?.games ? { text: ld.bestCorrect >= 15 ? '¡Ya has llegado a la cima de la Escalera estelar! ¿Repetimos?' : `En la Escalera estelar llegaste al peldaño ${fmtNumber(ld.bestCorrect)}. ¿Subes más?`, mood: 'happy' } : { text: 'En la Escalera estelar no hay reloj: piensa, confirma y sube peldaños.', mood: 'point' });
    if (ov.trial?.available && (packs?.packs ?? []).some((p) => !p.owned && !p.off)) tips.push({ text: 'Hoy puedes probar gratis un planeta que no tienes, en Partida rápida.', mood: 'point' });
    // Experto (dificultad 4): se lo sugiere a quien ya juega en Difícil o, con la Automática, ya está en 5.º-6.º
    const prefDiff = ctx.session.me?.settings?.difficulty;
    if (!control.difficultyOn(MAX_DIFFICULTY)) { /* Experto está apagado: no se propone */ } else if (prefDiff === 3) tips.push({ text: '¿Difícil se te queda corto? Prueba el nivel Experto: preguntas para retarse, ¡más allá de 6.º!', mood: 'think' });
    else if (prefDiff === 'auto' && autoMaxDifficulty(ctx.session.me?.grade ?? 0) === MAX_DIFFICULTY) tips.push({ text: 'Con la dificultad Automática, si aciertas muchas seguidas llegarás al nivel Experto. ¿Lo consigues?', mood: 'think' });
    if ((ov.coinsLeftToday ?? 1) <= 0) tips.push({ text: 'Hoy ya has ganado todas las monedas de las partidas. ¡Mañana más!', mood: 'happy' });
    tips.push({ text: `¿A qué jugamos hoy, ${ctx.session.me?.username ?? 'astronauta'}?`, mood: 'wave' });
    tipI = -1; nextTip();

    paintResume(ov.current, ov.coinsLeftToday);
  }

  let loadN = 0;
  async function load() {
    const n = ++loadN;
    paintWarn(null);
    let ov;
    const packsP = softGet(ctx, '/packs');   // en paralelo: no retrasa los récords
    try { ov = await ctx.api.get('/games/overview', { signal: ctx.signal }); } catch (e) {
      if (e.name === 'AbortError' || ctx.signal.aborted || n !== loadN) return;
      for (const c of Object.values(cards)) c.querySelector('.modos-pill--loading')?.remove();
      paintWarn(e);
      return;
    }
    const packs = await packsP;
    if (ctx.signal.aborted || n !== loadN) return;
    paint(ov, packs);
  }
  load();

  const grid = h('div.modos__grid', { role: 'group', aria: { label: 'Modos de juego' } },
    lumiTile, cards.classic, cards.timeattack, cards.survival, cards.ladder, cards.adventure, cards.daily, cards.review, cards.packs);

  /* ---------- lo que el profe ha apagado no sale (docs/CONTROL.md) ---------- */
  const resting = h('div.modos__resting');
  function syncCards() {
    const off = [];
    for (const [id, c] of Object.entries(cards)) {
      if (id === 'packs') { c.hidden = !ctx.session.me?.isTeacher; continue; }       // hacer paquetes es cosa de profes
      c.hidden = !control.modeOn(id);
      if (c.hidden) off.push(SOLO_MODES[id].name);
    }
    const shown = Object.values(cards).filter((c) => !c.hidden);
    grid.dataset.n = shown.length;
    for (const c of shown) c.classList.toggle('is-wide', off.length > 0 && shown.length % 2 === 1 && c === shown.at(-1));
    resting.replaceChildren(...[RestingLine(ctx, off)].filter(Boolean));
  }
  syncCards();
  onControl(ctx, () => { syncCards(); load(); });

  // Un alumno que hizo paquetes antes de que fueran cosa de los profes los sigue teniendo a mano (verlos, descargarlos, borrarlos).
  const old = h('p.modos__old'); old.hidden = true;
  if (!ctx.session.me?.isTeacher) {
    countMyPacks(ctx).then((n) => {
      if (!n || ctx.signal.aborted) return;
      old.replaceChildren(LinkButton({ label: n === 1 ? 'Ver el paquete que hiciste' : `Ver los ${n} paquetes que hiciste`, href: '#/paquetes' }));
      old.hidden = false;
    });
  }

  const el = h('section.view--wide.modos',
    ScreenHeader({ title: 'Jugar', icon: 'jugar', subtitle: 'Elige cómo quieres jugar', back: false }),
    resume, warn, grid, resting, old);

  ctx.keys({ Escape: () => ctx.back('/inicio') });

  fx.stagger([...grid.children], { step: 55 });
  return { el };
}

// TriviGalaxia — EL CRUCIGRAMA DE UNOS DEBERES · #/crucigramas/jugar/h-<parada> (docs/DEBERES.md §4.4, §8.3 y §15.5)
//
// El tablero, la pista y los teclados son los de siempre (ui/cruci-board.js). Lo demás cambia: ni estrellas, ni monedas, ni la bolsa de ayudas.
// Las ayudas las da el guía, gratis y por fila: «Otra pista», siempre que la haya; «Enséñame una letra» y «Ver la palabra», cuando el servidor lo dice en
// `gift`. Así se acaba siempre. Al terminar se vuelve al camino, con el fin de la parada.
//
//   .cruc-juego.cruc-juego--deberes > .cru-partida      cabecera (volver · «Parada 3 de 3» · voz) · tablero · pista · ayudas · teclado

import { h, mount, useCss, animate, reducedMotion } from '/js/core/dom.js';
import { confirmDialog, toast } from '/js/ui/index.js';
import { icon, guideEl } from '/js/art/index.js';
import { applyMapPalette } from '/js/art/crucigramas/mapas.js';
import { helpIconEl, mapIconEl } from '/js/art/crucigramas/iconos.js';
import { CrosswordBoard, useBoardCss } from '/js/ui/cruci-board.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { Aviso, VoiceButton } from '../deberes/comun.js';
import { loadCard, pathOf, putFinish, voice } from '../deberes/datos.js';
import { ELSEWHERE, FAILED, GONE, SAVED, headText, secretText } from '../deberes/textos.js';

const HELP = { clue: 'Otra pista', letter: 'Enséñame una letra', word: 'Ver la palabra' };

export default async function view(ctx) {
  await Promise.all([useBoardCss(), useCss('/css/views/cruci-comun.css'), useCss('/css/views/cruci-partida.css'), useCss('/css/views/deberes.css')]);
  const { play } = ctx.params, base = `/crosswords/plays/${encodeURIComponent(play)}`, key = `tg:cruci:b:${ctx.session.me?.id}:${play}`;
  const root = h('section.view--full.cruc-juego.cruc-juego--deberes');
  const given = {};                                   // fila → { clue, image }: la otra pista, mientras se está en la pantalla
  let id = Number(ctx.query.deberes) || null, v = null, b = null, busy = false, over = false;
  const back = () => ctx.navigate(id ? pathOf(id) : '/deberes', { replace: true });
  const leave = () => { ctx.sfx.play('back'); toast(SAVED, { type: 'info', icon: 'mochila', id: 'deberes' }); back(); };
  // la voz de dentro de los deberes, no la de Ajustes
  const tts = { get enabled() { return voice.on(ctx, id); }, get supported() { return ctx.tts.supported; }, speak: (text, { force, ...o } = {}) => voice.say(ctx, id, text, { force, ...o }), cancel: () => ctx.tts.cancel() };
  const mine = Object.create(ctx, { tts: { value: tts } });
  ctx.onCleanup(() => { ctx.tts.cancel(); b?.destroy(); });
  ctx.keys({ Escape: () => { if (b?.guessing) b.closeSecret(); else leave(); } });

  /* ───────── cabecera y ayudas ───────── */
  const title = h('span.cruc-cab__titulo'), emblem = h('span.cruc-cab__emblema', { aria: { hidden: 'true' } }), voz = h('span.cruc-cab__voz');
  const head = h('header.cru-cabecera',
    h('button.cru-mes__flecha.cruc-cab__volver', { type: 'button', aria: { label: 'Dejarlo para luego. Se guarda todo' }, 'on:click': leave }, icon('atras', { size: null })),
    h('h1.cru-cabecera__titulo', emblem, title), voz);
  const heading = () => { const { top, name } = headText(v.assignment); return [`${top} · `, h('span', name)]; };
  const helps = h('div.cru-ayudas.dbr-ayudas', { role: 'group', aria: { label: 'Ayudas' } }), buttons = {};
  for (const [kind, label] of Object.entries(HELP)) {
    buttons[kind] = h('button.dbr-ayuda', { type: 'button', dataset: { ayuda: kind }, 'on:click': () => help(kind) }, h('span', { aria: { hidden: 'true' } }, kind === 'clue' ? guideEl({ size: null, mood: 'think', animated: false }) : helpIconEl(kind, { size: null })), h('b', label));
    helps.append(buttons[kind]);
  }
  function paintHelps() {
    const row = v?.board.rows[b?.selected.row ?? 0], idle = !row || row.done;
    for (const [kind, button] of Object.entries(buttons)) {
      const shows = kind === 'clue' ? row?.gift?.clue !== false : Boolean(row?.gift?.[kind]);       // las palabras de su docente llevan una sola pista
      if (shows && button.hidden && kind !== 'clue' && !reducedMotion()) animate(button, [{ transform: 'scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'back' });
      button.hidden = !shows; button.disabled = idle;
    }
  }
  const shown = (board) => ({ ...board, rows: board.rows.map((row) => (given[row.i] && !row.done ? { ...row, ...given[row.i] } : row)) });

  /* ───────── hablar con el servidor: de una en una y en orden ───────── */
  let line = Promise.resolve();
  function inLine(ask) {
    const turn = line.then(ask, ask);
    line = turn.catch(() => {});
    return turn;
  }
  function gone(e) {
    if (e?.name === 'AbortError' || ctx.signal.aborted) return true;
    if (e?.status !== 404 && e?.status !== 409) return false;
    if (e.details?.reason === 'not_yet' || e.code === 'not_yet') return false;
    over = true; b?.setBusy(true); forgetDraft();
    const elsewhere = e.status !== 404;
    mount(root, h('div.dbr-camino.es-libre', Aviso({ text: elsewhere ? ELSEWHERE.text : GONE, label: ELSEWHERE.button, icon: 'mochila', onClick: () => ctx.navigate('/deberes', { replace: true }) })));
    return true;
  }
  async function receive(r) {
    if (over) return;
    const before = v; v = r;
    title.replaceChildren(...heading()); paintHelps();
    const moving = b.update(shown(r.board), r.outcome);
    if (r.finished?.assignment) { finish(r.finished, moving); return; }
    if (r.outcome?.type === 'word' && r.outcome.status === 'wrong') moving.then(paintHelps);
    await moving;
    if (r.board.secret?.known && !before.board.secret?.known) { ctx.sfx.play('correct', { combo: 3 }); b.note(secretText(r.board.secret.word).join(''), { ms: 5000 }); if (tts.enabled) tts.speak(secretText(r.board.secret.word).join('')); }
    paintHelps();
  }
  async function help(kind) {
    if (busy || over || !b) return;
    if (b.guessing) b.closeSecret();
    const { row } = b.selected, line0 = v.board.rows[row];
    if (line0.done) return;
    ctx.sfx.play('click'); busy = true;
    try {
      if (kind === 'word' && !(await confirmDialog({ title: '¿Vemos esta palabra?', message: 'Luego la repasamos.', confirmLabel: '¡Sí, a verla!', cancelLabel: 'Lo intento yo', hero: guideEl({ size: 110, mood: 'happy', animated: true }) }))) return;
      if (ctx.signal.aborted) return;
      const r = await inLine(() => ctx.api.post(`${base}/help`, { kind, row, seen: v.board.helps + v.board.told }, { signal: ctx.signal }));
      if (kind === 'clue') {
        const other = r.outcome?.clue ? r.outcome : r.clue ? r : r.board.rows[row];
        given[row] = { clue: other.clue, image: other.image ?? null };
        cruSfx.play('pagina'); await receive(r);
        if (tts.enabled) tts.speak(other.clue);
        b.note('Aquí tienes otra pista', { ms: 1800 });
      } else { cruSfx.play(kind === 'letter' ? 'linterna' : 'susurro'); await receive(r); }
    } catch (e) {
      if (!gone(e)) b.note(e?.isNetwork ? 'Sin conexión. Prueba en un momento' : e?.message ?? 'Prueba en un momento', { tono: 'espera' });
    } finally { busy = false; }
  }
  const forgetDraft = () => { try { sessionStorage.removeItem(key); } catch { /* modo privado */ } };
  const readDraft = () => { try { const x = JSON.parse(sessionStorage.getItem(key)); return x?.p === v.puzzle ? x.d : null; } catch { return null; } };

  async function finish(done, moving) {
    over = true; b.setBusy(true); if (b.guessing) b.closeSecret(); forgetDraft();
    const hard = v.board.rows.filter((row) => row.by === 'lumi').map(({ clue, word, fact }) => ({ clue, word, fact }));
    putFinish({ uid: ctx.session.me?.id ?? null, finish: done.assignment, kind: 'crossword', label: v.assignment.label, review: false, answers: [], words: hard, rewards: done.rewards, wallet: done.wallet });
    id = done.assignment.id;
    await Promise.all([moving, new Promise((r) => { ctx.timeout(r, 1300); })]);
    if (!ctx.signal.aborted) ctx.navigate(pathOf(id), { replace: true, query: { fin: 1 } });
  }

  /* ───────── abrir ───────── */
  async function open() {
    mount(root, h('div.cru-partida.cruc-espera', h('p.cruc-espera__texto', { role: 'status' }, 'Colocando las fichas…')));
    let r;
    try {
      [r] = await Promise.all([ctx.api.post('/crosswords/plays', { play, ...(ctx.query.otra ? { again: true } : {}) }, { signal: ctx.signal }), id && !voice.knows(id) ? loadCard(ctx, id).catch(() => {}) : null]);
    } catch (e) {
      if (gone(e)) return;
      mount(root, h('div.dbr-camino.es-libre', Aviso({ title: FAILED.title, label: FAILED.button, icon: 'recargar', onClick: open })));
      return;
    }
    if (ctx.signal.aborted) return;
    v = r; id = r.assignment.id;
    if (!voice.knows(id)) await loadCard(ctx, id).catch(() => {});
    if (r.board.done) { back(); return; }
    title.replaceChildren(...heading()); ctx.setTitle(title.textContent);
    emblem.replaceChildren(mapIconEl(r.map, { size: null }));
    voz.replaceChildren(VoiceButton(ctx, id, { onlyMute: false, read: () => v.board.rows[b.selected.row].done ? null : shown(v.board).rows[b.selected.row].clue }) ?? '');
    b = CrosswordBoard(mine, {
      view: shown(r.board), map: r.map, zone: 1, header: head, helps, drafts: r.renewed || ctx.query.otra ? null : readDraft(),
      onWord: (row, word) => send(`${base}/word`, { row, word }), onSecret: (word) => send(`${base}/secret`, { word }),
      onSelect: () => paintHelps(),
      onDraft: (d) => { try { if (Object.keys(d).length) sessionStorage.setItem(key, JSON.stringify({ p: v.puzzle, d })); else sessionStorage.removeItem(key); } catch { /* modo privado */ } },
    });
    applyMapPalette(b.el, r.map);
    mount(root, b.el);
    paintHelps();
    if (!reducedMotion()) cruSfx.play('pagina');
    b.start();
  }
  async function send(path, body) {
    let r;
    try { r = await inLine(() => ctx.api.post(path, body, { signal: ctx.signal, silent429: true })); } catch (e) { if (gone(e)) throw new DOMException('Ya no está', 'AbortError'); throw e; }
    if (path.endsWith('/secret')) await receive(r); else receive(r);
  }

  open();
  return { el: root };
}

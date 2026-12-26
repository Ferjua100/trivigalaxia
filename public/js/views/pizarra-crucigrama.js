// TriviGalaxia — UN CRUCIGRAMA PARA TODA LA CLASE (docs/DEBERES.md §13.7): en el proyector o en la pizarra digital, sin sala y sin nadie conectado.
//
//   #/pizarra/crucigrama/:cid?clase=3          uno de «Tus crucigramas»
//   #/pizarra/deberes/:aid/crucigrama          el de unos deberes suyos (con sus palabras, con palabra secreta o de un mapa)
//
// Se elige una fila, se escribe lo que diga la clase (con el teclado o tocando las letras) o se descubre. Se proyecta: ni nombres, ni resultados, ni el
// título de los deberes. NO GUARDA NADA. Escape y Salir llevan a la clase. El tablero es el de siempre (ui/cruci-board.js); quien dice si está bien es
// ./pizarra-crucigrama/juntos.js, aquí mismo: si se va la red, se sigue.

import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, IconButton } from '/js/ui/index.js';
import { CrosswordBoard, useBoardCss } from '/js/ui/cruci-board.js';
import { secretRevealArt } from '/js/art/crucigramas/tablero.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { icon } from '/js/art/index.js';
import { shownWord } from '/shared/ownWords.js';
import { together } from './pizarra-crucigrama/juntos.js';

const SIZES = [1, 1.18, 1.36];

export default async function classCrosswordView(ctx) {
  await Promise.all([useBoardCss(), useCss('/css/views/pizarra-crucigrama.css')]);
  const { cid, aid } = ctx.params, url = aid ? `/assignments/${Number(aid)}/crossword` : `/assignments/words/${Number(cid)}/board`;
  let groupId = Number(ctx.query.clase) || null, board = null, play = null, b = null, size = 0, ended = false;
  const el = h('section.pzc');

  function leave() { ctx.navigate(groupId ? `/mis-clases/${groupId}` : '/mis-clases', { replace: true }); }
  ctx.keys({ Escape: leave });
  ctx.onCleanup(() => { ctx.tts.cancel(); b?.destroy(); });

  /* ───────── cabecera y ayudas ───────── */
  const count = h('span.pzc__van', { aria: { live: 'polite' } });
  const zoom = IconButton({ icon: 'zoom', label: 'Letra más grande', round: true, variant: 'secondary', dataset: { act: 'lupa' }, onClick: bigger });
  const Head = () => h('header.cru-cabecera', h('h1.cru-cabecera__titulo', 'Lo hacemos juntos'), count, zoom, IconButton({ icon: 'close', label: 'Salir', round: true, variant: 'secondary', dataset: { act: 'salir' }, onClick: leave }));
  function bigger() {
    size = (size + 1) % SIZES.length;
    el.style.setProperty('--t', SIZES[size]);
    zoom.setLabel(size === SIZES.length - 1 ? 'Letra normal' : 'Letra más grande'); zoom.title = zoom.getAttribute('aria-label');
  }
  const Help = (act, label, art, onClick) => h('button.pzc__ayuda', { type: 'button', dataset: { act }, 'on:click': onClick }, h('span', { aria: { hidden: 'true' } }, art), h('b', label));
  const helps = {
    other: Help('otra-pista', 'Otra pista', icon('recargar', { size: null }), () => { const { row } = b.selected; cruSfx.play('pagina'); b.refresh(play.other(row).board); if (ctx.tts.enabled) ctx.tts.speak(b.view.rows[row].clue); }),
    letter: Help('letra', 'Enseñar una letra', helpIconEl('letter', { size: null }), () => { const { row } = b.selected; cruSfx.play('linterna'); after(play.letter(row)); }),
    word: Help('palabra', 'Ver la palabra', helpIconEl('word', { size: null }), () => { const { row } = b.selected; cruSfx.play('susurro'); after(play.show(row)); }),
  };
  const helpBox = h('div.cru-ayudas.pzc__ayudas', { role: 'group', aria: { label: 'Ayudas' } }, Object.values(helps));
  function paintHelps() {
    const { row } = b.selected, idle = b.view.rows[row].done, total = board.rows.length;
    helps.other.hidden = !play.hasOther(row);
    for (const button of Object.values(helps)) button.disabled = idle;
    count.textContent = `${total - play.left} de ${total}`;
  }
  async function after({ board: next, outcome }) {
    const moving = b.update(next, outcome);
    paintHelps();
    if (!play.done || ended) return;
    ended = true; b.setBusy(true);
    await Promise.all([moving, new Promise((done) => { ctx.timeout(done, 1100); })]);
    if (!ctx.signal.aborted) finish();
  }

  /* ───────── el final ───────── */
  function finish() {
    const actions = () => [Button({ label: 'Otra vez', icon: 'recargar', variant: 'secondary', dataset: { act: 'otra-vez' }, onClick: start }), Button({ label: 'Volver a la clase', icon: 'check', dataset: { act: 'acabar' }, onClick: leave })];
    ctx.sfx.play('achievement');
    if (board.secret) {
      const secret = shownWord(board.secret), art = secretRevealArt({ word: secret, phrase: '¡Qué bien lo habéis hecho!', map: board.map, title: secret.includes(' ') ? '¡El mensaje secreto!' : '¡La palabra secreta!', place: 'Trabajo en equipo', from: b.art.secretRects(), actions: actions() });
      el.append(art.el); art.play();
      art.el.querySelector('[data-act="acabar"]')?.focus({ preventScroll: true });
      if (ctx.tts.enabled) ctx.tts.speak(`¡${secret.toLowerCase()}!`);
      return;
    }
    b.setHelps(h('div.pzc__fin', { role: 'status' }, h('p', '¡Crucigrama terminado!'), h('div', actions())));
    b.el.classList.add('es-terminado');
    b.el.querySelector('[data-act="acabar"]')?.focus({ preventScroll: true });
  }

  /* ───────── empezar ───────── */
  function start() {
    b?.destroy(); ended = false; play = together(board);
    b = CrosswordBoard(ctx, { view: play.view(), map: board.map, zone: 1, header: Head(), helps: helpBox, onWord: async (row, word) => { after(play.word(row, word)); }, onSelect: () => paintHelps() });
    mount(el, b.el); paintHelps(); b.start();
  }
  function Empty(title, text, action = null) {
    mount(el, h('div.pzc__vacia', EmptyState({ guide: 'lumi', kind: 'resultados', size: 180, title, text, action: action ?? Button({ label: 'Volver a la clase', icon: 'clase', dataset: { act: 'volver' }, onClick: leave }) })));
    el.querySelector('button')?.focus({ preventScroll: true });
  }
  async function load() {
    mount(el, h('p.pzc__espera', { role: 'status' }, 'Colocando las fichas…'));
    try {
      const got = await ctx.api.get(url, { signal: ctx.signal });
      ({ board } = got); groupId = got.groupId ?? groupId;
      start();
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.status === 404) Empty('Este crucigrama ya no está', 'Puede que se haya borrado.'); else Empty('No hemos podido cargar esto', ctx.api.messageOf(e), Button({ label: 'Reintentar', icon: 'recargar', onClick: load }));
    }
  }
  load();
  return { el };
}

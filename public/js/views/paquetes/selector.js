// TriviGalaxia — «Elegir una imagen»: el diálogo del editor para poner un dibujo del juego o una foto en una pregunta.
//
//   openImagePicker(ctx, { onPick(image, i), file })                    una imagen para la pregunta
//   openImagePicker(ctx, { slots: [img|null, …], index, words, onPick, file })  las respuestas (o las tarjetas) seguidas, sin cerrar entre una y otra
//   pickCardImages(ctx, { images, texts, max, index, words, file, onChange(i) })   lo mismo, guardando la imagen y su nombre en esas dos listas
//
// `words` = { all: 'Las 4 respuestas', one: 'respuesta' }: cómo se llaman los huecos (por defecto, respuestas).
// `image` = { ref, src, w, h, name } (name: null en las fotos). `file`: una foto ya elegida (pegada o arrastrada al formulario).
// Dos caminos: «Dibujos del juego» (paquetes/biblioteca.js) y «Subir una foto» (paquetes/foto.js). En cualquiera de los dos
// se puede pegar una imagen o soltarla encima.

import { h, fx, fmtNumber, plural } from '/js/core/dom.js';
import { Button, Segmented, openModal, toast } from '/js/ui/index.js';
import { glyph, ANSWER_SHAPES } from '/js/ui/glyphs.js';
import { icon } from '/js/art/index.js';
import { loadLibrary, searchLibrary, libraryCategories, libraryName } from './biblioteca.js';
import { readPhoto, preparePhoto, uploadPhoto, imageFrom, PhotoError } from './foto.js';
import { cleanText, isAbort, errorText } from './comun.js';

const PAGE = 96;                                     // dibujos que se pintan de cada vez al bajar
const LETTERS = ['a', 'b', 'c', 'd'];
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
let lastSource = 'dibujos';                          // se recuerda mientras dura la visita

const ANSWERS = { all: 'Las 4 respuestas', one: 'respuesta' };
/** Texto que pone el servidor a una foto sin texto: si se cambia la foto por un dibujo, no hay nada escrito que conservar. */
const AUTO_TEXT = /^Foto [1-5](?: \(\d\))?$/;

/** Las que faltan, seguidas, o solo la que se quiere cambiar. El texto se rellena con el nombre del dibujo, salvo que el profe haya escrito el suyo. */
export function pickCardImages(ctx, { images, texts, max, index, words, file = null, onChange }) {
  return openImagePicker(ctx, { slots: images, texts, index, words, file, onPick: (img, i) => {
    const oldName = images[i] && libraryName(images[i].ref);
    const text = cleanText(texts[i]);
    images[i] = img;
    if (!text || text === oldName || AUTO_TEXT.test(text)) texts[i] = (img.name ?? '').slice(0, max);
    onChange(i);
  } });
}

export function openImagePicker(ctx, { slots = null, texts = null, index = 0, words = ANSWERS, onPick, file = null }) {
  const many = !!slots;
  const images = many ? [...slots] : [null];
  const replacing = many && !!images[index];         // se abrió para cambiar una que ya estaba: con una basta
  let current = index, source = file ? 'foto' : lastSource, photo = null, closed = false;
  const abort = new AbortController();

  /* ---------- las respuestas o las tarjetas ---------- */
  const strip = many ? h('div.pqi__slots', { role: 'group', style: { '--slots': images.length }, aria: { label: words.all } }) : null;
  const shape = (i) => (words === ANSWERS ? h('span', { class: ['pqe-opt__shape', `pqe-opt__shape--${LETTERS[i]}`], aria: { hidden: 'true' } }, glyph(ANSWER_SHAPES[i])) : null);
  const written = (i) => cleanText(texts?.[i] ?? '');       // lo que ya ha escrito el profe dice qué imagen toca
  const name = words.one[0].toUpperCase() + words.one.slice(1);
  function paintSlots() {
    if (!many) return;
    strip.replaceChildren(...images.map((img, i) => h('button', {
      type: 'button', class: ['pqi__slot', { 'is-current': i === current }], aria: { current: i === current ? 'true' : undefined, label: `${name} ${i + 1}${written(i) ? `, ${written(i)}` : ''}: ${img ? img.name ?? 'foto' : 'sin imagen'}` },
      'on:click': () => { ctx.sfx.play('select'); current = i; paintSlots(); paintTitle(); },
    }, shape(i), img ? h('img.pqi__slot-img', { src: img.src, alt: '' }) : h('span', { class: written(i) ? 'pqi__slot-text' : 'pqi__slot-n', aria: { hidden: 'true' } }, written(i) || String(i + 1)))));
  }
  const paintTitle = () => modal.setTitle(many ? `Imagen de la ${words.one} ${current + 1}` : 'Imagen de la pregunta');

  function pick(image) {
    if (many && images.some((other, i) => i !== current && other?.ref === image.ref)) {
      toast(`Esa imagen ya está en otra ${words.one}. Elige una distinta.`, { type: 'info', id: 'pqi-repetida' });
      return;
    }
    images[current] = image;
    onPick(image, current);
    ctx.sfx.play('pop');
    const next = many && !replacing ? images.map((_, n) => (current + n) % images.length).find((i) => !images[i]) : undefined;
    if (next === undefined) { modal.close('hecho'); return; }
    current = next;
    paintSlots(); paintTitle();
    fx.bump(strip.children[current]);
    library.refresh();
    if (source === 'foto') upload.focusFirst();
  }

  /* ---------- dibujos o foto ---------- */
  const tabs = Segmented({
    label: 'De dónde sale la imagen', value: source, fill: true, class: 'pqi__source',
    options: [{ value: 'dibujos', label: 'Dibujos del juego', icon: 'imagen' }, { value: 'foto', label: 'Subir una foto', icon: 'camara' }],
    onChange: (v) => show(v),
  });
  const pane = h('div.pqi__pane');
  const library = LibraryPane(ctx, { onPick: pick, used: () => images.filter((img, i) => img && i !== current).map((img) => img.ref), toOther: () => show('foto', { focus: true }) });
  const upload = PhotoPane(ctx, { signal: abort.signal, onPick: pick, onPhoto: (p) => { photo?.close(); photo = p; } });
  function show(next, { focus = false } = {}) {
    source = lastSource = next;
    if (tabs.value !== next) tabs.setValue(next);
    pane.replaceChildren(next === 'foto' ? upload : library);
    if (focus) (next === 'foto' ? upload : library).focusFirst();
  }

  const modal = openModal({
    title: ' ', size: 'xl', align: 'left', class: 'pqi-modal',
    content: h('div.pqi', strip, tabs, pane),
    onClose: () => { closed = true; abort.abort(); library.destroy(); photo?.close(); document.removeEventListener('paste', onPaste); },
  });
  function take(f) {
    if (!f || closed) return false;
    show('foto'); upload.open(f);
    return true;
  }
  const onPaste = (e) => { if (take(imageFrom(e.clipboardData))) e.preventDefault(); };
  document.addEventListener('paste', onPaste);
  // Soltar un archivo fuera del recuadro haría que el navegador lo abriera y se fuera de la página: vale todo el diálogo.
  modal.backdrop.addEventListener('dragover', (e) => { e.preventDefault(); modal.el.classList.add('is-over'); });
  modal.backdrop.addEventListener('dragleave', (e) => { if (!modal.backdrop.contains(e.relatedTarget)) modal.el.classList.remove('is-over'); });
  modal.backdrop.addEventListener('drop', (e) => {
    e.preventDefault(); modal.el.classList.remove('is-over');
    if (e.dataTransfer.files.length && !take(imageFrom(e.dataTransfer))) { show('foto'); upload.fail('Eso no es una imagen. Elige una foto o un dibujo.'); }
  });

  paintSlots(); paintTitle();
  show(source, { focus: true });
  if (file) take(file);
  return modal;
}

/* ================================================================== */
/* Dibujos del juego (y sonidos: paquetes/sonidos.js)                   */
/* ================================================================== */

const DRAWINGS = {
  load: loadLibrary, one: 'dibujo', many: 'dibujos', title: 'Dibujos', placeholder: 'Busca: gato, volcán, bandera de Italia…', other: { label: 'Subir una foto', icon: 'camara' },
};

/**
 * Buscador, categorías y rejilla. `kind`: qué biblioteca es, con sus palabras (DRAWINGS). `item(it)`: la tarjeta de cada cosa, un
 * button.pqi__item (si no se da, un dibujo). `toOther`: el camino para quien no encuentra lo que busca.
 */
export function LibraryPane(ctx, { onPick, used = () => [], toOther, kind = DRAWINGS, item = null }) {
  let items = [], found = [], cat = null, painted = 0;
  const search = h('input.pqe-search__input', { type: 'search', placeholder: kind.placeholder, autocomplete: 'off', enterkeyhint: 'search', aria: { label: `Buscar un ${kind.one}` } });
  const clear = h('button.pqe-search__clear', { type: 'button', hidden: true, aria: { label: 'Borrar la búsqueda' }, 'on:click': () => { search.value = ''; run(); search.focus(); } }, glyph('close'));
  const cats = h('div.pqi__cats', { role: 'radiogroup', aria: { label: 'Categorías' } });
  const count = h('p.pqi__count', { role: 'status' });
  const grid = h('div.pqi__grid', { role: 'group', aria: { label: kind.title } });
  const end = h('div.pqi__end', { aria: { hidden: 'true' } });
  const scroller = h('div.pqi__scroll', grid, end);
  const el = h('div.pqi__library',
    h('div.pqe-search', h('span.pqe-search__icon', { aria: { hidden: 'true' } }, icon('buscar', { size: 20 })), search, clear),
    cats, count, scroller);
  const more = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) paintMore(); }, { root: scroller, rootMargin: '400px' });
  more.observe(end);

  function itemEl(item) {
    const img = h('img', { src: item.src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
    const el = h('button.pqi__item', { type: 'button', tabindex: '-1', dataset: { ref: item.ref }, 'on:click': () => onPick({ ref: item.ref, src: item.src, w: img.naturalWidth || 1, h: img.naturalHeight || 1, name: item.name }) },
      h('span.pqi__item-art', img), h('span.pqi__item-name', item.name));
    return el;
  }
  function paintMore() {
    if (painted >= found.length) return;
    const taken = new Set(used());
    grid.append(...found.slice(painted, painted + PAGE).map((it) => { const n = (item ?? itemEl)(it); n.classList.toggle('is-used', taken.has(it.ref)); return n; }));
    painted = Math.min(found.length, painted + PAGE);
    if (!grid.querySelector('[tabindex="0"]') && grid.firstChild) grid.firstChild.tabIndex = 0;
  }
  function run() {
    clear.hidden = !search.value;
    found = searchLibrary(items, search.value, cat);
    painted = 0; grid.replaceChildren(); scroller.scrollTop = 0;
    count.textContent = found.length ? plural(found.length, kind.one, kind.many) : '';
    if (found.length) { paintMore(); return; }
    const other = cat && searchLibrary(items, search.value).length;
    grid.append(h('div.pqi__none',
      h('p', `No hay ningún ${kind.one} de «${search.value.trim()}»${other ? ` en ${cat}` : ''}.`),
      other ? Button({ label: `Buscar en todos (${fmtNumber(other)})`, icon: 'buscar', variant: 'secondary', size: 'sm', onClick: () => { setCat(null); search.focus(); } })
        : Button({ ...kind.other, variant: 'secondary', size: 'sm', onClick: toOther })));
  }

  function setCat(name) {
    cat = name;
    for (const c of cats.children) { const on = c.dataset.cat === (name ?? ''); c.setAttribute('aria-checked', String(on)); c.tabIndex = on ? 0 : -1; }
    run();
  }
  const catChip = (name, n) => h('button.pqi__cat', { type: 'button', role: 'radio', dataset: { cat: name ?? '' }, 'on:click': () => { ctx.sfx.play('select'); setCat(name); } }, name ?? 'Todos', h('b', fmtNumber(n)));
  cats.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const list = [...cats.children], next = list[(list.indexOf(document.activeElement) + dir + list.length) % list.length];
    next.click(); next.focus();
  });

  search.addEventListener('input', run);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && search.value) { e.stopPropagation(); clear.click(); }
    else if ((e.key === 'Enter' || e.key === 'ArrowDown') && grid.querySelector('.pqi__item')) { e.preventDefault(); focusItem(grid.firstChild); }
  });
  // Por la rejilla se anda con las flechas: con el tabulador harían falta cientos de pulsaciones.
  function focusItem(item) {
    if (!item) return;
    const before = grid.querySelector('[tabindex="0"]');
    if (before) before.tabIndex = -1;
    item.tabIndex = 0; item.focus();
  }
  grid.addEventListener('keydown', (e) => {
    const all = [...grid.querySelectorAll('.pqi__item')], i = all.indexOf(e.target);
    if (i < 0) return;
    const cols = all.filter((n) => n.offsetTop === all[0].offsetTop).length;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0) search.focus(); else focusItem(all[Math.min(to, all.length - 1)]);
  });

  async function load() {
    grid.replaceChildren(...Array.from({ length: 18 }, () => h('span.pqi__item.is-loading', { aria: { hidden: 'true' } })));
    count.textContent = `Cargando los ${kind.many}…`;
    try { items = await kind.load(); } catch {
      count.textContent = '';
      grid.replaceChildren(h('div.pqi__none', h('p', `No hemos podido cargar los ${kind.many}.`), Button({ label: 'Reintentar', icon: 'recargar', variant: 'secondary', size: 'sm', onClick: load })));
      return;
    }
    cats.replaceChildren(catChip(null, items.length), ...libraryCategories(items).map((c) => catChip(c.name, c.count)));
    setCat(null);
  }
  load();

  /** Tras elegir una: marca las usadas y deja la búsqueda lista para escribir encima (o seguir con la misma). */
  el.refresh = () => {
    const taken = new Set(used());
    for (const n of grid.querySelectorAll('.pqi__item')) n.classList.toggle('is-used', taken.has(n.dataset.ref));
    if (finePointer() && el.isConnected) { search.focus(); search.select(); }
  };
  el.focusFirst = () => { if (finePointer()) requestAnimationFrame(() => search.focus()); };       // en táctil no se abre el teclado sin pedirlo
  el.destroy = () => more.disconnect();
  return el;
}

/* ================================================================== */
/* Subir una foto                                                       */
/* ================================================================== */

function PhotoPane(ctx, { signal, onPick, onPhoto }) {
  let photo = null, blob = null, turns = 0, url = null, ticket = 0;
  const input = (capture) => {
    const el = h('input', { type: 'file', accept: 'image/*', hidden: true, attrs: capture ? { capture: 'environment' } : {} });
    el.addEventListener('change', () => { const f = el.files[0]; el.value = ''; if (f) open(f); });
    return el;
  };
  const files = input(false), camera = input(true);
  const problem = h('p.pqi__problem', { role: 'alert', hidden: true });
  const stage = h('div.pqi__stage', { tabindex: '-1' });
  const el = h('div.pqi__photo', files, camera, stage, problem,
    h('p.pqi__care', { role: 'note' }, icon('escudo', { size: 26 }), h('span', h('b', 'No subas fotos en las que se reconozca a alumnos.'), ' Las ve cualquiera que juegue el paquete o tenga el enlace de la imagen.')));

  const fail = (text) => { problem.replaceChildren(glyph('warn'), h('span', text)); problem.hidden = false; ctx.sfx.play('error'); fx.wiggle(problem); };
  const pickBtn = Button({ label: 'Elegir una foto', icon: 'subir', variant: 'primary', attrs: { 'data-pqi': 'elegir' }, onClick: () => files.click() });
  function stepSource() {
    const touch = window.matchMedia('(any-pointer: coarse)').matches;
    stage.replaceChildren(h('div.pqi__drop',
      icon('imagen', { size: 72 }),
      h('div.pqi__buttons', pickBtn, touch ? Button({ label: 'Hacer una foto', icon: 'camara', variant: 'secondary', attrs: { 'data-pqi': 'camara' }, onClick: () => camera.click() }) : null),
      finePointer() ? h('p', 'También puedes arrastrarla hasta aquí o pegarla con Ctrl + V.') : null));
  }

  async function open(file) {
    const mine = ++ticket;
    problem.hidden = true;
    wait('Preparando la foto…');
    try {
      const next = await readPhoto(file);
      if (mine !== ticket || signal.aborted) { next.close(); return; }
      photo = next; onPhoto(next); turns = 0;
      await prepare(mine);
    } catch (e) { if (mine === ticket) { stepSource(); fail(messageFor(e)); pickBtn.focus(); } }
  }
  async function prepare(mine) {
    const next = await preparePhoto(photo, turns);
    if (mine !== ticket || signal.aborted) return;
    blob = next;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    stepPreview();
  }
  function stepPreview() {
    const use = Button({ label: 'Usar esta foto', icon: 'check', variant: 'primary', attrs: { 'data-pqi': 'usar' }, onClick: send });
    stage.replaceChildren(h('div.pqi__preview',
      h('img', { src: url, alt: 'La foto que has elegido' }),
      h('div.pqi__buttons', use,
        Button({ label: 'Girar', icon: 'recargar', variant: 'secondary', attrs: { 'data-pqi': 'girar' }, onClick: () => { turns = (turns + 1) % 4; prepare(++ticket).catch((e) => fail(messageFor(e))); } }),
        Button({ label: 'Elegir otra', variant: 'ghost', onClick: () => { ticket++; problem.hidden = true; stepSource(); pickBtn.focus(); } }))));
    use.focus({ preventScroll: true });
  }
  async function send() {
    const mine = ++ticket;
    problem.hidden = true;
    wait('Subiendo la foto…');
    try {
      const image = await uploadPhoto(ctx, blob, signal);
      if (mine !== ticket || signal.aborted) return;
      onPick({ ...image, name: null });
      stepSource();
    } catch (e) {
      if (isAbort(e) || mine !== ticket) return;
      stepPreview();                                 // la foto sigue ahí: se puede reintentar con el mismo botón
      fail(messageFor(e));
    }
  }
  const messageFor = (e) => (e instanceof PhotoError ? e.message : errorText(ctx, e));
  /** Al quitar los botones el foco se queda en el diálogo (si no, Escape y el tabulador dejarían de funcionar). */
  function wait(text) {
    stage.replaceChildren(h('div.pqi__busy', { role: 'status' }, h('span.pqi__bar', { aria: { hidden: 'true' } }), text));
    stage.focus({ preventScroll: true });
  }

  signal.addEventListener('abort', () => { ticket++; if (url) URL.revokeObjectURL(url); });
  stepSource();
  el.open = open;
  el.fail = (text) => { stepSource(); fail(text); };
  el.focusFirst = () => requestAnimationFrame(() => pickBtn.focus());
  return el;
}

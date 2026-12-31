// Mis clases · «Dibuja y adivina» · «MÁS» (docs/DIBUJA.md §8 y §10): cuándo puede jugar la clase, y las listas de palabras del profe.
//
//   openClass(ctx, { S, onAgain, onChange })     onAgain: «Repartir otra vez», si hay mesas abiertas · onChange(): han cambiado las listas o cuándo se juega
//   PlayBox(ctx, { S, onChange }) · ListsBox(ctx, { S, onChange, show(nodo, título) })     las dos partes, también para la página con el juego apagado
import { h, mount, plural } from '/js/core/dom.js';
import { Button, IconButton, Segmented, TextField, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { LIST, WHY, readList } from '/shared/clasicos/dibuja/lista.js';

const PLAY = [{ value: 'always', label: 'siempre' }, { value: 'tables', label: 'solo cuando yo abra mesas' }, { value: 'never', label: 'nunca' }];
/** Lo que no ha valido, con su porqué. */
const droppedEl = (dropped) => (dropped.length ? h('div.dib-lista__no', h('b', dropped.length === 1 ? 'Esta no vale:' : 'Estas no valen:'), h('ul', dropped.map((d) => h('li', h('b', `${d.word}: `), WHY[d.why] ?? '')))) : null);

export function PlayBox(ctx, { S, onChange }) {
  const seg = Segmented({ label: 'Tu clase puede jugar', options: PLAY, value: S.play, fill: true, async onChange(play) {
    const was = S.play; S.play = play;
    try { S.play = (await ctx.api.patch(`/draw/groups/${S.group.id}`, { play })).play ?? play; } catch (e) { S.play = was; toast.error(ctx.api.messageOf(e), { id: 'dib-profe' }); }
    seg.setValue(S.play); onChange();
  } });
  return h('section.dib-mas__p', h('h3', 'Tu clase puede jugar'), seg);
}

export function ListsBox(ctx, { S, onChange, show }) {
  const host = h('section.dib-mas__l');
  let full = null, crosswords = null, offer = () => {};        // las listas con sus palabras · sus crucigramas: null, aún no se sabe · los ofrece en la lista que esté abierta
  async function load() {
    try { ({ lists: full } = await ctx.api.get('/draw/lists', { signal: ctx.signal })); paint(); } catch (e) { if (e.name !== 'AbortError') mount(host, h('h3', 'Mis listas'), h('p', { role: 'alert' }, ctx.api.messageOf(e)), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', onClick: load })); }
    // Sin crucigramas suyos, o sin deberes en esta versión, no se ofrece
    ctx.api.get('/assignments/words', { signal: ctx.signal }).then((r) => { crosswords = r.list?.length ? r.list : null; offer(); }, () => {});
  }
  const tell = () => { S.lists = full.map((l) => ({ id: l.id, name: l.name, count: l.words.length })); if (S.config.list && !full.some((l) => l.id === S.config.list)) S.config = { ...S.config, list: null }; onChange(); };
  function paint() {
    mount(host, h('h3', 'Mis listas'), h('p.dib-mas__n', full.length ? 'Se eligen en «¿A qué jugáis?», con «Palabras de clase». Solo las ves tú.' : 'Pon aquí tus palabras y tu clase juega con ellas. Solo las ves tú.'),
      full.length ? h('ul', full.map((l) => h('li', h('button', { type: 'button', aria: { label: `Cambiar la lista ${l.name}` }, 'on:click': () => edit(l) }, h('b', l.name), h('small', plural(l.words.length, 'palabra', 'palabras'))), IconButton({ icon: 'close', label: `Borrar la lista ${l.name}`, size: 'sm', round: true, variant: 'ghost', onClick: () => drop(l) })))) : null,
      full.length < LIST.kept ? Button({ label: 'Lista nueva', icon: 'editar', variant: 'info', dataset: { act: 'lista-nueva' }, onClick: () => edit(null) }) : h('p.dib-mas__n', `Ya tienes ${LIST.kept}. Para hacer otra, borra una.`));
  }
  async function drop(l) {
    if (!(await confirmDialog({ title: `¿Borrar «${l.name}»?`, message: 'Tu clase ya no podrá jugar con ella.', confirmLabel: 'Borrar', cancelLabel: 'Dejarla', danger: true }))) return;
    try { await ctx.api.del(`/draw/lists/${l.id}`); full = full.filter((x) => x !== l); tell(); paint(); host.querySelector('button')?.focus(); } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'dib-profe' }); }
  }
  /** Escribir o pegar. Se va diciendo lo que vale y lo que no; al guardar lo vuelve a mirar el servidor. */
  function edit(l) {
    const name = TextField({ label: 'Nombre', value: l?.name ?? '', maxLength: LIST.name, placeholder: 'El ciclo del agua', onInput: check }), area = h('textarea.dib-lista__t', { rows: 9, spellcheck: 'true', maxlength: String(LIST.paste), aria: { label: 'Tus palabras, una por línea' }, placeholder: 'Pega aquí tus palabras, una por línea.', 'on:input': check });
    const count = h('p.dib-lista__n', { role: 'status' }), bad = h('div'), save = Button({ label: 'Guardar', icon: 'check', size: 'lg', dataset: { act: 'guardar-lista' }, onClick: store });
    area.value = l?.words.join('\n') ?? '';
    let rude = [];                                             // lo que ha quitado el servidor
    const back = () => show(null);
    function check() {
      const { words, dropped } = readList(area.value), n = words.length, all = [...dropped, ...rude.filter((r) => area.value.includes(r.word))];
      count.textContent = !n ? `De ${LIST.min} a ${LIST.max} palabras.` : `${plural(n, 'palabra', 'palabras')}. ${n < LIST.min ? `Faltan ${LIST.min - n} para poder jugar.` : n < LIST.advice ? 'Con pocas, se repetirán.' : ''}`;
      count.classList.toggle('es-falta', n > 0 && n < LIST.min); bad.replaceChildren(...[droppedEl(all)].filter(Boolean)); save.setDisabled(n < LIST.min || !name.value.trim());
    }
    async function store() {
      const body = { name: name.value.trim(), text: area.value };
      try {
        const { list, dropped } = await (l ? ctx.api.put(`/draw/lists/${l.id}`, body) : ctx.api.post('/draw/lists', body));
        full = l ? full.map((x) => (x.id === list.id ? list : x)) : [...full, list]; l = list; tell(); paint();
        toast(`«${list.name}» tiene ${plural(list.words.length, 'palabra', 'palabras')}.${dropped.length ? ` ${dropped.length === 1 ? 'Una no valía' : `${dropped.length} no valían`}.` : ''}`, { type: 'success', id: 'dib-profe' });
        back();
      } catch (e) { rude = e.details?.dropped ?? rude; check(); if (e.details?.field === 'name') name.setError(e.message); else { count.textContent = ctx.api.messageOf(e); count.classList.add('es-falta'); } }
    }
    const bring = Button({ label: 'Traer de Tus crucigramas', icon: 'crucigrama', variant: 'secondary', size: 'sm', dataset: { act: 'traer' }, onClick: () => {
      const w = openModal({ title: 'Tus crucigramas', size: 'md', content: h('ul.dib-mas__l.dib-traer', crosswords.map((one) => h('li', h('button', { type: 'button', 'on:click': () => { const old = area.value.trimEnd(); area.value = `${old}${old ? '\n' : ''}${one.words.map((x) => x.word.toLocaleLowerCase('es')).join('\n')}`; w.close(); check(); area.focus(); } }, h('b', one.words.slice(0, 4).map((x) => x.word).join(', ')), h('small', plural(one.words.length, 'palabra', 'palabras')))))) });
    } });
    const side = h('div.dib-lista__d', count, bad, h('div.dib-lista__b', save, Button({ label: 'Volver', variant: 'secondary', size: 'lg', sound: 'back', onClick: back })));
    offer = () => { if (crosswords) side.prepend(bring); };       // pueden llegar con la lista ya abierta
    offer(); show(h('div.dib-lista', h('div.dib-lista__e', name, area), side), l ? l.name : 'Lista nueva');
    check(); (l ? area : name.querySelector('input')).focus();
  }
  load();
  return host;
}

export function openClass(ctx, { S, onAgain = null, onChange }) {
  const main = h('div.dib-mas'), other = h('div', { hidden: true });
  const show = (node, title) => { other.hidden = !node; main.hidden = Boolean(node); other.replaceChildren(...(node ? [node] : [])); m.setTitle(title ?? 'Tu clase'); if (!node) main.querySelector('[data-act="lista-nueva"]')?.focus(); };
  const m = openModal({ title: 'Tu clase', size: 'xl', class: 'dib-mas__v', align: 'left', content: [main, other] });
  mount(main, onAgain ? Button({ label: 'Repartir otra vez', icon: 'amigos', size: 'md', dataset: { act: 'otra-vez' }, onClick: () => { m.close(); onAgain(); } }) : null, PlayBox(ctx, { S, onChange }), ListsBox(ctx, { S, onChange, show }));
}

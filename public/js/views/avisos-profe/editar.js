// TriviGalaxia — EDITAR UNA PREGUNTA DEL JUEGO, en una ventana (docs/AVISOS.md §8). Se abre desde #/panel/preguntas y desde el botón de la pregunta, sin salir
// de la partida: por eso carga él solo su CSS y no toca nada de la pantalla de debajo.
//
//   const m = openQuestionEditor(ctx, { id, onDone(item) });      // `onDone`: se ha guardado, o ha vuelto a la original
//   m.closed · m.dirty (¿hay algo escrito sin guardar?) · m.leave() → Promise<boolean> (pregunta si lo hay; true: se ha cerrado)
//
// A la izquierda lo que se puede cambiar (`item.editable`) y a la derecha la vista previa de verdad. Reutiliza las piezas del editor de paquetes, con `fixed`.
// Datos: GET y PUT /api/teacher/questions/:id · DELETE …/fix. Los límites de los contadores, de GET /api/custom-packs.

import { h, mount, useCss, fx } from '/js/core/dom.js';
import { Button, EmptyState, PictureThumb, SkeletonRows, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { FORMAT_LIMITS, FORMAT_NAMES } from '/shared/formats.js';
import { CountedArea, CountedField, fieldLabel } from '../paquetes/comun.js';
import { Preview } from '../paquetes/previa.js';
import { ItemsBox, PairsBox } from '../paquetes/tarjetas.js';
import { WriteBox } from '../paquetes/escribir.js';
import { TapBox } from '../paquetes/tocar.js';
import { ClockBox } from '../paquetes/reloj.js';
import { PayBox } from '../paquetes/pagar.js';
import { ChoiceBox, TruthBox } from './respuestas.js';
import { carryOver, changeOf, draftOf } from './cambio.js';
import { TEXTS, newerItem, pathOf } from './comun.js';

const CSS = ['paquetes', 'paquete-editor', 'paquete-imagen', 'paquete-hacer', 'avisos-profe'].map((name) => `/css/views/${name}.css`);
const BOXES = { multiple: ChoiceBox, truefalse: TruthBox, match: PairsBox, order: ItemsBox, write: WriteBox, tap: TapBox, clock: ClockBox, pay: PayBox };

let limits = null;         // no cambian: se piden una vez. Sin ellos, los contadores no tienen tope y manda el servidor al guardar
const loadLimits = (ctx) => { limits ??= ctx.api.get('/custom-packs').then((all) => all.limits, () => { limits = null; return {}; }); return limits; };

export function openQuestionEditor(ctx, { id, onDone }) {
  let item = null, draft = null, base = null, L = {}, busy = false;
  let form = null, preview = null;

  const host = h('div.avp-ed', { aria: { busy: 'true' } }, SkeletonRows({ rows: 5 }));
  const cancel = Button({ label: 'Cancelar', variant: 'ghost', sound: 'back', dataset: { act: 'cancelar' }, onClick: () => m.leave() });
  const back = Button({ label: 'Volver a la original', icon: 'recargar', variant: 'secondary', dataset: { act: 'original' }, onClick: () => goBack() });
  const save = Button({ label: 'Guardar', icon: 'check', dataset: { act: 'guardar' }, onClick: () => send() });
  // No se cierra sola: ni Escape ni un clic fuera pueden tirar lo que se ha escrito.
  const m = openModal({ title: 'Editar la pregunta', align: 'left', size: 'xl', class: 'avp-ed-modal', dismissible: false, content: host, actions: [cancel], onClose: () => preview?.destroy() });
  m.el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); m.leave(); }
    else if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); if (form) send(); }
  });
  const isDirty = () => !!form && !!changeOf(draft, base, item.editable);
  Object.defineProperty(m, 'dirty', { get: isDirty });
  m.leave = async () => {
    if (busy) return false;
    if (isDirty() && !await confirmDialog({ title: '¿Cerrar sin guardar?', message: 'Se perderá lo que has escrito en esta pregunta.', confirmLabel: 'Cerrar sin guardar', cancelLabel: 'Seguir editando', danger: true })) return false;
    m.close();
    return true;
  };

  async function load() {
    try {
      const [res, max] = await Promise.all([ctx.api.get(pathOf(id)), loadLimits(ctx), ...CSS.map((href) => useCss(href))]);
      if (!m.isOpen) return;
      L = max;
      show(res.item);
      form?.focusFirst();
    } catch (e) {
      if (!m.isOpen) return;
      host.removeAttribute('aria-busy');
      mount(host, EmptyState({ kind: e.isNetwork ? 'conexion' : 'error', title: 'No hemos podido abrir la pregunta', text: ctx.api.messageOf(e), action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => { mount(host, SkeletonRows({ rows: 5 })); load(); } }) }));
    }
  }

  /** Pinta esa pregunta. `mine`: lo que ya se llevaba escrito. */
  function show(next, mine = null) {
    item = next;
    if (item.editPath) { showOwn(); return; }
    base = draftOf(item.question);
    draft = mine ?? structuredClone(base);
    preview?.destroy();
    preview = Preview(ctx, { pack: { packId: item.packId, name: item.packName, colors: item.colors, style: item.style } });
    form = Form();
    host.removeAttribute('aria-busy');
    mount(host, h('p.avp-ed__what', h('b', item.packName), ` · ${FORMAT_NAMES[item.t]} · ${DIFFICULTIES[item.d]?.name ?? ''}`), notices(), h('div.avp-ed__cols', form, h('div.avp-ed__prev', preview)));
    m.setActions([cancel, item.original ? back : null, save].filter(Boolean));
    form.paint(); preview.update(draft);
  }
  function showOwn() {
    form = null;
    host.removeAttribute('aria-busy');
    mount(host, h('p', 'Esta pregunta es de un paquete tuyo: se cambia en su editor de siempre.'), Button({ label: 'Editarla en tu paquete', icon: 'editar', href: item.editPath, attrs: { target: '_blank', rel: 'noopener' } }));
  }

  /* ---------- lo que hay que saber antes de tocarla ---------- */
  const Notice = (kind, ...content) => h('div.avp-aviso', { class: kind ? `avp-aviso--${kind}` : null, role: 'status' }, icon('info', { size: 22 }), h('div', content));
  const notices = () => [
    item.stale ? Notice('', h('p', TEXTS.stale), item.mine ? Button({ label: 'Poner lo que tenías', size: 'sm', variant: 'secondary', dataset: { act: 'mio' }, onClick: () => put(draftOf(item.mine)) }) : null) : null,
    item.state === 'off' ? Notice('', h('p', 'Está apagada: no le sale a nadie. Al guardar un cambio, vuelve a salir.')) : null,
    ...item.notes.length ? [h('p.avp-ed__notes', item.notes.join(' '))] : [],
  ];
  /** Cambia todo lo escrito por otra cosa. */
  function put(next) { draft = next; form.clear(); form.paint(); preview.update(draft); form.focusFirst(); }

  /* ================================================================ */
  /* Formulario                                                         */
  /* ================================================================ */
  function Form() {
    const can = (key) => item.editable.includes(key), changed = () => { alertBox.hidden = true; preview.update(draft); };
    const qField = CountedArea({ label: 'Pregunta', max: Math.min(L.questionMax ?? Infinity, FORMAT_LIMITS.q[item.t]), rows: 2, hint: '', class: 'pqe-form__q', onInput: (v) => { draft.q = v; changed(); }, onEnter: () => { if (box) box.focusFirst(); else xField.focus(); } });
    const altField = can('alt') ? CountedField({ label: '¿Qué se ve en el dibujo?', max: L.altMax, hint: 'Se lee en voz alta a quien no puede verlo. No des la respuesta.', onInput: (v) => { draft.alt = v; changed(); }, onEnter: () => xField.focus() }) : null;
    const xField = CountedArea({ label: 'Explicación', max: L.explanationMax, rows: 2, hint: 'Se enseña al ver la solución.', class: 'pqe-form__x', onInput: (v) => { draft.x = v; changed(); }, onEnter: () => save.focus() });
    const box = can('a') || can('o') || can('l') ? BOXES[item.t](ctx, { draft: () => draft, max: L.optionMax, fixed: item.t === 'tap' ? item.zones ?? [] : true, onChange: changed, onNext: () => xField.focus() }) : null;
    const alertBox = h('div.pqe-form__alert', { role: 'alert', hidden: true });
    const el = h('form.pqe-form.avp-ed__form', { novalidate: true, aria: { label: 'Editar la pregunta' }, 'on:submit': (e) => e.preventDefault() },
      h('div.pqe-form__fields', qField, altField ? h('div.avp-ed__img', PictureThumb(draft.img, { size: 'md', zoom: true, alt: draft.alt }), altField) : null, box, xField, alertBox));

    el.paint = () => { qField.value = draft.q; xField.value = draft.x; if (altField) altField.value = draft.alt; box?.paint(); };
    el.clear = () => { alertBox.hidden = true; for (const field of [qField, xField, altField]) field?.clearState(); box?.clear(); };
    el.focusFirst = () => qField.focus({ preventScroll: true });
    /** Algo que no es de ningún campo. Dentro y no en un aviso flotante, que en una pantalla baja taparía «Guardar». */
    el.say = (...texts) => { mount(alertBox, icon('info', { size: 22 }), h('div', texts.map((text) => h('p', text)))); alertBox.hidden = false; fx.wiggle(alertBox); };
    el.tell = (text) => { el.clear(); el.say(text); alertBox.scrollIntoView({ block: 'center' }); };
    /** Cada fallo, en su campo; el foco, al primero. Los que no tienen campo aquí, juntos abajo. */
    el.setErrors = (e) => {
      el.clear();
      const list = e.details?.errors?.length ? e.details.errors : [{ field: e.details?.field ?? null, message: e.message }], loose = [];
      let first = null;
      for (const one of list) {
        const [, name = null, at] = /^(\w+)(?:\[(\d+)\])?$/.exec(one.field ?? '') ?? [], index = one.index ?? (at === undefined ? null : Number(at)), opts = { quiet: !!first };
        const own = { q: qField, x: xField, alt: altField }[name];
        const node = own ? own.setError(one.message, opts) : name && box?.place(name, index, one.message, opts);
        if (node) first ??= node; else loose.push(name && fieldLabel(name) !== name ? `${fieldLabel(name)}: ${one.message}` : one.message);
      }
      if (loose.length) { el.say(...loose); if (!first) ctx.sfx.play('error'); }
      first?.focus?.({ preventScroll: true });
      (first ?? alertBox).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    return el;
  }

  /* ================================================================ */
  /* Guardar                                                            */
  /* ================================================================ */
  async function write(button, call, done) {
    if (busy) return;
    busy = true; button.setLoading(true); cancel.setDisabled(true); host.inert = true;
    let failed = null, res = null;
    try { res = await call(); } catch (e) { failed = e; }
    busy = false; button.setLoading(false); cancel.setDisabled(false); host.inert = false;
    if (!m.isOpen && failed) return;                            // la partida ha pasado a otra cosa y la ha cerrado
    if (!failed) {
      toast.success(h('span', h('b', done), h('br'), TEXTS.started), { id: 'pregunta', duration: 6000 });
      await m.close(res.item);                                  // cerrada del todo: quien la abrió ya puede poner el foco donde toque
      onDone?.(res.item);
      return;
    }
    const newer = newerItem(failed);
    if (newer) conflict(newer, failed);
    else if (failed.code === 'validation') form.setErrors(failed);
    else { ctx.sfx.play('error'); form.tell(failed.isNetwork ? 'No hay conexión: no se ha guardado. Lo que has escrito sigue aquí.' : ctx.api.messageOf(failed)); }
  }
  function send() {
    const change = changeOf(draft, base, item.editable);
    if (!change) { form.tell(item.state === 'off' ? 'No has cambiado nada. Si está bien así, enciéndela.' : 'No has cambiado nada todavía.'); return; }
    write(save, () => ctx.api.put(pathOf(id), { version: item.version, change }), TEXTS.saved);
  }
  async function goBack() {
    if (await confirmDialog(TEXTS.askBack)) write(back, () => ctx.api.del(`${pathOf(id)}/fix`, { body: { version: item.version } }), TEXTS.back);
  }
  /** Otro profe la ha cambiado mientras tanto: se enseña cómo ha quedado y lo escrito sigue puesto, encima de lo suyo. */
  function conflict(newer, error) {
    show(newer, carryOver(draft, base, draftOf(newer.question), newer.editable));
    const box = Notice('mal', h('p', h('b', error.message)), h('p', `«${newer.text}» ${newer.options?.length ? `${newer.options.join(' / ')}. ` : ''}`, h('b', 'Respuesta buena: '), `${newer.answer}. ${newer.explanation ?? ''}`),
      h('p', 'Lo que has escrito tú sigue abajo: si guardas, sale lo tuyo.'), Button({ label: 'Quedarme con la suya', size: 'sm', variant: 'secondary', dataset: { act: 'suya' }, onClick: () => { box.remove(); put(structuredClone(base)); } }));
    host.querySelector('.avp-ed__cols').before(box);
    box.tabIndex = -1; box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest' });
  }

  load();
  return m;
}

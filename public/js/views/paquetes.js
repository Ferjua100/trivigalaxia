// TriviGalaxia — MIS PAQUETES · #/paquetes
//
// Los paquetes de preguntas de un profe: verlos, crear uno nuevo con un asistente de dos pasos, ponerlos en la tienda con
// su precio (paquetes/tienda.js), duplicar, exportar (JSON/CSV), importar un archivo y borrar. El editor es #/paquetes/:id.
// Solo los profes los crean (docs/CONTROL.md §1.3). Un alumno que hizo alguno antes lo ve en solo lectura (mirar sus
// preguntas, descargarlo o borrarlo); si no tiene ninguno, se le explica y se le lleva a jugar.
// Composición (css/views/paquetes.css):
//
//   .pq
//     ScreenHeader                         acciones: «Importar» · «Crear paquete» (la acción principal)
//     .pq__grid
//       .pq__main                          esqueletos | Stage vacío (Lumi + ejemplo + ideas) | rejilla de .pq-card
//       aside.pq__side
//         Stage.pq-lumi                    Lumi con una frase según cómo estén los paquetes
//         Panel «¿Dónde se usan?»          tienda · deberes · modo clase · aviso si el control parental impide las salas
//         Panel «Lo que cabe»              límites del servidor: paquetes usados, preguntas por paquete, mínimos para jugar y para vender
//
// Datos: GET /api/custom-packs · POST /api/custom-packs · POST /:id/duplicate · DELETE /:id · GET /:id/export ·
//        POST /api/custom-packs/import (paquete nuevo desde un JSON exportado).

import { h, useCss, fx, fmtNumber, plural, wait } from '/js/core/dom.js';
import {
  ScreenHeader, Stage, Panel, Button, IconButton, LinkButton, SpeechBubble, ModeCard, ProgressBar, Skeleton, EmptyState, StatTile,
  QuestionCard, AnswerGrid, PictureThumb, OptionThumbs, FormatAnswer, openModal, alertDialog, toast,
} from '/js/ui/index.js';
import { SoundLine } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver docs/CLIENT.md §4.10 quater
import { createMascot, icon, lumiEl, ufoEl } from '/js/art/index.js';
import { packArt, StatusChip, DiffCounts, packStatus, CountedField, CountedArea, exportPack, readTextFile, ScaledGame, PALETTES, sameColors, MAX_FILE_BYTES, forgetMyPacks, isAbort, errorText } from './paquetes/comun.js';
import { StoreStrip } from './paquetes/tienda.js';
import { LookPicker } from './paquetes/aspecto.js';
import { openExportDialog } from './paquetes/exportar.js';
import { ReportList, errorsByRow, previewRows, detectFormat } from './paquetes/importar.js';
import * as jugable from './paquetes/jugable.js';
import * as importar from './paquetes/importar.js';   // con * y no por su nombre: una pestaña de la versión anterior puede tener en memoria el archivo de antes (docs/CLIENT.md §4.10 quater)

import { onControl, onPacksChanged } from '/js/core/control.js';
import { CONTROL } from '/shared/constants.js';
import { answerText, isNewFormat, rightAnswer } from '/shared/formats.js';

const IDEAS = ['Las tablas de multiplicar', 'Capitales de Europa', 'Animales de mi pueblo', 'El sistema solar', 'Verbos en inglés'];
const EJEMPLO = { text: '¿Cuál es el río más largo de la península ibérica?', options: ['El Ebro', 'El Tajo', 'El Duero', 'El Miño'] };

export default async function paquetes(ctx) {
  await useCss('/css/views/paquetes.css');
  const { api, sfx } = ctx;

  let D = null;                // GET /api/custom-packs → { packs, limits, styles, defaults, csvColumns }
  let shown = false;
  const lumi = createMascot({ size: '100%', mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bubble = SpeechBubble({ text: '¡Hola! Aquí guardas las preguntas para tus alumnos.', tail: 'left' });

  const fileInput = h('input.sr-only', { type: 'file', accept: '.json,.csv,.txt,application/json,text/csv,text/plain', tabindex: '-1', aria: { hidden: 'true' } });
  fileInput.addEventListener('change', () => { const f = fileInput.files?.[0]; fileInput.value = ''; if (f) importFile(f); });
  const importBtn = Button({ label: 'Importar', icon: 'subir', variant: 'ghost', class: 'pq-head__import', title: 'Crear un paquete a partir de un archivo', onClick: () => { if (roomLeft()) fileInput.click(); }, attrs: { 'data-focus-key': 'pq-importar' } });
  const createBtn = Button({ label: 'Crear paquete', icon: 'anadir', variant: 'primary', shine: true, sound: 'clickBig', class: 'pq-head__create', onClick: () => create(), attrs: { 'data-focus-key': 'pq-crear' } });
  importBtn.hidden = true; createBtn.hidden = true;
  const head = ScreenHeader({ title: 'Mis paquetes', icon: 'editar', back: '/jugar', subtitle: ctx.session.me?.isTeacher ? 'Tus propias preguntas, para clase, deberes y la tienda' : null, actions: [importBtn, createBtn], class: 'pq-head' });
  const main = h('div.pq__main', skeleton());
  const side = h('aside.pq__side', { aria: { label: 'Cómo funcionan los paquetes' } }, Skeleton({ variant: 'block', height: '8rem' }), Skeleton({ variant: 'block', height: '14rem' }));
  const grid = h('div.pq__grid', main, side);
  const el = h('section.view--wide.pq', head, grid, fileInput);

  function skeleton() {
    return h('div.pq-cards', { aria: { busy: 'true', label: 'Cargando tus paquetes' } }, Array.from({ length: 3 }, () => Skeleton({ variant: 'block', height: '13.5rem' })));
  }

  const limits = () => D.limits;
  const canRooms = () => (ctx.session.me?.permissions?.online ?? 'all') !== 'off';

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  async function load({ quiet = false, still = false } = {}) {
    if (!quiet && !D) main.replaceChildren(skeleton());
    try {
      const next = await api.get('/custom-packs', { signal: ctx.signal });
      if (still && JSON.stringify(next) === JSON.stringify(D)) return;
      D = next;
      if (!D.canEdit) { paintOld(); return; }
      grid.classList.remove('is-solo');
      paint({ still });
    } catch (e) {
      if (isAbort(e) || still) return;
      if (D) { toast.error(errorText(ctx, e)); return; }
      importBtn.hidden = true; createBtn.hidden = true;
      side.replaceChildren(); grid.classList.add('is-solo');
      main.replaceChildren(EmptyState({
        kind: e.isNetwork ? 'conexion' : 'error', title: 'No hemos podido cargar tus paquetes', text: errorText(ctx, e),
        action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => load() }),
      }));
    }
  }

  /* ================================================================ */
  /* Pintar                                                             */
  /* ================================================================ */
  function paint({ still = false } = {}) {
    const foco = still ? document.activeElement?.closest('[data-focus-key]')?.dataset.focusKey : null;
    const packs = D.packs;
    importBtn.hidden = false;
    createBtn.hidden = packs.length === 0;          // en vacío, la acción principal es el botón grande del escenario
    if (!packs.length) main.replaceChildren(emptyStage());
    else main.replaceChildren(h('div.pq-cards', { role: 'list', aria: { label: 'Tus paquetes' } }, packs.map(card)));
    paintSide();
    if (!still) animateIn();
    if (foco) el.querySelector(`[data-focus-key="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }

  /** El paquete ha cambiado de precio o de estado: se repinta solo su tarjeta. */
  function packChanged(pack) {
    const i = D.packs.findIndex((p) => p.id === pack.id);
    if (i < 0) return;
    const { questions, ...summary } = pack;
    D.packs[i] = summary;
    const old = main.querySelector(`.pq-card[data-id="${pack.id}"]`), foco = old?.contains(document.activeElement) || document.activeElement === document.body;
    const fresh = card(D.packs[i]);
    old?.replaceWith(fresh);
    if (foco) fresh.querySelector('.switch')?.focus({ preventScroll: true });
    paintSide();
  }

  /* ---------- un alumno: paquetes de antes, en solo lectura ---------- */
  function paintOld() {
    importBtn.hidden = true; createBtn.hidden = true;
    side.replaceChildren(); grid.classList.add('is-solo');
    if (!D.packs.length) {
      main.replaceChildren(EmptyState({
        art: lumiEl({ size: 170, mood: 'wave', animated: true }), title: 'Los paquetes los hacen los profes',
        text: 'Tu profe puede crear paquetes de preguntas y ponerlos en la tienda. ¡Mira si hay alguno!',
        action: h('div.pq-old__actions', Button({ label: 'Ir a la tienda', icon: 'tienda', href: '#/tienda?seccion=profe', attrs: { 'data-autofocus': '' } }), Button({ label: '¡A jugar!', icon: 'jugar', variant: 'secondary', href: '#/jugar' }), Button({ label: 'Soy profe', icon: 'adultos', variant: 'ghost', href: '#/adultos' })),
      }));
      return;
    }
    main.replaceChildren(
      h('p.pq-old__note', { role: 'note' }, icon('info', { size: 26 }), h('span', h('b', 'Ahora los paquetes los hacen los profes. '), 'Los tuyos siguen aquí: puedes ver sus preguntas, descargarlos o borrarlos, pero ya no se pueden cambiar ni jugar.')),
      h('div.pq-cards', { role: 'list', aria: { label: 'Tus paquetes' } }, D.packs.map(oldCard)));
  }
  function oldCard(pack) {
    return h('article.pq-card.panel.panel--glass', { role: 'listitem', dataset: { id: String(pack.id) } },
      h('div.pq-card__main', h('span.pq-card__art', { aria: { hidden: 'true' } }, packArt(pack, { size: null })),
        h('span.pq-card__text', h('h3.pq-card__name', pack.name), h('span.pq-card__desc', { class: { 'is-empty': !pack.description } }, pack.description || 'Sin descripción'))),
      h('div.pq-card__meta', h('span.pq-card__total', h('b', fmtNumber(pack.questionCount)), pack.questionCount === 1 ? ' pregunta' : ' preguntas'), DiffCounts(pack.questionCounts, { compact: true })),
      h('div.pq-card__foot',
        Button({ label: 'Ver', icon: 'ojo', variant: 'secondary', class: 'pq-card__edit', ariaLabel: `Ver las preguntas de «${pack.name}»`, onClick: () => showQuestions(pack), attrs: { 'data-focus-key': `pq-ver-${pack.id}` } }),
        h('div.pq-card__tools', { role: 'group', aria: { label: `Más acciones de «${pack.name}»` } },
          IconButton({ icon: 'descargar', label: `Descargar «${pack.name}»`, onClick: () => openExportDialog(ctx, pack) }),
          IconButton({ icon: 'borrar', label: `Borrar «${pack.name}»`, onClick: () => remove(pack) }))));
  }
  async function showQuestions(pack) {
    let full;
    try { full = (await api.get(`/custom-packs/${pack.id}`, { signal: ctx.signal })).pack; } catch (e) { if (!isAbort(e)) toast.error(errorText(ctx, e)); return; }
    const right = (q) => answerText(q, rightAnswer(q));
    const others = (q) => (q.t === 'multiple' ? q.o.filter((_, i) => i !== q.a) : []);
    openModal({
      title: pack.name, size: 'lg', align: 'left', class: 'pq-read-modal',
      content: full.questions?.length ? h('ol.pq-read', full.questions.map((q) => h('li', h('p.pq-read__q', q.q),
        q.image ? PictureThumb(q.image, { size: 'md', zoom: true }) : null,
        SoundLine(q),
        q.optionImages ? OptionThumbs({ images: q.optionImages, labels: q.o, correct: q.a }) : null,
        isNewFormat(q.t) && q.t !== 'write' ? FormatAnswer(jugable.shown(q), { correct: q.correct }) : h('p.pq-read__a', h('span.sr-only', 'Respuesta correcta: '), icon('check', { size: 18 }), h('span', right(q))),
        q.optionImages || !others(q).length ? null : h('p.pq-read__rest', `Otras respuestas: ${others(q).join(' · ')}`))))
        : h('p', 'Este paquete no tiene preguntas.'),
      actions: [],
    });
  }

  function animateIn() {
    fx.stagger([...main.querySelectorAll('.pq-card, .pq-empty'), ...side.children], { step: 55 });
  }

  /** Tarjeta de un paquete. */
  function card(pack) {
    const href = `#/paquetes/${pack.id}`;
    const name = h('h3.pq-card__name', pack.name);
    const dup = IconButton({ icon: 'copiar', label: `Duplicar «${pack.name}»`, onClick: () => duplicate(pack) });
    const exp = IconButton({ icon: 'descargar', label: `Exportar «${pack.name}»`, onClick: () => openExportDialog(ctx, pack) });
    const del = IconButton({ icon: 'borrar', label: `Borrar «${pack.name}»`, onClick: () => remove(pack) });
    return h('article.pq-card.panel.panel--glass', { role: 'listitem', dataset: { id: String(pack.id) } },
      h('a.pq-card__main', { href, 'on:click': () => sfx.play('click'), aria: { label: `Editar «${pack.name}»` }, dataset: { focusKey: `pq-abrir-${pack.id}` } },
        h('span.pq-card__art', { aria: { hidden: 'true' } }, packArt(pack, { size: null })),
        h('span.pq-card__text', name, h('span.pq-card__desc', { class: { 'is-empty': !pack.description } }, pack.description || 'Sin descripción'))),
      h('div.pq-card__meta',
        h('span.pq-card__total', h('b', fmtNumber(pack.questionCount)), pack.questionCount === 1 ? ' pregunta' : ' preguntas'),
        DiffCounts(pack.questionCounts, { compact: true })),
      StatusChip(pack, limits()),
      StoreStrip(ctx, pack, { onChange: packChanged }),
      h('div.pq-card__foot',
        Button({ label: 'Editar', icon: 'editar', variant: 'secondary', href, class: 'pq-card__edit', ariaLabel: `Editar «${pack.name}»` }),
        h('div.pq-card__tools', { role: 'group', aria: { label: `Más acciones de «${pack.name}»` } }, dup, exp, del)));
  }

  /** Estado vacío: Lumi, un ejemplo de pregunta tal como se verá, ideas para empezar y el botón grande. */
  function emptyStage() {
    const mini = ScaledGame({ label: `Ejemplo de pregunta: ${EJEMPLO.text}`, width: '46rem' },
      QuestionCard({ guide: 'lumi', text: EJEMPLO.text, category: 'Tu paquete', categoryIcon: packArt({ packId: 'custom:ejemplo', colors: PALETTES[1].colors, style: 'continents' }, { size: 30 }), difficulty: 2 }),
      AnswerGrid({ options: EJEMPLO.options, keys: false, sound: false, animateIn: false, keyHint: false }));
    ctx.onCleanup(() => mini.destroy());
    const big = Button({ label: 'Crear mi primer paquete', icon: 'anadir', size: 'lg', shine: true, sound: 'clickBig', class: 'pq-empty__cta', onClick: () => create(), attrs: { 'data-autofocus': '', 'data-focus-key': 'pq-primero' } });
    const eLumi = createMascot({ size: '100%', mood: 'wave' });
    ctx.onCleanup(() => eLumi.destroy());
    ctx.on(big, 'pointerenter', () => eLumi.setMood('cheer', 1400));
    return Stage({ class: 'pq-empty', aria: { label: 'Crea tu primer paquete' }, backdrop: [h('span.pq-empty__ufo', ufoEl({ size: null, animated: true, beam: false }))] },
      h('div.pq-empty__intro',
        h('div.pq-empty__lumi', eLumi.el),
        h('div.pq-empty__text',
          h('h2.pq-empty__title', '¡Crea tu primer paquete!'),
          SpeechBubble({ text: 'Escribe tus propias preguntas y úsalas en clase, en los deberes o ponlas en la tienda para tus alumnos.', tail: 'left' }))),
      h('div.pq-empty__body',
        h('figure.pq-empty__example', mini, h('figcaption', 'Así se verá una de tus preguntas')),
        h('div.pq-empty__start',
          h('ol.pq-empty__steps',
            h('li', h('b', 'Ponle nombre'), ' y elige su planeta.'),
            h('li', h('b', `Escribe ${limits().minQuestionsToPlay} preguntas`), ' o más, o impórtalas de una hoja de cálculo.'),
            h('li', h('b', '¡A jugar!'), ` En clase, en deberes o, con ${CONTROL.storeMinQuestions} preguntas, en la tienda.`)),
          big,
          LinkButton({ label: '¿Tienes un archivo? Impórtalo', onClick: () => fileInput.click() }))),
      h('div.pq-empty__ideas', { role: 'group', aria: { label: 'Ideas para empezar' } },
        h('span.pq-empty__ideas-label', '¿Sin ideas? Prueba con:'),
        IDEAS.map((idea) => h('button.pq-idea', { type: 'button', 'on:click': () => { sfx.play('click'); create({ name: idea }); } }, icon('planeta', { size: 20 }), h('span', idea)))));
  }

  function paintSide() {
    const packs = D.packs, L = limits();
    const ready = packs.filter((p) => p.playable).length;
    const pending = packs.find((p) => !p.playable);
    const allowed = canRooms();

    let phrase, mood = 'happy';
    if (!packs.length) { phrase = 'Con solo 5 preguntas ya puedes jugar tu paquete. ¡Se hace en un momento!'; mood = 'wave'; }
    else if (pending) { const st = packStatus(pending, L); phrase = pending.questionCount === 0 ? `«${pending.name}» está vacío. ¡Ábrelo y escribe la primera pregunta!` : st.muted ? `«${pending.name}» no se puede jugar hasta que se enciendan las preguntas con sonido en el Panel del profe.` : `A «${pending.name}» ${st.missing === 1 ? 'le falta 1 pregunta' : `le faltan ${st.missing} preguntas`} para poder jugarlo.`; mood = 'point'; }
    else if (!allowed) { phrase = 'Tus paquetes están listos para los deberes y la tienda. Para usarlos en clase hay que activar el juego online.'; mood = 'think'; }
    else if (packs.some((p) => p.store.canPublish && !p.store.on)) { phrase = `«${packs.find((p) => p.store.canPublish && !p.store.on).name}» ya se puede poner en la tienda. ¿Le ponemos precio?`; mood = 'point'; }
    else { phrase = ready === 1 ? '¡Tu paquete está listo! Úsalo en clase o en unos deberes.' : `¡Tienes ${ready} paquetes listos! Úsalos en clase o en unos deberes.`; mood = 'cheer'; }
    bubble.setText(phrase);
    if (!shown) bubble.classList.remove('anim-pop-in');
    lumi.setMood(mood);

    const locked = () => toast('El juego online está desactivado. Un adulto puede activarlo en la zona de adultos.', { type: 'info', icon: 'adultos', id: 'pq-permiso' });
    const where = Panel({ title: '¿Dónde se usan?', icon: 'online', pad: 'sm', class: 'pq-where' },
      h('p.pq-where__text', 'Tú los usas cuando quieras en el ', h('b', 'Modo clase'), ', en los ', h('b', 'deberes'), ' y en tus partidas. Los alumnos solo los ven si los pones ', h('b', 'en la tienda'), ': los compran con sus monedas y los juegan junto a sus planetas.'),
      h('div.pq-where__cards',
        ModeCard({ title: 'Tienda', sub: 'Así lo ven tus alumnos', tone: 'gold', size: 'row', art: 'tienda', href: '#/tienda?seccion=profe' }),
        ModeCard({ title: 'Deberes', sub: 'Desde «Mis clases»', tone: 'pink', size: 'row', art: 'mochila', href: '#/mis-clases' }),
        ModeCard({ title: 'Modo clase', sub: 'Para proyectar en el aula', tone: 'teal', size: 'row', art: 'clase', href: '#/clase', locked: !allowed, lockText: 'Desactivado', onLocked: locked })),
      allowed ? null : h('div.pq-where__blocked', { role: 'note' },
        icon('adultos', { size: 28 }),
        h('p', 'El control parental tiene desactivado el juego online. Puedes crear tus paquetes, mandarlos en deberes y ponerlos en la tienda, pero no usarlos en clase ni en salas.'),
        Button({ label: 'Zona de adultos', icon: 'adultos', variant: 'ghost', size: 'sm', href: '#/adultos' })));

    const full = packs.length >= L.maxPacks;
    const bar = ProgressBar({ value: packs.length / L.maxPacks, color: full ? 'warn' : 'accent', size: 'sm', ariaLabel: `Paquetes creados: ${packs.length} de ${L.maxPacks}` });
    const lim = Panel({ title: 'Lo que cabe', icon: 'mochila', pad: 'sm', class: 'pq-limits' },
      h('div.pq-limits__usage', h('span', 'Paquetes creados'), h('b.t-num', `${packs.length} / ${L.maxPacks}`)), bar,
      full ? h('p.pq-limits__full', { role: 'status' }, icon('info', { size: 18 }), h('span', 'Has llegado al máximo. Para crear otro, borra alguno que ya no uses.')) : null,
      h('ul.pq-limits__list',
        h('li', icon('misiones', { size: 22 }), h('span', 'Hasta ', h('b', `${fmtNumber(L.maxQuestions)} preguntas`), ' en cada paquete.')),
        h('li', icon('jugar', { size: 22 }), h('span', 'Con ', h('b', `${L.minQuestionsToPlay} preguntas`), ' ya se puede jugar.')),
        h('li', icon('tienda', { size: 22 }), h('span', 'Con ', h('b', `${CONTROL.storeMinQuestions} preguntas`), ', ponerlo en la tienda.')),
        h('li', icon('editar', { size: 22 }), h('span', `Preguntas de hasta ${L.questionMax} letras y respuestas de hasta ${L.optionMax}.`)),
        h('li', icon('escudo', { size: 22 }), h('span', 'Las palabras malsonantes no se pueden guardar.'))));

    // Sin paquetes, Lumi ya protagoniza el estado vacío: no la repetimos en el lateral.
    const sideLumi = packs.length ? [Stage({ class: 'pq-lumi', aria: { label: 'Lumi' } }, h('div.pq-lumi__art', lumi.el), bubble)] : [];
    side.replaceChildren(...sideLumi, where, lim);
  }

  /* ================================================================ */
  /* Acciones                                                           */
  /* ================================================================ */

  /** ¿Cabe otro paquete? Si no, lo explica. */
  function roomLeft() {
    if (!D || D.packs.length < limits().maxPacks) return true;
    alertDialog({ title: 'No caben más paquetes', icon: 'mochila', message: `Ya tienes ${limits().maxPacks} paquetes, que es el máximo. Borra alguno que ya no uses para crear otro.`, okLabel: 'Entendido' });
    return false;
  }

  /** Aspecto con el que empieza un paquete nuevo: uno que aún no tenga ninguno de los suyos, para que en la tienda no salgan todos iguales. */
  function freshLook({ colors, style }) {
    const n = D.packs.length;
    const free = PALETTES.find((p) => !D.packs.some((x) => sameColors(x.colors, p.colors))) ?? PALETTES[n % PALETTES.length];
    return { colors: colors ?? free.colors, style: style ?? D.styles[(D.styles.indexOf(D.defaults.style) + n) % D.styles.length] };
  }

  /** Asistente de dos pasos: nombre y descripción → aspecto del planeta. Devuelve el paquete creado o null. */
  function wizard(preset = {}) {
    return new Promise((resolve) => {
      const L = limits();
      let step = 0, created = null, busy = false;
      const name = CountedField({ label: '¿Cómo se llama?', value: preset.name ?? '', max: L.nameMax, placeholder: 'Los ríos de España', hint: `Entre ${L.nameMin} y ${L.nameMax} letras.`, autofocus: true, onEnter: () => go(1), onInput: sync });
      const desc = CountedArea({ label: '¿De qué va?', optional: true, value: preset.description ?? '', max: L.descriptionMax, rows: 2, placeholder: 'Repaso para el examen del jueves', hint: 'Una frase para acordarte de qué trata.', onEnter: () => go(1) });
      const ideas = h('div.pq-wiz__ideas', h('span.pq-wiz__ideas-label', 'Ideas:'), IDEAS.slice(0, 4).map((idea) => h('button.pq-idea.pq-idea--sm', { type: 'button', 'on:click': () => { sfx.play('select'); name.value = idea; sync(); name.focus(); } }, idea)));
      const look = LookPicker({ ...freshLook(preset), styles: D.styles });
      const dots = h('div.pq-wiz__steps', { aria: { hidden: 'true' } }, h('i'), h('i'));
      const stepLabel = h('p.pq-wiz__step', { role: 'status' });
      const pane = h('div.pq-wiz__pane');
      const body = h('div.pq-wiz', h('div.pq-wiz__top', stepLabel, dots), pane);
      const modal = openModal({ title: 'Nuevo paquete', size: 'lg', align: 'left', class: 'pq-wiz-modal', content: body, onClose: () => resolve(created) });

      const nextBtn = Button({ label: 'Siguiente', iconRight: 'next', onClick: () => go(1) });
      const backBtn = Button({ label: 'Atrás', icon: 'back', variant: 'ghost', onClick: () => go(0) });
      const cancelBtn = Button({ label: 'Cancelar', variant: 'ghost', onClick: () => modal.close() });
      const createB = Button({ label: 'Crear paquete', icon: 'check', sound: 'clickBig', attrs: { 'data-pq': 'crear-ya' }, onClick: submit });

      function sync() { nextBtn.setDisabled(name.length < L.nameMin); }
      function go(to) {
        if (to === 1 && name.length < L.nameMin) { name.setError(name.length === 0 ? 'Ponle un nombre a tu paquete.' : `El nombre es muy corto: mínimo ${L.nameMin} letras.`); name.focus(); return; }
        step = to;
        [...dots.children].forEach((d, i) => d.classList.toggle('is-on', i <= step));
        stepLabel.textContent = step === 0 ? 'Paso 1 de 2 · Nombre' : 'Paso 2 de 2 · Su planeta';
        if (step === 0) { pane.replaceChildren(name, ideas, desc); modal.setActions([cancelBtn, nextBtn]); requestAnimationFrame(() => name.focus()); }
        else { pane.replaceChildren(h('p.pq-wiz__hint', 'Elige los colores y la textura de su planeta. Así lo reconocerás al crear una sala.'), look); modal.setActions([backBtn, createB]); requestAnimationFrame(() => createB.focus()); }
        fx.fadeIn(pane, { duration: 220 });
        sync();
      }
      async function submit() {
        if (busy) return; busy = true;
        try {
          const payload = { name: name.value, ...look.value };
          if (desc.value.trim()) payload.description = desc.value;
          const res = await api.post('/custom-packs', payload);
          created = res.pack;
          modal.close();
        } catch (e) {
          if (isAbort(e)) return;
          const errs = e.details?.errors ?? (e.details?.field ? [{ field: e.details.field, message: e.message }] : []);
          const mine = errs.filter((x) => x.field === 'name' || x.field === 'description');
          if (mine.length) { go(0); for (const x of mine) (x.field === 'name' ? name : desc).setError(x.message); (mine[0].field === 'name' ? name : desc).focus(); }
          else if (e.details?.reason === 'max_packs') { modal.close(); await load({ quiet: true }); roomLeft(); }
          else toast.error(errorText(ctx, e));
        } finally { busy = false; }
      }
      go(0);
    });
  }

  async function create(preset = {}, then = null) {
    if (!D || !roomLeft()) return;
    const pack = await wizard(preset);
    if (!pack) return;
    sfx.play('unlock');
    if (then) ctx.store.set('paquetes:importar', then);
    ctx.navigate('/paquetes/:id', { params: { id: pack.id }, query: { nuevo: 1 } });
  }

  async function duplicate(pack) {
    if (!roomLeft()) return;
    try {
      const res = await api.post(`/custom-packs/${pack.id}/duplicate`);
      await load({ quiet: true });
      const node = main.querySelector(`.pq-card[data-id="${res.pack.id}"]`);
      if (node) { node.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); fx.popIn(node, { duration: 420 }); ctx.particles.sparks(node.querySelector('.pq-card__art'), { count: 14 }); }
      sfx.play('pop');
      toast.success(`Copia creada: «${res.pack.name}».`, { id: 'pq-dup', action: { label: 'Abrir', onClick: () => ctx.navigate('/paquetes/:id', { params: { id: res.pack.id } }) } });
    } catch (e) {
      if (isAbort(e)) return;
      if (e.details?.reason === 'max_packs') { await load({ quiet: true }); roomLeft(); } else toast.error(errorText(ctx, e));
    }
  }

  /** Borrado con confirmación seria: si tiene preguntas hay que escribir BORRAR. */
  function remove(pack) {
    const serious = pack.questionCount > 0, owners = pack.store?.owners ?? 0;
    let m, done = false;
    const word = serious ? CountedField({ label: 'Escribe BORRAR para confirmar', placeholder: 'BORRAR', hint: false, ariaLabel: 'Escribe BORRAR para confirmar', onInput: () => delBtn.setDisabled(!okWord()), onEnter: () => { if (okWord()) delBtn.press(); } }) : null;
    const okWord = () => !serious || word.value.trim().toUpperCase() === 'BORRAR';
    const delBtn = Button({
      label: 'Borrar para siempre', icon: 'borrar', variant: 'danger', attrs: { 'data-pq': 'borrar-ya' },
      onClick: async () => {
        if (!okWord() || done) return;
        try {
          const res = await api.del(`/custom-packs/${pack.id}`);
          done = true; forgetMyPacks();
          m.close();
          const node = main.querySelector(`.pq-card[data-id="${pack.id}"]`);
          if (node) await (fx.popOut(node, { duration: 220 }).finished ?? wait(220));
          toast.success(`«${pack.name}» se ha borrado.${res.refunded ? ` ${res.refunded === 1 ? 'Un alumno ha recuperado' : `${res.refunded} alumnos han recuperado`} sus monedas.` : ''}`, { id: 'pq-borrado', duration: res.refunded ? 7000 : undefined });
          await load({ quiet: true });
        } catch (e) {
          if (isAbort(e)) return;
          if (e.status === 404) { m.close(); await load({ quiet: true }); } else toast.error(errorText(ctx, e));
        }
      },
    });
    delBtn.setDisabled(!okWord());
    m = openModal({
      title: `¿Borrar «${pack.name}»?`, size: 'sm', role: 'alertdialog', class: 'pq-del-modal',
      hero: packArt(pack, { size: 110 }),
      content: h('div.pq-del',
        h('p', serious ? h('span', 'Se borrará el paquete con ', h('b', plural(pack.questionCount, 'pregunta', 'preguntas')), '. ') : 'Se borrará el paquete. ', h('b', 'No se puede deshacer.')),
        owners ? h('p.pq-del__owners', { role: 'note' }, icon('moneda', { size: 24 }), h('span', h('b', `${plural(owners, 'alumno lo tiene', 'alumnos lo tienen')}. `), `${owners === 1 ? 'Se quedará sin él y recuperará' : 'Se quedarán sin él y recuperarán'} las monedas que ${owners === 1 ? 'pagó' : 'pagaron'}. Si solo quieres que descanse, quítalo de la tienda.`)) : null,
        serious ? h('p.pq-del__tip', LinkButton({ label: 'Descargar antes una copia', onClick: async () => { try { await exportPack(ctx, pack, 'json'); toast.success('Copia descargada.', { id: 'pq-export' }); } catch (e) { if (!isAbort(e)) toast.error(errorText(ctx, e)); } } })) : null,
        word),
      actions: [Button({ label: 'No, conservarlo', variant: 'ghost', attrs: serious ? {} : { 'data-autofocus': '' }, onClick: () => m.close() }), delBtn],
    });
    if (word) word.input.setAttribute('data-autofocus', '');
  }

  /* ---------- importar un archivo como paquete nuevo ---------- */
  async function importFile(file) {
    if (!D || !roomLeft()) return;
    if (file.size > MAX_FILE_BYTES) { alertDialog({ title: 'Ese archivo pesa demasiado', icon: 'info', message: 'El máximo son 512 kB. Si es un paquete muy grande, pártelo en dos.', okLabel: 'Entendido' }); return; }
    let text;
    try { text = await readTextFile(file); } catch { toast.error('No hemos podido leer ese archivo.'); return; }
    if (detectFormat(text, file.name) === 'csv') {
      // Un CSV solo trae preguntas: primero se crea el paquete (con el nombre del archivo) y luego el editor las importa.
      const guess = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, limits().nameMax);
      toast('Un CSV solo trae preguntas. Ponle nombre al paquete y las importamos dentro.', { type: 'info', id: 'pq-csv', duration: 6000 });
      await create({ name: guess.charAt(0).toUpperCase() + guess.slice(1) }, { text, fileName: file.name });
      return;
    }
    await sendNewPack(text, false);
  }

  /**
   * Si ya tienes un paquete con el nombre del archivo (p. ej. al reimportar uno exportado), el nuevo se llama
   * «Nombre (2)», «Nombre (3)»… para que en la sala privada y en el modo clase se distingan. null = el del archivo vale.
   */
  function freeName(text) {
    let name;
    try { name = JSON.parse(text)?.name; } catch { return null; }
    if (typeof name !== 'string' || !name.trim()) return null;
    const key = (s) => String(s).trim().toLocaleLowerCase('es');
    const taken = new Set((D?.packs ?? []).map((p) => key(p.name)));
    const base = name.trim();
    if (!taken.has(key(base))) return null;
    const max = limits().nameMax;
    for (let n = 2; n < 1000; n++) {
      const tail = ` (${n})`;
      const candidate = base.slice(0, Math.max(1, max - tail.length)).trimEnd() + tail;
      if (!taken.has(key(candidate))) return candidate;
    }
    return null;
  }

  async function sendNewPack(text, onlyValid) {
    const closeBusy = toast('Importando el paquete…', { type: 'info', duration: 0, id: 'pq-importando', sound: false });
    try {
      const res = await api.post('/custom-packs/import', text, { query: { onlyValid: onlyValid ? 1 : 0, name: freeName(text) }, headers: { 'Content-Type': 'text/plain' }, timeout: 30000 });
      closeBusy();
      await load({ quiet: true });
      const node = main.querySelector(`.pq-card[data-id="${res.pack.id}"]`);
      if (node) { node.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); fx.popIn(node, { duration: 420 }); }
      sfx.play('achievement'); ctx.particles.confetti({ count: 60 }); lumi.setMood('celebrate', 2400);
      toast.success(`«${res.pack.name}» importado con ${plural(res.imported, 'pregunta', 'preguntas')}${res.invalid ? ` (${res.invalid} sin importar)` : ''}.`, { id: 'pq-importado', duration: 6000, action: { label: 'Abrir', onClick: () => ctx.navigate('/paquetes/:id', { params: { id: res.pack.id } }) } });
      const lost = importar.soundsLostText(res.soundsLost);
      if (lost) alertDialog({ title: 'Faltan grabaciones', icon: 'sonido-off', message: lost, okLabel: 'Entendido' });
    } catch (e) {
      closeBusy();
      if (isAbort(e)) return;
      if (e.details?.reason === 'import_errors') importReport(text, e);
      else if (e.details?.reason === 'max_packs') { await load({ quiet: true }); roomLeft(); }
      else alertDialog({ title: 'No se ha podido importar', icon: 'info', message: errorText(ctx, e), okLabel: 'Entendido' });
    }
  }

  /** Informe de errores del archivo (el paquete NO se ha creado) con la opción de importar solo las válidas. */
  function importReport(text, e) {
    const r = e.details;
    const pv = previewRows(text, 'json');
    let m;
    const actions = [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() })];
    if (r.valid > 0) actions.push(Button({ label: `Crear con las ${fmtNumber(r.valid)} válidas`, icon: 'check', attrs: { 'data-pq': 'importar-validas' }, onClick: async () => { m.close(); await sendNewPack(text, true); } }));
    m = openModal({
      title: 'El archivo tiene errores', size: 'xl', align: 'left', class: 'pq-imp-modal',
      content: h('div.pq-imp',
        h('p.pq-imp__lead', { role: 'status' }, 'No se ha creado nada todavía. ', r.valid > 0 ? 'Puedes crear el paquete solo con las preguntas que están bien, o corregir el archivo y volver a importarlo.' : 'Ninguna pregunta se puede importar: corrige el archivo y vuelve a intentarlo.'),
        h('div.pq-imp__tiles',
          StatTile({ icon: 'misiones', value: fmtNumber(r.total), label: 'preguntas', tone: 'info' }),
          StatTile({ icon: 'check', value: fmtNumber(r.valid), label: r.valid === 1 ? 'válida' : 'válidas', tone: 'ok' }),
          StatTile({ icon: 'cruz', value: fmtNumber(r.invalid), label: 'con errores', tone: 'bad' })),
        h('div.pq-imp__list', ReportList({ rows: pv.rows, errs: errorsByRow(r.errors), format: 'json', onlyErrors: true }))),
      actions,
    });
  }

  load();
  onControl(ctx, () => { if (D?.canEdit) load({ quiet: true, still: true }); });            // se apagan las preguntas con sonido
  onPacksChanged(ctx, () => { if (D?.canEdit) load({ quiet: true, still: true }); });       // otro profe lo apaga desde su panel
  ctx.onCleanup(ctx.store.subscribe('me', (me, prev) => {
    if (!D || !me) return;
    if (!!me.isTeacher !== !!prev?.isTeacher) load({ quiet: true });
    else if (D.canEdit && me.permissions?.online !== prev?.permissions?.online) paintSide();
  }));

  return {
    el,
    onShow() { shown = true; },
  };
}

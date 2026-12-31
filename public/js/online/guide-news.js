// TriviGalaxia — CELEBRAR UN GUÍA NUEVO (docs/GUIAS.md §6). La arranca online/global.js.
//
// Los que faltan por celebrar viven en el servidor (`notices.guides` de GET /api/me = `pending` de GET /api/guides) hasta que se cierra
// esta pantalla. Salen todos juntos, una sola vez, y nunca en mitad de una partida o una lección ni encima de otra cosa:
//   · al terminar una partida, la pantalla final llama a guideNews(rewards) cuando ya ha enseñado los premios. En una sala, con su `signal`: si
//     se pasa a otra cosa (la revancha), se quita sola y queda pendiente;
//   · lo demás (lo ya ganado antes, otro dispositivo, una misión que sube de nivel) espera a una pantalla tranquila, como online/gifts.js.
// Solo se dan por celebrados al pulsar un botón o Escape. Si la cierra un cambio de pantalla, o el dibujo no llega, sale en la siguiente
// pantalla tranquila. No cambia de guía por su cuenta: eso se elige aquí o en #/guias.
import { h, useCss, animate, reducedMotion, wait } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { api } from '/js/core/api.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { sfx } from '/js/audio/sfx.js';
import { particles } from '/js/fx/particles.js';
import { anyModalOpen, openModal } from '/js/ui/modal.js';
import { Button } from '/js/ui/button.js';
import { toast } from '/js/ui/toast.js';
import { la } from '/js/ui/guides.js';
import { currentGuide, guideEl, guideInfo, loadGuide } from '/js/art/guias/index.js';
import { line, loadLines } from '/js/art/guias/frases/index.js';
import { findGuide } from '/shared/guides.js';
import { busyPlaying } from './global.js';

const NOT_HERE = new Set(['deberes', 'partida', 'tutorial', 'resultados', 'sala', 'clase', 'cola', 'registro-codigo', 'adultos', 'cruci-partida', 'cruci-sala', 'cruci-cola', 'viaje-sala', 'clasicos-sala', 'clasicos-cola', 'torneo-sala', 'torneo-pizarra', 'torres-batalla', 'birds']);
const POLL_MS = 1500;
const ART_MS = 4000;              // lo que se espera al dibujo
const RETRY_MS = 15000;           // si no llega, o no hay conexión, se vuelve a probar pasado este rato
const done = new Set();           // ya celebrados en esta visita, aunque el servidor aún no lo sepa ('id de la cuenta:guía')
let unsaved = [], showing = null, timer = 0, notBefore = 0;

const key = (id) => `${session.me?.id}:${id}`;
const list = ({ ids, before } = {}) => ({ ids: (ids ?? []).filter((id) => findGuide(id) && !done.has(key(id))), before });
const pending = () => (session.authed ? list(store.get('meta')?.notices?.guides ?? undefined) : { ids: [] });
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
const quiet = () => !anyModalOpen() && !document.querySelector('.rewards');
const free = () => !document.hidden && !NOT_HERE.has(router.current?.name) && !busyPlaying() && !store.get('greeting') && quiet() && !typing();

/** Tras los premios de una partida o una compra: si traen un guía, lo celebra ahora. Resuelve al cerrarse, también si se corta con `signal`. Nunca falla. */
export async function guideNews(rewards, { signal } = {}) {
  if (rewards?.guides?.length && session.authed && !signal?.aborted) await celebrate(() => !signal?.aborted && quiet(), signal);
}
/** Lo que falta por celebrar, preguntado al servidor: unos resultados guardados repiten el aviso al recargar, y otra pestaña puede haberlo celebrado ya. */
async function ask() {
  const who = session.me?.id, { pending: p } = await api.get('/guides', { timeout: 6000, retries: 1 }), meta = store.get('meta');
  if (session.me?.id !== who) return list();
  if (meta) store.set('meta', { ...meta, notices: { ...meta.notices, guides: p } });
  return list(p ?? undefined);
}

async function pump() {
  if (!session.authed) unsaved = [];
  if (!unsaved.length && !pending().ids.length) { clearInterval(timer); timer = 0; return; }
  timer ||= setInterval(pump, POLL_MS);
  if (unsaved.length) save();
  if (pending().ids.length && performance.now() >= notBefore && free()) celebrate(free);
}
async function save() {
  const ids = unsaved; unsaved = [];
  try { await api.post('/guides/seen', { ids }); } catch (e) { if (e?.isNetwork || e?.status >= 500) unsaved.push(...ids); }
}

/** El dibujo cambia solo; lo que decía al lado el de antes (GuideSays) lo dice ahora el nuevo, a su manera. */
const sayAgain = (id) => loadLines(id).then(() => {
  if (currentGuide() !== id) return;
  for (const p of document.querySelectorAll('.gu-dice[data-dice]')) { p.textContent = line(p.dataset.dice, p.dataset.lumi); p.hidden = !p.textContent; }
});

let sure = {}, asking = 0, turn = Promise.resolve();       // el último que ha confirmado el servidor · cambios sin contestar · van de uno en uno
/** Elige un guía: cambia al momento y, si el servidor no lo acepta, vuelve al que tenía de verdad. → true si ha ido bien */
export async function chooseGuide(id) {
  const me = session.me, mine = () => session.me?.id === me.id, wear = (guide) => { session.patch({ equipped: { ...session.me.equipped, guide } }); sayAgain(guide); };
  if (!asking || sure.who !== me.id) sure = { who: me.id, guide: me.equipped.guide };
  asking++;
  wear(id);
  const sent = turn.then(() => api.post('/guides/choose', { id }));
  turn = sent.catch(() => {});
  try {
    const { equipped } = await sent;
    if (sure.who === me.id) sure.guide = equipped.guide;
    done.add(`${me.id}:${id}`);          // elegirlo ya lo da por celebrado
    return true;
  } catch (e) {
    if (e?.status === 401) return false;
    if (mine() && session.me.equipped.guide === id) wear(sure.guide);
    toast.error(e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : e.message, { id: 'guia' });
    return false;
  } finally { asking--; }
}

const celebrate = (still, signal) => (showing ??= show(still, signal).catch(() => { notBefore = performance.now() + RETRY_MS; }).finally(() => { showing = null; }));      // sin conexión: saldrá después

async function show(still, signal) {
  const { ids, before } = await ask();
  if (!ids.length) return;
  // sin el dibujo no hay celebración que valga: se espera un poco y, si no llega, se deja para otro rato
  const art = Promise.all(ids.flatMap((x) => [loadGuide(x), loadLines(x).then(() => true)]));
  const ready = await Promise.race([Promise.all([art, useCss('/css/guides.css')]).then(([ok]) => ok.every(Boolean)), wait(ART_MS)]);
  if (!ready) { notBefore = performance.now() + RETRY_MS; return; }
  if (!still()) return;
  const many = ids.length > 1, mine = guideInfo(currentGuide()), names = new Map(ids.map((id) => [id, guideInfo(id).name]));
  let id = ids[0];
  const svgs = new Map(ids.map((x) => {
    const svg = guideEl({ guide: x, size: null, mood: 'idle', animated: true });
    svg.classList.add('gu-silueta');
    return [x, svg];
  }));
  const says = h('p.bubble.gu-dice.guia-nuevo__dice', { role: 'status' }), why = h('p.guia-nuevo__por');
  const take = Button({ label: '', size: 'lg', shine: true, dataset: { act: 'llevar' }, attrs: { 'data-autofocus': '' }, onClick: async () => { if (await chooseGuide(id)) m.close('llevar'); } });
  const pick = (x) => {
    id = x;
    const { won } = findGuide(x);
    why.textContent = many ? `${names.get(x)}: ${won[0].toLowerCase()}${won.slice(1)}.` : `${won}.`;
    says.textContent = line('unlocked', '', { guide: x });
    take.setLabel(`${la(x) === 'la' ? 'Llevarla' : 'Llevarlo'} ahora`);
    if (many) for (const b of stage.children) { const on = b.dataset.guia === x; b.setAttribute('aria-pressed', String(on)); if (!b.firstChild.classList.contains('gu-silueta')) b.firstChild.setAttribute('data-mood', on ? 'celebrate' : 'happy'); }
  };
  const stage = h('div.guia-nuevo__escena', { class: `son-${Math.min(ids.length, 6)}`, ...(many && { role: 'group', aria: { label: 'Tus guías nuevos' } }) },
    ids.map((x) => (many ? h('button.guia-nuevo__uno', { type: 'button', dataset: { guia: x }, 'on:click': () => { sfx.play('click'); pick(x); } }, svgs.get(x), h('b', names.get(x))) : h('div.guia-nuevo__uno', { aria: { hidden: 'true' } }, svgs.get(x)))));
  const title = many ? (before ? 'Estos guías te estaban esperando' : '¡Tienes guías nuevos!') : before ? `¡${names.get(id)} te estaba esperando!` : `¡${names.get(id)} se viene contigo!`;
  const m = openModal({
    title, size: 'lg', class: 'guia-nuevo', sound: false, dismissible: false,
    content: [stage, why, says, h('p.guia-nuevo__que', many ? `Elige quién te acompaña. Puedes cambiar cuando quieras en tu perfil.` : `Puede acompañarte en lugar de ${mine.name}. Cambia cuando quieras en tu perfil.`)],
    actions: [Button({ label: `Seguir con ${mine.name}`, variant: 'ghost', dataset: { act: 'seguir' }, onClick: () => m.close('seguir') }), take],
  });
  const esc = (e) => { if (e.key === 'Escape') m.close('seguir'); };      // en el documento: tras un toque fuera, el foco no está dentro
  document.addEventListener('keydown', esc, true);
  const cut = () => m.close();
  signal?.addEventListener('abort', cut);
  m.closed.then(() => { document.removeEventListener('keydown', esc, true); signal?.removeEventListener('abort', cut); });
  pick(id);
  says.style.visibility = 'hidden';
  // la silueta se enciende. Con menos movimiento, sin destello ni confeti
  const calm = reducedMotion();
  await wait(calm ? 250 : 900);
  if (m.isOpen) {
    sfx.play('unlock');
    ids.forEach((x, i) => {
      const svg = svgs.get(x);
      svg.classList.remove('gu-silueta');
      svg.setAttribute('data-mood', x === id ? 'celebrate' : 'happy');
      if (!calm) animate(svg, [{ transform: 'scale(.86)', filter: 'brightness(2.4)' }, { transform: 'scale(1.08)', filter: 'brightness(1.3)' }, { transform: 'none', filter: 'none' }], { duration: 620, delay: i * 90, easing: 'out', fill: 'none' });
    });
    says.style.visibility = '';
    if (!calm) { particles.confetti({ count: 110 }); animate(says, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 260, easing: 'back', fill: 'backwards' }); }
  }
  const result = await m.closed;
  if (!result) return;                               // la ha cerrado un cambio de pantalla o de la sala: sigue pendiente
  for (const x of ids) done.add(key(x));
  if (result === 'llevar') { sfx.play('achievement'); toast.success(line('chosen', `¡${guideInfo(id).name} va contigo!`), { id: 'guia' }); }
  unsaved.push(...ids);
  save();
}

export function initGuideNews() {
  store.subscribe('meta', () => { if (pending().ids.length) setTimeout(pump, 400); }, { immediate: true });
  router.onChange(() => setTimeout(pump, 900));
}

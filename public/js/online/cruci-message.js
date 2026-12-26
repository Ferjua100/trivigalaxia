// TriviGalaxia — MENSAJES SECRETOS (docs/CRUCIGRAMAS.md §12): las ventanas que salen en varias pantallas.
//
//   if (await openReport(ctx, { id, name })) …      «Esto no me ha gustado»: pregunta, lo quita y dice qué pasa ahora. true si se ha quitado
//   await unfriend(ctx, { id, username })           quitarla de sus amigos, sin más preguntas. true si ya no lo es
//   await openGone(ctx, { message })                lo que estaba resolviendo se ha retirado: no es culpa suya
//   await openCare(ctx, message)                    lo escrito parece una petición de ayuda: con calma, y sin cerrarse sola
//
// Quien mandó el mensaje no se entera de una queja: aquí no se le nombra como si fuera a saberlo.
import { h, useCss } from '/js/core/dom.js';
import { Button, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { lumiMapEl } from '/js/art/crucigramas/iconos.js';
import { speakerEl } from '/js/art/crucigramas/tablero.js';

const hoja = () => useCss('/css/views/cruci-mensaje.css');
const lumi = () => h('span.cruc-calma__lumi', { aria: { hidden: 'true' } }, lumiMapEl('jardin', { size: null, mood: 'idle', animated: false }));
const frases = (texto) => texto.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g)?.map((t) => t.trim()) ?? [texto];
/** Párrafos cortos, para leer sin prisa. Dos frases breves van juntas: así el botón también se ve en una pantalla baja. El 112 no se mezcla con nada: tiene que verse. */
const parrafos = (lista) => lista.reduce((out, t) => {
  const antes = out.at(-1), solo = antes?.includes('112') || (t.includes('112') && !antes?.endsWith('?'));
  if (antes && !solo && antes.length + t.length < 75) out[out.length - 1] = `${antes} ${t}`; else out.push(t);
  return out;
}, []);

/** Ventana tranquila: «Vale» y, si acaso, otra cosa que hacer. Ni se cierra tocando fuera ni con el tiempo. */
async function calma(ctx, { title, lines, extra = null }) {
  await hoja();
  const oir = !ctx.tts?.supported ? null : h('button.cruc-calma__oir', { type: 'button', 'on:click': () => ctx.tts.speak([title, ...lines].join(' '), { force: true }) }, speakerEl(), 'Escuchar');
  const m = openModal({
    title, size: 'sm', class: `modal--cruci cruc-calma${lines.length > 4 ? ' es-larga' : ''}`, role: 'alertdialog', dismissible: false, sound: false, hero: lumi(),
    content: [...parrafos(lines).map((t) => h('p', { class: { 'cruc-calma__ya': t.includes('112') } }, t))], actions: [oir, extra ? Button({ ...extra, variant: 'secondary', onClick: async () => { if (await extra.onClick()) m.close(); } }) : null, Button({ label: 'Vale', block: true, sound: false, attrs: { 'data-autofocus': '' }, onClick: () => m.close() })].filter(Boolean),
  });
  if (ctx.tts?.enabled) ctx.tts.speak([title, ...lines].join(' '));
  await m.closed;
  ctx.tts?.cancel?.();
}

export function openCare(ctx, message) {
  const [title, ...lines] = frases(message);
  return calma(ctx, { title: title.replace(/\.$/, ''), lines });
}

export const openGone = (ctx, { message = false } = {}) => calma(ctx, { title: message ? 'Este mensaje ya no está' : 'Este crucigrama ya no está', lines: ['No has hecho nada malo.', 'A veces se retiran.'] });

/** Quita a alguien de sus amigos. @returns {Promise<boolean>} si ya no lo es */
export async function unfriend(ctx, { id, username }) {
  try { await ctx.api.del(`/friends/${id}`); } catch (e) {
    if (e?.name === 'AbortError') return false;
    if (e?.status !== 404) { toast(e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : e.message, { type: 'error', id: 'cruci-amigo' }); return false; }
  }
  ctx.session.refresh();
  toast(`${username} ya no está entre tus amigos.`, { type: 'success', id: 'cruci-amigo' });
  return true;
}

export async function openReport(ctx, { id, name }) {
  if (!await confirmDialog({ title: '¿No te ha gustado?', message: `Quitamos el mensaje${name ? ` de ${name}` : ''} y no te llegará nada más de esa persona. A quien lo mandó no le diremos nada.`, confirmLabel: 'Quitarlo', cancelLabel: 'Dejarlo' })) return false;
  try {
    const r = await ctx.api.post(`/crosswords/messages/${id}/report`, {});
    ctx.session.refresh();
    await calma(ctx, { title: 'Gracias por decirlo', lines: frases(r.message), extra: r.friend && { label: 'Quitar de amigos', dataset: { act: 'quitar-amigo' }, onClick: () => unfriend(ctx, r.friend) } });
    return true;
  } catch (e) {
    if (e?.name === 'AbortError') return false;
    if (e?.status === 404) return true;                 // ya no estaba
    toast(e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : e.message, { type: 'error', id: 'cruci-queja' });
    return false;
  }
}

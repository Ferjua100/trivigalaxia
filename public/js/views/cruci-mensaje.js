// TriviGalaxia — ESCRIBIR UN MENSAJE SECRETO · #/crucigramas/mensaje?para=<id> (docs/CRUCIGRAMAS.md §12)
// Tres pasos en la misma pantalla: a quién · qué le dices (uno preparado o, si se puede, con sus palabras) · ver el crucigrama y enviarlo.
// El servidor monta el tablero y decide todo; aquí se cuenta lo escrito, se enseña la vista previa y se elige el fondo.
// Se llega desde «Enviar a un amigo», desde Amigos y desde «Contestar».

import { h, mount, animate, reducedMotion } from '/js/core/dom.js';
import { Button, EmptyState, IconButton, Skeleton } from '/js/ui/index.js';
import { avatarEl } from '/js/art/index.js';
import { onControl } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { openCare } from '/js/online/cruci-message.js';
import { boardArt, speakerEl, tileEl } from '/js/art/crucigramas/tablero.js';
import { postmarkEl } from '/js/art/crucigramas/atlas.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { guideMapEl } from '/js/art/guias/gorros.js';
import { applyMapPalette, mapInfo } from '/js/art/crucigramas/mapas.js';
import { putStamp } from '/js/art/crucigramas/estampa.js';
import { cruCss, fallo, pantalla } from './cruci-partida/comun.js';
import { contar, dentroDe } from './cruci-mensaje/cuentas.js';

const PASOS = ['¿Para quién?', '¿Qué le dices?', 'Míralo y envíalo'];
const REGLA = 'Con tus palabras solo puedes escribir a quien está en tu clase.';
const porNombre = (a, b) => a.friend.username.localeCompare(b.friend.username, 'es', { sensitivity: 'base' });
/** Por qué ahora no puede escribirle con sus palabras: se dice lo que falta, nunca como un castigo. */
const PORQUE = {
  friend: 'A esta persona solo le puedes mandar mensajes preparados. ¡Elige el que más te guste!',
  waiting: 'Cuando tu profe te dé el visto bueno podrás escribir con tus palabras. Mientras, elige uno de estos.',
  waiting_friend: 'Cuando tu profe os dé el visto bueno a los dos, podréis escribiros con vuestras palabras. Mientras, elige uno de estos.',
};
const envios = (n) => (n === 1 ? 'Hoy te queda 1 envío' : `Hoy te quedan ${n} envíos`);
/** Fallos que son de ese amigo: se vuelve a elegir a quién. */
const DEL_AMIGO = ['not_friends', 'friend_unavailable', 'inbox_full', 'sends_friend'];

export default async function view(ctx) {
  await cruCss('envios', 'mensaje');
  const el = pantalla('cruc-mensaje');
  const cuerpo = h('div.cruc-mensaje__cuerpo'), titulo = h('h1', { tabindex: '-1' }), pasos = h('ol.cruc-mensaje__pasos', { aria: { label: 'Pasos' } });
  const nota = h('div.cruc-mensaje__nota.cruc-papel', { hidden: true, role: 'status' });
  let datos = null, paso = 0, para = null, texto = '', grupo = null, vista = null, fondo = null, ocupado = false;     // para: { friend, own, why, classmate } · vista: lo que contesta /preview

  const atras = () => { if (ocupado) return; ctx.sfx.play('back'); if (paso === 2) ir(1); else if (paso === 1 && datos.friends.length > 1) ir(0); else ctx.back('/crucigramas/envios'); };

  /* ───────── lo que cambia en cada paso ───────── */
  function ir(n, { aviso = null } = {}) {
    paso = n;
    decir(aviso);
    mount(pasos, PASOS.map((t, i) => h('li', { class: { 'es-hecho': i < n, 'es-este': i === n }, aria: { current: i === n ? 'step' : null } }, h('b', String(i + 1)), h('span', t))));
    titulo.textContent = n === 0 ? 'Mensaje secreto' : `Para ${para.friend.username}`;
    mount(cuerpo, [aQuien, que, mirar][n]());
    if (!reducedMotion()) animate(cuerpo, [{ transform: 'translateX(18px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'out', fill: 'none' });
    window.scrollTo?.({ top: 0 });
    titulo.focus({ preventScroll: true });
    if (ctx.tts?.enabled) ctx.tts.speak(`${PASOS[n]} ${aviso ?? ''}`);
  }
  /** Lo que dice Lumi cuando algo no puede ser: sin rojo ni ruido. */
  function decir(t) {
    nota.hidden = !t;
    if (t) mount(nota, h('span.cruc-mensaje__lumi', { aria: { hidden: 'true' } }, guideMapEl('barrio', { size: null, mood: 'think', animated: false })), h('p', t));
  }

  /* ───────── 1 · a quién ───────── */
  function aQuien() {
    if (!datos.friends.length) return EmptyState({ art: 'amigos', title: 'Aún no tienes a quién escribir', text: 'Añade a alguien que conozcas de verdad y podrás mandarle mensajes secretos.', action: Button({ label: 'Buscar amigos', icon: 'buscar', onClick: () => ctx.navigate('/amigos') }) });
    return [
      h('p.cruc-mensaje__que', 'Tu mensaje viaja escondido en un crucigrama. Quien lo resuelva, lo descubre.'),
      h('ul.cruc-mensaje__amigos', [...datos.friends].sort(porNombre).map((f) => h('li', h('button.cruc-mensaje__amigo.cruc-papel', { type: 'button', disabled: !f.leftToday, 'on:click': () => { ctx.sfx.play('click'); para = f; texto = ''; vista = null; ir(1); } },
        h('span.cruc-mensaje__cara', { aria: { hidden: 'true' } }, avatarEl(f.friend.equipped?.avatar ?? 'lumi', { size: null, frame: f.friend.equipped?.frame ?? null })), h('span', h('b', f.friend.username), f.leftToday ? null : h('small', 'Hoy ya le has enviado varios'))))))];
  }

  /* ───────── 2 · qué le dices ───────── */
  function que() {
    const preparados = h('div.cruc-mensaje__frases'), pestanas = h('div.cruc-mensaje__grupos', { role: 'group', aria: { label: 'Tipos de mensaje' } });
    // los de cariño, solo para gente de su clase: a los demás ni se le enseñan
    const grupos = para.classmate ? datos.groups : datos.groups.map((g) => ({ ...g, messages: g.messages.filter((m) => !datos.classOnly.includes(m)) })).filter((g) => g.messages.length);
    if (!grupos.some((g) => g.id === grupo)) grupo = grupos[0]?.id;
    const pintar = () => {
      mount(pestanas, grupos.map((g) => h('button.cruc-mensaje__grupo', { type: 'button', aria: { pressed: g.id === grupo ? 'true' : 'false' }, 'on:click': () => { ctx.sfx.play('click'); grupo = g.id; pintar(); pestanas.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); } }, g.name)));
      mount(preparados, (grupos.find((g) => g.id === grupo)?.messages ?? []).map((m) => h('button.cruc-mensaje__frase', { type: 'button', 'on:click': () => { ctx.sfx.play('click'); montar(m); } }, m)));
    };
    pintar();
    return h('div.cruc-mensaje__dos', { class: { 'es-solo': !para.own } },
      para.own ? escribir() : h('p.cruc-mensaje__porque', para.why === 'paused' && datos.pausedUntil ? `Podrás escribir con tus palabras ${dentroDe(datos.pausedUntil, rc.serverNow())}. Mientras, elige uno de estos.` : PORQUE[para.why] ?? 'Elige el mensaje que más te guste.'),
      h('section.cruc-papel.cruc-mensaje__preparados', { aria: { label: 'Mensajes preparados' } }, h('h2', para.own ? 'O elige uno preparado' : 'Elige un mensaje'), pestanas, preparados));
  }
  function escribir() {
    const { limits } = datos;
    const casillas = h('div.cruc-mensaje__casillas', { aria: { hidden: 'true' } }), quedan = h('p.cruc-mensaje__quedan', { role: 'status' });
    const campo = h('input.cruc-mensaje__campo', { type: 'text', id: 'cruc-mensaje-texto', autocomplete: 'off', autocapitalize: 'characters', enterkeyhint: 'done', maxlength: '120', placeholder: 'Escribe aquí', aria: { describedby: 'cruc-mensaje-nota cruc-mensaje-quedan' } });
    campo.value = texto; quedan.id = 'cruc-mensaje-quedan';
    const listo = Button({ label: 'Ver el crucigrama', icon: 'next', block: true, dataset: { act: 'ver' }, onClick: () => enviarlo() });
    const oir = !ctx.tts?.supported ? null : h('button.cruc-mensaje__oir', { type: 'button', aria: { label: 'Escuchar mi mensaje' }, 'on:click': () => ctx.tts.speak(campo.value.trim() || 'Todavía no has escrito nada', { force: true }) }, speakerEl());
    const enviarlo = () => { if (contar(texto, limits).sends) montar(texto); };
    function cuenta() {
      texto = campo.value;
      const c = contar(texto, limits);
      let van = 0;
      const casilla = (l) => { van += 1; return van > limits.letters ? h('i.es-de-mas', l) : tileEl(l, 'secreta'); };
      mount(casillas, c.words.map((w) => h('span', [...w].map(casilla))), van < limits.letters ? h('span', Array.from({ length: limits.letters - van }, () => h('i'))) : null);
      quedan.textContent = c.says; quedan.classList.toggle('es-de-mas', c.over);
      listo.setDisabled(!c.sends);
    }
    campo.addEventListener('input', cuenta);
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); enviarlo(); } });
    cuenta();
    return h('section.cruc-papel.cruc-mensaje__escribir', { aria: { label: 'Escribir el mío' } },
      h('h2', h('label', { for: 'cruc-mensaje-texto' }, 'Escribir el mío')),
      h('p.cruc-mensaje__aviso', { id: 'cruc-mensaje-nota' }, h('b', datos.note), ' ', REGLA),
      h('div.cruc-mensaje__linea', campo, oir), casillas, quedan, listo);
  }

  /* ───────── 3 · verlo y enviarlo ───────── */
  function mirar() {
    const caja = h('div.cruc-mensaje__tablero'), pista = h('p.cruc-mensaje__pista', { role: 'status' });
    const { board } = vista;
    const art = boardArt(board, { row: -1, cell: -1, onPick: (r) => { art.update(null, { row: r, cell: -1 }); ctx.sfx.play('click'); pista.textContent = `${board.rows[r].word}: «${board.rows[r].clue}»`; } });
    pista.textContent = 'Toca una palabra para ver la pista que leerá.';
    caja.append(art.el); applyMapPalette(caja, fondo);
    const fondos = h('div.cruc-mensaje__fondos', { role: 'radiogroup', aria: { label: 'El fondo' } });
    const elegir = (id) => { fondo = id; applyMapPalette(caja, id); for (const b of fondos.children) { b.setAttribute('aria-checked', String(b.dataset.mapa === id)); b.tabIndex = b.dataset.mapa === id ? 0 : -1; } nombre.textContent = mapInfo(id)?.name ?? ''; };
    const nombre = h('span');
    fondos.append(...datos.maps.map((id) => {
      const foto = h('span', { aria: { hidden: 'true' } }); putStamp(foto, id);
      return h('button.cruc-mensaje__fondo', { type: 'button', role: 'radio', dataset: { mapa: id }, aria: { label: mapInfo(id)?.name ?? id }, 'on:click': () => { ctx.sfx.play('click'); elegir(id); } }, foto);
    }));
    fondos.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
      e.preventDefault(); const n = datos.maps.length, id = datos.maps[(datos.maps.indexOf(fondo) + d + n) % n]; elegir(id); fondos.querySelector('[aria-checked="true"]').focus();
    });
    elegir(fondo);
    const cambiar = Button({ label: 'Cambiar palabras', icon: 'recargar', variant: 'secondary', size: 'sm', dataset: { act: 'cambiar' }, onClick: () => montar(vista.text0, { otra: true }) });
    return h('div.cruc-mensaje__ver',
      h('div.cruc-mensaje__izq', caja, pista),
      h('div.cruc-mensaje__der',
        h('section.cruc-papel.cruc-mensaje__resumen', h('h2', 'Tu mensaje'), h('p.cruc-mensaje__dicho', vista.text), h('p', `${para.friend.username} no lo verá hasta que resuelva el crucigrama.`), cambiar),
        h('section.cruc-papel.cruc-mensaje__resumen', h('h2', 'El fondo: ', nombre), fondos),
        Button({ label: `Enviar a ${para.friend.username}`, size: 'lg', block: true, sound: false, class: 'cruc-mensaje__enviar', dataset: { act: 'enviar' }, onClick: enviar }), h('p.cruc-mensaje__que', envios(vista.leftToday))));
  }

  /* ───────── hablar con el servidor ───────── */
  const espera = (t) => mount(cuerpo, h('div.cruc-mensaje__espera', { role: 'status' }, h('span', { aria: { hidden: 'true' } }, guideMapEl('barrio', { size: null, mood: 'think', animated: true })), h('p', t)));
  async function montar(t, { otra = false, aviso = null } = {}) {
    if (ocupado) return;
    ocupado = true; decir(null); espera(otra ? 'Buscando otras palabras…' : 'Montando tu crucigrama…');
    try {
      const r = await ctx.api.post('/crosswords/messages/preview', { to: para.friend.id, text: t, ...(fondo ? { map: fondo } : {}) }, { signal: ctx.signal, silent429: true, timeout: 20_000 });
      ocupado = false; vista = { ...r, text0: t }; fondo = r.map;
      ctx.sfx.play('whoosh'); ir(2, { aviso });
    } catch (e) { ocupado = false; await rechazo(e, otra ? 2 : 1); }
  }
  async function enviar() {
    if (ocupado) return;
    ocupado = true;
    try {
      await ctx.api.post('/crosswords/messages', { token: vista.token, map: fondo }, { signal: ctx.signal, silent429: true });
      ocupado = false; ctx.session.refresh(); enviado();
    } catch (e) {
      ocupado = false;
      if (e?.details?.reason === 'preview_gone') { montar(vista.text0, { otra: true, aviso: 'Había pasado un rato y lo hemos vuelto a montar. Míralo y envíalo.' }); return; }
      await rechazo(e, 2);
    }
  }
  /** Algo no ha podido ser: se dice con el texto del servidor y se vuelve al sitio donde se arregla, sin perder lo escrito. */
  async function rechazo(e, volverA) {
    if (e?.name === 'AbortError' || ctx.signal.aborted) return;
    const motivo = e?.details?.reason;
    if (e?.code === 'message_help') { texto = ''; ir(1); await openCare(ctx, e.message); if (!ctx.signal.aborted) titulo.focus({ preventScroll: true }); return; }
    const aviso = e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : e?.code === 'rate_limited' && !motivo ? '¡Vas muy deprisa! Espera un momentito y prueba otra vez.' : e?.message ?? 'Ahora no se puede. Prueba otra vez en un momento.';
    if (['message_format', 'message_stopped', 'conflict', 'locked', 'rate_limited'].includes(e?.code) || e?.status === 404) {
      // puede haber cambiado algo (una pausa, una amistad, lo que deja el profe): se mira otra vez
      if (!await pedir()) return;
      if (motivo === 'map') fondo = null;
      if (parado() || DEL_AMIGO.includes(motivo) || !para) { ir(0, { aviso }); return; }
      ir(e.code === 'rate_limited' && !motivo ? volverA : 1, { aviso });
      // lo que escribió sigue ahí: el cursor se queda al final, listo para acortarlo o cambiarlo sin volver a pulsar en el campo
      const campo = cuerpo.querySelector('#cruc-mensaje-texto');
      if (campo?.value) { campo.focus({ preventScroll: true }); campo.setSelectionRange(campo.value.length, campo.value.length); }
      return;
    }
    ir(volverA, { aviso });
  }

  /** Enviado: el sobre sale volando y se dice qué va a pasar. */
  function enviado() {
    const quien = para.friend.username;
    paso = 3; mount(pasos); decir(null); titulo.textContent = '¡Enviado!';
    const sobre = h('span.cruc-mensaje__sobre', { aria: { hidden: 'true' } }, helpIconEl('send', { size: null }), postmarkEl('CORREO', { color: '#2F4A8E' }));
    mount(cuerpo, h('div.cruc-papel.cruc-mensaje__hecho', sobre, h('p.cruc-mensaje__dicho', vista.text), h('p', `A ${quien} le llega un crucigrama tuyo. Tiene 7 días para descubrir qué pone.`),
      h('div.cruc-mensaje__botones', Button({ label: 'Escribir otro', variant: 'secondary', onClick: async () => { texto = ''; vista = null; await cargar(); } }), Button({ label: 'Ver mis envíos', attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/crucigramas/envios', { replace: true }) }))));
    ctx.sfx.play('whoosh'); ctx.timeout(() => ctx.sfx.play('star'), 420);
    if (!reducedMotion()) animate(sobre, [{ transform: 'translateY(40%) scale(.6)', opacity: 0 }, { transform: 'translateY(-12%) scale(1.12) rotate(-6deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: 'out', fill: 'none' });
    titulo.focus({ preventScroll: true });
    if (ctx.tts?.enabled) ctx.tts.speak(`¡Enviado! A ${quien} le llega un crucigrama tuyo.`);
  }

  /* ───────── cargar ───────── */
  const parado = () => !datos.allowed || !datos.canSend;
  /** Se han apagado, no le quedan o se los han parado. */
  function cerrado() {
    mount(pasos); decir(null); titulo.textContent = 'Mensaje secreto';
    const volver = Button({ label: 'Volver', variant: 'secondary', sound: 'back', onClick: () => ctx.back('/crucigramas/envios') });
    mount(cuerpo, !datos.allowed ? EmptyState({ art: 'adultos', title: 'Jugar con otros está apagado', text: 'Pide a un adulto que lo active en la Zona de adultos.', action: volver })
      : h('div.cruc-papel.cruc-mensaje__hecho', h('span.cruc-mensaje__sobre', { aria: { hidden: 'true' } }, guideMapEl('barrio', { size: null, mood: 'idle', animated: true })),
        h('p', datos.stopped ? 'Tu profe ha parado tus mensajes por ahora. Habla con tu profe.' : 'Hoy ya has enviado todos los que puedes. ¡Mañana, otra vez!'), volver));
  }
  async function pedir() {
    try {
      datos = await ctx.api.get('/crosswords/messages', { signal: ctx.signal });
      if (ctx.signal.aborted) return false;
      if (para) para = datos.friends.find((f) => f.friend.id === para.friend.id) ?? null;
      if (fondo && !datos.maps.includes(fondo)) fondo = null;
      return true;
    } catch (e) {
      if (e?.name !== 'AbortError' && !ctx.signal.aborted) { mount(pasos); titulo.textContent = 'Mensaje secreto'; mount(cuerpo, fallo(ctx, e, () => { hueso(); cargar(); })); }
      return false;
    }
  }
  const hueso = () => mount(cuerpo, Skeleton({ width: '100%', height: '16rem', radius: '1.4rem' }));
  async function cargar({ inicio = false } = {}) {
    if (!await pedir()) return;
    if (parado()) { cerrado(); return; }
    const pedido = inicio && ctx.query?.para;
    if (pedido) {
      para = datos.friends.find((f) => String(f.friend.id) === String(ctx.query.para)) ?? null;
      if (para?.leftToday) { ir(1); return; }
    }
    const aviso = !pedido ? null : para ? `Hoy ya le has enviado varios a ${para.friend.username}.` : 'A esa persona ahora no le puedes escribir. Elige a otra.';
    para = null; ir(0, { aviso });
  }

  mount(el, h('header.cruc-cabeza.cruc-mensaje__cabeza', IconButton({ icon: 'atras', label: 'Volver', round: true, variant: 'secondary', sound: false, onClick: atras }), titulo, pasos), nota, cuerpo);
  titulo.textContent = 'Mensaje secreto'; hueso(); cargar({ inicio: true });
  ctx.keys({ Escape: atras });
  ctx.onCleanup(() => ctx.tts?.cancel?.());
  // el profe enciende o apaga algo, o le da el visto bueno, mientras se escribe: lo escrito no se pierde
  const alDia = async () => { if (!datos || ocupado || paso > 1) return; if (!await pedir()) return; if (parado()) cerrado(); else ir(para ? paso : 0); };
  onControl(ctx, alDia);
  ctx.onCleanup(rc.on('class_approved', alDia));
  // se lo ha dado a un amigo suyo: solo se vuelve a pintar si cambia algo de lo que tiene delante
  ctx.onCleanup(rc.on('class_friend_approved', async () => {
    if (!datos || ocupado || paso !== 1) { if (datos && !ocupado && paso === 0) await pedir(); return; }
    const { friend, why } = para;
    if (!await pedir() || ocupado || paso !== 1) return;
    if (!para || parado()) alDia(); else if (para.friend.id === friend.id && para.why !== why) ir(1);
  }));
  return el;
}

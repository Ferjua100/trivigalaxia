// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · LA SALA DE ESPERA (docs/TORNEO-AJEDREZ.md §6 `lobby` y §13): lo primero de cada día. «¡Ya estás! Enseguida empezamos»,
// con un reto para calentar; a quien faltó, «¡Qué bien que has vuelto!», y a quien se ganó un sitio y no pudo venir, su medalla (§6.3). Al lado, lo de hoy.
// Con amigos, además, el código, invitar y, para quien lo ha creado, «¡Empezar con 5!».
import { h } from '/js/core/dom.js';
import { Button, openModal, toast } from '/js/ui/index.js';
import { CHESS_TOURNAMENT } from '/shared/clasicos/ajedrez/torneo-online.js';
import { diasDe, medalla } from '/js/ui/torneo-ajedrez/piezas.js';
import { Cara, Puntos, calendario, copaAjedrez, faltaste, icon } from './sala.js';
import { Mientras } from './mientras.js';

/** Lo de hoy, y cuántos han llegado ya. Las caras, solo si se sabe quién está (a quien lo lleva): a los demás no les llega la lista. */
function Hoy(env, s) {
  const { tour, host } = s, days = tour.days ?? [], dias = diasDe(days), c = calendario(tour), i = c.sigue, d = i >= 0 ? days[i] : null, antes = d && c.sigue !== c.viene ? [c.corto.replace(/^Las s/, 'S')] : [], fin = days.findIndex((x) => x.final);
  const semisHoy = d?.semis && tour.semis !== false && !tour.cup?.semis?.every((g) => g.state === 'done');
  const cosas = d ? [...antes, ...d.rounds.filter((r) => r > tour.round).map((r) => `Ronda ${r}`), semisHoy && !antes.length ? 'Semifinales' : null, d.final ? 'Las últimas partidas' : null].filter(Boolean) : ['Las rondas', tour.total >= 8 ? 'Semifinales' : null].filter(Boolean);
  const finalHoy = d ? d.final : true, cuando = finalHoy ? (days.length ? 'a la vez' : 'al final') : fin >= 0 ? `el ${dias[fin].texto}` : '';
  const estan = host ? host.all.filter((p) => p.here).map((p) => env.quien(p.id)) : [];
  return h('section.cla-panel.ta-hoy', h('h2', d ? `Hoy, ${dias[i].texto}` : 'Hoy'), h('ol.ta-hoy__l', cosas.map((t) => h('li', h('b', t))), h('li.es-final', h('span', copaAjedrez()), h('b', 'La Gran Final'), cuando ? h('small', cuando) : null)),
    h('h3', { role: 'status' }, `Ya estáis ${tour.here} de ${tour.total}`), estan.length ? h('ul.ta-hoy__c', estan.map((p) => h('li', Cara(p)))) : null, env.amigos?.(s) ?? null);
}
const Pronto = () => h('span.ta-quedan', icon('reloj', { size: 24 }), h('b', 'Empezamos enseguida'));

export function Espera(env, s) {
  const { tour, you } = s, falto = faltaste(tour, you), sigue = tour.round > 0, nueva = sigue && !you.log.some((x) => x.rival !== null || x.got === 2);
  let cabeza;
  if (you.missed) {
    const quienes = you.missed.by.map((id) => env.quien(id).name).join(' y '), que = you.missed.what === 'final' ? 'la Gran Final' : 'semifinales';
    cabeza = { titulo: '¡Qué bien que has vuelto!', sub: `Te ganaste un sitio en ${que}. ${falto || 'Ese día no estabas'}${quienes ? `, y jugó ${quienes}` : ''}.`, extra: [h('span.ta-gana-med', h('i', medalla(3)), h('span', h('b', '¡Medalla de bronce!'), h('small', 'Es tuya: el sitio lo ganaste tú')))] };
  } else if (nueva) cabeza = { titulo: '¡Ya estás!', sub: 'Hoy juegas como el resto. Cuando empiece, sabrás con quién te toca.', extra: [Pronto()] };
  else if (falto && sigue) cabeza = { titulo: '¡Qué bien que has vuelto!', sub: `${falto}, pero sigues en juego.`, extra: [Puntos(you), Pronto()] };
  else cabeza = { titulo: '¡Ya estás!', sub: sigue ? 'Cuando empiece, sabrás con quién te toca. Mientras, un reto.' : 'Cuando empiece, sabrás con quién te toca. Mientras, calienta con un reto.', extra: [sigue ? Puntos(you) : null, Pronto()] };
  return Mientras({ ...env, modo: { que: 'reto' } }, s, { cabeza, lado: (now) => Hoy(env, now) });
}

/** Con amigos: el código, a quién invitar y, para quien lo ha creado, empezar. Va dentro de «Hoy». */
export function Amigos(env, s) {
  const { tour, host } = s, { ctx, ct } = env, first = tour.round === 0, min = first ? CHESS_TOURNAMENT.min : CHESS_TOURNAMENT.minLater, faltan = Math.max(0, min - tour.here);
  const invitar = Button({ label: 'Invitar', icon: 'amigos', variant: 'info', size: 'sm', dataset: { act: 'invitar' }, onClick: async () => {
    const { FriendsPanel } = await import('../ajedrez/amigos.js'), sent = new Set();
    const panel = FriendsPanel(ctx, { canInvite: () => true, invite: (f) => { if (sent.has(f.id)) return; sent.add(f.id); ct.invite(f.id).then(() => toast(`Se lo hemos dicho a ${f.username}.`, { type: 'success', id: 'ct-invitar' }), (e) => { sent.delete(f.id); toast(e?.message ?? 'No se ha podido invitar.', { type: 'info', id: 'ct-invitar' }); }); } });
    const m = openModal({ title: 'Invitar a un amigo', size: 'sm', content: panel.el, actions: [Button({ label: '¡Listo!', icon: 'check', block: true, onClick: () => m.close() })] });
    const drop = () => m.close(); ctx.signal.addEventListener('abort', drop, { once: true });
  } });
  let busy = false;
  const empezar = host ? Button({ label: faltan ? `Faltan ${faltan}` : `¡Empezar con ${tour.here}!`, icon: 'jugar', size: 'lg', shine: !faltan, block: true, disabled: Boolean(faltan), dataset: { act: 'empezar' }, attrs: faltan ? {} : { 'data-autofocus': '' }, onClick: async () => {
    if (busy) return; busy = true;
    try { await ct.start(); } catch (e) { toast(e?.message ?? 'Ahora no se puede empezar.', { type: 'info', id: 'ct-empezar' }); } finally { busy = false; }
  } }) : null;
  return h('div.ta-amigos', h('p.ta-amigos__c', h('small', 'Código'), h('b', { aria: { label: tour.code.split('').join(' ') } }, tour.code), invitar), empezar, host && faltan ? h('p.ta-amigos__f', `Hacen falta ${min} personas.`) : null);
}

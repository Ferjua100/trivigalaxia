// TriviGalaxia — INICIO · tarjeta «Deberes» del alumno (docs/CLASES.md §5).
//
//   const deberes = HomeworkStrip(ctx, { onChange: (visible) => … });
//   main.append(deberes.el);  deberes.load();  deberes.paint();      // load: GET /groups/mine · paint: con los avisos de /api/me
//
// Solo sale si el jugador está en alguna clase. Se recuerda en el dispositivo (por jugador) para pintarla desde el
// primer momento y que la pantalla no dé un salto cuando llega la respuesta.

import { h, plural } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { cachedMine, dueInfo, halfDone, leftText, loadMine } from '../mis-clases/alumno-comun.js';

const KEY = 'tg:inicio:clase';      // ids de jugadores de este dispositivo que están en una clase
const members = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
function remember(uid, inClass) {
  try { localStorage.setItem(KEY, JSON.stringify([...members().filter((id) => id !== uid), ...(inClass ? [uid] : [])].slice(-20))); } catch { /* modo privado */ }
}

export function HomeworkStrip(ctx, { onChange } = {}) {
  const uid = ctx.session.me?.id;
  let data = cachedMine(ctx);
  const title = h('strong'), sub = h('span');
  const el = h('a.inicio-hw', { href: '#/mis-clases', hidden: true, 'data-focus-key': 'inicio-deberes', 'on:click': () => sfx.play('click') },
    h('span.inicio-hw__icon', { aria: { hidden: 'true' } }, icon('mochila', { size: null })),
    h('span.inicio-hw__text', title, sub), h('span.inicio-hw__go', { aria: { hidden: 'true' } }, glyph('next')));

  function paint() {
    const me = ctx.session.me, notices = ctx.store.get('meta')?.notices ?? {};
    const pending = Number(notices.homeworkPending) || 0;
    // si la partida a medias son unos deberes, ya lo dice la banda de «Continuar»
    const visible = !!me && !me.isTeacher && notices.soloGame?.mode !== 'homework' && (data ? data.groups.length > 0 : pending > 0 || members().includes(uid));
    if (visible === el.hidden) { el.hidden = !visible; onChange?.(visible); }
    if (!visible) return;
    const next = data?.homework.find((hw) => hw.status !== 'done');
    el.classList.toggle('has-work', pending > 0);
    title.textContent = pending > 1 ? `Tienes ${pending} deberes por hacer` : pending === 1 ? (next ? `Deberes: ${next.title}` : 'Tienes unos deberes por hacer') : 'Mis clases';
    if (pending && next) sub.textContent = `${pending > 1 ? `${next.title} · ` : ''}${halfDone(next) ? leftText(next) : dueInfo(next).short}${pending === 1 ? ` · ${plural(next.questionCount, 'pregunta', 'preguntas')}` : ''}`;
    else sub.textContent = pending ? 'Entra a verlos' : 'No tienes deberes por hacer';
  }

  async function load() {
    if (ctx.session.me?.isTeacher) return;
    data = await loadMine(ctx);
    remember(uid, data.groups.length > 0);
    paint();
  }
  ctx.onCleanup(rc.on('homework_new', () => load().catch(() => {})));      // con los nuevos, título y fecha al momento
  return { el, paint, load };
}

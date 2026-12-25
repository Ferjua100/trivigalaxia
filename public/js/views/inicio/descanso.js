// TriviGalaxia — aviso amable de descanso (SPEC §6 y §10).
//
// Los adultos eligen cada cuántos minutos avisar (`me.permissions.breakMinutes`; 0 = desactivado).
// El servidor no dice cuánto lleva jugando el niño en esta sesión, así que el cliente lo cuenta:
// se guarda en localStorage cuándo empezó el rato de juego y la última vez que tocó algo.
// Si pasa un buen rato sin tocar nada (15 min), el rato de juego empieza de cero.
//
//   trackPlay(me.id);               // al entrar al inicio: empieza a contar (una sola vez por página)
//   if (breakDue(me)) { await showBreak(ctx); }   // enseña el aviso y pone el contador a cero

import { h } from '/js/core/dom.js';
import { openModal, anyModalOpen, Button } from '/js/ui/index.js';
import { guardModal } from './comun.js';
import { guideEl } from '/js/art/guias/index.js';
import { GuideSays } from '/js/ui/guides.js';

const KEY = 'tg:descanso:v1';
const IDLE_RESET_MS = 15 * 60_000;
const TOUCH_EVERY_MS = 20_000;

let uid = null, installed = false, lastTouch = 0, showing = false;

function read() {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return s && typeof s.since === 'number' ? s : null; } catch { return null; }
}
function write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* modo privado: no pasa nada */ } }

function touch(force = false) {
  if (uid == null) return;
  const now = Date.now();
  if (!force && now - lastTouch < TOUCH_EVERY_MS) return;
  lastTouch = now;
  let s = read();
  if (!s || s.uid !== uid || now - (s.seen ?? 0) > IDLE_RESET_MS) s = { uid, since: now, seen: now };
  else s.seen = now;
  write(s);
}

/** Empieza a contar el rato de juego de este jugador (idempotente). */
export function trackPlay(userId) {
  uid = userId ?? null;
  touch(true);
  if (installed) return;
  installed = true;
  window.addEventListener('pointerdown', () => touch(), { passive: true });
  window.addEventListener('keydown', () => touch(), { passive: true });
}

/** Minutos seguidos que lleva jugando (0 si no se sabe). */
export function minutesPlayed() {
  const s = read();
  if (!s || s.uid !== uid) return 0;
  return Math.max(0, Math.floor((Date.now() - s.since) / 60_000));
}

/** ¿Toca avisar de descanso? */
export function breakDue(me) {
  const every = Number(me?.permissions?.breakMinutes) || 0;
  if (every <= 0 || showing) return false;
  return minutesPlayed() >= every;
}

/** Enseña el aviso (con Lumi dormilón) y pone el contador a cero. Resuelve al cerrarlo. */
export async function showBreak(ctx) {
  if (showing || anyModalOpen() || document.querySelector('.rewards')) return false;
  showing = true;
  const mins = minutesPlayed();
  try {
    ctx.sfx.play('notify');
    let m;
    m = openModal({
      title: '¿Hacemos un descanso?',
      hero: guideEl({ size: 132, mood: 'sleep', animated: true }),
      size: 'sm', closeButton: false, role: 'alertdialog', class: 'inicio-break',
      content: [
        GuideSays('rest'),
        h('p', h('strong', `¡Llevas ${mins} minutos jugando!`), ' Tu cerebro ha trabajado un montón.'),
        h('p', 'Levántate, estira las piernas y bebe un poco de agua. La galaxia te espera aquí mismo.'),
      ],
      actions: [Button({ label: '¡Vale, descanso!', icon: 'check', onClick: () => m.close(), attrs: { 'data-autofocus': '' } })],
    });
    guardModal(m);
    await m.closed;
    const now = Date.now();
    write({ uid, since: now, seen: now });
    return true;
  } finally { showing = false; }
}

// Clásicos · DIBUJA Y ADIVINA · LA FIESTA, AL SALIR (docs/DIBUJA.md §14.3). En el final hay una galería que mirar, un «¡Otra!» que contar y, si reparte el profe, una mesa nueva que puede
// llegar: los premios a pantalla completa lo taparían. En el final se dicen en una línea, y se celebran al salir de la mesa, en una pantalla tranquila.
//
//   guarda(rewards)          lo que hay que celebrar; si ya había algo de la partida de antes, se junta
//   enUnaLinea(rewards)      «Logro nuevo: Primer trazo», o '' si no hay nada que celebrar aparte
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { store } from '/js/core/store.js';
import { showRewards } from '/js/ui/index.js';
import { anyModalOpen } from '/js/ui/modal.js';
import { busyPlaying } from '/js/online/global.js';
import { tables } from '/js/online/tables-client.js';
import { isBigReward } from '/js/views/inicio/comun.js';

const LOOK_MS = 1000;
let kept = null, who = null, timer = 0;

/** Los premios de dos partidas en uno: los números se suman, las listas se juntan. */
export function junta(a, b) {
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) out[key] = Array.isArray(value) ? [...(a[key] ?? []), ...value] : typeof value === 'number' ? (a[key] ?? 0) + value : value && typeof value === 'object' && a[key] ? junta(a[key], value) : value ?? a[key];
  return out;
}
export function enUnaLinea(prize) {
  if (!prize || !isBigReward(prize)) return '';
  const wins = prize.achievements ?? [], ups = prize.levelUps ?? [];
  if (wins.length === 1 && !ups.length) return `Logro nuevo: ${wins[0].name}. Lo celebras al salir.`;
  const parts = [wins.length ? `${wins.length} ${wins.length === 1 ? 'logro nuevo' : 'logros nuevos'}` : '', ups.length ? `nivel ${ups.at(-1).level}` : ''].filter(Boolean).join(' y ');
  return parts ? `¡${parts[0].toUpperCase()}${parts.slice(1)}! Lo celebras al salir.` : 'Tienes un regalo: lo abres al salir.';
}
/** Fuera de la mesa y sin nada delante: ni otra partida, ni una ventana, ni «Tu mesa». */
const quiet = () => !document.hidden && !tables.room && !busyPlaying() && !['clasicos-sala', 'clasicos-cola'].includes((router.coming ?? router.current)?.name) && !store.get('greeting') && !anyModalOpen() && !document.querySelector('.rewards, .dib-tumesa');
async function look() {
  if (!kept || session.me?.id !== who) { kept = null; clearInterval(timer); timer = 0; return; }
  if (!quiet()) return;
  const prize = kept, cut = new AbortController(), off = tables.on('called', () => cut.abort());      // el profe reparte otra vez: primero, su mesa
  kept = null; clearInterval(timer); timer = 0;
  await Promise.resolve(session.refresh()).catch(() => null);
  const { coins = 0, gems = 0 } = session.me ?? {}, up = (key) => (prize.levelUps ?? []).reduce((n, x) => n + (x.rewards?.[key] ?? 0), 0);
  await showRewards({ ...prize, coins: 0, xp: 0 }, { signal: cut.signal, title: '¡Y además…!', before: { coins: Math.max(0, coins - up('coins')), gems: Math.max(0, gems - (prize.gems ?? 0) - up('gems')) } });
  off?.();
}
export function guarda(prize) {
  if (!prize || !isBigReward(prize) || !session.me) return;
  kept = kept && who === session.me.id ? junta(kept, prize) : prize; who = session.me.id;
  timer ||= setInterval(() => { look().catch(() => {}); }, LOOK_MS);
}

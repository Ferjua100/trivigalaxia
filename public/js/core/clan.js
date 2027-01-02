// TriviGalaxia — MI CLAN, visto desde el cliente (docs/CLAN.md): el clan de la clase. Los de Operation Royale no pasan por aquí.
//
//   myClans()            [{ groupId, name, className, shield, border, level, dot }]  los de GET /api/me → notices.clans. Vacía: no hay clan, y no se pinta nada
//   currentClan()        el último que se abrió en este aparato, si sigue estando; si no, el primero; null si no hay
//   rememberClan(id)     el que se acaba de abrir
//   setDot(id, on)       enciende o apaga su punto, hasta que lo diga el servidor
//   dropClan(id)         ya no está (clan_out): el escudo se va al momento
import { store } from './store.js';

const KEY = 'tg:clan';
const same = (a, b) => String(a) === String(b);

export const myClans = () => store.get('meta')?.notices?.clans ?? [];
export function currentClan() {
  const list = myClans();
  let last = null;
  try { last = localStorage.getItem(KEY); } catch { /* sin almacenamiento */ }
  return list.find((c) => same(c.groupId, last)) ?? list[0] ?? null;
}
export function rememberClan(groupId) { try { localStorage.setItem(KEY, String(groupId)); } catch { /* sin almacenamiento */ } }

function change(fn) {
  const meta = store.get('meta');
  if (meta?.notices?.clans) store.patch('meta', { notices: { ...meta.notices, clans: fn(meta.notices.clans) } });
}
export const setDot = (groupId, on) => { if (myClans().some((c) => same(c.groupId, groupId) && c.dot !== on)) change((list) => list.map((c) => (same(c.groupId, groupId) ? { ...c, dot: on } : c))); };
export const dropClan = (groupId) => { if (myClans().some((c) => same(c.groupId, groupId))) change((list) => list.filter((c) => !same(c.groupId, groupId))); };

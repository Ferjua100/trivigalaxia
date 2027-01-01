// Pide con prisa los dibujos de lo que hay en una habitación, los de delante primero.
import { ficha } from '../planeta/arte.js';
import { claveDe, esCopa } from './piezas.js';
export function precarga(cosas) { for (const c of cosas) if (!esCopa(c.id) && c.id !== 'i-balda') try { ficha(claveDe(c.id, c.id[0] === 'd' ? c.c : null), 6); } catch { /* ya llegará */ } }

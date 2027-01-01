// [web] La moneda de MultiGalaxia en línea: donde el original ponía una gema o una bolsa de oro (docs/ROYALE.md §6). Los textos la escriben como 💰 y dom.js la cambia por el dibujo.
import { conMoneda, MONEDA_HTML } from './dom.js';
export const gemIco = () => conMoneda('💰')[0];
export const GEM_HTML = MONEDA_HTML;
export const gemText = (text) => conMoneda(String(text ?? ''));

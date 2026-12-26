// TriviGalaxia · Arte — EL CIELO DEL TORNEO (docs/TORNEO.md §4.8): cada punto es una luz, y al final se unen en un dibujo.
//
//   import { cieloEl, faceSpots } from '/js/art/torneo/cielo.js';
//   cieloEl({ points })                                 «¿Qué será?»: solo los puntos que ya se ven, sin líneas ni nada que lo descubra
//   cieloEl({ shape, stage, colors, faces, mine })      el dibujo entero
//   cieloEl({ shape, mini: true })                      en pequeño: para elegir figura y para la estampa
//     stage    1, el dibujo · 2, a todo color · 3, además una estrella fugaz        colors   los de los planetas jugados (hasta 3)
//     faces    [i] → [<svg>, …]: los avatares de quienes tienen el punto i (`ending.stars`). Con dos, uno al lado del otro
//     mine     el punto que brilla más: la estrella de quien mira
//   Clases que se animan desde fuera (ui/torneo/escenas.js):  .tor-cielo__fill  .tor-cielo__line  .tor-cielo__face  .tor-cielo__dust  .tor-cielo__dot
//   .tor-cielo__shot
//
// Los puntos viven en shared/torneo/figuras.js; aquí, el contorno por el que van, los trazos de dentro y la cara. Los trazos están en una caja de
// 620 × 390, centrada en la de 620 × 434 (la de los puntos, ×6,2). Una figura nueva se añade en los dos archivos.
import { g, P, C, E, f, stroke, root, defs, starD, spark, rng } from '../core.js';
import { FIGURES, SKY_BOX } from '../../../../shared/torneo/figuras.js';

const K = 6.2, W = SKY_BOX.width * K, H = SKY_BOX.height * K, TOP = 22;
const LIGHTS = ['#FFE27A', '#FFFFFF', '#7BE7F7', '#FFB0C6', '#C5B3FF'], NIGHT = '#0B1030', LINE = '#BFE9FF';

/** `edge` contorno · `inner` trazos de dentro · `dots` chorros de puntitos · `eyes`, `cheeks` y `mouth`, la cara · `dust` [x, y, rx, ry], dónde brillan las lucecitas. */
const ART = {
  ballena: { edge: 'M96 128C70 100 44 96 18 66C54 58 84 70 104 96C112 66 140 46 172 46C168 80 148 106 124 124C160 196 236 134 336 122C456 108 566 152 574 232C578 302 500 334 400 334C262 338 142 268 96 128Z', inner: 'M250 316C330 306 420 296 470 262M300 326C370 318 440 308 500 276M350 332C410 326 470 316 528 290', dots: ['M404 108C404 84 396 66 372 58', 'M404 108C404 80 412 60 440 52', 'M404 108V48'], eyes: [[494, 208]], cheeks: [[462, 232]], mouth: 'M520 252Q498 268 474 256', dust: [390, 232, 150, 78] },
  cohete: { edge: 'M310 22C372 78 384 168 366 250L424 296V344L352 312H268L196 344V296L254 250C236 168 248 78 310 22Z', inner: 'M254 112H366M262 250H358', dots: ['M290 326V372', 'M310 326V384', 'M330 326V372'], eyes: [[290, 176], [330, 176]], cheeks: [[272, 196], [348, 196]], mouth: 'M296 200Q310 214 324 200', dust: [310, 180, 40, 90] },
  velero: { edge: 'M116 262H504L444 350H186ZM300 34V240H142ZM326 78V240H476Z', inner: 'M313 24V262', dots: ['M90 372Q120 356 150 372T210 372T270 372T330 372T390 372T450 372T510 372T570 372'], eyes: [[284, 296], [340, 296]], cheeks: [[260, 316], [364, 316]], mouth: 'M298 314Q312 328 326 314', dust: [250, 200, 40, 34] },
  gato: { edge: 'M178 44L262 104C292 94 328 94 358 104L442 44L452 196C452 292 386 346 310 346C234 346 168 292 168 196Z', inner: 'M200 236L120 222M202 262L128 272M420 236L500 222M418 262L492 272', dots: [], eyes: [[252, 200], [368, 200]], cheeks: [[222, 250], [398, 250]], mouth: 'M276 262Q294 280 310 262Q326 280 344 262', dust: [310, 150, 100, 34] },
  seta: { edge: 'M108 206C108 96 200 36 310 36C420 36 512 96 512 206C512 240 108 240 108 206ZM246 234L228 330Q310 372 392 330L374 234Z', inner: 'M176 150a26 22 0 1 0 52 0a26 22 0 1 0-52 0M290 92a30 24 0 1 0 60 0a30 24 0 1 0-60 0M398 156a26 22 0 1 0 52 0a26 22 0 1 0-52 0', dots: [], eyes: [[284, 284], [336, 284]], cheeks: [[262, 304], [358, 304]], mouth: 'M298 302Q310 314 322 302', dust: [310, 170, 130, 30] },
  corona: { edge: 'M146 326L104 112L210 206L310 50L410 206L516 112L474 326Z', inner: 'M152 292H468', dots: ['M310 28V8', 'M104 92V70', 'M516 92V70'], eyes: [[280, 224], [340, 224]], cheeks: [[252, 246], [368, 246]], mouth: 'M294 246Q310 262 326 246', dust: [310, 210, 110, 60] },
  dragon: { edge: 'M548 118C556 146 528 156 498 152C480 152 470 164 468 184C466 236 454 272 424 302L430 346H386L378 322C342 332 304 332 270 320L264 346H220L222 300C192 288 164 292 138 310C116 326 92 330 74 318L36 340L50 298L24 266L70 274C98 284 122 262 150 244C186 222 224 214 258 214C236 160 196 112 128 82C222 44 336 66 368 184L388 178L376 152L402 154L390 124L416 124L408 96L436 82L424 26L476 60C512 58 536 82 548 118Z', inner: 'M258 214C290 190 330 180 368 184M150 86C230 96 290 140 312 186M224 72C280 96 326 140 342 182M438 176C434 220 420 256 396 286M452 118L432 112M448 146L426 144', dots: ['M572 128Q590 122 606 132', 'M574 142Q592 146 604 160', 'M566 156Q578 168 582 184'], eyes: [[494, 98]], cheeks: [[470, 122]], mouth: 'M534 126Q516 140 496 128', dust: [330, 256, 90, 40] },
  tortuga: { edge: 'M108 268C108 150 198 66 308 66C416 66 494 138 506 232C514 194 552 178 582 202C612 230 602 282 560 290C536 294 514 294 496 290V330Q496 346 478 346H434Q418 346 418 330V300H222V330Q222 346 206 346H160Q144 346 144 330V294C112 294 86 302 56 318C62 292 82 274 108 268Z', inner: 'M108 268C230 284 390 284 506 256M252 108H364L404 176L364 246H252L212 176ZM252 108L226 88M364 108L392 88M404 176H484M212 176H132M252 246L242 274M364 246L374 272', dots: [], eyes: [[560, 228]], cheeks: [[536, 252]], mouth: 'M590 246Q576 262 556 256', dust: [308, 176, 120, 60] },
  buho: { edge: 'M208 34C250 68 370 68 412 34C430 78 428 112 416 144C470 130 536 124 588 76C596 170 540 256 424 264C412 312 370 340 310 340C250 340 208 312 196 264C80 256 24 170 32 76C84 124 150 130 204 144C192 112 190 78 208 34Z', inner: 'M226 122a42 42 0 1 0 84 0a42 42 0 1 0-84 0M310 122a42 42 0 1 0 84 0a42 42 0 1 0-84 0M560 112C538 190 488 226 428 232M526 122C506 164 470 190 424 196M60 112C82 190 132 226 192 232M94 122C114 164 150 190 196 196M262 222L278 238L294 222M326 222L342 238L358 222M294 260L310 276L326 260', dots: ['M270 356V376', 'M286 356V376', 'M334 356V376', 'M350 356V376'], eyes: [[268, 122], [352, 122]], cheeks: [[238, 184], [382, 184]], mouth: 'M296 156L310 184L324 156Z', dust: [310, 236, 80, 60] },
  pulpo: { edge: 'M310 24C404 24 456 90 448 166C444 200 454 222 482 230C516 242 546 226 552 192C602 236 572 306 502 300C468 298 442 288 424 272C428 306 456 324 492 310C488 356 422 374 388 332C376 316 370 302 364 286C358 314 338 336 310 336C282 336 262 314 256 286C250 302 244 316 232 332C198 374 132 356 128 310C164 324 192 306 196 272C178 288 152 298 118 300C48 306 18 236 68 192C74 226 104 242 138 230C166 222 176 200 172 166C164 90 216 24 310 24Z', inner: 'M250 96C262 76 280 64 300 60M420 254C440 270 474 280 506 276M200 254C180 270 146 280 114 276M300 314h20', dots: [], eyes: [[268, 164], [352, 164]], cheeks: [[234, 206], [386, 206]], mouth: 'M286 208Q310 232 334 208', dust: [310, 110, 100, 60] },
  jirafa: { edge: 'M520 78C544 88 544 116 518 120C494 124 470 122 454 118C442 166 430 212 432 258V352H396V292C346 304 270 304 222 292V352H186V262C176 238 184 218 206 212C254 200 306 206 346 194C374 156 390 110 402 68L364 50L408 42L404 8H418L430 32L444 6H458L452 38C480 44 502 62 520 78Z', inner: 'M412 98l24 0l4 20l-22 8l-14-10ZM396 140l30 0l2 22l-24 8l-16-12ZM376 184l34-2l4 24l-26 10l-22-14ZM330 220l30-6l14 18l-14 20l-32-4ZM268 224l28-6l16 18l-14 20l-32-6ZM214 232l26-6l14 18l-14 18l-24-6ZM296 270l30-6l10 20l-34 6ZM378 236l30-6l8 24l-26 12l-18-14Z', dots: ['M178 230Q146 244 142 292', 'M142 292V318'], eyes: [[466, 74]], cheeks: [[454, 98]], mouth: 'M526 104Q510 112 492 104', dust: [300, 250, 100, 30] },
  tetera: { edge: 'M204 134C234 110 262 102 288 98C276 72 288 48 310 48C332 48 344 72 332 98C358 102 386 110 416 134C480 84 572 118 562 198C554 258 498 288 446 284C430 316 410 334 388 346H232C198 328 174 296 170 256C126 254 108 212 100 172C94 146 78 134 48 130L66 92C128 96 150 128 162 164C168 178 178 178 184 164C188 152 194 142 204 134ZM446 160C462 192 464 220 456 250C492 248 522 226 524 194C526 158 484 144 446 160Z', inner: 'M204 134Q310 158 416 134M182 286Q310 316 438 286', dots: ['M44 104Q30 86 44 68T40 32', 'M72 74Q62 58 74 44'], eyes: [[278, 208], [342, 208]], cheeks: [[246, 234], [374, 234]], mouth: 'M294 232Q310 248 326 232', dust: [310, 250, 100, 40] },
};
export const CAN_DRAW = Object.freeze(Object.keys(ART).filter((id) => FIGURES[id]));

const put = (node, x, y, w) => { for (const [k, v] of Object.entries({ x: f(x - w / 2), y: f(y - w / 2), width: f(w), height: f(w) })) node.setAttribute(k, v); return node; };

export function cieloEl({ shape = null, points = null, stage = 2, colors = null, faces = null, mine = null, mini = false, size = null, title } = {}) {
  const figure = shape && ART[shape] && FIGURES[shape];
  const d = defs(), s = root(`0 0 ${W} ${H}`, { size, title: title ?? (figure ? `${figure.name}, dibujada con luces`.replace(/^(El .*)dibujada/, '$1dibujado') : 'Las luces que ya se ven del dibujo'), cls: `tor-cielo${mini ? ' tor-cielo--mini' : ''}` });
  s.append(d.el);
  const glow = LIGHTS.map((c) => (mini ? null : d.rad([[0, c, 0.6], [1, c, 0]], 0.5, 0.5, 0.5)));
  const light = (x, y, r, i, cls) => g({ class: cls }, [glow[i % 5] && C(x, y, r * 1.8, glow[i % 5]), spark(x, y, r, LIGHTS[i % 5])]);
  if (!figure) { (points ?? []).forEach(([x, y], i) => s.append(light(x * K, y * K, 11, i, 'tor-cielo__dot'))); return s; }

  const art = ART[shape], r = rng(shape), [c1, c2, c3] = stage >= 2 ? [colors?.[0] ?? '#4CC9F0', colors?.[1] ?? colors?.[0] ?? '#6C4DF6', colors?.[2] ?? colors?.[1] ?? '#FF6B8B'] : ['#8FA4E8', '#5B68C9', '#3E4AA8'], full = stage >= 2 ? 1 : 0.6;
  const line = (path, w, o = 1, dash = null, cls = null) => P(path, null, stroke(LINE, w, { opacity: o, 'stroke-dasharray': dash, class: cls }));
  s.append(g({ transform: `translate(0 ${TOP})` }, [
    P(art.edge, d.lin([[0, c1, 0.62 * full], [0.55, c2, 0.52 * full], [1, c3, 0.46 * full]], 0, 0, 1, 1), { class: 'tor-cielo__fill' }),
    P(art.edge, null, stroke(LINE, mini ? 7 : 2.8, { opacity: 0.9, pathLength: 1, class: 'tor-cielo__line' })),
    g({ class: 'tor-cielo__fill' }, [line(art.inner, mini ? 6 : 2.4, 0.5), art.dots.map((x) => line(x, mini ? 7 : 2.8, 0.95, mini ? null : '0.1 9'))]),
  ]));
  if (!mini) {
    const [cx, cy, rx, ry] = art.dust;
    s.append(g({ class: 'tor-cielo__dust' }, Array.from({ length: stage >= 2 ? 34 : 16 }, (_, i) => { const a = r.r(0, 6.28), k = Math.sqrt(r.r(0, 1)); return spark(cx + Math.cos(a) * rx * k, cy + TOP + Math.sin(a) * ry * k, r.r(2.2, 4.4), LIGHTS[i % 5]); })));
  }
  const m = mini ? 1.35 : 1;
  s.append(g({ class: 'tor-cielo__fill', transform: `translate(0 ${TOP})` }, [
    art.cheeks.map(([x, y]) => E(x, y, 13 * m, 8 * m, '#FF7FA6', { opacity: 0.8 })),
    art.eyes.map(([x, y]) => [C(x, y, 15 * m, NIGHT), C(x - 5, y - 6, 5.4 * m, '#FFFFFF'), C(x + 5, y + 6, 2.6 * m, '#FFFFFF')]),
    P(art.mouth, null, stroke(NIGHT, 6 * m)),
  ]));
  // Las luces: en las que son de alguien, su avatar. En pequeño basta con la mitad.
  figure.points.forEach(([px, py], i) => {
    const who = faces?.[i] ?? [], x = px * K, y = py * K;
    if (!who.length) { if (!mini || i % 2 === 0) s.append(light(x, y, mini ? 13 : 9, i, 'tor-cielo__dot')); return; }
    const w = who.length > 1 ? 32 : 40, gap = who.length > 1 ? w * 0.4 : 0;
    s.append(g({ class: 'tor-cielo__face', 'data-point': i }, who.slice(0, 2).map((node, n) => { const at = x + (n ? gap : -gap); return [C(at, y, w * 0.58, NIGHT, stroke(i === mine ? '#FFFFFF' : '#FFE27A', i === mine ? 4 : 2.4)), put(node, at, y, w)]; })));
  });
  if (mine !== null && figure.points[mine]) {
    const [x, y] = figure.points[mine].map((v) => v * K);
    if (mini || !faces?.[mine]?.length) s.append(g({ class: 'tor-cielo__mine' }, [C(x, y, 62, d.rad([[0, '#FFE27A', 0.95], [1, '#FFE27A', 0]], 0.5, 0.5, 0.5)), P(starD(x, y, mini ? 44 : 26, mini ? 20 : 12), '#FFD34D', stroke('#FFFFFF', mini ? 7 : 4))]));
    else s.querySelector(`[data-point="${mine}"]`).prepend(C(x, y, 46, d.rad([[0, '#FFE27A', 0.95], [1, '#FFE27A', 0]], 0.5, 0.5, 0.5)));
  }
  if (stage >= 3) s.append(g({ class: 'tor-cielo__shot' }, [P(`M${W - 40} 18L${W - 190} 66`, null, stroke(d.lin([[0, '#FFF6C9', 0], [1, '#FFF6C9', 0.95]], 1, 0, 0, 0), mini ? 12 : 6)), spark(W - 196, 68, mini ? 34 : 20, '#FFF6C9')]));
  return s;
}

/** Dónde cae cada punto de una figura, de 0 a 1 en la caja del dibujo: para que un avatar vuelva volando a su estrella. */
export const faceSpots = (shape) => (FIGURES[shape]?.points ?? []).map(([x, y]) => [x / SKY_BOX.width, y / SKY_BOX.height]);

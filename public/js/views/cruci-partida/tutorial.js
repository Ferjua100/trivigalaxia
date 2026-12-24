// TriviGalaxia — El primer crucigrama se aprende jugándolo: tres frases de Lumi, cada una cuando hace falta, y nada que cerrar.
// Sale en el nivel 1 del primer mapa mientras no se haya terminado nunca. No guarda nada: mira cómo va el tablero.
// Con la lectura en voz alta encendida, cada frase se lee una vez, delante de la pista que toque (`porLeer`); y siempre está su altavoz.
//
//   const t = tutorial(ctx, { board, helps, el });  t.paso(view)   tras cada cambio · t.porLeer()   · t.fin()

import { h, animate, reducedMotion } from '/js/core/dom.js';
import { speakerEl } from '/js/art/crucigramas/tablero.js';
import { lumiMapEl } from '/js/art/crucigramas/iconos.js';

/** ¿Es la primera vez que lo juega? */
export const esPrimera = (view) => view.play === 'barrio-01' && !view.best.timesDone && !view.board.done;

export function tutorial(ctx, { board, helps, el, map }) {
  const texto = h('p.cruc-guia__texto', { role: 'status' });
  const oir = !ctx.tts?.supported ? null : h('button.cruc-guia__oir', { type: 'button', aria: { label: 'Escuchar lo que dice Lumi' }, 'on:click': () => { pendiente = null; ctx.tts.speak(texto.textContent, { force: true }); } }, speakerEl());
  const bola = h('div.cruc-guia', { hidden: true }, h('span.cruc-guia__lumi', { aria: { hidden: 'true' } }, lumiMapEl(map, { size: null, mood: 'happy', animated: false })), texto, oir);
  // justo después de la cabecera: en vertical ocupa su propio renglón y no tapa nada
  el.querySelector('.cru-cabecera').after(bola);
  let actual = null, senal = null, pendiente = null;
  const apagar = () => { senal?.classList.remove('es-senal'); senal = null; };
  const ver = (si) => { bola.hidden = !si; el.classList.toggle('con-guia', si); };
  function decir(id, frase, donde) {
    if (id === actual) return;
    actual = id; apagar();
    texto.textContent = pendiente = frase; ver(true);
    senal = donde; senal?.classList.add('es-senal');
    if (!reducedMotion()) animate(bola, [{ translate: '0 -30%', scale: '.85', opacity: 0 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 320, easing: 'back', fill: 'none' });
  }
  const callar = () => { actual = pendiente = null; ver(false); apagar(); };
  return {
    paso(view) {
      const hechas = view.board.rows.filter((r) => r.done).length, faltan = view.board.rows.length - hechas, sabe = view.board.secret.known;
      if (view.board.done) callar();
      else if (hechas === 0) decir('escribe', 'Lee la pista de abajo y escribe la palabra, letra a letra.', board.art.cellEl(0, 0)?.parentElement);
      else if (hechas === 1 && !sabe) decir('columna', '¡Genial! Mira la columna dorada: con sus letras sale una palabra secreta.', board.art.tray.querySelector('.cru-columna'));
      else if (hechas === 2 && !sabe) decir('fallar', 'Si fallas no pasa nada: las letras buenas se quedan en su sitio.', null);
      else if (faltan > 0 && !sabe) decir('secreta', '¿Ya adivinas la palabra secreta? Toca «¡Ya la sé!» y gana monedas.', helps.querySelector('.cru-ayuda--secret'));
      else callar();
    },
    /** La frase que aún no se ha leído en voz alta, una sola vez. */
    porLeer() { const frase = pendiente; pendiente = null; return frase; },
    /** Se ha quitado de en medio (abrir la secreta). */
    callar,
    fin() { callar(); bola.remove(); },
  };
}

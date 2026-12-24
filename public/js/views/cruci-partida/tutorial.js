// TriviGalaxia — El primer crucigrama se aprende jugándolo: tres frases de Lumi, cada una cuando hace falta, y nada que cerrar.
// Sale en el nivel 1 del primer mapa mientras no se haya terminado nunca. No guarda nada: mira cómo va el tablero.
//
//   const t = tutorial({ board, helps, el });  t.paso(view)   tras cada cambio · t.fin()

import { h, animate, reducedMotion } from '/js/core/dom.js';
import { lumiMapEl } from '/js/art/crucigramas/iconos.js';

/** ¿Es la primera vez que lo juega? */
export const esPrimera = (view) => view.play === 'barrio-01' && !view.best.timesDone && !view.board.done;

export function tutorial({ board, helps, el, map }) {
  const texto = h('p.cruc-guia__texto'), bola = h('div.cruc-guia', { role: 'status', hidden: true }, h('span.cruc-guia__lumi', { aria: { hidden: 'true' } }, lumiMapEl(map, { size: null, mood: 'happy', animated: false })), texto);
  el.append(bola);
  let actual = null, senal = null;
  const apagar = () => { senal?.classList.remove('es-senal'); senal = null; };
  function decir(id, frase, donde) {
    if (id === actual) return;
    actual = id; apagar();
    texto.textContent = frase; bola.hidden = false;
    senal = donde; senal?.classList.add('es-senal');
    if (!reducedMotion()) animate(bola, [{ transform: 'translate(-50%, -30%) scale(.85)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }], { duration: 320, easing: 'back', fill: 'none' });
  }
  const callar = () => { actual = null; bola.hidden = true; apagar(); };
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
    /** Se ha quitado de en medio (tocar la guía o abrir la secreta). */
    callar,
  };
}

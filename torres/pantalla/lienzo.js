// Torres · la vida de las torres se tiene que leer: el motor la escribe a la escala del campo, y aquí nunca baja de 13 px.

const VIDA_MIN = 13;

/** Repasa los números que se escriben en el lienzo. Hay que llamarla antes de crear quien dibuja el campo. */
export function pincel(canvas) {
  const g = canvas.getContext('2d');
  for (const como of ['fillText', 'strokeText']) {
    const escribe = g[como];
    g[como] = (texto, ...sitio) => {
      const antes = g.font, corta = /^\d{2,}$/.test(texto) && parseFloat(/([\d.]+)px/.exec(antes)[1]) < VIDA_MIN;
      if (corta) g.font = antes.replace(/[\d.]+px/, `${VIDA_MIN}px`);
      escribe.call(g, texto, ...sitio);
      if (corta) g.font = antes;
    };
  }
}

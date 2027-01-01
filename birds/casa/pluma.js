// Multiplica Birds en la web · LA PLUMA DE LOS COFRES DE ADORNOS: los cofres que ya dibujaba el juego, con una pluma pintada encima para que no se tomen por
// un cofre de la web ni por los que se abren dentro de un nivel (docs/COFRES-DE-JUEGO.md). Se pinta al llegar el dibujo (arte.js): quien lo usa no se entera.
const COFRE = /^chest_(wood|silver|gold|epic|legend)_(closed|ajar|open)$/;
/** Hacia la derecha, de la punta del cañón (0) al final (1), y el ancho, sobre ese largo. */
const LADO = new Path2D('M.16 .01 C.3 .17 .62 .24 1 -.03 C.74 -.22 .36 -.24 .16 .01 Z'), CORTES = new Path2D('M.5 .0 L.42 .2 M.68 .01 L.64 .17 M.44 -.01 L.56 -.2 M.62 -.01 L.76 -.15');

export function conPluma(clave, imagen) {
  const m = COFRE.exec(clave);
  if (!m) return imagen;
  const w = imagen.width, h = imagen.height, lienzo = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = lienzo.getContext('2d');
  g.drawImage(imagen, 0, 0);
  const largo = w * 0.36;
  g.translate(w * (m[2] === 'closed' ? 0.075 : 0.07), h * (m[1] === 'legend' ? 0.9 : 0.93)); g.rotate(-0.62); g.scale(largo, largo);
  g.lineJoin = g.lineCap = 'round';
  const raya = (ruta, ancho, color) => { g.lineWidth = ancho; g.strokeStyle = color; g.stroke(ruta); };
  const canon = new Path2D('M.02 .04 L.86 -.02');
  raya(LADO, 0.17, '#3b2414'); raya(canon, 0.15, '#3b2414');
  raya(LADO, 0.1, '#ffffff'); raya(canon, 0.08, '#ffffff');
  const color = g.createLinearGradient(0.15, 0, 1, 0);
  color.addColorStop(0, '#ffd23f'); color.addColorStop(0.45, '#ff7a3d'); color.addColorStop(1, '#e5284b');
  g.fillStyle = color; g.fill(LADO);
  raya(CORTES, 0.022, 'rgba(59,36,20,.55)'); raya(canon, 0.035, '#fff6dc');
  return lienzo;
}

// Respaldos PROCEDURALES del MUNDO 10 «El Reino de los Dragones» (4.0). Dueño: agente `world10`.
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo se ejecuta si la clave NO
// está en assets/manifest.json. Claves propias del mundo (no vienen de Higgsfield):
//   fx_w10_puddle   charco de cera derretida (lo que queda de un bloque de cera)
//   fx_w10_plate    placa de armadura (contador del Dragón Blindado)
//   fx_w10_lava     charco de lava burbujeante (géiseres y suelo en llamas de Ignar)
//   fx_w10_heart    corazón de fuego (punto débil de Ignar)

const INK = '#2b2d42';

export default {
  fx_w10_puddle(scene, key, U) {
    U.canvasTex(scene, key, 160, 44, (ctx) => {
      ctx.beginPath();
      ctx.ellipse(80, 26, 74, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(34, 20, 26, 9, 0, 0, Math.PI * 2);
      ctx.ellipse(126, 22, 24, 8, 0, 0, Math.PI * 2);
      const g = ctx.createLinearGradient(0, 8, 0, 42);
      g.addColorStop(0, '#fff3c4');
      g.addColorStop(1, '#f2c14e');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#b8862a';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.ellipse(58, 20, 22, 4, -0.1, 0, Math.PI * 2);
      ctx.fill();
    });
  },
  fx_w10_plate(scene, key, U) {
    U.canvasTex(scene, key, 44, 48, (ctx) => {
      // escudo de placa con remaches
      ctx.beginPath();
      ctx.moveTo(6, 6);
      ctx.lineTo(38, 6);
      ctx.lineTo(38, 26);
      ctx.quadraticCurveTo(38, 40, 22, 45);
      ctx.quadraticCurveTo(6, 40, 6, 26);
      ctx.closePath();
      const g = ctx.createLinearGradient(6, 6, 38, 44);
      g.addColorStop(0, '#eef2f5');
      g.addColorStop(0.5, '#aeb9c2');
      g.addColorStop(1, '#6f7c86');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = '#4a5560';
      for (const [x, y] of [[13, 13], [31, 13], [22, 36]]) {
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 20);
      ctx.lineTo(12, 28);
      ctx.stroke();
    });
  },
  fx_w10_lava(scene, key, U) {
    U.canvasTex(scene, key, 200, 56, (ctx) => {
      ctx.beginPath();
      ctx.ellipse(100, 32, 94, 19, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#3a1a12';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(100, 31, 84, 14, 0, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(100, 30, 4, 100, 30, 86);
      g.addColorStop(0, '#fff3a0');
      g.addColorStop(0.45, '#ffa726');
      g.addColorStop(1, '#e53b12');
      ctx.fillStyle = g;
      ctx.fill();
      // burbujas
      for (const [x, y, r] of [[60, 28, 7], [112, 34, 5], [140, 27, 8], [88, 24, 4]]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd54f';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#e65100';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fill();
      }
    });
  },
  fx_w10_heart(scene, key, U) {
    U.canvasTex(scene, key, 96, 96, (ctx) => {
      const g = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
      g.addColorStop(0, 'rgba(255,255,220,1)');
      g.addColorStop(0.35, 'rgba(255,190,60,0.95)');
      g.addColorStop(0.7, 'rgba(255,90,20,0.55)');
      g.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 96, 96);
      // corazón
      ctx.beginPath();
      ctx.moveTo(48, 70);
      ctx.bezierCurveTo(14, 48, 26, 22, 48, 38);
      ctx.bezierCurveTo(70, 22, 82, 48, 48, 70);
      ctx.closePath();
      ctx.fillStyle = '#fff8d0';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e65100';
      ctx.stroke();
    });
  },
};

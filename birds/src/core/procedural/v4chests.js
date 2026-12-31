// Respaldos PROCEDURALES 4.0: cofres y tienda (agente chests-shop).
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo si la clave no está en el manifest.
//   fx_chest_ray       haz de luz (blanco, se tiñe; mezcla aditiva): rayos de la apertura
//   fx_chest_glow      resplandor redondo suave (blanco, se tiñe)
//   fx_chest_spark     destello de cuatro puntas (blanco, se tiñe)
//   fx_chest_beam      columna de luz que sale del cofre abierto (blanco, se tiñe)
//   fx_chest_rune      runa brillante (partícula del cofre épico)
//   fx_chest_shard     esquirla de cristal (partícula del cofre legendario; se tiñe)
//   fx_chest_dust      nube de polvo (madera)
//   icon_shop_world    globo con bandera (categoría «Mundos» de la Tienda)
//   icon_shop_filter   embudo (filtro de estado)
//   icon_shop_info     «i» en un círculo (probabilidades)
const INK = '#3B2414';

function star4(ctx, x, y, r, k = 0.22) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * k : r;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export default {
  fx_chest_ray(scene, key, U) {
    U.canvasTex(scene, key, 64, 256, (ctx) => {
      const g = ctx.createLinearGradient(0, 256, 0, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(28, 256);
      ctx.lineTo(36, 256);
      ctx.lineTo(64, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
    });
  },
  fx_chest_glow(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx) => {
      const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
      g.addColorStop(0.65, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    });
  },
  fx_chest_spark(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#FFFFFF';
      star4(ctx, 32, 32, 30, 0.16);
      ctx.fill();
    });
  },
  fx_chest_beam(scene, key, U) {
    U.canvasTex(scene, key, 256, 512, (ctx) => {
      const g = ctx.createLinearGradient(0, 512, 0, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.3)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(70, 512);
      ctx.lineTo(186, 512);
      ctx.lineTo(256, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      // núcleo más brillante
      const g2 = ctx.createLinearGradient(0, 512, 0, 120);
      g2.addColorStop(0, 'rgba(255,255,255,0.8)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(104, 512);
      ctx.lineTo(152, 512);
      ctx.lineTo(176, 120);
      ctx.lineTo(80, 120);
      ctx.closePath();
      ctx.fill();
    });
  },
  fx_chest_rune(scene, key, U) {
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
      g.addColorStop(0, 'rgba(160,220,255,0.9)');
      g.addColorStop(1, 'rgba(120,80,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 48, 48);
      ctx.strokeStyle = '#E8F6FF';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(18, 38);
      ctx.lineTo(18, 10);
      ctx.lineTo(32, 18);
      ctx.lineTo(18, 26);
      ctx.lineTo(32, 38);
      ctx.stroke();
    });
  },
  fx_chest_shard(scene, key, U) {
    U.canvasTex(scene, key, 40, 56, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 40, 56);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.5, 'rgba(255,255,255,0.75)');
      g.addColorStop(1, 'rgba(255,255,255,0.35)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(20, 2);
      ctx.lineTo(36, 22);
      ctx.lineTo(22, 54);
      ctx.lineTo(4, 26);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20, 2);
      ctx.lineTo(21, 54);
      ctx.moveTo(4, 26);
      ctx.lineTo(36, 22);
      ctx.stroke();
    });
  },
  fx_chest_dust(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      for (const [x, y, r] of [[24, 36, 18], [40, 30, 16], [34, 44, 14]]) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(240,215,170,0.8)');
        g.addColorStop(1, 'rgba(240,215,170,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      }
    });
  },
  icon_shop_world(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      // globo
      const g = ctx.createRadialGradient(52, 58, 6, 60, 70, 48);
      g.addColorStop(0, '#8FE3FF');
      g.addColorStop(1, '#1E7FC8');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(60, 72, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#5BD06A';
      ctx.beginPath();
      ctx.ellipse(40, 58, 22, 16, 0.4, 0, Math.PI * 2);
      ctx.ellipse(78, 92, 24, 14, -0.3, 0, Math.PI * 2);
      ctx.ellipse(86, 52, 12, 9, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(42, 48, 20, 10, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 6;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.arc(60, 72, 44, 0, Math.PI * 2);
      ctx.stroke();
      // bandera
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(84, 40);
      ctx.lineTo(84, 8);
      ctx.stroke();
      ctx.fillStyle = '#FF5A5F';
      ctx.beginPath();
      ctx.moveTo(84, 8);
      ctx.lineTo(120, 18);
      ctx.lineTo(84, 30);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    });
  },
  icon_shop_filter(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(8, 10);
      ctx.lineTo(56, 10);
      ctx.lineTo(38, 32);
      ctx.lineTo(38, 54);
      ctx.lineTo(26, 46);
      ctx.lineTo(26, 32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  },
  icon_shop_info(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      const g = ctx.createLinearGradient(0, 4, 0, 60);
      g.addColorStop(0, '#6EC6FF');
      g.addColorStop(1, '#2B7FD6');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(32, 32, 27, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(32, 18, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(27, 27, 10, 24, 4);
      ctx.fill();
    });
  },
};

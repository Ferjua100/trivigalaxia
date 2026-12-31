// Respaldos PROCEDURALES 4.0 de la fundación (claves que NO vienen de Higgsfield). Mapa { clave: (scene, key, U) => {…} }.
//   fx_variant_aura        halo blanco suave (se tiñe con el color de la variante, mezcla aditiva)
//   fx_variant_shield      cúpula del «Escudo legendario»
//   fx_variant_elite       insignia de élite: galón dorado
//   fx_variant_legendary   insignia legendaria: corona morada
//   fx_variant_ascended    insignia ascendida: alas turquesa con estrella
//   icon_lock4             candado (mundos y modos bloqueados)

function badgeBase(ctx, s, c1, c2) {
  const g = ctx.createRadialGradient(s / 2, s * 0.42, 2, s / 2, s / 2, s / 2);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2b2d42';
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 8, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
}

function outline(ctx, fill) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#2b2d42';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

export default {
  fx_variant_aura(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      // puntas de luz
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
        ctx.lineTo(64 + Math.cos(a) * (i % 2 ? 54 : 60), 64 + Math.sin(a) * (i % 2 ? 54 : 60));
        ctx.stroke();
      }
    });
  },
  fx_variant_shield(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(52, 46, 6, 64, 64, 62);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.5, 'rgba(179,136,255,0.22)');
      g.addColorStop(1, 'rgba(124,77,255,0.5)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(225,200,255,0.95)';
      ctx.stroke();
      // facetas hexagonales
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      for (let r = 22; r <= 48; r += 26) {
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * Math.PI * 2 + r;
          const x = 64 + Math.cos(a) * r;
          const y = 64 + Math.sin(a) * r;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    });
  },
  fx_variant_elite(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      badgeBase(ctx, 64, '#fff3b0', '#e09a00');
      // dos galones
      for (const y of [24, 36]) {
        ctx.beginPath();
        ctx.moveTo(18, y);
        ctx.lineTo(32, y - 10);
        ctx.lineTo(46, y);
        ctx.lineTo(46, y + 7);
        ctx.lineTo(32, y - 3);
        ctx.lineTo(18, y + 7);
        ctx.closePath();
        outline(ctx, '#ffffff');
      }
    });
  },
  fx_variant_legendary(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      badgeBase(ctx, 64, '#e6d2ff', '#6a2fd1');
      // corona
      ctx.beginPath();
      ctx.moveTo(16, 44);
      ctx.lineTo(14, 22);
      ctx.lineTo(24, 32);
      ctx.lineTo(32, 16);
      ctx.lineTo(40, 32);
      ctx.lineTo(50, 22);
      ctx.lineTo(48, 44);
      ctx.closePath();
      outline(ctx, '#ffd54f');
      ctx.fillStyle = '#ff5a8a';
      ctx.beginPath();
      ctx.arc(32, 37, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  },
  fx_variant_ascended(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      badgeBase(ctx, 64, '#d8fff6', '#00a88a');
      // alas
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(32 + dir * 6, 38);
        ctx.quadraticCurveTo(32 + dir * 26, 34, 32 + dir * 22, 16);
        ctx.quadraticCurveTo(32 + dir * 14, 26, 32 + dir * 6, 28);
        ctx.closePath();
        outline(ctx, '#ffffff');
      }
      // estrella central
      ctx.beginPath();
      U.starPath(ctx, 32, 34, 11, 5, 5);
      outline(ctx, '#ffd54f');
    });
  },
  icon_lock4(scene, key, U) {
    U.canvasTex(scene, key, 96, 96, (ctx) => {
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#5d6b7a';
      ctx.beginPath();
      ctx.arc(48, 40, 18, Math.PI, 0);
      ctx.stroke();
      U.roundRect(ctx, 20, 40, 56, 44, 10);
      const g = ctx.createLinearGradient(0, 40, 0, 84);
      g.addColorStop(0, '#ffd54f');
      g.addColorStop(1, '#e09a00');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#5d3a1a';
      ctx.stroke();
      ctx.fillStyle = '#5d3a1a';
      ctx.beginPath();
      ctx.arc(48, 58, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(45, 58, 6, 14);
    });
  },
};

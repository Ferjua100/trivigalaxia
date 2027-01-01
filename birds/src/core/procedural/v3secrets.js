// Respaldos PROCEDURALES 3.0 — archivo del agente "secrets". Mapa { 'clave_textura': (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (el arte de Higgsfield ya instalado tiene
// prioridad). Estas claves NO están en el manifest, así que estos dibujos son los definitivos:
//   icon_sec_tough     escudo de acero (insignia de «enemigo resistente» y ficha del HUD)
//   icon_sec_mystery   marca «aquí hay algo oculto»: interrogación morada con destellos
//   icon_sec_check     chapa verde con marca de «completado»
//   icon_sec_crown     corona dorada de «tres estrellas»
//   icon_sec_pending   chapa naranja con flecha de «pendiente» (leyenda)
//   fx_sec_glow        halo blanco suave para teñir (brillos de la selección de nivel y del descubrimiento)
//   fx_sec_keyhole     ojo de cerradura luminoso (animación de descubrimiento)
// U = PlaceholderFactory.utils (canvasTex, roundRect, shade…). Claves SIEMPRE en minúsculas.

const TAU = Math.PI * 2;

function badge(ctx, w, fill, dark) {
  const c = w / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.arc(c, c + 4, w * 0.44, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5d3a1a';
  ctx.beginPath();
  ctx.arc(c, c, w * 0.45, 0, TAU);
  ctx.fill();
  const g = ctx.createLinearGradient(0, w * 0.1, 0, w * 0.9);
  g.addColorStop(0, fill);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, w * 0.39, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(c, c - w * 0.2, w * 0.26, w * 0.12, 0, 0, TAU);
  ctx.fill();
}

function star4(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const rr = i % 2 ? r * 0.32 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

export default {
  icon_sec_tough(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx, w, h) => {
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.08);
        ctx.quadraticCurveTo(w * 0.72, h * 0.2, w * 0.88, h * 0.2);
        ctx.quadraticCurveTo(w * 0.9, h * 0.66, w * 0.5, h * 0.93);
        ctx.quadraticCurveTo(w * 0.1, h * 0.66, w * 0.12, h * 0.2);
        ctx.quadraticCurveTo(w * 0.28, h * 0.2, w * 0.5, h * 0.08);
        ctx.closePath();
      };
      path();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#2b3350';
      ctx.stroke();
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#e9eefb');
      g.addColorStop(0.5, '#9fb0d6');
      g.addColorStop(1, '#5c6d99');
      ctx.fillStyle = g;
      path();
      ctx.fill();
      // mitad sombreada y remaches
      ctx.save();
      path();
      ctx.clip();
      ctx.fillStyle = 'rgba(40,52,90,0.22)';
      ctx.fillRect(w * 0.5, 0, w * 0.5, h);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(w * 0.34, h * 0.3, w * 0.12, h * 0.07, -0.5, 0, TAU);
      ctx.fill();
      ctx.restore();
      // cruz de refuerzo dorada
      ctx.strokeStyle = '#ffc93c';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.3);
      ctx.lineTo(w * 0.5, h * 0.68);
      ctx.moveTo(w * 0.32, h * 0.45);
      ctx.lineTo(w * 0.68, h * 0.45);
      ctx.stroke();
    });
  },

  icon_sec_mystery(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx, w) => {
      const halo = ctx.createRadialGradient(w / 2, w / 2, w * 0.1, w / 2, w / 2, w * 0.5);
      halo.addColorStop(0, 'rgba(209,179,255,0.75)');
      halo.addColorStop(1, 'rgba(126,87,194,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, w);
      ctx.fillStyle = '#311b92';
      ctx.beginPath();
      ctx.arc(w / 2, w / 2, w * 0.33, 0, TAU);
      ctx.fill();
      const g = ctx.createLinearGradient(0, w * 0.2, 0, w * 0.8);
      g.addColorStop(0, '#9c7bea');
      g.addColorStop(1, '#5e35b1');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(w / 2, w / 2, w * 0.28, 0, TAU);
      ctx.fill();
      ctx.font = `bold ${Math.round(w * 0.44)}px "Baloo 2", "Fredoka", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#311b92';
      ctx.strokeText('?', w / 2, w * 0.53);
      ctx.fillStyle = '#fff59d';
      ctx.fillText('?', w / 2, w * 0.53);
      star4(ctx, w * 0.17, w * 0.22, w * 0.11, '#fff59d');
      star4(ctx, w * 0.86, w * 0.3, w * 0.08, '#ffffff');
      star4(ctx, w * 0.8, w * 0.84, w * 0.1, '#fff59d');
    });
  },

  icon_sec_check(scene, key, U) {
    U.canvasTex(scene, key, 96, 96, (ctx, w) => {
      badge(ctx, w, '#51d88a', '#1e9e57');
      ctx.strokeStyle = '#0f5c31';
      ctx.lineWidth = 17;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.29, w * 0.52);
      ctx.lineTo(w * 0.44, w * 0.66);
      ctx.lineTo(w * 0.72, w * 0.36);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.stroke();
    });
  },

  icon_sec_pending(scene, key, U) {
    U.canvasTex(scene, key, 96, 96, (ctx, w) => {
      badge(ctx, w, '#ffa733', '#e06f00');
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#7a3d00';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.38, w * 0.28);
      ctx.lineTo(w * 0.72, w * 0.5);
      ctx.lineTo(w * 0.38, w * 0.72);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    });
  },

  icon_sec_crown(scene, key, U) {
    U.canvasTex(scene, key, 128, 96, (ctx, w, h) => {
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(w * 0.14, h * 0.82);
        ctx.lineTo(w * 0.08, h * 0.3);
        ctx.lineTo(w * 0.3, h * 0.52);
        ctx.lineTo(w * 0.5, h * 0.12);
        ctx.lineTo(w * 0.7, h * 0.52);
        ctx.lineTo(w * 0.92, h * 0.3);
        ctx.lineTo(w * 0.86, h * 0.82);
        ctx.closePath();
      };
      path();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#7a4a00';
      ctx.stroke();
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fff3a0');
      g.addColorStop(0.55, '#ffc93c');
      g.addColorStop(1, '#e09a00');
      ctx.fillStyle = g;
      path();
      ctx.fill();
      ctx.fillStyle = '#e09a00';
      ctx.fillRect(w * 0.16, h * 0.68, w * 0.68, h * 0.1);
      for (const [x, y, c] of [
        [0.08, 0.3, '#ff5a5f'],
        [0.5, 0.12, '#4fc3f7'],
        [0.92, 0.3, '#ff5a5f'],
      ]) {
        ctx.fillStyle = '#7a4a00';
        ctx.beginPath();
        ctx.arc(w * x, h * y, 9, 0, TAU);
        ctx.fill();
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(w * x, h * y, 6, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(w * 0.36, h * 0.6, w * 0.07, h * 0.05, -0.4, 0, TAU);
      ctx.fill();
    });
  },

  fx_sec_glow(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.14)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    });
  },

  fx_sec_keyhole(scene, key, U) {
    U.canvasTex(scene, key, 128, 160, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h * 0.4, 4, w / 2, h * 0.45, w * 0.6);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, '#fff59d');
      g.addColorStop(1, '#ffc93c');
      const path = () => {
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.34, w * 0.25, 0, TAU);
        ctx.moveTo(w * 0.4, h * 0.42);
        ctx.lineTo(w * 0.28, h * 0.9);
        ctx.lineTo(w * 0.72, h * 0.9);
        ctx.lineTo(w * 0.6, h * 0.42);
        ctx.closePath();
      };
      path();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#4a148c';
      ctx.stroke();
      ctx.fillStyle = g;
      path();
      ctx.fill();
    });
  },
};

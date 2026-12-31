// Respaldos PROCEDURALES 3.0 — archivo del agente "mechanics". Mapa { 'clave_textura': (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (el arte de Higgsfield ya instalado tiene
// prioridad). U = PlaceholderFactory.utils (canvasTex, glossyEllipse, roundRect, shade…).
//
// Claves NUEVAS de las mecánicas (no están en el arte):
//   trap_plate     botón rojo de presión (trampa 'drop')
//   trap_clamp     pinza metálica que sujeta las rocas de una trampa
// Respaldo de las claves del arte que usan las mecánicas (por si falta alguna imagen):
//   obj_core, obj_shieldgen, obj_hub, obj_ropehook, trap_glove, obj_lever_off, obj_lever_on

const outline = (ctx, lw = 5, color = '#2b2d42') => {
  ctx.lineWidth = lw;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.stroke();
};

function metal(ctx, x, y, w, h, r, U, base = '#90a4ae') {
  U.roundRect(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#eceff1');
  g.addColorStop(0.5, base);
  g.addColorStop(1, '#546e7a');
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx, 4);
}

function lever(on) {
  return (scene, key, U) =>
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      // palanca
      ctx.save();
      ctx.translate(64, 92);
      ctx.rotate(on ? 0.5 : -0.5);
      metal(ctx, -7, -74, 14, 78, 6, U, '#78909c');
      ctx.beginPath();
      ctx.arc(0, -76, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#5d4037';
      ctx.fill();
      outline(ctx, 4);
      ctx.restore();
      // base con piloto
      metal(ctx, 18, 84, 92, 32, 10, U);
      ctx.beginPath();
      ctx.arc(40, 100, 8, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#2ecc71' : '#ff5a5f';
      ctx.fill();
      outline(ctx, 3);
    });
}

export default {
  trap_plate(scene, key, U) {
    U.canvasTex(scene, key, 128, 64, (ctx) => {
      metal(ctx, 6, 34, 116, 26, 8, U);
      // botón rojo abombado
      ctx.beginPath();
      ctx.ellipse(64, 34, 40, 22, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 10, 0, 36);
      g.addColorStop(0, '#ff8a80');
      g.addColorStop(1, '#c62828');
      ctx.fillStyle = g;
      ctx.fill();
      outline(ctx, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(52, 22, 12, 4, -0.3, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  trap_clamp(scene, key, U) {
    U.canvasTex(scene, key, 96, 64, (ctx) => {
      // dos garras que abrazan el bloque por arriba
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(48 + s * 6, 14);
        ctx.quadraticCurveTo(48 + s * 40, 12, 48 + s * 36, 54);
        ctx.lineWidth = 13;
        ctx.strokeStyle = '#2b2d42';
        ctx.stroke();
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#b0bec5';
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(48, 14, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#ffc93c';
      ctx.fill();
      outline(ctx, 4);
    });
  },

  obj_core(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      const halo = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
      halo.addColorStop(0, 'rgba(255,128,220,0.75)');
      halo.addColorStop(1, 'rgba(255,128,220,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 128, 128);
      // cristal
      ctx.beginPath();
      ctx.moveTo(64, 12);
      ctx.lineTo(94, 50);
      ctx.lineTo(64, 116);
      ctx.lineTo(34, 50);
      ctx.closePath();
      const g = ctx.createLinearGradient(34, 12, 94, 116);
      g.addColorStop(0, '#ffb3ec');
      g.addColorStop(0.5, '#e040fb');
      g.addColorStop(1, '#7b1fa2');
      ctx.fillStyle = g;
      ctx.fill();
      outline(ctx, 5, '#4a148c');
      ctx.beginPath();
      ctx.moveTo(64, 12);
      ctx.lineTo(64, 116);
      ctx.moveTo(34, 50);
      ctx.lineTo(94, 50);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.stroke();
      // garras de sujeción
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(64 + s * 20, 118);
        ctx.quadraticCurveTo(64 + s * 56, 100, 64 + s * 44, 40);
        ctx.lineWidth = 9;
        ctx.strokeStyle = '#2b2d42';
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#b0bec5';
        ctx.stroke();
      }
    });
  },

  obj_shieldgen(scene, key, U) {
    U.canvasTex(scene, key, 96, 144, (ctx) => {
      // antena
      ctx.beginPath();
      ctx.moveTo(48, 30);
      ctx.lineTo(48, 8);
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#2b2d42';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(48, 8, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#4fc3f7';
      ctx.fill();
      outline(ctx, 3);
      // campana de energía
      ctx.beginPath();
      ctx.moveTo(14, 118);
      ctx.quadraticCurveTo(12, 30, 48, 28);
      ctx.quadraticCurveTo(84, 30, 82, 118);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 28, 0, 118);
      g.addColorStop(0, '#e1f5fe');
      g.addColorStop(1, '#29b6f6');
      ctx.fillStyle = g;
      ctx.fill();
      outline(ctx, 5, '#01579b');
      metal(ctx, 6, 112, 84, 26, 8, U);
      metal(ctx, 22, 34, 52, 14, 6, U);
    });
  },

  obj_hub(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      ctx.translate(64, 64);
      ctx.beginPath();
      const teeth = 10;
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const r = i % 2 ? 46 : 58;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = '#c98a4b';
      ctx.fill();
      outline(ctx, 5, '#5d3a1a');
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fillStyle = '#e0a868';
      ctx.fill();
      outline(ctx, 6, '#78909c');
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#546e7a';
      ctx.fill();
    });
  },

  obj_ropehook(scene, key, U) {
    U.canvasTex(scene, key, 64, 160, (ctx) => {
      // tramo de cuerda
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(32, 4);
      ctx.lineTo(32, 96);
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#5d4037';
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#c49a6c';
      ctx.stroke();
      // gancho
      ctx.beginPath();
      ctx.moveTo(32, 96);
      ctx.bezierCurveTo(32, 150, 4, 150, 8, 118);
      ctx.lineWidth = 13;
      ctx.strokeStyle = '#2b2d42';
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#b0bec5';
      ctx.stroke();
    });
  },

  trap_glove(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      // caja
      U.roundRect(ctx, 18, 64, 80, 58, 8);
      ctx.fillStyle = '#d39a5a';
      ctx.fill();
      outline(ctx, 5, '#5d3a1a');
      // muelle
      ctx.beginPath();
      for (let i = 0; i < 5; i++) ctx.lineTo(58 + i * 6 + (i % 2 ? 9 : -9), 70 - i * 7);
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#78909c';
      ctx.stroke();
      // guante
      U.glossyEllipse(ctx, 90, 30, 30, 26, 0xe53935);
      U.glossyEllipse(ctx, 66, 44, 12, 10, 0xe53935, { shine: false });
    });
  },

  /** Flecha blanca (zona de gravedad: hacia dónde «pesa»). Mira hacia ARRIBA; hacia abajo con flipY */
  fx_gz_arrow(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      ctx.beginPath();
      ctx.moveTo(32, 6);
      ctx.lineTo(58, 40);
      ctx.lineTo(42, 40);
      ctx.lineTo(42, 58);
      ctx.lineTo(22, 58);
      ctx.lineTo(22, 40);
      ctx.lineTo(6, 40);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(43,45,66,0.55)';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    });
  },

  /** Tocado de faraón (nemes a rayas azules y doradas con cobra) para el mini-jefe del mundo 2 */
  boss_hat_pharaoh(scene, key, U) {
    U.canvasTex(scene, key, 256, 200, (ctx) => {
      // paño: cúpula arriba y dos caídas a los lados
      ctx.beginPath();
      ctx.moveTo(34, 196);
      ctx.lineTo(14, 120);
      ctx.quadraticCurveTo(20, 14, 128, 10);
      ctx.quadraticCurveTo(236, 14, 242, 120);
      ctx.lineTo(222, 196);
      ctx.lineTo(176, 196);
      ctx.lineTo(186, 112);
      ctx.quadraticCurveTo(128, 86, 70, 112);
      ctx.lineTo(80, 196);
      ctx.closePath();
      ctx.fillStyle = '#f2b824';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#1e5fb8';
      for (let y = 18; y < 200; y += 30) ctx.fillRect(0, y, 256, 14);
      ctx.restore();
      outline(ctx, 6, '#5d3a1a');
      // banda de la frente y cobra
      U.roundRect(ctx, 62, 92, 132, 24, 10);
      ctx.fillStyle = '#ffd95a';
      ctx.fill();
      outline(ctx, 5, '#5d3a1a');
      U.glossyEllipse(ctx, 128, 78, 15, 22, 0x2e9e5b);
      U.glossyEllipse(ctx, 128, 62, 7, 7, 0xe53935, { shine: false });
    });
  },

  obj_lever_off: lever(false),
  obj_lever_on: lever(true),
};

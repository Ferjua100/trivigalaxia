// Respaldos PROCEDURALES del MUNDO 9 «El Abismo de los Titanes» (4.0). Dueño: agente `world9`.
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo se ejecuta si la clave NO
// está en assets/manifest.json. Claves propias del mundo (no vienen de Higgsfield):
//   fx_w9_hole      agujero de gusano (montón de tierra con boca oscura)
//   fx_w9_shadow    sombra de aviso de la roca que va a caer
//   fx_w9_shard     esquirla de cristal morado (capas del Gólem del Abismo)
//   fx_w9_rune      runa turquesa (escudo del Guardián, runas de Kronos, ficha del HUD)
//   fx_w9_ceiling   saliente de roca del techo de la caverna (de él cuelgan las estalactitas)
//   fx_w9_gem       cristal verde de la frente de Kronos
//   fx_w9_timber    puntal de mina (decorado de las galerías)

const INK = '#2b2d42';

function rock(ctx, pts, c1, c2, w = 4) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  const ys = pts.map((p) => p[1]);
  const g = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();
}

export default {
  fx_w9_hole(scene, key, U) {
    U.canvasTex(scene, key, 150, 70, (ctx) => {
      // montón de tierra
      rock(ctx, [[6, 58], [22, 30], [48, 16], [78, 12], [108, 18], [130, 32], [144, 58]], '#9a7a58', '#5e4632');
      // boca del túnel
      ctx.beginPath();
      ctx.ellipse(75, 44, 44, 15, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#17100c';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(75, 48, 34, 9, 0, 0, Math.PI);
      ctx.fillStyle = '#2e2018';
      ctx.fill();
      // piedrecitas
      ctx.fillStyle = '#c4a57e';
      for (const [x, y, r] of [[30, 40, 4], [118, 36, 5], [58, 22, 3], [98, 24, 3]]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  },
  fx_w9_shadow(scene, key, U) {
    U.canvasTex(scene, key, 200, 64, (ctx) => {
      const g = ctx.createRadialGradient(100, 32, 4, 100, 32, 100);
      g.addColorStop(0, 'rgba(10,6,4,0.85)');
      g.addColorStop(0.55, 'rgba(10,6,4,0.5)');
      g.addColorStop(1, 'rgba(10,6,4,0)');
      ctx.save();
      ctx.translate(0, 32);
      ctx.scale(1, 0.32);
      ctx.translate(0, -32);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(100, 32, 100, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // borde de aviso
      ctx.strokeStyle = 'rgba(255,167,38,0.9)';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.ellipse(100, 32, 88, 24, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
  },
  fx_w9_shard(scene, key, U) {
    U.canvasTex(scene, key, 40, 52, (ctx) => {
      rock(ctx, [[20, 3], [35, 20], [27, 48], [13, 48], [5, 20]], '#d9c8ff', '#7a52d6', 3);
      ctx.beginPath();
      ctx.moveTo(20, 3);
      ctx.lineTo(20, 48);
      ctx.moveTo(5, 20);
      ctx.lineTo(35, 20);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  },
  fx_w9_rune(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(128,255,234,0.9)');
      g.addColorStop(1, 'rgba(29,233,182,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [w, c] of [[9, '#0b3d38'], [5, '#80ffea']]) {
        ctx.lineWidth = w;
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.moveTo(22, 52);
        ctx.lineTo(22, 12);
        ctx.lineTo(42, 24);
        ctx.lineTo(22, 34);
        ctx.lineTo(44, 52);
        ctx.stroke();
      }
    });
  },
  fx_w9_ceiling(scene, key, U) {
    U.canvasTex(scene, key, 160, 200, (ctx) => {
      rock(ctx, [[0, 0], [160, 0], [156, 120], [138, 168], [112, 190], [84, 198], [52, 188], [22, 160], [6, 118]], '#4a3b33', '#7a6456', 5);
      ctx.strokeStyle = 'rgba(30,20,16,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(40, 10);
      ctx.lineTo(52, 70);
      ctx.lineTo(38, 130);
      ctx.moveTo(110, 4);
      ctx.lineTo(98, 80);
      ctx.lineTo(118, 150);
      ctx.stroke();
      // vetas de mineral luminoso
      ctx.strokeStyle = 'rgba(92,232,255,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(70, 40);
      ctx.lineTo(80, 64);
      ctx.lineTo(72, 92);
      ctx.moveTo(126, 96);
      ctx.lineTo(134, 118);
      ctx.stroke();
    });
  },
  fx_w9_gem(scene, key, U) {
    U.canvasTex(scene, key, 64, 96, (ctx) => {
      const g = ctx.createRadialGradient(32, 48, 4, 32, 48, 46);
      g.addColorStop(0, 'rgba(120,255,220,0.55)');
      g.addColorStop(1, 'rgba(120,255,220,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 96);
      rock(ctx, [[32, 6], [52, 38], [32, 90], [12, 38]], '#b8fff0', '#1fb89a', 3);
      ctx.beginPath();
      ctx.moveTo(12, 38);
      ctx.lineTo(52, 38);
      ctx.moveTo(32, 6);
      ctx.lineTo(24, 38);
      ctx.lineTo(32, 90);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  },
  fx_w9_timber(scene, key, U) {
    U.canvasTex(scene, key, 120, 110, (ctx) => {
      const beam = (x, y, w, h) => {
        const g = ctx.createLinearGradient(x, y, x + (w > h ? 0 : w), y + (w > h ? h : 0));
        g.addColorStop(0, '#a8763f');
        g.addColorStop(1, '#6b4423');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        ctx.lineWidth = 3;
        ctx.strokeStyle = INK;
        ctx.strokeRect(x, y, w, h);
      };
      beam(10, 16, 16, 92);
      beam(94, 16, 16, 92);
      beam(2, 2, 116, 18);
      ctx.fillStyle = '#3a3f4a';
      for (const [x, y] of [[18, 11], [102, 11]]) {
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  },
};

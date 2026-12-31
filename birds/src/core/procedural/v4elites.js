// Respaldos PROCEDURALES 4.0: enemigos de élite y variantes (agente `elites`).
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo si la clave no está cargada.
//   enemy_spiderling     arañita (respaldo: el webp instalado llegó vacío; si se regenera, el arte lo sustituye)
//   fx_elite_dome        cúpula morada del Reforzado (256)
//   fx_elite_ball        bala de cañón del Centinela
//   fx_elite_mark        diana del Cazador aéreo (se pone sobre el pájaro perseguido)
//   fx_elite_heart       corazón verde del Regenerador (encendido = se va a curar)
//   fx_elite_slime       gota de baba del Parasitario (zarcillos y marca en los bloques reforzados)
//   fx_elite_rage        marca de furia del Berserker
//   fx_elite_pip         punto de carga (cúpula del Reforzado, vidas de la variante ascendida)
//   fx_elite_form_bird / _blast / _block   escudos del Cambiaformas: «resiste pájaros / explosiones / bloques»
//   fx_elite_fuse        chispa de la mecha del Explosivo gigante
//   fx_variant_plate     placa de la «Coraza de élite» (visible mientras la coraza del turno sigue puesta)

const INK = '#2b2d42';

function stroke(ctx, w = 3) {
  ctx.lineWidth = w;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function shieldPath(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.06);
  ctx.lineTo(s * 0.9, s * 0.2);
  ctx.quadraticCurveTo(s * 0.92, s * 0.7, s * 0.5, s * 0.95);
  ctx.quadraticCurveTo(s * 0.08, s * 0.7, s * 0.1, s * 0.2);
  ctx.closePath();
}

function formBadge(ctx, s, c1, c2, drawIcon) {
  shieldPath(ctx, s);
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fill();
  stroke(ctx, 4);
  ctx.save();
  drawIcon(ctx, s);
  ctx.restore();
}

export default {
  enemy_spiderling(scene, key, U) {
    U.canvasTex(scene, key, 160, 150, (ctx) => {
      // patas (cuatro a cada lado)
      ctx.strokeStyle = '#5b3a9c';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const y = 78 + i * 9;
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(80 + dir * 30, y);
          ctx.quadraticCurveTo(80 + dir * (58 + i * 3), y - 26 + i * 8, 80 + dir * (64 + i * 3), 132 - (3 - i) * 5);
          ctx.stroke();
        }
      }
      // cuerpo peludo
      const g = ctx.createRadialGradient(68, 62, 6, 80, 78, 56);
      g.addColorStop(0, '#b28cf0');
      g.addColorStop(1, '#6f45c4');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const r = 48 + (i % 2 ? 4 : 0);
        const x = 80 + Math.cos(a) * r;
        const y = 78 + Math.sin(a) * r * 0.9;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      stroke(ctx, 3);
      // ojos: dos grandes y cuatro pequeños (mira a la izquierda)
      const eye = (x, y, r) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        stroke(ctx, 2);
        ctx.fillStyle = '#2b1a4f';
        ctx.beginPath();
        ctx.arc(x - r * 0.3, y + r * 0.1, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x - r * 0.45, y - r * 0.2, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
      };
      eye(58, 80, 15);
      eye(92, 80, 13);
      [44, 66, 86, 104].forEach((x, i) => eye(x, 54 - (i % 2) * 5, 5));
      // colmillos
      ctx.fillStyle = '#e8d9ff';
      for (const x of [64, 82]) {
        ctx.beginPath();
        ctx.moveTo(x - 5, 100);
        ctx.lineTo(x + 5, 100);
        ctx.lineTo(x, 114);
        ctx.closePath();
        ctx.fill();
        stroke(ctx, 2);
      }
    });
  },

  fx_elite_dome(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx) => {
      const g = ctx.createRadialGradient(104, 92, 10, 128, 128, 126);
      g.addColorStop(0, 'rgba(255,255,255,0.10)');
      g.addColorStop(0.7, 'rgba(206,147,255,0.16)');
      g.addColorStop(0.93, 'rgba(171,71,255,0.55)');
      g.addColorStop(1, 'rgba(120,40,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(128, 128, 126, 0, Math.PI * 2);
      ctx.fill();
      // panal
      ctx.save();
      ctx.beginPath();
      ctx.arc(128, 128, 120, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(230,200,255,0.22)';
      ctx.lineWidth = 2;
      const R = 22;
      for (let row = -1; row < 8; row++) {
        for (let col = -1; col < 8; col++) {
          const cx = col * R * 1.74 + (row % 2 ? R * 0.87 : 0);
          const cy = row * R * 1.5;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i + Math.PI / 6;
            const x = cx + Math.cos(a) * R;
            const y = cy + Math.sin(a) * R;
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(128, 128, 108, Math.PI * 1.12, Math.PI * 1.42);
      ctx.stroke();
    });
  },

  fx_elite_ball(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(24, 22, 3, 32, 32, 26);
      g.addColorStop(0, '#9aa3b5');
      g.addColorStop(0.5, '#4a5063');
      g.addColorStop(1, '#23263a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(32, 32, 25, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.ellipse(23, 21, 7, 4, -0.6, 0, Math.PI * 2);
      ctx.fill();
      // aro morado (para que no se confunda con una piedra)
      ctx.strokeStyle = '#b388ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(32, 32, 17, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    });
  },

  fx_elite_mark(scene, key, U) {
    U.canvasTex(scene, key, 96, 96, (ctx) => {
      ctx.strokeStyle = '#ff5a5f';
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(48, 48, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 5;
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i;
        ctx.beginPath();
        ctx.moveTo(48 + Math.cos(a) * 22, 48 + Math.sin(a) * 22);
        ctx.lineTo(48 + Math.cos(a) * 45, 48 + Math.sin(a) * 45);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff5a5f';
      ctx.beginPath();
      ctx.arc(48, 48, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  fx_elite_heart(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      ctx.beginPath();
      ctx.moveTo(32, 56);
      ctx.bezierCurveTo(4, 36, 6, 10, 22, 10);
      ctx.bezierCurveTo(28, 10, 32, 15, 32, 20);
      ctx.bezierCurveTo(32, 15, 36, 10, 42, 10);
      ctx.bezierCurveTo(58, 10, 60, 36, 32, 56);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 8, 0, 58);
      g.addColorStop(0, '#b9ffb0');
      g.addColorStop(1, '#2fbf4f');
      ctx.fillStyle = g;
      ctx.fill();
      stroke(ctx, 3.5);
      // cruz blanca de «curación»
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(28, 20, 8, 22);
      ctx.fillRect(21, 27, 22, 8);
    });
  },

  fx_elite_slime(scene, key, U) {
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      const g = ctx.createRadialGradient(19, 17, 2, 24, 24, 21);
      g.addColorStop(0, '#d8ff9a');
      g.addColorStop(0.6, '#7ed63a');
      g.addColorStop(1, '#3f9a1e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(24, 24, 19, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, 2.5);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(18, 17, 5, 3, -0.6, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  fx_elite_rage(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      // «vena de enfado» de cómic: cuatro arcos rojos
      ctx.strokeStyle = '#ff3b3b';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i + Math.PI / 4;
        const cx = 32 + Math.cos(a) * 21;
        const cy = 32 + Math.sin(a) * 21;
        ctx.beginPath();
        ctx.arc(cx, cy, 13, a + Math.PI * 0.62, a + Math.PI * 1.38);
        ctx.stroke();
      }
    });
  },

  fx_elite_pip(scene, key, U) {
    U.canvasTex(scene, key, 24, 24, (ctx) => {
      const g = ctx.createRadialGradient(9, 9, 1, 12, 12, 10);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#d6c2ff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(12, 12, 9, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, 2.5);
    });
  },

  fx_elite_fuse(scene, key, U) {
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      ctx.translate(24, 24);
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 ? 9 : 22;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = '#ffd23c';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ff7a1a';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  fx_variant_plate(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      shieldPath(ctx, 64);
      const g = ctx.createLinearGradient(0, 0, 64, 64);
      g.addColorStop(0, '#fff3b0');
      g.addColorStop(0.5, '#ffc93c');
      g.addColorStop(1, '#c98a12');
      ctx.fillStyle = g;
      ctx.fill();
      stroke(ctx, 4);
      // remaches y brillo
      ctx.fillStyle = INK;
      for (const [x, y] of [
        [20, 20],
        [44, 20],
        [32, 48],
      ]) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(18, 30);
      ctx.lineTo(30, 14);
      ctx.stroke();
    });
  },

  // Cambiaformas: escudo con el dibujo de lo que RESISTE en esa forma
  fx_elite_form_bird(scene, key, U) {
    U.canvasTex(scene, key, 72, 72, (ctx) =>
      formBadge(ctx, 72, '#cfd4de', '#7a8194', (c) => {
        // pájaro (círculo con pico y cresta)
        c.fillStyle = '#ff5a5f';
        c.beginPath();
        c.arc(34, 38, 15, 0, Math.PI * 2);
        c.fill();
        stroke(c, 2.5);
        c.fillStyle = '#ffc93c';
        c.beginPath();
        c.moveTo(46, 34);
        c.lineTo(58, 39);
        c.lineTo(46, 44);
        c.closePath();
        c.fill();
        stroke(c, 2);
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(39, 34, 4.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = INK;
        c.beginPath();
        c.arc(40, 34, 2, 0, Math.PI * 2);
        c.fill();
      }),
    );
  },
  fx_elite_form_blast(scene, key, U) {
    U.canvasTex(scene, key, 72, 72, (ctx) =>
      formBadge(ctx, 72, '#ffcf8a', '#ff6a2a', (c) => {
        // estallido
        c.translate(36, 38);
        c.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const r = i % 2 ? 8 : 19;
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
        c.fillStyle = '#fff3b0';
        c.fill();
        stroke(c, 2.5);
      }),
    );
  },
  fx_elite_form_block(scene, key, U) {
    U.canvasTex(scene, key, 72, 72, (ctx) =>
      formBadge(ctx, 72, '#d5f4ff', '#58b9e8', (c) => {
        // bloque de madera con vetas
        c.fillStyle = '#c98d4b';
        c.fillRect(20, 24, 32, 28);
        c.beginPath();
        c.rect(20, 24, 32, 28);
        stroke(c, 2.5);
        c.strokeStyle = '#8a5a24';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(24, 33);
        c.lineTo(48, 33);
        c.moveTo(24, 43);
        c.lineTo(48, 43);
        c.stroke();
      }),
    );
  },
};

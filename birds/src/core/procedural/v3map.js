// Respaldos PROCEDURALES 3.0 — archivo del agente "map". Mapa { 'clave_textura': (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (el arte de Higgsfield ya instalado tiene
// prioridad). U = PlaceholderFactory.utils (canvasTex, glossyEllipse, drawEyes, roundRect, shade…).
//
// Texturas auxiliares del mapa (no son ilustraciones: brillos y partículas que se tiñen con setTint):
//   mapfx_glow    halo blanco difuminado (brillo de los puntos secretos, luz del portal, del faro…)
//   mapfx_ring    anillo fino (ondas en el agua, pulso de «¡aquí hay algo nuevo!»)
//   mapfx_ray     abanico de rayos de luz (montaña que se abre, castillo que aparece)
//   mapfx_crack   grieta en zigzag (el suelo se abre sobre el pasadizo)

export default {
  mapfx_glow(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 63);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
  },
  mapfx_ring(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(64, 64, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(64, 64, 47, 0, Math.PI * 2);
      ctx.stroke();
    });
  },
  mapfx_ray(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx) => {
      ctx.translate(128, 128);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 126);
        g.addColorStop(0, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 126, a - 0.11, a + 0.11);
        ctx.closePath();
        ctx.fill();
      }
    });
  },
  mapfx_crack(scene, key, U) {
    U.canvasTex(scene, key, 160, 48, (ctx) => {
      const pts = [[4, 26], [26, 16], [44, 30], [66, 14], [88, 30], [108, 18], [132, 32], [156, 22]];
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(40,24,12,0.95)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,120,0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
    });
  },
};

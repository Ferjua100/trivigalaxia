// Respaldos PROCEDURALES 4.0: mapa del endgame (agente endgame-hub). Un archivo por agente.
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo si la clave no está en el manifest.
//   eh_fog   niebla oscura y suave que tapa las islas todavía cerradas del mapa del endgame
export default {
  eh_fog(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx) => {
      const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
      g.addColorStop(0, 'rgba(10, 13, 38, 0.92)');
      g.addColorStop(0.55, 'rgba(12, 16, 46, 0.8)');
      g.addColorStop(0.82, 'rgba(16, 20, 56, 0.35)');
      g.addColorStop(1, 'rgba(16, 20, 56, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    });
  },
};

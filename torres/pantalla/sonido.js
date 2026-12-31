// Torres · el sonido de la batalla: los efectos y la música del juego, con el volumen de TriviGalaxia.
//
// Uno por batalla: `soltar()` lo cierra del todo. Con el volumen a 0 no se enciende ni se descarga la música.
import { createAudio } from '@motor/audio/audio.js';

export function crearSonido({ efectos = 0, musica = 0 } = {}, ambiente = null) {
  let aparato = null, vol = { efectos, musica }, parado = false, suelto = false, nivel = null;
  const algo = () => vol.efectos > 0 || vol.musica > 0;
  const volumen = () => aparato?.setVolumes(parado || suelto ? { sfx: 0, music: 0 } : { sfx: vol.efectos, music: vol.musica });
  function poner() {
    if (suelto || !aparato) return;
    if (vol.musica > 0 && nivel != null) { aparato.setBattleMusic('battleEpic', nivel); aparato.playAmbience(ambiente); }
    else { aparato.stopMusic(); aparato.stopAmbience(); }
  }
  /** Los navegadores solo dejan sonar tras un clic o una tecla: se prueba al empezar y en cada uno hasta que se puede. */
  function despertar() { if (suelto || !algo()) return; aparato ??= createAudio({ store: { get: () => ({ settings: { sfx: 0, music: 0 } }) } }); if (!aparato.unlocked) { volumen(); aparato.unlock().then(() => { if (!suelto) poner(); }); } }
  despertar(); volumen();
  return {
    despertar,
    // attachBattleSounds() espera el aparato del motor: esto se le parece
    play(nombre) { if (!parado && !suelto && vol.efectos > 0) aparato?.play(nombre); },
    musica(n) { if (n !== nivel) { nivel = n; poner(); } },
    callar() { nivel = null; aparato?.stopMusic(); aparato?.stopAmbience(); },
    parar(si) { parado = si; volumen(); },
    ajustar(nuevo) { vol = { ...vol, ...nuevo }; despertar(); volumen(); poner(); },
    soltar() {
      suelto = true; aparato?.destroy(); aparato = null;
    },
  };
}

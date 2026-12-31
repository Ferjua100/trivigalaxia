// Torres · una batalla: une el motor, el dibujo del campo, las cartas, las operaciones y el sonido, y lleva el bucle.
//
// Todo lo que hace quien juega pasa por el motor como una orden con su momento (`mandar`): con la semilla y esas órdenes se repite la batalla igual.
import { createLocalPlayerController } from '@motor/battle/ai.js';
import { createBattleRenderer, getImage } from '@motor/battle/battleRenderer.js';
import { battleMusicLevel } from '@motor/audio/audio.js';
import { attachBattleSounds } from '@motor/audio/battleSounds.js';
import { CONTRATO, NIVELES } from '../../shared/torres/contrato.js';
import { RESULTADO, configurar, empezar } from './datos.js';
import { crearColocar } from './colocar.js';
import { pincel } from './lienzo.js';
import { crearMesa } from './mesa.js';
import { crearOperacion } from './operacion.js';
import { crearSonido } from './sonido.js';

const LENTO = 0.25, FINAL_MS = 2600;       // mientras se contesta, el tiempo del campo va cuatro veces más despacio
const PRISA_MS = 8000;                                // lo que se esperan los dibujos: pasado eso se juega, y ya irán llegando

/** Los dibujos sin los que no se empieza: el campo, las torres y la mano. Los demás se piden a la vez, sin esperarlos. */
function dibujos(motor, config, torres) {
  const de = (id) => config.content.cardsById[id], lista = (ids) => ids.map(de).filter(Boolean);
  const ya = [config.arena.field, ...torres.flatMap((t) => Object.values(t.images ?? {})), ...lista(motor.state.players[0].hand).flatMap((d) => [d.art, d.sprite, d.spriteBack]),
    ...motor.state.entities.flatMap((e) => Object.values(e.troopArt ?? {}))].filter(Boolean);
  const luego = [...lista(config.decks[0]).flatMap((d) => [d.art, d.spriteBack, d.sprite]), ...lista(config.decks[1]).flatMap((d) => [d.sprite])].filter(Boolean);
  const llega = (src) => new Promise((si) => { const e = getImage(src); if (e.ok || e.fail) si(); else for (const t of ['load', 'error']) e.img.addEventListener(t, () => si(), { once: true }); });
  const espera = Promise.all(ya.map(llega)); luego.forEach(getImage);
  return espera;
}

export async function montarPartida(el, o, datos, preguntas) {
  const { content, frases } = datos, config = configurar(datos, o), motor = empezar(config), st = motor.state, premio = st.rules.mathBonus, yo = motor.addController(createLocalPlayerController({ side: 0 }));
  // mis torres, siempre las azules de casa; las de la máquina, las del campo
  const torres = ['tower_aprendices', config.arena.towerSkin].map((id) => content.cosmeticsById[id]);
  let t = 0; await Promise.race([dibujos(motor, config, torres), new Promise((si) => { t = setTimeout(si, PRISA_MS); })]); clearTimeout(t);

  const quita = new AbortController(), relojes = new Set(), fuera = [];
  const luego = (fn, ms) => { const id = setTimeout(() => { relojes.delete(id); fn(); }, ms); relojes.add(id); return id; };
  let suelto = false, corre = false, acabada = false, pausada = false, oculta = document.hidden, ensena = null, ritmo = 1, raf = 0, antes = performance.now();
  let ultimaOperacion = -Infinity, bien = 0, mal = 0, bajoMovimiento = !!o.menosMovimiento, dibujo = null, decirHasta = 0, dicho = '';
  const respuestas = [];

  const sonido = crearSonido(o.sonido, config.arena.theme?.ambience ?? null), sonar = (n) => sonido.play(n);
  const mesa = crearMesa({ content, nivel: `Nivel ${NIVELES.find((n) => n.id === o.nivel)?.name ?? ''}`, luego, poder, salir: () => { sonar('click'); o.alSalir?.(); }, callar: o.alSonido });
  const suena = ({ efectos = 0, musica = 0 } = {}) => mesa.suena(efectos > 0 || musica > 0); suena(o.sonido);
  const contestadas = { pedir: (x) => preguntas.pedir(x), async contestar(id, valor) { const r = await preguntas.contestar(id, valor); respuestas.push({ id, valor }); return r; } };
  const op = crearOperacion({ preguntas: contestadas, sonar });
  mesa.colgar(op.el); mesa.raiz.classList.toggle('es-quieto', bajoMovimiento); el.replaceChildren(mesa.raiz);

  pincel(mesa.canvas);
  function dibujar() {
    dibujo?.destroy();
    dibujo = createBattleRenderer({ canvas: mesa.canvas, engine: motor, arena: config.arena, towerSkins: torres, fieldImage: config.arena.field, reducedMotion: bajoMovimiento });
    dibujo.resize();
  }
  dibujar();

  const quieta = () => pausada || oculta, libre = () => (corre || !!ensena) && !acabada && !quieta() && !op.abierta;
  const defDe = (id) => content.cardsById[id], conOperacion = () => st.time - ultimaOperacion >= (st.rules.mathGateCooldown ?? 18) && !op.abierta;
  const decir = (texto, ms = 1800) => { dicho = texto; decirHasta = performance.now() + ms; };
  const colocar = crearColocar({
    canvas: mesa.canvas, cartas: mesa.cartas, dibujo: () => dibujo, libre, mano: () => st.players[0].hand.map(defDe), echar,
    decir: (que) => { sonar('error'); decir(que === 'elige' ? 'Primero elige una carta' : 'Ahí no se puede. Prueba en tu lado del campo'); if (que === 'fuera') mesa.aviso('Ahí no se puede', 900, 'es-ojo'); },
    cambio: (i) => { if (i != null) { sonar('tap'); dicho = ''; } if (ensena) guiar(i == null ? 0 : 1, defDe(st.players[0].hand[i])); },
  });

  // ---------- Lo que hace quien juega ----------
  function acertar(si) {
    if (si === null) return;
    if (!si) { mal++; return; }
    mesa.acierto(++bien);
    if (bien % premio.every === 0) { yo.send('bonusElixir', { amount: premio.elixir }); mesa.aviso(`¡${premio.every} aciertos! Energía de regalo`, 1800, 'es-bien'); sonar('levelUp'); }
  }
  async function preguntar(datosOperacion) {
    ritmo = LENTO; mesa.raiz.classList.add('es-operacion');
    const { bien: si, cerrada } = await op.preguntar(datosOperacion);
    if (!suelto && !acabada) acertar(si);
    cerrada.then(() => { ritmo = 1; mesa.raiz.classList.remove('es-operacion'); if (!suelto && !acabada) mesa.canvas.focus({ preventScroll: true }); });
    return si;
  }
  async function echar(hueco, x, y) {
    const d = defDe(st.players[0].hand[hueco]);
    if (st.players[0].elixir + 1e-6 < d.cost) { sonar('error'); mesa.faltaEnergia(hueco); decir('Te falta energía. Espera un poco'); return; }      // sigue elegida
    colocar.elegir(null);
    if (ensena) guiar(2);
    if (!d.mathGate || !conOperacion()) { yo.deploy(d.id, x, y, null); return; }
    ultimaOperacion = st.time; dibujo.setPreview({ def: d, x, y, valid: true, pending: true });
    const si = await preguntar({ motivo: 'carta', carta: d.id, titulo: `Más fuerza para ${d.name}` });
    if (suelto || acabada) return;
    dibujo.setPreview(null); yo.deploy(d.id, x, y, si ? { statMult: premio.statMult } : null);
  }
  async function poder(u) {
    if (!libre() || !u.active || u.active.cd > 0.05) return;
    colocar.elegir(null);
    const si = await preguntar({ motivo: 'poder', carta: u.defId, titulo: `${u.active.def.label}: acierta y sale` });
    if (!suelto && !acabada) yo.ability(u.id, si ? 1 : 0);
  }

  // ---------- La primera vez: tres frases, con la batalla parada hasta echar la primera carta ----------
  function guiar(paso, d = null) {
    clearTimeout(ensena?.reloj); relojes.delete(ensena?.reloj);
    const fin = () => { ensena = null; mesa.guia(null); };
    if (paso == null) return fin();
    const saltar = () => { sonar('click'); fin(); if (!corre) salida(); };
    ensena = { paso };
    const cara = !!d && d.cost > st.players[0].elixir + 1e-6;      // con la batalla parada, la energía no sube: hay que elegir otra
    if (paso === 2) { corre = true; ensena = null; mesa.guia({ texto: 'La energía se llena sola. ¡Derriba las torres de la máquina!', boton: 'Vale', mira: 'energia', pulsa: () => { sonar('click'); fin(); } }); luego(() => { if (!ensena) mesa.guia(null); }, 7000); return; }
    mesa.guia({ boton: 'Saltar', pulsa: saltar, mira: paso === 0 || cara ? 'mano' : 'campo', texto: paso === 0 ? 'Elige una carta. El número dice cuánta energía gasta.'
      : cara ? `Esa gasta ${d.cost} y ahora tienes ${Math.floor(st.players[0].elixir)} de energía. Elige otra carta.`
        : d.mathGate ? 'Pulsa en tu lado del campo. Esta carta trae una operación: si aciertas, sale con mucha más fuerza.' : 'Ahora pulsa en tu lado del campo: la carta sale ahí.' });
  }
  function salida() {
    const cuenta = ['3', '2', '1'];
    const da = () => {
      if (quieta()) { luego(da, 200); return; }
      const n = cuenta.shift(); sonar(n ? 'countdown' : 'whoosh'); mesa.aviso(n ?? '¡A jugar!', n ? 600 : 800, 'es-cuenta');
      if (n) luego(da, 600); else corre = true;
    };
    da();
  }

  // ---------- Lo que pasa en el campo ----------
  const alPasar = (evento, fn) => fuera.push(motor.on(evento, fn)), ultima = {};
  const poco = (n, s = 0.09) => { const a = performance.now() / 1000; if ((ultima[n] ?? -9) + s > a) return; ultima[n] = a; sonar(n); };
  fuera.push(attachBattleSounds(motor, sonido));
  alPasar('deploy', (e) => poco(e.side === 0 ? 'deploy' : 'whoosh'));
  alPasar('rejected', (e) => { if (e.side === 0 && e.reason === 'elixir') { mesa.faltaEnergia(-1); decir('Te falta energía. Espera un poco'); } });
  alPasar('projectile', ({ proj: { kind } }) => poco({ magic: 'magic', heal: 'magic', laser: 'magic', ice: 'freeze' }[kind] ?? 'arrow', 0.12));
  alPasar('hit', (e) => { if (e.kind === 'melee') poco('hit'); });
  alPasar('spell', (e) => poco(e.effect === 'freeze' ? 'freeze' : e.effect === 'heal' ? 'heal' : 'explosion', 0.15));
  alPasar('ability', () => sonar('magic')); alPasar('heal', () => poco('heal', 0.5));
  alPasar('towerDestroyed', (e) => { sonar('towerDestroyed'); if (!st.ended) mesa.aviso(e.side === 1 ? '¡Has derribado una torre!' : 'La máquina ha derribado una torre', 2000, e.side === 1 ? 'es-bien' : 'es-ojo'); });
  alPasar('doubleElixir', () => { mesa.aviso('¡Doble de energía!', 2000, 'es-bien'); sonar('levelUp'); });
  alPasar('overtime', () => { mesa.aviso('¡Tiempo extra! La próxima torre gana', 2600, 'es-bien'); sonar('unlock'); });
  alPasar('end', alFinal);

  function alFinal() {
    if (acabada) return; acabada = true;
    const s = motor.summary(0), resultado = RESULTADO[s.result];
    op.cancelar(); colocar.elegir(null); mesa.guia(null); mesa.raiz.classList.add('es-fin'); sonido.callar(); sonar({ gana: 'victory', pierde: 'defeat', empate: 'reveal' }[resultado]);
    mesa.final({ gana: '¡Has ganado!', pierde: 'Gana la máquina', empate: '¡Empate!' }[resultado], `es-${resultado}`, s.crowns, s.enemyCrowns); mesa.pinta(st, { elegida: null, conOperacion: false });
    const ordenes = st.log.filter((x) => x.side === 0).map(({ tick, type, payload }) => ({ tick, type, payload }));
    luego(() => o.alAcabar?.({
      contrato: CONTRATO, semilla: o.semilla, mazo: o.mazo, campo: o.campo, nivel: o.nivel, resultado, motivo: s.reason, estrellas: s.crowns, estrellasRival: s.enemyCrowns,
      segundos: s.durationSec, cartas: s.cardsPlayed, preguntas: { bien, mal }, respuestas, ordenes,
    }), FINAL_MS);
  }

  // ---------- El bucle ----------
  function consejo() {
    if (performance.now() < decirHasta && dicho) return dicho;
    const d = colocar.elegida == null ? null : defDe(st.players[0].hand[colocar.elegida]);
    if (!d) return 'Elige una carta';
    const ahora = st.players[0].elixir + 1e-6 < d.cost ? 'Te falta energía: espera un poco.' : d.mathGate && conOperacion() ? 'Acierta su operación y saldrá con mucha más fuerza.' : d.type === 'spell' ? 'Pulsa donde quieras lanzarla.' : 'Pulsa en tu lado del campo.';
    return `${frases[d.id] ?? ''} ${ahora}`.trim();
  }
  function fotograma(ahora) {
    if (suelto) return;
    raf = requestAnimationFrame(fotograma);
    const dt = Math.min(0.1, Math.max(0, (ahora - antes) / 1000)); antes = ahora;
    if (!quieta()) { op.paso(dt); if (corre && !st.ended) motor.step(dt * ritmo); }
    dibujo.render(st.ended || !corre ? 1 : motor.alpha, quieta() ? 0 : dt * ritmo);
    if (acabada) return;
    mesa.pinta(st, { elegida: colocar.elegida, conOperacion: conOperacion() }); mesa.consejo(consejo());
    sonido.musica(battleMusicLevel(st));
  }
  const oye = (a, tipo, fn, mas) => a.addEventListener(tipo, fn, { ...mas, signal: quita.signal });
  oye(document, 'visibilitychange', () => { oculta = document.hidden; sonido.parar(quieta()); });
  oye(window, 'keydown', (e) => {
    sonido.despertar();
    // con algo de fuera delante (una ventana, un aviso), las teclas son suyas
    if (el.closest('[inert]') || !(el.contains(e.target) || [document.body, document.documentElement].includes(e.target))) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.key === 'Tab' || quieta() || acabada) return;
    if (op.abierta ? op.tecla(e) : e.key === '5' ? (mesa.pulsaPoder(), true) : colocar.tecla(e)) { e.preventDefault(); e.stopPropagation(); }
  }, { capture: true });
  oye(mesa.raiz, 'pointerdown', () => sonido.despertar());
  oye(mesa.raiz, 'contextmenu', (e) => e.preventDefault());

  let medida = '';
  function medir() {
    const { width, height } = el.getBoundingClientRect(); if (!width || !height) return;
    mesa.reparte(width, height); op.ajusta();
    const r = mesa.canvas.getBoundingClientRect(), nueva = `${r.width}x${r.height}x${devicePixelRatio}`; if (nueva !== medida) { medida = nueva; dibujo.resize(); }
  }
  const mira = new ResizeObserver(medir); mira.observe(el); mira.observe(mesa.abajo); medir();
  mesa.pinta(st, { elegida: null, conOperacion: true }); mesa.canvas.focus({ preventScroll: true }); antes = performance.now(); raf = requestAnimationFrame(fotograma);
  if (o.explicar) guiar(0); else salida();

  return {
    desmontar() {
      if (suelto) return; suelto = true;
      cancelAnimationFrame(raf); quita.abort(); mira.disconnect(); for (const id of relojes) clearTimeout(id); relojes.clear();
      op.soltar(); colocar.soltar(); for (const f of fuera) f?.(); dibujo.destroy(); sonido.soltar();
      mesa.canvas.width = mesa.canvas.height = 0; el.replaceChildren();
    },
    pausar(si) { pausada = !!si; mesa.raiz.classList.toggle('es-pausa', pausada); sonido.parar(quieta()); if (!pausada) (op.abierta ? op.el.querySelector('.tp-op__cuenta') : mesa.canvas).focus({ preventScroll: true }); },
    ajustar({ sonido: s, menosMovimiento } = {}) {
      if (suelto) return;
      if (s) { sonido.ajustar(s); suena(s); }
      if (menosMovimiento !== undefined && !!menosMovimiento !== bajoMovimiento) { bajoMovimiento = !!menosMovimiento; mesa.raiz.classList.toggle('es-quieto', bajoMovimiento); dibujar(); }
    },
  };
}

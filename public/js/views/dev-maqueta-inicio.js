// TriviGalaxia — MAQUETA DE REFERENCIA del inicio (hub) · #/dev/maqueta-inicio
//
// Pantalla completa hecha solo con piezas del sistema y datos de ejemplo. Sirve de modelo de composición para
// las pantallas del centro del juego: escenario protagonista + rejilla de tarjetas + columna lateral de paneles.
// Estructura (ver css/views/dev-maquetas.css):
//
//   .mq-hub                      rejilla de 2 columnas (≥ 1100 px) → 1 columna
//     .mq-hub__main
//       Stage  (héroe)           Lumi | saludo + bocadillo + ¡JUGAR! | planeta de destino de fondo
//       .mq-modes                4 ModeCard (2×2 en móvil)
//     .mq-hub__side
//       Panel «Recompensa diaria»  DailyStrip
//       Panel «Misiones de hoy»    3 MissionRow
//
// El cromo (barra superior + navegación) lo pone la app porque la ruta es `chrome: 'hub'`.

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, useCss, fx, wait, fmtNumber } from '../core/dom.js';
import {
  Stage, ModeCard, MissionRow, DailyStrip, Panel, PlayButton, Button, LinkButton, SpeechBubble, Currency, Chip, IconButton, Badge, toast, tooltip,
} from '../ui/index.js';
import { createMascot, planetEl, rocketEl, trophyEl, ufoEl, icon } from '../art/index.js';

const DESTINO = { id: 'lengua', name: 'Planeta Letralia', subject: 'Lengua castellana', emoji: '📚', colors: ['#FF9ECD', '#F0569A', '#FFE66D'], style: 'rings' };
const CAMPANA = { id: 'mates', name: 'Planeta Númerix', subject: 'Matemáticas', emoji: '🔢', colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings' };

const DAILY = [{ coins: 20 }, { coins: 30 }, { coins: 50 }, { gems: 1 }, { coins: 80 }, { gems: 2 }, { chest: 'silver' }];

const FRASES = [
  () => '¡Qué bien verte! Te faltan 2 estrellas para abrir el Planeta Letralia.',
  () => 'Hoy hay reto diario nuevo. ¿Te atreves?',
  () => '¡Tienes una misión lista para recoger!',
];

export default async function maquetaInicio(ctx) {
  await useCss('/css/views/dev-maquetas.css');
  ctx.setTitle('Inicio');

  // Sin servidor ni sesión: jugador de ejemplo solo en memoria mientras dure la maqueta.
  if (!ctx.session.authed) {
    ctx.session.devMock(true, {}, { persist: false });
    ctx.onCleanup(() => ctx.session.devMock(false));
  }
  const me = ctx.session.me;

  /* ---------- barra superior: racha y avisos en el hueco del cromo ---------- */
  const racha = Currency({ kind: 'streak', value: me.streak?.current ?? 3, size: 'sm', label: 'Días seguidos' });
  tooltip(racha, 'Días seguidos jugando');
  const avisos = IconButton({ icon: 'misiones', label: 'Misiones: 1 lista', size: 'sm', round: true, badge: Badge({ count: 1 }), class: 'hide-narrow', onClick: () => misiones.scrollIntoView({ behavior: 'smooth', block: 'center' }) });
  ctx.chrome.setExtra([racha, avisos]);
  ctx.chrome.nav.setBadge('tienda', 1);
  ctx.onCleanup(() => { ctx.chrome.setExtra([]); ctx.chrome.nav.setBadge('tienda', 0); });

  /* ---------- héroe ---------- */
  const lumi = createMascot({ size: 176, mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bocadillo = SpeechBubble({ text: FRASES[0](me.username), tail: 'left' });
  let frase = 0;
  ctx.interval(() => {
    frase = (frase + 1) % FRASES.length;
    bocadillo.setText(FRASES[frase](me.username));
    fx.popIn(bocadillo, { duration: 380 });
    lumi.setMood(frase === 2 ? 'point' : 'happy', 2200);
  }, 7000);

  const jugar = PlayButton({
    label: '¡JUGAR!', sub: 'Partida rápida · 10 preguntas', icon: rocketEl({ size: null, animated: true }),
    attrs: { 'data-autofocus': '' },
    onClick: () => ctx.navigate('/dev/maqueta-partida', { transition: 'hyperspace' }),
  });
  ctx.on(jugar, 'pointerenter', () => lumi.setMood('cheer', 1400));

  const destino = h('a.mq-dest', { href: '#/dev/maqueta-inicio', 'on:click': (ev) => { ev.preventDefault(); ctx.sfx.play('click'); maqueta('Campaña · Planeta Letralia'); } },
    h('span.mq-dest__label', 'Próximo destino'), h('span.mq-dest__name', DESTINO.name),
    h('span.mq-dest__stars', icon('estrella', { size: 16 }), ' 4 / 6 para abrirlo'));

  const hero = Stage({
    class: 'mq-hero', aria: { label: 'Bienvenida' },
    backdrop: [
      h('span.mq-hero__planet', planetEl(DESTINO, { size: null, animated: true, face: true })),
    ],
  },
  h('div.mq-hero__lumi', lumi.el),
  h('h1.mq-hero__title', '¡Hola, ', h('span.t-accent', me.username), '!'),
  h('div.mq-hero__bubble', bocadillo),
  h('div.mq-hero__cta', jugar, destino));

  /* ---------- modos ---------- */
  const maqueta = (nombre) => toast(`Maqueta: aquí se abriría «${nombre}».`, { type: 'info', id: 'maqueta', icon: 'info' });
  const modos = h('div.mq-modes', { role: 'group', aria: { label: 'Modos de juego' } },
    ModeCard({ title: 'Campaña', sub: 'Planeta 3 de 23', tone: 'violet', art: planetEl(CAMPANA, { size: null, animated: false }), progress: 3 / 23, onClick: () => maqueta('Campaña') }),
    ModeCard({ title: 'Reto diario', sub: 'Una partida, un cofre', tone: 'gold', art: icon('calendario', { size: null }), badge: 'Nuevo', onClick: () => maqueta('Reto diario') }),
    ModeCard({ title: 'Online', sub: `Liga Plata · ${fmtNumber(me.trophies ?? 420)}`, tone: 'blue', art: trophyEl('plata', { size: null }), onClick: () => maqueta('Online') }),
    ModeCard({ title: 'Con amigos', sub: 'Crea una sala o únete', tone: 'pink', art: ufoEl({ size: null, animated: true, beam: false }), onClick: () => maqueta('Sala') }));

  /* ---------- recompensa diaria ---------- */
  const diaria = DailyStrip({
    days: DAILY, today: 2,
    onClaim: async (i, cell) => {
      const n = DAILY[i].coins ?? 0;
      lumi.setMood('celebrate', 1800);
      ctx.particles.starBurst(cell, { count: 12 });
      await ctx.chrome.topbar.coins.collect(cell, n);
      ctx.session.patch({ coins: ctx.session.me.coins + n });
      aviso.textContent = '¡Recogida! Vuelve mañana: te espera una gema.';
    },
  });
  const aviso = h('p.mq-note', { role: 'status' }, 'Toca el día de hoy para recoger tu premio.');
  const panelDiaria = Panel({ title: 'Recompensa diaria', icon: 'calendario', pad: 'sm', actions: Chip({ icon: 'fuego', label: 'Día 3', variant: 'accent' }) }, diaria, aviso);

  /* ---------- misiones ---------- */
  const cobrar = async (row, btn, coins) => {
    ctx.sfx.play('achievement');
    await ctx.chrome.topbar.coins.collect(btn, coins);
    ctx.session.patch({ coins: ctx.session.me.coins + coins });
    avisos.remove();
  };
  const misiones = Panel({ title: 'Misiones de hoy', icon: 'misiones', pad: 'sm', class: 'mq-missions', actions: LinkButton({ label: 'Ver todas', onClick: () => maqueta('Misiones') }) },
    h('div.mq-missions__list',
      MissionRow({ icon: 'jugar', title: 'Juega 3 partidas', value: 3, goal: 3, reward: { coins: 60 }, onClaim: (row, btn) => cobrar(row, btn, 60) }),
      MissionRow({ icon: 'fuego', title: 'Acierta 5 seguidas', value: 3, goal: 5, reward: { coins: 80, xp: 40 } }),
      MissionRow({ icon: 'planeta', title: 'Gana 2 estrellas en la campaña', value: 1, goal: 2, reward: { gems: 1 } })),
    h('p.mq-note', icon('reloj', { size: 16, mono: true }), ' Nuevas misiones en 6 h 12 min'));

  const el = h('section.view--wide.mq-hub',
    h('div.mq-hub__main', hero, modos),
    h('aside.mq-hub__side', { aria: { label: 'Premios y misiones' } }, panelDiaria, misiones),
    h('p.mq-foot', 'Maqueta de referencia · ', h('a', { href: '#/dev/kit' }, 'volver al kit'), ' · ', h('a', { href: '#/dev/maqueta-partida' }, 'maqueta de partida')));

  return {
    el,
    async onShow() {
      fx.stagger([hero, ...modos.children, panelDiaria, misiones], { step: 60 });
      await wait(500, ctx.signal).catch(() => {});
      fx.popIn(bocadillo, { duration: 420 });
    },
  };
}

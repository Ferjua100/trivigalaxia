// TriviGalaxia — Un mapa entero, completo: el matasellos cae sobre su sello del álbum de Lumi y se enciende el mapa que viene después.
// Sale una sola vez, al terminar su último crucigrama, detrás del final. Con «menos movimiento» se ve ya puesto.
//
// Si ese mapa tiene gigante o nivel experto, aquí se cuenta que se han abierto (docs/CRUCIGRAMAS.md §13.9). Y al ganar sus veinte coronas, su
// sello de oro.
//
//   verMapaCompleto(ctx, { root, view, maps, siguiente, gigante, experto, album(), mapa(), coronas(), ir(id), jugar(play) })      coronas(): el mapa, en experto
//                             maps: los de GET /api/crosswords · siguiente: id o null · gigante y experto: las jugadas que se abren, o null
//   verMapaCoronado(ctx, { root, view, mapa() })

import { h, animate, reducedMotion } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { atlasArt } from '/js/art/crucigramas/atlas.js';
import { applyMapPalette, mapInfo, mapStampEl } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { CROSSWORDS } from '/shared/crosswords.js';
import { alMapa, deMapa } from './textos.js';
import { crownPic, framePic } from './especiales.js';
import { grandCrownEl } from '/js/art/crucigramas/experto.js';

/** Una de las dos cosas que se abren: dibujo, nombre, para qué y su botón. */
const abierto = (clase, dibujo, titulo, texto, boton) => h('li.cruc-abre', { class: clase }, h('span.cruc-abre__dibujo', { aria: { hidden: 'true' } }, dibujo), h('span.cruc-abre__texto', h('b', titulo), h('small', texto)), boton);

export function verMapaCompleto(ctx, { root, view, maps, siguiente: siguienteMapa, gigante = null, experto = null, album, mapa, coronas, ir, jugar }) {
  const extras = !!(gigante || experto), siguiente = extras ? null : siguienteMapa, despues = extras && siguienteMapa ? mapInfo(siguienteMapa) : null;
  const { map } = view, info = mapInfo(map), sigue = siguiente && mapInfo(siguiente);
  const suyo = maps.find((m) => m.id === map), completos = Math.max(1, maps.filter((m) => m.done >= CROSSWORDS.perMap || m.id === map).length);
  const sellos = atlasArt([{ ...suyo, id: map, open: true, done: CROSSWORDS.perMap }, sigue ? { ...maps.find((m) => m.id === siguiente), open: true } : null].filter(Boolean), { current: siguiente });
  sellos.inert = true; sellos.setAttribute('aria-hidden', 'true');      // aquí no se tocan: lo dicen el título y los botones
  const titulo = `¡Has completado «${info.name}»!`;
  const texto = `Ya tienes ${completos === 1 ? 'el primer sello' : completos >= maps.length ? 'todos los sellos' : `${completos} de los ${maps.length} sellos`} del álbum.${sigue ? ` Ahora te espera «${sigue.name}».` : ''}`;
  const lista = !extras ? null : h('ul.cruc-abren', { aria: { label: 'Se han abierto' } }, [
    gigante ? abierto('es-gigante', framePic(ctx, map), '¡Se abre el gigante!', 'Termínalo y ganas este marco', Button({ label: 'Jugar', size: 'sm', variant: 'info', attrs: { 'aria-label': 'Jugar el gigante', 'data-act': 'gigante' }, onClick: () => jugar(gigante) })) : null,
    experto ? abierto('es-experto-abierto', crownPic(true), '¡Se abre el nivel experto!', 'Pistas más difíciles para ganar coronas', Button({ label: 'Ver', size: 'sm', variant: 'info', attrs: { 'aria-label': 'Ver el nivel experto', 'data-act': 'experto' }, onClick: () => coronas() })) : null]);
  // con cosas nuevas en este mapa, nadie empuja a irse de él: se puede volver, o seguir al que viene
  const botones = extras ? [Button({ label: 'Volver al mapa', size: despues ? 'sm' : 'lg', variant: despues ? 'ghost' : 'primary', attrs: despues ? {} : { 'data-autofocus': '' }, onClick: () => mapa() }),
    despues ? Button({ label: `Ir ${alMapa(despues.name)}`, size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: () => ir(siguienteMapa) }) : null].filter(Boolean) : [Button({ label: 'Ver el álbum', size: sigue ? 'sm' : 'lg', variant: sigue ? 'ghost' : 'primary', attrs: sigue ? {} : { 'data-autofocus': '' }, onClick: () => album() }),
    sigue ? Button({ label: `Ir ${alMapa(sigue.name)}`, size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: () => ir(siguiente) }) : null].filter(Boolean);
  const pagina = h('div.cru-album.cruc-completo__pagina', { class: { 'es-solo': !sigue } }, sellos);
  const el = h('div.cru-secreta.cruc-completo', { class: { 'con-abiertos': extras }, role: 'group', aria: { label: titulo } }, h('div.cruc-completo__centro', h('h2.cru-secreta__titulo', titulo), pagina, extras ? null : h('p.cruc-completo__texto', texto), lista, h('div.cru-secreta__acciones', botones)));
  applyMapPalette(el, map);
  for (const n of root.children) n.inert = true;
  root.append(el);
  ctx.keys({ Escape: () => (extras ? mapa : album)() });
  botones.at(-1).focus({ preventScroll: true });

  const [primero, segundo] = sellos.children, marca = primero.querySelector('.cru-matasellos');
  const golpe = () => { cruSfx.play('sello'); ctx.tts?.speak(`${titulo} ${extras ? [...lista.querySelectorAll('.cruc-abre__texto')].map((n) => [...n.children].map((x) => x.textContent).join(' ')).join('. ') : texto}`); };
  if (reducedMotion()) golpe();
  else {
    animate(pagina, [{ transform: 'translateY(40px) rotate(-2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    // el matasellos baja, pega y el papel acusa el golpe
    const cae = 700, dura = 340;
    animate(marca, [{ transform: 'translate(20%, -120%) rotate(16deg) scale(2.6)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'rotate(-14deg) scale(.92)', opacity: 1, offset: 0.9 }, { transform: 'rotate(-14deg)', opacity: 1 }], { duration: dura, delay: cae, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'backwards' });
    ctx.timeout(golpe, cae + dura * 0.85);
    animate(primero, [{ transform: 'none' }, { transform: 'translateY(7px) scale(.96) rotate(1.4deg)', offset: 0.25 }, { transform: 'translateY(-5px) scale(1.03) rotate(-.6deg)', offset: 0.6 }, { transform: 'none' }], { duration: 380, delay: cae + dura * 0.85 });
    [...(lista?.children ?? [])].forEach((n, i) => {
      const cuando = cae + dura + 420 + i * 480;
      animate(n, [{ transform: 'translateY(26px) scale(.9)', opacity: 0 }, { transform: 'translateY(-4px) scale(1.03)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: cuando, easing: 'ease-out', fill: 'backwards' });
      ctx.timeout(() => cruSfx.play(i ? 'llave' : 'ganada'), cuando);
    });
    if (segundo) {
      // y el que sigue pasa de apagado a encendido
      const luz = cae + dura + 480, aqui = [...segundo.querySelectorAll('.cru-sello__aqui, .cru-sello__lumi')];
      const velo = h('span.cruc-completo__velo'), brillo = h('span.cruc-completo__luz');
      segundo.append(velo); segundo.prepend(brillo);
      animate(velo, [{ opacity: 0.72 }, { opacity: 0 }], { duration: 700, delay: luz, fill: 'both' });
      animate(brillo, [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.4 }, { transform: 'scale(1)', opacity: 0.75 }], { duration: 900, delay: luz, fill: 'both' });
      animate(segundo.querySelector('.cru-sello'), [{ transform: 'none' }, { transform: 'scale(1.07)', offset: 0.45 }, { transform: 'none' }], { duration: 620, delay: luz + 80, easing: 'ease-out' });
      for (const n of aqui) animate(n, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: luz + 420, fill: 'backwards' });
      ctx.timeout(() => cruSfx.play('ganada'), luz);
    }
  }
  return { el };
}

/** Las veinte coronas de un mapa: su sello, con marco de oro y la corona encima. */
export function verMapaCoronado(ctx, { root, view, mapa }) {
  const { map } = view, info = mapInfo(map), titulo = '¡Mapa coronado!', texto = `Tienes las ${CROSSWORDS.perMap} coronas ${deMapa(info.name)}.`;
  const foto = h('div.cruc-coronado__foto'); mapStampEl(map).then((s) => foto.append(s)).catch(() => {});
  const corona = h('span.cruc-coronado__corona', grandCrownEl(map, { animated: true })), sello = h('div.cruc-coronado', { aria: { hidden: 'true' } }, foto, corona);
  const volver = Button({ label: 'Volver al mapa', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => mapa() });
  const el = h('div.cru-secreta.cruc-completo', { role: 'group', aria: { label: titulo } }, h('div.cruc-completo__centro', h('h2.cru-secreta__titulo', titulo), sello, h('p.cruc-completo__texto', texto), h('div.cru-secreta__acciones', volver)));
  applyMapPalette(el, map);
  for (const n of root.children) n.inert = true;
  root.append(el);
  ctx.keys({ Escape: () => mapa() });
  volver.focus({ preventScroll: true });
  const golpe = () => { cruSfx.play('sello'); ctx.sfx.play('star', { index: 2 }); ctx.tts?.speak(`${titulo} ${texto}`); };
  if (reducedMotion()) golpe();
  else {
    animate(sello, [{ transform: 'translateY(40px) rotate(-3deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    animate(corona, [{ transform: 'translateY(-190%) scale(1.6) rotate(-16deg)', opacity: 0 }, { transform: 'translateY(10%) scale(1.12, .86)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: 620, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'backwards' });
    ctx.timeout(golpe, 1040);
  }
  return { el };
}

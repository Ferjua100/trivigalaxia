// TriviGalaxia — Un mapa entero, completo: el matasellos cae sobre su sello del álbum de Lumi y se enciende el mapa que viene después.
// Sale una sola vez, al terminar su último crucigrama, detrás del final. Con «menos movimiento» se ve ya puesto.
//
//   verMapaCompleto(ctx, { root, view, maps, siguiente, album(), ir(id) })   maps: los de GET /api/crosswords · siguiente: id o null

import { h, animate, reducedMotion } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { atlasArt } from '/js/art/crucigramas/atlas.js';
import { applyMapPalette, mapInfo } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { CROSSWORDS } from '/shared/crosswords.js';
import { alMapa } from './textos.js';

export function verMapaCompleto(ctx, { root, view, maps, siguiente, album, ir }) {
  const { map } = view, info = mapInfo(map), sigue = siguiente && mapInfo(siguiente);
  const suyo = maps.find((m) => m.id === map), completos = Math.max(1, maps.filter((m) => m.done >= CROSSWORDS.perMap || m.id === map).length);
  const sellos = atlasArt([{ ...suyo, id: map, open: true, done: CROSSWORDS.perMap }, sigue ? { ...maps.find((m) => m.id === siguiente), open: true } : null].filter(Boolean), { current: siguiente });
  sellos.inert = true; sellos.setAttribute('aria-hidden', 'true');      // aquí no se tocan: lo dicen el título y los botones
  const titulo = `¡Has completado «${info.name}»!`;
  const texto = `Ya tienes ${completos === 1 ? 'el primer sello' : completos >= maps.length ? 'todos los sellos' : `${completos} de los ${maps.length} sellos`} del álbum.${sigue ? ` Ahora te espera «${sigue.name}».` : ''}`;
  const botones = [Button({ label: 'Ver el álbum', size: sigue ? 'sm' : 'lg', variant: sigue ? 'ghost' : 'primary', attrs: sigue ? {} : { 'data-autofocus': '' }, onClick: () => album() }),
    sigue ? Button({ label: `Ir ${alMapa(sigue.name)}`, size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: () => ir(siguiente) }) : null].filter(Boolean);
  const pagina = h('div.cru-album.cruc-completo__pagina', { class: { 'es-solo': !sigue } }, sellos);
  const el = h('div.cru-secreta.cruc-completo', { role: 'group', aria: { label: titulo } }, h('div.cruc-completo__centro', h('h2.cru-secreta__titulo', titulo), pagina, h('p.cruc-completo__texto', texto), h('div.cru-secreta__acciones', botones)));
  applyMapPalette(el, map);
  for (const n of root.children) n.inert = true;
  root.append(el);
  ctx.keys({ Escape: () => album() });
  botones.at(-1).focus({ preventScroll: true });

  const [primero, segundo] = sellos.children, marca = primero.querySelector('.cru-matasellos');
  const golpe = () => { cruSfx.play('sello'); ctx.tts?.speak(`${titulo} ${texto}`); };
  if (reducedMotion()) golpe();
  else {
    animate(pagina, [{ transform: 'translateY(40px) rotate(-2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    // el matasellos baja, pega y el papel acusa el golpe
    const cae = 700, dura = 340;
    animate(marca, [{ transform: 'translate(20%, -120%) rotate(16deg) scale(2.6)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'rotate(-14deg) scale(.92)', opacity: 1, offset: 0.9 }, { transform: 'rotate(-14deg)', opacity: 1 }], { duration: dura, delay: cae, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'backwards' });
    ctx.timeout(golpe, cae + dura * 0.85);
    animate(primero, [{ transform: 'none' }, { transform: 'translateY(7px) scale(.96) rotate(1.4deg)', offset: 0.25 }, { transform: 'translateY(-5px) scale(1.03) rotate(-.6deg)', offset: 0.6 }, { transform: 'none' }], { duration: 380, delay: cae + dura * 0.85 });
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

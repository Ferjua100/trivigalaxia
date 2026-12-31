// Los emotes dibujados (solo desarrollo; docs/EMOTES.md y docs/CLIENT.md §9.4 bis). Los botones de arriba cambian la dirección:
//   /dev/emotes.html          la rueda, una mesa con cuatro a la vez y todos a 130 px, en marcha
//   ?px=48|130|260 · &fondo=oscuro|claro · &quieto=1 (en su postura) · &emote=hola,uf (solo esos) · &ver=rueda,mesa,todos (solo esas partes)
//   &t=0.1,0.35,0.6           parados en esos momentos de la vuelta: para repasar un dibujo despacio
// <html data-listo> cuando ya está todo pintado.
import { EMOTE_IDS, drawEmote, emoteEl, emoteStill, loadEmote } from '/js/art/emotes/index.js';
import { DEFAULT_WHEEL, findEmote } from '/shared/emotes.js';

const q = new URLSearchParams(location.search), main = document.getElementById('emotes'), lista = (k, def) => (q.get(k) || def).split(',');
const px = Number(q.get('px')) || 130, claro = q.get('fondo') === 'claro', quieto = q.has('quieto'), ids = lista('emote', EMOTE_IDS.join()), momentos = q.get('t')?.split(',').map(Number) ?? [null];
const nombre = (id) => findEmote(id)?.name ?? '¡Chocados!: sale al contestar';
const h = (tag, cls, estilo, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; Object.assign(e.style, estilo); e.append(...kids); return e; };
const lamina = (titulo, ...kids) => { const s = h('section', `g-lamina g-lamina--${claro ? 'claro' : 'oscuro'}`, null, h('h2', '', null, titulo), ...kids); main.append(s); return s; };
const PAPEL = { background: claro ? '#fff' : '#1B1F5E', border: `2px solid ${claro ? '#C5CEF5' : '#3A43A8'}` };

const enlace = (texto, k, v, ahora) => { const a = h('a', '', null, texto), nueva = new URLSearchParams(q); if (v) nueva.set(k, v); else nueva.delete(k); a.href = `?${nueva}`; if (ahora) a.setAttribute('aria-current', 'page'); return a; };
main.append(h('nav', 'g-barra', null, h('h1', '', null, 'Emotes'),
  enlace('En marcha', 'quieto', '', !quieto), enlace('Quietos', 'quieto', '1', quieto), ...[48, 130, 260].map((n) => enlace(`${n} px`, 'px', n, px === n)), enlace('Oscuro', 'fondo', '', !claro), enlace('Claro', 'fondo', 'claro', claro)));

const PARTES = {
  // Como en las partidas (docs/EMOTES.md §3): ocho imágenes ya hechas, y se mueve solo la que se señala. Al tocarla, la burbuja del centro
  async rueda() {
    const caja = h('div', '', { position: 'relative', width: '264px', height: '264px' }), centro = h('div', '', { position: 'absolute', left: '67px', top: '67px' });
    const fotos = DEFAULT_WHEEL.map((id, i) => {
      const giro = (i / 8 - 0.25) * 2 * Math.PI, foto = emoteStill(id, { title: nombre(id) });
      const b = h('button', '', { ...PAPEL, position: 'absolute', left: `${101 + Math.cos(giro) * 101}px`, top: `${101 + Math.sin(giro) * 101}px`, width: '62px', height: '62px', padding: '0', display: 'grid', placeItems: 'center', borderRadius: '50%', overflow: 'hidden', cursor: 'pointer' }, foto);
      const cambia = (nuevo) => { b.firstChild.destroy?.(); b.replaceChildren(nuevo); };
      b.type = 'button';
      b.onpointerenter = b.onfocus = () => { if (b.firstChild === foto && !quieto) cambia(emoteEl(id, { size: 48, title: nombre(id) })); };
      b.onpointerleave = b.onblur = () => cambia(foto);
      b.onclick = () => { centro.firstChild?.destroy(); centro.replaceChildren(emoteEl(id, { moving: !quieto })); };
      caja.append(b);
      return foto.ready;
    });
    caja.append(centro);
    lamina('La rueda. Se mueve la que se señala; al tocarla, su burbuja', caja);
    await Promise.all([...fotos, ...DEFAULT_WHEEL.map(loadEmote)]);
  },
  // Cuatro a la vez, el máximo (§10). Quien mire mueve cuatro: el quinto, que llega el último, sale quieto
  async mesa() {
    const SITIOS = [['Nora', 'hola', 16, 24], ['Hugo', 'encanta', 474, 24], ['Vega', 'ostras', 16, 236], ['Leo', 'uf', 474, 236], ['Iris', 'pienso', 245, 130]];
    const mesa = h('div', '', { position: 'relative', width: '640px', height: '440px', flex: 'none' });
    const manda = async () => {
      for (const e of mesa.querySelectorAll('.em')) e.destroy();
      mesa.replaceChildren(h('div', '', { position: 'absolute', inset: '70px 60px', borderRadius: '180px', background: claro ? '#D9F2E4' : '#14284F', border: `6px solid ${claro ? '#9FD8BC' : '#2B3F86'}` }));
      const dibujos = SITIOS.map(([quien, id, left, top]) => {
        const e = emoteEl(id, { moving: !quieto, title: `${quien} manda: ${nombre(id)}` });
        mesa.append(h('figure', '', { position: 'absolute', left: `${left}px`, top: `${top}px` }, h('div', 'em-burbuja', { ...PAPEL, padding: '8px', lineHeight: '0' }, e), h('figcaption', '', null, quien)));
        return e.ready;
      });
      await Promise.all(dibujos);
    };
    const otra = h('button', '', { ...PAPEL, font: '700 13px Nunito, sans-serif', color: 'inherit', borderRadius: '999px', padding: '6px 14px', cursor: 'pointer' }, 'Otra vez');
    otra.type = 'button'; otra.onclick = manda;
    lamina('Una mesa con cuatro a la vez, el máximo: el quinto sale quieto', mesa, otra);
    await manda();
  },
  // Aquí no hay tope: para verlos todos en marcha. Los que no están a la vista se paran
  async todos() {
    const vista = new IntersectionObserver((xs) => { for (const x of xs) x.target.classList.toggle('em--quieto', !x.isIntersecting); });
    const s = lamina(`Los ${ids.length}, a ${px} px${quieto ? ', en su postura' : ''}`);
    for (const id of ids) for (const momento of momentos) {
      const svg = await drawEmote(id);
      svg.setAttribute('width', px); svg.setAttribute('height', px); svg.classList.toggle('em--quieto', quieto);
      s.append(h('figure', '', { width: `${Math.max(px, 110)}px`, textAlign: 'center' }, svg, h('figcaption', '', null, momento == null ? nombre(id) : `${id}, al ${Math.round(momento * 100)} %`)));
      if (momento != null) { const vuelta = Number.parseFloat(getComputedStyle(svg).getPropertyValue('--t')) * 1000; for (const a of svg.getAnimations({ subtree: true })) { a.pause(); a.currentTime = vuelta * momento; } } else if (!quieto) vista.observe(svg);
    }
  },
};
for (const k of lista('ver', 'rueda,mesa,todos')) await PARTES[k]?.();
await document.fonts.ready;
document.documentElement.dataset.listo = '';

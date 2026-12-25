// TriviGalaxia · «El Gran Viaje» · LOS MAPAS, uno al lado de otro (public/dev/tablero-mapas.html), sin servidor.
// Página de desarrollo: enseña la miniatura de cada mapa del registro tal como saldrá en la pantalla de elegir mapa (a
// 160 px), deja entrar a jugarlo y COMPRUEBA que cumple el contrato de datos (checkSpec) con 3, 4 y 6 planetas, en
// apaisado y de pie, cuántos destinos puede dar una tirada y cuánto pesa (nodos del tablero y de la miniatura). Quien hace un mapa la mira antes de darlo por bueno.
// Deja el resultado en globalThis.__tableroMapas para las pruebas automáticas.
//   ?contraste=1 · ?calma=1 · ?grande=1
import { MAPS, loadMap, mapInfo, mapThumbEl, boardLayout, boardSpec, boardEl, checkSpec, optionStats, MAX_OPTIONS, MAX_EXACT, tripPacks, releaseSheet } from '/js/art/tablero.js';

const h = (tag, props, kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of [].concat(kids ?? [])) if (c != null && c !== false) e.append(c);
  return e;
};
// los mismos planetas de prueba que la demo jugable
const DEMO_PACKS = { 6: ['historia', 'oceanos', 'records', 'deportes', 'geometria', 'cuerpo'], 4: ['historia', 'oceanos', 'records', 'cuerpo'], 3: ['oceanos', 'records', 'geometria'] };
// La pantalla entera (tablero con fichas, pasaportes, panel y hoja de símbolos) no puede pasar de 4.000 nodos a 1366×768;
// para eso el tablero recién pintado, sin fichas, tiene que quedarse en unos 2.000 (el estelar, con 6 planetas: 1.914).
const NODES_MAX = 2000;

async function mount(host) {
  const q = new URLSearchParams(location.search);
  if (q.get('contraste') === '1') document.documentElement.classList.add('high-contrast');
  if (q.get('calma') === '1') document.documentElement.classList.add('reduce-motion');
  if (q.get('grande') === '1') document.documentElement.classList.add('large-text');
  let all = [];
  try { all = (await (await fetch('/content/packs.manifest.json')).json()).packs; } catch { /* sin contenidos: planetas de relleno */ }
  const packsFor = (n) => tripPacks(DEMO_PACKS[n].map((id, i) => all.find((p) => p.id === id) ?? { id, name: `Planeta ${i + 1}` }));
  const report = {}, cards = [];
  for (const m of MAPS) {
    const out = { cargado: false, nombre: m.name, problemas: [], destinos: 0, exactos: 0, nodos: {}, miniatura: 0 };
    report[m.id] = out;
    let thumb = null;
    try {
      await loadMap(m.id);
      out.cargado = true;
      thumb = mapThumbEl(m.id, { size: 160 });
      out.miniatura = thumb.querySelectorAll('*').length + 1;
      for (const n of [3, 4, 6]) for (const vertical of [false, true]) {
        const where = `${n} planetas, ${vertical ? 'de pie' : 'apaisado'}`;
        try {
          const spec = boardSpec(boardLayout({ mapa: m.id, vertical, planets: n }), packsFor(n));
          for (const p of checkSpec(spec)) out.problemas.push(`${where}: ${p}`);
          const o = optionStats(spec); out.destinos = Math.max(out.destinos, o.max, o.all); out.exactos = Math.max(out.exactos, o.exact, o.all);
          const board = boardEl(spec);
          out.nodos[`${n}${vertical ? 'v' : 'h'}`] = board.querySelectorAll('*').length + 1;
          board.destroy();
        } catch (err) { out.problemas.push(`${where}: no se puede dibujar (${err.message})`); }
      }
    } catch (err) { out.problemas.push(`No se puede cargar: ${err.message}`); }
    const info = mapInfo(m.id), heavy = Math.max(0, ...Object.values(out.nodos));
    cards.push(h('li', { class: 'tb-mapcard', 'data-mapa': m.id }, [
      h('span', { class: 'tb-mapcard__thumb' }, [thumb]),
      h('div', { class: 'tb-mapcard__txt' }, [
        h('h2', { class: 'tb-mapcard__name', text: info.name }),
        h('p', { class: 'tb-mapcard__blurb', text: info.blurb }),
        h('p', { class: `tb-mapcard__check ${out.problemas.length ? 'is-bad' : 'is-ok'}`, role: 'status', text: out.problemas.length ? `Contrato: ${out.problemas.length} ${out.problemas.length === 1 ? 'fallo' : 'fallos'}` : 'Contrato: correcto' }),
        out.problemas.length ? h('ul', { class: 'tb-mapcard__bad' }, out.problemas.slice(0, 12).map((p) => h('li', { text: p }))) : null,
        h('p', { class: 'tb-mapcard__meta', text: `Una tirada: hasta ${out.exactos} destinos justos (tope: ${MAX_EXACT}) y hasta ${out.destinos} contando las paradas en estaciones (tope: ${MAX_OPTIONS})` }),
        h('p', { class: 'tb-mapcard__meta', text: `Tablero: hasta ${heavy} nodos${heavy > NODES_MAX ? ` (¡demasiados! El tope es ${NODES_MAX})` : ''} · miniatura: ${out.miniatura} nodos` }),
        h('a', { class: 'tb-mapcard__go', href: `/dev/tablero.html?mapa=${m.id}`, text: `Jugar en ${info.name}` }),
        ['estelar', 'solar', 'juguete'].includes(m.id) ? h('a', { class: 'tb-mapcard__go', href: `/dev/tablero-sorpresas.html?mapa=${m.id}`, text: 'Ver su sorpresa' }) : null,
      ]),
    ]));
  }
  releaseSheet();
  host.replaceChildren(
    h('h1', { class: 'tb-maps__t', text: 'El Gran Viaje · los mapas' }),
    h('p', { class: 'tb-maps__s', text: 'Así se verá cada mapa en la pantalla de elegir mapa. Las reglas son las mismas en todos.' }),
    h('ul', { class: 'tb-maps', role: 'list' }, cards),
  );
  globalThis.__tableroMapas = report;
}

const host = document.getElementById('mapas');
if (host) mount(host).catch((err) => { console.error(err); host.textContent = 'No se pudieron cargar los mapas.'; });

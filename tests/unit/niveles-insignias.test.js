// La insignia de rango que va junto a los nombres (public/js/ui/rank.js, docs/NIVELES.md §2.3 y §4.10), con un DOM de mentira:
// quién lleva insignia y quién no, qué dice un lector de pantalla y cómo se dimensiona.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });

// Lo justo de DOM para que el arte dibuje un <svg>: atributos, clases, hijos.
class FakeNode {
  constructor(tag) { this.tagName = tag; this.attrs = new Map(); this.children = []; this.dataset = {}; this.parentNode = null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  removeAttribute(k) { this.attrs.delete(k); }
  appendChild(c) { this.children.push(c); c.parentNode = this; return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  get classList() {
    const node = this;
    const list = () => (node.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
    return { add: (...cs) => node.setAttribute('class', [...new Set([...list(), ...cs])].join(' ')), contains: (c) => list().includes(c) };
  }
}
globalThis.document = { createElementNS: (ns, tag) => new FakeNode(tag), createTextNode: (text) => ({ text }), createComment: (text) => ({ comment: text, parentNode: null, remove() {} }) };

const { RANKS } = await import('../../shared/levels.js');
const { RankBadge, rankLabel } = await import('../../public/js/ui/rank.js');
await new Promise((done) => setTimeout(done, 20));        // rank.js carga la tabla de niveles por su cuenta: se le da un momento

test('sin nivel no hay insignia: invitados, respuestas de antes del Camino y valores raros', () => {
  for (const level of [null, undefined, NaN, '12', {}, Infinity]) {
    assert.equal(RankBadge(level), null, `RankBadge(${String(level)})`);
    assert.equal(RankBadge(level, { pin: true }), null);
    assert.equal(rankLabel(level), '');
  }
});

test('cada rango tiene su insignia y dice «rango Nombre, nivel N»', () => {
  for (const rank of RANKS) {
    for (const level of [rank.from, rank.to]) {
      const el = RankBadge(level);
      assert.ok(el, `nivel ${level}`);
      assert.equal(el.tagName, 'svg');
      assert.equal(el.getAttribute('role'), 'img');
      assert.equal(el.getAttribute('aria-label'), `rango ${rank.name}, nivel ${level}`);
      assert.equal(el.dataset.rank, rank.id);
      assert.ok(el.classList.contains('rank-badge'));
    }
  }
  assert.equal(rankLabel(12), 'rango Explorador, nivel 12');
  assert.equal(rankLabel(9), 'rango Cadete, nivel 9');
  assert.equal(rankLabel(100), 'rango Leyenda, nivel 100');
});

test('suelta mide 20 px (en rem, para «texto grande»); prendida en el avatar, la dimensiona el CSS', () => {
  const loose = RankBadge(23);
  assert.deepEqual([loose.getAttribute('width'), loose.getAttribute('height')], ['1.25rem', '1.25rem']);
  assert.equal(loose.classList.contains('rank-pin'), false);
  assert.equal(RankBadge(23, { size: 'lg' }).getAttribute('width'), '2rem');
  assert.equal(RankBadge(23, { size: 40 }).getAttribute('width'), '2.5rem');
  assert.equal(RankBadge(23, { size: '3em' }).getAttribute('width'), '3em');
  assert.equal(RankBadge(23, { size: null }).getAttribute('width'), null);
  const pin = RankBadge(23, { pin: true, class: 'mi-clase otra' });
  assert.ok(pin.classList.contains('rank-pin') && pin.classList.contains('mi-clase') && pin.classList.contains('otra'));
  assert.deepEqual([pin.getAttribute('width'), pin.getAttribute('height')], [null, null]);
});

test('el número del nivel solo se dibuja si se pide', () => {
  const texts = (node) => (node.children ?? []).flatMap((c) => (c.tagName === 'text' ? [c.children.map((t) => t.text).join('')] : texts(c)));
  assert.ok(!texts(RankBadge(57)).includes('57'));
  assert.ok(texts(RankBadge(57, { pin: true, number: true })).includes('57'));
});

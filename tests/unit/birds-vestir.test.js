// Los adornos de Multiplica Birds en la tienda y en «Mi colección»: cada uno con su dibujo y con lo que hace falta para probárselo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ADORNOS } from '../../shared/birds/adornos.js';
import { PAJAROS } from '../../shared/birds/niveles.js';
import { BIRDS_NAME, PAQUETE } from '../../shared/birds/contrato.js';
import { CATALOG } from '../../shared/catalog.js';
import { howToGet } from '../../server/services/shop.js';
import { DATOS, SKIN4, anchorFor, placeItem } from '../../public/js/views/birds/vestir-datos.js';

const raiz = new URL('../../', import.meta.url), hay = (r) => existsSync(new URL(`public/img/birds/v1/${r}.webp`, raiz));

test('los 167 adornos tienen su dibujo, y los que se ponen, su sitio', () => {
  assert.equal(ADORNOS.length, 167);
  assert.deepEqual(ADORNOS.filter((x) => !hay(`adorno/${x.id}`)).map((x) => x.id), []);
  const sinDatos = ADORNOS.filter((x) => !['trail', 'impact'].includes(x.ranura) && !(x.id in { ...DATOS.piezas, ...DATOS.auras, ...DATOS.aspectos, ...DATOS.disfraces, ...DATOS.capas }));
  assert.deepEqual(sinDatos.map((x) => x.id), []);
});

test('los dibujos que se toman del juego están en su carpeta', () => {
  for (const { id } of PAJAROS) assert.ok(DATOS.pajaros[id], id);
  const pide = ['pajaros', 'piezas', 'auras', 'aspectos'].flatMap((k) => Object.values(DATOS[k])).map((x) => x.dibujo).filter(Boolean);
  assert.ok(pide.length > 60);
  assert.deepEqual(pide.filter((f) => !existsSync(new URL(`public${PAQUETE.arte}${f}`, raiz))), []);
  assert.equal(typeof anchorFor, 'function'); assert.equal(typeof placeItem, 'function'); assert.ok(SKIN4);
});

test('los datos de vestir llevan bien los acentos y pesan poco', () => {
  const crudo = readFileSync(new URL('public/js/views/birds/vestir-datos.js', raiz), 'utf8');
  assert.ok(!/[ÃÂ]/.test(crudo));
  assert.ok(crudo.length < 60_000);
});

test('un avatar, marco o título de Birds dice en la tienda en qué juego se gana y cómo', () => {
  const suyos = Object.values(CATALOG).flat().filter((it) => it.obtain?.type === 'birds');
  assert.ok(suyos.length >= 40);
  for (const it of suyos) {
    const dice = howToGet(it.obtain);
    assert.ok(dice.startsWith(`En ${BIRDS_NAME}: `) && dice.endsWith('.') && !dice.endsWith('..'), `${it.id}: ${dice}`);
  }
});

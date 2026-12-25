// Dibujos de Planeta Tictac y Planeta Hucha (tools/images/families/relojes, horarios y compras): que lo dibujado sea lo que dice la
// referencia, que pesen poco y que se lean en un móvil. No necesita los paquetes de tools/images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as relojes from '../../tools/images/families/relojes.mjs';
import * as horarios from '../../tools/images/families/horarios.mjs';
import * as compras from '../../tools/images/families/compras.mjs';
import { centimos, euros, hhmm, hora, LETRAS1, palabra, precio } from '../../tools/images/families/_fino.mjs';
import { PRODUCTOS } from '../../tools/images/families/_productos.mjs';

const familias = new Map([relojes, horarios, compras].flatMap((m) => m.familias).map((f) => [f.id, f]));
const pinta = (ref) => { const i = ref.indexOf(':'); return familias.get(ref.slice(0, i)).render(ref.slice(i + 1)); };
const giros = (ref) => [...pinta(ref).svg.matchAll(/<g transform="translate\(0 0\)(?: rotate\((-?[\d.]+)\))?/g)].map((m) => Number(m[1] ?? 0));

test('todo el catálogo se dibuja: limpio, igual siempre, ligero y legible en un móvil', () => {
  for (const f of familias.values()) {
    assert.ok(f.help.length > 40, `${f.id} explica su sintaxis`);
    assert.equal(new Set(f.list()).size, f.list().length, `${f.id} no repite`);
    for (const p of f.list()) {
      const ref = `${f.id}:${p}`, a = f.render(p);
      assert.match(ref, /^[a-z][a-z0-9-]*:[a-z0-9:/.,+=x_-]+$/, ref);
      assert.doesNotMatch(a.svg, /NaN|undefined|<text|<title|<!--|Infinity|#@|\bid="(?!p\d)/, ref);
      assert.equal(f.render(p).svg, a.svg, `${ref} es determinista`);
      assert.ok(a.w >= 80 && a.h >= 80 && a.w <= 1200 && a.h <= 720, `${ref} mide ${a.w}×${a.h}`);
      assert.ok(a.svg.length <= 14 * 1024, `${ref} pesa ${a.svg.length} sin optimizar`);
      const min = /dinero-en|pago|cajero/.test(ref) ? 8 : 10;
      assert.ok(a.letra >= min, `${ref}: la letra más pequeña queda en ${a.letra.toFixed(1)} px`);
      assert.equal(typeof f.names(p), 'string', `${ref} tiene nombre`);
    }
  }
});

test('las agujas marcan la hora: la corta avanza con los minutos', () => {
  assert.deepEqual(giros('reloj-en:pared:4:45'), [270, 142.5]);
  assert.deepEqual(giros('reloj-en:pared:12:30'), [180, 15]);
  assert.deepEqual(giros('reloj-en:pared:9:00:sin-larga'), [270]);
  assert.deepEqual(giros('reloj-en:pared:9:10:sin-corta'), [60]);
  assert.deepEqual(giros('relojes:flecha:3:15=antes,4:20=despues'), [90, 97.5, 120, 130]);
});

test('lo que no vale da un error que nombra la referencia', () => {
  for (const ref of ['reloj-en:pared:13:00', 'reloj-en:pared:0:30', 'reloj-en:pared:3:60', 'reloj-en:reina:3:00', 'reloj-en:pared:3:00:fucsia', 'reloj-en:pared:3:00:tapa=13', 'digital-en:horno:24:00', 'digital-en:horno:9:00:luna',
    'relojes:3:00', 'relojes:15:00,16:00', 'relojes:flecha:1:00,2:00,3:00', 'cronometro:1:60', 'temporizador:61', 'linea-dia:25:00=a', 'linea-dia:8:00=desayuno,8:30=dientes,9:00=mochila', 'franja:9..16:9:00-10:00=a', 'franja:9..11:10:00-9:30=a', 'saltos:9:40:1e', 'saltos:0:10:30m:atras',
    'reloj-antiguo:sol:20', 'reloj-antiguo:arena:5/4', 'reloj-antiguo:toString', 'horario:bus:a=9:00', 'horario:bus:a=9:00,b=9:00+10:00', 'horario:cole:hora=lunes+martes+miercoles+jueves+viernes,9:00=matematicas+matematicas+matematicas+lengua+lengua', 'hoja-dia:31:junio', 'hoja-mes:junio:31:l', 'hoja-mes:febrero:30:l',
    'etiqueta:tigre=3', 'etiqueta:pan', 'etiqueta:pan=1.5', 'escaparate:pan=1', 'tique:pan=1.20,leche=0.95:total=2.20', 'tique:pan=1.20:total=1.20:mal', 'tique:pan=_,leche=1', 'tique:pan=6:entrega=5', 'lista-compra:pan', 'dinero-en:monedero:3e', 'dinero-en:bolsillo:9x1c', 'dinero-en:barco:1e', 'pilas:1e=11', 'pago:pan=1:', 'cajero:sacar=20:20c',
    'oferta:2x3:pan=1', 'oferta:95:pan=1', 'comparar:13xhuevo=1,1xhuevo=2', 'trueque:7xpan:1xpera', 'ahorro:5', 'ahorro:5,300', 'presupuesto:fiesta=10:tarta=15,globo=2', 'bascula:manzana=1.99:0.333', 'dinero-antiguo:euro']) {
    assert.throws(() => pinta(ref), (e) => e.message.includes(ref.slice(0, ref.indexOf(':'))), ref);
  }
});

test('precios, horas y palabras como se escriben en España', () => {
  assert.deepEqual(['3', '4.50', '80c', '0.05', '4.5', 'x'].map(centimos), [300, 450, 80, 5, NaN, NaN]);
  assert.deepEqual([euros(450), euros(300), euros(300, true), precio('80c'), precio('_')], ['4,50 €', '3 €', '3,00 €', '80 cént.', '?']);
  assert.deepEqual([hora('9:05').t, hora('24:00'), hora('9:5'), hhmm(545)], [545, null, null, '9:05']);
  assert.deepEqual(['cumpleanos', 'heladeria', 'feria', 'excursion', 'camio/n', 'nueva_york', 'tren_b'].map(palabra), ['Cumpleaños', 'Heladería', 'Feria', 'Excursión', 'Camión', 'Nueva York', 'Tren B']);
  for (const c of 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZÁÉÍÓÚabcdefghijklmnñopqrstuvwxyzáéíóúü0123456789 .,:−+×=/%€?¿!¡()') assert.ok(LETRAS1[c], c);
  assert.ok(Object.keys(PRODUCTOS).length >= 55);
});

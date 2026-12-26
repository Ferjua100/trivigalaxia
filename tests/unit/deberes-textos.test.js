// Las frases de los deberes, su orden y las palabras que no pueden salir (docs/DEBERES.md §15, §16 y §18).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

const root = fileURLToPath(new URL('../../', import.meta.url));
registerHooks({ resolve: (id, context, next) => (id.startsWith('/shared/') ? next(new URL(`../..${id}`, import.meta.url).href, context) : next(id, context)) });
const T = await import('../../public/js/views/deberes/textos.js');

const today = '2027-01-13';                      // miércoles
const NOW = Date.parse('2027-01-13T17:00:00Z'), ago = (minutes) => new Date(NOW - minutes * 60_000).toISOString();
let ids = 0;
const stop = (o = {}) => ({ id: ++ids, kind: 'questions', label: 'Matemáticas', total: 10, answered: 0, status: 'todo', ...o });
const card = (o = {}) => ({ id: ++ids, kind: 'path', title: 'Matemáticas', dueDay: '2027-01-14', when: null, lastAt: null, minutes: 10, status: 'todo', closed: false, message: null, stops: [stop(), stop({ kind: 'crossword', label: 'Crucigrama', total: 6 })], ...o });
const half = (o = {}) => card({ status: 'half', lastAt: ago(5), stops: [stop({ status: 'half', answered: 6 })], ...o });
const strip = (cards) => T.stripOf(cards, { name: 'Nora', today, now: NOW });
const line = ({ title, sub, button, to }) => [title, sub, button, to];

test('fechas y duración, como en §15.2', () => {
  const due = (dueDay) => T.dueText({ dueDay }, today);
  assert.deepEqual([due('2027-01-13'), due('2027-01-14'), due('2027-01-15'), due('2027-01-25'), due('2027-01-10')], ['Para hoy', 'Para mañana', 'Para el viernes', 'Para el lunes 25 de enero', '¡Aún puedes hacerlos!']);
  assert.deepEqual([5, 10, 13, 20, 26].map(T.minutesText), ['unos 5 minutos', 'unos 10 minutos', 'unos 15 minutos', 'unos 20 minutos', 'más de 20 minutos: puedes hacerlos en dos ratos']);
});

test('el recuadro: cada caso de §15.1, con su botón y adónde lleva', () => {
  assert.deepEqual(line(strip([card()])), ['Deberes: Matemáticas', 'Para mañana · unos 10 minutos', 'Empezar', 'path']);
  assert.deepEqual(line(strip([half()])), ['Nora, sigue con «Matemáticas»', 'Te faltan 4 preguntas', 'Seguir', 'play']);
  assert.equal(strip([half({ lastAt: ago(31) })]).to, 'path', 'a los 30 minutos, al camino: quizá la tableta la tiene otra persona');
  assert.equal(T.leftText(half({ stops: [stop({ status: 'half', answered: 6 }), stop()] })), 'Te faltan 2 paradas');
  assert.deepEqual(line(strip([card(), card({ title: 'Lengua', dueDay: '2027-01-20' })])), ['Tienes 2 deberes', 'El primero, para mañana', 'Ver', 'agenda']);
  assert.deepEqual(line(strip([card({ minutes: 5 }), card({ title: 'a' }), card({ title: 'b' }), card({ title: 'c' })])), ['Tienes varios deberes', 'Empieza por uno: unos 5 minutos', 'Ver', 'agenda']);
  assert.deepEqual(line(strip([card({ dueDay: '2027-01-08' })])), ['¿Te animas con uno?', 'Matemáticas · ¡aún puedes hacerlo!', 'Ver', 'agenda']);
  assert.deepEqual(line(strip([])), ['Deberes al día', 'No te queda nada por hacer', null, 'agenda']);
  const letter = card({ status: 'done', message: { isNew: true } });
  assert.deepEqual(line(strip([letter])), ['Tu profe te ha escrito', 'Sobre «Matemáticas»', 'Leer', 'message']);
});

test('el orden: a medias para hoy o mañana, hoy, mañana, el mensaje y el resto', () => {
  const letter = card({ status: 'done', message: { isNew: true } }), soon = card({ title: 'Lengua', dueDay: '2027-01-15' });
  assert.equal(strip([letter, half(), card({ dueDay: today })]).kind, 'half');
  assert.equal(strip([letter, card()]).kind, 'one');
  assert.equal(strip([letter, soon]).kind, 'message');
  const cards = [card({ title: 'pasado', dueDay: '2027-01-12' }), card({ title: 'mañana' }), card({ title: 'hoy', dueDay: today }), half({ title: 'a medias' })];
  assert.deepEqual(T.pendingOf(cards, today).map((c) => c.title), ['a medias', 'hoy', 'mañana', 'pasado']);
});

test('la agenda: solo los apartados que tienen algo, y lo pasado siempre detrás', () => {
  const cards = [card({ dueDay: '2027-01-12' }), card({ dueDay: '2026-11-20' }), card(), card({ dueDay: today }), card({ dueDay: '2027-01-15' }), card({ dueDay: '2027-02-10' }), card({ status: 'done' }), card({ closed: true, status: 'half' })];
  const list = T.agendaOf(cards, today);
  assert.deepEqual(list.map((s) => [s.title, s.cards.length]), [['Para hoy', 1], ['Para mañana', 1], ['Esta semana', 1], ['Más adelante', 1], ['Aún puedes hacerlos', 1], ['Más antiguos', 1], ['Ya hechos', 2]]);
  assert.equal(T.agendaOf([card({ dueDay: '2027-01-18' })], '2027-01-15')[0].title, 'Los próximos días', 'de viernes a domingo');
  assert.deepEqual(T.agendaOf([], today), []);
});

test('el camino: lo que toca, y una parada que ya no está no cuenta', () => {
  const done = stop({ status: 'done', answered: 10, right: 8 }), gone = stop({ gone: true }), next = stop({ status: 'half', answered: 9 });
  const c = card({ stops: [done, gone, next], next: gone.id });
  assert.equal(T.nextStop(c), next);
  assert.equal(T.pathButton(c, { stop: next }), 'Seguir');
  assert.equal(T.pathButton(c, { stop: stop() }), 'Siguiente parada');
  assert.equal(T.pathButton(card(), { stop: stop() }), '¡Vamos!');
  assert.equal(T.pathButton(c, { chest: true }), 'Abrir el cofre');
  assert.match(T.stopAria(stop({ kind: 'crossword', label: 'Crucigrama', total: 6, answered: 2, status: 'half' }), 1, 3), /^Parada 2 de 3, Crucigrama, 6 palabras, a medias/);
  assert.equal(T.shortestStop(card({ stops: [stop(), stop({ kind: 'calc', id: 999 })] })).id, 999);
});

test('el final: las frases de §15.5 a §15.7, sin tantos por ciento', () => {
  const end = (right, total = 10) => { const f = T.finOf({ right, total }); return [f.title, f.guide]; };
  assert.deepEqual(end(10), ['¡Parada perfecta!', '¡Todas! Da gusto verte.']);
  assert.deepEqual(end(7), ['¡Parada hecha!', '¡Muy bien!']);
  assert.deepEqual(end(5), ['¡Parada hecha!', '¡Bien hecho! Las que se te resistieron están explicadas.']);
  for (const few of [4, 1, 0]) assert.deepEqual(end(few), ['¡Parada hecha!', T.TO_THE_END], 'un elogio que no toca se nota');
  assert.equal(T.finOf({ right: 5, total: 6 }, { kind: 'crossword', words: ['CANOA'] }).guide, 'Canoa se te resistió. ¡Ya la sabes!');
  assert.deepEqual([2, 1, 0].map(T.remainText), ['Quedan 2 paradas.', 'Queda una parada.', '¡Solo falta el cofre!']);
  const c = card({ status: 'done', canFix: 3, stops: [stop({ status: 'done', right: 19, total: 25 })] });
  assert.equal(T.chestOf('wood', c, { today }).first, 'A la primera: 19 de 25');
  const poor = card({ status: 'done', stops: [stop({ status: 'done', right: 1, total: 10 })] }), some = card({ status: 'done', stops: [stop({ status: 'done', right: 6, total: 10 })] });
  assert.deepEqual([T.chestOf('wood', poor, { today }).first, T.chestOf('wood', poor, { today }).guide], ['Has hecho las 10', T.TO_THE_END], 'con 1 de 10 no se cuenta en grande');
  assert.equal(T.chestOf('wood', some, { today }).guide, '¡Bien hecho!');
  assert.deepEqual([T.showsCount(4, 10), T.showsCount(3, 10), T.showsCount(0, 0), T.didText(1)], [true, false, true, 'La has hecho']);
  assert.equal(T.chestOf('look', c, { today }).guide, '¡Uy, qué deprisa! Mira estas tres con calma y el cofre es tuyo.');
  assert.equal(T.chestOf('coins', c, { today }).guide, '¡Otra vez! Hoy ya abriste tu cofre: aquí van 30 monedas.');
  assert.equal(T.chestOf('none', c, { today }).guide, '¡Otra vez! Hoy ya tienes todos los premios de deberes.');
  assert.equal(T.chestOf('wood', { ...c, dueDay: '2027-01-08' }, { today }).guide, '¡Los has hecho! Eso es lo que cuenta.');
  assert.equal(T.fixEnd(3, 3), '¡3 de 3 arregladas!');
  assert.equal(T.fixEnd(1, 3), '¡1 arreglada! Las otras te esperan en Repaso, sin prisa.');
  assert.equal(T.fixEnd(1, 3, { review: false }), '¡1 arreglada! Pídele a tu profe que te las explique.');
  assert.equal(T.fixEnd(0, 3), 'Son difíciles de verdad. Pregúntaselas a tu profe: seguro que le gusta.');
});

test('lo que además se gana sale junto, una vez, sin la palabra que no toca y sin repetir lo que ya se vio', () => {
  const first = { coins: 24, xp: 90, levelUps: [{ level: 2, rewards: { coins: 50, items: [{ kind: 'title', id: 't1' }] } }], achievements: [{ id: 'a', name: 'Primer viaje' }] };
  const last = { coins: 10, chest: 'assignment', chests: [T.CHEST_TYPE], levelUps: [{ level: 3, rewards: { coins: 60, gems: 1 } }], achievements: [{ id: 'b', name: 'Constancia' }], guides: ['cometa'] };
  const x = T.joinExtra(T.joinExtra(null, first), last);
  assert.deepEqual([x.level, x.coins, x.gems, x.achievements.length, x.guides], [3, 110, 1, 2, ['cometa']], 'las monedas de cada parada no se cuentan otra vez');
  assert.deepEqual(T.extraLines(x, { nameOf: () => 'Explorador' }).map((line) => line.text), ['En el Camino ya vas por el 3', 'Un título: Explorador', 'Dos logros: Primer viaje y Constancia']);
  assert.equal(T.hasExtra(T.joinExtra(null, { coins: 24, xp: 80 })), false, 'lo normal de una parada no abre ninguna ventana');
  assert.equal(T.hasExtra(null), false);
});

test('los avisos de §16', () => {
  const say = (o) => T.noticeText({ title: 'Matemáticas', count: 1, ...o }, today);
  assert.deepEqual(say({ kind: 'new', dueDay: '2027-01-15' }), { text: 'Tienes deberes nuevos: «Matemáticas». Para el viernes.', go: 'Verlos', later: false });
  assert.equal(say({ kind: 'new', count: 3 }).text, 'Tienes 3 deberes nuevos.');
  assert.deepEqual(say({ kind: 'tomorrow', minutes: 10 }), { text: 'Mañana es el día de «Matemáticas». Son unos 10 minutos.', go: 'Empezar', later: true });
  assert.equal(say({ kind: 'globe', title: '3.º B', coins: 40 }).text, '¡El globo de 3.º B ha volado! 40 monedas para cada persona de la clase.');
  assert.equal(say({ kind: 'globe', title: '3.º B', coins: 0 }).text, '¡El globo de 3.º B ha volado otra vez!');
});

test('en estas pantallas no hay palabras que castiguen ni que cuenten lo que no toca', () => {
  const dir = `${root}public/js/views/deberes/`;
  const files = [...readdirSync(dir).map((name) => dir + name), ...['views/deberes.js', 'views/inicio/deberes.js', 'views/cruci-partida/deberes.js'].map((name) => `${root}public/js/${name}`), `${root}public/css/views/deberes.css`];
  const never = /\b(a medida|refuerzo|nivel(es)?|tarde|retraso|dificultad(es)?|misi[oó]n de clase|tarea|porcentaje|tailored|difficulty|late)\b/i;
  for (const file of files) {
    const found = readFileSync(file, 'utf8').split('\n').map((text, i) => (never.test(text) ? `${file.slice(root.length)}:${i + 1} ${text.trim().slice(0, 120)}` : null)).filter(Boolean);
    assert.deepEqual(found, []);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containsProfanity, findProfanity, normalizeUsername } from '../../server/lib/profanity.js';

test('detecta palabras malsonantes con mayúsculas, tildes, separadores, repeticiones y leet', () => {
  const bad = [
    'puta', 'PUTA', 'Pútá', 'p_u_t_a', 'PUT4', 'pu7a', 'puuuta', 'hijo de puta', 'pUtA_madre',
    'mierda', 'm1erda', 'miieerrdaaa', 'Vaya mierda de juego', 'gilipollas', 'K4BR0N', 'CaBrOn_', 'joder',
    'coño', 'Coñazo', 'h0st1a', 'Imbecil', 'imbécil', 'idiota99', 'Hitler88', 'xX_nazi_Xx',
    'ElCulo', 'culo123', 'el_pedo', 'caca', 'polla', 'pollla', 'S3X', 'xxx', 't0nt0', 'eres tonto', 'fuck_you', 'sh1t',
  ];
  for (const word of bad) assert.ok(containsProfanity(word), `debería bloquear «${word}»`);
  assert.equal(findProfanity('ElCulo'), 'culo');
});

test('no da falsos positivos absurdos', () => {
  const good = [
    'Calculo', 'Vinculo', 'Musculo', 'Penelope', 'Computadora', 'computo', 'Disputa', 'diputado', 'Reputacion',
    'Mariano', 'Maricarmen', 'Mariquita', 'Analia', 'Anacleto', 'Torpedo7', 'Pedro', 'Tetera', 'Cacahuete', 'Cacatua',
    'Pollito', 'Cebolla', 'Ampolla', 'Pola', 'Cono3D', 'El cono tiene una base', 'Año2015', 'Peñíscola', 'Sexto_B',
    'xX_Dragon_Xx', 'xx_Luna_xx', 'As_de_oros', 'Especial_K', 'Niger', 'Ignazio', 'shiitake', 'SuperHeroina',
    'Lucia_2014', 'SuperGato', 'Dragon99', 'Zorro', 'Putin', 'Pitufo', 'Pikachu', 'Classic', 'Assassin', 'Cumbia',
    'Japones', 'Esteban', 'Rayo', 'Hermione', 'Tontín', '¿Cuál es el río más largo de España?', 'La capital de Italia es Roma.',
  ];
  for (const word of good) assert.equal(findProfanity(word), null, `no debería bloquear «${word}»`);
});

test('valores raros no rompen el filtro', () => {
  assert.equal(findProfanity(''), null);
  assert.equal(findProfanity(null), null);
  assert.equal(findProfanity(undefined), null);
  assert.equal(findProfanity(12345), null);
});

test('normalizeUsername: sin mayúsculas ni tildes, conservando la ñ', () => {
  assert.equal(normalizeUsername('  Lucía '), 'lucia');
  assert.equal(normalizeUsername('ÁNGEL_99'), 'angel_99');
  assert.equal(normalizeUsername('Pingüino'), 'pinguino');
  assert.equal(normalizeUsername('Ñu'), 'ñu');
  assert.notEqual(normalizeUsername('Ñu'), normalizeUsername('Nu'));
});

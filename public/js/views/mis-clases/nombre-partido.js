// TriviGalaxia — MIS CLASES · un nombre en un sitio estrecho. Si no cabe entero en un renglón se parte por donde se lee («Alejandra·Martín»,
// «luna_·azul», «Dani·2016»), no por la última letra. Ningún nombre se corta con «…»: dos que empiezan igual parecerían el mismo.
// Quien lo pinta pone `overflow-wrap: anywhere`, para lo que ni así quepa.
//
//   h('b', nombrePartido(alias))

import { h } from '/js/core/dom.js';

export const nombrePartido = (name) => String(name ?? '').replace(/_|\p{Ll}(?=[\p{Lu}\d])/gu, '$&\n').split('\n').flatMap((bit, i) => (i ? [h('wbr'), bit] : [bit]));

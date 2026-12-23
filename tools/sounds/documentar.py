#!/usr/bin/env python3
"""Escribe lo que sale de datos/ y recetas/biblioteca.json, para no apuntarlo dos veces: las tablas de CATALOGO.md, los créditos
de docs/CREDITOS.md y la biblioteca de los profes (content/biblioteca-sonidos.json).

  python tools/sounds/documentar.py"""
import json
import sys

import comun as c

# Efectos de la biblioteca (se hacen con recetas de música y ritmo): nombre y palabras para buscarlos.
EFECTOS = {
    'efecto:redoble': ('Redoble de tambor', ['suspense', 'caja', 'tambor']),
    'efecto:muy-bien': ('Trompetas de «¡muy bien!»', ['fanfarria', 'acierto', 'premio']),
    'efecto:campanillas': ('Campanillas', ['mágico', 'aviso', 'acierto']),
    'efecto:oh-no': ('Trombón de «¡oh, no!»', ['fallo', 'triste']),
}
IDIOMAS = {'en': 'Inglés británico', 'es': 'Español de España', 'fr': 'Francés', 'it': 'Italiano', 'pt': 'Portugués de Brasil'}
LICENCIAS = {
    'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
    'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
}


def tabla(cabecera, filas):
    return '\n'.join(['| ' + ' | '.join(cabecera) + ' |', '| ' + ' | '.join('---' for _ in cabecera) + ' |', *('| ' + ' | '.join(f) + ' |' for f in filas)])


def poner(ruta, marca, texto):
    """Cambia lo que hay entre <!-- marca --> y <!-- fin marca -->."""
    todo, ini, fin = ruta.read_text(encoding='utf-8'), f'<!-- {marca} -->', f'<!-- fin {marca} -->'
    if ini not in todo or fin not in todo:
        raise c.Mal(f'{ruta.name}: faltan las marcas {ini} y {fin}')
    c.escribir(ruta, todo[:todo.index(ini) + len(ini)] + '\n' + texto + '\n' + todo[todo.index(fin):])


def biblioteca():
    lista = [{'ref': f'grabacion:{k}', 'name': d['nombre'], 'tags': d['busca'], 'cat': d['categoria'].capitalize()} for k, d in c.GRABACIONES.items()]
    lista += [{'ref': f'instrumento:{k}', 'name': d['nombre'], 'tags': ['instrumento', 'música', d['familia'], *d['busca']], 'cat': 'Instrumentos'} for k, d in c.INSTRUMENTOS.items()]
    lista += [{'ref': k, 'name': n, 'tags': t, 'cat': 'Efectos'} for k, (n, t) in EFECTOS.items()]
    recetas = c.recetas_de('biblioteca')
    faltan = {s['ref'] for s in lista} ^ set(recetas)
    if faltan:
        raise c.Mal(f'recetas/biblioteca.json y datos/ no coinciden: {", ".join(sorted(faltan))}')
    c.escribir(c.BIBLIOTECA, '[\n' + ',\n'.join(json.dumps(s, ensure_ascii=False, separators=(',', ':')) for s in lista) + '\n]\n')
    return len(lista)


def main():
    catalogo, creditos = c.AQUI / 'CATALOGO.md', c.RAIZ / 'docs' / 'CREDITOS.md'
    comprobado = c.leer(c.AQUI / 'comprobado' / 'biblioteca.json', {})
    conocido = c.leer(c.AQUI / 'comprobado' / 'instrumentos.json', {})
    ms = {r: e['ms'] for r, e in c.leer(c.CATALOGO, {}).items()}
    dice = lambda ref: {'bien': 'sí', 'dudoso': 'regular', 'mal': 'no'}.get(comprobado.get(ref, {}).get('estado'), '')
    poner(catalogo, 'voces', tabla(['`voz`', 'Idioma', 'Quién'], [[f'`{k}`', IDIOMAS[v['idioma']], v['nombre'].split(',')[0]] for k, v in c.VOCES.items()]))
    poner(catalogo, 'grabaciones', tabla(['`origen`', 'Qué es', 'Categoría', 'Dura', 'La reconoce el etiquetador'], [
        [f'`{k}`', d['nombre'], d['categoria'], f'{ms.get(f"grabacion:{k}", 0) / 1000:.1f} s'.replace('.', ','), dice(f'grabacion:{k}')] for k, d in c.GRABACIONES.items()]))
    poner(catalogo, 'instrumentos', tabla(['`instrumento`', 'Qué es', 'Familia', 'Notas', 'Se reconoce'], [
        [f'`{k}`', d['nombre'], d['familia'], f'{d["registro"][0]} a {d["registro"][1]}', conocido.get(k, '')] for k, d in c.INSTRUMENTOS.items() if d.get('notas')]))
    poner(catalogo, 'golpes', tabla(['`con`', 'Qué es', 'Familia', 'Se reconoce'], [
        [f'`{k}`', d['nombre'], d['familia'], conocido.get(k, '')] for k, d in c.INSTRUMENTOS.items() if not d.get('notas')]))
    enlace = lambda t: t.replace('|', '/')
    poner(creditos, 'grabaciones', tabla(['Sonido', 'Original', 'Autor', 'Licencia'], [
        [d['nombre'], f'[{enlace(d["titulo"])}]({d["enlace"]})', enlace(d['autor']), f'[{d["licencia"]}]({LICENCIAS[d["licencia"]]})' if d['licencia'] in LICENCIAS else d['licencia']]
        for d in c.GRABACIONES.values()]))
    print(f'{biblioteca()} sonidos en la biblioteca')


if __name__ == '__main__':
    try:
        sys.exit(main())
    except c.Mal as e:
        sys.exit(f'MAL: {e}')

#!/usr/bin/env python3
"""Construye los sonidos de las preguntas (docs/SONIDO.md §2). Recetas: tools/sounds/CATALOGO.md.

  python tools/sounds/build.py                    lo que falte de todos los planetas y de la biblioteca
  python tools/sounds/build.py ingles lengua      lo que falte de esos planetas (se puede lanzar uno por planeta a la vez)
  python tools/sounds/build.py --ref voz-en:cat   solo esa referencia, aunque ya esté hecha
  python tools/sounds/build.py --rehacer ingles   todo ese planeta otra vez
  python tools/sounds/build.py --sin-usar         borra lo que ya no usa ninguna pregunta ni la biblioteca
  python tools/sounds/build.py --fonemas emma cat   cómo va a pronunciar esa voz ese texto

Es determinista e incremental: el nombre del fichero sale de la receta, así que lo ya hecho no se vuelve a hacer.
Lo normal es usar comprobar.py, que construye y además comprueba."""
import argparse
import base64
import json
import os
import re
import sys

import numpy as np

import comun as c
from comun import Mal, SR, SR_VOZ

# ---------- Voz ----------
_kokoro = None


def kokoro():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        modelo = c.ORIGEN / 'voz' / 'kokoro-tiempos.onnx'
        if not modelo.exists():
            raise Mal('faltan los modelos: python tools/sounds/descargar.py')
        _kokoro = Kokoro(str(modelo), str(c.ORIGEN / 'voz' / 'voices.bin'))
    return _kokoro


def decir(quien, texto, fonemas=None, velocidad=None):
    """Lo que dice una voz, cortado justo donde empieza y acaba: a las frases muy cortas el modelo les pega ruidos en los
    lados, que se oyen como una «a» delante o una «s» detrás."""
    if quien not in c.VOCES:
        raise Mal(f'no existe la voz «{quien}»: están en CATALOGO.md')
    v = c.VOCES[quien]
    dicho = (fonemas or texto or '').strip()
    if not dicho:
        raise Mal('falta "texto" (o "fonemas")')
    if dicho[-1] not in '.!?':
        dicho += '.'
    if not fonemas:
        dicho = ' '.join(kokoro().tokenizer.phonemize(dicho, v['lang']).split())
        if v['idioma'] == 'es':
            dicho = dicho.replace('ʎ', 'ʝ')    # «lluvia» como la dice casi todo el mundo
    x, _, tiempos = kokoro().create_timed(dicho, voice=v['kokoro'], speed=velocidad or v.get('velocidad', 0.9), is_phonemes=True, trim=False,
                                          sentence_pause=0.35, clause_pause=0.15)
    suenan = [t for t in tiempos if t.phoneme not in '.,;:!?—…" ']
    # se empieza a oír una décima antes de lo que dice el modelo; el ruido va justo delante
    x = np.asarray(x, np.float32)[max(0, int((suenan[0].start - 0.1) * SR_VOZ)):int((suenan[-1].end + 0.05) * SR_VOZ)]
    x = c.fundir(c.sin_silencio(x, SR_VOZ, -40, 0, 0.05), SR_VOZ, 0.008, 0.03)
    aire = np.zeros(int(0.06 * SR_VOZ), np.float32)
    return np.concatenate([aire, x, aire])


def voz(receta):
    """Una frase o palabra, o un diálogo entre dos voces."""
    turnos = receta.get('dialogo') or [[receta.get('voz'), receta.get('texto')]]
    trozos = []
    for quien, texto in turnos:
        x = decir(quien, texto, receta.get('fonemas') if 'dialogo' not in receta else None, receta.get('velocidad'))
        if trozos:
            trozos.append(np.zeros(int(receta.get('pausa', 0.35) * SR_VOZ), np.float32))
        trozos.append(x)
    return np.concatenate(trozos), SR_VOZ


# ---------- Música ----------
SEMITONO = {'do': 0, 're': 2, 'mi': 4, 'fa': 5, 'sol': 7, 'la': 9, 'si': 11}
NOTA = re.compile(r'^(do|re|mi|fa|sol|la|si)(#|b)?(\d)$')
INGLESA = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
FUERZA = {'p': 0.25, 'm': 0.6, 'f': 1.0}
COLA = 0.25            # lo que sigue sonando una nota al soltarla


def midi(nota):
    """'do4' (el do central) → 60"""
    m = NOTA.match(nota)
    if not m:
        raise Mal(f'nota «{nota}»: se escribe como do4, fa#4 o sib3 (do4 es el do central)')
    return 12 * (int(m[3]) + 1) + SEMITONO[m[1]] + {'#': 1, 'b': -1, None: 0}[m[2]]


def leer_notas(texto, tempo):
    """'mi4:1 fa#4:0.5 -:1 do4+mi4:2' → [(segundo en que empieza, lo que dura, [notas], fuerza)], total. p, m y f cambian la fuerza."""
    t, salida, fuerza, pulso = 0.0, [], FUERZA['f'], 60 / tempo
    for trozo in texto.split():
        if trozo in FUERZA:
            fuerza = FUERZA[trozo]
            continue
        if trozo == '|':
            continue
        alturas, _, dura = trozo.partition(':')
        try:
            dura = float(dura or 1) * pulso
        except ValueError:
            raise Mal(f'«{trozo}»: detrás de los dos puntos va cuántos pulsos dura (1, 0.5, 2…)') from None
        if alturas != '-':
            salida.append((t, dura, [midi(n) for n in alturas.split('+')], fuerza))
        t += dura
    if not salida:
        raise Mal('la música no tiene notas')
    return salida, t


_notas = {}


def muestra(instrumento, nota):
    """Una nota grabada de ese instrumento."""
    dato = c.INSTRUMENTOS.get(instrumento)
    if not dato or not dato.get('notas'):
        raise Mal(f'«{instrumento}» no es un instrumento que toque notas: están en CATALOGO.md')
    if instrumento not in _notas:
        js = (c.ORIGEN / dato['archivo']).read_text(encoding='utf-8')
        _notas[instrumento] = dict(re.findall(r'"([A-G]b?\d)": ?"data:audio/mp3;base64,([^"]+)"', js))
    clave = f'{INGLESA[nota % 12]}{nota // 12 - 1}'
    if (instrumento, nota) not in _notas:
        graves, agudas = (midi(n) for n in dato['registro'])
        if clave not in _notas[instrumento] or not graves <= nota <= agudas:
            raise Mal(f'{dato["nombre"]}: esa nota no está en su registro (de {dato["registro"][0]} a {dato["registro"][1]})')
        _notas[instrumento, nota] = c.cargar(base64.b64decode(_notas[instrumento][clave]))
    return _notas[instrumento, nota]


def musica(receta):
    """Una melodía de un instrumento, o varias partes seguidas de instrumentos distintos."""
    trozos = []
    for parte in receta.get('partes') or [receta]:
        notas, total = leer_notas(parte.get('notas', ''), parte.get('tempo', receta.get('tempo', 100)))
        x = np.zeros(int((total + COLA) * SR) + 1, np.float32)
        for t, dura, alturas, fuerza in notas:
            for altura in alturas:
                s = muestra(parte.get('instrumento'), altura)[:int((dura + COLA) * SR)].copy()
                suelta = min(len(s), int(COLA * SR))
                s[-suelta:] *= np.linspace(1, 0, suelta, dtype=np.float32) ** 2
                i = int(t * SR)
                s = s[:len(x) - i]
                x[i:i + len(s)] += s * fuerza
        if trozos:
            trozos.append(np.zeros(int(receta.get('pausa', 0.3) * SR), np.float32))
        trozos.append(x / (np.abs(x).max() or 1))
    return c.fundir(c.sin_silencio(np.concatenate(trozos), SR, -50, 0.02, 0.05), SR, 0.002, 0.08), SR


# ---------- Ritmo ----------
def golpes_de(receta):
    """→ [(segundo, letra, fuerza)]. `golpes` + `cada`, o `patron` + `paso` (una mayúscula suena más fuerte; un punto es silencio)."""
    if 'patron' in receta:
        paso, t, salida = receta.get('paso', 0.25), 0.0, []
        for letra in receta['patron']:
            if letra in ' |':
                continue
            if letra not in '.-':
                salida.append((t, letra.lower(), 1.0 if letra.isupper() or receta['patron'].islower() else 0.4))
            t += paso
    else:
        salida = [(i * receta.get('cada', 0.6), 'x', 1.0) for i in range(int(receta.get('golpes', 0)))]
    if not salida:
        raise Mal('el ritmo no tiene golpes: "golpes": 5, o "patron": "x.x.xx"')
    return salida


def ritmo(receta):
    con = receta.get('con', 'tambor')
    lista = golpes_de(receta)
    con = con if isinstance(con, dict) else {letra: con for _, letra, _ in lista}
    golpe = {}
    for letra in {letra for _, letra, _ in lista}:
        quien = con.get(letra)
        dato = c.INSTRUMENTOS.get(quien)
        if not dato or dato.get('notas'):
            raise Mal(f'«{quien or letra}» no es un instrumento de golpe: están en CATALOGO.md')
        golpe[letra] = origen(dato, SR)
    cola = max(len(g) for g in golpe.values())
    x = np.zeros(int(lista[-1][0] * SR) + cola + 1, np.float32)
    for t, letra, fuerza in lista:
        g = golpe[letra]
        x[int(t * SR):int(t * SR) + len(g)] += g * fuerza
    return c.fundir(c.sin_silencio(x, SR, -40, 0.02, 0.08), SR, 0.001, 0.08), SR


# ---------- Grabaciones ----------
def origen(dato, sr, receta=None):
    """El trozo bueno de un fichero de origen, con el pico a 1. `grave` quita el zumbido por debajo de esos hercios."""
    ruta = c.ORIGEN / dato['archivo']
    if not ruta.exists():
        raise Mal(f'falta {dato["archivo"]}: python tools/sounds/descargar.py')
    receta = receta or {}
    x = c.cargar(ruta, sr, f'highpass=f={dato["grave"]}' if dato.get('grave') else None)
    desde, hasta = receta.get('desde', dato.get('desde', 0)), receta.get('hasta', dato.get('hasta'))
    x = x[int(desde * sr):int(hasta * sr) if hasta else None]
    x = c.sin_silencio(x, sr, -42, 0.01 if 'golpe' in dato else 0.04, 0.1)
    x /= np.abs(x).max()
    return c.fundir(x, sr, 0.001 if 'golpe' in dato else 0.02, 0.15 if hasta else 0.05)


def grabacion(receta):
    """Una grabación, o varias seguidas."""
    lista = receta.get('origen')
    lista = [lista] if isinstance(lista, str) else lista or []
    trozos = []
    for quien in lista:
        dato = c.GRABACIONES.get(quien)
        if not dato:
            raise Mal(f'no existe la grabación «{quien}»: están en CATALOGO.md')
        x = origen(dato, SR, receta if len(lista) == 1 else None)
        if trozos:
            trozos.append(np.zeros(int(receta.get('pausa', 0.4) * SR), np.float32))
        trozos.append(x if len(lista) == 1 else igualar(x))
    if not trozos:
        raise Mal('falta "origen"')
    return np.concatenate(trozos), SR


def igualar(x):
    """En una serie, que no se oiga una mucho más fuerte que otra."""
    return x * 10 ** (min(0, c.VOLUMEN - c.volumen(x, SR)) / 20)


# ---------- Varias cosas a la vez ----------
def capas(receta):
    """Suma varias recetas de música, ritmo o grabación. Cada una entra en el segundo `desde` y con su `fuerza` (1 si no se pone)."""
    lista = receta.get('capas')
    if not isinstance(lista, list) or len(lista) < 2:
        raise Mal('"capas" es una lista de dos recetas o más')
    trozos = []
    for capa in lista:
        suya = c.sin_capa(capa)
        if suya.get('tipo') not in ('musica', 'ritmo', 'grabacion'):
            raise Mal('una capa es "musica", "ritmo" o "grabacion"')
        x, _ = TIPOS[suya['tipo']](suya)
        trozos.append((int(capa.get('desde', 0) * SR), x / (np.abs(x).max() or 1) * capa.get('fuerza', 1)))
    y = np.zeros(max(i + len(x) for i, x in trozos), np.float32)
    for i, x in trozos:
        y[i:i + len(x)] += x
    return c.fundir(y, SR, 0.002, 0.08), SR


TIPOS = {'voz': voz, 'musica': musica, 'ritmo': ritmo, 'grabacion': grabacion, 'capas': capas}


# ---------- Construir ----------
def construir(receta):
    """Receta → (bytes del MP3, milisegundos)."""
    if receta.get('tipo') not in TIPOS:
        raise Mal(f'"tipo" debe ser {", ".join(TIPOS)}')
    sobran = set(receta) - CLAVES[receta['tipo']] - {'tipo', 'nota'}
    if sobran:
        raise Mal(f'claves desconocidas: {", ".join(sorted(sobran))}')
    x, sr = TIPOS[receta['tipo']](receta)
    mp3 = c.a_mp3(x, sr)
    if len(mp3) > c.PESO_MAX:
        raise Mal(f'pesa {len(mp3) // 1024} KB y el máximo son {c.PESO_MAX // 1024}: acórtalo')
    return mp3, round(max(len(x) / sr, c.SEGUNDOS[0]) * 1000)


CLAVES = {
    'voz': {'voz', 'texto', 'fonemas', 'velocidad', 'dialogo', 'pausa'},
    'musica': {'instrumento', 'notas', 'tempo', 'partes', 'pausa'},
    'ritmo': {'con', 'golpes', 'cada', 'patron', 'paso'},
    'grabacion': {'origen', 'desde', 'hasta', 'pausa'},
    'capas': {'capas'},
}


def hacer(recetas, rehacer=False):
    """Construye lo que falte de `recetas` (ref → receta) y lo apunta en sounds.json. @returns {ref: error}"""
    c.SALIDA.mkdir(parents=True, exist_ok=True)
    catalogo, errores, nuevos = c.leer(c.CATALOGO, {}), {}, {}

    def guardar():
        with c.cerrojo():                      # se relee: otro planeta puede haber añadido los suyos
            hay = c.leer(c.CATALOGO, {})
            hay.update(nuevos)
            c.escribir(c.CATALOGO, '{\n' + ',\n'.join(f'{json.dumps(r)}:{json.dumps(hay[r], separators=(",", ":"))}' for r in sorted(hay)) + '\n}\n')
        nuevos.clear()

    for ref, receta in recetas.items():
        try:
            f = c.nombre(receta)
            fichero = c.SALIDA / f
            if not rehacer and fichero.exists() and catalogo.get(ref, {}).get('f') == f:
                continue
            igual = next((e for e in catalogo.values() if e['f'] == f), None) if fichero.exists() and not rehacer else None
            if igual:                          # otra referencia con la misma receta
                nuevos[ref] = igual
                continue
            mp3, ms = construir(receta)
            prov = fichero.with_name(f'.{f}.{os.getpid()}')
            prov.write_bytes(mp3)
            prov.replace(fichero)
            nuevos[ref] = catalogo[ref] = {'f': f, 'ms': ms}
            print(f'  hecho {ref}: {ms / 1000:.1f} s, {len(mp3) / 1024:.0f} KB', flush=True)
            if len(nuevos) >= 10:
                guardar()
        except Mal as e:
            errores[ref] = str(e)
    if nuevos:
        guardar()
    return errores


def usados():
    """Las referencias que hacen falta: las de las preguntas y las de la biblioteca de los profes."""
    refs = {s['ref'] for s in c.leer(c.BIBLIOTECA, [])}
    for f in c.PREGUNTAS.glob('*.json'):
        refs |= {q['snd'] for q in c.leer(f).get('questions', []) if q.get('snd')}
    return refs


def sin_usar():
    """Borra los ficheros que no usa nadie (y las referencias que ya no tienen receta)."""
    with c.cerrojo():
        recetas, catalogo, quedan = c.todas_las_recetas(), c.leer(c.CATALOGO, {}), usados()
        nuevo = {r: e for r, e in catalogo.items() if r in quedan and r in recetas and c.nombre(recetas[r][1]) == e['f']}
        c.escribir(c.CATALOGO, '{\n' + ',\n'.join(f'{json.dumps(r)}:{json.dumps(nuevo[r], separators=(",", ":"))}' for r in sorted(nuevo)) + '\n}\n')
        buenos, n = {e['f'] for e in nuevo.values()}, 0
        for f in c.SALIDA.glob('*.mp3'):
            if f.name not in buenos:
                f.unlink()
                n += 1
        print(f'borrados {n} ficheros y {len(catalogo) - len(nuevo)} referencias; quedan {len(nuevo)}')
        faltan = sorted(quedan - set(nuevo))
        if faltan:
            print(f'OJO, usadas y sin construir: {", ".join(faltan)}')


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('planetas', nargs='*')
    a.add_argument('--ref', action='append', default=[])
    a.add_argument('--rehacer', action='store_true')
    a.add_argument('--sin-usar', action='store_true')
    a.add_argument('--fonemas', nargs=2, metavar=('VOZ', 'TEXTO'))
    o = a.parse_args()
    if o.fonemas:
        if o.fonemas[0] not in c.VOCES:
            raise Mal(f'no existe la voz «{o.fonemas[0]}»')
        return print(kokoro().tokenizer.phonemize(o.fonemas[1], c.VOCES[o.fonemas[0]]['lang']))
    if o.sin_usar:
        return sin_usar()
    todas = c.todas_las_recetas()
    if o.ref:
        falta = [r for r in o.ref if r not in todas]
        if falta:
            raise Mal(f'sin receta: {", ".join(falta)}')
        recetas = {r: todas[r][1] for r in o.ref}
    else:
        recetas = {r: receta for p in o.planetas or [f.stem for f in sorted(c.RECETAS.glob('*.json'))] for r, receta in c.recetas_de(p).items()}
    errores = hacer(recetas, o.rehacer or bool(o.ref))
    for ref, e in errores.items():
        print(f'MAL {ref}: {e}')
    peso = sum(f.stat().st_size for f in c.SALIDA.glob('*.mp3'))
    print(f'{len(recetas) - len(errores)} de {len(recetas)} construidos; en total hay {peso / 1048576:.1f} MB (máximo 22)')
    return 1 if errores else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Mal as e:
        sys.exit(f'MAL: {e}')

#!/usr/bin/env python3
"""Construye lo que falte y comprueba, sin que nadie lo oiga, que cada sonido es lo que dice su receta.

  python tools/sounds/comprobar.py ingles            lo de ese planeta (lo ya comprobado no se repite)
  python tools/sounds/comprobar.py --ref voz-en:cat  solo esa referencia, otra vez
  python tools/sounds/comprobar.py --dudosos         lista de lo que debería escuchar una persona
  python tools/sounds/comprobar.py --instrumentos    si se reconoce cada instrumento (para el catálogo)

De cada uno dice «bien», «dudoso» (que lo escuche alguien, o cámbialo) o «mal» (hay que cambiarlo), y por qué:
  voz        lo que entienden hasta tres reconocedores en ese idioma, comparado por cómo suena (sus fonemas)
  grabacion  lo que oye un etiquetador de audio, comparado con lo que debería ser
  musica     la altura de cada nota        ritmo   cuántos golpes hay y cuándo
  todos      duración, volumen y peso
Lo que sale se guarda en tools/sounds/comprobado/<planeta>.json."""
import argparse
import re
import sys

import numpy as np

import build
import comun as c
from comun import Mal

COMPROBADO = c.AQUI / 'comprobado'
SR = 16000
PEOR = {'bien': 0, 'dudoso': 1, 'mal': 2}


# ---------- Voz ----------
_oyentes = {}


def oyente(cual, idioma):
    """Reconocedores: Parakeet (entiende los cinco idiomas) y Whisper, pequeño y mediano."""
    import sherpa_onnx as so
    clave = (cual, None if cual == 'parakeet' else idioma)
    if clave not in _oyentes:
        d = c.ORIGEN / 'chk' / cual
        if not d.exists():
            raise Mal('faltan los modelos: python tools/sounds/descargar.py')
        if cual == 'parakeet':
            r = so.OfflineRecognizer.from_transducer(encoder=str(d / 'encoder.int8.onnx'), decoder=str(d / 'decoder.int8.onnx'), joiner=str(d / 'joiner.int8.onnx'),
                                                     tokens=str(d / 'tokens.txt'), model_type='nemo_transducer', num_threads=2)
        else:
            t = cual.split('-')[1]
            r = so.OfflineRecognizer.from_whisper(encoder=str(d / f'{t}-encoder.int8.onnx'), decoder=str(d / f'{t}-decoder.int8.onnx'), tokens=str(d / f'{t}-tokens.txt'),
                                                  language=idioma, num_threads=2)
        _oyentes[clave] = r
    return _oyentes[clave]


def oir(cual, idioma, x):
    r = oyente(cual, idioma)
    s = r.create_stream()
    s.accept_waveform(SR, np.concatenate([np.zeros(SR // 2, np.float32), x, np.zeros(SR // 2, np.float32)]))
    r.decode_stream(s)
    return s.result.text.strip()


def fonemas(texto, lang):
    """Cómo suena, sin acentos, puntos ni espacios: «knee» y «nee», o «13» y «thirteen», dan lo mismo."""
    f = build.kokoro().tokenizer.phonemize(texto, lang) if re.search(r'\w', texto) else ''
    f = re.sub(r'[^\w]|[ˈˌ]' + ('' if lang == 'en-gb' else '|ː'), '', f)
    if lang == 'es':                           # ll como y; b, d y g suenan más suaves entre vocales, pero son las mismas
        f = f.replace('ɟ', '').translate(str.maketrans('ʎjβðɣ', 'ʝʝbdg'))
    return f


def parecido(a, b):
    """1 = iguales; quita según lo que haya que cambiar de una para llegar a la otra."""
    if not a or not b:
        return 0.0
    fila = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        antes, fila[0] = fila[0], i
        for j, y in enumerate(b, 1):
            antes, fila[j] = fila[j], min(fila[j] + 1, fila[j - 1] + 1, antes + (x != y))
    return max(0.0, 1 - fila[-1] / max(len(a), len(b)))


def comprobar_voz(receta, x):
    turnos = receta.get('dialogo') or [[receta['voz'], receta.get('texto', '')]]
    v, texto = c.VOCES[turnos[0][0]], ' '.join(t for _, t in turnos)
    if not texto:
        return 'dudoso', 'con "fonemas", pon también "texto" (cómo se escribe) para poder comprobarlo'
    bueno, entendido = fonemas(texto, v['lang']), []
    corto = len(bueno) < 15
    for cual in ('whisper-base', 'parakeet', 'whisper-small'):
        dice = oir(cual, v['idioma'], x)
        entendido.append((parecido(bueno, fonemas(dice, v['lang'])), dice))
        if entendido[-1][0] >= (1 if corto else 0.92):
            return 'bien', f'se entiende «{dice}»'
    p, dice = max(entendido)
    lista = ', '.join(f'«{d}»' for _, d in entendido)
    return ('dudoso' if p >= (0.65 if corto else 0.8) else 'mal'), f'debería decir «{texto}» y se entiende {lista}'


# ---------- Grabaciones ----------
_etiquetador = None


def etiquetas(x):
    """Qué oye el etiquetador: {etiqueta de AudioSet: probabilidad}."""
    global _etiquetador
    if _etiquetador is None:
        import sherpa_onnx as so
        d = c.ORIGEN / 'chk' / 'etiquetador'
        _etiquetador = so.AudioTagging(so.AudioTaggingConfig(
            model=so.AudioTaggingModelConfig(zipformer=so.OfflineZipformerAudioTaggingModelConfig(model=str(d / 'model.int8.onnx')), num_threads=2),
            labels=str(d / 'class_labels_indices.csv'), top_k=12))
    x = x / (np.abs(x).max() + 1e-9) * 0.6
    # Es muy caprichoso: una décima más o menos de silencio alrededor le cambia la respuesta. Se le pregunta de cuatro maneras.
    oye = {}
    for antes, despues in ((4000, 4000), (0, 0), (1600, 8000), (8000, 1600)):
        s = _etiquetador.create_stream()
        s.accept_waveform(SR, np.pad(x, (antes, despues)))
        for e in _etiquetador.compute(s):
            oye[e.name] = max(oye.get(e.name, 0), e.prob)
    return dict(sorted(oye.items(), key=lambda e: -e[1]))


def comprobar_grabacion(receta, x):
    """Una serie se comprueba grabación a grabación (todas juntas, el etiquetador se queda solo con una) y manda la peor."""
    origen = [receta['origen']] if isinstance(receta['origen'], str) else receta['origen']
    peor, dice = 1.0, []
    for o in dict.fromkeys(origen):
        oye = etiquetas(x if len(origen) == 1 else c.cargar(c.a_mp3(build.origen(c.GRABACIONES[o], c.SR), c.SR), SR))
        peor = min(peor, max(oye.get(e, 0) for e in c.GRABACIONES[o]['etiquetas']))
        dice.append(', '.join(f'{e} {q:.2f}' for e, q in list(oye.items())[:3]))
    return ('bien' if peor >= 0.45 else 'dudoso' if peor >= 0.15 else 'mal'), 'se oye ' + ' | '.join(dice)


# ---------- Música y ritmo ----------
def altura(x, sr, esperada):
    """La nota (en semitonos) que mejor explica el trozo: la que junta más energía en sus armónicos."""
    x = x * np.hanning(len(x))
    n = max(1 << 16, len(x))
    e = np.abs(np.fft.rfft(x, n)) ** 0.5
    def suma(nota):
        f0 = 440 * 2 ** ((nota - 69) / 12)
        total = 0
        for k in range(1, 7):
            i = f0 * k * n / sr
            if i * 1.02 < len(e):
                total += e[int(i * 0.985):int(i * 1.015) + 2].max() * 0.85 ** (k - 1)
        return total
    return max(range(esperada - 6, esperada + 7), key=suma)


def comprobar_musica(receta, x44):
    sr, t0, bien, total, mal, notas = c.SR, 0.0, 0, 0, [], []
    for p in receta.get('partes') or [receta]:             # todas las notas, cada parte a partir de donde acaba la anterior
        suyas, dura = build.leer_notas(p['notas'], p.get('tempo', receta.get('tempo', 100)))
        notas += [(t0 + t, *resto) for t, *resto in suyas]
        t0 += dura + build.COLA + receta.get('pausa', 0.3)
    primera = notas[0][0]
    for t, dura, alturas, _ in notas:
        if len(alturas) > 1:
            continue
        ini = int((t - primera + 0.05) * sr)
        z = x44[ini:ini + int(max(0.12, min(dura, 0.6) * 0.8) * sr)]
        if len(z) < 2000:
            continue
        total += 1
        oida = altura(z, sr, alturas[0])
        bien += oida == alturas[0]
        if oida != alturas[0]:
            mal.append(f'{len(mal) + bien}.ª')
    if not total:
        return 'bien', 'acordes: las notas salen de la receta'
    p = bien / total
    return ('bien' if p >= 0.8 else 'dudoso'), f'{bien} de {total} notas en su sitio' + (f' (dudosas: {", ".join(mal)})' if mal else '')


def comprobar_ritmo(receta, x44):
    golpes = sorted({round(t, 3) for t, _, _ in build.golpes_de(receta)})
    e = c.envolvente(x44, c.SR, 20)
    e = np.concatenate([[0, 0], e])
    sube = e[2:] - np.minimum(e[1:-1], e[:-2])
    junto = max(3, int(min(np.diff(golpes), default=1) * 0.6 / 0.02))
    oidos = []
    for i in np.argsort(-sube):
        if sube[i] < e.max() * 0.18:
            break
        if all(abs(i - j) >= junto for j in oidos):
            oidos.append(i)
    oidos = sorted(i * 0.02 for i in oidos)
    if any(c.INSTRUMENTOS[i].get('hasta', 0) >= 3 for i in c.instrumentos_ritmo(receta)) and oidos:
        # El metal sigue vibrando y parece que hay más golpes, o a destiempo: basta con que los de la receta estén en su sitio.
        cerca = [round((oidos[0] + g - golpes[0]) / 0.02) for g in golpes]
        oidos = [oidos[0] + g - golpes[0] for g, i in zip(golpes, cerca) if sube[max(0, i - 3):i + 4].max(initial=0) >= e.max() * 0.1]
    if len(oidos) != len(golpes):
        return 'dudoso', f'la receta tiene {len(golpes)} golpes y se distinguen {len(oidos)}'
    desvio = max(abs((o - oidos[0]) - (g - golpes[0])) for o, g in zip(oidos, golpes))
    return ('bien', f'{len(golpes)} golpes, a su tiempo') if desvio < 0.08 else ('dudoso', f'algún golpe suena {desvio:.2f} s antes o después')


def comprobar_capas(receta):
    """Cada capa, por separado: todas a la vez no se pueden medir nota a nota. Manda la peor."""
    sale = []
    for capa in receta['capas']:
        suya = c.sin_capa(capa)
        x = c.cargar(build.construir(suya)[0], SR if suya['tipo'] == 'grabacion' else c.SR)
        sale.append({'musica': comprobar_musica, 'ritmo': comprobar_ritmo, 'grabacion': comprobar_grabacion}[suya['tipo']](suya, x))
    return max((e for e, _ in sale), key=PEOR.get), ' / '.join(n for _, n in sale)


# ---------- Todo ----------
def comprobar(receta, fichero):
    datos = fichero.read_bytes()
    x44 = c.cargar(datos)
    seg, lufs = len(x44) / c.SR, c.volumen(x44, c.SR)
    estado, nota = 'bien', []
    def peor(e, n):
        nonlocal estado
        estado = max(estado, e, key=PEOR.get)
        nota.append(n)
    if not c.SEGUNDOS[0] - 0.02 <= seg <= c.SEGUNDOS[1] + 0.1:
        peor('mal', f'dura {seg:.1f} s')
    if len(datos) > c.PESO_MAX:
        peor('mal', f'pesa {len(datos) // 1024} KB')
    if lufs > c.VOLUMEN + 3 or (lufs < c.VOLUMEN - 3 and np.abs(x44).max() < 0.6):   # flojo y sin llegar arriba
        peor('dudoso', f'volumen {lufs:.0f} (los demás, {c.VOLUMEN:.0f})')
    tipo = receta['tipo']
    if tipo in ('voz', 'grabacion'):
        x = c.cargar(datos, SR)
        peor(*(comprobar_voz if tipo == 'voz' else comprobar_grabacion)(receta, x))
    elif tipo == 'capas':
        peor(*comprobar_capas(receta))
    else:
        peor(*(comprobar_musica if tipo == 'musica' else comprobar_ritmo)(receta, x44))
    return estado, '; '.join(nota)


def dudosos():
    catalogo = c.leer(c.CATALOGO, {})
    n = 0
    for f in sorted(COMPROBADO.glob('*.json')):
        for ref, r in c.leer(f).items():
            if isinstance(r, dict) and r['estado'] != 'bien' and catalogo.get(ref, {}).get('f') == r['f']:
                n += 1
                print(f'{r["estado"]:7} {ref:32} public/snd/q/{r["f"]}  {r["nota"]}')
    print(f'{n} por escuchar')


def instrumentos():
    """¿Se reconoce cada instrumento? Lo que dice el etiquetador de su muestra de la biblioteca; sale en CATALOGO.md."""
    catalogo, sale = c.leer(c.CATALOGO, {}), {}
    for k, d in c.INSTRUMENTOS.items():
        oye = etiquetas(c.cargar(c.SALIDA / catalogo[f'instrumento:{k}']['f'], SR))
        p = max(oye.get(e, 0) for e in d['etiquetas'])
        sale[k] = 'sí' if p >= 0.4 else 'regular' if p >= 0.15 else 'no'
        print(f'{sale[k]:8}{k:20}{p:.2f}  ' + ', '.join(f'{e} {q:.2f}' for e, q in list(oye.items())[:4]), flush=True)
    c.escribir(COMPROBADO / 'instrumentos.json', sale)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('planetas', nargs='*')
    a.add_argument('--ref', action='append', default=[])
    a.add_argument('--dudosos', action='store_true')
    a.add_argument('--instrumentos', action='store_true')
    o = a.parse_args()
    if o.instrumentos:
        return instrumentos()
    if o.dudosos:
        return dudosos()
    todas = c.todas_las_recetas()
    if o.ref:
        falta = [r for r in o.ref if r not in todas]
        if falta:
            raise Mal(f'sin receta: {", ".join(falta)}')
        grupos = {}
        for r in o.ref:
            grupos.setdefault(todas[r][0], {})[r] = todas[r][1]
    else:
        grupos = {p: c.recetas_de(p) for p in o.planetas or [f.stem for f in sorted(c.RECETAS.glob('*.json'))]}
    cuenta = {'bien': 0, 'dudoso': 0, 'mal': 0}
    for planeta, recetas in grupos.items():
        print(f'== {planeta}: {len(recetas)} sonidos', flush=True)
        errores = build.hacer(recetas)
        fichero = COMPROBADO / f'{planeta}.json'
        hechos, catalogo = c.leer(fichero, {}), c.leer(c.CATALOGO, {})
        for i, (ref, receta) in enumerate(recetas.items(), 1):
            if ref in errores:
                cuenta['mal'] += 1
                print(f'mal     {ref}: {errores[ref]}', flush=True)
                continue
            f = catalogo[ref]['f']
            if o.ref or hechos.get(ref, {}).get('f') != f:
                estado, nota = comprobar(receta, c.SALIDA / f)
                hechos[ref] = {'f': f, 'estado': estado, 'nota': nota}
            r = hechos[ref]
            cuenta[r['estado']] += 1
            if r['estado'] != 'bien' or o.ref:
                print(f'{r["estado"]:7} {ref}: {r["nota"]}', flush=True)
            if i % 10 == 0:
                c.escribir(fichero, hechos)
        c.escribir(fichero, {r: hechos[r] for r in (hechos if o.ref else recetas) if r in hechos})
    print(f'{cuenta["bien"]} bien, {cuenta["dudoso"]} dudosos, {cuenta["mal"]} mal')
    return 1 if cuenta['mal'] else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Mal as e:
        sys.exit(f'MAL: {e}')

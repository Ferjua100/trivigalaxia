#!/usr/bin/env python3
"""Baja lo que hace falta para construir los sonidos y no está en el repositorio: modelos de voz y de comprobar, instrumentos
y grabaciones. Todo va a tools/sounds/.origen (o a donde diga SONIDOS_ORIGEN), con su huella comprobada. Lo que ya está no se repite.

  python tools/sounds/descargar.py                todo (unos 1,6 GB)
  python tools/sounds/descargar.py --sin-modelos  solo instrumentos y grabaciones (unos 200 MB)"""
import argparse
import concurrent.futures
import hashlib
import shutil
import sys
import tarfile
import urllib.request

import comun as c

KOKORO = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
SHERPA = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/'
VOZ = [
    ('voz/kokoro.onnx', KOKORO + 'kokoro-v1.0.int8.onnx', '6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb'),
    ('voz/voices.bin', KOKORO + 'voices-v1.0.bin', 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'),
]
# carpeta → paquete, huella y los ficheros que se sacan de él (nada más)
COMPROBAR = {
    'whisper-base': (SHERPA + 'asr-models/sherpa-onnx-whisper-base.tar.bz2', '911b2083efd7c0dca2ac3b358b75222660dc09fb716d64fbfc417ba6c99ff3de',
                     ['base-encoder.int8.onnx', 'base-decoder.int8.onnx', 'base-tokens.txt']),
    'whisper-small': (SHERPA + 'asr-models/sherpa-onnx-whisper-small.tar.bz2', '486a46afbb7ba798507190ffe02fea2dd726049af212e774537efac6afb210a6',
                      ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']),
    'parakeet': (SHERPA + 'asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2', 'a2bc508667e1016024d4a335627c1f3d866a0b9e70a2279fed299b18e756e3d1',
                 ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt']),
    'etiquetador': (SHERPA + 'audio-tagging-models/sherpa-onnx-zipformer-small-audio-tagging-2024-04-15.tar.bz2', '07e2fafcdcbc461f2816188d9b0bbafced12584030cf67d5652e549ef256a2c6',
                    ['model.int8.onnx', 'class_labels_indices.csv']),
}


def huella(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        while trozo := f.read(1 << 20):
            h.update(trozo)
    return h.hexdigest()


def bajar(ruta, url, sha):
    """Baja un fichero si no está y comprueba que es exactamente el que se eligió."""
    destino = c.ORIGEN / ruta
    if destino.exists():
        return
    destino.parent.mkdir(parents=True, exist_ok=True)
    prov = destino.with_name(destino.name + '.baja')
    with urllib.request.urlopen(url, timeout=120) as r, open(prov, 'wb') as f:
        shutil.copyfileobj(r, f)
    if huella(prov) != sha:
        prov.unlink()
        raise c.Mal(f'{ruta}: lo que se ha bajado no es lo que se esperaba ({url})')
    prov.replace(destino)
    print(f'  {ruta}', flush=True)


def con_tiempos():
    """El modelo de voz sabe cuánto dura cada fonema, pero no lo dice: se le añade esa salida para cortar bien las palabras."""
    destino = c.ORIGEN / 'voz' / 'kokoro-tiempos.onnx'
    if destino.exists():
        return
    import onnx
    m = onnx.load(str(c.ORIGEN / 'voz' / 'kokoro.onnx'))
    m.graph.node.append(onnx.helper.make_node('Identity', ['/encoder/Cast_output_0'], ['duration'], name='duration'))
    m.graph.output.append(onnx.helper.make_tensor_value_info('duration', onnx.TensorProto.INT64, None))
    onnx.save(m, str(destino))


def paquete(carpeta, url, sha, ficheros):
    destino = c.ORIGEN / 'chk' / carpeta
    if all((destino / f).exists() for f in ficheros):
        return
    bajar(f'chk/{carpeta}.tar.bz2', url, sha)
    destino.mkdir(parents=True, exist_ok=True)
    with tarfile.open(c.ORIGEN / 'chk' / f'{carpeta}.tar.bz2') as t:
        for m in t:
            nombre = m.name.rsplit('/', 1)[-1]
            if m.isfile() and nombre in ficheros and 'test_wavs' not in m.name:
                with t.extractfile(m) as de, open(destino / nombre, 'wb') as a:
                    shutil.copyfileobj(de, a)
    (c.ORIGEN / 'chk' / f'{carpeta}.tar.bz2').unlink()


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--sin-modelos', action='store_true')
    o = a.parse_args()
    if not shutil.which('ffmpeg'):
        raise c.Mal('hace falta ffmpeg')
    tareas = [(d['archivo'], d['url'], d['sha256']) for d in [*c.GRABACIONES.values(), *c.INSTRUMENTOS.values()]]
    if not o.sin_modelos:
        tareas += VOZ
    with concurrent.futures.ThreadPoolExecutor(6) as p:
        for f in [p.submit(bajar, *t) for t in tareas]:
            f.result()
    if not o.sin_modelos:
        con_tiempos()
        for carpeta, (url, sha, ficheros) in COMPROBAR.items():
            paquete(carpeta, url, sha, ficheros)
    print('listo')


if __name__ == '__main__':
    try:
        sys.exit(main())
    except c.Mal as e:
        sys.exit(f'MAL: {e}')

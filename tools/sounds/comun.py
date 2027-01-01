"""Lo que comparten build.py, comprobar.py y descargar.py: rutas, datos, recetas y tratamiento del audio."""
import contextlib
import fcntl
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
RECETAS = AQUI / 'recetas'
SALIDA = RAIZ / 'public' / 'snd' / 'q'
CATALOGO = RAIZ / 'content' / 'sounds.json'
BIBLIOTECA = RAIZ / 'content' / 'biblioteca-sonidos.json'
PREGUNTAS = RAIZ / 'content' / 'sound-questions'
# Modelos y grabaciones de origen: no van al repositorio (los baja descargar.py).
ORIGEN = Path(os.environ.get('SONIDOS_ORIGEN') or AQUI / '.origen')

VERSION = 1            # si cambia cómo se construyen, se suma uno y se rehacen todos
SEGUNDOS = (0.4, 9.0)
PESO_MAX = 60 * 1024
VOLUMEN = -18.0        # LUFS: todos los sonidos se oyen igual de fuertes
PICO = -1.5            # dBTP
APLASTAR = 5           # dB
SR = 44100
SR_VOZ = 24000


class Mal(Exception):
    """Una receta que no se puede construir: el mensaje dice qué hay que cambiar."""


def leer(ruta, si_falta=None):
    ruta = Path(ruta)
    if not ruta.exists() and si_falta is not None:
        return si_falta
    try:
        return json.loads(ruta.read_text(encoding='utf-8'))
    except json.JSONDecodeError as e:
        raise Mal(f'{ruta.name}: el JSON no es válido ({e})') from e


def escribir(ruta, datos):
    """Escribe de una vez: quien lea a la vez ve el fichero de antes o el nuevo, nunca uno a medias."""
    ruta = Path(ruta)
    ruta.parent.mkdir(parents=True, exist_ok=True)
    prov = ruta.with_name(f'.{ruta.name}.{os.getpid()}')
    prov.write_text(datos if isinstance(datos, str) else json.dumps(datos, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    prov.replace(ruta)


@contextlib.contextmanager
def cerrojo():
    """Uno cada vez para tocar sounds.json y public/snd/q: puede haber varios planetas construyéndose."""
    ORIGEN.mkdir(parents=True, exist_ok=True)
    with open(ORIGEN / 'cerrojo', 'w', encoding='utf-8') as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        yield


VOCES = leer(AQUI / 'datos' / 'voces.json', {})
INSTRUMENTOS = leer(AQUI / 'datos' / 'instrumentos.json', {})
GRABACIONES = leer(AQUI / 'datos' / 'grabaciones.json', {})

# ---------- Recetas ----------
REF = re.compile(r'^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$')


def recetas_de(planeta):
    ruta = RECETAS / f'{planeta}.json'
    if not ruta.exists():
        raise Mal(f'no existe tools/sounds/recetas/{planeta}.json')
    datos = leer(ruta)
    for ref in datos:
        if not REF.match(ref):
            raise Mal(f'{planeta}: la referencia «{ref}» debe ser como «voz-en:umbrella» (minúsculas sin tildes, números y guiones)')
    return datos


def todas_las_recetas():
    """ref → (planeta, receta). La misma referencia no puede sonar distinto en dos planetas."""
    todas = {}
    for f in sorted(RECETAS.glob('*.json')):
        for ref, receta in recetas_de(f.stem).items():
            otra = todas.get(ref)
            if otra and otra[1] != receta:
                raise Mal(f'«{ref}» está en {otra[0]}.json y en {f.stem}.json con recetas distintas: cámbiale el nombre a una')
            todas.setdefault(ref, (f.stem, receta))
    return todas


def sin_capa(capa):
    """La receta de una capa, sin lo que solo dice cuándo entra y con qué fuerza."""
    return {k: v for k, v in capa.items() if k not in ('desde', 'fuerza')}


def fuentes_de(receta):
    """De qué originales sale: si cambia uno, el sonido es otro."""
    if receta.get('tipo') == 'capas':
        return [f for capa in receta['capas'] for f in fuentes_de(sin_capa(capa))]
    if receta.get('tipo') == 'ritmo':
        return [INSTRUMENTOS.get(i, {}) for i in instrumentos_ritmo(receta)]
    if receta.get('tipo') == 'musica':
        return [INSTRUMENTOS.get(p.get('instrumento'), {}) for p in receta.get('partes') or [receta]]
    origen = receta.get('origen') if receta.get('tipo') == 'grabacion' else None
    return [GRABACIONES.get(o, {}) for o in ([origen] if isinstance(origen, str) else origen or [])]


def nombre(receta):
    """Nombre del fichero: sale de la receta (y de sus grabaciones), así que se sabe sin construirlo si ya está hecho."""
    firma = [VERSION, receta, [[f.get('sha256'), f.get('desde'), f.get('hasta'), f.get('grave')] for f in fuentes_de(receta)]]
    return hashlib.sha256(json.dumps(firma, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:20] + '.mp3'


def instrumentos_ritmo(receta):
    con = receta.get('con', 'tambor')
    return sorted(set(con.values())) if isinstance(con, dict) else [con]


# ---------- Audio ----------
def ffmpeg(args, entrada=None):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin' if entrada is None else '-y', *args], input=entrada, capture_output=True, check=False)
    if p.returncode:
        raise Mal('ffmpeg: ' + (p.stderr.decode(errors='replace').strip().splitlines() or ['error'])[-1])
    return p


def cargar(fichero, sr=SR, filtros=None):
    """Cualquier fichero (o los bytes de uno) → mono en coma flotante."""
    if not isinstance(fichero, bytes):
        fichero = Path(fichero).read_bytes()
    af = ['-af', filtros] if filtros else []
    p = ffmpeg(['-v', 'error', '-i', '-', *af, '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], fichero)
    return np.frombuffer(p.stdout, np.float32).copy()


def bytes_f32(x):
    return x.astype(np.float32).tobytes()


def volumen(x, sr):
    """Volumen percibido (LUFS). El silencio añadido no cuenta: solo evita que los muy cortos se queden sin medir."""
    x = np.concatenate([np.zeros(sr // 2, np.float32), x, np.zeros(sr // 2, np.float32)])
    p = ffmpeg(['-f', 'f32le', '-ac', '1', '-ar', str(sr), '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], bytes_f32(x))
    v = re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', p.stderr.decode())
    return float(v[-1]) if v and v[-1] != '-inf' else -70.0


def envolvente(x, sr, ms=10):
    n = max(1, int(sr * ms / 1000))
    m = np.pad(x, (0, -len(x) % n)).reshape(-1, n)
    return np.sqrt((m ** 2).mean(1))


def sin_silencio(x, sr, umbral=-45, antes=0.06, despues=0.12):
    """Quita el silencio de los lados: lo que está `umbral` dB por debajo de lo más fuerte."""
    e = envolvente(x, sr)
    if not len(e) or e.max() <= 1e-5:
        raise Mal('no suena nada')
    hay = np.nonzero(e > e.max() * 10 ** (umbral / 20))[0]
    ini, fin = hay[0] * sr // 100 - int(antes * sr), (hay[-1] + 1) * sr // 100 + int(despues * sr)
    return x[max(0, ini):fin].copy()


def fundir(x, sr, entra=0.005, sale=0.03):
    a, b = min(len(x), int(entra * sr)), min(len(x), int(sale * sr))
    if a:
        x[:a] *= np.linspace(0, 1, a, dtype=np.float32)
    if b:
        x[-b:] *= np.linspace(1, 0, b, dtype=np.float32) ** 2
    return x


def a_mp3(x, sr):
    """Iguala el volumen y pasa a MP3 mono sin metadatos."""
    seg = len(x) / sr
    if seg < SEGUNDOS[0]:                      # muy corto: silencio detrás, que no se nota
        x = np.concatenate([x, np.zeros(int(SEGUNDOS[0] * sr) + sr // 50 - len(x), np.float32)])
        seg = len(x) / sr
    if seg > SEGUNDOS[1]:
        raise Mal(f'dura {seg:.1f} s y el máximo son {SEGUNDOS[1]:.0f}: acórtalo')
    pico = float(np.abs(x).max()) or 1.0
    x = x / pico * 0.5
    kbps = 48 if sr <= SR_VOZ or seg > 7.2 else 64
    tope = 10 ** (PICO / 20)
    # Los sonidos de golpes sueltos (un reloj, un martillo) quedan más flojos: subirlos del todo aplastaría los golpes y
    # sacaría el ruido de fondo. El limitador les quita, como mucho, APLASTAR.
    ganancia = min(VOLUMEN - volumen(x, sr), 6 + PICO + APLASTAR)
    for _ in range(3):
        af = f'volume={ganancia:.3f}dB,alimiter=limit={tope:.4f}:attack=1:release=40:level=false:latency=true'
        y = cargar_crudo(x, sr, af)
        falta = VOLUMEN - volumen(y, sr)
        mas = min(falta, 6 + PICO + APLASTAR - ganancia)
        if abs(mas) < 0.3:
            break
        ganancia += mas
    p = ffmpeg(['-v', 'error', '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact',
                '-flags:a', '+bitexact', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], bytes_f32(y))
    return p.stdout


def cargar_crudo(x, sr, af):
    p = ffmpeg(['-v', 'error', '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-i', '-', '-af', af, '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], bytes_f32(x))
    return np.frombuffer(p.stdout, np.float32).copy()

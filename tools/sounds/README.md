# Sonidos de las preguntas

Construye los MP3 de `public/snd/q/` y `content/sounds.json` (`docs/SONIDO.md` §2). Para jugar no hace falta nada de esto: los sonidos ya hechos van en el repositorio.
Para escribir preguntas, lo que hay que leer es `CATALOGO.md`.

## La primera vez

Hacen falta Python 3.10 o más nuevo, `ffmpeg` y unos 3 GB libres.

```bash
python3 -m venv tools/sounds/.origen/venv
PY=tools/sounds/.origen/venv/bin/python
$PY -m pip install -r tools/sounds/requisitos.txt
$PY tools/sounds/descargar.py                 # modelos, instrumentos y grabaciones, a tools/sounds/.origen (no va al repositorio)
```

Cada descarga se compara con su huella: si el original ha cambiado, se para. `SONIDOS_ORIGEN=/otra/carpeta` cambia dónde se guarda.

## Cada vez

```bash
$PY tools/sounds/comprobar.py ingles          # construye lo que falte de ese planeta y lo comprueba
$PY tools/sounds/comprobar.py --dudosos       # lo que debería oír una persona
$PY tools/sounds/build.py                     # solo construye lo que falte de todos
$PY tools/sounds/build.py --sin-usar          # borra lo que ya no usa nadie
$PY tools/sounds/documentar.py                # tras tocar datos/: tablas de CATALOGO.md, docs/CREDITOS.md y la biblioteca del profe
```

## Qué es cada cosa

| | |
| --- | --- |
| `recetas/<planeta>.json` | cómo se hace cada sonido. `biblioteca.json`: los que puede elegir un profe |
| `datos/` | voces, instrumentos y grabaciones: de dónde sale cada uno, autor, licencia y huella |
| `comprobado/` | el resultado de la última comprobación de cada sonido |
| `comun.py`, `build.py`, `comprobar.py`, `descargar.py`, `documentar.py` | las herramientas |

## Añadir una grabación

1. **La licencia primero**, la de ese fichero y no la del conjunto: CC0, dominio público, CC BY o CC BY-SA. Nada «no comercial», ni GPL, ni «no lo sé».
2. Apúntala en `datos/grabaciones.json` (con autor, enlace, licencia y `sha256`) y ponle receta en `recetas/biblioteca.json`.
3. `descargar.py --sin-modelos`, `comprobar.py --ref grabacion:<nombre>` y `documentar.py`.
4. **Lee el título del original**: el etiquetador también se equivoca (dio por un caballo al trote una cinta de plástico al viento). Tiene que decir lo mismo que el nombre que le pones.
5. Si la licencia pide nombrar al autor, ponlo también en Ayuda (`public/js/views/ayuda.js`).

Si cambias la forma de construir (no una receta), sube `VERSION` en `comun.py`: los navegadores guardan cada fichero para siempre por su nombre.

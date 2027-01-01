# Escribe ../nombres.js con los nombres del catálogo.
import json
c=json.load(open('/tmp/claude-0/s/056496056383/scratchpad/planeta/plan/catalogo.json')); L=[f"'{q['id']}': '"+q['nombre'].replace("'","\\'")+"'" for k in ('decoraciones','mascotas','casas') for q in c[k]]
o="// Nombres de las piezas, tal como están en el catálogo (plan/catalogo.json). Los escribe herramientas/nombres.py.\nexport const NOMBRES = {\n"; fila='  '
for x in L:
    if len(fila)+len(x)>150: o+=fila.rstrip()+'\n'; fila='  '
    fila+=x+', '
open('../nombres.js','w').write(o+fila.rstrip()+'\n};\n')

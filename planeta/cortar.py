# Corta una hoja con fondo transparente en piezas: bandas de filas vacías y, dentro, huecos de columnas.
import sys, os, json
import numpy as np
from PIL import Image
G='/tmp/claude-0/s/056496056383/scratchpad/planeta/gen/'; O='/tmp/claude-0/s/056496056383/scratchpad/planeta/sprites/'
def tramos(v, minimo, hueco):
    out=[]; ini=None; vac=0
    for i,x in enumerate(v):
        if x:
            if ini is None: ini=i
            vac=0; fin=i
        elif ini is not None:
            vac+=1
            if vac>=hueco:
                if fin-ini>=minimo: out.append((ini,fin+1))
                ini=None
    if ini is not None and fin-ini>=minimo: out.append((ini,fin+1))
    return out
def hoja(nombre, nombres, filas, umbral=24, hueco=6):
    im=Image.open(G+nombre+'.png').convert('RGBA'); a=np.array(im)[:,:,3]>umbral
    fs=tramos(a.sum(1)>2, 60, hueco); k=0; res=[]
    if len(fs)!=filas: print('AVISO',nombre,'filas',len(fs),fs)
    for y0,y1 in fs:
        for x0,x1 in tramos(a[y0:y1].sum(0)>1, 40, hueco):
            sub=a[y0:y1,x0:x1]; ys=np.where(sub.sum(1)>1)[0]
            res.append((x0,y0+ys[0],x1,y0+ys[-1]+1))
    print(nombre,len(res),'piezas de',len(nombres))
    for n,(x0,y0,x1,y1) in zip(nombres,res):
        p=im.crop((max(0,x0-3),max(0,y0-3),min(im.width,x1+3),min(im.height,y1+3))); p.save(O+n+'.png')
    return res
if __name__=='__main__':
    spec=json.load(open(sys.argv[1]))
    for s in spec: hoja(*s)

# Deja las piezas listas para la web: terrenos con la misma geometría (borde del suelo en y=360, fondo en y=505) y todo en webp.
import json, glob, os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
P='/tmp/claude-0/s/056496056383/scratchpad/planeta/'; S=P+'sprites/'; O=P+'piezas/'
BORDE=dict(pradera=315,bosque=318,playa=333,nieve=309,otono=303,desierto=262,volcan=250,cristal=284,jungla=320,nubes=298,feria=316,jardin=293,dulces=297,mar=290,futuro=310,luna=203,barrio=222)
SUELO,FONDO=360,505
def terreno(t):
    i=Image.open(S+'t-'+t+'.png').convert('RGBA'); yf=BORDE[t]; w=1952; o=Image.new('RGBA',(w,FONDO))
    o.paste(i.crop((0,0,w,yf)),(0,SUELO-yf)); o.paste(i.crop((0,yf,w,i.height)).resize((w,FONDO-SUELO),Image.LANCZOS),(0,SUELO)); o.save(O+'t-'+t+'.webp',quality=82,method=4); return ('t-'+t,o.size)
def pieza(f):
    n=os.path.basename(f)[:-4]
    if n[0] in 'tx': return None
    i=Image.open(f).convert('RGBA'); i=i.crop(i.getchannel('A').point(lambda v:255 if v>10 else 0).getbbox())
    tope={'e':600,'c':440,'d':360,'m':320,'s':480}[n[0]]; i.thumbnail((tope,tope),Image.LANCZOS); i.save(O+n+'.webp',quality=84,method=4); return (n,i.size)
with ThreadPoolExecutor(3) as ex:
    r=list(ex.map(terreno,BORDE))+[x for x in ex.map(pieza,sorted(glob.glob(S+'*.png'))) if x]
n=Image.open(P+'gen/nucleo.png').convert('RGBA'); n=n.crop(n.getchannel('A').point(lambda v:255 if v>10 else 0).getbbox()); n.thumbnail((1200,1200),Image.LANCZOS); n.save(O+'nucleo.webp',quality=80,method=4); r.append(('nucleo',n.size))
json.dump({k:list(v) for k,v in r},open(P+'piezas.json','w'),indent=0)
tot={}
for k,_ in r: tot[k.split('-')[0]]=tot.get(k.split('-')[0],0)+os.path.getsize(O+k+'.webp')
print(len(r),{k:round(v/1024) for k,v in tot.items()},'KB; total',round(sum(tot.values())/1024),'KB')

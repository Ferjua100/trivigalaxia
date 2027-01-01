# Busca, cerca de los cortes elegidos a mano, el sitio donde mejor casan las capas de abajo. Se ejecuta una vez y se apunta el resultado en TROZOS.
import sys, numpy as np
from tejas import *
def coste(t,a,b,w):
    A=t[300:,a-w:a]; B=t[300:,b:b+w]; pa=A[:,:,:3]; pb=B[:,:,:3]; d=pb.mean(1,keepdims=True)-pa.mean(1,keepdims=True); e=((pa+d*.5-(pb-d*.5))**2).sum(2); c=e.copy()
    for y in range(1,c.shape[0]):
        p=c[y-1]; c[y]+=np.minimum(np.minimum(np.r_[1e18,p[:-1]],p),np.r_[p[1:],1e18])
    return float(c[-1].min()/c.shape[0])+float((d**2).sum(2).mean())*.12
for id in sys.argv[1:]:
    t=np.asarray(Image.open(P+'piezas/t-'+id.rstrip('2')+'.webp').convert('RGBA')).astype(np.float32); tr=TROZOS[id]
    if len(tr)!=2: print(id,'a mano',tr); continue
    a0,b0=tr[0][1],tr[1][0]; mejor=[]
    for a in range(a0-48,a0+49,8):
        for b in range(b0-48,b0+49,8):
            w=(a-INI)+(FIN-b)-ANCHO
            if 40<=w<=150: mejor.append((coste(t,a,b,w),a,b,w))
    base=coste(t,a0,b0,(a0-INI)+(FIN-b0)-ANCHO); mejor.sort(); print(id,'antes',round(base),(a0,b0),'mejor',[(round(c),a,b,w) for c,a,b,w in mejor[:3]],flush=True)

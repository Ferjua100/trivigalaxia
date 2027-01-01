# Tejas: de cada tira de 1952 px saca un trozo de 1000 + 2·80 px que encaja con el de CUALQUIER otra zona.
#
# Por qué sale bien: todas las tiras se dibujaron sobre la misma plantilla (las capas y las rocas de abajo caen en la misma x) y cada una
# encaja consigo misma por los extremos. Si cada zona empieza y acaba en los extremos de su tira, en la junta solo cambia el color.
# Lo que sobra (el centro, que tapa el edificio) se quita con un corte de mínimo coste (acolchado): no se ve la costura.
# La junta entre dos zonas es un borde irregular, como de mata o de grieta, con una línea oscura fina, igual que las capas dibujadas.
from functools import reduce
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
P='/tmp/claude-0/s/056496056383/scratchpad/planeta/'
ANCHO,MARGEN,ALTO,SUELO=1000,80,505,360
INI,FIN=6,1944                       # fuera de aquí la tira trae un borde medio transparente
# Los trozos de cada tira que se quedan, en orden (elegidos mirando cada una: que ningún corte parta un árbol, una torre o una seta).
# El primero empieza en el extremo izquierdo de la tira y el último acaba en el derecho: ahí está el truco de que encajen todas con todas.
TROZOS=dict(pradera=[(INI,544),(1430,FIN)],bosque=[(INI,170),(680,1000),(1050,1360),(1555,FIN)],playa=[(INI,552),(1444,FIN)],nieve=[(INI,568),(1404,FIN)],otono=[(INI,592),(1408,FIN)],
  jardin=[(INI,470),(680,860),(1480,FIN)],desierto=[(INI,532),(1430,FIN)],feria=[(INI,648),(1506,FIN)],volcan=[(INI,632),(1528,FIN)],cristal=[(INI,544),(1438,FIN)],jungla=[(INI,552),(1448,FIN)],nubes=[(INI,552),(1444,FIN)],
  mar=[(INI,536),(1427,FIN)],dulces=[(INI,600),(1390,FIN)],futuro=[(INI,600),(1430,FIN)],luna=[(INI,536),(1430,FIN)],luna2=[(INI,200),(610,1010),(1120,1420),(1690,FIN)],barrio=[(INI,608),(1406,FIN)])
BORRAR=dict(feria=[(492,60,640,133),(470,60,492,120)],nubes=[])        # lo que quedaría colgando en el aire (un cabo de banderines y su mástil): x0,y0,x1,y1 en la tira

TAPAR={'otono':[(1854,422,1878,452)]}                                 # marcas sueltas que parecen letras: se tapan con la tierra de los lados

# Bajo tierra, los dulces pasan de bizcocho a chocolate con un borde curvo que está en otro sitio de la tira: de esa altura para abajo se toman estos trozos.
BAJO={'dulces':(389,[(INI,380),(1003,1195),(1390,FIN)],60)}

def ruido(n,paso,semilla):
    r=np.random.default_rng(semilla); k=n//paso+3; v=r.uniform(-1,1,k); x=np.arange(n)/paso; i=x.astype(int); f=x-i; f=f*f*(3-2*f); return v[i]*(1-f)+v[i+1]*f

def costura(a,b):
    """a y b: el mismo trozo visto desde las dos mitades (alto × w × 4). Devuelve la columna de corte de cada fila."""
    pa=a[:,:,:3]*a[:,:,3:]/255; pb=b[:,:,:3]*b[:,:,3:]/255; e=((pa-pb)**2).sum(2)+((a[:,:,3]-b[:,:,3])**2)*.5
    h,w=e.shape; c=e.copy()
    for y in range(1,h):
        izq=np.r_[1e18,c[y-1,:-1]]; der=np.r_[c[y-1,1:],1e18]; c[y]+=np.minimum(np.minimum(izq,c[y-1]),der)
    s=np.zeros(h,int); s[-1]=int(np.argmin(c[-1]))
    for y in range(h-2,-1,-1):
        x=s[y+1]; v=[(c[y,k],k) for k in (x-1,x,x+1) if 0<=k<w]; s[y]=min(v)[1]
    return s

def premul(a): b=a.copy(); b[:,:,:3]*=b[:,:,3:]/255; return b
def despre(b): a=b.copy(); al=np.maximum(a[:,:,3:],1e-3)/255; a[:,:,:3]=np.where(a[:,:,3:]>.5,np.clip(a[:,:,:3]/al,0,255),a[:,:,:3]); return a

def casar(a,b,w,s,desde=SUELO-22,tope=8,lejos=170):
    """Las rayas de las capas se encuentran en el corte: cada lado sube o baja lo justo (la mitad cada uno) y el cambio muere a 170 px."""
    h=a.shape[0]; y=np.arange(h); lado=lambda t,d: np.stack([t[y,np.clip(d+s+k,0,t.shape[1]-1),:3] for k in range(-4,5)]).mean(0)
    A,B=lado(a,a.shape[1]-w),lado(b,0); ds=np.arange(-2*tope,2*tope+1)/2; n=len(ds)
    muestra=lambda P,v: np.stack([np.interp(v,y,P[:,c]) for c in range(3)],1)
    e=np.stack([((muestra(A,y-d/2)-muestra(B,y+d/2))**2).sum(1) for d in ds],1); e=np.minimum(e,9000)+np.abs(ds)[None,:]*6; e[:desde]=1e9; e[:desde,2*tope]=0; e[-6:]=1e9; e[-6:,2*tope]=0
    c=e.copy(); de=np.zeros((h,n),int); pena=np.abs(ds[:,None]-ds[None,:]); pena=np.where(pena>.5,1e12,pena*420)     # como mucho, medio px más o menos de una fila a otra: se estira, no se parte
    for i in range(1,h): t=c[i-1][None,:]+pena; de[i]=t.argmin(1); c[i]+=t.min(1)
    k=int(c[-1].argmin()); d=np.zeros(h)
    for i in range(h-1,-1,-1): d[i]=ds[k]; k=de[i,k]
    d=np.convolve(np.pad(d,4,'edge'),np.ones(9)/9,'valid')
    def mueve(t,signo,x0):
        o=t.copy(); H,W=t.shape[:2]
        for x in range(max(0,x0-lejos),min(W,x0+lejos)):
            r=1-abs(x-x0)/lejos; r=r*r*(3-2*r); v=y+signo*d/2*r; o[:,x]=np.stack([np.interp(v,y,t[:,x,c]) for c in range(4)],1)
        return o
    m=int(s[desde:].mean()); return mueve(a,-1,a.shape[1]-w+m),mueve(b,1,m)

def juntar(a,b,w):
    """Une a (izquierda) y b (derecha) solapando w columnas por el corte que menos se nota."""
    # Antes se iguala el tono: la diferencia media de cada altura se reparte entre los dos lados, muriendo a 260 px del corte.
    a,b=a.copy(),b.copy(); d=b[:,:w].mean(1)-a[:,-w:].mean(1); k=np.ones(31)/31; d=np.stack([np.convolve(np.pad(d[:,c],15,'edge'),k,'valid') for c in range(4)],1); d[:,3]=0; d=np.clip(d,-26,26)
    
    for lado,n in ((0,min(260,a.shape[1])),(1,min(260,b.shape[1]))):
        r=1-np.arange(n)/n; r=r*r*(3-2*r)
        if lado: b[:,:n]-=d[:,None,:]*.5*r[None,:,None]
        else: a[:,-n:]+=d[:,None,:]*.5*r[::-1][None,:,None]
    a,b=np.clip(a,0,255),np.clip(b,0,255)
    a,b=casar(a,b,w,costura(a[:,-w:],b[:,:w])); A,B=a[:,-w:],b[:,:w]; s=costura(A,B); x=np.arange(w)[None,:]; m=np.clip((x-s[:,None])/4+.5,0,1)[:,:,None]
    mix=despre(premul(A)*(1-m)+premul(B)*m); return np.concatenate([a[:,:-w],mix,b[:,w:]],1)

def nivelar(a,x,ancho=46):
    """Reparte en ±ancho px el pequeño salto de color que hay en la columna x (la vuelta de la tira)."""
    izq=a[:,x-3:x].mean(1); der=a[:,x:x+3].mean(1); j=der-izq
    k=np.ones(15)/15; j=np.stack([np.convolve(np.pad(j[:,c],7,'edge'),k,'valid') for c in range(4)],1); j[:,3]=0
    r=(1-np.arange(ancho)/ancho)**2; o=a.copy()
    o[:,x-ancho:x]+= (j[:,None,:]*.5)*r[::-1][None,:,None]; o[:,x:x+ancho]-=(j[:,None,:]*.5)*r[None,:,None]
    return np.clip(o,0,255)

def motas(o,tope=900):
    """Quita lo suelto que queda en el aire al cortar (puntas de hoja, medio pájaro). Las nubes y burbujas enteras son mayores o redondas y se quedan."""
    h=SUELO-70; m=o[:h,:,3]>40; et=np.zeros(m.shape,int); padre=[0]
    def r(a):
        while padre[a]!=a: padre[a]=padre[padre[a]]; a=padre[a]
        return a
    prev=[]
    for y in range(h):
        d=np.diff(np.r_[0,m[y].astype(int),0]); act=[]
        for x0,x1 in zip(np.where(d==1)[0],np.where(d==-1)[0]):
            t=[e for p0,p1,e in prev if p0<x1 and p1>x0]
            if t:
                e=r(t[0])
                for z in t[1:]: padre[r(z)]=e
            else: padre.append(len(padre)); e=len(padre)-1
            et[y,x0:x1]=e; act.append((x0,x1,e))
        prev=act
    raiz=np.array([r(i) for i in range(len(padre))]); et=raiz[et]; n=np.bincount(et.ravel()); toca=set(et[h-1][et[h-1]>0].tolist()); q=0
    for e in np.where(n>0)[0]:
        if e==0 or e in toca or n[e]>tope: continue
        ys,xs=np.where(et==e); lleno=n[e]/((np.ptp(ys)+1)*(np.ptp(xs)+1)); redondo=.62<lleno<.9 and .7<(np.ptp(ys)+1)/(np.ptp(xs)+1)<1.45
        if not redondo or n[e]<30: o[:h,:,3][et==e]=0; q+=1
    return q

def teja(id):
    t=np.asarray(Image.open(P+'piezas/t-'+id.rstrip('2')+'.webp').convert('RGBA')).astype(np.float32).copy()
    for x0,y0,x1,y1 in BORRAR.get(id,[]): t[y0:y1,x0:x1,3]=0
    for x0,y0,x1,y1 in TAPAR.get(id,[]): k=(np.arange(x1-x0)/(x1-x0-1))[None,:,None]; t[y0:y1,x0:x1]=t[y0:y1,x0-3:x0].mean(1,keepdims=True)*(1-k)+t[y0:y1,x1:x1+3].mean(1,keepdims=True)*k
    tr=TROZOS[id]; sobra=sum(b-a for a,b in tr)-ANCHO; w=sobra//(len(tr)-1); assert w>=30,(id,sobra)
    c=t[:,tr[0][0]:tr[0][1]]
    for k,(a,b) in enumerate(tr[1:]): c=juntar(c,t[:,a:b],w+(sobra-w*(len(tr)-1) if k==len(tr)-2 else 0))
    assert c.shape[1]==ANCHO,c.shape
    if id in BAJO:
        y0,(p,q,r),w=BAJO[id]; b=juntar(juntar(t[:,p[0]:p[1]],t[:,q[0]:q[1]],w),t[:,r[0]:r[1]],w); assert b.shape==c.shape,b.shape
        k=np.clip((np.arange(ALTO)-y0)/8+.5,0,1)[:,None,None]; c=c*(1-k)+b*k
    o=np.concatenate([t[:,FIN-MARGEN:FIN],c,t[:,INI:INI+MARGEN]],1)      # márgenes: la propia tira, que da la vuelta
    o=nivelar(nivelar(o,MARGEN),MARGEN+ANCHO)
    if id not in ('bosque','jungla'): motas(o)                             # esos dos llevan luciérnagas pintadas: son motas a propósito
    return o

def borde(semilla,amplitud=30,blando=7):
    """Máscara de la junta (alto × 2·MARGEN): 0 a la izquierda, 1 a la derecha, con el filo irregular. Sirve para los dos lados."""
    f=np.zeros(ALTO)
    for paso,k in ((150,1.0),(62,.75),(27,.42),(11,.2)): f+=ruido(ALTO,paso,semilla*31+paso)*k
    f=f/np.abs(f).max()*amplitud; f[SUELO:]*=.8
    x=np.arange(2*MARGEN)[None,:]-MARGEN; return np.clip((x-f[:,None])/blando+.5,0,1), f

HOMBRO={'nieve':58,'futuro':62,'playa':78,'feria':96,'nubes':80,'mar':52,'dulces':56,'jungla':68}      # en cuántos px baja el hombro (los demás, 92)
# Hasta qué altura (lado izquierdo, lado derecho) solo asoman cosas que caben enteras: palmeras, abetos, algas. Ahí no se corta; de ahí para abajo baja la loma.
MATA={'playa':(196,196),'jungla':(183,183),'nieve':(173,173),'mar':(148,0)}
def suave(a): return a*a*(3-2*a)
E=4                                                                      # los contornos se calculan a cuatro aumentos y luego se reducen: sin dientes
def reduce4(m): h,w=m.shape; return m.reshape(h//E,E,w//E,E).mean((1,3))
def dentro_de(m,r):
    """Lo que queda de una máscara (a cuatro aumentos) si se le quita una orilla de r px, medida en todas las direcciones."""
    p=int(np.ceil(r*E)); g=np.pad(m,p,'edge'); o=m.copy(); h,w=m.shape
    for t in np.linspace(0,2*np.pi,40,endpoint=False): dy,dx=int(round(np.sin(t)*r*E)),int(round(np.cos(t)*r*E)); o&=g[p+dy:p+dy+h,p+dx:p+dx+w]
    return o
def hombros(o,id,f0,semilla=3):
    """Lo que asoma por detrás (setos, lomas, montañas) no acaba en vertical: baja redondeado hasta la hierba, con su raya de contorno."""
    o=o.copy(); h,w=o.shape[:2]; base=300; B=HOMBRO.get(id,92); y=((np.arange((base+1)*E)+.5)/E-.5)[:,None]
    for lado in (0,1):
        a=o if lado==0 else o[:,::-1]; ini=int(MARGEN+(f0 if lado==0 else -f0)); n=ini+B; mata=MATA.get(id,(0,0))[lado]; zona=a[:base,n-14:n+14,3]>70; hay=zona.any(0)
        if not hay.any(): continue
        arriba=int(np.percentile(zona.argmax(0)[hay],20)); xs=(np.arange(n*E)+.5)/E-.5; d=np.clip((xs-ini+3)/(B+3),0,1); q=np.sqrt(1-(1-d)**2)
        hojas=np.abs(np.sin(xs/11.5+lado*1.3+np.interp(xs,np.arange(n),ruido(n,40,semilla+lado))*1.6))*7*(1-d*.4)
        filo=base+8-(base+34-arriba)*q-hojas; m=(y>=filo[None,:])&(d[None,:]>0)
        if mata: m=np.where(y>mata,(y>=(base+8-(base+22-mata)*q-hojas)[None,:])&(d[None,:]>0),xs[None,:]>=MARGEN+.5)
        t=a[:base+1,:n]; al=t[:,:,3].copy(); fin=suave(np.clip((base-np.arange(base+1)[:,None])/14,0,1)); raya=reduce4((m&~dentro_de(m,2.7)).astype(np.float32))*np.clip((al-60)/90,0,1)*fin
        raya*=suave(np.clip((n-1-np.arange(n))/14,0,1))[None,:]; dentro=reduce4(m.astype(np.float32))*fin+(1-fin)
        if mata: raya[:mata+1]*=.5                                          # lo del fondo tiene la raya más suave
        if lado==0: dentro[:,:max(0,ini-3)]=0
        t[:,:,:3]=t[:,:,:3]*(1-raya[:,:,None]*.8)+np.array([38,36,54],np.float32)*raya[:,:,None]*.8; t[:,:,3]=al*dentro
    return o

# Lo muy lejano (el mar y su isla): desde y hasta qué altura (la isla solo está a la izquierda), en cuántos px se pierde y la punta de hoja que la isla tiene delante.
BRUMA={'playa':dict(desde=(163,197),hasta=262,ancho=150,guarda=[(104,150),(119,150),(118,171),(114,184),(110,184),(105,171)])}
def bruma(o,id,f0):
    """El mar del fondo no se puede cortar en redondo como un seto: hacia los lados se pierde poco a poco, como con neblina. Palmeras, matas y arena, intactas."""
    if id not in BRUMA: return o
    q=BRUMA[id]; o=o.copy(); h,w=o.shape[:2]; a=o[:q['hasta']]; r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]; M=a[:,:,:3].max(2); c=np.maximum(M-a[:,:,:3].min(2),1e-6)
    H=np.where(M==r,((g-b)/c)%6,np.where(M==g,(b-r)/c+2,(r-g)/c+4))*60; S=c/np.maximum(M,1); y=np.arange(q['hasta'])[:,None]; x=np.arange(w)[None,:]
    agua=(H>158)&(H<216)&(S>.16)&(M>70)|(H>138)&(H<216)&(S<.3)&(M>128); agua&=y>=np.where(x<w/2,q['desde'][0],q['desde'][1])
    filtra=lambda m,*f: np.asarray(reduce(lambda i,k: i.filter(k),f,Image.fromarray(m.astype('uint8')*255)))>127
    g=Image.new('L',(w*E,q['hasta']*E)); ImageDraw.Draw(g).polygon([(u*E,v*E) for u,v in q['guarda']],fill=255); g=reduce4(np.asarray(g).astype(np.float32)/255)
    raya=((M<118)|(H<75)|(H>300))&(a[:,:,3]>60); raya&=~((H>120)&(H<250)&(y<203)&(x<w/2)); raya|=g>.5                     # la raya de palmeras, matas y arena para a la neblina; la de la propia isla, no
    limpia=filtra(agua,ImageFilter.MedianFilter(5),ImageFilter.MinFilter(5))                                              # fuera lo suelto (brillos de una hoja)
    for _ in range(7): limpia=filtra(limpia,ImageFilter.MaxFilter(3))&~raya
    lejos=limpia.astype(np.float32)*(1-np.clip((160-M)/70,0,1)*filtra(raya,ImageFilter.MaxFilter(5)))*(1-g)               # y junto a una raya, lo que quede de ella
    d=np.minimum(x-(MARGEN+f0),(MARGEN+ANCHO+f0)-x); a[:,:,3]*=1-lejos*(1-suave(np.clip(d/q['ancho'],0,1))); return o

def enmascarar_recorte(o,semilla,id=''):
    """Lado izquierdo: aparece por el filo irregular, encima de la vecina. Lado derecho: el suelo sigue entero (la siguiente lo tapa).
    Lo que asoma por encima (matas, colinas, setos) acaba en un hombro redondeado a cada lado."""
    o=o.copy(); h,w=o.shape[:2]; m,f=borde(semilla); D=2*MARGEN
    y=np.arange(h)[:,None]; bajo=np.clip((y-(SUELO-78))/18,0,1); o=hombros(bruma(o,id,float(f[284:302].mean())),id,float(f[284:302].mean()))   # bajo: 0 = aire, 1 = suelo
    linea=np.exp(-((np.arange(D)[None,:]-MARGEN-f[:,None]-1.5)/2.6)**2)*np.clip((y-(SUELO-6))/10,0,1)*.62   # la raya de la grieta, solo bajo tierra
    osc=np.array([58,34,44],np.float32); izq=o[:,:D]; izq[:,:,:3]=izq[:,:,:3]*(1-linea[:,:,None])+osc*linea[:,:,None]
    o[:,:D]=izq; o[:,:D,3]*=m*bajo+(1-bajo)                                  # el aire ya lo ha recortado hombros()
    return o                                                               # maciza hasta abajo: el borde lo funde la roca del centro, que va encima

# Lomas que llegan altas a la junta: bajan antes de llegar. De dónde a dónde (altura en la teja), en cuántos px, y con qué color se perfila el borde nuevo.
LOMA=dict(pradera=(96,214,190,(52,104,70)),jardin=(92,214,176,(40,92,62)),mar=(136,226,120,(38,92,110)))
def enmascarar(o,semilla,id=''):
    """La junta, fundida. Todas las tiras salen de la misma plantilla: en la junta, los setos y las capas de una caen encima de los de la otra.
    La de la derecha aparece poco a poco sobre la de la izquierda, y lo que asoma de la izquierda por detrás se apaga después. Si la loma del fondo llega alta, baja antes, perfilada como las demás."""
    o=bruma(o,id,0.).copy(); h,w=o.shape[:2]; D=2*MARGEN; x=np.arange(D)[None,:]-MARGEN; y=np.arange(h)[:,None]
    f=sum(ruido(h,p,semilla*31+p)*k for p,k in ((150,1.),(62,.75),(27,.42)))*9
    bajo=suave(np.clip((y-(SUELO-88))/30,0,1))                             # 0 = lo que asoma por detrás, 1 = suelo
    if id=='feria': o[100:168,:MARGEN+44,3]=0; o[100:168,-MARGEN-44:,3]=0  # los banderines acaban antes, sin quedar cortados
    if id=='nubes': o[50:150,-MARGEN:,3]=0                                    # una nubecita que saldría a medias
    if id in LOMA:
        c0,c1,n,tinta=LOMA[id]; m=n+MARGEN
        for lado in (0,1):
            t=(o if lado else o[:,::-1])[:,-m:]; u=np.arange(m)-n
            corte=c0+(c1-c0)*np.sin(np.clip((u+n)/n,0,1)**1.35*np.pi/2)+np.sin(u/21+lado*2)*4+np.sin(u/8.7+lado)*1.6
            d=y-corte[None,:]; haya=t[:,:,3]>120; arriba=np.argmax(haya,0)[None,:]; nuevo=(corte[None,:]>arriba+3)
            raya=np.exp(-((d-1.6)/1.5)**2)*.75*nuevo*(t[:,:,3]>150); t[:,:,:3]+=(np.array(tinta)[None,None,:]-t[:,:,:3])*raya[:,:,None]; t[:,:,3]*=np.clip(d+.5,0,1)
    entra=suave(np.clip((x-f[:,None]*bajo+72)/(82-34*bajo),0,1)); sale=1-suave(np.clip((x-10)/64,0,1))
    o[:,:D,3]*=entra; o[:,-D:,3]*=bajo+(1-bajo)*sale
    return o

if __name__=='__main__':
    import sys
    zs=sys.argv[2:]; n=len(zs); W=np.zeros((ALTO,ANCHO*n+2*MARGEN,4),np.float32); W[:,:,:3]=(70,120,215); W[:,:,3]=255
    for k,z in enumerate(zs):
        o=enmascarar(teja(z),7,z); x=k*ANCHO; a=o[:,:,3:]/255; s=W[:,x:x+o.shape[1]]; s[:,:,:3]=s[:,:,:3]*(1-a)+o[:,:,:3]*a
    Image.fromarray(W.clip(0,255).astype('uint8')).convert('RGB').save(sys.argv[1],quality=88)

# Peanas, halos y luces. Trabaja sobre las piezas a su tamaño original (P/piezas) y devuelve la pieza arreglada, aún sin reducir.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
P='/tmp/claude-0/s/056496056383/scratchpad/planeta/piezas/'

# La «isla» de suelo con la que vienen dibujados casi todos los edificios: desde qué altura (px) empieza y cuántos px se funde su borde.
# Los que faltan (feria-2/3, cristal-2/3, futuro, nubes) están sobre una plataforma o una nube que tiene grosor: se dejan como están.
ISLA={'ed-pradera-1':(262,26),'ed-pradera-2':(345,26),'ed-pradera-3':(478,24),'ed-bosque-1':(432,24),'ed-bosque-2':(505,24),'ed-bosque-3':(520,22),
 'ed-volcan-1':(330,30),'ed-volcan-2':(372,30),'ed-volcan-3':(452,28),'ed-playa-1':(170,30),'ed-playa-2':(410,28),'ed-playa-3':(472,26),
 'ed-nieve-1':(165,30),'ed-nieve-2':(292,30),'ed-nieve-3':(372,28),'ed-otono-1':(285,28),'ed-otono-2':(345,28),'ed-otono-3':(482,26),
 'ed-jardin-1':(290,28),'ed-jardin-2':(300,28),'ed-jardin-3':(368,22),'ed-desierto-1':(290,30),'ed-desierto-2':(352,28),'ed-desierto-3':(436,24),'ed-feria-1':(322,22),
 'ed-jungla-1':(255,26),'ed-jungla-2':(335,26),'ed-jungla-3':(425,24),'ed-cristal-1':(245,26),'ed-mar-1':(280,30),'ed-mar-2':(345,28),'ed-mar-3':(425,26),'ed-dulces-1':(285,24),'ed-dulces-2':(395,10),'ed-dulces-3':(470,10)}
ISLA_D={'d-arbol-puerta':.85,'d-arco-puzle':.93,'d-banderas':.92,'d-calabaza':.85,'d-castillo-arena':.76,'d-cenador':.84,'d-cerezo':.88,'d-cometa':.94,'d-corazon':.89,'d-eolico':.92,
 'd-estanque':.0,'d-globo-atado':.78,'d-hamaca':.92,'d-pozo':.83,'d-puente':.28,'d-setas-luz':.85,'d-sombrilla':.7,'d-tobogan':.46,'d-espantapajaros':.94,
 'casa-calabaza':.86,'casa-colina':.72,'casa-iglu':.72,'casa-invernadero':.82,'casa-libro':.84,'casa-roca':.84,'casa-caravana':.86}
CERCA={}                                                                  # cuánto se puede parecer un color al del suelo y seguir siendo suelo (15 si no se dice)
TAMBIEN={}                                                                # x,y de sitios que también son suelo aunque no salgan en el borde de abajo
# lo fino que el color no distingue (cuerdas, juncos, velas, iglús sobre la nieve), a mano: polígonos en la pieza a su tamaño
GUARDA={'ed-feria-1':[[(77,304),(107,278),(392,278),(414,304),(414,392),(392,417),(336,436),(246,445),(157,436),(95,415),(74,392)]],
 'ed-jardin-1':[[(115,183),(123,183),(53,332),(36,332)],[(395,180),(405,180),(482,328),(467,332)]],
 'ed-bosque-1':[[(330,272),(383,272),(385,434),(338,434)],[(335,429),(345,429),(353,462),(342,464)],[(372,429),(383,429),(391,479),(380,481)]],
 'ed-playa-3':[[(456,504),(494,398),(501,368),(541,386),(566,474),(574,480),(574,504)]],
 'ed-nieve-1':[[(79,202),(79,150),(90,80),(130,20),(200,0),(300,0),(360,40),(390,110),(397,190),(384,236),(300,252),(250,236),(120,228),(100,215)]],
 'casa-iglu':[[(57,306),(57,240),(72,180),(110,120),(180,0),(440,0),(440,80),(386,180),(397,250),(398,310),(330,326),(230,322),(170,345),(80,338),(70,312)]],
 'd-cenador':[[(34,305),(311,305),(311,325),(240,336),(240,360),(105,360),(105,336),(34,325)]],
 'd-globo-atado':[[(15,290),(31,290),(32,305),(34,322),(22,322),(17,306)],[(63,270),(77,270),(80,301),(68,301)],[(233,270),(247,270),(243,301),(231,301)],[(280,290),(295,290),(290,308),(288,320),(275,320),(279,306)],[(30,300),(50,292),(66,279),(67,287),(52,302),(31,309)],[(76,278),(93,279),(110,274),(125,263),(127,271),(112,281),(94,288),(76,287)],[(183,263),(198,272),(212,278),(234,278),(234,287),(211,287),(196,280),(183,272)],[(243,278),(252,285),(262,292),(281,298),(281,307),(260,301),(250,292),(243,286)],[(124,268),(132,276),(118,298),(108,302),(104,298)],[(178,276),(186,268),(206,298),(202,302),(192,298)],[(100,0),(210,0),(206,200),(188,262),(184,292),(126,292),(122,262),(104,200)]],
 'd-estanque':[[(31,37),(39,9),(60,0),(75,0),(84,20),(75,41),(85,36),(93,55),(80,65),(74,88),(55,88),(50,75),(46,55)],[(223,44),(226,35),(235,29),(248,29),(256,36),(270,31),(282,31),(295,40),(305,54),(316,54),(326,62),(331,75),(316,86),(298,82),(285,70),(262,68),(239,60),(239,49)],[(198,31),(200,8),(212,0),(238,0),(246,14),(244,28),(232,31)],[(298,42),(298,20),(330,20),(334,44),(330,62),(322,58),(312,50),(304,46)],[(118,32),(120,18),(136,18),(138,31)],[(14,54),(36,54),(43,72),(40,84),(28,87),(16,82)]],
 'd-espantapajaros':[[(84,280),(206,280),(206,342),(84,342)]],
 'd-eolico':[[(92,300),(129,300),(130,342),(91,342)]],
 'd-sombrilla':[[(291,200),(305,200),(323,288),(307,288)],[(212,246),(231,246),(335,286),(332,299),(311,296),(212,262)],[(132,234),(147,229),(181,242),(181,263),(132,246)],[(131,304),(168,253),(181,253),(161,304)],[(317,146),(337,146),(275,272),(234,304),(209,304),(258,243)]]}
SIN_FUNDIR={'ed-playa-3':(330,480)}                                       # x,y desde donde ya no es arena, sino el muelle y el barco

def dentro(m,n):
    """Distancia (0..n) de cada píxel al exterior de la figura, por erosiones sucesivas (cuadrado y cruz: sale un octógono, de sobra)."""
    d=np.zeros(m.shape,np.float32); i=Image.fromarray(np.pad(m,1).astype('uint8')*255)
    for k in range(n):
        d+=np.asarray(i)[1:-1,1:-1]>0
        if k%2: i=i.filter(ImageFilter.MinFilter(3))
        else:
            a=np.asarray(i)>0; b=a.copy(); b[1:]&=a[:-1]; b[:-1]&=a[1:]; b[:,1:]&=a[:,:-1]; b[:,:-1]&=a[:,1:]; i=Image.fromarray(b.astype('uint8')*255)
    return d
def onda(n,semilla,pasos=((41,1.),(17,.6),(7,.35))):
    r=np.random.default_rng(semilla); f=np.zeros(n)
    for p,k in pasos:
        v=r.uniform(-1,1,n//p+3); x=np.arange(n)/p; i=x.astype(int); t=x-i; t=t*t*(3-2*t); f+=k*(v[i]*(1-t)+v[i+1]*t)
    return f/np.abs(f).max()

def lab(a):
    """Color en Lab, donde la distancia se parece a lo distintos que se ven dos colores."""
    c=np.clip(a[:,:,:3]/255,0,1); c=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)@np.array([[.4124,.3576,.1805],[.2126,.7152,.0722],[.0193,.1192,.9505]]).T/np.array([.9505,1,1.089])
    f=np.where(c>.008856,np.cbrt(c),7.787*c+16/116); return np.stack([116*f[:,:,1]-16,500*(f[:,:,0]-f[:,:,1]),200*(f[:,:,1]-f[:,:,2])],2).astype(np.float32)
def filtro(m,*f):
    i=Image.fromarray(m.astype('uint8')*255)
    for q in f: i=i.filter(q)
    return np.asarray(i)>127
def depie(a,y0,cerca=15,extra=(),guarda=()):
    """Lo que está encima de la isla (patas, postes, barcas, piedras…): todo lo que no tiene el color del suelo, que se aprende a lo largo del borde de abajo."""
    h,w=a.shape[:2]; m=a[:,:,3]>200; L=lab(a); v=[]
    for x in range(0,w,2):
        ys=np.where(m[:,x])[0]
        if len(ys) and ys[-1]>y0: v.append(L[max(0,ys[-1]-17):ys[-1]-4,x])
    v=np.concatenate(v); k=v[np.argsort(v[:,0])][np.linspace(0,len(v)-1,16).astype(int)[1::2]].copy()                # ocho colores, repartidos de oscuro a claro
    for _ in range(14):
        q=((v[:,None]-k[None])**2).sum(2).argmin(1); k=np.stack([v[q==i].mean(0) if (q==i).any() else k[i] for i in range(len(k))])
    k=k[np.bincount(q,minlength=len(k))>=.05*len(v)]                                                                 # lo que casi no sale en el borde no es suelo
    if len(extra): k=np.concatenate([k,[L[max(0,y-2):y+3,max(0,x-2):x+3].reshape(-1,3).mean(0) for x,y in extra]])
    d=np.sqrt(((L[:,:,None]-k[None,None])**2).sum(3).min(2)) if h*w<130000 else np.min([np.sqrt(((L-q)**2).sum(2)) for q in k],0)
    o=(a[:,:,3]>90)&~filtro(d<cerca,ImageFilter.MedianFilter(5)); o=filtro(o,ImageFilter.MinFilter(5),ImageFilter.MaxFilter(5),ImageFilter.MaxFilter(5),ImageFilter.MinFilter(5))
    if len(guarda):
        g=Image.new('L',(w,h)); p=ImageDraw.Draw(g)
        for z in guarda: p.polygon([tuple(q) for q in z],fill=255)
        o|=(np.asarray(g)>127)&(a[:,:,3]>20)
    return o

def fundir(a,y0,prof,semilla=1,excepto=None,pie=None):
    """El borde de la isla se deshace en el suelo de la zona: sin contorno y con filo irregular. Lo que está de pie encima no se toca."""
    h,w=a.shape[:2]; m=a[:,:,3]>90; d=dentro(m,prof+8); x=np.arange(w); y=np.arange(h)[:,None]
    r=onda(w,semilla)[None,:]*prof*.3; v=np.clip((d-2.5+np.minimum(r,0)*.7)/prof,0,1); v=v*v*(3-2*v)
    peso=np.clip((y-(y0-16))/32,0,1)
    if pie is not None: peso=peso*(1-np.asarray(Image.fromarray(pie.astype('uint8')*255).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.8))).astype(np.float32)/255)
    if excepto: peso=peso*(1-np.clip((x[None,:]-excepto[0])/16,0,1)*np.clip((y-excepto[1])/16,0,1))
    o=a.copy(); o[:,:,3]=a[:,:,3]*(1-peso*(1-v)); return o

def hsv(a):
    r,g,b=a[:,:,0]/255,a[:,:,1]/255,a[:,:,2]/255; M=np.maximum(np.maximum(r,g),b); m=np.minimum(np.minimum(r,g),b); c=np.maximum(M-m,1e-6)
    h=np.where(M==r,((g-b)/c)%6,np.where(M==g,(b-r)/c+2,(r-g)/c+4))*60; return h,np.where(M>0,(M-m)/np.maximum(M,1e-6),0),M

def basalto(a,n):
    """El volcán traía tierra y césped de otro sitio: aquí pasan a roca oscura, conservando el dibujo (la luz de cada píxel)."""
    H,S,V=hsv(a); h=a.shape[0]; y=np.arange(h)[:,None]
    if n==1: m=np.clip((y-296)/40,0,1)*(1-((H>36)&(H<56)&(S>.42)&(V>.55)&(y<352)))                    # la paja del nido se queda
    elif n==2: m=np.clip((y-352)/34,0,1)*(1-np.clip((np.hypot((np.arange(a.shape[1])[None,:]-300)/104,(y-330)/80)<1).astype(float),0,1))   # la cáscara, también
    else: m=np.where(((H>52)&(H<150)&(S>.16)&(y>452))|((H>20)&(H<=52)&(V>.6)&(y>497)&(np.arange(a.shape[1])[None,:]<360)),1.,0.); m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6))).astype(float)/255
    l=(a[:,:,:3]@np.array([.3,.59,.11],np.float32))/255; l=np.clip((l-.5)*.9+.5,0,1)
    osc=np.array([34,27,33],np.float32); cla=np.array([124,106,108],np.float32); nuevo=osc+(cla-osc)*l[:,:,None]**1.15
    o=a.copy(); m=m[:,:,None]; o[:,:,:3]=a[:,:,:3]*(1-m)+nuevo*m; return o

def halo(a,ancho=26):
    """Los halos de luz acababan en el borde del recorte: se apagan antes de llegar. Lo opaco no se toca."""
    h,w=a.shape[:2]; x=np.minimum(np.arange(w),np.arange(w)[::-1])[None,:]; y=np.minimum(np.arange(h),np.arange(h)[::-1])[:,None]
    v=np.clip(np.minimum(x,y)/ancho,0,1); v=v*v*(3-2*v); flojo=np.clip((150-a[:,:,3])/60,0,1); o=a.copy(); o[:,:,3]=a[:,:,3]*(1-flojo*(1-v)); return o

def arreglar(n,archivo=None):
    a=np.asarray(Image.open(archivo or P+n+'.webp').convert('RGBA')).astype(np.float32).copy(); h=a.shape[0]
    if n=='ed-nubes-1':                                                    # la veleta tenía «N N W S»: letras repetidas y en otro idioma. Se quitan
        for x0,y0,x1,y1 in ((158,62,181,86),(222,62,246,86),(148,82,177,104),(224,82,248,104)): a[y0:y1,x0:x1,3]=0
    if n.startswith('ed-volcan-'): a=basalto(a,int(n[-1]))
    a=halo(a)
    if n in ISLA or n in ISLA_D:
        y0,prof=ISLA[n] if n in ISLA else (h*ISLA_D[n],15 if n[0]=='d' else 18)
        a=fundir(a,y0,prof,semilla=sum(map(ord,n)),excepto=SIN_FUNDIR.get(n),pie=depie(a,y0,CERCA.get(n,15),TAMBIEN.get(n,()),GUARDA.get(n,())))
    return a

# ───────── luces: ventanas y farolas, para encenderlas de noche ─────────
def trozos(m):
    padre=[0]; et=np.zeros(m.shape,int); prev=[]
    def r(a):
        while padre[a]!=a: padre[a]=padre[padre[a]]; a=padre[a]
        return a
    for y in range(m.shape[0]):
        d=np.diff(np.r_[0,m[y].astype(int),0]); act=[]
        for x0,x1 in zip(np.where(d==1)[0],np.where(d==-1)[0]):
            t=[e for p0,p1,e in prev if p0<=x1 and p1>=x0]
            if t:
                e=r(t[0])
                for z in t[1:]: padre[r(z)]=e
            else: padre.append(len(padre)); e=len(padre)-1
            et[y,x0:x1]=e; act.append((x0,x1,e))
        prev=act
    return np.array([r(i) for i in range(len(padre))])[et]
def luces(a,tope_y=None,minimo=34,maximo=5200):
    H,S,V=hsv(a); m=(a[:,:,3]>190)&(V>.93)&(H>30)&(H<58)&(S>.24)&(S<.8)
    if tope_y: m[int(tope_y):]=False
    m=np.asarray(Image.fromarray(m.astype('uint8')*255).filter(ImageFilter.MaxFilter(3)))>0
    et=trozos(m); n=np.bincount(et.ravel()); r=[]
    for e in np.where((n>=minimo)&(n<=maximo))[0]:
        if e==0: continue
        ys,xs=np.where(et==e); w,h=np.ptp(xs)+1,np.ptp(ys)+1; k=max(1,int(round(w/h/1.35))) if w>1.9*h else 1
        for q in range(k):
            s=(xs>=xs.min()+w*q/k)&(xs<xs.min()+w*(q+1)/k)
            if s.sum()>18: r.append((float(xs[s].mean()),float(ys[s].mean()),float(np.sqrt(s.sum()/np.pi))))
    r.sort(key=lambda t:-t[2]); fin=[]
    for x,y,q in r:
        if all(np.hypot(x-X,y-Y)>(q+Q)*.9 for X,Y,Q in fin): fin.append((x,y,q))
    return fin[:14]

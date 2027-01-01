# Deja los dibujos del planeta listos para la web, en ../img/. Se ejecuta por partes para no pasar de un minuto:
#   python3 preparar.py t | ed | d | casas | roca | resto | datos
import sys, os, glob, json
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from tejas import teja, enmascarar, P, ALTO, TROZOS
from peanas import arreglar, luces, halo
O=P+'maqueta/planeta/img/'; Q=P+'pruebas/motor/'
ZONAS='pradera bosque playa nieve otono jardin desierto feria volcan cristal jungla nubes mar dulces futuro'.split()
def im(a): return Image.fromarray(np.clip(a,0,255).astype('uint8'),'RGBA')
def reducir(i,w,h):
    """Reduce con el color multiplicado por la transparencia: sin eso salen filos claros en los bordes."""
    a=np.asarray(i).astype(np.float32); p=a.copy(); p[:,:,:3]*=a[:,:,3:]/255
    c=[np.asarray(Image.fromarray(p[:,:,k]).resize((w,h),Image.LANCZOS)) for k in range(4)]; o=np.stack(c,2); al=np.clip(o[:,:,3:],0,255); o[:,:,:3]=np.where(al>0,o[:,:,:3]*255/np.maximum(al,1),0); o[:,:,3:]=al
    return im(o)
def guardar(i,n,q,alfa=88): os.makedirs(os.path.dirname(O+n),exist_ok=True); i.save(O+n+'.webp',quality=q,alpha_quality=alfa,method=6)
def tope(i,m): k=min(1,m/max(i.size)); return reducir(i,round(i.width*k),round(i.height*k)) if k<1 else i

que=sys.argv[1]
if que=='t':
    for k,z in enumerate(ZONAS+['luna','luna2','barrio']):                  # python3 preparar.py t [zona…]
        if len(sys.argv)>2 and z not in sys.argv[2:]: continue
        i=im(enmascarar(teja(z),7,z)); guardar(reducir(i,998,434),'t/'+z,78); guardar(reducir(i,418,182),'t/'+z+'-m',68)
if que=='ed':
    z0=int(sys.argv[2]); z1=int(sys.argv[3])
    for z in ZONAS[z0:z1]:
        for e in '123': i=im(arreglar(f'ed-{z}-{e}')); guardar(reducir(i,round(i.width*.8),round(i.height*.8)),f'ed/{z}-{e}',80); guardar(tope(i,176),f'ed/{z}-{e}-m',72)
if que=='d':
    fs=sorted(glob.glob(P+'piezas/d-*.webp'))
    for f in fs[int(sys.argv[2]):int(sys.argv[3])]: n=os.path.basename(f)[:-5]; guardar(tope(im(arreglar(n)),204),'d/'+n[2:],79)
if que=='casas':
    for f in sorted(glob.glob(P+'piezas/casa-*.webp')): n=os.path.basename(f)[:-5]; guardar(tope(im(arreglar(n)),300),'casa/'+n[5:],79)
    fs=sorted(glob.glob(P+'piezas/casa-*.webp')); hoja=Image.new('RGBA',(72*len(fs),72))   # y todas juntas, pequeñas, para la luna que se ve de lejos
    for k,f in enumerate(fs): i=tope(im(arreglar(os.path.basename(f)[:-5])),68); hoja.paste(i,(72*k+36-i.width//2,71-i.height))
    guardar(hoja,'casas-m',80)
if que=='colores':                                                         # las que se pintan (pruebas/sistema/colores.py): python3 preparar.py colores [trozo del nombre…]. Todas: 1,5 MB más
    for f in sorted(glob.glob(P+'pruebas/sistema/colores/*.webp')):
        n=os.path.basename(f)[:-5]; b,c=n.split('--'); t,r=b.split('-',1)
        if len(sys.argv)<3 or any(x in n for x in sys.argv[2:]): guardar(tope(im(arreglar(b,f)),{'d':204,'casa':300,'m':150}[t]),f'{t}/{r}--{c}',79)
if que=='mini':                                                            # adornos y mascotas en pequeño, para el planeta entero: python3 preparar.py mini
    for f in sorted(glob.glob(O+'d/*.webp')+glob.glob(O+'m/*.webp')):
        n=os.path.relpath(f,O)[:-5]
        if not n.endswith('-m'): guardar(tope(Image.open(f).convert('RGBA'),112),n+'-m',74)
if que=='roca':                                                            # el borde del centro a más tamaño: de cerca solo se ve eso, y muy ampliado
    n=Image.open(P+'gen/nucleo.png').convert('RGBA'); cx,cy,r=1023.4,1026.2,960; n=n.crop((round(cx-r),round(cy-r),round(cx+r),round(cy+r))); y,x=np.mgrid[0:n.height,0:n.width]
    a=np.asarray(n).astype(np.float32).copy(); d=np.hypot(x-r+.5,y-r+.5)/r; q=np.clip((1-d)/.03,0,1); dentro=np.clip((d-.58)/.09,0,1); a[:,:,3]=255*q*q*(3-2*q)*dentro*dentro*(3-2*dentro)
    a[d<.56]=0; guardar(reducir(im(a),1240,1240),'nucleo-g',74)
if que=='resto':
    for f in sorted(glob.glob(P+'piezas/m-*.webp')): guardar(tope(Image.open(f).convert('RGBA'),150),'m/'+os.path.basename(f)[2:-5],79)
    for f in sorted(glob.glob(P+'piezas/s-*.webp')): n=os.path.basename(f)[2:-5]; i=im(halo(np.asarray(Image.open(f).convert('RGBA')).astype(np.float32),34)); guardar(tope(i,250),'s/'+n,79)
    # el corazón de la tierra: un círculo centrado de verdad, sin el filo azulado que asomaba por un lado
    n=Image.open(P+'gen/nucleo.png').convert('RGBA'); cx,cy,r=1023.4,1026.2,960; n=n.crop((round(cx-r),round(cy-r),round(cx+r),round(cy+r))); y,x=np.mgrid[0:n.height,0:n.width]; a=np.asarray(n).astype(np.float32).copy(); d=np.hypot(x-r+.5,y-r+.5); q=np.clip((r-d)/(r*.03),0,1); a[:,:,3]=255*q*q*(3-2*q); guardar(reducir(im(a),680,680),'nucleo',78)
    # nubes sueltas para que pasen por delante: salen de la tira de las nubes
    t=Image.open(P+'piezas/t-nubes.webp').convert('RGBA')
    for k,c in enumerate(((425,75,642,160),(1343,64,1555,147),(32,72,142,122))):
        i=np.asarray(t.crop(c)).astype(np.float32).copy(); guardar(im(halo(i,6)),f'nube-{k+1}',80)
if que=='datos':                                                           # luces de ventanas y farolas, de cada pieza a su tamaño original
    P2=json.load(open(P+'piezas.json')); a0,a1=int(sys.argv[2]),int(sys.argv[3]); L=json.load(open(Q+'luces.json')) if os.path.exists(Q+'luces.json') else {}
    con_luz='abeto antorcha bombilla calabaza cenador escalera-estrella fantasma farol farol-piedra farola-banco hoguera luces pilar-estrella setas-luz bola-nieve'.split()
    ns=[n for n in sorted(P2) if n[:3]=='ed-' or n[:5]=='casa-' or n[2:] in con_luz and n[0]=='d'][a0:a1]
    for n in ns: L[n]=[[round(x),round(y),round(q)] for x,y,q in luces(np.asarray(Image.open(P+'piezas/'+n+'.webp').convert('RGBA')).astype(np.float32))]
    json.dump(L,open(Q+'luces.json','w')); print(a0,a1,{n:len(L[n]) for n in ns})
n=0; b={}
for f in glob.glob(O+'**/*.webp',recursive=True): k=os.path.relpath(f,O).split('/')[0]; b[k]=b.get(k,0)+os.path.getsize(f); n+=1
print(que,n,'imágenes',{k:round(v/1024) for k,v in sorted(b.items())},'KB; total',round(sum(b.values())/1024),'KB')

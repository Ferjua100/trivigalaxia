# Los 64 muebles, listos para la web: ../img/i/ al 75 % y en pequeño (-m, 112 px) para la bandeja.
# Da de alta sus medidas y nombres en datos.js y nombres.js y escribe ../../casa/muebles.js. Se ejecuta con: python3 muebles.py
import sys, os, glob, json, re
import numpy as np
from PIL import Image
P=os.path.abspath(os.path.dirname(__file__)+'/../../..')+'/'; O=P+'maqueta/planeta/img/'
def reducir(i,w,h):
    a=np.asarray(i).astype(np.float32); p=a.copy(); p[:,:,:3]*=a[:,:,3:]/255
    c=[np.asarray(Image.fromarray(p[:,:,k]).resize((w,h),Image.LANCZOS)) for k in range(4)]; o=np.stack(c,2); al=np.clip(o[:,:,3:],0,255); o[:,:,:3]=np.where(al>0,o[:,:,:3]*255/np.maximum(al,1),0); o[:,:,3:]=al
    return Image.fromarray(np.clip(o,0,255).astype('uint8'),'RGBA')
def tope(i,m): k=min(1,m/max(i.size)); return reducir(i,round(i.width*k),round(i.height*k)) if k<1 else i
M=json.load(open(P+'plan/muebles.json')); ids=[m['id'] for m in M['muebles']]; T={}
os.makedirs(O+'i',exist_ok=True)
for k,n in enumerate(ids):
    i=Image.open(P+f'piezas/{n}.webp').convert('RGBA'); T[n[2:]]=[i.width,i.height]
    tope(i,324).save(O+f'i/{n[2:]}.webp',quality=73,alpha_quality=80,method=6); tope(i,112).save(O+f'i/{n[2:]}-m.webp',quality=70,alpha_quality=72,method=6)
f=P+'maqueta/planeta/datos.js'; s=open(f).read(); s=re.sub(r"\n  i: \{.*?\},(?=\n)","",s); linea='  i: {'+','.join(f"'{k}':[{a},{b}]" for k,(a,b) in sorted(T.items()))+'},\n'
s=s.replace("  g: {'lumi'",linea+"  g: {'lumi'",1); open(f,'w').write(s)
f=P+'maqueta/planeta/nombres.js'; s=open(f).read(); s=re.sub(r"\n  // los muebles\n.*?(?=\n\})","",s,flags=re.S)
filas=[]; l=[]
for m in M['muebles']:
    l.append(f"'{m['id']}': '{m['nombre']}'")
    if len(l)==4: filas.append('  '+', '.join(l)+','); l=[]
if l: filas.append('  '+', '.join(l)+',')
i=s.rindex('\n}'); cab=s[:i].rstrip(); cab+='' if cab.endswith(',') else ','; s=cab+'\n  // los muebles\n'+'\n'.join(filas)+s[i:]; open(f,'w').write(s)
# lo que usa la casa por dentro, sin espacios de más
def limpio(m): return {k:m[k] for k in ('id','nombre','donde','w','h','hace','apoyos','como','de','texto','elige') if k in m}
D={'muebles':[limpio(m) for m in M['muebles']],'dentro':M['dentro'],'puntos':'%s'}
D.pop('puntos'); open(P+'maqueta/casa/muebles-datos.js','w').write('// Generado por planeta/herramientas/muebles.py desde plan/muebles.json: no lo cambies a mano.\nexport const MUEBLES = '+json.dumps(D['muebles'],ensure_ascii=False,separators=(',',':')).replace('},{"id"','},\n{"id"')+';\nexport const DENTRO = '+json.dumps(D['dentro'],separators=(',',':'))+';\n')
print(len(T), sum(os.path.getsize(x) for x in glob.glob(O+'i/*.webp'))//1024,'KB')

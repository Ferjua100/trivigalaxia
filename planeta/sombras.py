import numpy as np
from PIL import Image
O='/tmp/claude-0/s/056496056383/scratchpad/planeta/sprites/'
L=['d-mascara','d-fantasma','d-sandia','d-carro-tulipanes','d-abeto','d-trineo','d-canon-confeti','d-carro-globos','d-reloj-cuco','d-tambor']
antes=[];desp=[]
for n in L:
    im=Image.open(O+n+'.png').convert('RGBA'); antes.append(im.copy()); v=np.array(im).astype(int); h,w=v.shape[:2]; a=v[:,:,3]; rgb=v[:,:,:3]
    m=(a>14)&((rgb.max(2)-rgb.min(2))<40)&(rgb.mean(2)>146); m[:int(h*.7)]=False
    s=m.copy(); s[:int(h*.95)]=False
    while True:
        t=s.copy(); t[1:]|=s[:-1]; t[:-1]|=s[1:]; t[:,1:]|=s[:,:-1]; t[:,:-1]|=s[:,1:]; t&=m
        if t.sum()==s.sum(): break
        s=t
    v[s,0]=24; v[s,1]=18; v[s,2]=54; v[s,3]=(a[s]*.3).astype(int)
    out=Image.fromarray(v.astype('uint8'),'RGBA'); out.save(O+n+'.png'); desp.append(out)
W=Image.new('RGB',(10*190,400),'#6fb84a')
for k,(p,q) in enumerate(zip(antes,desp)):
    for j,i in enumerate((p,q)):
        i=i.copy(); i.thumbnail((180,190)); W.paste(i,(k*190,j*200),i)
W.save('/tmp/claude-0/s/056496056383/scratchpad/planeta/gen/sombras.png')

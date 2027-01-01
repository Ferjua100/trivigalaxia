import sys
from PIL import Image
D='/tmp/claude-0/s/056496056383/scratchpad/planeta/gen/'
def v(n,L=900):
    j=Image.open(D+n+'.png').convert('RGBA'); b=Image.new('RGBA',j.size,'#232a72'); b.alpha_composite(j); return b.convert('RGB').resize((L,int(L*j.height/j.width)))
ns=sys.argv[2:]; ims=[v(n) for n in ns]; c=2 if len(ims)>1 else 1; r=(len(ims)+c-1)//c
o=Image.new('RGB',(900*c+10*(c-1),910*r-10),'white')
for k,i in enumerate(ims): o.paste(i,((k%c)*910,(k//c)*910))
o.save(D+sys.argv[1]+'.jpg',quality=88); print(o.size)

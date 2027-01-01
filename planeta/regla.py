from PIL import Image, ImageDraw
O='/tmp/claude-0/s/056496056383/scratchpad/planeta/sprites/'
T=['pradera','bosque','playa','nieve','otono','desierto','volcan','cristal','jungla','nubes','feria','jardin','dulces','mar','futuro','luna','barrio']
W=Image.new('RGB',(3*660,6*230),'#232a72'); d=ImageDraw.Draw(W)
for k,t in enumerate(T):
    i=Image.open(O+'t-'+t+'.png'); print(t,i.size,end=' · '); x,y=(k%3)*660,(k//3)*230; j=i.crop((0,0,1290,i.height)); j=j.resize((645,int(i.height/2))); W.paste(j,(x,y+2),j)
    for r in range(0,i.height,50): d.line((x,y+2+r/2,x+645,y+2+r/2),fill='#ff3b6b' if r%100 else '#ffff00'); d.text((x+2,y+2+r/2),str(r),fill='white')
    d.text((x+300,y+4),t,fill='white')
W.save('/tmp/claude-0/s/056496056383/scratchpad/planeta/gen/regla.png')

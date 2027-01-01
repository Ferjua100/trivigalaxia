# OJO: ../datos.js se retocó después a mano (luces de las casas, medidas en pruebas/cole/luces-casas.json, y g/lumi). Si se vuelve a pasar esto, hay que ponerlas otra vez.
# Escribe ../datos.js: tamaño de cada pieza (en px del dibujo original, que es la unidad de todo) y dónde lleva luces y movimiento.
# Las luces salen de luces.json (detección automática) y de aquí: SEL = cuáles valen; MAS = las que se añaden a mano mirando el dibujo.
import json
P='/tmp/claude-0/s/056496056383/scratchpad/planeta/'; L=json.load(open(P+'pruebas/motor/luces.json')); T=json.load(open(P+'piezas.json'))
SEL={'pradera-1':[1],'pradera-2':[0,1,2],'pradera-3':[0,1,2,3,4,5,6,8,11,13],'bosque-2':[1],'bosque-3':[2,3,5,9,11,13],'playa-1':[1],'playa-2':[0,1,2],'playa-3':[0,2,3,12,10],'nieve-3':[1,2,4,5,6,7,8,11,12],
 'jardin-1':[4,8],'jardin-3':[7,8,10],'feria-1':[0,1],'feria-2':[3,6,9,10],'feria-3':[7],'volcan-2':[1,2,7],'volcan-3':[6],'jungla-2':[0],'jungla-3':[2,4],'nubes-1':[0],'nubes-2':[3,7,13],'nubes-3':[8],'mar-3':[4,5,6,8,9],
 'futuro-1':[0,1],'futuro-2':[0,1,2,3,4,5,6,7,8],'futuro-3':[0,1,2,3,4,5,6,7,9,10],'cristal-3':[]}
MAS={'pradera-1':[(227,166,17)],'pradera-3':[(414,287,9),(447,287,9),(489,287,9)],'bosque-1':[(241,216,16)],'bosque-2':[(136,278,14),(460,202,12),(379,156,10)],'bosque-3':[(146,274,8),(230,271,8),(117,367,4),(426,401,4),(515,376,4)],
 'playa-1':[(156,142,14)],'playa-2':[(240,227,9),(176,353,9)],'playa-3':[(190,433,11),(303,266,9)],'nieve-1':[(329,208,26)],'nieve-2':[(148,256,17),(224,266,19),(446,272,15)],'nieve-3':[(516,246,9)],'otono-1':[(273,160,30)],
 'otono-2':[(185,150,18),(358,146,16),(202,325,13),(519,294,12),(81,265,12),(335,310,27),(443,296,25)],'otono-3':[(425,269,12),(91,375,12),(307,269,12),(357,261,12),(190,489,12),(132,89,4),(163,78,4)],
 'jardin-2':[(89,229,9),(323,264,9),(272,110,9),(410,283,8),(449,273,8),(501,205,8)],'jardin-3':[(83,311,7),(137,318,7),(205,324,7),(391,327,7),(509,308,7),(300,396,18)],'desierto-1':[(255,159,22)],'desierto-2':[(292,151,22)],
 'desierto-3':[(292,150,17),(155,236,16),(449,185,16),(309,535,12),(547,414,12)],'feria-1':[(349,192,24)],'feria-2':[(23,313,7),(552,303,7),(284,412,7)],'feria-3':[(184,402,18),(24,368,6),(576,351,6),(362,470,6)],
 'volcan-3':[(129,280,8),(95,395,8),(312,399,9),(441,334,7),(204,453,17)],'jungla-2':[(194,342,15)],'nubes-1':[(142,273,20)],'nubes-2':[(224,202,10)],'nubes-3':[(305,150,9),(272,255,12),(346,290,8),(251,58,13),(470,216,12),(43,277,10),(571,333,10)],
 'mar-1':[(240,208,24),(386,208,36),(259,113,12)],'mar-2':[(219,348,28),(329,225,50)],'mar-3':[(98,194,22),(490,170,16),(283,260,40),(163,402,34)],'dulces-1':[(263,112,34)],'dulces-2':[(207,189,20),(357,313,18),(421,294,18)],
 'dulces-3':[(296,193,10),(403,214,10),(223,328,14),(98,369,9),(307,404,9),(495,360,9),(206,460,16)],'futuro-3':[(75,423,18),(470,395,18)],'cristal-1':[(270,200,54)],'cristal-2':[(280,250,76)],'cristal-3':[(151,205,14),(442,182,14),(245,401,22),(370,397,26),(307,123,36)]}
SEL_D={'abeto':[0,1,2,5,7],'calabaza':[1,2,3],'cenador':[0,1,2,3,4,5,6,7,8,9],'fantasma':[0],'farola-banco':[0],'luces':[0,1,2,3,4],'farol':[0]}
F=lambda n,*v:[(round(T['d-'+n][0]*x),round(T['d-'+n][1]*y),round(T['d-'+n][0]*r)) for x,y,r in v]
MAS_D={'calabaza':[(176,274,46)],'antorcha':F('antorcha',(.47,.24,.24)),'bola-nieve':F('bola-nieve',(.5,.42,.2)),'bombilla':F('bombilla',(.5,.34,.3)),'escalera-estrella':F('escalera-estrella',(.5,.17,.16)),
 'farol-piedra':F('farol-piedra',(.35,.47,.11),(.63,.47,.11)),'hoguera':F('hoguera',(.5,.7,.17)),'pilar-estrella':F('pilar-estrella',(.5,.2,.26)),'setas-luz':F('setas-luz',(.5,.24,.24),(.25,.56,.14),(.74,.54,.14))}
FX={'ed/otono-2':[('humo',420,6)],'ed/futuro-1':[('humo',322,8)],'ed/bosque-1':[('humo',385,66)],'ed/bosque-2':[('humo',474,98)],'ed/nubes-1':[('humo',141,128)],'ed/dulces-2':[('humo',366,9)],
 'ed/playa-2':[('haz',211,101),('humo',356,246)],'ed/playa-3':[('haz',268,118),('humo',389,299)],'ed/feria-2':[('noria',380,159,125)],'ed/feria-3':[('noria',298,190,160)],
 'ed/desierto-1':[('baliza',255,9)],'ed/desierto-3':[('baliza',136,130),('baliza',453,71),('baliza',518,272)],'ed/pradera-1':[('baliza',159,8)],'ed/pradera-3':[('baliza',296,3),('baliza',250,52)],'ed/futuro-2':[('baliza',270,8),('baliza',162,50)],'ed/futuro-3':[('baliza',218,34),('baliza',326,6)],
 'ed/jungla-2':[('llama',107,322),('llama',194,338)],'ed/jungla-3':[('llama',202,88),('llama',405,100),('llama',106,419),('llama',201,413),('agua',560,488)],'ed/bosque-3':[('agua',396,530)],'ed/cristal-3':[('agua',459,560)],
 'ed/volcan-3':[('aliento',165,126)],'ed/mar-1':[('burbuja',100,120)],'ed/mar-2':[('burbuja',330,60)],'ed/mar-3':[('burbuja',300,120)],'d/hoguera':[('llama',*F('hoguera',(.5,.62,.1))[0][:2])],'d/antorcha':[('llama',*F('antorcha',(.47,.2,.1))[0][:2])],
 'd/caldero':[('humo',*F('caldero',(.5,.12,.1))[0][:2])],'d/fuente':[('agua',*F('fuente',(.5,.6,.1))[0][:2])],'d/fuente-ballena':[('agua',*F('fuente-ballena',(.45,.2,.1))[0][:2])]}
luz={}
for n in T:
    k,_,r=n.partition('-')
    if k=='ed': v=[tuple(L[n][i]) for i in SEL.get(r,[])]+MAS.get(r,[])
    elif k=='d': v=[tuple(L[n][i]) for i in SEL_D.get(r,[])]+MAS_D.get(r,[])
    elif k=='casa': v=[tuple(x) for x in L[n][:4]]
    else: continue
    if v: luz[k+'/'+r]=v
tam={k:{} for k in ('ed','d','casa','m','s')}
for n,(w,h) in T.items():
    k,_,r=n.partition('-')
    if k in tam: tam[k][r]=[w,h]
J=lambda o:json.dumps(o,separators=(',',':'),ensure_ascii=False).replace('"',"'")
s='// Generado por herramientas/datos.py: no lo cambies a mano. Medidas en px del dibujo original de cada pieza.\n'
s+='export const TAM = {\n'+',\n'.join(f'  {k}: {J(v)}' for k,v in tam.items())+'\n};\n'
s+='// Luces: [x, y, radio] de cada ventana, farol o cristal que se enciende de noche.\nexport const LUZ = {\n'+',\n'.join(f"  '{k}': {J(v)}" for k,v in luz.items())+'\n};\n'
s+='// Movimiento propio: humo, haz del faro, bombillas de la noria, balizas, fuego, agua, burbujas y el aliento del dragón.\nexport const FX = {\n'+',\n'.join(f"  '{k}': {J(v)}" for k,v in FX.items())+'\n};\n'
open(P+'maqueta/planeta/datos.js','w').write(s); print(len(s),'bytes',len(luz),'piezas con luz')

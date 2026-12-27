import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
S=reset()
cloth=img_from('n_cloth',height_to_normal(np.sin(np.arange(256)[None]*2*math.pi*32/256)*np.sin(np.arange(256)[:,None]*2*math.pi*32/256)*.8+tile_noise(seed=2,beta=.6,lo=6)*.4,.45))
snowN=img_from('n_snow',height_to_normal(tile_noise(seed=3,beta=1.1,lo=4,hi=110),.35))
furN=img_from('n_fur',height_to_normal(tile_noise(seed=4,beta=.5,lo=14,hi=100),.6))
gn=tile_noise(seed=5,beta=1.0,lo=5,hi=100); gingN=img_from('n_ging',height_to_normal(gn,.35))
g=np.clip(.5+gn*.13,0,1)[...,None]; gc=(np.array([.50,.24,.09])*(1-g)+np.array([.74,.42,.19])*g); gingC=img_from('c_ging',gc); gingC.colorspace_settings.name='sRGB'
featN=img_from('n_feather',height_to_normal(np.abs(np.sin((np.arange(256)[None]/256*16+np.abs((np.arange(256)[:,None]/256*8)%1-.5))*math.pi))*1.6+tile_noise(seed=8,beta=1)*.15,.5))
red=mat('velvet_red',(.62,.012,.02),.75,sheen=.6,normal_img=(cloth,.6)); green=mat('knit_green',(.02,.26,.07),.8,sheen=.4,normal_img=(cloth,1))
fur=mat('fur_white',(.92,.92,.95),.9,sheen=.5,normal_img=(furN,1)); snow=mat('snow',(.93,.96,1),.6,normal_img=(snowN,.8))
gold=mat('gold',(1,.62,.16),.18,1); goldR=mat('gold_soft',(1,.60,.18),.38,1); white=mat('icing',(.97,.95,.92),.35,coat=.4)
black=mat('coal',(.012,.012,.015),.35,coat=.6); wood=mat('twig',(.12,.06,.03),.9)
gloss=mat('eye_black',(.004,.004,.006),.05,coat=1); eyew=mat('eye_white',(.95,.95,.95),.12,coat=1)
roots=[]
def finish(objs,name,uv=1.4):
    o=join(objs,name); box_uv(o,uv); roots.append(o); return o
def hat(loc,rot,s,parts):
    c=tube('hat',[(0,0,0),(0,0,.28),(.03,0,.55),(.2,0,.78),(.42,0,.78),(.55,0,.62)],[.5,.44,.31,.2,.12,.07],red,28,7)
    b=fluff(torus('brim',.47,.12,fur,sides=16),.05,7); p=fluff(sphere('pom',.15,fur,(.57,0,.52)),.05,9,3)
    for o in (c,b,p): parts.append(bake(xf(o,loc,rot,s)))
def eye(x,y,z,r,parts,yaw):
    d=Vector((math.cos(yaw),math.sin(yaw),.1)).normalized()
    parts.append(sphere('ew',r,eyew,(x,y,z),seg=24,rings=16)); q=Vector((x,y,z))+d*r*.42; parts.append(sphere('eb',r*.72,gloss,q,seg=24,rings=16))
    h=Vector((x,y,z))+(d*1.03+Vector((0,0,.42))).normalized()*r*1.1; parts.append(sphere('eh',r*.2,eyew,h,seg=12,rings=8))

# ---- DUCK (faces +X), wings separate
grey=mat('duck_body',(.42,.36,.31),.7,sheen=.3,normal_img=(featN,.7)); brown=mat('duck_chest',(.20,.07,.035),.65,sheen=.3,normal_img=(featN,.7))
head=mat('duck_head',(.004,.17,.075),.28,.45,coat=.6,normal_img=(furN,.25)); bill=mat('duck_bill',(.95,.42,.03),.32,coat=.5)
wingm=mat('duck_wing',(.24,.18,.14),.65,normal_img=(featN,.8)); blue=mat('duck_speculum',(.02,.09,.55),.25,.5,coat=.5); dark=mat('duck_dark',(.03,.025,.025),.6); belly=mat('duck_white',(.86,.84,.80),.7,normal_img=(featN,.5))
P=[]
P.append(tube('body',[(-1.0,0,.16),(-.78,0,.08),(-.45,0,-.02),(0,0,-.05),(.35,0,0),(.58,0,.1),(.7,0,.2)],[(.04,.03),(.2,.12),(.36,.28),(.44,.36),(.38,.34),(.24,.24),(.1,.1)],[grey,brown,dark],32,8,side=(0,1,0),matfn=lambda u,v:2 if u<.12 else 1 if u>.66 else 0))
for k in (-1,0,1): P.append(tube('tail',[(-.8,k*.06,.1),(-1.05,k*.14,.17),(-1.28,k*.2,.27)],[(.09,.03),(.085,.02),(.015,.008)],belly if k else dark,12,5,side=(0,1,0)))
P.append(tube('curl',[(-.85,0,.16),(-1.02,0,.3),(-1.0,0,.44),(-.9,0,.42)],[.05,.045,.035,.01],dark,10,6))
P.append(tube('neck',[(.45,0,.1),(.62,0,.27),(.74,0,.44)],[.24,.19,.2],[brown,belly,head],28,8,matfn=lambda u,v:0 if u<.5 else 1 if u<.68 else 2))
P.append(sphere('head',.31,head,(.84,0,.6),(1.08,.95,1)))
P.append(sphere('cheek',.2,head,(.98,0,.52),(1,1.15,.85)))
P.append(tube('billU',[(1.04,0,.56),(1.2,0,.53),(1.36,0,.49),(1.47,0,.5)],[(.13,.1),(.135,.06),(.15,.035),(.07,.02)],bill,20,6,side=(0,1,0)))
P.append(tube('billL',[(1.04,0,.47),(1.2,0,.43),(1.36,0,.415)],[(.1,.05),(.11,.035),(.09,.018)],bill,16,6,side=(0,1,0)))
for s in (-1,1):
    eye(.98,s*.19,.68,.105,P,s*.75); P.append(tube('leg',[(-.3,s*.16,-.3),(-.5,s*.17,-.4),(-.68,s*.18,-.38)],[.035,.03,.03],bill,8,4))
    for a in (-.4,0,.4): P.append(tube('toe',[(-.66,s*.18,-.38),(-.86,s*.18+a*.2,-.36)],[(.03,.02),(.015,.01)],bill,6,3))
hat((.74,0,.82),(0,-.35,0),.52,P)
P.append(fluff(torus('scarf',.235,.085,green,(.6,0,.26),(0,.75,0),scale=(1,1,1.3)),.02,8))
P.append(tube('scarft',[(.5,.2,.22),(.25,.32,.28),(0,.4,.22),(-.25,.44,.28)],[(.03,.09),(.03,.1),(.03,.1),(.03,.11)],green,10,6))
duck=finish(P,'duck',1.6)
def wing(s):
    W=[]
    W.append(tube('arm',[(0,0,0),(.06,s*.35,.05),(.0,s*.75,.05)],[(.2,.07),(.16,.055),(.06,.03)],wingm,16,6,side=(1,0,0)))
    for i in range(9):
        t=i/8; y=.12+t*.62; L=.55+.25*math.sin(t*2.4); a=-math.pi+(-.15+t*1.15)   # sweep back -> outward
        d=np.array([math.cos(a),-s*math.sin(a),0]); b=np.array([.0,s*y,.012*i]); w=.095
        side=(-d[1],d[0],0); m=blue if 1<=i<=3 else (dark if i>5 else wingm)
        W.append(tube('f',[b,b+d*L*.55,b+d*L*.9,b+d*L],[(w*.7,.016),(w,.012),(w*.7,.008),(w*.1,.004)],m,8,4,side=side))
        if i<8: W.append(tube('c',[b+[0,0,.03],b+d*L*.35+[0,0,.035],b+d*L*.5+[0,0,.02]],[(w*.8,.02),(w,.016),(w*.2,.005)],belly if 1<=i<=3 else wingm,8,4,side=side))
    o=join(W,'wingL' if s>0 else 'wingR'); box_uv(o,1.6); o.parent=duck; o.location=(.18,s*.3,.2); return o
wing(1); wing(-1)

# ---- BAUBLE
main=mat('bauble_main',(.75,.01,.02),.13,.85,coat=1); glit=mat('bauble_glitter',(1,.72,.3),.42,1,normal_img=(furN,1.6))
def bm(z,a):
    return 1 if abs(abs(z)-.42)<.03 else 0
pr=[(math.sin(t),-math.cos(t)) for t in np.linspace(0,math.pi,97)]
P=[lathe('b',pr,[main,glit],96,bm),tube('zig',[(math.cos(a)*math.sqrt(1-w*w)*.985,math.sin(a)*math.sqrt(1-w*w)*.985,w) for a in np.linspace(0,2*math.pi,129) for w in (.1*math.sin(a*8),)],[(.07,.025)]*129,glit,10,1,cap=False,side=(0,0,1)),lathe('cap',[(0,1.2),(.19,1.19),(.21,1.16),(.21,.98),(.23,.95),(.23,.93)],gold,40),torus('ring',.11,.022,gold,(0,0,1.29),(math.pi/2,0,0),24,8)]
for i in range(16):
    a=i*math.pi/8; P.append(sphere('d',.035,white,(math.cos(a)*.965,math.sin(a)*.965,.26 if i%2 else -.26),seg=10,rings=6))
finish(P,'bauble',2)

# ---- GIFT
paper=mat('gift_paper',(.02,.30,.12),.28,.15,coat=.5); rib=mat('gift_ribbon',(.85,.03,.05),.3,.25,coat=.4,normal_img=(cloth,.25))
P=[bake(box('b',(1.5,1.5,1.25),paper,(0,0,-.2),bevel=.035)),bake(box('lid',(1.62,1.62,.34),paper,(0,0,.5),bevel=.035))]
for a in (0,1):
    sz=lambda w,h,l:(l,w,h) if a else (w,l,h)
    P+= [bake(box('r',sz(.3,1.27,1.53),rib,(0,0,-.2),bevel=.01,seg=1)),bake(box('r2',sz(.3,.365,1.65),rib,(0,0,.5),bevel=.01,seg=1))]
for k in range(6):
    a=k*math.pi/3+.3; d=np.array([math.cos(a),math.sin(a),0]); u=np.array([0,0,1.]); c=np.array([0,0,.68])
    P.append(tube('loop',[c,c+d*.3+u*.28,c+d*.62+u*.36,c+d*.72+u*.16,c+d*.45+u*.03,c+d*.05],[(.05,.018),(.13,.018),(.16,.018),(.16,.018),(.12,.018),(.05,.018)],rib,8,6,side=(-d[1],d[0],0)))
P.append(sphere('knot',.13,rib,(0,0,.76),(1,1,.8)))
# foil snow-dots
dot=mat('gift_dot',(1,.72,.3),.25,1)
for f in range(4):
    for x,z in ((-.48,-.55),(.48,-.55),(-.48,0),(.48,0),(-.3,-.28),(.3,-.28)):
        q=Matrix.Rotation(f*math.pi/2,3,'Z')@Vector((x,-.752,z)); s=sphere('d',.05,dot,(0,0,0),(1,.12,1),12,8); s.data.transform(Matrix.Rotation(f*math.pi/2,4,'Z')); s.data.transform(Matrix.Translation(q)); P.append(s)
finish(P,'gift',1.5)

# ---- GINGERBREAD
gb=mat('ginger',(1,1,1),.78,normal_img=(gingN,1),color_img=gingC); ired=mat('candy_red',(.85,.02,.03),.12,coat=1); igr=mat('candy_green',(.03,.5,.1),.12,coat=1)
half=[(0,1.18),(.22,1.14),(.4,1.0),(.46,.8),(.42,.6),(.28,.44),(.4,.36),(.68,.36),(.9,.3),(1.0,.16),(.96,.0),(.82,-.08),(.6,-.06),(.4,-.04),(.38,-.3),(.46,-.56),(.62,-.82),(.64,-1.0),(.52,-1.14),(.32,-1.15),(.2,-1.02),(.1,-.76),(0,-.62)]
H=catmull(half,5); out=np.vstack([H,(H[::-1]*[-1,1])[1:-1]])
P=[extrude_outline('gb',out[::-1],.34,gb,.09)]
yf=-.175
def ice(pts,r=.032,m=white): P.append(tube('ic',[(x,yf,z) for x,z in pts],[r]*len(pts),m,10,7)); [P.append(sphere('e',r,m,(x,yf,z),seg=10,rings=6)) for x,z in (pts[0],pts[-1])]
for s in (-1,1):
    ice([(s*x,z) for x,z in ((.74,.32),(.69,.24),(.77,.16),(.70,.08),(.76,-.02))]); ice([(s*x,z) for x,z in ((.24,-.88),(.32,-.8),(.40,-.89),(.48,-.8),(.56,-.87))])
    P.append(sphere('ey',.07,black,(s*.16,yf,.88),(1,.6,1.25),16,10)); P.append(sphere('ck',.075,ired,(s*.3,yf+.02,.72),(1,.3,1),16,10))
ice([(-.18,.7),(-.1,.63),(0,.6),(.1,.63),(.18,.7)],.03)
for i,z in enumerate((.2,-.06,-.32)): P.append(sphere('bt',.085,(ired,igr,ired)[i],(0,yf-.01,z),(1,.6,1),20,12))
for s in (-1,1): P.append(tube('bow',[(0,yf-.03,.42),(s*.13,yf-.04,.5),(s*.24,yf-.04,.48),(s*.24,yf-.04,.36),(s*.13,yf-.04,.34),(0,yf-.03,.42)],[.03,.055,.06,.06,.055,.03],ired,10,5))
P.append(sphere('bk',.06,ired,(0,yf-.06,.42),seg=14,rings=8)); finish(P,'ginger',1)

# ---- CANDY CANE
cr=mat('cane_red',(.8,.008,.02),.1,coat=1); cw=mat('cane_white',(.95,.93,.92),.1,coat=1); 
path=[(-.32,0,-1.2),(-.32,0,-.7),(-.32,0,-.2),(-.32,0,.35)]+[(.1-.42*math.cos(a),0,.45+.5*math.sin(a)) for a in np.linspace(.15,math.pi+.25,8)]
def stripes(u,v): 
    return 0 if v<.42 or .55<=v<.67 else 1
P=[tube('cane',path,[.17]*len(path),[cr,cw],36,9,matfn=stripes,twist=6)]
for p in (path[0],path[-1]): P.append(sphere('e',.168,cw if p is path[0] else cr,p))
for s in (-1,1):
    P.append(tube('b',[(-.32,-.17,-.05),(-.32+s*.25,-.2,.14),(-.32+s*.46,-.2,.08),(-.32+s*.42,-.2,-.12),(-.32+s*.2,-.2,-.14),(-.32,-.17,-.05)],[(.05,.02),(.1,.02),(.12,.02),(.12,.02),(.1,.02),(.05,.02)],green,10,6,side=(0,1,0)))
    P.append(tube('t',[(-.32,-.18,-.08),(-.32+s*.12,-.21,-.35),(-.32+s*.26,-.2,-.6)],[(.02,.05),(.02,.08),(.02,.1)],green,8,6))
P.append(sphere('k',.09,goldR,(-.32,-.22,-.05))); finish(P,'cane',1.4)

# ---- SNOWMAN
carrot=mat('carrot',(.95,.28,.02),.45,normal_img=(gingN,.5)); felt=mat('felt',(.015,.015,.02),.85,sheen=.4,normal_img=(cloth,.5))
P=[fluff(sphere('s1',.72,snow,(0,0,-.62),(1,1,.88),48,32),.04,3),fluff(sphere('s2',.53,snow,(0,0,.18),(1,1,.92),48,32),.03,3,2),fluff(sphere('s3',.4,snow,(0,0,.8),seg=48,rings=32),.02,3,5)]
P.append(tube('nose',[(0,-.34,.8),(0,-.55,.79),(.02,-.82,.76)],[.085,.06,.012],carrot,14,6))
for s in (-1,1): P.append(sphere('ey',.055,gloss,(s*.14,-.355,.92),seg=16,rings=10))
for i in range(7):
    a=(i-3)*.24; P.append(sphere('m',.028,black,(math.sin(a)*.36,-math.cos(a)*.37,.68-.07*math.cos(a*2.2)),seg=8,rings=6))
for z,y in ((.36,-.5),(.16,-.54),(-.04,-.5)): P.append(fluff(sphere('bt',.055,black,(0,y,z),seg=12,rings=8),.02,20))
for s in (-1,1):
    P.append(tube('arm',[(s*.42,0,.28),(s*.75,-.05,.42),(s*1.08,-.1,.66)],[.04,.032,.022],wood,8,5))
    for q in ((1.22,.62),(1.2,.82),(1.02,.86)): P.append(tube('f',[(s*1.02,-.09,.62),(s*q[0],-.12,q[1])],[.02,.01],wood,6,3))
P.append(lathe('hat',[(0,1.76),(.27,1.76),(.29,1.74),(.27,1.2),(.27,1.17),(.5,1.16),(.52,1.14),(.5,1.11),(0,1.11)],felt,40)); P.append(lathe('band',[(.275,1.34),(.29,1.33),(.285,1.19),(.27,1.18)],red,40))
P.append(fluff(torus('sc',.37,.1,red,(0,0,.5),scale=(1,1,.9)),.02,6)); P.append(tube('sct',[(.2,-.36,.48),(.24,-.52,.25),(.22,-.56,-.02)],[(.1,.045),(.13,.035),(.14,.03)],red,12,6,side=(1,0,0)))
finish(P,'snowman',1.4)

# ---- STAR
star=mat('star_gold',(1,.66,.14),.16,1,coat=.5); V=[(0,-.34,0),(0,.34,0)]
for i in range(10): r=1.08 if i%2==0 else .5; a=math.pi/2+i*math.pi/5; V.append((r*math.cos(a),0,r*math.sin(a)))
F=[(0,2+(i+1)%10,2+i) for i in range(10)]+[(1,2+i,2+(i+1)%10) for i in range(10)]
o=mesh('st',V,F,star,smooth=False); import bmesh
fixn(o); b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.bevel(b,geom=list(b.edges),offset=.035,segments=2,affect='EDGES'); b.to_mesh(o.data); b.free()
finish([o],'star',1)

# ---- PUDDING (bomb)
cake=mat('pudding',(.09,.028,.012),.4,coat=.35,normal_img=(gingN,1.5)); leaf=mat('holly',(.01,.16,.03),.25,coat=.8)
P=[fluff(sphere('p',.92,cake,(0,0,0),(1,1,.92),48,32),.05,5)]
n=72; prof=[]; V=[];F=[]; R=18
for i in range(R+1):
    for j in range(n):
        a=2*math.pi*j/n; ext=1.15+.33*math.sin(a*5+1)+.2*math.sin(a*3+.4); t=ext*i/R; r=.97+.05*math.sin(min(1,i/R)*math.pi)-(.1 if i==R else 0)
        V.append((r*math.sin(t)*math.cos(a),r*math.sin(t)*math.sin(a),r*.93*math.cos(t)+.03))
for i in range(R):
    for j in range(n): k=(j+1)%n; F.append((i*n+j,(i+1)*n+j,(i+1)*n+k,i*n+k))
P.append(mesh('ic',V,F,white))
r2=random.Random(3)
for i in range(26):
    a=r2.random()*6.28; z=-.75+r2.random()*.8; q=math.sqrt(max(0,1-(z/.95)**2))*.93; P.append(sphere('rs',.05,black if i%3 else ired,(q*math.cos(a),q*math.sin(a),z*.92),seg=10,rings=6))
for s in (-1,1):
    L=[]; 
    for i in range(25):
        t=i/24; w=.17*math.sin(t*math.pi)**.6*(1+.45*abs(math.sin(t*math.pi*4)))-.03; L.append((t,w))
    v=[];f=[]
    for t,w in L: v+=[(t*.75,-w,.05*math.sin(t*3)+.05),(t*.75,0,.05*math.sin(t*3)),(t*.75,w,.05*math.sin(t*3)+.05)]
    for i in range(24):
        for c in (0,1): f.append((3*i+c,3*i+3+c,3*i+4+c,3*i+1+c))
    o=mesh('hl',v,f,leaf); o.modifiers.new('so','SOLIDIFY').thickness=.03; apply_mods(o); fixn(o); P.append(bake(xf(o,(0,0,.97),(0,-.12,.4 if s>0 else math.pi-.3))))
for a in (0,2.1,4.2): P.append(sphere('by',.12,ired,(.12*math.cos(a),.12*math.sin(a)-.03,1.08),seg=20,rings=12))
finish(P,'pudding',1.2)

# ---- PENGUIN (friend - faces -Y)
pb=mat('peng_black',(.018,.022,.04),.45,coat=.25,normal_img=(furN,.4)); pw=mat('peng_white',(.93,.93,.95),.6,normal_img=(furN,.4))
P=[lathe('b',[(0,-1.0),(.35,-.98),(.58,-.8),(.68,-.45),(.64,-.05),(.52,.32),(.46,.55),(.46,.75),(.38,.98),(.2,1.12),(0,1.16)],pb,48)]
P=[subsurf(P[0],1)]
P.append(sphere('bl',.58,pw,(0,-.15,-.38),(1,.98,1.02),40,28))
for s in (-1,1):
    P.append(sphere('fc',.25,pw,(s*.15,-.25,.72),(1,.95,1.1))); 
    d=Vector((s*.3,-1,.1)).normalized(); P.append(sphere('e',.085,gloss,(s*.17,-.455,.78),seg=20,rings=14)); P.append(sphere('h',.024,eyew,(s*.17-.025,-.535,.82),seg=10,rings=6)); P.append(sphere('blush',.07,mat('blush',(1,.35,.35),.7),(s*.29,-.42,.62),(1,.35,.7),14,8))
    P.append(bake(xf(tube('fl',[(0,0,0),(s*.22,-.03,-.3),(s*.3,-.1,-.68)],[(.1,.16),(.07,.18),(.02,.07)],pb,16,7),(s*.52,0,.25))))
    P.append(sphere('ft',.24,bill,(s*.27,-.28,-1.0),(1,1.35,.35),20,12))
P.append(tube('bk',[(0,-.42,.66),(0,-.58,.64),(0,-.72,.6)],[(.11,.075),(.075,.05),(.012,.01)],bill,14,6,side=(1,0,0)))
P.append(fluff(torus('sc',.46,.11,red,(0,0,.4),scale=(1,1,.9)),.02,6)); P.append(tube('sct',[(.3,-.4,.38),(.34,-.6,.15),(.33,-.64,-.1)],[(.1,.045),(.13,.035),(.14,.03)],red,12,6,side=(1,0,0)))
hat((0,0,1.0),(0,0,.4),.72,P); finish(P,'penguin',1.4)

# ---- SLEIGH (faces +X)
lac=mat('sleigh_red',(.50,.005,.012),.14,.1,coat=1); wal=mat('sleigh_wood',(.16,.055,.02),.4,coat=.4); sack=mat('sack',(.28,.15,.07),.9,normal_img=(cloth,1.5))
sil=catmull([(-1.3,.95),(-1.42,.5),(-1.2,.05),(-.6,-.12),(.3,-.12),(.85,.0),(1.15,.35),(1.2,.75),(1.02,.62),(.8,.35),(.3,.22),(-.1,.28),(-.5,.5),(-.9,.9)],6)
P=[]
for s in (-1,1):
    o=extrude_outline('sd',sil[::-1],.09,lac,.03); P.append(bake(xf(o,(0,s*.55,0))))
    P.append(tube('trim',[(x,s*.61,z) for x,z in sil[::4]],[.03]*len(sil[::4]),gold,8,3))
    P.append(tube('run',[(-1.35,s*.5,-.5),(-.5,s*.5,-.5),(.8,s*.5,-.5),(1.35,s*.5,-.38),(1.6,s*.5,-.05),(1.5,s*.5,.22),(1.32,s*.5,.12)],[.045]*7,gold,10,7))
    for x in (-.9,-.1,.7): P.append(tube('st',[(x,s*.5,-.08),(x+.06,s*.5,-.3),(x,s*.5,-.5)],[.035]*3,gold,8,4))
    P.append(tube('scr',[(-.9,s*.62,.2),(-.5,s*.63,.05),(-.1,s*.63,.12),(.2,s*.63,.03),(.6,s*.62,.12)],[.02,.03,.03,.03,.015],goldR,8,6))
P.append(bake(box('fl',(1.9,1.05,.1),wal,(-.15,0,-.06),bevel=.03))); P.append(bake(box('bk',(.1,1.05,.95),lac,(-1.28,0,.45),(0,-.12,0),bevel=.04))); P.append(bake(box('fr',(.1,1.05,.55),lac,(1.0,0,.3),(0,.3,0),bevel=.04))); P.append(bake(box('seat',(.5,1.0,.12),red,(.1,0,.3),bevel=.05)))
P.append(fluff(bake(xf(tube('sk',[(0,0,0),(0,0,.35),(0,0,.8),(.05,0,1.1),(.08,0,1.22)],[.42,.55,.5,.28,.33],sack,32,7),(-.72,0,.05))),.06,3))
for i,(x,y,z,c) in enumerate(((-.75,.12,1.25,paper),(-.5,-.15,1.2,rib),(-.95,-.1,1.2,blue),(.5,.2,.18,paper),(.55,-.25,.2,blue))):
    P.append(bake(box('g',(.36,.36,.36),c,(x,y,z),(.3*i,.2,.5*i),bevel=.02))); P.append(bake(box('g',(.375,.09,.375),gold,(x,y,z),(.3*i,.2,.5*i)))) 
for s in (-1,1): P.append(sphere('lamp',.09,mat('lamp',(1,.8,.4),.3,emit=(1,.6,.2),es=6),(1.2,s*.55,.86)))
finish(P,'sleigh',1.4)

tot=0
for r in roots: r.data.calc_loop_triangles(); n=len(r.data.loop_triangles); tot+=n; print('TRI',r.name,n,[round(x,2) for x in r.dimensions])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(ASSETS,'targets.glb'),export_format='GLB',use_selection=True,export_image_format='JPEG',export_yup=True,export_animations=False,export_apply=False)
# contact sheet
for i,r in enumerate(roots): r.location=((i%5-2)*3.0,0,1.5-(i//5)*3.3); 
for r in roots:
    if r.name in('duck','sleigh'): r.rotation_euler=(0,0,-.45)
    elif r.name in ('gift','cane','bauble'): r.rotation_euler=(.15,0,.4)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.25,.32,.5,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
for loc,e,c in (((-6,-8,8),900,(1,.85,.65)),((8,-6,3),400,(.6,.75,1)),((0,7,6),700,(1,.7,.5))):
    l=bpy.data.lights.new('a','AREA'); l.energy=e*2; l.size=4; l.color=c; o=link(bpy.data.objects.new('a',l)); o.location=loc; o.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
c=bpy.data.cameras.new('c'); c.lens=60; co=link(bpy.data.objects.new('c',c)); co.location=(0,-26,.3); co.rotation_euler=(math.pi/2,0,0); S.camera=co
S.render.resolution_x=1600; S.render.resolution_y=800; S.cycles.samples=48; S.render.filepath=os.path.join(HERE,'_preview_targets.png'); bpy.ops.render.render(write_still=True)

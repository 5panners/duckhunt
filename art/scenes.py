"""blender -b -P scenes.py -- <village|parlour|aurora> [preview]"""
import sys,os,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
WHICH=sys.argv[sys.argv.index('--')+1]; PREV='preview' in sys.argv
S=reset(); H=1.7; HFOV=60; LIGHTS=[]; SMOKE=[]
def L(p,c,s=1): LIGHTS.append([round(p[0],3),round(p[2]-H,3),round(-p[1],3),*[round(x,2) for x in c],s])
WARM=(1,.55,.2); COLS=[(1,.12,.05),(1,.6,.1),(.1,.9,.25),(.15,.4,1),(1,.2,.7)]
snow=mat('snow',(.86,.90,.97),.55,sss=.25,bump=(9,.35,.06)); snowS=mat('snowS',(.88,.92,.98),.6,sss=.2,bump=(14,.4,.03))
def emis(n,c,s): return mat(n,c,.4,emit=c,es=s)
bulbs=[emis('bulb%d'%i,c,26) for i,c in enumerate(COLS)]; warmb=emis('bulbw',WARM,34)
gold=mat('gold',(1,.62,.16),.2,1); black=mat('iron',(.015,.015,.018),.45,.6)
bark=noise_color(mat('bark',rough=.95,bump=(20,1,.05)),(.05,.028,.016),(.13,.08,.05),14,stretch=(1,1,.2))
def light(kind,loc,e,c,size=1,look=(0,0,0),size_y=None):
    l=bpy.data.lights.new(kind,kind); l.energy=e; l.color=c
    if kind=='AREA':
        l.size=size
        if size_y: l.shape='RECTANGLE'; l.size_y=size_y
    elif kind=='SUN': l.angle=size
    else: l.shadow_soft_size=size
    o=link(bpy.data.objects.new(kind,l)); o.visible_glossy=False; o.visible_camera=False; o.location=loc; o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o

# ---------- fir trees
needle=noise_color(mat('needle',rough=.55,sheen=.2),(.012,.055,.028),(.035,.12,.05),3)
def fir(name,seed,snowy=.75,whorls=26,h=6.0,R=1.75,dens=1.0):
    r=np.random.RandomState(seed); V=[];F=[];MI=[]; nv=0
    ico=sphere('tmp',1,snowS,seg=8,rings=5); iv=np.array([v.co[:] for v in ico.data.vertices]); iff=[tuple(p.vertices) for p in ico.data.polygons]; bpy.data.objects.remove(ico)
    tips=[]
    for w in range(whorls):
        t=w/(whorls-1); z=h*(.09+.89*t); ln=R*(1-t)**.85*(.9+.2*r.rand())+.1; nb=max(5,int(13*(1-t)+5))
        for k in range(nb):
            a=2*math.pi*(k+r.rand()*.7)/nb+w*.7; l=ln*(.8+.35*r.rand()); droop=-.28-.25*(1-t); d=np.array([math.cos(a),math.sin(a)]); sd=np.array([-d[1],d[0],0])
            def P(u): return np.array([d[0]*l*u,d[1]*l*u,z+droop*l*u+.30*l*u*u])
            m=int((44*l+16)*dens); u=r.rand(m)**.75
            for q in u:
                sg=r.choice([-1,1]); tw=(1-q)*l*.42*r.rand(); b=P(q)+sd*sg*tw+[0,0,-.02*tw]
                dirn=np.array([d[0]*.8,d[1]*.8,-.05])+sd*sg*.75+r.randn(3)*.22; dirn/=np.linalg.norm(dirn); nl=.10+.09*r.rand()
                sdn=np.cross(dirn,[0,0,1]); sdn/=np.linalg.norm(sdn)+1e-6
                for ang in (-.7,.0,.7):    # small needle fan
                    e=dirn*math.cos(ang)+sdn*math.sin(ang); wv=np.cross(e,r.randn(3)); wv/=np.linalg.norm(wv)+1e-6
                    V+= [b-wv*.011,b+wv*.011,b+e*nl]; F.append((nv,nv+1,nv+2)); MI.append(0); nv+=3
            tips.append((P(1.0),d))
            if r.rand()<snowy and l>.2:
                for q in (.45,.72,.93):
                    if r.rand()<.85:
                        sc=np.array([l*.2,l*.15*(1.25-q*.6),.045+.05*l*.5])*(.8+.5*r.rand()); vv=iv*sc*(1+.18*r.randn(len(iv),1)); rot=np.array([[d[0],-d[1],0],[d[1],d[0],0],[0,0,1]])
                        vv=vv@rot.T; vv[:,2]+=(vv[:,:2]@d)*(droop+.6*q); c=P(q)+sd*(r.rand()-.5)*l*.22+[0,0,.05]
                        V+=list(vv+c); F+=[tuple(i+nv for i in f) for f in iff]; MI+=[1]*len(iff); nv+=len(iv)
    o=mesh(name,V,F,[needle,snowS],mi=MI); tr=lathe('trunk',[(.13*h/6,0),(.1*h/6,h*.4),(.01,h)],bark,10); 
    o=join([o,tr],name); S.collection.objects.unlink(o); return o,tips
def put(o,loc,s=1,rz=None,sq=1):
    n=bpy.data.objects.new(o.name+'i',o.data); link(n); n.location=loc; n.scale=(s*sq,s*sq,s); n.rotation_euler=(rnd.uniform(-.03,.03),rnd.uniform(-.03,.03),rnd.uniform(0,6.28) if rz is None else rz); return n
def xmastree(loc,h,R,seed=11,snowy=.25,baub=70,lights=170,star=True):
    o,tips=fir('xmas%d'%seed,seed,snowy,34,h,R,1.25); link(o); o.location=loc
    r=random.Random(seed); bm=[mat('xb%d'%i,c,.12,.85,coat=1) for i,c in enumerate([(.8,.01,.02),(1,.6,.12),(.85,.87,.9),(.02,.18,.6)])]
    for i in range(lights):
        p,d=r.choice(tips); f=r.uniform(.55,1.03); q=Vector((p[0]*f+loc[0],p[1]*f+loc[1],p[2]+.02+loc[2]+(1-f)*.1)); s=.018*h/3
        if q.y<loc[1]+R*.4:
            m=warmb if i%3 else bulbs[i%5]; sphere('b',s,m,q,seg=10,rings=6); L(q,WARM if i%3 else COLS[i%5],.5)
    for i in range(baub):
        p,d=r.choice(tips[:int(len(tips)*.9)])
        if p[1]<R*.35: sphere('bb',.052*h/3*r.uniform(.8,1.25),r.choice(bm),(p[0]*.98+loc[0],p[1]*.98+loc[1],p[2]-.07*h/3+loc[2]),seg=20,rings=12)
    if star:
        V=[(0,-.3,0),(0,.3,0)]+[((1 if i%2==0 else .45)*math.cos(math.pi/2+i*math.pi/5),0,(1 if i%2==0 else .45)*math.sin(math.pi/2+i*math.pi/5)) for i in range(10)]
        F=[(0,2+(i+1)%10,2+i) for i in range(10)]+[(1,2+i,2+(i+1)%10) for i in range(10)]
        xf(mesh('star',V,F,mat('starm',(1,.7,.2),.2,1,emit=(1,.6,.15),es=5),smooth=False),(loc[0],loc[1],loc[2]+h+.1*h/3),(0,0,0),.12*h/3); L((loc[0],loc[1]-.1,loc[2]+h+.03*h),(1,.7,.3),3)
def gift(loc,s,c1,c2,rz=0,hh=1):
    a=mat('gp%s'%str(c1),c1,.35,coat=.4); b=mat('gr%s'%str(c2),c2,.3,.4)
    P=[bake(box('g',(1,1,hh),a,(0,0,hh/2),bevel=.02)),bake(box('r',(.18,1.015,hh*1.012),b,(0,0,hh/2))),bake(box('r',(1.015,.18,hh*1.012),b,(0,0,hh/2)))]
    for k in range(5):
        t=k*1.257; d=np.array([math.cos(t),math.sin(t),0]); u=np.array([0,0,1.]); c=np.array([0,0,hh])
        P.append(tube('l',[c,c+d*.16+u*.17,c+d*.34+u*.16,c+d*.3+u*.02,c],[(.03,.01),(.08,.01),(.1,.01),(.07,.01),(.03,.01)],b,8,5,side=(-d[1],d[0],0)))
    return xf(join(P,'gift'),loc,(0,0,rz),s)
GC=[((.55,.01,.02),(1,.7,.25)),((.02,.2,.07),(.8,.03,.04)),((.03,.1,.35),(.85,.87,.9)),((.8,.78,.72),(.6,.01,.02)),((.35,.03,.25),(1,.7,.25))]
def string(a,b,sag,n,size=.045,cols=True,wire=True,lum=.7):
    a,b=Vector(a),Vector(b); P=[a.lerp(b,t)+Vector((0,0,-sag*4*t*(1-t))) for t in np.linspace(0,1,n)]
    if wire: tube('wire',P,[.008]*n,black,5,1)
    for i,p in enumerate(P):
        q=p-Vector((0,0,size*1.3)); sphere('bl',size,bulbs[i%5] if cols else warmb,q,(1,1,1.4),10,8); L(q,COLS[i%5] if cols else WARM,lum)
def world(stops,strength=1,stars=0):
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; nt=w.node_tree; N=nt.nodes.new; bg=nt.nodes['Background']
    g=N('ShaderNodeTexCoord'); sx=N('ShaderNodeSeparateXYZ'); r=N('ShaderNodeValToRGB'); nt.links.new(g.outputs['Generated'],sx.inputs[0]); nt.links.new(sx.outputs[2],r.inputs[0])
    e=r.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for x,(p,c) in zip(e,stops): x.position=p; x.color=(*c,1)
    out=r.outputs[0]
    if stars:
        v=N('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=130; m=N('ShaderNodeMath'); m.operation='LESS_THAN'; m.inputs[1].default_value=.045; nt.links.new(g.outputs['Generated'],v.inputs['Vector']); nt.links.new(v.outputs['Distance'],m.inputs[0])
        q=N('ShaderNodeSeparateColor'); nt.links.new(v.outputs['Color'],q.inputs[0]); pw=N('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=5; nt.links.new(q.outputs[0],pw.inputs[0])
        mu=N('ShaderNodeMath'); mu.operation='MULTIPLY'; nt.links.new(m.outputs[0],mu.inputs[0]); nt.links.new(pw.outputs[0],mu.inputs[1]); fa=N('ShaderNodeMath'); fa.operation='MULTIPLY'; fa.inputs[1].default_value=stars; nt.links.new(mu.outputs[0],fa.inputs[0])
        ad=N('ShaderNodeVectorMath'); ad.operation='ADD'; nt.links.new(out,ad.inputs[0]); nt.links.new(fa.outputs[0],ad.inputs[1]); out=ad.outputs[0]
    nt.links.new(out,bg.inputs[0]); bg.inputs[1].default_value=strength
def terrain(hf,x0,x1,y0,y1,nx,ny,m):
    X=np.linspace(x0,x1,nx); Y=y0+(y1-y0)*np.linspace(0,1,ny)**1.7
    V=[(x,y,hf(x,y)) for y in Y for x in X]; F=[(j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i) for j in range(ny-1) for i in range(nx-1)]
    return mesh('ground',V,F,m)
def mountains(y,w,h,base,seed,m,n=260,rows=70,depth=60):
    V=[];F=[]
    for j in range(rows):
        t=j/(rows-1)
        for i in range(n):
            x=(i/(n-1)-.5)*w; p=Vector((x*.011+seed,t*1.3,seed)); r=0;a=1;f=1
            for o in range(7): r+=a*(1-abs(noise.noise(p*f*1.7+Vector((o*7,0,0)))) *2); a*=.5; f*=2.05
            V.append((x,y+t*depth,base+max(0,h*(r*.55-.05))*math.sin(min(1,t*1.15)*math.pi/2)))
    for j in range(rows-1):
        for i in range(n-1): F.append((j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i))
    return mesh('mtn',V,F,m)
def rockmat():
    m=mat('rock',rough=.8,bump=(.5,.8,.6)); nt=m.node_tree; b=nt.nodes['Principled BSDF']; N=nt.nodes.new
    g=N('ShaderNodeNewGeometry'); s=N('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Normal'],s.inputs[0]); t=N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=.25; t.inputs['Detail'].default_value=9
    c=N('ShaderNodeTexCoord'); nt.links.new(c.outputs['Object'],t.inputs['Vector']); a=N('ShaderNodeMath'); a.operation='MULTIPLY_ADD'; a.inputs[1].default_value=.7; nt.links.new(t.outputs[0],a.inputs[0]); nt.links.new(s.outputs[2],a.inputs[2])
    r=N('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.83; r.color_ramp.elements[1].position=.97; r.color_ramp.elements[0].color=(.05,.06,.085,1); r.color_ramp.elements[1].color=(.8,.86,.96,1); nt.links.new(a.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color']); return m
def snowblob(loc,sc,seed=0): return fluff(sphere('sb',1,snow,loc,sc,40,24),.09*min(sc),2.0/max(sc),seed)
def lamp(loc,h=3.1,e=85):
    x,y,z=loc
    xf(lathe('post',[(.16,0),(.16,.12),(.09,.2),(.06,.35),(.045,.6),(.04,h-.35),(.08,h-.3),(.05,h-.2)],black,16),loc)
    gl=mat('glass_lamp',(1,.8,.5),.3,emit=(1,.55,.2),es=16); xf(lathe('lh',[(0,h-.2),(.1,h-.2),(.17,h+.18),(0,h+.18)],gl,6),loc)
    xf(lathe('lt',[(.24,h+.17),(.22,h+.2),(.05,h+.36),(0,h+.45)],black,6),loc); sphere('ls',.2,snowS,(x,y,z+h+.27),(1,1,.45),20,12)
    for k in range(6): a=k*math.pi/3; tube('lb',[(x+.105*math.cos(a),y+.105*math.sin(a),z+h-.2),(x+.18*math.cos(a),y+.18*math.sin(a),z+h+.18)],[.012,.012],black,6,1)
    light('POINT',(x,y-.35,z+h),e,WARM,.15); L((x,y-.2,z+h),WARM,3.5)
    bake(torus('wr',.17,.05,needle,(x,y-.08,z+h-.62),(math.pi/2,0,0),24,8)); sphere('wb',.05,mat('bow',(.7,.01,.02),.4),(x,y-.15,z+h-.78),seg=12,rings=8)

# ---------- cottage
def cottage(loc,rz,w,d,h,wall,stone=False,lit=1,seed=0,lights=True):
    r=random.Random(seed); P=[]; before=set(bpy.data.objects); lb=len(LIGHTS); sb=len(SMOKE)
    wm=mat('wall%d'%seed,wall,.85,bump=(16,.8,.05)); noise_color(wm,tuple(c*.65 for c in wall),wall,3)
    wood=noise_color(mat('beam',rough=.8,bump=(20,.8,.03)),(.045,.022,.012),(.11,.055,.03),9,stretch=(1,1,.3)); stn=noise_color(mat('stone',rough=.9,bump=(5,1,.12)),(.10,.09,.09),(.28,.26,.25),5)
    trim=mat('trim',(.7,.66,.6),.6); pitch=h*.95; ov=.38
    # body as pentagon prism (gable faces front -Y)
    v=[(-w/2,-d/2,0),(w/2,-d/2,0),(w/2,-d/2,h),(0,-d/2,h+pitch),(-w/2,-d/2,h)]; v+= [(x,d/2,z) for x,_,z in v]
    mesh('body',v,[(0,1,2,3,4),(9,8,7,6,5),(1,6,7,2),(5,0,4,9),(2,7,8,3),(3,8,9,4)],wm,smooth=False)
    box('pl',(w+.16,d+.16,.45),stn,(0,0,.2),bevel=.04)
    slope=math.atan2(pitch,w/2); sl=math.hypot(pitch,w/2)+ov
    for s in (-1,1):
        c=Vector((s*(w/4+ov*.5*math.cos(slope)),0,h+pitch/2-ov*.5*math.sin(slope)))
        box('rf',(sl,d+.7,.12),wood,c+Vector((0,0,.05)),(0,s*slope,0))
        n=Vector((s*math.sin(slope),0,math.cos(slope)))
        o=box('sn',(sl+.1,d+.82,.30),snow,(0,0,0),bevel=.13,seg=4); m=o.modifiers.new('s','SUBSURF'); m.subdivision_type='SIMPLE'; m.levels=3; apply_mods(o); fluff(o,.07,1.7,seed+s); xf(o,c+n*.24,(0,s*slope,0))
        tube('barge',[(s*(w/2+ov*.9),-d/2-.34,h-ov*1.15),(0,-d/2-.34,h+pitch+.03)],[(.05,.1)]*2,trim,4,1)
        if lights:
            a=Vector((s*(w/2+ov*.85),-d/2-.43,h-ov*1.0)); b=Vector((0,-d/2-.43,h+pitch+.06)); string(a,b,.03,int(sl/.24),.042)
        for i in range(int(d/.16)):   # icicles on eaves
            y=-d/2-.3+i*.16+r.random()*.1; ll=r.uniform(.08,.38); x=s*(w/2+ov*.88); z=h-ov*math.tan(slope)*.88+.02
            tube('ic',[(x,y,z),(x,y,z-ll)],[.026,.003],mat('ice',(.8,.92,1),.05,trans=.85),6,1)
    snowblob((0,0,h+pitch+.22),(.25,d/2+.42,.16),seed)
    for x in (-w/2,w/2): box('bm',(.16,.16,h),wood,(x,-d/2-.02,h/2))
    box('bm',(w+.1,.14,.16),wood,(0,-d/2-.03,h))
    if not stone:
        for s in (-1,1): tube('br',[(s*w*.08,-d/2-.05,h),(s*w*.26,-d/2-.05,h+pitch*.46)],[(.07,.07)]*2,wood,4,1)
        box('bm',(.14,.12,pitch*.9),wood,(0,-d/2-.03,h+pitch*.45))
    glass=mat('win%d'%(r.randint(0,2)),(1,.62,.28),.2,emit=[(1,.50,.16),(1,.58,.22),(1,.44,.12)][r.randint(0,2)],es=5.5); nt=glass.node_tree
    if not any(n.type=='TEX_NOISE' for n in nt.nodes):
        t=nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=2.2; q=nt.nodes.new('ShaderNodeMapRange'); q.inputs[1].default_value=.3;q.inputs[2].default_value=.7;q.inputs[3].default_value=.7;q.inputs[4].default_value=3.2
        c=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(c.outputs['Object'],t.inputs['Vector']); nt.links.new(t.outputs[0],q.inputs[0]); nt.links.new(q.outputs[0],nt.nodes['Principled BSDF'].inputs['Emission Strength'])
    def window(x,y,z,ww,hh,side=0):
        g0=set(bpy.data.objects)
        box('gl',(ww,.04,hh),glass,(0,0,0))
        for q in (-1,1): box('fr',(.07,.1,hh+.12),trim,(q*(ww/2+.02),-.03,0)); box('fr',(ww+.14,.1,.07),trim,(0,-.03,q*(hh/2+.02))); box('sh',(ww*.45,.05,hh+.08),mat('shutter%d'%(seed%3),[(.03,.14,.08),(.35,.02,.02),(.04,.09,.2)][seed%3],.6),(q*(ww*.75+.07),-.03,0),bevel=.01)
        box('mu',(.035,.07,hh),trim,(0,-.03,0)); [box('mu',(ww,.07,.035),trim,(0,-.03,hh*k)) for k in (-.17,.17)]
        box('sill',(ww+.3,.2,.06),trim,(0,-.1,-hh/2-.07)); snowblob((0,-.11,-hh/2-.01),(ww/2+.12,.1,.06),seed)
        M=Matrix.Translation((x,y,z))@Matrix.Rotation(side,4,'Z')
        bpy.context.view_layer.update()
        for o in set(bpy.data.objects)-g0: o.matrix_world=M@o.matrix_world
    zz=h*.52
    window(-w*.28,-d/2-.02,zz,w*.17,h*.36); window(w*.28,-d/2-.02,zz,w*.17,h*.36); window(0,-d/2-.09,h+pitch*.33,w*.14,h*.3)
    for s in (-1,1): window(s*(w/2+.02),-d*.18,zz,w*.17,h*.36,s*math.pi/2)
    dc=[(.35,.015,.02),(.02,.13,.06),(.05,.10,.22)][seed%3]; box('door',(w*.19,.1,h*.72),mat('door%d'%(seed%3),dc,.45,coat=.3,bump=(18,.3,.02)),(0,-d/2-.05,h*.38),bevel=.015)
    for q in (-1,1): box('dj',(.09,.14,h*.76),trim,(q*w*.108,-d/2-.05,h*.38))
    box('dt',(w*.27,.16,.1),trim,(0,-d/2-.06,h*.77)); snowblob((0,-d/2-.08,h*.79+.03),(w*.14,.12,.07)); sphere('kn',.03,gold,(w*.065,-d/2-.13,h*.36),seg=10,rings=6)
    fluff(torus('wr',w*.055,w*.02,needle,(0,-d/2-.14,h*.55),(math.pi/2,0,0),32,10),.04,14); sphere('bw',.045,mat('bow',(.7,.01,.02),.4),(0,-d/2-.19,h*.55-w*.055),(1.5,1,1),12,8)
    box('step',(w*.32,.5,.14),stn,(0,-d/2-.35,.08),bevel=.03)
    cx=w*.24; cz=h+pitch*.95; box('ch',(.55,.55,pitch*.95),stn,(cx,d*.12,h+pitch*.72),bevel=.02); box('cc',(.68,.68,.1),stn,(cx,d*.12,h+pitch*1.2),bevel=.02); snowblob((cx,d*.12,h+pitch*1.22+.07),(.34,.34,.11)); SMOKE.append([cx,d*.12,h+pitch*1.25+.12])
    light('AREA',(0,-d/2-.7,h*.6),7*lit*w,(1,.5,.18),w*.7,(0,-d/2-5,-1.5))
    for q in (-1,1): snowblob((q*w*.36,-d/2-.25,.02),(w*.2,.35,.2),seed+q)
    M=Matrix.Translation(loc)@Matrix.Rotation(rz,4,'Z'); bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-before: o.matrix_world=M@o.matrix_world
    for i in range(lb,len(LIGHTS)):
        l=LIGHTS[i]; q=M@Vector((l[0],-l[2],l[1]+H)); l[0:3]=[round(q.x,3),round(q.z-H,3),round(-q.y,3)]
    for i in range(sb,len(SMOKE)): q=M@Vector(SMOKE[i]); SMOKE[i]=[round(q.x,2),round(q.z-H,2),round(-q.y,2)]

def village():
    world([(0,(.16,.13,.2)),(.02,(1.0,.42,.25)),(.07,(.62,.28,.34)),(.16,(.20,.16,.36)),(.34,(.045,.07,.21)),(1,(.012,.022,.08))],.5,9)
    path=lambda y: .9*math.sin(y*.16+.4)
    def hf(x,y):
        z=.02*max(0,y-6)+.0042*max(0,y-14)**1.7+.16*noise.noise(Vector((x*.23,y*.23,1)))+.05*noise.noise(Vector((x*.9,y*.9,4))); z+=.012*max(0,abs(x)-4)**1.6*(y>0)
        dp=abs(x-path(y)); return z-.13*math.exp(-(dp/1.0)**4)*(1+.35*noise.noise(Vector((x*2.6,y*2.6,9))))
    terrain(hf,-48,48,-14,90,360,330,snow)
    mt=rockmat(); mountains(105,260,30,4,3.3,mt); mountains(150,360,52,2,8.1,mt)
    HS=[(-7.4,15.5,.42,4.4,4.2,2.5,(.62,.50,.36),0),(7.6,16.5,-.42,4.6,4.4,2.6,(.50,.13,.09),1),(-12.8,25,.35,5,4.6,2.8,(.36,.42,.48),2),(12.6,26,-.32,5,4.4,2.7,(.66,.56,.38),3),(-5.6,30,.16,4.6,4.4,2.7,(.55,.20,.12),4),(6.2,32,-.15,4.8,4.4,2.8,(.52,.52,.50),5),(-16.5,40,.2,5.4,5,3,(.60,.45,.30),6),(16,42,-.2,5.4,5,3,(.42,.16,.12),7)]
    for x,y,rz,w,d,h,c,s in HS: cottage((x,y,hf(x,y)-.12),rz,w,d,h,c,seed=s,lights=s<6,stone=s%3==2)
    # church
    x,y=0.6,47; z=hf(x,y)-.2; cottage((x,y,z),0,6,8,4.2,(.55,.53,.52),stone=True,seed=8,lights=False)
    st=bpy.data.materials['stone']; box('tw',(2.7,2.7,10),st,(x,y-4.2,z+5)); 
    lathe('sp',[(2.05,0),(1.95,.25),(.05,6.4),(0,6.5)],snow,4).matrix_world=Matrix.Translation((x,y-4.2,z+10))@Matrix.Rotation(math.pi/4,4,'Z'); xf(sphere('clk',.75,emis('clock',(1,.75,.4),3),seg=32),(x,y-5.56,z+7.6),(0,0,0),(1,.08,1)); torus('cr',.8,.08,black,(x,y-5.62,z+7.6),(math.pi/2,0,0))
    for a,l in ((.5,.6),(2.4,.42)): tube('hand',[(x,y-5.68,z+7.6),(x+math.sin(a)*l,y-5.68,z+7.6+math.cos(a)*l)],[.05,.03],black,6,1)
    tube('x',[(x,y-4.2,z+16.4),(x,y-4.2,z+17.6)],[.07,.05],gold,6,1); L((x,y-4.2,z+17.6),(1,.7,.3),2.5)
    xmastree((1.0,21.5,hf(1,21.5)-.1),6.6,2.0,snowy=.45,baub=90,lights=260); light('POINT',(1,18.6,2),130,WARM,1.2)
    F=[fir('firA',1)[0],fir('firB',2,.9,24,6.6,1.6)[0],fir('firC',3,.6,22,5.2,1.7)[0]]
    r=random.Random(5)
    for x,y,s in ((-10.6,11,1.15),(-13.2,14.5,1.4),(11.2,11.5,1.25),(14.4,15,1.5),(-12,19,1.2),(12.4,20.5,1.3),(-3.6,38,1.3),(-9.5,33,1.3),(10,35,1.4)): put(r.choice(F),(x,y,hf(x,y)-.1),s)
    for i in range(230):
        y=r.uniform(42,84); x=r.uniform(-46,46)
        if abs(x)<4.5 and y<56: continue
        put(r.choice(F),(x,y,hf(x,y)-.2),r.uniform(.9,1.7))
    for x,y in ((-3.3,10.5),(3.9,13.5),(-3.0,19),(4.2,24.5),(-2.2,29)): lamp((x,y,hf(x,y)-.05))
    a=[( -3.3,10.5,hf(-3.3,10.5)+2.9),(3.9,13.5,hf(3.9,13.5)+2.9),(-3.0,19,hf(-3,19)+2.9),(4.2,24.5,hf(4.2,24.5)+2.9)]
    for p,q in zip(a,a[1:]): string(p,q,.55,26,.05)
    # split-rail fence, foreground
    wd=noise_color(mat('rail',rough=.9,bump=(18,1,.04)),(.07,.045,.03),(.2,.14,.1),8)
    for s in (-1,1):
        Q=[(s*(2.3+i*1.45),6.6+i*.42) for i in range(6)]
        for i,(x,y) in enumerate(Q):
            z=hf(x,y); tube('po',[(x,y,z-.2),(x+.01,y,z+.95)],[.085,.075],wd,9,2); snowblob((x,y,z+.98),(.12,.12,.075),i)
            if i:
                x0,y0=Q[i-1]; z0=hf(x0,y0)
                for k in (.38,.74): tube('ra',[(x0,y0,z0+k+r.uniform(-.03,.03)),((x+x0)/2,(y+y0)/2,(z+z0)/2+k-.02),(x,y,z+k+r.uniform(-.03,.03))],[.05,.055,.05],wd,8,3); 
                tube('rs',[(x0,y0,z0+.80),((x+x0)/2,(y+y0)/2,(z+z0)/2+.80),(x,y,z+.80)],[(.05,.03),(.06,.04),(.05,.03)],snowS,8,4)
        string((Q[0][0],Q[0][1]-.1,hf(*Q[0])+.93),(Q[2][0],Q[2][1]-.1,hf(*Q[2])+.93),.18,14,.035)
    for i,(x,y,s) in enumerate(((-2.75,6.1,.55),(-3.35,6.35,.42),(-2.95,5.7,.33),(2.9,6.0,.5),(3.5,6.3,.6),(3.25,5.6,.34))): gift((x,y,hf(x,y)-.04),s,*GC[i%5],r.uniform(-.6,.6),r.uniform(.7,1))
    light('SUN',(-30,-20,28),.55,(.55,.68,1),.06); light('AREA',(0,-7,7),50,(1,.62,.42),7,(0,9,1))
    m=sphere('moon',2.6,emis('moon',(1,.94,.82),2.2),(-46,140,62),seg=40)
    return dict(haze=(.17,.11,.19),hz=(30,170,.62))

def parlour():
    world([(0,(.02,.03,.06)),(1,(.03,.05,.12))],1)
    wood=noise_color(mat('floor',rough=.28,coat=.35,bump=(10,.12,.02)),(.13,.05,.02),(.33,.15,.06),4,stretch=(.25,5,1))
    dk=noise_color(mat('oak',rough=.4,coat=.25,bump=(12,.3,.02)),(.05,.02,.009),(.16,.07,.03),5,stretch=(1,1,6))
    paint=mat('panel',(.045,.13,.10),.5,bump=(30,.05,.01)); wallp=noise_color(mat('paper',rough=.7),(.17,.03,.03),(.24,.045,.04),1.5); cream=mat('cream',(.75,.68,.56),.55)
    W=7.6; Y=11.0; T=5.6
    for i in range(34): box('pl',(.44,20,.06),wood,((i-16.5)*.45,2,-.03+.002*(i%3)),bevel=.006,seg=1)
    box('back',(2*W,.2,T),wallp,(0,Y+.1,T/2)); [box('sd',(.2,22,T),wallp,(s*W,1,T/2)) for s in (-1,1)]; box('ceil',(2*W,22,.2),cream,(0,1,T+.1)); box('bh',(2*W,.2,T),wallp,(0,-9,T/2))
    for i in range(5): box('beam',(.32,20,.36),dk,((i-2)*3.0,2,T-.18),bevel=.03)
    for i in range(13):
        x=-W+.6+i*1.17; box('wp',(1.0,.07,1.15),paint,(x,Y-.03,.78),bevel=.03); box('wi',(.78,.05,.9),paint,(x,Y-.09,.78),bevel=.04)
    box('rail',(2*W,.16,.1),dk,(0,Y-.06,1.45),bevel=.03); box('sk',(2*W,.1,.22),dk,(0,Y-.05,.11)); box('cor',(2*W,.2,.22),cream,(0,Y-.05,T-.3),bevel=.06)
    # fireplace
    r=random.Random(3); bk=[noise_color(mat('brick%d'%i,rough=.9,bump=(12,1,.04)),tuple(c*.6 for c in c0),c0,6) for i,c0 in enumerate([(.42,.13,.08),(.34,.10,.07),(.50,.19,.11)])]; soot=mat('soot',(.02,.016,.014),.95)
    fy=Y-1.1; fw=2.0; fh=1.75
    mo=mat('mortar',(.35,.31,.27),.95); [box('mort',(1.0,1.0,2.6),mo,(q*(fw/2+.5),Y-.45,1.3)) for q in (-1,1)]; box('mort',(fw,1.0,2.6-fh),mo,(0,Y-.45,fh+(2.6-fh)/2)); box('open',(fw,.06,fh),soot,(0,Y-.17,fh/2)); [box('open',(.05,.86,fh),soot,(q*(fw/2-.02),Y-.5,fh/2)) for q in (-1,1)]; box('open',(fw,.86,.05),soot,(0,Y-.5,fh)); [tube('grate',[(q*.12,fy+.18,.12),(q*.12,fy+.16,.42)],[.018,.014],black,8,1) for q in range(-5,6)]; 
    for row in range(17):
        for k in range(-5,6):
            x=k*.38+(row%2)*.19; z=.08+row*.153
            if abs(x)>1.9 or (abs(x)<fw/2+.12 and z<fh+.02): continue
            box('b',(.355,.14,.132),r.choice(bk),(x,fy+.12+r.uniform(-.012,.012),z),bevel=.014,seg=2)
    for k in range(-7,8): a=k*.1; box('kv',(.135,.17,.34),bk[k%3],(math.sin(a)*3.0*.42*1.25,fy+.08,fh+.05+(math.cos(a)-.75)*.55),(0,a*.9,0),bevel=.014,seg=2)
    box('cb',(4.0,.9,T-2.6),wallp,(0,Y-.4,2.6+(T-2.6)/2)); box('man',(4.7,.62,.17),dk,(0,fy-.02,2.68),bevel=.03); box('man2',(4.45,.5,.13),dk,(0,fy+.03,2.53),bevel=.03); [box('corb',(.24,.42,.42),dk,(s*1.95,fy+.02,2.27),bevel=.05) for s in (-1,1)]
    box('hearth',(3.9,1.0,.12),mat('slate',(.09,.09,.10),.5,bump=(6,.5,.04)),(0,fy-.42,.06),bevel=.03)
    for i,(x,y,z,a) in enumerate(((-.35,0,.3,.08),(.32,-.08,.3,-.1),(0,.05,.5,.35),(.05,-.2,.24,0))): tube('log',[(x-.5*math.cos(a),fy+.45+y-.5*math.sin(a)*.5,z),(x+.5*math.cos(a),fy+.45+y+.5*math.sin(a)*.5,z+.04)],[.11,.1],bark,12,2)
    fl=mat('flame',(1,.4,.08),.5,emit=(1,.30,.05),es=22); fl2=mat('flame2',(1,.7,.3),.5,emit=(1,.55,.16),es=42)
    for i in range(13):
        x=(i-6)*.105+r.uniform(-.04,.04); hh=r.uniform(.35,.95)*(1-abs(i-6)*.09); y=fy+.42+r.uniform(-.13,.13)
        tube('fl',[(x,y,.42),(x+.05,y,.45+hh*.3),(x-.04,y,.45+hh*.65),(x+.03,y,.45+hh)],[(.05,.04),(.1,.06),(.05,.03),(.003,.003)],fl2 if i%3==1 else fl,10,6); 
    light('POINT',(0,fy-.1,.7),260,(1,.40,.10),.3); 
    for i in range(6): L((r.uniform(-.5,.5),fy+.2,r.uniform(.5,1.1)),(1,.4,.1),4)
    red=mat('stk',(.55,.012,.02),.85,sheen=.6,bump=(60,.4,.01)); grn=mat('stk2',(.02,.2,.08),.85,sheen=.6,bump=(60,.4,.01)); fur=mat('fur',(.9,.88,.84),.95,sheen=.5,bump=(40,1,.03))
    for i,x in enumerate((-1.5,-.75,0,.75,1.5)):
        y=fy-.34; z=2.52; tube('stk',[(x,y,z-.1),(x,y,z-.5),(x+.02,y,z-.72),(x+.16,y,z-.86),(x+.34,y,z-.88)],[(.13,.08),(.12,.09),(.13,.1),(.12,.09),(.05,.05)],red if i%2==0 else grn,18,7,side=(1,0,0)); fluff(sphere('cuff',.17,fur,(x,y,z-.1),(1,.7,.55),24,14),.03,12)
    # mantel garland + candles
    g=[]; rr=np.random.RandomState(4); V=[];F=[];n=0
    def garland(pts,rad,cnt):
        C=catmull(pts,16); V=[];F=[]
        for i in range(cnt):
            q=C[rr.randint(len(C))]; d=rr.randn(3); d/=np.linalg.norm(d); e=np.cross(d,rr.randn(3)); e/=np.linalg.norm(e); b=q+d*rad*.25*rr.rand(); V+=[b-e*.012,b+e*.012,b+d*rad*(.7+.5*rr.rand())]; F.append((3*i,3*i+1,3*i+2))
        mesh('gar',V,F,needle)
        for i in range(0,len(C),4):
            c=C[i]+np.array([rr.uniform(-.05,.05),-rad*.8,rr.uniform(-.06,.06)]); sphere('gb',.028,warmb,c,seg=10,rings=6); L(c,WARM,.7)
        for i in range(2,len(C),9): sphere('gx',.065,(mat('gr',(.7,.01,.02),.12,.8,coat=1),gold)[(i//9)%2],C[i]+np.array([0,-rad*.85,-.03]),seg=20,rings=12)
    garland([(-2.3,fy-.25,2.8),(-1.5,fy-.28,2.76),(-.75,fy-.28,2.84),(0,fy-.28,2.76),(.75,fy-.28,2.84),(1.5,fy-.28,2.76),(2.3,fy-.25,2.8)],.17,9000)
    for s in (-1,1): garland([(s*2.32,fy-.25,2.8),(s*2.42,fy-.27,2.4),(s*2.38,fy-.25,1.9),(s*2.42,fy-.25,1.4)],.14,4000)
    cf=emis('cflame',(1,.55,.15),60)
    for x,h in ((-2.0,.5),(-1.72,.36),(2.0,.5),(1.72,.34),(-.95,.3),(.95,.3)): lathe('cd',[(0,0),(.055,0),(.055,h),(.04,h+.01),(0,h-.01)],mat('wax',(.85,.76,.62),.5,sss=.4),20).location=(x,fy+.05,2.77); sphere('cf',.024,cf,(x,fy+.05,2.77+h+.07),(1,1,2.3),10,8); L((x,fy,2.77+h+.07),(1,.6,.2),2); light('POINT',(x,fy-.15,2.8+h+.1),6,WARM,.05)
    fluff(torus('wreath',.62,.17,needle,(0,Y-.98,4.15),(math.pi/2,0,0),64,14),.14,9); garlandC=[(math.cos(a)*.62,Y-1.0,4.15+math.sin(a)*.62) for a in np.linspace(0,6.28,14)]; garland(garlandC,.2,9000)
    for s in (-1,1): tube('bow',[(0,Y-1.25,3.5),(s*.2,Y-1.3,3.68),(s*.38,Y-1.28,3.6),(s*.34,Y-1.28,3.4),(0,Y-1.25,3.5)],[(.03,.03),(.1,.02),(.13,.02),(.1,.02),(.03,.03)],red,10,6,side=(0,0,1)); tube('bt',[(0,Y-1.26,3.5),(s*.1,Y-1.28,3.25),(s*.2,Y-1.27,2.98)],[(.03,.02),(.07,.015),(.09,.015)],red,8,5,side=(1,0,0))
    # tree
    xmastree((-4.5,8.7,.32),4.5,1.45,seed=12,snowy=0,baub=130,lights=230); light('POINT',(-4.0,6.9,2.2),45,WARM,.6); lathe('skirt',[(0,.42),(.25,.4),(1.25,.05),(1.35,.02)],red,48).location=(-4.5,8.7,0)
    for i in range(15):
        a=r.uniform(-.2,3.3); d=r.uniform(1.0,1.9); gift((-4.5+d*math.cos(a),8.7-d*math.sin(a)*1.0,.03),r.uniform(.35,.62),*GC[i%5],r.uniform(-1,1),r.uniform(.5,1))
    # window with night snow
    for cx in (4.7,):
        nightm=mat('night',(.02,.05,.15),.2,emit=(.05,.11,.34),es=.55); box('nw',(2.1,.04,2.5),nightm,(cx,Y-.02,2.95)); 
        for q in (-1,1): box('wf',(.12,.16,2.7),cream,(cx+q*1.08,Y-.08,2.95),bevel=.02); box('wf',(2.3,.16,.12),cream,(cx,Y-.08,2.95+q*1.28),bevel=.02); tube('cur',[(cx+q*1.55,Y-.2,4.5),(cx+q*1.5,Y-.2,3.2),(cx+q*1.42,Y-.22,2.3),(cx+q*1.6,Y-.2,.4)],[(.55,.09),(.42,.1),(.25,.1),(.42,.1)],mat('velv',(.40,.012,.025),.8,sheen=.8),48,8,side=(1,0,0))
        [box('mu',(.05,.1,2.5),cream,(cx+k*.7,Y-.06,2.95)) for k in (-.5,.5)]; [box('mu',(2.1,.1,.05),cream,(cx,Y-.06,2.95+k)) for k in (-.42,.42)]
        tube('rod',[(cx-2.2,Y-.22,4.52),(cx+2.2,Y-.22,4.52)],[.04,.04],gold,12,1); snowblob((cx,Y-.1,1.75),(1.05,.05,.13)); box('sill',(2.5,.35,.08),cream,(cx,Y-.15,1.62),bevel=.02); light('AREA',(cx,Y-.4,3),26,(.35,.55,1),2,(cx-1,4,0))
    string((cx-1.1,Y-.25,4.15),(cx+1.1,Y-.25,4.15),.25,18,.04)
    # armchair
    lea=noise_color(mat('leather',rough=.38,coat=.2,bump=(35,.25,.015)),(.10,.022,.012),(.20,.05,.025),5); b0=set(bpy.data.objects)
    box('s',(1.15,1.1,.42),lea,(0,0,.45),bevel=.12,seg=5); box('c',(1.0,1.0,.24),lea,(0,-.08,.72),bevel=.1,seg=5); box('bk',(1.2,.34,1.35),lea,(0,.5,1.1),(-.14,0,0),bevel=.15,seg=6)
    for q in (-1,1): box('ar',(.28,1.15,.62),lea,(q*.62,-.02,.75),bevel=.12,seg=6); box('wg',(.2,.5,.75),lea,(q*.6,.34,1.35),(-.1,0,0),bevel=.09,seg=5); [lathe('lg',[(.03,0),(.05,.25)],dk,10).__setattr__('location',(q*.5,yy,0)) for yy in (-.45,.45)]
    box('thr',(.6,.07,.8),red,(.1,.32,1.35),(-.14,0,.0),bevel=.03); sphere('cush',.32,mat('cush',(.7,.62,.5),.9,sheen=.4,bump=(50,.6,.02)),(-.1,.12,1.05),(1,.42,1),24,16)
    M=Matrix.Translation((3.5,7.4,0))@Matrix.Rotation(-.75,4,'Z'); bpy.context.view_layer.update()
    for o in set(bpy.data.objects)-b0: o.matrix_world=M@o.matrix_world
    # side table, lamp, cookies
    lathe('tb',[(0,.78),(.42,.78),(.44,.75),(.42,.72),(.06,.7),(.05,.15),(.25,.04),(.27,0),(0,0)],dk,40).location=(5.1,8.2,0); lathe('lmpb',[(0,0),(.16,.01),(.17,.05),(.05,.12),(.09,.3),(.03,.5),(.03,.62)],gold,32).location=(5.1,8.3,.78); lathe('shade',[(.3,.5),(.2,.95)],mat('shade',(1,.8,.55),.8,emit=(1,.55,.22),es=3.5),40).location=(5.1,8.3,.78); light('POINT',(5.1,8.3,1.5),55,WARM,.12); L((5.1,8.0,1.5),WARM,2.5)
    # bookshelf left of the window
    # rug
    ru=mat('rug',(.38,.03,.03),.95,sheen=.5,bump=(70,.8,.02)); xf(sphere('rug',1,ru,seg=72,rings=8),(0,6.6,.01),(0,0,0),(2.9,1.75,.035)); 
    for q,c in ((.93,(.75,.6,.35)),(.84,(.03,.16,.1)),(.5,(.75,.6,.35))): torus('rr',1,.018,mat('rug%s'%q,c,.95,sheen=.4),(0,6.6,.035),(0,0,0),96,6,scale=(2.9*q,1.75*q,.5))
    # nutcrackers beside the hearth
    for s in (-1,1):
        x=s*2.55; y=fy-.35; hm=mat('nred',(.6,.015,.02),.3,coat=.6); 
        for q in (-1,1): lathe('lg',[(0,0),(.1,0),(.09,.1),(.07,.12),(.075,.55),(0,.55)],black if 0 else mat('nblk',(.01,.01,.012),.25,coat=.8),16).location=(x+q*.09,y,.0); lathe('arm',[(0,0),(.055,.02),(.06,.45),(0,.5)],hm,14).location=(x+q*.24,y,.62)
        lathe('bd',[(0,.5),(.2,.52),(.17,.8),(.2,1.1),(.12,1.15),(0,1.15)],hm,28).location=(x,y,0); lathe('blt',[(.19,.76),(.2,.78),(.19,.84),(.17,.85)],gold,28).location=(x,y,0); sphere('hd',.145,mat('skin',(.85,.55,.38),.35,coat=.4),(x,y,1.27),(1,1,1.1),24,16); lathe('ht',[(.15,1.36),(.16,1.38),(.15,1.75),(.14,1.78),(0,1.79)],mat('nblk',(.01,.01,.012),.25,coat=.8),28).location=(x,y,0); lathe('hb',[(.155,1.4),(.165,1.41),(.163,1.46),(.15,1.47)],gold,28).location=(x,y,0); sphere('brd',.1,fur,(x,y-.09,1.17),(1,.6,1.2),16,12); [sphere('ey',.018,black,(x+q*.055,y-.135,1.31),seg=8,rings=6) for q in (-1,1)]; [sphere('bt',.022,gold,(x+q*.06,y-.185,z),seg=10,rings=6) for q in (-1,1) for z in (.93,1.02)]
    # toys foreground: train + blocks
    for i,(c,x) in enumerate((((.6,.02,.02),-1.55),((.03,.22,.08),-.9),((.04,.12,.4),-.25),((.7,.4,.05),.4))):
        y=5.0-.12*x; cm=mat('tr%d'%i,c,.25,coat=.7); box('car',(.5,.3,.24),cm,(x,y,.24),bevel=.03); [bake(xf(torus('wh',.075,.025,mat('whl',(.02,.02,.02),.4),seg=20,sides=8),(x+a,y+b,.09),(math.pi/2,0,0))) for a in (-.15,.15) for b in (-.16,.16)]
        if i==3: tube('boil',[(x-.1,y,.45),(x+.28,y,.45)],[.13,.13],cm,24,1); box('cab',(.2,.3,.34),mat('tr0',c),(x-.15,y,.5),bevel=.03); lathe('chm',[(.035,0),(.04,.12),(.065,.2),(0,.2)],gold,16).location=(x+.17,y,.56)
        else: [sphere('tb',.085,gold if k%2 else mat('gr',(.7,.01,.02),.12,.8,coat=1),(x-.13+k*.13,y,.4),seg=16,rings=10) for k in range(3)]
    light('AREA',(0,-1,5),210,(1,.72,.48),5,(0,8,1.2)); light('AREA',(-6,3,4.6),70,(1,.6,.35),3,(-3,9,1))
    return dict(haze=(.1,.05,.03),hz=(8,40,.0))

def aurora():
    world([(0,(.02,.07,.10)),(.03,(.05,.22,.25)),(.12,(.025,.10,.20)),(.35,(.012,.035,.12)),(1,(.006,.012,.05))],1.0,7)
    def lake(x,y): return ((x-0)/9.5)**2+((y-17)/11.5)**2
    def hf(x,y):
        q=lake(x,y)+.22*noise.noise(Vector((x*.25,y*.25,2))); b=max(0,min(1,(q-1)/.35)); return -.22+b*b*(3-2*b)*(.45+.25*noise.noise(Vector((x*.3,y*.3,5)))+.05*noise.noise(Vector((x*1.2,y*1.2,5))))+.018*max(0,math.hypot(x,y-17)-13)**1.45
    terrain(hf,-60,60,-14,100,380,330,snow)
    ice=mat('icef',(.03,.13,.19),.06,coat=.6,spec=.5); nt=ice.node_tree; b=nt.nodes['Principled BSDF']; N=nt.nodes.new; c=N('ShaderNodeTexCoord'); v=N('ShaderNodeTexVoronoi'); v.feature='DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value=.55; nz=N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.6; nz.inputs['Detail'].default_value=8
    mx=N('ShaderNodeVectorMath'); mx.operation='MULTIPLY_ADD'; mx.inputs[1].default_value=(1.6,1.6,0); nt.links.new(c.outputs['Object'],nz.inputs['Vector']); nt.links.new(nz.outputs['Color'],mx.inputs[0]); nt.links.new(c.outputs['Object'],mx.inputs[2]); nt.links.new(mx.outputs[0],v.inputs['Vector'])
    r=N('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.0; r.color_ramp.elements[0].color=(.6,.85,.95,1); r.color_ramp.elements[1].position=.035; r.color_ramp.elements[1].color=(.025,.12,.18,1); nt.links.new(v.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    ro=N('ShaderNodeMapRange'); ro.inputs[1].default_value=.4; ro.inputs[2].default_value=.65; ro.inputs[3].default_value=.03; ro.inputs[4].default_value=.32; nt.links.new(nz.outputs[0],ro.inputs[0]); nt.links.new(ro.outputs[0],b.inputs['Roughness'])
    mesh('lake',[(-16,2,-.05),(16,2,-.05),(16,34,-.05),(-16,34,-.05)],[(0,1,2,3)],ice)
    mt=rockmat(); mountains(95,260,24,2,5.7,mt); mountains(140,360,40,2,12.4,mt)
    # aurora curtains (emissive, camera-visible & reflected in the ice)
    am=bpy.data.materials.new('aur'); am.use_nodes=True; nt=am.node_tree; nt.nodes.clear(); N=nt.nodes.new; o=N('ShaderNodeOutputMaterial'); e=N('ShaderNodeEmission'); t=N('ShaderNodeBsdfTransparent'); ad=N('ShaderNodeAddShader'); at=N('ShaderNodeAttribute'); at.attribute_name='Col'
    nt.links.new(at.outputs['Color'],e.inputs[0]); e.inputs[1].default_value=1.0; nt.links.new(e.outputs[0],ad.inputs[0]); nt.links.new(t.outputs[0],ad.inputs[1]); nt.links.new(ad.outputs[0],o.inputs[0])
    for s,(y,z0,hh,amp) in enumerate(((190,34,62,26),(215,50,70,34),(170,28,40,18))):
        n=420; rows=26; V=[];F=[];C=[]
        for i in range(n):
            q=i/(n-1); x=(q-.5)*420; yy=y+amp*math.sin(q*9+s*2)+amp*.5*math.sin(q*23+s); zz=z0+14*math.sin(q*6+s*1.7)+.07*x*(1 if s%2 else -1)
            inten=(.35+.65*max(0,noise.noise(Vector((q*7,s*5,0)))*1.6+.4))*(.62+.55*noise.noise(Vector((q*95,s*3,1)))+.35*noise.noise(Vector((q*240,s,2))))*math.sin(q*math.pi)**.5
            for j in range(rows):
                k=j/(rows-1); V.append((x,yy+k*6,zz+k*hh*(.8+.4*noise.noise(Vector((q*30,s,7)))))); f=min(1,k/.07)*(1-k)**1.9; g=np.array([.06,1.0,.42])*(1-k)**1.3+np.array([.42,.10,.85])*k**.8*1.1; C.append(np.append(np.maximum(0,g*f*inten*1.2),1))
        for i in range(n-1):
            for j in range(rows-1): F.append((i*rows+j,(i+1)*rows+j,(i+1)*rows+j+1,i*rows+j+1))
        ob=mesh('aur',V,F,am); ca=ob.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',np.array(C,np.float32).ravel()); ob.visible_shadow=False
    F=[fir('firA',21)[0],fir('firB',22,.95,24,6.6,1.6)[0],fir('firC',23,.8,22,5.2,1.7)[0]]; r=random.Random(9)
    for x,y,s in ((-9.6,10,1.2),(-12.2,13,1.55),(-11.4,17.5,1.25),(10.0,10.5,1.3),(13.0,14.5,1.6),(12.4,20,1.3),(-13.5,23,1.6),(14.6,25,1.5),(-10.5,29,1.2),(9.5,31,1.3)): put(r.choice(F),(x,y,hf(x,y)-.1),s)
    for i in range(260):
        a=r.uniform(-1.25,1.25); d=r.uniform(20,62); x=math.sin(a)*d; y=17+math.cos(a)*d
        if hf(x,y)>.1: put(r.choice(F),(x,y,hf(x,y)-.2),r.uniform(.8,1.7))
    # igloos
    blk=mat('iglo',(.75,.87,.97),.5,sss=.4,bump=(8,.5,.04)); glow=mat('igl',(1,.6,.25),.5,emit=(1,.42,.12),es=2.6)
    for x,y,R,rz in ((-6.6,20.5,1.75,.5),(6.9,23.5,2.0,-.45),(-2.6,31,1.5,.15)):
        b0=set(bpy.data.objects); sphere('core',R*.93,mat('igc',(.35,.6,.8),.6,emit=(.9,.45,.18),es=.35),(0,0,0),seg=32)
        for row in range(7):
            p0=row*math.pi/2/7.4; nb=max(4,int(15*math.cos(p0)))
            for k in range(nb):
                a=2*math.pi*(k+(row%2)*.5)/nb; q=(R*math.cos(p0+.1)*math.cos(a),R*math.cos(p0+.1)*math.sin(a),R*math.sin(p0+.1))
                if row<2 and abs((a+math.pi/2+math.pi)%(2*math.pi)-math.pi)<.36: continue
                box('ib',(2*math.pi*R*math.cos(p0+.1)/nb*.94,.24,R*.205),blk,q,(-(p0+.1),0,a+math.pi/2+math.pi),bevel=.05,seg=2)
        for k in range(9): a=math.pi*(k+.5)/9; [box('ar',(.30*R*.62,.36,.2),blk,(math.cos(a)*R*.42,-R*.98-j*.34,math.sin(a)*R*.5+.05),(0,-a+math.pi/2,0),bevel=.04,seg=2) for j in range(3)]
        xf(sphere('gd',1,glow,seg=24),(0,-R*.92,.05),(0,0,0),(R*.38,.05,R*.46)); light('AREA',(0,-R-1.2,.55),45,(1,.5,.18),.7,(0,-R-4,-.6)); string((-R*.72,-R*.98,R*.62),(R*.72,-R*.98,R*.62),-.42*R*.55,13,.045)
        M=Matrix.Translation((x,y,hf(x,y)-.05))@Matrix.Rotation(rz,4,'Z'); bpy.context.view_layer.update()
        for ob in set(bpy.data.objects)-b0: ob.matrix_world=M@ob.matrix_world
        LIGHTS[-13:]=[[*(lambda q:(round(q.x,3),round(q.z-H,3),round(-q.y,3)))(M@Vector((l[0],-l[2],l[1]+H))),*l[3:]] for l in LIGHTS[-13:]]
        if R>1.6: SMOKE.append([round(x,2),round(hf(x,y)+R-H+.1,2),round(-y,2)])
    # ice crystals
    cry=mat('cryst',(.45,.8,.95),.04,trans=.7,emit=(.05,.35,.5),es=.35,coat=1)
    for gx,gy,gs in ((-4.7,8.2,1.0),(4.9,8.0,1.15),(-8.4,14,1.7),(8.9,15,1.9),(3.2,30.5,1.5)):
        for k in range(8):
            a=k*.8; t=r.uniform(.1,.55); h=gs*r.uniform(.5,1.35); w=gs*r.uniform(.1,.18); o=lathe('cr',[(w*.8,-.2),(w,h*.75),(0,h)],cry,6); [setattr(p,'use_smooth',False) for p in o.data.polygons]; xf(o,(gx+math.cos(a)*gs*.3,gy+math.sin(a)*gs*.3,hf(gx,gy)),(math.sin(a)*-t,math.cos(a)*t,a))
    xmastree((2.6,25.2,-.1),6.2,1.9,seed=13,snowy=.5,baub=80,lights=250); light('POINT',(2.6,22.6,2),150,WARM,1)
    # candy-cane gate poles with lights
    cr=mat('ccr',(.7,.01,.02),.15,coat=1); cw=mat('ccw',(.92,.92,.95),.15,coat=1); PZ=[(-3.6,6.9),(3.7,6.7),(-5.9,11.8),(6.2,12.2),(-7.9,17),(7.8,18)]
    for i,(x,y) in enumerate(PZ):
        s=1 if x<0 else -1; z=hf(x,y); pts=[(x,y,z-.2),(x,y,z+.7),(x,y,z+1.6)]+[(x+s*(.36-.36*math.cos(a)),y,z+1.75+.4*math.sin(a)) for a in np.linspace(.2,math.pi+.2,7)]
        tube('cc',pts,[.085]*len(pts),[cr,cw],24,8,matfn=lambda u,v:0 if v<.5 else 1,twist=6); snowblob((x+s*.36,y,z+2.22),(.2,.1,.05)); snowblob((x,y,z),(.35,.35,.16),i)
    for a,b in ((0,2),(2,4),(1,3),(3,5)): string((PZ[a][0],PZ[a][1],hf(*PZ[a])+1.75),(PZ[b][0],PZ[b][1],hf(*PZ[b])+1.75),.45,18,.045)
    for i,(x,y,s) in enumerate(((-3.1,6.2,.5),(-2.6,5.8,.36),(3.0,6.0,.55),(2.5,5.6,.34))): gift((x,y,hf(x,y)-.03),s,*GC[(i+2)%5],r.uniform(-.6,.6),r.uniform(.7,1))
    light('SUN',(20,-20,30),.45,(.5,.75,1),.05); light('AREA',(0,120,80),60000,(.2,1,.55),70,(0,15,0)); light('AREA',(0,-7,7),150,(.75,.85,1),7,(0,9,1))
    return dict(haze=(.03,.13,.17),hz=(28,170,.5))

meta=dict(village=village,parlour=parlour,aurora=aurora)[WHICH]()
# ---------- camera & renders
cam=bpy.data.cameras.new('cam'); cam.sensor_fit='HORIZONTAL'; cam.angle=math.radians(HFOV); cam.clip_end=1000; co=link(bpy.data.objects.new('cam',cam)); co.location=(0,0,H); co.rotation_euler=(math.pi/2,0,0); S.camera=co
RW,RH=(800,450) if PREV else (1920,1080); S.render.resolution_x=RW; S.render.resolution_y=RH; S.render.film_transparent=False
SP=os.environ.get('SCR','/tmp')
def rend(path,samples,w=None,h=None):
    if w: S.render.resolution_x=w; S.render.resolution_y=h
    S.cycles.samples=samples; S.cycles.use_adaptive_sampling=True; S.cycles.adaptive_threshold=.04; S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='32'; S.render.image_settings.color_mode='RGB'
    S.render.filepath=path; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(path); im.colorspace_settings.name='Non-Color'; a=np.zeros(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1],im.size[0],4)[...,:3]
def save8(path,a,fmt,q=92):
    h,w=a.shape[:2]; im=bpy.data.images.new('o',w,h,alpha=False); im.colorspace_settings.name='Non-Color'; b=np.ones((h,w,4),np.float32); b[...,:a.shape[2]]=a; im.pixels.foreach_set(b.ravel()); im.update(); im.file_format=fmt; im.filepath_raw=path; im.save(quality=q)
colr=rend(f'{SP}/{WHICH}_c.exr',32 if PREV else 80)
# depth: override everything with view-Z emission
dm=bpy.data.materials.new('depth'); dm.use_nodes=True; nt=dm.node_tree; nt.nodes.clear(); cd=nt.nodes.new('ShaderNodeCameraData'); em=nt.nodes.new('ShaderNodeEmission'); ou=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(cd.outputs['View Z Depth'],em.inputs[0]); nt.links.new(em.outputs[0],ou.inputs[0])
hid=[o for o in bpy.data.objects if o.name.startswith('aur') or o.type=='LIGHT']; [setattr(o,'hide_render',True) for o in hid]
w0=S.world; w2=bpy.data.worlds.new('far'); w2.use_nodes=True; w2.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w2.node_tree.nodes['Background'].inputs[1].default_value=900; S.world=w2
bpy.context.view_layer.material_override=dm; S.cycles.use_denoising=False; S.render.filter_size=.01; S.cycles.max_bounces=0; S.cycles.sample_clamp_direct=0
dep=rend(f'{SP}/{WHICH}_d.exr',1)[...,0]
bpy.context.view_layer.material_override=None; S.world=w0; [setattr(o,'hide_render',False) for o in hid]; S.cycles.max_bounces=6; S.cycles.use_denoising=True; S.render.filter_size=1.5
# aerial haze
h0,h1,hs=meta['hz']; k=np.clip((np.minimum(dep,400)-h0)/(h1-h0),0,1)**.8*hs; k=np.where(dep>600,0,k)[...,None]; colr=colr*(1-k)+np.array(meta['haze'])*k
enc=(colr/(1+colr))**(1/2.2)   # invertible Reinhard + gamma keeps lamps HDR
save8(f'{ASSETS}/{WHICH}.webp',np.clip(enc,0,1),'WEBP',93)
d=np.clip(1-1.0/np.maximum(dep,1.0),0,1)*65535; hi=np.floor(d/256); lo=np.floor(d-hi*256); dd=np.dstack([hi/255,lo/255,np.zeros_like(hi)]); save8(f'{ASSETS}/{WHICH}_depth.png',dd,'PNG')
# environment lighting for the live targets
pc=bpy.data.cameras.new('pano'); pc.type='PANO'; pc.panorama_type='EQUIRECTANGULAR'; po=link(bpy.data.objects.new('pano',pc)); po.location=(0,4.0 if WHICH=='parlour' else 3,H+.8); po.rotation_euler=(math.pi/2,0,0); S.camera=po
env=rend(f'{SP}/{WHICH}_e.exr',32 if PREV else 96,512,256); env=np.minimum(env,60)
im=bpy.data.images.new('hdr',512,256,float_buffer=True); b=np.ones((256,512,4),np.float32); b[...,:3]=env; im.pixels.foreach_set(b.ravel()); im.file_format='HDR'; im.filepath_raw=f'{ASSETS}/{WHICH}_env.hdr'; im.save()
json.dump(dict(lights=[l for l in LIGHTS],smoke=SMOKE,hfov=HFOV,camH=H),open(f'{ASSETS}/{WHICH}.json','w'))
print('MEAN',WHICH,colr.mean((0,1)),'lights',len(LIGHTS))
if PREV:
    x=colr*1.25; aces=np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)**(1/2.2); save8(f'{HERE}/_prev_{WHICH}.png',aces,'PNG'); save8(f'{HERE}/_prevd_{WHICH}.png',np.dstack([(1-1/np.maximum(dep,1))**6]*3),'PNG')

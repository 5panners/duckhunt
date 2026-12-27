import bpy, math, random, os, sys
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
HERE=os.path.dirname(os.path.abspath(__file__)); ASSETS=os.path.join(HERE,'..','assets')
rnd=random.Random(7)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        p=bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type='METAL'; p.get_devices()
        for d in p.devices: d.use=(d.type=='METAL')
    except Exception as e: print('gpu',e)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='GPU'
    s.cycles.use_denoising=True; s.cycles.max_bounces=6; s.cycles.sample_clamp_indirect=4
    s.view_settings.view_transform='Standard'
    return s

# ---------- materials
def mat(name,color=(.8,.8,.8),rough=.5,metal=0,coat=0,emit=None,es=1,sheen=0,sss=0,bump=None,trans=0,normal_img=None,color_img=None,spec=None):
    """bump=(scale,strength[,distance]) procedural (Cycles only); normal_img=(image,strength) exports to glTF"""
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name); m.use_nodes=True
    nt=m.node_tree; b=nt.nodes.get('Principled BSDF')
    if b is None:
        nt.nodes.clear(); b=nt.nodes.new('ShaderNodeBsdfPrincipled'); o=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0],o.inputs[0])
    I=b.inputs
    I['Base Color'].default_value=(*color,1); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal
    I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.06
    if sheen: I['Sheen Weight'].default_value=sheen; I['Sheen Roughness'].default_value=.5
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(.1,.07,.05); I['Subsurface Scale'].default_value=.3
    if trans: I['Transmission Weight'].default_value=trans
    if emit: I['Emission Color'].default_value=(*emit,1); I['Emission Strength'].default_value=es
    if bump:
        t=nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=bump[0]; t.inputs['Detail'].default_value=6
        c=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(c.outputs['Object'],t.inputs['Vector'])
        n=nt.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value=bump[1]; n.inputs['Distance'].default_value=bump[2] if len(bump)>2 else .05
        nt.links.new(t.outputs[0],n.inputs['Height']); nt.links.new(n.outputs[0],I['Normal'])
    if normal_img:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=normal_img[0]
        n=nt.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value=normal_img[1]
        nt.links.new(t.outputs[0],n.inputs['Color']); nt.links.new(n.outputs[0],I['Normal'])
    if color_img:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=color_img; nt.links.new(t.outputs[0],I['Base Color'])
    return m

def noise_color(m,c1,c2,scale=5,detail=8,stretch=(1,1,1),lo=.35,hi=.65,wave=False):
    """replace base colour with a two-tone procedural"""
    nt=m.node_tree; b=nt.nodes['Principled BSDF']; N=nt.nodes.new
    c=N('ShaderNodeTexCoord'); mp=N('ShaderNodeMapping'); mp.inputs['Scale'].default_value=stretch
    t=N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=detail
    r=N('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=lo; r.color_ramp.elements[1].position=hi
    r.color_ramp.elements[0].color=(*c1,1); r.color_ramp.elements[1].color=(*c2,1)
    nt.links.new(c.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],t.inputs['Vector'])
    nt.links.new(t.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    return m

# ---------- meshes
def link(o,col=None):
    (col or bpy.context.scene.collection).objects.link(o); return o
def mesh(name,v,f,m=None,smooth=True,mi=None):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,p)) for p in v],[],[tuple(map(int,q)) for q in f]); 
    ms=m if isinstance(m,(list,tuple)) else ([m] if m else [])
    for x in ms: me.materials.append(x)
    if mi is not None: me.polygons.foreach_set('material_index',np.array(mi,dtype=np.int32))
    me.polygons.foreach_set('use_smooth',np.full(len(me.polygons),smooth)); me.update()
    return link(bpy.data.objects.new(name,me))
def xf(o,loc=(0,0,0),rot=(0,0,0),scale=(1,1,1)):
    if isinstance(scale,(int,float)): scale=(scale,)*3
    o.location=loc; o.rotation_euler=rot; o.scale=scale; return o
def bake(o):
    """apply transform into mesh"""
    o.data=o.data.copy() if o.data.users>1 else o.data
    m=Matrix.LocRotScale(o.location,o.rotation_euler,o.scale); o.data.transform(m)
    if m.determinant()<0: o.data.flip_normals()
    o.location=(0,0,0); o.rotation_euler=(0,0,0); o.scale=(1,1,1); return o
def catmull(P,n):
    P=np.array(P,float); Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); out=[]
    for i in range(1,len(Q)-2):
        for t in np.linspace(0,1,n,endpoint=False):
            a,b,c,d=Q[i-1],Q[i],Q[i+1],Q[i+2]
            out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    out.append(P[-1]); return np.array(out)
def tube(name,path,radii,m=None,seg=20,n=6,cap=True,matfn=None,side=None,twist=0):
    """sweep; radii per control point: r or (r_side,r_up)."""
    rr=[(r,r) if np.isscalar(r) else tuple(r) for r in radii]
    C=catmull(np.hstack([np.array(path,float),np.array(rr,float)]),n) if n>1 else np.hstack([np.array(path,float),np.array(rr,float)])
    P=C[:,:3]; R=np.maximum(C[:,3:],1e-4); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
    if side is not None: S=np.tile(np.array(side,float),(len(P),1))
    else:
        s=np.cross(T[0],[0,0,1.]); 
        if np.linalg.norm(s)<.1: s=np.cross(T[0],[0,1.,0])
        S=[s/np.linalg.norm(s)]
        for i in range(1,len(P)):
            s=S[-1]-T[i]*np.dot(S[-1],T[i]); S.append(s/np.linalg.norm(s))
        S=np.array(S)
    U=np.cross(S,T); a=np.linspace(0,2*math.pi,seg,endpoint=False)
    A=a[None,:]+twist*2*math.pi*np.linspace(0,1,len(P))[:,None]
    V=(P[:,None]+S[:,None]*(np.cos(A)[...,None]*R[:,0,None,None])+U[:,None]*(np.sin(A)[...,None]*R[:,1,None,None])).reshape(-1,3)
    F=[];mi=[]
    L=len(P)
    for i in range(L-1):
        for j in range(seg):
            k=(j+1)%seg; F.append((i*seg+j,i*seg+k,(i+1)*seg+k,(i+1)*seg+j)); mi.append(matfn(i/(L-1),j/seg) if matfn else 0)
    if cap:
        F.append(tuple(range(seg))[::-1]); F.append(tuple((L-1)*seg+j for j in range(seg))); mi+=[mi[0],mi[-1]]
    o=mesh(name,V,F,m,mi=mi); fixn(o); return o
def fixn(o):
    import bmesh
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(o.data); b.free()
def lathe(name,prof,m=None,seg=48,matfn=None):
    P=np.array(prof,float); a=np.linspace(0,2*math.pi,seg,endpoint=False)
    V=np.array([[r*math.cos(t),r*math.sin(t),z] for r,z in P for t in a]); F=[];mi=[]
    for i in range(len(P)-1):
        for j in range(seg):
            k=(j+1)%seg; F.append((i*seg+j,i*seg+k,(i+1)*seg+k,(i+1)*seg+j)); mi.append(matfn((P[i][1]+P[i+1][1])/2,(j+.5)/seg) if matfn else 0)
    o=mesh(name,V,F,m,mi=mi)
    import bmesh
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-5); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(o.data); b.free(); return o
def sphere(name,r=1,m=None,loc=(0,0,0),scale=(1,1,1),seg=32,rings=20):
    p=[(r*math.sin(t),-r*math.cos(t)) for t in np.linspace(0,math.pi,rings+1)]
    return bake(xf(lathe(name,p,m,seg),loc,(0,0,0),scale))
def box(name,size,m=None,loc=(0,0,0),rot=(0,0,0),bevel=0,seg=3):
    x,y,z=[s/2 for s in size]
    v=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    f=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    o=mesh(name,v,f,m,smooth=bool(bevel))
    if bevel:
        import bmesh
        b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.bevel(b,geom=list(b.edges),offset=bevel,segments=seg,affect='EDGES',profile=.5); b.to_mesh(o.data); b.free()
        for p in o.data.polygons: p.use_smooth=True
    return xf(o,loc,rot)
def torus(name,R,r,m=None,loc=(0,0,0),rot=(0,0,0),seg=48,sides=14,arc=1,scale=(1,1,1)):
    n=int(seg*arc); V=[];F=[]
    for i in range(n+(arc<1)):
        a=2*math.pi*i/seg
        for j in range(sides):
            b=2*math.pi*j/sides; V.append(((R+r*math.cos(b))*math.cos(a),(R+r*math.cos(b))*math.sin(a),r*math.sin(b)))
    for i in range(n):
        q=(i+1) if arc<1 else (i+1)%n
        for j in range(sides): k=(j+1)%sides; F.append((i*sides+j,q*sides+j,q*sides+k,i*sides+k))
    return bake(xf(mesh(name,V,F,m),loc,rot,scale))
def fluff(o,amt=.05,scale=6,seed=0):
    me=o.data; co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    no=np.array([v.normal[:] for v in me.vertices])
    d=np.array([noise.noise(Vector(p*scale)+Vector((seed,seed*2,0)))+.5*noise.noise(Vector(p*scale*2.3)) for p in co])
    me.vertices.foreach_set('co',(co+no*(d*amt)[:,None]).ravel()); me.update(); return o
def subsurf(o,l=2):
    s=o.modifiers.new('s','SUBSURF'); s.levels=l; s.render_levels=l; return apply_mods(o)
def apply_mods(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me; return o
def join(objs,name):
    for o in objs: bake(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); o=bpy.context.view_layer.objects.active; o.name=name; o.data.name=name; return o
def box_uv(o,s=1.0):
    me=o.data; uv=me.uv_layers.new(name='UVMap') if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        n=p.normal; ax=max(range(3),key=lambda i:abs(n[i])); a,b=[(1,2),(0,2),(0,1)][ax]
        for li in p.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=(c[a]*s,c[b]*s)
def extrude_outline(name,pts,depth,m,bevel=.05,seg=4):
    """2D outline in XZ extruded along Y with rounded bevel (via curve)"""
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=depth/2-bevel; cu.bevel_depth=bevel; cu.bevel_resolution=seg; cu.offset=-bevel
    sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
    for p,q in zip(sp.points,pts): p.co=(q[0],q[1],0,1)
    sp.use_cyclic_u=True; o=link(bpy.data.objects.new(name,cu)); 
    me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    o=link(bpy.data.objects.new(name,me)); me.materials.clear(); me.materials.append(m)
    for p in me.polygons: p.use_smooth=True; p.material_index=0
    o.rotation_euler=(math.pi/2,0,0); return bake(o)
def img_from(name,arr):
    h,w=arr.shape[:2]; im=bpy.data.images.new(name,w,h,alpha=False); im.colorspace_settings.name='Non-Color'
    a=np.ones((h,w,4),np.float32); a[...,:3]=arr[...,:3]; im.pixels.foreach_set(a.ravel()); im.update(); im.pack(); return im
def tile_noise(n=256,beta=1.6,lo=2,hi=90,seed=1):
    r=np.random.RandomState(seed); f=np.fft.fft2(r.randn(n,n)); fx=np.fft.fftfreq(n)*n; k=np.hypot(*np.meshgrid(fx,fx)); k[0,0]=1
    f*=(k**-beta)*(k>=lo)*(k<=hi); a=np.real(np.fft.ifft2(f)); return a/a.std()
def height_to_normal(h,s=1):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
    n=np.dstack([-dx,-dy,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2)[...,None]; return n*.5+.5

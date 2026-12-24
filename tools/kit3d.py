import bpy,math,sys,json,glob,os
from mathutils import Vector,Matrix
from bpy_extras.object_utils import world_to_camera_view as w2c
which=sys.argv[1].split(','); SPP=int(sys.argv[2]); RES=int(sys.argv[3])
D=bpy.data
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.samples=SPP; c.use_denoising=True; c.max_bounces=6; c.caustics_reflective=False; c.caustics_refractive=False
    s.render.film_transparent=True; s.view_settings.view_transform='AgX'; s.view_settings.exposure=-.25; s.view_settings.look='AgX - Medium High Contrast'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    w=D.worlds.new('w'); s.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links; bg=n.get('Background') or n.new('ShaderNodeBackground')
    e=[''+os.path.join(os.path.dirname(bpy.__file__),'5.3','datafiles')+'/studiolights/world/interior.exr']
    if e: t=n.new('ShaderNodeTexEnvironment'); t.image=D.images.load(e[0]); l.new(t.outputs[0],bg.inputs[0])
    bg.inputs[1].default_value=.62
    for loc,size,p,col in (((-4,-5,7),3,240,(1,.93,.84)),((5,-3,5),2,170,(.8,.9,1)),((0,6,5),4,260,(1,.8,.65)),((0,-8,-1.5),3,90,(1,.95,.9))):
        L=D.lights.new('a','AREA'); L.size=size; L.energy=p; L.color=col; o=D.objects.new('a',L); s.collection.objects.link(o); o.location=loc; o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def mat(name,col,metal=0,rough=.4,coat=0,**k):
    m=D.materials.new(name); m.use_nodes=True; b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); i=b.inputs
    i['Base Color'].default_value=(*col,1); i['Metallic'].default_value=metal; i['Roughness'].default_value=rough; i['Coat Weight'].default_value=coat; i['Coat Roughness'].default_value=.04
    return m,b
def mats():
    M={}; M['chrome'],_=mat('chrome',(.82,.83,.85),1,.09); M['steel'],_=mat('steel',(.55,.56,.58),1,.28); M['black'],_=mat('black',(.015,.015,.016),0,.45); M['felt'],_=mat('felt',(.12,.02,.02),0,.95); M['ink'],_=mat('ink',(.33,.012,.02),0,.4)
    m,b=mat('lacquer',(.30,.008,.014),.55,.3,1); nt=m.node_tree; v=nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=150; tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],v.inputs['Vector'])
    mix=nt.nodes.new('ShaderNodeMapRange'); sep=nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(v.outputs['Color'],sep.inputs[0]); r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(.10,.001,.003,1); r.color_ramp.elements[0].position=.2; r.color_ramp.elements[1].color=(.80,.028,.035,1); r.color_ramp.elements[1].position=.9; nt.links.new(sep.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    nm=nt.nodes.new('ShaderNodeBump'); nm.inputs['Strength'].default_value=.35; nt.links.new(sep.outputs[1],nm.inputs['Height']); nt.links.new(nm.outputs[0],b.inputs['Normal']); M['shell']=m
    # coated head: worn and slightly grey where it is played
    m,b=mat('head',(.80,.78,.73),0,.55); nt=m.node_tree; tc=nt.nodes.new('ShaderNodeTexCoord'); g=nt.nodes.new('ShaderNodeVectorMath'); g.operation='LENGTH'; nt.links.new(tc.outputs['Object'],g.inputs[0]); ns=nt.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=9; ns.inputs['Detail'].default_value=8; nt.links.new(tc.outputs['Object'],ns.inputs['Vector'])
    ma=nt.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=.42; nt.links.new(ns.outputs[0],ma.inputs[0]); nt.links.new(g.outputs['Value'],ma.inputs[2]); r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.2; r.color_ramp.elements[0].color=(.50,.48,.45,1); r.color_ramp.elements[1].position=.75; r.color_ramp.elements[1].color=(.82,.80,.75,1); nt.links.new(ma.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    f=nt.nodes.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value=140; nt.links.new(tc.outputs['Object'],f.inputs['Vector']); bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.08; nt.links.new(f.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal']); M['head']=m
    # bronze with lathe grooves and hammer marks
    m,b=mat('bronze',(.70,.43,.13),1,.24); nt=m.node_tree; b.inputs['Anisotropic'].default_value=.75; tg=nt.nodes.new('ShaderNodeTangent'); tg.direction_type='RADIAL'; tg.axis='Z'; nt.links.new(tg.outputs[0],b.inputs['Tangent'])
    tc=nt.nodes.new('ShaderNodeTexCoord'); g=nt.nodes.new('ShaderNodeVectorMath'); g.operation='LENGTH'; nt.links.new(tc.outputs['Object'],g.inputs[0]); a=nt.nodes.new('ShaderNodeMath'); a.operation='MULTIPLY'; a.inputs[1].default_value=330; nt.links.new(g.outputs['Value'],a.inputs[0]); sn=nt.nodes.new('ShaderNodeMath'); sn.operation='SINE'; nt.links.new(a.outputs[0],sn.inputs[0])
    v=nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=9; nt.links.new(tc.outputs['Object'],v.inputs['Vector']); b1=nt.nodes.new('ShaderNodeBump'); b1.inputs['Strength'].default_value=.10; b1.inputs['Distance'].default_value=.05; nt.links.new(v.outputs['Distance'],b1.inputs['Height']); b2=nt.nodes.new('ShaderNodeBump'); b2.inputs['Strength'].default_value=.12; b2.inputs['Distance'].default_value=.004; nt.links.new(sn.outputs[0],b2.inputs['Height']); nt.links.new(b1.outputs[0],b2.inputs['Normal']); nt.links.new(b2.outputs[0],b.inputs['Normal'])
    ns=nt.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=3; ns.inputs['Detail'].default_value=6; nt.links.new(tc.outputs['Object'],ns.inputs['Vector']); r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[0].color=(.50,.27,.07,1); r.color_ramp.elements[1].position=.7; r.color_ramp.elements[1].color=(.83,.57,.22,1); nt.links.new(ns.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color']); M['bronze']=m
    m,b=mat('wood',(.62,.38,.17),0,.35,.35); nt=m.node_tree; tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.2,30,30); ns=nt.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=2; ns.inputs['Detail'].default_value=8; nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],ns.inputs['Vector']); r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[0].color=(.42,.21,.075,1); r.color_ramp.elements[1].position=.7; r.color_ramp.elements[1].color=(.76,.50,.25,1); nt.links.new(ns.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color']); M['wood']=m
    return M
def lathe(prof,m,seg=192,axis='Z',smooth=True):
    vs=[];fs=[];n=len(prof)
    for i in range(seg):
        a=2*math.pi*i/seg
        for r,z in prof: vs.append((r*math.cos(a),r*math.sin(a),z) if axis=='Z' else (z,r*math.cos(a),r*math.sin(a)))
    for i in range(seg):
        for j in range(n-1): p=i*n+j;q=((i+1)%seg)*n+j; fs.append((p,q,q+1,p+1))
    me=D.meshes.new('l'); me.from_pydata(vs,[],fs); me.materials.append(m); o=D.objects.new('l',me); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    if smooth:
        for p in me.polygons: p.use_smooth=True
        try: me.set_sharp_from_angle(angle=math.radians(38))
        except Exception: pass
    return o
def rod(a,b,r,m,r2=None):
    a,b=Vector(a),Vector(b); L=(b-a).length; r2=r2 or r; o=lathe([(0,0),(r*.8,0),(r,r*.2),(r2,L-r2*.2),(r2*.8,L),(0,L)],m,32); o.matrix_world=Matrix.Translation(a)@(b-a).to_track_quat('Z','Y').to_matrix().to_4x4(); return o
def ringprof(R,z,h,t): return [(R,z-h),(R+t,z-h),(R+t*1.7,z-h*.94),(R+t*1.7,z-h*.86),(R+t,z-h*.8),(R+t,z-h*.12),(R+t*1.6,z-h*.05),(R+t*1.6,z+.01),(R+t*.6,z+.03),(R,z+.01),(R,z-h)]
def shell(h,M,lugs=8,off=0,xf=Matrix()):
    P=[]
    P.append(lathe([(.955,-h),(.96,-h),(.96,-.02),(.94,-.02)],M['shell'])); P.append(lathe([(0,-.012),(.6,-.012),(.93,-.014),(.965,-.03),(.975,-.05)],M['head'])); P.append(lathe([(0,-h+.012),(.965,-h+.02)],M['head']))
    P.append(lathe(ringprof(.975,.035,.13,.018),M['chrome'])); P.append(lathe([(r,-h-z) for r,z in ringprof(.975,.035,.13,.018)],M['chrome']))
    for i in range(lugs):
        a=2*math.pi*(i+.5)/lugs+off; c,s=math.cos(a),math.sin(a); f=lambda r,z:(r*c,r*s,z)
        P.append(rod(f(1.03,.055),f(1.03,-h*.34),.012,M['chrome'])); P.append(rod(f(1.03,-h-.055),f(1.03,-h*.66),.012,M['chrome'])); P.append(rod(f(1.03,.035),f(1.03,.075),.026,M['chrome']))
        for z in (-.3,-.7): P.append(rod(f(.95,h*z),f(1.035,h*z),.04,M['chrome']))
        P.append(rod(f(1.02,-h*.24),f(1.02,-h*.76),.036,M['chrome']))
    for o in P: o.matrix_world=xf@o.matrix_world
    return P
META={}
def shoot(name,elev,cx,cy,half,bottom,R=1,pivot=(0,0,0)):
    """orthographic; view window: x in [cx-half,cx+half], screen y from +cy down to -bottom (in radii)"""
    s=bpy.context.scene; c=D.cameras.new('c'); c.type='ORTHO'; o=D.objects.new('c',c); s.collection.objects.link(o); s.camera=o; e=math.radians(elev)
    d=Vector((0,-math.cos(e),math.sin(e))); W=2*half; H=cy+bottom; up=Vector((0,math.sin(e),math.cos(e))); ctr=Vector(pivot)+Vector((cx,0,0))+up*((cy-bottom)/2)
    o.matrix_world=Matrix.Translation(ctr+d*20)@d.to_track_quat('Z','Y').to_matrix().to_4x4(); c.clip_end=60; c.ortho_scale=max(W,H); px=int(RES*half); s.render.resolution_x=px; s.render.resolution_y=int(px*H/W); s.render.filepath=os.path.abspath(f'rend/{name}.png'); bpy.context.view_layer.update()
    META[name]={'w':W,'h':H,'ox':half-cx,'oy':cy}   # all in radii; (ox,oy) is where the playing centre sits
    bpy.ops.render.render(write_still=True)
def cymprof(R=1,th=.006,bow=.10,bell=.17,bh=.075):
    top=[(0,bow+bh)]
    for i in range(1,11): t=i/10; top.append((bell*t,bow+bh*math.sqrt(max(0,1-t*t*.98))*.98+.002))
    for i in range(1,31): t=i/30; r=bell+(R-bell)*t; top.append((r,bow*(1-t**1.7)))
    return top+[(R,-th)]+[(r,z-th*1.6) for r,z in reversed(top[:-1])]
def stand(M,z0,drop,lean=0,legs=False):
    rod((0,0,z0),(lean*.3,0,-1.2),.022,M['chrome']); rod((lean*.3,0,-1.2),(lean,0,-drop),.036,M['chrome']); lathe([(0,-1.12),(.055,-1.12),(.06,-1.2),(.055,-1.3),(0,-1.3)],M['steel']).location=(lean*.3,0,0); rod((lean*.3-.02,-.02,-1.2),(lean*.3+.17,-.05,-1.17),.018,M['black'])
def finish(z,M): lathe([(0,z),(.06,z),(.062,z+.035),(0,z+.036)],M['felt'],48); rod((0,0,z+.03),(0,0,z+.13),.018,M['steel']); rod((-.05,0,z+.09),(.05,0,z+.09),.016,M['chrome'])
for w in which:
    reset(); M=mats()
    if w=='tom1': shell(1.05,M,6); shoot(w,24,0,.62,1.14,1.5)
    if w=='tom2': shell(1.15,M,6,.2); shoot(w,24,0,.62,1.14,1.62)
    if w=='floor':
        shell(1.7,M,8,.15)
        for a in (-1.15,-1.99,1.57): c,s=math.cos(a),math.sin(a); rod((1.1*c,1.1*s,-.75),(1.1*c,1.1*s,-3.2),.028,M['chrome']); rod((1.0*c,1.0*s,-1.0),(1.14*c,1.14*s,-1.0),.07,M['chrome'])
        shoot(w,24,0,.62,1.2,3)
    if w=='snare':
        shell(.62,M,10,.1)
        for a in (-.6,-2.54,1.57): c,s=math.cos(a),math.sin(a); rod((0,0,-1.1),(1.02*c,1.02*s,-.74),.03,M['chrome']); rod((1.03*c,1.03*s,-.8),(1.06*c,1.06*s,-.56),.045,M['black'])
        rod((0,0,-.95),(0,0,-3.4),.055,M['chrome']); rod((0,0,-1.25),(0,0,-1.45),.085,M['steel'])
        rod((.93,-.28,-.12),(.99,-.31,-.5),.05,M['chrome']); shoot(w,24,0,.62,1.16,3)
    if w in('crash','ride'):
        o=lathe(cymprof(bell=.17 if w=='crash' else .2,bow=.09),M['bronze'],256); t=Matrix.Rotation(math.radians(5),4,'X'); o.matrix_world=t; n=len(D.objects); finish(.165,M); shoot(w,19,0,.55,1.05,.5)
    if w=='hat':
        lathe(cymprof(bow=.10),M['bronze'],256); lo=lathe([(r,-z) for r,z in cymprof(bow=.08)],M['bronze'],256); lo.location.z=-.035; finish(.17,M); rod((0,0,.2),(0,0,.75),.016,M['chrome']); shoot(w,19,0,.95,1.05,.5)
    if w=='stand': stand(M,.1,9); shoot(w,19,0,.1,.3,7)
    if w=='kick':
        xf=Matrix.Rotation(math.radians(90),4,'X')   # front head looks at the camera (-Y)
        P=[lathe([(.955,-1.3),(.96,-1.3),(.96,0),(.94,0)],M['shell']),lathe([(0,.012),(.90,.01),(.93,0)],M['head'])]
        hoop=[(.93,-.13),(1.0,-.13),(1.02,-.115),(1.02,.06),(1.0,.075),(.945,.075),(.93,.06),(.93,-.13)]; P.append(lathe(hoop,M['shell'])); P.append(lathe([(.925,.02),(.932,.04),(.945,.04),(.948,.02)],M['chrome']))
        for i in range(10):
            a=2*math.pi*(i+.5)/10; c,s=math.cos(a),math.sin(a); f=lambda r,z:(r*c,r*s,z); P+= [rod(f(1.055,.05),f(1.055,-.5),.014,M['chrome']),rod(f(.97,.085),f(1.06,.075),.032,M['chrome']),rod(f(1.055,.09),f(1.055,-.1),.034,M['chrome']),rod(f(.95,-.55),f(1.05,-.55),.045,M['chrome'])]
        for txt,y,sz in (('Air',.08,.60),('Drums',-.40,.60)):
            c=D.curves.new('t','FONT'); c.body=txt; c.font=D.fonts.load(os.path.abspath('rend/shr.ttf')); c.size=sz; c.align_x='CENTER'; c.extrude=.0015; c.materials.append(M['ink']); o=D.objects.new('t',c); bpy.context.scene.collection.objects.link(o); o.location=(0,y,.018); P.append(o)
        bpy.context.view_layer.update()
        for o in P: o.matrix_world=xf@o.matrix_world
        for s in (-1,1): rod((s*.86,.35,-.42),(s*1.22,.0,-1.05),.03,M['chrome']); rod((s*1.2,.0,-1.0),(s*1.24,-.03,-1.08),.045,M['black'])
        shoot(w,7,0,1.14,1.32,1.22)
    if w=='stick':
        p=[(0,0),(.018,.004),(.0225,.02),(.0228,.62)]+[(.0228-.0128*t/10,.62+.031*t) for t in range(1,11)]+[(.0105,.935),(.0135,.945),(.0165,.96),(.0165,.975),(.012,.992),(.005,.999),(0,1)]
        o=lathe(p,M['wood'],64,'X'); shoot(w,24,.5,.05,.52,.05)
json.dump(META,open('rend/meta_'+which[0]+'.json','w'))

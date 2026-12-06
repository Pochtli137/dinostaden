import struct,json,sys,math
CT={5126:('f',4),5123:('H',2),5121:('B',1),5125:('I',4)}
for f in sys.argv[1:]:
    b=open(f,'rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); bs=20+jl+8
    def read(ai):
        a=j['accessors'][ai]; bv=j['bufferViews'][a['bufferView']]; fmt,sz=CT[a['componentType']]
        n={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; off=bs+bv.get('byteOffset',0)+a.get('byteOffset',0); st=bv.get('byteStride',sz*n)
        out=[struct.unpack_from('<'+fmt*n,b,off+i*st) for i in range(a['count'])]
        if a.get('normalized'): mx={5123:65535,5121:255}[a['componentType']]; out=[tuple(x/mx for x in v) for v in out]
        return out
    imgs=[]
    for im in j['images']:
        bv=j['bufferViews'][im['bufferView']]; d=b[bs+bv.get('byteOffset',0):]
        i=2
        while True:
            mk=d[i+1];L=struct.unpack('>H',d[i+2:i+4])[0]
            if mk in(0xC0,0xC2): h,w=struct.unpack('>HH',d[i+5:i+9]);break
            i+=2+L
        imgs.append((w,h))
    A3=0;Apx=0;vert=0;horiz=0
    for m in j['meshes']:
        for p in m['primitives']:
            P=read(p['attributes']['POSITION']);T=read(p['attributes']['TEXCOORD_0']);I=[x[0] for x in read(p['indices'])]
            mat=j['materials'][p['material']]; tex=mat['pbrMetallicRoughness']['baseColorTexture']['index']; w,h=imgs[j['textures'][tex]['source']]
            for k in range(0,len(I),3):
                a,bb,c=P[I[k]],P[I[k+1]],P[I[k+2]]
                u=[bb[i]-a[i] for i in range(3)];v=[c[i]-a[i] for i in range(3)]
                cr=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]); ar=0.5*math.sqrt(sum(x*x for x in cr))
                ta,tb,tc=T[I[k]],T[I[k+1]],T[I[k+2]]
                at=0.5*abs((tb[0]-ta[0])*(tc[1]-ta[1])-(tc[0]-ta[0])*(tb[1]-ta[1]))*w*h
                A3+=ar;Apx+=at
    print(f,'surface m2',round(A3),'texels used',round(Apx),'=> cm/px',round(100*math.sqrt(A3/Apx),1))

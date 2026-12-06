import json, re, sys, math, urllib.request, urllib.parse
cfg=open('/Users/kimdahlroth/Projects/wipeout/stockholmwipeout/config.js').read()
tok=re.search(r'ION_TOKEN\s*=\s*"([^"]+)"',cfg).group(1)
UA={'User-Agent':'curl/8','Referer':'https://stockholmwipeout.vercel.app/'}
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read()
ep=json.loads(get('https://api.cesium.com/v1/assets/2275207/endpoint?access_token='+tok))
url=ep['options']['url']
lat,lon=math.radians(float(sys.argv[2])),math.radians(float(sys.argv[3]));h=30
a=6378137.0;e2=6.69437999014e-3;N=a/math.sqrt(1-e2*math.sin(lat)**2)
P=((N+h)*math.cos(lat)*math.cos(lon),(N+h)*math.cos(lat)*math.sin(lon),(N*(1-e2)+h)*math.sin(lat))
U=(math.cos(lat)*math.cos(lon),math.cos(lat)*math.sin(lon),math.sin(lat))
def score(bv):
    b=bv['box'];c=b[:3];d=[P[i]-c[i] for i in range(3)];m=0
    for j in range(3):
        ax=b[3+3*j:6+3*j];L=math.sqrt(sum(x*x for x in ax))
        if not L: continue
        if abs(sum(ax[i]*U[i] for i in range(3))/L)>0.8: continue  # ignore vertical axis
        m=max(m,abs(sum(d[i]*ax[i] for i in range(3))/L)/L)
    return m
def size(bv): b=bv['box'];return [round(2*math.sqrt(sum(x*x for x in b[3+3*j:6+3*j])),1) for j in range(3)]
def absu(u,baseu):
    full=urllib.parse.urljoin(baseu,u);q=urllib.parse.urlparse(full);qs=dict(urllib.parse.parse_qsl(q.query))
    for k,v in urllib.parse.parse_qsl(urllib.parse.urlparse(baseu).query):
        if k in('key','session') and k not in qs: qs[k]=v
    return urllib.parse.urlunparse(q._replace(query=urllib.parse.urlencode(qs)))
best=[None]; calls=[0]
def walk(node,base,depth):
    if calls[0]>200: return
    c=node.get('content') or {}; u=c.get('uri') or c.get('url')
    if u and '.json' in u.split('?')[0]:
        nb=absu(u,base); calls[0]+=1; sub=json.loads(get(nb)); walk(sub['root'],nb,depth); return
    kids=[k for k in node.get('children',[]) if score(k['boundingVolume'])<=1.02]
    if u and (best[0] is None or node.get('geometricError',1e9)<best[0][0].get('geometricError',1e9)): best[0]=(node,base,depth)
    for k in sorted(kids,key=lambda k:score(k['boundingVolume'])): walk(k,base,depth+1)
walk(json.loads(get(url))['root'],url,0)
node,base,depth=best[0]
print('children_of_leaf',len(node.get('children',[])),'requests',calls[0],'depth',depth,'geometricError',node.get('geometricError'),'box m',size(node['boundingVolume']))
glb=get(absu(node['content']['uri'],base)); open(sys.argv[1],'wb').write(glb); print('glb bytes',len(glb))

import sys, xml.etree.ElementTree as ET, collections, json
t=ET.parse(sys.argv[1]).getroot()
nodes={n.get('id'):(float(n.get('lat')),float(n.get('lon'))) for n in t.iter('node')}
# Stadsholmen approx polygon bbox (tighter): lat 59.3215-59.3285, lon 18.0660-18.0770
def inside(lat,lon): return 59.3218<=lat<=59.3282 and 18.0665<=lon<=18.0765
b=[];feat=[]
for w in t.iter('way'):
    tags={x.get('k'):x.get('v') for x in w.iter('tag')}
    if 'building' in tags or 'building:part' in tags:
        refs=[nd.get('ref') for nd in w.iter('nd')]
        pts=[nodes[r] for r in refs if r in nodes]
        if not pts: continue
        c=(sum(p[0] for p in pts)/len(pts),sum(p[1] for p in pts)/len(pts))
        if inside(*c): b.append((w.get('id'),tags,c,pts))
bl=[x for x in b if 'building' in x[1]]; parts=[x for x in b if 'building:part' in x[1]]
def cov(lst,k): return sum(1 for x in lst if k in x[1])
out={'buildings':len(bl),'building_parts':len(parts)}
for k in ['height','building:levels','roof:shape','roof:height','roof:levels','roof:colour','building:colour','building:material','min_height','addr:street','name']:
    out[k]=f"{cov(bl,k)}/{len(bl)} byggnader, {cov(parts,k)}/{len(parts)} delar"
out['roof:shape_values']=collections.Counter(x[1].get('roof:shape') for x in bl+parts if 'roof:shape' in x[1]).most_common(8)
out['building_values']=collections.Counter(x[1]['building'] for x in bl).most_common(8)
shops=0
for n in t.iter('node'):
    tags={x.get('k'):x.get('v') for x in n.iter('tag')}
    if ('shop' in tags or tags.get('amenity') in ('cafe','restaurant','bar','pub','fast_food')) and inside(float(n.get('lat')),float(n.get('lon'))): shops+=1
out['shop_cafe_restaurant_nodes']=shops
ways=collections.Counter()
for w in t.iter('way'):
    tags={x.get('k'):x.get('v') for x in w.iter('tag')}
    if 'highway' in tags: ways[tags['highway']]+=1
out['highway_ways_bbox']=ways.most_common(10)
print(json.dumps(out,ensure_ascii=False,indent=1))
gj={'type':'FeatureCollection','features':[{'type':'Feature','properties':dict(id=x[0],**x[1]),'geometry':{'type':'Polygon','coordinates':[[[p[1],p[0]] for p in x[3]]]}} for x in b]}
json.dump(gj,open(sys.argv[2],'w'),ensure_ascii=False)

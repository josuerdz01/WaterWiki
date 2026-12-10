import sys,json,collections,hashlib,unicodedata
from pathlib import Path
sys.path.insert(0,str(Path('work/gislibs').resolve()))
from shapely.geometry import shape,mapping,Point
from shapely.ops import transform
from pyproj import Transformer
municipalities=json.loads(Path('src/mexico-municipalities.json').read_text());legacy=json.loads(Path('work/metro-shapes/legacy-zones.json').read_text());aliases={}
mty_names={'Abasolo','Apodaca','Cadereyta Jiménez','El Carmen','Ciénega de Flores','García','San Pedro Garza García','General Escobedo','General Zuazua','Guadalupe','Juárez','Monterrey','Pesquería','Salinas Victoria','San Nicolás de los Garza','Hidalgo','Santa Catarina','Santiago'}
# INE electoral municipality codes differ from INEGI; resolve them spatially.
from shapely.prepared import prep
nl_municipal=json.loads(Path('work/metro-shapes/nl-municipios.json').read_text())
mun_shapes=[(f['properties']['nomgeo'],shape(f['geometry'])) for f in nl_municipal['features']]
mun_prepared=[(name,g.bounds,prep(g)) for name,g in mun_shapes]
mun_votes=collections.defaultdict(collections.Counter)
for f in json.loads(Path('work/metro-shapes/nl-all.geojson').read_text())['features']:
 g=shape(f['geometry']);point=g.representative_point();x,y=point.x,point.y
 for name,(w,ss,e,n),prepared in mun_prepared:
  if w<=x<=e and ss<=y<=n and prepared.covers(point):mun_votes[int(f['properties']['MUNICIPIO'])][name]+=1;break
ine_names={code:v.most_common(1)[0][0] for code,v in mun_votes.items()}
Path('work/metro-shapes/ine-municipality-crosswalk.json').write_text(json.dumps({str(k):dict(v) for k,v in mun_votes.items()},ensure_ascii=False))
layer_catalog=json.loads(Path('src/map-layers.json').read_text());layer_catalog=[x for x in layer_catalog if x['id'] not in ['cdmx','mty']]
def rounded(v):
 if isinstance(v,(tuple,list)):return [rounded(x) for x in v]
 return round(v,6) if isinstance(v,float) else v
for city,path,crs in [('cdmx','work/metro-shapes/cdmx.json','EPSG:32614'),('mty','work/metro-shapes/nl-all.geojson','EPSG:32614')]:
 raw=Path(path).read_bytes();data=json.loads(raw);to=Transformer.from_crs('EPSG:4326',crs,always_xy=True).transform;back=Transformer.from_crs(crs,'EPSG:4326',always_xy=True).transform
 rows=[]
 for f in data['features']:
  p=f['properties']
  if city=='cdmx':sid=str(p['cve_col']);name=p['colonia'];mun=p['alc'];zid=300000+int(sid.replace('-',''))
  else:
   m=next((m for m in municipalities if m['stateCode']=='19' and m['name']==ine_names.get(int(p['MUNICIPIO']))),None)
   if not m or m['name'] not in mty_names:continue
   sid=str(int(p['ID']));name=p['NOMBRE'];mun=m['name'];zid=600000+int(p['ID'])
  g=shape(f['geometry']);g=g.buffer(0) if not g.is_valid else g
  if g.is_empty or g.geom_type not in ['Polygon','MultiPolygon']:continue
  g=transform(back,transform(to,g).simplify(2,preserve_topology=True));rows.append([zid,sid,name,mun,g])
 # Preserve existing neighborhood IDs where their coordinates fall inside a source polygon.
 for old in [z for z in legacy if z['city']==city]:
  norm=lambda x:unicodedata.normalize('NFKD',x).encode('ascii','ignore').decode().lower().strip()
  candidates=[r for r in rows if norm(r[2])==norm(old['name'])]
  containing=[r for r in candidates if r[4].covers(Point(old['lng'],old['lat']))]
  candidates=containing or candidates
  if not candidates:continue
  target=min(candidates,key=lambda r:r[4].area)
  if target[0]>=300000:target[0]=old['id']
  aliases[str(old['id'])]=target[0]
 features=[];catalog=[]
 for zid,sid,name,mun,g in rows:
  p=g.representative_point();props={'zoneId':zid,'sourceId':sid,'name':name,'municipality':mun,'type':'Colonia'};geom=mapping(g);geom['coordinates']=rounded(geom['coordinates']);check=shape(geom);geom=mapping(check.buffer(0)) if not check.is_valid else geom
  features.append({'type':'Feature','id':sid,'properties':props,'geometry':geom});catalog.append({'id':zid,'sourceId':sid,'name':name,'municipality':mun,'city':city,'lat':round(p.y,6),'lng':round(p.x,6),'state':3,'polygon':True})
 assert len({z['id'] for z in catalog})==len(catalog)
 catalog.sort(key=lambda z:(z['municipality'],z['name'],z['id']))
 Path(f'src/{city}-colonias.js').write_text('/* Source and processing: public/data/COLONIAS.md */\nexport const '+city+'Colonias='+json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+';\n')
 Path(f'public/data/colonias-{city}.geojson').write_text(json.dumps({'type':'FeatureCollection','features':features},ensure_ascii=False,separators=(',',':')))
 bounds=[min(r[4].bounds[0] for r in rows),min(r[4].bounds[1] for r in rows),max(r[4].bounds[2] for r in rows),max(r[4].bounds[3] for r in rows)]
 layer_catalog.append({'id':city,'url':f'/data/colonias-{city}.geojson','bounds':rounded(bounds)})
 meta={'features':len(catalog),'municipalities':dict(collections.Counter(z['municipality'] for z in catalog)),'sourceSha256':hashlib.sha256(raw).hexdigest(),'simplificationMetres':2,'bounds':bounds}
 Path(f'public/data/colonias-{city}-source.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));print(city,json.dumps(meta,ensure_ascii=False),flush=True)
Path('src/map-layers.json').write_text(json.dumps(layer_catalog,separators=(',',':')))
Path('src/metro-zone-aliases.json').write_text(json.dumps(aliases))

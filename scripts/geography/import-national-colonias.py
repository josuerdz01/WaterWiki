"""Import municipal boundaries from the official INEGI DCAH 2025 integrated SHP.
Run after extracting 00_integrado.zip under work/national/integrado.
Keeps existing metro catalogs/IDs and generates lazy municipality catalogs + spatial tiles.
"""
import sys,json,math,hashlib,collections,logging
from pathlib import Path
sys.path.insert(0,str(Path('work/gislibs').resolve()))
import shapefile
from shapely.geometry import shape,mapping
from shapely.ops import transform
from pyproj import Transformer
logging.getLogger('shapefile').setLevel(logging.ERROR)
base=Path('work/national/integrado/conjunto_de_datos/00as')
r=shapefile.Reader(str(base),encoding='utf-8')
project=Transformer.from_crs(base.with_suffix('.prj').read_text(),'EPSG:4326',always_xy=True).transform
mun={m['code']:m for m in json.loads(Path('src/mexico-municipalities.json').read_text())}
# These existing catalogs already have stable sample IDs and finer local coverage.
legacy=set()
for city in ['gdl','mty','cdmx']:
 s=Path('src/'+city+'-colonias.js').read_text();rows=json.loads(s[s.index('=')+1:].strip().rstrip(';'))
 for z in rows:
  for code,m in mun.items():
   if m['name']==z.get('municipality') and (city=='gdl' and m['stateCode']=='14' or city=='mty' and m['stateCode']=='19' or city=='cdmx' and m['stateCode']=='09'):legacy.add(code)
# The CDMX catalog covers the entire entity.
legacy.update(code for code,m in mun.items() if m['stateCode']=='09')
root=Path('public/data/national');root.mkdir(parents=True,exist_ok=True)
for sub in ['catalog','segments','indexes']:(root/sub).mkdir(exist_ok=True)
compact=lambda obj:json.dumps(obj,ensure_ascii=False,separators=(',',':'))
round_coords=lambda value: [round_coords(v) for v in value] if isinstance(value,(list,tuple)) else round(value,6) if isinstance(value,float) else value
catalog=collections.defaultdict(list);groups=collections.defaultdict(list);seen=set();stats=collections.Counter();skipped=collections.Counter();source_states=collections.Counter();invalid=[]
for i,sr in enumerate(r.iterShapeRecords()):
 rec=sr.record.as_dict();code=rec['cve_ent']+rec['cve_mun'];sid=rec['cvegeo'];source_states[rec['cve_ent']]+=1
 if code in legacy:skipped['retainedMetro']+=1;continue
 if code not in mun:invalid.append({'sourceId':sid,'reason':'municipality not in catalog'});continue
 if sid in seen:invalid.append({'sourceId':sid,'reason':'duplicate source key'});continue
 seen.add(sid)
 g=shape(sr.shape.__geo_interface__)
 if not g.is_valid:g=g.buffer(0)
 if g.is_empty or g.geom_type not in ['Polygon','MultiPolygon']:invalid.append({'sourceId':sid,'reason':'empty or invalid geometry'});continue
 # Three metres in the original projected CRS; preserve topology, holes and multipolygons.
 g=transform(project,g.simplify(3,preserve_topology=True));point=g.representative_point();m=mun[code]
 z={'id':10000000000000+int(sid),'sourceId':sid,'name':rec['nom_asen'].strip(),'municipality':m['name'],'municipalityCode':code,'region':m['state'],'city':'mx-'+code,'lat':round(point.y,6),'lng':round(point.x,6),'state':3,'polygon':True,'national':True,'source':'INEGI DCAH 2025','type':rec['tipo'].strip(),'updated':rec['fecha_act']}
 catalog[code].append(z);stats[rec['cve_ent']]+=1
 bounds=list(g.bounds);tile=(rec['cve_ent'],math.floor(point.x/.05),math.floor(point.y/.05))
 groups[tile].append({'type':'Feature','id':sid,'properties':{'zoneId':z['id'],'zone':z},'geometry':{'type':g.geom_type,'coordinates':round_coords(mapping(g)['coordinates'])},'bbox':bounds})
 if (i+1)%10000==0:print('processed',i+1,flush=True)
indexes=collections.defaultdict(list)
for (state,x,y),features in groups.items():
 # Bound files to at most 120 geometries, even in dense city centers.
 for start in range(0,len(features),120):
  rows=features[start:start+120];id=f'mx-{state}-{x}_{y}-{start//120}';url=f'/data/national/segments/{id}.geojson'
  bounds=[min(f['bbox'][0] for f in rows),min(f['bbox'][1] for f in rows),max(f['bbox'][2] for f in rows),max(f['bbox'][3] for f in rows)]
  for f in rows:del f['bbox']
  (Path('public')/url.lstrip('/')).write_text(compact({'type':'FeatureCollection','features':rows}))
  indexes[state].append({'id':id,'stateCode':state,'url':url,'bounds':[round(v,6) for v in bounds],'count':len(rows)})
manifest=[]
for state,entries in indexes.items():
 (root/'indexes'/f'{state}.json').write_text(compact(entries));b=[min(e['bounds'][0] for e in entries),min(e['bounds'][1] for e in entries),max(e['bounds'][2] for e in entries),max(e['bounds'][3] for e in entries)]
 manifest.append({'id':state,'url':f'/data/national/indexes/{state}.json','bounds':b,'count':stats[state]})
for code,rows in catalog.items():(root/'catalog'/f'mx-{code}.json').write_text(compact(sorted(rows,key=lambda z:z['name'])))
(root/'index.json').write_text(compact(manifest));Path('src/national-coverage.json').write_text(compact({f'mx-{c}':len(rows) for c,rows in catalog.items()}))
metadata={'title':'INEGI DCAH 2025 Integrado','source':'https://www.inegi.org.mx/app/biblioteca/ficha.html?upc=794551163078','download':'https://www.inegi.org.mx/contenidos/productos/prod_serv/contenidos/espanol/bvinegi/productos/geografia/delimitaciones/794551163078_s.zip','integratedZipSha256':hashlib.sha256(Path('work/national/00_integrado.zip').read_bytes()).hexdigest(),'sourceRecords':len(r),'sourceStates':dict(source_states),'importedPolygons':sum(stats.values()),'municipalities':len(catalog),'statesWithNewPolygons':len(stats),'retainedMetroRecords':skipped['retainedMetro'],'segments':sum(len(v) for v in indexes.values()),'simplificationMetres':3,'coverage':'Municipal boundaries available in INEGI DCAH 2025; does not cover every locality in Mexico. Existing GDL, MTY and CDMX municipal catalogs retained.','exceptions':invalid}
(root/'source.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2));print(json.dumps({k:v for k,v in metadata.items() if k not in ['exceptions','sourceStates']},ensure_ascii=False))

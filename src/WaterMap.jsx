import {createPortal} from 'react-dom';
import {mergeNationalZones} from './lib/nationalZones';
import {visibleSegments as getVisibleSegments,geometry} from './lib/mapGeometry';
import React,{useEffect,useRef,useState,useMemo} from 'react';
import {MapPin,RotateCw,LocateFixed,LoaderCircle} from 'lucide-react';
import {getMapsConfig,loadGoogleMaps,mapStyles} from './lib/googleMaps';
import {colors,labels,matchesColonia} from './data';

export default function WaterMap({city,zones,reports,selected,onSelect,filter,search,municipality='all',theme,palette=colors}){
  const canvas=useRef(null),map=useRef(null),layerRef=useRef(null),pointsRef=useRef([]),layersRef=useRef([]),preserveCamera=useRef(false),view=useRef(null);const index=useMemo(()=>{const result=new globalThis.Map();for(const r of reports){if(!result.has(r.zone))result.set(r.zone,[]);result.get(r.zone).push(r)}for(const rows of result.values())rows.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));return result},[reports]);const zoneIndex=useMemo(()=>new globalThis.Map(zones.map(z=>[z.id,z])),[zones,zones.length]);view.current={city,zones,selected,onSelect,filter,search,municipality,palette,index,zoneIndex};
  const [gpsHost,setGpsHost]=useState(null),[gpsBusy,setGpsBusy]=useState(false),[gpsMessage,setGpsMessage]=useState('');const gps=useRef({version:0,marker:null,accuracy:null,pending:false});
  function locate(){if(gps.current.pending||!map.current)return;if(!navigator.geolocation){setGpsMessage('Tu navegador no permite acceder a la ubicación.');return}gps.current.pending=true;setGpsBusy(true);setGpsMessage('');const version=++gps.current.version;navigator.geolocation.getCurrentPosition(position=>{if(version!==gps.current.version||!map.current)return;gps.current.pending=false;setGpsBusy(false);const api=window.google.maps,center={lat:position.coords.latitude,lng:position.coords.longitude};gps.current.marker?.setMap(null);gps.current.accuracy?.setMap(null);gps.current.accuracy=new api.Circle({map:map.current,center,radius:Math.max(0,position.coords.accuracy),fillColor:'#21a5dc',fillOpacity:.12,strokeColor:'#21a5dc',strokeOpacity:.3,strokeWeight:1,clickable:false});gps.current.marker=new api.Marker({map:map.current,position:center,title:'Tu ubicación',zIndex:1000,clickable:false,icon:{path:api.SymbolPath.CIRCLE,scale:7,fillColor:'#1687df',fillOpacity:1,strokeColor:'#fff',strokeWeight:3}});map.current.panTo(center);map.current.setZoom(position.coords.accuracy>1000?13:16)},error=>{if(version!==gps.current.version)return;gps.current.pending=false;setGpsBusy(false);setGpsMessage(error.code===1?'Activa el permiso de ubicación para centrar el mapa.':error.code===3?'La ubicación tardó demasiado. Vuelve a intentar.':'No pudimos obtener tu ubicación. Vuelve a intentar.')},{enableHighAccuracy:true,timeout:15000,maximumAge:30000})}
  const [nearViewport,setNearViewport]=useState(false);
  useEffect(()=>{const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setNearViewport(true);observer.disconnect()}},{rootMargin:'200px'});observer.observe(canvas.current);return()=>observer.disconnect()},[]);
  const [status,setStatus]=useState('loading'),[attempt,retry]=useState(0),[ready,setReady]=useState(0),[layerError,setLayerError]=useState(false),[coverage,setCoverage]=useState('');
  useEffect(()=>{if(!nearViewport)return;let alive=true;const oldAuthFailure=window.gm_authFailure;
    window.gm_authFailure=()=>{if(alive)setStatus('error');oldAuthFailure?.()};
    setStatus('loading');
    getMapsConfig().then(async config=>{
      if(!alive)return;
      if(!config.apiKey){setStatus('unconfigured');return}
      await loadGoogleMaps(config.apiKey);if(!alive)return;
      map.current=new window.google.maps.Map(canvas.current,{center:city.center,zoom:city.zoom,styles:theme==='light'?[]:mapStyles,mapTypeControl:false,streetViewControl:false,fullscreenControl:true,zoomControl:true,gestureHandling:matchMedia('(max-width:700px), (pointer:coarse)').matches?'greedy':'cooperative',backgroundColor:'#202421'});
      const control=document.createElement('div');control.className='map-gps-control';map.current.controls[window.google.maps.ControlPosition.RIGHT_BOTTOM].push(control);setGpsHost(control);setGpsBusy(false);
      setStatus('ready');setReady(n=>n+1);
    }).catch(()=>{if(alive)setStatus('error')});
    return()=>{alive=false;gps.current.version++;gps.current.pending=false;gps.current.marker?.setMap(null);gps.current.accuracy?.setMap(null);window.gm_authFailure=oldAuthFailure;if(map.current)window.google?.maps.event.clearInstanceListeners(map.current);map.current=null};
  },[attempt,nearViewport]);
  useEffect(()=>{map.current?.setOptions({styles:theme==='light'?[]:mapStyles})},[theme,ready]);
  useEffect(()=>{const el=canvas.current;if(!el)return;const stop=e=>{if(e.type.startsWith('gesture')||e.touches?.length>1)e.preventDefault()};for(const name of ['gesturestart','gesturechange','touchstart','touchmove'])el.addEventListener(name,stop,{passive:false});return()=>{for(const name of ['gesturestart','gesturechange','touchstart','touchmove'])el.removeEventListener(name,stop)}},[]);
  useEffect(()=>{const media=matchMedia('(max-width:700px), (pointer:coarse)'),update=()=>map.current?.setOptions({gestureHandling:media.matches?'greedy':'cooperative'});update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update)},[ready]);
  useEffect(()=>{if(!map.current)return;if(preserveCamera.current){preserveCamera.current=false;return}const selectedZone=zones.find(z=>z.id===view.current.selected&&z.city===city.id&&z.polygon);if(selectedZone){map.current.setCenter({lat:selectedZone.lat,lng:selectedZone.lng});map.current.setZoom(15);return}map.current.setCenter(city.center);map.current.setZoom(city.zoom);if(city.bounds){const [west,south,east,north]=city.bounds;map.current.fitBounds({west,south,east,north},30)}},[city,ready]);
  useEffect(()=>{if(!map.current)return;let cancelled=false;const api=window.google.maps,overlays=[],listeners=[];
    setLayerError(false);
    const latest=id=>view.current.index.get(id)||[];
    const matches=z=>{const v=view.current;return (v.filter==='all'||(latest(z.id)[0]?.state??3)===v.filter)&&matchesColonia(z,v.search)};
    const open=zone=>{if(zone.city!==view.current.city.id)preserveCamera.current=true;view.current.onSelect(zone.id)};
    const style=feature=>{const v=view.current,z=v.zoneIndex.get(Number(feature.getProperty('zoneId')));if(!z||!matches(z))return {visible:false};const st=latest(z.id)[0]?.state??3,active=v.selected===z.id;return {visible:true,fillColor:v.palette[st],fillOpacity:active?.45:st===3?.07:.38,strokeColor:active?v.palette[st]:st===3?'#8c9096':v.palette[st],strokeOpacity:active?1:.55,strokeWeight:active?2:.65,zIndex:active?3:1}};
    const loaded=new globalThis.Map(),pending=new Set();let visibleSegments=new Set(),coverageVersion=0;
    const inside=(bounds,z)=>bounds.contains({lat:z.lat,lng:z.lng});
    function refreshPoints(){const bounds=map.current?.getBounds();if(!bounds)return;overlays.splice(0).forEach(o=>o.setMap(null));const v=view.current;
      for(const z of v.zones.filter(z=>(!z.polygon&&z.city!=='gdl'||z.dynamic)&&!z.needsLocationRefresh&&(latest(z.id).length||(z.dynamic&&v.selected===z.id))&&inside(bounds,z)&&matches(z)).slice(0,300)){const st=latest(z.id)[0]?.state??3;const circle=(z.dynamic||z.municipal)?new api.Marker({map:map.current,position:{lat:z.lat,lng:z.lng},title:z.name,icon:{path:api.SymbolPath.CIRCLE,scale:8,fillColor:v.palette[st],fillOpacity:1,strokeColor:'#fff',strokeWeight:2}}):new api.Circle({map:map.current,center:{lat:z.lat,lng:z.lng},radius:z.municipal?350:95,fillColor:v.palette[st],fillOpacity:.45,strokeColor:v.palette[st],strokeWeight:1,clickable:true});circle.__zone=z;overlays.push(circle);circle.addListener('click',()=>open(z,{lat:z.lat,lng:z.lng}))}pointsRef.current=overlays;
    }
    async function updateCoverage(){const bounds=map.current?.getBounds();if(!bounds)return;const sw=bounds.getSouthWest(),ne=bounds.getNorthEast(),version=++coverageVersion;const box=[sw.lng(),sw.lat(),ne.lng(),ne.lat()],zoom=map.current.getZoom()||0;
      setCoverage(zoom<11?'Acércate para ver los límites de colonias':'Cargando límites de colonias…');
      let active;try{active=await getVisibleSegments(box,zoom)}catch{if(!cancelled&&version===coverageVersion){setLayerError(true);setCoverage('No pudimos cargar los límites. Mueve el mapa para reintentar.')}return}
      if(cancelled||version!==coverageVersion)return;
      setCoverage(zoom<11?'Acércate para ver los límites de colonias':active.length?'Límites disponibles · INEGI DCAH 2025 y fuentes locales':'Sin polígonos disponibles en esta zona');
      visibleSegments=new Set(active.map(entry=>entry.id));
      for(const [id,layer] of loaded)if(!visibleSegments.has(id)){layer.setMap(null);api.event.clearInstanceListeners(layer);loaded.delete(id)}
      layersRef.current=[...loaded.values()];
      for(const entry of active){if(loaded.has(entry.id)||pending.has(entry.id))continue;pending.add(entry.id);geometry(entry,{isNeeded:()=>!cancelled&&visibleSegments.has(entry.id)}).then(geo=>{if(cancelled||!visibleSegments.has(entry.id))return;const rows=geo.features.map(f=>f.properties.zone).filter(Boolean);for(const z of rows)view.current.zoneIndex.set(z.id,z);mergeNationalZones(rows);const layer=new api.Data({map:map.current});layer.addGeoJson(geo);layer.setStyle(style);layer.__claraStyle=style;loaded.set(entry.id,layer);layersRef.current=[...loaded.values()];layer.addListener('click',event=>{const z=view.current.zoneIndex.get(Number(event.feature.getProperty('zoneId')));if(z)open(z,event.latLng)});setLayerError(false)}).catch(error=>{if(!cancelled&&error.name!=='AbortError')setLayerError(true)}).finally(()=>pending.delete(entry.id))}refreshPoints();
    }
    listeners.push(map.current.addListener('idle',updateCoverage));updateCoverage();layerRef.current={refresh:refreshPoints};
    return()=>{cancelled=true;listeners.forEach(l=>l.remove());overlays.forEach(o=>o.setMap(null));loaded.forEach(layer=>{layer.setMap(null);api.event.clearInstanceListeners(layer)});pointsRef.current=[];layersRef.current=[];layerRef.current=null};
  },[ready]);
  useEffect(()=>{for(const layer of layersRef.current)layer.setStyle(layer.__claraStyle);layerRef.current?.refresh()},[reports,selected,filter,search,municipality,theme,palette,ready]);
  useEffect(()=>{const z=zones.find(z=>z.id===selected);if(map.current&&(z?.dynamic||z?.polygon)&&!z.needsLocationRefresh){map.current.panTo({lat:z.lat,lng:z.lng});map.current.setZoom(15)}},[selected,ready]);
  useEffect(()=>{if(map.current&&!city.municipalityCode)map.current.setZoom(Math.max(14,map.current.getZoom()||11))},[selected]);
  useEffect(()=>{if(!map.current||municipality==='all')return;const bounds=new window.google.maps.LatLngBounds();zones.filter(z=>z.municipality===municipality).forEach(z=>bounds.extend({lat:z.lat,lng:z.lng}));if(!bounds.isEmpty())map.current.fitBounds(bounds,35)},[municipality,ready]);
  useEffect(()=>{const z=zones.find(z=>z.id===selected);if(z&&map.current)map.current.panTo({lat:z.lat,lng:z.lng})},[selected,ready]);
  return <div className="google-map-shell">{status==='ready'&&gpsHost&&createPortal(<button type="button" className="map-gps-button" aria-label={gpsBusy?'Buscando mi ubicación GPS':'Centrar mapa en mi ubicación GPS'} title="Mi ubicación" disabled={gpsBusy} aria-busy={gpsBusy} onClick={locate}>{gpsBusy?<LoaderCircle size={21} className="spin" aria-hidden="true"/>:<LocateFixed size={21} strokeWidth={1.8} aria-hidden="true"/>}</button>,gpsHost)}{gpsMessage&&<div className="map-gps-message" role="alert">{gpsMessage}<button type="button" aria-label="Cerrar mensaje de ubicación" onClick={()=>setGpsMessage('')}>×</button></div>}<div className="google-map-canvas" ref={canvas} aria-label={`Mapa de ${city.name}`}/>{status==='ready'&&(layerError||coverage.startsWith('Acércate')||coverage.startsWith('Sin polígonos'))&&<div className="map-layer-note" role="status">{layerError?'No se pudieron cargar algunos límites. Mueve el mapa para reintentar.':coverage}</div>}{status!=='ready'&&<div className="map-unavailable" role="status"><MapPin size={26}/><h3>{status==='loading'?'Cargando mapa…':'Mapa no disponible'}</h3><p>{status==='loading'?city.name:'Puedes consultar las colonias y registrar aportes en la lista.'}</p>{status==='error'&&<button className="outline" onClick={()=>retry(n=>n+1)}><RotateCw size={14}/>Volver a intentar</button>}</div>}</div>
}

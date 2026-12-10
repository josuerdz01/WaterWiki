import {useEffect,useRef,useState} from 'react';
// Only lightweight city metadata is synchronized. Full photos/notes load per selected zone.
const histories=new Map();
export function useReportSync(onReports,{city,zone}){
 const httpOnly=import.meta.env.VITE_AWS_BACKEND==='true';
 const [status,S]=useState('connecting'),scope=useRef(),loadSelected=useRef(()=>{});scope.current={city,zone};
 useEffect(()=>{
  let closed=false,ws,retry,ping,watchdog,httpTimer,attempt=0,last=0,httpBusy=false,index=[],lastPayload='';const timers=new Set(),controllers=new Set(),pending=new Set();
  S('connecting');onReports([]);
  const publish=()=>{if(closed||scope.current.city!==city)return;const rows=histories.get(city+':'+scope.current.zone)?.rows||[],details=new Map(rows.map(r=>[r.id,r]));onReports(index.map(r=>details.get(r.id)||r))};
  async function details(){const selected=scope.current.zone,key=city+':'+selected;if(closed||!selected||pending.has(key))return;const cached=histories.get(key),ids=new Set(cached?.rows.map(r=>r.id)||[]);if(cached&&Date.now()-cached.time<60000&&!index.some(r=>r.zone===selected&&!ids.has(r.id)))return;pending.add(key);const controller=new AbortController();controllers.add(controller);try{const response=await fetch(`/api/reports?city=${encodeURIComponent(city)}&zone=${selected}`,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error();const rows=await response.json();if(!Array.isArray(rows)||closed)return;histories.delete(key);histories.set(key,{rows,time:Date.now()});while(histories.size>12)histories.delete(histories.keys().next().value);if(scope.current.zone===selected)publish()}catch{}finally{controllers.delete(controller);pending.delete(key)}}
  loadSelected.current=()=>{publish();details()};
  function accept(rows){const payload=JSON.stringify(rows);if(payload===lastPayload)return;lastPayload=payload;index=rows;publish();details()}
  const later=(fn,ms)=>{const timer=setTimeout(()=>{timers.delete(timer);fn()},ms);timers.add(timer);return timer};
  async function refresh(){if(closed||httpBusy)return;httpBusy=true;const controller=new AbortController();controllers.add(controller);const timeout=setTimeout(()=>controller.abort(),12000);try{const response=await fetch(`/api/reports?city=${encodeURIComponent(city)}&view=index`,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error();const rows=await response.json();if(!Array.isArray(rows))throw Error();if(!closed){accept(rows);if(!ws||ws.readyState!==1||!last)S('polling')}}catch{if(!closed&&(!ws||ws.readyState!==1||!last))S('offline')}finally{clearTimeout(timeout);controllers.delete(controller);httpBusy=false}}
  function fallback(){if(closed||httpTimer)return;refresh();httpTimer=setInterval(refresh,15000)}
  function stopFallback(){clearInterval(httpTimer);httpTimer=null}
  function connect(){if(closed)return;last=0;try{ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/live?city=${encodeURIComponent(city)}&view=index`)}catch{fallback();retry=later(connect,10000);return}const socket=ws;watchdog=later(()=>{if(ws===socket&&!last){fallback();socket.close()}},8000);
   socket.onopen=()=>{if(closed)return;ping=setInterval(()=>{if(socket.readyState===1){if(last&&Date.now()-last>20000){fallback();socket.close();return}socket.send('sync')}},5000)};
   socket.onmessage=e=>{if(closed||ws!==socket)return;try{const data=JSON.parse(e.data);if(Array.isArray(data))accept(data);else if(data?.type!=='unchanged')throw Error();last=Date.now();attempt=0;S('live');stopFallback();clearTimeout(watchdog)}catch{fallback()}};
   socket.onerror=()=>{if(!closed)fallback()};socket.onclose=()=>{if(ws!==socket)return;clearInterval(ping);clearTimeout(watchdog);if(closed)return;fallback();retry=later(connect,Math.min(30000,2000*2**Math.min(attempt++,4)))};
  }
  const online=()=>{refresh();if(!httpOnly&&(!ws||ws.readyState>1)){clearTimeout(retry);connect()}},visible=()=>{if(document.visibilityState==='visible')online()};window.addEventListener('online',online);document.addEventListener('visibilitychange',visible);const saved=()=>{histories.delete(city+':'+scope.current.zone);refresh()};window.addEventListener('waterwiki:reports',saved);refresh();if(httpOnly)fallback();else connect();
  return()=>{closed=true;timers.forEach(clearTimeout);clearInterval(ping);stopFallback();controllers.forEach(c=>c.abort());ws?.close();window.removeEventListener('waterwiki:reports',saved);window.removeEventListener('online',online);document.removeEventListener('visibilitychange',visible)};
 },[city,onReports]);
 useEffect(()=>{loadSelected.current()},[city,zone]);
 return status;
}

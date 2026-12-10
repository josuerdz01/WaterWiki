import React,{useEffect,useRef,useState} from 'react';
const callbacks=new WeakMap();let observer;
function observe(el,callback){
 if(!('IntersectionObserver' in window)){callback();return()=>{}}
 observer??=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){callbacks.get(entry.target)?.();observer.unobserve(entry.target);callbacks.delete(entry.target)}},{rootMargin:'120px'});
 callbacks.set(el,callback);observer.observe(el);return()=>{observer.unobserve(el);callbacks.delete(el)};
}
export default function LazyImage({src,alt='',...props}){const ref=useRef(),[visible,show]=useState(false);useEffect(()=>observe(ref.current,()=>show(true)),[]);return <img {...props} ref={ref} alt={alt} src={visible?src:undefined} loading="lazy" decoding="async"/>}

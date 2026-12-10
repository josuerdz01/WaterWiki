import {useEffect} from 'react';

// Complete an intentional downward page gesture without capturing nested scrolling.
export default function useMapScrollSnap(section){
 useEffect(()=>{
  if(section!=='map')return;
  const workspace=document.querySelector('.explore-workspace');
  if(!workspace)return;
  const desktop=matchMedia('(min-width:701px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let timer,frame,intentAt=0,animating=false,lastY=scrollY;
  const nested=target=>target instanceof Element&&target.closest('.overlay,.colony-list,#colony-detail,input,textarea,select,[contenteditable=true]');
  const cancel=()=>{cancelAnimationFrame(frame);animating=false};
  const settle=()=>{
   if(animating||!desktop.matches||!intentAt||Date.now()-intentAt>1000||document.querySelector('.overlay'))return;
   const top=workspace.getBoundingClientRect().top;
   if(top<=4||top>Math.min(420,innerHeight*.55)||scrollY<20)return;
   intentAt=0;
   const start=scrollY,target=start+top;
   if(reduced.matches){window.scrollTo({top:target,behavior:'instant'});return}
   animating=true;const began=performance.now(),duration=760;
   const step=now=>{
    const t=Math.min(1,(now-began)/duration),ease=-(Math.cos(Math.PI*t)-1)/2;
    window.scrollTo({top:start+(target-start)*ease,behavior:'instant'});
    if(t<1)frame=requestAnimationFrame(step);else animating=false;
   };
   frame=requestAnimationFrame(step);
  };
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(settle,140)};
  const wheel=e=>{
   if(e.ctrlKey||Math.abs(e.deltaY)<=Math.abs(e.deltaX)||nested(e.target))return;
   cancel();intentAt=e.deltaY>0?Date.now():0;schedule();
  };
  const key=e=>{
   if(nested(e.target)||e.altKey||e.metaKey||e.ctrlKey)return;
   if(['ArrowDown','PageDown',' '].includes(e.key)&&!e.shiftKey){cancel();intentAt=Date.now();schedule()}
   else if(['ArrowUp','PageUp','Home','Escape'].includes(e.key)){cancel();intentAt=0}
  };
  const scroll=()=>{const y=scrollY;if(!animating&&desktop.matches&&!document.querySelector('.overlay')){if(y>lastY+1){intentAt=Date.now();schedule()}else if(y<lastY-1){intentAt=0;clearTimeout(timer)}}lastY=y};
  const pointer=()=>{cancel();intentAt=0};
  addEventListener('wheel',wheel,{passive:true});addEventListener('scroll',scroll,{passive:true});addEventListener('keydown',key);addEventListener('pointerdown',pointer);addEventListener('resize',pointer);
  return()=>{cancel();clearTimeout(timer);removeEventListener('wheel',wheel);removeEventListener('scroll',scroll);removeEventListener('keydown',key);removeEventListener('pointerdown',pointer);removeEventListener('resize',pointer)};
 },[section]);
}

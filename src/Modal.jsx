import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';

// Shared sheet shell: fixed heading/actions with one independently scrolling body.
export default function Modal({children,heading,onClose,closeLabel='Cerrar',closeDisabled=false,closing=false,as:Panel='section',onSubmit,labelledBy,label,footer,afterHeader,bodyClassName=''}){
 const panel=useRef(),close=useRef(),latest=useRef();latest.current={onClose,closeDisabled};
 useEffect(()=>{
  const previous=document.activeElement,overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';close.current?.focus({preventScroll:true});
  const key=e=>{
   if(e.key==='Escape'&&!latest.current.closeDisabled){e.preventDefault();latest.current.onClose()}
   if(e.key!=='Tab')return;
   const controls=[...panel.current.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
   const first=controls[0],last=controls.at(-1);
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
  };
  document.addEventListener('keydown',key);
  return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key);if(previous?.isConnected)previous.focus({preventScroll:true})};
 },[]);
 return createPortal(<div className={`overlay ${closing?'is-closing':''}`}><Panel ref={panel} className="modal" role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-label={label} onSubmit={onSubmit}><div className="modal-head"><span className="eyebrow">{heading}</span><button ref={close} type="button" onClick={onClose} disabled={closeDisabled} aria-label={closeLabel}><X size={20}/></button></div>{afterHeader}<div className={`modal-body${bodyClassName?' '+bodyClassName:''}`}>{children}</div>{footer&&<div className="modal-actions">{footer}</div>}</Panel></div>,document.body);
}

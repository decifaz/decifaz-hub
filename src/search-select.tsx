import {useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ChevronDown,X} from 'lucide-react'

export type SearchOption={id:string;label:string;hint?:string;search?:string}
export const normalizeOption=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ')

type Props={
 label:string;options:SearchOption[];value:string;on:(value:string)=>void
 empty?:string;note?:ReactNode;required?:boolean;clearable?:boolean;selectedLabel?:string
 remote?:{search:(text:string)=>void;status:'loading'|'ready'|'error';retry:()=>void}
 manual?:{text:string;onText:(text:string)=>void}
 inputProps?:{autoComplete?:string;maxLength?:number;'data-city-field'?:boolean}
}

export function SearchSelect({label,options,value,on,empty,note,required,manual,inputProps,selectedLabel,remote,clearable=true}:Props){
 const id=useId(),ref=useRef<HTMLInputElement>(null),list=useRef<HTMLUListElement>(null)
 const root=useRef<HTMLDivElement>(null),outsidePointer=useRef(false)
 const inlinePopup=Boolean(remote)
 const current=manual?.text??options.find(option=>option.id===value)?.label??selectedLabel??''
 const [draft,setDraft]=useState<{value:string;text:string}|null>(null)
 const [open,setOpen]=useState(false),[active,setActive]=useState<string>()
 const searching=manual?Boolean(draft):draft?.value===value
 const text=manual?current:searching?draft?.text??current:current
 const query=normalizeOption(searching?text:'')
 const words=query.split(' ')
 const matches=(remote?.status==='loading'||remote?.status==='error'?[]:options).map(option=>{
  const name=normalizeOption(option.label),searchable=normalizeOption([option.label,option.hint,option.search].filter(Boolean).join(' '))
  return {option,score:name===query?0:name.startsWith(query)?1:2,include:Boolean(remote)||words.every(word=>searchable.includes(word))}
 }).filter(item=>item.include).sort((a,b)=>a.score-b.score).slice(0,40).map(item=>item.option)
 const activeIndex=matches.findIndex(option=>option.id===active)
 const byName=new Map<string,SearchOption[]>()
 for(const option of options){const same=byName.get(option.label)??[];same.push(option);byName.set(option.label,same)}
 useLayoutEffect(()=>{
  ref.current?.setCustomValidity(!manual&&searching&&text!==current?'Escolha uma opção da lista ou limpe o campo.':'')
 },[manual,searching,text,current])
 useLayoutEffect(()=>{
  if(open&&activeIndex>=0)list.current?.children[activeIndex]?.scrollIntoView({block:'nearest'})
 },[open,activeIndex])
 useEffect(()=>{
  if(!open||!inlinePopup)return
  let timeout:number|undefined
  function pointerDown(event:PointerEvent){
   outsidePointer.current=event.target instanceof Node&&!root.current?.contains(event.target)
  }
  function pointerFinished(){
   if(!outsidePointer.current)return
   // A focus change on pointerdown must not move the button before its click.
   timeout=window.setTimeout(()=>{
    // An intervening edit or keyboard action supersedes the outside click.
    if(!outsidePointer.current)return
    outsidePointer.current=false
    setOpen(false);setActive(undefined)
   },0)
  }
  document.addEventListener('pointerdown',pointerDown,true)
  document.addEventListener('pointerup',pointerFinished,true)
  document.addEventListener('pointercancel',pointerFinished,true)
  return ()=>{
   outsidePointer.current=false;window.clearTimeout(timeout)
   document.removeEventListener('pointerdown',pointerDown,true)
   document.removeEventListener('pointerup',pointerFinished,true)
   document.removeEventListener('pointercancel',pointerFinished,true)
  }
 },[open,inlinePopup])
 function close(){setOpen(false);setActive(undefined)}
 function choose(option:SearchOption){on(option.id);setDraft(null);remote?.search('');close();ref.current?.focus()}
 function clear(){if(manual)manual.onText('');else on('');remote?.search('');setDraft(null);setActive(undefined);ref.current?.focus();setOpen(true)}
 return <div ref={root} className="field search-select" onBlur={event=>{if(!outsidePointer.current&&!event.currentTarget.contains(event.relatedTarget))close()}}>
  <label htmlFor={id}>{label}</label>
  <div className="search-select-control">
   <input {...inputProps} id={id} ref={ref} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={id+'-list'}
    aria-activedescendant={open&&activeIndex>=0?id+'-option-'+activeIndex:undefined} aria-describedby={note?id+'-note':undefined}
    autoComplete={inputProps?.autoComplete??'off'} required={required} placeholder={empty} value={text}
    onClick={()=>setOpen(true)} onChange={event=>{
     outsidePointer.current=false
     if(manual)manual.onText(event.target.value)
     remote?.search(event.target.value)
     setDraft({value,text:event.target.value});setOpen(true);setActive(undefined)
    }} onKeyDown={event=>{
     outsidePointer.current=false
     if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();remote?.search('');setDraft(null);close();return}
     if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();setOpen(true)
      const index=event.key==='ArrowDown'?(activeIndex+1)%matches.length:activeIndex<=0?matches.length-1:activeIndex-1
      setActive(matches[index]?.id)
     }
     if(event.key==='Enter'&&open&&activeIndex>=0){event.preventDefault();choose(matches[activeIndex])}
    }}/>
   {clearable&&(value||text)&&<button type="button" className="icon" aria-label={'Limpar '+label} onClick={clear}><X size={16}/></button>}
   <button type="button" className="icon" aria-label={(open?'Fechar opções de ':'Mostrar opções de ')+label} aria-controls={id+'-list'}
    onClick={()=>{if(open)close();else{ref.current?.focus();setOpen(true)}}}><ChevronDown size={17}/></button>
  </div>
  <div className="search-select-popup" data-in-flow={inlinePopup} hidden={!open}>
  <ul ref={list} id={id+'-list'} role="listbox" aria-label="Opções disponíveis" hidden={!open}>
   {matches.map((option,index)=>{
    const homonyms=byName.get(option.label)??[]
    return <li key={option.id} id={id+'-option-'+index} data-id={option.id} role="option"
     aria-selected={option.id===value} data-active={activeIndex===index}
     onPointerDown={event=>event.preventDefault()} onClick={()=>choose(option)}>
     <span>{option.label}</span>
     {(option.hint||homonyms.length>1)&&<small>{[option.hint,homonyms.length>1?'Opção '+(homonyms.indexOf(option)+1):''].filter(Boolean).join(' · ')}</small>}
    </li>
   })}
  </ul>
  {open&&remote?.status==='loading'&&<small role="status">Consultando cadastros…</small>}
  {open&&remote?.status==='error'&&<div role="alert"><small>Busca indisponível.</small> <button type="button" className="text-button" onClick={()=>{remote.retry();ref.current?.focus()}}>Tentar novamente</button></div>}
  {open&&!matches.length&&(!remote||remote.status==='ready')&&<small role="status">{manual?'Nenhuma sugestão. O valor digitado pode ser mantido.':'Nenhuma opção encontrada.'}</small>}
  </div>
  {note&&<small id={id+'-note'}>{note}</small>}
 </div>
}

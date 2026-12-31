import {WorkflowForm,hasUnsavedEdits,markFormSaved} from './workflow-form'
import {useEffect,useLayoutEffect,useId,useRef,useState,type ReactNode,type FormEvent,type HTMLInputAutoCompleteAttribute} from 'react'
import {X,Inbox} from 'lucide-react'
import {grade,type Triage} from './domain'
import {useInvalidField} from './form-guidance'
export type FieldProps={label:string; value:string|number; on:(v:string)=>void; required?:boolean; type?:string; options?:readonly string[]; placeholder?:string; min?:number|string; max?:number|string; step?:string;help?:string;autoComplete?:HTMLInputAutoCompleteAttribute}
export function Field({label,value,on,required,type='text',options,placeholder,min,max,step,help,autoComplete}:FieldProps){
 const list=useId()
 const description=help?list+'-help':undefined
 return <div className="field"><div className="field-heading"><label htmlFor={list}>{label}</label><small aria-hidden="true">{required?' *':' (opcional)'}</small></div>{options?<select id={list} aria-describedby={description} value={value} onChange={e=>on(e.target.value)} required={required}><option value="">Selecionar</option>{options.map(x=><option key={x}>{x}</option>)}</select>:type==='area'?<textarea id={list} aria-describedby={description} value={value} onChange={e=>on(e.target.value)} required={required} placeholder={placeholder}/>:<><input id={list} aria-describedby={description} autoComplete={autoComplete??(type==='email'?'email':type==='tel'?'tel':type==='url'?'url':undefined)} inputMode={type==='number'?'decimal':type==='tel'?'tel':undefined} type={type} value={value} onChange={type==='date'?undefined:e=>on(e.target.value)} onInput={type==='date'?e=>on(e.currentTarget.value):undefined} required={required} placeholder={placeholder} min={min} max={max} step={step}/></>}{help&&<small id={description} className="field-help">{help}</small>}</div>
}
export function OptionGroup({label,options,value,on,disabled=false}:{label:string;options:readonly string[];value:string;on:(value:string)=>void;disabled?:boolean}){const id=useId();return <fieldset className="option-group" disabled={disabled}><legend>{label}</legend><div>{options.map(option=><label key={option}><input type="radio" name={id} value={option} checked={value===option} onChange={()=>on(option)}/>{option}</label>)}</div></fieldset>}
export function Choices({items,value,on}:{items:string[];value:string[];on:(v:string[])=>void}){
 return <div className="choices">{items.map(item=><label key={item} className={value.includes(item)?'checked':''}><input type="checkbox" checked={value.includes(item)} onChange={e=>on(e.target.checked?[...value,item]:value.filter(x=>x!==item))}/>{item}</label>)}</div>
}
export function Tag({children,tone='neutral'}:{children:ReactNode;tone?:string}){return <span className={'tag '+tone}>{children}</span>}
export function Priority({triage}:{triage?:Triage}){const p=grade(triage);return p?<Tag tone={p.label==='A'?'green':p.label==='B'?'amber':'blue'}>{p.label} · {p.total}/15</Tag>:<Tag>{triage?'Parcial · '+triage.scores.reduce<number>((sum,n)=>sum+(n??0),0)+'/15 · '+triage.scores.filter(n=>n!==null).length+'/7 critérios':'Sem triagem'}</Tag>}
export function Empty({title='Nenhum registro encontrado',detail}:{title?:string;detail?:string}){return <div className="empty"><Inbox size={25}/><strong>{title}</strong>{detail&&<span>{detail}</span>}</div>}
export function Unavailable({title,retry}:{title:string;retry:()=>void}){return <Page title={title} description="Não foi possível carregar esta área. Os registros salvos não foram alterados."><div><button className="button primary" onClick={retry}>Tentar novamente</button></div></Page>}
export function Page({title,description,actions,children}:{title:string;description:string;actions?:ReactNode;children:ReactNode}){return <><div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{actions&&<div className="actions">{actions}</div>}</div>{children}</>}
export function Dialog({title,subtitle,onClose,children,wide=false,savedRevision}:{title:string;subtitle?:string;onClose:()=>void;children:ReactNode;wide?:boolean;savedRevision?:number}){
 const ref=useRef<HTMLDialogElement>(null)
 const titleId=useId(),[discard,setDiscard]=useState(false),continueRef=useRef<HTMLButtonElement>(null),closeRef=useRef<HTMLButtonElement>(null),lastFocus=useRef<HTMLElement|null>(null)
 function pending(){const dialog=ref.current;return !!dialog&&(Array.from(dialog.querySelectorAll('form')).some(hasUnsavedEdits)||!!dialog.querySelector('.draft-recovery'))}
 function requestClose(){const dialog=ref.current;if(dialog?.querySelector('form [disabled]')&&dialog.querySelector('button[disabled]')&&dialog.querySelector('[aria-busy=true]'))return;if(pending()){lastFocus.current=document.activeElement as HTMLElement;setDiscard(true)}else onClose()}
 useLayoutEffect(()=>{
  if(discard){continueRef.current?.focus();return}
  const previous=lastFocus.current
  if(!previous)return
  if(ref.current?.contains(previous)&&!previous.matches(':disabled')&&!previous.closest('[hidden],[inert]')&&previous.getClientRects().length)previous.focus()
  else closeRef.current?.focus()
  lastFocus.current=null
 },[discard])
 useEffect(()=>{ref.current?.querySelectorAll<HTMLFormElement>('form').forEach(markFormSaved)},[savedRevision])
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null,dialog=ref.current
  dialog?.showModal()
  const initial=dialog?.querySelector<HTMLElement>('input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled])')??dialog?.querySelector<HTMLElement>('h2');initial?.focus()
  return ()=>{dialog?.close();if(previous?.isConnected)previous.focus();else{const heading=document.querySelector<HTMLElement>('main h1');if(heading){heading.tabIndex=-1;heading.focus()}}}
 },[])
 return <dialog ref={ref} aria-labelledby={titleId} className={wide?'wide':''} onKeyDown={e=>{if(e.key!=='Tab')return;const focusable=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')).filter(el=>el.getClientRects().length&&!el.closest('[hidden],[inert]'));const first=focusable[0],last=focusable.at(-1);if(!first)return;if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}else if(!e.currentTarget.contains(document.activeElement)){e.preventDefault();first.focus()}}} onCancel={e=>{e.preventDefault();if(!discard)requestClose()}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)requestClose()}}}><div className="dialog-head" inert={discard}><div><h2 id={titleId} tabIndex={-1}>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button ref={closeRef} type="button" className="icon" aria-label="Fechar" onClick={requestClose}><X size={20}/></button></div><div className="dialog-content" inert={discard} onClickCapture={e=>{const button=(e.target as HTMLElement).closest('button');if(button&&button.type!=='submit'&&/^(Cancelar|Fechar|Fechar contrato)$/.test(button.textContent?.trim()??'')&&pending()){e.preventDefault();e.stopPropagation();requestClose()}}}>{children}</div>{discard&&<section className="discard-confirmation" role="alertdialog" aria-modal="true" aria-labelledby={titleId+'-discard'}><h3 id={titleId+'-discard'}>Descartar alterações não salvas?</h3><p>Fechar agora descarta esta edição. Os registros já salvos permanecem como estão.</p><div className="actions"><button ref={continueRef} type="button" className="button primary" onClick={()=>{setDiscard(false)}}>Continuar editando</button><button type="button" className="button danger" onClick={onClose}>Descartar edição e fechar</button></div></section>}</dialog>
}
export function Form({onSave,onClose,children,error,label='Salvar',busy=false,guided=false}:{onSave:()=>void;onClose:()=>void;children:ReactNode;error?:string;label?:string;busy?:boolean;guided?:boolean}){
 const validation=useInvalidField()
 const errorRef=useRef<HTMLParagraphElement>(null)
 useLayoutEffect(()=>{
  if(!error)return
  errorRef.current?.scrollIntoView({block:'center',behavior:'auto'})
  if(document.activeElement===document.body)errorRef.current?.focus({preventScroll:true})
 },[error])
 const submit=(e:FormEvent)=>{e.preventDefault();onSave()}
 return <WorkflowForm aria-busy={busy} onInvalidCapture={guided?validation.invalid:undefined} onInputCapture={guided?validation.changed:undefined} onSubmit={submit}><div className="dialog-body">{children}{(error||(guided&&validation.validation))&&<p ref={errorRef} tabIndex={-1} role="alert" className="form-errors">{error||validation.validation}</p>}</div><div className="dialog-foot"><button type="button" className="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="button primary" disabled={busy}>{label}</button></div></WorkflowForm>
}

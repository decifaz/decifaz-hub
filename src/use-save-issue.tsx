import {useId,useLayoutEffect,useRef,useState} from 'react'
import {revealField} from './workflow-form'
import type {SaveIssue} from './save-failure'

export function useSaveIssue(busy:boolean){
 const form=useRef<HTMLFormElement>(null)
 const [issue,setIssue]=useState<SaveIssue>()
 const messageId=useId()
 useLayoutEffect(()=>{
  if(busy||!issue?.field)return
  const marker=Array.from(form.current?.querySelectorAll<HTMLElement>('[data-save-field]')??[])
   .find(element=>element.dataset.saveField===issue.field)
  const control=marker?.querySelector<HTMLElement>('input, select, textarea')
  if(!control)return
  const descriptions=()=>new Set((control.getAttribute('aria-describedby')??'').split(/\s+/).filter(Boolean))
  control.setAttribute('aria-describedby',[...descriptions(),messageId].join(' '))
  revealField(control)
  return ()=>{
   const remaining=descriptions()
   remaining.delete(messageId)
   if(remaining.size)control.setAttribute('aria-describedby',[...remaining].join(' '))
   else control.removeAttribute('aria-describedby')
  }
 },[busy,issue,messageId])
 const messageAt=(field?:string)=>issue&&issue.field===field?<p role="alert" id={messageId}>{issue.message}</p>:null
 const clearFieldIssue=()=>{if(issue?.field)setIssue(undefined)}
 const attachForm=(element:HTMLFormElement)=>{form.current=element}
 return {attachForm,messageAt,setIssue,clearFieldIssue}
}

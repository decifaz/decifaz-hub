import {useEffect,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {SearchSelect} from './search-select'

// Meetings keep their existing text snapshot. Choosing a suggestion never grants
// access or infers an assignment UUID for historical text-only records.
export function MemberOwnerField({client,workspace,value,on}:{client:SupabaseClient;workspace:string;value:string;on:(value:string)=>void}){
 const [directory,setDirectory]=useState<{workspace:string;people:{id:string;name:string}[];error:boolean}>()
 const [retry,setRetry]=useState(0)
 useEffect(()=>{let live=true;setDirectory(undefined);void client.rpc('hub_work_assignees',{w:workspace}).then(r=>{if(live)setDirectory({workspace,people:r.error?[]:r.data??[],error:Boolean(r.error)})});return()=>{live=false}},[client,workspace,retry])
 const current=directory?.workspace===workspace?directory:undefined
 const options=current?.people.map(person=>({id:person.id,label:person.name}))??[]
 return <div><SearchSelect label="Responsável pela reunião" required options={options} value="" manual={{text:value,onText:on}}
  on={id=>on(options.find(option=>option.id===id)?.label??value)} note="Escolha um integrante ativo ou informe o responsável em texto."/>
  {!current&&<p role="status">Consultando integrantes…</p>}{current?.error&&<p role="status">Sugestões indisponíveis. Você pode manter o responsável em texto. <button type="button" className="text-button" onClick={()=>setRetry(n=>n+1)}>Tentar integrantes novamente</button></p>}</div>
}

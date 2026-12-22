import {useEffect,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {normalizeOption,SearchSelect,type SearchOption} from './search-select'

type CompanyRow={id:string;name:string;city:string;segment:string}
type Result={workspace:string;query:string;options:SearchOption[];failed:boolean}

export function CompanySearch({client,workspace,value,on}:{
 client:SupabaseClient;workspace:string;value:SearchOption|null;on:(value:SearchOption|null)=>void
}){
 const [query,setQuery]=useState(''),[result,setResult]=useState<Result>(),[retry,setRetry]=useState(0)
 useEffect(()=>{
  let current=true
  const timer=setTimeout(()=>{
   void client.rpc('hub_crm_page',{w:workspace,q:query,sort_by:'Nome',page_size:25,page_offset:0}).then(({data,error})=>{
    if(!current)return
    const failed=Boolean(error)||!Array.isArray(data?.rows)
    const options=failed?[]:(data.rows as CompanyRow[]).map(row=>({
     id:row.id,label:row.name,hint:[row.city,row.segment].filter(Boolean).join(' · '),
    }))
    setResult({workspace,query,options,failed})
   })
  },180)
  return ()=>{current=false;clearTimeout(timer)}
 },[client,workspace,query,retry])
 const response=result?.workspace===workspace&&result.query===query?result:undefined
 const options=response?.options??[]
 const selected=value?options.find(option=>option.id===value.id)??value:undefined
 return <SearchSelect label="Empresa existente" value={selected?.id??''}
  selectedLabel={selected?.label} note={selected?.hint} options={options} on={id=>on(options.find(option=>option.id===id)??null)}
  required empty="Pesquisar por empresa ou localidade" inputProps={{maxLength:300}}
  remote={{search:text=>setQuery(normalizeOption(text)),status:response?response.failed?'error':'ready':'loading',
   retry:()=>{setResult(undefined);setRetry(value=>value+1)}}}/>
}
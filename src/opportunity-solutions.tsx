import {useEffect,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {Proposal} from './domain'
import {Choices,Tag} from './ui'
import type {Solution} from './shared-catalog'
import type {Opportunity} from './opportunity-data'
import {allRows} from './load-all'

type ContractEvidence = {proposal_id:string|null;status:string}
type Evidence = {name:string;selected:boolean;validated:boolean;sent:boolean;contracts:string[]}

export function OpportunitySolutions({client,workspace,op,catalog,proposals,editable,busy,revision,choose,validate}:{
 client:SupabaseClient;workspace:string;op:Opportunity;catalog:Solution[];proposals:Proposal[]|undefined;editable:boolean;busy:boolean;revision:number
 choose:(ids:string[])=>void;validate:(ids:string[])=>void
}){
 const [read,setRead]=useState<{rows?:ContractEvidence[];failed?:boolean}>()
 useEffect(()=>{
  let live=true
  void allRows(client.from('hub_contracts').select('proposal_id,status')
   .eq('workspace_id',workspace).eq('opportunity_id',op.id).order('id').returns<ContractEvidence[]>())
   .then(({data,error})=>{if(live)setRead(error?{failed:true}:{rows:data??[]})})
  return()=>{live=false}
 },[client,workspace,op.id,op.revision,revision])

 const selected=catalog.filter(item=>op.solution_ids.includes(item.id))
 const validated=op.validated_solution_ids??[]
 const evidence=new Map<string,Evidence>()
 for(const item of selected){
  evidence.set(item.id,{name:item.name,selected:true,validated:validated.includes(item.id),sent:false,contracts:[]})
 }
 for(const offer of proposals??[]){
  const contracts=(read?.rows??[]).filter(row=>row.proposal_id===offer.id).map(row=>row.status)
  if(!offer.sentAt&&!contracts.length)continue
  const snapshots=offer.catalog_snapshot??offer.services.map(name=>({id:undefined,name}))
  for(const snapshot of snapshots){
   if(!snapshot.name)continue
   const key=snapshot.id??'legacy:'+snapshot.name
   const row=evidence.get(key)??{name:snapshot.name,selected:false,validated:false,sent:false,contracts:[]}
   row.sent||=Boolean(offer.sentAt)
   row.contracts=[...new Set([...row.contracts,...contracts])]
   evidence.set(key,row)
  }
 }
 return <>
  <h3>Soluções em negociação</h3>
  <fieldset disabled={!editable||busy}>
   <legend>Selecionar soluções</legend>
   <Choices items={catalog.filter(item=>item.active||op.solution_ids.includes(item.id)).map(item=>item.name)}
    value={selected.map(item=>item.name)} on={names=>choose(catalog.filter(item=>names.includes(item.name)).map(item=>item.id))}/>
  </fieldset>
  {proposals===undefined||read?.failed?<p role="status">As evidências de proposta e contrato podem estar incompletas.</p>:
   !read?<p role="status">Consultando contratos vinculados…</p>:null}
  {evidence.size>0&&<ul className="report-records" aria-label="Evidências por solução">
   {[...evidence.entries()].map(([id,row])=><li key={id}>
    <strong>{row.name}</strong>
    <div className="actions">
     {row.selected&&<Tag>{row.validated?'Validada':'Identificada'}</Tag>}
     {row.sent&&<Tag>Proposta enviada</Tag>}
     {row.contracts.map(status=><Tag key={status}>Contratação registrada · {status}</Tag>)}
    </div>
    {editable&&row.selected&&op.validated_solution_ids!==undefined&&
     (row.validated||catalog.some(item=>item.id===id&&item.active))&&
     <button type="button" className="button" disabled={busy} aria-label={(row.validated?'Retirar validação: ':'Validar solução: ')+row.name}
      onClick={()=>validate(row.validated?
      validated.filter(existing=>existing!==id):[...validated,id])}>
      {row.validated?'Retirar validação':'Validar solução'}
     </button>}
   </li>)}
  </ul>}
 </>
}
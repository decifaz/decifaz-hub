import {useEffect,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {dateLabel,day} from './domain'
import {Field} from './ui'
import type {WorkspacePerson} from './workspace-people'
import {opportunityInteractionOutcomes} from './opportunity-data'
import {financeCsv} from './pilot-finance'

type Interactions={
 recorded_from:string|null
 total:number
 outcomes:Record<string,number>
 first_contact_count:number
 first_contact_median_days:number|null
}
type Metrics={
 created:number;formalized:number;legacy_excluded:number;pending:number;coverage:string
 interactions?:Interactions
}
const numberLabel=(value:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(value)

export function OpportunityIndicators({client,workspace,revision,people}:{client:SupabaseClient;workspace:string;revision:number;people:WorkspacePerson[]}){
 const [start,setStart]=useState(day().slice(0,7)+'-01'),[end,setEnd]=useState(day()),[owner,setOwner]=useState('')
 const [retry,setRetry]=useState(0),[result,setResult]=useState<{key:string;data?:Metrics;error?:boolean}>()
 const key=JSON.stringify([workspace,revision,start,end,owner,retry])
 const response=result?.key===key?result:undefined
 const valid=Boolean(start&&end&&start<=end)
 useEffect(()=>{
  if(!valid)return
  let live=true
  void client.rpc('hub_opportunity_metrics',{w:workspace,start_on:start,end_on:end,owner_filter:owner||null})
   .then(({data,error})=>{if(live)setResult({key,data:error?undefined:data,error:Boolean(error)||!data})})
  return()=>{live=false}
 },[client,key,workspace,start,end,owner,valid])

 const data=response?.data
 const interactions=data?.interactions
 const outcomes=interactions?opportunityInteractionOutcomes.filter(([code])=>code in interactions.outcomes):[]
 const sample=interactions?.first_contact_count??0
 const median=interactions?.first_contact_median_days
 const ownerName=owner?(people.find(person=>person.id===owner)?.name||'Responsável selecionado'):'Todos'
 function exportInteractions(){
  if(!interactions)return
  const rows=[
   ['Interações da negociação','Quantidade','De','Até','Responsável atual da negociação'],
   ['Total',String(interactions.total),start,end,ownerName],
   ...outcomes.map(([code,label])=>[label,String(interactions.outcomes[code]),start,end,ownerName]),
   ['Primeiro contato realizado · oportunidades na amostra',String(sample),start,end,ownerName],
   ['Mediana de dias até o primeiro contato',median==null?'Indisponível':numberLabel(median),start,end,ownerName],
   ['Primeiro registro no espaço',interactions.recorded_from??'Sem registros',start,end,ownerName],
  ]
  const url=URL.createObjectURL(new Blob(['\uFEFF',financeCsv(rows)],{type:'text/csv;charset=utf-8'}))
  const link=document.createElement('a')
  link.href=url;link.download='decifaz-interacoes-negociacoes.csv';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }

 return <section className="card panel" aria-label="Indicadores das oportunidades">
  <h2>Negociações independentes</h2>
  <div className="toolbar">
   <Field label="Oportunidades criadas desde" type="date" required value={start} on={setStart}/>
   <Field label="Oportunidades criadas até" type="date" required value={end} on={setEnd}/>
   <label>Responsável das oportunidades<select value={owner} onChange={event=>setOwner(event.target.value)}>
    <option value="">Todos</option>
    {people.map(person=><option key={person.id} value={person.id}>{person.name}{person.active?'':' (desativado)'}</option>)}
   </select></label>
  </div>
  {!valid?<p role="alert">Informe a data inicial e uma data final igual ou posterior.</p>:response?.error?
   <p role="alert">Não foi possível consultar. Confira o período e seu acesso. <button type="button" className="text-button" onClick={()=>setRetry(value=>value+1)}>Tentar novamente</button></p>:data?<div className="settings">
    <p><strong>{data.created}</strong> novas oportunidades neste período · <strong>{data.formalized} / {data.created}</strong> formalizadas
     {data.created?' ('+numberLabel(100*data.formalized/data.created)+'%)':' — conversão indisponível sem denominador'}.</p>
    <p>{data.pending} {data.pending===1?'acompanhamento pendente':'acompanhamentos pendentes'} com prazo neste período. São tarefas vinculadas às negociações.</p>
    <p>{data.legacy_excluded} negociações legadas excluídas da conversão. {data.coverage}</p>
    {interactions&&<section className="settings" aria-label="Interações da negociação">
     <h3>Interações da negociação</h3>
     <p><strong>{interactions.total}</strong> interações pela data informada no registro.
      {interactions.recorded_from?' Primeiro registro no espaço em '+dateLabel(interactions.recorded_from)+'.':' O espaço ainda não tem interações desta série.'}</p>
     {outcomes.length?<ul>{outcomes.map(([code,label])=><li key={code}>{label} · <strong>{interactions.outcomes[code]}</strong></li>)}</ul>:
      <p>Nenhuma interação da negociação neste recorte.</p>}
     <p>Tempo até o primeiro contato da Decifaz: <strong>{median==null?'indisponível':numberLabel(median)+' dias de mediana'}</strong>.
      {' '+sample+' '+(sample===1?'oportunidade medida.':'oportunidades medidas.')}</p>
     <p>Inclui negócios com o primeiro Contato realizado no período. Usa a data de cadastro da oportunidade e o responsável atual.</p>
     <div><button type="button" className="button" onClick={exportInteractions}>Exportar interações do recorte</button></div>
    </section>}
    <p>Tempo de resposta do cliente: indisponível. A base precisa de registros vinculando a abordagem à resposta para calcular essa medida.</p>
    <p>Os indicadores anteriores abaixo acompanham os estabelecimentos e seus eventos. As duas séries têm coberturas distintas.</p>
   </div>:<p role="status">Consultando oportunidades…</p>}
 </section>
}
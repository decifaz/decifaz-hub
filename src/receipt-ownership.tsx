import {useEffect,useRef,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {allRows} from './load-all'
import {currencies,currencySymbol,dateLabel,money,type Currency,type CurrencyTotals} from './domain'
import {RecordSummary,SecondaryFields} from './portal-patterns'
import {Field,Tag} from './ui'
import {WorkflowForm} from './workflow-form'
import {ownershipTotals,receiptIdentity,type ReceiptOwnership} from './receipt-ownership-data'
import {cents,type Receipt} from './shared-finance-metrics'
import type {WorkspacePerson} from './workspace-people'

function formattedTotals(amounts:CurrencyTotals){
 return currencies.filter(code=>amounts[code]!==undefined).map(code=>money((amounts[code]??0)/100,code)).join(' · ')||'—'
}

const columns='proposal_id,kind,period,receipt_id,revision,company_amount,third_party_amount,reference,actor_id,recorded_at'

export function ReceiptOwnershipPanel({client,workspace,receipts,currency,label,people,refreshVersion}:{
 client:SupabaseClient;workspace:string;receipts:Receipt[];currency:(id:string)=>Currency
 label:(id:string)=>string;people:WorkspacePerson[];refreshVersion:number
}){
 const [rows,setRows]=useState<ReceiptOwnership[]>()
 const [history,setHistory]=useState<{key:string;items?:ReceiptOwnership[]}>()
 const [loadError,setLoadError]=useState(false)
 const [attempt,setAttempt]=useState(0)
 const [pick,setPick]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState<{text:string;error:boolean}>()
 const selected=receipts.find(item=>receiptIdentity(item)===pick)
 const latest=rows?.find(row=>receiptIdentity(row)===pick)
 const [draft,setDraft]=useState<{key:string;revision:number;company:string;third:string;reference:string}>()
 const [conflict,setConflict]=useState(false)
 const command=useRef<{payload:string;id:string}|undefined>(undefined)
 const edit=selected&&draft?.key===pick?draft:undefined

 useEffect(()=>{
  let active=true
  void allRows(client.from('hub_receipt_ownership_latest').select(columns).eq('workspace_id',workspace)
   .order('proposal_id').order('kind').order('period').order('receipt_id').returns<ReceiptOwnership[]>())
   .then(({data,error})=>{
    if(!active)return
    setLoadError(Boolean(error))
    if(!error)setRows(data??[])
   })
  return()=>{active=false}
 },[client,workspace,attempt,refreshVersion])

 useEffect(()=>{
  if(!selected)return
  let active=true
  void allRows(client.from('hub_receipt_ownership_versions').select(columns).eq('workspace_id',workspace)
   .eq('proposal_id',selected.proposal_id).eq('kind',selected.kind).eq('period',selected.period)
   .eq('receipt_id',selected.id).order('revision',{ascending:false}).returns<ReceiptOwnership[]>())
   .then(({data,error})=>{if(active)setHistory({key:pick,items:error?undefined:data??[]})})
  return()=>{active=false}
 },[client,workspace,pick,selected,attempt,refreshVersion])

 const totals=rows?ownershipTotals(receipts,rows,currency):undefined
 const currentCurrency=selected?currency(selected.proposal_id):'BRL'
 const remaining=selected&&edit?cents(selected.amount)-cents(Number(edit.company))-cents(Number(edit.third)):null
 async function save(){
  if(!selected||!edit||busy||conflict||selected.reversed_at)return
  if(remaining===null||remaining<0||!edit.reference.trim()||edit.reference.trim().length>500){
   setMessage({text:'Confira o saldo do recebimento e informe uma referência de até 500 caracteres.',error:true})
   return
  }
  setBusy(true)
  setMessage(undefined)
  const args={w:workspace,p:selected.proposal_id,k:selected.kind,m:selected.period,i:selected.id,
   expected_revision:edit.revision,company:Number(edit.company),third_party:Number(edit.third),reference:edit.reference}
  const payload=JSON.stringify(args)
  if(command.current?.payload!==payload)command.current={payload,id:crypto.randomUUID()}
  try{
   const r=await client.rpc('hub_save_receipt_ownership',{...args,operation_id:command.current.id})
   if(r.error)throw r.error
   setAttempt(value=>value+1)
   if(r.data?.status==='conflict'){
    setConflict(true)
    setMessage({text:'Outra sessão registrou uma conferência. Confira a versão atual antes de salvar.',error:true})
    return
   }
   const current=r.data.current as ReceiptOwnership
   setRows(previous=>[current,...(previous??[]).filter(row=>receiptIdentity(row)!==receiptIdentity(current))])
   setDraft(undefined)
   setMessage({text:'Conferência registrada.',error:false})
  }catch{
   setMessage({text:'Não foi possível registrar. Confira seu acesso e se o recebimento continua ativo.',error:true})
  }finally{setBusy(false)}
 }

 return <SecondaryFields title="Titularidade dos recebimentos"><div className="settings">
  <p>Confira a destinação dos valores do mês selecionado. Use apenas montantes com evidência de titularidade.</p>
  {loadError?<p role="alert">Titularidade indisponível. <button className="text-button" type="button" onClick={()=>setAttempt(value=>value+1)}>Tentar novamente</button></p>:
   !totals?<p role="status">Consultando titularidade…</p>:<>
    <RecordSummary items={[
     {label:'Titularidade Decifaz',value:formattedTotals(totals.company)},
     {label:'Titularidade de terceiros',value:formattedTotals(totals.thirdParty)},
     {label:'Sem titularidade conferida',value:formattedTotals(totals.unassigned)},
    ]}/>
    <label className="field">Recebimento para conferir
     <select value={selected?pick:''} disabled={busy||!!edit} onChange={event=>{
      setPick(event.target.value);setDraft(undefined);setMessage(undefined);setConflict(false)
     }}>
      <option value="">Escolher recebimento</option>
      {receipts.map(item=><option key={receiptIdentity(item)} value={receiptIdentity(item)}>
       {label(item.proposal_id)} · {item.kind} · {dateLabel(item.received_on)} · {money(item.amount,currency(item.proposal_id))}
       {item.reversed_at?' · Estornado':''}
      </option>)}
     </select>
    </label>
    {selected&&<>
     {latest?<p className="details-line">Revisão {latest.revision} · {latest.reference}</p>:<p>Aguardando conferência de titularidade.</p>}
     {selected.reversed_at&&<p>Recebimento estornado. A conferência anterior permanece no histórico.</p>}
     {!selected.reversed_at&&!edit&&<div><button type="button" className="button" onClick={()=>setDraft({
      key:pick,revision:latest?.revision??0,
      company:String(latest?.company_amount??0),third:String(latest?.third_party_amount??0),reference:'',
     })}>Preparar conferência</button></div>}
     {!selected.reversed_at&&edit&&<WorkflowForm className="settings" onSubmit={event=>{event.preventDefault();void save()}}>
      <fieldset disabled={busy}>
       <legend>Montantes identificados · {currencySymbol(currentCurrency)}</legend>
       <Field label="Valor da Decifaz" type="number" min={0} step="0.01" max={selected.amount} value={edit.company} on={company=>setDraft({...edit,company})}/>
       <Field label="Valor de terceiros" type="number" min={0} step="0.01" max={selected.amount} value={edit.third} on={third=>setDraft({...edit,third})}/>
       {remaining!==null&&remaining>=0&&<p>Sem titularidade conferida · {money(remaining/100,currentCurrency)}</p>}
       <Field label="Referência da conferência" required value={edit.reference} on={reference=>setDraft({...edit,reference})}
        help="Use uma referência que permita conferir a destinação. Registre o valor de quem já puder identificar."/>
      </fieldset>
      {conflict?<button type="button" className="button" onClick={()=>{
       setDraft({...edit,revision:latest?.revision??0});setConflict(false);setMessage(undefined)
      }}>Usar revisão atual como base</button>:<button className="button primary" disabled={busy}>Salvar conferência</button>}
      <button type="button" className="button" disabled={busy} onClick={()=>{setDraft(undefined);setConflict(false);setMessage(undefined)}}>Cancelar edição</button>
     </WorkflowForm>}
     {history?.key===pick&&(history.items?.length?<SecondaryFields title="Histórico de titularidade">
      <ol className="report-records">{history.items.map(item=><li key={item.revision}>
       <Tag>Revisão {item.revision}</Tag>
       <p>Decifaz · {money(item.company_amount,currentCurrency)} · Terceiros · {money(item.third_party_amount,currentCurrency)}</p>
       <p className="details-line">{item.reference}</p>
       <p>{people.find(person=>person.id===item.actor_id)?.name??'Integrante anterior'} · {dateLabel(item.recorded_at)}</p>
      </li>)}</ol>
     </SecondaryFields>:history.items===undefined?<p role="status">Histórico indisponível.</p>:null)}
    </>}
   </>}
  {message&&<p role={message.error?'alert':'status'}>{message.text}</p>}
 </div></SecondaryFields>
}
import {useEffect,useRef,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {allRows} from './load-all'
import {Field,Tag} from './ui'
import {SecondaryFields} from './portal-patterns'
import {WorkflowForm} from './workflow-form'
import type {WorkspacePerson} from './workspace-people'

const types = {
 personal:'Projeto pessoal',
 incentive:'Expansão incentivada',
 collaboration:'Projeto colaborativo',
 company:'Projeto da empresa',
}
type Regime = keyof typeof types
type Version = {
 service_name:string
 revision:number
 state:'draft'|'approved'
 regime:Regime
 participant_ids:string[]
 terms:string
 approval_reference:string
 actor_id:string
 recorded_at:string
}
type Draft = {revision:number;regime:Regime|'';terms:string;reference:string;participants:string[]}

export function ProjectRegimes({client,workspace,project,services,people,admin,refreshVersion}:{
 client:SupabaseClient;workspace:string;project:string;services:string[];people:WorkspacePerson[];admin:boolean;refreshVersion:number
}){
 const [scope,setScope]=useState('')
 const [versions,setVersions]=useState<Version[]>()
 const [draft,setDraft]=useState<Draft>()
 const [pass,setPass]=useState(0)
 const [busy,setBusy]=useState(false)
 const [confirmed,setConfirmed]=useState(false)
 const [message,setMessage]=useState<{text:string;error:boolean}>()
 const [conflict,setConflict]=useState(false)
 const [failed,setFailed]=useState(false)
 const operation=useRef<{payload:string;id:string}|undefined>(undefined)
 useEffect(()=>{
  let current=true
  void allRows(client.from('hub_project_regime_versions')
   .select('service_name,revision,state,regime,participant_ids,terms,approval_reference,actor_id,recorded_at')
   .eq('workspace_id',workspace).eq('project_id',project).order('service_name')
   .order('revision',{ascending:false}).returns<Version[]>())
   .then(({data,error})=>{
    if(!current)return
    setFailed(Boolean(error))
    if(!error)setVersions(data??[])
   })
  return()=>{current=false}
 },[client,workspace,project,pass,refreshVersion])

 const scoped=versions?.filter(version=>version.service_name===scope)??[]
 const latest=scoped[0]
 const approved=scoped.find(version=>version.state==='approved')
 const person=(id:string)=>{
  const found=people.find(member=>member.id===id)
  return found?found.name+(found.active?'':' (desativado)'):'Integrante anterior'
 }
 const date=(value:string)=>new Intl.DateTimeFormat('pt-BR',{
  dateStyle:'short',timeStyle:'short',timeZone:'America/Fortaleza',
 }).format(new Date(value))

 function edit(){
  setConfirmed(false)
  setConflict(false)
  setMessage(undefined)
  setDraft({
   revision:latest?.revision??0,regime:latest?.regime??'',terms:latest?.terms??'',
   reference:latest?.state==='draft'?latest.approval_reference:'',
   participants:latest?.participant_ids??[],
  })
 }
 function changeScope(value:string){
  setScope(value)
  setConfirmed(false)
  setConflict(false)
  setMessage(undefined)
 }
 async function save(command:'draft'|'approve'){
  if(busy||conflict||command==='draft'&&!draft||command==='approve'&&(!latest||!confirmed))return
  const revision=command==='draft'?draft!.revision:latest!.revision
  const body=command==='draft'?{regime:draft!.regime,terms:draft!.terms,reference:draft!.reference,participants:draft!.participants}:null
  if(body&&!body.terms.trim()){
   setMessage({text:'Informe as condições antes de salvar o rascunho.',error:true})
   return
  }
  setBusy(true)
  setMessage(undefined)
  const args={w:workspace,p:project,scope_name:scope,expected_revision:revision,command,body}
  const payload=JSON.stringify(args)
  if(operation.current?.payload!==payload)operation.current={payload,id:crypto.randomUUID()}
  try{
   const result=await client.rpc('hub_save_project_regime',{...args,operation_id:operation.current.id})
   if(result.error)throw result.error
   if(result.data.status==='conflict'){
    setConflict(true)
    setConfirmed(false)
    setPass(value=>value+1)
    setMessage({text:'Outra sessão registrou uma revisão. Confira a versão atual antes de tentar novamente.',error:true})
    return
   }
   const next=result.data.current as Version
   setVersions(rows=>[next,...(rows??[]).filter(row=>row.service_name!==next.service_name||row.revision!==next.revision)])
   setDraft(undefined)
   setConfirmed(false)
   setPass(value=>value+1)
   setMessage({text:command==='approve'?'Aprovação registrada.':'Rascunho registrado.',error:false})
  }catch{
   setMessage({text:'Não foi possível gravar. Confira seu acesso e se os participantes continuam ativos.',error:true})
  }finally{setBusy(false)}
 }

 function details(version:Version){
  return <>
   <p><strong>{types[version.regime]}</strong> · v{version.revision}</p>
   {version.participant_ids.length>0&&<p>Participantes · {version.participant_ids.map(person).join(', ')}</p>}
   <p className="details-line">{version.terms}</p>
   {version.approval_reference&&<p className="details-line">Referência · {version.approval_reference}</p>}
   <p>{person(version.actor_id)} · {date(version.recorded_at)}</p>
  </>
 }

 return <section className="dialog-body settings" aria-label="Regime do projeto">
  <h3>Regime do projeto</h3>
  <p>Registre as condições acordadas por projeto ou serviço. A aprovação registra a decisão e a referência. Consulte previsões e recebimentos na área financeira.</p>
  <p className="view-hint"><strong>Política de distribuição a definir.</strong> A aprovação conserva as condições acordadas. A apuração automática de repasses depende da definição de base de cálculo, atividades elegíveis, custos, impostos e momento do repasse.</p>
  {!versions&&!failed&&<p role="status">Consultando revisões…</p>}
  {failed&&<p role="alert">Não foi possível consultar as revisões. <button type="button" className="text-button" onClick={()=>setPass(value=>value+1)}>Tentar novamente</button></p>}
  {versions&&!failed&&<>
   {draft?<p>Escopo em edição · {scope||'Projeto inteiro'}</p>:<label className="field">Escopo do regime
    <select value={scope} disabled={busy} onChange={event=>changeScope(event.target.value)}>
     <option value="">Projeto inteiro</option>
     {[...new Set([...services,...versions.map(row=>row.service_name)].filter(Boolean))].map(service=><option key={service}>{service}</option>)}
    </select>
   </label>}
   {approved&&<div><Tag>Aprovado</Tag>{details(approved)}</div>}
   {latest?.state==='draft'&&<div><Tag>Rascunho aguardando aprovação</Tag>{details(latest)}</div>}
   {!latest&&<p>Nenhum regime registrado para este escopo.</p>}
   {admin&&!draft&&<div><button type="button" className="button" disabled={busy} onClick={edit}>{latest?'Preparar nova revisão':'Preparar rascunho'}</button></div>}
   {admin&&!draft&&latest?.state==='draft'&&!conflict&&
    (latest.approval_reference?<fieldset disabled={busy}>
     <legend>Aprovação administrativa</legend>
     <label className="checkline"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>
      Confirmo que as condições e a referência foram conferidas.</label>
     {confirmed&&<button type="button" className="button primary" onClick={()=>void save('approve')}>Registrar aprovação</button>}
    </fieldset>:<p>Inclua a referência em uma nova revisão para registrar a aprovação.</p>)}
   {draft&&<WorkflowForm className="settings" onSubmit={event=>{event.preventDefault();void save('draft')}}>
    <fieldset disabled={busy}>
     <legend>Condições desta revisão</legend>
     <label className="field">Tipo de regime
      <select value={draft.regime} required onChange={event=>setDraft({...draft,regime:event.target.value as Regime})}>
       <option value="">Selecionar</option>
       {Object.entries(types).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
     </label>
     <Field label="Condições acordadas" type="area" required value={draft.terms} on={terms=>setDraft({...draft,terms})}/>
     <Field label="Referência da aprovação" value={draft.reference} on={reference=>setDraft({...draft,reference})}
      help="Opcional no rascunho. Para aprovar, indique uma ata, termo ou outra referência verificável."/>
     <SecondaryFields title="Participantes (opcional)">
      {people.filter(member=>member.active||draft.participants.includes(member.id)).map(member=><label className="checkline" key={member.id}>
       <input type="checkbox" checked={draft.participants.includes(member.id)} onChange={event=>setDraft({
        ...draft,participants:event.target.checked?[...draft.participants,member.id]:draft.participants.filter(id=>id!==member.id),
       })}/>
       {person(member.id)}
      </label>)}
     </SecondaryFields>
    </fieldset>
    <div className="actions">
     {conflict?<button type="button" className="button" onClick={()=>{
      setDraft({...draft,revision:latest?.revision??0});setConflict(false);setMessage(undefined)
     }}>Usar a revisão atual como base</button>:<button className="button primary" disabled={busy}>Salvar rascunho</button>}
     <button type="button" className="button" disabled={busy} onClick={()=>{setDraft(undefined);setMessage(undefined);setConflict(false)}}>Cancelar edição</button>
    </div>
   </WorkflowForm>}
   {conflict&&!draft&&<button type="button" className="button" onClick={()=>{setConflict(false);setMessage(undefined)}}>Conferi a revisão atual</button>}
   {scoped.length>1&&<SecondaryFields title="Histórico do regime">
    <ol className="report-records">
     {scoped.map(version=><li key={version.revision}><Tag>{version.state==='approved'?'Aprovado':'Rascunho'}</Tag>{details(version)}</li>)}
    </ol>
   </SecondaryFields>}
  </>}
  {message&&<p role={message.error?'alert':'status'}>{message.text}</p>}
 </section>
}
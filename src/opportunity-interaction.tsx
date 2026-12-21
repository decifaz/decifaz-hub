import {useState} from 'react'
import type {ReactNode} from 'react'
import {day,dateLabel,type Meeting} from './domain'
import {opportunityInteractionOutcomes,type Opportunity} from './opportunity-data'
import {Dialog,Field} from './ui'
import {MemberIdSelect} from './classification-fields'
import type {WorkspacePerson} from './workspace-people'
import {useSessionDraft} from './session-drafts'
import {markFormSaved,WorkflowForm} from './workflow-form'



const followupGroups=[
 ['Prospecção',['Pesquisar o estabelecimento','Entrar em contato']],
 ['Relacionamento',['Responder ao cliente']],
 ['Diagnóstico',['Agendar diagnóstico','Revisar diagnóstico']],
 ['Análise interna',['Conferir requisitos e viabilidade']],
 ['Proposta e negociação',['Preparar proposta','Apresentar proposta']],
 ['Formalização',['Conferir documentos da contratação']],
 ['Acompanhamento e reativação',['Fazer acompanhamento','Retomar negociação']],
] as const

function suggestedAction(stage:Opportunity['stage']):string{
 if(stage==='identified'||stage==='prospecting')return 'Entrar em contato'
 if(stage==='qualification')return 'Agendar diagnóstico'
 if(stage==='diagnosis_done')return 'Preparar proposta'
 if(stage==='proposal_draft')return 'Apresentar proposta'
 if(stage==='contracting')return 'Conferir documentos da contratação'
 return 'Fazer acompanhamento'
}

export function OpportunityInteraction({opportunity,people,meetings,existingTask,error,notice,save,close}:{
 opportunity:Opportunity;people:WorkspacePerson[];meetings:Meeting[];existingTask?:string;
 error:string;notice?:ReactNode;save:(body:Record<string,unknown>)=>Promise<boolean>;close:()=>void
}){
 const rows=meetings.filter(item=>item.state==='Realizada')
 const [draft,setDraft,clearDraft]=useSessionDraft('opportunity-interaction:'+opportunity.id,()=>({
  outcome:'contact',date:day(),summary:'',meeting:'',plan:false,action:suggestedAction(opportunity.stage),
  custom:'',due:'',assignee:people.some(person=>person.id===opportunity.owner_id&&person.active)?opportunity.owner_id??'':'',
 }))
 const [busy,setBusy]=useState(false)
 const meeting=rows.find(row=>row.id===draft.meeting)
 const requiresMeeting=draft.outcome==='meeting'
 return <Dialog title="Registrar interação" onClose={close}>{notice}
  <WorkflowForm onSubmit={async event=>{
   event.preventDefault()
   if(busy)return
   const form=event.currentTarget
   setBusy(true)
   try{
    const saved=await save({
     outcome:draft.outcome,occurred_on:requiresMeeting?meeting?.date:draft.date,summary:draft.summary.trim(),
     ...(requiresMeeting?{meeting_id:meeting?.id}:{}),
     ...(draft.plan?{action:{title:draft.action==='other'?draft.custom.trim():draft.action,owner_id:draft.assignee,due:draft.due}}:{}),
    })
    if(saved){markFormSaved(form);clearDraft()}
   }finally{setBusy(false)}
  }}>
   <div className="dialog-body"><fieldset className="settings" disabled={busy}>
    <label>Resultado da interação<select value={draft.outcome} onChange={event=>setDraft({...draft,outcome:event.target.value})}>
     {opportunityInteractionOutcomes.map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    {requiresMeeting?<div className="field">
     <label>Reunião realizada<select value={meeting?.id??''} required onChange={event=>setDraft({...draft,meeting:event.target.value})}>
      <option value="">Escolha uma reunião vinculada</option>
      {rows.map(row=><option value={row.id} key={row.id}>{dateLabel(row.date)} · {row.participants||row.summary.slice(0,60)||'Reunião'}</option>)}
     </select></label>
     {!rows.length&&<p className="field-help">Registre a realização da reunião na aba Reuniões para vinculá-la aqui.</p>}
    </div>:<Field label="Data da interação" type="date" max={day()} required value={draft.date} on={date=>setDraft({...draft,date})}/>}
    <Field label="Resumo da interação" type="area" required value={draft.summary} on={summary=>setDraft({...draft,summary})}/>
    {draft.outcome==='waiting'&&<p className="field-help">A negociação passará para Aguardando retorno.</p>}
    {draft.outcome==='agreement'&&<p className="field-help">Registre o aceite formal pela proposta quando houver evidência.</p>}
    {draft.outcome==='no_interest'&&<p className="field-help">Use a situação da negociação para encerrar o atendimento, quando for o caso.</p>}
    <label className="checkline"><input type="checkbox" checked={draft.plan} onChange={event=>setDraft({...draft,plan:event.target.checked})}/>
     {existingTask?'Atualizar o acompanhamento atual':'Programar acompanhamento'}
    </label>
    {draft.plan&&<fieldset className="conditional-fields settings">
     <legend>Acompanhamento</legend>
     {existingTask&&<p className="field-help">Ação atual: {existingTask}</p>}
     <label>Próxima ação<select value={draft.action} onChange={event=>setDraft({...draft,action:event.target.value})}>
      {followupGroups.map(([group,items])=><optgroup key={group} label={group}>
       {items.map(title=><option key={title} value={title}>{title}</option>)}
      </optgroup>)}
      <option value="other">Outra ação</option>
     </select></label>
     {draft.action==='other'&&<Field label="Qual ação?" required value={draft.custom} on={custom=>setDraft({...draft,custom})}/>}
     <MemberIdSelect label="Responsável pelo acompanhamento" required people={people} value={draft.assignee} on={assignee=>setDraft({...draft,assignee})}/>
     <Field label="Prazo do acompanhamento" type="date" required value={draft.due} on={due=>setDraft({...draft,due})}/>
    </fieldset>}
    {error&&<p role="alert">{error}</p>}
   </fieldset></div>
   <div className="dialog-foot"><button type="button" className="button" onClick={close}>Cancelar</button>
    <button className="button primary" disabled={busy}>{busy?'Registrando…':'Registrar interação'}</button>
   </div>
  </WorkflowForm>
 </Dialog>
}
export function interactionError(error:unknown):string|undefined{
 if(!error||typeof error!=='object'||!('code' in error))return undefined
 if(error.code==='42501')return 'Sua sessão não pode registrar interação nesta negociação.'
 if(error.code!=='22023'||!('message' in error)||typeof error.message!=='string')return undefined
 return [
  'Retome a negociação antes de registrar um novo contato',
  'Já existe um resultado de interação para esta reunião',
  'Escolha uma reunião realizada nesta negociação e data',
  'A data da interação não pode ser futura',
  'Informe resultado, data e resumo válidos',
  'Responsável indisponível',
 ].find(message=>message===error.message)
}
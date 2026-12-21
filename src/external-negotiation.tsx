import {CompanySearch} from './company-search'
import type {SearchOption} from './search-select'
import {useEffect,useId,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {countryName} from './address-lookup'
import {CountrySelect} from './country-select'
import {MemberIdSelect} from './classification-fields'
import {dateLabel,day,money} from './domain'
import {SecondaryFields} from './portal-patterns'
import {useSessionDraft} from './session-drafts'
import {Field,OptionGroup} from './ui'
import {WorkflowForm} from './workflow-form'
import {saveFailureMessage} from './save-failure'
import {useSaveIssue} from './use-save-issue'
import type {WorkspacePerson} from './workspace-people'

type Finance={currency:'BRL'|'ARS'|null;setup:number|null;negotiated_total?:number|null;maintenance:number|null;maintenance_period:string|null}
type Report={
 service:string;country:string;reported_on:string|null;report_kind:'terms'|'agreement';scope:string;evidence:string;pending:string
 finance:Finance|null;revision:number;recorded_at:string;recorded_by:string;updated_by:string;updated_at:string
 proposal_accepted:boolean;formalized:boolean;project_started:boolean;receipt_recorded:boolean|null;can_edit_finance:boolean
}
type BaseProps={client:SupabaseClient;workspace:string;people:WorkspacePerson[]}
type FormProps=BaseProps&{
 target?:string;report?:Report|null;canEditFinance:boolean
 onCancel:()=>void;onSave:(id:string)=>void
}

const periods:Record<string,string>={monthly:'Mensal',quarterly:'Trimestral',yearly:'Anual',one_off:'Pontual'}
const kindLabels={terms:'Condições negociadas',agreement:'Concordância comercial informada'}
const editableMoney=(value:number|null|undefined)=>value==null?'':String(value).replace('.',',')

export function ExternalNegotiationForm({client,workspace,people,target,report,canEditFinance,onCancel,onSave}:FormProps){
 const key='external-negotiation:'+(target??'new')
 const [draft,setDraft,clear]=useSessionDraft(key,()=>({
  revision:report?.revision??null,company:null as SearchOption|null,newCompany:false,name:'',city:'',owner:'',
  service:report?.service??'',country:report?.country??'',date:report?.reported_on??'',kind:report?.report_kind??'terms',
  scope:report?.scope??'',evidence:report?.evidence??'',pending:report?.pending??'',
  finance:report?.finance?.currency??'',setup:editableMoney(report?.finance?.setup),
  total:editableMoney(report?.finance?.negotiated_total),maintenance:editableMoney(report?.finance?.maintenance),period:report?.finance?.maintenance_period??'',
 }))
 const [attempt,setAttempt,clearAttempt]=useSessionDraft(key+':operation',()=>({id:'',payload:''}))
 const [busy,setBusy]=useState(false),[conflict,setConflict]=useState<Report>()
 const {attachForm,messageAt,setIssue,clearFieldIssue}=useSaveIssue(busy)
 const description=useId()
 const update=(patch:Partial<typeof draft>)=>setDraft(previous=>({...previous,...patch}))
 const locked=busy||conflict!==undefined
 async function submit(){
  if(locked)return
  if(!target&&!draft.newCompany&&!draft.company?.id){
   setIssue({field:'company',message:'Escolha uma empresa disponível no resultado atual.'});return
  }
  setIssue(undefined);setBusy(true)
  const body={
   service:draft.service,country:draft.country,reported_on:draft.date,report_kind:draft.kind,
   scope:draft.scope,evidence:draft.evidence,pending:draft.pending,
   ...(!target?{...(draft.newCompany?{company:{name:draft.name,city:draft.city}}:{company_id:draft.company?.id}),owner_id:draft.owner}:{}),
   ...(canEditFinance?{finance:{currency:draft.finance,setup:draft.setup.trim().replace(',','.'),...(draft.total!==undefined?{negotiated_total:draft.total.trim().replace(',','.')}:{}),maintenance:draft.maintenance.trim().replace(',','.'),maintenance_period:draft.maintenance.trim()?draft.period:''}}:{})
  }
  const payload=JSON.stringify([body,draft.revision])
  const id=payload===attempt.payload?attempt.id:crypto.randomUUID()
  setAttempt({id,payload})
  try{
   const reply=await client.rpc('hub_save_external_negotiation',{w:workspace,o:target??null,expected_revision:draft.revision,operation_id:id,body})
   if(reply.error){
    const {code,message}=reply.error
    if(code==='22023'&&message==='A data informada ainda não ocorreu')setIssue({field:'date',message:'Informe apenas a data em que a negociação já aconteceu.'})
    else if(code==='22023'&&message==='Informe moeda para os valores e periodicidade somente com manutenção')setIssue({field:'currency',message:'Escolha a moeda dos valores informados. A periodicidade se aplica ao valor de manutenção.'})
    else setIssue({message:saveFailureMessage({...reply.error,status:reply.status},'salvar este relato externo')})
    return
   }
   if(reply.data?.status==='conflict'&&target){
    const latest=await client.rpc('hub_external_negotiation',{w:workspace,o:target})
    if(latest.error||!latest.data){setIssue({message:'Não foi possível consultar a revisão atual. Seu rascunho permanece. Tente novamente.'});return}
    setConflict(latest.data);return
   }
   if(reply.data?.status==='saved'){clear();clearAttempt();onSave(reply.data.opportunity_id)}
   else setIssue({message:'Não foi possível confirmar a gravação. Tente novamente com o mesmo rascunho.'})
  }catch(error){setIssue({message:saveFailureMessage(error,'salvar este relato externo')})}
  finally{setBusy(false)}
 }
 return <WorkflowForm className="external-negotiation-form" onChangeCapture={clearFieldIssue} onSubmit={event=>{event.preventDefault();attachForm(event.currentTarget);void submit()}} aria-busy={busy} aria-describedby={description}>
  <p id={description}>Registre o que foi informado fora do Hub. Proposta, aceite, contrato e recebimento seguem as confirmações da jornada.</p>
  <fieldset disabled={busy}>
   {!target&&<>
    <OptionGroup label="Empresa" options={['Usar cadastro existente','Cadastrar nova empresa']}
     value={draft.newCompany?'Cadastrar nova empresa':'Usar cadastro existente'} on={choice=>update({newCompany:choice==='Cadastrar nova empresa'})}/>
    {draft.newCompany?<div className="fields">
     <Field label="Nome da empresa" required value={draft.name} on={name=>update({name})}/>
     <Field label="Cidade" value={draft.city} on={city=>update({city})}/>
    </div>:<div data-save-field="company"><CompanySearch client={client} workspace={workspace} value={draft.company??null} on={company=>update({company})}/>{messageAt('company')}</div>}
    <MemberIdSelect label="Responsável da negociação" people={people} value={draft.owner} on={owner=>update({owner})}/>
    {!draft.owner&&<p className="field-help">Sem seleção, o responsável será o integrante que registrar o relato.</p>}
   </>}
   <Field label="Serviço negociado" required value={draft.service} on={service=>update({service})}/>
   <div className="fields">
    <CountrySelect value={draft.country} on={country=>update({country})}/>
    <div data-save-field="date"><Field label="Data conhecida da negociação ou comunicação" type="date" max={day()} value={draft.date} on={date=>update({date})}/>{messageAt('date')}</div>
   </div>
   <label className="field">Situação informada<select aria-label="Situação informada" value={draft.kind} onChange={event=>update({kind:event.target.value as Report['report_kind']})}>
    {Object.entries(kindLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
   </select></label>
   <SecondaryFields title="Escopo, evidência e pendências">
    <Field label="Escopo conhecido" type="area" value={draft.scope} on={scope=>update({scope})}/>
    <Field label="Referência ou evidência disponível" type="area" value={draft.evidence} on={evidence=>update({evidence})} help="Use uma descrição ou referência sem dados financeiros."/>
    <Field label="Pendências comerciais e contratuais" type="area" value={draft.pending} on={pending=>update({pending})}/>
   </SecondaryFields>
   {canEditFinance&&<SecondaryFields title="Condições informadas · acesso financeiro">
    <div data-save-field="currency"><label className="field">Moeda<select aria-label="Moeda" required={Boolean(draft.setup.trim()||(draft.total??editableMoney(report?.finance?.negotiated_total)).trim()||draft.maintenance.trim())} value={draft.finance}
     onChange={event=>update({finance:event.target.value as typeof draft.finance})}>
     <option value="">Ainda não definida</option><option value="BRL">BRL · real</option><option value="ARS">ARS · peso argentino</option>
    </select></label>{messageAt('currency')}</div>
    <label className="field">Valor total negociado (quando informado sem discriminação)<input inputMode="decimal" pattern="[0-9]{1,10}([.,][0-9]{1,2})?" value={draft.total??editableMoney(report?.finance?.negotiated_total)} onChange={event=>update({total:event.target.value})}/><span className="field-help">Registre o total relatado sem presumir sua composição. Não gera cobrança nem se soma automaticamente aos demais valores.</span></label>
    <div className="fields">
     <label className="field">Valor de implantação<input inputMode="decimal" pattern="[0-9]{1,10}([.,][0-9]{1,2})?" value={draft.setup} onChange={event=>update({setup:event.target.value})}/></label>
     <label className="field">Valor de manutenção<input inputMode="decimal" pattern="[0-9]{1,10}([.,][0-9]{1,2})?" value={draft.maintenance} onChange={event=>update({maintenance:event.target.value})}/></label>
    </div>
    {draft.maintenance.trim()&&<label className="field">Periodicidade da manutenção<select aria-label="Periodicidade da manutenção" value={draft.period} onChange={event=>update({period:event.target.value})}>
     <option value="">A confirmar</option>{Object.entries(periods).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>}
    <p className="field-help">Informe valores sem separadores de milhar. Os valores apenas documentam as condições relatadas.</p>
   </SecondaryFields>}
  </fieldset>
  {messageAt()}
  {conflict!==undefined&&<div className="draft-recovery" role="status"><p>Outra sessão alterou o relato. Sua edição foi preservada.</p>
   {conflict&&<p>Revisão {conflict.revision} · {conflict.service} · {kindLabels[conflict.report_kind]}{conflict.pending?' · '+conflict.pending:''}</p>}
   <button type="button" className="button" onClick={()=>{update({revision:conflict.revision});setConflict(undefined)}}>Conferi a revisão atual; manter rascunho</button>
  </div>}
  <div className="actions"><button className="button primary" disabled={locked}>{busy?'Salvando relato…':'Salvar relato externo'}</button>
   <button type="button" className="button" disabled={busy} onClick={onCancel}>Cancelar</button></div>
 </WorkflowForm>
}

export function ExternalNegotiationPanel({client,workspace,people,opportunity,revision,editable,financial,admin,changed}:BaseProps&{
 opportunity:string;revision:number;editable:boolean;financial:boolean;admin:boolean;changed:()=>void
}){
 const [result,setResult]=useState<{revision:number;report:Report|null;unavailable:boolean;error:boolean}>()
 const [editing,setEditing]=useState(false),[request,setRequest]=useState(0)
 useEffect(()=>{
  let live=true
  void client.rpc('hub_external_negotiation',{w:workspace,o:opportunity}).then(({data,error})=>{
   if(live)setResult({revision,report:data,unavailable:error?.code==='PGRST202',error:Boolean(error)})
  })
  return ()=>{live=false}
 },[client,workspace,opportunity,revision,request])
 if(!result||result.unavailable)return null
 if(result.error)return <p role="alert">Não foi possível consultar o relato externo. <button className="text-button" onClick={()=>setRequest(value=>value+1)}>Tentar novamente</button></p>
 const report=result.report
 if(editing&&editable)return <section aria-label="Editar relato externo"><h2>Relato de negociação externa</h2>
  <ExternalNegotiationForm client={client} workspace={workspace} people={people} target={opportunity} report={report}
   canEditFinance={financial&&admin&&(report?.can_edit_finance??true)} onCancel={()=>setEditing(false)}
   onSave={()=>{setEditing(false);setRequest(value=>value+1);changed()}}/>
 </section>
 if(!report)return editable?<button type="button" className="button" onClick={()=>setEditing(true)}>Anexar relato externo</button>:null
 const finance=financial?report.finance:null
 return <section className="panel" aria-label="Relato de negociação externa">
  <h2>Relato de negociação externa</h2>
  <p><strong>{report.service}</strong> · {countryName(report.country)} · {kindLabels[report.report_kind]}</p>
  <p>{report.reported_on?'Data informada · '+dateLabel(report.reported_on):'Data original a confirmar'} · Registrado em {dateLabel(report.recorded_at)} por {people.find(person=>person.id===report.recorded_by)?.name??'integrante do espaço'}</p>
  <dl>
   {report.scope&&<div><dt>Escopo informado</dt><dd>{report.scope}</dd></div>}
   {report.evidence&&<div><dt>Evidência indicada</dt><dd>{report.evidence}</dd></div>}
   {report.pending&&<div><dt>Pendências</dt><dd>{report.pending}</dd></div>}
   <div><dt>Aceite de proposta</dt><dd>{report.proposal_accepted?'Aceite registrado':'Pendente'}</dd></div>
   <div><dt>Contrato</dt><dd>{report.formalized?'Formalizado na jornada':'Formalização pendente'}</dd></div>
   <div><dt>Projeto</dt><dd>{report.project_started?'Início registrado':'Início a confirmar'}</dd></div>
   {financial&&report.receipt_recorded!==null&&<div><dt>Pagamento</dt><dd>{report.receipt_recorded?'Há recebimento registrado':'Sem recebimento registrado'}</dd></div>}
   {finance?.currency&&finance.setup!==null&&<div><dt>Implantação informada</dt><dd>{money(finance.setup,finance.currency)}</dd></div>}
   {finance?.currency&&finance.negotiated_total!=null&&<div><dt>Valor total negociado informado</dt><dd>{money(finance.negotiated_total,finance.currency)}</dd></div>}
   {finance?.currency&&finance.maintenance!==null&&<div><dt>Manutenção informada</dt><dd>{money(finance.maintenance,finance.currency)} · {finance.maintenance_period?periods[finance.maintenance_period]:'Periodicidade a confirmar'}</dd></div>}
  </dl>
  {editable&&<button type="button" className="button" onClick={()=>setEditing(true)}>Revisar relato externo</button>}
 </section>
}

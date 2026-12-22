import {regularizationLabels,type RegularizationField} from './regularization'
import {markFormSaved,revealField} from './workflow-form'
import {WorkflowForm} from './workflow-form'
import {leadSaveError,verifyLead} from './lead-save-validation'
import {useEffect,useId,useRef,useState,type FormEvent} from 'react'
import {useSessionDraft} from './session-drafts'
import {useInvalidField} from './form-guidance'
import type {PilotLead} from './pilot-journey'
import type {Solution} from './shared-catalog'
import {Choices} from './ui'
import {SecondaryFields,DraftRecovery} from './portal-patterns'
import {ClassificationSelect,ExpandingTextarea,MemberIdSelect,PhoneField} from './classification-fields'
import {LeadAddress} from './lead-address'
import {commercialProfileKeys,verificationOptions,verificationChecks,type Classification} from './commercial-classifications'
import type {WorkspacePerson} from './workspace-people'
import {clientKinds,clientTerms,legalForms,validCnpj,validCuit,visibleFields} from './client-profile'
type SimilarLead={id:string;name:string;city:string}
type Result={status:'saved'|'conflict';current:PilotLead}|{status:'review';matches:SimilarLead[]}
const fields=[['Localização',[]],['Canais e contato',[['contact','Responsável pelo estabelecimento'],['contactInfo','Contato do responsável'],['whatsapp','WhatsApp'],['instagram','Instagram'],['website','Site'],['other','Outros canais']]],['Contexto comercial',[['origin','Origem da oportunidade'],['verification','Verificação'],['needs','Necessidades identificadas']]],['Encaminhamento',[['owner','Responsável Decifaz'],['next','Próxima ação'],['due','Prazo'],['noDueReason','Motivo para ausência de prazo']]]] as const
const editableProfile=new Set<string>([...fields.flatMap(([,items])=>items.map(([key])=>key)),'services',...commercialProfileKeys])
const initial=(lead?:PilotLead)=>({name:lead?.name??'',segment:lead?.segment??'',city:lead?.city??'',notes:lead?.notes??'',profile:{...lead?.profile}})
export function LeadDetails({lead,solutions,allowed,save,onSaved,openExisting,classifications=[],people=[],reviewField}:{reviewField?:RegularizationField;classifications?:Classification[];people?:WorkspacePerson[];lead?:PilotLead;solutions:Solution[];allowed:boolean;save:(body:object,revision:number|null,review?:{field:RegularizationField;confirmed:boolean},acknowledged?:string[])=>Promise<Result|undefined>;onSaved:(lead:PilotLead,next:boolean)=>void;openExisting?:(id:string)=>Promise<void>}){
 const [confirmed,setConfirmed]=useState(false)
 const [possibleDuplicate,setPossibleDuplicate]=useState<{matches:SimilarLead[];next:boolean}>()
 const [acknowledged,setAcknowledged]=useState<string[]>([])
 const duplicateHeading=useRef<HTMLHeadingElement>(null),nameField=useRef<HTMLInputElement>(null)
 const form=useRef<HTMLFormElement>(null),live=useRef(true),focusNext=useRef(false)
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
 const [entry,setEntry,clearDraft]=useSessionDraft('lead:'+(lead?.id??'new'),()=>({draft:initial(lead),revision:lead?.revision??null,dirty:false}))
 const {draft,revision}=entry
 useEffect(()=>{setConfirmed(false)},[draft])
 const setDraft=(draft:ReturnType<typeof initial>)=>{setPossibleDuplicate(undefined);setAcknowledged([]);setEntry({...entry,draft,dirty:true})}
 const setRevision=(revision:number|null)=>setEntry(previous=>({...previous,revision}))
 const {invalid,changed,validation}=useInvalidField()
 useEffect(()=>{if(!entry.dirty&&lead&&lead.revision!==entry.revision)setEntry({draft:initial(lead),revision:lead.revision??0,dirty:false})},[lead?.revision,entry.dirty])
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[conflict,setConflict]=useState(false)
 const [previousDraft,setPreviousDraft]=useState<ReturnType<typeof initial>>()
 useEffect(()=>{
  if(busy||!allowed||!focusNext.current)return
  focusNext.current=false
  nameField.current?.focus()
 },[busy,allowed])
 useEffect(()=>{if(possibleDuplicate)duplicateHeading.current?.focus()},[possibleDuplicate])
 const profile=(key:string,value:string)=>setDraft({...draft,profile:{...draft.profile,[key]:value}})
 useEffect(()=>{if(!reviewField)return;const frame=requestAnimationFrame(()=>{const root=document.querySelector('.lead-details');const field=root?.querySelector<HTMLElement>(reviewField==='segment'?'[data-review-field="segment"] input':reviewField==='origin'?'[data-review-field="origin"] input':reviewField==='owner'?'[data-review-field="owner"] input':reviewField==='location'?'[data-city-field]':'input[type="tel"]');if(field)revealField(field)});return()=>cancelAnimationFrame(frame)},[reviewField])
 const option=(kind:Classification['kind'],id:string)=>classifications.find(c=>c.kind===kind&&c.id===id)
 const checks=(draft.profile.verification_criteria??'').split(',').filter(Boolean)
 const terms=clientTerms(draft.profile.client_kind),show=visibleFields(draft.profile),original=visibleFields(lead?.profile??{})
 // Rules apply to values edited here, as in the database: a legacy value never blocks saving.
 const badCnpj=show.cnpj&&!!draft.profile.cnpj&&draft.profile.cnpj!==lead?.profile.cnpj&&!validCnpj(draft.profile.cnpj)
 const cuitHelpId=useId()
 const cuit=String(draft.profile.cuit??'')
 const badCuit=show.cuit&&cuit!==''&&cuit!==lead?.profile.cuit&&!validCuit(cuit)
 function showError(message:string,field?:string){
  setMessage(message)
  if(!field)return
  const selectors:Record<string,string>={verification:'[data-verification] select',evidence:'[data-verification-evidence] textarea',segment:'[data-review-field="segment"] input',location:'[data-city-field]',contact:'input[type="tel"]'}
  const target=selectors[field]?form.current?.querySelector<HTMLElement>(selectors[field]):null
  if(target)revealField(target)
 }
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(busy)return
  form.current=event.currentTarget
  const submitter=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null
  const keepingSeparate=submitter?.value==='separate'&&possibleDuplicate
  const next=!lead&&(keepingSeparate?keepingSeparate.next:submitter?.value==='next')
  const matchingIds=keepingSeparate?[...new Set([...acknowledged,...keepingSeparate.matches.map(match=>match.id)])]:[]
  if(keepingSeparate)setAcknowledged(matchingIds)
  const profileDraft=draft.profile
  const changedVerification=(['verification_code','verification_criteria','verification_note'] as const).some(key=>profileDraft[key]!==lead?.profile[key])
  const problem=changedVerification?verifyLead({code:profileDraft.verification_code,criteria:profileDraft.verification_criteria,note:profileDraft.verification_note,segment:draft.segment,city:draft.city,hasContact:(['whatsapp','website','instagram','contactInfo'] as const).some(key=>Boolean(profileDraft[key]))}):undefined
  if(problem){showError(problem.message,problem.field);return}

  setBusy(true);setMessage('')
  try{
   const profile=Object.fromEntries(Object.entries(draft.profile).filter(([key,value])=>editableProfile.has(key)&&(key!=='cuit'||show.cuit)&&(key!=='cnpj'||!draft.profile.country||draft.profile.country==='BR')&&
    (typeof value==='string'||key==='services'&&Array.isArray(value)&&value.every(v=>typeof v==='string'))))
   const body={...draft,profile:{...profile,...(profile.origin_id&&profile.origin_id!=='other'?{origin_other:''}:{})}}
   const result=await save(body,revision,reviewField?{field:reviewField,confirmed}:undefined,matchingIds)
   if(!live.current){if(result?.status==='saved')clearDraft();return}
   if(!result)throw Error()
   if(result.status==='review'){setPossibleDuplicate({matches:result.matches,next});return}
   if(result.status==='conflict'){
    setConfirmed(false);setPreviousDraft(draft);setDraft(initial(result.current))
    setRevision(result.current.revision??0);setConflict(true)
    setMessage('Outra sessão alterou a ficha. Os dados atuais foram carregados. Revise antes de salvar novamente.')
    return
   }
   setConflict(false);setPreviousDraft(undefined);setPossibleDuplicate(undefined);setAcknowledged([])
   setEntry({draft:next?initial():initial(result.current),revision:next?null:result.current.revision??0,dirty:false})
   if(!lead)clearDraft()
   if(form.current)markFormSaved(form.current)
   setMessage(next?'Cadastro salvo. Digite o nome do próximo.':'Ficha salva.')
   focusNext.current=next
   onSaved(result.current,next)
  }catch(err){
   if(live.current){const issue=leadSaveError(err);showError(issue.message,issue.field)}
  }finally{if(live.current)setBusy(false)}
 }
 return <WorkflowForm className="lead-details" onInvalidCapture={invalid} onInputCapture={changed} onSubmit={submit}
  onKeyDown={event=>{if(possibleDuplicate&&event.key==='Enter'&&event.target instanceof HTMLInputElement)event.preventDefault()}}>
  {validation&&<p role="alert">{validation}</p>}
  {entry.dirty&&<p className="draft-note" role="status">Rascunho não salvo · mantido nesta sessão e neste espaço.</p>}
  {!allowed&&<p role="status">Seu papel permite consulta. A edição da ficha exige Administração ou Comercial.</p>}
  <fieldset disabled={busy||!allowed}><div className="pilot-fields">
   <label>{terms.name}<input ref={nameField} required autoComplete="organization" maxLength={300} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   <div data-review-field="segment"><ClassificationSelect label="Segmento" kind="segment" items={classifications} value={draft.profile.segment_id??''} on={id=>setDraft({...draft,segment:option('segment',id)?.label??draft.segment,profile:{...draft.profile,segment_id:id}})}/></div>
  <label>Perfil comercial<select value={draft.profile.client_kind??''} onChange={e=>profile('client_kind',e.target.value)}><option value="">Não identificado</option>{clientKinds.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
  </div><p className="view-hint">Somente o nome é obrigatório para começar. Classifique e complemente quando houver informação confiável.</p>
  {possibleDuplicate&&<section className="callout" aria-labelledby="possible-duplicate-heading">
   <div><h3 id="possible-duplicate-heading" ref={duplicateHeading} tabIndex={-1}>Possível cadastro duplicado</h3>
    <p>Confira a empresa antes de continuar. Se abrir um cadastro existente, este rascunho pode ser retomado em Novo lead.</p>
    <ul>{possibleDuplicate.matches.map(match=><li key={match.id}><button type="button" className="text-button" onClick={async()=>{
      if(!openExisting)return
      setBusy(true);setMessage('')
      try{await openExisting(match.id)}catch{if(live.current)setMessage('Não foi possível abrir o cadastro. Tente novamente.')}finally{if(live.current)setBusy(false)}
    }}>{match.name}{match.city?' · '+match.city:''}</button></li>)}</ul>
    <button className="button" value="separate">Criar cadastro separado</button>
   </div>
  </section>}
  {!lead&&!possibleDuplicate&&<div className="actions"><button className="button primary" disabled={busy}>{busy?'Salvando…':'Salvar lead'}</button>
   <button className="button" value="next">Salvar e cadastrar outro</button>
  </div>}
  <SecondaryFields title="Identificação e formalização"><div className="pilot-fields">
   <label>Formalização<select value={draft.profile.legal_form??''} onChange={e=>profile('legal_form',e.target.value)}><option value="">Não informado</option>{legalForms.map(([id,label])=><option key={id} value={id}>{id==='pj'&&draft.profile.country&&draft.profile.country!=='BR'?'Pessoa jurídica':label}</option>)}</select></label>
   {show.cnpj&&<label>CNPJ<input ref={el=>el?.setCustomValidity(badCnpj?'CNPJ inválido. Confira os 14 caracteres e os dígitos verificadores.':'')} autoComplete="off" value={draft.profile.cnpj??''} onChange={e=>profile('cnpj',e.target.value)}/></label>}
   {show.cuit&&<div>
    <label className="field">CUIT (opcional)<input aria-describedby={cuitHelpId} inputMode="numeric" autoComplete="off" maxLength={24} value={cuit} ref={el=>el?.setCustomValidity(badCuit?'Confira os 11 dígitos do CUIT.':'')} onChange={e=>profile('cuit',e.target.value)}/></label>
    <small id={cuitHelpId}>Informe o número já conhecido, com ou sem hífens.</small>
   </div>}
   {show.legalName&&<label>Razão social<input value={draft.profile.legal_name??''} onChange={e=>profile('legal_name',e.target.value)}/></label>}
   {show.registry&&<label>Registro profissional<input value={draft.profile.professional_registry??''} onChange={e=>profile('professional_registry',e.target.value)}/></label>}
  </div><p className="view-hint">Campos ocultos não apagam o que já foi registrado.</p></SecondaryFields>
  <SecondaryFields title="Localização"><div className="pilot-fields"><LeadAddress identity={lead?.id} city={draft.city} profile={draft.profile} on={(city,patch)=>setDraft({...draft,city,profile:{...draft.profile,...patch}})}/></div></SecondaryFields>
  <SecondaryFields title="Canais e contato"><div className="pilot-fields">
   <PhoneField value={draft.profile.whatsapp??''} on={v=>setDraft({...draft,profile:{...draft.profile,whatsapp:v,phone_kind:draft.profile.phone_kind??(lead?'legacy':'br')}})} kind={draft.profile.phone_kind??(lead?'legacy':'br')} setKind={v=>profile('phone_kind',v)}/>
   {fields[1][1].filter(([key])=>key!=='whatsapp'&&(key!=='contactInfo'||show.contactInfo)).map(([key,label])=><label key={key}>{key==='contact'?terms.contact:label}<input type={key==='website'?'url':'text'} value={String(draft.profile[key]??'')} onChange={e=>profile(key,e.target.value)}/></label>)}
   <label className="checkline"><input type="checkbox" checked={draft.profile.contact_same==='true'} onChange={e=>profile('contact_same',e.target.checked?'true':'')}/>O responsável utiliza o mesmo contato</label>
  </div></SecondaryFields>
  <SecondaryFields title="Contexto comercial"><div className="pilot-fields">
   <div data-review-field="origin"><ClassificationSelect label="Origem da oportunidade" kind="origin" items={classifications} value={draft.profile.origin_id??''} on={id=>setDraft({...draft,profile:{...draft.profile,origin_id:id,origin:option('origin',id)?.label??draft.profile.origin}})}/></div>
   {draft.profile.origin_id==='other'&&<label>Especificar outra origem<input required value={draft.profile.origin_other??''} onChange={e=>profile('origin_other',e.target.value)}/></label>}
   <label data-verification>Verificação cadastral<select value={draft.profile.verification_code??''} onChange={e=>profile('verification_code',e.target.value)}><option value="">Não avaliado (sem decisão registrada)</option>{verificationOptions.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label>
   <p className="view-hint">Não avaliado: sem conferência. Pendente: aguarda informação. Parcial: parte dos critérios conferida. Conferido: identidade, localização e contato conferidos com evidência. Isso não indica interesse nem qualificação comercial.</p>
   {show.criteria&&<fieldset><legend>Critérios cadastrais conferidos</legend>{verificationChecks.map(([key,label])=><label className="checkline" key={key}><input type="checkbox" checked={checks.includes(key)} onChange={e=>profile('verification_criteria',(e.target.checked?[...checks,key]:checks.filter(k=>k!==key)).join(','))}/>{label}</label>)}</fieldset>}
   {show.evidence&&<div data-verification-evidence><ExpandingTextarea label={show.evidence} required={draft.profile.verification_code==='checked'} value={draft.profile.verification_note??''} on={v=>profile('verification_note',v)}/></div>}
   {'verification_at' in draft.profile&&<p className="view-hint">Última decisão de verificação: {String(draft.profile.verification_at)}. Autor registrado no histórico autorizado.</p>}
   <ExpandingTextarea label="Necessidades identificadas" value={draft.profile.needs??''} on={v=>profile('needs',v)}/>
  </div></SecondaryFields>
  <SecondaryFields title="Encaminhamento"><div className="pilot-fields">
   <div data-review-field="owner"><MemberIdSelect label="Responsável Decifaz" people={people} value={draft.profile.owner_id??''} on={id=>setDraft({...draft,profile:{...draft.profile,owner_id:id,owner:people.find(p=>p.id===id)?.name??draft.profile.owner}})}/></div>
   <ClassificationSelect label="Tipo da próxima ação" kind="action" items={classifications} value={draft.profile.next_action_id??''} on={id=>setDraft({...draft,profile:{...draft.profile,next_action_id:id,next:option('action',id)?.label??draft.profile.next}})}/>
   {show.nextDetails&&<ExpandingTextarea label="Detalhes da próxima ação" required={show.otherAction&&draft.profile.next_action_id!==lead?.profile.next_action_id} value={draft.profile.next_details??''} on={v=>profile('next_details',v)}/>}
   <p className="view-hint">Próxima ação é uma tarefa; selecionar o tipo não altera a etapa do funil. Use o registro de interação para combinar abordagem e acompanhamento.</p>
   {original.freeNext&&<label>Descrição da próxima ação<input value={draft.profile.next??''} onChange={e=>profile('next',e.target.value)}/></label>}
   {(show.nextDetails||lead?.profile.due)&&<label>Prazo<input type="date" value={draft.profile.due??''} onChange={e=>profile('due',e.target.value)}/></label>}
   {show.noDueReason&&<label>Motivo para ausência de prazo<input value={draft.profile.noDueReason??''} onChange={e=>profile('noDueReason',e.target.value)}/></label>}
  </div></SecondaryFields>
  <SecondaryFields title="Soluções aplicáveis e evidências"><Choices items={[...new Set([...solutions.filter(s=>s.active).map(s=>s.name),...draft.profile.services??[]])]} value={draft.profile.services??[]} on={services=>setDraft({...draft,profile:{...draft.profile,services}})}/><ExpandingTextarea label="Observações e evidências" value={draft.notes} on={notes=>setDraft({...draft,notes})}/><p className="muted">Selecionar uma solução não cria proposta nem altera versões já registradas.</p></SecondaryFields>
  {reviewField&&<section className="callout" aria-label="Confirmar regularização"><div><h3>Revisar {regularizationLabels[reviewField].toLocaleLowerCase('pt-BR')}</h3><p>Valor antigo: {reviewField==='segment'?lead?.segment:reviewField==='origin'?lead?.profile.origin:reviewField==='owner'?lead?.profile.owner:reviewField==='location'?[lead?.profile.address,lead?.city].filter(Boolean).join(' · '):lead?.profile.whatsapp||lead?.profile.website||lead?.profile.instagram||'Não informado'}</p><p>Escolha proposta: {reviewField==='segment'?draft.segment:reviewField==='origin'?draft.profile.origin:reviewField==='owner'?draft.profile.owner:reviewField==='location'?draft.city:draft.profile.whatsapp||draft.profile.website||draft.profile.instagram||'Não informado'}</p><p>Nenhuma sugestão é aplicada automaticamente. Textos originais e auditoria são preservados.</p><label className="checkline"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo a escolha conferida para regularizar este campo</label></div></section>}
  {lead&&<button className="button primary" disabled={busy}>{busy?'Salvando…':'Salvar lead'}</button>}</fieldset>
  {message&&<p role={message==='Ficha salva.'||message.startsWith('Cadastro salvo.')?'status':'alert'}>{message}</p>}{conflict&&<p>As alterações locais anteriores não foram gravadas. Confira todos os campos atuais antes de reenviar.</p>}
 {previousDraft&&<DraftRecovery restore={()=>{setDraft(previousDraft);setPreviousDraft(undefined)}}/>}
 </WorkflowForm>
}

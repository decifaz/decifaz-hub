import {useEffect,useRef,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {MemberIdSelect} from './classification-fields'
import {money,currencyOf} from './domain'
import {Field,Tag} from './ui'
import {SecondaryFields} from './portal-patterns'
import {useSessionDraft} from './session-drafts'
import type {WorkspacePerson} from './workspace-people'

type Split={id:string;share:number}
type Agreement={base:'gross'|'net'|'custom';currency:'BRL'|'ARS';amount:number|null;company:number;participants:string[];allocations:Split[];delegate:string;terms:string;reference:string;review_on:string}
type Review={status?:'requested'|'approved'|'changes';reviewer?:string;reference?:string;due_on?:string;note?:string;document_path?:string;document_label?:string}
type Result={revision:number;state:'pending'|'draft'|'delegated'|'review'|'approved';admin:boolean;financial:boolean;delegate:boolean;can_request:boolean;can_decide:boolean;partners_configured:boolean;can_configure:boolean;partner_ids:string[];partner_revision:number;admin_candidates:string[];reviewers:string[];contract_review:Review;agreement?:Partial<Agreement>&{team_amount?:number|null};approved?:Agreement;has_approved:boolean;history?:{revision:number;command:string;actor_id:string;recorded_at:string;state:string;agreement?:Agreement;contract_review?:Review}[]}
const states={pending:'Distribuição a definir',draft:'Rascunho',delegated:'Aguardando divisão técnica',review:'Aguardando aprovação',approved:'Distribuição aprovada'}
const commands:Record<string,string>={save:'Condições salvas',delegate:'Divisão delegada',submit_split:'Divisão enviada',approve:'Divisão aprovada',request_contract:'Revisão de contrato solicitada',decide_contract:'Parecer do contrato registrado'}
const reviewStates={requested:'Aguardando revisão do sócio',approved:'Revisão interna aprovada',changes:'Ajustes solicitados'}
const initial:Agreement={base:'gross',currency:'BRL',amount:null,company:NaN,participants:[],allocations:[],delegate:'',terms:'',reference:'',review_on:''}
function number(value:string){return value===''?NaN:Number(value.replace(',','.'))}
function percent(value:number){return Number.isFinite(value)?(value/100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':'A definir'}
function percentage(value:string){const n=number(value)*100;return Number.isFinite(n)?Math.round(n):NaN}
function name(id:string|undefined,people:WorkspacePerson[]){return people.find(p=>p.id===id)?.name??'Integrante não disponível'}

export function OpportunityAgreement({client,workspace,opportunity,people,refreshKey,onChanged,projectContext=false}:{client:SupabaseClient;workspace:string;opportunity:string;people:WorkspacePerson[];refreshKey:number;onChanged:()=>void;projectContext?:boolean}){
 const [state,setState]=useState<Result>(),[error,setError]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0),[conflict,setConflict]=useState(false)
 const [draft,setDraft,clearDraft]=useSessionDraft<{revision:number;value:Agreement}|null>('agreement:'+opportunity,()=>null)
 const [request,setRequest]=useSessionDraft('contract-review:'+opportunity,()=>({reviewer:'',reference:'',due_on:'',note:''}))
 const [partnerDraft,setPartnerDraft]=useState<string[]|undefined>()
 const partnerOperation=useRef({key:'',id:crypto.randomUUID()})
 const [file,setFile]=useState<File>(),[fileId,setFileId]=useState(()=>crypto.randomUUID())
 const operation=useRef({key:'',id:crypto.randomUUID()})
 useEffect(()=>{
  let live=true;setLoading(true);setError('')
  void client.rpc('hub_opportunity_agreement',{w:workspace,o:opportunity}).then(r=>{
   if(!live)return
   setLoading(false)
   if(r.error){setError('Não foi possível consultar o acordo interno. Tente novamente.');return}
   const next=r.data as Result
   setState(next)
   if(!draft)setDraft({revision:next.revision,value:{...initial,...next.agreement}})
   else if(draft.revision!==next.revision)setConflict(true)
  })
  return()=>{live=false}
 },[client,workspace,opportunity,refreshKey,refresh])
 if(!state)return <section className="card panel"><h2>{projectContext?'Acordo financeiro da oportunidade':'Formalização e acordo interno'}</h2>{loading?<p role="status">Consultando pendências internas…</p>:<p role="alert">{error} <button className="button" onClick={()=>setRefresh(n=>n+1)}>Tentar novamente</button></p>}</section>
 const value=draft?.value??{...initial,...state.agreement},team=10000-value.company,total=value.allocations.reduce((sum,a)=>sum+a.share,0)
 const canSubmit=state.admin||state.delegate
 const delegatedAmount=state.delegate&&!state.financial?state.agreement?.team_amount:undefined
 const update=(patch:Partial<Agreement>)=>setDraft({revision:draft?.revision??state.revision,value:{...value,...patch}})
 const toggle=(id:string,checked:boolean)=>update({participants:checked?[...value.participants,id]:value.participants.filter(p=>p!==id),allocations:checked?[...value.allocations,{id,share:0}]:value.allocations.filter(p=>p.id!==id),delegate:!checked&&value.delegate===id?'':value.delegate})
 const split=(id:string,share:number)=>update({allocations:[...value.allocations.filter(p=>p.id!==id),{id,share}]})
 async function save(command:string,body:unknown){
  setError('');setMessage('')
  if(conflict){setError('Confira a revisão atual antes de enviar.');return}
  if(command==='save'||command==='delegate'){
   if(!Number.isInteger(value.company)||value.company<0||value.company>10000||!Number.isFinite(total)||total>10000){setError('Confira os percentuais. A parcela técnica deve totalizar até 100%.');return}
   if(value.amount!==null&&(!Number.isFinite(value.amount)||value.amount<0)){setError('Informe um valor de referência válido.');return}
   if(team>0&&!value.participants.length){setError('Selecione a equipe técnica.');return}
   if(command==='delegate'&&!value.delegate){setError('Escolha quem vai dividir a parcela técnica.');return}
  }
  if(command==='submit_split'&&total!==10000){setError('A divisão da equipe técnica precisa somar 100%.');return}
  const args={w:workspace,o:opportunity,expected_revision:draft?.revision??state!.revision,command,body}
  const key=JSON.stringify(args)
  if(operation.current.key!==key)operation.current={key,id:crypto.randomUUID()}
  setBusy(true)
  try{
   const r=await client.rpc('hub_save_opportunity_agreement',{...args,operation_id:operation.current.id})
   if(r.error){setError(r.error.code==='42501'?'Seu acesso não permite concluir essa ação.':r.error.code==='22023'?'Confira os campos, participantes ativos, percentuais e referência da decisão.':'Não foi possível salvar. Os dados digitados foram preservados.');return}
   if(r.data?.conflict){setConflict(true);setError('Outra sessão alterou o acordo. Recarregue para comparar as versões.');return}
   const next=r.data as Result;setState(next);clearDraft();setDraft({revision:next.revision,value:command==='request_contract'||command==='decide_contract'?value:{...initial,...next.agreement}});setConflict(false)
   operation.current={key:'',id:crypto.randomUUID()};setMessage('Alteração registrada.');onChanged();return true
  }catch{setError('Falha de conexão. Tente novamente; seu rascunho foi preservado.')}finally{setBusy(false)}
 }
 async function requestReview(){
  if(!request.reviewer||!request.reference.trim()){setError('Escolha um sócio e informe a referência da versão.');return}
  let document_path:string|undefined
  if(file){
   setBusy(true);setError('')
   try{
    if(file.size>10485760||new TextDecoder().decode((await file.arrayBuffer()).slice(0,5))!=='%PDF-'){setError('Escolha um PDF de até 10 MB.');return}
    document_path=workspace+'/contract-review/'+opportunity+'/'+fileId+'.pdf'
    const upload=await client.storage.from('hub-private-documents').upload(document_path,file,{contentType:'application/pdf',cacheControl:'0',upsert:false})
    if(upload.error&&String(upload.error.statusCode)!=='409'){setError('Não foi possível enviar o PDF. Seu rascunho foi preservado.');return}
   }catch{setError('Falha ao enviar o PDF. Tente novamente.');return}finally{setBusy(false)}
  }
  if(await save('request_contract',{reviewer:request.reviewer,reference:request.reference,due_on:request.due_on,...(document_path?{document_path,document_label:file?.name}:{})})){setFile(undefined);setFileId(crypto.randomUUID())}
 }
 async function downloadDraft(path:string,label:string){
  const r=await client.storage.from('hub-private-documents').download(path)
  if(r.error){setError('Não foi possível consultar o documento. Confira seu acesso.');return}
  const url=URL.createObjectURL(r.data),a=document.createElement('a');a.href=url;a.download=label;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 async function savePartners(){
  const partners=partnerDraft??state!.partner_ids
  if(partners.length!==2){setError('Selecione exatamente os dois sócios.');return}
  if(!window.confirm('Confirmar os dois integrantes que terão autoridade para definir e aprovar acordos internos?'))return
  setBusy(true);setError('');setMessage('')
  const args={w:workspace,expected_revision:state!.partner_revision,partners}
  const key=JSON.stringify(args)
  if(partnerOperation.current.key!==key)partnerOperation.current={key,id:crypto.randomUUID()}
  try{
   const r=await client.rpc('hub_save_agreement_partners',{...args,operation_id:partnerOperation.current.id})
   if(r.error){setError(r.error.code==='42501'?'Somente os sócios autorizados podem alterar a configuração.':'Escolha dois administradores ativos, incluindo sua própria conta.');return}
   if(r.data?.conflict){setError('Outra sessão alterou a lista de sócios. Consulte a configuração atual antes de salvar.');setPartnerDraft(undefined);setRefresh(n=>n+1);return}
   setPartnerDraft(undefined);setMessage('Sócios autorizados registrados.');setRefresh(n=>n+1);onChanged()
   partnerOperation.current={key:'',id:crypto.randomUUID()}
  }catch{setError('Falha de conexão. A seleção foi preservada.')}finally{setBusy(false)}
 }
 const review=state.contract_review
 return <section className="card panel opportunity-agreement" aria-label="Formalização e acordo interno">
  <h2>{projectContext?'Acordo financeiro da oportunidade':'Formalização e acordo interno'}</h2>
  <div className="actions"><Tag>{states[state.state]}</Tag><Tag>{review.status?reviewStates[review.status]:'Contrato: revisão interna não solicitada'}</Tag></div>
  {!state.partners_configured&&<p role="status">Defina os dois sócios autorizados uma vez para este espaço antes de solicitar revisões ou distribuir valores.</p>}
  {state.can_configure&&<SecondaryFields title="Sócios autorizados no espaço" defaultOpen={!state.partners_configured}>
   <p>Selecione as duas contas de sócios que poderão definir e aprovar os acordos. Outros administradores mantêm seus papéis atuais.</p>
   <fieldset disabled={busy}><legend>Responsáveis pela aprovação</legend>
    {people.filter(person=>state.admin_candidates.includes(person.id)||(partnerDraft??state.partner_ids).includes(person.id)).map(person=><label className="checkline" key={person.id}><input type="checkbox" checked={(partnerDraft??state.partner_ids).includes(person.id)} disabled={!person.active} onChange={e=>{const current=partnerDraft??state.partner_ids;setPartnerDraft(e.target.checked?[...current,person.id]:current.filter(id=>id!==person.id))}}/>{person.name}{!person.active?' (desativado)':''}</label>)}
    <button className="button primary" onClick={()=>void savePartners()}>Confirmar sócios autorizados</button>
   </fieldset>
  </SecondaryFields>}
  {state.state!=='approved'&&<p role="status">Distribuição interna pendente. A contratação pode continuar; os repasses ainda precisam de aprovação.</p>}
  {state.has_approved&&state.state!=='approved'&&<p>A última versão aprovada continua preservada enquanto o novo acordo aguarda revisão.</p>}
  {conflict&&<div className="draft-recovery"><p>Outra sessão alterou a revisão. Seu rascunho está preservado.</p><button className="button" onClick={()=>setRefresh(n=>n+1)}>Consultar revisão atual</button><button className="button" onClick={()=>{if(window.confirm('Descartar o rascunho local e carregar a revisão exibida?')){setDraft({revision:state.revision,value:{...initial,...state.agreement}});setConflict(false);setError('')}}}>Usar revisão atual</button></div>}
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {!projectContext&&<SecondaryFields title="Revisão do contrato">
   <p>Prepare o contrato, identifique o documento e solicite a conferência de um sócio. A aprovação interna não comprova assinatura; a formalização continua abaixo.</p>
   {review.status&&<p>{reviewStates[review.status]} · {name(review.reviewer,people)}{review.due_on?' · '+review.due_on:''}{review.reference?' · '+review.reference:''}{review.note?' · '+review.note:''}</p>}{review.document_path&&<button className="button" onClick={()=>void downloadDraft(review.document_path!,review.document_label??'Contrato para revisão.pdf')}>Baixar rascunho do contrato (PDF)</button>}
   {state.can_request&&<fieldset disabled={busy||conflict}><legend>Solicitar revisão</legend>
    <MemberIdSelect label="Sócio responsável pela revisão" people={people.filter(p=>state.reviewers?.includes(p.id))} value={request.reviewer} on={reviewer=>setRequest({...request,reviewer})}/>
    <Field label="Referência do documento ou versão" value={request.reference} on={reference=>setRequest({...request,reference})} help="Identifique a versão que será revisada; anexe o PDF se já estiver disponível."/>
    <Field label="Prazo da revisão" type="date" value={request.due_on} on={due_on=>setRequest({...request,due_on})}/>
    <label>Rascunho do contrato (PDF opcional, até 10 MB)<input key={fileId} type="file" accept="application/pdf,.pdf" onChange={e=>{const next=e.target.files?.[0];setFile(next);setFileId(crypto.randomUUID());if(next&&!request.reference.trim())setRequest({...request,reference:next.name})}}/></label><button type="button" className="button" onClick={()=>void requestReview()}>Solicitar revisão do contrato</button>
   </fieldset>}
   {state.can_decide&&review.status==='requested'&&<fieldset disabled={busy||conflict}><legend>Decisão do sócio indicado</legend>
    <Field label="Parecer da revisão" value={request.note} on={note=>setRequest({...request,note})} type="area"/>
    <div className="actions"><button className="button primary" onClick={()=>void save('decide_contract',{decision:'approved',note:request.note})}>Aprovar revisão interna</button><button className="button" onClick={()=>void save('decide_contract',{decision:'changes',note:request.note})}>Solicitar ajustes</button></div>
   </fieldset>}
  </SecondaryFields>}
  {(state.financial||state.delegate)&&<SecondaryFields title="Distribuição financeira interna" defaultOpen={state.delegate}>
   {state.admin&&<fieldset disabled={busy||conflict}><legend>Condições definidas pelos sócios</legend>
    <label>Base da distribuição<select value={value.base} onChange={e=>update({base:e.target.value as Agreement['base']})}><option value="gross">Valor bruto efetivamente recebido</option><option value="net">Valor líquido após deduções acordadas</option><option value="custom">Outra base definida no acordo</option></select></label>
    <label>Moeda<select value={value.currency} onChange={e=>update({currency:e.target.value as Agreement['currency']})}><option value="BRL">BRL · real</option><option value="ARS">ARS · peso argentino</option></select></label>
    <label>Valor de referência da base escolhida (opcional)<input type="number" min="0" step="0.01" value={value.amount??''} onChange={e=>update({amount:e.target.value===''?null:number(e.target.value)})}/></label>
    <label>Parte da Decifaz (%)<input type="number" min="0" max="100" step="0.01" value={Number.isNaN(value.company)?'':value.company/100} onChange={e=>update({company:percentage(e.target.value)})}/></label>
    <p><strong>Equipe técnica: {percent(team)}</strong>{value.amount!==null&&Number.isFinite(value.amount)&&Number.isFinite(team)&&<> · Decifaz {money(value.amount*value.company/10000,currencyOf(value.currency))} · Equipe {money(value.amount*team/10000,currencyOf(value.currency))}</>}</p>
    <Field label="Condições e deduções acordadas" type="area" value={value.terms} on={terms=>update({terms})} help="Obrigatório para base líquida ou personalizada. Inclua o que está coberto e despesas por fora."/>
    <fieldset><legend>Integrantes da equipe técnica</legend>{people.filter(p=>p.active||value.participants.includes(p.id)).map(p=><label key={p.id} className="checkline"><input type="checkbox" checked={value.participants.includes(p.id)} disabled={!p.active} onChange={e=>toggle(p.id,e.target.checked)}/>{p.name}{p.active?'':' (desativado)'}</label>)}</fieldset>
    <MemberIdSelect label="Delegar divisão a (opcional)" people={people.filter(p=>value.participants.includes(p.id))} value={value.delegate} on={delegate=>update({delegate})}/>
    <Field label="Revisar acordo em" type="date" value={value.review_on} on={review_on=>update({review_on})}/>
   </fieldset>}
   {!state.admin&&state.financial&&<p>Decifaz {percent(value.company)} · Equipe {percent(team)} · {value.currency}. {value.terms}</p>}
   {delegatedAmount!=null&&<p>Parcela técnica de referência: <strong>{money(delegatedAmount,currencyOf(state.agreement?.currency))}</strong></p>}{value.participants.length>0&&<fieldset disabled={!canSubmit||busy||conflict}><legend>Divisão da parcela técnica (100% da equipe)</legend>
    {value.participants.map(id=><label key={id}>{name(id,people)} (%)<input type="number" step="0.01" min="0" max="100" value={Number.isNaN(value.allocations.find(p=>p.id===id)?.share)?'':(value.allocations.find(p=>p.id===id)?.share??0)/100} onChange={e=>split(id,percentage(e.target.value))}/>{(state.financial&&value.amount!==null&&Number.isFinite(team)||delegatedAmount!=null)&&<small>Estimativa {money((delegatedAmount??(value.amount??0)*team/10000)*(value.allocations.find(p=>p.id===id)?.share??0)/10000,currencyOf(value.currency))}</small>}</label>)}
    <p role="status">Total distribuído: {percent(total)}{total!==10000&&team!==0?' · complete 100% antes de enviar ou aprovar.':''}</p>
   </fieldset>}
   {state.admin&&<div className="actions"><button className="button" disabled={busy||conflict} onClick={()=>void save('save',value)}>Salvar condições</button><button className="button primary" disabled={busy||conflict} onClick={()=>void save('delegate',value)}>Delegar divisão técnica</button></div>}
   {state.delegate&&<button className="button primary" disabled={busy||conflict} onClick={()=>void save('submit_split',{allocations:value.allocations})}>Enviar divisão para aprovação</button>}
   {state.admin&&['draft','review'].includes(state.state)&&<fieldset disabled={busy||conflict}><legend>Aprovação final dos sócios</legend><Field label="Referência da aprovação" value={value.reference} on={reference=>update({reference})} help="Salve as condições antes de aprovar; a aprovação usa a versão persistida."/><button className="button primary" onClick={()=>{if(JSON.stringify({...value,reference:''})!==JSON.stringify({...initial,...state.agreement,reference:''})){setError('Salve as condições ou a divisão antes de aprovar.');return}void save('approve',{reference:value.reference})}}>Aprovar divisão</button></fieldset>}
   {state.approved&&<p>Última distribuição aprovada: Decifaz {percent(state.approved.company)} · equipe {percent(10000-state.approved.company)}. Referência: {state.approved.reference}.</p>}
   <p className="field-help">Os valores calculados são estimativas do acordo. O lançamento, a titularidade e a apuração financeira permanecem nos fluxos existentes.</p>
   {!!state.history?.length&&<details><summary>Histórico de revisões ({state.history.length} recentes)</summary><ul>{state.history.map(h=><li key={h.revision}><details><summary>Revisão {h.revision} · {commands[h.command]??states[h.state as Result['state']]} · {name(h.actor_id,people)} · {new Date(h.recorded_at).toLocaleString('pt-BR')}</summary>{h.agreement?.base&&<><p>Decifaz {percent(h.agreement.company)} · equipe {percent(10000-h.agreement.company)} · {h.agreement.base==='gross'?'Bruto':h.agreement.base==='net'?'Líquido':'Base personalizada'}{h.agreement.amount!=null?' · '+money(h.agreement.amount,currencyOf(h.agreement.currency)):''}</p><ul>{h.agreement.allocations.map(a=><li key={a.id}>{name(a.id,people)} · {percent(a.share)} da equipe</li>)}</ul><p>{h.agreement.terms}</p><p>{h.agreement.reference}</p></>}{h.contract_review?.reference&&<p>Contrato: {h.contract_review.reference} · {h.contract_review.status?reviewStates[h.contract_review.status]:''} {h.contract_review.note}</p>}{h.contract_review?.document_path&&<button className="button" onClick={()=>void downloadDraft(h.contract_review!.document_path!,h.contract_review!.document_label??'Contrato para revisão.pdf')}>Baixar PDF desta revisão</button>}</details></li>)}</ul></details>}
  </SecondaryFields>}
 </section>
}

type Pending={id:string;title:string;state:Result['state'];contract_status?:Review['status'];due_on?:string;stage:string;agreement_review_due?:string}
export function OpportunityAgreementPending({client,workspace,revision,open,summaryOnly=false}:{client:SupabaseClient;workspace:string;revision:number;open:(id:string)=>void;summaryOnly?:boolean}){
 const [rows,setRows]=useState<Pending[]>([]),[error,setError]=useState(false),[retry,setRetry]=useState(0)
 useEffect(()=>{
  let live=true
  setRows([]);setError(false)
  void client.rpc('hub_opportunity_agreement_pending',{w:workspace}).then(r=>{if(live){if(r.error)setError(true);else setRows(r.data??[])}})
  return()=>{live=false}
 },[client,workspace,revision,retry])
 if(error)return <p role="status">Pendências internas indisponíveis. <button className="text-button" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></p>
 if(!rows.length)return null
 if(summaryOnly)return <section className="card panel"><h2>Formalização e divisão interna</h2><p>{rows.length}{rows.length===50?'+':''} negociações com pendências de aprovação, revisão ou divisão.</p><button className="button" onClick={()=>open('')}>Abrir pendências comerciais</button></section>
 return <SecondaryFields title={'Pendências de formalização e divisão · '+rows.length+(rows.length===50?'+':'')} defaultOpen><ul className="report-records">{rows.map(row=><li key={row.id}><button className="text-button" aria-label={'Abrir pendência de '+row.title} onClick={()=>open(row.id)}>{row.title}</button><p>{states[row.state]}{row.contract_status?' · '+reviewStates[row.contract_status]:''}{row.due_on?' · '+row.due_on:''}{row.stage==='contracting'?' · Formalização pendente':''}{row.agreement_review_due?' · Revisar acordo desde '+row.agreement_review_due:''}</p></li>)}</ul>{rows.length===50&&<p>Primeiras 50 pendências. Consulte a oportunidade para os detalhes.</p>}</SecondaryFields>
}

import {useEffect,useRef,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OpportunityDetail} from './opportunity-data'
import type {WorkspacePerson} from './workspace-people'
import type {Proposal} from './domain'
import {currencyOf,day,money} from './domain'
import {loadProposals} from './pilot-journey'
import {allRows} from './load-all'
import {PrivateDocuments} from './registry'
import {Dialog,Field,Tag} from './ui'
import {WorkflowForm} from './workflow-form'
import {formalizationDateIssue,formalizationSaveIssue} from './save-failure'
import {useSaveIssue} from './use-save-issue'
import {SecondaryFields} from './portal-patterns'
import {MemberIdSelect} from './classification-fields'

export function OpportunityFormalization({client,workspace,detail,people,admin,financial,changed}:{client:SupabaseClient;workspace:string;detail:OpportunityDetail;people:WorkspacePerson[];admin:boolean;financial:boolean;changed:()=>void}){
 const op=detail.opportunity
 const [quotes,setQuotes]=useState<Proposal[]>([]),[projects,setProjects]=useState<{proposal_id:string;approved:{title:string}}[]>([]),[contract,setContract]=useState<{id:string;title:string}>(),[selected,setSelected]=useState(''),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[draft,setDraft]=useState({owner:op.owner_id??'',starts:day(),ends:'',renews:'',notice:30,projectMode:'none',project:'',forecasts:false,confirmation:''}),[file,setFile]=useState<File>(),operation=useRef({id:crypto.randomUUID(),contract:crypto.randomUUID(),document:crypto.randomUUID(),payload:''})
 const {attachForm,messageAt,setIssue,clearFieldIssue}=useSaveIssue(busy)
 useEffect(()=>{let live=true;void loadProposals(client,workspace).then(r=>{if(live)setQuotes((r.data??[]).filter(p=>p.opportunityId===op.id))});void allRows(client.from('hub_projects_visible').select('proposal_id,approved').eq('workspace_id',workspace).eq('opportunity_id',op.id).order('proposal_id')).then(r=>{if(live)setProjects(r.data??[])});void client.from('hub_contracts').select('id,title').eq('workspace_id',workspace).eq('opportunity_id',op.id).order('created_at').limit(1).then(r=>{if(live)setContract(r.data?.[0])});return()=>{live=false}},[client,workspace,op.id,op.revision])
 const current=quotes.filter(p=>p.status==='Aceita'&&!quotes.some(q=>q.seriesId===p.seriesId&&q.version>p.version)),quote=current.find(p=>p.id===selected)
 function openFormalization(){
  const id=quote?.id??current[0]?.id
  if(!id)return
  if(id!==selected)selectProposal(id)
  else setFile(undefined)
  setIssue(undefined);setOpen(true)
 }
 function selectProposal(id:string){
  setSelected(id);setFile(undefined);setIssue(undefined)
  setDraft(previous=>({...previous,confirmation:'',forecasts:false}))
 }
 async function formalize(){
  if(busy||!quote||!file)return
  const dateIssue=formalizationDateIssue(draft.starts,draft.ends,draft.renews)
  if(dateIssue){setIssue(dateIssue);return}
  setBusy(true);setIssue(undefined)
  try{
  if(file.size>10485760||new TextDecoder().decode(await file.slice(0,5).arrayBuffer())!=='%PDF-'){
   setIssue({field:'document',message:'Escolha o contrato assinado em PDF, até 10 MB.'});return
  }
  const body={proposal_id:quote.id,contract_id:operation.current.contract,document_id:operation.current.document,document_label:file.name,owner_id:draft.owner,starts_on:draft.starts,ends_on:draft.ends||null,renews_on:draft.renews||null,notice_days:draft.notice,project_mode:draft.projectMode,project_id:draft.project||null,forecasts_confirmed:draft.forecasts,confirmation:draft.confirmation},payload=JSON.stringify([op.revision,body])
  if(operation.current.payload&&operation.current.payload!==payload)operation.current.id=crypto.randomUUID();operation.current.payload=payload
  const path=workspace+'/opportunity/'+op.id+'/'+operation.current.document+'.pdf',upload=await client.storage.from('hub-private-documents').upload(path,file,{contentType:'application/pdf',cacheControl:'0',upsert:false});if(upload.error&&String(upload.error.statusCode)!=='409'){setIssue(formalizationSaveIssue(upload.error,true));return}
  const result=await client.rpc('hub_formalize_opportunity',{w:workspace,o:op.id,expected_revision:op.revision,operation_id:operation.current.id,body})
  if(result.error||!result.data){setIssue(formalizationSaveIssue(result.error?{...result.error,status:result.status}:undefined));return}
  if(result.data.status==='conflict'){
   changed();setIssue({message:'Outra sessão alterou a oportunidade. Sua seleção foi preservada. Confira a versão atual antes de confirmar novamente.'});return
  }
  if(result.data.status!=='saved'){setIssue(formalizationSaveIssue(undefined));return}
  setOpen(false);changed()
 }catch(error){setIssue(formalizationSaveIssue(error))}finally{setBusy(false)}}
 return <section className="card panel"><h2>Formalização contratual</h2>{contract?<><Tag>Contrato vinculado</Tag><p>{contract.title}. Consulte vigência, documento e responsáveis em Gestão → Contratos.</p></>:<><p>Aceite da proposta, assinatura do contrato e execução do projeto são confirmações distintas. Uma nova negociação não altera contratos anteriores.</p>{current.length?<><p>Versão aprovada disponível. A formalização reaproveita seu escopo e condições.</p>{admin&&financial?<button className="button primary" onClick={openFormalization}>Formalizar contratação</button>:<p>A confirmação exige Administração com acesso financeiro. Peça a revisão da versão aprovada.</p>}</>:<p>Registre o aceite administrativo da versão enviada antes de formalizar.</p>}</>}
  {quotes.length>0&&financial&&<SecondaryFields title="Documentos enviados das versões">{quotes.map(q=><section key={q.id}><h3>{q.title} · v{q.version} · {q.status}</h3><PrivateDocuments client={client} workspace={workspace} contract={q.id} kind="proposal" admin={admin} financial={financial} revision={op.revision}/></section>)}</SecondaryFields>}
  {open&&<Dialog title="Confirmar contratação" onClose={()=>setOpen(false)} wide><WorkflowForm onChangeCapture={clearFieldIssue} onSubmit={e=>{e.preventDefault();attachForm(e.currentTarget);void formalize()}}><div className="dialog-body"><fieldset disabled={busy}><legend>Versão e documento</legend><label data-save-field="proposal">Proposta aprovada<select required value={quote?.id??''} onChange={e=>selectProposal(e.target.value)}><option value="" disabled>Escolher versão aprovada</option>{current.map(q=><option key={q.id} value={q.id}>{q.title} · v{q.version}</option>)}</select></label>{messageAt('proposal')}{!quote&&<p role="status">{current.length?'A versão selecionada deixou de estar disponível. Escolha a versão aprovada e confira o documento antes de confirmar.':'Nenhuma versão aprovada está disponível. Volte à revisão para conferir as propostas.'}</p>}{quote&&<><p>{quote.scope}</p><p>Implantação {money(quote.setup,currencyOf(quote.currency))} · mensalidade {money(quote.monthly,currencyOf(quote.currency))}</p><p>{quote.terms}</p><p>Para alterar escopo ou condições, registre e aprove uma nova versão antes de formalizar.</p></>}<label data-save-field="document">Contrato assinado (PDF até 10 MB)<input key={selected} type="file" accept="application/pdf,.pdf" required onChange={e=>{setFile(e.target.files?.[0]);operation.current.document=crypto.randomUUID()}}/></label>{messageAt('document')}<p>Documento assinado anexado como informado; o Hub não executa assinatura eletrônica.</p><div data-save-field="owner"><MemberIdSelect label="Responsável do contrato" required value={draft.owner} people={people} on={owner=>setDraft({...draft,owner})}/>{messageAt('owner')}</div><Field label="Início da contratação" required type="date" value={draft.starts} on={starts=>setDraft({...draft,starts})}/><SecondaryFields title="Vigência e renovação (opcional)"><div data-save-field="ends"><Field label="Término da contratação" type="date" value={draft.ends} on={ends=>setDraft({...draft,ends})}/>{messageAt('ends')}</div><div data-save-field="renews"><Field label="Próxima renovação" type="date" value={draft.renews} on={renews=>setDraft({...draft,renews})}/>{messageAt('renews')}</div><Field label="Antecedência do aviso (dias)" type="number" min={0} max={365} value={draft.notice} on={v=>setDraft({...draft,notice:Number(v)})}/></SecondaryFields><fieldset><legend>Projeto operacional</legend>{[['none','Não abrir projeto agora'],['create','Criar projeto com o escopo aprovado'],['existing','Vincular projeto desta oportunidade']].map(([value,label])=><label className="checkline" key={value}><input type="radio" name="formal-project" value={value} checked={draft.projectMode===value} onChange={()=>setDraft({...draft,projectMode:value})}/>{label}</label>)}</fieldset>{draft.projectMode==='existing'&&<label>Projeto a vincular<select required value={draft.project} onChange={e=>setDraft({...draft,project:e.target.value})}><option value="">Selecionar projeto</option>{projects.map(p=><option key={p.proposal_id} value={p.proposal_id}>{p.approved.title}</option>)}</select></label>}<label data-save-field="forecasts" className="checkline"><input type="checkbox" checked={draft.forecasts} onChange={e=>setDraft({...draft,forecasts:e.target.checked})}/>Confirmo gerar previsões da implantação e mensalidades contratadas</label>{messageAt('forecasts')}<p>Somente previsões, sem cobrança ou baixa automática. Horizonte inicial de um ano, estendido pelo agendador interno. Nenhuma mensagem será enviada. Sem marcar, a contratação é registrada sem geração financeira.</p><Field label="Confirmação administrativa" type="area" required value={draft.confirmation} on={confirmation=>setDraft({...draft,confirmation})}/></fieldset>{messageAt()}</div><div className="dialog-foot"><button type="button" className="button" onClick={()=>setOpen(false)}>Voltar à revisão</button><button className="button primary" disabled={busy||!quote}>Confirmar contratação</button></div></WorkflowForm></Dialog>}
 </section>
}

import {Disclosure,DraftRecovery} from './portal-patterns'
import {WorkflowForm} from './workflow-form'
import {useEffect,useRef,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {allRows} from './load-all'
import {day,dateLabel,type Meeting,type Lead,type Proposal} from './domain'
import type {Contract} from './registry'
import type {SharedProject} from './pilot-projects'
import type {Solution} from './shared-catalog'
import {Field,Empty} from './ui'
import {ClientPresentation} from './client-presentation'
import {meetingLink} from './meeting-link'
import {ScreenHost} from './screen-host'
import {MemberOwnerField} from './member-owner-field'
import {saveFailureMessage} from './save-failure'
import {useSaveIssue} from './use-save-issue'
type Row={id:string;lead_id:string;project_id:string|null;contract_id:string|null;meeting_on:string;state:Meeting['state'];revision:number;record:Omit<Meeting,'id'|'leadId'|'date'|'state'>&{decisions?:string}}
export function ProjectMeetings({client,workspace,project,contracts,lead,solutions,proposals,financial,editable,revision,saved}:{client:SupabaseClient;workspace:string;project:SharedProject;contracts:Contract[];lead:Lead;solutions:Solution[];proposals:Proposal[];financial:boolean;editable:boolean;revision:number;saved:()=>void}){
 const [rows,setRows]=useState<Row[]>([]),[draft,setDraft]=useState<Row>(),[follow,setFollow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[tick,setTick]=useState(0)
 const [loading,setLoading]=useState(true)
 const {attachForm,messageAt,setIssue,clearFieldIssue}=useSaveIssue(busy)
 const [recover,setRecover]=useState<(()=>void)>()
 const operation=useRef({id:crypto.randomUUID(),payload:''})
 const storedAction=useRef({next:'',due:''})
 const editorHeading=useRef<HTMLHeadingElement>(null),editorId=draft?.id
 useEffect(()=>{if(editorId)editorHeading.current?.focus()},[editorId])
 useEffect(()=>{let live=true;setLoading(true);void allRows(client.from('hub_meetings').select('*').eq('workspace_id',workspace).eq('lead_id',lead.id).order('meeting_on',{ascending:false}).order('id')).then(r=>{if(!live)return;setLoading(false);if(r.error){setError('Não foi possível consultar reuniões.');return}setRows(r.data as Row[]??[])});return()=>{live=false}},[client,workspace,lead.id,revision,tick])
 function edit(row?:Row){setRecover(undefined);setDraft(row??{id:crypto.randomUUID(),lead_id:lead.id,project_id:project.proposal_id,contract_id:null,meeting_on:day(),state:'Agendada',revision:-1,record:{participants:'',agenda:'',summary:'',decisions:'',owner:project.owner,next:'',due:'',answers:{},checked:[],tools:'',objections:'',budget:''}});setFollow(false);setError('');setIssue(undefined);storedAction.current={next:row?.record.next??'',due:row?.record.due??''};operation.current={id:crypto.randomUUID(),payload:''}}
 function field(key:'participants'|'agenda'|'summary'|'decisions'|'owner'|'next'|'due'|'callUrl',label:string,type='text',required=false){return draft&&<Field label={label} value={draft.record[key]??''} type={type} required={required} on={v=>setDraft({...draft,record:{...draft.record,[key]:v}})}/>}
 async function save(){
  if(!draft||busy||!editable)return
  setError('');setIssue(undefined)
  const rawLink=draft.record.callUrl?.trim()??'',callUrl=meetingLink(rawLink)
  if(rawLink&&!callUrl){setIssue({field:'call',message:'Informe um link HTTPS sem usuário nem senha.'});return}
  const withFollow=follow&&draft.state!=='Cancelada'
  const {next,due}=withFollow?draft.record:storedAction.current
  const body={date:draft.meeting_on,state:draft.state,contract_id:draft.contract_id,participants:draft.record.participants,agenda:draft.record.agenda??'',summary:draft.record.summary,decisions:draft.record.decisions??'',owner:draft.record.owner,next,due,callUrl:callUrl??''}
  const payload=JSON.stringify({body,follow:withFollow,revision:draft.revision})
  if(operation.current.payload&&operation.current.payload!==payload)operation.current.id=crypto.randomUUID();operation.current.payload=payload
  setBusy(true)
  try{
   const r=await client.rpc('hub_save_project_meeting',{w:workspace,p:project.proposal_id,m:draft.id,expected_revision:draft.revision<0?null:draft.revision,operation_id:operation.current.id,body,follow:withFollow})
   if(r.error){
    const ended=r.error.code==='22023'&&r.error.message==='Acompanhamento anterior já encerrado; crie outra atividade na ficha'
    setIssue(ended?{message:'O acompanhamento anterior já foi encerrado. Desmarque o acompanhamento para salvar a ata e crie uma nova atividade pelo projeto.'}:{message:saveFailureMessage({...r.error,status:r.status},'salvar esta reunião')});return
   }
   if(r.data?.status==='conflict'){const current=r.data.current as Row;storedAction.current={next:current.record.next??'',due:current.record.due??''};setRecover(()=>()=>{setDraft({...draft,revision:current.revision});setFollow(follow);setRecover(undefined)});setDraft(current);setFollow(false);setIssue({message:'Outra sessão alterou a reunião. Revise a ata e as decisões atuais antes de salvar.'});return}
   if(r.data?.status!=='saved'){setIssue({message:saveFailureMessage(undefined,'salvar esta reunião')});return}
   setDraft(undefined);setTick(v=>v+1);saved()
  }catch(error){setIssue({message:saveFailureMessage(error,'salvar esta reunião')})}finally{setBusy(false)}
 }
 const linked=rows.filter(r=>r.project_id===project.proposal_id),commercial=rows.filter(r=>!r.project_id)
 return <section className="panel project-meetings"><h2>Reuniões do projeto</h2><p className="view-hint">Agende o encontro interno, registre decisões e defina o próximo acompanhamento.</p><div className="actions">{editable&&<button type="button" className="button primary" onClick={()=>edit()}>Agendar reunião do projeto</button>}<button type="button" className="button" disabled={loading} onClick={()=>setTick(v=>v+1)}>Atualizar reuniões do projeto</button></div>
 {draft&&<section className="meeting-editor" key={draft.id}>
  <h3 ref={editorHeading} tabIndex={-1}>{draft.revision<0?'Nova reunião do projeto':'Reunião · revisão '+draft.revision}</h3>
  <WorkflowForm onChangeCapture={clearFieldIssue}
   onSubmit={e=>{e.preventDefault();attachForm(e.currentTarget);void save()}}>
   <fieldset className="registry-fields" disabled={busy||!editable}>
    <div className="fields">
     <Field label="Data da reunião de projeto" type="date" required value={draft.meeting_on} on={meeting_on=>setDraft({...draft,meeting_on})}/>
     {field('participants','Participantes da reunião','text',true)}
     <MemberOwnerField client={client} workspace={workspace} value={draft.record.owner} on={owner=>setDraft({...draft,record:{...draft.record,owner}})}/>
     <Field label="Situação da reunião de projeto" required value={draft.state} options={['Agendada','Realizada','Cancelada']} on={state=>setDraft({...draft,state:state as Row['state']})}/>
    </div>
    <Disclosure title="Pauta, chamada e contrato" description="Detalhes opcionais para preparar a reunião">
     {field('agenda','Pauta interna','area')}
     <div data-save-field="call">{field('callUrl','URL da chamada externa','url')}{messageAt('call')}</div>
     <label className="field"><span>Contrato da reunião</span><select value={draft.contract_id??''} onChange={e=>setDraft({...draft,contract_id:e.target.value||null})}><option value="">Sem contrato</option>{contracts.filter(c=>c.lead_id===lead.id).map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>
    </Disclosure>
    {draft.state==='Realizada'?<><h4>Ata e decisões</h4>{field('summary','Ata interna','area',true)}{field('decisions','Decisões internas','area')}</>:<Disclosure title="Ata e decisões" description="Preencha quando houver registro interno" defaultOpen={Boolean(draft.record.summary||draft.record.decisions)}>
     {field('summary','Ata interna','area')}{field('decisions','Decisões internas','area')}
    </Disclosure>}
    {draft.state!=='Cancelada'&&<>
     <label className="checkline"><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/>Criar ou atualizar acompanhamento pendente desta reunião</label>
     {follow&&<><div className="fields">{field('next','Atividade resultante','text',true)}{field('due','Prazo da atividade resultante','date',true)}</div>
      <p className="view-hint">O acompanhamento é salvo junto da ata. Atividades já concluídas permanecem no histórico.</p></>}
    </>}
   </fieldset>
   {recover&&<DraftRecovery restore={recover}/>}
   {messageAt()}
   <div className="actions">{editable&&<button className="button primary" disabled={busy}>{busy?'Salvando reunião…':'Salvar reunião do projeto'}</button>}<button type="button" className="button" disabled={busy} onClick={()=>setDraft(undefined)}>Fechar reunião</button></div>
  </WorkflowForm>
  {editable&&draft.revision>=0&&<ScreenHost key={workspace+draft.id} client={client} workspace={workspace} meeting={draft.id}/>}
  <Disclosure title="Apresentação e prévia local" description="Ferramentas opcionais; a ata e as decisões ficam fora da apresentação"><ClientPresentation lead={lead} meeting={{...draft.record,id:draft.id,leadId:lead.id,date:draft.meeting_on,state:draft.state}} solutions={solutions} proposals={proposals} financial={financial}/></Disclosure>
 </section>}
 {loading?<p role="status">Carregando reuniões do projeto…</p>:linked.length?linked.map(r=><article className="meeting-record" key={r.id}><h3>{dateLabel(r.meeting_on)} · {r.record.participants}</h3><p>{r.state} · {r.record.owner}</p><p className="details-line">Ata: {r.record.summary||'Ainda não registrada'}</p><p className="details-line">Decisões: {r.record.decisions||'Ainda não registradas'}</p><div className="actions">{meetingLink(r.record.callUrl)&&<a className="button" href={meetingLink(r.record.callUrl)!} target="_blank" rel="noopener noreferrer">Entrar na chamada externa</a>}<button type="button" className="button" onClick={()=>edit(r)}>{editable?'Preparar / registrar ata':'Consultar reunião'}</button></div></article>):!draft&&<Empty title="Nenhuma reunião vinculada ao projeto" detail="Use Agendar reunião do projeto para definir participantes, pauta e responsável."/>}
 {commercial.length>0&&<details><summary>Reuniões comerciais anteriores ({commercial.length})</summary>{commercial.map(r=><p key={r.id}>{dateLabel(r.meeting_on)} · {r.record.participants} · {r.state} · {r.record.summary}</p>)}</details>}
 <details className="meeting-help"><summary>Como usar a chamada e a prévia de tela?</summary><p>O link abre a ferramenta externa. Para transmitir aos participantes, compartilhe por ela. A captura no Hub é apenas local; o Hub não fornece videoconferência nativa.</p></details>{error&&<p role="alert">{error}</p>}</section>
}

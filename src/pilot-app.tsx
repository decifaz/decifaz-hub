import {displayBusinessLocation} from './address-lookup'
import {MarkdownText} from './markdown-text'
import {LeadPrint} from './lead-print'
import {OpportunityDashboard} from './opportunity-dashboard'
import {AccountAccess} from './account-access'
import {ProductTour} from './product-tour'
import {OpportunityIndicators} from './opportunity-indicators'
import {OpportunityFormalization} from './opportunity-formalization'
import {OpportunityDesk} from './opportunity-desk'
import {CompanyOpportunities,type CompanyOpportunityEntry} from './company-opportunities'
import type {RegularizationField} from './regularization'
import {CommercialInteraction,interactionResults} from './commercial-interaction'
import {CommercialMetrics,CommercialPulse} from './commercial-metrics'
import {TriageHistory} from './triage-history'
import {verificationOptions,useCommercialClassifications} from './commercial-classifications'
import {ClassificationMaintenance} from './classification-maintenance'
import {FinancialWeek} from './financial-week'
import {useWorkspacePeople,memberOwner} from './workspace-people'
import {GlobalSearch,type SearchRecord} from './global-search'
import {SessionDrafts} from './session-drafts'
import {ActivityEditor} from './activity-editor'
import {LeadImport} from './lead-import'
import {ProspectingQueue} from './prospecting'
import {ProjectMeetings} from './project-meetings'
import {DueCenter,DueDashboard,type DueRow} from './due-center'
import {NoticeProcessing} from './notice-processing'
import {InternalFinance,InternalAlerts,useInternalFinance} from './internal-finance'
import {Contracts,RegistryTimeline,RegistryAlerts,type Contract} from './registry'
import {ManagementHistory} from './management-history'
import {SharedCrmList} from './shared-crm-list'
import {allRows} from './load-all'
import {LeadDetails} from './lead-details'
import {Page,Priority,Unavailable} from './ui'
import './shared-workspace.css'
import './workbench.css'
import {ViewStateProvider} from './view-state'
import {can,hasRole,type Role} from './access'
import {SharedCatalog,loadCatalog,type Solution} from './shared-catalog'
import {ClientPresentation} from './client-presentation'
import {ManagementIndicators} from './management-indicators'
import {WeeklyClosure} from './weekly-closure'
import {Knowledge} from './secondary'
import {Team} from './team'
import {InviteInbox} from './invites'
import {CommercialCenter} from './commercial-center'
import {OperationalDashboard} from './operational-dashboard'
import {ProjectsMap} from './projects-map'
import {OperationalAgenda} from './operational-agenda'
import {OperationalReview} from './operational-review'
import {businessDay,workEntries,type SharedActivity,type WorkEntry,type WorkFilter} from './shared-operational'
import {useEffect,useRef,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
import {BookOpen, CalendarDays, ChevronDown, ClipboardList, FileCheck2, FolderKanban, LayoutDashboard, ListTodo, Menu, Moon, Sun, Users, Wallet} from 'lucide-react'
import {dateLabel,norm,type Data,type Meeting,type Proposal} from './domain'
import {MeetingEditor,TriageEditor} from './commercial'
import {ProposalEditor,Proposals} from './proposals'
import {loadFinance,SharedFinance} from './pilot-finance'
import {ProjectSupport} from './project-support'
import {loadProjects,SharedProjects,SharedProjectEditor,type SharedProject} from './pilot-projects'
import {ProjectRegimes} from './project-regimes'
import {OpportunityAgreement,OpportunityAgreementPending} from './opportunity-agreement'
import {fullLead,fullTriage,leadColumns,loadMeetings,loadProposals,saveProposal,saveMeeting,saveTriage,type PilotLead,type TriageRow} from './pilot-journey'

const url=import.meta.env.VITE_SUPABASE_URL
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const client=url&&key?.startsWith('sb_publishable_')?createClient(url,key,{auth:{detectSessionInUrl:false}}):null
async function sendInviteLink(_email:string,id:string){
 const {data,error}=await client!.functions.invoke('hub-auth-invite',{body:{invite_id:id}})
 if(error||data?.state!=='accepted')throw Error('Envio indisponível')
}

type Workspace={id:string;name:string;role:Role;roles?:Role[]}
type Lead=PilotLead
type Interaction={id:string;body:string;created_at:string;author_id:string;kind:string|null;occurred_on:string|null;result_code:string|null;reason:string|null}
type Task={id:string;title:string;status:string;due_on:string|null;owner:string}
const empty={name:'',segment:'',city:'',notes:''}

export default function PilotApp(){
 return <AccountAccess client={client}>{(session,openProfile)=><SharedCrm key={session.user.id} userId={session.user.id} openProfile={openProfile}/>}</AccountAccess>
}

const navigation=[
 ['Meu dia',[['dashboard','Dashboard',LayoutDashboard],['vencimentos','Central de vencimentos',CalendarDays],['revisao','Revisão semanal',ClipboardList]]],
 ['Clientes e negócios',[['crm','Captação e CRM',Users],['triagem','Triagem comercial',ClipboardList],['central','Central comercial',ListTodo],['prospeccao','Central de prospecção',ListTodo],['propostas','Propostas comerciais',FileCheck2],['importacao','Importar estabelecimentos',Users]]],
 ['Agenda e atividades',[['agenda','Agenda operacional',CalendarDays],['reunioes','Reuniões e diagnósticos',CalendarDays]]],
 ['Projetos e entregas',[['projetos','Projetos e entregas',FolderKanban]]],
 ['Financeiro',[['financeiro','Financeiro',Wallet],['obrigacoes','Obrigações da Decifaz',Wallet]]],
 ['Conhecimento',[['conhecimento','Base de conhecimento',BookOpen],['catalogo','Catálogo de soluções',BookOpen]]],
 ['Gestão e administração',[['indicadores','Indicadores',LayoutDashboard],['contratos','Contratos',FileCheck2],['rastreabilidade','Rastreabilidade',ClipboardList],['equipe','Equipe',Users]]],
] as const
const sections=navigation.flatMap(([,items])=>[...items])
const journeyAliases=['central','prospeccao']
type Section=typeof sections[number][0]|'equipe'|'convites'|'ficha'

function SharedCrm({openProfile,userId:currentUser}:{openProfile?:()=>void;userId:string}){
 const [searchOpen,setSearchOpen]=useState(false),recordRequest=useRef(0)
 const [guideRequest,setGuideRequest]=useState(0)
 const [contractId,setContractId]=useState('')
 const [obligationId,setObligationId]=useState(''),[dueReturn,setDueReturn]=useState(false)
 const [activityEditor,setActivityEditor]=useState<{item?:SharedActivity;leadId?:string;projectId?:string;initialStatus?:string}>()
 const [reportMonth,setReportMonth]=useState(businessDay().slice(0,7))
 const [agendaFilter,setAgendaFilter]=useState<WorkFilter>({})
 const [allActivities,setAllActivities]=useState<SharedActivity[]>([])
 const [loadingData,setLoadingData]=useState(false)
 const loadedWorkspace=useRef('')
 const [page,setPage]=useState<Section>(()=>new URLSearchParams(location.search).has('convite')?'convites':new URLSearchParams(location.search).has('central')?'vencimentos':'dashboard')
 const [returnPage,setReturnPage]=useState<Section>('crm')
 const [opportunityEntry,setOpportunityEntry]=useState<CompanyOpportunityEntry>()
 const [opportunityFocus,setOpportunityFocus]=useState<string>()
 const [projectReturn,setProjectReturn]=useState<Section>('projetos')
 const [agendaRequest,setAgendaRequest]=useState(0)
 const [menu,setMenu]=useState(false)
 const [navQuery,setNavQuery]=useState('')
 useEffect(()=>{
  if(!menu)return
  const previous=document.activeElement as HTMLElement|null
  document.querySelector<HTMLElement>('#navegacao-portal nav button')?.focus()
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!(event.target instanceof Element&&event.target.closest('dialog'))&&!document.querySelector('dialog[open]'))setMenu(false)}
  document.addEventListener('keydown',close)
  return ()=>{document.removeEventListener('keydown',close);previous?.focus()}
 },[menu])
 const [dark,setDark]=useState(()=>{try{return localStorage.getItem('decifaz-theme')==='dark'}catch{return false}})
 const [showForm,setShowForm]=useState(false)
 useEffect(()=>{
  document.documentElement.dataset.theme=dark?'dark':'light'
  try{localStorage.setItem('decifaz-theme',dark?'dark':'light')}catch{/* tema em memória */}
 },[dark])
 const proposalOpenRequest=useRef(0),proposalRead=useRef(0)
 function go(next:Section){
  setOpportunityEntry(undefined)
  setOpportunityFocus(undefined)
  if(next!=='conhecimento')setGuideRequest(0)
  proposalOpenRequest.current++
  setNotice(message=>message==='Consultando a versão atual da proposta…'?'':message)
  recordRequest.current++
  if(next!=='ficha'&&location.hash.startsWith('#estabelecimento/'))history.pushState(null,'',location.pathname+location.search)
  setNavQuery('')
  setPage(next)
  setMenu(false)
  setShowForm(next==='ficha')
  if(next==='ficha'&&selected)history.pushState({hubRecord:true},'','#estabelecimento/'+selected)
  setProjectId('')
  window.scrollTo(0,0)
 }
 const [spaces,setSpaces]=useState<Workspace[]>([])
 const membershipRequest=useRef(0)
 async function refreshMemberships(preferred?:string){
  const request=++membershipRequest.current
  const {data,error}=await client!.functions.invoke<{workspaces:Workspace[]}>('hub-workspaces',{body:{}})
  if(request!==membershipRequest.current)return
  if(error?.context?.status===403){
   clearWorkspaceData();setSpaces([]);setWorkspace('');setPage('convites');setReady(true);setError('');setNotice('Nenhum espaço ativo disponível. Seu vínculo pode ter sido desativado; procure a Administração.');return
  }
  if(error||!data?.workspaces.length){setError('Não foi possível atualizar seu acesso. Tente novamente.');throw Error('Não foi possível atualizar seu acesso.')}
  setSpaces(previous=>data.workspaces.map(space=>{
   const current=previous.find(item=>item.id===space.id)
   return current&&current.name===space.name&&current.role===space.role&&JSON.stringify(current.roles)===JSON.stringify(space.roles)?current:space
  }))
  const next=data.workspaces.find(space=>space.id===(preferred??workspace))??data.workspaces[0]
  if(next.id!==workspace){clearWorkspaceData();setWorkspace(next.id);if(!preferred)setPage(new URLSearchParams(location.search).has('central')?'vencimentos':'dashboard')}
  if(preferred){setError('');setNotice('Acesso atualizado. Alterações de papéis existentes devem ser feitas pela Administração em Equipe.');const clean=new URL(location.href);clean.searchParams.delete('convite');history.replaceState(null,'',clean.href)}
 }
 const [workspace,setWorkspace]=useState('')
 const membership=spaces.find(space=>space.id===workspace)
 const role=membership?.roles??membership?.role
 const administrator=hasRole(role,'admin')
 const [catalog,setCatalog]=useState<Solution[]>([])
 const [moduleErrors,setModuleErrors]=useState<string[]>([])
 const [leads,setLeads]=useState<Lead[]>([])
 const [selected,setSelected]=useState('')
 const [triages,setTriages]=useState<TriageRow[]>([])
 const [finance,setFinance]=useState<Awaited<ReturnType<typeof loadFinance>>>()
 const [projects,setProjects]=useState<SharedProject[]>([])
 const [projectId,setProjectId]=useState('')
 const [projectSection,setProjectSection]=useState('resumo')
 const [proposals,setProposals]=useState<Proposal[]>([])
 const [proposalMeetings,setProposalMeetings]=useState<Meeting[]>([])
 const [proposalModal,setProposalModal]=useState<{id?:string;leadId?:string;meetingId?:string}>()
 const [meetings,setMeetings]=useState<Meeting[]>([])
 const [editor,setEditor]=useState<'triage'|'meeting'|null>(null)
 const [meeting,setMeeting]=useState<Meeting>()
 const [notice,setNotice]=useState('')
 const [draft,setDraft]=useState(empty)
 const [interactions,setInteractions]=useState<Interaction[]>([])
 const [tasks,setTasks]=useState<Task[]>([])
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [ready,setReady]=useState(false)
 const [loadedLead,setLoadedLead]=useState('')
 const [revision,reload]=useState(0)
 const people=useWorkspacePeople(client!,workspace,revision)
 const [journeyConfig,setJourneyConfig]=useState({workspace:'',enabled:false})
 const journeyEnabled=journeyConfig.workspace===workspace&&journeyConfig.enabled
 useEffect(()=>{let current=true;if(workspace)void client!.rpc('hub_journey_enabled',{w:workspace}).then(r=>{if(current&&!r.error)setJourneyConfig({workspace,enabled:r.data===true})});return()=>{current=false}},[workspace,revision])
 const classifications=useCommercialClassifications(client!,workspace,revision)
 const internal=useInternalFinance(client!,workspace,can(role,'finance'),revision)
 const [billId,setBillId]=useState(''),[contractRows,setContractRows]=useState<Contract[]>([])
 useEffect(()=>{let live=true;setContractRows([]);if(workspace)void allRows(client!.from('hub_contracts').select('*').eq('workspace_id',workspace).order('id')).then(r=>{if(live&&!r.error)setContractRows(r.data as Contract[]??[])});return()=>{live=false}},[workspace,revision])
 function clearWorkspaceData(){
  if(location.hash.startsWith('#estabelecimento/'))history.replaceState(null,'',location.pathname+location.search)
  proposalOpenRequest.current++;proposalRead.current++
  recordRequest.current++;setSearchOpen(false)
  setNavQuery('')
  setActivityEditor(undefined)
  setLeads([]);setTriages([]);setFinance(undefined);setProjects([]);setProposals([]);setProposalMeetings([]);setMeetings([]);setAllActivities([]);setCatalog([]);loadedWorkspace.current=''
  setSelected('');setLoadedLead('');setInteractions([]);setTasks([]);setProjectId('');setProposalModal(undefined);setEditor(null);setMeeting(undefined);setShowForm(false)
 }
 useEffect(()=>{
  let current=true,seenVersion:string|undefined,timer:number|undefined,inFlight=false,pendingForce=false
  const refresh=async(force=false)=>{
   if(inFlight){pendingForce ||= force;return}inFlight=true
   try{await refreshMemberships();if(!current||!workspace)return;const r=await client!.rpc('hub_workspace_version',{w:workspace});if(!current)return
    if(force||!r.error&&seenVersion!==String(r.data))reload(v=>v+1)
    if(!r.error)seenVersion=String(r.data)
   }catch{/* erro visível; não encerrar Auth nem outros espaços */}finally{inFlight=false;if(current&&pendingForce){pendingForce=false;void refresh(true)}}
  }
  const focus=()=>void refresh(true)
  const schedule=()=>{clearTimeout(timer);timer=window.setTimeout(()=>void refresh(),400)}
  const broadcast=new BroadcastChannel('decifaz-work-'+workspace);broadcast.onmessage=schedule
  const realtime=workspace?client!.channel('workspace-'+workspace).on('postgres_changes',{event:'*',schema:'public',table:'hub_leads',filter:'workspace_id=eq.'+workspace},schedule).on('postgres_changes',{event:'*',schema:'public',table:'hub_activities',filter:'workspace_id=eq.'+workspace},schedule).on('postgres_changes',{event:'*',schema:'public',table:'hub_interactions',filter:'workspace_id=eq.'+workspace},schedule).on('postgres_changes',{event:'*',schema:'public',table:'hub_triages',filter:'workspace_id=eq.'+workspace},schedule).subscribe():undefined
  window.addEventListener('focus',focus)
  const interval=window.setInterval(()=>void refresh(true),15000)
  return ()=>{current=false;window.removeEventListener('focus',focus);window.clearInterval(interval);clearTimeout(timer);broadcast.close();if(realtime)void client!.removeChannel(realtime);membershipRequest.current++}
 },[workspace])
 function changed(){const channel=new BroadcastChannel('decifaz-work-'+workspace);channel.postMessage('changed');channel.close();reload(v=>v+1)}

 useEffect(()=>{
  let current=true
  void client!.functions.invoke<{workspaces:Workspace[]}>('hub-workspaces',{body:{}}).then(({data,error})=>{
   if(!current)return
   if(error?.context?.status===403){setSpaces([]);setWorkspace('');setPage('convites');setReady(true);return}
   if(error||!data?.workspaces.length){setError('Não foi possível acessar o Hub. Confira sua conexão e tente novamente.');return}
   setSpaces(data.workspaces)
   setWorkspace(data.workspaces[0].id)
  })
  return ()=>{current=false}
 },[])
 useEffect(()=>{
  if(!workspace)return
  let current=true
  const proposalLoad=++proposalRead.current
  const leadsQuery=client!.from('hub_leads').select(leadColumns).eq('workspace_id',workspace).order('name').returns<Lead[]>()
  const triagesQuery=client!.from('hub_triages').select('lead_id,record,scores,completed').eq('workspace_id',workspace).returns<TriageRow[]>()
  if(loadedWorkspace.current!==workspace)setReady(false)
  setLoadingData(true)
  if(!can(role,'finance'))setFinance(undefined)
 const activitiesQuery=client!.from('hub_activities').select('id,lead_id,project_proposal_id,title,owner,due_on,status,support,review_kind,review_id,revision,result,assigned_user_id,completed_at').eq('workspace_id',workspace).order('due_on').returns<SharedActivity[]>()
  void Promise.allSettled([allRows(leadsQuery.order('id')),allRows(triagesQuery.order('lead_id')),loadProposals(client!,workspace),loadMeetings(client!,workspace),loadProjects(client!,workspace),can(role,'finance')?loadFinance(client!,workspace):Promise.resolve(undefined),allRows(activitiesQuery.order('id')),loadCatalog(client!,workspace)]).then(results=>{
   if(!current)return
   const failures:string[]=[]
   function result<T>(index:number,label:string):T|undefined{
    const item=results[index]
    if(item.status==='rejected'){failures.push(label);return}
    if((item.value as {error?:unknown}|undefined)?.error){failures.push(label);return}
    return item.value as T
   }
   setLeads(result<{data:Lead[]}>(0,'CRM')?.data??[])
   setTriages(result<{data:TriageRow[]}>(1,'Triagem')?.data??[])
   if(proposalLoad===proposalRead.current)setProposals(result<{data:Proposal[]}>(2,'Propostas')?.data??[])
   setProposalMeetings(result<{data:Meeting[]}>(3,'Reuniões')?.data??[])
   setProjects(result<{data:SharedProject[]}>(4,'Projetos')?.data??[])
   setAllActivities(result<{data:SharedActivity[]}>(6,'Agenda')?.data??[])
   const financial=result<Awaited<ReturnType<typeof loadFinance>>>(5,'Financeiro')
   if(financial?.some(item=>item.error||!item.data))failures.push('Financeiro')
   setFinance(financial?.some(item=>item.error||!item.data)?undefined:financial)
   setCatalog(result<{data:Solution[]}>(7,'Catálogo')?.data??[])
   setModuleErrors(failures)
   setReady(true)
   loadedWorkspace.current=workspace;setLoadingData(false)
  })
  return ()=>{current=false}
 },[workspace,revision,role])
 useEffect(()=>{
  if(!workspace||!selected)return
  let current=true
  const history=client!.from('hub_interactions').select('id,body,created_at,author_id,kind,occurred_on,result_code,reason').eq('workspace_id',workspace).eq('lead_id',selected).order('created_at',{ascending:false})
  const activities=client!.from('hub_activities').select('id,title,status,due_on,owner').eq('workspace_id',workspace).eq('lead_id',selected).order('due_on')
  void Promise.all([history,activities,loadMeetings(client!,workspace,selected)]).then(([h,a,m])=>{
   if(!current)return
   if(h.error||a.error||m.error||!m.data){setError('Não foi possível carregar o histórico e as atividades.');return}
   setInteractions(h.data)
   setTasks(a.data)
   setMeetings(m.data)
   setLoadedLead(selected)
  })
  return ()=>{current=false}
 },[workspace,selected,revision])
 function select(lead?:Lead,field?:RegularizationField){
  setRegularizationTarget(lead&&field?{lead:lead.id,field}:undefined)
  const target='#estabelecimento/'+(lead?.id??'novo')
  if(location.hash!==target)history[page==='ficha'?'replaceState':'pushState']({hubRecord:true},'',target)
  setPage('ficha');window.scrollTo(0,0)
  setShowForm(true)
  setSelected(lead?.id??'')
  setDraft(lead?{name:lead.name,segment:lead.segment,city:lead.city,notes:lead.notes}:empty)
  if(lead?.id!==selected)setLoadedLead('')
 }
 async function write(operation:()=>PromiseLike<{error:unknown;data:unknown;status?:number}>,success?:()=>void,{throwOnError=false}={}){
  setBusy(true)
  setError('')
  setNotice('')
  try{
   const result=await operation()
   if(result.error)throw result.status?{...Object(result.error),status:result.status}:result.error
   if(!result.data){if(throwOnError)return false;throw new Error()}
   success?.()
   changed()
   setNotice('Registro salvo.')
   return true
  }catch(error){
   if(throwOnError)throw error
   setError('Não foi possível salvar. Confira seu acesso e tente novamente.')
   return false
  }finally{
   setBusy(false)
  }
 }
 const [regularizationTarget,setRegularizationTarget]=useState<{lead:string;field:RegularizationField}>()
 const leadOperation=useRef({id:crypto.randomUUID(),payload:''})
 const currentLead=leads.find(lead=>lead.id===selected)
 const selectedTriage=triages.find(row=>row.lead_id===selected)
 const lead=currentLead?fullLead(currentLead):undefined
 const commercialData:Data={version:1,leads:leads.map(fullLead),triages:triages.map(fullTriage),meetings:proposalMeetings,activities:[],proposals,projects:[],finance:[],team:[...new Set(leads.map(item=>item.profile.owner).filter((owner):owner is string=>Boolean(owner)))]}
 const meetingContext={...commercialData,leads:lead?[lead]:[],team:[]}
 const activeProject=projects.find(item=>item.proposal_id===projectId)
 const entries:WorkEntry[]=[...workEntries(commercialData.leads,allActivities,proposalMeetings,projects),...internal.data.bills.map(b=>({key:'bill-'+b.id,id:b.id,kind:'bill' as const,title:internal.data.plans.find(p=>p.id===b.obligation_id)?.title??'Obrigação',leadId:internal.data.plans.find(p=>p.id===b.obligation_id)?.lead_id??'',owner:memberOwner(internal.data.plans.find(p=>p.id===b.obligation_id)?.owner??'',people,internal.data.plans.find(p=>p.id===b.obligation_id)?.owner_id),date:b.due_on,status:b.status,detail:'Obrigação da Decifaz'})),...contractRows.filter(c=>c.status==='Vigente').flatMap(c=>[{date:c.renews_on,days:c.notice_days,label:'Aviso de renovação'},{date:c.ends_on,days:c.cancel_notice_days,label:'Aviso de término/cancelamento'}].filter(a=>a.date).map(a=>({key:'contract-'+c.id+a.label,id:c.id,kind:'contract' as const,title:c.title,leadId:c.lead_id,owner:memberOwner(c.owner,people,c.owner_id),date:new Date(Date.parse(a.date+'T12:00:00Z')-a.days*86400000).toISOString().slice(0,10),status:'Pendente',detail:a.label}))) ].map(e=>({...e,owner:memberOwner(e.owner,people,'assignedUser' in e?e.assignedUser:undefined)})).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.key.localeCompare(b.key))
 function openLead(id:string){const item=leads.find(l=>l.id===id);if(item){setReturnPage(page==='ficha'?'crm':page);go('crm');select(item)}}
 function openProject(id:string,section='resumo'){setProjectSection(section);setProjectReturn(page);go('projetos');setProjectId(id)}
 function openEntry(entry:WorkEntry){if(entry.kind==='bill'){setBillId(entry.id);go('obrigacoes')}else if(entry.kind==='contract'){setContractId(entry.id);go('contratos')}else if(entry.projectId)openProject(entry.projectId,entry.kind==='meeting'?'reunioes':entry.kind==='support'||entry.kind==='activity'?'suporte':'resumo');else openLead(entry.leadId)}
 function openDue(row:DueRow){if(row.kind==='commercial-activity'){const task=allActivities.find(a=>a.id===row.record_id);if(task)setActivityEditor({item:task});else setError('A atividade mudou ou não está disponível. Atualize os avisos.');return}if(row.kind==='commercial-contact'||row.kind==='commercial-resume'){openLead(row.record_id);return}setDueReturn(true);if(row.kind.startsWith('contract')){setContractId(row.record_id);go('contratos')}else if(row.kind==='bill'){setObligationId('');setBillId(row.record_id);go('obrigacoes')}else if(row.kind==='subscription'){setBillId('');setObligationId(row.record_id);go('obrigacoes')}else{setReportMonth(row.due_on.slice(0,7));go('financeiro')}}
 function openAgenda(filter:WorkFilter){go('agenda');setAgendaFilter(filter);setAgendaRequest(n=>n+1)}
 const activeNavPage=journeyEnabled&&journeyAliases.includes(page)?'triagem':page
 const pageLabel=page==='ficha'?'Ficha do estabelecimento':page==='convites'?'Meus convites':page==='equipe'?'Administração / Equipe':sections.find(([id])=>id===page)?.[1]
 const recordContext=useRef({page,returnPage})
 useEffect(()=>{recordContext.current={page,returnPage}},[page,returnPage])
 useEffect(()=>{
  if(!ready||!workspace)return
  let live=true,request=0
  async function restoreRecord(){
   const requestedHash=location.hash
   const match=requestedHash.match(/^#estabelecimento\/([0-9a-f-]{36}|novo)$/i),current=++request
   if(!match){if(recordContext.current.page==='ficha'){setShowForm(false);setSelected('');setEditor(null);setPage(recordContext.current.returnPage==='ficha'?'crm':recordContext.current.returnPage)}return}
   if(match[1]==='novo'){setReturnPage('crm');select();return}
   const result=await client!.from('hub_leads').select(leadColumns).eq('workspace_id',workspace).eq('id',match[1]).maybeSingle()
   if(!live||request!==current||location.hash!==requestedHash)return
   if(result.error||!result.data){setError('Não foi possível abrir o estabelecimento neste espaço. Volte ao CRM e tente novamente.');setPage('crm');setShowForm(false);return}
   const item=result.data as PilotLead;setLeads(rows=>[...rows.filter(row=>row.id!==item.id),item]);setReturnPage('crm');select(item)
  }
  void restoreRecord();window.addEventListener('popstate',restoreRecord)
  return()=>{live=false;window.removeEventListener('popstate',restoreRecord)}
 },[ready,workspace])
 useEffect(()=>{if(page!=='ficha')return;const frame=requestAnimationFrame(()=>document.querySelector<HTMLElement>('.dossier-context h1')?.focus());return()=>cancelAnimationFrame(frame)},[page,selected])
 async function openCurrentProposal(id:string){
  const selected=proposals.find(p=>p.id===id);if(!selected)return
  proposalRead.current++
  const request=++proposalOpenRequest.current,series=selected.seriesId??selected.id
  setError('');setNotice('Consultando a versão atual da proposta…')
  try{const result=await loadProposals(client!,workspace,series)
   if(request!==proposalOpenRequest.current)return
   setNotice('')
   if(result.error||!result.data?.length){setError('Não foi possível abrir a versão atual. Atualize a lista e tente novamente.');return}
   setProposals(rows=>[...rows.filter(p=>(p.seriesId??p.id)!==series),...result.data!]);setProposalModal({id:result.data[0].id});setNotice('')
  }catch{if(request===proposalOpenRequest.current){setNotice('');setError('Não foi possível abrir a proposta. Atualize a lista e tente novamente.')}}
 }
 function closeSearch(){recordRequest.current++;setSearchOpen(false)}
 useEffect(()=>{recordRequest.current++;setSearchOpen(false)},[workspace,JSON.stringify(role)])
 async function openSearchRecord(row:SearchRecord){
  const request=++recordRequest.current
  const query=row.kind==='lead'?client!.from('hub_leads').select(leadColumns).eq('workspace_id',workspace).eq('id',row.id).maybeSingle():row.kind==='project'?client!.from('hub_projects_visible').select('*').eq('workspace_id',workspace).eq('proposal_id',row.id).maybeSingle():client!.from('hub_contracts').select('id').eq('workspace_id',workspace).eq('id',row.id).maybeSingle()
  const result=await query
  if(request!==recordRequest.current||result.error||!result.data)return false
  setSearchOpen(false)
  if(row.kind==='lead'){const item=result.data as PilotLead;setLeads(rows=>[...rows.filter(l=>l.id!==item.id),item]);setReturnPage(page==='ficha'?'crm':page);go('crm');select(item)}
  else if(row.kind==='project'){const item=result.data as SharedProject;setProjects(rows=>[...rows.filter(p=>p.proposal_id!==item.proposal_id),item]);openProject(row.id)}
  else{setContractId(row.id);go('contratos')}
  return true
 }
 useEffect(()=>{
  const shortcut=(event:KeyboardEvent)=>{if(workspace&&ready&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();if(!document.querySelector('dialog,[role="dialog"]'))setSearchOpen(true)}}
  document.addEventListener('keydown',shortcut);return()=>document.removeEventListener('keydown',shortcut)
 },[workspace,ready])
 const retryLoad=()=>{setError('');void refreshMemberships().then(()=>reload(v=>v+1)).catch(()=>{})}
 // Módulo que falhou não vira lista vazia ("cadastre o primeiro").
 const failedPage={propostas:'Propostas',projetos:'Projetos',catalogo:'Catálogo',agenda:'Agenda',reunioes:'Reuniões'}[page as string]
 const blocked=!!failedPage&&moduleErrors.includes(failedPage)
 const signOut=()=>void client!.auth.signOut().then(({error})=>{if(error)setError('Não foi possível sair. Tente novamente.')})
 return <div className="app shared-app">
  {menu&&<button className="mobile-scrim" aria-label="Fechar navegação" onClick={()=>setMenu(false)}/>}
  <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>
  <aside id="navegacao-portal" className={'sidebar '+(menu?'open':'')}>
   <button className="brand" onClick={()=>go(workspace?'dashboard':'convites')}><img className="brand-logo" src={import.meta.env.BASE_URL+'identidade/assinatura-horizontal-escuro-selo.svg'} alt="Decifaz" width={5715} height={1602}/><small>Portal de trabalho</small></button>
   <label className="nav-search"><span>Ir para uma área</span><input type="search" aria-label="Buscar área do portal" placeholder="CRM, contratos, agenda…" value={navQuery} onChange={e=>setNavQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setNavQuery('')}}/></label><nav aria-label="Navegação principal">{workspace&&navigation.map(([label,links])=>{const visible=links.filter(([id,title])=>(!journeyEnabled||!journeyAliases.includes(id))&&(!navQuery||norm(label+' '+title+(journeyEnabled&&id==='triagem'?' central comercial central de prospecção jornada comercial':'')).includes(norm(navQuery)))&&(!['financeiro','obrigacoes'].includes(id)||can(role,'finance'))&&(id!=='equipe'||administrator));return visible.length?<details className="nav-group" key={label+String(!!navQuery)} open><summary><h2>{label}</h2><ChevronDown size={15} aria-hidden="true"/></summary>{visible.map(([id,title,Icon])=><button key={id} data-tour-anchor={id} aria-current={activeNavPage===id||page==='ficha'&&id==='crm'?'page':undefined} onClick={()=>go(id)}><Icon size={17}/><span>{title}</span></button>)}</details>:null})}<div className="nav-group"><h2>Acesso</h2><button aria-current={page==='convites'?'page':undefined} onClick={()=>go('convites')}><Users size={17}/><span>Meus convites</span></button></div>{workspace&&ready&&currentUser&&<div className="nav-group"><h2>Ajuda</h2><ProductTour key={workspace+JSON.stringify(role)+currentUser} client={client!} userId={currentUser} workspace={workspace} capabilities={{commercialWrite:can(role,'commercial',true),projectsWrite:can(role,'projects',true),financial:can(role,'finance'),admin:administrator}} automaticAllowed={!busy&&!loadingData&&page!=='convites'&&page!=='ficha'} onGuide={()=>{go('conhecimento');setGuideRequest(v=>v+1)}}/></div>}</nav>
  </aside>
  <div className="workspace" inert={menu}><header className="topbar">
   <div className="crumb"><button className="icon mobile-menu" data-tour-anchor="mobile-menu" aria-label="Abrir navegação" aria-controls="navegacao-portal" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={21}/></button><button className="text-button home-link" onClick={()=>go(workspace?'dashboard':'convites')}>Decifaz Hub</button><span className="slash">/</span><b>{pageLabel}</b></div>
   <div className="header-actions"><button className="button compact global-search-trigger" disabled={!workspace||!ready} onClick={()=>setSearchOpen(true)} data-tour-anchor="header" aria-label="Buscar registros" title="Buscar registros · Ctrl+K">Buscar <kbd>Ctrl K</kbd></button>{spaces.length>1&&<label className="space-switcher"><span>Espaço de trabalho</span><select disabled={busy} value={workspace} onChange={e=>{setReady(false);setError('');clearWorkspaceData();setWorkspace(e.target.value);setPage('dashboard')}}>{spaces.map(space=><option key={space.id} value={space.id}>{space.name}</option>)}</select></label>}<button className="icon theme" onClick={()=>setDark(!dark)} aria-label={dark?'Ativar tema claro':'Ativar tema escuro'}>{dark?<Sun size={19}/>:<Moon size={18}/>}</button>{openProfile&&<button className="button compact" onClick={openProfile}>Meu cadastro</button>}<button className="button compact" disabled={busy} onClick={signOut}>Sair</button></div>
  </header>
  <ViewStateProvider key={workspace}><SessionDrafts key={workspace+JSON.stringify(role)}><main className="pilot" id="conteudo" tabIndex={-1}>
   <div className="workspace-strip row-between"><p><span className="live-dot" aria-hidden="true"/> {spaces.find(space=>space.id===workspace)?.name??'Decifaz Hub'}</p><div className="actions">{loadingData&&ready&&<small role="status">Atualizando dados…</small>}<button className="button compact" disabled={busy||!workspace} onClick={retryLoad}>Atualizar</button></div></div>
  {error&&<p role="alert">{error}{!workspace&&' '}{!workspace&&<button className="button" onClick={()=>{setError('');void refreshMemberships().catch(()=>{})}}>Tentar novamente o acesso</button>}</p>}
  {moduleErrors.map(label=><p role="alert" key={label}>{label}: não foi possível carregar. Os demais módulos continuam disponíveis.</p>)}
  {notice&&<p role="status">{notice}</p>}
  {!ready&&!error&&<p role="status">Carregando o CRM…</p>}
  {page==='convites'&&<InviteInbox client={client!} onAccepted={refreshMemberships}/>}
  {ready&&workspace&&<>
   {searchOpen&&<GlobalSearch key={workspace+JSON.stringify(role)} client={client!} workspace={workspace} close={closeSearch} open={openSearchRecord}/>}
   {page==='equipe'&&(administrator?<Team key={workspace} client={client!} workspace={workspace} onSaved={refreshMemberships} sendInviteLink={sendInviteLink}/>:<p role="alert">Seu papel não permite gerir a equipe deste espaço.</p>)}

   {page==='dashboard'&&<OperationalDashboard key={workspace} opportunities={journeyEnabled?<OpportunityDashboard client={client!} workspace={workspace} revision={revision} open={()=>go('triagem')}/>:undefined} attention={<>{journeyEnabled&&<OpportunityAgreementPending client={client!} workspace={workspace} revision={revision} open={()=>go('triagem')} summaryOnly/>}{!journeyEnabled&&<CommercialPulse client={client!} workspace={workspace} revision={revision} month={reportMonth} open={()=>go('indicadores')}/>}<DueDashboard key={workspace+String(can(role,'finance'))} client={client!} workspace={workspace} revision={revision} open={()=>go('vencimentos')}/><RegistryAlerts client={client!} workspace={workspace} revision={revision} openContract={id=>{setContractId(id);go('contratos')}}/>{can(role,'finance')&&<InternalAlerts people={people} loading={internal.loading} plans={internal.data.plans} bills={internal.data.bills} open={id=>{setBillId(id);go('obrigacoes')}}/>}</>} map={<ProjectsMap projects={projects} leads={commercialData.leads} open={openProject}/>} data={commercialData} entries={entries} projects={projects} errors={moduleErrors} finance={finance} financial={can(role,'finance')} month={reportMonth} setMonth={setReportMonth} openLead={openLead} openProject={openProject} openEntry={openEntry} openAgenda={openAgenda} openFinance={()=>go('financeiro')} addLead={()=>{setReturnPage('dashboard');go('crm');select()}}/>}
   {can(role,'finance')&&internal.error&&<p role="alert">{internal.error}</p>}
   {dueReturn&&['contratos','obrigacoes','financeiro'].includes(page)&&<button className="button" onClick={()=>{setDueReturn(false);go('vencimentos')}}>← Voltar à Central de vencimentos</button>}
   {page==='vencimentos'&&<DueCenter key={workspace+String(can(role,'finance'))+currentUser} client={client!} workspace={workspace} userId={currentUser} people={people} projects={projects} contracts={contractRows} revision={revision} open={openDue} processing={administrator?<NoticeProcessing key={workspace} client={client!} workspace={workspace} people={people}/>:undefined}/>}
   {page==='obrigacoes'&&(can(role,'finance')?internal.error&&!internal.data.plans.length?<Unavailable title="Obrigações da Decifaz" retry={retryLoad}/>:<InternalFinance revision={revision} key={workspace} client={client!} workspace={workspace} plans={internal.data.plans} bills={internal.data.bills} leads={commercialData.leads} contracts={contractRows} projects={projects} openPlan={obligationId} openBill={billId} saved={()=>reload(v=>v+1)}/>:<p role="status">Seu papel não permite consultar obrigações financeiras.</p>)}
   {page==='contratos'&&<Contracts revision={revision} key={workspace} client={client!} workspace={workspace} admin={administrator} financial={can(role,'finance')} leads={commercialData.leads} proposals={proposals} projects={projects} openId={contractId} onSaved={()=>reload(v=>v+1)}/>}
   {page==='rastreabilidade'&&<Page title="Rastreabilidade" description="Quem alterou o quê, e quando."><RegistryTimeline key={workspace+String(can(role,'finance'))} client={client!} workspace={workspace} revision={revision}/></Page>}
   {page==='revisao'&&<Page title="Revisão semanal" description="Revise as pendências, combine responsável e prazo e feche a semana.">{null}</Page>}
   {page==='revisao'&&<WeeklyClosure financial={can(role,'finance')?week=><FinancialWeek key={workspace+String(can(role,'finance'))+week} client={client!} workspace={workspace} week={week} revision={revision} people={people} saved={()=>reload(v=>v+1)} open={(kind,id,date)=>{if(kind==='bill'){setBillId(id);go('obrigacoes')}else{setReportMonth(date.slice(0,7));go('financeiro')}}}/>:undefined} revision={revision} client={client!} workspace={workspace} admin={administrator} leads={commercialData.leads} tasks={allActivities} onSaved={()=>reload(v=>v+1)} openLead={openLead}/>}
   {page==='indicadores'&&<ManagementIndicators history={filter=><>{journeyEnabled&&<OpportunityIndicators client={client!} workspace={workspace} revision={revision} people={people}/>}<CommercialMetrics client={client!} workspace={workspace} filter={filter} revision={revision} openLead={openLead}/><ManagementHistory client={client!} workspace={workspace} filter={filter} financial={can(role,'finance')} revision={revision}/></>} data={commercialData} projects={projects} tasks={allActivities} forecasts={finance?.[0].data??[]} receipts={finance?.[1].data??[]} financial={can(role,'finance')&&!!finance} openLead={openLead} openProject={openProject}/>}
   {page==='revisao'&&<OperationalReview data={commercialData} projects={projects} activities={allActivities} busy={busy} allowed={kind=>can(role,kind==='project'?'projects':'commercial',true)} openLead={openLead} openProject={openProject} openProposal={id=>setProposalModal({id})} save={(origin,title,owner,due)=>write(()=>client!.rpc('hub_review_action',{w:workspace,k:origin.kind,s:origin.id,t:title,o:owner,d:due}))}/>}
   {journeyEnabled&&['triagem','central','prospeccao'].includes(page)&&!showForm&&<OpportunityDesk key={workspace+':'+(opportunityEntry?.opportunity??opportunityEntry?.company??'desk')} entry={opportunityEntry} returnToCompany={opportunityEntry?()=>{go('ficha');setOpportunityFocus(opportunityEntry.opportunity)}:undefined} client={client!} workspace={workspace} revision={revision} people={people} classifications={classifications.items} catalog={catalog} editable={can(role,'commercial',true)} admin={administrator} financial={can(role,'finance')} openCompany={openLead} changed={changed} formalize={detail=><OpportunityFormalization client={client!} workspace={workspace} detail={detail} people={people} admin={administrator} financial={can(role,'finance')} changed={changed}/>}/>}
   {page==='central'&&!journeyEnabled&&<CommercialCenter key={workspace} client={client!} workspace={workspace} revision={revision}
    leads={commercialData.leads} meetings={proposalMeetings}
    openLead={openLead} openProject={openProject}/>}
   {page==='prospeccao'&&!journeyEnabled&&<ProspectingQueue data={commercialData} tasks={allActivities} open={openLead}/>}
   {page==='importacao'&&<LeadImport key={workspace} client={client!} workspace={workspace} allowed={can(role,'commercial',true)} saved={changed}/>}
   {blocked&&<Unavailable title={pageLabel as string} retry={retryLoad}/>}
   {page==='catalogo'&&!blocked&&<><SharedCatalog items={catalog} admin={administrator} save={async draft=>{const r=await client!.rpc('hub_save_solution',{w:workspace,i:draft.id??null,n:draft.name,c:draft.category,d:draft.description,items:draft.scope_items?.filter(s=>s.trim()),enabled:draft.active,expected_revision:draft.revision??null});if(r.error)throw {...r.error,status:r.status};reload(v=>v+1);return r.data}}/>{administrator&&<ClassificationMaintenance client={client!} workspace={workspace} items={classifications.items} saved={()=>reload(v=>v+1)}/>}</>}
   {page==='conhecimento'&&<Knowledge guideRequest={guideRequest} go={()=>go('reunioes')}/>}
   {page==='financeiro'&&!can(role,'finance')&&<p role="status">Seu papel não permite acesso ao Financeiro.</p>}
   {page==='financeiro'&&can(role,'finance')&&finance&&<SharedFinance people={people} revision={revision} proposals={commercialData.proposals} key={workspace} client={client!} workspace={workspace} projects={projects} forecasts={finance[0].data??[]} receipts={finance[1].data??[]} expenses={finance[2].data??[]} month={reportMonth} setMonth={setReportMonth} audit={finance[3].data??[]} busy={busy} write={write}/>}
   {(page==='agenda'||page==='reunioes')&&!blocked&&<OperationalAgenda key={workspace+page} request={agendaRequest} entries={entries} leads={commercialData.leads} initial={page==='reunioes'?{kind:'meeting',state:'all'}:agendaFilter} title={page==='reunioes'?'Reuniões e diagnósticos':'Agenda operacional'} activities={page==='agenda'?{user:currentUser,edit:id=>setActivityEditor({item:allActivities.find(a=>a.id===id)}),complete:id=>{const item=allActivities.find(a=>a.id===id);if(item)setActivityEditor({item,initialStatus:'Concluída'})},add:can(role,'commercial',true)?()=>setActivityEditor({}):undefined}:undefined} open={openEntry} changeSupport={(entry,status)=>{const item=allActivities.find(a=>a.id===entry.id);if(status==='Concluída'&&item){setActivityEditor({item,initialStatus:status});return}void write(()=>client!.from('hub_activities').update({status}).eq('workspace_id',workspace).eq('id',entry.id).select('id').single())}} busy={busy} canChange={entry=>can(role,entry.projectId?'projects':'commercial',true)}/>}
   {page==='projetos'&&!blocked&&<SharedProjects projects={projects} leads={commercialData.leads} open={id=>{setProjectSection('resumo');setProjectReturn('projetos');setProjectId(id)}}/>}
   {page==='propostas'&&!blocked&&<Proposals data={commercialData} add={()=>setProposalModal({})} open={id=>void openCurrentProposal(id)}/>}
   {(page==='crm'||page==='triagem'&&!journeyEnabled)&&!showForm&&<SharedCrmList key={workspace+page} client={client!} workspace={workspace} revision={revision} data={commercialData} triage={page==='triagem'} open={(item,field)=>{setReturnPage(page);setLeads(rows=>[...rows.filter(l=>l.id!==item.id),item]);select(item,field)}} add={()=>{setReturnPage(page);select()}} start={item=>{setReturnPage(page);setLeads(rows=>[...rows.filter(l=>l.id!==item.id),item]);select(item);setEditor('triage')}}/>}
   {page==='ficha'&&showForm&&<>
    <div className="dossier-context"><h1 tabIndex={-1}>Ficha do estabelecimento</h1><button className="button" onClick={()=>{setShowForm(false);setSelected('');setEditor(null);go(returnPage)}}>← Voltar {returnPage==='agenda'?'à agenda':returnPage==='indicadores'?'aos indicadores':returnPage==='central'?'à Central comercial':returnPage==='reunioes'?'às reuniões':returnPage==='triagem'?'à triagem':returnPage==='dashboard'?'ao Dashboard':'à lista'}</button><span>{lead?.name??'Novo estabelecimento'}{!journeyEnabled&&' · '+(lead?.stage??'Cadastro')}</span></div>
    {selected&&lead&&journeyEnabled&&can(role,'commercial')&&<CompanyOpportunities key={workspace+selected} client={client!} workspace={workspace} company={selected} revision={revision} focusId={opportunityFocus} people={people} activities={allActivities} editable={can(role,'commercial',true)} open={entry=>{go('triagem');setOpportunityEntry(entry)}}/>}
    <details className="card panel op-basics" open={!selected}><summary><h2>{selected?'Editar dados do estabelecimento':'Cadastrar estabelecimento'}</h2></summary>
     <LeadDetails reviewField={regularizationTarget?.lead===selected?regularizationTarget.field:undefined}
      classifications={classifications.items} people={people} key={workspace+':'+selected} lead={currentLead}
      solutions={catalog} allowed={can(role,'commercial',true)}
      save={async(body,expected,review,acknowledged)=>{
       const payload=JSON.stringify([workspace,selected,expected,body,review])
       if(leadOperation.current.payload&&leadOperation.current.payload!==payload)leadOperation.current.id=crypto.randomUUID()
       leadOperation.current.payload=payload
       const common={w:workspace,operation_id:leadOperation.current.id,body}
       const r=selected?await client!.rpc(review?'hub_regularize_lead':'hub_save_commercial_lead',{
        ...common,l:selected,expected_revision:expected,...(review?{field:review.field,confirmed:review.confirmed}:{})
       }):await client!.rpc('hub_create_commercial_lead',{...common,acknowledged})
       if(r.error)throw r.error
       return r.data
      }}
      openExisting={async id=>{
       const request=++recordRequest.current,target=location.hash
       const result=await client!.from('hub_leads').select('*').eq('workspace_id',workspace).eq('id',id).single()
       if(request!==recordRequest.current||target!==location.hash)return
       if(result.error||!result.data)throw result.error
       const item=result.data as PilotLead
       setLeads(rows=>[...rows.filter(l=>l.id!==item.id),item]);select(item)
      }}
      onSaved={(item,next)=>{
       leadOperation.current={id:crypto.randomUUID(),payload:''}
       setRegularizationTarget(undefined);setNotice(next?'Cadastro salvo.':'Ficha salva.')
       setLeads(rows=>[...rows.filter(l=>l.id!==item.id),item])
       if(!next)select(item)
       reload(v=>v+1)
      }}/>
    </details>
   {lead&&<section className="card panel">
    <div className="op-dossier-head"><div><h2>Jornada comercial de {lead.name}</h2><p>{lead.segment||'Segmento não informado'} · {lead.city||'Cidade não informada'}</p></div><div className="actions">{!journeyEnabled&&<span className="tag">{lead.stage}</span>}<Priority triage={selectedTriage&&fullTriage(selectedTriage)}/></div></div>
    <section className="next-action-card" aria-label="Próxima ação do estabelecimento"><h3>Próxima ação</h3><strong>{lead.next||'Defina a próxima ação'}</strong><p>{memberOwner(lead.owner,people,currentLead?.profile.owner_id)||'Sem responsável'} · {lead.due?dateLabel(lead.due):'Sem prazo registrado'}</p><button className="button compact" disabled={busy||loadedLead!==selected} onClick={()=>document.querySelector<HTMLElement>('.contact-planner textarea')?.focus()}>{loadedLead!==selected?'Carregando abordagem…':'Registrar abordagem ou planejar contato'}</button></section>
    <div className="op-journey" aria-label="Etapas da jornada">{[['Cadastro',true],['Triagem',!!selectedTriage?.completed],['Reunião',meetings.some(m=>m.state==='Realizada')],['Proposta',proposals.some(p=>p.leadId===lead.id)],['Projeto',projects.some(p=>p.lead_id===lead.id)],['Pós-venda',allActivities.some(a=>a.lead_id===lead.id&&a.support)]].map(([label,done])=><span key={String(label)} data-done={done}>{done?'✓':'○'} {label}</span>)}</div>
    <dl className="lead-contact-summary"><div><dt>Contato no estabelecimento</dt><dd>{lead.contact||'Não informado'}{lead.contactInfo?' · '+lead.contactInfo:''}</dd></div><div><dt>Canais</dt><dd>{[lead.whatsapp,lead.instagram,lead.website,lead.other].filter(Boolean).join(' · ')||'Não informados'}</dd></div><div><dt>Localização</dt><dd>{displayBusinessLocation(lead.city,currentLead?.profile??{})}</dd></div><div><dt>Origem e verificação</dt><dd>{[lead.origin,currentLead?.profile.origin_other,verificationOptions.find(([key])=>key===currentLead?.profile.verification_code)?.[1]??lead.verification].filter(Boolean).join(' · ')||'Não informadas'}</dd></div></dl>
    {lead.needs&&<MarkdownText text={lead.needs}/>}<p className="view-hint">Fluxo: pesquisa e cadastro → triagem → abordagem e sondagem → reunião e proposta → decisão e acompanhamento. As etapas do funil permanecem as mesmas.</p>

    <div className="actions">
     {currentLead&&<><LeadPrint lead={currentLead}/><button className="button" onClick={()=>window.print()}>Imprimir ficha</button></>}
     <button className="button" disabled={busy||!can(role,'commercial',true)} onClick={()=>setEditor('triage')}>{selectedTriage?'Editar triagem':'Iniciar triagem'}</button>
     <button className="button" disabled={busy||!can(role,'commercial',true)||loadedLead!==selected} onClick={()=>{setMeeting(undefined);setEditor('meeting')}}>Registrar reunião</button>
     <button className="button" disabled={busy||!can(role,'commercial',true)} onClick={()=>setProposalModal({leadId:lead.id})}>Nova proposta</button>
    </div>
    <div className="op-dossier-links">{proposals.filter(p=>p.leadId===lead.id).map(p=><button className="card" key={p.id} onClick={()=>setProposalModal({id:p.id})}><small>Proposta · versão {p.version}</small><b>{p.title}</b><span>{p.status}</span></button>)}{projects.filter(p=>p.lead_id===lead.id).map(p=><button className="card" key={p.proposal_id} onClick={()=>openProject(p.proposal_id)}><small>Projeto · {p.status}</small><b>{p.approved.title}</b><span>{p.owner||'Sem responsável'} · {dateLabel(p.due_on??'')}</span><span>{allActivities.filter(a=>a.project_proposal_id===p.proposal_id&&a.support).length} chamados de pós-venda</span></button>)}</div>
    {loadedLead===selected&&meetings.map(item=><div key={item.id} className="list-item"><div><b>{dateLabel(item.date)} · {item.state}</b><p>{item.summary||item.participants}</p>{item.commercial_result&&<p>Resultado comercial: {item.commercial_result.summary} · {interactionResults.find(([k])=>k===item.commercial_result?.outcome)?.[1]}</p>}</div><button className="button" disabled={busy} onClick={()=>{if(item.projectId)openProject(item.projectId,'reunioes');else{setMeeting(item);setEditor('meeting')}}}>{item.projectId?'Abrir reunião no projeto':'Editar reunião'}</button>{!item.projectId&&item.state==='Realizada'&&<button className="button" disabled={busy||!can(role,'commercial',true)} onClick={()=>setProposalModal({leadId:lead.id,meetingId:item.id})}>Criar proposta</button>}</div>)}
   </section>}
   {selected&&currentLead&&loadedLead===selected&&<CommercialInteraction people={people} classifications={classifications.items} meetings={meetings.filter(m=>!m.projectId||can(role,'projects',true))} admin={administrator} key={workspace+selected} client={client!} workspace={workspace} lead={currentLead} allowed={can(role,'commercial',true)} saved={item=>{
    setLeads(rows=>rows.map(row=>row.id===item.id?item:row));changed()
   }}/>}
   {selected&&loadedLead===selected&&<div className="dashboard-grid record-grid">
    <section className="card panel"><h2>Histórico</h2>
     {interactions.length?<ul>{interactions.map(entry=><li key={entry.id}>{entry.body} · {entry.result_code?interactionResults.find(([k])=>k===entry.result_code)?.[1]:'Registro legado'}{entry.reason?' · Motivo: '+entry.reason:''} · {entry.occurred_on?'Ocorrido em '+dateLabel(entry.occurred_on):'Data efetiva não informada'} · registrado em {dateLabel(entry.created_at)} · {people.find(p=>p.id===entry.author_id)?.name??'Integrante (identificação indisponível)'}</li>)}</ul>:<p>Sem interações registradas.</p>}
    </section>
    <section className="card panel"><h2>Atividades</h2><fieldset disabled={!can(role,'commercial',true)}>
     <button className="button" disabled={busy} onClick={()=>setActivityEditor({leadId:selected})}>Criar atividade</button>
     {tasks.length?<ul>{tasks.map(item=><li key={item.id}><p>{item.title}{item.owner?' · '+memberOwner(item.owner,people,allActivities.find(a=>a.id===item.id)?.assigned_user_id):''}{item.due_on?' · '+dateLabel(item.due_on):''} · {item.status}</p>{allActivities.find(a=>a.id===item.id)?.result&&<p>Resultado: {allActivities.find(a=>a.id===item.id)?.result}</p>}<button className="button compact activity-edit" aria-label={'Editar acompanhamento de '+item.title} disabled={busy} onClick={()=>setActivityEditor({item:allActivities.find(a=>a.id===item.id)})}>Editar acompanhamento</button></li>)}</ul>:<p>Sem atividades registradas.</p>}</fieldset>
    </section>
   </div>}
   </>}
   {activityEditor&&<ActivityEditor key={workspace+':'+(activityEditor.item?.id??activityEditor.leadId??'new')} client={client!} workspace={workspace} {...activityEditor} leads={commercialData.leads} close={()=>setActivityEditor(undefined)} saved={()=>{setNotice('Atividade salva.');changed()}}/>}
   {page==='ficha'&&can(role,'commercial')&&lead&&<TriageHistory client={client!} workspace={workspace} lead={lead.id} people={people} revision={revision}/>}
   {can(role,'commercial',true)&&lead&&editor==='triage'&&<TriageEditor classifications={classifications.items} people={people} solutionOptions={catalog.filter(s=>s.active).map(s=>s.name)} lead={lead} triage={selectedTriage&&fullTriage(selectedTriage)} team={[]} close={()=>setEditor(null)}
    save={async(triage,updatedLead)=>{const r=await saveTriage(client!,workspace,triage,updatedLead);if(r.error)throw {...r.error,status:r.status};if(r.data?.status==='conflict'){const current=fullLead(r.data.current);return {status:'conflict',lead:current,triage:r.data.triage?fullTriage(r.data.triage):{...triage,completed:false}}}if(r.data?.status==='saved'){
     const item=r.data.current as PilotLead,savedTriage=r.data.triage as TriageRow
     setLeads(rows=>rows.map(row=>row.id===item.id?item:row))
     setTriages(rows=>[...rows.filter(row=>row.lead_id!==item.id),savedTriage])
    }else return false
    setDraft({...draft,name:updatedLead.name,segment:updatedLead.segment,city:updatedLead.city});changed();setNotice('Triagem salva.');return true}}/>}
   {can(role,'commercial',true)&&lead&&editor==='meeting'&&<MeetingEditor manualOwners={people} solutionOptions={catalog.filter(s=>s.active).map(s=>s.name)} presentation={<ClientPresentation lead={lead} meeting={meeting} solutions={catalog} proposals={proposals} financial={can(role,'finance')}/>} data={meetingContext} item={meeting} leadId={lead.id} lockLead close={()=>setEditor(null)}
    save={(item,follow,advance)=>write(()=>saveMeeting(client!,workspace,item,follow,advance),undefined,{throwOnError:true})}/>}
   {proposalModal&&<ProposalEditor catalog={catalog} readOnly={!can(role,'commercial',true)} financial={can(role,'finance')} canSetPrices={administrator} canAccept={administrator} key={proposalModal.id??proposalModal.meetingId??'new'} data={commercialData}
    item={proposals.find(item=>item.id===proposalModal.id)} leadId={proposalModal.leadId} meetingId={proposalModal.meetingId}
    open={id=>setProposalModal({id})} close={()=>setProposalModal(undefined)}
    project={can(role,'projects',true)?item=>{
     const show=()=>{setProjectReturn(page);setProposalModal(undefined);go('projetos');setProjectId(item.id)}
     if(projects.some(project=>project.proposal_id===item.id))show()
     else void write(()=>client!.rpc('hub_open_project',{w:workspace,p:item.id}),show)
    }:undefined} projectExists={id=>projects.some(project=>project.proposal_id===id)}
    save={(item,decision)=>write(()=>saveProposal(client!,workspace,item,decision,administrator),undefined,{throwOnError:true})}/>}
   {activeProject&&page==='projetos'&&<SharedProjectEditor readOnly={!can(role,'projects',true)} key={activeProject.proposal_id} item={activeProject} initialSection={projectSection}
    close={()=>{setProjectId('');if(projectReturn!=='projetos')go(projectReturn)}} accept={values=>write(()=>client!.rpc('hub_accept_delivery',{
     w:workspace,p:activeProject.proposal_id,c:values.checks,d:values.date,e:values.reference,t:values.title,o:values.owner,due:values.due,
    }))} save={values=>write(()=>client!.from('hub_projects').update(values)
     .eq('workspace_id',workspace).eq('proposal_id',activeProject.proposal_id).select('proposal_id').single())}
    support={<ProjectSupport readOnly={!can(role,'projects',true)} client={client!} workspace={workspace} project={activeProject.proposal_id} revision={revision} busy={busy} write={write} projectName={()=>activeProject.approved.title}/>}
    meetings={commercialData.leads.find(l=>l.id===activeProject.lead_id)&&<ProjectMeetings key={workspace+activeProject.proposal_id+String(can(role,'projects',true))+String(can(role,'finance'))} client={client!} workspace={workspace} project={activeProject} contracts={contractRows} lead={commercialData.leads.find(l=>l.id===activeProject.lead_id)!} solutions={catalog} proposals={proposals} financial={can(role,'finance')} editable={can(role,'projects',true)} revision={revision} saved={()=>reload(v=>v+1)}/>}
    regimes={can(role,'finance')&&<>{proposals.find(p=>p.id===activeProject.proposal_id)?.opportunityId&&<OpportunityAgreement key={workspace+activeProject.proposal_id+'agreement'} client={client!} workspace={workspace} opportunity={proposals.find(p=>p.id===activeProject.proposal_id)!.opportunityId!} people={people} refreshKey={revision} onChanged={()=>reload(v=>v+1)} projectContext/>}<ProjectRegimes key={workspace+activeProject.proposal_id+String(administrator)} client={client!} workspace={workspace} project={activeProject.proposal_id} services={activeProject.approved.services} people={people} admin={administrator} refreshVersion={revision}/></>}
    history={<RegistryTimeline key={workspace+String(can(role,'finance'))} client={client!} workspace={workspace} record={activeProject.proposal_id} revision={revision}/>}
   />}
  </>}
 </main></SessionDrafts></ViewStateProvider></div></div>
}

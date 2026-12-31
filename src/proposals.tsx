import {saveFailureMessage} from './save-failure'
import {WorkflowForm} from './workflow-form'
import {ProposalSteps} from './proposal-steps'
import {useRef,useState,type ReactNode} from 'react'
import {useViewState} from './view-state'
import type {Solution} from './shared-catalog'
import {FileText,Plus} from 'lucide-react'
import {currencies,currencyNames,currencyOf,currencySymbol,dateLabel,day,money,norm,solutions,suggestedCurrency,uid,type Currency,type Data,type Proposal} from './domain'
import {Choices,Dialog,Empty,Field,Form,Page,Tag} from './ui'
import {proposalStatuses,proposalVersions,proposalText,type ProposalDecision} from './proposal-rules'

export function Proposals({data,add,open}:{data:Data;add:()=>void;open:(id:string)=>void}){
 const [query,setQuery]=useViewState('proposals-query','')
 const [status,setStatus]=useViewState('proposals-status','')
 const rows=proposalVersions(data.proposals).filter(p=>(!status||p.status===status)&&norm(p.title+' '+data.leads.find(l=>l.id===p.leadId)?.name).includes(norm(query.trim())))
 return <Page title="Propostas comerciais" description="Prepare o escopo a partir do diagnóstico e registre o retorno do cliente." actions={<button className="button primary" onClick={add}><Plus size={16}/> Nova proposta</button>}>
 <div className="toolbar"><Field label="Buscar proposta ou estabelecimento" value={query} on={setQuery}/><Field label="Situação da versão atual" value={status} options={proposalStatuses} on={setStatus}/></div>
 <p className="view-summary" role="status"><span><b>{rows.length}</b> propostas · somente a versão atual de cada série</span><span>Abra uma proposta para consultar versões e ações permitidas.</span></p>
 <div className="card table-wrap">{rows.length?<table className="record-table"><thead><tr><th>Proposta</th><th>Estabelecimento</th><th>Versão atual</th><th>Implantação</th><th>Mensalidade</th><th>Validade</th><th>Situação</th></tr></thead><tbody>{rows.map(p=><tr key={p.seriesId||p.id}><td><button className="text-button lead-name" onClick={()=>open(p.id)}>{p.title}</button></td><td data-label="Estabelecimento">{data.leads.find(l=>l.id===p.leadId)?.name}</td><td data-label="Versão atual"><Tag tone="blue">v{p.version} · Atual</Tag></td><td data-label="Implantação">{p.setup===undefined?'Restrito':money(p.setup,currencyOf(p.currency))}</td><td data-label="Mensalidade">{p.monthly===undefined?'Restrito':money(p.monthly,currencyOf(p.currency))}</td><td data-label="Validade">{dateLabel(p.validity)}</td><td data-label="Situação"><Tag tone={p.status==='Aceita'?'green':p.status==='Recusada'?'rose':'neutral'}>{p.status}</Tag></td></tr>)}</tbody></table>:<Empty title="Nenhuma proposta encontrada" detail="Cadastre uma proposta ou ajuste os filtros."/>}</div>
 </Page>
}

export function ProposalEditor({data,item,leadId='',meetingId='',save,close,open,project,projectExists,readOnly=false,financial=true,canSetPrices=financial,canAccept=true,catalog,channel,notice}:{notice?:ReactNode;channel?:{value:string;onChange:(v:string)=>void};catalog?:Solution[];data:Data;item?:Proposal;leadId?:string;meetingId?:string;save:(p:Proposal,decision?:ProposalDecision)=>boolean|Promise<boolean>;close:()=>void;open:(id:string)=>void;project?:(p:Proposal)=>void;projectExists?:(id:string)=>boolean;readOnly?:boolean;financial?:boolean;canSetPrices?:boolean;canAccept?:boolean}){
 const suggest=(id:string)=>suggestedCurrency(data.leads.find(l=>l.id===id)?.commercial?.country)
 const [p,set]=useState<Proposal>(item??{id:'',leadId,meetingId,title:'',services:[],scope:'',setup:0,monthly:0,currency:suggest(leadId),terms:'',validity:day(14),version:1,status:'Rascunho'})
 const [currencyChosen,setCurrencyChosen]=useState(!!item)
 const currency=currencyOf(p.currency)
 const [amount,setAmount]=useState(String(p.setup??0))
 const [monthly,setMonthly]=useState(String(p.monthly??0))
 const [revision,setRevision]=useState(false)
 const [decision,setDecision]=useState('')
 const [when,setWhen]=useState(day())
 const [evidence,setEvidence]=useState('')
 const [draftError,setDraftError]=useState(''),[decisionError,setDecisionError]=useState('')
 const [copied,setCopied]=useState('')
 const [saving,setSaving]=useState(false)
 const draftId=useRef<string|null>(null)
 const hasProject=!!item&&(projectExists?.(item.id)??data.projects.some(v=>v.proposalId===item.id))
 const lead=data.leads.find(l=>l.id===p.leadId)
 const meetings=data.meetings.filter(m=>m.leadId===p.leadId&&m.state==='Realizada')
 const meeting=meetings.find(m=>m.id===p.meetingId)
 const group=item?.seriesId||item?.id
 const versions=item?data.proposals.filter(v=>(v.seriesId||v.id)===group).sort((a,b)=>b.version-a.version):[]
 const latest=!item||versions[0]?.id===item.id
 const editable=!readOnly&&(revision||(!item||item.status==='Rascunho'&&latest))
 const dirty=!!item&&(JSON.stringify(p)!==JSON.stringify(item)||canSetPrices&&(amount!==String(item.setup)||monthly!==String(item.monthly)))
 const canDecide=!readOnly&&!!(item&&latest&&['Rascunho','Enviada','Negociação'].includes(item.status))
 const options=(item?.status==='Rascunho'?['Enviada']:item?.status==='Enviada'?['Negociação','Aceita','Recusada','Expirada']:['Aceita','Recusada','Expirada']).filter(status=>status!=='Aceita'||canAccept)
 const setField=(key:keyof Proposal,value:string)=>set({...p,[key]:value})
 async function saveDraft(){
  if(saving)return
  if(!lead||!p.title.trim()||!p.scope.trim()||!p.validity||!amount.trim()||!monthly.trim()||[amount,monthly].some(x=>!Number.isFinite(Number(x))||Number(x)<0))return setDraftError('Informe estabelecimento, título, escopo, validade e valores válidos.')
  const id=revision||!item?(draftId.current??=uid()):item.id
  setDraftError('');setSaving(true)
  try{if(await save({...p,id,seriesId:group||id,version:revision?(versions[0]?.version??0)+1:item?.version??1,status:'Rascunho',title:p.title.trim(),setup:Number(amount),monthly:Number(monthly),sentAt:undefined,decisionAt:undefined,decisionNote:undefined,events:revision?[]:p.events}))close();else setDraftError('O rascunho não foi aceito. Confira o estabelecimento e a versão vigente antes de tentar novamente.')}catch(error){setDraftError(saveFailureMessage(error,'salvar esta proposta'))}finally{setSaving(false)}
 }
 async function record(){
  if(saving)return
  if(!item||!decision||!evidence.trim()||!when||when>day())return setDecisionError('Informe a situação, a data do ocorrido e a evidência ou contexto.')
  setDecisionError('');setSaving(true)
  try{if(await save(item,{status:decision,date:when,note:evidence.trim()}))close()
  else setDecisionError('O andamento não foi salvo. Confira a versão atual, a etapa do CRM e a data do ocorrido.')}catch(error){setDecisionError(saveFailureMessage(error,'registrar o andamento desta proposta'))}finally{setSaving(false)}
 }
 const controls=<ProposalSteps steps={[
  {id:'scope',title:'Serviços e escopo',content:<>
   <div className="fields"><label className="field"><span>Estabelecimento *</span><select value={p.leadId} required disabled={!!item} onChange={e=>set({...p,leadId:e.target.value,meetingId:'',...(currencyChosen?{}:{currency:suggest(e.target.value)})})}><option value="">Selecionar</option>{data.leads.map(l=><option value={l.id} key={l.id}>{l.name}</option>)}</select></label>
   <label className="field"><span>Diagnóstico de reunião</span><select value={p.meetingId??''} onChange={e=>setField('meetingId',e.target.value)}><option value="">Sem diagnóstico vinculado</option>{meetings.map(m=><option key={m.id} value={m.id}>{dateLabel(m.date)} · {m.summary.slice(0,65)}</option>)}</select></label>
   <Field label="Título" required value={p.title} on={v=>setField('title',v)}/></div>
   {meeting&&<div className="callout"><div><b>Diagnóstico interno · {dateLabel(meeting.date)}</b><p>{meeting.summary}</p></div></div>}
   <Choices items={[...new Set([...(catalog?catalog.filter(s=>s.active).map(s=>s.name):solutions),...p.services])]} value={p.services} on={services=>set({...p,services})}/>
   {catalog&&<button type="button" className="button compact" onClick={()=>set({...p,scope:[...new Set([...p.scope.split("\n"),...catalog.filter(s=>p.services.includes(s.name)).flatMap(s=>s.scope_items)])].filter(Boolean).join("\n")})}>Incluir itens do catálogo no escopo</button>}
   <Field label="Escopo e entregáveis" required type="area" value={p.scope} on={v=>setField('scope',v)}/>
  </>},
  {id:'values',title:'Valores e condições',content:<>
   <Field label="Validade" required type="date" value={p.validity} on={v=>setField('validity',v)}/>
   {canSetPrices?<><label className="field"><span>Moeda *</span><select value={currency} required onChange={e=>{setCurrencyChosen(true);set({...p,currency:e.target.value as Currency})}}>{currencies.map(c=><option key={c} value={c}>{currencyNames[c]}</option>)}</select>{!currencyChosen&&currency==='ARS'&&<small className="muted">Sugerido porque o estabelecimento fica na Argentina. Também é possível cobrar em reais.</small>}</label><div className="fields"><Field label={'Implantação ('+currencySymbol(currency)+')'} required type="number" min={0} max={999999999.99} step="0.01" value={amount} on={setAmount}/><Field label={'Mensalidade ('+currencySymbol(currency)+')'} required type="number" min={0} max={999999999.99} step="0.01" value={monthly} on={setMonthly}/></div><Field label="Condições, limites e dependências" type="area" value={p.terms} on={v=>setField('terms',v)}/></>:<p className="muted">A definição de preços e condições é reservada à Administração. Seu escopo será salvo preservando os valores vigentes no servidor.</p>}
   {!canSetPrices&&financial&&item&&<dl className="record-summary"><div><dt>Implantação registrada</dt><dd>{p.setup===undefined?'Não definida':money(p.setup,currency)}</dd></div><div><dt>Mensalidade registrada</dt><dd>{p.monthly===undefined?'Não definida':money(p.monthly,currency)}</dd></div></dl>}
  </>},
  {id:'review',title:'Revisão e encaminhamento',content:<>
   <p><b>{p.title||'Título pendente'}</b> · {lead?.name||'Estabelecimento pendente'} · {revision?'Nova versão':item?'Versão '+item.version:'Rascunho inicial'}</p>
   <p>Validade: {dateLabel(p.validity)}</p><p>{p.services.join(' · ')||'Nenhum serviço selecionado'}</p><p className="details-line">{p.scope||'Escopo pendente'}</p>
   {financial&&<p>Implantação: {money(Number(amount),currency)} · Mensalidade: {money(Number(monthly),currency)}</p>}
   {financial&&p.terms&&<p className="details-line">{p.terms}</p>}
   <p className="muted">Salve o rascunho para registrar esta versão. O envio exige data e contexto; o aceite exige confirmação administrativa explícita e continua separado da abertura do projeto.</p>
  </>},
 ]}/>
 return <Dialog title={revision?'Nova revisão':item?item.title:'Nova proposta'} subtitle={item?'Versão '+item.version+' · '+item.status:lead?.name} onClose={close} wide>
 {notice}
 {editable?<Form onClose={close} onSave={saveDraft} error={draftError} busy={saving} label={saving?"Salvando…":"Salvar rascunho"}>{controls}</Form>:<div className="dialog-body">
 <div className="actions"><Tag>{item?.status}</Tag><Tag>v{item?.version}</Tag>{item?.sentAt&&<Tag>Envio registrado em {dateLabel(item.sentAt)}</Tag>}</div>
 <p className="muted">{lead?.name} · Validade {dateLabel(p.validity)}</p>
 {meeting&&<div className="callout"><div><b>Diagnóstico vinculado · {dateLabel(meeting.date)}</b><p>{meeting.summary}</p></div></div>}
 {financial&&<div className="lead-summary"><div><span>Implantação</span><b>{p.setup===undefined?'Restrito':money(p.setup,currencyOf(p.currency))}</b></div><div><span>Mensalidade</span><b>{p.monthly===undefined?'Restrito':money(p.monthly,currencyOf(p.currency))}</b></div></div>}
 <h3>Escopo</h3><p className="details-line">{p.scope}</p>{p.services.length>0&&<p>{p.services.join(' · ')}</p>}{financial&&p.terms&&<p className="details-line">{p.terms}</p>}
 {project&&item?.status==='Aceita'&&(lead?.stage==='Ganho'||hasProject)&&<div><button className="button primary" onClick={()=>project(item)}>{hasProject?'Abrir projeto vinculado':'Abrir projeto a partir do aceite'}</button></div>}
 {!readOnly&&latest&&(item?.status!=='Aceita'||!!channel)&&<div><button className="button" onClick={()=>{setDraftError('');setRevision(true)}}>Criar nova versão</button></div>}
 </div>}
 {item&&!revision&&<div className="dialog-body">
 {financial&&<><div className="actions"><button className="button" onClick={async()=>{try{await navigator.clipboard.writeText(proposalText(item,lead?.name??''));setCopied('Texto copiado.')}catch{setCopied('Selecione e copie o texto na prévia.')}}}>Copiar texto da versão salva</button><span role="status">{copied}</span></div>
 <details className="proposal-preview"><summary><FileText size={16}/> Prévia para compartilhar</summary><pre>{proposalText(item,lead?.name??'')}</pre></details></>}
 {canDecide&&<WorkflowForm className="proposal-decision" onSubmit={e=>{e.preventDefault();record()}}><h3>Registrar andamento</h3><p className="muted">{canAccept?(channel?'Aceite registrado. A contratação só será fechada após formalização.':'O aceite atualiza o CRM para Ganho.'):'Registre a evidência no histórico do lead para a Administração conferir e registrar o aceite.'}</p><div className="fields"><Field label="Nova situação" options={options} required value={decision} on={setDecision}/><Field label="Data do ocorrido" required type="date" max={day()} value={when} on={setWhen}/></div>{channel&&decision==='Enviada'&&<Field label="Canal de envio" required options={['E-mail','WhatsApp','Reunião','Outro']} value={channel.value} on={channel.onChange}/>}<Field label={decision==='Aceita'?'Evidência do aceite explícito':'Canal, evidência ou contexto'} required type="area" value={evidence} on={setEvidence}/>{decisionError&&<p className="form-errors" role="alert">{decisionError}</p>}{dirty&&<p className="muted">Salve as alterações do rascunho antes de registrar o envio.</p>}<button className="button primary" disabled={dirty||saving}>Registrar {decision==='Aceita'?'aceite':decision==='Enviada'?'envio':'andamento'}</button></WorkflowForm>}
 <h3>Histórico de versões</h3><div className="actions">{versions.map(v=>v.id===item.id?<Tag key={v.id}>v{v.version} · {v.status}</Tag>:<button key={v.id} className="button compact" onClick={()=>{if(channel&&dirty&&!window.confirm('Trocar de versão descarta as alterações deste formulário. Continuar?'))return;open(v.id)}}>v{v.version} · {v.status}</button>)}</div>
 {!!item.events?.length&&<ol className="timeline">{[...item.events].reverse().map((e,i)=><li key={i}><b>{e.status} · {dateLabel(e.date)}</b><p>{e.note}</p></li>)}</ol>}
 </div>}
 </Dialog>
}

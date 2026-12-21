import {useId,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {importFields,importRowId,mappedBody,parseCsv,type ImportBody} from './csv-import'
import {Empty,Page} from './ui'
import {leadJsonSample,parseLeadJson} from './lead-json-import'
import './lead-import.css'
type Match={id:string;name:string;city:string;revision:number}
type Line={index:number;body:ImportBody;operation:string;status:string;errors:string[];matches:Match[];decision:string;target:string;done?:boolean;selection:string[];applied?:string[]}
const labels:Record<string,string>={ready:'Pronta para criar',review:'Possível duplicidade: escolha uma ação',invalid:'Corrigir linha',created:'Criada',updated:'Atualizada',skipped:'Ignorada',conflict:'Registro mudou: revise novamente',error:'Falha: pode tentar novamente'}
function rowValues({profile,...fields}:ImportBody):Record<string,string|undefined>{
 return {...profile,...fields}
}
function rowFields(body:ImportBody){
 const values=rowValues(body)
 return importFields.flatMap(([key,label])=>{
  const value=values[key]
  return typeof value==='string'?[{key,label,value}]:[]
 })
}
function csvCell(value:string){
 const safe = /^\s*[=+@-]/.test(value)?"'"+value:value
 return '"'+safe.replaceAll('"','""')+'"'
}
function fieldReport(line:Line){
 const fields = rowFields(line.body)
 const historical = line.status==='updated'&&!line.applied
 const applied = line.status==='created'?fields:fields.filter(field=>line.applied?.includes(field.key))
 const pending = historical?[]:fields.filter(field=>!applied.includes(field))
 return {applied:applied.map(field=>field.label).join(', '),pending:pending.map(field=>field.label).join(', '),historical}
}

export function LeadImport({client,workspace,allowed,saved}:{client:SupabaseClient;workspace:string;allowed:boolean;saved:()=>void}){
 const [source,setSource]=useState(''),[file,setFile]=useState<ReturnType<typeof parseCsv>>(),[mapping,setMapping]=useState<Record<string,string>>({}),[lines,setLines]=useState<Line[]>([]),[stage,setStage]=useState('Identificado'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState('')
 const [mode,setMode]=useState<'csv'|'json'>('csv'),[json,setJson]=useState('')
 const jsonId=useId()
 function switchMode(next:typeof mode){setMode(next);setLines([]);setProgress('');setError('')}
 function download(text:string,name:string){const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 async function read(input:File|undefined){
  if(!input)return;setError('');setLines([])
  try{if(input.size>2e6)throw Error('Arquivo deve ter até 2 MB.');const bytes=await input.arrayBuffer();let text:string;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{text=new TextDecoder('windows-1252').decode(bytes)}const parsed=parseCsv(text);setSource(text);setFile(parsed);const norm=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();setMapping(Object.fromEntries(importFields.map(([key,label])=>{const index=parsed.columns.findIndex(c=>norm(c)===norm(label)||norm(c)===norm(key)||key==='name'&&norm(c)==='nome'||key==='postal_code'&&norm(c)==='cep');return [key,index<0?'':String(index)]})));setProgress('')}catch(e){setFile(undefined);setError((e as Error).message)}
 }
 async function preview(){
  if(busy||mode==='csv'&&!file)return;setBusy(true);setError('');setLines([])
  try{const user=(await client.auth.getUser()).data.user;if(!user)throw Error('Sessão indisponível.');const result:Line[]=[]
   const bodies=mode==='json'?parseLeadJson(json):file!.rows.map(row=>mappedBody(row,mapping))
   const batch=mode==='json'?'json-v1|'+JSON.stringify(bodies):source+'|'+JSON.stringify(mapping)
   for(const [index,body] of bodies.entries()){
    const operation=await importRowId(workspace,user.id,batch+'|'+stage,index)
    const r=await client.rpc('hub_import_lead',{w:workspace,operation_id:operation,body,initial_stage:stage})
    if(r.error)throw Error('Não foi possível validar no servidor. Confira seu acesso e tente novamente.')
    result.push({index,body,operation,status:r.data.status,errors:r.data.errors??[],matches:r.data.matches??[],decision:r.data.status==='ready'?'create':'',target:'',selection:[],applied:r.data.applied_fields,done:['created','updated','skipped'].includes(r.data.status)});setProgress(`Validadas ${index+1} de ${bodies.length} linhas`)
   }setLines(result)
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function execute(){
  if(busy)return
  const incomplete=lines.filter(line=>!line.done&&line.decision==='update'&&(!line.target||!line.selection.length))
  const incompleteMessage=incomplete.length?'Escolha um cadastro e marque os campos para atualizar nas linhas '+incomplete.map(line=>line.index+2).join(', ')+'.':''
  setBusy(true);setError(incompleteMessage);let count=0
  try{for(const line of lines){if(line.done||line.status==='invalid'||!line.decision)continue
    const match=line.matches.find(m=>m.id===line.target)
    if(line.decision==='update'&&(!match||!line.selection.length))continue
    const base={w:workspace,operation_id:line.operation,body:line.body,initial_stage:stage}
    const r=line.decision==='update'&&match
      ?await client.rpc('hub_import_lead_fields',{...base,target:match.id,expected_revision:match.revision,selected_fields:line.selection})
      :await client.rpc('hub_import_lead',{...base,decision:line.decision,acknowledged:line.decision==='create'?line.matches.map(m=>m.id):[]})
    const status=r.error?'error':r.data.status
    const done=['created','updated','skipped'].includes(status)
    const review=status==='conflict'||status==='review'
    setLines(rows=>rows.map(row=>row.index!==line.index?row:{
     ...row,status,done,applied:r.data?.applied_fields,
     decision:review?'':row.decision,target:review?'':row.target,selection:review?[]:row.selection,
     matches:r.data?.matches??row.matches,errors:r.data?.errors??[],
    }))
    count++
    setProgress(count===1?'1 linha processada nesta tentativa':`${count} linhas processadas nesta tentativa`)
   }saved()
  }catch{setError('Conexão interrompida. Retome as linhas pendentes; as confirmadas não serão duplicadas.')}finally{setBusy(false)}
 }
 function editLine(index:number,patch:Partial<Line>){
  setLines(rows=>rows.map(row=>row.index===index?{...row,...patch}:row))
 }
 function rejected(){
  const pending=lines.filter(line=>!line.done)
  download([importFields.map(([,label])=>csvCell(label)).join(';'),
   ...pending.map(line=>{
    const values=rowValues(line.body)
    return importFields.map(([key])=>csvCell(values[key]??'')).join(';')
   })
  ].join('\r\n'),'decifaz-corrigir.csv')
 }
 function report(){
  const rows=[['Linha','Situação','Campos aplicados','Campos pendentes ou preservados']]
  for(const line of lines){
   const {applied,pending,historical}=fieldReport(line)
   rows.push([String(line.index+2),labels[line.status]??line.status,historical?'Recibo anterior sem detalhes':applied,pending])
  }
  download(rows.map(row=>row.map(csvCell).join(';')).join('\r\n'),'decifaz-relatorio-importacao.csv')
 }
 return <Page title="Importar estabelecimentos" description="Prévia assistida: nenhuma linha é gravada antes da sua confirmação.">
  <p>Somente cadastro inicial. Interesse, orçamento, diagnóstico confirmado, aceite e Ganho continuam nos fluxos com evidências. Necessidades importadas são informações a verificar.</p>
  <div className="segmented" role="group" aria-label="Formato da importação">
   <button type="button" className="button" disabled={busy} aria-pressed={mode==='csv'} onClick={()=>switchMode('csv')}>Arquivo CSV</button>
   <button type="button" className="button" disabled={busy} aria-pressed={mode==='json'} onClick={()=>switchMode('json')}>Colar JSON</button>
  </div>
  {mode==='csv'&&<button className="button" onClick={()=>download('Nome;Segmento;Cidade;WhatsApp;Site;Origem\r\nEstabelecimento fictício;Serviços;Fortaleza;(85) 99999-9999;https://example.invalid;Pesquisa fictícia','modelo-estabelecimentos.csv')}>Baixar modelo CSV</button>}
  {!allowed?<p role="alert">Importar exige Administração ou Comercial ativo neste espaço.</p>:<fieldset disabled={busy}>
  {mode==='json'?<>
   <div className="field"><label htmlFor={jsonId}>Cadastro em JSON</label><textarea id={jsonId} value={json} rows={10} spellCheck={false}
    onChange={event=>{setJson(event.target.value);setLines([]);setError('');setProgress('')}}/></div>
   <p>Omita campos desconhecidos. Use texto vazio somente quando quiser limpar um campo. Registre a fonte da anotação em notes.</p>
   <button type="button" className="button" onClick={()=>{setJson(leadJsonSample);setLines([]);setError('');setProgress('')}}>Inserir exemplo fictício</button>
  </>:<>
  <label>Arquivo CSV<input type="file" accept=".csv,text/csv" onChange={e=>void read(e.target.files?.[0])}/></label><p>UTF-8 ou Windows-1252; separador ponto e vírgula, vírgula ou tabulação; até 1000 linhas / 2 MB. Aspas preservam separadores e quebras de linha.</p>
  {file&&<><h2>Escolha as colunas</h2><div className="fields">{importFields.map(([field,label])=><label key={field}>{label}<select value={mapping[field]??''} onChange={e=>{setMapping({...mapping,[field]:e.target.value});setLines([])}}><option value="">Não importar</option>{file.columns.map((c,i)=><option key={i} value={i}>{c}</option>)}</select></label>)}</div></>}</>}
  {(mode==='json'||file)&&<><label>Estágio inicial<select value={stage} onChange={e=>{setStage(e.target.value);setLines([])}}><option>Identificado</option><option>Em pesquisa</option></select></label><button className="button" onClick={()=>void preview()} disabled={mode==='json'?!json.trim():mapping.name===''}>Validar e mostrar prévia</button></>}
  </fieldset>}
  {error&&<p role="alert">{error}</p>}{progress&&<p role="status">{progress}</p>}
  {lines.length>0&&<>
   <h2>Prévia e decisões por linha</h2>
   <p>Nome e cidade, WhatsApp ou site em comum indicam uma possível duplicidade. Confira a ficha antes de confirmar. Cada linha é gravada separadamente.</p>
   <div className="table-wrap card import-preview"><table role="table">
    <thead role="rowgroup"><tr role="row"><th role="columnheader">Linha / estabelecimento</th><th role="columnheader">Dados da origem</th><th role="columnheader">Validação</th><th role="columnheader">Decisão</th></tr></thead>
    <tbody role="rowgroup">{lines.map(line=>{
     const fields=rowFields(line.body)
     const {applied,pending,historical}=fieldReport(line)
     return <tr role="row" key={line.index}>
      <td role="cell"><strong>{line.index+2} · {line.body.name||'Nome ausente'}</strong>{line.body.city&&<p>{line.body.city}</p>}</td>
      <td role="cell"><details><summary>Conferir campos</summary><dl>{fields.map(({key,label,value})=><div key={key}><dt>{label}</dt><dd>{value||'(vazio)'}</dd></div>)}</dl></details></td>
      <td role="cell">
       {labels[line.status]??line.status}
       {line.errors.map(message=><p key={message}>{message}</p>)}
       {line.done&&historical&&<p>Recibo anterior sem detalhes por campo.</p>}
       {line.done&&applied&&<p>Aplicados: {applied}</p>}
       {line.done&&pending&&<p>Preservados: {pending}</p>}
      </td>
      <td role="cell">{!line.done&&line.status!=='invalid'&&<>
       <label>Ação da linha {line.index+2}
        <select disabled={busy} value={line.decision} onChange={event=>editLine(line.index,{decision:event.target.value,target:'',selection:[]})}>
         <option value="">Revisar antes de confirmar</option>
         <option value="create">{line.matches.length?'Criar separado, mesmo com possível duplicidade':'Criar novo'}</option>
         {line.matches.length>0&&<option value="update">Atualizar cadastro existente</option>}
         <option value="skip">Ignorar linha</option>
        </select>
       </label>
       {line.decision==='update'&&<>
        <label>Cadastro a atualizar na linha {line.index+2}
         <select disabled={busy} value={line.target} onChange={event=>editLine(line.index,{target:event.target.value,selection:[]})}>
          <option value="">Escolher cadastro</option>
          {line.matches.map(match=><option key={match.id} value={match.id}>{match.name} · {match.city} · revisão {match.revision}</option>)}
         </select>
        </label>
        {line.target&&<fieldset disabled={busy}>
         <legend>Campos para atualizar</legend>
         <p>Campos desmarcados ficam como estão. Marcar um campo vazio solicita sua limpeza.</p>
         {fields.map(({key,label,value})=><label key={key} className="checkline">
          <input type="checkbox" checked={line.selection.includes(key)} onChange={event=>editLine(line.index,{
           selection:event.target.checked?[...line.selection,key]:line.selection.filter(field=>field!==key),
          })}/>
          {label} · {value||'(vazio)'}
         </label>)}
        </fieldset>}
       </>}
      </>}</td>
     </tr>
    })}</tbody>
   </table></div>
   <div className="actions">
    <button className="button primary" disabled={busy} onClick={()=>void execute()}>Confirmar linhas selecionadas</button>
    <button className="button" disabled={busy} onClick={rejected}>Baixar linhas para corrigir</button>
    <button className="button" disabled={busy} onClick={report}>Baixar relatório do lote</button>
   </div>
  </>}
   {mode==='csv'&&!file&&<Empty title="Selecione um CSV para começar" detail="Use o modelo ou mapeie as colunas do seu arquivo."/>}
 </Page>
}

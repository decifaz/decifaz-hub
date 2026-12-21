import {DraftRecovery,SecondaryFields} from './portal-patterns'
import {norm} from './domain'
import {missingPortfolioSuggestions} from './solution-portfolio'
import {WorkflowForm} from './workflow-form'
import {saveFailureMessage} from './save-failure'
import {allRows} from './load-all'
import {useId,useState} from 'react'
import {useViewState} from './view-state'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Dialog,Empty,Page,Tag} from './ui'
export type Solution={id:string;name:string;category:string;description:string;scope_items:string[];active:boolean;revision:number}
export const loadCatalog=(client:SupabaseClient,w:string)=>allRows(client.from('hub_solutions').select('id,name,category,description,scope_items,active,revision').eq('workspace_id',w).order('name').order('id').returns<Solution[]>())
export function SharedCatalog({items,admin,save}:{items:Solution[];admin:boolean;save:(draft:Partial<Solution>)=>Promise<{status:string;current?:Solution}|undefined>}){
 const [query,setQuery]=useViewState('catalog-query',''),[archived,setArchived]=useViewState('catalog-archived',false),[category,setCategory]=useViewState('catalog-category',''),[draft,setDraft]=useState<Partial<Solution>>(),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [recover,setRecover]=useState<(()=>void)>()
 const editorFields=useId()
 const [suggestion,setSuggestion]=useState('')
 const suggestions=admin?missingPortfolioSuggestions(items):[]
 const proposed=suggestions.find(item=>item.name===suggestion)
 function edit(item:Partial<Solution>){
  setError('')
  setRecover(undefined)
  setDraft(item)
 }
 const rows=items.filter(i=>(!category||i.category===category)&&(archived||i.active)&&norm([i.name,i.category,i.description,...i.scope_items].join(' ')).includes(norm(query.trim())))
 return <Page title="Catálogo de soluções" description="Escopo compartilhado para investigar, apresentar e compor propostas. As versões registradas preservam sua própria cópia." actions={admin&&<button className="button primary" onClick={()=>edit({name:'',category:'Soluções',description:'',scope_items:[],active:true})}>Cadastrar solução</button>}>
  {admin&&<SecondaryFields title="Sugestões para ampliar o catálogo">
   {suggestions.length?<div className="settings">
    <p>Revise o escopo antes de salvar. Ative a solução no formulário para usá-la em novas seleções.</p>
    <label className="field">Sugestão de solução
     <select value={proposed?.name??''} onChange={event=>setSuggestion(event.target.value)}>
      <option value="">Escolher sugestão</option>
      {[...new Set(suggestions.map(item=>item.category))].map(group=><optgroup key={group} label={group}>
       {suggestions.filter(item=>item.category===group).map(item=><option key={item.name}>{item.name}</option>)}
      </optgroup>)}
     </select>
    </label>
    {proposed&&<div><button type="button" className="button" onClick={()=>edit({
     name:proposed.name,category:proposed.category,description:proposed.description,
     scope_items:[...proposed.scope_items],active:false,
    })}>Revisar sugestão</button></div>}
   </div>:<p>As sugestões já têm correspondências no catálogo. Use a busca e inclua arquivadas para encontrá-las.</p>}
  </SecondaryFields>}
  <div className="toolbar"><label>Buscar solução<input value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Categoria da solução<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas as categorias</option>{[...new Set(items.map(s=>s.category))].sort().map(c=><option key={c}>{c}</option>)}</select></label><label className="checkline"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/>Mostrar arquivadas</label></div>
  <p className="view-summary" role="status"><span><b>{rows.length}</b> soluções · {category||'Todas as categorias'}</span><span>{admin?'Você pode editar e arquivar.':'Consulta de soluções ativas para triagem e propostas.'}</span></p>
  <div className="op-review-grid solution-grid">{rows.map(s=><article className="card panel" key={s.id}><Tag>{s.category} · {s.active?'Ativa':'Arquivada'}</Tag><h2>{s.name}</h2><p>{s.description}</p><ul>{s.scope_items.map((v,i)=><li key={i}>{v}</li>)}</ul>{admin&&<button className="button" onClick={()=>edit(s)}>Editar {s.name}</button>}</article>)}</div>{!rows.length&&<Empty title="Nenhuma solução neste recorte"/>}
  {draft&&<Dialog title={draft.id?'Editar solução':'Cadastrar solução'} onClose={()=>setDraft(undefined)}><WorkflowForm className="dialog-body pilot-fields" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{const r=await save(draft);if(r?.status==='saved')setDraft(undefined);else if(r?.status==='conflict'&&r.current){const current=r.current;setRecover(()=>()=>{setDraft({...draft,revision:current.revision});setRecover(undefined)});setDraft(current);setError('Outra sessão alterou esta solução. Confira os valores atuais antes de salvar novamente.')}else setError(saveFailureMessage(undefined,'salvar esta solução'))}catch(error){const duplicate=typeof error==='object'&&error!==null&&'code' in error&&error.code==='23505';setError(duplicate?'Já existe uma solução com esse nome. Confira também as arquivadas e revise antes de salvar.':saveFailureMessage(error,'salvar esta solução'))}finally{setBusy(false)}}}>
   <label>Nome da solução<input required maxLength={160} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Categoria<input required value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}/></label><div className="field"><label htmlFor={editorFields+"-description"}>Descrição da solução</label><textarea id={editorFields+"-description"} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></div><div className="field"><label htmlFor={editorFields+"-scope"}>Itens de escopo (um por linha)</label><textarea id={editorFields+"-scope"} value={draft.scope_items?.join('\n')} onChange={e=>setDraft({...draft,scope_items:e.target.value.split('\n')})}/></div><label className="checkline"><input type="checkbox" checked={draft.active} onChange={e=>setDraft({...draft,active:e.target.checked})}/>Solução ativa para novas seleções</label>{recover&&<DraftRecovery restore={recover}/>} {error&&<p role="alert">{error}</p>}<button className="button primary" disabled={busy}>Salvar solução</button>
  </WorkflowForm></Dialog>}
 </Page>
}

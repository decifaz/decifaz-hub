import {normalizeOption} from './search-select'
import type {Classification} from './commercial-classifications'
import type {Opportunity} from './opportunity-data'
import {Field} from './ui'

const purposes: readonly [string, readonly string[]][] = [
 ['Prospecção', ['research', 'decision-maker', 'first-contact']],
 ['Relacionamento', ['presentation', 'interest', 'questions', 'referral']],
 ['Diagnóstico', ['discovery', 'needs', 'meeting']],
 ['Análise interna', ['quote']],
 ['Proposta e negociação', ['proposal', 'negotiate']],
 ['Formalização', ['contract', 'signature']],
 ['Acompanhamento e reativação', ['followup']],
]

const suggestedByStage: Partial<Record<Opportunity['stage'], string>> = {
 identified: 'research',
 prospecting: 'first-contact',
 contact: 'discovery',
 qualification: 'meeting',
 diagnosis_scheduled: 'needs',
 diagnosis_done: 'quote',
 proposal_draft: 'proposal',
 proposal_sent: 'questions',
 negotiation: 'negotiate',
 contracting: 'contract',
}

export function opportunityActionSuggestion(stage: Opportunity['stage'], classifications: readonly Classification[]){
 const id=suggestedByStage[stage]??'followup'
 return classifications.find(item=>item.kind==='action'&&item.active&&item.id===id)
}

export function OpportunityActionField({stage,classifications,value,on}:{
 stage:Opportunity['stage'];classifications:readonly Classification[];value:string;on:(title:string)=>void
}){
 const suggested=opportunityActionSuggestion(stage,classifications)
 const seen=new Set<string>()
 const actions=classifications.filter(item=>{
  if(item.kind!=='action'||!item.active||item.id==='other')return false
  const title=normalizeOption(item.label)
  if(!title||seen.has(title))return false
  seen.add(title)
  return true
 })
 const prioritized=suggested&&actions.includes(suggested)?suggested:undefined
 const groups=purposes.map(([label,ids])=>({
  label,
  options:actions.filter(item=>ids.includes(item.id)&&item!==prioritized),
 }))
 const localOptions=actions.filter(item=>item!==prioritized&&!purposes.some(([,ids])=>ids.includes(item.id)))
 return <>
  <Field label="Próxima ação" required value={value} on={on}/>
  {actions.length>0&&<details>
   <summary>Ver sugestões de ação</summary>
   <label>Usar título do catálogo<select value="" onChange={event=>{
    const action=actions.find(item=>item.id===event.target.value)
    if(action)on(action.label)
   }}>
    <option value="">Escolha uma ação</option>
    {prioritized&&<optgroup label="Sugestão para a etapa"><option value={prioritized.id}>{prioritized.label}</option></optgroup>}
    {[...groups,{label:'Ações do espaço',options:localOptions}].filter(group=>group.options.length).map(group=><optgroup key={group.label} label={group.label}>
     {group.options.map(action=><option key={action.id} value={action.id}>{action.label}</option>)}
    </optgroup>)}
   </select></label>
  </details>}
 </>
}

import {useId,useLayoutEffect,useRef} from 'react'
import type {Classification} from './commercial-classifications'
import type {WorkspacePerson} from './workspace-people'
import {brazilianPhone,internationalPhone} from './brazilian-contact'
import {MarkdownText} from './markdown-text'
import {SearchSelect} from './search-select'
export function ClassificationSelect({label,kind,items,value,on,required=false}:{label:string;kind:Classification['kind'];items:Classification[];value:string;on:(id:string)=>void;required?:boolean}){
 const rows=items.filter(c=>c.kind===kind&&(c.active||c.id===value)),parents=items.filter(c=>c.kind===kind&&!c.parent_id)
 // Children follow their parent and carry its name as a hint, so no group name repeats as an option.
 const options=parents.flatMap(p=>rows.filter(c=>c.id===p.id||c.parent_id===p.id).map(c=>({id:c.id,label:c.label,hint:[c.parent_id?p.label:'',c.active?'':'arquivado'].filter(Boolean).join(' · ')||undefined})))
 return <SearchSelect label={label} options={options} value={value} on={on} required={required} empty="Pesquise ou selecione"/>
}
export function MemberIdSelect({label,people,value,on,legacy='',required=false}:{label:string;people:WorkspacePerson[];value:string;on:(id:string)=>void;legacy?:string;required?:boolean}){
 return <SearchSelect label={label} value={value} on={on} required={required} options={people.filter(p=>p.active||p.id===value).map(p=>({id:p.id,label:p.name,hint:p.active?undefined:'desativado — vínculo histórico'}))} empty={legacy?'Manter responsável legado: '+legacy:'Sem responsável atribuído'} note={legacy&&!value?'Nome antigo preservado: '+legacy+'. Nenhuma conta foi associada por semelhança.':undefined}/>
}
const formatted=/[*_`#]|^\s*([-+]|\d+[.)])\s/m
// Grows with its content (no inner scroll) and previews the basic Markdown it accepts.
export function ExpandingTextarea({label,value,on,required=false}:{label:string;value:string;on:(v:string)=>void;required?:boolean}){
 const ref=useRef<HTMLTextAreaElement>(null),id=useId()
 useLayoutEffect(()=>{const el=ref.current;if(el){el.style.height='auto';el.style.height=Math.max(80,el.scrollHeight+2)+'px'}},[value])
 return <div className="field expanding-text"><label htmlFor={id}>{label}</label><textarea ref={ref} id={id} required={required} value={value} rows={3} aria-describedby={id+'-help'} onChange={e=>on(e.target.value)}/><small id={id+'-help'}>Aceita **negrito**, *itálico* e listas com “- ”.</small>{formatted.test(value)&&<details className="markdown-preview"><summary>Pré-visualizar formatação</summary><MarkdownText text={value}/></details>}</div>
}
export function PhoneField({value,on,kind,setKind}:{value:string;on:(v:string)=>void;kind:string;setKind:(v:string)=>void}){const id=useId(),ref=useRef<HTMLInputElement>(null),br=brazilianPhone(value),international=internationalPhone(value),invalid=!!value&&(kind==='br'&&!br||kind==='international'&&!international);useLayoutEffect(()=>{ref.current?.setCustomValidity(invalid?'Informe DDD e telefone válidos, ou escolha internacional/legado.':'')},[invalid]);return <div className="field"><label htmlFor={id}>WhatsApp</label><input ref={ref} id={id} type="tel" autoComplete="tel" inputMode="tel" value={value} onChange={e=>on(e.target.value)} aria-describedby={id+'-help'}/>{value&&<><label htmlFor={id+'-kind'}>Tratamento do telefone</label><select id={id+'-kind'} value={kind} onChange={e=>setKind(e.target.value)}><option value="br">Brasileiro, com DDD</option><option value="international">Internacional, com + e código do país</option><option value="legacy">Manter texto original/legado</option></select></>}<small id={id+'-help'}>{kind==='br'&&br?'Formato: '+br.formatted:kind==='international'&&international?'Internacional reconhecido':kind==='legacy'?'Original preservado; não será normalizado automaticamente.':'Informe o DDD, sem presumir região. O texto digitado permanece editável.'}</small></div>}
